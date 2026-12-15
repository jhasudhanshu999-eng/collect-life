import { useMemo, useState } from 'react';
import {
  formatExplicitDeadlineDate,
  getChallengeDeadlineMeta,
  sanitizeExternalUrl,
} from '../logic/challengesFilter.js';
import { getDaysLeft } from '../logic/matcher.js';
import { downloadIcsCalendar } from '../utils/icsExport.js';
import { IconBell, IconCalendar, IconDownload, IconPlus, IconTrash } from './Icons.jsx';

/**
 * To-Do List & Reminders manager with pure client-side .ics Calendar Export,
 * 3-day Urgent Reminder Banner, and local deadline digest preference link.
 */
export default function TodosView({
  todos = [],
  urgentAlerts = [],
  user,
  onAddTodo,
  onToggleTodo,
  onDeleteTodo,
  onOpenSettings,
  onToast,
}) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-02');
  const [priority, setPriority] = useState('high');
  const [category, setCategory] = useState('Application');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'pending' | 'urgent' | 'completed'

  const filteredTodos = useMemo(() => {
    return [...todos]
      .sort((a, b) => {
        if (Boolean(a.completed) !== Boolean(b.completed)) {
          return a.completed ? 1 : -1;
        }
        return String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'));
      })
      .filter((t) => {
        if (filterMode === 'pending') return !t.completed;
        if (filterMode === 'completed') return Boolean(t.completed);
        if (filterMode === 'urgent') {
          if (t.completed) return false;
          const d = getDaysLeft(t.dueDate);
          return d !== null && d >= 0 && d <= 3;
        }
        return true;
      });
  }, [todos, filterMode]);

  function handleSubmit(e) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onAddTodo({
      title: clean,
      dueDate,
      priority,
      category,
    });
    setTitle('');
  }

  function exportAllPendingIcs() {
    const pending = todos.filter((t) => !t.completed && t.dueDate);
    if (pending.length === 0) {
      onToast?.('No dated pending tasks to export');
      return;
    }
    downloadIcsCalendar(pending, 'collect-life-todos.ics');
    onToast?.(`Exported ${pending.length} reminder${pending.length === 1 ? '' : 's'} (.ics)`);
  }

  function exportSingleIcs(todo) {
    downloadIcsCalendar([todo], `${todo.title.slice(0, 32).replace(/[^a-z0-9]+/gi, '-')}.ics`);
    onToast?.('Calendar event (.ics) downloaded');
  }

  const snsEnabled = Boolean(user?.settings?.snsDigestEnabled);

  return (
    <div className="view-stack">
      {/* 3-Day Urgent Reminder Banner (Strict 1:1 count = listed items) */}
      {urgentAlerts.length > 0 && (
        <div className="urgent-reminder-banner" role="status">
          <div className="urgent-reminder-left">
            <span className="urgent-bell-pill">
              <IconBell size={14} />
              <span className="mono-num">{urgentAlerts.length} DUE &le; 3 DAYS</span>
            </span>
            <div className="urgent-list-inline">
              <strong>
                {urgentAlerts.length} deadline{urgentAlerts.length === 1 ? '' : 's'} within 3 days:
              </strong>{' '}
              <span>
                {urgentAlerts
                  .map(
                    (a) =>
                      `${a.title} (${a.daysLeft === 0 ? 'Closes today' : `${a.daysLeft}d left`} · ${formatExplicitDeadlineDate(a.dueDate) || a.dueDate})`
                  )
                  .join(' · ')}
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={exportAllPendingIcs}>
            <IconDownload size={14} />
            Export .ics
          </button>
        </div>
      )}

      {/* Local Deadline Digest Status Card */}
      <section className="surface-card todo-top-bar">
        <div>
          <span className="kicker-text">Reminders &amp; Calendar Sync (Local)</span>
          <h2 className="editorial-serif-sub">To-Do List &amp; Deadline Tracker</h2>
          <p className="muted-copy">
            Export any deadline directly to Google/Apple Calendar via client-side <code>.ics</code> files.
            Digest Preference: <strong>{snsEnabled ? `Saved (${user?.settings?.snsEmail || user?.email})` : 'Optional (Configure in Settings)'}</strong>.
          </p>
        </div>
        <div className="todo-top-actions">
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={onOpenSettings}>
            <IconBell size={14} />
            Alert Settings
          </button>
          <button type="button" className="btn btn-primary btn-pill btn-sm" onClick={exportAllPendingIcs}>
            <IconDownload size={14} />
            Export All Pending (.ics)
          </button>
        </div>
      </section>

      {/* Add New Task Form */}
      <form className="surface-card todo-add-form" onSubmit={handleSubmit}>
        <div className="todo-form-grid">
          <div className="field-group todo-title-input">
            <label htmlFor="todo-title">New Task or Deadline</label>
            <input
              id="todo-title"
              type="text"
              placeholder="e.g., Submit SIH idea deck & upload Bonafide Certificate"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="todo-date">Due Date</label>
            <input
              id="todo-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label htmlFor="todo-priority">Priority</label>
            <select
              id="todo-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="todo-cat">Category</label>
            <select
              id="todo-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="Application">Application</option>
              <option value="Scholarships">Scholarships</option>
              <option value="Course">Free Course</option>
              <option value="Documents">Documents</option>
            </select>
          </div>
        </div>

        <button type="submit" className="btn btn-primary btn-pill btn-sm">
          <IconPlus size={14} />
          Add Task
        </button>
      </form>

      {/* Filter Tabs */}
      <div className="pill-tabs" role="tablist" aria-label="To-Do filters">
        {[
          { id: 'all', label: `All (${todos.length})` },
          { id: 'pending', label: `Pending (${todos.filter((t) => !t.completed).length})` },
          { id: 'urgent', label: 'Due Within 3 Days' },
          { id: 'completed', label: `Completed (${todos.filter((t) => t.completed).length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filterMode === tab.id}
            className={filterMode === tab.id ? 'filter-pill filter-pill-active' : 'filter-pill'}
            onClick={() => setFilterMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      {filteredTodos.length === 0 ? (
        <div className="surface-card empty-state-card">
          <h3>No tasks in this view</h3>
          <p className="muted-copy">
            Add a custom reminder above or click &ldquo;Add to To-Do / Set Reminder&rdquo; inside any opportunity drawer.
          </p>
        </div>
      ) : (
        <div className="todo-list">
          {filteredTodos.map((todo) => {
            const meta = getChallengeDeadlineMeta(todo.dueDate);
            const safeLink = sanitizeExternalUrl(todo.url);
            return (
              <div
                key={todo.id}
                className={todo.completed ? 'surface-card todo-row todo-row-done' : 'surface-card todo-row'}
              >
                <label className="todo-check-label">
                  <input
                    type="checkbox"
                    checked={Boolean(todo.completed)}
                    onChange={() => onToggleTodo(todo.id)}
                  />
                  <span className="todo-main-copy">
                    <strong>{todo.title}</strong>
                    <small className="todo-meta-line">
                      <span className={`priority-tag priority-${todo.priority || 'medium'}`}>
                        {todo.priority || 'medium'}
                      </span>
                      <span>{todo.category || 'Task'}</span>
                      {todo.dueDate && (
                        <span className={meta.isSoonThreeDays && !todo.completed ? 'mono-num urgent-text' : 'mono-num'}>
                          <IconCalendar size={12} /> {meta.text}
                        </span>
                      )}
                    </small>
                  </span>
                </label>

                <div className="todo-row-actions">
                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-pill btn-sm"
                    >
                      Link &#8599;
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-pill btn-sm"
                    title="Export .ics to Google/Apple Calendar"
                    onClick={() => exportSingleIcs(todo)}
                  >
                    <IconDownload size={13} />
                    .ics
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Delete task ${todo.title}`}
                    onClick={() => onDeleteTodo(todo.id)}
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
