import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Clock,
  Loader2,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { NavSection, QuizAttempt, ScheduleDay, StudyMaterial, StudySchedule } from '../types';

interface ScheduleModuleProps {
  materials: StudyMaterial[];
  quizzes: QuizAttempt[];
  schedules: StudySchedule[];
  onCreateSchedule: (
    input: Omit<StudySchedule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<StudySchedule>;
  onUpdateScheduleDays: (scheduleId: string, days: ScheduleDay[]) => Promise<void>;
  onDeleteSchedule: (scheduleId: string) => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

export function ScheduleModule({
  materials,
  quizzes,
  schedules,
  onCreateSchedule,
  onUpdateScheduleDays,
  onDeleteSchedule,
  onNavigate,
}: ScheduleModuleProps) {
  const [planTitle, setPlanTitle] = useState('7-Day Exam Preparation Plan');
  const [examDate, setExamDate] = useState('');
  const [customTopics, setCustomTopics] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScheduleId, setActiveScheduleId] = useState<string | null>(schedules[0]?.id || null);

  const detectedWeakTopics = useMemo(() => {
    const set = new Set<string>();
    for (const q of quizzes) {
      for (const topic of q.weakTopics) {
        set.add(topic);
      }
    }
    return Array.from(set);
  }, [quizzes]);

  const activeSchedule = useMemo(
    () => schedules.find((s) => s.id === activeScheduleId) || schedules[0] || null,
    [schedules, activeScheduleId],
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (materials.length === 0) return;

    setError(null);
    setGenerating(true);
    try {
      const manualTopics = customTopics
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const combinedWeakTopics = Array.from(new Set([...detectedWeakTopics, ...manualTopics])).slice(0, 20);

      const response = await fetch('/api/ai/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: planTitle.trim() || '7-Day Adaptive Study Schedule',
          examDate: examDate || undefined,
          weakTopics: combinedWeakTopics,
          materials: materials.slice(0, 6).map((m) => ({
            title: m.title,
            subject: m.subject,
            excerpt: m.content.slice(0, 1400),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate study schedule.');
      }

      const days: ScheduleDay[] = Array.isArray(data.days) ? data.days : [];
      if (days.length === 0) {
        throw new Error('AI returned an empty study schedule. Please try again.');
      }

      const saved = await onCreateSchedule({
        title: (data.planTitle || planTitle).slice(0, 160),
        ...(examDate ? { examDate } : {}),
        weakTopics: combinedWeakTopics,
        days,
      });
      setActiveScheduleId(saved.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate schedule.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (dayIndex: number, taskId: string) => {
    if (!activeSchedule) return;
    const updatedDays = activeSchedule.days.map((day, idx) => {
      if (idx !== dayIndex) return day;
      return {
        ...day,
        tasks: day.tasks.map((task) =>
          task.id === taskId ? { ...task, completed: !task.completed } : task,
        ),
      };
    });
    await onUpdateScheduleDays(activeSchedule.id, updatedDays);
  };

  if (materials.length === 0) {
    return (
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-12 text-center max-w-xl mx-auto mt-6">
        <CalendarDays className="w-9 h-9 text-slate-500 mx-auto mb-3" />
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Upload study material first
        </h2>
        <p className="text-sm text-slate-400 mt-1.5 mb-6">
          Add study materials to build a personalized 7-day study schedule aligned with your weak topics and exam date.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('materials')}
          className="px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
        >
          Go to Study Materials
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Schedule Generator Form */}
      <section className="bg-[#111827] border border-slate-800/90 rounded-xl p-6">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                7-Day Adaptive Study Planner
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Balances uploaded materials with weak topics surfaced from your quiz history
              </p>
            </div>
            {detectedWeakTopics.length > 0 && (
              <div className="text-xs text-amber-400">
                Auto-prioritizing {detectedWeakTopics.length} weak{' '}
                {detectedWeakTopics.length === 1 ? 'topic' : 'topics'}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="schedule-title" className="block text-xs font-medium text-slate-300">
                Plan Title
              </label>
              <input
                id="schedule-title"
                type="text"
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                maxLength={160}
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="schedule-exam-date" className="block text-xs font-medium text-slate-300">
                Target Exam Date (Optional)
              </label>
              <input
                id="schedule-exam-date"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="schedule-extra-topics" className="block text-xs font-medium text-slate-300">
                Additional Focus Topics
              </label>
              <input
                id="schedule-extra-topics"
                type="text"
                value={customTopics}
                onChange={(e) => setCustomTopics(e.target.value)}
                placeholder="e.g. Raft Consensus, CAP Theorem"
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {error && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2.5">
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating 7-Day Plan...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Study Schedule
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Saved Schedules Selector + 7-Day Interactive Grid */}
      {schedules.length > 0 && activeSchedule && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <select
                aria-label="Select saved study schedule"
                value={activeSchedule.id}
                onChange={(e) => setActiveScheduleId(e.target.value)}
                className="bg-[#111827] border border-slate-800 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-100 focus:outline-none focus:border-sky-500"
              >
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>

              {activeSchedule.examDate && (
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  Exam target: {activeSchedule.examDate}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDeleteSchedule(activeSchedule.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer w-fit"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Schedule
            </button>
          </div>

          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeSchedule.days.map((day, dayIdx) => {
              const completedCount = day.tasks.filter((t) => t.completed).length;
              return (
                <div
                  key={day.dayNumber}
                  className="bg-[#111827] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-sky-400 tabular-nums">
                        {day.dayLabel || `Day ${day.dayNumber}`}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          day.priority === 'High'
                            ? 'text-amber-400'
                            : day.priority === 'Review'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {day.priority} Priority
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-slate-100 leading-snug">
                      {day.focusTopic}
                    </h3>

                    <div className="space-y-2 pt-1">
                      {day.tasks.map((task) => (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => handleToggleTask(dayIdx, task.id)}
                          className="w-full text-left flex items-start gap-2.5 text-xs sm:text-sm text-slate-300 hover:text-slate-100 transition-colors cursor-pointer group"
                        >
                          {task.completed ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-500 group-hover:text-sky-400 shrink-0 mt-0.5" />
                          )}
                          <span className={task.completed ? 'line-through text-slate-500' : ''}>
                            {task.description}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {day.durationMinutes} min
                    </span>
                    <span>
                      {completedCount}/{day.tasks.length} done
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
