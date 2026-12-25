interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <img
        src="/assets/aistudio/IMG-20250823-WA0025_1c4c4090.jpg"
        alt="TechTotsGen"
        className="h-8 w-8 shrink-0 rounded-xl border border-white/70 object-cover shadow-[0_4px_14px_-4px_rgba(2,127,194,0.4)]"
      />
      <div className="flex items-center gap-2">
        <span className="font-display text-[17px] font-bold tracking-tight text-ink">
          TechTotsGen
        </span>
        {!compact && (
          <span className="rounded-md border border-primary-container/30 bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
            Admin
          </span>
        )}
      </div>
    </div>
  );
}
