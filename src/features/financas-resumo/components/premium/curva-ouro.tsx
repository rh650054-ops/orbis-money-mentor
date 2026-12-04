/* The thin gold curve of the premium Resumo (mockup 04/12): pure decoration, hidden from readers. */
export function CurvaOuro({ className = "", altura = 44, id }: { className?: string; altura?: number; id: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 400 60" preserveAspectRatio="none"
      className={`pointer-events-none w-full ${className}`} style={{ height: altura }}>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#F5B800" stopOpacity="0" />
          <stop offset=".5" stopColor="#F5B800" stopOpacity=".9" />
          <stop offset="1" stopColor="#F5B800" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 52 C 120 8, 280 8, 400 52" fill="none" stroke={`url(#${id})`} strokeWidth="1.6" />
    </svg>
  );
}
