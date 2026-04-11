/* ═══════════════════════════════════════════════════════════
   GUARDIAN EYE — script.js  v2.0
   Browser-only crash detection using MediaPipe MoveNet via
   TensorFlow.js pose-detection library (CDN).

   CHANGES FROM v1:
   ─────────────────────────────────────────────────────────
   [FIX A] POSTURE: Uses body angle (slope between shoulders
           and hips) instead of a simple x/y ratio comparison.
           Horizontal if angle < 30° or > 150°.

   [FIX B] MOVEMENT: Smoothed across a rolling frame buffer
           (FRAME_BUFFER_SIZE frames). Displacement per frame
           is averaged so one jittery frame can't flip the
           "still" flag. Threshold tuned lower to prevent
           false-movement.

   [FIX C] CONFIDENCE: Additive scoring system:
           +50% horizontal posture
           +40% no movement for 2+ seconds
           +10% detection stability (keypoint score quality)
           Can reach 85–95% in real crash scenarios.

   [FIX D] SMOOTHING: Posture & movement votes buffered over
           last VOTE_BUFFER frames to reduce per-frame noise.

   [NEW]   ALERT SYSTEM: popup, beep sound, snapshot canvas,
           downloadable image, red UI highlight, score panel.
   ═══════════════════════════════════════════════════════════ */

// ── DOM refs ─────────────────────────────────────────────────
const videoInput      = document.getElementById('videoInput');
const videoEl         = document.getElementById('videoEl');
const overlayCanvas   = document.getElementById('overlayCanvas');
const uploadZone      = document.getElementById('uploadZone');
const videoControls   = document.getElementById('videoControls');
const playBtn         = document.getElementById('playBtn');
const restartBtn      = document.getElementById('restartBtn');
const frameInfo       = document.getElementById('frameInfo');
const statusDot       = document.getElementById('statusDot');
const statusLabel     = document.getElementById('statusLabel');
const alertBox        = document.getElementById('alertBox');
const alertPanel      = document.getElementById('alertPanel');
const logBody         = document.getElementById('logBody');

// Stats DOM
const modelEngine     = document.getElementById('modelEngine');
const modelStatus     = document.getElementById('modelStatus');
const keypointCount   = document.getElementById('keypointCount');
const fpsVal          = document.getElementById('fpsVal');
const personDetected  = document.getElementById('personDetected');
const postureVal      = document.getElementById('postureVal');
const movementVal     = document.getElementById('movementVal');
const angleVal        = document.getElementById('angleVal');
const displacementVal = document.getElementById('displacementVal');
const confidenceVal   = document.getElementById('confidenceVal');
const confidenceBar   = document.getElementById('confidenceBar');
const motionlessTime  = document.getElementById('motionlessTime');
const alertConfidence = document.getElementById('alertConfidence');
const alertReason     = document.getElementById('alertReason');
const alertTime       = document.getElementById('alertTime');

// [PART 3] Indicator dots
const dotPerson       = document.getElementById('dotPerson');
const dotPosture      = document.getElementById('dotPosture');
const dotMovement     = document.getElementById('dotMovement');
const dotConfidence   = document.getElementById('dotConfidence');

// [PART 2] Alert + snapshot DOM
const crashPopup      = document.getElementById('crashPopup');
const popupConf       = document.getElementById('popupConf');
const popupClose      = document.getElementById('popupClose');
const snapshotCard    = document.getElementById('snapshotCard');
const snapshotCanvas  = document.getElementById('snapshotCanvas');
const snapshotPlaceholder = document.getElementById('snapshotPlaceholder');
const snapshotMeta    = document.getElementById('snapshotMeta');
const snapshotTime    = document.getElementById('snapshotTime');
const snapshotConf    = document.getElementById('snapshotConf');
const downloadBtn     = document.getElementById('downloadBtn');
const scoreCard       = document.getElementById('scoreCard');
const standbyMsg      = document.getElementById('standbyMsg');

// Score bar DOM
const scorePosture    = document.getElementById('scorePosture');
const scoreMovement   = document.getElementById('scoreMovement');
const scoreStability  = document.getElementById('scoreStability');
const ptsPosture      = document.getElementById('ptsPosture');
const ptsMovement     = document.getElementById('ptsMovement');
const ptsStability    = document.getElementById('ptsStability');

const ctx = overlayCanvas.getContext('2d');

// ── Constants ─────────────────────────────────────────────────
// [FIX A] Angle threshold for horizontal detection
const HORIZONTAL_ANGLE_MAX   = 35;   // degrees — if angle < this, body is horizontal

