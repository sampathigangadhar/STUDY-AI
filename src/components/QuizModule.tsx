import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { NavSection, QuizAttempt, QuizFormat, QuizQuestion, StudyMaterial } from '../types';

interface QuizModuleProps {
  materials: StudyMaterial[];
  quizzes: QuizAttempt[];
  selectedMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onSaveQuizAttempt: (attempt: Omit<QuizAttempt, 'id' | 'ownerId' | 'createdAt'>) => Promise<QuizAttempt>;
  initialReviewQuiz: QuizAttempt | null;
  onClearInitialReview: () => void;
  onNavigate: (section: NavSection) => void;
}

export function QuizModule({
  materials,
  quizzes,
  selectedMaterialId,
  onSelectMaterial,
  onSaveQuizAttempt,
  initialReviewQuiz,
  onClearInitialReview,
  onNavigate,
}: QuizModuleProps) {
  const [format, setFormat] = useState<QuizFormat>('MCQ');
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeQuestions, setActiveQuestions] = useState<QuizQuestion[] | null>(null);
  const [activeMeta, setActiveMeta] = useState<{
    materialId: string;
    materialTitle: string;
    format: QuizFormat;
  } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [reviewAttempt, setReviewAttempt] = useState<QuizAttempt | null>(initialReviewQuiz);

  useEffect(() => {
    if (initialReviewQuiz) {
      setReviewAttempt(initialReviewQuiz);
      setActiveQuestions(null);
      onClearInitialReview();
    }
  }, [initialReviewQuiz, onClearInitialReview]);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) || materials[0] || null,
    [materials, selectedMaterialId],
  );

  const handleGenerateQuiz = async () => {
    if (!selectedMaterial) return;
    setError(null);
    setReviewAttempt(null);
    setGenerating(true);
    try {
      const response = await fetch('/api/ai/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedMaterial.title,
          subject: selectedMaterial.subject,
          content: selectedMaterial.content,
          format,
          questionCount,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate quiz.');
      }
      const questions = (data.questions || []) as QuizQuestion[];
      if (questions.length === 0) {
        throw new Error('No questions were generated. Please try again.');
      }
      setActiveQuestions(questions);
      setActiveMeta({
        materialId: selectedMaterial.id,
        materialTitle: selectedMaterial.title,
        format,
      });
      setAnswers({});
      setCurrentQIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuestions || !activeMeta) return;
    setError(null);
    setEvaluating(true);
    try {
      const response = await fetch('/api/ai/quiz/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questions: activeQuestions,
          answers,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to evaluate quiz.');
      }

      const saved = await onSaveQuizAttempt({
        materialId: activeMeta.materialId,
        materialTitle: activeMeta.materialTitle,
        format: activeMeta.format,
        questionCount: data.questionCount,
        correctCount: data.correctCount,
        score: data.score,
        weakTopics: data.weakTopics || [],
        questions: data.questions || [],
      });

      setActiveQuestions(null);
      setReviewAttempt(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate answers.');
    } finally {
      setEvaluating(false);
    }
  };

  if (materials.length === 0) {
    return (
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-12 text-center max-w-xl mx-auto mt-6">
        <CheckSquare className="w-9 h-9 text-slate-500 mx-auto mb-3" />
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Upload study material first
        </h2>
        <p className="text-sm text-slate-400 mt-1.5 mb-6">
          Add study notes or textbooks to generate MCQ, True/False, or Short Answer assessments with automated grading.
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

  // Active Quiz Taking View
  if (activeQuestions && activeMeta) {
    const q = activeQuestions[currentQIndex];
    const answeredCount = activeQuestions.filter((item) => (answers[item.id] || '').trim().length > 0).length;
    const progressPct = Math.round(((currentQIndex + 1) / activeQuestions.length) * 100);

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {activeMeta.materialTitle} · {activeMeta.format}
            </span>
            <span className="font-mono tabular-nums">
              Question {currentQIndex + 1} of {activeQuestions.length}
            </span>
          </div>
          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs text-sky-400 font-medium">
              {q.type} · Topic: {q.topic}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-100 leading-snug">
              {q.prompt}
            </h2>
          </div>

          {q.type === 'Short Answer' ? (
            <div>
              <label htmlFor={`short-answer-${q.id}`} className="block text-xs text-slate-400 mb-2">
                Your Written Response
              </label>
              <textarea
                id={`short-answer-${q.id}`}
                rows={4}
                value={answers[q.id] || ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Write a concise, accurate explanation..."
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              {(q.options || []).map((option, idx) => {
                const selected = answers[q.id] === option;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: option }))}
                    className={`w-full text-left px-4 py-3.5 rounded-lg border text-sm transition-colors cursor-pointer flex items-center gap-3 ${
                      selected
                        ? 'bg-sky-500/12 border-sky-500 text-slate-100'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        selected ? 'border-sky-400' : 'border-slate-600'
                      }`}
                    >
                      {selected && <span className="w-2 h-2 rounded-full bg-sky-400" />}
                    </span>
                    <span>{option}</span>
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2.5">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentQIndex === 0}
                onClick={() => setCurrentQIndex((i) => Math.max(i - 1, 0))}
                className="px-3.5 py-2 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveQuestions(null);
                  setError(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Cancel Quiz
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                {answeredCount}/{activeQuestions.length} answered
              </span>
              {currentQIndex < activeQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentQIndex((i) => i + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Next Question
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  disabled={evaluating}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {evaluating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Evaluating Answers...
                    </>
                  ) : (
                    'Submit & Evaluate Quiz'
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quiz Configurator */}
      <section className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">Generate Assessment</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Configure format and question count to test comprehension and uncover weak topics
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="quiz-material-select" className="block text-xs font-medium text-slate-300">
              Study Material
            </label>
            <select
              id="quiz-material-select"
              value={selectedMaterial?.id || ''}
              onChange={(e) => onSelectMaterial(e.target.value)}
              className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
            >
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quiz-format-select" className="block text-xs font-medium text-slate-300">
              Question Format
            </label>
            <select
              id="quiz-format-select"
              value={format}
              onChange={(e) => setFormat(e.target.value as QuizFormat)}
              className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value="MCQ">Multiple Choice (MCQ)</option>
              <option value="True/False">True / False</option>
              <option value="Short Answer">Short Answer</option>
              <option value="Mixed">Mixed Formats</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quiz-count-select" className="block text-xs font-medium text-slate-300">
              Number of Questions
            </label>
            <select
              id="quiz-count-select"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value={5}>5 Questions</option>
              <option value={8}>8 Questions</option>
              <option value={10}>10 Questions</option>
              <option value={12}>12 Questions</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2.5">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleGenerateQuiz}
            disabled={generating || !selectedMaterial}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating Quiz...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Start Quiz
              </>
            )}
          </button>
        </div>
      </section>

      {/* Assessment Results & Past History */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[#111827] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-100">Attempt History</h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">{quizzes.length}</span>
          </div>

          {quizzes.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 leading-relaxed">
              No completed quizzes yet. Generate an assessment above to test your mastery.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {quizzes.map((attempt) => {
                const isSelected = reviewAttempt?.id === attempt.id;
                return (
                  <button
                    key={attempt.id}
                    type="button"
                    onClick={() => setReviewAttempt(attempt)}
                    className="w-full py-3 first:pt-1 last:pb-1 text-left cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-medium truncate ${
                          isSelected ? 'text-sky-400' : 'text-slate-200 group-hover:text-sky-300'
                        }`}
                      >
                        {attempt.materialTitle}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-100 tabular-nums shrink-0">
                        {attempt.score}%
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      {attempt.format} · {attempt.correctCount}/{attempt.questionCount} ·{' '}
                      {new Date(attempt.createdAt).toLocaleDateString()}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="lg:col-span-8 bg-[#111827] border border-slate-800/90 rounded-xl p-6 sm:p-8">
          {!reviewAttempt ? (
            <div className="py-12 text-center">
              <CheckSquare className="w-8 h-8 text-slate-500 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-200">Select a quiz attempt or start a new one</p>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Detailed answer explanations, automated short-answer grading, and weak topic detection appear here after submission.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
                <div>
                  <div className="text-xs text-slate-400 mb-1">
                    {reviewAttempt.format} · {new Date(reviewAttempt.createdAt).toLocaleDateString()}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-slate-100">
                    {reviewAttempt.materialTitle}
                  </h3>
                </div>

                <div className="text-left sm:text-right">
                  <div className="font-mono text-3xl font-bold text-slate-100 tabular-nums">
                    {reviewAttempt.score}%
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {reviewAttempt.correctCount} of {reviewAttempt.questionCount} correct
                  </div>
                </div>
              </div>

              {reviewAttempt.weakTopics.length > 0 && (
                <div className="bg-[#0B0F17] border border-amber-500/30 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                      <AlertCircle className="w-4 h-4" />
                      Weak Topics Detected
                    </div>
                    <p className="text-xs text-slate-300">
                      {reviewAttempt.weakTopics.join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('schedule')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                    Update Study Plan
                  </button>
                </div>
              )}

              <div className="divide-y divide-slate-800/80">
                {reviewAttempt.questions.map((item, idx) => (
                  <div key={item.id || idx} className="py-5 first:pt-2 last:pb-2 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-sm font-semibold text-slate-100 leading-snug">
                        <span className="font-mono text-xs text-slate-500 mr-2 tabular-nums">
                          Q{idx + 1}.
                        </span>
                        {item.prompt}
                      </div>
                      {item.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          Correct
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 shrink-0">
                          <XCircle className="w-4 h-4" />
                          Incorrect
                        </span>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3">
                        <div className="text-slate-400 mb-1">Your Answer</div>
                        <div className={item.isCorrect ? 'text-emerald-300' : 'text-rose-300'}>
                          {item.userAnswer || '(Blank)'}
                        </div>
                      </div>
                      <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3">
                        <div className="text-slate-400 mb-1">Correct Answer</div>
                        <div className="text-slate-100">{item.correctAnswer}</div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      <span className="text-slate-400 font-medium">Explanation ({item.topic}): </span>
                      {item.feedback || item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
