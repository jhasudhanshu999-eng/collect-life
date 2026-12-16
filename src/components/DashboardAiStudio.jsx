import { useEffect, useMemo, useRef, useState } from 'react';
import { SARVAM_MODEL_OPTIONS } from '../services/llmRouter.js';
import { computeStudentPotentialSnapshot } from '../utils/chatTracker.js';
import { startVoiceCapture } from '../utils/voiceInput.js';
import SafeMessageText from './SafeMessageText.jsx';
import {
  IconCheck,
  IconFourPointStar,
  IconMic,
  IconRefresh,
  IconSend,
  IconSparkles,
  IconStop,
  IconVolume,
  IconVolumeOff,
  IconX,
} from './Icons.jsx';

const STARTER_CARDS = [
  {
    title: 'Discover my potential & tune feed',
    prompt: 'I have built React & AWS serverless projects and love leading hackathon teams — analyze my potential and tune my recommendations.',
  },
  {
    title: 'Find internships + free skill track',
    prompt: 'I want paid summer cloud internships and free NPTEL courses to master DSA & Python.',
  },
  {
    title: 'Run an agent task right now',
    prompt: 'Add a todo to polish my SIH pitch deck tomorrow',
  },
  {
    title: 'Scholarships & document check',
    prompt: 'Check my scholarship readiness and show low-income UG scholarships closing soon.',
  },
];

/**
 * ChatGPT / Gemini-style embedded Dashboard AI Companion & Voice Agent Studio.
 * Replaces the old Pinterest inspiration strip directly above Recommended for You.
 * Continuously tracks interests, strengths, potential traits, target roles, and skill gaps,
 * executes safe in-app actions, and supports Sarvam AI chat + Bulbul TTS + Saaras v4 STT.
 */
