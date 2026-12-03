import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import NoteSelector from '../components/NoteSelector';

function formatTimer(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ExamModePage() {
  const { selectedNoteIds, settingsInfo, refreshProgress } = useStudy();
  const [count, setCount] = useState(15);
  const [difficulty, setDifficulty] = useState('Exam Mode');
  const [minutes, setMinutes] = useState(settingsInfo?.settings?.default_exam_minutes || 20);
  const [includeMcq, setIncludeMcq] = useState(true);
  const [includeShort, setIncludeShort] = useState(true);

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [examReport, setExamReport] = useState(null);

  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmitExam = useCallback(async () => {
    if (!session || submitting || examReport) return;
    setSubmitting(true);
    setError('');
    try {
      const payloadAnswers = questions.map((q) => ({
        question_id: q.id,
        user_answer: answers[q.id] || '',
      }));
      const res = await api.submitExam(session.id, {
        answers: payloadAnswers,
        duration_seconds: elapsedSeconds,
      });
      setExamReport(res);
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }, [session, submitting, examReport, questions, answers, elapsedSeconds, refreshProgress]);

  useEffect(() => {
    if (!session || examReport) return;
    const timer = setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session, examReport, handleSubmitExam]);

  const handleStartExam = async () => {
    if (selectedNoteIds.length === 0) {
      setError('Please select at least one lecture note.');
      return;
    }
    setStarting(true);
    setError('');
    setAnswers({});
    setExamReport(null);
    setCurrentIndex(0);
    setElapsedSeconds(0);
    try {
      const res = await api.startExam({
        note_ids: selectedNoteIds,
        count,
        difficulty,
        time_limit_minutes: minutes,
        include_mcq: includeMcq,
        include_short_answer: includeShort,
      });
      setSession(res.session);
      setQuestions(res.questions || []);
      setSecondsLeft(minutes * 60);
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  };

  const currentQ = questions[currentIndex];
  const answeredCount = questions.filter((q) => (answers[q.id] || '').trim() !== '').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Exam Mode</h1>
        <p className="text-sm text-slate-500">
          Timed examination simulation. Explanations stay hidden until you submit the full exam.
        </p>
      </div>

      {/* Exam Setup */}
      {!session && (
        <div className="space-y-5">
          <NoteSelector title="1. Select Exam Topics / Lecture Notes" />

          <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-soft space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-600">Question Count</label>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold"
                >
                  {[5, 10, 15, 20, 30, 50].map((c) => (
                    <option key={c} value={c}>
                      {c} Questions
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold"
                >
                  <option value="Exam Mode">Exam Mode (Mixed)</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600">Timer (Minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-lavender-200 bg-lavender-50/50 px-3.5 py-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={includeMcq}
                  onChange={(e) => setIncludeMcq(e.target.checked)}
                  className="accent-lavender-600"
                />
                Include Multiple Choice (MCQ)
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-lavender-200 bg-lavender-50/50 px-3.5 py-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={includeShort}
                  onChange={(e) => setIncludeShort(e.target.checked)}
                  className="accent-lavender-600"
                />
                Include Short Answer Questions
              </label>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-lavender-50 p-3 text-xs text-lavender-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-lavender-600" />
              <span>
                Exam simulation rules: answers and detailed AI explanations are locked until final submission or timer expiry.
              </span>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleStartExam}
              disabled={starting || selectedNoteIds.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lavender-600 to-blush-500 py-3.5 text-sm font-bold text-white shadow-soft hover:opacity-95 disabled:opacity-50"
            >
              {starting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Preparing Timed Exam...
                </>
              ) : (
                <>
                  <GraduationCap className="h-5 w-5" />
                  Start Timed Exam
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Active Timed Exam */}
      {session && !examReport && currentQ && (
        <div className="space-y-5">
          {/* Top Timer Bar */}
          <div className="sticky top-2 z-20 rounded-2xl border border-lavender-300 bg-white/95 p-4 shadow-card backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-sm font-extrabold ${
                    secondsLeft < 60
                      ? 'bg-rose-100 text-rose-700 animate-pulse'
                      : 'bg-lavender-100 text-lavender-800'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  {formatTimer(secondsLeft)}
                </span>
                <span className="text-xs font-semibold text-slate-600">
                  Answered {answeredCount}/{questions.length}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSubmitExam}
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Full Exam
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {questions.map((q, idx) => {
                const filled = (answers[q.id] || '').trim() !== '';
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-7 w-7 rounded-lg text-xs font-bold transition ${
                      idx === currentIndex
                        ? 'bg-lavender-600 text-white ring-2 ring-lavender-300'
                        : filled
                        ? 'bg-lavender-100 text-lavender-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-card">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="rounded-full bg-lavender-100 px-3 py-0.5 font-bold text-lavender-700">
                Question {currentIndex + 1} • {currentQ.topic}
              </span>
              <span className="uppercase font-semibold text-slate-400">
                {currentQ.question_type.replace('_', ' ')}
              </span>
            </div>

            <h2 className="text-lg font-bold text-slate-900">{currentQ.question}</h2>

            {currentQ.question_type === 'mcq' ? (
              <div className="mt-4 space-y-2.5">
                {['A', 'B', 'C', 'D'].map((letter) => {
                  const picked = answers[currentQ.id] === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => setAnswers((p) => ({ ...p, [currentQ.id]: letter }))}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left text-sm transition ${
                        picked
                          ? 'border-lavender-600 bg-lavender-50 ring-2 ring-lavender-200'
                          : 'border-slate-200 hover:bg-lavender-50/40'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                          picked ? 'bg-lavender-600 text-white' : 'bg-lavender-100 text-lavender-700'
                        }`}
                      >
                        {letter}
                      </span>
                      <span>{currentQ.options?.[letter]}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                rows={5}
                placeholder="Write your exam response..."
                value={answers[currentQ.id] || ''}
                onChange={(e) => setAnswers((p) => ({ ...p, [currentQ.id]: e.target.value }))}
                className="mt-4 w-full rounded-2xl border border-slate-200 p-4 text-sm focus:border-lavender-500 focus:outline-none"
              />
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
                  onClick={handleSubmitExam}
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white"
                >
                  {submitting ? 'Grading Exam...' : 'Submit Exam'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Post-Exam Report & Detailed Review */}
      {examReport && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-lavender-200 bg-white p-8 text-center shadow-card">
            <Award className="mx-auto h-12 w-12 text-lavender-600" />
            <h2 className="mt-3 text-2xl font-extrabold text-slate-900">Exam Graded!</h2>
            <div className="mx-auto mt-5 grid max-w-lg grid-cols-3 gap-3">
              <div className="rounded-2xl bg-lavender-50 p-4">
                <p className="text-xs text-slate-500">Final Score</p>
                <p className="text-2xl font-extrabold text-lavender-700">
                  {examReport.weighted_percent}%
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50 p-4">
                <p className="text-xs text-slate-500">Marks</p>
                <p className="text-2xl font-extrabold text-emerald-700">
                  {examReport.weighted_score}/{examReport.max_score}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Time Taken</p>
                <p className="text-2xl font-extrabold text-slate-800">
                  {formatTimer(examReport.session?.duration_seconds || elapsedSeconds)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSession(null);
                setExamReport(null);
                setQuestions([]);
              }}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-lavender-700"
            >
              <RotateCcw className="h-4 w-4" />
              Take Another Exam
            </button>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Full Question-by-Question Review</h3>
            {examReport.review.map((item, idx) => (
              <div
                key={item.question_id}
                className={`rounded-2xl border bg-white p-5 shadow-soft ${
                  item.is_correct ? 'border-emerald-200' : 'border-blush-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.is_correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <span className="text-sm font-bold text-slate-900">
                      Q{idx + 1}. {item.topic}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-full bg-lavender-50 px-2.5 py-0.5 font-bold text-lavender-700">
                      {item.marks_awarded}/{item.max_marks} marks
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <BookOpen className="h-3.5 w-3.5" />
                      Page {item.source_page}
                    </span>
                  </div>
                </div>

                <p className="mt-2 font-semibold text-slate-900">{item.question}</p>

                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="font-bold text-slate-600">Your Answer: </span>
                    {item.user_answer}
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
                    <span className="font-bold">Correct / Model Answer: </span>
                    {item.question_type === 'mcq'
                      ? `${item.correct_answer}. ${item.options?.[item.correct_answer] || ''}`
                      : item.correct_answer}
                  </div>
                </div>

                {item.question_type === 'mcq' && item.explanations && (
                  <div className="mt-3 rounded-xl bg-lavender-50/70 p-3 text-xs space-y-1 text-slate-700">
                    <p className="font-bold text-lavender-800">Explanation:</p>
                    <p>{item.why_correct}</p>
                    {['A', 'B', 'C', 'D'].map(
                      (l) =>
                        l !== item.correct_answer &&
                        item.explanations[l] && (
                          <p key={l} className="text-slate-600">
                            <strong>Option {l}:</strong> {item.explanations[l]}
                          </p>
                        )
                    )}
                  </div>
                )}

                {item.question_type === 'short_answer' && item.evaluation && (
                  <div className="mt-3 rounded-xl bg-lavender-50/70 p-3 text-xs text-slate-700">
                    <strong>Feedback:</strong> {item.evaluation.suggestions}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
