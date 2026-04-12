require("dotenv").config();

console.log("CLOUD NAME:", process.env.CLOUDINARY_CLOUD);
console.log("API KEY:", process.env.CLOUDINARY_KEY);
console.log("API SECRET:", process.env.CLOUDINARY_SECRET);
const express = require("express");
const cors = require("cors");
const twilio = require("twilio");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname)));

const cloudinary = require("cloudinary").v2;

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD,
    api_key: process.env.CLOUDINARY_KEY,
    api_secret: process.env.CLOUDINARY_SECRET
});

require("dotenv").config();

const client = twilio(
  process.env.TWILIO_SID,
  process.env.TWILIO_AUTH
);

app.post("/send-alert", async (req, res) => {
    const { confidence, image } = req.body;

    try {
        // Upload image to Cloudinary
        const upload = await cloudinary.uploader.upload(image, {
    resource_type: "image"
});

        const imageUrl = upload.secure_url;

        // Send WhatsApp message with IMAGE
        await client.messages.create({
            body: `🚨 Accident Detected!

Type: Crash / Fire
Confidence: ${confidence}%
Location: Anna Salai (Simulated)`,

            mediaUrl: [imageUrl],

            from: "whatsapp:+14155238886",
            to: "whatsapp:+916382286998"
        });

        res.send({ success: true });
    } catch (err) {
        console.error(err);
        res.send({ success: false });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));