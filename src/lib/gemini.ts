export async function analyzeMealImage(imageBase64: string): Promise<{ calories: number; description: string }> {
  const response = await fetch("/api/analyze-meal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64 })
  });
  
  if (!response.ok) throw new Error("Failed to analyze meal");
  return response.json();
}

export async function generatePersonalizedPlan(user: any, category: 'diet' | 'exercise' | 'hair', extraContext?: string) {
  const response = await fetch("/api/generate-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user, category, extraContext })
  });

  if (!response.ok) throw new Error("Failed to generate plan");
  const data = await response.json();
  return data.content;
}
