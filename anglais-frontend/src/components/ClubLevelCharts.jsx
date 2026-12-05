import { useMemo, useState } from 'react';
import { TrendingUp, BarChart3 } from 'lucide-react';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const LEVEL_COLORS = {
  A1: '#64748b',
  A2: '#0284c7',
  B1: '#0d9488',
  B2: '#16a34a',
  C1: '#d97706',
  C2: '#dc2626',
};

function levelToScore(level) {
  if (!level) return null;
  const idx = CEFR_LEVELS.indexOf(String(level).toUpperCase());
  return idx >= 0 ? idx + 1 : null;
}

function scoreToLevelLabel(score) {
  const rounded = Math.round(score);
  if (rounded < 1) return 'A1';
  if (rounded > 6) return 'C2';
  return CEFR_LEVELS[rounded - 1];
}

function formatShortDate(rawDate) {
  if (!rawDate) return '';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

/**
 * Construit les points de la courbe d'évolution à partir :
 * - d'une liste d'historique (`[{ recorded_at / created_at, new_level / level, user_name / full_name }]`)
 * - ou d'une liste déjà agrégée (`[{ label / date, average_level / avg_score / level, count }]`)
 */
function buildEvolutionSeries(history = [], series = []) {
  if (Array.isArray(series) && series.length > 0) {
    return series
      .map((item, idx) => {
        const numericScore =
          typeof item.avg_score === 'number'
            ? item.avg_score
            : typeof item.average_score === 'number'
              ? item.average_score
              : levelToScore(item.level || item.average_level);
        if (numericScore === null) return null;
        return {
          id: item.id || idx,
          label: item.label || formatShortDate(item.date || item.recorded_at) || `#${idx + 1}`,
          score: Math.min(6, Math.max(1, numericScore)),
          levelLabel: item.level || item.average_level || scoreToLevelLabel(numericScore),
          detail: item.detail || (item.count ? `${item.count} évaluation(s)` : ''),
        };
      })
      .filter(Boolean);
  }

  if (!Array.isArray(history) || history.length === 0) {
    return [];
  }

  const sorted = [...history].sort((a, b) => {
    const da = new Date(a.created_at || a.recorded_at || 0).getTime();
    const db = new Date(b.created_at || b.recorded_at || 0).getTime();
    return da - db;
  });

  // Regroupe par jour si plusieurs validations ont lieu le même jour, tout en calculant la moyenne cumulée
  const byDay = new Map();
  for (const entry of sorted) {
    const rawDate = entry.created_at || entry.recorded_at;
    const dayKey = rawDate ? new Date(rawDate).toISOString().slice(0, 10) : `item-${byDay.size}`;
    const targetLevel = entry.new_level || entry.level;
    const score = levelToScore(targetLevel);
    if (score === null) continue;

    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, {
        dateKey: dayKey,
        label: formatShortDate(rawDate) || dayKey,
        scores: [score],
        levels: [targetLevel],
      });
    } else {
      const bucket = byDay.get(dayKey);
      bucket.scores.push(score);
      bucket.levels.push(targetLevel);
    }
  }

  return Array.from(byDay.values()).map((bucket, index) => {
    const avg = bucket.scores.reduce((acc, v) => acc + v, 0) / bucket.scores.length;
    return {
      id: `${bucket.dateKey}-${index}`,
      label: bucket.label,
      score: Number(avg.toFixed(2)),
      levelLabel: scoreToLevelLabel(avg),
      detail: `${bucket.scores.length} validation(s) (${bucket.levels.join(', ')})`,
    };
  });
}

