import { useMemo, useState, type DragEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  MessageSquare,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  BOARD_COLUMNS,
  filterTasks,
  formatDueDate,
} from '../lib/boardLogic';
import { Avatar } from './Avatar';
import { PriorityBadge } from './PriorityBadge';
import type { Project, Task, TaskPriority, TaskStatus } from '../types';

interface KanbanBoardProps {
  project: Project;
  tasks: Task[];
  loading: boolean;
  onSelectTask: (task: Task) => void;
  onMoveTask: (taskId: string, targetStatus: TaskStatus, targetIndex?: number) => void;
  onOpenCreateTask: (initialStatus: TaskStatus) => void;
}

export function KanbanBoard({
  project,
  tasks,
  loading,
  onSelectTask,
  onMoveTask,
  onOpenCreateTask,
}: KanbanBoardProps) {
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);

  const memberMap = useMemo(() => {
    const map = new Map(project.members.map((m) => [m.userId, m]));
    return map;
  }, [project.members]);

  const filteredTasks = useMemo(
    () =>
      filterTasks(tasks, {
        search,
        assigneeId: assigneeFilter,
        priority: priorityFilter,
      }),
    [tasks, search, assigneeFilter, priorityFilter]
  );

  const tasksByColumn = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      todo: [],
      in_progress: [],
      in_review: [],
      done: [],
    };
    for (const task of filteredTasks) {
      grouped[task.status]?.push(task);
    }
    for (const col of BOARD_COLUMNS) {
      grouped[col.id].sort((a, b) => a.position - b.position);
    }
    return grouped;
  }, [filteredTasks]);

  const hasActiveFilters =
    search.trim().length > 0 || assigneeFilter !== 'all' || priorityFilter !== 'all';

  const handleDragStart = (e: DragEvent<HTMLElement>, taskId: string) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverStatus(null);
    setDragOverTaskId(null);
  };

  const handleColumnDragOver = (e: DragEvent<HTMLElement>, status: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverStatus !== status) {
      setDragOverStatus(status);
    }
  };

  const handleColumnDrop = (e: DragEvent<HTMLElement>, status: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    if (!taskId) return;

    const columnTasks = tasksByColumn[status];
    let targetIndex = columnTasks.length;

    if (dragOverTaskId) {
      const idx = columnTasks.findIndex((t) => t.id === dragOverTaskId);
      if (idx !== -1) {
        targetIndex = idx;
      }
    }

    onMoveTask(taskId, status, targetIndex);
    handleDragEnd();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Project summary & Filter toolbar */}
      <div className="px-4 sm:px-6 py-4 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[var(--text-muted)] truncate">
            {project.description || 'Shared workspace board for coordinating team deliverables.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
          <div className="relative w-full sm:w-56">
            <Search
              className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="board-search" className="sr-only">
              Search tasks
            </label>
            <input
              id="board-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or codes..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input-subtle)] pl-9 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:bg-[var(--bg-input)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex-1 sm:flex-initial">
            <label htmlFor="filter-assignee" className="sr-only">
              Filter by assignee
            </label>
            <select
              id="filter-assignee"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">All assignees</option>
              <option value="unassigned">Unassigned</option>
              {project.members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 sm:flex-initial">
            <label htmlFor="filter-priority" className="sr-only">
              Filter by priority
            </label>
            <select
              id="filter-priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] focus:border-[var(--accent-solid)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">All priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setAssigneeFilter('all');
                setPriorityFilter('all');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Kanban Columns */}
      <div className="flex-1 overflow-x-auto overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {BOARD_COLUMNS.map((col) => (
              <div
                key={col.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-column)] p-3 space-y-3"
              >
                <div className="h-5 w-28 rounded bg-[var(--bg-surface-subtle)] animate-pulse" />
                <div className="h-24 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] animate-pulse" />
                <div className="h-24 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start min-h-[420px]">
            {BOARD_COLUMNS.map((col) => {
              const colTasks = tasksByColumn[col.id];
              const isDropTarget = dragOverStatus === col.id;
              const nextCol =
                BOARD_COLUMNS[BOARD_COLUMNS.findIndex((c) => c.id === col.id) + 1] ?? null;

              return (
                <section
                  key={col.id}
                  data-testid={`column-${col.id}`}
                  aria-label={`${col.label} column`}
                  onDragOver={(e) => handleColumnDragOver(e, col.id)}
                  onDrop={(e) => handleColumnDrop(e, col.id)}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDragOverStatus((prev) => (prev === col.id ? null : prev));
                    }
                  }}
                  className={`rounded-xl border p-3 transition-colors flex flex-col gap-2.5 min-h-[260px] ${
                    isDropTarget
                      ? 'border-[var(--accent-border)] bg-[var(--bg-accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-column)]'
                  }`}
                >
                  {/* Column Header */}
                  <div className="flex items-center justify-between px-1 py-0.5">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {col.label}
                      </h2>
                      <span
                        data-testid={`column-count-${col.id}`}
                        className="font-mono text-xs text-[var(--text-muted)] tabular-nums"
                      >
                        {colTasks.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCreateTask(col.id)}
                      aria-label={`Add task to ${col.label}`}
                      title={`Add task to ${col.label}`}
                      className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--accent-text)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Cards List */}
                  <div className="space-y-2.5 flex-1">
                    {colTasks.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/40 px-3 py-6 text-center">
                        <p className="text-xs text-[var(--text-muted)]">
                          {hasActiveFilters
                            ? 'No matching tasks in this stage.'
                            : `No tasks in ${col.label}. Drag a card here or add one.`}
                        </p>
                      </div>
                    ) : (
                      colTasks.map((task) => {
                        const assignee = task.assigneeId
                          ? memberMap.get(task.assigneeId) ?? null
                          : null;
                        const dueInfo = formatDueDate(task.dueDate);
                        const isDragging = draggedTaskId === task.id;
                        const isHoveredDrop =
                          dragOverTaskId === task.id && draggedTaskId !== task.id;

                        return (
                          <article
                            key={task.id}
                            data-testid={`task-card-${task.id}`}
                            draggable
                            onDragStart={(e) => handleDragStart(e, task.id)}
                            onDragEnd={handleDragEnd}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverTaskId !== task.id) {
                                setDragOverTaskId(task.id);
                              }
                            }}
                            className={`group rounded-lg border bg-[var(--bg-surface-elevated)] p-3.5 transition-all cursor-grab active:cursor-grabbing ${
                              isDragging
                                ? 'opacity-50 border-[var(--accent-border)]'
                                : isHoveredDrop
                                  ? 'border-[var(--accent-solid)] ring-2 ring-indigo-500/20'
                                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            {/* Top metadata line: task code + colored priority badge */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-xs font-medium text-[var(--text-muted)] shrink-0">
                                  {task.code}
                                </span>
                                <PriorityBadge priority={task.priority} />
                              </div>

                              {nextCol && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onMoveTask(task.id, nextCol.id);
                                  }}
                                  aria-label={`Move ${task.code} to ${nextCol.label}`}
                                  title={`Move to ${nextCol.label}`}
                                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent-text)] hover:bg-[var(--bg-accent-soft)] transition-opacity"
                                >
                                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>

                            {/* Primary clickable task title */}
                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className="mt-2 block w-full text-left font-medium text-sm leading-snug text-[var(--text-primary)] hover:text-[var(--accent-text)] focus-visible:outline-none focus-visible:underline"
                            >
                              {task.title}
                            </button>

                            {/* Bottom metadata row: due date, comment count, assignee */}
                            <div className="mt-3 pt-2.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {dueInfo && (
                                  <span
                                    className={`inline-flex items-center gap-1 tabular-nums whitespace-nowrap ${
                                      dueInfo.isOverdue && task.status !== 'done'
                                        ? 'text-red-700 dark:text-red-400 font-medium'
                                        : 'text-[var(--text-muted)]'
                                    }`}
                                  >
                                    <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>{dueInfo.label}</span>
                                  </span>
                                )}
                                <span
                                  className="inline-flex items-center gap-1 tabular-nums"
                                  title={`${task.commentCount} ${task.commentCount === 1 ? 'comment' : 'comments'}`}
                                >
                                  <MessageSquare
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{task.commentCount}</span>
                                </span>
                              </div>

                              {assignee ? (
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Avatar
                                    name={assignee.name}
                                    avatarUrl={assignee.avatarUrl}
                                    size="xs"
                                  />
                                  <span className="text-xs text-[var(--text-secondary)] truncate max-w-[90px]">
                                    {assignee.name.split(' ')[0]}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-[var(--text-muted)]">Unassigned</span>
                              )}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>

                  {/* Quick footer add button */}
                  <button
                    type="button"
                    onClick={() => onOpenCreateTask(col.id)}
                    className="w-full py-1.5 px-2 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add task</span>
                  </button>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