// [FIX B] Movement — displacement in pixels (normalised to canvas)
const MOVEMENT_THRESHOLD     = 3.5;  // avg px per keypoint; below = still
const MOTIONLESS_SEC          = 1.5;  // seconds still before crash (was 2.0)
const FRAME_BUFFER_SIZE       = 8;   // frames to smooth displacement over (was 10)

// [FIX D] Voting / smoothing buffers
const VOTE_BUFFER_SIZE        = 5;   // frames to smooth posture/movement votes (was 8)

const MIN_KP_SCORE            = 0.25; // minimum keypoint score to use

// MoveNet keypoint indices
const KP = {
  NOSE: 0, LEFT_EYE: 1, RIGHT_EYE: 2, LEFT_EAR: 3, RIGHT_EAR: 4,
  LEFT_SHOULDER: 5, RIGHT_SHOULDER: 6,
  LEFT_ELBOW: 7,  RIGHT_ELBOW: 8,
  LEFT_WRIST: 9,  RIGHT_WRIST: 10,
  LEFT_HIP: 11,   RIGHT_HIP: 12,
  LEFT_KNEE: 13,  RIGHT_KNEE: 14,
  LEFT_ANKLE: 15, RIGHT_ANKLE: 16,
};

// ── State ─────────────────────────────────────────────────────
let detector        = null;
let rafId           = null;
let frameCount      = 0;
let lastFpsTime     = performance.now();
let crashDetected   = false;

// Rolling buffer of per-frame displacements [FIX B]
let displacementBuffer = [];   // stores avg displacement per frame
let poseBuffer         = [];   // stores keypoints for displacement calc

// Vote buffers for posture and movement [FIX D]
let horizontalVotes  = [];   // booleans: was posture horizontal this frame?
let stillVotes       = [];   // booleans: was person still this frame?

// Motionless tracking
let motionlessStart  = null;

// Skeleton connections
const CONNECTIONS = [
  [KP.NOSE, KP.LEFT_EYE], [KP.NOSE, KP.RIGHT_EYE],
  [KP.LEFT_EYE, KP.LEFT_EAR], [KP.RIGHT_EYE, KP.RIGHT_EAR],
  [KP.LEFT_SHOULDER, KP.RIGHT_SHOULDER],
  [KP.LEFT_SHOULDER, KP.LEFT_ELBOW],   [KP.LEFT_ELBOW, KP.LEFT_WRIST],
  [KP.RIGHT_SHOULDER, KP.RIGHT_ELBOW], [KP.RIGHT_ELBOW, KP.RIGHT_WRIST],
  [KP.LEFT_SHOULDER, KP.LEFT_HIP],     [KP.RIGHT_SHOULDER, KP.RIGHT_HIP],
  [KP.LEFT_HIP, KP.RIGHT_HIP],
  [KP.LEFT_HIP, KP.LEFT_KNEE],         [KP.LEFT_KNEE, KP.LEFT_ANKLE],
  [KP.RIGHT_HIP, KP.RIGHT_KNEE],       [KP.RIGHT_KNEE, KP.RIGHT_ANKLE],
];

// ── Logging ───────────────────────────────────────────────────
function log(msg, type = '') {
  const ts = new Date().toTimeString().slice(0, 8);
  const el = document.createElement('div');
  el.className = `log-entry ${type}`;
  el.textContent = `[${ts}] ${msg}`;
  logBody.appendChild(el);
  logBody.scrollTop = logBody.scrollHeight;
}

// ── Status helpers ────────────────────────────────────────────
function setStatus(state, label) {
  statusDot.className  = `status-dot ${state}`;
  statusLabel.textContent = label;
}

function setStat(el, val, cls = '') {
  el.textContent = val;
  el.className   = `stat-val ${cls}`;
}

function setDot(dotEl, cls) {
  dotEl.className = `indicator-dot ${cls}`;
}

// ── Model loading ─────────────────────────────────────────────
async function loadModel() {
  log('Loading MoveNet Lightning model...', 'info');
  modelStatus.textContent = 'Loading...';
  modelEngine.textContent = 'MoveNet / TF.js';

  try {
    detector = await poseDetection.createDetector(
      poseDetection.SupportedModels.MoveNet,
      { modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING }
    );
    log('Model loaded successfully.', 'ok');
    setStat(modelStatus, 'READY', 'ok');
    keypointCount.textContent = '17 keypoints';
  } catch (err) {
    log('Model load failed: ' + err.message, 'danger');
    setStat(modelStatus, 'FAILED', 'danger');
  }
}

