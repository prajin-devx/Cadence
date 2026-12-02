import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  FolderKanban,
  FolderPlus,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  PlusCircle,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { filterActivities, formatRelativeTime } from '../lib/boardLogic';
import { Avatar } from './Avatar';
import type { ActivityFilter, ActivityType, Project, ProjectActivity, User } from '../types';

interface SidebarProps {
  currentUser: User;
  projects: Project[];
  activeProjectId: string | null;
  onlineUserIds: string[];
  activities: ProjectActivity[];
  loadingActivities: boolean;
  activitiesError: string | null;
  existingTaskIds: Set<string>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectProject: (projectId: string) => void;
  onSelectTaskById: (taskId: string) => void;
  onOpenCreateProject: () => void;
  onOpenManageMembers: () => void;
  onSignOut: () => void;
}

const ACTIVITY_FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'moves', label: 'Moves' },
  { id: 'comments', label: 'Comments' },
  { id: 'created', label: 'Created' },
];

function ActivityKindIcon({ type }: { type: ActivityType }) {
  switch (type) {
    case 'task_moved':
      return <ArrowRightLeft className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />;
    case 'comment_added':
      return <MessageSquare className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />;
    case 'task_created':
      return <PlusCircle className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />;
    case 'task_deleted':
      return <Trash2 className="h-3 w-3 text-red-600 dark:text-red-400" aria-hidden="true" />;
    case 'member_added':
      return <UserPlus className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />;
    case 'project_created':
      return <FolderPlus className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />;
    default:
      return <Pencil className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />;
  }
}

