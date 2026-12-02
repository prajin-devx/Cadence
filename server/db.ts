import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import { hashPassword } from './auth';
import {
  formatProjectKey,
  normalizeTaskPriority,
  reorderTasksInBoard,
} from '../src/lib/boardLogic';
import type {
  ActivityType,
  Comment,
  Notification,
  NotificationType,
  Project,
  ProjectActivity,
  ProjectMember,
  Task,
  TaskPriority,
  TaskStatus,
  User,
} from '../src/types';

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(process.cwd(), 'data', 'cadence.db');
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role_title TEXT NOT NULL,
    avatar_url TEXT,
    password_hash TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    key TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS project_members (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TEXT NOT NULL,
    PRIMARY KEY (project_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium',
    position INTEGER NOT NULL,
    assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    creator_id TEXT NOT NULL REFERENCES users(id),
    due_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS project_activities (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    task_code TEXT,
    type TEXT NOT NULL,
    summary TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_project_activities_project_created
    ON project_activities(project_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_tasks_project_status_pos
    ON tasks(project_id, status, position);

  CREATE INDEX IF NOT EXISTS idx_comments_task_created
    ON comments(task_id, created_at ASC);

  CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications(user_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_project_members_user
    ON project_members(user_id);
`);

const taskColumns = db.prepare('PRAGMA table_info(tasks)').all() as Array<{ name: string }>;
if (!taskColumns.some((col) => col.name === 'priority')) {
  db.exec(`ALTER TABLE tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'medium';`);
}

export function checkDatabaseHealth(): boolean {
  try {
    const row = db.prepare('SELECT 1 as ok').get() as { ok: number } | undefined;
    return row?.ok === 1;
  } catch {
    return false;
  }
}

export function closeDatabase(): void {
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Ignore checkpoint failures during shutdown
  }
  try {
    db.close();
  } catch {
    // Ignore double-close during shutdown
  }
}

function mapUserRow(row: any): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    roleTitle: row.role_title,
    avatarUrl: row.avatar_url ?? null,
    createdAt: row.created_at,
  };
}

function removeSeededDemoData(): void {
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM projects WHERE id IN ('prj_core', 'prj_dsgn')`).run();
    db.prepare(
      `DELETE FROM users WHERE is_demo = 1 OR id IN ('usr_maya', 'usr_devon', 'usr_priya', 'usr_samira')`,
    ).run();
  });
  tx();
}

removeSeededDemoData();

function backfillActivitiesIfEmpty(): void {
  const actCount = db.prepare('SELECT COUNT(*) as count FROM project_activities').get() as {
    count: number;
  };
  if (actCount.count > 0) return;

  const existingProjects = db
    .prepare('SELECT id, name, owner_id, created_at FROM projects')
    .all() as any[];
  if (existingProjects.length === 0) return;

  const insertAct = db.prepare(`
    INSERT INTO project_activities (id, project_id, actor_id, task_id, task_code, type, summary, detail, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const p of existingProjects) {
      insertAct.run(
        `act_${crypto.randomBytes(6).toString('hex')}`,
        p.id,
        p.owner_id,
        null,
        null,
        'project_created',
        `created project ${p.name}`,
        null,
        p.created_at,
      );
    }

    const existingTasks = db
      .prepare('SELECT id, project_id, code, title, status, creator_id, created_at FROM tasks')
      .all() as any[];
    for (const t of existingTasks) {
      insertAct.run(
        `act_${crypto.randomBytes(6).toString('hex')}`,
        t.project_id,
        t.creator_id,
        t.id,
        t.code,
        'task_created',
        `created ${t.code}: ${t.title}`,
        t.status === 'todo'
          ? 'To Do'
          : t.status === 'in_progress'
            ? 'In Progress'
            : t.status === 'in_review'
              ? 'In Review'
              : 'Done',
        t.created_at,
      );
    }

    const existingComments = db
      .prepare(
        `
        SELECT c.id, c.task_id, c.author_id, c.body, c.created_at, t.project_id, t.code
        FROM comments c
        JOIN tasks t ON t.id = c.task_id
      `,
      )
      .all() as any[];
    for (const c of existingComments) {
      const snippet = c.body.length > 90 ? `${c.body.slice(0, 87)}...` : c.body;
      insertAct.run(
        `act_${crypto.randomBytes(6).toString('hex')}`,
        c.project_id,
        c.author_id,
        c.task_id,
        c.code,
        'comment_added',
        `commented on ${c.code}`,
        snippet,
        c.created_at,
      );
    }
  });

  tx();
}

backfillActivitiesIfEmpty();

export function getUserById(userId: string): User | null {
  const row = db
    .prepare('SELECT id, name, email, role_title, avatar_url, created_at FROM users WHERE id = ?')
    .get(userId);
  return row ? mapUserRow(row) : null;
}

export function getUserAuthByEmail(email: string): { user: User; passwordHash: string } | null {
  const row = db
    .prepare(
      'SELECT id, name, email, role_title, avatar_url, password_hash, created_at FROM users WHERE lower(email) = lower(?)',
    )
    .get(email.trim()) as any;
  if (!row) return null;
  return {
    user: mapUserRow(row),
    passwordHash: row.password_hash,
  };
}

export function listAllUsers(): User[] {
  const rows = db
    .prepare(
      'SELECT id, name, email, role_title, avatar_url, created_at FROM users ORDER BY name ASC',
    )
    .all();
  return rows.map(mapUserRow);
}

export function createUser(input: {
  name: string;
  email: string;
  roleTitle: string;
  password: string;
}): User {
  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const passwordHash = hashPassword(input.password);
  db.prepare(
    `
    INSERT INTO users (id, name, email, role_title, avatar_url, password_hash, is_demo, created_at)
    VALUES (?, ?, ?, ?, NULL, ?, 0, ?)
  `,
  ).run(
    id,
    input.name.trim(),
    input.email.trim().toLowerCase(),
    input.roleTitle.trim() || 'Team Member',
    passwordHash,
    createdAt,
  );

  return getUserById(id)!;
}

function getProjectMembers(projectId: string): ProjectMember[] {
  const rows = db
    .prepare(
      `
      SELECT pm.user_id, pm.role, pm.joined_at, u.name, u.email, u.role_title, u.avatar_url
      FROM project_members pm
      JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = ?
      ORDER BY CASE WHEN pm.role = 'owner' THEN 0 ELSE 1 END, u.name ASC
    `,
    )
    .all(projectId) as any[];

  return rows.map((r) => ({
    userId: r.user_id,
    name: r.name,
    email: r.email,
    roleTitle: r.role_title,
    avatarUrl: r.avatar_url ?? null,
    role: r.role === 'owner' ? 'owner' : 'member',
    joinedAt: r.joined_at,
  }));
}

export function isProjectMember(projectId: string, userId: string): boolean {
  const row = db
    .prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?')
    .get(projectId, userId);
  return Boolean(row);
}

export function getProjectById(projectId: string): Project | null {
  const row = db
    .prepare(
      `
      SELECT p.*,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) as task_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') as done_count
      FROM projects p
      WHERE p.id = ?
    `,
    )
    .get(projectId) as any;
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    key: row.key,
    description: row.description,
    ownerId: row.owner_id,
    createdAt: row.created_at,
    taskCount: row.task_count ?? 0,
    doneCount: row.done_count ?? 0,
    members: getProjectMembers(row.id),
  };
}

export function listProjectsForUser(userId: string): Project[] {
  const rows = db
    .prepare(
      `
      SELECT p.*,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) as task_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') as done_count
      FROM projects p
      JOIN project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = ?
      ORDER BY p.created_at ASC
    `,
    )
    .all(userId) as any[];

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    key: row.key,
    description: row.description,
    ownerId: row.owner_id,
    createdAt: row.created_at,
    taskCount: row.task_count ?? 0,
    doneCount: row.done_count ?? 0,
    members: getProjectMembers(row.id),
  }));
}

export function createProject(input: {
  name: string;
  key?: string;
  description: string;
  ownerId: string;
  memberIds: string[];
}): Project {
  const id = `prj_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const projectKey = (
    input.key && input.key.trim() ? input.key.trim() : formatProjectKey(input.name)
  ).toUpperCase();

  const uniqueMemberIds = Array.from(new Set([input.ownerId, ...input.memberIds])).filter(Boolean);

  const tx = db.transaction(() => {
    db.prepare(
      `
      INSERT INTO projects (id, name, key, description, owner_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    ).run(id, input.name.trim(), projectKey, input.description.trim(), input.ownerId, createdAt);

    const insertMem = db.prepare(`
      INSERT OR IGNORE INTO project_members (project_id, user_id, role, joined_at)
      VALUES (?, ?, ?, ?)
    `);

    for (const memberId of uniqueMemberIds) {
      const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(memberId);
      if (exists) {
        insertMem.run(id, memberId, memberId === input.ownerId ? 'owner' : 'member', createdAt);
      }
    }
  });

  tx();
  return getProjectById(id)!;
}

export function addProjectMember(projectId: string, userId: string): Project | null {
  const userExists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId);
  const projectExists = db.prepare('SELECT 1 FROM projects WHERE id = ?').get(projectId);
  if (!userExists || !projectExists) return null;

  db.prepare(
    `
    INSERT OR IGNORE INTO project_members (project_id, user_id, role, joined_at)
    VALUES (?, ?, 'member', ?)
  `,
  ).run(projectId, userId, new Date().toISOString());

  return getProjectById(projectId);
}

export function removeProjectMember(projectId: string, userId: string): Project | null {
  const project = db.prepare('SELECT owner_id FROM projects WHERE id = ?').get(projectId) as any;
  if (!project) return null;
  if (project.owner_id === userId) {
    throw new Error('Cannot remove the project owner.');
  }
  db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(
    projectId,
    userId,
  );
  db.prepare('UPDATE tasks SET assignee_id = NULL WHERE project_id = ? AND assignee_id = ?').run(
    projectId,
    userId,
  );
  return getProjectById(projectId);
}

function mapTaskRow(row: any): Task {
  return {
    id: row.id,
    projectId: row.project_id,
    code: row.code,
    title: row.title,
    description: row.description,
    status: row.status as TaskStatus,
    priority: normalizeTaskPriority(row.priority),
    position: row.position,
    assigneeId: row.assignee_id ?? null,
    creatorId: row.creator_id,
    dueDate: row.due_date ?? null,
    commentCount: row.comment_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listTasksForProject(projectId: string): Task[] {
  const rows = db
    .prepare(
      `
      SELECT t.*, (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) as comment_count
      FROM tasks t
      WHERE t.project_id = ?
      ORDER BY t.position ASC, t.created_at ASC
    `,
    )
    .all(projectId);
  return rows.map(mapTaskRow);
}

export function getTaskById(taskId: string): Task | null {
  const row = db
    .prepare(
      `
      SELECT t.*, (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) as comment_count
      FROM tasks t
      WHERE t.id = ?
    `,
    )
    .get(taskId);
  return row ? mapTaskRow(row) : null;
}

export function createTask(input: {
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  creatorId: string;
  dueDate: string | null;
}): Task {
  const id = `tsk_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const project = db.prepare('SELECT key FROM projects WHERE id = ?').get(input.projectId) as {
      key: string;
    };
    const existingCodes = db
      .prepare('SELECT code FROM tasks WHERE project_id = ?')
      .all(input.projectId) as { code: string }[];

    let maxNum = 0;
    for (const row of existingCodes) {
      const parts = row.code.split('-');
      const n = Number(parts[parts.length - 1]);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
    const code = `${project.key}-${maxNum + 1}`;

    const maxPosRow = db
      .prepare(
        'SELECT COALESCE(MAX(position), -1) as max_pos FROM tasks WHERE project_id = ? AND status = ?',
      )
      .get(input.projectId, input.status) as { max_pos: number };
    const position = maxPosRow.max_pos + 1;

    db.prepare(
      `
      INSERT INTO tasks (id, project_id, code, title, description, status, priority, position, assignee_id, creator_id, due_date, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      id,
      input.projectId,
      code,
      input.title.trim(),
      input.description.trim(),
      input.status,
      input.priority,
      position,
      input.assigneeId || null,
      input.creatorId,
      input.dueDate || null,
      now,
      now,
    );
  });

  tx();
  return getTaskById(id)!;
}

export function updateTask(
  taskId: string,
  updates: {
    title?: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    assigneeId?: string | null;
    dueDate?: string | null;
  },
): Task | null {
  const existing = getTaskById(taskId);
  if (!existing) return null;

  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const nextTitle = updates.title !== undefined ? updates.title.trim() : existing.title;
    const nextDesc =
      updates.description !== undefined ? updates.description.trim() : existing.description;
    const nextPriority = updates.priority ?? existing.priority;
    const nextAssignee =
      updates.assigneeId !== undefined ? updates.assigneeId : existing.assigneeId;
    const nextDue = updates.dueDate !== undefined ? updates.dueDate : existing.dueDate;

    db.prepare(
      `
      UPDATE tasks
      SET title = ?, description = ?, priority = ?, assignee_id = ?, due_date = ?, updated_at = ?
      WHERE id = ?
    `,
    ).run(nextTitle, nextDesc, nextPriority, nextAssignee || null, nextDue || null, now, taskId);

    if (updates.status && updates.status !== existing.status) {
      const projectTasks = listTasksForProject(existing.projectId);
      const { patches } = reorderTasksInBoard(projectTasks, taskId, updates.status);
      const stmt = db.prepare(
        'UPDATE tasks SET status = ?, position = ?, updated_at = ? WHERE id = ?',
      );
      for (const p of patches) {
        stmt.run(p.status, p.position, now, p.id);
      }
    }
  });

  tx();
  return getTaskById(taskId);
}

export function moveTaskTransactional(
  taskId: string,
  targetStatus: TaskStatus,
  targetIndex?: number,
): { task: Task; tasks: Task[] } | null {
  const existing = getTaskById(taskId);
  if (!existing) return null;

  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const projectTasks = listTasksForProject(existing.projectId);
    const { patches } = reorderTasksInBoard(projectTasks, taskId, targetStatus, targetIndex);
    const stmt = db.prepare(
      'UPDATE tasks SET status = ?, position = ?, updated_at = ? WHERE id = ?',
    );
    for (const p of patches) {
      stmt.run(p.status, p.position, now, p.id);
    }
  });

  tx();
  return {
    task: getTaskById(taskId)!,
    tasks: listTasksForProject(existing.projectId),
  };
}

export function deleteTask(taskId: string): boolean {
  const res = db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  return res.changes > 0;
}

export function listCommentsForTask(taskId: string): Comment[] {
  const rows = db
    .prepare(
      `
      SELECT c.*, t.project_id, u.name as author_name, u.role_title as author_role_title, u.avatar_url as author_avatar_url
      FROM comments c
      JOIN tasks t ON t.id = c.task_id
      JOIN users u ON u.id = c.author_id
      WHERE c.task_id = ?
      ORDER BY c.created_at ASC
    `,
    )
    .all(taskId) as any[];

  return rows.map((r) => ({
    id: r.id,
    taskId: r.task_id,
    projectId: r.project_id,
    authorId: r.author_id,
    authorName: r.author_name,
    authorRoleTitle: r.author_role_title,
    authorAvatarUrl: r.author_avatar_url ?? null,
    body: r.body,
    createdAt: r.created_at,
  }));
}

export function createComment(taskId: string, authorId: string, body: string): Comment {
  const id = `cmt_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO comments (id, task_id, author_id, body, created_at)
    VALUES (?, ?, ?, ?, ?)
  `,
  ).run(id, taskId, authorId, body.trim(), createdAt);

  db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(createdAt, taskId);

  const row = db
    .prepare(
      `
      SELECT c.*, t.project_id, u.name as author_name, u.role_title as author_role_title, u.avatar_url as author_avatar_url
      FROM comments c
      JOIN tasks t ON t.id = c.task_id
      JOIN users u ON u.id = c.author_id
      WHERE c.id = ?
    `,
    )
    .get(id) as any;

  return {
    id: row.id,
    taskId: row.task_id,
    projectId: row.project_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorRoleTitle: row.author_role_title,
    authorAvatarUrl: row.author_avatar_url ?? null,
    body: row.body,
    createdAt: row.created_at,
  };
}

function getNotificationById(id: string): Notification | null {
  const r = db
    .prepare(
      `
      SELECT n.*, u.name as actor_name, u.avatar_url as actor_avatar_url,
             p.name as project_name, t.code as task_code
      FROM notifications n
      LEFT JOIN users u ON u.id = n.actor_id
      LEFT JOIN projects p ON p.id = n.project_id
      LEFT JOIN tasks t ON t.id = n.task_id
      WHERE n.id = ?
    `,
    )
    .get(id) as any;

  if (!r) return null;
  return {
    id: r.id,
    userId: r.user_id,
    actorId: r.actor_id ?? null,
    actorName: r.actor_name ?? null,
    actorAvatarUrl: r.actor_avatar_url ?? null,
    projectId: r.project_id ?? null,
    projectName: r.project_name ?? null,
    taskId: r.task_id ?? null,
    taskCode: r.task_code ?? null,
    type: r.type as NotificationType,
    message: r.message,
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  };
}

export function listNotificationsForUser(userId: string): Notification[] {
  const rows = db
    .prepare(
      `
      SELECT n.*, u.name as actor_name, u.avatar_url as actor_avatar_url,
             p.name as project_name, t.code as task_code
      FROM notifications n
      LEFT JOIN users u ON u.id = n.actor_id
      LEFT JOIN projects p ON p.id = n.project_id
      LEFT JOIN tasks t ON t.id = n.task_id
      WHERE n.user_id = ?
      ORDER BY n.created_at DESC
      LIMIT 40
    `,
    )
    .all(userId) as any[];

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    actorId: r.actor_id ?? null,
    actorName: r.actor_name ?? null,
    actorAvatarUrl: r.actor_avatar_url ?? null,
    projectId: r.project_id ?? null,
    projectName: r.project_name ?? null,
    taskId: r.task_id ?? null,
    taskCode: r.task_code ?? null,
    type: r.type as NotificationType,
    message: r.message,
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  }));
}

export function createNotification(input: {
  userId: string;
  actorId: string | null;
  projectId: string | null;
  taskId: string | null;
  type: NotificationType;
  message: string;
}): Notification {
  const id = `ntf_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO notifications (id, user_id, actor_id, project_id, task_id, type, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `,
  ).run(
    id,
    input.userId,
    input.actorId,
    input.projectId,
    input.taskId,
    input.type,
    input.message,
    createdAt,
  );

  return getNotificationById(id)!;
}

export function markNotificationRead(notificationId: string, userId: string): boolean {
  const res = db
    .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(notificationId, userId);
  return res.changes > 0;
}

export function markAllNotificationsRead(userId: string): void {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(userId);
}

function getProjectActivityById(id: string): ProjectActivity | null {
  const r = db
    .prepare(
      `
      SELECT a.*, u.name as actor_name, u.avatar_url as actor_avatar_url
      FROM project_activities a
      LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.id = ?
    `,
    )
    .get(id) as any;

  if (!r) return null;
  return {
    id: r.id,
    projectId: r.project_id,
    actorId: r.actor_id ?? null,
    actorName: r.actor_name ?? 'Team member',
    actorAvatarUrl: r.actor_avatar_url ?? null,
    taskId: r.task_id ?? null,
    taskCode: r.task_code ?? null,
    type: r.type as ActivityType,
    summary: r.summary,
    detail: r.detail ?? null,
    createdAt: r.created_at,
  };
}

export function recordProjectActivity(input: {
  projectId: string;
  actorId: string | null;
  taskId?: string | null;
  taskCode?: string | null;
  type: ActivityType;
  summary: string;
  detail?: string | null;
}): ProjectActivity {
  const id = `act_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO project_activities (id, project_id, actor_id, task_id, task_code, type, summary, detail, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    id,
    input.projectId,
    input.actorId,
    input.taskId ?? null,
    input.taskCode ?? null,
    input.type,
    input.summary,
    input.detail ?? null,
    createdAt,
  );

  return getProjectActivityById(id)!;
}

export function listProjectActivities(projectId: string, limit = 60): ProjectActivity[] {
  const rows = db
    .prepare(
      `
      SELECT a.*, u.name as actor_name, u.avatar_url as actor_avatar_url
      FROM project_activities a
      LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.project_id = ?
      ORDER BY a.created_at DESC
      LIMIT ?
    `,
    )
    .all(projectId, limit) as any[];

  return rows.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    actorId: r.actor_id ?? null,
    actorName: r.actor_name ?? 'Team member',
    actorAvatarUrl: r.actor_avatar_url ?? null,
    taskId: r.task_id ?? null,
    taskCode: r.task_code ?? null,
    type: r.type as ActivityType,
    summary: r.summary,
    detail: r.detail ?? null,
    createdAt: r.created_at,
  }));
}
