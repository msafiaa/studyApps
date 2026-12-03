import React, { useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  CheckSquare,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Settings,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/notes', label: 'My Notes', icon: FileText },
  { to: '/mcq', label: 'MCQ Practice', icon: CheckSquare },
  { to: '/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/short-answer', label: 'Short Answers', icon: MessageSquareText },
  { to: '/calculations', label: 'Calculation Practice', icon: Calculator },
  { to: '/random-practice', label: 'Random Practice', icon: Shuffle },
  { to: '/mistakes', label: 'Mistake Bank', icon: AlertTriangle },
  { to: '/progress', label: 'My Progress', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { progress, settingsInfo } = useStudy();
  const location = useLocation();

  const unresolvedMistakes = progress?.summary?.unresolved_mistakes ?? 0;
  const groqReady = settingsInfo?.groq_configured;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5">
      <div>
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="mb-6 flex items-center gap-3 px-2"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-lavender-600 to-blush-400 text-white shadow-soft">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-lg font-extrabold tracking-tight text-slate-900">
              StudyBuddy <span className="text-lavender-600">AI</span>
            </span>
            <span className="block text-[11px] font-medium text-slate-400">
              Exam Prep Companion
            </span>
          </div>
        </Link>

        {/* Featured Exam Mode CTA */}
        <Link
          to="/exam"
          onClick={() => setMobileOpen(false)}
          className={`mb-5 flex items-center justify-between rounded-2xl p-3.5 text-sm font-bold shadow-soft transition ${
            location.pathname === '/exam'
              ? 'bg-lavender-700 text-white'
              : 'bg-gradient-to-r from-lavender-600 to-blush-500 text-white hover:opacity-95'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <GraduationCap className="h-5 w-5" />
            Exam Mode
          </span>
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold">
            Timed
          </span>
        </Link>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-lavender-100 text-lavender-800 shadow-sm'
                    : 'text-slate-600 hover:bg-lavender-50 hover:text-lavender-700'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </span>
              {to === '/mistakes' && unresolvedMistakes > 0 && (
                <span className="rounded-full bg-blush-100 px-2 py-0.5 text-xs font-bold text-blush-500">
                  {unresolvedMistakes}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mt-6 rounded-2xl border border-lavender-200 bg-lavender-50/70 p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Sparkles className="h-4 w-4 text-lavender-600" />
          <span>Groq AI Engine</span>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              groqReady ? 'bg-emerald-500' : 'bg-amber-400'
            }`}
          />
          <span className="text-xs text-slate-600">
            {groqReady ? 'API Connected (Backend .env)' : 'Set GROQ_API_KEY in .env'}
          </span>
        </div>
        {!groqReady && (
          <Link
            to="/settings"
            onClick={() => setMobileOpen(false)}
            className="mt-2 inline-block text-xs font-semibold text-lavender-700 underline"
          >
            Check Settings
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-lavender-50 text-slate-800">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-lavender-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-lavender-600 to-blush-400 text-white">
            <Brain className="h-4 w-4" />
          </div>
          <span className="font-extrabold text-slate-900">StudyBuddy AI</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/exam"
            className="rounded-xl bg-lavender-600 px-3 py-1.5 text-xs font-bold text-white"
          >
            Exam Mode
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-lavender-200 p-2 text-slate-700"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-72 overflow-y-auto shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-lavender-50"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Desktop Layout */}
      <div className="mx-auto flex max-w-[1440px]">
        <aside className="sticky top-0 hidden h-screen w-68 shrink-0 overflow-y-auto border-r border-lavender-200 bg-white lg:block">
          {sidebarContent}
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
