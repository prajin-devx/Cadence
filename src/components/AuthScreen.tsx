import { useState, type FormEvent } from 'react';
import { CheckCircle2, Kanban, MessageSquare, Radio } from 'lucide-react';
import { api } from '../lib/api';
import type { ThemeMode } from '../lib/theme';
import { ThemeToggle } from './ThemeToggle';
import type { User } from '../types';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (user: User, token: string) => void;
}

export function AuthScreen({ theme, onToggleTheme, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ name, email, roleTitle, password });
      onAuthenticated(res.user, res.token);
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl flex justify-end mb-4">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} showLabel />
      </div>

      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left column: Clear product framing */}
        <div className="lg:col-span-6 flex flex-col justify-between bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-8">
          <div>
            <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-solid)] text-white">
                <Kanban className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight">Cadence</span>
            </div>

            <h1 className="mt-8 font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] [text-wrap:balance]">
              Coordinate group projects, tasks, and live team discussions in one board.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)] max-w-md">
              Built for fast-moving product and engineering teams. Create shared project boards,
              drag tasks across stages, assign owners, and collaborate in real time.
            </p>

            <ul className="mt-6 space-y-3 text-sm text-[var(--text-secondary)]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 text-[var(--accent-text)] mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Shared group project boards with drag-and-drop task ordering</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MessageSquare
                  className="h-4 w-4 text-[var(--accent-text)] mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Threaded task comments with @mentions and instant notifications</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Radio
                  className="h-4 w-4 text-[var(--accent-text)] mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Real-time WebSocket synchronization, activity feed, and team presence</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">Getting started</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              Create your account on the right to start a new workspace, or sign in with your team
              credentials to access existing projects.
            </p>
          </div>
        </div>

        {/* Right column: Email/Password Sign In & Registration */}
        <div className="lg:col-span-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-8 flex flex-col justify-center">
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-lg self-start">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login'
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register'
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Create account
            </button>
          </div>

          <h2 className="mt-6 font-display text-xl font-semibold text-[var(--text-primary)]">
            {mode === 'login' ? 'Sign in to your workspace' : 'Create your Cadence account'}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {mode === 'login'
              ? 'Enter your email and password to access your team boards.'
              : 'Set up your account to create group projects and invite teammates.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-sm font-medium text-[var(--text-secondary)]"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-role"
                    className="block text-sm font-medium text-[var(--text-secondary)]"
                  >
                    Role title
                  </label>
                  <input
                    id="auth-role"
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Product Engineer"
                    className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-[var(--text-secondary)]"
              >
                Work email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@company.com"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent-solid)] text-sm font-semibold text-white hover:bg-[var(--accent-solid-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-solid)] disabled:opacity-60"
            >
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
