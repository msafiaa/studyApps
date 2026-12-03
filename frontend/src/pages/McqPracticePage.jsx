import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import NoteSelector from '../components/NoteSelector';
import McqExplanationCard from '../components/McqExplanationCard';

const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Exam Mode'];
const QUESTION_COUNTS = [10, 20, 30, 50, 100];
const SUBTYPES = [
  { id: 'definition', label: 'Definitions' },
  { id: 'concept', label: 'Concepts' },
  { id: 'scenario', label: 'Scenarios' },
  { id: 'application', label: 'Application' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'misconception', label: 'Misconceptions' },
  { id: 'calculation', label: 'Calculations' },
];

export default function McqPracticePage() {
  const { selectedNoteIds, settingsInfo, refreshProgress } = useStudy();
  const [difficulty, setDifficulty] = useState('Medium');
  const [count, setCount] = useState(settingsInfo?.settings?.default_question_count || 10);
  const [selectedSubtypes, setSelectedSubtypes] = useState(SUBTYPES.map((s) => s.id));

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState('');
  const [answersMap, setAnswersMap] = useState({});
  const [finishedResults, setFinishedResults] = useState(null);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const toggleSubtype = (id) => {
    setSelectedSubtypes((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedNoteIds.length === 0) {
      setError('Please select at least one lecture note.');
      return;
    }
    setGenerating(true);
    setError('');
    setFinishedResults(null);
    setAnswersMap({});
    setSelectedOption('');
    setCurrentIndex(0);
    try {
      const res = await api.generateMcqs({
        note_ids: selectedNoteIds,
        difficulty,
        count,
        question_types: selectedSubtypes,
      });
      setSession(res.session);
      setQuestions(res.questions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const currentQuestion = questions[currentIndex];
  const currentFeedback = currentQuestion ? answersMap[currentQuestion.id] : null;

  const handleSubmitAnswer = async () => {
    if (!currentQuestion || !selectedOption) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.submitMcqAnswer({
        session_id: session.id,
        question_id: currentQuestion.id,
        user_answer: selectedOption,
      });
      setAnswersMap((prev) => ({ ...prev, [currentQuestion.id]: res }));
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishSession = async () => {
    if (!session) return;
    try {
      const res = await api.completeSession(session.id);
      setFinishedResults(res.session);
      refreshProgress();
    } catch (err) {
      setError(err.message);
    }
  };

  const goToQuestion = (idx) => {
    setCurrentIndex(idx);
    const q = questions[idx];
    const prevAns = q ? answersMap[q.id] : null;
    setSelectedOption(prevAns?.user_answer || '');
  };

  const answeredCount = Object.keys(answersMap).length;
  const correctCount = Object.values(answersMap).filter((a) => a.is_correct).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">MCQ Practice</h1>
        <p className="text-sm text-slate-500">
          Randomised, source-grounded questions with detailed option-by-option AI explanations.
        </p>
      </div>

      {!session && (
        <div className="space-y-5">
          <NoteSelector title="1. Choose Lecture Notes" />

          <div className="rounded-2xl border border-lavender-200 bg-white p-5 shadow-soft space-y-5">
            <div>
              <p className="mb-2 text-sm font-bold text-slate-800">2. Difficulty Level</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      difficulty === d
                        ? 'border-lavender-600 bg-lavender-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-lavender-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold text-slate-800">3. Number of Questions</p>
              <div className="flex flex-wrap gap-2">
                {QUESTION_COUNTS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCount(num)}
                    className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${
                      count === num
                        ? 'border-blush-400 bg-blush-500 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-lavender-300'
                    }`}
                  >
                    {num} Questions
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold text-slate-800">4. Question Types</p>
              <div className="flex flex-wrap gap-2">
                {SUBTYPES.map((st) => {
                  const active = selectedSubtypes.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleSubtype(st.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-lavender-100 text-lavender-800 ring-1 ring-lavender-400'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-lavender-600 to-blush-500 px-6 py-3.5 text-sm font-bold text-white shadow-soft transition hover:opacity-95 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Generating {count} Grounded Questions...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  Generate Practice Quiz
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Active Quiz Session */}
      {session && !finishedResults && currentQuestion && (
        <div className="space-y-5">
          {/* Progress Header */}
          <div className="rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-bold text-slate-800">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <span className="text-xs font-semibold text-lavender-700">
                Answered: {answeredCount}/{questions.length} • Score: {correctCount}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-lavender-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-lavender-600 to-blush-400 transition-all"
                style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
              />
            </div>

            {/* Question Navigator Pills */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {questions.map((q, idx) => {
                const ans = answersMap[q.id];
                let pillClass = 'bg-slate-100 text-slate-600';
                if (idx === currentIndex) pillClass = 'bg-lavender-600 text-white ring-2 ring-lavender-300';
                else if (ans?.is_correct) pillClass = 'bg-emerald-100 text-emerald-700';
                else if (ans && !ans.is_correct) pillClass = 'bg-rose-100 text-rose-700';

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    className={`h-7 w-7 rounded-lg text-xs font-bold transition ${pillClass}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question Card */}
          <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-card">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-lavender-100 px-3 py-0.5 text-xs font-bold text-lavender-700">
                {currentQuestion.topic}
              </span>
              <span className="rounded-full bg-blush-50 px-3 py-0.5 text-xs font-semibold text-blush-500">
                {currentQuestion.difficulty} • {currentQuestion.question_subtype}
              </span>
              <span className="text-xs text-slate-400">Page {currentQuestion.source_page}</span>
            </div>

            <h2 className="text-lg font-bold leading-snug text-slate-900">
              {currentQuestion.question}
            </h2>

            <div className="mt-5 space-y-2.5">
              {['A', 'B', 'C', 'D'].map((letter) => {
                const optText = currentQuestion.options?.[letter];
                if (!optText) return null;
                const isPicked = selectedOption === letter;
                const isSubmitted = Boolean(currentFeedback);
                const isRight = currentFeedback?.correct_answer === letter;
                const isWrongPick = isSubmitted && currentFeedback.user_answer === letter && !isRight;

                let style = 'border-slate-200 bg-white hover:border-lavender-400 hover:bg-lavender-50/50';
                if (isSubmitted) {
                  if (isRight) style = 'border-emerald-400 bg-emerald-50 text-emerald-900';
                  else if (isWrongPick) style = 'border-rose-400 bg-rose-50 text-rose-900';
                  else style = 'border-slate-100 bg-slate-50/50 opacity-75';
                } else if (isPicked) {
                  style = 'border-lavender-600 bg-lavender-50 ring-2 ring-lavender-200';
                }

                return (
                  <button
                    key={letter}
                    type="button"
                    disabled={isSubmitted}
                    onClick={() => setSelectedOption(letter)}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition ${style}`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
                        isRight
                          ? 'bg-emerald-600 text-white'
                          : isWrongPick
                          ? 'bg-rose-600 text-white'
                          : isPicked
                          ? 'bg-lavender-600 text-white'
                          : 'bg-lavender-100 text-lavender-700'
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="flex-1 text-sm font-medium">{optText}</span>
                    {isRight && <CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                    {isWrongPick && <XCircle className="h-5 w-5 text-rose-600" />}
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
                {error}
              </div>
            )}

            {!currentFeedback && (
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitAnswer}
                  disabled={!selectedOption || submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-lavender-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Answer
                </button>
              </div>
            )}

            <McqExplanationCard
              feedback={currentFeedback}
              options={currentQuestion.options}
            />

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => goToQuestion(currentIndex - 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-lavender-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </button>

              <div className="flex gap-2">
                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToQuestion(currentIndex + 1)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-lavender-100 px-4 py-2 text-sm font-bold text-lavender-800 hover:bg-lavender-200"
                  >
                    Next Question
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinishSession}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                  >
                    Finish & View Results
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Final Results */}
      {finishedResults && (
        <div className="rounded-3xl border border-lavender-200 bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-lavender-600 to-blush-400 text-white">
            <Award className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-2xl font-extrabold text-slate-900">Quiz Complete!</h2>
          <p className="mt-1 text-sm text-slate-500">
            Your results and any missed questions have been saved to My Progress and Mistake Bank.
          </p>
          <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-3">
            <div className="rounded-2xl bg-lavender-50 p-4">
              <p className="text-xs text-slate-500">Score</p>
              <p className="text-2xl font-extrabold text-lavender-700">
                {finishedResults.score_percent}%
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-xs text-slate-500">Correct</p>
              <p className="text-2xl font-extrabold text-emerald-700">
                {finishedResults.correct_count}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Attempted</p>
              <p className="text-2xl font-extrabold text-slate-800">
                {finishedResults.total_questions}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setFinishedResults(null);
                setQuestions([]);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-lavender-700"
            >
              <RotateCcw className="h-4 w-4" />
              Start New Quiz
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
