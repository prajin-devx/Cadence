# Cadence

> A real-time collaborative project and task workspace built with **React**, **TypeScript**, **Express**, **WebSockets**, and **SQLite**.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel&logoColor=white)](https://cadence-ecru-theta.vercel.app)
[![Backend](https://img.shields.io/badge/Backend-Railway-0B0D0E?logo=railway&logoColor=white)](https://cadence-production-96c249b4.up.railway.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2F7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WebSocket](https://img.shields.io/badge/Realtime-WebSockets-4f46e5)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
[![License: MIT](https://img.shields.io/badge/License-MIT-4f46e5.svg)](./LICENSE)

Cadence helps teams plan and track work on shared Kanban boards with live updates, comments, mentions, notifications, and activity visibility.

**Live Demo:** [cadence-ecru-theta.vercel.app](https://cadence-ecru-theta.vercel.app) · **Backend API:** [cadence-production-96c249b4.up.railway.app](https://cadence-production-96c249b4.up.railway.app) · **Repo:** [prajin-devx/Cadence](https://github.com/prajin-devx/Cadence)

## Screenshots

| Project Board | Activity / Collaboration |
|---|---|
| ![Cadence Board](docs/screenshots/board.jpg) | ![Cadence Activity](docs/screenshots/activity.jpg) |

## Highlights

- **Collaborative Kanban boards** — organize work across To Do, In Progress, In Review, and Done with drag-and-drop task flow.
- **Task management** — create and manage tasks with priorities, assignees, due dates, descriptions, and status updates.
- **Real-time synchronization** — WebSocket-powered live updates for task changes, project activity, and collaboration events.
- **Comments, mentions & notifications** — threaded task comments with @mentions and notification delivery for relevant team events.
- **Presence & activity feed** — see who’s online and track project changes through a live activity timeline.
- **Typed, tested board logic** — deterministic task/board behavior backed by TypeScript and automated tests.

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS 4 | Fast, typed SPA with modern UI and responsive layout |
| UI/Motion | Lucide React, Motion | Icons and smooth interface interactions |
| Backend | Node.js, Express 4, `tsx` | REST API, app server, development/runtime orchestration |
| Realtime | `ws` (WebSockets) | Live board sync, presence, notifications, activity events |
| Database | SQLite via `better-sqlite3` | Persistent users, projects, tasks, comments, notifications, activity |
| Testing/Quality | TypeScript, `tsx --test`, Prettier | Type safety, logic tests, consistent formatting |
| Deployment | Vercel + Railway | Frontend hosting + always-on backend/WebSocket service |

## Architecture

```text
Browser (React SPA on Vercel)
        │
        ├── REST /api/*  ───────► Express API (Railway)
        │                          ├── Auth & project/task routes
        │                          ├── Comments / mentions / notifications
        │                          └── SQLite (better-sqlite3)
        │
        └── WebSocket (ws) ─────► Realtime event broker
                                   ├── Task/project/activity broadcasts
                                   ├── Presence updates
                                   └── Notification delivery
```

### Backend Process

1. **Authentication** — users sign in/register through REST endpoints; the server validates requests and manages session/token-based access.
2. **Project & task APIs** — Express routes handle project creation, membership, task CRUD, comments, and notifications.
3. **SQLite persistence** — `better-sqlite3` stores users, projects, memberships, tasks, comments, notifications, and activity records.
4. **Board logic** — task ordering/filtering/validation logic is implemented in typed modules and covered by tests.
5. **Realtime broadcasting** — when state changes, the server emits WebSocket events so connected clients update instantly.
6. **Presence & notifications** — online users are tracked, and mention/task/comment events generate notifications and activity entries.

## Getting Started

### Prerequisites

- **Node.js 20+** (recommended)
- **npm**

### Installation

```bash
git clone https://github.com/prajin-devx/Cadence.git
cd Cadence
npm install
```

### Environment Variables

Copy the example file and configure as needed:

```bash
cp .env.example .env
```

`.env.example`:

```env
# GEMINI_API_KEY: Required for Gemini AI API calls (if used in your environment).
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# APP_URL: The URL where this app is hosted.
APP_URL="MY_APP_URL"
```

> Note: Local development may work without all optional integrations depending on the features you use.

### Run Locally

```bash
# Start development server
npm run dev

# Type check
npm run lint

# Run tests
npm test

# Production build
npm run build

# Start production server (after build/config as needed)
npm start
```

## Project Structure

```text
.
├── src/
│   ├── components/       # UI components (board, task views, panels, etc.)
│   ├── hooks/            # Custom React hooks
│   ├── lib/              # Board logic, utilities, tests
│   ├── App.tsx           # Main frontend application
│   ├── main.tsx          # Frontend entry point
│   └── types.ts          # Shared frontend types
├── server/               # Server-side modules/helpers
├── docs/
│   └── screenshots/      # README screenshots
├── server.ts             # Express + WebSocket server entry
├── index.html
├── vite.config.ts
├── vercel.json           # Vercel build/rewrite config
├── .env.example
└── package.json
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Run the app/server in development mode |
| `npm run build` | Build the frontend with Vite |
| `npm run start` | Start the production server |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run TypeScript type checking |
| `npm test` | Run board/theme logic tests |

## Deployment

- **Frontend:** [Vercel](https://vercel.com) (Vite build, `dist` output).
- **Backend:** [Railway](https://railway.app) running the Express + WebSocket server.
- **Routing:** Vercel rewrites `/api/*` to the Railway backend (see `vercel.json`).

## Author

**Shanmuga Prajin R**  
Internship Project — Task 2 (Cadence)

- GitHub: [@prajin-devx](https://github.com/prajin-devx)
- Project: [Cadence](https://github.com/prajin-devx/Cadence)

## License

This project is licensed under the [MIT License](./LICENSE).
