import { useMemo } from 'react';
import { computeReadinessMetrics } from '../logic/challengesFilter.js';
import { IconSparkles } from './Icons.jsx';

/**
 * Readiness Overview & Next Steps Panel:
 * Compact interactive ring visualizer + Next Steps action plan.
 * Clicking any metric filters the unified Dashboard opportunity stream.
 */
export default function OrbitalRadarHud({
  user,
  ranked,
  activeFilter = 'all',
  onSelectFilter,
  onRunAudit,
  auditResult,
  isAuditing = false,
  onNavigate,
  onOpenItemById,
}) {
  const metrics = useMemo(() => computeReadinessMetrics(user, ranked), [user, ranked]);

  const rings = [
    {
      id: 'eligibility',
      label: 'Scholarship Eligibility',
      value: metrics.eligibilityPct,
      sub: `${metrics.eligibleCount} matched · ${metrics.almostCount} 1-rule away`,
      radius: 94,
      color: 'var(--accent-scholarship)',
      dotAngle: 42,
    },
    {
      id: 'docs',
      label: 'Document Readiness',
      value: metrics.docsPct,
      sub:
        metrics.missingDocs.length > 0
          ? `${metrics.readyCount}/${metrics.totalDocs} ready · Missing: ${metrics.missingDocs[0]}`
          : `All ${metrics.totalDocs}/${metrics.totalDocs} core docs ready`,
      radius: 74,
      color: 'var(--accent-engineering)',
      dotAngle: 148,
    },
    {
      id: 'skills',
      label: 'Skill & Course Match',
      value: metrics.skillPct,
      sub: 'Top 5 roles, events & free courses',
      radius: 54,
      color: 'var(--accent-business)',
      dotAngle: 255,
    },
    {
      id: 'momentum',
      label: 'Application Momentum',
      value: metrics.momentumPct,
      sub: `${metrics.savedTotal} saved · ${metrics.progressed} in pipeline`,
      radius: 34,
      color: 'var(--accent-art)',
      dotAngle: 320,
    },
  ];

  function toggleRing(ringId) {
    onSelectFilter?.(activeFilter === ringId ? 'all' : ringId);
  }

  return (
    <section className="surface-card orbital-hud-card" aria-label="Readiness Overview">
      <div className="orbital-hud-grid">
        {/* Interactive Concentric SVG Ring Visualizer */}
        <div className="orbital-svg-stage">
          <svg
            viewBox="0 0 240 240"
            className="orbital-radar-svg"
            role="img"
            aria-label={`Overall Readiness ${metrics.overallPct}%`}
          >
            <g className="orbital-crosshairs" opacity="0.18">
              <line x1="120" y1="12" x2="120" y2="228" stroke="currentColor" strokeDasharray="3 4" />
              <line x1="12" y1="120" x2="228" y2="120" stroke="currentColor" strokeDasharray="3 4" />
            </g>

            {rings.map((ring) => {
              const circumference = 2 * Math.PI * ring.radius;
              const dashOffset = circumference * (1 - ring.value / 100);
              const isSelected = activeFilter === ring.id;
              const rad = ((ring.dotAngle - 90) * Math.PI) / 180;
              const nodeX = 120 + ring.radius * Math.cos(rad);
              const nodeY = 120 + ring.radius * Math.sin(rad);

              return (
                <g
                  key={ring.id}
                  className={isSelected ? 'orbital-ring-group orbital-ring-active' : 'orbital-ring-group'}
                  onClick={() => toggleRing(ring.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <circle
                    cx="120"
                    cy="120"
                    r={ring.radius}
                    fill="none"
                    stroke="var(--border)"
                    strokeWidth={isSelected ? '7' : '5'}
                  />
                  {ring.value > 0 && (
                    <circle
                      cx="120"
                      cy="120"
                      r={ring.radius}
                      fill="none"
                      stroke={ring.color}
                      strokeWidth={isSelected ? '7' : '5'}
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 120 120)"
                      className="orbital-arc"
                    />
                  )}
                  <circle
                    cx={nodeX}
                    cy={nodeY}
                    r={isSelected ? '5' : '3.8'}
                    fill={ring.value > 0 ? ring.color : 'var(--border-strong)'}
                  />
                </g>
              );
            })}
          </svg>

          <div className="orbital-center-readout">
            <span className="mono-num orbital-center-num">{metrics.overallPct}%</span>
            <small>Readiness</small>
          </div>
        </div>

        {/* Clickable Metric Nodes + Next Steps */}
        <div className="orbital-metrics-col">
          <div className="orbital-hud-head">
            <div>
              <span className="kicker-text">Readiness Overview</span>
              <h3 className="editorial-serif-sub">Click a metric to filter your feed</h3>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-pill btn-sm magnetic-btn"
              disabled={isAuditing}
              onClick={onRunAudit}
            >
              <IconSparkles size={14} />
              {isAuditing ? 'Updating...' : 'Refresh Next Steps'}
            </button>
          </div>

          <div className="orbital-ring-buttons">
            {rings.map((ring) => {
              const isSelected = activeFilter === ring.id;
              return (
                <button
                  key={ring.id}
                  type="button"
                  className={isSelected ? 'orbital-stat-pill orbital-stat-active' : 'orbital-stat-pill'}
                  onClick={() => toggleRing(ring.id)}
                  aria-pressed={isSelected}
                >
                  <span className="orbital-swatch" style={{ background: ring.color }} />
                  <div className="orbital-stat-copy">
                    <div className="orbital-stat-top">
                      <strong>{ring.label}</strong>
                      <span className="mono-num" style={{ color: ring.color }}>
                        {ring.value}%
                      </span>
                    </div>
                    <small>{ring.sub}</small>
                  </div>
                </button>
              );
            })}
          </div>

          {activeFilter !== 'all' && (
            <div className="orbital-active-filter-bar">
              <span>
                Filtered by:{' '}
                <strong>{rings.find((r) => r.id === activeFilter)?.label}</strong>
              </span>
              <button
                type="button"
                className="link-action-btn"
                onClick={() => onSelectFilter?.('all')}
              >
                Show All
              </button>
            </div>
          )}

          {/* Next Steps Box */}
          {auditResult?.points?.length > 0 && (
            <div className="audit-plan-box" role="region" aria-label="Next Steps">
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
                    {pt.itemId ? (
                      <button
                        type="button"
                        className="link-action-btn"
                        onClick={() => onOpenItemById?.(pt.itemId)}
                      >
                        View Details &rarr;
                      </button>
                    ) : pt.route ? (
                      <button
                        type="button"
                        className="link-action-btn"
                        onClick={() => onNavigate?.(pt.route)}
                      >
                        Open &rarr;
                      </button>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
