import { useCallback, useEffect, useRef, useState } from 'react';
import OpportunityCard from './OpportunityCard.jsx';

/**
 * Pinterest-Style Masonry Gallery with Reliable Infinite Scroll & Explicit Controls:
 * - Multi-column Pinterest masonry layout (1 col -> 2 cols -> 3 cols)
 * - Reliable scroll + IntersectionObserver batching (never stalls at 6 / 23)
 * - Explicit "Load More (6 / 23)" and "Show All" buttons + inline retry fallback
 * - Locked 60 FPS scroll-velocity skew via rAF custom CSS properties
 */
export default function KineticGallery({
  items = [],
  batchSize = 9,
  reduceMotion = false,
  hasError = false,
  onRetry,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const [visibleCount, setVisibleCount] = useState(batchSize);
  const gridRef = useRef(null);
  const sentinelRef = useRef(null);

  useEffect(() => {
    setVisibleCount((prev) => Math.max(batchSize, Math.min(prev, items.length || batchSize)));
  }, [items.length, batchSize]);

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => {
      if (prev >= items.length) return prev;
      return Math.min(items.length, prev + batchSize);
    });
  }, [items.length, batchSize]);

  const showAll = useCallback(() => {
    setVisibleCount(items.length);
  }, [items.length]);

  // Re-attach IntersectionObserver whenever visibleCount changes so consecutive batches never stall
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || visibleCount >= items.length || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { rootMargin: '220px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, items.length, loadMore]);

  // Velocity-reactive scroll skew + bottom-proximity fallback check
  useEffect(() => {
    let lastY = window.scrollY;
    let targetSkew = 0;
    let currentSkew = 0;
    let rafId = 0;

    function onScroll() {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      if (!reduceMotion) {
        targetSkew = Math.max(-2.0, Math.min(2.0, dy * 0.04));
      }

      if (sentinelRef.current && visibleCount < items.length) {
        const rect = sentinelRef.current.getBoundingClientRect();
        if (rect.top <= window.innerHeight + 220) {
          loadMore();
        }
      }
    }

    function animate() {
      if (reduceMotion) {
        if (gridRef.current) {
          gridRef.current.style.setProperty('--scroll-skew', '0deg');
          gridRef.current.style.setProperty('--scroll-scale', '1');
        }
        return;
      }

      targetSkew *= 0.86;
      currentSkew += (targetSkew - currentSkew) * 0.22;
      const scaleComp = 1 - Math.min(0.015, Math.abs(currentSkew) * 0.005);

      if (gridRef.current) {
        gridRef.current.style.setProperty('--scroll-skew', `${currentSkew.toFixed(3)}deg`);
        gridRef.current.style.setProperty('--scroll-scale', scaleComp.toFixed(4));
      }
      rafId = window.requestAnimationFrame(animate);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    if (!reduceMotion) {
      rafId = window.requestAnimationFrame(animate);
    } else if (gridRef.current) {
      gridRef.current.style.setProperty('--scroll-skew', '0deg');
      gridRef.current.style.setProperty('--scroll-scale', '1');
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reduceMotion, visibleCount, items.length, loadMore]);

  if (hasError) {
    return (
      <div className="surface-card empty-state-card" role="alert">
        <h3>Could not render this opportunity batch</h3>
        <p className="muted-copy">Please retry loading your curated feed.</p>
        {onRetry && (
          <button type="button" className="btn btn-primary btn-pill btn-sm" onClick={onRetry}>
            Retry Loading Feed
          </button>
        )}
      </div>
    );
  }

  const visibleItems = items.slice(0, visibleCount);
  const hasMore = visibleItems.length < items.length;

  return (
    <div className="kinetic-gallery-wrap">
      <div ref={gridRef} className="masonry-gallery kinetic-cards-grid">
        {visibleItems.map((item) => (
          <div key={item.id} className="masonry-pin-item">
            <OpportunityCard
              item={item}
              reduceMotion={reduceMotion}
              onOpenDetails={onOpenDetails}
              onToggleSave={onToggleSave}
              onToggleFavorite={onToggleFavorite}
            />
          </div>
        ))}
      </div>

      <div ref={sentinelRef} className="kinetic-sentinel">
        {hasMore ? (
          <div className="kinetic-load-controls">
            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              onClick={loadMore}
            >
              Load More ({visibleItems.length} / {items.length})
            </button>
            <button
              type="button"
              className="btn btn-primary btn-pill btn-sm"
              onClick={showAll}
            >
              Show All ({items.length})
            </button>
          </div>
        ) : items.length > batchSize ? (
          <div className="kinetic-loop-bar">
            <span className="mono-num">
              Showing all {items.length} opportunities
            </span>
            <button
              type="button"
              className="link-action-btn"
              onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })}
            >
              Back to Top &uarr;
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
