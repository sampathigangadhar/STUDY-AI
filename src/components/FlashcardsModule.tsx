import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { DifficultyLevel, Flashcard, MasteryStatus, NavSection, StudyMaterial } from '../types';

interface FlashcardsModuleProps {
  materials: StudyMaterial[];
  flashcards: Flashcard[];
  selectedMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onCreateFlashcards: (
    cards: Array<Omit<Flashcard, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<Flashcard[]>;
  onUpdateMastery: (flashcardId: string, status: MasteryStatus) => Promise<void>;
  onDeleteFlashcard: (flashcardId: string) => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

export function FlashcardsModule({
  materials,
  flashcards,
  selectedMaterialId,
  onSelectMaterial,
  onCreateFlashcards,
  onUpdateMastery,
  onDeleteFlashcard,
  onNavigate,
}: FlashcardsModuleProps) {
  const [cardCount, setCardCount] = useState(10);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'review' | 'mastered'>('all');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) || materials[0] || null,
    [materials, selectedMaterialId],
  );

  const filteredCards = useMemo(() => {
    let list = flashcards;
    if (materialFilter !== 'all') {
      list = list.filter((c) => c.materialId === materialFilter);
    }
    if (filterMode === 'review') {
      list = list.filter((c) => c.masteryStatus !== 'mastered');
    } else if (filterMode === 'mastered') {
      list = list.filter((c) => c.masteryStatus === 'mastered');
    }
    if (shuffledOrder) {
      const orderMap = new Map(shuffledOrder.map((id, idx) => [id, idx]));
      list = [...list].sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
    }
    return list;
  }, [flashcards, materialFilter, filterMode, shuffledOrder]);

  const safeIndex = filteredCards.length > 0 ? Math.min(currentIndex, filteredCards.length - 1) : 0;
  const currentCard = filteredCards[safeIndex] || null;

