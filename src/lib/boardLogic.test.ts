import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMentionUserIds,
  filterActivities,
  filterTasks,
  formatProjectKey,
  formatRelativeTime,
  normalizeTaskPriority,
  reorderTasksInBoard,
  validateProjectInput,
  validateTaskInput,
} from './boardLogic';
import type { ProjectActivity, Task } from '../types';

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 't1',
  projectId: 'p1',
  code: 'CORE-1',
  title: 'Default task',
  description: '',
  status: 'todo',
  priority: 'medium',
  position: 0,
  assigneeId: null,
  creatorId: 'u1',
  dueDate: null,
  commentCount: 0,
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
  ...overrides,
});

test('reorderTasksInBoard moves task across columns and normalizes positions', () => {
  const tasks: Task[] = [
    makeTask({ id: 't1', code: 'CORE-1', status: 'todo', position: 0 }),
    makeTask({ id: 't2', code: 'CORE-2', status: 'todo', position: 1 }),
    makeTask({ id: 't3', code: 'CORE-3', status: 'in_progress', position: 0 }),
  ];

  const { nextTasks, patches } = reorderTasksInBoard(tasks, 't1', 'in_progress', 0);

  const t1 = nextTasks.find((t) => t.id === 't1')!;
  const t2 = nextTasks.find((t) => t.id === 't2')!;
  const t3 = nextTasks.find((t) => t.id === 't3')!;

  assert.equal(t1.status, 'in_progress');
  assert.equal(t1.position, 0);
  assert.equal(t3.status, 'in_progress');
  assert.equal(t3.position, 1);
  assert.equal(t2.status, 'todo');
  assert.equal(t2.position, 0);
  assert.equal(patches.length, 3);
});

test('reorderTasksInBoard reorders within same column', () => {
  const tasks: Task[] = [
    makeTask({ id: 't1', status: 'todo', position: 0 }),
    makeTask({ id: 't2', status: 'todo', position: 1 }),
    makeTask({ id: 't3', status: 'todo', position: 2 }),
  ];

  const { nextTasks } = reorderTasksInBoard(tasks, 't3', 'todo', 0);
  assert.deepEqual(
    nextTasks.map((t) => ({ id: t.id, pos: t.position })),
    [
      { id: 't3', pos: 0 },
      { id: 't1', pos: 1 },
      { id: 't2', pos: 2 },
    ],
  );
});

test('filterTasks matches query, assignee, and priority accurately', () => {
  const tasks: Task[] = [
    makeTask({
      id: 't1',
      code: 'CORE-1',
      title: 'Audit auth cookies',
      assigneeId: 'u1',
      priority: 'urgent',
    }),
    makeTask({
      id: 't2',
      code: 'CORE-2',
      title: 'Polish board spacing',
      assigneeId: 'u2',
      priority: 'low',
    }),
    makeTask({
      id: 't3',
      code: 'CORE-3',
      title: 'Write WebSocket tests',
      assigneeId: null,
      priority: 'high',
    }),
  ];

  assert.equal(filterTasks(tasks, { search: 'CORE-2' }).length, 1);
  assert.equal(filterTasks(tasks, { assigneeId: 'unassigned' }).length, 1);
  assert.equal(filterTasks(tasks, { assigneeId: 'u1', priority: 'urgent' }).length, 1);
  assert.equal(filterTasks(tasks, { assigneeId: 'u1', priority: 'low' }).length, 0);
});

test('extractMentionUserIds matches first or full names and excludes author', () => {
  const members = [
    { userId: 'u1', name: 'Maya Lin' },
    { userId: 'u2', name: 'Devon Brooks' },
    { userId: 'u3', name: 'Priya Nair' },
  ];

  const ids = extractMentionUserIds(
    'Hey @Devon and @Maya, can @Priya Nair check the spacing?',
    members,
    'u1',
  );
  assert.deepEqual(ids.sort(), ['u2', 'u3']);
});

