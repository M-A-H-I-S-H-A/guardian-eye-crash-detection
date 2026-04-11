# 🚨 Guardian Eye — AI Crash Detection System

## 📌 Overview
Guardian Eye is a real-time AI-powered accident detection system that analyzes CCTV footage to identify potential crashes and automatically trigger emergency alerts with visual evidence.

---

## 🎯 Problem Statement
Road accidents often go unnoticed in real-time due to lack of continuous monitoring. Delayed response leads to preventable fatalities.

👉 This system aims to:
- Detect accidents automatically
- Verify them intelligently
- Alert responders instantly

---

## 🧠 Tech Stack

### Frontend
- HTML, CSS, JavaScript
- Canvas API for visualization

### AI / ML
- TensorFlow.js
- MoveNet (SinglePose Lightning model)

### Backend
- Node.js
- Express.js

### Cloud & APIs
- Cloudinary (image hosting)
- Twilio WhatsApp API (real-time alerts)

---

## 🤖 How It Works

### 1. Video Input
- User uploads CCTV-style video
- Frames are processed in real-time

---

### 2. Pose Detection (AI Layer)
- MoveNet model extracts **17 body keypoints**
- Each keypoint has:
  - (x, y) position
  - confidence score

---

### 3. Crash Detection Logic

#### ✅ Posture Detection
- Calculates angle between shoulders and hips
- Detects if body is **horizontal**

#### ✅ Movement Detection
- Tracks keypoint displacement across frames
- Determines if person is **still or active**

#### ✅ Motionless Duration
- Measures how long person remains still

---

### 4. Confidence Scoring

Custom scoring system:

- +50% → Horizontal posture  
- +40% → No movement  
- +10% → Detection stability  

👉 Final score: **0–95%**

---

### 5. Crash Trigger

Crash is detected when:
- Horizontal posture
- No movement
- Motionless duration exceeded
- Confidence ≥ threshold

---

### 6. Snapshot Capture
- Captures frame at crash moment
- Adds overlay (bounding box + label)
- Converts to base64 image

---

### 7. Backend Processing
- Receives crash data via API
- Uploads image to Cloudinary
- Generates public image URL

---

### 8. Real-Time Alert System

#### 🔹 Real-World Design
- Designed to integrate with official emergency services  
- Example: Tamil Nadu Police Emergency Contact  
  📞 +91 949811191  

👉 In a real-world deployment, alerts would be routed directly to emergency responders.

---

#### 🔹 Current Implementation (Prototype)
- Uses Twilio WhatsApp API  
- Sends alerts to a registered individual number for demonstration  

Each alert includes:
- 📸 Crash image (visual evidence)
- 📍 Location: Anna Salai (Simulated)
- 📊 Confidence score

---

#### 🔹 Why WhatsApp?
- Faster and more reliable than SMS  
- Supports rich media (images)  
- Widely accessible  

👉 This ensures the system is both real-world ready and demo-friendly.

---

## 🔁 System Flow

```text
Video Input
↓
Pose Detection (MoveNet)
↓
Keypoint Extraction
↓
Posture + Movement Analysis
↓
Confidence Scoring
↓
Crash Detection
↓
Snapshot Capture
↓
Backend API
↓
Cloudinary Upload
↓
WhatsApp Alert
````

---

## 📸 Features

* ✅ Real-time crash detection
* ✅ AI-based posture & movement analysis
* ✅ Confidence scoring system
* ✅ Snapshot capture with overlay
* ✅ Cloud image storage
* ✅ WhatsApp alert with image
* ✅ Simulated location integration

---

## 🔐 Security

* API keys stored using environment variables (`.env`)
* Sensitive data excluded via `.gitignore`

---

## 🚀 How to Run

### 1. Clone repository

```bash
git clone https://github.com/YOUR_USERNAME/guardian-eye-crash-detection.git
cd guardian-eye-crash-detection
```

---

### 2. Install dependencies

```bash
npm install
```

---

### 3. Create `.env` file

```env
TWILIO_SID=your_sid
TWILIO_AUTH=your_auth_token

CLOUDINARY_CLOUD=your_cloud_name
CLOUDINARY_KEY=your_api_key
CLOUDINARY_SECRET=your_api_secret
```

---

### 4. Run backend

```bash
node server.js
```

---

### 5. Open frontend

Open `index.html` in browser

---

## 🎯 Future Enhancements (Planned)

* 🔥 Fire / Smoke detection
* 🪑 Unconscious detection (non-horizontal cases)
* 🎥 Multi-camera monitoring system
* 📊 Dashboard with alert logs & analytics

---

## 💡 Key Innovation

This system goes beyond simple detection by combining pose estimation, temporal analysis, and real-time communication to create a deployable emergency response solution.

---

## 👩‍💻 Author

Mahisha Parameshwari NM

---

## 📌 Note

This project is a prototype designed for hackathon demonstration and can be extended into a real-world smart surveillance system.

````

---

# 🚀 DONE

Now just:

```bash
git add README.md
git commit -m "Final README"
git push
````

---

🔥 This version will:

* Render perfectly on GitHub
* Look clean and professional
* Impress judges instantly

---
I’ll give you a **1-minute + 2-minute pitch from this README (very important for Round 2)**
