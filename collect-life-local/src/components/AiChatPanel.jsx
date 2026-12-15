import { useEffect, useRef, useState } from 'react';
import { IconBot, IconSend, IconSparkles, IconX } from './Icons.jsx';

const STARTER_PROMPTS = [
  'Free NPTEL or CS50 courses to learn DSA & Python',
  'Paid summer internships in cloud & AWS',
  'UI/UX or drawing contests closing soon',
  'Scholarships for low-income UG students',
];

/**
 * Collapsible right-hand AI Study & Opportunity Guide side panel.
 * Routes through Developer-configured custom LLM APIs when present,
 * falling back seamlessly to our zero-cost Fast Local Rule Engine.
 */
export default function AiChatPanel({
  isOpen,
  chatState,
  messages,
  activeProviderLabel = 'Fast Local Rule Engine',
  isGenerating = false,
  onSendMessage,
  onRemoveInterest,
  onOpenRecommendation,
  onOpenAiSettings,
  onClose,
}) {
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length]);

  if (!isOpen) return null;

  const trackedInterests = chatState?.trackedInterests || [];
  const currentNeeds = chatState?.currentNeeds || [];
  const skillGaps = chatState?.skillGaps || [];
  const hasSignals =
    trackedInterests.length > 0 || currentNeeds.length > 0 || skillGaps.length > 0;

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInput('');
  }

  return (
    <aside className="chat-panel" aria-label="AI Study and Opportunity Guide">
      <div className="chat-panel-header">
        <div className="chat-header-title">
          <span className="chat-avatar-badge">
            <IconBot size={16} />
          </span>
          <div>
            <h2>AI Study &amp; Opportunity Guide</h2>
            <span className="chat-subtitle">Sarvam AI + Local Guide · ⌘J</span>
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

      {/* Active AI Engine Status Pill */}
      <div className="qwen-status-strip">
        <div className="qwen-status-row">
          <span className="qwen-dot qwen-dot-ready" aria-hidden="true" />
          <span className="qwen-status-text mono-num">
            {isGenerating ? `Thinking via ${activeProviderLabel}...` : `Active: ${activeProviderLabel}`}
          </span>
          {onOpenAiSettings && (
            <button
              type="button"
              className="qwen-manage-btn"
              onClick={onOpenAiSettings}
              title="Configure Sarvam AI API keys"
            >
              Sarvam Keys
            </button>
          )}
        </div>
      </div>

      {hasSignals && (
        <div className="chat-signals-bar">
          <div className="chat-signals-top">
            <span className="signals-label">Your Interests &amp; Goals:</span>
            <span className="chat-updated-inline">
              <IconSparkles size={11} /> Updated from your preferences
            </span>
          </div>
          <div className="signals-chips">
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
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={msg.role === 'user' ? 'chat-msg chat-msg-user' : 'chat-msg chat-msg-assistant'}
          >
            {msg.engineLabel && (
              <span className="chat-engine-pill mono-num">{msg.engineLabel}</span>
            )}
            <p className="chat-msg-text">{msg.text}</p>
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
          </div>
        ))}
        {isGenerating && (
          <div className="chat-msg chat-msg-assistant">
            <p className="chat-msg-text muted-copy">Thinking locally...</p>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="chat-starters">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="starter-chip"
            onClick={() => onSendMessage(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>

      <form className="chat-input-form" onSubmit={handleSubmit}>
        <label htmlFor="ai-guide-input" className="sr-only">
          Ask AI Study &amp; Opportunity Guide for courses, scholarships, or roles
        </label>
        <input
          id="ai-guide-input"
          type="text"
          placeholder="Ask for free courses, scholarships, or internships..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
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
