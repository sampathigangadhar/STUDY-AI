import React from 'react';
import { Menu, Plus } from 'lucide-react';
import type { NavSection, StudyMaterial } from '../types';

interface TopBarProps {
  activeSection: NavSection;
  materials: StudyMaterial[];
  selectedMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onOpenMobileMenu: () => void;
  onQuickUpload: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Analytics & Overview',
  materials: 'Study Materials',
  summaries: 'Revision Summaries',
  flashcards: 'Flashcard Studio',
  quizzes: 'Quizzes & Assessment',
  schedule: 'Adaptive Study Schedule',
};

export function TopBar({
  activeSection,
  materials,
  selectedMaterialId,
  onSelectMaterial,
  onOpenMobileMenu,
  onQuickUpload,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur-md border-b border-slate-800/80 px-5 sm:px-8 py-3.5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-400 hidden sm:inline whitespace-nowrap">StudyAI</span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="font-display text-base sm:text-lg font-semibold text-slate-100 truncate">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {materials.length > 0 && activeSection !== 'materials' && (
          <div className="hidden md:flex items-center gap-2">
            <label htmlFor="active-material-select" className="text-xs text-slate-400 whitespace-nowrap">
              Active Material:
            </label>
            <select
              id="active-material-select"
              value={selectedMaterialId}
              onChange={(e) => onSelectMaterial(e.target.value)}
              className="bg-[#111827] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 max-w-[220px] truncate focus:outline-none focus:border-sky-500"
            >
              {materials.map((mat) => (
                <option key={mat.id} value={mat.id}>
                  {mat.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={onQuickUpload}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Upload Material
        </button>
      </div>
    </header>
  );
}
