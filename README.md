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

The system is designed to notify emergency responders instantly upon detecting a crash.

#### 🔹 Real-World Design
- Intended integration with official emergency services  
- Example: Tamil Nadu Police Emergency Number  
  📞 +91 949811191  

👉 In a real deployment, alerts would be routed directly to authorized emergency response systems.

---

#### 🔹 Current Implementation (Prototype)
- Uses Twilio WhatsApp API  
- Sends alerts to a **registered individual number** for demonstration  

Each alert includes:
- 📸 Crash image (visual evidence)
- 📍 Location: Anna Salai (Simulated)
- 📊 Confidence score

---

#### 🔹 Why WhatsApp?
- Faster delivery than SMS  
- Supports rich media (images)  
- Widely accessible  

---

👉 This ensures the system is:
- Real-world ready ✅  
- Demo-friendly ✅  

---

## 🔁 System Flow