test('formatProjectKey and validation functions handle valid and invalid inputs', () => {
  assert.equal(formatProjectKey('Core Platform'), 'CP');
  assert.equal(formatProjectKey('Design System Refresh'), 'DSR');
  assert.equal(formatProjectKey('Marketing'), 'MARK');

  assert.equal(validateProjectInput('A'), 'Project name must be at least 2 characters.');
  assert.equal(validateProjectInput('Web Platform', 'web1'), null);
  assert.equal(
    validateProjectInput('Web Platform', 'bad key!'),
    'Project key must be 2 to 6 uppercase letters or numbers.',
  );

  assert.equal(validateTaskInput('X'), 'Task title must be at least 2 characters.');
  assert.equal(validateTaskInput('Fix WebSocket reconnect', 'in_progress', 'high'), null);
  assert.equal(validateTaskInput('Fix bug', 'invalid_col', 'high'), 'Invalid task status.');
});

test('formatRelativeTime outputs clean human intervals', () => {
  const base = Date.parse('2026-11-23T12:00:00.000Z');
  assert.equal(formatRelativeTime('2026-11-23T11:59:45.000Z', base), 'Just now');
  assert.equal(formatRelativeTime('2026-11-23T11:45:00.000Z', base), '15m ago');
  assert.equal(formatRelativeTime('2026-11-23T09:00:00.000Z', base), '3h ago');
});

test('filterActivities filters project activity items by category', () => {
  const sample: ProjectActivity[] = [
    {
      id: 'a1',
      projectId: 'p1',
      actorId: 'u1',
      actorName: 'Maya Lin',
      actorAvatarUrl: null,
      taskId: 't1',
      taskCode: 'CORE-1',
      type: 'task_moved',
      summary: 'moved CORE-1 from To Do to In Progress',
      detail: null,
      createdAt: '2026-11-26T10:00:00.000Z',
    },
    {
      id: 'a2',
      projectId: 'p1',
      actorId: 'u2',
      actorName: 'Devon Brooks',
      actorAvatarUrl: null,
      taskId: 't1',
      taskCode: 'CORE-1',
      type: 'comment_added',
      summary: 'commented on CORE-1',
      detail: 'Looks solid.',
      createdAt: '2026-11-26T10:05:00.000Z',
    },
    {
      id: 'a3',
      projectId: 'p1',
      actorId: 'u1',
      actorName: 'Maya Lin',
      actorAvatarUrl: null,
      taskId: 't2',
      taskCode: 'CORE-2',
      type: 'task_created',
      summary: 'created CORE-2: Audit spacing',
      detail: 'To Do',
      createdAt: '2026-11-26T10:10:00.000Z',
    },
    {
      id: 'a4',
      projectId: 'p1',
      actorId: 'u1',
      actorName: 'Maya Lin',
      actorAvatarUrl: null,
      taskId: null,
      taskCode: null,
      type: 'project_created',
      summary: 'created project Core Platform',
      detail: null,
      createdAt: '2026-11-26T09:00:00.000Z',
    },
  ];

  assert.equal(filterActivities(sample, 'all').length, 4);
  assert.deepEqual(
    filterActivities(sample, 'moves').map((a) => a.id),
    ['a1'],
  );
  assert.deepEqual(
    filterActivities(sample, 'comments').map((a) => a.id),
    ['a2'],
  );
  assert.deepEqual(
    filterActivities(sample, 'created').map((a) => a.id),
    ['a3', 'a4'],
  );
});

test('normalizeTaskPriority and validateTaskInput handle all priority levels', () => {
  assert.equal(normalizeTaskPriority('low'), 'low');
  assert.equal(normalizeTaskPriority(' MEDIUM '), 'medium');
  assert.equal(normalizeTaskPriority('High'), 'high');
  assert.equal(normalizeTaskPriority('urgent'), 'urgent');
  assert.equal(normalizeTaskPriority('critical'), 'medium');
  assert.equal(normalizeTaskPriority(undefined, 'high'), 'high');

  assert.equal(validateTaskInput('Valid task', 'todo', 'low'), null);
  assert.equal(validateTaskInput('Valid task', 'todo', 'medium'), null);
  assert.equal(validateTaskInput('Valid task', 'todo', 'high'), null);
  assert.equal(validateTaskInput('Valid task', 'todo', 'urgent'), null);
  assert.equal(validateTaskInput('Valid task', 'todo', 'critical'), 'Invalid task priority.');
});
