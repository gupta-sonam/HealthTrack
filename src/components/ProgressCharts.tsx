import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { DailyLog } from '../types';

interface Props {
  logs: DailyLog[];
  type: 'weight' | 'steps' | 'calories';
}

export default function ProgressCharts({ logs, type }: Props) {
  const sortedLogs = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  
  const data = sortedLogs.map(log => ({
    date: new Date(log.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    value: type === 'weight' ? log.weight : type === 'steps' ? log.steps : log.caloriesConsumed
  })).filter(d => d.value !== undefined);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-neutral-400 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
        Start logging your daily progress to see charts
      </div>
    );
  }

  const color = type === 'weight' ? '#3B82F6' : type === 'steps' ? '#10B981' : '#F59E0B';

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id={`color${type}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.1}/>
              <stop offset="95%" stopColor={color} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
          <XAxis 
            dataKey="date" 
            axisLine={false} 
            tickLine={false} 
            tick={{ fontSize: 10, fill: '#9CA3AF' }} 
            dy={10}
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tick={{ fontSize: 10, fill: '#9CA3AF' }} 
            dx={-10}
          />
          <Tooltip 
            contentStyle={{ 
              borderRadius: '12px', 
              border: 'none', 
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
              fontSize: '12px'
            }} 
          />
          <Area 
            type="monotone" 
            dataKey="value" 
            stroke={color} 
            strokeWidth={3} 
            fillOpacity={1} 
            fill={`url(#color${type})`} 
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
