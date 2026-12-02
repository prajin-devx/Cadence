import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { verifySessionToken } from './auth';
import { isProjectMember } from './db';
import type { WsServerEvent } from '../src/types';

interface ClientMeta {
  userId: string;
  projectId: string | null;
  isAlive: boolean;
}

const clients = new Map<WebSocket, ClientMeta>();
let activeWss: WebSocketServer | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

function sendSafe(ws: WebSocket, event: WsServerEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(event));
  }
}

export function broadcastPresence(projectId: string | null): void {
  if (!projectId) return;
  const onlineSet = new Set<string>();
  for (const meta of clients.values()) {
    if (meta.projectId === projectId) {
      onlineSet.add(meta.userId);
    }
  }
  const event: WsServerEvent = {
    type: 'presence:update',
    projectId,
    onlineUserIds: Array.from(onlineSet),
  };
  for (const [ws, meta] of clients.entries()) {
    if (meta.projectId === projectId) {
      sendSafe(ws, event);
    }
  }
}

export function broadcastToProject(projectId: string, event: WsServerEvent): void {
  for (const [ws, meta] of clients.entries()) {
    if (meta.projectId === projectId) {
      sendSafe(ws, event);
    }
  }
}

export function sendToUser(userId: string, event: WsServerEvent): void {
  for (const [ws, meta] of clients.entries()) {
    if (meta.userId === userId) {
      sendSafe(ws, event);
    }
  }
}

export function attachWebSocketServer(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  activeWss = wss;

  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
  }
  heartbeatTimer = setInterval(() => {
    for (const [ws, meta] of clients.entries()) {
      if (!meta.isAlive) {
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      ws.ping();
    }
  }, 30_000);
  heartbeatTimer.unref?.();

  server.on('upgrade', (request, socket, head) => {
    try {
      const host = request.headers.host || 'localhost:3000';
      const url = new URL(request.url || '/', `http://${host}`);
      if (url.pathname !== '/ws') {
        // Leave non-/ws upgrades (if any) untouched
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, _request: any, url: URL) => {
    const tokenParam = url.searchParams.get('token');
    const initialUserId = verifySessionToken(tokenParam);

    if (initialUserId) {
      clients.set(ws, { userId: initialUserId, projectId: null, isAlive: true });
      sendSafe(ws, { type: 'ws:authenticated', userId: initialUserId });
    }

    ws.on('pong', () => {
      const meta = clients.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      const currentMeta = clients.get(ws);
      if (currentMeta) currentMeta.isAlive = true;

      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg?.type === 'auth' && typeof msg.token === 'string') {
        const uid = verifySessionToken(msg.token);
        if (!uid) {
          ws.close(4001, 'Unauthorized');
          return;
        }
        const prev = clients.get(ws);
        clients.set(ws, { userId: uid, projectId: prev?.projectId ?? null, isAlive: true });
        sendSafe(ws, { type: 'ws:authenticated', userId: uid });
        return;
      }

      const meta = clients.get(ws);
      if (!meta) return;

      if (msg?.type === 'project:join' && typeof msg.projectId === 'string') {
        if (!isProjectMember(msg.projectId, meta.userId)) return;
        const prevProject = meta.projectId;
        meta.projectId = msg.projectId;
        if (prevProject && prevProject !== msg.projectId) {
          broadcastPresence(prevProject);
        }
        broadcastPresence(msg.projectId);
      }
    });

    ws.on('close', () => {
      const meta = clients.get(ws);
      clients.delete(ws);
      if (meta?.projectId) {
        broadcastPresence(meta.projectId);
      }
    });
  });
}

export function closeWebSocketServer(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  for (const ws of clients.keys()) {
    try {
      ws.close(1001, 'Server shutting down');
    } catch {
      ws.terminate();
    }
  }
  clients.clear();
  if (activeWss) {
    activeWss.close();
    activeWss = null;
  }
}
