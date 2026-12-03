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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Flashcards</h1>
        <p className="text-sm text-slate-500">
          Active recall cards with definitions, short explanations, examples, and mastery tracking.
        </p>
      </div>

      <NoteSelector title="Generate Flashcards From Selected Notes" />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Deck Size:
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="ml-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
            >
              <option value={8}>8 Cards</option>
              <option value={12}>12 Cards</option>
              <option value={20}>20 Cards</option>
            </select>
          </label>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || selectedNoteIds.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-4 py-2 text-sm font-bold text-white hover:bg-lavender-700 disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate Flashcards
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
            Know It: {stats.know_it}
          </span>
          <span className="rounded-full bg-blush-50 px-3 py-1 text-blush-500">
            Need Practice: {stats.need_practice}
          </span>
          <span className="rounded-full bg-lavender-100 px-3 py-1 text-lavender-700">
            Completion: {stats.completion_percent}%
          </span>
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
            { id: 'all', label: `All (${stats.total})` },
            { id: 'need_practice', label: `Difficult / Need Practice (${stats.need_practice})` },
            { id: 'unseen', label: `Unseen (${stats.unseen})` },
            { id: 'know_it', label: `Mastered (${stats.know_it})` },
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
          Shuffle Deck
        </button>
      </div>

      {/* Flashcard Stage */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-lavender-600" />
        </div>
      ) : !card ? (
        <div className="rounded-3xl border border-dashed border-lavender-300 bg-white p-12 text-center">
          <Layers className="mx-auto mb-3 h-10 w-10 text-lavender-400" />
          <p className="font-bold text-slate-700">No flashcards in this view yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Select your lecture notes above and click Generate Flashcards.
          </p>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>
              Card {currentIndex + 1} of {cards.length}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-lavender-700 border border-lavender-200">
              <BookOpen className="h-3.5 w-3.5" />
              {card.topic} • Page {card.source_page}
            </span>
          </div>

          {/* 3D Flip Card */}
          <div
            onClick={() => setFlipped((f) => !f)}
            className="perspective-1000 cursor-pointer select-none"
          >
            <div
              className={`transform-style-3d relative min-h-[300px] w-full transition-transform duration-500 ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-lavender-200 bg-white p-8 text-center shadow-card">
                <span className="mb-3 rounded-full bg-lavender-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-lavender-700">
                  Concept / Question
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 sm:text-2xl">{card.front}</h2>
                <p className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-lavender-500">
                  <RotateCw className="h-3.5 w-3.5" />
                  Click card to flip for answer
                </p>
              </div>

              {/* Back */}
              <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-3xl border border-lavender-300 bg-gradient-to-br from-white to-lavender-50 p-7 shadow-card overflow-y-auto">
                <div>
                  <span className="inline-block rounded-full bg-blush-100 px-3 py-0.5 text-xs font-bold text-blush-500">
                    Definition
                  </span>
                  <p className="mt-2 text-base font-bold leading-relaxed text-slate-900">
                    {card.definition}
                  </p>

                  {card.explanation && (
                    <div className="mt-3 rounded-xl bg-white/90 p-3 text-sm text-slate-700 border border-lavender-100">
                      <span className="font-bold text-lavender-700">Why it matters: </span>
                      {card.explanation}
                    </div>
                  )}

                  {card.example && (
                    <div className="mt-2.5 rounded-xl bg-lavender-100/70 p-3 text-xs text-lavender-900">
                      <span className="font-bold">Example: </span>
                      {card.example}
                    </div>
                  )}
                </div>

                <p className="mt-3 text-center text-[11px] font-medium text-slate-400">
                  Click card to flip back
                </p>
              </div>
            </div>
          </div>

          {/* Card Controls */}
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleMark('need_practice')}
                className="rounded-xl border border-blush-300 bg-blush-50 px-4 py-2.5 text-sm font-bold text-blush-500 transition hover:bg-blush-100"
              >
                Need Practice
              </button>
              <button
                type="button"
                onClick={() => handleMark('know_it')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Know It
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCard(card.id)}
                className="rounded-xl p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="Delete flashcard"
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
      )}
    </div>
  );
}
