import { useEffect, useMemo, useRef, useState } from 'react';
import { IconSearch, IconSparkles, IconX } from './Icons.jsx';

const QUICK_ROUTES = [
  { id: 'dashboard', label: 'Dashboard — Main Hub', hint: 'Overview & Spotlight' },
  { id: 'scholarships', label: 'Scholarships for Students in Need', hint: '6-rule match + docs' },
  { id: 'vacancies', label: 'Job Vacancies & Internships', hint: 'Student & fresher openings' },
  { id: 'challenges', label: 'Events & Competitions', hint: 'Hackathons, Art, Robotics, Case' },
  { id: 'courses', label: 'Free Skill Courses', hint: 'NPTEL, Coursera, CS50, freeCodeCamp' },
  { id: 'gallery', label: 'My Gallery', hint: 'Upload & manage your saved photos' },
  { id: 'saves', label: 'My Saves & Pipeline', hint: 'Favorites, Bookmarks & Stages' },
  { id: 'todos', label: 'To-Do List & .ics Reminders', hint: 'Tasks & calendar export' },
  { id: 'profile', label: 'Account & Profile', hint: 'Resume PDF & Credentials' },
];

/**
 * Global Cmd/Ctrl+K Command Palette & Quick Search Modal.
 */
export default function CommandPaletteModal({
  isOpen,
  ranked,
  todos = [],
  onSelectRoute,
  onOpenItem,
  onOpenChat,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 20);

    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const routes = QUICK_ROUTES.filter(
      (r) => !q || r.label.toLowerCase().includes(q) || r.hint.toLowerCase().includes(q)
    );

    const allOpportunities = [
      ...(ranked.scholarships || []),
      ...(ranked.challenges || []),
      ...(ranked.courses || []),
    ];

    const matchedItems = q
      ? allOpportunities
          .filter((item) => {
            const text = [
              item.name,
              item.title,
              item.provider,
              item.organizer,
              item.platform,
              item.subcategory,
              ...(item.skills || []),
              ...(item.tags || []),
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase();
            return text.includes(q);
          })
          .slice(0, 8)
      : allOpportunities.slice(0, 5);

    const matchedTodos = q
      ? todos.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 3)
      : [];

    return { routes, matchedItems, matchedTodos };
  }, [query, ranked, todos]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel command-modal" role="dialog" aria-modal="true" aria-label="Quick command search">
        <div className="command-input-row">
          <IconSearch size={17} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Jump to scholarships, NPTEL courses, internships, or pages..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close quick search">
            <IconX size={16} />
          </button>
        </div>

        <div className="command-results">
          <div className="command-group-label">Navigation &amp; Tools</div>
          {results.routes.slice(0, 5).map((r) => (
            <button
              key={r.id}
              type="button"
              className="command-row"
              onClick={() => {
                onSelectRoute(r.id);
                onClose();
              }}
            >
              <strong>{r.label}</strong>
              <span className="command-hint">{r.hint}</span>
            </button>
          ))}
          <button
            type="button"
            className="command-row"
            onClick={() => {
              onOpenChat();
              onClose();
            }}
          >
            <strong>
              <IconSparkles size={13} /> Open AI Study &amp; Opportunity Guide
            </strong>
            <span className="command-hint">Shortcut ⌘J</span>
          </button>

          {results.matchedItems.length > 0 && (
            <>
              <div className="command-group-label">
                {query ? 'Matching Opportunities & Courses' : 'Top Ranked for You'}
              </div>
              {results.matchedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="command-row"
                  onClick={() => {
                    onOpenItem(item);
                    onClose();
                  }}
                >
                  <span className="command-item-main">
                    <span className="match-badge mono-num">{item.matchScore}%</span>
                    <strong>{item.name || item.title}</strong>
                  </span>
                  <span className="command-hint">{item.platform || item.provider || item.organizer}</span>
                </button>
              ))}
            </>
          )}

          {results.matchedTodos.length > 0 && (
            <>
              <div className="command-group-label">Matching To-Dos</div>
              {results.matchedTodos.map((todo) => (
                <button
                  key={todo.id}
                  type="button"
                  className="command-row"
                  onClick={() => {
                    onSelectRoute('todos');
                    onClose();
                  }}
                >
                  <strong>{todo.title}</strong>
                  <span className="command-hint mono-num">{todo.dueDate || 'Task'}</span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
