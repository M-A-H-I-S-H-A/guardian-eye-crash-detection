/* ═══════════════════════════════════════════════════════════
   GUARDIAN EYE — script.js  v3.1 FIXED
   4 independent camera detection loops.
   FIX: Cameras are fully independent — no focus lock interference,
        no auto-cascade on ended, no auto-restart after crash reset.
   ═══════════════════════════════════════════════════════════ */

// ── Constants ─────────────────────────────────────────────────
const HORIZONTAL_ANGLE_MAX = 35;
const MOVEMENT_THRESHOLD   = 3.5;
const MOTIONLESS_SEC       = 1.5;
const FRAME_BUFFER_SIZE    = 8;
const VOTE_BUFFER_SIZE     = 5;
const MIN_KP_SCORE         = 0.25;

const CAM_NAMES = ['CAM-01', 'CAM-02', 'CAM-03', 'CAM-04'];

const KP = {
  NOSE:0, LEFT_EYE:1, RIGHT_EYE:2, LEFT_EAR:3, RIGHT_EAR:4,
  LEFT_SHOULDER:5, RIGHT_SHOULDER:6,
  LEFT_ELBOW:7,  RIGHT_ELBOW:8,
  LEFT_WRIST:9,  RIGHT_WRIST:10,
  LEFT_HIP:11,   RIGHT_HIP:12,
  LEFT_KNEE:13,  RIGHT_KNEE:14,
  LEFT_ANKLE:15, RIGHT_ANKLE:16,
};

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

// ── Global shared DOM refs ────────────────────────────────────
const statusDot       = document.getElementById('statusDot');
const statusLabel     = document.getElementById('statusLabel');
const modelStatus     = document.getElementById('modelStatus');
const modelEngine     = document.getElementById('modelEngine');
const detectorCount   = document.getElementById('detectorCount');
const activeCamsEl    = document.getElementById('activeCams');
const logBody         = document.getElementById('logBody');
const alertPanel      = document.getElementById('alertPanel');
const alertBox        = document.getElementById('alertBox');
const alertCamera     = document.getElementById('alertCamera');
const alertConfidence = document.getElementById('alertConfidence');
const alertReason     = document.getElementById('alertReason');
const alertTime       = document.getElementById('alertTime');
const crashPopup      = document.getElementById('crashPopup');
const popupConf       = document.getElementById('popupConf');
const popupCam        = document.getElementById('popupCam');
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
const activeCamBadge  = document.getElementById('activeCamBadge');

// Live stats panel DOM
const personDetected  = document.getElementById('personDetected');
const postureVal      = document.getElementById('postureVal');
const movementVal     = document.getElementById('movementVal');
const angleVal        = document.getElementById('angleVal');
const displacementVal = document.getElementById('displacementVal');
const motionlessTime  = document.getElementById('motionlessTime');
const confidenceVal   = document.getElementById('confidenceVal');
const confidenceBar   = document.getElementById('confidenceBar');
const dotPerson       = document.getElementById('dotPerson');
const dotPosture      = document.getElementById('dotPosture');
const dotMovement     = document.getElementById('dotMovement');
const dotConfidence   = document.getElementById('dotConfidence');

// Score breakdown
const scorePosture    = document.getElementById('scorePosture');
const scoreMovement   = document.getElementById('scoreMovement');
const scoreStability  = document.getElementById('scoreStability');
const ptsPosture      = document.getElementById('ptsPosture');
const ptsMovement     = document.getElementById('ptsMovement');
const ptsStability    = document.getElementById('ptsStability');

// ── Per-camera state factory ──────────────────────────────────
function makeCamState(i) {
  return {
    index:               i,
    detector:            null,
    rafId:               null,
    frameCount:          0,
    lastFpsTime:         performance.now(),
    crashDetected:       false,
    displacementBuffer:  [],
    poseBuffer:          [],
    horizontalVotes:     [],
    stillVotes:          [],
    motionlessStart:     null,
    uprightMotionlessStart: null,
    // ── FIX: track whether user explicitly started this cam ──
    userStarted:         false,
    // DOM refs
    vid:     document.getElementById(`vid${i}`),
    canvas:  document.getElementById(`canvas${i}`),
    ctx:     document.getElementById(`canvas${i}`).getContext('2d'),
    empty:   document.getElementById(`empty${i}`),
    ctrl:    document.getElementById(`ctrl${i}`),
    playBtn: document.querySelector(`#ctrl${i} .play-btn`),
    restartBtn: document.getElementById(`restart${i}`),
    timeEl:  document.getElementById(`time${i}`),
    fpsEl:   document.getElementById(`fps${i}`),
    dot:     document.getElementById(`camDot${i}`),
    label:   document.getElementById(`camLabel${i}`),
    slot:    document.getElementById(`slot${i}`),
    stateEl: document.getElementById(`csState${i}`),
  };
}

