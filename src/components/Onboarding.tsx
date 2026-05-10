import React, { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthState';
import { Goal, ActivityLevel, UserProfile } from '../types';
import { motion } from 'motion/react';
import { Ruler, Weight, User as UserIcon, Activity, Target } from 'lucide-react';

export default function Onboarding() {
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [data, setData] = useState<Partial<UserProfile>>({
    gender: 'male',
    activityLevel: ActivityLevel.MODERATE,
    goals: [],
  });

  const next = () => setStep(s => s + 1);
  const prev = () => setStep(s => s - 1);

  const handleSubmit = async () => {
    if (!user) return;
    const finalData: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      height: Number(data.height),
      weight: Number(data.weight),
      age: Number(data.age),
      gender: data.gender || 'male',
      activityLevel: data.activityLevel || ActivityLevel.MODERATE,
      goals: data.goals || [],
      targetWeight: Number(data.targetWeight),
      streak: 0,
      createdAt: new Date().toISOString(),
      ...data as any
    };

    await setDoc(doc(db, 'users', user.uid), finalData);
  };

  const toggleGoal = (goal: Goal) => {
    setData(prev => {
      const goals = prev.goals || [];
      if (goals.includes(goal)) {
        return { ...prev, goals: goals.filter(g => g !== goal) };
      }
      return { ...prev, goals: [...goals, goal] };
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-lg bg-white rounded-3xl shadow-xl p-8 border border-neutral-100"
      >
        <div className="flex justify-between mb-8">
          {[1, 2, 3, 4].map(s => (
            <div 
              key={s} 
              className={`h-1.5 w-full mx-1 rounded-full bg-neutral-100 overflow-hidden transition-all duration-300`}
            >
              <div 
                className={`h-full bg-blue-500 transition-all duration-500`}
                style={{ width: step >= s ? '100%' : '0%' }}
              />
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-6">
            <h2 className="text-3xl font-display font-bold">About You</h2>
            <div className="space-y-4">
              <div className="relative">
                <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 w-5 h-5" />
                <input 
                  type="number" 
                  placeholder="Age" 
                  className="w-full pl-12 pr-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={data.age || ''}
                  onChange={e => setData({ ...data, age: Number(e.target.value) })}
                />
              </div>
              <div className="flex gap-4">
                <button 
                  onClick={() => setData({ ...data, gender: 'male' })}
                  className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all ${data.gender === 'male' ? 'bg-blue-500 border-blue-500 text-white shadow-lg' : 'bg-white border-neutral-200 text-neutral-600'}`}
                >
                  Male
                </button>
                <button 
                  onClick={() => setData({ ...data, gender: 'female' })}
                  className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all ${data.gender === 'female' ? 'bg-blue-500 border-blue-500 text-white shadow-lg' : 'bg-white border-neutral-200 text-neutral-600'}`}
                >
                  Female
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <h2 className="text-3xl font-display font-bold">Physical Stats</h2>
            <div className="space-y-4">
              <div className="relative">
                <Ruler className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 w-5 h-5" />
                <input 
                  type="number" 
                  placeholder="Height (cm)" 
                  className="w-full pl-12 pr-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={data.height || ''}
                  onChange={e => setData({ ...data, height: Number(e.target.value) })}
                />
              </div>
              <div className="relative">
                <Weight className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 w-5 h-5" />
                <input 
                  type="number" 
                  placeholder="Current Weight (kg)" 
                  className="w-full pl-12 pr-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={data.weight || ''}
                  onChange={e => setData({ ...data, weight: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <h2 className="text-3xl font-display font-bold">Activity & Goals</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {Object.values(ActivityLevel).map(level => (
                  <button 
                    key={level}
                    onClick={() => setData({ ...data, activityLevel: level })}
                    className={`text-left px-4 py-3 rounded-xl border text-sm font-medium transition-all ${data.activityLevel === level ? 'bg-blue-50 border-blue-500 text-blue-700' : 'bg-white border-neutral-200 text-neutral-600'}`}
                  >
                    {level.replace('_', ' ').charAt(0).toUpperCase() + level.replace('_', ' ').slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <h2 className="text-3xl font-display font-bold">Your Focus</h2>
            <div className="grid grid-cols-1 gap-3">
              {[
                { id: Goal.WEIGHT_LOSS, label: 'Weight Loss', icon: <Target className="w-4 h-4" /> },
                { id: Goal.WEIGHT_GAIN, label: 'Weight Gain', icon: <Activity className="w-4 h-4" /> },
                { id: Goal.HAIR_GROWTH, label: 'Hair Care & Growth', icon: <UserIcon className="w-4 h-4" /> }
              ].map(goal => (
                <button 
                  key={goal.id}
                  onClick={() => toggleGoal(goal.id)}
                  className={`flex items-center gap-3 text-left px-4 py-4 rounded-2xl border transition-all ${data.goals?.includes(goal.id) ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-white border-neutral-200 text-neutral-600 hover:border-blue-300'}`}
                >
                  <div className={`p-2 rounded-lg ${data.goals?.includes(goal.id) ? 'bg-blue-500' : 'bg-neutral-100'}`}>
                    {goal.icon}
                  </div>
                  <span className="font-medium">{goal.label}</span>
                </button>
              ))}
            </div>
            {data.goals?.some(g => [Goal.WEIGHT_LOSS, Goal.WEIGHT_GAIN].includes(g)) && (
              <div className="pt-4">
                <input 
                  type="number" 
                  placeholder="Target Weight (kg)" 
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 outline-none focus:ring-2 focus:ring-blue-500"
                  value={data.targetWeight || ''}
                  onChange={e => setData({ ...data, targetWeight: Number(e.target.value) })}
                />
              </div>
            )}
          </div>
        )}

        <div className="mt-10 flex gap-4">
          {step > 1 && (
            <button 
              onClick={prev}
              className="px-6 py-3 rounded-xl text-neutral-500 font-medium bg-neutral-100 hover:bg-neutral-200 transition-colors"
            >
              Back
            </button>
          )}
          <button 
            onClick={step === 4 ? handleSubmit : next}
            className="flex-1 px-6 py-3 rounded-xl bg-neutral-900 text-white font-medium hover:bg-neutral-800 transition-all shadow-lg active:scale-[0.98]"
          >
            {step === 4 ? 'Complete Profile' : 'Next'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