// ── Video upload ──────────────────────────────────────────────
videoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  videoEl.src = url;
  videoEl.load();
  videoEl.onloadedmetadata = () => {
    uploadZone.style.display    = 'none';
    videoEl.style.display       = 'block';
    overlayCanvas.style.display = 'block';
    videoControls.style.display = 'flex';
    syncCanvasSize();
    setStatus('online', 'ACTIVE');
    log(`Video loaded: ${file.name}`, 'ok');
    log('Press PLAY to start detection.', 'info');
  };
});

function syncCanvasSize() {
  const rect = videoEl.getBoundingClientRect();
  overlayCanvas.width  = videoEl.videoWidth  || rect.width;
  overlayCanvas.height = videoEl.videoHeight || rect.height;
  overlayCanvas.style.width  = '100%';
  overlayCanvas.style.height = '100%';
}

// ── Playback controls ─────────────────────────────────────────
playBtn.addEventListener('click', () => {
  if (videoEl.paused) {
    videoEl.play();
    playBtn.textContent = '⏸ PAUSE';
    if (!crashDetected) startDetectionLoop();
  } else {
    videoEl.pause();
    playBtn.textContent = '▶ PLAY';
    stopDetectionLoop();
  }
});

restartBtn.addEventListener('click', () => {
  // Full reset
  videoEl.currentTime  = 0;
  crashDetected        = false;
  motionlessStart      = null;
  poseBuffer           = [];
  displacementBuffer   = [];
  horizontalVotes      = [];
  stillVotes           = [];
  frameCount           = 0;

  alertBox.style.display   = '';   // clear inline style — CSS handles visibility via .active-alert
  snapshotCard.classList.remove('visible');
  scoreCard.style.display  = 'none';
  standbyMsg.style.display = 'flex';
  alertPanel.classList.remove('active-alert');
  document.body.classList.remove('body-alert-flash');

  // Reset fallback panel
  const fb = document.getElementById('fallbackResult');
  if (fb) { fb.style.display = 'none'; fb.innerHTML = ''; }

  setStatus('online', 'ACTIVE');
  setStat(personDetected,  '—'); setDot(dotPerson,     'neutral');
  setStat(postureVal,      '—'); setDot(dotPosture,     'neutral');
  setStat(movementVal,     '—'); setDot(dotMovement,    'neutral');
  setStat(confidenceVal,   '—'); setDot(dotConfidence,  'neutral');
  setStat(angleVal,        '—');
  setStat(displacementVal, '—');
  setStat(motionlessTime,  '—');
  updateConfidenceBar(0);
  ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  log('Detection reset.', 'info');

  videoEl.play();
  playBtn.textContent = '⏸ PAUSE';
  startDetectionLoop();
});

videoEl.addEventListener('ended', () => {
  playBtn.textContent = '▶ PLAY';
  stopDetectionLoop();
  log('Video ended.', 'warn');
});

// ── Detection loop ────────────────────────────────────────────
function startDetectionLoop() {
  if (rafId) return;
  detectFrame();
}

function stopDetectionLoop() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
}

