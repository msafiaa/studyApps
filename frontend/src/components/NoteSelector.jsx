import React from 'react';
import { BookOpen, CheckCircle2, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStudy } from '../context/StudyContext';

export default function NoteSelector({ title = 'Select Lecture Notes & Topics' }) {
  const { notes, selectedNoteIds, setSelectedNoteIds, toggleNoteSelection } = useStudy();

  if (notes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-lavender-300 bg-white p-6 text-center shadow-soft">
        <FileText className="mx-auto mb-2 h-8 w-8 text-lavender-500" />
        <h3 className="text-base font-semibold text-slate-800">No Lecture Notes Uploaded Yet</h3>
        <p className="mt-1 text-sm text-slate-500">
          Upload a PDF, TXT, MD, or DOCX lecture note to start generating grounded practice questions.
        </p>
        <Link
          to="/notes"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-lavender-700"
        >
          Go to My Notes
        </Link>
      </div>
    );
  }

  const allSelected = selectedNoteIds.length === notes.length;

  return (
    <div className="rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-lavender-600" />
          <span className="text-sm font-semibold text-slate-800">{title}</span>
          <span className="rounded-full bg-lavender-100 px-2.5 py-0.5 text-xs font-medium text-lavender-700">
            {selectedNoteIds.length} selected
          </span>
        </div>
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSelectedNoteIds(allSelected ? [] : notes.map((n) => n.id))}
            className="rounded-lg border border-lavender-200 px-2.5 py-1 font-medium text-lavender-700 transition hover:bg-lavender-50"
          >
            {allSelected ? 'Clear All' : 'Select All'}
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {notes.map((note) => {
          const selected = selectedNoteIds.includes(note.id);
          return (
            <button
              key={note.id}
              type="button"
              onClick={() => toggleNoteSelection(note.id)}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                selected
                  ? 'border-lavender-500 bg-lavender-50/90 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-lavender-300 hover:bg-lavender-50/40'
              }`}
            >
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  selected ? 'text-lavender-600' : 'text-slate-300'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{note.title}</p>
                <p className="truncate text-xs text-slate-500">
                  {note.subject} • {note.topic} ({note.page_count}p)
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
