import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  clearSessionCookie,
  createAuthRateLimiter,
  createSessionToken,
  getTokenFromRequest,
  passesCsrfCheck,
  setSessionCookie,
  verifyPassword,
  verifySessionToken,
} from './server/auth';
import {
  addProjectMember,
  checkDatabaseHealth,
  closeDatabase,
  createComment,
  createNotification,
  createProject,
  createTask,
  createUser,
  deleteTask,
  getProjectById,
  getTaskById,
  getUserAuthByEmail,
  getUserById,
  isProjectMember,
  listAllUsers,
  listCommentsForTask,
  listNotificationsForUser,
  listProjectActivities,
  listProjectsForUser,
  listTasksForProject,
  markAllNotificationsRead,
  markNotificationRead,
  moveTaskTransactional,
  recordProjectActivity,
  removeProjectMember,
  updateTask,
} from './server/db';
import {
  attachWebSocketServer,
  broadcastToProject,
  closeWebSocketServer,
  sendToUser,
} from './server/ws';
import {
  extractMentionUserIds,
  PRIORITY_LABELS,
  STATUS_LABELS,
  validateProjectInput,
  validateTaskInput,
  VALID_PRIORITIES,
  VALID_STATUSES,
} from './src/lib/boardLogic';
import type { TaskPriority, TaskStatus, User } from './src/types';

