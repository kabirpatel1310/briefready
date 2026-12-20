import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import type { PointerEvent } from 'react';

interface PrismVisualizationProps {
  mode?: 'hero' | 'processing';
  activeStage?: 1 | 2 | 3 | 4;
  settledMode?: 'llm' | 'rules_only' | null;
  reduceMotion?: boolean;
}

const INPUT_PILLS = [
  { x: 8, y: 34, w: 128, label: '"modern look"', stroke: '#FFBC66', fill: '#FFBC66', delay: '0s' },
  { x: 24, y: 102, w: 128, label: '"web app MVP"', stroke: '#22E6C1', fill: '#22E6C1', delay: '0.6s' },
  { x: 10, y: 170, w: 128, label: '"ship quickly"', stroke: '#FFBC66', fill: '#FFBC66', delay: '1.2s' },
  { x: 26, y: 238, w: 128, label: '"no login flow"', stroke: '#91A3BA', fill: '#91A3BA', delay: '1.8s' },
];

const INCOMING_PATHS = [
  { id: 'in-1', d: 'M136 51 C195 51, 205 144, 248 150', stroke: 'url(#trailViolet)', dur: '3.2s', begin: '0s', dot: '#FFBC66', dashed: true },
  { id: 'in-2', d: 'M152 119 C198 119, 210 148, 248 153', stroke: 'url(#trailCyan)', dur: '2.6s', begin: '0.4s', dot: '#22E6C1', dashed: false },
  { id: 'in-3', d: 'M138 187 C195 187, 205 158, 248 156', stroke: 'url(#trailViolet)', dur: '3.4s', begin: '0.9s', dot: '#FFBC66', dashed: true },
  { id: 'in-4', d: 'M154 255 C205 255, 214 166, 248 160', stroke: 'url(#trailExcluded)', dur: '3.8s', begin: '1.4s', dot: '#91A3BA', dashed: false },
];

const OUTGOING_PATHS = [
  { id: 'out-1', d: 'M302 155 C330 155, 336 46, 368 46', stroke: 'url(#trailCyan)', dur: '2.4s', begin: '0.2s', dot: '#22E6C1' },
  { id: 'out-2', d: 'M302 155 C332 155, 338 118, 368 118', stroke: 'url(#trailViolet)', dur: '2.9s', begin: '0.7s', dot: '#FFBC66' },
  { id: 'out-3', d: 'M302 155 C332 155, 338 190, 368 190', stroke: 'url(#trailMissing)', dur: '3.1s', begin: '1.1s', dot: '#FF647C' },
  { id: 'out-4', d: 'M302 155 C330 155, 336 262, 368 262', stroke: 'url(#trailExcluded)', dur: '3.5s', begin: '1.5s', dot: '#91A3BA' },
];

const OUTPUT_NODES = [
  { y: 22, bg: '#0B282C', stroke: '#22E6C1', title: 'CONFIRMED', sub: 'Verified scope items', stage: 2 },
  { y: 94, bg: '#2B2114', stroke: '#FFBC66', title: 'UNCLEAR', sub: 'Needs client definition', stage: 2 },
  { y: 166, bg: '#2E1422', stroke: '#FF647C', title: 'MISSING', sub: 'Marked To be confirmed', stage: 2 },
  { y: 238, bg: '#161F34', stroke: '#91A3BA', title: 'EXCLUDED', sub: 'Explicitly out of scope', stage: 2 },
];

