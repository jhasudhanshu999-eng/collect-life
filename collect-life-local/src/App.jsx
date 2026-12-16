import { useCallback, useEffect, useMemo, useState } from 'react';
import AiChatPanel from './components/AiChatPanel.jsx';
import AuthWindow from './components/AuthWindow.jsx';
import ChallengesView from './components/ChallengesView.jsx';
import CommandPaletteModal from './components/CommandPaletteModal.jsx';
import CompanyPortal from './components/CompanyPortal.jsx';
import CoursesView from './components/CoursesView.jsx';
import DashboardView from './components/DashboardView.jsx';
import DetailsDrawer from './components/DetailsDrawer.jsx';
import DeveloperConsole from './components/DeveloperConsole.jsx';
import IdCompletionPopup from './components/IdCompletionPopup.jsx';
import {
  IconArrowUpRight,
  IconBookmark,
  IconBot,
  IconCheckSquare,
  IconChevronLeft,
  IconMoon,
  IconSearch,
  IconSparkles,
  IconSun,
} from './components/Icons.jsx';
import OnboardingWindow from './components/OnboardingWindow.jsx';
import MyGalleryView from './components/MyGalleryView.jsx';
import ProfileView from './components/ProfileView.jsx';
import ReadinessDrawer from './components/ReadinessDrawer.jsx';
import SavesView from './components/SavesView.jsx';
import ScholarshipsView from './components/ScholarshipsView.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import TodosView from './components/TodosView.jsx';
import WelcomeGateModal from './components/WelcomeGateModal.jsx';
import { formatLastUpdated } from './logic/challengesFilter.js';
import { getDaysLeft } from './logic/matcher.js';
import {
  deleteCompanyListing,
  fetchChallenges,
  fetchCompanyListings,
  fetchCourses,
  fetchScholarships,
  fetchUserProfile,
  persistUserRecord,
  publishCompanyListing,
} from './services/api.js';
import { clearGallerySession, ensureGallerySession } from './services/galleryApi.js';
import { restoreActiveSession, signOutSession } from './services/localAuth.js';
import {
  fetchSarvamProxyStatus,
  getActiveProviderSummary,
  loadLlmConfig,
  routeChatCompletion,
  saveLlmConfig,
  speakTextWithFallback,
  stopActiveSpeech,
} from './services/llmRouter.js';
import { getAgentActionLabel } from './utils/agentActions.js';
import {
  buildAdvisorMessages,
  buildAuditMessages,
  parseAdvisorLlmResponse,
  runChatAdvisor,
  runInstantAccountAudit,
} from './utils/chatTracker.js';
import { rankRecommendations } from './utils/recommender.js';
import { areAllNecessaryDocumentsVerified } from './utils/documentVerifier.js';
import { getSavedTheme, saveThemePreference } from './utils/storage.js';
import { markWelcomeAccepted, shouldShowWelcomeGate } from './utils/welcomeGate.js';

const TOP_NAV_LINKS = [
  { id: 'scholarships', label: 'Scholarships' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'vacancies', label: 'Vacancies' },
  { id: 'courses', label: 'Free Courses' },
  { id: 'gallery', label: 'My Gallery' },
];

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  scholarships: 'Scholarships for Students in Need',
  vacancies: 'Job Vacancies & Internships',
  challenges: 'Challenges & Competitions',
  courses: 'Free Skill Courses',
  gallery: 'My Gallery',
  saves: 'My Saves & Application Pipeline',
  todos: 'To-Do List & Reminders',
  profile: 'Account & Profile',
};

