import { GoogleGenAI, Type } from "@google/genai";
import { UserProfile } from "../types";
import { calculateBMI, calculateTDEE, getRecommendedCalories, calculateBMR } from "./utils";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function analyzeMealImage(imageBase64: string): Promise<{ calories: number; description: string }> {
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
  try {
    const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned);
  } catch (e) {
    console.error("Failed to parse Gemini response", text);
    return { calories: 0, description: "Unknown food item" };
  }
}

export async function generatePersonalizedPlan(user: UserProfile, category: 'diet' | 'exercise' | 'hair', extraContext?: string) {
  const bmi = user.weight && user.height ? calculateBMI(user.weight, user.height) : 0;
  const bmr = user.weight && user.height && user.age ? calculateBMR(user.weight, user.height, user.age, user.gender || 'male') : 0;
  const tdee = calculateTDEE(bmr, user.activityLevel || 'sedentary');
  const targetKcal = getRecommendedCalories(tdee, user.goals);

  const context = `
    User Profile:
    - Gender: ${user.gender}
    - Age: ${user.age}
    - Height: ${user.height}cm
    - Weight: ${user.weight}kg
    - BMI: ${bmi}
    - Activity Level: ${user.activityLevel}
    - Goals: ${user.goals.join(', ')}
    - Target Daily Calories: ${targetKcal}
    ${extraContext ? `- Additional Context: ${extraContext}` : ''}
  `;

  let prompt = '';
  if (category === 'diet') {
    prompt = `Generate a detailed 7-day diet plan for this user. Focus on their goals: ${user.goals.join(', ')}. Include breakfast, lunch, dinner, and snacks. Provide total daily macro estimates. If additional context suggests hormonal cycles (like periods), adjust sodium and caloric intake (usually slightly higher maintenance) accordingly.`;
  } else if (category === 'exercise') {
    prompt = `Generate a 7-day personalized exercise routine. Include specific exercises, sets, reps, and durations. Focus on: ${user.goals.join(', ')}. If hormonal cycles are mentioned, suggest lighter intensity during start phases.`;
  } else {
    prompt = `Generate a comprehensive hair care routine for hair growth and health. Include natural remedies, product types (not specific brands), and lifestyle tips. Mention how diet affects hair health.`;
  }

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: context + "\n\n" + prompt,
    config: {
      temperature: 0.7,
      topP: 0.95,
      maxOutputTokens: 2048,
    },
  });

  return response.text || "Failed to generate plan.";
}
