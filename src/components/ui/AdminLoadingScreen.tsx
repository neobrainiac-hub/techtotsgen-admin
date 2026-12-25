import { useEffect, useState } from 'react';

const DEFAULT_STAGES = [
  'Checking session credentials',
  'Verifying administrator access',
  'Preparing your workspace',
];

interface AdminLoadingScreenProps {
  message?: string;
}

export function AdminLoadingScreen({ message }: AdminLoadingScreenProps) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    if (message) return;
    const timer = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1) % DEFAULT_STAGES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [message]);

  const activeCaption = message ?? DEFAULT_STAGES[stageIndex];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="ttg-glass-backdrop relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-6 py-12 select-none"
    >
      {/* Subtle architectural drafting grid fading gracefully to the edges */}
      <div className="ttg-drafting-grid pointer-events-none fixed inset-0" aria-hidden="true" />

      {/* Crisp corner registration brackets */}
      <div className="pointer-events-none fixed inset-6 hidden sm:block" aria-hidden="true">
        <span className="absolute top-0 left-0 h-5 w-5 border-t border-l border-border" />
        <span className="absolute top-0 right-0 h-5 w-5 border-t border-r border-border" />
        <span className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-border" />
        <span className="absolute right-0 bottom-0 h-5 w-5 border-r border-b border-border" />
      </div>

      {/* Main centered emblem & copy */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Concentric precision emblem */}
        <div className="relative flex h-44 w-44 items-center justify-center">
          {/* Luminous logo-blue ambient halo */}
          <div
            aria-hidden="true"
            className="ttg-halo-breathe absolute inset-3 rounded-full bg-primary-container/25 blur-2xl"
          />

          {/* Precision SVG orbital rings */}
          <svg
            viewBox="0 0 180 180"
            className="absolute inset-0 h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            {/* Outer calibrated ring */}
            <g className="ttg-orbit-outer">
              <circle
                cx="90"
                cy="90"
                r="82"
                stroke="var(--ttg-border)"
                strokeWidth="1"
                strokeDasharray="2 7"
                strokeLinecap="round"
              />
              <circle cx="90" cy="8" r="2" fill="var(--ttg-primary)" fillOpacity="0.55" />
              <circle cx="90" cy="172" r="2" fill="var(--ttg-primary)" fillOpacity="0.3" />
            </g>

            {/* Middle counter-rotating cobalt arcs */}
            <g className="ttg-orbit-mid">
              <circle
                cx="90"
                cy="90"
                r="68"
                stroke="var(--ttg-border-subtle)"
                strokeWidth="1"
              />
              <circle
                cx="90"
                cy="90"
                r="68"
                stroke="var(--ttg-primary)"
                strokeWidth="2.2"
                strokeDasharray="68 145"
                strokeLinecap="round"
              />
              <circle
                cx="90"
                cy="90"
                r="68"
                stroke="var(--ttg-primary-container)"
                strokeWidth="1.5"
                strokeDasharray="24 189"
                strokeDashoffset="-120"
                strokeLinecap="round"
                strokeOpacity="0.7"
              />
            </g>

            {/* Inner precision track + orbiting node */}
            <g className="ttg-orbit-inner">
              <circle
                cx="90"
                cy="90"
                r="52"
                stroke="var(--ttg-surface-high)"
                strokeWidth="1"
              />
              <line x1="90" y1="35" x2="90" y2="41" stroke="var(--ttg-border)" strokeWidth="1" />
              <line x1="90" y1="139" x2="90" y2="145" stroke="var(--ttg-border)" strokeWidth="1" />
              <circle cx="142" cy="90" r="3" fill="var(--ttg-primary)" />
              <circle cx="142" cy="90" r="5.5" stroke="var(--ttg-primary)" strokeOpacity="0.25" strokeWidth="1" />
            </g>
          </svg>

          {/* Elevated frosted glass bezel + TechTots brand mark */}
          <div className="ttg-glass-panel relative flex h-[80px] w-[80px] items-center justify-center rounded-[22px] border">
            <div className="relative h-[64px] w-[64px] overflow-hidden rounded-[16px] shadow-inner">
              <img
                src="/assets/aistudio/IMG-20250823-WA0025_1c4c4090.jpg"
                alt="TechTotsGen"
                className="h-full w-full object-cover"
              />
              {/* Silky diagonal light sheen */}
              <span
                aria-hidden="true"
                className="ttg-logo-sheen pointer-events-none absolute inset-y-0 left-0 w-7 bg-white/35 blur-[2px]"
              />
            </div>
          </div>
        </div>

        {/* Wordmark lockup */}
        <div className="mt-6 flex items-center gap-2.5">
          <span className="font-display text-2xl font-bold tracking-tight text-ink">
            TechTotsGen
          </span>
          <span className="rounded-md border border-border-subtle bg-primary-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary uppercase">
            Admin
          </span>
        </div>

        {/* Stage caption */}
        <div className="mt-2.5 flex h-5 items-center justify-center overflow-hidden">
          <p
            key={message ? 'custom' : stageIndex}
            className={`${message ? '' : 'ttg-step-text'} text-sm font-medium text-ink-muted`}
          >
            {activeCaption}
          </p>
        </div>

        {/* Razor-thin indeterminate progress rail */}
        <div
          aria-hidden="true"
          className="relative mt-6 h-[3px] w-56 overflow-hidden rounded-full bg-surface-mid sm:w-64"
        >
          <div className="ttg-progress-runner absolute inset-y-0 left-0 w-2/5 rounded-full bg-gradient-to-r from-primary/20 via-primary to-primary-container" />
        </div>
      </div>

      {/* Subtle architectural footer label */}
      <p className="pointer-events-none fixed bottom-7 z-10 font-mono text-[11px] font-medium tracking-[0.18em] text-ink-subtle/75 uppercase">
        TechTotsGen · Admin Workspace
      </p>
    </div>
  );
}
