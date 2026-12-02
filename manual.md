# Cadence — Complete User & Technical Manual

**Cadence** is a full-stack, real-time collaborative project and task management workspace. Teams can organize group projects, manage tasks on a drag-and-drop Kanban board, discuss work in threaded comments with `@mentions`, track every change in a live project activity feed, receive instant WebSocket notifications, and switch between high-contrast light and dark themes.

---

## Table of Contents

1. [Architecture & Tech Stack](#1-architecture--tech-stack)
2. [Getting Started & Running the App](#2-getting-started--running-the-app)
3. [User Guide: How Every Feature Works](#3-user-guide-how-every-feature-works)
   - [Signing Up & Signing In](#31-signing-up--signing-in)
   - [Workspace Layout](#32-workspace-layout)
   - [Group Projects & Team Members](#33-group-projects--team-members)
   - [Kanban Board & Drag-and-Drop](#34-kanban-board--drag-and-drop)
   - [Searching & Filtering Tasks](#35-searching--filtering-tasks)
   - [Task Detail Drawer](#36-task-detail-drawer)
   - [Threaded Comments & `@Mentions`](#37-threaded-comments--mentions)
   - [Real-Time Notifications & Live Toasts](#38-real-time-notifications--live-toasts)
   - [Project Activity Feed](#39-project-activity-feed)
   - [Light & Dark Theme Switcher](#310-light--dark-theme-switcher)
   - [Mobile & Responsive Usage](#311-mobile--responsive-usage)
4. [Authentication, Sessions & Security](#4-authentication-sessions--security)
5. [Database Structure (SQLite)](#5-database-structure-sqlite)
6. [REST API Reference](#6-rest-api-reference)
7. [Real-Time WebSocket Protocol (`/ws`)](#7-real-time-websocket-protocol-ws)
8. [Theming & CSS Variables Reference](#8-theming--css-variables-reference)
9. [Project Structure & Scripts](#9-project-structure--scripts)

---

## 1. Architecture & Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8 | Single-page collaborative workspace UI |
| **Styling** | Tailwind CSS v4 + CSS Custom Properties | Semantic light/dark theme variables (`src/index.css`) |
| **Icons** | `lucide-react` | Accessible SVG icons for UI controls |
| **Backend Server** | Node.js + Express 4 (`server.ts`) | REST API, static/Vite serving, auth & authorization |
| **Real-Time Layer** | `ws` WebSocket Server (`server/ws.ts`) | Project room presence, live board sync, activity & alerts |
| **Database** | SQLite via `better-sqlite3` (`server/db.ts`) | ACID persistence in `data/cadence.db` (WAL mode) |
| **Unit Tests** | Node built-in test runner (`node:test`) via `tsx` | Pure board ordering, filtering, validation, and theme tests |

The Express server listens on **port `3000`** (`http://0.0.0.0:3000`). In development (`NODE_ENV !== 'production'`), Vite is mounted directly inside Express via middleware; in production (`NODE_ENV=production`), Express serves the compiled `dist/` bundle.

---

## 2. Getting Started & Running the App

### Prerequisites
- Node.js 20+ (22.x recommended)
- `npm`

### Commands
```bash
# Install dependencies
npm install

# Run full-stack app in development mode (Express + Vite + WebSocket on port 3000)
npm run dev

# Build production frontend bundle into dist/
npm run build

# Start production server (requires NODE_ENV=production after npm run build)
NODE_ENV=production npm start

# Run TypeScript type check
npm run lint

# Run unit tests
npx --yes tsx --test src/lib/boardLogic.test.ts src/lib/theme.test.ts
```

### Environment Variables
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SESSION_SECRET` | Recommended in production | Random 32-byte hex on boot | HMAC-SHA256 signing secret (must be $\ge 16$ chars if set). If omitted, sessions invalidate on server restart. |
| `NODE_ENV` | Optional | `development` | Set to `production` to serve built static files from `dist/` instead of Vite dev middleware. |

> **Database location**: SQLite automatically creates `data/cadence.db` (alongside `-wal` and `-shm` files) on first server startup with an empty workspace ready for real user registration.

---

## 3. User Guide: How Every Feature Works

### 3.1 Signing Up & Signing In

When you open Cadence without an active session, the **Authentication Screen** presents two tabs:

- **Create account**:
  - **Full name** (required, minimum 2 characters)
  - **Role title** (optional, defaults to `"Team Member"`)
  - **Work email** (required, unique, case-insensitive)
  - **Password** (required, minimum 6 characters)
- **Sign in**:
  - **Work email** and **Password**

Upon registering or signing in, your browser receives an `HttpOnly` session cookie (`cadence_session`) and an in-memory bearer token, connects to the live WebSocket server, and opens the workspace. If you have not joined or created any projects yet, you will see the **Create your first group project** prompt.

### 3.2 Workspace Layout

The main workspace consists of three zones:

1. **Sidebar (Left, `280px` on desktop, slide-over drawer on mobile)**:
   - **Brand Header**: `Cadence` wordmark.
   - **Section Tabs**: Switch between **Projects** and **Activity**.
   - **Projects Tab**:
     - **Group projects** list showing each project's `KEY`, name, and completion progress (`doneCount / taskCount`, e.g., `2/7`). Click **+ New** to create a project.
     - **Team** member roster for the active project, showing live online status dots (green = currently viewing the same project room over WebSocket, gray = offline/away) and an **Invite** button.
   - **Activity Tab**: Live per-project timeline of events (see [Section 3.9](#39-project-activity-feed)).
   - **User Footer**: Your avatar, name, role title, and **Sign out** button.

2. **Top Bar (`TopBar`)**:
   - **Breadcrumb**: `Projects / <Active Project Name> <KEY>`.
   - **Live Sync Indicator**: Real WebSocket connection state (`Live sync` with green Wi-Fi icon when connected, or `Reconnecting` when disconnected).
   - **Team Button (`N members`)**: Opens the **Project team** modal to add or remove teammates.
   - **Theme Switcher**: Toggles between Light and Dark modes.
   - **Notifications**: Shows unread count and opens the personal notifications popover.
   - **+ New task**: Primary button opening the task creation modal (defaults to `To Do`).

3. **Kanban Board (Main Area)**:
   - Project description banner + live search/filter bar.
   - Four stage columns: **To Do**, **In Progress**, **In Review**, and **Done**.

### 3.3 Group Projects & Team Members

#### Creating a Group Project
1. Click **+ New** in the sidebar (or **Create group project** from the empty state).
2. Enter a **Project name** (2–60 characters). Cadence automatically generates a 2–6 character uppercase **Key** (e.g., `"Mobile Onboarding"` $\rightarrow$ `"MO"`), which you can customize (`A–Z`, `0–9`, 2–6 chars).
3. Add an optional **Description**.
4. Check any registered workspace teammates under **Invite teammates** to include them immediately.
5. Submit. You become the project **Owner**, the board opens immediately, and invited members receive a live `notification:created` alert plus the new project in their sidebar.

#### Managing Project Members
Click **N members** in the top bar or **Invite** in the sidebar to open the **Project team** modal:
- **Adding members**: Any current project member can add other registered workspace users. Adding someone notifies them in real time, records a `member_added` event in the activity feed, and pushes the project to their workspace.
- **Removing members**: Only the project **Owner** can remove other members (any non-owner member can also remove themselves). The project owner cannot be removed. Removing a member unassigns any tasks in that project currently assigned to them (`assignee_id = NULL`).

### 3.4 Kanban Board & Drag-and-Drop

Tasks are organized into four workflow stages (`status`):
1. `todo` — **To Do**
2. `in_progress` — **In Progress**
3. `in_review` — **In Review**
4. `done` — **Done**

#### Moving Tasks
- **Drag and Drop**: Grab any task card and drop it onto another column or directly onto a specific card to insert at that position. The UI applies an immediate optimistic update, and the backend atomically normalizes all `position` indices (`0, 1, 2, ...`) inside a SQLite transaction before broadcasting the authoritative column order to all connected teammates.
- **Quick Advance Button**: Hover over (or keyboard-focus) any card not yet in `Done` and click the top-right arrow icon (`Move <CODE> to <Next Stage>`) to move it one stage forward.
- **Stage Dropdown**: Open the task detail drawer and select a new stage under **Stage**.

#### Creating Tasks
Click **+ New task** in the top bar, the **+** icon in any column header, or **+ Add task** at the bottom of a column. Each task receives a sequential immutable project code (`<KEY>-1`, `<KEY>-2`, etc.).

### 3.5 Searching & Filtering Tasks

Use the toolbar above the Kanban board to filter visible cards client-side without affecting database order:
- **Search box**: Matches substrings in task **title**, **code** (e.g., `LC-3`), or **description**.
- **Assignee dropdown**: Filter by `All assignees`, `Unassigned`, or any specific project member.
- **Priority dropdown**: Filter by `All priorities`, `Urgent`, `High`, `Medium`, or `Low`.
- **Clear**: Appears whenever any filter is active to reset all three filters at once.

### 3.6 Task Detail Drawer

Click any task card title (or click a task activity item / notification) to open the slide-over **Task Detail Drawer**:
- **Inline Title & Description Editing**: Edit the title or description; **Save changes** and **Discard** buttons appear automatically when edits differ from saved values.
- **Structured Metadata Controls** (save immediately on change):
  - **Stage**: Moves the task between columns.
  - **Assignee**: Assigns to any project member or sets to `Unassigned` (assigning another teammate sends them a `task_assigned` notification).
  - **Priority**: `Low`, `Medium`, `High`, or `Urgent`.
  - **Due date**: Date picker (`YYYY-MM-DD`); overdue dates (earlier than today on non-`Done` tasks) highlight in red on board cards.
- **Deleting a Task**: Click **Delete**, then **Confirm delete** to permanently remove the task and its comments (`ON DELETE CASCADE`). Connected teammates have the task removed live, and if they currently have its drawer open, the drawer closes automatically.

### 3.7 Threaded Comments & `@Mentions`

Inside the Task Detail Drawer's **Discussion** section:
- Comments appear chronologically (`oldest` to `newest`) with author avatar, name, role title, and relative timestamp (`Just now`, `5m ago`, `2h ago`, etc.).
- Type in the comment box (up to 2,000 characters) and click **Comment**.
- **Mentioning Teammates**: Click any `@FirstName` chip below the composer—or type `@FirstName` or `@Full Name` manually—to mention a project member. The server parses mentions with boundary matching (`extractMentionUserIds`) and sends a dedicated `mention` notification instead of a generic comment alert.

### 3.8 Real-Time Notifications & Live Toasts

Personal notifications are delivered per-user via WebSocket (`notification:created`) and stored in SQLite:
- **Triggers**:
  1. `project_added`: Added to a group project by someone else.
  2. `task_assigned`: Assigned a task by another member.
  3. `task_moved`: A task assigned to you is moved to another stage by someone else.
  4. `mention`: `@mentioned` in a comment by a teammate.
  5. `task_comment`: Someone else comments on a task you created or are assigned to (if not already `@mentioned` on that comment).
- **Unread Tracking**: The top-bar **Notifications** button displays your unread count. New notifications also display a dismissible bottom-right **Live Toast** for 5 seconds with a direct **View task** link.
- **Acting on Notifications**: Clicking a notification marks it as read, switches to its project if needed, and opens the linked task drawer. Use **Mark all read** inside the popover to clear all unread items.

### 3.9 Project Activity Feed

Switch the sidebar tab from **Projects** to **Activity** to inspect the chronological audit log of the currently active project (up to the latest 60 events):
- **Tracked Events**:
  - `project_created`: Project creation.
  - `member_added`: Teammate added to the project.
  - `task_created`: New task created (shows initial stage).
  - `task_moved`: Stage transition (`moved CODE from Stage A to Stage B`).
  - `task_updated`: Title/priority/due date edits or assignee changes.
  - `task_deleted`: Deleted task record.
  - `comment_added`: Comment posted (shows a 90-character quote snippet).
- **Category Filters**: Filter the feed using **All**, **Moves**, **Comments**, or **Created**.
- **Click-to-Open**: Activity items linked to an existing task are clickable buttons that open the Task Detail Drawer directly. Deleted tasks remain in the log with `task_id = NULL` as non-clickable historical entries.
- **Live Sync**: New activity items broadcast immediately to all members viewing that project via `activity:created`.

### 3.10 Light & Dark Theme Switcher

- **Toggle Locations**: Available in the top-right corner of the **Authentication Screen** (`Dark mode` / `Light mode` button) and in the **Workspace Top Bar** (Moon / Sun icon button).
- **Persistence**: Selection is saved in `localStorage` under the key `cadence-theme` (`"light"` or `"dark"`).
- **Initial Load**: An inline pre-paint script in `index.html` checks `localStorage.getItem('cadence-theme')` (falling back to `window.matchMedia('(prefers-color-scheme: dark)')`) and sets `<html class="dark" data-theme="...">` before the first render to prevent light/dark flickering.
- **Synchronized Switching**: `applyTheme()` briefly pauses CSS transitions for a single animation frame (`theme-switching`) so all backgrounds, cards, buttons, and tabs switch simultaneously without mid-fade lag.

### 3.11 Mobile & Responsive Usage

- Below the `lg` breakpoint (`< 1024px`), the persistent sidebar collapses into a slide-over drawer opened via the top-left menu button.
- The board filter toolbar stacks the search input full-width above side-by-side assignee/priority dropdowns (`w-full sm:w-56`).
- Columns flow vertically on narrow screens (`grid-cols-1 md:grid-cols-2 xl:grid-cols-4`).

---

## 4. Authentication, Sessions & Security

1. **Password Hashing (`server/auth.ts`)**:
   - Uses Node's `crypto.scryptSync(password, salt, 64)` with a unique 16-byte random hex salt per user, stored as `<salt>:<derivedHex>`.
   - Verified in constant time using `crypto.timingSafeEqual`.
2. **Signed Stateless Session Tokens**:
   - Payload `{ uid, exp }` (7-day expiry) encoded as `base64url` and signed with HMAC-SHA256 using `SESSION_SECRET`.
   - Verified with `crypto.timingSafeEqual` on every authenticated API route (`requireAuth`) and WebSocket connection.
3. **Dual Transport + CSRF Mitigation**:
   - Sessions are stored in an `HttpOnly` cookie (`cadence_session`; `SameSite=None; Secure; Partitioned` over HTTPS, `SameSite=Lax` over local HTTP) and also returned as a Bearer token for client `Authorization` headers and `/ws?token=...`.
   - Mutating cookie-authenticated requests must pass `passesCsrfCheck` (`X-Requested-With: CadenceSPA` header or matching `Origin` host).
4. **Access Control**:
   - Every project, task, comment, and activity endpoint checks `isProjectMember(projectId, userId)` server-side and returns `403 Forbidden` if the authenticated user is not a member.
   - Notifications can only be listed or marked read by their owning `user_id`.
   - All SQLite queries use parameterized bindings (`?`) to prevent SQL injection.

---

## 5. Database Structure (SQLite)

The SQLite database lives at `data/cadence.db` with:
- `PRAGMA journal_mode = WAL;` (concurrent read/write performance)
- `PRAGMA foreign_keys = ON;` (strict referential integrity)

### Entity-Relationship Overview

```
users ──< project_members >── projects
  │                              │
  ├──< tasks (creator/assignee)  ├──< tasks
  ├──< comments                  │      ├──< comments
  ├──< notifications             │      └──< project_activities
  └──< project_activities        ├──< notifications
                                 └──< project_activities
```

### Table Definitions

#### 1. `users`
Stores registered workspace accounts.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | Format: `usr_<12-hex>` |
| `name` | `TEXT` | `NOT NULL` | Display name |
| `email` | `TEXT` | `UNIQUE NOT NULL` | Stored lowercase, trimmed |
| `role_title` | `TEXT` | `NOT NULL` | Job role (defaults to `'Team Member'`) |
| `avatar_url` | `TEXT` | Nullable | Optional image URL (`NULL` renders initials avatar) |
| `password_hash` | `TEXT` | `NOT NULL` | `scrypt` `<salt>:<hash>` |
| `is_demo` | `INTEGER` | `NOT NULL DEFAULT 0` | Legacy flag (always `0` for registered users) |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

#### 2. `projects`
Stores group project boards.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | Format: `prj_<12-hex>` |
| `name` | `TEXT` | `NOT NULL` | 2–60 characters |
| `key` | `TEXT` | `NOT NULL` | 2–6 uppercase alphanumeric prefix for task codes |
| `description` | `TEXT` | `NOT NULL DEFAULT ''` | Shown in board toolbar |
| `owner_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Project creator/owner |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

#### 3. `project_members`
Join table governing project access control and roles.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `project_id` | `TEXT` | `NOT NULL REFERENCES projects(id) ON DELETE CASCADE` | Part of composite PK |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Part of composite PK |
| `role` | `TEXT` | `NOT NULL DEFAULT 'member'` | `'owner'` or `'member'` |
| `joined_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |
| **Primary Key** | — | `(project_id, user_id)` | Prevents duplicate memberships |

#### 4. `tasks`
Stores board cards, workflow stage, ordering, and metadata.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | Format: `tsk_<12-hex>` |
| `project_id` | `TEXT` | `NOT NULL REFERENCES projects(id) ON DELETE CASCADE` | Parent project |
| `code` | `TEXT` | `NOT NULL` | Sequential per project (e.g., `CORE-1`) |
| `title` | `TEXT` | `NOT NULL` | 2–140 characters |
| `description` | `TEXT` | `NOT NULL DEFAULT ''` | Task details/notes |
| `status` | `TEXT` | `NOT NULL` | `'todo' \| 'in_progress' \| 'in_review' \| 'done'` |
| `priority` | `TEXT` | `NOT NULL` | `'low' \| 'medium' \| 'high' \| 'urgent'` |
| `position` | `INTEGER` | `NOT NULL` | Zero-based column sort index |
| `assignee_id` | `TEXT` | `REFERENCES users(id) ON DELETE SET NULL` | Nullable |
| `creator_id` | `TEXT` | `NOT NULL REFERENCES users(id)` | Task author |
| `due_date` | `TEXT` | Nullable | ISO date `YYYY-MM-DD` |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |
| `updated_at` | `TEXT` | `NOT NULL` | Updated on edits, moves, or new comments |

#### 5. `comments`
Stores threaded task discussion messages.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | Format: `cmt_<12-hex>` |
| `task_id` | `TEXT` | `NOT NULL REFERENCES tasks(id) ON DELETE CASCADE` | Parent task |
| `author_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Comment author |
| `body` | `TEXT` | `NOT NULL` | 1–2,000 characters |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

#### 6. `notifications`
Stores per-user personal alerts.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | Format: `ntf_<12-hex>` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | Recipient user |
| `actor_id` | `TEXT` | `REFERENCES users(id) ON DELETE SET NULL` | Triggering teammate |
| `project_id` | `TEXT` | `REFERENCES projects(id) ON DELETE CASCADE` | Related project |
| `task_id` | `TEXT` | `REFERENCES tasks(id) ON DELETE CASCADE` | Related task (nullable) |
| `type` | `TEXT` | `NOT NULL` | `'task_assigned' \| 'task_comment' \| 'task_moved' \| 'project_added' \| 'mention'` |
| `message` | `TEXT` | `NOT NULL` | Human-readable notification text |
| `is_read` | `INTEGER` | `NOT NULL DEFAULT 0` | `0` = unread, `1` = read |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

#### 7. `project_activities`
Stores the shared chronological project audit log.
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | Format: `act_<12-hex>` |
| `project_id` | `TEXT` | `NOT NULL REFERENCES projects(id) ON DELETE CASCADE` | Parent project |
| `actor_id` | `TEXT` | `REFERENCES users(id) ON DELETE SET NULL` | User performing action |
| `task_id` | `TEXT` | `REFERENCES tasks(id) ON DELETE SET NULL` | Preserves history if task is deleted |
| `task_code` | `TEXT` | Nullable | Snapshot of task code (e.g., `LC-1`) |
| `type` | `TEXT` | `NOT NULL` | `'project_created' \| 'task_created' \| 'task_moved' \| 'task_updated' \| 'task_deleted' \| 'comment_added' \| 'member_added'` |
| `summary` | `TEXT` | `NOT NULL` | Action description |
| `detail` | `TEXT` | Nullable | Stage name, task title, or comment snippet |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

**Index**:
- `idx_project_activities_project_created` on `project_activities(project_id, created_at DESC)` — ensures fast reverse-chronological per-project activity queries.

---

## 6. REST API Reference

All routes except `/api/health`, `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, and `/api/auth/session` require `requireAuth`.

### Health & Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server liveness check `{ ok, timestamp }` |
| `POST` | `/api/auth/register` | Public | Create user account `{ name, email, roleTitle, password }` |
| `POST` | `/api/auth/login` | Public | Authenticate `{ email, password }` |
| `POST` | `/api/auth/logout` | Public | Clear `cadence_session` cookie |
| `GET` | `/api/auth/session` | Public | Returns `{ authenticated, user, token }` (HTTP 200 even when signed out) |
| `GET` | `/api/auth/me` | Required | Returns current `{ user, token }` |
| `GET` | `/api/users` | Required | List all registered workspace users (for team invites) |

### Projects & Members
| Method | Endpoint | Auth & Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/projects` | Required | List all projects the user belongs to |
| `POST` | `/api/projects` | Required | Create project `{ name, key?, description, memberIds }` |
| `POST` | `/api/projects/:id/members` | Project Member | Add member `{ userId }` |
| `DELETE` | `/api/projects/:id/members/:memberId` | Owner (or self) | Remove member (owner cannot be removed) |
| `GET` | `/api/projects/:id/activity` | Project Member | Fetch latest 60 activity log entries |

### Tasks & Comments
| Method | Endpoint | Auth & Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/projects/:id/tasks` | Project Member | List all tasks in project ordered by `position` |
| `POST` | `/api/projects/:id/tasks` | Project Member | Create task `{ title, description, status, priority, assigneeId, dueDate }` |
| `PATCH` | `/api/tasks/:id` | Project Member | Partial update `{ title, description, status, priority, assigneeId, dueDate }` |
| `PATCH` | `/api/tasks/:id/move` | Project Member | Transactional drag/move `{ targetStatus, targetIndex? }` returning `{ task, tasks }` |
| `DELETE` | `/api/tasks/:id` | Project Member | Delete task & cascade comments |
| `GET` | `/api/tasks/:id/comments` | Project Member | List chronological comments on task |
| `POST` | `/api/tasks/:id/comments` | Project Member | Post comment `{ body }` + parse `@mentions` + emit notifications |

### Notifications
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Required | List latest 40 notifications for current user |
| `PATCH` | `/api/notifications/:id/read` | Required | Mark single notification as read |
| `POST` | `/api/notifications/read-all` | Required | Mark all current user notifications as read |

---

## 7. Real-Time WebSocket Protocol (`/ws`)

### Connection & Lifecycle
- The client connects via `ws://<host>/ws?token=<sessionToken>` (or `wss://` on HTTPS) using `useWorkspaceSocket` (`src/hooks/useWorkspaceSocket.ts`).
- When disconnected, the client automatically retries with exponential backoff (`1s` up to `10s`) and calls `onReconnect()` upon reconnecting to re-fetch authoritative projects, tasks, activity, comments, and notifications.

### Client $\rightarrow$ Server Messages
| `type` | Payload | Purpose |
| --- | --- | --- |
| `auth` | `{ type: 'auth', token: string }` | Re-authenticate an open socket connection |
| `project:join` | `{ type: 'project:join', projectId: string }` | Join a project room (verified with `isProjectMember`) and update presence |

### Server $\rightarrow$ Client Events
| `type` | Scope | Trigger |
| --- | --- | --- |
| `ws:authenticated` | Socket | Sent upon valid token authentication |
| `presence:update` | Active project room | Sent when members join/leave a project room (`onlineUserIds`) |
| `project:created` | Affected users | New project created |
| `project:updated` | Project members | Member added/removed or task count changed |
| `task:created` | Active project room | New task created |
| `task:updated` | Active project room | Task metadata/text edited |
| `task:moved` | Active project room | Task reordered or moved across stages (full normalized `tasks` array) |
| `task:deleted` | Active project room | Task deleted (`taskId`) |
| `comment:created` | Active project room | New comment added + updated `taskCommentCount` |
| `activity:created` | Active project room | New entry appended to project activity timeline |
| `notification:created` | Target user | Personal alert pushed to recipient across all open tabs |

---

## 8. Theming & CSS Variables Reference

Dark mode uses Tailwind v4's `@custom-variant dark (&:where(.dark, .dark *));` paired with semantic CSS variables defined in `src/index.css` under `:root` (Light) and `.dark` (Dark):

| CSS Variable | Light (`:root`) | Dark (`.dark`) | Usage |
| --- | --- | --- | --- |
| `--bg-canvas` | `#f8fafc` | `#090d16` | Page and board canvas background |
| `--bg-surface` | `#ffffff` | `#111827` | Sidebar, top bar, modals, task drawer, auth cards |
| `--bg-surface-elevated` | `#ffffff` | `#172033` | Task cards, notification popover, active tab pills |
| `--bg-surface-subtle` | `#f1f5f9` | `#1c263b` | Tab tracks, skeleton loaders, subtle containers |
| `--bg-surface-hover` | `#f1f5f9` | `#222f46` | Hover state for buttons and list rows |
| `--bg-column` | `#f1f5f9` | `#0e1422` | Kanban column track background |
| `--bg-input` | `#ffffff` | `#0b111e` | Form inputs, selects, textareas |
| `--bg-accent-soft` | `#eef2ff` | `rgba(99, 102, 241, 0.18)` | Active project item, unread notification tint |
| `--border-subtle` | `#e2e8f0` | `#233046` | Primary 1px hairline borders |
| `--border-divider` | `#f1f5f9` | `#1c273b` | List and card footer dividers |
| `--border-strong` | `#cbd5e1` | `#334460` | Form inputs and hover borders |
| `--text-primary` | `#0f172a` | `#f8fafc` | Headings, task titles, primary copy |
| `--text-secondary` | `#334155` | `#cbd5e1` | Body prose, labels, navigation items |
| `--text-muted` | `#64748b` | `#94a3b8` | Metadata, timestamps, task codes |
| `--accent-solid` | `#4338ca` | `#4f46e5` | Primary CTA buttons |
| `--accent-text` | `#4338ca` | `#a5b4fc` | Accent links, active keys, medium priority |

---

## 9. Project Structure & Scripts

```text
/
├── index.html                    # Entry HTML, Google Fonts, pre-paint theme script
├── metadata.json                 # App metadata (Cadence)
├── package.json                  # Dependencies and npm scripts
├── server.ts                     # Express REST API + Vite/static server + HTTP boot
├── manual.md                     # This manual
├── data/
│   └── cadence.db                # Auto-created SQLite database (WAL mode)
├── server/
│   ├── auth.ts                   # scrypt password hashing, HMAC tokens, cookies, CSRF
│   ├── db.ts                     # SQLite schema, transactions, queries & activity logs
│   └── ws.ts                     # WebSocket server (/ws), rooms, presence & broadcasts
└── src/
    ├── App.tsx                   # Root state, session bootstrap, WS reconciliation, theme
    ├── index.css                 # Tailwind v4 setup, @custom-variant dark, CSS variables
    ├── main.tsx                  # React DOM root mount
    ├── types.ts                  # Shared frontend/backend TypeScript interfaces
    ├── hooks/
    │   └── useWorkspaceSocket.ts # Reconnecting WebSocket client hook
    ├── lib/
    │   ├── api.ts                # Typed fetch wrapper with Bearer & CSRF headers
    │   ├── boardLogic.ts         # Pure task reordering, filtering, validation, mentions
    │   ├── boardLogic.test.ts    # Unit tests for boardLogic
    │   ├── theme.ts              # Pure theme resolution, toggling & synchronized DOM apply
    │   └── theme.test.ts         # Unit tests for theme helpers
    └── components/
        ├── AuthScreen.tsx        # Sign in & account registration screen
        ├── Avatar.tsx            # User avatar + initials fallback + online indicator
        ├── CreateProjectModal.tsx# New group project dialog + teammate selector
        ├── CreateTaskModal.tsx   # New task creation dialog
        ├── KanbanBoard.tsx       # 4-column drag-and-drop board + search/filters
        ├── ManageMembersModal.tsx# Add/remove project collaborators dialog
        ├── NotificationPopover.tsx# Personal notifications menu
        ├── Sidebar.tsx           # Projects & Activity tabs + team roster + footer
        ├── TaskDetailDrawer.tsx  # Slide-over task editor, metadata & comments
        ├── ThemeToggle.tsx       # Accessible Light/Dark switcher button
        └── TopBar.tsx            # Breadcrumbs, sync indicator, actions & theme toggle
```
