import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import NoteSelector from '../components/NoteSelector';

const SUBTYPES = [
  { id: 'define', label: 'Define' },
  { id: 'explain', label: 'Explain' },
  { id: 'list', label: 'List' },
  { id: 'describe', label: 'Describe' },
  { id: 'differentiate', label: 'Differentiate' },
  { id: 'compare', label: 'Compare' },
  { id: 'examples', label: 'Give Examples' },
  { id: 'scenario', label: 'Scenario' },
  { id: 'calculation', label: 'Calculation' },
];

export default function ShortAnswerPage() {
  const { selectedNoteIds, refreshProgress } = useStudy();
  const [difficulty, setDifficulty] = useState('Medium');
  const [count, setCount] = useState(5);
  const [selectedSubtypes, setSelectedSubtypes] = useState(SUBTYPES.map((s) => s.id));

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState({});
  const [evalMap, setEvalMap] = useState({});

  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState('');

  const toggleSubtype = (id) => {
    setSelectedSubtypes((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedNoteIds.length === 0) {
      setError('Select at least one lecture note first.');
      return;
    }
    setGenerating(true);
    setError('');
    setDraftAnswers({});
    setEvalMap({});
    setCurrentIndex(0);
    try {
      const res = await api.generateShortAnswers({
        note_ids: selectedNoteIds,
        difficulty,
        count,
        subtypes: selectedSubtypes,
      });
      setSession(res.session);
      setQuestions(res.questions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const currentQ = questions[currentIndex];
  const currentEval = currentQ ? evalMap[currentQ.id] : null;
  const currentDraft = currentQ ? draftAnswers[currentQ.id] || '' : '';

  const handleEvaluate = async () => {
    if (!currentQ || !currentDraft.trim()) {
      setError('Please write an answer before submitting.');
      return;
    }
    setEvaluating(true);
    setError('');
    try {
      const res = await api.evaluateShortAnswer({
        session_id: session.id,
        question_id: currentQ.id,
        student_answer: currentDraft,
      });
      setEvalMap((prev) => ({ ...prev, [currentQ.id]: res }));
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Short Answer Practice</h1>
        <p className="text-sm text-slate-500">
          Write answers in your own words. Groq AI evaluates semantic understanding without requiring exact wording.
        </p>
      </div>

      {!session ? (
        <div className="space-y-5">
          <NoteSelector title="1. Choose Lecture Notes" />

          <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Difficulty
                </label>
                <div className="mt-2 flex gap-2">
                  {['Easy', 'Medium', 'Hard'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`flex-1 rounded-xl border py-2 text-sm font-semibold ${
                        difficulty === d
                          ? 'border-lavender-600 bg-lavender-600 text-white'
                          : 'border-slate-200 text-slate-700 hover:bg-lavender-50'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Number of Questions
                </label>
                <div className="mt-2 flex gap-2">
                  {[3, 5, 8, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setCount(num)}
                      className={`flex-1 rounded-xl border py-2 text-sm font-bold ${
                        count === num
                          ? 'border-blush-400 bg-blush-500 text-white'
                          : 'border-slate-200 text-slate-700 hover:bg-lavender-50'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                Question Prompts
              </p>
              <div className="flex flex-wrap gap-2">
                {SUBTYPES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => toggleSubtype(st.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      selectedSubtypes.includes(st.id)
                        ? 'bg-lavender-100 text-lavender-800 ring-1 ring-lavender-400'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || selectedNoteIds.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lavender-600 to-blush-500 py-3.5 text-sm font-bold text-white shadow-soft hover:opacity-95 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Generating Short Answer Questions...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  Start Short Answer Practice
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        currentQ && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft">
              <span className="text-sm font-bold text-slate-800">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await api.completeSession(session.id);
                  refreshProgress();
                  setSession(null);
                  setQuestions([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-lavender-200 px-3 py-1.5 text-xs font-bold text-lavender-700 hover:bg-lavender-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Finish & New Set
              </button>
            </div>

            <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-card">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-lavender-100 px-3 py-0.5 text-xs font-bold text-lavender-700">
                  {currentQ.topic}
                </span>
                <span className="rounded-full bg-blush-50 px-3 py-0.5 text-xs font-semibold uppercase text-blush-500">
                  {currentQ.question_subtype}
                </span>
                <span className="text-xs text-slate-400">Page {currentQ.source_page}</span>
              </div>

              <h2 className="text-lg font-bold text-slate-900">{currentQ.question}</h2>

              <textarea
                rows={5}
                placeholder="Type your explanation in your own words..."
                disabled={Boolean(currentEval)}
                value={currentDraft}
                onChange={(e) =>
                  setDraftAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))
                }
                className="mt-4 w-full rounded-2xl border border-slate-200 p-4 text-sm leading-relaxed focus:border-lavender-500 focus:outline-none disabled:bg-slate-50"
              />

              {error && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
                  {error}
                </div>
              )}

              {!currentEval && (
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={handleEvaluate}
                    disabled={evaluating || !currentDraft.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-lavender-700 disabled:opacity-50"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Evaluating Semantically...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Submit for AI Marking
                      </>
                    )}
                  </button>
                </div>
              )}

              {currentEval && (
                <div className="mt-5 space-y-4 rounded-2xl border border-lavender-200 bg-lavender-50/60 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lavender-200 pb-3">
                    <div className="flex items-center gap-2">
                      {currentEval.is_correct ? (
                        <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                      ) : (
                        <AlertCircle className="h-6 w-6 text-amber-600" />
                      )}
                      <div>
                        <p className="text-base font-extrabold text-slate-900">
                          Suggested Marks: {currentEval.marks_awarded} / {currentEval.max_marks}
                        </p>
                        <p className="text-xs text-slate-500">
                          Graded semantically against your lecture notes
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-lavender-700 border border-lavender-200">
                      <BookOpen className="h-3.5 w-3.5" />
                      {currentEval.topic} • Page {currentEval.source_page}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white p-4 border border-lavender-100">
                    <p className="text-xs font-bold uppercase tracking-wider text-lavender-700">
                      Model Answer
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">
                      {currentEval.model_answer}
                    </p>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl bg-emerald-50/80 p-4 border border-emerald-200">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                        Correct Concepts Identified
                      </p>
                      {currentEval.correct_concepts?.length > 0 ? (
                        <ul className="mt-1.5 list-disc pl-4 text-xs space-y-1 text-emerald-900">
                          {currentEval.correct_concepts.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-xs text-emerald-700">None detected yet.</p>
                      )}
                    </div>

                    <div className="rounded-xl bg-amber-50/80 p-4 border border-amber-200">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                        Missing Keywords / Points
                      </p>
                      {currentEval.missing_keywords?.length > 0 ? (
                        <ul className="mt-1.5 list-disc pl-4 text-xs space-y-1 text-amber-900">
                          {currentEval.missing_keywords.map((k, i) => (
                            <li key={i}>{k}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-xs text-amber-800">All key concepts covered!</p>
                      )}
                    </div>
                  </div>

                  {currentEval.incorrect_statements?.length > 0 && (
                    <div className="rounded-xl bg-rose-50 p-4 border border-rose-200">
                      <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                        Incorrect Statements to Fix
                      </p>
                      <ul className="mt-1.5 list-disc pl-4 text-xs space-y-1 text-rose-900">
                        {currentEval.incorrect_statements.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {currentEval.suggestions && (
                    <div className="rounded-xl bg-white p-4 border border-lavender-100">
                      <p className="text-xs font-bold uppercase tracking-wider text-blush-500">
                        Suggestions for Improvement
                      </p>
                      <p className="mt-1 text-sm text-slate-700">{currentEval.suggestions}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => i - 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() => setCurrentIndex((i) => i + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-lavender-100 px-4 py-2 text-sm font-bold text-lavender-800 disabled:opacity-40"
                >
                  Next Question
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