export function PrismVisualization({
  mode = 'hero',
  activeStage = 2,
  settledMode = null,
  reduceMotion = false,
}: PrismVisualizationProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const springConfig = { stiffness: 140, damping: 22, mass: 0.6 };
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-6, 6]), springConfig);
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [5, -5]), springConfig);
  const prismShiftX = useSpring(useTransform(pointerX, [-0.5, 0.5], [-8, 8]), springConfig);
  const prismShiftY = useSpring(useTransform(pointerY, [-0.5, 0.5], [-6, 6]), springConfig);
  const glowShiftX = useSpring(useTransform(pointerX, [-0.5, 0.5], [-22, 22]), springConfig);
  const glowShiftY = useSpring(useTransform(pointerY, [-0.5, 0.5], [-16, 16]), springConfig);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || mode !== 'hero') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const isProcessing = mode === 'processing';
  const isRulesOnly = settledMode === 'rules_only';
  const showOutgoing = !isProcessing || activeStage >= 1;
  const visibleOutgoingPaths = isRulesOnly ? [OUTGOING_PATHS[1]] : OUTGOING_PATHS;
  const visibleOutputNodes = isRulesOnly ? [OUTPUT_NODES[1]] : OUTPUT_NODES;
  const headerRight = isRulesOnly
    ? 'RULES-ONLY MODE'
    : isProcessing
      ? activeStage === 1
        ? '01 · WORDING'
        : activeStage === 2
          ? '02 · QUOTES'
          : activeStage === 3
            ? '03 · MISSING'
            : '04 · BRIEF'
      : '4-CHANNEL EXTRACTION';

  return (
    <motion.div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        prefersReducedMotion || mode !== 'hero'
          ? undefined
          : {
              rotateX,
              rotateY,
              transformPerspective: 1100,
              transformStyle: 'preserve-3d',
            }
      }
      className="glass-panel border border-outline rounded-lg p-5 sm:p-6 md:p-7 relative overflow-hidden"
    >
      {/* Thin illuminated top edge */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/80 to-secondary/70" />

      {/* Pointer-responsive ambient radial bloom behind prism */}
      <motion.div
        style={prefersReducedMotion ? undefined : { x: glowShiftX, y: glowShiftY }}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-gradient-to-tr from-primary/20 via-secondary/24 to-tertiary/10 blur-3xl pointer-events-none"
      />

      {/* Secondary corner halo */}
      <div
        className={`absolute -right-12 -top-12 w-40 h-40 rounded-full bg-secondary/12 blur-3xl pointer-events-none ${
          prefersReducedMotion ? '' : 'orb-drift'
        }`}
      />

      {/* Panel Metadata Header */}
      <div className="relative flex items-center justify-between gap-2 mb-4 pb-3 border-b border-outline-variant">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full bg-primary shrink-0 ${
              prefersReducedMotion ? '' : 'animate-pulse'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] sm:text-mono-sm text-on-surface-variant truncate">
            {isProcessing ? 'PRISM PIPELINE ACTIVE' : 'CLIENT WORDING → STRUCTURED BRIEF'}
          </span>
        </div>
        <span className="font-mono text-[11px] sm:text-mono-sm text-primary shrink-0">
          {headerRight}
        </span>
      </div>

      {/* Dimensional SVG Prism Stage */}
      <motion.div style={prefersReducedMotion ? undefined : { x: prismShiftX, y: prismShiftY }}>
        <svg
          data-testid="prism-svg"
          data-beam-mode={isRulesOnly ? 'rules_only' : 'full'}
          data-active-beams={visibleOutgoingPaths.length}
          viewBox="0 0 540 310"
          className="w-full h-auto relative z-10 select-none"
          fill="none"
          role={isProcessing ? 'img' : undefined}
          aria-label={
            isProcessing
              ? 'Luminous prism separating incoming client request wording into confirmed, unclear, missing, and excluded requirements.'
              : undefined
          }
          aria-hidden={isProcessing ? undefined : true}
        >
          <defs>
            <linearGradient id="trailCyan" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#865CFF" stopOpacity="0.3" />
              <stop offset="55%" stopColor="#22E6C1" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#22E6C1" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="trailViolet" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#22E6C1" stopOpacity="0.3" />
              <stop offset="60%" stopColor="#865CFF" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#FFBC66" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="trailMissing" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#865CFF" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#FF647C" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="trailExcluded" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#865CFF" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#91A3BA" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id="prismGlassLeft" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22E6C1" stopOpacity="0.38" />
              <stop offset="55%" stopColor="#17203B" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#478CFF" stopOpacity="0.3" />
            </linearGradient>
            <linearGradient id="prismGlassRight" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#478CFF" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#17203B" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#865CFF" stopOpacity="0.52" />
            </linearGradient>
            <linearGradient id="prismEdge" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22E6C1" />
              <stop offset="50%" stopColor="#478CFF" />
              <stop offset="100%" stopColor="#865CFF" />
            </linearGradient>
            <radialGradient id="prismCoreGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F5F7FF" stopOpacity="0.95" />
              <stop offset="35%" stopColor="#22E6C1" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#865CFF" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle blueprint axis grid lines */}
          <g opacity="0.16" stroke="#478CFF" strokeWidth="0.6">
            <line x1="274" y1="14" x2="274" y2="296" strokeDasharray="2 6" />
            <line x1="168" y1="155" x2="360" y2="155" strokeDasharray="2 6" />
          </g>

          {/* Incoming curved light trails + moving light pulses */}
          <g>
            {INCOMING_PATHS.map((p) => (
              <g key={p.id}>
                <path
                  d={p.d}
                  stroke={p.stroke}
                  strokeWidth={p.dashed ? 1.5 : 1.75}
                  strokeOpacity={p.dashed ? 0.85 : 0.92}
                  className={prefersReducedMotion ? undefined : 'trail-animate'}
                />
                {!prefersReducedMotion && (
                  <circle r="3" fill={p.dot} opacity="0">
                    <animateMotion
                      dur={p.dur}
                      begin={p.begin}
                      repeatCount="indefinite"
                      path={p.d}
                    />
                    <animate
                      attributeName="opacity"
                      values="0;1;1;0"
                      keyTimes="0;0.12;0.88;1"
                      dur={p.dur}
                      begin={p.begin}
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
              </g>
            ))}
          </g>

          {/* Left: Floating Client Text Fragment Pills */}
          <g>
            {INPUT_PILLS.map((pill) => (
              <g key={pill.label}>
                <rect
                  x={pill.x}
                  y={pill.y}
                  width={pill.w}
                  height="34"
                  rx="6"
                  fill="#17203B"
                  fillOpacity="0.9"
                  stroke={pill.stroke}
                  strokeOpacity="0.58"
                  strokeWidth="1.2"
                />
                <text
                  x={pill.x + 12}
                  y={pill.y + 21}
                  fill={pill.fill}
                  fontFamily="Space Mono, monospace"
                  fontSize="11"
                >
                  {pill.label}
                </text>
              </g>
            ))}
          </g>

          {/* Central Dimensional Luminous Prism */}
          <g className="prism-bloom">
            {/* Outer ambient facet ring */}
            <polygon
              points="274,58 320,155 274,252 228,155"
              fill="none"
              stroke="#865CFF"
              strokeOpacity="0.24"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            {/* Back/left crystal facet */}
            <polygon
              points="274,74 242,155 274,236"
              fill="url(#prismGlassLeft)"
              stroke="url(#prismEdge)"
              strokeWidth="1.5"
            />
            {/* Front/right crystal facet */}
            <polygon
              points="274,74 306,155 274,236"
              fill="url(#prismGlassRight)"
              stroke="url(#prismEdge)"
              strokeWidth="1.5"
            />
            {/* Upper specular highlight plane */}
            <polygon
              points="274,74 306,155 274,155"
              fill="#22E6C1"
              fillOpacity="0.18"
            />
            {/* Lower ultraviolet refraction plane */}
            <polygon
              points="274,236 306,155 274,155"
              fill="#865CFF"
              fillOpacity="0.22"
            />
            {/* Inner diamond facet */}
            <polygon
              points="274,108 292,155 274,202 256,155"
              fill="none"
              stroke="#F5F7FF"
              strokeOpacity="0.34"
              strokeWidth="0.9"
            />
            {/* Central spine ridge */}
            <line
              x1="274"
              y1="74"
              x2="274"
              y2="236"
              stroke="#F5F7FF"
              strokeOpacity="0.52"
              strokeWidth="1"
            />
            {/* Core energy sphere */}
            <circle cx="274" cy="155" r="22" fill="url(#prismCoreGlow)" />
            <circle cx="274" cy="155" r="5" fill="#22E6C1" />
            <circle cx="274" cy="155" r="2" fill="#F5F7FF" />
          </g>

          {/* Outgoing Refracted Light Trails */}
          <g style={{ opacity: showOutgoing ? 1 : 0.25, transition: 'opacity 320ms ease' }}>
            {visibleOutgoingPaths.map((p, idx) => (
              <g key={p.id} data-testid="prism-beam" data-beam-color={p.dot}>
                <path
                  d={p.d}
                  stroke={isRulesOnly ? '#FFBE69' : p.stroke}
                  strokeWidth={isRulesOnly ? '2.2' : '1.65'}
                  style={
                    isProcessing && !prefersReducedMotion
                      ? { animationDelay: `${idx * 120}ms` }
                      : undefined
                  }
                  className={
                    prefersReducedMotion
                      ? undefined
                      : isProcessing
                        ? 'trail-animate-slow prism-beam-scan'
                        : 'trail-animate-slow'
                  }
                />
                {!prefersReducedMotion && showOutgoing && (
                  <circle r="2.8" fill={isRulesOnly ? '#FFBE69' : p.dot} opacity="0">
                    <animateMotion
                      dur={p.dur}
                      begin={`${idx * 0.12}s`}
                      repeatCount="indefinite"
                      path={p.d}
                    />
                    <animate
                      attributeName="opacity"
                      values="0;1;1;0"
                      keyTimes="0;0.12;0.88;1"
                      dur={p.dur}
                      begin={`${idx * 0.12}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
              </g>
            ))}
          </g>

          {/* Right: Four Semantic Output Nodes (or single Amber node in rules_only mode) */}
          <g style={{ opacity: showOutgoing ? 1 : 0.35, transition: 'opacity 320ms ease' }}>
            {visibleOutputNodes.map((node) => (
              <g key={node.title}>
                <rect
                  x="368"
                  y={node.y}
                  width="164"
                  height="48"
                  rx="8"
                  fill={isRulesOnly ? '#2B2214' : node.bg}
                  fillOpacity="0.94"
                  stroke={isRulesOnly ? '#FFBE69' : node.stroke}
                  strokeOpacity={
                    isProcessing && activeStage >= 3 ? 0.92 : 0.65
                  }
                  strokeWidth="1.25"
                />
                <circle
                  cx="386"
                  cy={node.y + 24}
                  r="4.5"
                  fill={isRulesOnly ? '#FFBE69' : node.stroke}
                />
                <text
                  x="400"
                  y={node.y + 20}
                  fill={isRulesOnly ? '#FFBE69' : node.stroke}
                  fontFamily="Inter, sans-serif"
                  fontSize="11"
                  fontWeight="700"
                  letterSpacing="0.04em"
                >
                  {isRulesOnly ? 'RULES-ONLY' : node.title}
                </text>
                <text
                  x="400"
                  y={node.y + 35}
                  fill="#A5B3C8"
                  fontFamily="Inter, sans-serif"
                  fontSize="10"
                >
                  {isRulesOnly ? 'Amber fallback scan' : node.sub}
                </text>
              </g>
            ))}
          </g>
        </svg>
      </motion.div>
    </motion.div>
  );
}
