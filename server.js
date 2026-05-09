import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Get __dirname for ES6 modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// Serve index.html at root
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});

// ============================================
// USE GROQ API
// ============================================
const API_KEY = process.env.GROQ_API_KEY;
const API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

console.log(`🤖 Using Groq API with model: ${MODEL}`);

function buildPrompt(jobTitle) {
  return `You are an experienced technical hiring manager.

Generate exactly 3 thoughtful, role-specific interview questions for a "${jobTitle}" position.

Return ONLY a valid JSON array of exactly 3 strings, like this:
["Question 1", "Question 2", "Question 3"]

No markdown, no explanation, just the JSON array.`;
}

app.post("/api/generate", async (req, res) => {
  const { jobTitle } = req.body;

  if (!jobTitle) {
    return res.status(400).json({ error: "Job title is required" });
  }

  console.log(`📝 Generating questions for: ${jobTitle}`);
  console.log(`🔄 Calling Groq API...`);

  if (!API_KEY) {
    console.error("❌ GROQ_API_KEY not set in .env file");
    return res.status(500).json({ error: "API key not configured" });
  }

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: "You are a JSON generator. Always return valid JSON only.",
          },
          {
            role: "user",
            content: buildPrompt(jobTitle),
          },
        ],
        temperature: 0.6,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error("Groq API Error:", errorData);
      return res.status(response.status).json({
        error: `Groq API error: ${errorData.error?.message || "Unknown error"}`,
      });
    }

    const data = await response.json();
    const responseText = data.choices[0]?.message?.content;

    if (!responseText) {
      throw new Error("No response from Groq");
    }

    // Parse the JSON response
    let cleanText = responseText.trim();
    if (cleanText.startsWith("```json")) {
      cleanText = cleanText.replace(/```json\n?/, "").replace(/```$/, "");
    } else if (cleanText.startsWith("```")) {
      cleanText = cleanText.replace(/```\n?/, "").replace(/```$/, "");
    }

    const questions = JSON.parse(cleanText);

    if (!Array.isArray(questions) || questions.length !== 3) {
      throw new Error(`Expected 3 questions, got ${questions.length}`);
    }

    console.log("✅ Questions generated successfully");
    res.json({ questions, jobTitle });
  } catch (error) {
    console.error("❌ Error:", error.message);
    console.error("Stack:", error.stack);
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(
    `🚀 Interview Question Generator server running at http://localhost:${PORT}`,
  );
});
