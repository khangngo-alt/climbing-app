export function Avatar({ name, photo, size = 36 }: { name: string; photo?: string; size?: number }) {
  const box = { width: size, height: size };
  if (photo) return <img src={photo} alt="" className="shrink-0 rounded-full bg-raised object-cover" style={box} />;
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-raised font-bold"
      style={{ ...box, fontSize: size * 0.42 }}
    >
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}
