// Round ink stamp shown on a plan pass once access is granted.
// `id` must be unique on the page (it names the ring path the text follows).
export default function Seal({ id, label = "ЭРХ НЭЭГДСЭН", animate = false, className = "" }: {
  id: string;
  label?: string;
  animate?: boolean;
  className?: string;
}) {
  const ring = `${id}-ring`;
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label="Эрх нээгдсэн" className={`seal ${animate ? "seal-stamp" : ""} ${className}`}>
      <defs>
        <path id={ring} d="M60,60 m-42,0 a42,42 0 1,1 84,0 a42,42 0 1,1 -84,0" />
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="57" strokeWidth="2.6" />
        <circle cx="60" cy="60" r="52.5" strokeWidth="0.9" />
        <circle cx="60" cy="60" r="32" strokeWidth="0.9" />
      </g>
      <text fill="currentColor" fontSize="10.5" fontWeight="700">
        <textPath href={`#${ring}`} textLength="252" lengthAdjust="spacing">{`${label} • LEXLAB •`}</textPath>
      </text>
      <path d="M46.5 60.5l9.5 9.5 18-20" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