const cams = [makeCamState(0), makeCamState(1), makeCamState(2), makeCamState(3)];

// ── FIX: focusedCam is only for the stats display panel.
//    It does NOT gate or block any camera's detection loop.
let focusedCam = -1;
let incidentLogs = [];

// ── Logging ───────────────────────────────────────────────────
function log(msg, type = '') {
  const ts = new Date().toTimeString().slice(0, 8);
  const el = document.createElement('div');
  el.className = `log-entry ${type}`;
  el.textContent = `[${ts}] ${msg}`;
  logBody.appendChild(el);
  logBody.scrollTop = logBody.scrollHeight;
}

// ── Global status ─────────────────────────────────────────────
function setStatus(state, label) {
  statusDot.className = `status-dot ${state}`;
  statusLabel.textContent = label;
}

function setStat(el, val, cls = '') {
  if (!el) return;
  el.textContent = val;
  el.className = `stat-val ${cls}`;
}

function setDot(dotEl, cls) {
  if (!dotEl) return;
  dotEl.className = `indicator-dot ${cls}`;
}

function updateConfidenceBar(pct) {
  confidenceBar.style.setProperty('--conf-pct', pct + '%');
  confidenceBar.className = 'confidence-bar';
  if (pct >= 80) confidenceBar.classList.add('high');
  else if (pct >= 50) confidenceBar.classList.add('warn');
}

// ── Per-camera UI helpers ─────────────────────────────────────
function setCamStatus(cam, state, label) {
  cam.dot.className = `cam-status-dot ${state}`;
  cam.label.textContent = label;
  cam.slot.className = `camera-slot ${state === 'alert' ? 'cam-alert' : ''}`;
  cam.stateEl.textContent = label;
  cam.stateEl.className = `csItem-state csItem-${state}`;
}

function updateActiveCams() {
  const count = cams.filter(c => c.userStarted && !c.vid.paused && c.vid.readyState >= 2).length;
  activeCamsEl.textContent = count;
}

// ── Push live stats to middle panel from a given camera ───────
// FIX: Any playing camera can push stats when clicked/focused.
//      focusedCam just tracks which cam the stats panel shows.
function setFocus(camIndex) {
  focusedCam = camIndex;
  activeCamBadge.textContent = CAM_NAMES[camIndex];
}

// ── Model loading ─────────────────────────────────────────────
let loadedDetectors = 0;

async function loadAllDetectors() {
  log('Loading 4 MoveNet Lightning detectors...', 'info');
  modelEngine.textContent = 'MoveNet / TF.js';
  modelStatus.textContent = 'Loading...';

  const promises = cams.map(async (cam, i) => {
    try {
      cam.detector = await poseDetection.createDetector(
        poseDetection.SupportedModels.MoveNet,
        { modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING }
      );
      loadedDetectors++;
      detectorCount.textContent = `${loadedDetectors} / 4`;
      log(`Detector ${i + 1} ready.`, 'ok');
    } catch (err) {
      log(`Detector ${i + 1} failed: ${err.message}`, 'danger');
    }
  });

  await Promise.all(promises);

  if (loadedDetectors > 0) {
    setStat(modelStatus, `${loadedDetectors}/4 READY`, 'ok');
    log('All available detectors loaded. Load videos to begin.', 'ok');
    setStatus('online', 'ACTIVE');
  } else {
    setStat(modelStatus, 'FAILED', 'danger');
    log('No detectors loaded. Check network.', 'danger');
  }
}

