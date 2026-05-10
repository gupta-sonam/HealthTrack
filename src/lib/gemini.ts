import { GoogleGenAI, Type } from "@google/genai";
import { UserProfile } from "../types";
import { calculateBMI, calculateTDEE, getRecommendedCalories, calculateBMR } from "./utils";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function generatePersonalizedPlan(user: UserProfile, category: 'diet' | 'exercise' | 'hair') {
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
  `;

  let prompt = '';
  if (category === 'diet') {
    prompt = `Generate a detailed 7-day diet plan for this user. Focus on their goals: ${user.goals.join(', ')}. Include breakfast, lunch, dinner, and snacks. Provide total daily macro estimates.`;
  } else if (category === 'exercise') {
    prompt = `Generate a 7-day personalized exercise routine. Include specific exercises, sets, reps, and durations. Focus on: ${user.goals.join(', ')}.`;
  } else {
    prompt = `Generate a comprehensive hair care routine for hair growth and health. Include natural remedies, product types (not specific brands), and lifestyle tips.`;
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
