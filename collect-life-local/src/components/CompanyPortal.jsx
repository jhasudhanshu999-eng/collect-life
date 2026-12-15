import { useState } from 'react';
import { CHALLENGE_CATEGORIES } from '../config/challengeCategories.js';
import {
  IconArrowUpRight,
  IconBriefcase,
  IconCheck,
  IconMoon,
  IconPlus,
  IconSun,
  IconTrash,
} from './Icons.jsx';

export default function CompanyPortal({
  user,
  listings = [],
  theme,
  onToggleTheme,
  onPublishListing,
  onDeleteListing,
  onOpenStudentFeedPreview,
  onSignOut,
}) {
  const companyName =
    user?.companyProfile?.companyName || user?.profile?.fullName || 'Partner Organization';
  const [kind, setKind] = useState('vacancy');
  const [category, setCategory] = useState('coding-programming');
  const [title, setTitle] = useState('');
  const [reward, setReward] = useState('₹25,000/month stipend');
  const [mode, setMode] = useState('Hybrid');
  const [location, setLocation] = useState('Bengaluru / Remote India');
  const [deadline, setDeadline] = useState('2026-12-20');
  const [tagsText, setTagsText] = useState('React, Cloud, Internship');
  const [description, setDescription] = useState('');
  const [applyUrl, setApplyUrl] = useState(user?.companyProfile?.website || 'https://apply.example.com');
  const [publishing, setPublishing] = useState(false);
  const [banner, setBanner] = useState('');

  const myListings = listings.filter(
    (item) => !item.postedByEmail || item.postedByEmail === user?.email
  );

  async function handlePublish(e) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setBanner('Please fill in both an Opportunity Title and Description.');
      return;
    }
    setPublishing(true);
    setBanner('');
    try {
      await onPublishListing({
        kind,
        category,
        title: title.trim(),
        organizer: companyName,
        companyName,
        postedByEmail: user?.email || '',
        reward: reward.trim(),
        mode,
        location: location.trim(),
        deadline,
        tags: tagsText,
        description: description.trim(),
        applyUrl: applyUrl.trim(),
      });
      setTitle('');
      setDescription('');
      setBanner(`Published "${title.trim()}" directly into the live student feed!`);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="role-portal-shell">
      <header className="mindly-navbar">
        <div className="mindly-brand">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-word">collect-life°</span>
          <span className="role-badge-pill">Company Recruiter Portal</span>
        </div>
        <div className="role-header-actions">
          <button
            type="button"
            className="mindly-icon-btn"
            onClick={onToggleTheme}
            title="Toggle Light / Dark theme"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
          </button>
          <button type="button" className="secondary-btn small" onClick={onOpenStudentFeedPreview}>
            View Live Student Feed <IconArrowUpRight size={13} />
          </button>
          <button type="button" className="mindly-cta-pill" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </header>

      <main className="role-portal-main">
        <section className="role-hero-card">
          <div>
            <span className="eyebrow">
              <IconBriefcase size={13} /> Campus Hiring & Opportunity Publishing
            </span>
            <h1>{companyName}</h1>
            <p className="muted">
              Recruiter: <strong>{user?.companyProfile?.recruiterName || user?.profile?.fullName}</strong> (
              {user?.companyProfile?.recruiterRole || 'Campus Hiring'}) · {user?.companyProfile?.workEmail || user?.email}
              {user?.companyProfile?.industry ? ` · ${user.companyProfile.industry}` : ''}
            </p>
          </div>
          <div className="router-status-box">
            <span className="small muted">Active Live Posts</span>
            <strong>{myListings.length} Published to Students</strong>
          </div>
        </section>

        {banner && (
          <div className="banner-note" role="status">
            <IconCheck size={15} /> {banner}
          </div>
        )}

        <div className="role-two-col">
          <section className="portal-panel">
            <h2>Publish New Student Opportunity</h2>
            <p className="muted small">
              Vacancies, Hackathons, and Sponsored Grants posted here appear immediately inside students'
              Scholarships, Challenges, and Job Vacancies feeds.
            </p>

            <form onSubmit={handlePublish} className="ob-form-grid" style={{ marginTop: 14 }}>
              <label className="ob-label">
                <span>Opportunity Type</span>
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="vacancy">Internship / Job Vacancy</option>
                  <option value="competition">Hackathon / Competition</option>
                  <option value="scholarship">Sponsored Scholarship / Grant</option>
                </select>
              </label>

              <label className="ob-label">
                <span>Field Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CHALLENGE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ob-label ob-span-2">
                <span>Opportunity Title *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cloud Engineering Summer Intern 2027"
                  required
                />
              </label>

              <label className="ob-label">
                <span>Stipend / Prize / Scholarship Award</span>
                <input
                  type="text"
                  value={reward}
                  onChange={(e) => setReward(e.target.value)}
                  placeholder="e.g. ₹35,000/month or ₹1,00,000 prize pool"
                />
              </label>

              <label className="ob-label">
                <span>Application Deadline</span>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </label>

              <label className="ob-label">
                <span>Mode</span>
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Online">Remote / Online</option>
                  <option value="Offline">On-site / Campus</option>
                </select>
              </label>

              <label className="ob-label">
                <span>Location</span>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Bengaluru / Pan-India"
                />
              </label>

              <label className="ob-label">
                <span>Skills / Tags (Comma separated)</span>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="React, AWS, Python"
                />
              </label>

              <label className="ob-label">
                <span>Application Link</span>
                <input
                  type="url"
                  value={applyUrl}
                  onChange={(e) => setApplyUrl(e.target.value)}
                  placeholder="https://careers.yourcompany.com/..."
                />
              </label>

              <label className="ob-label ob-span-2">
                <span>Role / Competition / Grant Details *</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe eligibility, selection process, skills needed, and student benefits..."
                  required
                />
              </label>

              <div className="ob-span-2">
                <button type="submit" className="primary-btn" disabled={publishing}>
                  <IconPlus size={15} /> {publishing ? 'Publishing...' : 'Publish to Live Feed'}
                </button>
              </div>
            </form>
          </section>

          <section className="portal-panel">
            <h2>Published Opportunities ({myListings.length})</h2>
            {myListings.length === 0 ? (
              <div className="empty-state compact-empty" style={{ marginTop: 14 }}>
                <p>No active company listings yet.</p>
                <span className="muted small">
                  Use the form on the left to publish an internship, hackathon, or sponsored scholarship.
                </span>
              </div>
            ) : (
              <div className="provider-list">
                {myListings.map((item) => (
                  <article key={item.id} className="provider-card">
                    <div className="provider-card-top">
                      <div>
                        <span className="priority-badge">{item.typeLabel}</span>
                        <strong>{item.title}</strong>
                      </div>
                      <button
                        type="button"
                        className="text-btn small danger-text"
                        onClick={() => onDeleteListing(item.id)}
                        aria-label={`Remove ${item.title}`}
                      >
                        <IconTrash size={14} /> Remove
                      </button>
                    </div>
                    <p className="muted small" style={{ margin: '6px 0' }}>
                      {item.stipendOrSalary || item.amountDisplay} · {item.location} · Deadline {item.deadline}
                    </p>
                    <p className="small" style={{ margin: 0 }}>
                      {item.description}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