export default function DashboardAiStudio({
  user,
  chatMessages = [],
  chatState = {},
  activeProviderLabel = 'Fast Local Rule Engine',
  sarvamEnvStatus = null,
  llmConfig = {},
  isGenerating = false,
  speakingMessageId = '',
  autoSpeak = false,
  onToggleAutoSpeak,
  onSpeakMessage,
  onStopSpeech,
  onSendMessage,
  onResetChat,
  onRemoveSignal,
  onOpenRecommendation,
  onSelectChatModel,
  onSelectTtsModel,
  onSelectLanguage,
  onOpenSidePanel,
}) {
  const [input, setInput] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('idle'); // idle | listening-sarvam | listening-browser | transcribing
  const [voiceError, setVoiceError] = useState('');
  const [showSignals, setShowSignals] = useState(true);
  const recorderRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const selectedChatModel =
    llmConfig?.preferredChatModel || sarvamEnvStatus?.defaultModel || 'sarvam-105b';
  const selectedTtsModel = llmConfig?.preferredTtsModel || 'bulbul:v4-flash';
  const selectedLanguage = llmConfig?.preferredLanguage || 'en-IN';
  const hasSarvamLive = Boolean(
    sarvamEnvStatus?.proxyAvailable && sarvamEnvStatus?.envKeysCount > 0
  );

  const potentialSnapshot = useMemo(
    () => computeStudentPotentialSnapshot(user?.profile, chatState),
    [user?.profile, chatState]
  );

  const signalChips = useMemo(() => {
    const items = [];
    for (const s of chatState.potentialSignals || []) {
      items.push({ key: 'potentialSignals', val: s, label: s, kind: 'potential' });
    }
    for (const s of chatState.trackedInterests || []) {
      items.push({ key: 'trackedInterests', val: s, label: s, kind: 'interest' });
    }
    for (const s of chatState.strengthAreas || []) {
      items.push({ key: 'strengthAreas', val: s, label: `Strength: ${s}`, kind: 'strength' });
    }
    for (const s of chatState.targetRoles || []) {
      items.push({ key: 'targetRoles', val: s, label: `Target: ${s}`, kind: 'role' });
    }
    for (const s of chatState.skillGaps || []) {
      items.push({ key: 'skillGaps', val: s, label: `Learn: ${s}`, kind: 'gap' });
    }
    for (const s of chatState.currentNeeds || []) {
      items.push({ key: 'currentNeeds', val: s, label: s, kind: 'need' });
    }
    return items;
  }, [chatState]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatMessages.length, isGenerating]);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop?.();
    };
  }, []);

  function resizeTextarea(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }

  function submitText(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed || isGenerating) return;
    setVoiceError('');
    onSendMessage?.(trimmed, { fromVoice: false });
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitText(input);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitText(input);
    }
  }

  function handleToggleMic() {
    setVoiceError('');
    if (voiceStatus === 'listening-sarvam' || voiceStatus === 'listening-browser') {
      recorderRef.current?.stop?.();
      return;
    }
    onStopSpeech?.();
    recorderRef.current = startVoiceCapture({
      languageCode: selectedLanguage,
      mode: 'codemix',
      sarvamEnvStatus,
      llmConfig,
      onStatusChange: (status) => setVoiceStatus(status),
      onError: (err) => setVoiceError(err),
      onTranscript: (transcript) => {
        if (transcript) {
          onSendMessage?.(transcript, { fromVoice: true });
        }
      },
    });
  }

  const isListening =
    voiceStatus === 'listening-sarvam' || voiceStatus === 'listening-browser';
  const showWelcomeStarters = chatMessages.length <= 1;

  return (
    <section
      id="ai-studio"
      className="llm-studio-section"
      aria-label="collect-life AI Companion and Voice Agent"
    >
      <div className="llm-studio-shell">
        {/* Studio Header (ChatGPT / Gemini clean top bar) */}
        <header className="llm-studio-header">
          <div className="llm-studio-brand">
            <span className="llm-studio-sparkle" aria-hidden="true">
              <IconFourPointStar size={14} />
            </span>
            <div>
              <div className="llm-studio-title-row">
                <h2>collect-life AI</h2>
                <span
                  className={`llm-status-pill mono-num ${hasSarvamLive ? 'is-live' : ''}`}
                  title="Active reasoning & voice backend"
                >
                  <span className="llm-status-dot" aria-hidden="true" />
                  {activeProviderLabel}
                </span>
              </div>
              <p className="llm-studio-sub">
                Chat naturally, talk by voice, or run app tasks — continuously tunes your recommendations below.
              </p>
            </div>
          </div>

          <div className="llm-studio-controls">
            <label className="sr-only" htmlFor="studio-chat-model">
              Select AI Chat Model
            </label>
            <select
              id="studio-chat-model"
              className="llm-mini-select"
              value={selectedChatModel}
              onChange={(e) => onSelectChatModel?.(e.target.value)}
              title="Choose Sarvam V2 chat model or Local Engine"
            >
              {SARVAM_MODEL_OPTIONS.chat.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="studio-tts-model">
              Select Voice Narration Model
            </label>
            <select
              id="studio-tts-model"
              className="llm-mini-select"
              value={selectedTtsModel}
              onChange={(e) => onSelectTtsModel?.(e.target.value)}
              title="Choose Sarvam Bulbul voice model or browser voice"
            >
              {SARVAM_MODEL_OPTIONS.tts.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="studio-lang-select">
              Select Language
            </label>
            <select
              id="studio-lang-select"
              className="llm-mini-select llm-mini-select-narrow"
              value={selectedLanguage}
              onChange={(e) => onSelectLanguage?.(e.target.value)}
              title="Preferred voice narration & listening language"
            >
              {SARVAM_MODEL_OPTIONS.languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.code}
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`llm-icon-pill ${autoSpeak ? 'is-active' : ''}`}
              onClick={onToggleAutoSpeak}
              title={autoSpeak ? 'Auto-narrate replies: ON' : 'Auto-narrate replies: OFF'}
              aria-pressed={autoSpeak}
            >
              {autoSpeak ? <IconVolume size={14} /> : <IconVolumeOff size={14} />}
              <span className="hide-xs">{autoSpeak ? 'Voice On' : 'Narrate'}</span>
            </button>

            <button
              type="button"
              className="llm-icon-pill"
              onClick={onResetChat}
              title="Start a fresh chat and clear tracked memory"
            >
              <IconRefresh size={13} />
              <span className="hide-xs">New Chat</span>
            </button>
          </div>
        </header>

        {/* Live Algorithm Tuning & Potential Strip */}
        <div className="llm-tuning-bar">
          <button
            type="button"
            className="llm-tuning-summary"
            onClick={() => setShowSignals((prev) => !prev)}
            aria-expanded={showSignals}
          >
            <IconSparkles size={14} />
            <strong>Algorithm Tuning</strong>
            <span className="llm-tuning-score mono-num">
              {potentialSnapshot.tuningScore}% · {potentialSnapshot.readinessLabel}
            </span>
            <span className="llm-tuning-trait">
              {potentialSnapshot.topTrait}
            </span>
            <span className="llm-tuning-toggle-label">
              {showSignals ? 'Hide signals' : `${signalChips.length} tracked`}
            </span>
          </button>

          {showSignals && (
            <div className="llm-tuning-chips">
              {signalChips.length === 0 ? (
                <span className="llm-tuning-empty">
                  Mention skills, projects you built, roles, or goals — tracked interests &amp; potential appear here and re-rank your feed instantly.
                </span>
              ) : (
                signalChips.map((chip) => (
                  <span key={`${chip.key}-${chip.val}`} className={`llm-signal-chip kind-${chip.kind}`}>
                    {chip.label}
                    <button
                      type="button"
                      onClick={() => onRemoveSignal?.(chip.key, chip.val)}
                      aria-label={`Remove ${chip.label}`}
                    >
                      <IconX size={11} />
                    </button>
                  </span>
                ))
              )}
            </div>
          )}
        </div>

        {/* Conversation Thread */}
        <div className="llm-chat-thread" role="log" aria-live="polite">
          {chatMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSpeaking = speakingMessageId === msg.id;
            return (
              <article
                key={msg.id}
                className={`llm-turn ${isUser ? 'llm-turn-user' : 'llm-turn-assistant'}`}
              >
                {!isUser && (
                  <span className="llm-avatar-mark" aria-hidden="true">
                    <IconFourPointStar size={12} />
                  </span>
                )}

                <div className="llm-turn-content">
                  <div className="llm-turn-meta">
                    <span className="llm-turn-role">
                      {isUser ? (user?.profile?.fullName?.split(' ')[0] || 'You') : 'collect-life AI'}
                    </span>
                    {msg.fromVoice && <span className="llm-badge-soft">Voice</span>}
                    {msg.engineLabel && (
                      <span className="llm-badge-engine mono-num">{msg.engineLabel}</span>
                    )}
                  </div>

                  <div className={`llm-bubble ${isUser ? 'is-user' : 'is-assistant'}`}>
                    <SafeMessageText text={msg.text} />
                  </div>

                  {/* Executed Web-App Agent Action Confirmations */}
                  {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                    <div className="llm-action-row">
                      {msg.actions.map((act, idx) => (
                        <span key={`${msg.id}-act-${idx}`} className="llm-action-chip">
                          <IconCheck size={12} />
                          {act.label}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Clickable Matched Opportunities */}
                  {!isUser && Array.isArray(msg.recommendations) && msg.recommendations.length > 0 && (
                    <div className="llm-rec-cards">
                      {msg.recommendations.map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          className="llm-rec-card"
                          onClick={() => onOpenRecommendation?.(rec.id, rec.itemType)}
                        >
                          <span className="llm-rec-score mono-num">{rec.matchScore}%</span>
                          <span className="llm-rec-copy">
                            <strong>{rec.title}</strong>
                            <small>{rec.subtitle}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Per-message Voice Narration Control */}
                  {!isUser && (
                    <div className="llm-msg-actions">
                      <button
                        type="button"
                        className={`llm-listen-btn ${isSpeaking ? 'is-speaking' : ''}`}
                        onClick={() =>
                          isSpeaking ? onStopSpeech?.() : onSpeakMessage?.(msg)
                        }
                      >
                        {isSpeaking ? <IconStop size={11} /> : <IconVolume size={12} />}
                        <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {isGenerating && (
            <div className="llm-turn llm-turn-assistant">
              <span className="llm-avatar-mark is-pulse" aria-hidden="true">
                <IconFourPointStar size={12} />
              </span>
              <div className="llm-turn-content">
                <div className="llm-bubble is-assistant llm-thinking-bubble">
                  <span className="thinking-dots" aria-hidden="true">
                    <span /><span /><span />
                  </span>
                  Thinking &amp; tuning your recommendations...
                </div>
              </div>
            </div>
          )}

          {showWelcomeStarters && (
            <div className="llm-starters-grid">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  className="llm-starter-card"
                  onClick={() => submitText(card.prompt)}
                >
                  <strong>{card.title}</strong>
                  <span>{card.prompt}</span>
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Live Voice Status / Error Bar */}
        {(voiceStatus !== 'idle' || voiceError) && (
          <div className={`llm-voice-banner ${voiceError ? 'is-error' : ''}`} role="status">
            {voiceError ? (
              <span>{voiceError}</span>
            ) : (
              <>
                <span className="voice-pulse-bars" aria-hidden="true">
                  <span /><span /><span /><span />
                </span>
                <span>
                  {voiceStatus === 'listening-sarvam'
                    ? 'Listening via Sarvam Saaras v4 — click Stop when finished speaking...'
                    : voiceStatus === 'listening-browser'
                      ? 'Listening via Browser Voice — speak your question or command...'
                      : 'Transcribing speech with Saaras v4...'}
                </span>
                {isListening && (
                  <button
                    type="button"
                    className="llm-voice-stop-btn"
                    onClick={() => recorderRef.current?.stop?.()}
                  >
                    <IconStop size={11} /> Stop &amp; Send
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* ChatGPT / Gemini-style Floating Composer */}
        <form className="llm-composer" onSubmit={handleFormSubmit}>
          <textarea
            ref={textareaRef}
            id="dashboard-ai-input"
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              resizeTextarea(e.target);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Message collect-life AI... ask anything, share what you built, or say 'add a todo to apply for SIH tomorrow'"
            aria-label="Message collect-life AI Companion and Voice Agent"
          />
          <div className="llm-composer-actions">
            <button
              type="button"
              className="llm-dock-btn"
              onClick={onOpenSidePanel}
              title="Open compact AI Guide side panel (⌘J)"
            >
              ⌘J
            </button>
            <button
              type="button"
              className={`llm-mic-btn ${isListening ? 'is-listening' : ''}`}
              onClick={handleToggleMic}
              disabled={voiceStatus === 'transcribing'}
              title={
                isListening
                  ? 'Stop listening and send voice command'
                  : 'Talk to Voice Agent (Sarvam Saaras v4 / Web Speech)'
              }
              aria-label={isListening ? 'Stop voice recording' : 'Start talking to Voice Agent'}
            >
              {isListening ? <IconStop size={14} /> : <IconMic size={16} />}
            </button>
            <button
              type="submit"
              className="llm-send-btn"
              disabled={!input.trim() || isGenerating}
              aria-label="Send message to collect-life AI"
            >
              <IconSend size={15} />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