export default function ClubLevelCharts({
  distribution = {},
  totalMembers = 0,
  history = [],
  evolutionSeries = [],
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const normalizedCounts = useMemo(() => {
    const counts = {};
    let sum = 0;
    for (const lvl of CEFR_LEVELS) {
      const val = Number(distribution?.[lvl] ?? 0);
      const safeVal = Number.isFinite(val) && val > 0 ? val : 0;
      counts[lvl] = safeVal;
      sum += safeVal;
    }
    const denom = totalMembers > 0 ? totalMembers : sum;
    return CEFR_LEVELS.map((lvl) => {
      const count = counts[lvl];
      const pct = denom > 0 ? ((count / denom) * 100).toFixed(1) : '0.0';
      return { level: lvl, count, pct };
    });
  }, [distribution, totalMembers]);

  const pointsData = useMemo(
    () => buildEvolutionSeries(history, evolutionSeries),
    [history, evolutionSeries]
  );

  // Dimensions internes du SVG de la courbe
  const svgWidth = 640;
  const svgHeight = 220;
  const padLeft = 44;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const coords = useMemo(() => {
    if (pointsData.length === 0) return [];
    return pointsData.map((pt, i) => {
      const x =
        pointsData.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (pointsData.length - 1)) * plotW;
      const normalizedY = (pt.score - 1) / 5; // 1 (A1) -> 0, 6 (C2) -> 1
      const y = padTop + (1 - normalizedY) * plotH;
      return { ...pt, x, y };
    });
  }, [pointsData, plotW, plotH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return '';
    return coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baseY = padTop + plotH;
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;
  }, [coords, linePath, plotH]);

  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Diagramme de répartition des niveaux */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 size={18} className="text-slate-700" />
            Répartition des niveaux d&apos;anglais
          </h3>
          <span className="text-xs font-medium text-slate-500">
            {totalMembers} membre(s) au total
          </span>
        </div>

        <div className="space-y-3">
          {normalizedCounts.map(({ level, count, pct }) => (
            <div key={level} className="grid grid-cols-[36px_1fr_88px] items-center gap-3 text-xs sm:text-sm">
              <span className="font-bold text-slate-700">{level}</span>
              <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200/60">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Number(pct))}%`,
                    backgroundColor: LEVEL_COLORS[level],
                  }}
                />
              </div>
              <span className="text-right font-medium text-slate-600 tabular-nums">
                {count} ({pct}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Courbe d'évolution des membres du club */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp size={18} className="text-red-600" />
              Courbe d&apos;évolution des niveaux du club
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Progression chronologique des évaluations validées (repères CEFR de A1 à C2).
            </p>
          </div>
          {activePoint && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700">
              <span className="font-semibold">{activePoint.label}</span> · Repère moyen :{' '}
              <strong className="text-slate-900">{activePoint.levelLabel}</strong> ({activePoint.score}/6)
              {activePoint.detail ? ` — ${activePoint.detail}` : ''}
            </div>
          )}
        </div>

        {coords.length === 0 ? (
          <div className="py-8 text-center text-sm italic text-slate-400 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
            Pas encore assez d&apos;historique de niveaux — la courbe s&apos;affichera dès les premières validations.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full min-w-[440px] h-auto select-none"
              role="img"
              aria-label="Courbe d'évolution des niveaux d'anglais des membres"
            >
              <defs>
                <linearGradient id="clubLevelAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#dc2626" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#dc2626" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Lignes horizontales repères A1..C2 */}
              {CEFR_LEVELS.map((lvl, i) => {
                const scoreVal = i + 1;
                const y = padTop + (1 - (scoreVal - 1) / 5) * plotH;
                return (
                  <g key={lvl}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[11px] font-semibold"
                    >
                      {lvl}
                    </text>
                  </g>
                );
              })}

              {/* Zone sous la courbe */}
              {coords.length > 1 && <path d={areaPath} fill="url(#clubLevelAreaGrad)" />}

              {/* Ligne de progression */}
              {coords.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Points et labels d'abscisse */}
              {coords.map((pt, idx) => {
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={pt.id}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6.5 : 4.5}
                      fill="#ffffff"
                      stroke="#dc2626"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.x}
                      y={svgHeight - 10}
                      textAnchor="middle"
                      className="fill-slate-500 text-[10px]"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}