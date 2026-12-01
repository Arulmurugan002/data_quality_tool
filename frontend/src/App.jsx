/**
 * App.jsx
 * =======
 * Root application component.
 * Sets up MUI ThemeProvider, React Router, toast notifications,
 * and the main layout with sidebar navigation + content area.
 *
 * Layout:
 *   ┌──────────────────────────────────────────────┐
 *   │  AppBar (Siemens branding + title)           │
 *   ├────────┬─────────────────────────────────────┤
 *   │        │                                     │
 *   │  Side  │        Content Area                 │
 *   │  bar   │        (React Router Outlet)        │
 *   │        │                                     │
 *   │        │                                     │
 *   └────────┴─────────────────────────────────────┘
 */

import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { Toaster } from 'react-hot-toast';

import theme from './theme';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import AssessPage from './pages/AssessPage';
import ResultsPage from './pages/ResultsPage';
import HistoryPage from './pages/HistoryPage';
import ConfigPage from './pages/ConfigPage';
// ── Ticket Compliance page ────────────────────────────────────────────
import TicketCompliancePage from './pages/TicketCompliancePage';
// ───────────────────────────────────────────────────────────────────────────

/**
 * @brief Root application component.
 * @returns {JSX.Element} The complete application tree.
 * @details
 * Wraps the entire app in:
 * 1. ThemeProvider — Siemens branded MUI theme
 * 2. CssBaseline — Normalize CSS across browsers
 * 3. BrowserRouter — Client-side routing
 * 4. Toaster — Toast notification container
 */
function App() {
  return (
    <ThemeProvider theme={theme}>
      {/* Normalize CSS across browsers */}
      <CssBaseline />

      {/* Toast notification container */}
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            borderRadius: '10px',
            background: '#2D3436',
            color: '#FFFFFF',
            fontSize: '0.85rem',
            padding: '12px 16px',
          },
          success: {
            iconTheme: {
              primary: '#009999',
              secondary: '#FFFFFF',
            },
          },
          error: {
            duration: 6000,
            iconTheme: {
              primary: '#FF6B6B',
              secondary: '#FFFFFF',
            },
          },
        }}
      />

      {/* Router */}
      <BrowserRouter>
        <Routes>
          {/* Layout wrapper — all pages share sidebar + appbar */}
          <Route path="/" element={<Layout />}>
            {/* Default redirect to dashboard */}
            <Route index element={<Navigate to="/dashboard" replace />} />

            {/* Main pages */}
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="assess" element={<AssessPage />} />
            <Route path="results/:assessmentId" element={<ResultsPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="config" element={<ConfigPage />} />

            {/* ── Ticket Compliance route ──────────────────────────── */}
            <Route path="compliance" element={<TicketCompliancePage />} />
            {/* ──────────────────────────────────────────────────────────── */}

            {/* Catch-all — redirect unknown routes to dashboard */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;