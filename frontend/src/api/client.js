const BASE_URL = '/api';

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? options.headers || {}
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Notes
  getNotes: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.subject) qs.set('subject', params.subject);
    if (params.topic) qs.set('topic', params.topic);
    if (params.search) qs.set('search', params.search);
    const q = qs.toString();
    return request(`/notes${q ? `?${q}` : ''}`);
  },
  getNote: (id) => request(`/notes/${id}`),
  uploadNote: (formData) => request('/notes/upload', { method: 'POST', body: formData }),
  pasteNote: (payload) =>
    request('/notes/paste', { method: 'POST', body: JSON.stringify(payload) }),
  updateNote: (id, payload) =>
    request(`/notes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  summarizeNote: (id) => request(`/notes/${id}/summarize`, { method: 'POST' }),
  deleteNote: (id) => request(`/notes/${id}`, { method: 'DELETE' }),

  // MCQ Practice
  generateMcqs: (payload) =>
    request('/practice/mcq/generate', { method: 'POST', body: JSON.stringify(payload) }),
  submitMcqAnswer: (payload) =>
    request('/practice/mcq/answer', { method: 'POST', body: JSON.stringify(payload) }),
  explainSimpler: (questionId) =>
    request('/practice/explain-simpler', {
      method: 'POST',
      body: JSON.stringify({ question_id: questionId }),
    }),

  // Short Answer
  generateShortAnswers: (payload) =>
    request('/practice/short-answer/generate', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateShortAnswer: (payload) =>
    request('/practice/short-answer/evaluate', { method: 'POST', body: JSON.stringify(payload) }),

  // Calculations
  generateCalculations: (payload) =>
    request('/practice/calculations/generate', { method: 'POST', body: JSON.stringify(payload) }),
  checkCalculation: (payload) =>
    request('/practice/calculations/check', { method: 'POST', body: JSON.stringify(payload) }),

  // Random Practice
  generateRandomPractice: (payload) =>
    request('/practice/random/generate', { method: 'POST', body: JSON.stringify(payload) }),
  completeSession: (sessionId, durationSeconds = 0) =>
    request(`/practice/session/${sessionId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ duration_seconds: durationSeconds }),
    }),

  // Flashcards
  getFlashcards: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.noteId) qs.set('note_id', params.noteId);
    if (params.topic) qs.set('topic', params.topic);
    if (params.status) qs.set('status', params.status);
    if (params.shuffle) qs.set('shuffle', 'true');
    const q = qs.toString();
    return request(`/flashcards${q ? `?${q}` : ''}`);
  },
  generateFlashcards: (payload) =>
    request('/flashcards/generate', { method: 'POST', body: JSON.stringify(payload) }),
  updateFlashcardStatus: (id, status) =>
    request(`/flashcards/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteFlashcard: (id) => request(`/flashcards/${id}`, { method: 'DELETE' }),

  // Mistake Bank
  getMistakes: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.topic) qs.set('topic', params.topic);
    if (params.includeResolved) qs.set('include_resolved', 'true');
    const q = qs.toString();
    return request(`/mistakes${q ? `?${q}` : ''}`);
  },
  startMistakePractice: (payload = {}) =>
    request('/mistakes/practice', { method: 'POST', body: JSON.stringify(payload) }),
  toggleResolveMistake: (id, resolved = true) =>
    request(`/mistakes/${id}/resolve`, { method: 'PATCH', body: JSON.stringify({ resolved }) }),
  deleteMistake: (id) => request(`/mistakes/${id}`, { method: 'DELETE' }),

  // Exam Mode
  startExam: (payload) => request('/exam/start', { method: 'POST', body: JSON.stringify(payload) }),
  submitExam: (sessionId, payload) =>
    request(`/exam/${sessionId}/submit`, { method: 'POST', body: JSON.stringify(payload) }),

  // Progress & Settings
  getProgress: () => request('/progress'),
  getSettings: () => request('/settings'),
  getLiveModels: () => request('/settings/models'),
  updateSettings: (payload) =>
    request('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testGroq: () => request('/settings/test-groq', { method: 'POST' }),
  resetProgress: () => request('/settings/reset-progress', { method: 'POST' }),
};
