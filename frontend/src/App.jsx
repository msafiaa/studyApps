import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StudyProvider } from './context/StudyContext';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import NotesPage from './pages/NotesPage';
import McqPracticePage from './pages/McqPracticePage';
import FlashcardsPage from './pages/FlashcardsPage';
import ShortAnswerPage from './pages/ShortAnswerPage';
import CalculationsPage from './pages/CalculationsPage';
import RandomPracticePage from './pages/RandomPracticePage';
import MistakeBankPage from './pages/MistakeBankPage';
import ProgressPage from './pages/ProgressPage';
import SettingsPage from './pages/SettingsPage';
import ExamModePage from './pages/ExamModePage';

export default function App() {
  return (
    <StudyProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/mcq" element={<McqPracticePage />} />
            <Route path="/flashcards" element={<FlashcardsPage />} />
            <Route path="/short-answer" element={<ShortAnswerPage />} />
            <Route path="/calculations" element={<CalculationsPage />} />
            <Route path="/random-practice" element={<RandomPracticePage />} />
            <Route path="/mistakes" element={<MistakeBankPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/exam" element={<ExamModePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </StudyProvider>
  );
}
