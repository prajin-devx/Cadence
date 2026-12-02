import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import { formatProjectKey } from '../lib/boardLogic';
import { Avatar } from './Avatar';
import type { Project, User } from '../types';

interface CreateProjectModalProps {
  open: boolean;
  currentUser: User;
  allUsers: User[];
  onClose: () => void;
  onCreated: (project: Project) => void;
}

export function CreateProjectModal({
  open,
  currentUser,
  allUsers,
  onClose,
  onCreated,
}: CreateProjectModalProps) {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyEdited, setKeyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setKey('');
      setKeyEdited(false);
      setDescription('');
      setSelectedIds([]);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const teammates = allUsers.filter((u) => u.id !== currentUser.id);

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.createProject({
        name,
        key: key || undefined,
        description,
        memberIds: selectedIds,
      });
      onCreated(res.project);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to create project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[var(--bg-overlay)]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create new group project"
        className="relative z-10 w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Create group project
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="proj-name"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Project name
              </label>
              <input
                id="proj-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  const v = e.target.value;
                  setName(v);
                  if (!keyEdited) {
                    setKey(formatProjectKey(v));
                  }
                }}
                placeholder="Mobile Onboarding"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="proj-key"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Key
              </label>
              <input
                id="proj-key"
                type="text"
                maxLength={6}
                value={key}
                onChange={(e) => {
                  setKeyEdited(true);
                  setKey(e.target.value.toUpperCase());
                }}
                placeholder="MOB"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm uppercase text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="proj-desc"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this group working to ship?"
              className="mt-1.5 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
              Invite teammates
            </span>
            <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-divider)]">
              {teammates.length === 0 ? (
                <p className="p-3 text-xs text-[var(--text-muted)]">
                  No other workspace users found yet.
                </p>
              ) : (
                teammates.map((user) => {
                  const checked = selectedIds.includes(user.id);
                  return (
                    <label
                      key={user.id}
                      className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMember(user.id)}
                        className="h-4 w-4 rounded border-[var(--border-strong)] accent-indigo-600 focus:ring-indigo-500"
                      />
                      <Avatar name={user.name} avatarUrl={user.avatarUrl} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {user.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {user.roleTitle}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-xs font-semibold text-white hover:bg-[var(--accent-solid-hover)] disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
