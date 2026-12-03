import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';
import NoteSelector from '../components/NoteSelector';

export default function FlashcardsPage() {
  const { selectedNoteIds, refreshProgress } = useStudy();
  const [cards, setCards] = useState([]);
  const [stats, setStats] = useState({ total: 0, know_it: 0, need_practice: 0, unseen: 0, completion_percent: 0 });
  const [filterMode, setFilterMode] = useState('all'); // all | need_practice | unseen | know_it
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [count, setCount] = useState(12);
  const [error, setError] = useState('');

  const loadCards = useCallback(
    async (shuffle = false) => {
      setLoading(true);
      try {
        const res = await api.getFlashcards({ status: filterMode, shuffle });
        setCards(res.flashcards || []);
        setStats(res.stats || { total: 0, know_it: 0, need_practice: 0, unseen: 0, completion_percent: 0 });
        setCurrentIndex(0);
        setFlipped(false);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [filterMode]
  );

  useEffect(() => {
    loadCards(false);
  }, [loadCards]);

  const handleGenerate = async () => {
    if (selectedNoteIds.length === 0) {
      setError('Select at least one lecture note to generate flashcards.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      await api.generateFlashcards({ note_ids: selectedNoteIds, count });
      setFilterMode('all');
      await loadCards(true);
      refreshProgress();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleMark = async (status) => {
    const card = cards[currentIndex];
    if (!card) return;
    try {
      await api.updateFlashcardStatus(card.id, status);
      const updated = cards.map((c) => (c.id === card.id ? { ...c, status } : c));
      setCards(updated);
      refreshProgress();
      // Refresh stats & advance
      if (currentIndex < cards.length - 1) {
        setCurrentIndex((i) => i + 1);
        setFlipped(false);
      } else {
        await loadCards(false);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleShuffle = () => {
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCards(copy);
    setCurrentIndex(0);
    setFlipped(false);
  };

  const handleDeleteCard = async (cardId) => {
    try {
      await api.deleteFlashcard(cardId);
      await loadCards(false);
      refreshProgress();
    } catch (err) {
      setError(err.message);
    }
  };

  const card = cards[currentIndex];
  const sessionProgress = cards.length ? Math.round(((currentIndex + 1) / cards.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-lavender-800 via-lavender-700 to-lavender-600 p-6 text-white shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border-[28px] border-white/10" />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white/90">
            <Sparkles className="h-3.5 w-3.5" />
            ACTIVE RECALL
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Make it stick.</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/80 sm:text-base">
            Try to remember the answer, reveal it, then mark how well you knew it. Your next review gets easier.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/15 px-3 py-1.5">1. Think</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">2. Reveal</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">3. Rate yourself</span>
          </div>
        </div>
      </div>

      <NoteSelector title="Generate Flashcards From Selected Notes" />

      <div className="grid gap-3 rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl bg-lavender-50 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lavender-700 shadow-sm">
            <Layers className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xl font-extrabold text-slate-900">{stats.total}</p>
            <p className="text-xs font-medium text-slate-500">Cards in your deck</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xl font-extrabold text-slate-900">{stats.know_it}</p>
            <p className="text-xs font-medium text-slate-500">Feeling confident</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-blush-50 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blush-500 shadow-sm">
            <RotateCw className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xl font-extrabold text-slate-900">{stats.need_practice}</p>
            <p className="text-xs font-medium text-slate-500">To practise again</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 sm:col-span-2 lg:col-span-1 lg:flex-col lg:items-stretch lg:justify-center">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Deck size</span>
            <select
              aria-label="Flashcard deck size"
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold text-slate-800"
            >
              <option value={8}>8 cards</option>
              <option value={12}>12 cards</option>
              <option value={20}>20 cards</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || selectedNoteIds.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-lavender-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-lavender-700 disabled:cursor-not-allowed disabled:opacity-50 lg:w-full"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {generating ? 'Building your deck…' : 'Create a deck'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Filter Tabs & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All cards · ${stats.total}` },
            { id: 'need_practice', label: `Practise again · ${stats.need_practice}` },
            { id: 'unseen', label: `New · ${stats.unseen}` },
            { id: 'know_it', label: `Confident · ${stats.know_it}` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                filterMode === tab.id
                  ? 'bg-lavender-600 text-white shadow-sm'
                  : 'border border-lavender-200 bg-white text-slate-600 hover:bg-lavender-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleShuffle}
          disabled={cards.length < 2}
          className="inline-flex items-center gap-1.5 rounded-xl border border-lavender-200 bg-white px-3.5 py-2 text-xs font-bold text-lavender-700 hover:bg-lavender-50 disabled:opacity-50"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Mix cards
        </button>
      </div>

      {/* Flashcard Stage */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-lavender-600" />
        </div>
      ) : !card ? (
        <div className="rounded-3xl border border-dashed border-lavender-300 bg-white p-10 text-center shadow-soft sm:p-14">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-100 text-lavender-700">
            <Layers className="h-7 w-7" />
          </span>
          <p className="text-lg font-extrabold text-slate-800">Your next study session starts here.</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            Choose one or more notes above, then create a deck to turn key ideas into quick recall practice.
          </p>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="rounded-2xl border border-lavender-100 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Your study round <span className="text-lavender-700">{currentIndex + 1}</span>
                  <span className="font-medium text-slate-400"> / {cards.length}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {flipped ? 'Answer revealed — rate your recall below.' : 'Pause and try to remember before revealing.'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender-50 px-3 py-1.5 text-xs font-semibold text-lavender-800">
                <BookOpen className="h-3.5 w-3.5" />
                {card.topic} · Page {card.source_page}
              </span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label="Flashcard session progress"
              aria-valuenow={sessionProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-lavender-500 to-blush-400 transition-all duration-500"
                style={{ width: `${sessionProgress}%` }}
              />
            </div>
          </div>

          {/* 3D Flip Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            aria-label={flipped ? 'Show question' : 'Reveal answer'}
            className="perspective-1000 group block w-full cursor-pointer select-none rounded-3xl text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-lavender-300"
          >
            <div
              className={`transform-style-3d relative min-h-[330px] w-full transition-transform duration-500 motion-reduce:transition-none ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center overflow-y-auto rounded-3xl border border-lavender-200 bg-gradient-to-br from-white via-white to-lavender-50 p-7 text-center shadow-card transition group-hover:border-lavender-300 sm:p-10">
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-100 text-lavender-700">
                  <BookOpen className="h-6 w-6" />
                </span>
                <span className="mb-3 rounded-full bg-lavender-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-lavender-700">
                  Think it through
                </span>
                <h2 className="max-w-2xl text-xl font-extrabold leading-snug text-slate-900 sm:text-3xl">
                  {card.front}
                </h2>
                <span className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-lavender-700 shadow-sm ring-1 ring-lavender-100">
                  <RotateCw className="h-4 w-4" />
                  Tap to reveal answer
                </span>
              </div>

              {/* Back */}
              <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-y-auto rounded-3xl border border-lavender-300 bg-gradient-to-br from-white to-lavender-50 p-6 shadow-card sm:p-8">
                <div className="mx-auto w-full max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Answer
                  </span>
                  <p className="mt-4 text-lg font-bold leading-relaxed text-slate-900 sm:text-xl">
                    {card.definition}
                  </p>

                  {card.explanation && (
                    <div className="mt-4 rounded-2xl border border-lavender-100 bg-white/90 p-4 text-sm leading-6 text-slate-700">
                      <span className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-lavender-700">
                        Why it matters
                      </span>
                      {card.explanation}
                    </div>
                  )}

                  {card.example && (
                    <div className="mt-3 rounded-2xl bg-lavender-100/70 p-4 text-sm leading-6 text-lavender-900">
                      <span className="mb-1 block text-xs font-extrabold uppercase tracking-wider">Example</span>
                      {card.example}
                    </div>
                  )}
                </div>

                <p className="mt-4 text-center text-xs font-semibold text-slate-400">
                  Tap to see the question again
                </p>
              </div>
            </div>
          </div>

          {/* Card Controls */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 text-center">
              <p className="text-sm font-extrabold text-slate-800">How well did you remember it?</p>
              <p className="mt-1 text-xs text-slate-500">
                {flipped ? 'Choose honestly — this helps pick what to review next.' : 'Reveal the answer first, then choose.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => {
                setCurrentIndex((i) => i - 1);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-lavender-50 disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleMark('need_practice')}
                disabled={!flipped}
                className="rounded-xl border border-blush-300 bg-blush-50 px-4 py-2.5 text-sm font-bold text-blush-500 transition hover:bg-blush-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Practise again
              </button>
              <button
                type="button"
                onClick={() => handleMark('know_it')}
                disabled={!flipped}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CheckCircle2 className="h-4 w-4" />
                I knew it
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCard(card.id)}
                className="rounded-xl p-2.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                title="Delete flashcard"
                aria-label="Delete flashcard"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={currentIndex >= cards.length - 1}
              onClick={() => {
                setCurrentIndex((i) => i + 1);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-lavender-50 disabled:opacity-40"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
