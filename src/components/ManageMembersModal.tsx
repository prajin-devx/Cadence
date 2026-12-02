import { useState } from 'react';
import { UserMinus, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api';
import { Avatar } from './Avatar';
import type { Project, User } from '../types';

interface ManageMembersModalProps {
  open: boolean;
  project: Project | null;
  currentUser: User;
  allUsers: User[];
  onClose: () => void;
  onProjectUpdated: (project: Project) => void;
}

export function ManageMembersModal({
  open,
  project,
  currentUser,
  allUsers,
  onClose,
  onProjectUpdated,
}: ManageMembersModalProps) {
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open || !project) return null;

  const memberIds = new Set(project.members.map((m) => m.userId));
  const availableUsers = allUsers.filter((u) => !memberIds.has(u.id));
  const isOwner = project.ownerId === currentUser.id;

  const handleAdd = async (userId: string) => {
    setError(null);
    setBusyUserId(userId);
    try {
      const res = await api.addProjectMember(project.id, userId);
      onProjectUpdated(res.project);
    } catch (err: any) {
      setError(err?.message || 'Unable to add team member.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRemove = async (userId: string) => {
    setError(null);
    setBusyUserId(userId);
    try {
      const res = await api.removeProjectMember(project.id, userId);
      onProjectUpdated(res.project);
    } catch (err: any) {
      setError(err?.message || 'Unable to remove team member.');
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[var(--bg-overlay)]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Manage members for ${project.name}`}
        className="relative z-10 w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Project team
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">{project.name}</p>
          </div>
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

        <div className="mt-4 space-y-5 max-h-[65vh] overflow-y-auto">
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Current members ({project.members.length})
            </h3>
            <ul className="divide-y divide-[var(--border-divider)] rounded-lg border border-[var(--border-subtle)]">
              {project.members.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={member.name} avatarUrl={member.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {member.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {member.roleTitle} · {member.role === 'owner' ? 'Owner' : 'Member'}
                      </div>
                    </div>
                  </div>
                  {(isOwner || member.userId === currentUser.id) && member.role !== 'owner' && (
                    <button
                      type="button"
                      disabled={busyUserId === member.userId}
                      onClick={() => handleRemove(member.userId)}
                      aria-label={`Remove ${member.name} from project`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors disabled:opacity-50"
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Add teammates from workspace
            </h3>
            {availableUsers.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] rounded-lg border border-dashed border-[var(--border-subtle)] p-3">
                All registered workspace users are already members of this project.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-divider)] rounded-lg border border-[var(--border-subtle)]">
                {availableUsers.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {user.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {user.roleTitle}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyUserId === user.id}
                      onClick={() => handleAdd(user.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--bg-accent-soft)] text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 transition-colors disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{busyUserId === user.id ? 'Adding...' : 'Add'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
