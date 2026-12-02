import { Bell, Menu, Plus, Users, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionState } from '../hooks/useWorkspaceSocket';
import type { ThemeMode } from '../lib/theme';
import type { Project } from '../types';
import { ThemeToggle } from './ThemeToggle';

interface TopBarProps {
  activeProject: Project | null;
  connectionState: ConnectionState;
  unreadCount: number;
  notificationsOpen: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMobileSidebar: () => void;
  onToggleNotifications: () => void;
  onOpenCreateTask: () => void;
  onOpenManageMembers: () => void;
}

export function TopBar({
  activeProject,
  connectionState,
  unreadCount,
  notificationsOpen,
  theme,
  onToggleTheme,
  onOpenMobileSidebar,
  onToggleNotifications,
  onOpenCreateTask,
  onOpenManageMembers,
}: TopBarProps) {
  return (
    <header className="h-14 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 sticky top-0 z-20">
      {/* Left: Mobile menu + Breadcrumb trail */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] shrink-0"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-[var(--text-muted)] hidden sm:inline whitespace-nowrap">
            Projects
          </span>
          <span className="text-[var(--text-faint)] hidden sm:inline" aria-hidden="true">
            /
          </span>
          {activeProject ? (
            <span className="flex items-center gap-2 min-w-0">
              <span className="font-display font-semibold text-[var(--text-primary)] truncate">
                {activeProject.name}
              </span>
              <span className="font-mono text-xs text-[var(--text-muted)] hidden md:inline whitespace-nowrap">
                {activeProject.key}
              </span>
            </span>
          ) : (
            <span className="font-display font-semibold text-[var(--text-primary)] whitespace-nowrap">
              Workspace
            </span>
          )}
        </nav>

        {/* Live WebSocket Sync State (real connection telemetry) */}
        <span
          title={
            connectionState === 'connected'
              ? 'Real-time WebSocket updates active'
              : connectionState === 'connecting'
                ? 'Connecting to live updates...'
                : 'Real-time connection paused; reconnecting...'
          }
          className="hidden md:inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] ml-2 whitespace-nowrap shrink-0"
        >
          {connectionState === 'connected' ? (
            <>
              <Wifi
                className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="text-[var(--text-secondary)]">Live sync</span>
            </>
          ) : (
            <>
              <WifiOff
                className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span className="text-amber-700 dark:text-amber-300">Reconnecting</span>
            </>
          )}
        </span>
      </div>

      {/* Right: Team button, Theme toggle, Notifications, Primary Action */}
      <div className="flex items-center gap-2.5 shrink-0">
        {activeProject && (
          <button
            type="button"
            onClick={onOpenManageMembers}
            aria-label="Manage project team"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="tabular-nums">{activeProject.members.length} members</span>
          </button>
        )}

        <ThemeToggle theme={theme} onToggle={onToggleTheme} />

        <button
          type="button"
          onClick={onToggleNotifications}
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
          aria-expanded={notificationsOpen}
          className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            notificationsOpen
              ? 'border-[var(--accent-border)] bg-[var(--bg-accent-soft)] text-[var(--accent-text-strong)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]'
          }`}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Notifications</span>
          {unreadCount > 0 && (
            <span
              data-testid="unread-notification-count"
              className="font-mono text-[11px] font-semibold text-[var(--accent-text)] tabular-nums"
            >
              {unreadCount}
            </span>
          )}
        </button>

        {activeProject && (
          <button
            type="button"
            onClick={onOpenCreateTask}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent-solid)] text-xs font-semibold text-white hover:bg-[var(--accent-solid-hover)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-solid)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New task</span>
          </button>
        )}
      </div>
    </header>
  );
}
