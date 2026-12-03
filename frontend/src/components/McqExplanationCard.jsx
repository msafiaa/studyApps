import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Sparkles,
  Tag,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';

export default function McqExplanationCard({ feedback, options }) {
  const [simpleText, setSimpleText] = useState(feedback?.simple_explanation || '');
  const [loadingSimple, setLoadingSimple] = useState(false);
  const [simpleError, setSimpleError] = useState('');

  if (!feedback) return null;

  const isCorrect = feedback.is_correct;
  const correctKey = feedback.correct_answer;
  const explanations = feedback.explanations || {};

  const handleExplainSimpler = async () => {
    setLoadingSimple(true);
    setSimpleError('');
    try {
      const res = await api.explainSimpler(feedback.question_id);
      setSimpleText(res.simple_explanation);
    } catch (err) {
      setSimpleError(err.message);
    } finally {
      setLoadingSimple(false);
    }
  };

  return (
    <div
      className={`mt-5 rounded-2xl border p-5 transition-all ${
        isCorrect
          ? 'border-emerald-200 bg-emerald-50/60'
          : 'border-blush-200 bg-blush-50/70'
      }`}
    >
      {/* 1. Status & 2. Correct Answer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-3">
        <div className="flex items-center gap-2.5">
          {isCorrect ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          ) : (
            <XCircle className="h-6 w-6 text-rose-600" />
          )}
          <div>
            <p className={`text-base font-bold ${isCorrect ? 'text-emerald-800' : 'text-rose-800'}`}>
              {isCorrect ? 'Correct! Great recall.' : 'Not quite — let’s break it down.'}
            </p>
            <p className="text-sm text-slate-700">
              Correct Answer:{' '}
              <span className="font-bold text-lavender-800">
                {correctKey}. {feedback.correct_option_text || options?.[correctKey]}
              </span>
            </p>
          </div>
        </div>

        {/* 7. Related lecture topic and page number */}
        <div className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-lavender-700 shadow-sm border border-lavender-200">
          <BookOpen className="h-3.5 w-3.5" />
          <span>
            {feedback.topic || 'General'} • Page {feedback.source_page || 1}
          </span>
        </div>
      </div>

      {/* 3. Why the correct answer is correct */}
      <div className="mt-4 rounded-xl bg-white p-4 shadow-sm border border-emerald-100">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
          Why {correctKey} is Correct
        </p>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">{feedback.why_correct}</p>
      </div>

      {/* 4. Why EACH incorrect option is wrong */}
      <div className="mt-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
          Option-by-Option Breakdown
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {['A', 'B', 'C', 'D'].map((letter) => {
            const isRight = letter === correctKey;
            const isUserPick = letter === feedback.user_answer;
            return (
              <div
                key={letter}
                className={`rounded-xl border p-3 text-sm ${
                  isRight
                    ? 'border-emerald-300 bg-emerald-50/80'
                    : isUserPick
                    ? 'border-rose-300 bg-rose-50/80'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">
                    Option {letter}
                    {options?.[letter] ? `: ${options[letter]}` : ''}
                  </span>
                  {isRight && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      Correct
                    </span>
                  )}
                  {!isRight && isUserPick && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                      Your Pick
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {explanations[letter] || 'See lecture notes for details.'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Beginner-friendly explanation + Explain it more simply */}
      <div className="mt-4 rounded-xl border border-lavender-200 bg-lavender-50/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lavender-800">
            <Lightbulb className="h-4 w-4 text-lavender-600" />
            <span>Beginner-Friendly Explanation</span>
          </div>
          <button
            type="button"
            onClick={handleExplainSimpler}
            disabled={loadingSimple}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-lavender-700 shadow-sm border border-lavender-200 transition hover:bg-lavender-100 disabled:opacity-60"
          >
            {loadingSimple ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-blush-500" />
            )}
            Explain it more simply
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          {simpleText || feedback.simple_explanation || feedback.why_correct}
        </p>
        {simpleError && <p className="mt-2 text-xs text-rose-600">{simpleError}</p>}
      </div>

      {/* 6. Important keywords */}
      {feedback.keywords && feedback.keywords.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
            <Tag className="h-3.5 w-3.5 text-lavender-600" />
            Keywords to Remember:
          </span>
          {feedback.keywords.map((kw, idx) => (
            <span
              key={idx}
              className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-lavender-800 border border-lavender-200"
            >
              {kw}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
