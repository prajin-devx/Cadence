import type {
  ActivityFilter,
  ProjectActivity,
  ProjectMember,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types';

export interface BoardColumnDef {
  id: TaskStatus;
  label: string;
  shortDesc: string;
}

export const BOARD_COLUMNS: BoardColumnDef[] = [
  { id: 'todo', label: 'To Do', shortDesc: 'Planned and ready to pick up' },
  { id: 'in_progress', label: 'In Progress', shortDesc: 'Actively being worked on' },
  { id: 'in_review', label: 'In Review', shortDesc: 'Pending peer or QA review' },
  { id: 'done', label: 'Done', shortDesc: 'Completed and verified' },
];

export const VALID_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'in_review', 'done'];
export const VALID_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export function normalizeTaskPriority(
  value: unknown,
  fallback: TaskPriority = 'medium',
): TaskPriority {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase() as TaskPriority;
    if (VALID_PRIORITIES.includes(normalized)) {
      return normalized;
    }
  }
  return fallback;
}

export interface TaskPositionPatch {
  id: string;
  status: TaskStatus;
  position: number;
}

export function reorderTasksInBoard(
  tasks: Task[],
  taskId: string,
  targetStatus: TaskStatus,
  targetIndex?: number,
): { nextTasks: Task[]; patches: TaskPositionPatch[] } {
  const movingTask = tasks.find((t) => t.id === taskId);
  if (!movingTask) {
    return { nextTasks: tasks, patches: [] };
  }

  const sourceStatus = movingTask.status;

  // Group tasks by status sorted by existing position
  const columns = new Map<TaskStatus, Task[]>();
  for (const status of VALID_STATUSES) {
    columns.set(
      status,
      tasks
        .filter((t) => t.status === status && t.id !== taskId)
        .sort((a, b) => a.position - b.position),
    );
  }

  const targetList = columns.get(targetStatus) ?? [];
  const clampedIndex =
    targetIndex === undefined || targetIndex < 0
      ? targetList.length
      : Math.min(targetIndex, targetList.length);

  const updatedMoving: Task = { ...movingTask, status: targetStatus };
  targetList.splice(clampedIndex, 0, updatedMoving);
  columns.set(targetStatus, targetList);

  const patches: TaskPositionPatch[] = [];
  const nextById = new Map<string, Task>();

  for (const status of VALID_STATUSES) {
    const list = columns.get(status) ?? [];
    list.forEach((task, idx) => {
      const updated = { ...task, status, position: idx };
      nextById.set(task.id, updated);
      const original = tasks.find((t) => t.id === task.id);
      if (
        !original ||
        original.status !== status ||
        original.position !== idx ||
        (task.id === taskId && (sourceStatus !== targetStatus || original.position !== idx))
      ) {
        patches.push({ id: task.id, status, position: idx });
      }
    });
  }

  const nextTasks = tasks
    .map((t) => nextById.get(t.id) ?? t)
    .sort((a, b) => a.position - b.position);

  return { nextTasks, patches };
}

export interface TaskFilterOptions {
  search?: string;
  assigneeId?: string;
  priority?: TaskPriority | 'all';
}

export function filterTasks(tasks: Task[], filters: TaskFilterOptions): Task[] {
  const query = (filters.search ?? '').trim().toLowerCase();
  const assignee = filters.assigneeId ?? 'all';
  const priority = filters.priority ?? 'all';

  return tasks.filter((task) => {
    if (query) {
      const matchesText =
        task.title.toLowerCase().includes(query) ||
        task.code.toLowerCase().includes(query) ||
        task.description.toLowerCase().includes(query);
      if (!matchesText) return false;
    }

    if (assignee === 'unassigned') {
      if (task.assigneeId !== null) return false;
    } else if (assignee !== 'all') {
      if (task.assigneeId !== assignee) return false;
    }

    if (priority !== 'all' && task.priority !== priority) {
      return false;
    }

    return true;
  });
}

export function extractMentionUserIds(
  body: string,
  members: Pick<ProjectMember, 'userId' | 'name'>[],
  authorId: string,
): string[] {
  if (!body.includes('@')) return [];
  const lower = body.toLowerCase();
  const matched = new Set<string>();

  for (const member of members) {
    if (member.userId === authorId) continue;
    const fullName = member.name.trim().toLowerCase();
    const firstName = fullName.split(/\s+/)[0];
    if (!firstName) continue;

    // Match @Full Name or @FirstName with word boundary
    const escapedFull = fullName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedFirst = firstName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fullRegex = new RegExp(`@${escapedFull}(?=$|[\\s.,!?;:])`, 'i');
    const firstRegex = new RegExp(`@${escapedFirst}(?=$|[\\s.,!?;:])`, 'i');

    if (fullRegex.test(lower) || firstRegex.test(lower)) {
      matched.add(member.userId);
    }
  }

  return Array.from(matched);
}

export function formatProjectKey(name: string): string {
  const words = name
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return 'PROJ';
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  const acronym = words
    .slice(0, 4)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return acronym.length >= 2 ? acronym : words[0].slice(0, 4).toUpperCase();
}

export function validateProjectInput(name: string, key?: string): string | null {
  const trimmedName = name.trim();
  if (trimmedName.length < 2) {
    return 'Project name must be at least 2 characters.';
  }
  if (trimmedName.length > 60) {
    return 'Project name must be 60 characters or fewer.';
  }
  if (key !== undefined && key.trim().length > 0) {
    const cleanKey = key.trim().toUpperCase();
    if (!/^[A-Z0-9]{2,6}$/.test(cleanKey)) {
      return 'Project key must be 2 to 6 uppercase letters or numbers.';
    }
  }
  return null;
}

export function validateTaskInput(
  title: string,
  status?: string,
  priority?: string,
): string | null {
  const trimmed = title.trim();
  if (trimmed.length < 2) {
    return 'Task title must be at least 2 characters.';
  }
  if (trimmed.length > 140) {
    return 'Task title must be 140 characters or fewer.';
  }
  if (status !== undefined && !VALID_STATUSES.includes(status as TaskStatus)) {
    return 'Invalid task status.';
  }
  if (priority !== undefined && !VALID_PRIORITIES.includes(priority as TaskPriority)) {
    return 'Invalid task priority.';
  }
  return null;
}

export function formatRelativeTime(isoDate: string, nowMs = Date.now()): string {
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDueDate(
  isoDate: string | null,
): { label: string; isOverdue: boolean } | null {
  if (!isoDate) return null;
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return null;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const due = new Date(parsed);
  const label = due.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return {
    label,
    isOverdue: due.getTime() < todayStart.getTime(),
  };
}

export function filterActivities(
  activities: ProjectActivity[],
  filter: ActivityFilter,
): ProjectActivity[] {
  if (filter === 'all') return activities;
  if (filter === 'moves') {
    return activities.filter((a) => a.type === 'task_moved');
  }
  if (filter === 'comments') {
    return activities.filter((a) => a.type === 'comment_added');
  }
  return activities.filter((a) => a.type === 'task_created' || a.type === 'project_created');
}
