import React from 'react';
import { signInWithGoogle } from '../lib/firebase';
import { motion } from 'motion/react';
import { Zap, ArrowRight } from 'lucide-react';

export default function Login() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="grid lg:grid-cols-2 max-w-6xl w-full gap-12 items-center">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-8"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center text-white">
              <Zap className="w-8 h-8 fill-current" />
            </div>
            <h1 className="text-3xl font-display font-bold tracking-tight">VitaliTrack</h1>
          </div>
          
          <div className="space-y-4">
            <h2 className="text-5xl lg:text-7xl font-display font-bold leading-[1.1] tracking-tight">
              Craft your <span className="text-blue-600">healthiest</span> self.
            </h2>
            <p className="text-xl text-neutral-500 max-w-lg leading-relaxed">
              Personalized diet, exercise, and hair growth plans powered by AI. Track your progress with precision and reach your milestones.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-4">
            <button 
              onClick={() => signInWithGoogle()}
              className="flex items-center justify-center gap-3 bg-neutral-900 text-white px-8 py-4 rounded-2xl font-bold text-lg shadow-xl hover:bg-neutral-800 transition-all active:scale-95"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-6 h-6" alt="Google" />
              Get Started with Google
            </button>
          </div>

          <div className="flex items-center gap-8 pt-8">
            <div>
              <p className="text-2xl font-display font-bold">10k+</p>
              <p className="text-sm text-neutral-500">Active Users</p>
            </div>
            <div className="w-px h-10 bg-neutral-200" />
            <div>
              <p className="text-2xl font-display font-bold">AI</p>
              <p className="text-sm text-neutral-500">Powered Plans</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative hidden lg:block"
        >
          <div className="absolute inset-0 bg-blue-600 rounded-[3rem] rotate-3 opacity-5" />
          <div className="relative bg-white border border-neutral-100 p-4 rounded-[3rem] shadow-2xl">
            <img 
              src="https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&auto=format&fit=crop&q=80" 
              className="w-full h-[600px] object-cover rounded-[2.5rem]" 
              alt="Health and Wellness" 
            />
            <div className="absolute top-10 right-[-30px] bg-white p-6 rounded-3xl shadow-xl space-y-2 border border-neutral-100 max-w-[200px]">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Live Tracking</span>
              </div>
              <p className="text-sm font-medium">Monthly progress up by 12%</p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
