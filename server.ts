import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.post("/api/analyze-meal", async (req, res) => {
    try {
      const { imageBase64 } = req.body;
      if (!imageBase64) return res.status(400).json({ error: "No image provided" });

      const prompt = `Analyze this meal image and provide an estimate of total calories and a brief description of what the food items are. 
      Output your response EXACTLY in this JSON format: {"calories": integer, "description": "string"}`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { text: prompt },
            {
              inlineData: {
                data: imageBase64,
                mimeType: "image/jpeg"
              }
            }
          ]
        }
      });
      
      const text = response.text || '';
      const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
      res.json(JSON.parse(cleaned));
    } catch (error) {
      console.error("Meal analysis error:", error);
      res.status(500).json({ error: "Failed to analyze meal" });
    }
  });

  app.post("/api/generate-plan", async (req, res) => {
    try {
      const { user, category, extraContext } = req.body;
      
      const context = `
        User Profile:
        - Gender: ${user.gender}
        - Age: ${user.age}
        - Height: ${user.height}cm
        - Weight: ${user.weight}kg
        - Goals: ${user.goals.join(', ')}
        ${extraContext ? `- Additional Context: ${extraContext}` : ''}
      `;

      let prompt = '';
      if (category === 'diet') {
        prompt = `Generate a detailed 7-day diet plan for this user. Focus on their goals: ${user.goals.join(', ')}. Include breakfast, lunch, dinner, and snacks. Provide total daily macro estimates. If additional context suggests hormonal cycles (like periods), adjust sodium and caloric intake accordingly.`;
      } else if (category === 'exercise') {
        prompt = `Generate a 7-day personalized exercise routine. Include specific exercises, sets, reps, and durations. Focus on: ${user.goals.join(', ')}. If hormonal cycles are mentioned, suggest lighter intensity during start phases.`;
      } else {
        prompt = `Generate a comprehensive hair care routine for hair growth and health. Include natural remedies, product types (not specific brands), and lifestyle tips. Mention how diet affects hair health.`;
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: context + "\n\n" + prompt,
      });

      res.json({ content: response.text || "Failed to generate plan." });
    } catch (error) {
      console.error("Plan generation error:", error);
      res.status(500).json({ error: "Failed to generate plan" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
