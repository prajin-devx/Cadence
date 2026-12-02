import type {
  Comment,
  Notification,
  Project,
  ProjectActivity,
  Task,
  TaskPriority,
  TaskStatus,
  User,
} from '../types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'CadenceSPA',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSession: () =>
    request<{ authenticated: boolean; user: User | null; token: string | null }>(
      '/api/auth/session',
    ),

  getMe: () => request<{ user: User; token: string }>('/api/auth/me'),

  login: (email: string, password: string) =>
    request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: { name: string; email: string; roleTitle: string; password: string }) =>
    request<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  listUsers: () => request<{ users: User[] }>('/api/users'),

  listProjects: () => request<{ projects: Project[] }>('/api/projects'),

  createProject: (payload: {
    name: string;
    key?: string;
    description: string;
    memberIds: string[];
  }) =>
    request<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addProjectMember: (projectId: string, userId: string) =>
    request<{ project: Project }>(`/api/projects/${encodeURIComponent(projectId)}/members`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  removeProjectMember: (projectId: string, memberId: string) =>
    request<{ project: Project }>(
      `/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'DELETE' },
    ),

  listTasks: (projectId: string) =>
    request<{ tasks: Task[] }>(`/api/projects/${encodeURIComponent(projectId)}/tasks`),

  listProjectActivity: (projectId: string) =>
    request<{ activities: ProjectActivity[] }>(
      `/api/projects/${encodeURIComponent(projectId)}/activity`,
    ),

  createTask: (
    projectId: string,
    payload: {
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      assigneeId: string | null;
      dueDate: string | null;
    },
  ) =>
    request<{ task: Task }>(`/api/projects/${encodeURIComponent(projectId)}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (
    taskId: string,
    payload: Partial<{
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      assigneeId: string | null;
      dueDate: string | null;
    }>,
  ) =>
    request<{ task: Task }>(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  moveTask: (taskId: string, targetStatus: TaskStatus, targetIndex?: number) =>
    request<{ task: Task; tasks: Task[] }>(`/api/tasks/${encodeURIComponent(taskId)}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ targetStatus, targetIndex }),
    }),

  deleteTask: (taskId: string) =>
    request<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    }),

  listComments: (taskId: string) =>
    request<{ comments: Comment[] }>(`/api/tasks/${encodeURIComponent(taskId)}/comments`),

  createComment: (taskId: string, body: string) =>
    request<{ comment: Comment; taskCommentCount: number }>(
      `/api/tasks/${encodeURIComponent(taskId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      },
    ),

  listNotifications: () => request<{ notifications: Notification[] }>('/api/notifications'),

  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),

  markAllNotificationsRead: () =>
    request<{ ok: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    }),
};