  const handlePrev = useCallback(() => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + filteredCards.length) % filteredCards.length);
  }, [filteredCards.length]);

  const handleNext = useCallback(() => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % filteredCards.length);
  }, [filteredCards.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.code === 'ArrowRight') {
        handleNext();
      } else if (e.code === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev]);

  const handleGenerate = async () => {
    if (!selectedMaterial) return;
    setError(null);
    setGenerating(true);
    try {
      const response = await fetch('/api/ai/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedMaterial.title,
          subject: selectedMaterial.subject,
          content: selectedMaterial.content,
          count: cardCount,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate flashcards.');
      }

      const items = (data.flashcards || []) as Array<{
        question: string;
        answer: string;
        topic: string;
        difficulty: DifficultyLevel;
      }>;

      await onCreateFlashcards(
        items.map((item) => ({
          materialId: selectedMaterial.id,
          materialTitle: selectedMaterial.title,
          question: item.question,
          answer: item.answer,
          topic: item.topic || selectedMaterial.subject,
          difficulty: ['Easy', 'Medium', 'Hard'].includes(item.difficulty) ? item.difficulty : 'Medium',
          masteryStatus: 'new',
        })),
      );

      setMaterialFilter(selectedMaterial.id);
      setFilterMode('all');
      setCurrentIndex(0);
      setIsFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate flashcards.');
    } finally {
      setGenerating(false);
    }
  };

  const handleShuffle = () => {
    const ids = filteredCards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffledOrder(ids);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleRateCard = async (status: MasteryStatus) => {
    if (!currentCard) return;
    await onUpdateMastery(currentCard.id, status);
    if (filteredCards.length > 1) {
      handleNext();
    } else {
      setIsFlipped(false);
    }
  };

  if (materials.length === 0) {
    return (
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-12 text-center max-w-xl mx-auto mt-6">
        <Layers className="w-9 h-9 text-slate-500 mx-auto mb-3" />
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Upload study material first
        </h2>
        <p className="text-sm text-slate-400 mt-1.5 mb-6">
          Add study notes or textbooks to automatically generate topic-labeled active recall flashcards.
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
      {/* Generator Bar */}
      <section className="bg-[#111827] border border-slate-800/90 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid sm:grid-cols-2 gap-4 flex-1">
          <div className="space-y-1.5">
            <label htmlFor="fc-material-select" className="block text-xs font-medium text-slate-300">
              Source Material
            </label>
            <select
              id="fc-material-select"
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
            <label htmlFor="fc-count-select" className="block text-xs font-medium text-slate-300">
              Cards to Generate
            </label>
            <select
              id="fc-count-select"
              value={cardCount}
              onChange={(e) => setCardCount(Number(e.target.value))}
              className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value={6}>6 Flashcards</option>
              <option value={10}>10 Flashcards</option>
              <option value={15}>15 Flashcards</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating || !selectedMaterial}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Building Deck...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Flashcards
            </>
          )}
        </button>
      </section>

      {error && (
        <div className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Filter & Controls Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg w-fit">
          {(['all', 'review', 'mastered'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setFilterMode(mode);
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === mode
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode === 'all' ? 'All Cards' : mode === 'review' ? 'Needs Review' : 'Mastered'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Filter deck by material"
            value={materialFilter}
            onChange={(e) => {
              setMaterialFilter(e.target.value);
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className="bg-[#111827] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 max-w-[200px]"
          >
            <option value="all">All Materials</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleShuffle}
            disabled={filteredCards.length < 2}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-800 bg-[#111827] hover:bg-slate-800/70 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Shuffle
          </button>
        </div>
      </div>

      {/* Interactive 3D Flashcard Stage */}
      {!currentCard ? (
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-12 text-center">
          <Layers className="w-8 h-8 text-slate-500 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-200">No flashcards match this filter</p>
          <p className="text-xs text-slate-400 mt-1">
            Generate flashcards from a study material above or switch filters to review your deck.
          </p>
        </div>
      ) : (
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>
              {currentCard.topic} · {currentCard.difficulty} ·{' '}
              <span className={currentCard.masteryStatus === 'mastered' ? 'text-emerald-400' : 'text-amber-400'}>
                {currentCard.masteryStatus === 'mastered' ? 'Mastered' : 'In Review'}
              </span>
            </span>
            <span className="font-mono tabular-nums">
              Card {safeIndex + 1} of {filteredCards.length}
            </span>
          </div>

          <div className="perspective-1200">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsFlipped((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setIsFlipped((prev) => !prev);
                }
              }}
              className={`relative w-full min-h-[290px] sm:min-h-[320px] transition-transform duration-500 preserve-3d cursor-pointer select-none ${
                isFlipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front Face */}
              <div className="absolute inset-0 backface-hidden bg-[#111827] border border-slate-800 rounded-xl p-8 sm:p-10 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Question</span>
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <RotateCw className="w-3.5 h-3.5" />
                    Click or press Space to reveal
                  </span>
                </div>

                <div className="my-auto py-4 text-center">
                  <p className="font-display text-xl sm:text-2xl font-semibold text-slate-100 leading-snug">
                    {currentCard.question}
                  </p>
                </div>

                <div className="text-center text-xs text-slate-500 truncate">
                  {currentCard.materialTitle}
                </div>
              </div>

              {/* Back Face */}
              <div className="absolute inset-0 backface-hidden rotate-y-180 bg-[#141E30] border border-sky-500/40 rounded-xl p-8 sm:p-10 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-sky-400">
                  <span>Answer</span>
                  <span className="text-slate-400">Click to flip back</span>
                </div>

                <div className="my-auto py-4 text-center">
                  <p className="text-base sm:text-lg text-slate-100 leading-relaxed max-w-xl mx-auto">
                    {currentCard.answer}
                  </p>
                </div>

                <div className="text-center text-xs text-slate-400">
                  Rate your recall below to track mastery
                </div>
              </div>
            </div>
          </div>

          {/* Stage Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-800 bg-[#111827] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-800 bg-[#111827] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleRateCard('review')}
                className="px-4 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Needs Review
              </button>
              <button
                type="button"
                onClick={() => handleRateCard('mastered')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Mastered
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deck Directory */}
      {filteredCards.length > 0 && (
        <section className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-100">
              Deck Index
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {filteredCards.length} cards
            </span>
          </div>

          <div className="divide-y divide-slate-800/70">
            {filteredCards.map((card, idx) => (
              <div
                key={card.id}
                className="py-3 flex items-start justify-between gap-4 hover:bg-slate-800/20 -mx-3 px-3 rounded-lg transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setIsFlipped(false);
                  }}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="text-sm font-medium text-slate-100 truncate">
                    {card.question}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {card.topic} · {card.difficulty} ·{' '}
                    <span className={card.masteryStatus === 'mastered' ? 'text-emerald-400' : 'text-amber-400'}>
                      {card.masteryStatus === 'mastered' ? 'Mastered' : 'Review'}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFlashcard(card.id)}
                  aria-label="Delete flashcard"
                  className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
