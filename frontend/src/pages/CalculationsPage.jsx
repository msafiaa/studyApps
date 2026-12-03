import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import NoteSelector from '../components/NoteSelector';

export default function CalculationsPage() {
  const { selectedNoteIds, settingsInfo, refreshProgress } = useStudy();
  const [count, setCount] = useState(4);
  const [tolerance, setTolerance] = useState(
    settingsInfo?.settings?.default_tolerance ?? 0.05
  );

  const [session, setSession] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [unsupportedMsg, setUnsupportedMsg] = useState('');
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState({});
  const [loading, setLoading] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    if (selectedNoteIds.length === 0) {
      setError('Select at least one lecture note first.');
      return;
    }
    setLoading(true);
    setError('');
    setUnsupportedMsg('');
    setAnswers({});
    setResults({});
    try {
      const res = await api.generateCalculations({
        note_ids: selectedNoteIds,
        count,
        tolerance: Number(tolerance),
      });
      if (!res.supported) {
        setSession(null);
        setExercises([]);
        setUnsupportedMsg(
          res.message ||
            'No mathematical formulas or numerical calculation methods were found in the selected notes.'
        );
      } else {
        setSession(res.session);
        setExercises(res.exercises || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheck = async (ex) => {
    const val = answers[ex.id] || '';
    if (!val.trim()) return;
    setCheckingId(ex.id);
    setError('');
    try {
      const res = await api.checkCalculation({
        session_id: session?.id,
        question_id: ex.id,
        user_answer: val,
        tolerance: Number(tolerance),
      });
      setResults((prev) => ({ ...prev, [ex.id]: res }));
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Calculation Practice</h1>
        <p className="text-sm text-slate-500">
          Automatically detects formulas in your lecture notes and creates randomised numerical problems with step-by-step solutions.
        </p>
      </div>

      <NoteSelector title="Select Notes to Scan for Formulas" />

      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft">
        <div className="flex flex-wrap gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-600">Exercises</label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="mt-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            >
              <option value={3}>3 Exercises</option>
              <option value={4}>4 Exercises</option>
              <option value={6}>6 Exercises</option>
              <option value={8}>8 Exercises</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">
              Acceptance Tolerance
            </label>
            <select
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="mt-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            >
              <option value={0.01}>±1% (Strict)</option>
              <option value={0.05}>±5% (Standard)</option>
              <option value={0.1}>±10% (Relaxed)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || selectedNoteIds.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-lavender-700 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Scanning Notes & Generating...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              {exercises.length > 0 ? 'Generate New Values / Similar Questions' : 'Generate Calculation Exercises'}
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {unsupportedMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-lavender-200 bg-white p-6 shadow-soft">
          <Info className="mt-0.5 h-6 w-6 shrink-0 text-lavender-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              No Calculation Formulas Found in Selected Notes
            </h3>
            <p className="mt-1 text-sm text-slate-600">{unsupportedMsg}</p>
            <p className="mt-2 text-xs text-slate-500">
              StudyBuddy AI never invents formulas for theoretical topics. Select a quantitative lecture note or try MCQ / Short Answer practice instead.
            </p>
          </div>
        </div>
      )}

      {exercises.length > 0 && (
        <div className="space-y-5">
          {exercises.map((ex, idx) => {
            const res = results[ex.id];
            return (
              <div
                key={ex.id}
                className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender-100 px-3 py-0.5 text-xs font-bold text-lavender-700">
                    <Calculator className="h-3.5 w-3.5" />
                    Problem {idx + 1} • {ex.topic}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <BookOpen className="h-3.5 w-3.5" />
                    Page {ex.source_page}
                  </span>
                </div>

                {/* Relevant Formula */}
                <div className="mt-3 rounded-2xl border border-lavender-200 bg-lavender-50/70 px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-lavender-700">
                    Relevant Formula from Lecture Notes
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900">{ex.formula}</p>
                </div>

                <p className="mt-4 text-base font-semibold leading-relaxed text-slate-900">
                  {ex.question}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Enter numerical answer"
                      disabled={Boolean(res)}
                      value={answers[ex.id] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [ex.id]: e.target.value }))
                      }
                      className="w-56 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold focus:border-lavender-500 focus:outline-none disabled:bg-slate-50"
                    />
                    {ex.unit && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-600">
                        {ex.unit}
                      </span>
                    )}
                  </div>

                  {!res && (
                    <button
                      type="button"
                      onClick={() => handleCheck(ex)}
                      disabled={checkingId === ex.id || !(answers[ex.id] || '').trim()}
                      className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-lavender-700 disabled:opacity-50"
                    >
                      {checkingId === ex.id && <Loader2 className="h-4 w-4 animate-spin" />}
                      Check Calculation
                    </button>
                  )}
                </div>

                {res && (
                  <div
                    className={`mt-5 space-y-4 rounded-2xl border p-5 ${
                      res.is_correct
                        ? 'border-emerald-200 bg-emerald-50/60'
                        : 'border-blush-200 bg-blush-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {res.is_correct ? (
                          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                        ) : (
                          <XCircle className="h-6 w-6 text-rose-600" />
                        )}
                        <div>
                          <p className="font-extrabold text-slate-900">
                            {res.is_correct ? 'Correct Calculation!' : 'Incorrect Result'}
                          </p>
                          <p className="text-xs text-slate-600">
                            Your answer: <strong>{res.user_value}</strong> • Expected:{' '}
                            <strong>
                              {res.correct_answer} {res.unit}
                            </strong>{' '}
                            (±{res.allowed_margin} tolerance)
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Step-by-step calculations */}
                    {res.steps && res.steps.length > 0 && (
                      <div className="space-y-2 rounded-xl bg-white p-4 border border-lavender-100">
                        <p className="text-xs font-bold uppercase tracking-wider text-lavender-700">
                          Step-by-Step Solution
                        </p>
                        {res.steps.map((step, sIdx) => (
                          <div
                            key={sIdx}
                            className="rounded-xl bg-lavender-50/60 p-3 text-sm"
                          >
                            <p className="font-mono text-xs font-bold text-slate-900">
                              Step {step.step_number || sIdx + 1}: {step.calculation}
                            </p>
                            {step.purpose && (
                              <p className="mt-1 text-xs text-slate-600">
                                <span className="font-semibold text-lavender-700">Purpose:</span>{' '}
                                {step.purpose}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Common Mistakes */}
                    {res.common_mistakes && res.common_mistakes.length > 0 && (
                      <div className="rounded-xl bg-amber-50/80 p-4 border border-amber-200">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Common Calculation Mistakes to Watch Out For
                        </p>
                        <ul className="mt-1.5 list-disc pl-4 text-xs space-y-1 text-amber-900">
                          {res.common_mistakes.map((m, mIdx) => (
                            <li key={mIdx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-lavender-300 bg-white px-5 py-2.5 text-sm font-bold text-lavender-700 shadow-sm hover:bg-lavender-50"
            >
              <RefreshCw className="h-4 w-4" />
              Practice More Similar Questions
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
