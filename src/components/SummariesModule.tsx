import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, Loader2, Sparkles, Trash2 } from 'lucide-react';
import type { NavSection, StudyMaterial, StudySummary } from '../types';

interface SummariesModuleProps {
  materials: StudyMaterial[];
  summaries: StudySummary[];
  selectedMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onSaveSummary: (input: Omit<StudySummary, 'id' | 'ownerId' | 'createdAt'>) => Promise<StudySummary>;
  onDeleteSummary: (id: string) => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

export function SummariesModule({
  materials,
  summaries,
  selectedMaterialId,
  onSelectMaterial,
  onSaveSummary,
  onDeleteSummary,
  onNavigate,
}: SummariesModuleProps) {
  const [activeSummaryId, setActiveSummaryId] = useState<string | null>(summaries[0]?.id || null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) || materials[0] || null,
    [materials, selectedMaterialId],
  );

  const activeSummary = useMemo(
    () => summaries.find((s) => s.id === activeSummaryId) || summaries[0] || null,
    [summaries, activeSummaryId],
  );

  const handleGenerate = async () => {
    if (!selectedMaterial) return;
    setError(null);
    setGenerating(true);
    try {
      const response = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedMaterial.title,
          subject: selectedMaterial.subject,
          content: selectedMaterial.content,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate summary.');
      }

      const saved = await onSaveSummary({
        materialId: selectedMaterial.id,
        materialTitle: selectedMaterial.title,
        topicOverview: data.topicOverview || '',
        keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts : [],
        definitions: Array.isArray(data.definitions) ? data.definitions : [],
        corePrinciples: Array.isArray(data.corePrinciples) ? data.corePrinciples : [],
        quickRevisionPoints: Array.isArray(data.quickRevisionPoints) ? data.quickRevisionPoints : [],
      });
      setActiveSummaryId(saved.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate revision notes.');
    } finally {
      setGenerating(false);
    }
  };

  const formatMarkdown = (sum: StudySummary): string => {
    const lines = [
      `# ${sum.materialTitle} — Revision Notes`,
      '',
      '## Topic Overview',
      sum.topicOverview,
      '',
      '## Key Concepts',
      ...sum.keyConcepts.map((c) => `- ${c}`),
      '',
      '## Key Definitions',
      ...sum.definitions.map((d) => `- **${d.term}**: ${d.definition}`),
      '',
      '## Core Principles',
      ...sum.corePrinciples.map((p) => `- ${p}`),
      '',
      '## Quick Revision Points',
      ...sum.quickRevisionPoints.map((q) => `- ${q}`),
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    if (!activeSummary) return;
    await navigator.clipboard.writeText(formatMarkdown(activeSummary));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!activeSummary) return;
    const blob = new Blob([formatMarkdown(activeSummary)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSummary.materialTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (materials.length === 0) {
    return (
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-12 text-center max-w-xl mx-auto mt-6">
        <BookOpen className="w-9 h-9 text-slate-500 mx-auto mb-3" />
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Upload study material first
        </h2>
        <p className="text-sm text-slate-400 mt-1.5 mb-6">
          Add lecture notes, textbook chapters, or a PDF/DOCX file to generate structured revision summaries.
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
      <section className="bg-[#111827] border border-slate-800/90 rounded-xl p-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex-1 max-w-md space-y-1.5">
          <label htmlFor="summary-material-select" className="block text-xs font-medium text-slate-300">
            Select Source Study Material
          </label>
          <select
            id="summary-material-select"
            value={selectedMaterial?.id || ''}
            onChange={(e) => onSelectMaterial(e.target.value)}
            className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
          >
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} ({m.subject})
              </option>
            ))}
          </select>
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
              Synthesizing Notes...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Revision Notes
            </>
          )}
        </button>
      </section>

      {error && (
        <div className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Main Layout: Saved Summaries Sidebar + Active Revision Notes */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[#111827] border border-slate-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-100">Saved Summaries</h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">{summaries.length}</span>
          </div>

          {summaries.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 leading-relaxed">
              No summaries generated yet. Choose a material above and click Generate Revision Notes.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {summaries.map((sum) => {
                const isActive = activeSummary?.id === sum.id;
                return (
                  <div key={sum.id} className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSummaryId(sum.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <div
                        className={`text-sm font-medium truncate transition-colors ${
                          isActive ? 'text-sky-400' : 'text-slate-200 group-hover:text-sky-300'
                        }`}
                      >
                        {sum.materialTitle}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {new Date(sum.createdAt).toLocaleDateString()} · {sum.definitions.length} terms
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSummary(sum.id)}
                      aria-label={`Delete summary for ${sum.materialTitle}`}
                      className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        <article className="lg:col-span-8 bg-[#111827] border border-slate-800/90 rounded-xl p-6 sm:p-8">
          {!activeSummary ? (
            <div className="py-12 text-center">
              <BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-200">Select or generate a study summary</p>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Each summary organizes your notes into an overview, key concepts, definitions, core principles, and quick revision points.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
                <div>
                  <div className="text-xs text-slate-400 mb-1">
                    Structured Revision Notes · {new Date(activeSummary.createdAt).toLocaleDateString()}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-100">
                    {activeSummary.materialTitle}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Markdown'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                </div>
              </header>

              <section className="space-y-2.5">
                <h3 className="font-display text-base font-semibold text-sky-400">
                  01. Topic Overview
                </h3>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-line max-w-[72ch]">
                  {activeSummary.topicOverview}
                </p>
              </section>

              <section className="pt-6 border-t border-slate-800/70 space-y-3">
                <h3 className="font-display text-base font-semibold text-sky-400">
                  02. Key Concepts
                </h3>
                <ul className="space-y-2.5">
                  {activeSummary.keyConcepts.map((concept, idx) => (
                    <li key={idx} className="text-sm text-slate-200 leading-relaxed flex gap-3">
                      <span className="font-mono text-xs text-slate-500 pt-1 tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{concept}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="pt-6 border-t border-slate-800/70 space-y-3">
                <h3 className="font-display text-base font-semibold text-sky-400">
                  03. Essential Definitions
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {activeSummary.definitions.map((item, idx) => (
                    <div key={idx} className="bg-[#0B0F17] border border-slate-800/80 rounded-lg p-4">
                      <div className="font-display text-sm font-semibold text-slate-100 mb-1">
                        {item.term}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {item.definition}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="pt-6 border-t border-slate-800/70 space-y-3">
                <h3 className="font-display text-base font-semibold text-sky-400">
                  04. Core Principles
                </h3>
                <ul className="space-y-2">
                  {activeSummary.corePrinciples.map((principle, idx) => (
                    <li key={idx} className="text-sm text-slate-200 leading-relaxed flex gap-3">
                      <span className="text-sky-400 shrink-0" aria-hidden="true">
                        —
                      </span>
                      <span>{principle}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="pt-6 border-t border-slate-800/70 space-y-3">
                <h3 className="font-display text-base font-semibold text-sky-400">
                  05. Quick Revision Points
                </h3>
                <ul className="space-y-2">
                  {activeSummary.quickRevisionPoints.map((point, idx) => (
                    <li key={idx} className="text-sm text-slate-300 leading-relaxed flex gap-3">
                      <span className="text-emerald-400 shrink-0" aria-hidden="true">
                        ✓
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