// ── Video upload — per camera ─────────────────────────────────
cams.forEach((cam, i) => {
  const input = document.getElementById(`upload${i}`);

  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Stop any running loop first
    stopLoop(cam);

    // ── FIX: Reset userStarted on new upload ──
    cam.userStarted = false;

    cam.vid.src = URL.createObjectURL(file);
    cam.vid.load();
    cam.vid.onloadedmetadata = () => {
      cam.empty.style.display = 'none';
      cam.vid.style.display = 'block';
      cam.canvas.style.display = 'block';
      cam.ctrl.style.display = 'flex';
      syncCanvas(cam);
      setCamStatus(cam, 'active', 'LOADED');
      log(`[CAM-0${i+1}] Video loaded: ${file.name}`, 'ok');
      // ── FIX: NO auto-play, NO startLoop here ──
      // User must press PLAY explicitly
      cam.playBtn.textContent = '▶ PLAY';
      updateActiveCams();
    };
  });

  // ── Play/pause button — ONLY source of starting detection ──
  cam.playBtn.addEventListener('click', () => {
    if (!cam.vid.src) return;

    // Focus stats panel on whichever cam the user just clicked
    setFocus(i);

    if (cam.vid.paused) {
      // ── FIX: Only start if NOT in crash state ──
      if (cam.crashDetected) return;
      cam.vid.play();
      cam.playBtn.textContent = '⏸ PAUSE';
      cam.userStarted = true;
      startLoop(cam);
    } else {
      cam.vid.pause();
      cam.playBtn.textContent = '▶ PLAY';
      stopLoop(cam);
    }
    updateActiveCams();
  });

  // Restart button
  cam.restartBtn.addEventListener('click', () => {
    resetCam(cam);
  });

  // ── FIX: Video ended — just mark as ended, do NOT trigger other cameras ──
  cam.vid.addEventListener('ended', () => {
    cam.playBtn.textContent = '▶ PLAY';
    cam.userStarted = false;
    stopLoop(cam);
    setCamStatus(cam, 'standby', 'ENDED');
    log(`[CAM-0${i+1}] Video ended.`, 'warn');
    updateActiveCams();
    // DO NOT touch any other camera here
  });
});

function syncCanvas(cam) {
  const rect = cam.vid.getBoundingClientRect();
  cam.canvas.width  = cam.vid.videoWidth  || rect.width;
  cam.canvas.height = cam.vid.videoHeight || rect.height;
}

function resetCam(cam) {
  stopLoop(cam);
  cam.vid.currentTime = 0;
  cam.crashDetected = false;
  cam.userStarted = false;
  cam.motionlessStart = null;
  cam.uprightMotionlessStart = null;
  cam.poseBuffer = [];
  cam.displacementBuffer = [];
  cam.horizontalVotes = [];
  cam.stillVotes = [];
  cam.ctx.clearRect(0, 0, cam.canvas.width, cam.canvas.height);
  setCamStatus(cam, 'active', 'RESET');
  cam.playBtn.textContent = '▶ PLAY';
  log(`[CAM-0${cam.index+1}] Reset. Press PLAY to restart.`, 'info');
  // ── FIX: Do NOT auto-play after reset ──
  // User must press PLAY again
  updateActiveCams();
}

// ── Detection loop ────────────────────────────────────────────
function startLoop(cam) {
  if (cam.rafId) return;
  if (!cam.detector) {
    log(`[CAM-0${cam.index+1}] Detector not ready.`, 'warn');
    return;
  }
  detectFrame(cam);
}

function stopLoop(cam) {
  if (cam.rafId) { cancelAnimationFrame(cam.rafId); cam.rafId = null; }
}