export default function App() {
  const [theme, setTheme] = useState(getSavedTheme);
  const [welcomeOpen, setWelcomeOpen] = useState(() => shouldShowWelcomeGate());
  const [session, setSession] = useState(() => restoreActiveSession()?.session || null);
  const [user, setUser] = useState(() => restoreActiveSession()?.user || null);

  const [activeNav, setActiveNav] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [idPopupOpen, setIdPopupOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [llmConfig, setLlmConfig] = useState(() => loadLlmConfig());
  const [sarvamEnvStatus, setSarvamEnvStatus] = useState(null);
  const [speakingMessageId, setSpeakingMessageId] = useState('');
  const [previewStudentMode, setPreviewStudentMode] = useState(false);
  const [companyListings, setCompanyListings] = useState([]);
  const [isGeneratingChat, setIsGeneratingChat] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSarvamProxyStatus().then((st) => {
      if (active) setSarvamEnvStatus(st);
    });
    return () => {
      active = false;
      stopActiveSpeech();
    };
  }, []);

  const [scholarships, setScholarships] = useState([]);
  const [challengesFeed, setChallengesFeed] = useState({ lastUpdated: '', categories: [], events: [] });
  const [coursesFeed, setCoursesFeed] = useState({ lastUpdated: '', courses: [] });
  const [isFallbackChallenges, setIsFallbackChallenges] = useState(false);
  const [fallbackNote, setFallbackNote] = useState('');
  const [isFeedLoading, setIsFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState(false);

  const reduceMotion = Boolean(user?.settings?.reduceMotion);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-reduce-motion',
      reduceMotion ? 'true' : 'false'
    );
  }, [reduceMotion]);

  // Global Cmd/Ctrl+K (Quick Search) and Cmd/Ctrl+J (AI Study & Opportunity Guide) shortcuts
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setChatOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => setToastMessage(''), 3400);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const loadAllFeeds = useCallback(async (forceRefresh = false) => {
    setIsFeedLoading(true);
    setFeedError(false);
    try {
      const [scholList, chalResult, coursesRes, cmpList] = await Promise.all([
        fetchScholarships({ forceRefresh }),
        fetchChallenges({ forceRefresh }),
        fetchCourses({ forceRefresh }),
        fetchCompanyListings(),
      ]);
      setScholarships(Array.isArray(scholList) ? scholList : []);
      setChallengesFeed(chalResult.data);
      setCoursesFeed(coursesRes);
      setCompanyListings(Array.isArray(cmpList) ? cmpList : []);
      setIsFallbackChallenges(chalResult.isFallback);
      setFallbackNote(chalResult.errorMessage);
    } catch {
      setFeedError(true);
    } finally {
      setIsFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session && (user?.onboardingComplete || user?.role === 'company' || user?.role === 'developer')) {
      const autoRefresh = user?.settings?.autoRefreshFeed ?? true;
      loadAllFeeds(autoRefresh);
    }
  }, [session?.userId, user?.onboardingComplete, user?.role, loadAllFeeds]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    fetchUserProfile(session).then((res) => {
      if (active && res.user) {
        setUser(res.user);
      }
    });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!session?.userId) return undefined;
    ensureGallerySession(session, user).catch(() => {});
    return undefined;
  }, [session?.userId, user?.role, user?.email]);

  const mergedScholarships = useMemo(() => {
    const companySchols = companyListings.filter((item) => item.kind === 'scholarship');
    return [...companySchols, ...scholarships];
  }, [companyListings, scholarships]);

  const mergedChallenges = useMemo(() => {
    const companyEvents = companyListings.filter((item) => item.kind !== 'scholarship');
    return [...companyEvents, ...(challengesFeed.events || [])];
  }, [companyListings, challengesFeed.events]);

  const ranked = useMemo(() => {
    return rankRecommendations({
      scholarships: mergedScholarships,
      challenges: mergedChallenges,
      courses: coursesFeed.courses || [],
      userContext: {
        profile: user?.profile,
        interaction: user?.interaction,
        chatState: user?.chatState,
      },
    });
  }, [mergedScholarships, mergedChallenges, coursesFeed.courses, user]);

  // Strict 1:1 reconciled urgent alerts (no hidden items, deduplicated across To-Dos & Opportunities)
  const urgentAlerts = useMemo(() => {
    const alerts = [];
    const seenIds = new Set();
    const seenTitleDates = new Set();

    for (const todo of user?.todos || []) {
      if (todo.completed || !todo.dueDate) continue;
      const daysLeft = getDaysLeft(todo.dueDate);
      if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 3) {
        const key = `${todo.title.toLowerCase()}|${todo.dueDate}`;
        if (!seenTitleDates.has(key)) {
          seenTitleDates.add(key);
          alerts.push({
            id: todo.id,
            title: todo.title,
            dueDate: todo.dueDate,
            daysLeft,
            source: 'todo',
          });
        }
        if (todo.linkedItemId) seenIds.add(todo.linkedItemId);
      }
    }

    const savedSet = new Set([
      ...(user?.interaction?.savedIds || []),
      ...(user?.interaction?.favoriteIds || []),
    ]);

    for (const item of [...ranked.scholarships, ...ranked.challenges]) {
      if (seenIds.has(item.id)) continue;
      if (item.daysLeft !== null && item.daysLeft >= 0 && item.daysLeft <= 3 && item.deadline) {
        if (savedSet.has(item.id) || item.matchScore >= 75) {
          const title = item.name || item.title;
          const key = `${title.toLowerCase()}|${item.deadline}`;
          if (seenTitleDates.has(key)) continue;
          seenTitleDates.add(key);
          seenIds.add(item.id);
          alerts.push({
            id: item.id,
            title,
            dueDate: item.deadline,
            daysLeft: item.daysLeft,
            source: item.itemType,
          });
        }
      }
    }

    return alerts.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [user, ranked]);

  const selectedItem = useMemo(() => {
    if (!selectedItemId) return null;
    return (
      ranked.scholarships.find((s) => s.id === selectedItemId) ||
      ranked.challenges.find((c) => c.id === selectedItemId) ||
      ranked.courses.find((c) => c.id === selectedItemId) ||
      null
    );
  }, [selectedItemId, ranked]);

  function handleDismissWelcome() {
    markWelcomeAccepted();
    setWelcomeOpen(false);
  }

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  async function saveUpdatedUser(nextRecord) {
    setUser(nextRecord);
    await persistUserRecord(nextRecord, session);
  }

  function handleAuthenticated({ session: nextSession, user: nextUser }) {
    setPreviewStudentMode(false);
    setSession(nextSession);
    setUser(nextUser);
    setActiveNav('dashboard');
    ensureGallerySession(nextSession, nextUser).catch(() => {});
  }

  async function handlePublishCompanyListing(rawListing) {
    const res = await publishCompanyListing(rawListing, session);
    setCompanyListings(res.allListings);
    showToast(`Published "${res.listing.title}" to student feed`);
    return res;
  }

  async function handleDeleteCompanyListing(id) {
    const res = await deleteCompanyListing(id, session);
    setCompanyListings(res.allListings);
    showToast('Removed company listing');
  }

  async function handleSaveAchievement(item) {
    if (!user) return;
    const prevList = Array.isArray(user.achievements) ? user.achievements : [];
    const exists = prevList.some((a) => a.id === item.id);
    const nextList = exists
      ? prevList.map((a) => (a.id === item.id ? item : a))
      : [item, ...prevList];
    await saveUpdatedUser({ ...user, achievements: nextList });
    showToast(exists ? 'Achievement updated' : 'Achievement added to profile & resume');
  }

  async function handleDeleteAchievement(id) {
    if (!user) return;
    const nextList = (user.achievements || []).filter((a) => a.id !== id);
    await saveUpdatedUser({ ...user, achievements: nextList });
    showToast('Achievement removed');
  }

  async function handleCompleteOnboarding(completedProfile) {
    const isNowComplete = areAllNecessaryDocumentsVerified(completedProfile);
    const shouldCelebrate = isNowComplete && !user.idCompletedCelebrated;
    const nextUser = {
      ...user,
      handle: completedProfile.handle || user.handle,
      onboardingComplete: true,
      idCompletedCelebrated: isNowComplete ? true : Boolean(user.idCompletedCelebrated),
      profile: completedProfile,
    };
    await saveUpdatedUser(nextUser);
    setActiveNav('dashboard');
    showToast('Credentials saved — opportunity hub ready!');
    if (shouldCelebrate) {
      setIdPopupOpen(true);
    }
  }

  async function handleUpdateCredentials(updatedProfile) {
    const isNowComplete = areAllNecessaryDocumentsVerified(updatedProfile);
    const shouldCelebrate = isNowComplete && !user.idCompletedCelebrated;
    const nextUser = {
      ...user,
      handle: updatedProfile.handle || user.handle,
      onboardingComplete: true,
      idCompletedCelebrated: isNowComplete ? true : false,
      profile: updatedProfile,
    };
    await saveUpdatedUser(nextUser);
    showToast('Profile & credentials updated');
    if (shouldCelebrate) {
      setIdPopupOpen(true);
    }
  }

  async function handleUploadVerifiedDocument(docName, record) {
    if (!user) return;
    const nextProfile = {
      ...user.profile,
      documentReadiness: {
        ...(user.profile?.documentReadiness || {}),
        [docName]: true,
      },
      documentUploads: {
        ...(user.profile?.documentUploads || {}),
        [docName]: record,
      },
    };
    const isNowComplete = areAllNecessaryDocumentsVerified(nextProfile);
    const shouldCelebrate = isNowComplete && !user.idCompletedCelebrated;

    await saveUpdatedUser({
      ...user,
      idCompletedCelebrated: isNowComplete ? true : Boolean(user.idCompletedCelebrated),
      profile: nextProfile,
    });
    showToast(`${docName} verified & attached to ID`);
    if (shouldCelebrate) {
      setIdPopupOpen(true);
    }
  }

  async function handleRemoveVerifiedDocument(docName) {
    if (!user) return;
    const nextUploads = { ...(user.profile?.documentUploads || {}) };
    delete nextUploads[docName];
    await saveUpdatedUser({
      ...user,
      idCompletedCelebrated: false,
      profile: {
        ...user.profile,
        documentReadiness: {
          ...(user.profile?.documentReadiness || {}),
          [docName]: false,
        },
        documentUploads: nextUploads,
      },
    });
    showToast(`${docName} removed — upload again to complete ID`);
  }

  function handleAllDocsVerifiedFromForm(completedFormProfile) {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            idCompletedCelebrated: true,
            profile: { ...prev.profile, ...completedFormProfile },
          }
        : prev
    );
    setIdPopupOpen(true);
  }

  function getItemToastNoun(item) {
    if (!item) return 'Item';
    if (item.itemType === 'scholarship') return 'Scholarship';
    if (item.itemType === 'course') return 'Course';
    if (item.kind === 'vacancy') return 'Vacancy';
    return 'Event';
  }

  async function handleToggleSave(itemId, itemObj = null) {
    if (!user) return;
    const saved = user.interaction?.savedIds || [];
    const exists = saved.includes(itemId);
    const nextSaved = exists ? saved.filter((id) => id !== itemId) : [itemId, ...saved];

    const statuses = { ...(user.interaction?.applicationStatuses || {}) };
    if (!exists && !statuses[itemId]) {
      statuses[itemId] = 'saved';
    }

    await saveUpdatedUser({
      ...user,
      interaction: {
        ...user.interaction,
        savedIds: nextSaved,
        applicationStatuses: statuses,
      },
    });
    const noun = getItemToastNoun(itemObj);
    showToast(exists ? `${noun} removed from Bookmarks` : `${noun} bookmarked to My Saves`);
  }

  async function handleToggleFavorite(itemObj) {
    if (!user || !itemObj?.id) return;
    const favs = user.interaction?.favoriteIds || [];
    const exists = favs.includes(itemObj.id);
    const nextFavs = exists ? favs.filter((id) => id !== itemObj.id) : [itemObj.id, ...favs];

    const statuses = { ...(user.interaction?.applicationStatuses || {}) };
    if (!exists && !statuses[itemObj.id]) {
      statuses[itemObj.id] = 'saved';
    }

    await saveUpdatedUser({
      ...user,
      interaction: {
        ...user.interaction,
        favoriteIds: nextFavs,
        applicationStatuses: statuses,
      },
    });
    const noun = getItemToastNoun(itemObj);
    showToast(exists ? `${noun} removed from Favorites` : `${noun} added to Favorites`);
  }

  async function handleSetPipelineStatus(itemId, stage) {
    if (!user) return;
    const nextStatuses = { ...(user.interaction?.applicationStatuses || {}) };
    const saved = user.interaction?.savedIds || [];
    let nextSaved = saved;

    if (!stage) {
      delete nextStatuses[itemId];
    } else {
      nextStatuses[itemId] = stage;
      if (!saved.includes(itemId)) {
        nextSaved = [itemId, ...saved];
      }
    }

    await saveUpdatedUser({
      ...user,
      interaction: {
        ...user.interaction,
        savedIds: nextSaved,
        applicationStatuses: nextStatuses,
      },
    });
    if (stage) {
      const labelMap = {
        saved: 'Saved',
        in_progress: 'In Progress',
        applied: 'Applied',
        result: 'Result',
      };
      showToast(`Pipeline moved to ${labelMap[stage] || stage}`);
    }
  }

  async function handleDismissItem(itemId) {
    if (!user) return;
    const dismissed = user.interaction?.dismissedIds || [];
    const exists = dismissed.includes(itemId);
    const nextDismissed = exists
      ? dismissed.filter((id) => id !== itemId)
      : [...dismissed, itemId];
    await saveUpdatedUser({
      ...user,
      interaction: {
        ...user.interaction,
        dismissedIds: nextDismissed,
      },
    });
    showToast(exists ? 'Opportunity restored' : 'Hidden from top recommendations');
  }

  async function handleOpenDetails(item) {
    setSelectedItemId(item.id);
    if (!user || !item?.categoryId) return;
    const recent = user.interaction?.recentCategories || [];
    const nextRecent = [
      item.categoryId,
      ...recent.filter((cat) => cat !== item.categoryId),
    ].slice(0, 4);
    await saveUpdatedUser({
      ...user,
      interaction: {
        ...user.interaction,
        recentCategories: nextRecent,
      },
    });
  }

  async function handleToggleChecklistDoc(scholarshipId, docName) {
    if (!user) return;
    const progress = user.interaction?.checklistProgress || {};
    const currentForItem = progress[scholarshipId] || {};
    const nextProgress = {
      ...progress,
      [scholarshipId]: {
        ...currentForItem,
        [docName]: !currentForItem[docName],
      },
    };
    await saveUpdatedUser({
      ...user,
      interaction: {
        ...user.interaction,
        checklistProgress: nextProgress,
      },
    });
  }

  async function handleAddTodo({ title, dueDate, priority = 'medium', category = 'Application', linkedItemId = '', url = '' }) {
    if (!user) return;
    const newTodo = {
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      dueDate: dueDate || '',
      priority,
      category,
      completed: false,
      linkedItemId,
      url,
      createdAt: new Date().toISOString(),
    };
    await saveUpdatedUser({
      ...user,
      todos: [newTodo, ...(user.todos || [])],
    });
    showToast('Added to To-Do & Reminders');
  }

  async function handleAddTodoFromItem(item) {
    if (!item) return;
    const title = item.name || item.title;
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(item.deadline || '').trim())
      ? item.deadline.trim()
      : '';
    const category =
      item.itemType === 'scholarship'
        ? 'Scholarships'
        : item.itemType === 'course'
          ? 'Course'
          : 'Application';
    await handleAddTodo({
      title: `Apply / Complete: ${title}`,
      dueDate: validDate,
      priority: item.daysLeft !== null && item.daysLeft <= 5 ? 'high' : 'medium',
      category,
      linkedItemId: item.id,
      url: item.applyUrl || '',
    });
  }

  async function handleToggleTodo(todoId) {
    if (!user) return;
    const nextTodos = (user.todos || []).map((t) =>
      t.id === todoId ? { ...t, completed: !t.completed } : t
    );
    await saveUpdatedUser({ ...user, todos: nextTodos });
  }

  async function handleDeleteTodo(todoId) {
    if (!user) return;
    const nextTodos = (user.todos || []).filter((t) => t.id !== todoId);
    await saveUpdatedUser({ ...user, todos: nextTodos });
    showToast('Task removed');
  }

  async function handleRunAccountAudit() {
    if (!user) return;
    setIsAuditing(true);
    const baseAudit = runInstantAccountAudit({
      profile: user.profile,
      documents: user.profile?.documentReadiness,
      rankedFeeds: ranked,
    });

    const auditPoints = (baseAudit.recommendations || []).map((rec, idx) => ({
      id: rec.id || `pt-${idx}`,
      label: idx === 0 ? 'Top Scholarship' : idx === 1 ? 'Priority Event' : 'Skill Boost',
      text: `${rec.title} (${rec.subtitle || 'Matched'})`,
      itemId: rec.id,
    }));

    let audit = {
      updatedAt: new Date().toISOString(),
      engine: 'Instant Next Steps · $0 Local Engine',
      summaryText: baseAudit.replyText,
      points: auditPoints,
    };

    const providerSummary = getActiveProviderSummary(llmConfig, 'resume-audit', sarvamEnvStatus);
    if (providerSummary.mode === 'custom' || providerSummary.mode === 'sarvam-proxy') {
      try {
        const messages = buildAuditMessages({
          profile: user.profile,
          documents: user.profile?.documentReadiness,
          chatState: user.chatState,
          rankedFeeds: ranked,
        });
        const routed = await routeChatCompletion({
          messages,
          category: 'resume-audit',
          maxTokens: 240,
          sarvamEnvStatus,
          configOverride: llmConfig,
        });
        if (!routed.usedFallback && routed.text) {
          audit = {
            ...audit,
            engine: `Next Steps · ${routed.providerName}`,
            summaryText: routed.text,
          };
        }
      } catch {
        // Fallback to instant audit cleanly
      }
    }

    await saveUpdatedUser({
      ...user,
      aiAudit: audit,
    });
    setIsAuditing(false);
    showToast('Next Steps updated');
  }

  function updateLlmPreferences(patch) {
    const nextConfig = saveLlmConfig({ ...loadLlmConfig(), ...patch });
    setLlmConfig(nextConfig);
  }

  function handleStopSpeech() {
    stopActiveSpeech();
    setSpeakingMessageId('');
  }

  async function handleSpeakMessage(msg) {
    if (!msg?.text) return;
    const cfg = loadLlmConfig();
    setSpeakingMessageId(msg.id);
    const res = await speakTextWithFallback({
      text: msg.text,
      model: cfg.preferredTtsModel || 'bulbul:v4-flash',
      speaker: cfg.preferredTtsSpeaker || '',
      languageCode: cfg.preferredLanguage || 'en-IN',
      sarvamEnvStatus,
      configOverride: cfg,
      onStart: () => setSpeakingMessageId(msg.id),
      onEnd: () => setSpeakingMessageId((curr) => (curr === msg.id ? '' : curr)),
    });
    if (res.engine === 'unavailable') {
      setSpeakingMessageId('');
      showToast('Voice playback unavailable in this browser');
    }
  }

  function applyAgentActionToUser(draftUser, action, rankedPool) {
    if (!action) return { nextUser: draftUser, executed: null };
    const label = getAgentActionLabel(action);

    if (action.type === 'navigate' && action.params?.page) {
      setActiveNav(action.params.page);
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'toggle_theme') {
      const target = action.params?.theme;
      if (target === 'dark' || target === 'light') {
        setTheme(target);
      } else {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
      }
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'search' && action.params?.query) {
      setSearchQuery(action.params.query);
      setActiveNav('dashboard');
      setTimeout(() => {
        document.getElementById('recommended-feed')?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 120);
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'reset_search') {
      setSearchQuery('');
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'scroll_feed') {
      setActiveNav('dashboard');
      setTimeout(() => {
        document.getElementById('recommended-feed')?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 120);
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'open_readiness') {
      setReadinessOpen(true);
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'run_audit') {
      setTimeout(() => handleRunAccountAudit(), 80);
      return { nextUser: draftUser, executed: { type: action.type, label } };
    }

    if (action.type === 'add_todo' && action.params?.title) {
      const newTodo = {
        id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: action.params.title,
        dueDate: action.params.dueDate || '',
        priority: action.params.priority || 'medium',
        category: action.params.category || 'Application',
        completed: false,
        linkedItemId: '',
        url: '',
        createdAt: new Date().toISOString(),
      };
      return {
        nextUser: { ...draftUser, todos: [newTodo, ...(draftUser.todos || [])] },
        executed: { type: action.type, label },
      };
    }

    const q = String(action.params?.query || '').toLowerCase();
    const candidates = [
      ...(rankedPool?.forYou || []),
      ...(rankedPool?.scholarships || []),
      ...(rankedPool?.challenges || []),
      ...(rankedPool?.courses || []),
    ];
    const match = q
      ? candidates.find((item) => {
          const hay = `${item.name || ''} ${item.title || ''} ${item.organizer || ''} ${item.platform || ''} ${(item.tags || []).join(' ')}`.toLowerCase();
          return q.split(/\s+/).every((tok) => hay.includes(tok));
        }) || candidates[0]
      : candidates[0];

    if (action.type === 'open_item' && match) {
      setSelectedItemId(match.id);
      return {
        nextUser: draftUser,
        executed: { type: action.type, label: `Opened ${match.name || match.title}` },
      };
    }

    if (action.type === 'bookmark_top' && match) {
      const prevSaved = draftUser.interaction?.savedIds || [];
      const nextSaved = prevSaved.includes(match.id) ? prevSaved : [match.id, ...prevSaved];
      const nextStatuses = { ...(draftUser.interaction?.applicationStatuses || {}) };
      if (!nextStatuses[match.id]) nextStatuses[match.id] = 'saved';
      return {
        nextUser: {
          ...draftUser,
          interaction: {
            ...draftUser.interaction,
            savedIds: nextSaved,
            applicationStatuses: nextStatuses,
          },
        },
        executed: { type: action.type, label: `Saved ${match.name || match.title}` },
      };
    }

    return { nextUser: draftUser, executed: null };
  }

  async function handleSendChatMessage(messageText, options = {}) {
    if (!user) return;
    const fromVoice = Boolean(options?.fromVoice);

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: messageText,
      fromVoice,
      timestamp: new Date().toISOString(),
    };

    const withUserMessages = [...(user.chatMessages || []), userMsg].slice(-40);
    setUser((prev) => ({ ...prev, chatMessages: withUserMessages }));

    const currentConfig = loadLlmConfig();
    setLlmConfig(currentConfig);
    const preferredChatModel = currentConfig.preferredChatModel || '';
    const providerSummary = getActiveProviderSummary(currentConfig, 'chatbot', sarvamEnvStatus);

    let assistantReplyText = '';
    let nextChatSignals = null;
    let detectedLlmAction = null;
    let engineLabel = 'Fast Local Rule Engine';

    const shouldCallExternal =
      preferredChatModel !== 'local' &&
      (providerSummary.mode === 'custom' || providerSummary.mode === 'sarvam-proxy');

    if (shouldCallExternal) {
      setIsGeneratingChat(true);
      try {
        const messages = buildAdvisorMessages({
          userMessage: messageText,
          history: withUserMessages,
          profile: user.profile,
          chatState: user.chatState,
          rankedFeeds: ranked,
        });
        const routed = await routeChatCompletion({
          messages,
          category: 'chatbot',
          maxTokens: 380,
          preferredModel:
            providerSummary.mode === 'sarvam-proxy' || preferredChatModel.startsWith('sarvam')
              ? preferredChatModel
              : '',
          sarvamEnvStatus,
          configOverride: currentConfig,
        });

        if (!routed.usedFallback && routed.text) {
          const parsed = parseAdvisorLlmResponse({
            rawText: routed.text,
            userMessage: messageText,
            currentChatState: user.chatState,
            rankedFeeds: ranked,
          });
          assistantReplyText = parsed.replyText;
          nextChatSignals = parsed.nextChatState;
          detectedLlmAction = parsed.action;
          engineLabel = `${routed.providerName} · ${routed.model}`;
        } else if (routed.errors?.length > 0) {
          engineLabel = 'Local Rule Engine (Fallback)';
        }
      } catch {
        engineLabel = 'Local Rule Engine (Fallback)';
      } finally {
        setIsGeneratingChat(false);
      }
    }

    const preliminary = runChatAdvisor({
      message: messageText,
      currentChatState: nextChatSignals || user.chatState,
      rankedFeeds: ranked,
      profile: user.profile,
    });

    const finalSignals = nextChatSignals || preliminary.nextChatState;
    const finalAction = detectedLlmAction || preliminary.detectedAction;

    const rerankedAfterChat = rankRecommendations({
      scholarships: mergedScholarships,
      challenges: mergedChallenges,
      courses: coursesFeed.courses || [],
      userContext: {
        profile: user.profile,
        interaction: user.interaction,
        chatState: finalSignals,
      },
    });

    const finalized = runChatAdvisor({
      message: messageText,
      currentChatState: finalSignals,
      rankedFeeds: rerankedAfterChat,
      profile: user.profile,
    });

    let draftUser = {
      ...user,
      chatState: {
        ...finalized.nextChatState,
        lastChatUpdatedAt: new Date().toISOString(),
      },
    };

    const actionOutcome = applyAgentActionToUser(draftUser, finalAction, rerankedAfterChat);
    draftUser = actionOutcome.nextUser;

    const assistantMsg = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      engineLabel,
      text: assistantReplyText || finalized.replyText,
      timestamp: new Date().toISOString(),
      recommendations: finalized.recommendations,
      actions: actionOutcome.executed ? [actionOutcome.executed] : [],
    };

    const nextUser = {
      ...draftUser,
      chatMessages: [...withUserMessages, assistantMsg].slice(-40),
    };

    await saveUpdatedUser(nextUser);
    showToast(
      actionOutcome.executed
        ? actionOutcome.executed.label
        : 'Feed tuned from your conversation'
    );

    if (fromVoice || currentConfig.autoSpeakReplies) {
      handleSpeakMessage(assistantMsg);
    }
  }

  async function handleRemoveChatSignal(fieldKey, value) {
    if (!user) return;
    const currentList = user.chatState?.[fieldKey] || [];
    const nextUser = {
      ...user,
      chatState: {
        ...user.chatState,
        [fieldKey]: currentList.filter((item) => item !== value),
      },
    };
    await saveUpdatedUser(nextUser);
    showToast('Updated your interests & goals');
  }

  async function handleResetChatMemory() {
    if (!user) return;
    await saveUpdatedUser({
      ...user,
      chatState: {
        trackedInterests: [],
        currentNeeds: [],
        skillGaps: [],
        potentialSignals: [],
        strengthAreas: [],
        targetRoles: [],
        preferredKind: '',
        preferredField: '',
        urgencyFocus: false,
        conversationCount: 0,
        lastChatUpdatedAt: '',
      },
      chatMessages: [
        {
          id: `reset-${Date.now()}`,
          role: 'assistant',
          text: 'Fresh chat started! Share what you are building, your strengths, or goals — or ask me to perform a task like *"add a todo to finish AWS lab tomorrow"*.',
          timestamp: new Date().toISOString(),
          recommendations: [],
          actions: [],
        },
      ],
    });
    showToast('Preferences cleared');
  }

  async function handleUpdateSettings(partialSettings) {
    if (!user) return;
    await saveUpdatedUser({
      ...user,
      settings: {
        ...(user.settings || {}),
        ...partialSettings,
      },
    });
  }

  function handleExportData() {
    if (!user) return;
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      handle: user.handle,
      email: user.email,
      profile: user.profile,
      interaction: user.interaction,
      todos: user.todos,
      chatState: user.chatState,
      aiAudit: user.aiAudit,
      settings: user.settings,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'collect-life-my-data.json';
    anchor.click();
    URL.revokeObjectURL(url);
    showToast('Exported collect-life-my-data.json');
  }

  function handleSignOut() {
    clearGallerySession().catch(() => {});
    handleStopSpeech();
    signOutSession();
    setSession(null);
    setUser(null);
    setSelectedItemId(null);
    setReadinessOpen(false);
    setChatOpen(false);
    setSettingsOpen(false);
  }

  // Window 1: Sign In / Sign Up
  if (!session || !user) {
    return (
      <>
        <AuthWindow
          theme={theme}
          onToggleTheme={toggleTheme}
          onAuthenticated={handleAuthenticated}
        />
        <WelcomeGateModal isOpen={welcomeOpen} onEnter={handleDismissWelcome} />
      </>
    );
  }

  // Developer API Console Role Gate
  if (user.role === 'developer' && !previewStudentMode) {
    return (
      <DeveloperConsole
        user={user}
        session={session}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSignOut={handleSignOut}
        onOpenStudentDemo={() => setPreviewStudentMode(true)}
        onConfigUpdated={setLlmConfig}
      />
    );
  }

  // Company / Organization Recruiter Portal Gate
  if (user.role === 'company' && !previewStudentMode) {
    return (
      <CompanyPortal
        user={user}
        listings={companyListings}
        theme={theme}
        onToggleTheme={toggleTheme}
        onPublishListing={handlePublishCompanyListing}
        onDeleteListing={handleDeleteCompanyListing}
        onOpenStudentFeedPreview={() => setPreviewStudentMode(true)}
        onSignOut={handleSignOut}
      />
    );
  }

  // Window 2: Mandatory Credential & Onboarding Window (NOT in sidebar navigation)
  if (!user.onboardingComplete) {
    return (
      <>
        <OnboardingWindow
          user={user}
          theme={theme}
          onToggleTheme={toggleTheme}
          onCompleteOnboarding={handleCompleteOnboarding}
          onAllDocumentsVerified={handleAllDocsVerifiedFromForm}
          onSignOut={handleSignOut}
        />
        <IdCompletionPopup
          isOpen={idPopupOpen}
          studentName={user?.profile?.fullName}
          onClose={() => setIdPopupOpen(false)}
        />
        <WelcomeGateModal isOpen={welcomeOpen} onEnter={handleDismissWelcome} />
      </>
    );
  }

  const activeProviderSummary = getActiveProviderSummary(llmConfig, 'chatbot', sarvamEnvStatus);

  const pendingTodosCount = (user.todos || []).filter((t) => !t.completed).length;
  const savedTotalCount = new Set([
    ...(user.interaction?.savedIds || []),
    ...(user?.interaction?.favoriteIds || []),
  ]).size;

  function handleBrandClick() {
    setActiveNav('dashboard');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  return (
    <div className="mindly-viewport">
      {previewStudentMode && (user.role === 'developer' || user.role === 'company') && (
        <div className="preview-role-bar">
          <span>
            Previewing live Student Experience as <strong>{user.role === 'developer' ? 'Developer' : 'Company'}</strong>
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-pill btn-sm"
            onClick={() => setPreviewStudentMode(false)}
          >
            &larr; Return to {user.role === 'developer' ? 'Developer Console' : 'Company Portal'}
          </button>
        </div>
      )}
      <div className="mindly-shell">
        {/* Minimal 3-Part Mindly Top Navigation Bar */}
        <header className="mindly-navbar">
          <button
            type="button"
            className="mindly-brand-btn"
            onClick={handleBrandClick}
            aria-label="collect-life home"
          >
            <img
              src="/assets/collect-life-logo.png"
              alt="Collect Life — Track, Unlock, Grow"
              className="mindly-brand-logo"
            />
          </button>

          <nav className="mindly-nav-links" aria-label="Primary navigation">
            {TOP_NAV_LINKS.map((link) => {
              const isActive = activeNav === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  className={isActive ? 'mindly-nav-link mindly-nav-link-active' : 'mindly-nav-link'}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveNav(link.id)}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            className={
              activeNav === 'profile'
                ? 'mindly-nav-cta mindly-nav-cta-active'
                : 'mindly-nav-cta'
            }
            onClick={() => setActiveNav('profile')}
          >
            <span>Profile &amp; Saves</span>
            <IconArrowUpRight size={14} />
          </button>
        </header>

        {/* Sub-view Utility Bar (Only shown on non-Dashboard views so Dashboard Hero stays 100% pure) */}
        {activeNav !== 'dashboard' && (
          <div className="subview-utility-bar">
            <div className="subview-left">
              <button
                type="button"
                className="btn btn-secondary btn-pill btn-sm"
                onClick={handleBrandClick}
              >
                <IconChevronLeft size={14} />
                Dashboard
              </button>
              <h1 className="subview-title editorial-serif-sub">{PAGE_TITLES[activeNav]}</h1>
            </div>

            <div className="subview-search-wrap">
              <IconSearch size={15} />
              <label htmlFor="global-search" className="sr-only">
                Search scholarships, challenges, job vacancies, and free courses
              </label>
              <input
                id="global-search"
                type="search"
                placeholder="Filter feed or press ⌘K to jump..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className="cmd-k-trigger"
                onClick={() => setCmdOpen(true)}
                aria-label="Open quick command search"
                title="Open Quick Command Search (Cmd/Ctrl+K)"
              >
                <kbd className="kbd-hint mono-num">&#8984;K</kbd>
              </button>
            </div>

            <div className="subview-actions">
              <button
                type="button"
                className={activeNav === 'saves' ? 'filter-pill filter-pill-active' : 'filter-pill'}
                onClick={() => setActiveNav('saves')}
              >
                <IconBookmark size={13} />
                <span>My Saves</span>
                <span className="filter-pill-count mono-num">{savedTotalCount}</span>
              </button>

              <button
                type="button"
                className={activeNav === 'todos' ? 'filter-pill filter-pill-active' : 'filter-pill'}
                onClick={() => setActiveNav('todos')}
              >
                <IconCheckSquare size={13} />
                <span>To-Do</span>
                <span className="filter-pill-count mono-num">{pendingTodosCount}</span>
              </button>

              <button
                type="button"
                className="pulse-updated-badge"
                title="Click to refresh live JSON feeds"
                onClick={() => loadAllFeeds(true)}
              >
                <span className="live-pulse-dot" aria-hidden="true" />
                <span className="pulse-text mono-num">
                  {formatLastUpdated(challengesFeed.lastUpdated)}
                </span>
              </button>

              <button
                type="button"
                className="icon-btn"
                onClick={toggleTheme}
                aria-label="Toggle Dark or Light mode"
              >
                {theme === 'dark' ? <IconSun /> : <IconMoon />}
              </button>

              <button
                type="button"
                className={chatOpen ? 'ai-toggle-btn ai-toggle-btn-active' : 'ai-toggle-btn'}
                onClick={() => setChatOpen((prev) => !prev)}
                aria-expanded={chatOpen}
              >
                <IconBot size={15} />
                <span>Study Guide</span>
                <kbd className="kbd-hint mono-num">&#8984;J</kbd>
              </button>
            </div>
          </div>
        )}

        <div className="workspace-split">
          <main className={activeNav === 'dashboard' ? 'main-workspace main-workspace-hero' : 'main-workspace'}>
            {activeNav === 'dashboard' && (
              <DashboardView
                user={user}
                theme={theme}
                onToggleTheme={toggleTheme}
                ranked={ranked}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onOpenCommandPalette={() => setCmdOpen(true)}
                isLoading={isFeedLoading}
                feedError={feedError}
                onRetryFeeds={() => loadAllFeeds(true)}
                urgentAlerts={urgentAlerts}
                reduceMotion={reduceMotion}
                onOpenReadiness={() => setReadinessOpen(true)}
                onRunAudit={handleRunAccountAudit}
                isAuditing={isAuditing}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
                onNavigate={setActiveNav}
                onOpenChat={() => setChatOpen(true)}
                chatProviderLabel={activeProviderSummary.label}
                sarvamEnvStatus={sarvamEnvStatus}
                llmConfig={llmConfig}
                isGeneratingChat={isGeneratingChat}
                speakingMessageId={speakingMessageId}
                autoSpeak={Boolean(llmConfig.autoSpeakReplies)}
                onToggleAutoSpeak={() =>
                  updateLlmPreferences({ autoSpeakReplies: !llmConfig.autoSpeakReplies })
                }
                onSpeakMessage={handleSpeakMessage}
                onStopSpeech={handleStopSpeech}
                onSendMessage={handleSendChatMessage}
                onResetChat={handleResetChatMemory}
                onRemoveChatSignal={handleRemoveChatSignal}
                onSelectChatModel={(model) => updateLlmPreferences({ preferredChatModel: model })}
                onSelectTtsModel={(ttsModel) => updateLlmPreferences({ preferredTtsModel: ttsModel })}
                onSelectLanguage={(lang) => updateLlmPreferences({ preferredLanguage: lang })}
              />
            )}

            {activeNav === 'scholarships' && (
              <ScholarshipsView
                profile={user.profile}
                scholarships={ranked.scholarships}
                searchQuery={searchQuery}
                isLoading={isFeedLoading}
                reduceMotion={reduceMotion}
                onUploadVerifiedDoc={handleUploadVerifiedDocument}
                onRemoveDoc={handleRemoveVerifiedDocument}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
              />
            )}

            {activeNav === 'vacancies' && (
              <ChallengesView
                mode="vacancies"
                feedCategories={challengesFeed.categories}
                challenges={ranked.challenges}
                searchQuery={searchQuery}
                isFallback={isFallbackChallenges}
                fallbackNote={fallbackNote}
                isLoading={isFeedLoading}
                reduceMotion={reduceMotion}
                onRefresh={() => loadAllFeeds(true)}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
              />
            )}

            {activeNav === 'challenges' && (
              <ChallengesView
                mode="competitions"
                feedCategories={challengesFeed.categories}
                challenges={ranked.challenges}
                searchQuery={searchQuery}
                isFallback={isFallbackChallenges}
                fallbackNote={fallbackNote}
                isLoading={isFeedLoading}
                reduceMotion={reduceMotion}
                onRefresh={() => loadAllFeeds(true)}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
              />
            )}

            {activeNav === 'courses' && (
              <CoursesView
                courses={ranked.courses}
                profile={user.profile}
                searchQuery={searchQuery}
                isLoading={isFeedLoading}
                reduceMotion={reduceMotion}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
              />
            )}

            {activeNav === 'gallery' && (
              <MyGalleryView user={user} session={session} onToast={showToast} />
            )}

            {activeNav === 'saves' && (
              <SavesView
                user={user}
                ranked={ranked}
                searchQuery={searchQuery}
                reduceMotion={reduceMotion}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
                onSetPipelineStatus={handleSetPipelineStatus}
                onNavigate={setActiveNav}
              />
            )}

            {activeNav === 'todos' && (
              <TodosView
                todos={user.todos || []}
                urgentAlerts={urgentAlerts}
                user={user}
                onAddTodo={handleAddTodo}
                onToggleTodo={handleToggleTodo}
                onDeleteTodo={handleDeleteTodo}
                onOpenSettings={() => setSettingsOpen(true)}
                onToast={showToast}
              />
            )}

            {activeNav === 'profile' && (
              <ProfileView
                user={user}
                ranked={ranked}
                reduceMotion={reduceMotion}
                onRunAudit={handleRunAccountAudit}
                auditResult={user.aiAudit}
                isAuditing={isAuditing}
                onOpenItemById={(id) => setSelectedItemId(id)}
                onSaveCredentials={handleUpdateCredentials}
                onSaveAchievement={handleSaveAchievement}
                onDeleteAchievement={handleDeleteAchievement}
                onUploadVerifiedDoc={handleUploadVerifiedDocument}
                onRemoveDoc={handleRemoveVerifiedDocument}
                onAllDocumentsVerified={handleAllDocsVerifiedFromForm}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenDetails={handleOpenDetails}
                onToggleSave={handleToggleSave}
                onToggleFavorite={handleToggleFavorite}
                onRemoveChatSignal={handleRemoveChatSignal}
                onOpenChat={() => setChatOpen(true)}
              />
            )}
          </main>

          <AiChatPanel
            isOpen={chatOpen}
            chatState={user.chatState}
            messages={user.chatMessages || []}
            activeProviderLabel={activeProviderSummary.label}
            sarvamEnvStatus={sarvamEnvStatus}
            llmConfig={llmConfig}
            isGenerating={isGeneratingChat}
            speakingMessageId={speakingMessageId}
            onSpeakMessage={handleSpeakMessage}
            onStopSpeech={handleStopSpeech}
            onSendMessage={handleSendChatMessage}
            onRemoveInterest={handleRemoveChatSignal}
            onOpenRecommendation={(id) => setSelectedItemId(id)}
            onClose={() => setChatOpen(false)}
          />
        </div>
      </div>

      {/* First-Visit Welcome Gate Modal */}
      <WelcomeGateModal isOpen={welcomeOpen} onEnter={handleDismissWelcome} />

      {/* Left Tilted Card -> Profile & Document Readiness Checklist Drawer */}
      <ReadinessDrawer
        isOpen={readinessOpen}
        user={user}
        ranked={ranked}
        auditResult={user.aiAudit}
        isAuditing={isAuditing}
        onUploadVerifiedDoc={handleUploadVerifiedDocument}
        onRemoveDoc={handleRemoveVerifiedDocument}
        onRunAudit={handleRunAccountAudit}
        onNavigate={setActiveNav}
        onOpenItemById={(id) => setSelectedItemId(id)}
        onClose={() => setReadinessOpen(false)}
      />

      <IdCompletionPopup
        isOpen={idPopupOpen}
        studentName={user?.profile?.fullName}
        onClose={() => setIdPopupOpen(false)}
        onExplore={() => setActiveNav('scholarships')}
      />

      {/* Right-Side Slide-Over Details Drawer */}
      <DetailsDrawer
        item={selectedItem}
        checklistMap={user.interaction?.checklistProgress || {}}
        onToggleChecklistDoc={handleToggleChecklistDoc}
        onToggleSave={handleToggleSave}
        onToggleFavorite={handleToggleFavorite}
        onSetPipelineStatus={handleSetPipelineStatus}
        onAddTodoFromItem={handleAddTodoFromItem}
        onDismiss={handleDismissItem}
        onToast={showToast}
        onClose={() => setSelectedItemId(null)}
      />

      {/* Global Cmd/Ctrl+K Command Palette */}
      <CommandPaletteModal
        isOpen={cmdOpen}
        ranked={ranked}
        todos={user.todos || []}
        onSelectRoute={setActiveNav}
        onOpenItem={(item) => handleOpenDetails(item)}
        onOpenChat={() => setChatOpen(true)}
        onClose={() => setCmdOpen(false)}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        theme={theme}
        user={user}
        llmConfig={llmConfig}
        sarvamEnvStatus={sarvamEnvStatus || { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' }}
        onUpdateLlmConfig={setLlmConfig}
        onToggleTheme={toggleTheme}
        onUpdateSettings={handleUpdateSettings}
        onResetChatMemory={handleResetChatMemory}
        onExportData={handleExportData}
        onSignOut={handleSignOut}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Live Feedback Toast */}
      {toastMessage && (
        <div className="toast-pill" role="status" aria-live="polite">
          <IconSparkles size={14} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
