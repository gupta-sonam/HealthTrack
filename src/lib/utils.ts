import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function calculateBMI(weight: number, height: number): number {
  const heightInMeters = height / 100;
  return Number((weight / (heightInMeters * heightInMeters)).toFixed(1));
}

export function getBMICategory(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Healthy';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

/**
 * Mifflin-St Jeor Equation
 * Men: BMR = (10 x weight in kg) + (6.25 x height in cm) - (5 x age in years) + 5
 * Women: BMR = (10 x weight in kg) + (6.25 x height in cm) - (5 x age in years) - 161
 */
export function calculateBMR(weight: number, height: number, age: number, gender: string): number {
  const base = (10 * weight) + (6.25 * height) - (5 * age);
  return gender === 'female' ? base - 161 : base + 5;
}

export function calculateTDEE(bmr: number, activityLevel: string): number {
  const multipliers: Record<string, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
    very_active: 1.9
  };
  return Math.round(bmr * (multipliers[activityLevel] || 1.2));
}

export function getRecommendedCalories(tdee: number, goals: string[]): number {
  if (goals.includes('weight_loss')) return Math.round(tdee - 500);
  if (goals.includes('weight_gain')) return Math.round(tdee + 500);
  return tdee;
}
