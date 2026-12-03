import React, { useEffect } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';

export default function ProgressPage() {
  const { progress, refreshProgress } = useStudy();

  useEffect(() => {
    refreshProgress();
  }, [refreshProgress]);

  const summary = progress?.summary || {
    total_attempted: 0,
    total_correct: 0,
    total_incorrect: 0,
    overall_accuracy: 0,
  };
  const byTopic = progress?.by_topic || [];
  const byDifficulty = progress?.by_difficulty || [];
  const weakest = progress?.weakest_topics || [];
  const flashcards = progress?.flashcards || {
    total: 0,
    know_it: 0,
    need_practice: 0,
    unseen: 0,
    completion_percent: 0,
  };
  const history = progress?.recent_history || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">My Progress</h1>
        <p className="text-sm text-slate-500">
          Live performance analytics calculated directly from your saved practice and exam results.
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
          <p className="text-xs font-semibold text-slate-500">Total Attempted</p>
          <p className="mt-1 text-3xl font-extrabold text-slate-900">
            {summary.total_attempted}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-soft">
          <p className="text-xs font-semibold text-slate-500">Correct Answers</p>
          <p className="mt-1 text-3xl font-extrabold text-emerald-600">
            {summary.total_correct}
          </p>
        </div>
        <div className="rounded-2xl border border-blush-200 bg-white p-5 shadow-soft">
          <p className="text-xs font-semibold text-slate-500">Incorrect Answers</p>
          <p className="mt-1 text-3xl font-extrabold text-blush-500">
            {summary.total_incorrect}
          </p>
        </div>
        <div className="rounded-2xl border border-lavender-300 bg-gradient-to-br from-lavender-600 to-blush-500 p-5 text-white shadow-soft">
          <p className="text-xs font-semibold text-lavender-100">Overall Accuracy</p>
          <p className="mt-1 text-3xl font-extrabold">{summary.overall_accuracy}%</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Performance by Topic */}
        <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-lavender-600" />
            <h2 className="text-base font-bold text-slate-900">Performance by Topic</h2>
          </div>

          {byTopic.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Complete practice questions to view topic performance.
            </p>
          ) : (
            <div className="space-y-3.5">
              {byTopic.map((item) => (
                <div key={item.topic}>
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-800">{item.topic}</span>
                    <span className="text-lavender-700">
                      {item.correct}/{item.attempted} ({item.accuracy}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-lavender-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-lavender-500 to-blush-400 transition-all"
                      style={{ width: `${item.accuracy}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Performance by Difficulty + Flashcard Completion */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-lavender-600" />
              <h2 className="text-base font-bold text-slate-900">Performance by Difficulty</h2>
            </div>

            {byDifficulty.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">No attempts recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {byDifficulty.map((d) => (
                  <div key={d.difficulty}>
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-700">{d.difficulty}</span>
                      <span className="text-slate-600">
                        {d.correct}/{d.attempted} ({d.accuracy}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-lavender-600 transition-all"
                        style={{ width: `${d.accuracy}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
            <div className="mb-3 flex items-center gap-2">
              <Layers className="h-5 w-5 text-blush-500" />
              <h2 className="text-base font-bold text-slate-900">Flashcard Completion</h2>
            </div>
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>Mastered ("Know It")</span>
              <span>
                {flashcards.know_it} / {flashcards.total} ({flashcards.completion_percent}%)
              </span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-lavender-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${flashcards.completion_percent}%` }}
              />
            </div>
            <div className="mt-3 flex gap-3 text-xs text-slate-500">
              <span>Need Practice: {flashcards.need_practice}</span>
              <span>•</span>
              <span>Unseen: {flashcards.unseen}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Weakest Topics & Recent History */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
          <div className="mb-4 flex items-center gap-2">
            <Target className="h-5 w-5 text-blush-500" />
            <h2 className="text-base font-bold text-slate-900">Weakest Topics</h2>
          </div>
          {weakest.length === 0 ? (
            <p className="text-sm text-slate-400">No topic data yet.</p>
          ) : (
            <div className="space-y-2.5">
              {weakest.map((w) => (
                <div
                  key={w.topic}
                  className="flex items-center justify-between rounded-xl bg-blush-50/70 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-slate-800">{w.topic}</span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-blush-500">
                    {w.accuracy}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
          <div className="mb-4 flex items-center gap-2">
            <Clock className="h-5 w-5 text-lavender-600" />
            <h2 className="text-base font-bold text-slate-900">Recent Practice History</h2>
          </div>
          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No sessions completed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 uppercase">
                    <th className="py-2 pr-3">Session</th>
                    <th className="py-2 pr-3">Mode</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">{h.title}</td>
                      <td className="py-2.5 pr-3 capitalize text-slate-500">
                        {h.mode.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-lavender-700">
                        {h.correct_count}/{h.total_questions} ({h.score_percent}%)
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            h.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {h.status === 'completed' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          {h.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-400">{h.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