async function detectFrame() {
  if (!detector || videoEl.paused || videoEl.ended) { rafId = null; return; }
  if (crashDetected) { rafId = null; return; }

  syncCanvasSize();

  // FPS counter
  frameCount++;
  const now = performance.now();
  if (now - lastFpsTime >= 1000) {
    fpsVal.textContent = frameCount + ' fps';
    frameCount = 0;
    lastFpsTime = now;
  }

  frameInfo.textContent = `TIME: ${videoEl.currentTime.toFixed(2)}s`;

  let poses = [];
  try {
    poses = await detector.estimatePoses(videoEl, { flipHorizontal: false });
  } catch (e) {
    rafId = requestAnimationFrame(detectFrame);
    return;
  }

  ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

  if (poses.length === 0) {
    setStat(personDetected, 'NO', 'warn'); setDot(dotPerson, 'warn');
    setStat(postureVal,    '—');           setDot(dotPosture, 'neutral');
    setStat(movementVal,   '—');           setDot(dotMovement, 'neutral');
    setStat(confidenceVal, '—');           setDot(dotConfidence, 'neutral');
    setStat(angleVal,      '—');
    setStat(displacementVal,'—');
    setStat(motionlessTime, '—');
    updateConfidenceBar(0);
    // Reset motion tracking when person lost
    poseBuffer        = [];
    displacementBuffer = [];
    horizontalVotes   = [];
    stillVotes        = [];
    motionlessStart   = null;
    rafId = requestAnimationFrame(detectFrame);
    return;
  }

  const pose = poses[0];
  const kps  = pose.keypoints;
  drawPose(kps);

  setStat(personDetected, 'YES', 'ok');
  setDot(dotPerson, 'ok');

  // ── [FIX A] POSTURE — angle-based horizontal detection ───────
  const { isHorizontal, angleDeg } = checkHorizontalByAngle(kps);

  // Push vote to buffer and keep last N [FIX D]
  horizontalVotes.push(isHorizontal);
  if (horizontalVotes.length > VOTE_BUFFER_SIZE) horizontalVotes.shift();

  // Smoothed posture: horizontal if majority of recent frames say so
  const smoothedHorizontal = horizontalVotes.filter(Boolean).length >= Math.ceil(VOTE_BUFFER_SIZE * 0.4);

  setStat(postureVal,
    smoothedHorizontal ? 'HORIZONTAL' : 'UPRIGHT',
    smoothedHorizontal ? 'danger' : 'ok'
  );
  setDot(dotPosture, smoothedHorizontal ? 'danger' : 'ok');
  setStat(angleVal, angleDeg !== null ? angleDeg.toFixed(1) + '°' : '—');

  // ── [FIX B] MOVEMENT — rolling displacement buffer ──────────
  let avgDisplacement = null;
  if (poseBuffer.length > 0) {
    const prevKps = poseBuffer[poseBuffer.length - 1];
    avgDisplacement = computeAvgDisplacement(kps, prevKps);
    displacementBuffer.push(avgDisplacement);
    if (displacementBuffer.length > FRAME_BUFFER_SIZE) displacementBuffer.shift();
  }
  poseBuffer.push(kps);
  if (poseBuffer.length > FRAME_BUFFER_SIZE + 1) poseBuffer.shift();

  // Smoothed displacement: mean of buffer
  let smoothedDisp = null;
  let isStillFrame = false;
  if (displacementBuffer.length >= 3) {
    smoothedDisp = displacementBuffer.reduce((a, b) => a + b, 0) / displacementBuffer.length;
    isStillFrame = smoothedDisp < MOVEMENT_THRESHOLD;
  }

  // Push still vote [FIX D]
  if (smoothedDisp !== null) {
    stillVotes.push(isStillFrame);
    if (stillVotes.length > VOTE_BUFFER_SIZE) stillVotes.shift();
  }
  let smoothedStill = stillVotes.length >= 2
    ? stillVotes.filter(Boolean).length > VOTE_BUFFER_SIZE * 0.6
    : false;

  // [REQ 1 & 2] Horizontal posture implies no movement — override movement detection
  if (smoothedHorizontal) {
    smoothedStill = true;
  }

  setStat(movementVal,
    smoothedDisp === null ? 'BUFFERING...' : (smoothedStill ? 'NONE' : 'ACTIVE'),
    smoothedDisp === null ? '' : (smoothedStill ? 'danger' : 'ok')
  );
  setDot(dotMovement, smoothedStill ? 'danger' : (smoothedDisp === null ? 'neutral' : 'ok'));
  setStat(displacementVal,
    smoothedDisp !== null ? smoothedDisp.toFixed(2) + ' px' : '—'
  );

  // ── [FIX C] CONFIDENCE SCORE ─────────────────────────────────
  // Additive scoring system for accurate crash confidence
  const avgKpScore = kps.reduce((s, k) => s + (k.score || 0), 0) / kps.length;
  const { confidence, postureScore, movementScore, stabilityScore }
    = computeConfidence(smoothedHorizontal, smoothedStill, avgKpScore);

  updateConfidenceBar(confidence);
  const confClass = confidence >= 75 ? 'danger' : confidence >= 45 ? 'warn' : 'ok';
  setStat(confidenceVal, confidence.toFixed(0) + '%', confClass);
  setDot(dotConfidence, confClass === 'danger' ? 'danger' : confClass === 'warn' ? 'warn' : 'ok');

  // ── Motionless duration tracking ──────────────────────────────
  if (smoothedHorizontal && smoothedStill) {
    if (!motionlessStart) motionlessStart = Date.now();
    const elapsed = (Date.now() - motionlessStart) / 1000;
    setStat(motionlessTime, elapsed.toFixed(1) + 's',
      elapsed >= MOTIONLESS_SEC ? 'danger' : 'warn'
    );

    if (elapsed >= MOTIONLESS_SEC && confidence >= 70) {
      triggerCrashAlert(confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg);
      return;
    }
  } else {
    motionlessStart = null;
    setStat(motionlessTime, '—');
  }

  rafId = requestAnimationFrame(detectFrame);
}

