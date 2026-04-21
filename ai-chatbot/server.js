const express = require("express");
const multer = require("multer");
const fs = require("fs");
require("dotenv").config();

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(express.static("public"));
app.use(express.json());

const sessions = {};

app.post("/chat", upload.single("image"), async (req, res) => {
  try {
    const sessionId = req.body.sessionId || "default";
    const userMessage = req.body.message || "";
    const imageFile = req.file;

    if (!sessions[sessionId]) sessions[sessionId] = [];

    const content = [];

    if (imageFile) {
      const imageData = fs.readFileSync(imageFile.path);
      const base64Image = imageData.toString("base64");
      const mimeType = imageFile.mimetype;
      content.push({
        type: "image_url",
        image_url: { url: `data:${mimeType};base64,${base64Image}` }
      });
      fs.unlinkSync(imageFile.path);
    }

    content.push({
      type: "text",
      text: userMessage || "What's in this image? Describe it in detail."
    });

    sessions[sessionId].push({ role: "user", content });

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "meta-llama/llama-4-scout-17b-16e-instruct",
        messages: [
          { role: "system", content: "You are ARIA, a chill and casual AI assistant. Talk like a normal person, not a robot. You can see and analyze images. When you see a math problem, ALWAYS solve it and show your work. Don't just describe what you see — actually answer it." },
          ...sessions[sessionId]
        ],
        max_tokens: 1024
      })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error?.message || "Groq API error");

    const reply = data.choices[0].message.content;
    sessions[sessionId].push({ role: "assistant", content: reply });

    res.json({ success: true, reply });

  } catch (error) {
    console.error("Error:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post("/clear", (req, res) => {
  const { sessionId } = req.body;
  if (sessionId && sessions[sessionId]) delete sessions[sessionId];
  res.json({ success: true });
});

app.listen(3000, () => console.log("✅ Running at http://localhost:3000"));