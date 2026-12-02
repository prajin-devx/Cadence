import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, FolderPlus, X } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CreateProjectModal } from './components/CreateProjectModal';
import { CreateTaskModal } from './components/CreateTaskModal';
import { KanbanBoard } from './components/KanbanBoard';
import { ManageMembersModal } from './components/ManageMembersModal';
import { NotificationPopover } from './components/NotificationPopover';
import { Sidebar } from './components/Sidebar';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TopBar } from './components/TopBar';
import { useWorkspaceSocket } from './hooks/useWorkspaceSocket';
import { api, setAuthToken } from './lib/api';
import { reorderTasksInBoard } from './lib/boardLogic';
import { applyTheme, getNextTheme, readInitialTheme, type ThemeMode } from './lib/theme';
import type {
  Comment,
  Notification,
  Project,
  ProjectActivity,
  Task,
  TaskStatus,
  User,
  WsServerEvent,
} from './types';

export default function App() {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [wsToken, setWsToken] = useState<string | null>(null);

  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [activities, setActivities] = useState<ProjectActivity[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<Notification | null>(null);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createTaskStatus, setCreateTaskStatus] = useState<TaskStatus | null>(null);
  const [manageMembersOpen, setManageMembersOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => getNextTheme(prev));
  }, []);

  const activeProjectIdRef = useRef<string | null>(null);
  const selectedTaskIdRef = useRef<string | null>(null);
  activeProjectIdRef.current = activeProjectId;
  selectedTaskIdRef.current = selectedTaskId;

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const existingTaskIds = useMemo(
    () => new Set(tasks.map((t) => t.id)),
    [tasks]
  );

  const loadWorkspaceData = useCallback(async (preferredProjectId?: string) => {
    const [projRes, usersRes, notifRes] = await Promise.all([
      api.listProjects(),
      api.listUsers(),
      api.listNotifications(),
    ]);

    setProjects(projRes.projects);
    setAllUsers(usersRes.users);
    setNotifications(notifRes.notifications);

    const nextProjId =
      preferredProjectId && projRes.projects.some((p) => p.id === preferredProjectId)
        ? preferredProjectId
        : activeProjectIdRef.current &&
            projRes.projects.some((p) => p.id === activeProjectIdRef.current)
          ? activeProjectIdRef.current
          : projRes.projects[0]?.id ?? null;

    setActiveProjectId(nextProjId);
  }, []);

  // Bootstrap existing cookie session
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const session = await api.getSession();
        if (!active) return;
        if (session.authenticated && session.user && session.token) {
          setAuthToken(session.token);
          setWsToken(session.token);
          setCurrentUser(session.user);
          await loadWorkspaceData();
        }
      } catch {
        // Fall back to AuthScreen
      } finally {
        if (active) setBootstrapping(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  // Fetch tasks and project activity whenever activeProjectId changes
  useEffect(() => {
    if (!currentUser || !activeProjectId) {
      setTasks([]);
      setActivities([]);
      return;
    }

    let active = true;
    setLoadingTasks(true);
    setLoadingActivities(true);
    setBannerError(null);
    setActivitiesError(null);

    api
      .listTasks(activeProjectId)
      .then((res) => {
        if (active) setTasks(res.tasks);
      })
      .catch((err: any) => {
        if (active) setBannerError(err?.message || 'Unable to load tasks for this project.');
      })
      .finally(() => {
        if (active) setLoadingTasks(false);
      });

    api
      .listProjectActivity(activeProjectId)
      .then((res) => {
        if (active) setActivities(res.activities);
      })
      .catch((err: any) => {
        if (active) setActivitiesError(err?.message || 'Unable to load project activity.');
      })
      .finally(() => {
        if (active) setLoadingActivities(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser, activeProjectId]);

  // Fetch comments whenever selectedTaskId changes
  useEffect(() => {
    if (!selectedTaskId) {
      setComments([]);
      return;
    }

    let active = true;
    setLoadingComments(true);
    api
      .listComments(selectedTaskId)
      .then((res) => {
        if (active) setComments(res.comments);
      })
      .catch(() => {
        if (active) setComments([]);
      })
      .finally(() => {
        if (active) setLoadingComments(false);
      });

    return () => {
      active = false;
    };
  }, [selectedTaskId]);

  // Auto-dismiss live notification toast
  useEffect(() => {
    if (!liveToast) return;
    const timer = window.setTimeout(() => setLiveToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [liveToast]);

  // Dismiss topmost overlay on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (createTaskStatus !== null) {
        setCreateTaskStatus(null);
      } else if (createProjectOpen) {
        setCreateProjectOpen(false);
      } else if (manageMembersOpen) {
        setManageMembersOpen(false);
      } else if (notificationsOpen) {
        setNotificationsOpen(false);
      } else if (selectedTaskId) {
        setSelectedTaskId(null);
      } else if (mobileSidebarOpen) {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    createTaskStatus,
    createProjectOpen,
    manageMembersOpen,
    notificationsOpen,
    selectedTaskId,
    mobileSidebarOpen,
  ]);

  const handleWsEvent = useCallback((event: WsServerEvent) => {
    switch (event.type) {
      case 'presence:update':
        if (event.projectId === activeProjectIdRef.current) {
          setOnlineUserIds(event.onlineUserIds);
        }
        break;

      case 'project:created':
        setProjects((prev) =>
          prev.some((p) => p.id === event.project.id) ? prev : [...prev, event.project]
        );
        break;

      case 'project:updated':
        setProjects((prev) =>
          prev.map((p) => (p.id === event.project.id ? event.project : p))
        );
        break;

      case 'project:removed':
        setProjects((prev) => {
          const remaining = prev.filter((p) => p.id !== event.projectId);
          if (activeProjectIdRef.current === event.projectId) {
            setActiveProjectId(remaining[0]?.id ?? null);
            setSelectedTaskId(null);
          }
          return remaining;
        });
        break;

      case 'task:created':
        if (event.task.projectId === activeProjectIdRef.current) {
          setTasks((prev) =>
            prev.some((t) => t.id === event.task.id) ? prev : [...prev, event.task]
          );
        }
        break;

      case 'task:updated':
        if (event.task.projectId === activeProjectIdRef.current) {
          setTasks((prev) =>
            prev.map((t) => (t.id === event.task.id ? event.task : t))
          );
        }
        break;

      case 'task:moved':
        if (event.projectId === activeProjectIdRef.current) {
          setTasks(event.tasks);
        }
        break;

      case 'task:deleted':
        if (event.projectId === activeProjectIdRef.current) {
          setTasks((prev) => prev.filter((t) => t.id !== event.taskId));
          if (selectedTaskIdRef.current === event.taskId) {
            setSelectedTaskId(null);
          }
        }
        break;

      case 'comment:created':
        if (event.comment.projectId === activeProjectIdRef.current) {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === event.comment.taskId
                ? { ...t, commentCount: event.taskCommentCount }
                : t
            )
          );
        }
        if (selectedTaskIdRef.current === event.comment.taskId) {
          setComments((prev) =>
            prev.some((c) => c.id === event.comment.id) ? prev : [...prev, event.comment]
          );
        }
        break;

      case 'activity:created':
        if (event.activity.projectId === activeProjectIdRef.current) {
          setActivities((prev) =>
            prev.some((a) => a.id === event.activity.id)
              ? prev
              : [event.activity, ...prev]
          );
        }
        break;

      case 'notification:created':
        setNotifications((prev) =>
          prev.some((n) => n.id === event.notification.id)
            ? prev
            : [event.notification, ...prev]
        );
        setLiveToast(event.notification);
        break;
    }
  }, []);

  const handleWsReconnect = useCallback(() => {
    loadWorkspaceData().catch(() => {});
    if (activeProjectIdRef.current) {
      api
        .listTasks(activeProjectIdRef.current)
        .then((res) => setTasks(res.tasks))
        .catch(() => {});
      api
        .listProjectActivity(activeProjectIdRef.current)
        .then((res) => setActivities(res.activities))
        .catch(() => {});
    }
    if (selectedTaskIdRef.current) {
      api
        .listComments(selectedTaskIdRef.current)
        .then((res) => setComments(res.comments))
        .catch(() => {});
    }
  }, [loadWorkspaceData]);

  const { connectionState } = useWorkspaceSocket({
    token: wsToken,
    activeProjectId,
    onEvent: handleWsEvent,
    onReconnect: handleWsReconnect,
  });

  const handleAuthenticated = async (user: User, token: string) => {
    setAuthToken(token);
    setWsToken(token);
    setCurrentUser(user);
    await loadWorkspaceData();
  };

  const handleSignOut = async () => {
    await api.logout().catch(() => {});
    setAuthToken(null);
    setWsToken(null);
    setCurrentUser(null);
    setProjects([]);
    setTasks([]);
    setActivities([]);
    setNotifications([]);
    setActiveProjectId(null);
    setSelectedTaskId(null);
  };

  const handleMoveTask = async (
    taskId: string,
    targetStatus: TaskStatus,
    targetIndex?: number
  ) => {
    const previousTasks = tasks;
    const { nextTasks } = reorderTasksInBoard(tasks, taskId, targetStatus, targetIndex);
    setTasks(nextTasks);

    try {
      const res = await api.moveTask(taskId, targetStatus, targetIndex);
      setTasks(res.tasks);
    } catch (err: any) {
      setTasks(previousTasks);
      setBannerError(err?.message || 'Unable to move task. Please try again.');
    }
  };

  const handleSelectNotification = async (notif: Notification) => {
    setNotificationsOpen(false);
    setLiveToast(null);
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      api.markNotificationRead(notif.id).catch(() => {});
    }
    if (notif.projectId && notif.projectId !== activeProjectId) {
      setActiveProjectId(notif.projectId);
    }
    if (notif.taskId) {
      setSelectedTaskId(notif.taskId);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    api.markAllNotificationsRead().catch(() => {});
  };

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="h-6 w-6 rounded-full border-2 border-[var(--accent-solid)] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-medium text-[var(--text-muted)]">Loading Cadence workspace...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      <Sidebar
        currentUser={currentUser}
        projects={projects}
        activeProjectId={activeProjectId}
        onlineUserIds={onlineUserIds}
        activities={activities}
        loadingActivities={loadingActivities}
        activitiesError={activitiesError}
        existingTaskIds={existingTaskIds}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectProject={(id) => {
          setActiveProjectId(id);
          setSelectedTaskId(null);
        }}
        onSelectTaskById={(taskId) => setSelectedTaskId(taskId)}
        onOpenCreateProject={() => setCreateProjectOpen(true)}
        onOpenManageMembers={() => setManageMembersOpen(true)}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopBar
          activeProject={activeProject}
          connectionState={connectionState}
          unreadCount={unreadCount}
          notificationsOpen={notificationsOpen}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onToggleNotifications={() => setNotificationsOpen((o) => !o)}
          onOpenCreateTask={() => setCreateTaskStatus('todo')}
          onOpenManageMembers={() => setManageMembersOpen(true)}
        />

        {bannerError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 mt-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              aria-label="Dismiss error"
              className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <main className="flex-1 flex flex-col min-h-0">
          {activeProject ? (
            <KanbanBoard
              project={activeProject}
              tasks={tasks}
              loading={loadingTasks}
              onSelectTask={(task) => setSelectedTaskId(task.id)}
              onMoveTask={handleMoveTask}
              onOpenCreateTask={(status) => setCreateTaskStatus(status)}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="max-w-md w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
                <FolderPlus className="h-8 w-8 text-[var(--accent-text)] mx-auto" aria-hidden="true" />
                <h1 className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
                  Create your first group project
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Set up a shared project board, invite teammates, and track tasks together in real
                  time.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateProjectOpen(true)}
                  className="mt-5 px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-xs font-semibold text-white hover:bg-[var(--accent-solid-hover)] transition-colors"
                >
                  Create group project
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Overlays & Modals */}
      <NotificationPopover
        open={notificationsOpen}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onSelectNotification={handleSelectNotification}
        onMarkAllRead={handleMarkAllRead}
      />

      <TaskDetailDrawer
        task={selectedTask}
        project={activeProject}
        currentUser={currentUser}
        comments={comments}
        loadingComments={loadingComments}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={(updated) => {
          setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        }}
        onTaskMoved={handleMoveTask}
        onTaskDeleted={(deletedId) => {
          setTasks((prev) => prev.filter((t) => t.id !== deletedId));
          setSelectedTaskId(null);
        }}
        onCommentAdded={(comment, nextCount) => {
          setComments((prev) =>
            prev.some((c) => c.id === comment.id) ? prev : [...prev, comment]
          );
          setTasks((prev) =>
            prev.map((t) =>
              t.id === comment.taskId ? { ...t, commentCount: nextCount } : t
            )
          );
        }}
      />

      <CreateProjectModal
        open={createProjectOpen}
        currentUser={currentUser}
        allUsers={allUsers}
        onClose={() => setCreateProjectOpen(false)}
        onCreated={(project) => {
          setProjects((prev) =>
            prev.some((p) => p.id === project.id) ? prev : [...prev, project]
          );
          setActiveProjectId(project.id);
          setSelectedTaskId(null);
        }}
      />

      <CreateTaskModal
        open={createTaskStatus !== null}
        project={activeProject}
        initialStatus={createTaskStatus ?? 'todo'}
        onClose={() => setCreateTaskStatus(null)}
        onCreated={(task) => {
          setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
        }}
      />

      <ManageMembersModal
        open={manageMembersOpen}
        project={activeProject}
        currentUser={currentUser}
        allUsers={allUsers}
        onClose={() => setManageMembersOpen(false)}
        onProjectUpdated={(updated) => {
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
      />

      {/* Live WebSocket Toast */}
      {liveToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 shadow-lg flex items-start gap-3"
        >
          <Bell className="h-4 w-4 text-[var(--accent-text)] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[var(--text-primary)] leading-snug">
              {liveToast.message}
            </p>
            {liveToast.taskId && (
              <button
                type="button"
                onClick={() => handleSelectNotification(liveToast)}
                className="mt-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
              >
                View task
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded text-[var(--text-faint)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
