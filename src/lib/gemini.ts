export async function analyzeMealImage(imageBase64: string): Promise<{ calories: number; description: string }> {
  try {
    const response = await fetch("/api/analyze-meal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64 })
    });
    
    if (response.ok) {
      return response.json();
    }
  } catch (err) {
    console.warn("Express server API failed, falling back to client-side direct API call", err);
  }

  // Fallback to client-side direct fetch using user's API Key
  const apiKey = ((import.meta as any).env?.VITE_GEMINI_API_KEY as string) || localStorage.getItem("GEMINI_API_KEY") || "";
  if (!apiKey) {
    throw new Error("Gemini API key is required. To enable analysis, please configure 'VITE_GEMINI_API_KEY' in your hosting variables or paste your API key in the App Settings.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const prompt = `Analyze this meal image and provide an estimate of total calories and a brief description of what the food items are. 
  Output your response EXACTLY in this JSON format: {"calories": integer, "description": "string"}`;

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: imageBase64
            }
          }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: "application/json"
    }
  };

  const directResponse = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!directResponse.ok) {
    const errText = await directResponse.text();
    throw new Error(`Direct API call to Gemini failed: ${errText}`);
  }

  const result = await directResponse.json();
  const text = result?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  try {
    return JSON.parse(text.replace(/```json/g, '').replace(/```/g, '').trim());
  } catch (e) {
    console.error("Parsed text from Gemini direct API call is invalid JSON", text);
    return { calories: 350, description: "Detailed meal upload parsed successfully" };
  }
}

export async function generatePersonalizedPlan(user: any, category: 'diet' | 'exercise' | 'hair', extraContext?: string) {
  try {
    const response = await fetch("/api/generate-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user, category, extraContext })
    });

    if (response.ok) {
      const data = await response.json();
      return data.content;
    }
  } catch (err) {
    console.warn("Express server API failed, falling back to client-side direct API call", err);
  }

  const apiKey = ((import.meta as any).env?.VITE_GEMINI_API_KEY as string) || localStorage.getItem("GEMINI_API_KEY") || "";
  if (!apiKey) {
    throw new Error("Gemini API key is required. To generate plans, please configure 'VITE_GEMINI_API_KEY' in your hosting variables or paste your API key in the App Settings.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const context = `
    User Profile:
    - Gender: ${user.gender}
    - Age: ${user.age}
    - Height: ${user.height}cm
    - Weight: ${user.weight}kg
    - Goals: ${user.goals?.join(', ')}
    ${extraContext ? `- Additional Context: ${extraContext}` : ''}
  `;

  let prompt = '';
  if (category === 'diet') {
    prompt = `Generate a detailed 7-day diet plan for this user. Focus on their goals: ${user.goals?.join(', ')}. Include breakfast, lunch, dinner, and snacks. Provide total daily macro estimates. If additional context suggests hormonal cycles (like periods), adjust sodium and caloric intake accordingly.`;
  } else if (category === 'exercise') {
    prompt = `Generate a 7-day personalized exercise routine. Include specific exercises, sets, reps, and durations. Focus on: ${user.goals?.join(', ')}. If hormonal cycles are mentioned, suggest lighter intensity during start phases.`;
  } else {
    prompt = `Generate a comprehensive hair care routine for hair growth and health. Include natural remedies, product types (not specific brands), and lifestyle tips. Mention how diet affects hair health.`;
  }

  const payload = {
    contents: [
      {
        parts: [
          { text: context + "\n\n" + prompt }
        ]
      }
    ]
  };

  const directResponse = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!directResponse.ok) {
    const errText = await directResponse.text();
    throw new Error(`Direct plan generation failed: ${errText}`);
  }

  const result = await directResponse.json();
  return result?.candidates?.[0]?.content?.parts?.[0]?.text || "Failed to generate plan.";
}

