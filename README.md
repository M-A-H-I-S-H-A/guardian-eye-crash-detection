# Guardian Eye: AI That Spots Crash Victims on CCTV

**Road Safety Hackathon 2027 | Theme 03: Emergency Care that Saves Crash Victims**

Guardian Eye watches CCTV video, spots an injured person on the road, and sends a WhatsApp alert with a photo and location within seconds.

![Four camera view with a detected victim](screenshots/SCREENSHOTS%20OF%20GUARDIAN%20EYE%20WEB/Screenshot%202026-04-12%20091527.png)

---

## 1. Theme and Problem

**Theme 03: Emergency Care that Saves Crash Victims**

A biker crashes alone at 2am on a dark road. He is unconscious and nobody is around. A CCTV camera records it all, but no one is watching the screen.

- 1,77,175 people died on Indian roads in 2024 (MoRTH).
- Deaths per 100 accidents rose from 21.6 in 2005 to 36.3 in 2024 (MoRTH).
- 50% of those killed could be saved with timely care (Law Commission of India, 201st Report).

**The gap:** the camera sees the victim, but nobody is told.

**Who we protect:** two-wheeler riders and pedestrians, who make up 66.8% of road deaths, on roads with a camera but few people around.

---

## 2. Solution Overview

Guardian Eye looks for the **injured person**, not the damaged vehicle. A rider who falls alone may leave no vehicle collision to detect.

| Feature | What it does |
|---|---|
| 4 camera views | Each camera has its own AI detector |
| Lying victim detection | Finds a person lying on the road |
| Slumped victim detection | Finds a person who is upright but not moving |
| Fire detection | Looks for flame-coloured pixels when no person is seen |
| Crash photo | Saves the frame with the victim marked |
| WhatsApp alert | Sends the photo, location and confidence score |
| Incident log | Lists every alert with camera and time |

**Who it is for:** police control rooms, highway and toll operators, and smart city command centres. A person checks the photo and makes the final decision.

---

## 3. How It Works

```
CCTV video (up to 4 cameras)
        |
        v
MoveNet AI finds 17 body points
        |
        v
Posture and time checks
        |
        v
Confidence score
        |
        v
Crash photo  -->  Cloudinary  -->  WhatsApp alert (Twilio)
```

### Alert rules

| Check | Rule |
|---|---|
| Lying down | Body angle under 35°, held for 1.5 seconds |
| Sitting or slumped | Upright but still for 2 seconds |
| Steady reading | Posture is voted over 5 video frames |
| Score needed | 70% or more for a lying person |

The confidence score is a rule-based score built from posture, time and how clearly the AI sees the body. It is not an accuracy figure.

The limits are set at the top of `script.js`, so they can be tuned for each road.

### Built with

- **Detection:** TensorFlow.js 4.10.0 and MoveNet Lightning, running in the browser with no GPU server
- **Frontend:** HTML, CSS, JavaScript, Canvas API, Web Audio API
- **Server:** Node.js and Express
- **Alerts:** Twilio WhatsApp API, with photos hosted on Cloudinary

### Files

```
index.html     4-camera screen
script.js      AI detection and alert rules
style.css      Design
server.js      Server and WhatsApp alert
screenshots/   Prototype screenshots
```

---

## 4. Setup and Run

You need Node.js, a Twilio account and a Cloudinary account.

**1. Get the code**

```bash
git clone https://github.com/M-A-H-I-S-H-A/guardian-eye-crash-detection.git
cd guardian-eye-crash-detection
npm install
```

**2. Create a `.env` file** in the main folder:

```env
TWILIO_SID=your_twilio_account_sid
TWILIO_AUTH=your_twilio_auth_token
CLOUDINARY_CLOUD=your_cloudinary_cloud_name
CLOUDINARY_KEY=your_cloudinary_api_key
CLOUDINARY_SECRET=your_cloudinary_api_secret
```

**3. Set up WhatsApp**

- Turn on the WhatsApp Sandbox in Twilio.
- Send the join message from the phone that will get alerts.
- Put that phone number in the `to:` line of `server.js`.

**4. Start it**

```bash
node server.js
```

Open `http://localhost:3000`, click **LOAD** on a camera, choose a video and press **PLAY**. After an alert, press **PLAY** to resume that camera.

**Online preview:** https://guardian-eye-crash-detection.onrender.com shows the screen and detection. WhatsApp alerts work when the project is run locally with the steps above.

---

## 5. Data and Components

- **AI model:** MoveNet SinglePose Lightning, pre-trained by Google. No extra training was done.
- **Test videos:** CCTV-style clips generated with PixVerse AI.
- **Location:** simulated as Anna Salai, Chennai (13.0600° N, 80.2492° E).
- **Rough cost:** no new cameras where CCTV exists, and about ₹50,000 for one computer per 4 cameras (estimate). Messages and photo storage are pay per use.

---

## 6. Results

Prototype runs on CCTV-style test clips:

| Test clip | Result | Score shown |
|---|---|---|
| Rider lying on the road at night | Alert raised, WhatsApp photo received | 94% |
| Rider slumped beside a bike | Alert raised | 92% |
| Truck on fire | Alert raised, WhatsApp photo received | 95% |

![WhatsApp alerts received from the prototype](screenshots/SCREENSHOTS%20OF%20GUARDIAN%20EYE%20WEB/Screenshot%202026-04-12%20091428.png)

**Where it can fail, and what comes next**

- It tracks one person per camera. Multi-person tracking is next.
- A person resting or standing very still can trigger an alert, so a person checks each photo.
- Testing on real road footage, at night and in rain, is the next step before a pilot.

---

## 7. Demo and Pitch Links

- **Demo video:** https://drive.google.com/file/d/1wYD5LZ3i6mXAYLBO80D4k9R2adNQiZaf/view?usp=sharing
- **Pitch deck:** https://drive.google.com/file/d/1hyipwaFxRh_n-C6dMtKZQ0lGh42bsM3-/view?usp=sharing

---

## 8. Team

**Mahisha Parameshwari NM**  built the AI detection, web app, server and alerts.
B.Tech AI and Data Science, Rajalakshmi Engineering College, Chennai | [@M-A-H-I-S-H-A](https://github.com/M-A-H-I-S-H-A)

---

## Credits and Sources

- [TensorFlow.js](https://www.tensorflow.org/js) and MoveNet by Google
- Node.js, Express, Twilio, Cloudinary, PixVerse AI
- Ministry of Road Transport and Highways, *Road Accidents in India 2024*
- Law Commission of India, 201st Report
