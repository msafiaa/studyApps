import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import McqExplanationCard from '../components/McqExplanationCard';

export default function MistakeBankPage() {
  const { refreshProgress } = useStudy();
  const [mistakes, setMistakes] = useState([]);
  const [weakTopics, setWeakTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [includeResolved, setIncludeResolved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Practice mode state
  const [practiceSession, setPracticeSession] = useState(null);
  const [practiceQuestions, setPracticeQuestions] = useState([]);
  const [pIndex, setPIndex] = useState(0);
  const [pInput, setPInput] = useState('');
  const [pFeedback, setPFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadMistakes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getMistakes({
        topic: selectedTopic !== 'All' ? selectedTopic : '',
        includeResolved,
      });
      setMistakes(res.mistakes || []);
      setWeakTopics(res.weak_topics || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedTopic, includeResolved]);

  useEffect(() => {
    loadMistakes();
  }, [loadMistakes]);

  const handleStartPractice = async () => {
    setError('');
    try {
      const res = await api.startMistakePractice({ topic: selectedTopic, limit: 20 });
      setPracticeSession(res.session);
      setPracticeQuestions(res.questions || []);
      setPIndex(0);
      setPInput('');
      setPFeedback(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmitPractice = async () => {
    const q = practiceQuestions[pIndex];
    if (!q || !pInput.trim()) return;
    setSubmitting(true);
    try {
      let fb;
      if (q.question_type === 'mcq') {
        fb = await api.submitMcqAnswer({
          session_id: practiceSession.id,
          question_id: q.id,
          user_answer: pInput,
          from_mistake_practice: true,
        });
      } else if (q.question_type === 'calculation') {
        fb = await api.checkCalculation({
          session_id: practiceSession.id,
          question_id: q.id,
          user_answer: pInput,
          from_mistake_practice: true,
        });
      } else {
        fb = await api.evaluateShortAnswer({
          session_id: practiceSession.id,
          question_id: q.id,
          student_answer: pInput,
          from_mistake_practice: true,
        });
      }
      setPFeedback(fb);
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveToggle = async (m) => {
    await api.toggleResolveMistake(m.id, !m.resolved);
    await loadMistakes();
    refreshProgress();
  };

  const handleDelete = async (id) => {
    await api.deleteMistake(id);
    await loadMistakes();
    refreshProgress();
  };

  const currentPQ = practiceQuestions[pIndex];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Mistake Bank</h1>
          <p className="text-sm text-slate-500">
            Questions answered incorrectly are automatically saved here so you can prioritise weak topics.
          </p>
        </div>

        {!practiceSession && mistakes.some((m) => !m.resolved) && (
          <button
            type="button"
            onClick={handleStartPractice}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blush-500 to-lavender-600 px-5 py-2.5 text-sm font-bold text-white shadow-soft hover:opacity-95"
          >
            <Play className="h-4 w-4" />
            Practise Mistakes Only
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Priority Weak Topics */}
      {weakTopics.length > 0 && !practiceSession && (
        <div className="rounded-2xl border border-blush-200 bg-blush-50/70 p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-blush-500">
            Topics Needing Priority Review
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedTopic('All')}
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                selectedTopic === 'All'
                  ? 'bg-lavender-600 text-white'
                  : 'bg-white text-slate-700 border border-blush-200'
              }`}
            >
              All Topics
            </button>
            {weakTopics.map((wt) => (
              <button
                key={wt.topic}
                type="button"
                onClick={() => setSelectedTopic(wt.topic)}
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  selectedTopic === wt.topic
                    ? 'bg-blush-500 text-white'
                    : 'bg-white text-slate-700 border border-blush-200'
                }`}
              >
                {wt.topic} ({wt.total_errors} misses)
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Mistake Practice Runner */}
      {practiceSession && currentPQ ? (
        <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-sm font-bold text-lavender-700">
              Mistake Review {pIndex + 1} of {practiceQuestions.length}
            </span>
            <button
              type="button"
              onClick={async () => {
                await api.completeSession(practiceSession.id);
                setPracticeSession(null);
                setPracticeQuestions([]);
                loadMistakes();
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Exit Mistake Practice
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-blush-50 px-2.5 py-0.5 font-bold text-blush-500">
              {currentPQ.topic}
            </span>
            <span>Page {currentPQ.source_page}</span>
          </div>

          <h2 className="text-lg font-bold text-slate-900">{currentPQ.question}</h2>

          {currentPQ.question_type === 'mcq' && (
            <div className="space-y-2">
              {['A', 'B', 'C', 'D'].map((letter) => (
                <button
                  key={letter}
                  type="button"
                  disabled={Boolean(pFeedback)}
                  onClick={() => setPInput(letter)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left text-sm ${
                    pFeedback?.correct_answer === letter
                      ? 'border-emerald-400 bg-emerald-50'
                      : pInput === letter
                      ? 'border-lavender-600 bg-lavender-50'
                      : 'border-slate-200 hover:bg-lavender-50/40'
                  }`}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-lavender-100 text-xs font-bold text-lavender-700">
                    {letter}
                  </span>
                  <span>{currentPQ.options?.[letter]}</span>
                </button>
              ))}
            </div>
          )}

          {currentPQ.question_type === 'short_answer' && (
            <textarea
              rows={4}
              disabled={Boolean(pFeedback)}
              placeholder="Write your improved answer..."
              value={pInput}
              onChange={(e) => setPInput(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 p-4 text-sm"
            />
          )}

          {currentPQ.question_type === 'calculation' && (
            <input
              type="text"
              disabled={Boolean(pFeedback)}
              placeholder="Enter numeric answer..."
              value={pInput}
              onChange={(e) => setPInput(e.target.value)}
              className="w-60 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold"
            />
          )}

          {!pFeedback ? (
            <button
              type="button"
              onClick={handleSubmitPractice}
              disabled={!pInput.trim() || submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Answer
            </button>
          ) : (
            <div className="space-y-4">
              {currentPQ.question_type === 'mcq' ? (
                <McqExplanationCard feedback={pFeedback} options={currentPQ.options} />
              ) : (
                <div className="rounded-2xl bg-lavender-50 p-4 text-sm">
                  <p className="font-bold">
                    {pFeedback.is_correct
                      ? 'Great! Mistake marked as resolved.'
                      : 'Keep practising — review the model solution below.'}
                  </p>
                  <p className="mt-1 text-slate-700">
                    {pFeedback.model_answer || `Expected: ${pFeedback.correct_answer}`}
                  </p>
                </div>
              )}

              <div className="flex justify-end">
                {pIndex < practiceQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPIndex((i) => i + 1);
                      setPInput('');
                      setPFeedback(null);
                    }}
                    className="rounded-xl bg-lavender-600 px-5 py-2 text-sm font-bold text-white"
                  >
                    Next Mistake →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.completeSession(practiceSession.id);
                      setPracticeSession(null);
                      setPracticeQuestions([]);
                      loadMistakes();
                    }}
                    className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white"
                  >
                    Finish Mistake Review
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-end">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={includeResolved}
                onChange={(e) => setIncludeResolved(e.target.checked)}
                className="accent-lavender-600"
              />
              Show resolved mistakes
            </label>
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-lavender-600" />
            </div>
          ) : mistakes.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-lavender-300 bg-white p-12 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-500" />
              <p className="font-bold text-slate-800">No unresolved mistakes!</p>
              <p className="mt-1 text-xs text-slate-500">
                Any incorrect answers from quizzes, short answers, calculations, or exams will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {mistakes.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border bg-white p-5 shadow-soft ${
                    m.resolved ? 'border-emerald-200 opacity-75' : 'border-lavender-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-lavender-100 px-2.5 py-0.5 text-xs font-bold text-lavender-700">
                        {m.topic}
                      </span>
                      <span className="rounded-full bg-blush-100 px-2.5 py-0.5 text-xs font-bold text-blush-500">
                        {m.incorrect_count} incorrect attempt(s)
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <BookOpen className="h-3.5 w-3.5" />
                        Page {m.source_page}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleResolveToggle(m)}
                        className="rounded-lg border border-lavender-200 px-2.5 py-1 text-xs font-semibold text-lavender-700 hover:bg-lavender-50"
                      >
                        {m.resolved ? 'Reopen' : 'Mark Mastered'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-3 text-sm font-bold text-slate-900">{m.question_text}</p>

                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-xl bg-rose-50 p-3 text-rose-800">
                      <span className="font-bold">Your Answer: </span>
                      {m.user_answer}
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3 text-emerald-800">
                      <span className="font-bold">Correct Answer: </span>
                      {m.correct_answer}
                    </div>
                  </div>

                  {m.explanation && (
                    <p className="mt-2.5 rounded-xl bg-lavender-50/70 p-3 text-xs leading-relaxed text-slate-700">
                      <strong className="text-lavender-800">Explanation: </strong>
                      {m.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
