import { useEffect, useState, type FormEvent } from 'react';
import { AtSign, Send, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  BOARD_COLUMNS,
  formatRelativeTime,
  PRIORITY_LABELS,
  VALID_PRIORITIES,
} from '../lib/boardLogic';
import { Avatar } from './Avatar';
import { PriorityBadge } from './PriorityBadge';
import type { Comment, Project, Task, TaskPriority, TaskStatus, User } from '../types';

interface TaskDetailDrawerProps {
  task: Task | null;
  project: Project | null;
  currentUser: User;
  comments: Comment[];
  loadingComments: boolean;
  onClose: () => void;
  onTaskUpdated: (task: Task) => void;
  onTaskMoved: (taskId: string, status: TaskStatus) => void;
  onTaskDeleted: (taskId: string) => void;
  onCommentAdded: (comment: Comment, nextCount: number) => void;
}

export function TaskDetailDrawer({
  task,
  project,
  currentUser,
  comments,
  loadingComments,
  onClose,
  onTaskUpdated,
  onTaskMoved,
  onTaskDeleted,
  onCommentAdded,
}: TaskDetailDrawerProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setDetailError(null);
      setConfirmDelete(false);
      setCommentError(null);
    }
  }, [task?.id, task?.title, task?.description]);

  if (!task || !project) return null;

  const isDirty = title.trim() !== task.title || description.trim() !== task.description;

  const handleSaveText = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 2) {
      setDetailError('Task title must be at least 2 characters.');
      return;
    }
    setDetailError(null);
    setSavingDetails(true);
    try {
      const res = await api.updateTask(task.id, {
        title: title.trim(),
        description: description.trim(),
      });
      onTaskUpdated(res.task);
    } catch (err: any) {
      setDetailError(err?.message || 'Failed to save task changes.');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleFieldChange = async (
    patch: Partial<{
      priority: TaskPriority;
      assigneeId: string | null;
      dueDate: string | null;
    }>,
  ) => {
    setDetailError(null);
    try {
      const res = await api.updateTask(task.id, patch);
      onTaskUpdated(res.task);
    } catch (err: any) {
      setDetailError(err?.message || 'Failed to update task field.');
    }
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed) return;
    setCommentError(null);
    setPostingComment(true);
    try {
      const res = await api.createComment(task.id, trimmed);
      setCommentBody('');
      onCommentAdded(res.comment, res.taskCommentCount);
    } catch (err: any) {
      setCommentError(err?.message || 'Unable to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.deleteTask(task.id);
      onTaskDeleted(task.id);
    } catch (err: any) {
      setDetailError(err?.message || 'Failed to delete task.');
      setDeleting(false);
    }
  };

  const insertMention = (firstName: string) => {
    setCommentBody((prev) => {
      const prefix = prev && !prev.endsWith(' ') ? `${prev} ` : prev;
      return `${prefix}@${firstName} `;
    });
  };

  const otherMembers = project.members.filter((m) => m.userId !== currentUser.id);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="fixed inset-0 bg-[var(--bg-overlay)]" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Task ${task.code} details`}
        className="relative z-50 w-full max-w-2xl bg-[var(--bg-surface)] h-full border-l border-[var(--border-subtle)] flex flex-col shadow-xl"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] min-w-0">
            <span className="font-mono font-semibold text-[var(--text-secondary)] shrink-0">
              {task.code}
            </span>
            <PriorityBadge priority={task.priority} />
            <span aria-hidden="true">·</span>
            <span className="truncate">{project.name}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete task ${task.code}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="px-2.5 py-1 rounded-md bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {deleting ? 'Deleting...' : 'Confirm delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close task details"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {detailError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {detailError}
            </div>
          )}

          {/* Title & Description Form */}
          <form onSubmit={handleSaveText} className="space-y-4">
            <div>
              <label
                htmlFor="detail-task-title"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                Task title
              </label>
              <input
                id="detail-task-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-display text-base font-semibold text-[var(--text-primary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="detail-task-desc"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                Description
              </label>
              <textarea
                id="detail-task-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add acceptance criteria, links, or context for your teammates..."
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm leading-relaxed text-[var(--text-secondary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {isDirty && (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTitle(task.title);
                    setDescription(task.description);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={savingDetails}
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-solid)] text-xs font-semibold text-white hover:bg-[var(--accent-solid-hover)] disabled:opacity-60"
                >
                  {savingDetails ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            )}
          </form>

          {/* Structured Metadata Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border-subtle)]">
            <div>
              <label
                htmlFor="detail-status"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Stage
              </label>
              <select
                id="detail-status"
                value={task.status}
                onChange={(e) => onTaskMoved(task.id, e.target.value as TaskStatus)}
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {BOARD_COLUMNS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="detail-assignee"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Assignee
              </label>
              <select
                id="detail-assignee"
                value={task.assigneeId ?? ''}
                onChange={(e) =>
                  handleFieldChange({ assigneeId: e.target.value ? e.target.value : null })
                }
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Unassigned</option>
                {project.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} ({m.roleTitle})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="detail-priority"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Priority
                </label>
                <PriorityBadge priority={task.priority} />
              </div>
              <select
                id="detail-priority"
                value={task.priority}
                onChange={(e) => handleFieldChange({ priority: e.target.value as TaskPriority })}
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {VALID_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="detail-due"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Due date
              </label>
              <input
                id="detail-due"
                type="date"
                value={task.dueDate ?? ''}
                onChange={(e) =>
                  handleFieldChange({ dueDate: e.target.value ? e.target.value : null })
                }
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {/* Threaded Comments & Real-Time Discussion */}
          <section
            aria-label="Task discussion"
            className="pt-5 border-t border-[var(--border-subtle)]"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Discussion ({comments.length})
              </h3>
              <span className="text-xs text-[var(--text-muted)]">Live updates enabled</span>
            </div>

            {loadingComments ? (
              <div className="space-y-3">
                <div className="h-14 rounded-lg bg-[var(--bg-surface-subtle)] animate-pulse" />
                <div className="h-14 rounded-lg bg-[var(--bg-surface-subtle)] animate-pulse" />
              </div>
            ) : comments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 px-4 py-6 text-center">
                <p className="text-xs text-[var(--text-muted)]">
                  No comments yet. Ask a question or @mention a teammate below.
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {comments.map((comment) => (
                  <li key={comment.id} className="flex items-start gap-3">
                    <Avatar
                      name={comment.authorName}
                      avatarUrl={comment.authorAvatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-[var(--text-primary)] truncate">
                            {comment.authorName}
                          </span>
                          <span className="text-[var(--text-faint)]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[var(--text-muted)] truncate">
                            {comment.authorRoleTitle}
                          </span>
                        </div>
                        <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                          {formatRelativeTime(comment.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                        {comment.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Comment Composer */}
            <form onSubmit={handlePostComment} className="mt-5 space-y-2.5">
              {commentError && (
                <div role="alert" className="text-xs text-red-700 dark:text-red-400">
                  {commentError}
                </div>
              )}

              <div>
                <label htmlFor="new-comment-input" className="sr-only">
                  Write a comment
                </label>
                <textarea
                  id="new-comment-input"
                  rows={3}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Write a comment or update... Use @Name to notify a teammate"
                  className="block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {otherMembers.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <AtSign className="h-3 w-3" aria-hidden="true" />
                      <span>Mention:</span>
                    </span>
                    {otherMembers.map((m) => {
                      const first = m.name.split(' ')[0];
                      return (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => insertMention(first)}
                          className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-text)] px-1.5 py-0.5 rounded hover:bg-[var(--bg-accent-soft)] transition-colors"
                        >
                          @{first}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={postingComment || !commentBody.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent-solid)] text-xs font-semibold text-white hover:bg-[var(--accent-solid-hover)] transition-colors disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{postingComment ? 'Sending...' : 'Comment'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </aside>
    </div>
  );
}
