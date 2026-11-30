import { useState } from 'react';
import { PINTEREST_BOARD_URL, pickShuffledInspiration } from '../data/inspirationItems.js';
import { IconArrowUpRight, IconSparkles } from './Icons.jsx';

export default function InspirationStrip() {
  const [cards, setCards] = useState(() => pickShuffledInspiration(4));
  const [shuffleCount, setShuffleCount] = useState(0);

  function handleShuffle() {
    setCards(pickShuffledInspiration(4));
    setShuffleCount((n) => n + 1);
  }

  return (
    <section className="inspiration-section" aria-label="Curated Student Inspiration Moodboard">
      <div className="inspiration-head">
        <div>
          <span className="inspiration-kicker">Mindful Studio & Inspiration</span>
          <h2 className="inspiration-title">Focus moodboard for your next build</h2>
        </div>
        <div className="inspiration-actions">
          <button
            type="button"
            className="secondary-btn small"
            onClick={handleShuffle}
            aria-label="Shuffle Inspiration cards"
          >
            <IconSparkles size={14} /> Shuffle Inspiration{shuffleCount > 0 ? ` (${shuffleCount})` : ''}
          </button>
          <a
            href={PINTEREST_BOARD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-btn small insp-ext-link"
          >
            Open Pinterest Board <IconArrowUpRight size={13} />
          </a>
        </div>
      </div>

      <div className="inspiration-grid">
        {cards.map((item) =>
          item.type === 'image' ? (
            <article key={`${item.id}-${shuffleCount}`} className="insp-card insp-card--image">
              <div className="insp-media-wrap">
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="insp-image"
                />
                <span className="insp-pill">{item.kicker}</span>
              </div>
              <div className="insp-body">
                <h3>{item.title}</h3>
                <p>{item.subtitle}</p>
              </div>
            </article>
          ) : (
            <article
              key={`${item.id}-${shuffleCount}`}
              className={`insp-card insp-card--quote tone-${item.tone || 'warm'}`}
            >
              <span className="insp-pill">{item.kicker}</span>
              <blockquote>“{item.quote}”</blockquote>
              <footer>— {item.author}</footer>
            </article>
          )
        )}
      </div>
    </section>
  );
}
