import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, RefreshCw, Save, ShieldCheck, Trash2, Wifi } from 'lucide-react';
import { api } from '../api/client';
import { useStudy } from '../context/StudyContext';

export default function SettingsPage() {
  const { settingsInfo, refreshSettings, refreshProgress } = useStudy();

  const [groqModel, setGroqModel] = useState('openai/gpt-oss-120b');
  const [availableModels, setAvailableModels] = useState([]);
  const [tolerance, setTolerance] = useState(0.05);
  const [questionCount, setQuestionCount] = useState(10);
  const [examMinutes, setExamMinutes] = useState(20);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (settingsInfo?.settings) {
      setGroqModel(settingsInfo.settings.groq_model);
      setTolerance(settingsInfo.settings.default_tolerance);
      setQuestionCount(settingsInfo.settings.default_question_count);
      setExamMinutes(settingsInfo.settings.default_exam_minutes);
    }
    if (settingsInfo?.supported_models) {
      setAvailableModels((prev) => (prev.length > 0 ? prev : settingsInfo.supported_models));
    }
  }, [settingsInfo]);

  const handleRefreshModels = async () => {
    setLoadingModels(true);
    setError('');
    try {
      const res = await api.getLiveModels();
      if (res.models && res.models.length > 0) {
        setAvailableModels(res.models);
        setMessage(`Loaded ${res.models.length} active models from Groq API.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await api.updateSettings({
        groq_model: groqModel,
        default_tolerance: Number(tolerance),
        default_question_count: Number(questionCount),
        default_exam_minutes: Number(examMinutes),
      });
      await refreshSettings();
      setMessage('Study preferences saved!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTestGroq = async () => {
    setTesting(true);
    setTestResult(null);
    setError('');
    try {
      const res = await api.testGroq();
      setTestResult({ ok: true, text: `Connected to Groq (${res.model})` });
    } catch (err) {
      setTestResult({ ok: false, text: err.message });
    } finally {
      setTesting(false);
    }
  };

  const handleResetProgress = async () => {
    if (
      !window.confirm(
        'Reset all practice history, mistake bank items, and flashcard mastery statuses? Your uploaded notes will be kept.'
      )
    )
      return;
    try {
      const res = await api.resetProgress();
      await refreshProgress();
      setMessage(res.message);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          Configure Groq AI model preferences, calculation tolerances, and default exam settings.
        </p>
      </div>

      {/* Security & Groq Status Card */}
      <div className="rounded-3xl border border-lavender-200 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender-100 text-lavender-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Groq API Security Status</h2>
              <p className="text-xs text-slate-500">
                {settingsInfo?.is_vercel ? (
                  <>
                    Hosted on Vercel: set <code className="rounded bg-lavender-50 px-1 py-0.5">GROQ_API_KEY</code> in{' '}
                    <strong>Vercel Project Settings → Environment Variables</strong>.
                  </>
                ) : settingsInfo?.is_render ? (
                  <>
                    Hosted on Render: set <code className="rounded bg-lavender-50 px-1 py-0.5">GROQ_API_KEY</code> in{' '}
                    <strong>Render Dashboard → Environment</strong>.
                  </>
                ) : (
                  <>
                    API keys are stored strictly on the backend in{' '}
                    <code className="rounded bg-lavender-50 px-1 py-0.5">backend/.env</code> and never exposed to the browser.
                  </>
                )}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              settingsInfo?.groq_configured
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {settingsInfo?.groq_configured ? 'GROQ_API_KEY Detected' : 'GROQ_API_KEY Missing'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleTestGroq}
            disabled={testing}
            className="inline-flex items-center gap-2 rounded-xl border border-lavender-200 bg-lavender-50 px-4 py-2 text-xs font-bold text-lavender-700 hover:bg-lavender-100 disabled:opacity-50"
          >
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wifi className="h-4 w-4" />}
            Test Groq Connection
          </button>

          {testResult && (
            <span
              className={`text-xs font-semibold ${
                testResult.ok ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {testResult.text}
            </span>
          )}
        </div>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-3xl border border-lavender-200 bg-white p-6 shadow-soft"
      >
        <h2 className="text-base font-bold text-slate-900">Study & AI Preferences</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-600">Groq Model</label>
              <button
                type="button"
                onClick={handleRefreshModels}
                disabled={loadingModels}
                className="inline-flex items-center gap-1 text-xs font-semibold text-lavender-700 hover:underline disabled:opacity-50"
              >
                {loadingModels ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                Fetch Live Groq Models
              </button>
            </div>
            <select
              value={availableModels.some((m) => m.id === groqModel) ? groqModel : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') setGroqModel(e.target.value);
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium"
            >
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id})
                </option>
              ))}
              <option value="__custom__">Custom Model ID...</option>
            </select>
            <input
              type="text"
              value={groqModel}
              onChange={(e) => setGroqModel(e.target.value)}
              placeholder="Or enter any active Groq model ID (e.g. openai/gpt-oss-120b)"
              className="mt-2 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono text-slate-700 focus:border-lavender-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">
              Default Calculation Tolerance
            </label>
            <select
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium"
            >
              <option value={0.01}>±1% (0.01)</option>
              <option value={0.05}>±5% (0.05)</option>
              <option value={0.1}>±10% (0.10)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">
              Default MCQ Session Count
            </label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium"
            >
              {[10, 20, 30, 50, 100].map((c) => (
                <option key={c} value={c}>
                  {c} Questions
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">
              Default Exam Timer (Minutes)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={examMinutes}
              onChange={(e) => setExamMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium"
            />
          </div>
        </div>

        {message && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleResetProgress}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
            Reset Practice Stats
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-lavender-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-lavender-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
