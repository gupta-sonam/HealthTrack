export enum ActivityLevel {
  SEDENTARY = 'sedentary',
  LIGHT = 'light',
  MODERATE = 'moderate',
  ACTIVE = 'active',
  VERY_ACTIVE = 'very_active'
}

export enum Goal {
  WEIGHT_LOSS = 'weight_loss',
  WEIGHT_GAIN = 'weight_gain',
  HAIR_GROWTH = 'hair_growth'
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  height?: number; // cm
  weight?: number; // kg
  age?: number;
  gender?: 'male' | 'female' | 'other';
  activityLevel?: ActivityLevel;
  goals: Goal[];
  targetWeight?: number;
  streak: number;
  lastActive?: string;
  createdAt: string;
}

export interface DailyLog {
  id?: string;
  userId: string;
  date: string; // YYYY-MM-DD
  weight?: number;
  steps?: number;
  caloriesConsumed?: number;
  waterIntake?: number;
  exerciseMinutes?: number;
  hairTreatmentDone?: boolean;
  periodStarted?: boolean;
  meals?: {
    breakfast?: { imageUrl: string; calories: number; description: string };
    lunch?: { imageUrl: string; calories: number; description: string };
    snack?: { imageUrl: string; calories: number; description: string };
    dinner?: { imageUrl: string; calories: number; description: string };
  };
  notes?: string;
}

export interface AIPlan {
  id?: string;
  userId: string;
  type: 'diet' | 'exercise' | 'hair';
  content: string;
  generatedAt: string;
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}
