import React from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  Layers,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NavSection } from '../types';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    materials: number;
    summaries: number;
    flashcards: number;
    quizzes: number;
    schedules: number;
  };
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  countKey?: keyof SidebarProps['counts'];
}> = [
  { id: 'overview', label: 'Analytics & Overview', icon: BarChart3 },
  { id: 'materials', label: 'Study Materials', icon: FileText, countKey: 'materials' },
  { id: 'summaries', label: 'Revision Summaries', icon: BookOpen, countKey: 'summaries' },
  { id: 'flashcards', label: 'Flashcard Studio', icon: Layers, countKey: 'flashcards' },
  { id: 'quizzes', label: 'Quizzes & Assessment', icon: CheckSquare, countKey: 'quizzes' },
  { id: 'schedule', label: 'Study Schedule', icon: CalendarDays, countKey: 'schedules' },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  user,
  authReady,
  onSignIn,
  onSignOut,
  mobileOpen,
  onCloseMobile,
  counts,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-[#0F1521] border-r border-slate-800/80 w-[264px]">
      <div className="px-6 py-5 border-b border-slate-800/80 flex items-center justify-between">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('overview');
            onCloseMobile();
          }}
          className="font-display text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          StudyAI
        </a>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const count = item.countKey ? counts[item.countKey] : null;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-sky-500/12 text-sky-400'
                  : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/50'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {count !== null && count > 0 && (
                <span className="font-mono text-xs tabular-nums text-slate-400 ml-2 shrink-0">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="text-xs text-slate-400 px-1">
          Storage: <span className="text-slate-200 font-medium">{user ? 'Cloud Firestore' : 'Local JSON Storage'}</span>
        </div>

        {!authReady ? (
          <div className="h-10 rounded-lg bg-slate-800/60 animate-pulse" />
        ) : user ? (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-3 px-1">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Student profile'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center text-xs font-semibold shrink-0">
                  {(user.displayName || user.email || 'S').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-100 truncate">
                  {user.displayName || 'Student'}
                </div>
                <div className="text-xs text-slate-400 truncate">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5 text-sky-400" />
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