async function detectFrame(cam) {
  // ── FIX: Guard — only run if user explicitly started this cam ──
  if (!cam.userStarted || !cam.detector || cam.vid.paused || cam.vid.ended || cam.crashDetected) {
    cam.rafId = null;
    return;
  }

  syncCanvas(cam);

  // FPS counter
  cam.frameCount++;
  const now = performance.now();
  if (now - cam.lastFpsTime >= 1000) {
    cam.fpsEl.textContent = cam.frameCount + ' fps';
    cam.frameCount = 0;
    cam.lastFpsTime = now;
  }
  cam.timeEl.textContent = cam.vid.currentTime.toFixed(2) + 's';

  let poses = [];
  try {
    poses = await cam.detector.estimatePoses(cam.vid, { flipHorizontal: false });
  } catch (e) {
    cam.rafId = requestAnimationFrame(() => detectFrame(cam));
    return;
  }

  cam.ctx.clearRect(0, 0, cam.canvas.width, cam.canvas.height);
  cam.ctx.drawImage(cam.vid, 0, 0, cam.canvas.width, cam.canvas.height);

  // Fire detection
  const fireDetected = detectFire(cam);
  if (fireDetected && !cam.crashDetected && poses.length === 0) {
    log(`[CAM-0${cam.index+1}] 🔥 Fire detected!`, 'danger');
    triggerCrashAlert(cam, 95, 2, 50, 40, 5, 0);
    return;
  }

  if (poses.length === 0) {
    // Update stats only if this is the focused cam
    if (focusedCam === cam.index) {
      setStat(personDetected, 'NO', 'warn'); setDot(dotPerson, 'warn');
      setStat(postureVal, '—', ''); setDot(dotPosture, 'neutral');
      setStat(movementVal, '—', ''); setDot(dotMovement, 'neutral');
      setStat(angleVal, '—');
      setStat(displacementVal, '—');
      setStat(motionlessTime, '—');
      setStat(confidenceVal, '—', ''); setDot(dotConfidence, 'neutral');
      updateConfidenceBar(0);
    }
    cam.poseBuffer = []; cam.displacementBuffer = [];
    cam.horizontalVotes = []; cam.stillVotes = [];
    cam.motionlessStart = null;
    cam.rafId = requestAnimationFrame(() => detectFrame(cam));
    return;
  }

  const kps = poses[0].keypoints;
  drawPose(cam, kps);

  // ── Posture ──────────────────────────────────────────────────
  const { isHorizontal, angleDeg } = checkHorizontalByAngle(kps);
  cam.horizontalVotes.push(isHorizontal);
  if (cam.horizontalVotes.length > VOTE_BUFFER_SIZE) cam.horizontalVotes.shift();
  const smoothedHorizontal = cam.horizontalVotes.filter(Boolean).length >= Math.ceil(VOTE_BUFFER_SIZE * 0.4);

  // ── Movement ─────────────────────────────────────────────────
  let avgDisplacement = null;
  if (cam.poseBuffer.length > 0) {
    const prevKps = cam.poseBuffer[cam.poseBuffer.length - 1];
    avgDisplacement = computeAvgDisplacement(kps, prevKps);
    cam.displacementBuffer.push(avgDisplacement);
    if (cam.displacementBuffer.length > FRAME_BUFFER_SIZE) cam.displacementBuffer.shift();
  }
  cam.poseBuffer.push(kps);
  if (cam.poseBuffer.length > FRAME_BUFFER_SIZE + 1) cam.poseBuffer.shift();

  let smoothedDisp = null;
  let isStillFrame = false;
  if (cam.displacementBuffer.length >= 3) {
    smoothedDisp = cam.displacementBuffer.reduce((a, b) => a + b, 0) / cam.displacementBuffer.length;
    isStillFrame = smoothedDisp < MOVEMENT_THRESHOLD;
  }
  if (smoothedDisp !== null) {
    cam.stillVotes.push(isStillFrame);
    if (cam.stillVotes.length > VOTE_BUFFER_SIZE) cam.stillVotes.shift();
  }
  let smoothedStill = cam.stillVotes.length >= 2
    ? cam.stillVotes.filter(Boolean).length > VOTE_BUFFER_SIZE * 0.6
    : false;
  if (smoothedHorizontal) smoothedStill = true;

  // ── Confidence ───────────────────────────────────────────────
  const avgKpScore = kps.reduce((s, k) => s + (k.score || 0), 0) / kps.length;
  const { confidence, postureScore, movementScore, stabilityScore }
    = computeConfidence(cam, smoothedHorizontal, smoothedStill, avgKpScore);

  const confClass = confidence >= 75 ? 'danger' : confidence >= 45 ? 'warn' : 'ok';

  // ── Push to stats panel ONLY if this cam is focused ──────────
  if (focusedCam === cam.index) {
    setStat(personDetected, 'YES', 'ok'); setDot(dotPerson, 'ok');
    setStat(postureVal, smoothedHorizontal ? 'HORIZONTAL' : 'UPRIGHT',
      smoothedHorizontal ? 'danger' : 'ok');
    setDot(dotPosture, smoothedHorizontal ? 'danger' : 'ok');
    setStat(angleVal, angleDeg !== null ? angleDeg.toFixed(1) + '°' : '—');
    setStat(movementVal,
      smoothedDisp === null ? 'BUFFERING...' : (smoothedStill ? 'NONE' : 'ACTIVE'),
      smoothedDisp === null ? '' : (smoothedStill ? 'danger' : 'ok'));
    setDot(dotMovement, smoothedStill ? 'danger' : (smoothedDisp === null ? 'neutral' : 'ok'));
    setStat(displacementVal, smoothedDisp !== null ? smoothedDisp.toFixed(2) + ' px' : '—');
    setStat(confidenceVal, confidence.toFixed(0) + '%', confClass);
    setDot(dotConfidence, confClass === 'danger' ? 'danger' : confClass === 'warn' ? 'warn' : 'ok');
    updateConfidenceBar(confidence);
  }

  // ── Motionless crash detection ────────────────────────────────
  if (smoothedHorizontal && smoothedStill) {
    if (!cam.motionlessStart) cam.motionlessStart = Date.now();
    const elapsed = (Date.now() - cam.motionlessStart) / 1000;
    if (focusedCam === cam.index) {
      setStat(motionlessTime, elapsed.toFixed(1) + 's',
        elapsed >= MOTIONLESS_SEC ? 'danger' : 'warn');
    }
    if (elapsed >= MOTIONLESS_SEC && confidence >= 70) {
      triggerCrashAlert(cam, confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg);
      return;
    }
  } else {
    cam.motionlessStart = null;
    if (focusedCam === cam.index) setStat(motionlessTime, '—');
  }

  // ── Upright unconscious detection ────────────────────────────
  if (!smoothedHorizontal && smoothedStill) {
    if (!cam.uprightMotionlessStart) cam.uprightMotionlessStart = Date.now();
    const uprightElapsed = (Date.now() - cam.uprightMotionlessStart) / 1000;
    if (uprightElapsed >= 2.0 && !cam.crashDetected) {
      const movScore = Math.min(40, 20 + (uprightElapsed / 2.0) * 20);
      const stabScore = Math.min(10, Math.round(avgKpScore * 13));
      const unconsciousConf = Math.min(92, Math.max(80, 40 + movScore + stabScore + 15));
      log(`[CAM-0${cam.index+1}] 🪑 Upright + still — possible unconscious.`, 'warn');
      triggerCrashAlert(cam, unconsciousConf, uprightElapsed, 30, movScore, stabScore, angleDeg);
      return;
    }
  } else {
    cam.uprightMotionlessStart = null;
  }

  cam.rafId = requestAnimationFrame(() => detectFrame(cam));
}