export function Sidebar({
  currentUser,
  projects,
  activeProjectId,
  onlineUserIds,
  activities,
  loadingActivities,
  activitiesError,
  existingTaskIds,
  mobileOpen,
  onCloseMobile,
  onSelectProject,
  onSelectTaskById,
  onOpenCreateProject,
  onOpenManageMembers,
  onSignOut,
}: SidebarProps) {
  const [activeTab, setActiveTab] = useState<'projects' | 'activity'>('projects');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const filteredActivities = useMemo(
    () => filterActivities(activities, activityFilter),
    [activities, activityFilter]
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-surface)] border-r border-[var(--border-subtle)]">
      {/* Brand Wordmark */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-solid)] text-white shrink-0">
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
            Cadence
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation sidebar"
          className="lg:hidden p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Sidebar Tab Switcher: Projects | Activity */}
      <div className="px-3 pt-3 pb-2 border-b border-[var(--border-divider)] shrink-0">
        <div
          role="tablist"
          aria-label="Sidebar sections"
          className="grid grid-cols-2 gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'projects'}
            onClick={() => setActiveTab('projects')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'projects'
                ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Projects
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'activity'}
            onClick={() => setActiveTab('activity')}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'activity'
                ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Activity</span>
          </button>
        </div>
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {activeTab === 'projects' ? (
          <div className="space-y-6">
            {/* Group Projects */}
            <section aria-label="Group projects">
              <div className="flex items-center justify-between px-2 mb-2">
                <h2 className="text-xs font-semibold text-[var(--text-muted)]">Group projects</h2>
                <button
                  type="button"
                  onClick={onOpenCreateProject}
                  aria-label="Create new project"
                  title="Create new project"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-[var(--accent-text)] hover:bg-[var(--bg-accent-soft)] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New</span>
                </button>
              </div>

              {projects.length === 0 ? (
                <div className="px-2 py-3 text-xs text-[var(--text-muted)]">
                  No projects yet. Create your first group project to start collaborating.
                </div>
              ) : (
                <ul className="space-y-1">
                  {projects.map((project) => {
                    const isActive = project.id === activeProjectId;
                    return (
                      <li key={project.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(project.id);
                            onCloseMobile();
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition-colors ${
                            isActive
                              ? 'bg-[var(--bg-accent-soft)] text-[var(--accent-text-strong)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] font-medium'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-mono text-[11px] shrink-0 ${
                                isActive ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {project.key}
                            </span>
                            <span className="truncate">{project.name}</span>
                          </span>
                          <span
                            className={`font-mono text-xs tabular-nums shrink-0 ${
                              isActive ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {project.doneCount}/{project.taskCount}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Active Project Members */}
            {activeProject && (
              <section
                aria-label="Project team members"
                className="pt-4 border-t border-[var(--border-subtle)]"
              >
                <div className="flex items-center justify-between px-2 mb-2.5">
                  <h2 className="text-xs font-semibold text-[var(--text-muted)]">
                    Team ({activeProject.members.length})
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenManageMembers}
                    aria-label="Manage project members"
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-text)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Invite</span>
                  </button>
                </div>

                <ul className="space-y-1.5">
                  {activeProject.members.map((member) => {
                    const isOnline =
                      member.userId === currentUser.id || onlineUserIds.includes(member.userId);
                    return (
                      <li
                        key={member.userId}
                        className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg"
                      >
                        <Avatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          size="sm"
                          isOnline={isOnline}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {member.name}
                            {member.userId === currentUser.id ? ' (You)' : ''}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {member.roleTitle}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        ) : (
          <section aria-label="Project activity feed" className="space-y-3">
            {!activeProject ? (
              <p className="px-2 py-4 text-xs text-[var(--text-muted)]">
                Select or create a project to view its activity timeline.
              </p>
            ) : (
              <>
                <div className="px-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                      {activeProject.name}
                    </h2>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                      {activeProject.key}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Live log of task moves, comments, and new items
                  </p>
                </div>

                {/* Activity Category Filter */}
                <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-lg">
                  {ACTIVITY_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActivityFilter(f.id)}
                      className={`flex-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                        activityFilter === f.id
                          ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {activitiesError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                  >
                    {activitiesError}
                  </div>
                ) : loadingActivities ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="h-14 rounded-lg bg-[var(--bg-surface-subtle)] animate-pulse" />
                    <div className="h-14 rounded-lg bg-[var(--bg-surface-subtle)] animate-pulse" />
                    <div className="h-14 rounded-lg bg-[var(--bg-surface-subtle)] animate-pulse" />
                  </div>
                ) : filteredActivities.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border-subtle)] px-3 py-6 text-center">
                    <p className="text-xs text-[var(--text-muted)]">
                      {activityFilter === 'all'
                        ? 'No project activity yet. Create or move a task to record events.'
                        : 'No activity matches this filter.'}
                    </p>
                  </div>
                ) : (
                  <ul
                    data-testid="project-activity-list"
                    className="divide-y divide-[var(--border-divider)]"
                  >
                    {filteredActivities.map((item) => {
                      const canOpenTask = Boolean(item.taskId && existingTaskIds.has(item.taskId));
                      const content = (
                        <div className="flex items-start gap-2.5">
                          <Avatar
                            name={item.actorName}
                            avatarUrl={item.actorAvatarUrl}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs leading-snug text-[var(--text-secondary)]">
                              <span className="font-semibold text-[var(--text-primary)]">
                                {item.actorName}
                              </span>{' '}
                              <span>{item.summary}</span>
                            </p>

                            {item.detail && (
                              <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)] line-clamp-2">
                                {item.type === 'comment_added' ? `"${item.detail}"` : item.detail}
                              </p>
                            )}

                            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                              <ActivityKindIcon type={item.type} />
                              <span className="tabular-nums">
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );

                      return (
                        <li key={item.id} className="py-2.5 first:pt-1">
                          {canOpenTask ? (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectTaskById(item.taskId!);
                                onCloseMobile();
                              }}
                              className="w-full text-left rounded-lg p-1.5 -m-1.5 hover:bg-[var(--bg-surface-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-solid)]"
                            >
                              {content}
                            </button>
                          ) : (
                            <div className="p-1.5 -m-1.5">{content}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {/* Signed-in User Footer */}
      <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={currentUser.name} avatarUrl={currentUser.avatarUrl} size="sm" isOnline />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {currentUser.name}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {currentUser.roleTitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[280px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[var(--bg-overlay)]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[290px] max-w-[85vw] h-full z-50">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
