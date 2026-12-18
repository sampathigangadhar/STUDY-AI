import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Filler,
  Legend,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Layers,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  Flashcard,
  NavSection,
  QuizAttempt,
  StudyMaterial,
  StudySchedule,
  StudySummary,
} from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Filler,
  Legend,
);

interface OverviewDashboardProps {
  materials: StudyMaterial[];
  summaries: StudySummary[];
  flashcards: Flashcard[];
  quizzes: QuizAttempt[];
  schedules: StudySchedule[];
  onNavigate: (section: NavSection) => void;
  onLoadSample: () => void;
  loadingSample: boolean;
  onReviewQuiz: (quiz: QuizAttempt) => void;
}

export function OverviewDashboard({
  materials,
  summaries,
  flashcards,
  quizzes,
  schedules,
  onNavigate,
  onLoadSample,
  loadingSample,
  onReviewQuiz,
}: OverviewDashboardProps) {
  const stats = useMemo(() => {
    const totalQuizzes = quizzes.length;
    const avgScore =
      totalQuizzes > 0
        ? Math.round(quizzes.reduce((sum, q) => sum + q.score, 0) / totalQuizzes)
        : 0;
    const masteredCards = flashcards.filter((c) => c.masteryStatus === 'mastered').length;

    const weakTopicCounts = new Map<string, number>();
    for (const q of quizzes) {
      for (const topic of q.weakTopics) {
        weakTopicCounts.set(topic, (weakTopicCounts.get(topic) || 0) + 1);
      }
    }
    const sortedWeakTopics = Array.from(weakTopicCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      totalQuizzes,
      avgScore,
      masteredCards,
      sortedWeakTopics,
    };
  }, [quizzes, flashcards]);

  const orderedQuizzesForChart = useMemo(() => {
    return [...quizzes].reverse().slice(-10);
  }, [quizzes]);

  const scoreTrendData = useMemo(() => {
    return {
      labels: orderedQuizzesForChart.map((q, idx) =>
        `${q.materialTitle.slice(0, 14)}${q.materialTitle.length > 14 ? '...' : ''} #${idx + 1}`,
      ),
      datasets: [
        {
          label: 'Quiz Score (%)',
          data: orderedQuizzesForChart.map((q) => q.score),
          borderColor: '#38BDF8',
          backgroundColor: 'rgba(56, 189, 248, 0.14)',
          borderWidth: 2,
          pointBackgroundColor: '#38BDF8',
          pointBorderColor: '#0B0F17',
          pointBorderWidth: 2,
          pointRadius: 4,
          tension: 0.3,
          fill: true,
        },
      ],
    };
  }, [orderedQuizzesForChart]);

  const weakTopicChartData = useMemo(() => {
    return {
      labels: stats.sortedWeakTopics.map(([topic]) =>
        topic.length > 26 ? `${topic.slice(0, 26)}...` : topic,
      ),
      datasets: [
        {
          label: 'Missed Assessments',
          data: stats.sortedWeakTopics.map(([, count]) => count),
          backgroundColor: 'rgba(244, 63, 94, 0.72)',
          borderColor: '#FB7185',
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    };
  }, [stats.sortedWeakTopics]);

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#111827',
        borderColor: '#1E293B',
        borderWidth: 1,
        titleColor: '#F8FAFC',
        bodyColor: '#CBD5E1',
      },
    },
    scales: {
      y: {
        min: 0,
        max: 100,
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94A3B8', font: { family: 'JetBrains Mono', size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: { color: '#94A3B8', font: { family: 'DM Sans', size: 11 } },
      },
    },
  };

  const barOptions = {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#111827',
        borderColor: '#1E293B',
        borderWidth: 1,
        titleColor: '#F8FAFC',
        bodyColor: '#CBD5E1',
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: { stepSize: 1, color: '#94A3B8', font: { family: 'JetBrains Mono', size: 11 } },
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
      },
      y: {
        grid: { display: false },
        ticks: { color: '#CBD5E1', font: { family: 'DM Sans', size: 12 } },
      },
    },
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800/90 bg-[#111827]">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-sky-400 tracking-wide">
                Personalized Learning Workspace
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-100 leading-tight max-w-xl">
                Turn lecture notes and textbooks into active recall mastery
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Upload PDF, DOCX, or TXT materials to generate structured revision notes, interactive
                flashcard decks, adaptive quizzes, and a targeted 7-day exam schedule.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('materials')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Upload Study Material
              </button>

              {materials.length === 0 ? (
                <button
                  type="button"
                  onClick={onLoadSample}
                  disabled={loadingSample}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-600 hover:bg-slate-800/60 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  {loadingSample ? 'Loading Sample...' : 'Load Sample Lecture Notes'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('quizzes')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-600 hover:bg-slate-800/60 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start Practice Quiz
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-full bg-slate-900">
            <img
              src="/src/assets/images/studyai_workspace_banner_1797589389360.jpg"
              alt="Focused dark-mode study desk with open notebooks and index cards"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#111827] via-[#111827]/40 to-transparent lg:block hidden"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#111827] via-transparent to-transparent lg:hidden"
              aria-hidden="true"
            />
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Learning Metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400 mb-2">Study Materials</div>
          <div className="font-mono text-2xl sm:text-3xl font-semibold text-slate-100 tabular-nums">
            {materials.length}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {summaries.length} summaries generated
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400 mb-2">Flashcards Mastered</div>
          <div className="font-mono text-2xl sm:text-3xl font-semibold text-slate-100 tabular-nums">
            {stats.masteredCards}
            <span className="text-base font-normal text-slate-500"> / {flashcards.length}</span>
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Active recall deck progress
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400 mb-2">Average Quiz Score</div>
          <div className="font-mono text-2xl sm:text-3xl font-semibold text-slate-100 tabular-nums">
            {stats.totalQuizzes > 0 ? `${stats.avgScore}%` : '--'}
          </div>
          <div className="text-xs text-slate-400 mt-2 tabular-nums">
            {stats.totalQuizzes} {stats.totalQuizzes === 1 ? 'assessment' : 'assessments'} completed
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400 mb-2">Weak Topics Identified</div>
          <div className="font-mono text-2xl sm:text-3xl font-semibold text-slate-100 tabular-nums">
            {stats.sortedWeakTopics.length}
          </div>
          <div className="text-xs text-slate-400 mt-2 tabular-nums">
            {schedules.length} active study {schedules.length === 1 ? 'plan' : 'plans'}
          </div>
        </div>
      </section>

      {/* Chart.js Analytics Grid */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800/90 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Quiz Performance Trend
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Percentage scores across your recent assessments
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quizzes')}
              className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              Take Quiz
            </button>
          </div>

          {orderedQuizzesForChart.length > 0 ? (
            <div className="h-[240px]">
              <Line data={scoreTrendData} options={lineOptions} />
            </div>
          ) : (
            <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-slate-800 rounded-lg p-6">
              <p className="text-sm text-slate-300 font-medium">No quiz scores recorded yet</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Complete your first AI-generated quiz to track score progression over time.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#111827] border border-slate-800/90 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Weak Topics & Focus Gaps
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Topics requiring targeted review from missed questions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              Plan Review
            </button>
          </div>

          {stats.sortedWeakTopics.length > 0 ? (
            <div className="h-[240px]">
              <Bar data={weakTopicChartData} options={barOptions} />
            </div>
          ) : (
            <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-slate-800 rounded-lg p-6">
              <p className="text-sm text-slate-300 font-medium">No weak topics detected yet</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Missed quiz topics automatically surface here to guide your adaptive study schedule.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Split: Quiz History Table & Quick Study Workflows */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#111827] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-100">Recent Quiz History</h3>
            {quizzes.length > 0 && (
              <span className="text-xs text-slate-400 tabular-nums">
                Showing latest {Math.min(quizzes.length, 6)}
              </span>
            )}
          </div>

          {quizzes.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-300">No assessment history yet.</p>
              <p className="text-xs text-slate-400 mt-1">
                Generate a quiz from any uploaded study material to view scores and explanations.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                    <th className="py-3 px-6 font-medium">Material</th>
                    <th className="py-3 px-4 font-medium">Format</th>
                    <th className="py-3 px-4 font-medium text-right">Score</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-6 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {quizzes.slice(0, 6).map((quiz) => {
                    const passed = quiz.score >= 70;
                    return (
                      <tr key={quiz.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-6">
                          <div className="font-medium text-slate-100 truncate max-w-[220px]">
                            {quiz.materialTitle}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {new Date(quiz.createdAt).toLocaleDateString()} · {quiz.correctCount}/{quiz.questionCount} correct
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                          {quiz.format}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-100">
                          {quiz.score}%
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {passed ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Strong
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Needs Review
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => onReviewQuiz(quiz)}
                            className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-[#111827] border border-slate-800/90 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100 mb-1">
              Study Tools
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Jump directly to any workflow for your active material
            </p>

            <div className="divide-y divide-slate-800/70">
              <button
                type="button"
                onClick={() => onNavigate('summaries')}
                className="w-full py-3 flex items-center justify-between text-left hover:text-sky-400 transition-colors cursor-pointer group"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-slate-200 group-hover:text-sky-400">
                  <BookOpen className="w-4 h-4 text-slate-400 group-hover:text-sky-400" />
                  Generate Revision Summary
                </span>
                <ArrowRight className="w-4 h-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('flashcards')}
                className="w-full py-3 flex items-center justify-between text-left hover:text-sky-400 transition-colors cursor-pointer group"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-slate-200 group-hover:text-sky-400">
                  <Layers className="w-4 h-4 text-slate-400 group-hover:text-sky-400" />
                  Practice Flashcards
                </span>
                <ArrowRight className="w-4 h-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="w-full py-3 flex items-center justify-between text-left hover:text-sky-400 transition-colors cursor-pointer group"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-slate-200 group-hover:text-sky-400">
                  <CalendarDays className="w-4 h-4 text-slate-400 group-hover:text-sky-400" />
                  Build 7-Day Study Plan
                </span>
                <ArrowRight className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          </div>

          {stats.sortedWeakTopics.length > 0 && (
            <div className="pt-4 border-t border-slate-800/80">
              <div className="text-xs font-medium text-slate-300 mb-2">Priority Weak Topics</div>
              <div className="text-xs text-slate-400 leading-relaxed">
                {stats.sortedWeakTopics.map(([topic]) => topic).join(' · ')}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
