# 👁️ Guardian Eye — AI Crash Detection System

## Website: https://guardian-eye-crash-detection.onrender.com (deploying using render)

> Real-time road accident detection using computer vision, pose estimation, and instant WhatsApp alerting — running entirely in the browser.

![Status](https://img.shields.io/badge/status-live-brightgreen)
![Model](https://img.shields.io/badge/model-MoveNet%20Lightning-00d4ff)
![Stack](https://img.shields.io/badge/stack-Node.js%20%2B%20TensorFlow.js-blue)
![Deploy](https://img.shields.io/badge/deployed%20on-Render-purple)

---

## 📸 Preview

> Guardian Eye monitors up to 4 CCTV feeds simultaneously, detects crash posture using AI skeleton tracking, and dispatches a WhatsApp alert with a snapshot — all in real time.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎥 **4-Camera Parallel Detection** | Each camera runs its own independent MoveNet detector and RAF loop |
| 🧍 **Pose Estimation** | MoveNet Lightning — 17 keypoints tracked per person |
| 📐 **Angle-Based Posture Analysis** | Body angle < 35° = horizontal = crash posture |
| 🛑 **Motionless Detection** | Smoothed over 8-frame buffer — 1.5s still triggers alert |
| 🔥 **Fire Detection** | Pixel-level red/orange color analysis on canvas |
| 🪑 **Unconscious Person Detection** | Upright + motionless for 2s+ triggers alert |
| 📊 **Confidence Scoring** | Posture (+50%) + Movement (+40%) + Stability (+10%) |
| 📸 **Crash Snapshot** | Auto-captures frame with overlay, watermark, downloadable |
| 📲 **WhatsApp Alert** | Sends snapshot + details via Twilio + Cloudinary |
| 🔄 **Auto-Reset** | System resumes monitoring 8 seconds after alert |

---

## 🧠 How It Works

```
CCTV Feed (4 cameras)
       │
       ▼
TensorFlow.js MoveNet  ──►  17 Keypoints per person
       │
       ▼
Posture Analysis       ──►  Body angle from shoulder/hip midpoints
       │
       ▼
Movement Analysis      ──►  Avg displacement across 8-frame buffer
       │
       ▼
Confidence Score       ──►  Posture + Movement + Stability
       │
  ≥ 70% + 1.5s still
       │
       ▼
🚨 Crash Detected
       │
  ┌────┴────────────────┐
  ▼                     ▼
Snapshot             WhatsApp Alert
(Cloudinary CDN)     (Twilio API)
```

---

## 🏗️ Tech Stack

**Frontend**
- HTML / CSS / JavaScript (no framework)
- TensorFlow.js `v4.10.0`
- `@tensorflow-models/pose-detection` `v2.1.3` — MoveNet Lightning
- Canvas API — skeleton overlay rendering
- Web Audio API — alert beep

**Backend**
- Node.js + Express
- Twilio API — WhatsApp messaging
- Cloudinary — crash snapshot hosting
- dotenv — environment config

**Deployment**
- Render.com (free tier)
- GitHub — version control

---

## 📁 Project Structure

```
guardian-eye/
├── index.html        # 4-camera UI layout
├── script.js         # AI detection logic (4 parallel loops)
├── style.css         # Dark blue cyberpunk theme
├── server.js         # Express backend — /send-alert route
├── package.json
├── .env              
└── .gitignore
```

---

## 🚀 Getting Started

### 1. Clone the repo

```bash
git clone https://github.com/M-A-H-I-S-H-A/guardian-eye-crash-detection.git
cd guardian-eye-crash-detection
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

Create a `.env` file in the root:

```env
TWILIO_SID=your_twilio_account_sid
TWILIO_AUTH=your_twilio_auth_token
CLOUDINARY_CLOUD=your_cloudinary_cloud_name
CLOUDINARY_KEY=your_cloudinary_api_key
CLOUDINARY_SECRET=your_cloudinary_api_secret
```

### 4. Run the server

```bash
node server.js
```

### 5. Open the app

Visit `http://localhost:3000` in your browser. Click **LOAD** on any camera slot to upload a video and start detection.

---

## 🔍 Detection Algorithm

### Posture Detection
Uses the angle between shoulder midpoint and hip midpoint. If the body axis angle is less than **35°** from horizontal, the person is classified as lying down.

### Movement Detection
Computes average pixel displacement across all visible keypoints between consecutive frames. Smoothed over a **rolling 8-frame buffer** to prevent jitter false-positives.

### Confidence Scoring

| Signal | Weight | Condition |
|---|---|---|
| Horizontal Posture | +50% | Body angle < 35° |
| No Movement | +40% | Avg displacement < 3.5px for 1.5s+ |
| Detection Stability | +10% | MoveNet keypoint score quality |
| **Floor (crash confirmed)** | **85–95%** | Both posture + movement triggered |

Alert fires when confidence ≥ **70%** and person has been motionless for ≥ **1.5 seconds**.

---

## ⚙️ Configuration

You can tune these constants in `script.js`:

```javascript
const HORIZONTAL_ANGLE_MAX = 35;    // degrees — body angle threshold
const MOVEMENT_THRESHOLD   = 3.5;   // px/keypoint — still threshold
const MOTIONLESS_SEC       = 1.5;   // seconds motionless before alert
const FRAME_BUFFER_SIZE    = 8;     // frames for displacement smoothing
const VOTE_BUFFER_SIZE     = 5;     // frames for posture/movement voting
const MIN_KP_SCORE         = 0.25;  // minimum MoveNet keypoint confidence
```

---

## 🌐 Deployment (Render)

1. Push your code to GitHub
2. Go to [render.com](https://render.com) → **New Web Service**
3. Connect your GitHub repo
4. Set:
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
5. Add all `.env` variables under the **Environment** tab
6. Deploy 🚀

---

## 📲 WhatsApp Alert Setup

This project uses **Twilio Sandbox** for WhatsApp:

1. Sign up at [twilio.com](https://twilio.com)
2. Enable the WhatsApp Sandbox
3. Send `join <your-sandbox-word>` from your WhatsApp to `+1 415 523 8886`
4. Add your Twilio credentials to `.env`

Crash snapshots are uploaded to **Cloudinary** before being sent — Twilio requires a public URL for media attachments.

---

## 🔒 Security Notes

- **Never commit your `.env` file** — it contains API keys
- Make sure `.gitignore` includes `.env`
- The Twilio sandbox number is public — switch to a dedicated Twilio number for production use

---

## 📍 Simulated Location

This demo uses **Anna Salai, Chennai** as a simulated CCTV location:
- GPS: `13.0600° N, 80.2492° E`

---

## 🙋 Author

**Mahisha Parameshwari NM** — [@M-A-H-I-S-H-A](https://github.com/M-A-H-I-S-H-A)

---