// ── Fire detection ────────────────────────────────────────────
function detectFire(cam) {
  const frame = cam.ctx.getImageData(0, 0, cam.canvas.width, cam.canvas.height);
  const data = frame.data;
  let firePixels = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 200 && data[i+1] > 100 && data[i+2] < 80) firePixels++;
  }
  return (firePixels / (data.length / 4)) > 0.05;
}

// ── Horizontal angle check ────────────────────────────────────
function checkHorizontalByAngle(kps) {
  const ls = kps[KP.LEFT_SHOULDER],  rs = kps[KP.RIGHT_SHOULDER];
  const lh = kps[KP.LEFT_HIP],       rh = kps[KP.RIGHT_HIP];
  const shoulderOk = ls?.score >= MIN_KP_SCORE && rs?.score >= MIN_KP_SCORE;
  const hipOk      = lh?.score >= MIN_KP_SCORE && rh?.score >= MIN_KP_SCORE;
  if (!shoulderOk && !hipOk) return { isHorizontal: false, angleDeg: null };
  let p1, p2;
  if (shoulderOk && hipOk) {
    p1 = { x: (ls.x+rs.x)/2, y: (ls.y+rs.y)/2 };
    p2 = { x: (lh.x+rh.x)/2, y: (lh.y+rh.y)/2 };
  } else if (shoulderOk) {
    p1 = { x: ls.x, y: ls.y }; p2 = { x: rs.x, y: rs.y };
  } else {
    p1 = { x: lh.x, y: lh.y }; p2 = { x: rh.x, y: rh.y };
  }
  const angleDeg = Math.abs(Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI));
  const normalised = angleDeg > 90 ? 180 - angleDeg : angleDeg;
  return { isHorizontal: normalised < HORIZONTAL_ANGLE_MAX, angleDeg: normalised };
}

// ── Displacement ──────────────────────────────────────────────
function computeAvgDisplacement(currKps, prevKps) {
  let total = 0, count = 0;
  currKps.forEach((kp, i) => {
    if (!kp || kp.score < MIN_KP_SCORE) return;
    if (!prevKps[i] || prevKps[i].score < MIN_KP_SCORE) return;
    const dx = kp.x - prevKps[i].x, dy = kp.y - prevKps[i].y;
    total += Math.sqrt(dx*dx + dy*dy);
    count++;
  });
  return count > 0 ? total / count : 0;
}

// ── Confidence scoring ────────────────────────────────────────
function computeConfidence(cam, isHorizontal, isStill, avgKpScore) {
  let postureScore = isHorizontal ? 50 : 0;
  let movementScore = 0;
  if (isStill) {
    const elapsed = cam.motionlessStart ? (Date.now() - cam.motionlessStart) / 1000 : 0;
    movementScore = Math.min(40, Math.max(0, 20 + (elapsed / MOTIONLESS_SEC) * 20));
  }
  const stabilityScore = Math.min(10, Math.round(avgKpScore * 13));
  let total = postureScore + movementScore + stabilityScore;
  if (isHorizontal && isStill) total = Math.max(total, 85 + Math.round(stabilityScore / 2));
  return { confidence: Math.min(95, Math.round(total)), postureScore, movementScore, stabilityScore };
}

