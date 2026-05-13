import React, { useState, useEffect } from 'react';
import { collection, query, where, orderBy, limit, getDocs, addDoc, doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { useAuth } from './AuthState';
import { UserProfile, DailyLog, AIPlan, Goal } from '../types';
import { calculateBMI, getBMICategory, calculateBMR, calculateTDEE, getRecommendedCalories, cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Flame, LogOut, ChevronRight, Scale, Zap, Footprints, Droplet, Sparkles, Plus, History, BrainCircuit, X } from 'lucide-react';
import ProgressCharts from './ProgressCharts';
import { generatePersonalizedPlan } from '../lib/gemini';
import Markdown from 'react-markdown';

export default function Dashboard() {
  const { profile, user } = useAuth();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [aiPlans, setAiPlans] = useState<AIPlan[]>([]);
  const [isLogging, setIsLogging] = useState(false);
  const [isLoadingPlan, setIsLoadingPlan] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<AIPlan | null>(null);

  useEffect(() => {
    if (!user) return;
    
    // Listen for logs
    const logsQuery = query(
      collection(db, `users/${user.uid}/dailyLogs`),
      orderBy('date', 'desc'),
      limit(30)
    );
    const unsubLogs = onSnapshot(logsQuery, (snap) => {
      setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as DailyLog)));
    });

    // Listen for AI Plans
    const plansQuery = query(
      collection(db, `users/${user.uid}/aiPlans`),
      orderBy('generatedAt', 'desc')
    );
    const unsubPlans = onSnapshot(plansQuery, (snap) => {
      setAiPlans(snap.docs.map(d => ({ id: d.id, ...d.data() } as AIPlan)));
    });

    return () => {
      unsubLogs();
      unsubPlans();
    };
  }, [user]);

  const stats = profile ? {
    bmi: calculateBMI(profile.weight || 0, profile.height || 0),
    category: getBMICategory(calculateBMI(profile.weight || 0, profile.height || 0)),
    tdee: calculateTDEE(calculateBMR(profile.weight || 0, profile.height || 0, profile.age || 0, profile.gender || 'male'), profile.activityLevel || 'sedentary'),
    target: getRecommendedCalories(calculateTDEE(calculateBMR(profile.weight || 0, profile.height || 0, profile.age || 0, profile.gender || 'male'), profile.activityLevel || 'sedentary'), profile.goals)
  } : null;

  const handleGeneratePlan = async (type: 'diet' | 'exercise' | 'hair') => {
    if (!profile || !user) return;
    setIsLoadingPlan(type);
    try {
      const content = await generatePersonalizedPlan(profile, type);
      const planData: AIPlan = {
        userId: user.uid,
        type,
        content,
        generatedAt: new Date().toISOString()
      };
      await addDoc(collection(db, `users/${user.uid}/aiPlans`), planData);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoadingPlan(null);
    }
  };

  const handleLogSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    const log: DailyLog = {
      userId: user.uid,
      date: new Date().toISOString().split('T')[0],
      weight: Number(formData.get('weight')),
      steps: Number(formData.get('steps')),
      caloriesConsumed: Number(formData.get('calories')),
      waterIntake: Number(formData.get('water')),
      exerciseMinutes: Number(formData.get('exercise')),
      hairTreatmentDone: formData.get('hair') === 'on'
    };

    await addDoc(collection(db, `users/${user.uid}/dailyLogs`), log);
    
    // Update streak logic (simplified)
    const today = new Date().toISOString().split('T')[0];
    if (profile?.lastActive !== today) {
      await updateDoc(doc(db, 'users', user.uid), {
        streak: (profile?.streak || 0) + 1,
        lastActive: today,
        weight: log.weight || profile?.weight
      });
    }
    
    setIsLogging(false);
  };

  return (
    <div className="min-h-screen bg-neutral-50 lg:pl-64">
      {/* Sidebar - Desktop Only */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-neutral-100 hidden lg:flex flex-col p-6">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white">
            <Zap className="w-6 h-6 fill-current" />
          </div>
          <h1 className="text-xl font-display font-bold">HealthTrack</h1>
        </div>

        <nav className="space-y-1 flex-1">
          <button className="flex items-center gap-3 w-full px-4 py-3 bg-blue-50 text-blue-600 rounded-xl font-medium">
            <History className="w-5 h-5" /> Dashboard
          </button>
          <button onClick={() => auth.signOut()} className="flex items-center gap-3 w-full px-4 py-3 text-neutral-500 rounded-xl font-medium hover:bg-neutral-50 transition-colors mt-auto">
            <LogOut className="w-5 h-5" /> Logout
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="p-4 md:p-8 max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-display font-bold">Hi, {profile?.displayName?.split(' ')[0]} 👋</h2>
            <p className="text-neutral-500">Let's check your progress today</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="bg-orange-50 text-orange-600 px-4 py-2 rounded-2xl flex items-center gap-2 font-display font-bold border border-orange-100">
              <Flame className="w-5 h-5 fill-current" />
              <span>{profile?.streak} Day Streak</span>
            </div>
            {profile?.streak !== 0 && profile?.streak % 7 === 0 && (
              <motion.div 
                initial={{ scale: 0, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                className="bg-yellow-100 text-yellow-700 px-4 py-2 rounded-2xl flex items-center gap-2 font-display font-bold border border-yellow-200"
              >
                <Sparkles className="w-5 h-5 fill-current" />
                <span>Weekly Milestone!</span>
              </motion.div>
            )}
            <button 
              onClick={() => setIsLogging(true)}
              className="bg-neutral-900 text-white px-6 py-2.5 rounded-2xl flex items-center gap-2 font-medium shadow-lg hover:bg-neutral-800 transition-all active:scale-95"
            >
              <Plus className="w-5 h-5" /> Log Daily
            </button>
          </div>
        </header>

        {/* Top Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard 
            label="Current BMI" 
            value={stats?.bmi.toString()} 
            sub={stats?.category} 
            icon={<Scale className="text-blue-500" />} 
            color="blue"
          />
          <StatCard 
            label="Daily Goal" 
            value={`${stats?.target} kcal`} 
            sub={`TDEE: ${stats?.tdee}`} 
            icon={<Zap className="text-orange-500" />} 
            color="orange"
          />
          <StatCard 
            label="Recommended Steps" 
            value="10,000" 
            sub="Daily target" 
            icon={<Footprints className="text-emerald-500" />} 
            color="emerald"
          />
          <StatCard 
            label="Health Status" 
            value="On Track" 
            sub="Active Goals: 2" 
            icon={<Droplet className="text-purple-500" />} 
            color="purple"
          />
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold">Weight Progress</h3>
              <select className="bg-neutral-50 border-none outline-none text-sm text-neutral-500 rounded-lg px-2 py-1">
                <option>Last 30 Days</option>
              </select>
            </div>
            <ProgressCharts logs={logs} type="weight" />
          </div>
          <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm space-y-4">
            <h3 className="text-lg font-display font-bold">Activity (Steps)</h3>
            <ProgressCharts logs={logs} type="steps" />
          </div>
        </div>

        {/* AI Recommendations */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-6 h-6 text-blue-600" />
            <h3 className="text-2xl font-display font-bold">AI Health Advisor</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { id: 'diet', label: 'Diet Plan', goal: Goal.WEIGHT_LOSS, icon: '🥗' },
              { id: 'exercise', label: 'Exercise Routine', goal: Goal.WEIGHT_LOSS, icon: '🏋️' },
              { id: 'hair', label: 'Hair Care', goal: Goal.HAIR_GROWTH, icon: '✨' }
            ].map(item => (
              <button 
                key={item.id}
                onClick={() => handleGeneratePlan(item.id as any)}
                disabled={!!isLoadingPlan}
                className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm hover:border-blue-300 transition-all text-left flex flex-col items-start gap-4 relative overflow-hidden group"
              >
                <div className="absolute right-[-10px] top-[-10px] text-6xl opacity-10 group-hover:scale-110 transition-transform">
                  {item.icon}
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 text-xl">
                  {item.icon}
                </div>
                <div>
                  <h4 className="font-bold text-lg">{item.label}</h4>
                  <p className="text-sm text-neutral-500">Customized roadmap based on your goals</p>
                </div>
                <span className="text-blue-600 font-medium text-sm flex items-center">
                  {isLoadingPlan === item.id ? 'Thinking...' : 'Generate New Plan'} <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Recent Plans */}
        {aiPlans.length > 0 && (
          <section className="space-y-4">
            <h3 className="text-lg font-display font-bold">Latest Generated Plans</h3>
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
              {aiPlans.map(plan => (
                <button 
                  key={plan.id}
                  onClick={() => setActivePlan(plan)}
                  className="bg-white px-6 py-4 rounded-2xl border border-neutral-200 shadow-sm hover:border-blue-400 transition-all flex-shrink-0 flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center">
                    {plan.type === 'diet' ? '🥗' : plan.type === 'exercise' ? '🏋️' : '✨'}
                  </div>
                  <div className="text-left">
                    <div className="font-bold capitalize">{plan.type} Plan</div>
                    <div className="text-xs text-neutral-400">{new Date(plan.generatedAt).toLocaleDateString()}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Logging Modal */}
      <AnimatePresence>
        {isLogging && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsLogging(false)}
              className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-display font-bold">Daily Activity</h2>
                <button onClick={() => setIsLogging(false)} className="p-2 hover:bg-neutral-100 rounded-full transition-colors">
                  <X className="w-5 h-5 text-neutral-400" />
                </button>
              </div>
              <form onSubmit={handleLogSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Input label="Weight (kg)" name="weight" type="number" defaultValue={profile?.weight} step="0.1" />
                  <Input label="Steps" name="steps" type="number" defaultValue="0" />
                  <Input label="Exercise (min)" name="exercise" type="number" defaultValue="0" />
                  <Input label="Calories (kcal)" name="calories" type="number" defaultValue="0" />
                </div>
                <Input label="Water (liters)" name="water" type="number" defaultValue="2" step="0.5" />
                {profile?.goals.includes(Goal.HAIR_GROWTH) && (
                  <label className="flex items-center gap-3 p-4 bg-purple-50 rounded-2xl border border-purple-100 cursor-pointer">
                    <input type="checkbox" name="hair" className="w-5 h-5 rounded-md border-purple-300 text-purple-600 focus:ring-purple-500" />
                    <span className="font-medium text-purple-900">Completed Hair Care Routine</span>
                  </label>
                )}
                <button type="submit" className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all mt-6">
                  Save Progress
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {/* Plan Viewer Modal */}
        {activePlan && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActivePlan(null)}
              className="absolute inset-0 bg-neutral-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-4xl max-h-[85vh] bg-white rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="p-6 border-bottom flex items-center justify-between bg-white sticky top-0 z-10 border-b">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
                    {activePlan.type === 'diet' ? '🥗' : activePlan.type === 'exercise' ? '🏋️' : '✨'}
                  </div>
                  <div>
                    <h2 className="text-xl font-display font-bold capitalize">{activePlan.type} Plan</h2>
                    <p className="text-sm text-neutral-500">Generated on {new Date(activePlan.generatedAt).toLocaleDateString()}</p>
                  </div>
                </div>
                <button onClick={() => setActivePlan(null)} className="p-2 hover:bg-neutral-100 rounded-full transition-colors">
                  <X className="w-6 h-6 text-neutral-400" />
                </button>
              </div>
              <div className="p-8 overflow-y-auto bg-neutral-50">
                <div className="prose prose-neutral max-w-none prose-p:text-neutral-600 prose-headings:font-display prose-headings:font-bold">
                  <Markdown>{activePlan.content}</Markdown>
                </div>
              </div>
              <div className="p-4 bg-white border-t text-center">
                <button 
                  onClick={() => window.print()}
                  className="text-blue-600 font-medium hover:underline flex items-center gap-2 mx-auto"
                >
                  Download or Print Plan (PDF)
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatCard({ label, value, sub, icon, color }: { label: string; value?: string; sub?: string; icon: React.ReactNode; color: string }) {
  return (
    <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm flex items-start justify-between group hover:shadow-md transition-shadow">
      <div className="space-y-1">
        <p className="text-sm text-neutral-500 font-medium">{label}</p>
        <p className="text-2xl font-display font-bold">{value || '---'}</p>
        <p className={cn("text-xs font-medium", {
          'text-blue-500': color === 'blue',
          'text-orange-500': color === 'orange',
          'text-emerald-500': color === 'emerald',
          'text-purple-500': color === 'purple',
        })}>{sub}</p>
      </div>
      <div className={cn("p-3 rounded-2xl transition-transform group-hover:scale-110", {
        'bg-blue-50': color === 'blue',
        'bg-orange-50': color === 'orange',
        'bg-emerald-50': color === 'emerald',
        'bg-purple-50': color === 'purple',
      })}>
        {icon}
      </div>
    </div>
  );
}

function Input({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">{label}</label>
      <input 
        className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm font-medium"
        {...props}
      />
    </div>
  );
}