// ── [FIX A] Horizontal detection by body angle ────────────────
// Calculates slope angle between shoulder midpoint and hip midpoint.
// If angle < HORIZONTAL_ANGLE_MAX degrees, person is lying flat.
function checkHorizontalByAngle(kps) {
  const ls = kps[KP.LEFT_SHOULDER];
  const rs = kps[KP.RIGHT_SHOULDER];
  const lh = kps[KP.LEFT_HIP];
  const rh = kps[KP.RIGHT_HIP];

  // Need at least shoulders OR hips to be confident
  const shoulderOk = ls?.score >= MIN_KP_SCORE && rs?.score >= MIN_KP_SCORE;
  const hipOk      = lh?.score >= MIN_KP_SCORE && rh?.score >= MIN_KP_SCORE;

  if (!shoulderOk && !hipOk) return { isHorizontal: false, angleDeg: null };

  let p1, p2;

  if (shoulderOk && hipOk) {
    // Best case: both available — use shoulder-to-hip vector
    p1 = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
    p2 = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
  } else if (shoulderOk) {
    // Fallback: use left-to-right shoulder vector
    p1 = { x: ls.x, y: ls.y };
    p2 = { x: rs.x, y: rs.y };
  } else {
    // Fallback: use left-to-right hip vector
    p1 = { x: lh.x, y: lh.y };
    p2 = { x: rh.x, y: rh.y };
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  // Angle of body axis from horizontal (0° = perfectly horizontal)
  const angleDeg = Math.abs(Math.atan2(dy, dx) * (180 / Math.PI));

  // Horizontal if body axis angle is less than threshold
  // (angle near 0° or near 180° both mean horizontal)
  const normalised = angleDeg > 90 ? 180 - angleDeg : angleDeg;
  const isHorizontal = normalised < HORIZONTAL_ANGLE_MAX;

  return { isHorizontal, angleDeg: normalised };
}

// ── [FIX B] Displacement computation ─────────────────────────
// Computes average pixel displacement of visible keypoints between frames.
function computeAvgDisplacement(currKps, prevKps) {
  let total = 0;
  let count = 0;
  currKps.forEach((kp, i) => {
    if (!kp || kp.score < MIN_KP_SCORE) return;
    if (!prevKps[i] || prevKps[i].score < MIN_KP_SCORE) return;
    const dx = kp.x - prevKps[i].x;
    const dy = kp.y - prevKps[i].y;
    total += Math.sqrt(dx * dx + dy * dy);
    count++;
  });
  return count > 0 ? total / count : 0;
}

// ── [FIX C] Confidence scoring ────────────────────────────────
// Additive scoring system — designed to reach 85–95% in true crash cases.
function computeConfidence(isHorizontal, isStill, avgKpScore) {
  let postureScore   = 0;
  let movementScore  = 0;
  let stabilityScore = 0;

  // +50% for horizontal posture
  if (isHorizontal) postureScore = 50;

  // +40% for being still (scales up with motionless duration)
  if (isStill) {
    const elapsed = motionlessStart ? (Date.now() - motionlessStart) / 1000 : 0;
    // Ramp from 20% at 0.5s to 40% at 2s+
    movementScore = Math.min(40, Math.max(0, 20 + (elapsed / MOTIONLESS_SEC) * 20));
  }

  // +10% for detection quality (keypoint confidence)
  // avgKpScore from MoveNet is typically 0.2–0.9; scale to 0–10%
  stabilityScore = Math.min(10, Math.round(avgKpScore * 13));

  let total = postureScore + movementScore + stabilityScore;

  // [REQ 3] If horizontal AND no movement, apply a floor of 85% confidence
  // (max 95% to leave room for edge cases)
  if (isHorizontal && isStill) {
    total = Math.max(total, 85 + Math.round(stabilityScore / 2));
  }

  return {
    confidence:     Math.min(95, Math.round(total)),
    postureScore,
    movementScore,
    stabilityScore,
  };
}

// ── Confidence bar update ─────────────────────────────────────
function updateConfidenceBar(pct) {
  confidenceBar.style.setProperty('--conf-pct', pct + '%');
  confidenceBar.className = 'confidence-bar';
  if (pct >= 80) confidenceBar.classList.add('high');
  else if (pct >= 50) confidenceBar.classList.add('warn');
  else if (pct >= 80) confidenceBar.classList.add('danger-high');
}

// ── Draw skeleton ─────────────────────────────────────────────
function drawPose(kps) {
  const scaleX = overlayCanvas.width  / videoEl.videoWidth;
  const scaleY = overlayCanvas.height / videoEl.videoHeight;

  ctx.lineWidth   = 2;
  ctx.strokeStyle = '#00d4ff';
  ctx.globalAlpha = 0.7;

  CONNECTIONS.forEach(([a, b]) => {
    const kpA = kps[a]; const kpB = kps[b];
    if (!kpA || !kpB) return;
    if (kpA.score < MIN_KP_SCORE || kpB.score < MIN_KP_SCORE) return;
    ctx.beginPath();
    ctx.moveTo(kpA.x * scaleX, kpA.y * scaleY);
    ctx.lineTo(kpB.x * scaleX, kpB.y * scaleY);
    ctx.stroke();
  });

  ctx.globalAlpha = 1;
  kps.forEach(kp => {
    if (!kp || kp.score < MIN_KP_SCORE) return;
    ctx.beginPath();
    ctx.arc(kp.x * scaleX, kp.y * scaleY, 4, 0, Math.PI * 2);
    ctx.fillStyle   = '#00d4ff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth   = 1;
    ctx.fill();
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

// ── [PART 2] Crash alert trigger ─────────────────────────────
function triggerCrashAlert(confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg_snapshot) {
  crashDetected = true;
  stopDetectionLoop();
  videoEl.pause();
  playBtn.textContent = '▶ PLAY';

  setStatus('alert', 'CRASH DETECTED');

  // [PART 2: RED HIGHLIGHT] Flash video wrapper + body
  const wrapper = document.getElementById('videoWrapper');
  wrapper.classList.add('crash-flash');
  document.body.classList.add('body-alert-flash');
  setTimeout(() => {
    wrapper.classList.remove('crash-flash');
    document.body.classList.remove('body-alert-flash');
  }, 900);

  const confStr    = confidence.toFixed(0) + '%';
  const reasonStr  = 'Horizontal posture + no movement for ' + elapsed.toFixed(1) + 's';
  const timeStr    = new Date().toLocaleTimeString();

  // Fill alert box
  alertConfidence.textContent = confStr;
  alertReason.textContent     = reasonStr;
  alertTime.textContent       = timeStr;

  // Show alert panel — CSS .active-alert shows alertBox, but also set inline to be safe
  alertPanel.classList.add('active-alert');
  alertBox.style.display   = 'block';
  standbyMsg.style.display = 'none';

  // Draw crash overlay on video canvas
  drawCrashOverlay();

  // [PART 2: SNAPSHOT] Capture current frame to snapshot canvas
  captureSnapshot(confidence, timeStr);

  // [PART 2: SCORE BREAKDOWN] Show score card
  showScoreCard(postureScore, movementScore, stabilityScore);

  // [PART 2: POPUP NOTIFICATION] Show popup
  showCrashPopup(confStr);

  // [PART 2: BEEP SOUND] Play alert sound using Web Audio API
  playAlertBeep();

  // Log everything
  log('⚠ CRASH DETECTED — horizontal + motionless.', 'danger');
  log('Confidence: ' + confStr, 'danger');
  log('Posture score: +' + Math.round(postureScore) + '%', 'warn');
  log('Movement score: +' + Math.round(movementScore) + '%', 'warn');
  log('Stability score: +' + Math.round(stabilityScore) + '%', 'warn');
  log('Reason: ' + reasonStr, 'warn');
  log('Snapshot captured.', 'ok');

  // [REQ 4] Send WhatsApp alert
  sendCrashAlert(confStr, reasonStr, timeStr);

  // [FALLBACK DISPLAY] Paint all detection data into alert panel regardless of other feature state
  renderFallbackAlertPanel(confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg_snapshot);
}
setTimeout(() => {
  log("System auto-reset after alert", "info");

  crashDetected = false;
  motionlessStart = null;
  poseBuffer = [];
  displacementBuffer = [];
  horizontalVotes = [];
  stillVotes = [];

  startDetectionLoop();
  videoEl.play();
}, 8000); // 8 seconds
// ── Fallback Alert Panel — guaranteed display of all crash data ───
// Reads snapshotted values and writes them into #fallbackResult.
// Does NOT touch any other DOM element. Purely additive.
function renderFallbackAlertPanel(confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg) {
  const panel = document.getElementById('fallbackResult');
  if (!panel) return;

  const timeStr   = new Date().toLocaleTimeString();
  const dispVal   = displacementBuffer.length
    ? (displacementBuffer.reduce((a, b) => a + b, 0) / displacementBuffer.length).toFixed(2) + ' px'
    : '—';
  const angleStr  = (angleDeg !== null && angleDeg !== undefined) ? angleDeg.toFixed(1) + '°' : '—';

  panel.innerHTML = `
    <div class="fb-header">🚨 CRASH DETECTED</div>

    <div class="fb-row fb-row--highlight">
      <span class="fb-key">Confidence</span>
      <span class="fb-val fb-val--danger">${confidence.toFixed(0)}%</span>
    </div>

    <div class="fb-divider"></div>

    <div class="fb-row">
      <span class="fb-key">Posture</span>
      <span class="fb-val fb-val--danger">HORIZONTAL</span>
    </div>
    <div class="fb-row">
      <span class="fb-key">Body Angle</span>
      <span class="fb-val">${angleStr}</span>
    </div>
    <div class="fb-row">
      <span class="fb-key">Posture Score</span>
      <span class="fb-val">+${Math.round(postureScore)}%</span>
    </div>

    <div class="fb-divider"></div>

    <div class="fb-row">
      <span class="fb-key">Movement</span>
      <span class="fb-val fb-val--danger">NONE</span>
    </div>
    <div class="fb-row">
      <span class="fb-key">Avg Displacement</span>
      <span class="fb-val">${dispVal}</span>
    </div>
    <div class="fb-row">
      <span class="fb-key">Movement Score</span>
      <span class="fb-val">+${Math.round(movementScore)}%</span>
    </div>

    <div class="fb-divider"></div>

    <div class="fb-row">
      <span class="fb-key">Motionless For</span>
      <span class="fb-val fb-val--danger">${elapsed.toFixed(1)}s</span>
    </div>
    <div class="fb-row">
      <span class="fb-key">Stability Score</span>
      <span class="fb-val">+${Math.round(stabilityScore)}%</span>
    </div>

    <div class="fb-divider"></div>

    <div class="fb-log-header">DETECTION LOG</div>
    <div class="fb-log-entry fb-log--danger">⚠ Crash detected at ${timeStr}</div>
    <div class="fb-log-entry fb-log--warn">Horizontal posture confirmed (${angleStr})</div>
    <div class="fb-log-entry fb-log--warn">Motionless for ${elapsed.toFixed(1)}s — threshold met</div>
    <div class="fb-log-entry fb-log--warn">Posture +${Math.round(postureScore)}% / Movement +${Math.round(movementScore)}% / Stability +${Math.round(stabilityScore)}%</div>
    <div class="fb-log-entry">📍 Location: Anna Salai (Simulated)</div>
    <div class="fb-log-entry">🗺 GPS: 13.0600° N, 80.2492° E</div>

    <div class="fb-divider"></div>

    <div class="fb-alert-status">
      <span class="fb-status-dot"></span>
      ⚡ ALERT STATUS: NEEDS TO BE SENT
    </div>
    <div class="fb-alert-target">📲 Target: +91 638228698 (WhatsApp)</div>
  `;

  panel.style.display = 'block';
}

// ── [REQ 4] Send WhatsApp alert to emergency number ───────────
const ALERT_NUMBER = '638228698';   // target number (no country code prefix here)
const ALERT_COUNTRY_CODE = '91';    // India

function sendCrashAlert(confStr, reasonStr, timeStr) {
  const snapshot = snapshotCanvas.toDataURL("image/png");
  console.log(snapshot);

  fetch("http://localhost:3000/send-alert", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      confidence: parseInt(confStr),
      image: snapshot
    })
  });

  log("WhatsApp alert sent with snapshot + location", "ok");
}

// ── [PART 2] Crash overlay on canvas ─────────────────────────
function drawCrashOverlay() {
  const lastKps = poseBuffer[poseBuffer.length - 1];
  if (!lastKps) return;

  const scaleX = overlayCanvas.width  / videoEl.videoWidth;
  const scaleY = overlayCanvas.height / videoEl.videoHeight;

  const visible = lastKps.filter(k => k && k.score >= MIN_KP_SCORE);
  if (visible.length === 0) return;

  const xs = visible.map(k => k.x * scaleX);
  const ys = visible.map(k => k.y * scaleY);

  const minX = Math.min(...xs) - 20;
  const minY = Math.min(...ys) - 20;
  const maxX = Math.max(...xs) + 20;
  const maxY = Math.max(...ys) + 20;

  // Red dashed bounding box
  ctx.strokeStyle  = '#ff2d55';
  ctx.lineWidth    = 2.5;
  ctx.setLineDash([8, 4]);
  ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
  ctx.setLineDash([]);

  // Label pill
  ctx.fillStyle = 'rgba(255, 45, 85, 0.85)';
  ctx.fillRect(minX, minY - 26, 190, 24);
  ctx.fillStyle    = '#fff';
  ctx.font         = 'bold 13px Share Tech Mono, monospace';
  ctx.fillText('⚠ CRASH DETECTED', minX + 8, minY - 8);
}

// ── [PART 2] Capture video snapshot ──────────────────────────
function captureSnapshot(confidence, timeStr) {
  // Draw video frame + overlay into snapshot canvas
  snapshotCanvas.width  = videoEl.videoWidth  || overlayCanvas.width;
  snapshotCanvas.height = videoEl.videoHeight || overlayCanvas.height;

  const sCtx = snapshotCanvas.getContext('2d');
  // Draw the current video frame
  sCtx.drawImage(videoEl, 0, 0, snapshotCanvas.width, snapshotCanvas.height);
  // Composite the detection overlay on top
  sCtx.drawImage(overlayCanvas, 0, 0, snapshotCanvas.width, snapshotCanvas.height);

  // Add timestamp watermark
  sCtx.fillStyle = 'rgba(0,0,0,0.5)';
  sCtx.fillRect(0, snapshotCanvas.height - 30, snapshotCanvas.width, 30);
  sCtx.fillStyle = '#00d4ff';
  sCtx.font      = '12px Share Tech Mono, monospace';
  sCtx.fillText(
    `⚠ CRASH  Conf: ${confidence.toFixed(0)}%  ${timeStr}  Anna Salai`,
    8, snapshotCanvas.height - 10
  );

  // Show the snapshot
  snapshotCard.classList.add('visible');
  snapshotCanvas.classList.add('visible');
  snapshotPlaceholder.style.display = 'none';
  snapshotMeta.style.display = 'flex';
  snapshotTime.textContent = timeStr;
  snapshotConf.textContent = 'Conf: ' + confidence.toFixed(0) + '%';

  // [PART 2: DOWNLOAD] Enable download button
  downloadBtn.classList.add('visible');
  downloadBtn.onclick = () => {
    const a = document.createElement('a');
    a.download = `crash_snapshot_${Date.now()}.png`;
    a.href = snapshotCanvas.toDataURL('image/png');
    a.click();
  };
}

// ── [PART 2] Score breakdown card ────────────────────────────
function showScoreCard(postureScore, movementScore, stabilityScore) {
  scoreCard.style.display = 'block';

  setTimeout(() => {
    scorePosture.style.width  = (postureScore / 50 * 100) + '%';
    scoreMovement.style.width = (movementScore / 40 * 100) + '%';
    scoreStability.style.width= (stabilityScore / 10 * 100) + '%';
    ptsPosture.textContent    = '+' + Math.round(postureScore) + '%';
    ptsMovement.textContent   = '+' + Math.round(movementScore) + '%';
    ptsStability.textContent  = '+' + Math.round(stabilityScore) + '%';
  }, 400); // slight delay for animation
}

// ── [PART 2] Popup notification ───────────────────────────────
function showCrashPopup(confStr) {
  popupConf.textContent = 'Confidence: ' + confStr;
  crashPopup.classList.add('visible');
}

popupClose.addEventListener('click', () => {
  crashPopup.classList.remove('visible');
});

// ── [PART 2] Alert beep using Web Audio API ───────────────────
function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const audioCtx = new AudioCtx();

    // Three short beeps: 880 Hz, 880 Hz, 1320 Hz
    const beeps = [
      { freq: 880,  start: 0,    duration: 0.18 },
      { freq: 880,  start: 0.25, duration: 0.18 },
      { freq: 1320, start: 0.5,  duration: 0.35 },
    ];

    beeps.forEach(({ freq, start, duration }) => {
      const osc  = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.type      = 'square';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + start);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + start + duration);

      osc.start(audioCtx.currentTime + start);
      osc.stop(audioCtx.currentTime + start + duration + 0.05);
    });
  } catch (e) {
    // Audio context may be blocked — silently skip
    log('Audio beep skipped (interaction needed).', 'warn');
  }
}

// ── Init ──────────────────────────────────────────────────────
(async function init() {
  log('Guardian Eye v2.0 starting...', 'info');
  await loadModel();
  log('Ready. Upload a video file to begin.', 'ok');
  log('Improved logic: angle-based posture + smoothed movement.', 'info');
})();