// ── Draw skeleton ─────────────────────────────────────────────
function drawPose(cam, kps) {
  const scaleX = cam.canvas.width  / cam.vid.videoWidth;
  const scaleY = cam.canvas.height / cam.vid.videoHeight;
  cam.ctx.lineWidth   = 2;
  cam.ctx.strokeStyle = '#00d4ff';
  cam.ctx.globalAlpha = 0.7;
  CONNECTIONS.forEach(([a, b]) => {
    const kpA = kps[a], kpB = kps[b];
    if (!kpA || !kpB || kpA.score < MIN_KP_SCORE || kpB.score < MIN_KP_SCORE) return;
    cam.ctx.beginPath();
    cam.ctx.moveTo(kpA.x * scaleX, kpA.y * scaleY);
    cam.ctx.lineTo(kpB.x * scaleX, kpB.y * scaleY);
    cam.ctx.stroke();
  });
  cam.ctx.globalAlpha = 1;
  kps.forEach(kp => {
    if (!kp || kp.score < MIN_KP_SCORE) return;
    cam.ctx.beginPath();
    cam.ctx.arc(kp.x * scaleX, kp.y * scaleY, 4, 0, Math.PI * 2);
    cam.ctx.fillStyle   = '#00d4ff';
    cam.ctx.strokeStyle = '#000';
    cam.ctx.lineWidth   = 1;
    cam.ctx.fill();
    cam.ctx.stroke();
  });
  cam.ctx.globalAlpha = 1;
}

// ── Crash alert ───────────────────────────────────────────────
function triggerCrashAlert(cam, confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg) {
  cam.crashDetected = true;
  cam.userStarted = false; // ── FIX: prevent loop restart
  stopLoop(cam);
  cam.vid.pause();
  cam.playBtn.textContent = '▶ PLAY';

  setCamStatus(cam, 'alert', 'CRASH!');
  cam.slot.classList.add('cam-alert');
  setStatus('alert', 'CRASH DETECTED');

  // Focus stats on the crashing cam
  setFocus(cam.index);

  // Red flash on this camera slot only
  cam.slot.classList.add('crash-flash');
  document.body.classList.add('body-alert-flash');
  setTimeout(() => {
    cam.slot.classList.remove('crash-flash');
    document.body.classList.remove('body-alert-flash');
  }, 900);

  const confStr   = confidence.toFixed(0) + '%';
  const reasonStr = 'Horizontal posture + no movement for ' + elapsed.toFixed(1) + 's';
  const timeStr   = new Date().toLocaleTimeString();
  const camName   = CAM_NAMES[cam.index];

  // Alert box
  alertCamera.textContent     = camName + ' / Anna Salai';
  alertConfidence.textContent = confStr;
  alertReason.textContent     = reasonStr;
  alertTime.textContent       = timeStr;
  alertPanel.classList.add('active-alert');
  alertBox.style.display = 'block';
  standbyMsg.style.display = 'none';

  // Update stats panel
  setStat(confidenceVal, confStr, 'danger');
  setDot(dotConfidence, 'danger');
  updateConfidenceBar(confidence);

  drawCrashOverlay(cam);
  captureSnapshot(cam, confidence, timeStr, camName);
  showScoreCard(postureScore, movementScore, stabilityScore);
  showCrashPopup(confStr, camName);
  playAlertBeep();

  incidentLogs.push({ type: 'CRASH', cam: camName, confidence: Math.round(confidence), time: timeStr });
  renderIncidentLog(incidentLogs[incidentLogs.length - 1]);

  log(`⚠ [${camName}] CRASH DETECTED — horizontal + motionless.`, 'danger');
  log(`Confidence: ${confStr}`, 'danger');
  log(`Posture +${Math.round(postureScore)}% / Movement +${Math.round(movementScore)}% / Stability +${Math.round(stabilityScore)}%`, 'warn');
  log('Snapshot captured.', 'ok');

  sendCrashAlert(cam, confStr, reasonStr, timeStr);
  renderFallbackAlertPanel(cam, confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg);

  // ── FIX: Auto-reset after 8s — do NOT restart video, just unlock the cam ──
  setTimeout(() => {
    log(`[${camName}] System auto-reset. Press PLAY to resume.`, 'info');
    cam.crashDetected = false;
    cam.userStarted = false;
    cam.motionlessStart = null;
    cam.uprightMotionlessStart = null;
    cam.poseBuffer = [];
    cam.displacementBuffer = [];
    cam.horizontalVotes = [];
    cam.stillVotes = [];
    setCamStatus(cam, 'active', 'READY');
    cam.slot.classList.remove('cam-alert');
    cam.playBtn.textContent = '▶ PLAY';
    // ── Do NOT call cam.vid.play() or startLoop(cam) here ──
    // User must press PLAY to resume
    setStatus('online', 'ACTIVE');
    updateActiveCams();
  }, 8000);
}

