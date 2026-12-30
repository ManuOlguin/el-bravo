/** El símbolo, provisional: una b minúscula que también es alguien levantando un brazo. */
export function LogoMark({ size = 28, className, style }: { size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" className={className} style={style}>
      <path
        d="M19 14 C20.5 30 22.5 46 28 58 C32.5 68 40 77 50 77 C61 77 72 68 74 53"
        fill="none"
        stroke="currentColor"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="42" r="13" fill="currentColor" />
    </svg>
  );
}

/** "El Bravo" con el símbolo en el lugar de la B: el nombre en blanco y la b en lima. */
export function Logo({ size = 24 }: { size?: number }) {
  const mark = size * 0.94;
  return (
    <span
      role="img"
      aria-label="El Bravo"
      className="font-title inline-flex items-baseline whitespace-nowrap font-bold tracking-[-0.02em] text-fg"
      style={{ fontSize: size, lineHeight: 1 }}
    >
      <span aria-hidden="true">El</span>
      <span
        aria-hidden="true"
        className="relative inline-block text-primary"
        style={{ width: mark * 0.76, height: size, marginLeft: size * 0.24, marginRight: size * 0.045 }}
      >
        <LogoMark size={mark} className="absolute" style={{ top: size - mark * 0.885, left: -mark * 0.1 }} />
      </span>
      <span aria-hidden="true">ravo</span>
    </span>
  );
}
