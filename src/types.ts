export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface User {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface ProjectMember {
  userId: string;
  name: string;
  email: string;
  roleTitle: string;
  avatarUrl: string | null;
  role: 'owner' | 'member';
  joinedAt: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string;
  ownerId: string;
  createdAt: string;
  taskCount: number;
  doneCount: number;
  members: ProjectMember[];
}

export interface Task {
  id: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  assigneeId: string | null;
  creatorId: string;
  dueDate: string | null;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  taskId: string;
  projectId: string;
  authorId: string;
  authorName: string;
  authorRoleTitle: string;
  authorAvatarUrl: string | null;
  body: string;
  createdAt: string;
}

export type NotificationType =
  | 'task_assigned'
  | 'task_comment'
  | 'task_moved'
  | 'project_added'
  | 'mention';

export interface Notification {
  id: string;
  userId: string;
  actorId: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  projectId: string | null;
  projectName: string | null;
  taskId: string | null;
  taskCode: string | null;
  type: NotificationType;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export type ActivityType =
  | 'project_created'
  | 'task_created'
  | 'task_moved'
  | 'task_updated'
  | 'task_deleted'
  | 'comment_added'
  | 'member_added';

export type ActivityFilter = 'all' | 'moves' | 'comments' | 'created';

export interface ProjectActivity {
  id: string;
  projectId: string;
  actorId: string | null;
  actorName: string;
  actorAvatarUrl: string | null;
  taskId: string | null;
  taskCode: string | null;
  type: ActivityType;
  summary: string;
  detail: string | null;
  createdAt: string;
}

export type WsServerEvent =
  | { type: 'ws:authenticated'; userId: string }
  | { type: 'presence:update'; projectId: string | null; onlineUserIds: string[] }
  | { type: 'project:created'; project: Project }
  | { type: 'project:updated'; project: Project }
  | { type: 'project:removed'; projectId: string }
  | { type: 'task:created'; task: Task }
  | { type: 'task:updated'; task: Task }
  | { type: 'task:moved'; projectId: string; tasks: Task[] }
  | { type: 'task:deleted'; projectId: string; taskId: string }
  | { type: 'comment:created'; comment: Comment; taskCommentCount: number }
  | { type: 'activity:created'; activity: ProjectActivity }
  | { type: 'notification:created'; notification: Notification };