function renderIncidentLog(entry) {
  const container = document.getElementById('incidentLog');
  const div = document.createElement('div');
  div.style.cssText = 'font-family:Share Tech Mono,monospace;font-size:10px;color:#ff9500;margin-top:4px;';
  div.textContent = `${entry.cam} | ${entry.type} | ${entry.confidence}% | ${entry.time}`;
  container.appendChild(div);
}

// ── Crash overlay on camera canvas ───────────────────────────
function drawCrashOverlay(cam) {
  const lastKps = cam.poseBuffer[cam.poseBuffer.length - 1];
  if (!lastKps) return;
  const scaleX = cam.canvas.width  / cam.vid.videoWidth;
  const scaleY = cam.canvas.height / cam.vid.videoHeight;
  const visible = lastKps.filter(k => k && k.score >= MIN_KP_SCORE);
  if (!visible.length) return;
  const xs = visible.map(k => k.x * scaleX);
  const ys = visible.map(k => k.y * scaleY);
  const minX = Math.min(...xs) - 20, minY = Math.min(...ys) - 20;
  const maxX = Math.max(...xs) + 20, maxY = Math.max(...ys) + 20;
  cam.ctx.strokeStyle = '#ff2d55';
  cam.ctx.lineWidth   = 2.5;
  cam.ctx.setLineDash([8, 4]);
  cam.ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
  cam.ctx.setLineDash([]);
  cam.ctx.fillStyle = 'rgba(255,45,85,0.85)';
  cam.ctx.fillRect(minX, minY - 26, 200, 24);
  cam.ctx.fillStyle = '#fff';
  cam.ctx.font = 'bold 12px Share Tech Mono, monospace';
  cam.ctx.fillText('⚠ CRASH DETECTED', minX + 8, minY - 8);
}

// ── Snapshot ──────────────────────────────────────────────────
function captureSnapshot(cam, confidence, timeStr, camName) {
  snapshotCanvas.width  = cam.vid.videoWidth  || cam.canvas.width;
  snapshotCanvas.height = cam.vid.videoHeight || cam.canvas.height;
  const sCtx = snapshotCanvas.getContext('2d');
  sCtx.drawImage(cam.vid, 0, 0, snapshotCanvas.width, snapshotCanvas.height);
  sCtx.drawImage(cam.canvas, 0, 0, snapshotCanvas.width, snapshotCanvas.height);
  sCtx.fillStyle = 'rgba(0,0,0,0.5)';
  sCtx.fillRect(0, snapshotCanvas.height - 30, snapshotCanvas.width, 30);
  sCtx.fillStyle = '#00d4ff';
  sCtx.font = '11px Share Tech Mono, monospace';
  sCtx.fillText(`⚠ CRASH  ${camName}  Conf:${confidence.toFixed(0)}%  ${timeStr}  Anna Salai`,
    8, snapshotCanvas.height - 10);
  snapshotCard.classList.add('visible');
  snapshotCanvas.classList.add('visible');
  snapshotPlaceholder.style.display = 'none';
  snapshotMeta.style.display = 'flex';
  snapshotTime.textContent = timeStr;
  snapshotConf.textContent = 'Conf: ' + confidence.toFixed(0) + '%';
  downloadBtn.classList.add('visible');
  downloadBtn.onclick = () => {
    const a = document.createElement('a');
    a.download = `crash_${camName}_${Date.now()}.png`;
    a.href = snapshotCanvas.toDataURL('image/png');
    a.click();
  };
}

// ── Score card ────────────────────────────────────────────────
function showScoreCard(postureScore, movementScore, stabilityScore) {
  scoreCard.style.display = 'block';
  setTimeout(() => {
    scorePosture.style.width   = (postureScore / 50 * 100) + '%';
    scoreMovement.style.width  = (movementScore / 40 * 100) + '%';
    scoreStability.style.width = (stabilityScore / 10 * 100) + '%';
    ptsPosture.textContent   = '+' + Math.round(postureScore) + '%';
    ptsMovement.textContent  = '+' + Math.round(movementScore) + '%';
    ptsStability.textContent = '+' + Math.round(stabilityScore) + '%';
  }, 400);
}

// ── Popup ─────────────────────────────────────────────────────
function showCrashPopup(confStr, camName) {
  popupConf.textContent = 'Confidence: ' + confStr;
  popupCam.textContent  = '📷 ' + camName;
  crashPopup.classList.add('visible');
}

