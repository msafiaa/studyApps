import React, { useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  Filter,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';

const STANDALONE_LIST_MARKER = /^[\s\u25a0\u25a1\u25aa\u25ab\u25fb\u25fc\u2610\u2611\u2612\u2022\u2023\u25cf\u25cb\u25e6\ufffd]+$/u;
const LIST_ITEM_PREFIX = /^\s*[•●▪◦‣⁃*-]\s+/u;
const BOX_PREFIX = /^\s*[\u25a0\u25a1\u25aa\u25ab\u25fb\u25fc\u2610\u2611\u2612\ufffd]+\s*/u;

function parseExtractedPageContent(content) {
  const blocks = [];
  const paragraphLines = [];
  let listItems = [];
  let nextLineIsListItem = false;

  const flushParagraph = (beforeList = false) => {
    if (paragraphLines.length === 0) return;
    const text = paragraphLines.join(' ').replace(/\s+/g, ' ').trim();
    const isHeading =
      beforeList &&
      text.length <= 80 &&
      (text.endsWith('?') || !/[.!?:;]$/.test(text));
    blocks.push({ type: isHeading ? 'heading' : 'paragraph', text });
    paragraphLines.length = 0;
  };

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({ type: 'list', items: listItems });
    listItems = [];
  };

  for (const rawLine of String(content || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/[\ufffd\ue000-\uf8ff]/g, '').trim();
    if (!line) {
      flushParagraph();
      flushList();
      nextLineIsListItem = false;
      continue;
    }

    if (STANDALONE_LIST_MARKER.test(rawLine.trim())) {
      flushParagraph(true);
      nextLineIsListItem = true;
      continue;
    }

    const prefixedItem = line.match(LIST_ITEM_PREFIX);
    if (prefixedItem) {
      flushParagraph(true);
      listItems.push(line.slice(prefixedItem[0].length).trim());
      nextLineIsListItem = false;
      continue;
    }

    if (nextLineIsListItem || BOX_PREFIX.test(line)) {
      flushParagraph(true);
      listItems.push(line.replace(BOX_PREFIX, '').trim());
      nextLineIsListItem = false;
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

export default function NotesPage() {
  const {
    notes,
    subjects,
    topics,
    selectedNoteIds,
    toggleNoteSelection,
    setSelectedNoteIds,
    refreshNotes,
    settingsInfo,
  } = useStudy();
  const navigate = useNavigate();

  const [inputMode, setInputMode] = useState('file'); // 'file' | 'paste'
  const [file, setFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');

  const [filterSubject, setFilterSubject] = useState('All');
  const [filterTopic, setFilterTopic] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [viewingNote, setViewingNote] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [summarizingId, setSummarizingId] = useState(null);
  const [editingNote, setEditingNote] = useState(null);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (inputMode === 'file' && !file) {
      setUploadError('Please choose a PDF, TXT, MD, or DOCX file first.');
      return;
    }
    if (inputMode === 'paste' && pastedText.trim().length < 20) {
      setUploadError('Please paste at least 20 characters of lecture notes.');
      return;
    }
    setUploading(true);
    setUploadError('');
    setUploadNotice('');
    try {
      let res;
      if (inputMode === 'file') {
        const formData = new FormData();
        formData.append('file', file);
        if (title.trim()) formData.append('title', title.trim());
        if (subject.trim()) formData.append('subject', subject.trim());
        if (chapter.trim()) formData.append('chapter', chapter.trim());
        if (topic.trim()) formData.append('topic', topic.trim());
        res = await api.uploadNote(formData);
      } else {
        res = await api.pasteNote({
          content: pastedText,
          title: title.trim(),
          subject: subject.trim(),
          chapter: chapter.trim(),
          topic: topic.trim(),
        });
      }
      await refreshNotes();
      if (res.note?.id) {
        setSelectedNoteIds((prev) => [...new Set([res.note.id, ...prev])]);
      }
      setFile(null);
      setPastedText('');
      setTitle('');
      setSubject('');
      setChapter('');
      setTopic('');
      setUploadNotice(
        res.warning
          ? `Saved! Note: ${res.warning}`
          : `"${res.note.title}" saved and indexed (${res.note.page_count} pages).`
      );
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleViewNote = async (noteId) => {
    setLoadingDetail(true);
    try {
      const res = await api.getNote(noteId);
      setViewingNote(res.note);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDelete = async (noteId, noteTitle) => {
    if (!window.confirm(`Delete "${noteTitle}" and its generated questions/flashcards?`)) return;
    try {
      await api.deleteNote(noteId);
      if (viewingNote?.id === noteId) setViewingNote(null);
      await refreshNotes();
    } catch (err) {
      setUploadError(err.message);
    }
  };

  const handleSummarize = async (noteId) => {
    setSummarizingId(noteId);
    setUploadError('');
    try {
      const res = await api.summarizeNote(noteId);
      await refreshNotes();
      if (viewingNote?.id === noteId) {
        setViewingNote(res.note);
      }
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setSummarizingId(null);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingNote) return;
    try {
      const res = await api.updateNote(editingNote.id, {
        title: editingNote.title,
        subject: editingNote.subject,
        chapter: editingNote.chapter,
        topic: editingNote.topic,
      });
      setEditingNote(null);
      await refreshNotes();
      if (viewingNote?.id === res.note.id) setViewingNote(res.note);
    } catch (err) {
      setUploadError(err.message);
    }
  };

  const filteredNotes = notes.filter((n) => {
    if (filterSubject !== 'All' && n.subject !== filterSubject) return false;
    if (filterTopic !== 'All' && n.topic !== filterTopic) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q) ||
        (n.summary || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Lecture Notes</h1>
          <p className="text-sm text-slate-500">
            Upload PDFs or study documents, organise by subject/chapter/topic, and pick notes for practice.
          </p>
        </div>
        {selectedNoteIds.length > 0 && (
          <button
            type="button"
            onClick={() => navigate('/mcq')}
            className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-4 py-2.5 text-sm font-bold text-white shadow-soft hover:bg-lavender-700"
          >
            Practise {selectedNoteIds.length} Selected Note(s) →
          </button>
        )}
      </div>

      {/* Upload / Paste Form */}
      <form
        onSubmit={handleUpload}
        className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-soft"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-lavender-600" />
            <h2 className="text-base font-bold text-slate-900">Add New Lecture Notes</h2>
          </div>
          <div className="inline-flex rounded-xl border border-lavender-200 bg-lavender-50 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`rounded-lg px-3 py-1.5 transition ${
                inputMode === 'file' ? 'bg-white text-lavender-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`rounded-lg px-3 py-1.5 transition ${
                inputMode === 'paste' ? 'bg-white text-lavender-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Paste Text
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2 lg:col-span-4">
            {inputMode === 'file' ? (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-lavender-300 bg-lavender-50/50 p-6 text-center transition hover:border-lavender-500 hover:bg-lavender-50">
                <UploadCloud className="mb-2 h-8 w-8 text-lavender-500" />
                <span className="text-sm font-semibold text-slate-700">
                  {file ? file.name : 'Click to choose a PDF, TXT, MD, or DOCX file'}
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  PyMuPDF extracts text page-by-page (max {settingsInfo?.max_upload_mb || 25} MB).
                </span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.docx"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            ) : (
              <textarea
                rows={6}
                placeholder="Paste your lecture slides, notes, or formulas here..."
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                className="w-full rounded-2xl border border-lavender-200 bg-lavender-50/30 p-4 text-sm leading-relaxed focus:border-lavender-500 focus:outline-none"
              />
            )}
          </div>

          <input
            type="text"
            placeholder="Note Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-lavender-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Subject (e.g. Cybersecurity)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-lavender-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Chapter (e.g. Chapter 3)"
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-lavender-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Topic (e.g. CIA Triad)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-lavender-500 focus:outline-none"
          />
        </div>

        {uploadError && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {uploadError}
          </div>
        )}
        {uploadNotice && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {uploadNotice}
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-lavender-700 disabled:opacity-60"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Extracting & Summarizing...
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4" />
                Upload & Extract Text
              </>
            )}
          </button>
        </div>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-lavender-200 bg-white p-4 shadow-soft">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search notes, topics, summaries..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-lavender-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-lavender-500 focus:outline-none"
          >
            <option value="All">All Subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-lavender-500 focus:outline-none"
          >
            <option value="All">All Topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-lavender-300 bg-white p-10 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-lavender-400" />
          <p className="font-semibold text-slate-700">No lecture notes match your view.</p>
          <p className="mt-1 text-xs text-slate-500">
            Upload a document above or clear your search/topic filters.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredNotes.map((note) => {
            const isSelected = selectedNoteIds.includes(note.id);
            return (
              <div
                key={note.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-soft transition ${
                  isSelected ? 'border-lavender-500 ring-2 ring-lavender-200' : 'border-lavender-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-lavender-100 px-2.5 py-0.5 text-xs font-semibold text-lavender-700">
                          {note.subject}
                        </span>
                        {note.chapter && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            {note.chapter}
                          </span>
                        )}
                        <span className="rounded-full bg-blush-50 px-2.5 py-0.5 text-xs font-semibold text-blush-500">
                          {note.topic}
                        </span>
                      </div>
                      <h3 className="mt-2 truncate text-lg font-bold text-slate-900">{note.title}</h3>
                      <p className="text-xs text-slate-400">
                        {note.filename} • {note.page_count} page(s)
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleNoteSelection(note.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        isSelected
                          ? 'bg-lavender-600 text-white'
                          : 'border border-lavender-200 bg-lavender-50 text-lavender-700 hover:bg-lavender-100'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isSelected ? 'Selected' : 'Select'}
                    </button>
                  </div>

                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                    {note.summary || 'No summary generated yet.'}
                  </p>

                  {note.key_concepts && note.key_concepts.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {note.key_concepts.slice(0, 5).map((concept, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg bg-lavender-50 px-2 py-0.5 text-[11px] font-medium text-lavender-800"
                        >
                          {concept}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleViewNote(note.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-lavender-50 px-2.5 py-1.5 text-xs font-semibold text-lavender-700 hover:bg-lavender-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Text & Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSummarize(note.id)}
                      disabled={summarizingId === note.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-blush-50 px-2.5 py-1.5 text-xs font-semibold text-blush-500 hover:bg-blush-100 disabled:opacity-60"
                    >
                      {summarizingId === note.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      AI Summary
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {note.has_formulas && (
                      <span
                        title="Contains formulas for Calculation Practice"
                        className="mr-1 rounded-lg bg-emerald-50 p-1.5 text-emerald-600"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingNote({ ...note })}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-lavender-50 hover:text-lavender-700"
                      title="Edit subject, chapter, topic"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id, note.title)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete note"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Organise Lecture Note</h3>
              <button
                type="button"
                onClick={() => setEditingNote(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Title</label>
                <input
                  type="text"
                  value={editingNote.title}
                  onChange={(e) => setEditingNote({ ...editingNote, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Subject</label>
                <input
                  type="text"
                  value={editingNote.subject}
                  onChange={(e) => setEditingNote({ ...editingNote, subject: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Chapter</label>
                <input
                  type="text"
                  value={editingNote.chapter}
                  onChange={(e) => setEditingNote({ ...editingNote, chapter: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Topic</label>
                <input
                  type="text"
                  value={editingNote.topic}
                  onChange={(e) => setEditingNote({ ...editingNote, topic: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingNote(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-lavender-600 px-4 py-2 text-sm font-bold text-white hover:bg-lavender-700"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Extracted Text & Topic Summary Drawer Modal */}
      {(viewingNote || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-lavender-100 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-lavender-600">
                  Your study notes
                </p>
                <h3 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  {viewingNote ? viewingNote.title : 'Loading note...'}
                </h3>
                {viewingNote && (
                  <p className="mt-1 text-xs text-slate-500">
                    {viewingNote.subject} • {viewingNote.topic} • {viewingNote.page_count} page(s)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingNote(null)}
                aria-label="Close note"
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:border-lavender-300 hover:bg-lavender-50 hover:text-lavender-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-7 overflow-y-auto bg-slate-50/70 p-4 sm:p-7">
              {loadingDetail ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-7 w-7 animate-spin text-lavender-600" />
                </div>
              ) : (
                <>
                  <section className="overflow-hidden rounded-2xl border border-lavender-200 bg-white shadow-soft">
                    <div className="flex items-center gap-3 border-b border-lavender-100 bg-gradient-to-r from-lavender-50 to-white px-5 py-4">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lavender-100 text-lavender-700">
                      <BookOpen className="h-4 w-4" />
                      </span>
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Quick overview</h4>
                        <p className="text-xs text-slate-500">The main ideas from this note</p>
                      </div>
                    </div>
                    <div className="space-y-4 p-5">
                      <p className="text-sm leading-7 text-slate-700 sm:text-base">
                        {viewingNote.summary || 'No summary is available for this note yet.'}
                      </p>
                      {viewingNote.formulas && viewingNote.formulas.length > 0 && (
                        <div className="space-y-2 border-t border-slate-100 pt-4">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Key formulas
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {viewingNote.formulas.map((f, idx) => (
                              <div key={idx} className="rounded-xl border border-lavender-100 bg-lavender-50/50 p-3">
                                <span className="block text-xs font-bold text-lavender-700">{f.name}</span>
                                <code className="mt-1 block break-words font-mono text-sm text-slate-800">
                                  {f.expression}
                                </code>
                                <span className="mt-2 block text-[11px] text-slate-400">
                                  Page {f.source_page || 1}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="space-y-3">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h4 className="text-base font-extrabold text-slate-900">Read the original text</h4>
                        <p className="mt-1 text-xs text-slate-500">
                          Content is grouped by page so it is easier to follow.
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
                        {viewingNote.pages?.length || 0} pages
                      </span>
                    </div>
                    {(viewingNote.pages || []).map((page) => (
                      <div
                        key={page.page_number}
                        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-lavender-200 sm:p-6"
                      >
                        <div className="mb-4 flex items-center gap-3">
                          <span className="flex h-9 min-w-9 items-center justify-center rounded-xl bg-lavender-100 px-2 text-xs font-extrabold text-lavender-700">
                            {page.page_number}
                          </span>
                          <div>
                            <p className="text-sm font-bold text-slate-800">Page {page.page_number}</p>
                            <p className="text-[11px] text-slate-400">Extracted lecture text</p>
                          </div>
                        </div>
                        <div className="space-y-3 text-sm leading-7 text-slate-700 sm:text-base">
                          {parseExtractedPageContent(page.content).map((block, index) => {
                            if (block.type === 'list') {
                              return (
                                <ul key={index} className="space-y-2 pl-1">
                                  {block.items.map((item, itemIndex) => (
                                    <li key={itemIndex} className="flex items-start gap-3">
                                      <span className="mt-[0.7rem] h-1.5 w-1.5 shrink-0 rounded-full bg-lavender-500" />
                                      <span className="min-w-0">{item}</span>
                                    </li>
                                  ))}
                                </ul>
                              );
                            }
                            if (block.type === 'heading') {
                              return (
                                <h5 key={index} className="pt-2 text-base font-extrabold leading-6 text-slate-900 sm:text-lg">
                                  {block.text}
                                </h5>
                              );
                            }
                            return (
                              <p key={index} className="max-w-3xl whitespace-pre-wrap">
                                {block.text}
                              </p>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
