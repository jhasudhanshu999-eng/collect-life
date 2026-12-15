import { useEffect, useRef, useState } from 'react';
import { getChallengeDeadlineMeta } from '../logic/challengesFilter.js';
import {
  IconBookmark,
  IconChevronLeft,
  IconChevronRight,
  IconHeart,
  IconSparkles,
} from './Icons.jsx';

const HELIX_ACCENTS = {
  'coding-programming': 'helix-accent-indigo',
  'art-craft': 'helix-accent-rose',
  'engineering-core': 'helix-accent-emerald',
  'business-management': 'helix-accent-violet',
  scholarship: 'helix-accent-sky',
  course: 'helix-accent-cyan',
};

function shortestAngleDiff(a, b) {
  return ((a - b + 180) % 360 + 360) % 360 - 180;
}

/**
 * Interactive 3D Helix / Spiral Card Carousel with settled rAF spring physics.
 * Keeps all orbiting cards in strictly positive Z space (> 0) so every visible
 * side card and "Focus" button receives clean pointer hit-testing in 3D space.
 */
export default function HelixCarousel3D({
  items = [],
  reduceMotion = false,
  activeFilterLabel = '',
  onClearFilter,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const helixItems = items.slice(0, 8);
  const count = helixItems.length;
  const stepDeg = count > 0 ? 360 / count : 60;

  const [displayAngle, setDisplayAngle] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef(null);
  const physicsRef = useRef({
    angle: 0,
    targetAngle: 0,
    velocity: 0,
    pointerDown: false,
    dragging: false,
    pointerId: null,
    lastX: 0,
    dragDistance: 0,
    lastEmittedAngle: 0,
  });

  useEffect(() => {
    physicsRef.current.targetAngle = 0;
    physicsRef.current.angle = 0;
    physicsRef.current.velocity = 0;
    physicsRef.current.lastEmittedAngle = 0;
    physicsRef.current.dragDistance = 0;
    setDisplayAngle(0);
    setActiveIndex(0);
  }, [count]);

  useEffect(() => {
    if (count === 0) return undefined;
    let rafId = 0;

    function tick() {
      const p = physicsRef.current;
      let needsEmit = false;

      if (reduceMotion) {
        if (p.angle !== p.targetAngle) {
          p.angle = p.targetAngle;
          p.velocity = 0;
          needsEmit = true;
        }
      } else if (p.dragging) {
        if (Math.abs(p.angle - p.lastEmittedAngle) > 0.01) {
          needsEmit = true;
        }
      } else if (Math.abs(p.velocity) > 0.12) {
        p.angle += p.velocity;
        p.velocity *= 0.9;
        p.targetAngle = Math.round(p.angle / stepDeg) * stepDeg;
        needsEmit = true;
      } else {
        p.velocity = 0;
        const delta = p.targetAngle - p.angle;
        if (Math.abs(delta) > 0.08) {
          p.angle += delta * 0.18;
          needsEmit = true;
        } else if (p.angle !== p.targetAngle) {
          p.angle = p.targetAngle;
          needsEmit = true;
        }
      }

      if (needsEmit) {
        p.lastEmittedAngle = p.angle;
        const rawIdx = Math.round(-p.angle / stepDeg);
        const normIdx = ((rawIdx % count) + count) % count;
        setDisplayAngle(p.angle);
        setActiveIndex((prev) => (prev === normIdx ? prev : normIdx));
      }

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [count, stepDeg, reduceMotion]);

  if (count === 0) {
    return (
      <section className="surface-card empty-state-card">
        <h3>No items match this Orbital filter</h3>
        {activeFilterLabel && (
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={onClearFilter}>
            Clear &ldquo;{activeFilterLabel}&rdquo; Filter
          </button>
        )}
      </section>
    );
  }

  function spinToIndex(idx) {
    const p = physicsRef.current;
    p.dragDistance = 0;
    const desired = -idx * stepDeg;
    const currentMod = ((p.angle % 360) + 360) % 360;
    const desiredMod = ((desired % 360) + 360) % 360;
    const diff = shortestAngleDiff(desiredMod, currentMod);
    p.velocity = 0;
    p.targetAngle = p.angle + diff;
  }

  function stepPrev() {
    physicsRef.current.dragDistance = 0;
    physicsRef.current.velocity = 0;
    physicsRef.current.targetAngle += stepDeg;
  }

  function stepNext() {
    physicsRef.current.dragDistance = 0;
    physicsRef.current.velocity = 0;
    physicsRef.current.targetAngle -= stepDeg;
  }

  function handlePointerDown(e) {
    const p = physicsRef.current;
    p.dragDistance = 0;
    if (e.target.closest('button, a')) return;
    p.pointerDown = true;
    p.dragging = false;
    p.pointerId = e.pointerId;
    p.lastX = e.clientX;
    p.velocity = 0;
  }

  function handlePointerMove(e) {
    const p = physicsRef.current;
    if (p.pointerDown) {
      const dx = e.clientX - p.lastX;
      p.lastX = e.clientX;
      p.dragDistance += Math.abs(dx);
      if (!p.dragging && p.dragDistance > 6) {
        p.dragging = true;
        setIsDragging(true);
        stageRef.current?.setPointerCapture?.(e.pointerId);
      }
      if (p.dragging) {
        const degDelta = dx * 0.42;
        p.angle += degDelta;
        p.targetAngle = p.angle;
        p.velocity = degDelta * 0.78;
      }
      return;
    }

    if (!reduceMotion && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      stageRef.current.style.setProperty('--helix-tilt-x', `${(-ny * 4).toFixed(2)}deg`);
      stageRef.current.style.setProperty('--helix-tilt-y', `${(nx * 5).toFixed(2)}deg`);
    }
  }

  function handlePointerUp() {
    const p = physicsRef.current;
    const wasDragging = p.dragging;
    p.pointerDown = false;
    p.dragging = false;
    setIsDragging(false);
    if (wasDragging) {
      p.targetAngle = Math.round(p.angle / stepDeg) * stepDeg;
    }
  }

  function handlePointerLeave() {
    handlePointerUp();
    if (stageRef.current) {
      stageRef.current.style.setProperty('--helix-tilt-x', '0deg');
      stageRef.current.style.setProperty('--helix-tilt-y', '0deg');
    }
  }

  function handleWheel(e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > 0 ? e.deltaX : e.deltaY;
      physicsRef.current.velocity = 0;
      physicsRef.current.targetAngle -= delta * 0.16;
    }
  }

  return (
    <section className="helix-section" aria-label="3D Helix Spotlight Showcase">
      <div className="helix-header">
        <div>
          <div className="helix-pill-row">
            <span className="glass-pill">
              <IconSparkles size={12} />
              Featured Opportunities
            </span>
            {activeFilterLabel && (
              <button
                type="button"
                className="glass-pill helix-filter-pill"
                onClick={onClearFilter}
              >
                Filter: {activeFilterLabel} &times;
              </button>
            )}
          </div>
          <h3 className="editorial-serif-sub helix-heading">
            Featured Opportunities
          </h3>
        </div>

        <div className="helix-controls">
          <span className="mono-num spotlight-counter">
            0{activeIndex + 1} / 0{count}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Spin helix left"
            onClick={stepPrev}
          >
            <IconChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Spin helix right"
            onClick={stepNext}
          >
            <IconChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* 3D Perspective Stage */}
      <div
        ref={stageRef}
        className={isDragging ? 'helix-stage helix-stage-dragging' : 'helix-stage'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onWheel={handleWheel}
      >
        <div className="helix-orbit-ring" aria-hidden="true" />
        <div className="helix-carousel-space">
          {helixItems.map((item, idx) => {
            const rawAngle = idx * stepDeg + displayAngle;
            const wrapped = shortestAngleDiff(rawAngle, 0);
            const rad = (wrapped * Math.PI) / 180;
            const depthCos = Math.cos(rad); // 1 = front, -1 = back

            const radiusX = 310;
            const tx = Math.sin(rad) * radiusX;
            const isFront = idx === activeIndex;
            // Strictly positive Z coordinates (20px back .. 240px front) so all visible cards sit above Z=0 stage background
            const tz = isFront ? 240 : 20 + ((depthCos + 1) / 2) * 165;
            const ty = (wrapped / 180) * 22 + Math.sin(rad * 1.5) * 10;
            const rotY = -wrapped * 0.48;
            const scale = isFront ? 0.86 : 0.56 + ((depthCos + 1) / 2) * 0.22;
            const opacity = isFront ? 1 : Math.max(0.24, 0.28 + ((depthCos + 1) / 2) * 0.62);
            const blurPx = reduceMotion || isFront ? 0 : Math.max(0.3, (1 - depthCos) * 1.2);
            const zIndex = isFront ? 500 : Math.round((depthCos + 1) * 150);

            const title = item.name || item.title;
            const org = item.provider || item.organizer || item.platform;
            const deadlineMeta =
              item.itemType === 'course' ? null : getChallengeDeadlineMeta(item.deadline);
            const accentKey =
              item.itemType === 'scholarship'
                ? 'scholarship'
                : item.itemType === 'course'
                  ? 'course'
                  : item.categoryId || 'coding-programming';

            return (
              <article
                key={item.id}
                className={`helix-card ${HELIX_ACCENTS[accentKey] || 'helix-accent-indigo'} ${
                  isFront ? 'helix-card-front' : 'helix-card-side'
                }`}
                style={{
                  zIndex,
                  opacity,
                  filter: blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : 'none',
                  transform: `translate3d(-50%, -50%, 0) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(
                    1
                  )}px, ${tz.toFixed(1)}px) rotateY(${rotY.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                }}
                onClick={(e) => {
                  if (e.target.closest('button, a')) return;
                  if (physicsRef.current.dragDistance > 12) return;
                  if (isFront) {
                    onOpenDetails?.(item);
                  } else {
                    spinToIndex(idx);
                  }
                }}
              >
                <div className="helix-card-top">
                  <span className="glass-pill mono-num">{item.matchScore}% Match</span>
                  <span
                    className={
                      deadlineMeta?.isUrgent
                        ? 'urgency-badge urgency-badge-hot mono-num'
                        : 'urgency-badge mono-num'
                    }
                  >
                    {item.itemType === 'course'
                      ? item.duration
                      : deadlineMeta?.daysLeft !== null && deadlineMeta?.daysLeft !== undefined
                        ? deadlineMeta.daysLeft === 0
                          ? 'Closes today'
                          : `${deadlineMeta.daysLeft}d left`
                        : deadlineMeta?.text}
                  </span>
                </div>

                <span className="helix-card-kicker">
                  {item.itemType === 'scholarship'
                    ? 'Scholarship'
                    : item.itemType === 'course'
                      ? `Free Course · ${item.platform}`
                      : `${item.subcategory || 'Challenge'} · ${item.kind === 'vacancy' ? 'Vacancy' : 'Event'}`}
                </span>

                <h4 className="editorial-display helix-card-title">{title}</h4>
                <p className="helix-card-org">{org}</p>
                <p className="helix-card-reason">{item.matchReason}</p>

                <div className="helix-card-footer">
                  <div className="card-quick-actions">
                    <button
                      type="button"
                      className={
                        item.isFavorite ? 'card-icon-action card-heart-active' : 'card-icon-action'
                      }
                      aria-label={`Favorite ${title}`}
                      onClick={() => onToggleFavorite?.(item)}
                    >
                      <IconHeart filled={Boolean(item.isFavorite)} size={14} />
                    </button>
                    <button
                      type="button"
                      className={
                        item.isSaved ? 'save-icon-btn save-icon-btn-active' : 'save-icon-btn'
                      }
                      onClick={() => onToggleSave?.(item.id, item)}
                    >
                      <IconBookmark filled={Boolean(item.isSaved)} size={13} />
                      <span>{item.isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-pill btn-sm"
                    onClick={() => {
                      if (isFront) {
                        onOpenDetails?.(item);
                      } else {
                        spinToIndex(idx);
                      }
                    }}
                  >
                    {isFront ? 'Expand Details →' : 'Focus'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Interactive Orbital Index Dots */}
      <div className="helix-dots-rail" role="tablist" aria-label="Helix cards">
        {helixItems.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === activeIndex}
            aria-label={`Focus ${item.name || item.title}`}
            className={idx === activeIndex ? 'helix-dot helix-dot-active' : 'helix-dot'}
            onClick={() => spinToIndex(idx)}
          />
        ))}
      </div>
    </section>
  );
}
