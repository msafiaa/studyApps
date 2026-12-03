import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  CheckSquare,
  FileText,
  GraduationCap,
  Layers,
  MessageSquareText,
  Shuffle,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';

export default function DashboardPage() {
  const { notes, progress, settingsInfo } = useStudy();
  const summary = progress?.summary || {
    total_attempted: 0,
    total_correct: 0,
    total_incorrect: 0,
    overall_accuracy: 0,
    notes_count: notes.length,
    unresolved_mistakes: 0,
  };
  const weakest = progress?.weakest_topics || [];
  const flashcards = progress?.flashcards || { total: 0, know_it: 0, completion_percent: 0 };

  const quickModes = [
    {
      title: 'MCQ Practice',
      desc: 'Randomised A–D quizzes with misconception breakdowns & simple explanations.',
      to: '/mcq',
      icon: CheckSquare,
      accent: 'from-lavender-500 to-lavender-700',
    },
    {
      title: 'Flashcards',
      desc: 'Active recall flip cards with "Know It" & "Need Practice" tracking.',
      to: '/flashcards',
      icon: Layers,
      accent: 'from-blush-400 to-lavender-500',
    },
    {
      title: 'Short Answers',
      desc: 'Semantic AI marking with model answers & missing keyword feedback.',
      to: '/short-answer',
      icon: MessageSquareText,
      accent: 'from-violet-500 to-purple-700',
    },
    {
      title: 'Calculation Practice',
      desc: 'Step-by-step formula exercises extracted directly from your notes.',
      to: '/calculations',
      icon: Calculator,
      accent: 'from-fuchsia-500 to-lavender-600',
    },
    {
      title: 'Random Practice',
      desc: 'Mix topics, difficulty, MCQs, short answers & calculations.',
      to: '/random-practice',
      icon: Shuffle,
      accent: 'from-indigo-500 to-lavender-600',
    },
    {
      title: 'Exam Mode',
      desc: 'Timed exam simulation with hidden answers until final submission.',
      to: '/exam',
      icon: GraduationCap,
      accent: 'from-lavender-600 to-blush-500',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-lavender-700 via-lavender-600 to-blush-400 p-6 text-white shadow-card sm:p-8">
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Source-Grounded Active Recall</span>
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Ready to master your lecture notes?
            </h1>
            <p className="mt-2 text-sm text-lavender-100 sm:text-base">
              Upload your PDFs or lecture notes, practice with randomised AI questions tied to exact
              page numbers, and turn weak topics into exam confidence.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/notes"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-lavender-700 shadow-sm transition hover:bg-lavender-50"
              >
                <Upload className="h-4 w-4" />
                Upload Lecture Notes
              </Link>
              <Link
                to="/mcq"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/25"
              >
                Start Quick Quiz
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-[260px]">
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
              <p className="text-xs font-medium text-lavender-100">Notes Uploaded</p>
              <p className="mt-1 text-2xl font-extrabold">{notes.length}</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
              <p className="text-xs font-medium text-lavender-100">Accuracy</p>
              <p className="mt-1 text-2xl font-extrabold">{summary.overall_accuracy}%</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
              <p className="text-xs font-medium text-lavender-100">Attempted</p>
              <p className="mt-1 text-2xl font-extrabold">{summary.total_attempted}</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
              <p className="text-xs font-medium text-lavender-100">Mistake Bank</p>
              <p className="mt-1 text-2xl font-extrabold">{summary.unresolved_mistakes}</p>
            </div>
          </div>
        </div>
      </section>

      {settingsInfo && !settingsInfo.groq_configured && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div>
            <p className="font-bold">Groq API Key Needed for AI Generation</p>
            <p className="text-xs text-amber-800">
              {settingsInfo.is_vercel ? (
                <>
                  Add <code className="rounded bg-amber-100 px-1 py-0.5">GROQ_API_KEY</code> in Vercel
                  Project Settings → Environment Variables and redeploy.
                </>
              ) : settingsInfo.is_render ? (
                <>
                  Add <code className="rounded bg-amber-100 px-1 py-0.5">GROQ_API_KEY</code> in Render
                  Dashboard → Environment and redeploy.
                </>
              ) : (
                <>
                  Add your <code className="rounded bg-amber-100 px-1 py-0.5">GROQ_API_KEY</code> inside{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">backend/.env</code> and restart the
                  Flask server to generate questions, flashcards, and AI marking.
                </>
              )}
            </p>
          </div>
          <Link
            to="/settings"
            className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            Go to Settings
          </Link>
        </div>
      )}

      {/* Quick Study Modes */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Study & Exam Modes</h2>
          <Link to="/progress" className="text-xs font-semibold text-lavender-700 hover:underline">
            View Full Analytics →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {quickModes.map((mode) => {
            const Icon = mode.icon;
            return (
              <Link
                key={mode.to}
                to={mode.to}
                className="group rounded-2xl border border-lavender-200/80 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-lavender-400 hover:shadow-card"
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${mode.accent} text-white shadow-sm`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-lavender-600" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{mode.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{mode.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-column insights */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Lecture Notes */}
        <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-lavender-600" />
              <h2 className="text-base font-bold text-slate-900">Your Lecture Notes</h2>
            </div>
            <Link to="/notes" className="text-xs font-semibold text-lavender-700 hover:underline">
              Manage Notes
            </Link>
          </div>
          {notes.length === 0 ? (
            <div className="rounded-xl bg-lavender-50 p-5 text-center">
              <p className="text-sm font-medium text-slate-700">No notes uploaded yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Upload a PDF or document in My Notes to get started.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {notes.slice(0, 4).map((n) => (
                <Link
                  key={n.id}
                  to="/notes"
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-lavender-50/50 p-3 transition hover:border-lavender-300"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{n.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      {n.subject} • {n.topic} • {n.page_count} page(s)
                    </p>
                  </div>
                  {n.has_formulas && (
                    <span className="ml-2 shrink-0 rounded-full bg-blush-100 px-2.5 py-0.5 text-[11px] font-semibold text-blush-500">
                      Formulas
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Weak Topics & Mistake Focus */}
        <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-blush-500" />
              <h2 className="text-base font-bold text-slate-900">Priority Focus & Mastery</h2>
            </div>
            <Link to="/mistakes" className="text-xs font-semibold text-lavender-700 hover:underline">
              Open Mistake Bank
            </Link>
          </div>

          <div className="mb-4 rounded-xl bg-lavender-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Flashcard Mastery</span>
              <span>
                {flashcards.know_it}/{flashcards.total} mastered ({flashcards.completion_percent}%)
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-lavender-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-lavender-500 to-blush-400 transition-all"
                style={{ width: `${flashcards.completion_percent}%` }}
              />
            </div>
          </div>

          {weakest.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>
                Complete a practice session to see your topic-by-topic accuracy and weak areas.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {weakest.slice(0, 3).map((item) => (
                <div
                  key={item.topic}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{item.topic}</p>
                    <p className="text-xs text-slate-500">
                      {item.correct}/{item.attempted} correct
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      item.accuracy < 60
                        ? 'bg-blush-100 text-blush-500'
                        : 'bg-lavender-100 text-lavender-700'
                    }`}
                  >
                    {item.accuracy}%
                  </span>
                </div>
              ))}
              {summary.unresolved_mistakes > 0 && (
                <Link
                  to="/mistakes"
                  className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-blush-50 py-2.5 text-xs font-bold text-blush-500 transition hover:bg-blush-100"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Practice {summary.unresolved_mistakes} Saved Mistake(s)
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
