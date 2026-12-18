import React, { useRef, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  FileText,
  Layers,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { NavSection, SourceType, StudyMaterial } from '../types';

interface MaterialsModuleProps {
  materials: StudyMaterial[];
  selectedMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onSaveMaterial: (input: {
    title: string;
    subject: string;
    sourceType: SourceType;
    fileName?: string;
    content: string;
    wordCount: number;
  }) => Promise<StudyMaterial>;
  onDeleteMaterial: (id: string) => Promise<void>;
  onQuickAction: (materialId: string, target: NavSection) => void;
}

export function MaterialsModule({
  materials,
  selectedMaterialId,
  onSelectMaterial,
  onSaveMaterial,
  onDeleteMaterial,
  onQuickAction,
}: MaterialsModuleProps) {
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [sourceType, setSourceType] = useState<SourceType>('paste');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewMaterial, setPreviewMaterial] = useState<StudyMaterial | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const countWords = (txt: string) => {
    const trimmed = txt.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  };

  const handleFileSelected = async (file: File) => {
    setError(null);
    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/extract', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to extract document text.');
      }

      setPastedText(data.content);
      setFileName(data.fileName);
      setSourceType(data.sourceType as SourceType);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').slice(0, 120));
      }
      setInputMode('paste');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process file.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    const cleanSubject = subject.trim() || 'General Studies';
    const cleanContent = pastedText.trim();

    if (!cleanTitle) {
      setError('Please enter a title for this study material.');
      return;
    }
    if (cleanContent.length < 20) {
      setError('Study content must be at least 20 characters long.');
      return;
    }

    setSaving(true);
    try {
      const saved = await onSaveMaterial({
        title: cleanTitle,
        subject: cleanSubject,
        sourceType: fileName ? sourceType : 'paste',
        fileName,
        content: cleanContent.slice(0, 120000),
        wordCount: Math.max(countWords(cleanContent), 1),
      });
      onSelectMaterial(saved.id);
      setTitle('');
      setSubject('');
      setPastedText('');
      setFileName(undefined);
      setSourceType('paste');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save study material.');
    } finally {
      setSaving(false);
    }
  };

  const filteredMaterials = materials.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.content.toLowerCase().includes(q)
    );
  });

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Upload / Paste Form */}
      <section className="lg:col-span-5 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">Add Study Material</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload PDF, DOCX, TXT or paste lecture notes directly
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setInputMode('upload')}
            className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              inputMode === 'upload'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              inputMode === 'paste'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Paste & Edit Text
          </button>
        </div>

        {inputMode === 'upload' && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void handleFileSelected(dropped);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border border-dashed border-slate-700 hover:border-sky-500/70 rounded-xl p-8 text-center bg-[#0B0F17]/60 transition-colors cursor-pointer"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) void handleFileSelected(chosen);
              }}
            />
            {extracting ? (
              <div className="flex flex-col items-center gap-2 text-sky-400">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span className="text-sm font-medium text-slate-200">
                  Extracting document text...
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <UploadCloud className="w-8 h-8 text-sky-400" />
                <span className="text-sm font-medium text-slate-200">
                  Click to select or drag a file here
                </span>
                <span className="text-xs text-slate-400">
                  Supports PDF, DOCX, and TXT up to 15 MB
                </span>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="material-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Material Title
              </label>
              <input
                id="material-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder="e.g. Neural Networks Ch. 3"
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label htmlFor="material-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                Subject / Course
              </label>
              <input
                id="material-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={80}
                placeholder="e.g. Machine Learning"
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="material-content" className="block text-xs font-medium text-slate-300">
                Extracted / Pasted Study Text
              </label>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {countWords(pastedText)} words
              </span>
            </div>
            <textarea
              id="material-content"
              rows={8}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your lecture notes, textbook excerpts, or upload a document above..."
              className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 resize-y leading-relaxed"
            />
            {fileName && (
              <div className="text-xs text-slate-400 mt-1.5">
                Source file: <span className="text-slate-200">{fileName}</span>
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || extracting}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving Material...' : 'Save Study Material'}
          </button>
        </form>
      </section>

      {/* Right: Library List & Preview */}
      <section className="lg:col-span-7 space-y-4">
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">Material Library</h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {materials.length} {materials.length === 1 ? 'document' : 'documents'} indexed
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title or subject..."
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="border border-dashed border-slate-800 rounded-xl p-10 text-center">
              <FileText className="w-8 h-8 text-slate-500 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-200">
                {materials.length === 0 ? 'No study materials uploaded yet' : 'No matching materials found'}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Upload a PDF, DOCX, or TXT file on the left, or paste notes directly to begin generating summaries and quizzes.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {filteredMaterials.map((mat) => {
                const isSelected = mat.id === selectedMaterialId;
                return (
                  <div
                    key={mat.id}
                    className={`py-4 first:pt-2 last:pb-2 transition-colors ${
                      isSelected ? 'bg-sky-500/[0.04] -mx-5 px-5' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMaterial(mat.id);
                            setPreviewMaterial(previewMaterial?.id === mat.id ? null : mat);
                          }}
                          className="font-display text-base font-semibold text-slate-100 hover:text-sky-400 transition-colors text-left cursor-pointer"
                        >
                          {mat.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="text-slate-300">{mat.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase">{mat.sourceType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{mat.wordCount.toLocaleString()} words</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{new Date(mat.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onQuickAction(mat.id, 'summaries')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                          Summarize
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickAction(mat.id, 'flashcards')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Layers className="w-3.5 h-3.5 text-sky-400" />
                          Cards
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickAction(mat.id, 'quizzes')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <CheckSquare className="w-3.5 h-3.5 text-sky-400" />
                          Quiz
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMaterial(mat.id)}
                          aria-label={`Delete ${mat.title}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {previewMaterial?.id === mat.id && (
                      <div className="mt-3 pt-3 border-t border-slate-800/70">
                        <div className="text-xs font-medium text-slate-300 mb-1.5">Extracted Text Preview</div>
                        <pre className="text-xs text-slate-300 bg-[#0B0F17] border border-slate-800 rounded-lg p-3.5 max-h-56 overflow-y-auto whitespace-pre-wrap font-sans leading-relaxed">
                          {mat.content}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
