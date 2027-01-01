import { useId } from "react";

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 101)`}>
      <circle r="17" fill="#15252e" />
      <circle r="13" stroke="#41525b" fill="#253641" />
      <circle r="10" fill="#dbe3e6" />
      <circle r="7" fill="#92a6b0" stroke="#384d55" strokeWidth="2.5" strokeDasharray="2 3.5" />
      <circle r="4" fill="#536b77" stroke="#f0f5f7" />
    </g>
  );
}

function Cab({ compact, semi }: { compact: boolean; semi: boolean }) {
  if (compact) return (
    <g stroke="#763f21" strokeLinejoin="round">
      <path fill="#ed8526" d="M4 99V61l4-21q1-5 8-5h46v63H51a20 20 0 0 0-40 1Z" />
      <path fill="#203d4b" d="M9 62l5-21h35v21Z" />
      <path fill="#80afb9" stroke="none" d="M16 43h19L20 60h-8Z" />
      <path fill="none" d="M20 41v21m32-24v43H41m1-14h6M4 73h58" />
      <path stroke="#ffda83" strokeWidth="3" d="M5 76h56" />
      <path stroke="#223942" strokeWidth="3" d="M13 46H2v11" fill="none" />
    </g>
  );
  if (semi) return (
    <g stroke="#526873" strokeLinejoin="round">
      <path fill="#edf3f5" d="M3 97V57L14 22Q19 10 47 9h38v82H65a21 21 0 0 0-40 7Z" />
      <path fill="#18394a" d="M8 58l10-29h37v22l-17 7Z" />
      <path fill="#79aab6" stroke="none" d="M20 31h24L23 56H12Z" />
      <path fill="none" d="M22 30l-6 28m42-33v53H33L18 87V61m30 0h6M14 25h70M68 27v50" />
      <path fill="#007e86" stroke="none" d="M4 75l78-22v8L4 80Z" />
      <path fill="#334b53" d="M70 81h15v19H66ZM5 30h12v3H5Zm5 7H2v12h5V39h3Z" />
    </g>
  );
  return (
    <g stroke="#733d1b" strokeLinejoin="round">
      <path fill="#e87924" d="M4 89V68Q5 61 13 60l32-3 8-22q1-5 9-5h36v64H68a23 23 0 0 0-45 0Z" />
      <path fill="#203847" d="M50 57l8-21h31v21Z" />
      <path fill="#8bbbc1" stroke="none" d="M60 38h18L62 55h-9Z" />
      <path d="M23 100a22 22 0 0 1 44 0" stroke="#b54c15" strokeWidth="7" fill="none" />
      <path d="M7 68h38m6-7h42M65 36v21m27-24v51H69M81 65h6M14 71v6m4-6v6m4-6v6m4-6v6" fill="none" />
      <path stroke="#223842" strokeWidth="3" d="M54 41h-9v11" fill="none" />
      <path stroke="#ffcf77" strokeWidth="3" d="M5 65l38-3M55 72h42" />
    </g>
  );
}

export function ShipmentVehicle({ model, label }: { model: string; label: string }) {
  const id = useId();
  const compact = model === "khavar";
  const semi = model === "trailer";
  const tandem = model === "tandem_truck";
  const length = semi ? 472 : compact ? 294 : tandem ? 384 : 350;
  const axles = semi ? [45, 126, 357, 396, 435] : compact ? [31, 234] : tandem ? [45, 283, 323] : [45, 284];
  const start = compact ? 69 : semi ? 103 : 108;
  const top = compact ? 19 : semi ? 7 : 47;

  return (
    <figure>
      <svg viewBox="0 0 490 126" role="img" aria-label={label}>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={semi ? "#e54f3c" : "#21a5a3"} />
            <stop offset="1" stopColor={semi ? "#a12421" : "#00626d"} />
          </linearGradient>
        </defs>
        <g transform={`translate(${(490 - length) / 2} 0)`}>
          <ellipse cx={length / 2} cy="118" rx={length / 2} ry="4" fill="#294450" opacity=".17" />
          <path fill="#263943" d={`M6 79H${length}v12H6Z`} />
          <rect x={start + 45} y="87" width="58" height="18" rx="4" fill="#8a9ea6" />
          <path transform={`translate(${start + 45} 0)`} d="M6 91h46M10 88v17m38-17v17" stroke="#d4e0e2" strokeWidth="3" />
          {semi && <path d="M215 89v17h8V89m12 3h94v10h-94Z" fill="#62747d" />}
          {tandem ? (
            <g stroke="#93481e" strokeLinejoin="round">
              <path d="M97 23h42l9 12h233l-12 43H131l-21-51H97Z" fill="#eda334" strokeWidth="2" />
              <path d="M127 39h251M139 71h231" stroke="#ffe59f" strokeWidth="3" />
              {[140, 176, 212, 248, 284, 320, 356].map(x =>
                <path key={x} d={`M${x} 37l-6 37h8l6-37Z`} fill="#c86d22" />)}
            </g>
          ) : (
            <g stroke="#385563">
              <rect x={start} y={top} width={length - start} height={80 - top} rx="2"
                fill={compact ? "#dee8ec" : `url(#${id})`} />
              {Array.from({ length: Math.floor((length - start - 6) / (compact ? 12 : 34)) }, (_, i) => (
                <path key={i} d={`M${start + 7 + i * (compact ? 12 : 34)} ${top + 3}V76h3V${top + 3}`}
                  strokeOpacity=".3" fill="#fff" fillOpacity=".38" />
              ))}
              <path d={`M${start} ${top + 2}H${length}M${start} 76H${length}`} strokeWidth="2" />
            </g>
          )}
          <path d={`M${start} 81H${length}`} stroke="#ffb342" strokeWidth="3" strokeDasharray="14 10" />
          <path d={`M${length - 6} 90v12h5`} stroke="#ba4326" strokeWidth="6" />
          <Cab compact={compact} semi={semi} />
          <rect y="92" width={compact ? 14 : 24} height="9" rx="2" fill="#334851" />
          <rect x="4" y="84" width="10" height="6" rx="1" fill="#fff4b9" stroke="#6e6245" />
          {axles.map(x => <Wheel key={x} x={x} />)}
        </g>
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
