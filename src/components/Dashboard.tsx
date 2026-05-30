import React, { useState, useEffect } from 'react';
import { collection, query, where, orderBy, limit, getDocs, addDoc, doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { useAuth } from './AuthState';
import { UserProfile, DailyLog, AIPlan, Goal } from '../types';
import { calculateBMI, getBMICategory, calculateBMR, calculateTDEE, getRecommendedCalories, cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Flame, LogOut, ChevronRight, Scale, Zap, Footprints, Droplet, Sparkles, Plus, History, BrainCircuit, X, Camera, Utensils, Coffee, Sun, Moon, UtensilsCrossed, Settings } from 'lucide-react';
import ProgressCharts from './ProgressCharts';
import { generatePersonalizedPlan, analyzeMealImage } from '../lib/gemini';
import Markdown from 'react-markdown';

export default function Dashboard() {
  const { profile, user } = useAuth();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [aiPlans, setAiPlans] = useState<AIPlan[]>([]);
  const [isLogging, setIsLogging] = useState(false);
  const [isLoadingPlan, setIsLoadingPlan] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<AIPlan | null>(null);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState<string | null>(null);
  const [mealEstimates, setMealEstimates] = useState<{ [key: string]: { calories: number, description: string, imageUrl: string } }>({});
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [userApiKey, setUserApiKey] = useState(localStorage.getItem("GEMINI_API_KEY") || "");
  const [analysisError, setAnalysisError] = useState<string | null>(null);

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
    target: getRecommendedCalories(calculateTDEE(calculateBMR(profile.weight || 0, profile.height || 0, profile.age || 0, profile.gender || 'male'), profile.activityLevel || 'sedentary'), profile.goals),
    todayLog: logs.find(l => l.date === new Date().toISOString().split('T')[0])
  } : null;

  const currentCalorieStatus = stats?.todayLog ? (
    stats.todayLog.caloriesConsumed! > (stats.target + 100) ? 'Surplus' :
    stats.todayLog.caloriesConsumed! < (stats.target - 100) ? 'Deficit' : 'Maintenance'
  ) : 'Pending';

  const totalCurrentLogCals = Object.values(mealEstimates).reduce((sum, m) => sum + m.calories, 0);

  const handleGeneratePlan = async (type: 'diet' | 'exercise' | 'hair') => {
    if (!profile || !user) return;
    setIsLoadingPlan(type);
    try {
      const todayLog = logs.find(l => l.date === new Date().toISOString().split('T')[0]);
      const extraContext = todayLog?.periodStarted ? "User's menstrual cycle (period) has started today. Please adjust recommendations for energy and sodium." : undefined;
      const content = await generatePersonalizedPlan(profile, type, extraContext);
      const planData: AIPlan = {
        userId: user.uid,
        type,
        content,
        generatedAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, `users/${user.uid}/aiPlans`), planData);
      setActivePlan({ id: docRef.id, ...planData });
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
    const totalCalories = Object.values(mealEstimates).reduce((sum, meal) => sum + meal.calories, 0) || Number(formData.get('calories'));
    
    const log: DailyLog = {
      userId: user.uid,
      date: new Date().toISOString().split('T')[0],
      weight: Number(formData.get('weight')),
      steps: Number(formData.get('steps')),
      caloriesConsumed: totalCalories,
      waterIntake: Number(formData.get('water')),
      exerciseMinutes: Number(formData.get('exercise')),
      hairTreatmentDone: formData.get('hair') === 'on',
      periodStarted: formData.get('period') === 'on',
      meals: mealEstimates as any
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
    setMealEstimates({});
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, mealType: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAnalysisError(null);
    setIsAnalyzingImage(mealType);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = (reader.result as string).split(',')[1];
      try {
        const analysis = await analyzeMealImage(base64);
        setMealEstimates(prev => ({
          ...prev,
          [mealType]: {
            ...analysis,
            imageUrl: reader.result as string
          }
        }));
      } catch (err: any) {
        console.error("Image analysis failed", err);
        const errMsg = err?.message || String(err);
        setAnalysisError(errMsg);
        if (errMsg.toLowerCase().includes("key")) {
          setIsSettingsOpen(true);
        }
      } finally {
        setIsAnalyzingImage(null);
      }
    };
    reader.readAsDataURL(file);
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

        <nav className="space-y-1 flex-1 flex flex-col">
          <button className="flex items-center gap-3 w-full px-4 py-3 bg-blue-50 text-blue-600 rounded-xl font-medium cursor-pointer">
            <History className="w-5 h-5" /> Dashboard
          </button>
          <button onClick={() => setIsSettingsOpen(true)} className="flex items-center gap-3 w-full px-4 py-3 text-neutral-500 rounded-xl font-medium hover:bg-neutral-50 transition-colors cursor-pointer text-left">
            <Settings className="w-5 h-5" /> Settings & Guide
          </button>
          <button onClick={() => auth.signOut()} className="flex items-center gap-3 w-full px-4 py-3 text-neutral-500 rounded-xl font-medium hover:bg-neutral-50 transition-colors mt-auto cursor-pointer">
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
              onClick={() => setIsSettingsOpen(true)}
              className="p-3 bg-white text-neutral-600 hover:text-neutral-900 rounded-2xl border border-neutral-200 hover:border-neutral-300 transition-all active:scale-95 flex items-center justify-center cursor-pointer shadow-sm"
              title="Settings & PWA Guide"
            >
              <Settings className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setIsLogging(true)}
              className="bg-neutral-900 text-white px-6 py-2.5 rounded-2xl flex items-center gap-2 font-medium shadow-lg hover:bg-neutral-800 transition-all active:scale-95 cursor-pointer"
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
            label="Calorie Status" 
            value={currentCalorieStatus} 
            sub={stats?.todayLog ? `${stats.todayLog.caloriesConsumed} kcal today` : "No log yet"} 
            icon={<UtensilsCrossed className="text-purple-500" />} 
            color="purple"
          />
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold">Weight Progress</h3>
              <div className="text-xs text-neutral-400 font-medium bg-neutral-50 px-2 py-1 rounded-lg">Last 30 Days</div>
            </div>
            <ProgressCharts logs={logs} type="weight" />
          </div>
          <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm space-y-4">
            <h3 className="text-lg font-display font-bold">Daily Calorie History</h3>
            <div className="max-h-64 overflow-y-auto pr-2 space-y-3 scrollbar-thin">
              {logs.length > 0 ? logs.map(log => (
                <div key={log.id} className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 border border-neutral-100">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center text-white",
                      log.caloriesConsumed! > (stats?.target || 2000) ? "bg-orange-500" : "bg-emerald-500"
                    )}>
                      <Zap className="w-5 h-5 fill-current" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">{new Date(log.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                      <p className="text-xs text-neutral-500">{log.steps} steps • {log.exerciseMinutes} min activity</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display font-bold">{log.caloriesConsumed} kcal</p>
                    <p className={cn("text-[10px] font-bold uppercase", 
                      log.caloriesConsumed! > (stats?.target || 2000 + 100) ? "text-orange-600" : 
                      log.caloriesConsumed! < (stats?.target || 2000 - 100) ? "text-blue-600" : "text-emerald-600"
                    )}>
                      {log.caloriesConsumed! > (stats?.target || 2000 + 100) ? "Surplus" : 
                       log.caloriesConsumed! < (stats?.target || 2000 - 100) ? "Deficit" : "Target"}
                    </p>
                  </div>
                </div>
              )) : (
                <div className="h-48 flex items-center justify-center text-neutral-400 italic">No logs found for this month</div>
              )}
            </div>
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
                className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm hover:border-blue-300 transition-all text-left flex flex-col items-start gap-4 relative overflow-hidden group cursor-pointer active:scale-[0.98]"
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
                  className="bg-white px-6 py-4 rounded-2xl border border-neutral-200 shadow-sm hover:border-blue-300 transition-all flex-shrink-0 flex items-center gap-3 cursor-pointer active:scale-95"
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
                <div>
                  <h2 className="text-2xl font-display font-bold text-neutral-900 leading-tight">Daily<br />Activity</h2>
                  <button onClick={() => { setIsLogging(false); setAnalysisError(null); }} className="text-xs text-blue-600 font-bold hover:underline">Close</button>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Total Tally</p>
                  <p className="text-2xl font-display font-bold text-neutral-900">{totalCurrentLogCals} <span className="text-sm font-normal text-neutral-400">kcal</span></p>
                </div>
              </div>

              {analysisError && (
                <div className="p-4 bg-orange-50 border border-orange-100 rounded-2xl text-xs text-orange-800 leading-relaxed space-y-2 mb-6">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5 text-orange-950">
                      <Zap className="w-4 h-4 fill-current text-orange-500 animate-pulse" />
                      Meal Photo Error
                    </span>
                    <button 
                      onClick={() => setAnalysisError(null)} 
                      className="text-orange-400 hover:text-orange-600 font-bold px-1 text-sm select-none"
                    >
                      ×
                    </button>
                  </div>
                  <p className="text-orange-700">{analysisError}</p>
                  <p className="text-[10px] text-orange-600">
                    To resolve, tap the {" "}
                    <button 
                      onClick={() => { setIsSettingsOpen(true); }}
                      type="button" 
                      className="underline font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      Settings icon
                    </button>{" "}
                    to configure a client key.
                  </p>
                </div>
              )}
              <form onSubmit={handleLogSubmit} className="space-y-6 max-h-[70vh] overflow-y-auto pr-2 scrollbar-thin">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input label="Weight (kg)" name="weight" type="number" defaultValue={profile?.weight} step="0.1" />
                  <Input label="Steps" name="steps" type="number" defaultValue="0" />
                  <Input label="Exercise (min)" name="exercise" type="number" defaultValue="0" />
                  <Input label="Manual Calorie Entry" name="calories" type="number" defaultValue="0" helper="Only if not using meal photos" />
                </div>
                
                <div className="space-y-3">
                  <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Meal Photos (AI Calorie Counter)</p>
                  <div className="grid grid-cols-2 gap-3">
                    {['breakfast', 'lunch', 'snack', 'dinner'].map(type => (
                      <MealInput 
                        key={type}
                        label={type}
                        estimate={mealEstimates[type]}
                        isAnalyzing={isAnalyzingImage === type}
                        onUpload={(e) => handleImageUpload(e, type)}
                      />
                    ))}
                  </div>
                </div>

                <Input label="Water (liters)" name="water" type="number" defaultValue="2" step="0.5" />
                
                <div className="space-y-2">
                  {profile?.gender === 'female' && (
                    <label className="flex items-center gap-3 p-4 bg-pink-50 rounded-2xl border border-pink-100 cursor-pointer">
                      <input type="checkbox" name="period" className="w-5 h-5 rounded-md border-pink-300 text-pink-600 focus:ring-pink-500" />
                      <span className="font-medium text-pink-900">Period Started today</span>
                    </label>
                  )}
                  {profile?.goals.includes(Goal.HAIR_GROWTH) && (
                    <label className="flex items-center gap-3 p-4 bg-purple-50 rounded-2xl border border-purple-100 cursor-pointer">
                      <input type="checkbox" name="hair" className="w-5 h-5 rounded-md border-purple-300 text-purple-600 focus:ring-purple-500" />
                      <span className="font-medium text-purple-900">Completed Hair Care Routine</span>
                    </label>
                  )}
                </div>
                
                <button type="submit" className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all mt-6 sticky bottom-0">
                  Save Daily Log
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

        {isSettingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSettingsOpen(false)}
              className="absolute inset-0 bg-neutral-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-xl max-h-[85vh] bg-white rounded-3xl overflow-hidden flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="p-6 border-b flex items-center justify-between bg-white sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600">
                    <Settings className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-display font-bold">Settings & App Guide</h2>
                    <p className="text-sm text-neutral-500">Configure API and mobile experience</p>
                  </div>
                </div>
                <button onClick={() => setIsSettingsOpen(false)} className="p-2 hover:bg-neutral-100 rounded-full transition-colors cursor-pointer">
                  <X className="w-6 h-6 text-neutral-400" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto space-y-6 bg-neutral-50 scrollbar-thin">
                {/* Section 1: Gemini API Configuration */}
                <div className="bg-white p-5 rounded-2xl border border-neutral-100 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-blue-600">
                    <Zap className="w-5 h-5 fill-current" />
                    <h3 className="font-bold text-neutral-900">Gemini AI Configuration</h3>
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    This PWA is deployed on a static hosting provider (e.g., Netlify) where our backend server is not available. To keep AI features active, you can provide your own Gemini API key below. Detailed meal calories and fitness plans will run locally in your browser.
                  </p>
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">Your Gemini API Key</label>
                    <div className="flex gap-2">
                      <input 
                        type="password"
                        placeholder="AIzaSy..."
                        value={userApiKey}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          setUserApiKey(val);
                          localStorage.setItem("GEMINI_API_KEY", val);
                        }}
                        className="flex-1 px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm font-mono font-medium"
                      />
                      {userApiKey && (
                        <button 
                          onClick={() => {
                            setUserApiKey("");
                            localStorage.removeItem("GEMINI_API_KEY");
                          }}
                          className="px-3 text-xs font-bold text-red-500 hover:bg-red-50 border border-red-200 rounded-xl transition-colors cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-3.5 bg-neutral-50 rounded-xl border border-neutral-100 text-xs text-neutral-600">
                    <div className={cn(
                      "w-2.5 h-2.5 rounded-full",
                      ((import.meta as any).env?.VITE_GEMINI_API_KEY || userApiKey) ? "bg-emerald-500 animate-pulse" : "bg-orange-400"
                    )} />
                    <span>
                      {((import.meta as any).env?.VITE_GEMINI_API_KEY || userApiKey) 
                        ? `AI Connection Active (${userApiKey ? "Custom Client Key" : "Environment Variable Key"})` 
                        : "Key missing. Please paste your Gemini API key above."}
                    </span>
                  </div>
                </div>

                {/* Section 2: PWA mobile guide */}
                <div className="bg-white p-5 rounded-2xl border border-neutral-100 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-purple-600">
                    <Camera className="w-5 h-5" />
                    <h3 className="font-bold text-neutral-900">Download HealthTrack as an App</h3>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-blue-50/50 rounded-xl space-y-2 border border-blue-100/40">
                      <p className="text-xs font-bold text-blue-900 uppercase">iOS / Apple Safari</p>
                      <ol className="text-xs text-neutral-700 space-y-1.5 list-decimal pl-4 leading-relaxed">
                        <li>Open the app URL in mobile <b>Safari</b> browser</li>
                        <li>Tap the <b>Share</b> button <span className="opacity-70">(square with an arrow pointing up)</span></li>
                        <li>Scroll down and select <b>Add to Home Screen</b></li>
                        <li>Launch HealthTrack direct from your home screen!</li>
                      </ol>
                    </div>

                    <div className="p-4 bg-emerald-50/50 rounded-xl space-y-2 border border-emerald-100/40">
                      <p className="text-xs font-bold text-emerald-900 uppercase">Android / Google Chrome</p>
                      <ol className="text-xs text-neutral-700 space-y-1.5 list-decimal pl-4 leading-relaxed">
                        <li>Open URL in mobile <b>Google Chrome</b> browser</li>
                        <li>Tap the <b>Menu</b> button <span className="opacity-70">(three vertical dots)</span></li>
                        <li>Tap <b>Add to Home screen</b> or <b>Install app</b></li>
                        <li>Launch HealthTrack direct from your apps drawer!</li>
                      </ol>
                    </div>
                  </div>
                </div>

                {/* Section 3: App Updates policy */}
                <div className="bg-white p-5 rounded-2xl border border-neutral-100 shadow-sm space-y-3">
                  <h4 className="font-bold text-sm text-neutral-900">Do I need to reinstall the app for new updates?</h4>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    <b>No reinstall is required!</b> Since this application is built as a progressive web application (PWA), it auto-updates itself dynamically in the background every time you open it. Any new features we code show up instantly, without taking up any storage space.
                  </p>
                </div>

                {/* Section 4: Account Actions */}
                <div className="bg-white p-5 rounded-2xl border border-rose-100 shadow-sm space-y-3">
                  <h4 className="font-bold text-sm text-rose-950">Account Settings</h4>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-neutral-500">Logged in as</p>
                      <p className="text-xs font-bold text-neutral-800 font-mono truncate max-w-[200px] md:max-w-xs">{user?.email}</p>
                    </div>
                    <button 
                      onClick={() => {
                        setIsSettingsOpen(false);
                        auth.signOut();
                      }}
                      type="button"
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-xl border border-rose-200 transition-colors cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 bg-white border-t text-center">
                <button 
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer text-sm"
                >
                  Close & Apply Settings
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
    <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm flex items-start justify-between group hover:shadow-md transition-shadow cursor-pointer">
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

function Input({ label, helper, ...props }: { label: string; helper?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-col">
        <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">{label}</label>
        {helper && <span className="text-[10px] text-neutral-400 font-normal leading-tight">{helper}</span>}
      </div>
      <input 
        className="w-full px-4 py-3 bg-neutral-50 border border-neutral-100 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm font-medium"
        {...props}
      />
    </div>
  );
}

function MealInput({ label, estimate, isAnalyzing, onUpload }: { 
  label: string; 
  estimate?: { calories: number; description: string; imageUrl: string };
  isAnalyzing: boolean;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="relative group cursor-pointer">
      <label className={cn(
        "flex flex-col items-center justify-center h-24 rounded-2xl border-2 border-dashed transition-all cursor-pointer overflow-hidden",
        estimate ? "border-blue-500 bg-blue-50" : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100"
      )}>
        <input type="file" accept="image/*" className="hidden" onChange={onUpload} disabled={isAnalyzing} />
        
        {isAnalyzing ? (
          <div className="flex flex-col items-center gap-1">
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full" />
            <span className="text-[10px] text-blue-600 font-bold">Analyzing...</span>
          </div>
        ) : estimate ? (
          <>
            <img src={estimate.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-20" alt={label} />
            <div className="relative z-10 flex flex-col items-center justify-center p-2 text-center">
              <span className="text-[10px] font-bold text-blue-700 uppercase">{label}</span>
              <span className="text-sm font-bold text-blue-900">{estimate.calories} kcal</span>
            </div>
          </>
        ) : (
          <>
            {label === 'breakfast' && <Coffee className="w-5 h-5 text-neutral-400 mb-1" />}
            {label === 'lunch' && <Sun className="w-5 h-5 text-neutral-400 mb-1" />}
            {label === 'snack' && <Utensils className="w-5 h-5 text-neutral-400 mb-1" />}
            {label === 'dinner' && <Moon className="w-5 h-5 text-neutral-400 mb-1" />}
            <span className="text-[10px] font-bold text-neutral-400 uppercase">{label}</span>
            <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Camera className="w-4 h-4 text-neutral-300" />
            </div>
          </>
        )}
      </label>
    </div>
  );
}
