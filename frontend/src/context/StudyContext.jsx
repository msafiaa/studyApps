import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const StudyContext = createContext(null);

export function StudyProvider({ children }) {
  const [notes, setNotes] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [selectedNoteIds, setSelectedNoteIds] = useState(() => {
    try {
      const saved = localStorage.getItem('studybuddy_selected_notes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [progress, setProgress] = useState(null);
  const [settingsInfo, setSettingsInfo] = useState(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const refreshNotes = useCallback(async () => {
    const res = await api.getNotes();
    const fetchedNotes = res.notes || [];
    setNotes(fetchedNotes);
    setSubjects(res.subjects || []);
    setTopics(res.topics || []);

    setSelectedNoteIds((prev) => {
      const validIds = new Set(fetchedNotes.map((n) => n.id));
      const filtered = prev.filter((id) => validIds.has(id));
      if (filtered.length === 0 && fetchedNotes.length > 0) {
        return [fetchedNotes[0].id];
      }
      return filtered;
    });
  }, []);

  const refreshProgress = useCallback(async () => {
    const res = await api.getProgress();
    setProgress(res);
  }, []);

  const refreshSettings = useCallback(async () => {
    const res = await api.getSettings();
    setSettingsInfo(res);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      await Promise.all([refreshNotes(), refreshProgress(), refreshSettings()]);
    } finally {
      setLoadingInitial(false);
    }
  }, [refreshNotes, refreshProgress, refreshSettings]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    try {
      localStorage.setItem('studybuddy_selected_notes', JSON.stringify(selectedNoteIds));
    } catch {
      // ignore storage quota errors
    }
  }, [selectedNoteIds]);

  const toggleNoteSelection = (noteId) => {
    setSelectedNoteIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  return (
    <StudyContext.Provider
      value={{
        notes,
        subjects,
        topics,
        selectedNoteIds,
        setSelectedNoteIds,
        toggleNoteSelection,
        progress,
        settingsInfo,
        loadingInitial,
        refreshNotes,
        refreshProgress,
        refreshSettings,
        refreshAll,
      }}
    >
      {children}
    </StudyContext.Provider>
  );
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used inside StudyProvider');
  return ctx;
}
