import { useMemo, useState } from 'react';
import { CHALLENGE_CATEGORIES, DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { getDocumentReadinessSummary } from '../logic/challengesFilter.js';
import { formatRupees } from '../logic/matcher.js';
import { AchievementLightboxModal, AchievementModal } from './AchievementModal.jsx';
import DocumentUploadChecklist from './DocumentUploadChecklist.jsx';
import { CredentialFieldsForm, INCOME_BRACKETS } from './OnboardingWindow.jsx';
import OpportunityCard from './OpportunityCard.jsx';
import {
  IconArrowUpRight,
  IconAward,
  IconBot,
  IconCheck,
  IconEdit,
  IconPlus,
  IconPrinter,
  IconSettings,
  IconSparkles,
  IconTrash,
  IconX,
} from './Icons.jsx';

export function getInitials(name, email) {
  const source = String(name || email || 'ST').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * Instagram-style Account & Profile View with circular avatar, 3 quick stats
 * (Saved, Applied, Courses), AI Account Audit 3-Point Plan, Edit Credentials,
 * Export Resume (PDF) @media print sheet, and 3 tabs.
 */
export default function ProfileView({
  user,
  ranked,
  reduceMotion = false,
  onRunAudit,
  auditResult,
  isAuditing = false,
  onOpenItemById,
  onSaveCredentials,
  onSaveAchievement,
  onDeleteAchievement,
  onUploadVerifiedDoc,
  onRemoveDoc,
  onAllDocumentsVerified,
  onOpenSettings,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
  onRemoveChatSignal,
  onOpenChat,
}) {
  const [activeTab, setActiveTab] = useState('saved'); // 'saved' | 'achievements' | 'credentials' | 'interests'
  const [isEditing, setIsEditing] = useState(false);
  const [achModalOpen, setAchModalOpen] = useState(false);
  const [editingAch, setEditingAch] = useState(null);
  const [lightboxAch, setLightboxAch] = useState(null);

  const achievements = Array.isArray(user?.achievements) ? user.achievements : [];

  const profile = user?.profile || {};
  const savedSet = new Set([
    ...(user?.interaction?.savedIds || []),
    ...(user?.interaction?.favoriteIds || []),
  ]);
  const statusMap = user?.interaction?.applicationStatuses || {};

  const allItems = useMemo(
    () => [
      ...(ranked.scholarships || []),
      ...(ranked.challenges || []),
      ...(ranked.courses || []),
    ],
    [ranked]
  );

  const savedItems = useMemo(
    () => allItems.filter((item) => savedSet.has(item.id) || Boolean(statusMap[item.id])),
    [allItems, savedSet, statusMap]
  );

  const appliedItems = useMemo(
    () =>
      allItems.filter(
        (item) => statusMap[item.id] === 'applied' || statusMap[item.id] === 'result'
      ),
    [allItems, statusMap]
  );

  const savedCourses = useMemo(
    () =>
      (ranked.courses || []).filter(
        (c) => savedSet.has(c.id) || Boolean(statusMap[c.id])
      ),
    [ranked.courses, savedSet, statusMap]
  );

  const fieldLabel =
    CHALLENGE_CATEGORIES.find((c) => c.id === profile.field)?.name || profile.field || 'Student';
  const bracketLabel =
    INCOME_BRACKETS.find((b) => b.id === profile.incomeBracket)?.label ||
    `₹${formatRupees(profile.income || 0)} / year`;

  const readiness = getDocumentReadinessSummary(profile);
  const trackedInterests = user?.chatState?.trackedInterests || [];
  const currentNeeds = user?.chatState?.currentNeeds || [];
  const skillGaps = user?.chatState?.skillGaps || [];

  function handlePrintResume() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  return (
    <div className="view-stack">
      <section className="surface-card profile-hero-card">
        <div className="profile-header-layout">
          <div className="profile-avatar-ring" aria-hidden="true">
            <div className="profile-avatar-circle">
              {getInitials(profile.fullName, user?.email)}
            </div>
          </div>

          <div className="profile-identity">
            <div className="profile-name-row">
              <div>
                <h2 className="editorial-serif-sub">{profile.fullName || 'Student Profile'}</h2>
                <span className="profile-handle mono-num">@{user?.handle || 'student'}</span>
              </div>
              <div className="profile-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-pill btn-sm magnetic-btn"
                  disabled={isAuditing}
                  onClick={onRunAudit}
                >
                  <IconSparkles size={14} />
                  {isAuditing ? 'Updating...' : 'Refresh Next Steps'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-pill btn-sm"
                  onClick={handlePrintResume}
                >
                  <IconPrinter size={14} />
                  Export Resume (PDF)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-pill btn-sm"
                  onClick={() => setIsEditing((prev) => !prev)}
                >
                  <IconEdit size={14} />
                  {isEditing ? 'Close Editor' : 'Edit Credentials'}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={onOpenSettings}
                  aria-label="Open Settings"
                >
                  <IconSettings size={18} />
                </button>
              </div>
            </div>

            <p className="profile-bio">
              <strong>{profile.degreeBranch || profile.course}</strong>
              {profile.college ? ` · ${profile.college}` : ''} &bull; {fieldLabel}
              {profile.yearSemester ? ` · ${profile.yearSemester}` : ''}
            </p>

            <div className="profile-stats-row">
              <div className="profile-stat">
                <strong className="mono-num">{savedItems.length}</strong>
                <span>Saved</span>
              </div>
              <div className="profile-stat">
                <strong className="mono-num">{appliedItems.length}</strong>
                <span>Applied</span>
              </div>
              <div className="profile-stat">
                <strong className="mono-num">{savedCourses.length}</strong>
                <span>Courses</span>
              </div>
              <div className="profile-stat">
                <strong className="mono-num">{achievements.length}</strong>
                <span>Achievements</span>
              </div>
            </div>
          </div>
        </div>

        {auditResult?.points?.length > 0 && (
          <div className="audit-plan-box" style={{ marginTop: 18 }}>
            <div className="audit-plan-head">
              <span className="glass-pill">
                <IconSparkles size={12} />
                Next Steps
              </span>
            </div>
            <ol className="audit-points-list">
              {auditResult.points.map((pt) => (
                <li key={pt.id}>
                  <div>
                    <strong>{pt.label}:</strong> {pt.text}
                  </div>
                  {pt.itemId && (
                    <button
                      type="button"
                      className="link-action-btn"
                      onClick={() => onOpenItemById?.(pt.itemId)}
                    >
                      View Details &rarr;
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}

        {isEditing && (
          <div className="profile-inline-editor">
            <h3 className="editorial-serif-sub">Edit Permanent Credentials &amp; Documents</h3>
            <CredentialFieldsForm
              initialProfile={profile}
              initialHandle={user?.handle}
              submitLabel="Save Updated Credentials"
              showSampleFill={false}
              onAllDocumentsVerified={onAllDocumentsVerified}
              onCancel={() => setIsEditing(false)}
              onSave={(updatedProfile) => {
                onSaveCredentials(updatedProfile);
                setIsEditing(false);
              }}
            />
          </div>
        )}
      </section>

      {/* LinkedIn-Style Achievements & Certifications Showcase */}
      <section className="surface-card achievements-section" aria-label="Achievements and Certifications">
        <div className="ach-section-head">
          <div>
            <span className="kicker-text">Verified Portfolio · Resume Ready</span>
            <h3 className="editorial-serif-sub">Achievements &amp; Certifications</h3>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-pill btn-sm"
            onClick={() => {
              setEditingAch(null);
              setAchModalOpen(true);
            }}
          >
            <IconPlus size={14} /> Add Achievement
          </button>
        </div>

        {achievements.length === 0 ? (
          <div className="ach-empty-state">
            <IconAward size={20} />
            <div>
              <strong>Showcase hackathon wins, certificates, or awards</strong>
              <p className="muted-copy small">
                Upload screenshots or certificates (compressed client-side) and include them automatically in Export Resume (PDF).
              </p>
            </div>
          </div>
        ) : (
          <div className="ach-grid">
            {achievements.map((ach) => (
              <article key={ach.id} className="ach-card">
                {ach.imageDataUrl && (
                  <button
                    type="button"
                    className="ach-thumb-btn"
                    onClick={() => setLightboxAch(ach)}
                    aria-label={`View certificate image for ${ach.title}`}
                  >
                    <img src={ach.imageDataUrl} alt={ach.title} />
                    <span className="ach-thumb-overlay">Click to expand</span>
                  </button>
                )}
                <div className="ach-card-body">
                  <div className="ach-card-top">
                    <span className="pill-soft">{ach.category}</span>
                    <div className="ach-card-actions">
                      <button
                        type="button"
                        className="text-btn small"
                        onClick={() => {
                          setEditingAch(ach);
                          setAchModalOpen(true);
                        }}
                        aria-label={`Edit ${ach.title}`}
                      >
                        <IconEdit size={13} />
                      </button>
                      <button
                        type="button"
                        className="text-btn small danger-text"
                        onClick={() => onDeleteAchievement?.(ach.id)}
                        aria-label={`Delete ${ach.title}`}
                      >
                        <IconTrash size={13} />
                      </button>
                    </div>
                  </div>
                  <h4>{ach.title}</h4>
                  <p className="ach-issuer">
                    {ach.issuer} {ach.date ? `· ${ach.date}` : ''}
                  </p>
                  {ach.description && <p className="ach-desc">{ach.description}</p>}
                  {ach.proofUrl && (
                    <a
                      href={ach.proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link-action-btn ach-proof-link"
                    >
                      Verify Credential <IconArrowUpRight size={13} />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="profile-tabs-bar" role="tablist" aria-label="Profile sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'saved'}
          className={activeTab === 'saved' ? 'profile-tab profile-tab-active' : 'profile-tab'}
          onClick={() => setActiveTab('saved')}
        >
          Saved Grid ({savedItems.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'credentials'}
          className={activeTab === 'credentials' ? 'profile-tab profile-tab-active' : 'profile-tab'}
          onClick={() => setActiveTab('credentials')}
        >
          Credentials &amp; Docs ({readiness.readyCount}/{readiness.total})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'interests'}
          className={activeTab === 'interests' ? 'profile-tab profile-tab-active' : 'profile-tab'}
          onClick={() => setActiveTab('interests')}
        >
          Tracked Interests ({trackedInterests.length + currentNeeds.length + skillGaps.length})
        </button>
      </div>

      {activeTab === 'saved' && (
        savedItems.length === 0 ? (
          <div className="surface-card empty-state-card">
            <h3>Your Saved Grid is empty</h3>
            <p className="muted-copy">
              Heart or bookmark any scholarship, hackathon, job vacancy, or free course to display it here.
            </p>
          </div>
        ) : (
          <div className="cards-grid">
            {savedItems.map((item) => (
              <OpportunityCard
                key={item.id}
                item={item}
                reduceMotion={reduceMotion}
                onOpenDetails={onOpenDetails}
                onToggleSave={onToggleSave}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )
      )}

      {activeTab === 'credentials' && (
        <section className="surface-card credentials-summary-card">
          <div className="cred-summary-grid">
            <div className="cred-cell">
              <span className="meta-label">Full Name &amp; Handle</span>
              <strong>{profile.fullName} (@{user?.handle})</strong>
            </div>
            <div className="cred-cell">
              <span className="meta-label">College / Institution</span>
              <strong>{profile.collegeName || profile.college}</strong>
              {profile.aisheCode && (
                <span className="aishe-inline-chip mono-num" style={{ marginTop: 4, width: 'fit-content' }}>
                  AISHE: {profile.aisheCode}
                </span>
              )}
            </div>
            <div className="cred-cell">
              <span className="meta-label">Degree &amp; Branch</span>
              <strong>{profile.degreeBranch} ({profile.course})</strong>
            </div>
            <div className="cred-cell">
              <span className="meta-label">Year / Semester</span>
              <strong>{profile.yearSemester}</strong>
            </div>
            <div className="cred-cell">
              <span className="meta-label">Academic Score</span>
              <strong>
                {profile.marksPercent}%{profile.cgpa ? ` (${profile.cgpa} CGPA)` : ''}
              </strong>
            </div>
            <div className="cred-cell">
              <span className="meta-label">Annual Income Bracket</span>
              <strong>{bracketLabel} (₹{formatRupees(profile.income)})</strong>
            </div>
            <div className="cred-cell">
              <span className="meta-label">District, State / Category / Gender</span>
              <strong>
                {[profile.district || profile.city, profile.state].filter(Boolean).join(', ')} &bull;{' '}
                {profile.category} &bull; {profile.gender}
              </strong>
            </div>
            <div className="cred-cell">
              <span className="meta-label">Preferred Mode &amp; Location</span>
              <strong>{profile.preferredMode || 'Any'} &bull; {profile.preferredLocation || 'Flexible'}</strong>
            </div>
          </div>

          <div className="cred-docs-section">
            <div className="checklist-head">
              <span className="meta-label">Necessary Certificates Verification ({readiness.summaryText})</span>
              <span className="mono-num readiness-percent-pill">{readiness.percent}%</span>
            </div>
            <DocumentUploadChecklist
              documentReadiness={profile.documentReadiness}
              documentUploads={profile.documentUploads}
              onUploadVerifiedDoc={onUploadVerifiedDoc}
              onRemoveDoc={onRemoveDoc}
            />
          </div>

          <div className="cred-tags-block">
            <div>
              <span className="meta-label">Skills</span>
              <div className="tag-row">
                {(profile.skills || []).length > 0
                  ? profile.skills.map((s) => <span key={s} className="tag-chip">{s}</span>)
                  : <span className="muted-copy">No skills added yet.</span>}
              </div>
            </div>
            <div>
              <span className="meta-label">Career Goals</span>
              <div className="tag-row">
                {(profile.careerGoals || []).length > 0
                  ? profile.careerGoals.map((g) => <span key={g} className="tag-chip">{g}</span>)
                  : <span className="muted-copy">No goals selected yet.</span>}
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'interests' && (
        <section className="surface-card interests-panel">
          <div className="interests-head">
            <div>
              <h3>Your Interests &amp; Goals</h3>
              <p className="muted-copy">
                Updated from your preferences and AI Study &amp; Opportunity Guide conversations to
                personalize Scholarships, Challenges, Job Vacancies, and Free Skill Courses.
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-pill btn-sm" onClick={onOpenChat}>
              <IconBot size={15} />
              Open Guide (⌘J)
            </button>
          </div>

          <div className="interests-groups">
            <div>
              <span className="meta-label">Tracked Domain Interests</span>
              {trackedInterests.length === 0 ? (
                <p className="muted-copy">No chat interests recorded yet. Chat with AI Guide to add some!</p>
              ) : (
                <div className="selected-chips-row">
                  {trackedInterests.map((tag) => (
                    <span key={tag} className="selected-pill">
                      {tag}
                      <button
                        type="button"
                        aria-label={`Remove ${tag}`}
                        onClick={() => onRemoveChatSignal('trackedInterests', tag)}
                      >
                        <IconX size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <span className="meta-label">Tracked Skill Gaps &amp; Learning Goals</span>
              {skillGaps.length === 0 ? (
                <p className="muted-copy">No skill gaps tracked yet. Try saying &ldquo;I want to learn DSA&rdquo; in AI Guide.</p>
              ) : (
                <div className="selected-chips-row">
                  {skillGaps.map((gap) => (
                    <span key={gap} className="selected-pill">
                      {gap}
                      <button
                        type="button"
                        aria-label={`Remove ${gap}`}
                        onClick={() => onRemoveChatSignal('skillGaps', gap)}
                      >
                        <IconX size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <span className="meta-label">Tracked Active Needs</span>
              {currentNeeds.length === 0 ? (
                <p className="muted-copy">No specific needs tracked yet.</p>
              ) : (
                <div className="selected-chips-row">
                  {currentNeeds.map((need) => (
                    <span key={need} className="selected-pill selected-pill-need">
                      {need}
                      <button
                        type="button"
                        aria-label={`Remove ${need}`}
                        onClick={() => onRemoveChatSignal('currentNeeds', need)}
                      >
                        <IconX size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Client-Side @media print Resume Sheet */}
      <section className="print-resume-sheet" aria-hidden="true">
        <header className="resume-head">
          <h1>{profile.fullName || 'Student Resume'}</h1>
          <p className="resume-contact">
            {user?.email} &bull; @{user?.handle} &bull; {[profile.district || profile.city, profile.state || 'India'].filter(Boolean).join(', ')}
            {profile.preferredLocation ? ` · Open to ${profile.preferredLocation}` : ''}
          </p>
        </header>

        <div className="resume-block">
          <h2>Education</h2>
          <div className="resume-row">
            <strong>
              {profile.collegeName || profile.college || 'University / Institution'}
              {profile.aisheCode ? ` (AISHE: ${profile.aisheCode})` : ''}
            </strong>
            <span>{profile.yearSemester}</span>
          </div>
          <p>
            {profile.degreeBranch || profile.course} &bull; Academic Score: {profile.marksPercent}%
            {profile.cgpa ? ` (${profile.cgpa} / 10 CGPA)` : ''}
          </p>
        </div>

        {(profile.skills || []).length > 0 && (
          <div className="resume-block">
            <h2>Technical &amp; Core Skills</h2>
            <p>{profile.skills.join(' · ')}</p>
          </div>
        )}

        {(profile.careerGoals || []).length > 0 && (
          <div className="resume-block">
            <h2>Career Focus &amp; Interests</h2>
            <p>
              {profile.careerGoals.join(' · ')}
              {trackedInterests.length > 0 ? ` · ${trackedInterests.join(' · ')}` : ''}
            </p>
          </div>
        )}

        {achievements.length > 0 && (
          <div className="resume-block">
            <h2>Achievements, Honors &amp; Certifications</h2>
            <ul>
              {achievements.map((ach) => (
                <li key={ach.id}>
                  <strong>{ach.title}</strong> ({ach.category}) — {ach.issuer}
                  {ach.date ? `, ${ach.date}` : ''}
                  {ach.description ? `: ${ach.description}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}

        {savedCourses.length > 0 && (
          <div className="resume-block">
            <h2>Verified Free Coursework &amp; Certifications</h2>
            <ul>
              {savedCourses.map((c) => (
                <li key={c.id}>
                  <strong>{c.title}</strong> — {c.platform} ({c.duration})
                </li>
              ))}
            </ul>
          </div>
        )}

        {appliedItems.length > 0 && (
          <div className="resume-block">
            <h2>Active Applications &amp; Competitions</h2>
            <ul>
              {appliedItems.map((item) => (
                <li key={item.id}>
                  <strong>{item.name || item.title}</strong> ({item.provider || item.organizer}) —{' '}
                  {statusMap[item.id] === 'result' ? 'Completed / Result' : 'Applied'}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <AchievementModal
        open={achModalOpen}
        initialItem={editingAch}
        onClose={() => {
          setAchModalOpen(false);
          setEditingAch(null);
        }}
        onSave={async (item) => {
          await onSaveAchievement?.(item);
          setAchModalOpen(false);
          setEditingAch(null);
        }}
      />

      <AchievementLightboxModal item={lightboxAch} onClose={() => setLightboxAch(null)} />
    </div>
  );
}
