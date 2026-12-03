import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import NoteSelector from '../components/NoteSelector';
import McqExplanationCard from '../components/McqExplanationCard';

export default function RandomPracticePage() {
  const { selectedNoteIds, refreshProgress } = useStudy();
  const [difficulty, setDifficulty] = useState('Medium');
  const [count, setCount] = useState(10);
  const [includeMcq, setIncludeMcq] = useState(true);
  const [includeShort, setIncludeShort] = useState(true);
  const [includeCalc, setIncludeCalc] = useState(true);

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [inputs, setInputs] = useState({});
  const [feedbackMap, setFeedbackMap] = useState({});
  const [finished, setFinished] = useState(null);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleStart = async () => {
    if (selectedNoteIds.length === 0) {
      setError('Select at least one lecture note.');
      return;
    }
    setGenerating(true);
    setError('');
    setInputs({});
    setFeedbackMap({});
    setFinished(null);
    setCurrentIndex(0);
    try {
      const res = await api.generateRandomPractice({
        note_ids: selectedNoteIds,
        difficulty,
        count,
        include_mcq: includeMcq,
        include_short_answer: includeShort,
        include_calculation: includeCalc,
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
  const currentFb = currentQ ? feedbackMap[currentQ.id] : null;
  const currentInput = currentQ ? inputs[currentQ.id] || '' : '';

  const handleSubmitCurrent = async () => {
    if (!currentQ || !currentInput.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      let fb;
      if (currentQ.question_type === 'mcq') {
        fb = await api.submitMcqAnswer({
          session_id: session.id,
          question_id: currentQ.id,
          user_answer: currentInput,
        });
      } else if (currentQ.question_type === 'calculation') {
        fb = await api.checkCalculation({
          session_id: session.id,
          question_id: currentQ.id,
          user_answer: currentInput,
        });
      } else {
        fb = await api.evaluateShortAnswer({
          session_id: session.id,
          question_id: currentQ.id,
          student_answer: currentInput,
        });
      }
      setFeedbackMap((prev) => ({ ...prev, [currentQ.id]: fb }));
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async () => {
    if (!session) return;
    const res = await api.completeSession(session.id);
    setFinished(res.session);
    refreshProgress();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Random Practice Generator</h1>
        <p className="text-sm text-slate-500">
          Mix multiple topics, difficulties, MCQs, short answers, and calculations in shuffled order.
        </p>
      </div>

      {!session && (
        <div className="space-y-5">
          <NoteSelector title="1. Select Topics / Lecture Notes to Mix" />

          <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-bold text-slate-800">Difficulty</p>
                <div className="grid grid-cols-2 gap-2">
                  {['Easy', 'Medium', 'Hard', 'Exam Mode'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`rounded-xl border py-2 text-xs font-bold ${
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
                <p className="mb-2 text-sm font-bold text-slate-800">Question Count</p>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 15, 20, 30].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setCount(num)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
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
              <p className="mb-2 text-sm font-bold text-slate-800">Question Formats to Include</p>
              <div className="flex flex-wrap gap-3">
                {[
                  { label: 'Multiple Choice (MCQ)', checked: includeMcq, set: setIncludeMcq },
                  { label: 'Short Answer', checked: includeShort, set: setIncludeShort },
                  { label: 'Calculations (if formulas exist)', checked: includeCalc, set: setIncludeCalc },
                ].map((opt, idx) => (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-lavender-200 bg-lavender-50/50 px-3.5 py-2 text-xs font-semibold text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="h-4 w-4 accent-lavender-600"
                    />
                    {opt.label}
                  </label>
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
              onClick={handleStart}
              disabled={generating || selectedNoteIds.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lavender-600 to-blush-500 py-3.5 text-sm font-bold text-white shadow-soft hover:opacity-95 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Building Shuffled Mixed Practice...
                </>
              ) : (
                <>
                  <Shuffle className="h-5 w-5" />
                  Generate Random Practice Session
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {session && !finished && currentQ && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>
                Question {currentIndex + 1} of {questions.length}
              </span>
              <span className="rounded-full bg-lavender-100 px-3 py-0.5 text-lavender-700 uppercase">
                {currentQ.question_type.replace('_', ' ')}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-lavender-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-lavender-600 to-blush-400 transition-all"
                style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-card">
            <div className="mb-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-lavender-100 px-3 py-0.5 text-xs font-bold text-lavender-700">
                {currentQ.topic}
              </span>
              <span className="text-xs text-slate-400">Page {currentQ.source_page}</span>
            </div>

            {currentQ.formula && (
              <div className="mb-3 rounded-xl bg-lavender-50 px-3 py-2 font-mono text-xs font-bold text-lavender-900">
                Formula: {currentQ.formula}
              </div>
            )}

            <h2 className="text-lg font-bold text-slate-900">{currentQ.question}</h2>

            {currentQ.question_type === 'mcq' && (
              <div className="mt-4 space-y-2">
                {['A', 'B', 'C', 'D'].map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    disabled={Boolean(currentFb)}
                    onClick={() => setInputs((p) => ({ ...p, [currentQ.id]: letter }))}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left text-sm transition ${
                      currentFb?.correct_answer === letter
                        ? 'border-emerald-400 bg-emerald-50'
                        : currentInput === letter
                        ? 'border-lavender-600 bg-lavender-50'
                        : 'border-slate-200 hover:bg-lavender-50/40'
                    }`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-lavender-100 text-xs font-bold text-lavender-700">
                      {letter}
                    </span>
                    <span>{currentQ.options?.[letter]}</span>
                  </button>
                ))}
              </div>
            )}

            {currentQ.question_type === 'short_answer' && (
              <textarea
                rows={4}
                disabled={Boolean(currentFb)}
                placeholder="Write your short answer..."
                value={currentInput}
                onChange={(e) => setInputs((p) => ({ ...p, [currentQ.id]: e.target.value }))}
                className="mt-4 w-full rounded-2xl border border-slate-200 p-4 text-sm focus:border-lavender-500 focus:outline-none"
              />
            )}

            {currentQ.question_type === 'calculation' && (
              <input
                type="text"
                disabled={Boolean(currentFb)}
                placeholder="Enter numeric value..."
                value={currentInput}
                onChange={(e) => setInputs((p) => ({ ...p, [currentQ.id]: e.target.value }))}
                className="mt-4 w-64 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold"
              />
            )}

            {!currentFb && (
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitCurrent}
                  disabled={!currentInput.trim() || submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-lavender-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Check Answer
                </button>
              </div>
            )}

            {currentFb && currentQ.question_type === 'mcq' && (
              <McqExplanationCard feedback={currentFb} options={currentQ.options} />
            )}

            {currentFb && currentQ.question_type === 'short_answer' && (
              <div className="mt-4 rounded-2xl border border-lavender-200 bg-lavender-50 p-4 text-sm space-y-2">
                <p className="font-bold text-slate-900">
                  Marks: {currentFb.marks_awarded} / {currentFb.max_marks}
                </p>
                <p className="text-slate-700">
                  <strong>Model Answer:</strong> {currentFb.model_answer}
                </p>
                {currentFb.suggestions && (
                  <p className="text-xs text-lavender-800">{currentFb.suggestions}</p>
                )}
              </div>
            )}

            {currentFb && currentQ.question_type === 'calculation' && (
              <div className="mt-4 rounded-2xl border border-lavender-200 bg-lavender-50 p-4 text-sm space-y-2">
                <p className="font-bold text-slate-900">
                  {currentFb.is_correct ? 'Correct!' : 'Incorrect'} — Expected:{' '}
                  {currentFb.correct_answer} {currentFb.unit}
                </p>
                {(currentFb.steps || []).map((st, idx) => (
                  <p key={idx} className="text-xs text-slate-700">
                    • {st.calculation} ({st.purpose})
                  </p>
                ))}
              </div>
            )}

            <div className="mt-6 flex justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => i - 1)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" /> Previous
              </button>
              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => i + 1)}
                  className="inline-flex items-center gap-1 rounded-xl bg-lavender-100 px-4 py-2 text-sm font-bold text-lavender-800"
                >
                  Next <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleComplete}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white"
                >
                  Finish Session
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {finished && (
        <div className="rounded-3xl border border-lavender-200 bg-white p-8 text-center shadow-card">
          <Award className="mx-auto h-12 w-12 text-lavender-600" />
          <h2 className="mt-3 text-2xl font-extrabold text-slate-900">Random Practice Complete!</h2>
          <p className="mt-1 text-sm text-slate-500">
            Score: <strong>{finished.score_percent}%</strong> ({finished.correct_count}/
            {finished.total_questions})
          </p>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setFinished(null);
              setQuestions([]);
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            <RotateCcw className="h-4 w-4" />
            New Random Mix
          </button>
        </div>
      )}
    </div>
  );
}
