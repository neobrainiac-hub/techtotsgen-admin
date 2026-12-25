import { useEffect, useState } from 'react';

const DEFAULT_STAGES = [
  'Checking your session',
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
      {/* Slow, ambient drifting aurora pools in the TechTots logo blue */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="ttg-aurora-one absolute top-1/2 left-1/2 h-[420px] w-[420px] -translate-x-[62%] -translate-y-[58%] rounded-full bg-primary-container/28 blur-[90px] dark:bg-primary-container/20" />
        <div className="ttg-aurora-two absolute top-1/2 left-1/2 h-[360px] w-[360px] -translate-x-[30%] -translate-y-[36%] rounded-full bg-primary/16 blur-[84px] dark:bg-primary/24" />
      </div>

      {/* Centered sculptural glass emblem stage */}
      <div className="relative z-10 flex flex-col items-center">
        <div className="relative flex h-40 w-40 items-center justify-center">
          {/* Outer whisper-thin glass atmosphere ring */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-white/55 bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-sm dark:border-primary-container/15 dark:bg-white/[0.02] dark:shadow-[inset_0_1px_0_rgba(190,232,252,0.08)]"
          />

          {/* Silky conic liquid-light orbital sweep */}
          <div
            aria-hidden="true"
            className="ttg-conic-sweep absolute inset-1.5 rounded-full"
          />

          {/* Inner soft luminous halo */}
          <div
            aria-hidden="true"
            className="ttg-halo-breathe absolute inset-7 rounded-full bg-primary-container/25 blur-xl"
          />

          {/* Elevated frosted glass bezel framing the TechTots logo */}
          <div className="ttg-glass-panel ttg-emblem-float relative flex h-[92px] w-[92px] items-center justify-center rounded-[28px] border border-white/80 shadow-[0_24px_48px_-14px_rgba(2,127,194,0.34),0_8px_20px_-8px_rgba(3,44,74,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] dark:border-primary-container/30 dark:shadow-[0_24px_56px_-12px_rgba(2,127,194,0.45),0_8px_24px_-8px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(210,238,255,0.22)]">
            <div className="relative h-[74px] w-[74px] overflow-hidden rounded-[20px] ring-1 ring-black/5 dark:ring-white/10">
              <img
                src="/assets/aistudio/IMG-20250823-WA0025_1c4c4090.jpg"
                alt="TechTotsGen"
                className="h-full w-full object-cover"
              />
              {/* Gliding glass specular sheen */}
              <span
                aria-hidden="true"
                className="ttg-logo-sheen pointer-events-none absolute inset-y-0 left-0 w-9 bg-white/40 blur-[3px]"
              />
            </div>
          </div>
        </div>

        {/* Clean, balanced wordmark */}
        <h1 className="mt-8 font-display text-[28px] font-bold tracking-[-0.03em] text-ink">
          TechTotsGen
        </h1>

        {/* Calm cross-fading stage caption */}
        <div className="mt-2 flex h-5 items-center justify-center overflow-hidden">
          <p
            key={message ? 'custom' : stageIndex}
            className={`${message ? '' : 'ttg-step-text'} text-[13px] font-medium tracking-[-0.005em] text-ink-muted`}
          >
            {activeCaption}
          </p>
        </div>

        {/* Ultra-sleek 2px liquid filament progress rail */}
        <div
          aria-hidden="true"
          className="relative mt-7 h-[2.5px] w-48 overflow-hidden rounded-full bg-primary-container/18 dark:bg-white/10 sm:w-56"
        >
          <div className="ttg-progress-runner absolute inset-y-0 left-0 w-2/5 rounded-full bg-gradient-to-r from-transparent via-primary-container to-primary shadow-[0_0_10px_rgba(94,182,229,0.7)]" />
        </div>
      </div>
    </div>
  );
}
