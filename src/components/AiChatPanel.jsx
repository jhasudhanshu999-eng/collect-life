import { useEffect, useRef, useState } from 'react';
import { startVoiceCapture } from '../utils/voiceInput.js';
import SafeMessageText from './SafeMessageText.jsx';
import {
  IconBot,
  IconCheck,
  IconMic,
  IconSend,
  IconSparkles,
  IconStop,
  IconVolume,
  IconX,
} from './Icons.jsx';

const STARTER_PROMPTS = [
  'Free NPTEL or CS50 courses to learn DSA & Python',
  'Paid summer internships in cloud & AWS',
  'Add a todo to polish my resume tomorrow',
  'Scholarships for low-income UG students',
];

/**
 * Collapsible right-hand AI Study, Opportunity & Voice Agent side panel (⌘J).
 * Shares state, Sarvam AI routing, voice narration/listening, and safe UI actions
 * with the embedded Dashboard AI Studio.
 */
export default function AiChatPanel({
  isOpen,
  chatState,
  messages,
  activeProviderLabel = 'Fast Local Rule Engine',
  sarvamEnvStatus = null,
  llmConfig = {},
  isGenerating = false,
  speakingMessageId = '',
  onSpeakMessage,
  onStopSpeech,
  onSendMessage,
  onRemoveInterest,
  onOpenRecommendation,
  onClose,
}) {
  const [input, setInput] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('idle');
  const [voiceError, setVoiceError] = useState('');
  const recorderRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length]);

  useEffect(() => {
    return () => recorderRef.current?.stop?.();
  }, []);

  if (!isOpen) return null;

  const trackedInterests = chatState?.trackedInterests || [];
  const currentNeeds = chatState?.currentNeeds || [];
  const skillGaps = chatState?.skillGaps || [];
  const potentialSignals = chatState?.potentialSignals || [];
  const strengthAreas = chatState?.strengthAreas || [];
  const hasSignals =
    trackedInterests.length > 0 ||
    currentNeeds.length > 0 ||
    skillGaps.length > 0 ||
    potentialSignals.length > 0 ||
    strengthAreas.length > 0;

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSendMessage(trimmed, { fromVoice: false });
    setInput('');
  }

  const isListening =
    voiceStatus === 'listening-sarvam' || voiceStatus === 'listening-browser';

  function handleToggleMic() {
    setVoiceError('');
    if (isListening) {
      recorderRef.current?.stop?.();
      return;
    }
    onStopSpeech?.();
    recorderRef.current = startVoiceCapture({
      languageCode: llmConfig?.preferredLanguage || 'en-IN',
      mode: 'codemix',
      sarvamEnvStatus,
      llmConfig,
      onStatusChange: setVoiceStatus,
      onError: setVoiceError,
      onTranscript: (transcript) => {
        if (transcript) {
          onSendMessage(transcript, { fromVoice: true });
        }
      },
    });
  }

  return (
    <aside className="chat-panel" aria-label="AI Study and Opportunity Guide">
      <div className="chat-panel-header">
        <div className="chat-header-title">
          <span className="chat-avatar-badge">
            <IconBot size={16} />
          </span>
          <div>
            <h2>AI Guide &amp; Voice Agent</h2>
            <span className="chat-subtitle">Sarvam AI + Local fallback · ⌘J</span>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close AI Study and Opportunity Guide"
        >
          <IconX />
        </button>
      </div>

      <div className="qwen-status-strip">
        <div className="qwen-status-row">
          <span className="qwen-dot qwen-dot-ready" aria-hidden="true" />
          <span className="qwen-status-text mono-num">
            {isGenerating ? `Thinking via ${activeProviderLabel}...` : `Active: ${activeProviderLabel}`}
          </span>
        </div>
      </div>

      {hasSignals && (
        <div className="chat-signals-bar">
          <div className="chat-signals-top">
            <span className="signals-label">Interests &amp; Potential:</span>
            <span className="chat-updated-inline">
              <IconSparkles size={11} /> Feed Tuned
            </span>
          </div>
          <div className="signals-chips">
            {potentialSignals.map((trait) => (
              <span key={`pot-${trait}`} className="signal-chip signal-chip-potential">
                {trait}
                <button
                  type="button"
                  aria-label={`Remove potential trait ${trait}`}
                  onClick={() => onRemoveInterest('potentialSignals', trait)}
                >
                  <IconX size={11} />
                </button>
              </span>
            ))}
            {trackedInterests.map((tag) => (
              <span key={`int-${tag}`} className="signal-chip">
                {tag}
                <button
                  type="button"
                  aria-label={`Remove tracked interest ${tag}`}
                  onClick={() => onRemoveInterest('trackedInterests', tag)}
                >
                  <IconX size={11} />
                </button>
              </span>
            ))}
            {strengthAreas.map((str) => (
              <span key={`str-${str}`} className="signal-chip">
                Strength: {str}
                <button
                  type="button"
                  aria-label={`Remove strength ${str}`}
                  onClick={() => onRemoveInterest('strengthAreas', str)}
                >
                  <IconX size={11} />
                </button>
              </span>
            ))}
            {skillGaps.map((gap) => (
              <span key={`gap-${gap}`} className="signal-chip">
                Learn: {gap}
                <button
                  type="button"
                  aria-label={`Remove skill goal ${gap}`}
                  onClick={() => onRemoveInterest('skillGaps', gap)}
                >
                  <IconX size={11} />
                </button>
              </span>
            ))}
            {currentNeeds.map((need) => (
              <span key={`need-${need}`} className="signal-chip signal-chip-need">
                {need}
                <button
                  type="button"
                  aria-label={`Remove tracked need ${need}`}
                  onClick={() => onRemoveInterest('currentNeeds', need)}
                >
                  <IconX size={11} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="chat-messages">
        {messages.map((msg) => {
          const isSpeaking = speakingMessageId === msg.id;
          return (
            <div
              key={msg.id}
              className={msg.role === 'user' ? 'chat-msg chat-msg-user' : 'chat-msg chat-msg-assistant'}
            >
              {msg.engineLabel && (
                <span className="chat-engine-pill mono-num">{msg.engineLabel}</span>
              )}
              <SafeMessageText text={msg.text} className="chat-msg-text" />
              {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                <div className="llm-action-row" style={{ marginTop: 6 }}>
                  {msg.actions.map((act, idx) => (
                    <span key={`${msg.id}-pa-${idx}`} className="llm-action-chip">
                      <IconCheck size={11} />
                      {act.label}
                    </span>
                  ))}
                </div>
              )}
              {Array.isArray(msg.recommendations) && msg.recommendations.length > 0 && (
                <div className="chat-recs">
                  {msg.recommendations.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      className="chat-rec-btn"
                      onClick={() => onOpenRecommendation(rec.id, rec.itemType)}
                    >
                      <span className="chat-rec-score mono-num">{rec.matchScore}%</span>
                      <span className="chat-rec-info">
                        <strong>{rec.title}</strong>
                        <small>{rec.subtitle}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {msg.role === 'assistant' && (
                <div className="llm-msg-actions" style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className={`llm-listen-btn ${isSpeaking ? 'is-speaking' : ''}`}
                    onClick={() => (isSpeaking ? onStopSpeech?.() : onSpeakMessage?.(msg))}
                  >
                    {isSpeaking ? <IconStop size={10} /> : <IconVolume size={11} />}
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {isGenerating && (
          <div className="chat-msg chat-msg-assistant">
            <p className="chat-msg-text muted-copy">Thinking &amp; tuning feed...</p>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {(voiceStatus !== 'idle' || voiceError) && (
        <div className={`llm-voice-banner side-voice-banner ${voiceError ? 'is-error' : ''}`} role="status">
          {voiceError
            ? voiceError
            : voiceStatus === 'transcribing'
              ? 'Transcribing with Saaras v4...'
              : 'Listening — tap Stop when done'}
        </div>
      )}

      <div className="chat-starters">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="starter-chip"
            onClick={() => onSendMessage(prompt, { fromVoice: false })}
          >
            {prompt}
          </button>
        ))}
      </div>

      <form className="chat-input-form" onSubmit={handleSubmit}>
        <label htmlFor="ai-guide-input" className="sr-only">
          Ask AI Study &amp; Opportunity Guide for courses, scholarships, or app actions
        </label>
        <input
          id="ai-guide-input"
          type="text"
          placeholder="Ask or command (e.g. 'open scholarships')..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="button"
          className={`llm-mic-btn compact ${isListening ? 'is-listening' : ''}`}
          onClick={handleToggleMic}
          disabled={voiceStatus === 'transcribing'}
          aria-label={isListening ? 'Stop voice input' : 'Talk to AI Guide'}
          title={isListening ? 'Stop listening' : 'Voice command (Saaras v4 / Web Speech)'}
        >
          {isListening ? <IconStop size={13} /> : <IconMic size={15} />}
        </button>
        <button
          type="submit"
          className="btn btn-primary btn-pill chat-send-btn"
          aria-label="Send message"
          disabled={isGenerating}
        >
          <IconSend />
        </button>
      </form>
    </aside>
  );
}