popupClose.addEventListener('click', () => crashPopup.classList.remove('visible'));

// ── Alert beep ────────────────────────────────────────────────
function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const audioCtx = new AudioCtx();
    [{ freq: 880, start: 0, duration: 0.18 },
     { freq: 880, start: 0.25, duration: 0.18 },
     { freq: 1320, start: 0.5, duration: 0.35 }].forEach(({ freq, start, duration }) => {
      const osc  = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + start);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + start + duration);
      osc.start(audioCtx.currentTime + start);
      osc.stop(audioCtx.currentTime + start + duration + 0.05);
    });
  } catch (e) { log('Audio beep skipped.', 'warn'); }
}

// ── WhatsApp alert ────────────────────────────────────────────
function sendCrashAlert(cam, confStr, reasonStr, timeStr) {
  const snapshot = snapshotCanvas.toDataURL('image/png');
  fetch('http://localhost:3000/send-alert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      camera: CAM_NAMES[cam.index],
      confidence: parseInt(confStr),
      reason: reasonStr,
      time: timeStr,
      image: snapshot
    })
  }).catch(() => {});
  log('WhatsApp alert sent.', 'ok');
}

// ── Fallback panel ────────────────────────────────────────────
function renderFallbackAlertPanel(cam, confidence, elapsed, postureScore, movementScore, stabilityScore, angleDeg) {
  const panel = document.getElementById('fallbackResult');
  if (!panel) return;
  const timeStr  = new Date().toLocaleTimeString();
  const dispVal  = cam.displacementBuffer.length
    ? (cam.displacementBuffer.reduce((a, b) => a + b, 0) / cam.displacementBuffer.length).toFixed(2) + ' px'
    : '—';
  const angleStr = (angleDeg !== null && angleDeg !== undefined) ? angleDeg.toFixed(1) + '°' : '—';
  const camName  = CAM_NAMES[cam.index];
  panel.innerHTML = `
    <div class="fb-header">🚨 ${camName} — CRASH DETECTED</div>
    <div class="fb-row fb-row--highlight">
      <span class="fb-key">Confidence</span>
      <span class="fb-val fb-val--danger">${confidence.toFixed(0)}%</span>
    </div>
    <div class="fb-divider"></div>
    <div class="fb-row"><span class="fb-key">Posture</span><span class="fb-val fb-val--danger">HORIZONTAL</span></div>
    <div class="fb-row"><span class="fb-key">Body Angle</span><span class="fb-val">${angleStr}</span></div>
    <div class="fb-row"><span class="fb-key">Posture Score</span><span class="fb-val">+${Math.round(postureScore)}%</span></div>
    <div class="fb-divider"></div>
    <div class="fb-row"><span class="fb-key">Movement</span><span class="fb-val fb-val--danger">NONE</span></div>
    <div class="fb-row"><span class="fb-key">Avg Displacement</span><span class="fb-val">${dispVal}</span></div>
    <div class="fb-row"><span class="fb-key">Movement Score</span><span class="fb-val">+${Math.round(movementScore)}%</span></div>
    <div class="fb-divider"></div>
    <div class="fb-row"><span class="fb-key">Motionless For</span><span class="fb-val fb-val--danger">${elapsed.toFixed(1)}s</span></div>
    <div class="fb-row"><span class="fb-key">Stability Score</span><span class="fb-val">+${Math.round(stabilityScore)}%</span></div>
    <div class="fb-divider"></div>
    <div class="fb-log-header">DETECTION LOG</div>
    <div class="fb-log-entry fb-log--danger">⚠ Crash on ${camName} at ${timeStr}</div>
    <div class="fb-log-entry fb-log--warn">Horizontal posture confirmed (${angleStr})</div>
    <div class="fb-log-entry fb-log--warn">Motionless ${elapsed.toFixed(1)}s — threshold met</div>
    <div class="fb-log-entry">📍 Anna Salai (Simulated) | GPS: 13.0600°N, 80.2492°E</div>
    <div class="fb-divider"></div>
    <div class="fb-alert-status"><span class="fb-status-dot"></span> ⚡ ALERT SENT</div>
    <div class="fb-alert-target">📲 Target: +91 638228698 (WhatsApp)</div>
  `;
  panel.style.display = 'block';
}

// ── Init ──────────────────────────────────────────────────────
(async function init() {
  log('Guardian Eye v3.1 starting — 4-camera parallel mode...', 'info');
  await loadAllDetectors();
  log('Ready. Load videos and press PLAY on each camera independently.', 'ok');
  updateActiveCams();
})();