interface AuthedRequest extends Request {
  authUser?: User;
  authToken?: string;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

const authRateLimiter = createAuthRateLimiter(30, 15 * 60 * 1000);
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = getTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (viaCookie && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  const user = getUserById(userId);
  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

app.get('/api/health', (_req, res) => {
  const dbOk = checkDatabaseHealth();
  if (!dbOk) {
    res.status(503).json({
      ok: false,
      db: 'unavailable',
      timestamp: new Date().toISOString(),
    });
    return;
  }
  res.json({
    ok: true,
    db: 'connected',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/auth/register', authRateLimiter, (req, res) => {
  const { name, email, roleTitle, password } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    res.status(400).json({ error: 'Please enter your full name (2 to 80 characters).' });
    return;
  }
  if (
    typeof email !== 'string' ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    res.status(400).json({ error: 'Please enter a valid work email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 6 and 128 characters long.' });
    return;
  }

  const existing = getUserAuthByEmail(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const cleanRole =
    typeof roleTitle === 'string' && roleTitle.trim()
      ? roleTitle.trim().slice(0, 60)
      : 'Team Member';

  const user = createUser({
    name,
    email,
    roleTitle: cleanRole,
    password,
  });

  const token = createSessionToken(user.id);
  setSessionCookie(req, res, token);
  res.status(201).json({ user, token });
});

app.post('/api/auth/login', authRateLimiter, (req, res) => {
  const { email, password } = req.body ?? {};
  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password ||
    password.length > 128
  ) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const found = getUserAuthByEmail(email);
  if (!found || !verifyPassword(password, found.passwordHash)) {
    res.status(401).json({ error: 'Incorrect email or password.' });
    return;
  }

  const token = createSessionToken(found.user.id);
  setSessionCookie(req, res, token);
  res.json({ user: found.user, token });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/session', (req, res) => {
  const { token } = getTokenFromRequest(req);
  const userId = verifySessionToken(token);
  if (!token || !userId) {
    res.json({ authenticated: false, user: null, token: null });
    return;
  }
  const user = getUserById(userId);
  if (!user) {
    res.json({ authenticated: false, user: null, token: null });
    return;
  }
  res.json({ authenticated: true, user, token });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.authUser, token: req.authToken });
});

app.get('/api/users', requireAuth, (_req, res) => {
  res.json({ users: listAllUsers() });
});

app.get('/api/projects', requireAuth, (req: AuthedRequest, res) => {
  const projects = listProjectsForUser(req.authUser!.id);
  res.json({ projects });
});

app.post('/api/projects', requireAuth, (req: AuthedRequest, res) => {
  const { name, key, description, memberIds } = req.body ?? {};
  const err = validateProjectInput(
    typeof name === 'string' ? name : '',
    typeof key === 'string' ? key : undefined,
  );
  if (err) {
    res.status(400).json({ error: err });
    return;
  }

  const safeDescription = typeof description === 'string' ? description.trim() : '';
  if (safeDescription.length > 500) {
    res.status(400).json({ error: 'Project description must be 500 characters or fewer.' });
    return;
  }

  const safeMemberIds = Array.isArray(memberIds)
    ? memberIds.filter((id): id is string => typeof id === 'string')
    : [];

  const project = createProject({
    name: name.trim(),
    key: typeof key === 'string' ? key.trim() : undefined,
    description: safeDescription,
    ownerId: req.authUser!.id,
    memberIds: safeMemberIds,
  });

  recordProjectActivity({
    projectId: project.id,
    actorId: req.authUser!.id,
    type: 'project_created',
    summary: `created project ${project.name}`,
  });

  // Notify invited members and push live project creation over WebSocket
  for (const member of project.members) {
    if (member.userId !== req.authUser!.id) {
      const notif = createNotification({
        userId: member.userId,
        actorId: req.authUser!.id,
        projectId: project.id,
        taskId: null,
        type: 'project_added',
        message: `${req.authUser!.name} added you to project "${project.name}"`,
      });
      sendToUser(member.userId, { type: 'notification:created', notification: notif });
    }
    sendToUser(member.userId, { type: 'project:created', project });
  }

  res.status(201).json({ project });
});

app.post('/api/projects/:id/members', requireAuth, (req: AuthedRequest, res) => {
  const projectId = req.params.id;
  if (!isProjectMember(projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this project.' });
    return;
  }

  const { userId } = req.body ?? {};
  if (typeof userId !== 'string' || !userId) {
    res.status(400).json({ error: 'Please select a team member to add.' });
    return;
  }

  const alreadyMember = isProjectMember(projectId, userId);
  const project = addProjectMember(projectId, userId);
  if (!project) {
    res.status(404).json({ error: 'Project or user not found.' });
    return;
  }

  if (!alreadyMember) {
    const addedUser = getUserById(userId);
    if (addedUser) {
      const activity = recordProjectActivity({
        projectId: project.id,
        actorId: req.authUser!.id,
        type: 'member_added',
        summary: `added ${addedUser.name} to the project`,
      });
      broadcastToProject(project.id, { type: 'activity:created', activity });
    }
  }

  if (!alreadyMember && userId !== req.authUser!.id) {
    const notif = createNotification({
      userId,
      actorId: req.authUser!.id,
      projectId: project.id,
      taskId: null,
      type: 'project_added',
      message: `${req.authUser!.name} added you to project "${project.name}"`,
    });
    sendToUser(userId, { type: 'notification:created', notification: notif });
    sendToUser(userId, { type: 'project:created', project });
  }

  for (const member of project.members) {
    sendToUser(member.userId, { type: 'project:updated', project });
  }

  res.json({ project });
});

app.delete('/api/projects/:id/members/:memberId', requireAuth, (req: AuthedRequest, res) => {
  const { id: projectId, memberId } = req.params;
  const existing = getProjectById(projectId);
  if (!existing || !isProjectMember(projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this project.' });
    return;
  }
  if (existing.ownerId !== req.authUser!.id && memberId !== req.authUser!.id) {
    res.status(403).json({ error: 'Only the project owner can remove other members.' });
    return;
  }

  try {
    const updated = removeProjectMember(projectId, memberId);
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    for (const m of updated.members) {
      sendToUser(m.userId, { type: 'project:updated', project: updated });
    }
    sendToUser(memberId, { type: 'project:removed', projectId });
    res.json({ project: updated });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to remove member.' });
  }
});

app.get('/api/projects/:id/tasks', requireAuth, (req: AuthedRequest, res) => {
  const projectId = req.params.id;
  if (!isProjectMember(projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this project.' });
    return;
  }
  res.json({ tasks: listTasksForProject(projectId) });
});

app.get('/api/projects/:id/activity', requireAuth, (req: AuthedRequest, res) => {
  const projectId = req.params.id;
  if (!isProjectMember(projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this project.' });
    return;
  }
  res.json({ activities: listProjectActivities(projectId) });
});

app.post('/api/projects/:id/tasks', requireAuth, (req: AuthedRequest, res) => {
  const projectId = req.params.id;
  if (!isProjectMember(projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this project.' });
    return;
  }

  const { title, description, status, priority, assigneeId, dueDate } = req.body ?? {};
  const chosenStatus: TaskStatus = status === undefined ? 'todo' : status;
  const chosenPriority: TaskPriority = priority === undefined ? 'medium' : priority;

  const err = validateTaskInput(
    typeof title === 'string' ? title : '',
    chosenStatus,
    chosenPriority,
  );
  if (err) {
    res.status(400).json({ error: err });
    return;
  }

  const safeDescription = typeof description === 'string' ? description.trim() : '';
  if (safeDescription.length > 5000) {
    res.status(400).json({ error: 'Task description must be 5000 characters or fewer.' });
    return;
  }

  let validDueDate: string | null = null;
  if (dueDate !== undefined && dueDate !== null && dueDate !== '') {
    if (typeof dueDate !== 'string' || !DATE_ONLY_REGEX.test(dueDate.trim())) {
      res.status(400).json({ error: 'Due date must be in YYYY-MM-DD format.' });
      return;
    }
    validDueDate = dueDate.trim();
  }

  let validAssignee: string | null = null;
  if (assigneeId !== undefined && assigneeId !== null && assigneeId !== '') {
    if (typeof assigneeId !== 'string' || !isProjectMember(projectId, assigneeId)) {
      res.status(400).json({ error: 'Assignee must be a member of this project.' });
      return;
    }
    validAssignee = assigneeId;
  }

  const task = createTask({
    projectId,
    title: title.trim(),
    description: safeDescription,
    status: chosenStatus,
    priority: chosenPriority,
    assigneeId: validAssignee,
    creatorId: req.authUser!.id,
    dueDate: validDueDate,
  });

  broadcastToProject(projectId, { type: 'task:created', task });

  const createAct = recordProjectActivity({
    projectId,
    actorId: req.authUser!.id,
    taskId: task.id,
    taskCode: task.code,
    type: 'task_created',
    summary: `created ${task.code}: ${task.title}`,
    detail: STATUS_LABELS[task.status],
  });
  broadcastToProject(projectId, { type: 'activity:created', activity: createAct });

  const updatedProject = getProjectById(projectId);
  if (updatedProject) {
    for (const m of updatedProject.members) {
      sendToUser(m.userId, { type: 'project:updated', project: updatedProject });
    }
  }

  if (validAssignee && validAssignee !== req.authUser!.id) {
    const notif = createNotification({
      userId: validAssignee,
      actorId: req.authUser!.id,
      projectId,
      taskId: task.id,
      type: 'task_assigned',
      message: `${req.authUser!.name} assigned you ${task.code}: "${task.title}"`,
    });
    sendToUser(validAssignee, { type: 'notification:created', notification: notif });
  }

  res.status(201).json({ task });
});

app.patch('/api/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
  const existing = getTaskById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!isProjectMember(existing.projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this task.' });
    return;
  }

  const { title, description, status, priority, assigneeId, dueDate } = req.body ?? {};
  if (title !== undefined) {
    const err = validateTaskInput(typeof title === 'string' ? title : '', status, priority);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
  } else {
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid task status.' });
      return;
    }
    if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
      res.status(400).json({ error: 'Invalid task priority.' });
      return;
    }
  }

  if (description !== undefined) {
    if (typeof description !== 'string' || description.trim().length > 5000) {
      res.status(400).json({ error: 'Task description must be 5000 characters or fewer.' });
      return;
    }
  }

  if (dueDate !== undefined && dueDate !== null && dueDate !== '') {
    if (typeof dueDate !== 'string' || !DATE_ONLY_REGEX.test(dueDate.trim())) {
      res.status(400).json({ error: 'Due date must be in YYYY-MM-DD format.' });
      return;
    }
  }

  if (assigneeId !== undefined && assigneeId !== null && assigneeId !== '') {
    if (typeof assigneeId !== 'string' || !isProjectMember(existing.projectId, assigneeId)) {
      res.status(400).json({ error: 'Assignee must be a member of this project.' });
      return;
    }
  }

  const updated = updateTask(existing.id, {
    title: typeof title === 'string' ? title : undefined,
    description: typeof description === 'string' ? description : undefined,
    status,
    priority,
    assigneeId: assigneeId === '' ? null : assigneeId,
    dueDate: dueDate === '' ? null : typeof dueDate === 'string' ? dueDate.trim() : dueDate,
  });

  if (!updated) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  if (status && status !== existing.status) {
    broadcastToProject(existing.projectId, {
      type: 'task:moved',
      projectId: existing.projectId,
      tasks: listTasksForProject(existing.projectId),
    });
    const moveAct = recordProjectActivity({
      projectId: existing.projectId,
      actorId: req.authUser!.id,
      taskId: updated.id,
      taskCode: updated.code,
      type: 'task_moved',
      summary: `moved ${updated.code} from ${STATUS_LABELS[existing.status]} to ${STATUS_LABELS[updated.status]}`,
    });
    broadcastToProject(existing.projectId, { type: 'activity:created', activity: moveAct });
  } else {
    broadcastToProject(existing.projectId, { type: 'task:updated', task: updated });
    if (updated.assigneeId !== existing.assigneeId) {
      const assignee = updated.assigneeId ? getUserById(updated.assigneeId) : null;
      const assignAct = recordProjectActivity({
        projectId: existing.projectId,
        actorId: req.authUser!.id,
        taskId: updated.id,
        taskCode: updated.code,
        type: 'task_updated',
        summary: assignee
          ? `assigned ${updated.code} to ${assignee.name}`
          : `unassigned ${updated.code}`,
      });
      broadcastToProject(existing.projectId, { type: 'activity:created', activity: assignAct });
    } else if (
      updated.title !== existing.title ||
      updated.priority !== existing.priority ||
      updated.dueDate !== existing.dueDate
    ) {
      const priorityChanged = updated.priority !== existing.priority;
      const editAct = recordProjectActivity({
        projectId: existing.projectId,
        actorId: req.authUser!.id,
        taskId: updated.id,
        taskCode: updated.code,
        type: 'task_updated',
        summary: priorityChanged
          ? `set ${updated.code} priority to ${PRIORITY_LABELS[updated.priority]}`
          : `updated ${updated.code}`,
        detail: updated.title,
      });
      broadcastToProject(existing.projectId, { type: 'activity:created', activity: editAct });
    }
  }

  const updatedProject = getProjectById(existing.projectId);
  if (updatedProject) {
    for (const m of updatedProject.members) {
      sendToUser(m.userId, { type: 'project:updated', project: updatedProject });
    }
  }

  if (
    updated.assigneeId &&
    updated.assigneeId !== existing.assigneeId &&
    updated.assigneeId !== req.authUser!.id
  ) {
    const notif = createNotification({
      userId: updated.assigneeId,
      actorId: req.authUser!.id,
      projectId: existing.projectId,
      taskId: updated.id,
      type: 'task_assigned',
      message: `${req.authUser!.name} assigned you ${updated.code}: "${updated.title}"`,
    });
    sendToUser(updated.assigneeId, { type: 'notification:created', notification: notif });
  }

  res.json({ task: updated });
});

app.patch('/api/tasks/:id/move', requireAuth, (req: AuthedRequest, res) => {
  const existing = getTaskById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!isProjectMember(existing.projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this task.' });
    return;
  }

  const { targetStatus, targetIndex } = req.body ?? {};
  if (!VALID_STATUSES.includes(targetStatus)) {
    res.status(400).json({ error: 'Invalid target column status.' });
    return;
  }

  const idx =
    typeof targetIndex === 'number' && Number.isInteger(targetIndex) ? targetIndex : undefined;
  const moved = moveTaskTransactional(existing.id, targetStatus, idx);
  if (!moved) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  broadcastToProject(existing.projectId, {
    type: 'task:moved',
    projectId: existing.projectId,
    tasks: moved.tasks,
  });

  if (existing.status !== targetStatus) {
    const moveAct = recordProjectActivity({
      projectId: existing.projectId,
      actorId: req.authUser!.id,
      taskId: moved.task.id,
      taskCode: moved.task.code,
      type: 'task_moved',
      summary: `moved ${moved.task.code} from ${STATUS_LABELS[existing.status]} to ${STATUS_LABELS[targetStatus as TaskStatus]}`,
    });
    broadcastToProject(existing.projectId, { type: 'activity:created', activity: moveAct });

    const updatedProject = getProjectById(existing.projectId);
    if (updatedProject) {
      for (const m of updatedProject.members) {
        sendToUser(m.userId, { type: 'project:updated', project: updatedProject });
      }
    }

    if (moved.task.assigneeId && moved.task.assigneeId !== req.authUser!.id) {
      const notif = createNotification({
        userId: moved.task.assigneeId,
        actorId: req.authUser!.id,
        projectId: existing.projectId,
        taskId: moved.task.id,
        type: 'task_moved',
        message: `${req.authUser!.name} moved ${moved.task.code} to ${STATUS_LABELS[targetStatus as TaskStatus]}`,
      });
      sendToUser(moved.task.assigneeId, { type: 'notification:created', notification: notif });
    }
  }

  res.json({ task: moved.task, tasks: moved.tasks });
});

app.delete('/api/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
  const existing = getTaskById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!isProjectMember(existing.projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this task.' });
    return;
  }

  deleteTask(existing.id);
  broadcastToProject(existing.projectId, {
    type: 'task:deleted',
    projectId: existing.projectId,
    taskId: existing.id,
  });

  const deleteAct = recordProjectActivity({
    projectId: existing.projectId,
    actorId: req.authUser!.id,
    taskId: null,
    taskCode: existing.code,
    type: 'task_deleted',
    summary: `deleted ${existing.code}: ${existing.title}`,
  });
  broadcastToProject(existing.projectId, { type: 'activity:created', activity: deleteAct });

  const updatedProject = getProjectById(existing.projectId);
  if (updatedProject) {
    for (const m of updatedProject.members) {
      sendToUser(m.userId, { type: 'project:updated', project: updatedProject });
    }
  }

  res.json({ ok: true });
});

app.get('/api/tasks/:id/comments', requireAuth, (req: AuthedRequest, res) => {
  const existing = getTaskById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!isProjectMember(existing.projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this task.' });
    return;
  }
  res.json({ comments: listCommentsForTask(existing.id) });
});

app.post('/api/tasks/:id/comments', requireAuth, (req: AuthedRequest, res) => {
  const task = getTaskById(req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (!isProjectMember(task.projectId, req.authUser!.id)) {
    res.status(403).json({ error: 'You do not have access to this task.' });
    return;
  }

  const { body } = req.body ?? {};
  if (typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  if (body.trim().length > 2000) {
    res.status(400).json({ error: 'Comment must be 2000 characters or fewer.' });
    return;
  }

  const comment = createComment(task.id, req.authUser!.id, body);
  const updatedTask = getTaskById(task.id)!;

  broadcastToProject(task.projectId, {
    type: 'comment:created',
    comment,
    taskCommentCount: updatedTask.commentCount,
  });

  const snippet = body.trim().length > 90 ? `${body.trim().slice(0, 87)}...` : body.trim();
  const commentAct = recordProjectActivity({
    projectId: task.projectId,
    actorId: req.authUser!.id,
    taskId: task.id,
    taskCode: task.code,
    type: 'comment_added',
    summary: `commented on ${task.code}`,
    detail: snippet,
  });
  broadcastToProject(task.projectId, { type: 'activity:created', activity: commentAct });

  // Notify @mentioned users + task assignee/creator (avoiding duplicate notifications)
  const project = getProjectById(task.projectId);
  const mentionedIds = project
    ? extractMentionUserIds(body, project.members, req.authUser!.id)
    : [];

  const notified = new Set<string>();
  const notifSnippet = body.trim().length > 70 ? `${body.trim().slice(0, 67)}...` : body.trim();

  for (const uid of mentionedIds) {
    notified.add(uid);
    const notif = createNotification({
      userId: uid,
      actorId: req.authUser!.id,
      projectId: task.projectId,
      taskId: task.id,
      type: 'mention',
      message: `${req.authUser!.name} mentioned you on ${task.code}: "${notifSnippet}"`,
    });
    sendToUser(uid, { type: 'notification:created', notification: notif });
  }

  const watchers = [task.assigneeId, task.creatorId].filter(
    (uid): uid is string =>
      typeof uid === 'string' && uid.length > 0 && uid !== req.authUser!.id && !notified.has(uid),
  );
  for (const uid of Array.from(new Set(watchers))) {
    const notif = createNotification({
      userId: uid,
      actorId: req.authUser!.id,
      projectId: task.projectId,
      taskId: task.id,
      type: 'task_comment',
      message: `${req.authUser!.name} commented on ${task.code}: "${notifSnippet}"`,
    });
    sendToUser(uid, { type: 'notification:created', notification: notif });
  }

  res.status(201).json({ comment, taskCommentCount: updatedTask.commentCount });
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  res.json({ notifications: listNotificationsForUser(req.authUser!.id) });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const ok = markNotificationRead(req.params.id, req.authUser!.id);
  if (!ok) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  markAllNotificationsRead(req.authUser!.id);
  res.json({ ok: true });
});

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
});

async function startServer() {
  const server = http.createServer(app);
  attachWebSocketServer(server);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      throw new Error('Production bundle not found at dist/index.html. Run "npm run build" first.');
    }

    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
        etag: true,
      }),
    );
    app.use(
      express.static(distDir, {
        index: false,
        etag: true,
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtmlPath);
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Cadence server listening on http://0.0.0.0:${PORT} (${process.env.NODE_ENV || 'development'})`,
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down Cadence gracefully...`);
    closeWebSocketServer();
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
    setTimeout(() => {
      closeDatabase();
      process.exit(1);
    }, 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  closeDatabase();
  process.exit(1);
});
