export function Chip({
  label,
  selected,
  onClick,
  swatch,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  swatch?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`press flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${
        selected ? 'bg-accent text-on-accent' : 'bg-raised text-chalk'
      }`}
    >
      {swatch && <span className="size-3 rounded-full border border-black/40" style={{ background: swatch }} />}
      {label}
    </button>
  );
}
