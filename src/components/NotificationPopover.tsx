import { BellOff, CheckCheck, X } from 'lucide-react';
import { formatRelativeTime } from '../lib/boardLogic';
import { Avatar } from './Avatar';
import type { Notification } from '../types';

interface NotificationPopoverProps {
  open: boolean;
  notifications: Notification[];
  onClose: () => void;
  onSelectNotification: (notification: Notification) => void;
  onMarkAllRead: () => void;
}

export function NotificationPopover({
  open,
  notifications,
  onClose,
  onSelectNotification,
  onMarkAllRead,
}: NotificationPopoverProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="Notifications"
        className="fixed right-4 top-16 z-40 w-[380px] max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Notifications
            </h2>
            {unreadCount > 0 && (
              <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
                {unreadCount} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[var(--accent-text)] hover:bg-[var(--bg-accent-soft)] transition-colors"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--border-divider)]">
          {notifications.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <BellOff className="h-6 w-6 text-[var(--text-faint)] mx-auto" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[var(--text-secondary)]">All caught up</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Task assignments, @mentions, and new comments will appear here in real time.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNotification(item)}
                className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors hover:bg-[var(--bg-surface-hover)] ${
                  !item.isRead ? 'bg-[var(--bg-accent-soft)]' : 'bg-[var(--bg-surface-elevated)]'
                }`}
              >
                <Avatar
                  name={item.actorName || 'Team'}
                  avatarUrl={item.actorAvatarUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                    {item.message}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    {item.projectName && <span className="truncate">{item.projectName}</span>}
                    {item.projectName && <span aria-hidden="true">·</span>}
                    <span className="tabular-nums shrink-0">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                    {!item.isRead && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[var(--accent-text)]">Unread</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </>
  );
}
