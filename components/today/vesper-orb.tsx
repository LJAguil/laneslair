import { useId } from "react";

// Draw the mesh once. Small traveling highlights follow the two fixed orbital paths.
const rings = Array.from({ length: 32 }, (_, i) => {
  const phase = i / 31;
  const coordinates = Array.from({ length: 97 }, (_, k) => {
    const a = k * Math.PI / 48;
    const r = 64 + 13 * phase + 7 * Math.sin(3 * a + 2 * phase) + 5 * Math.cos(4 * a - 3 * phase);
    const x = r * Math.cos(a);
    const y = r * Math.sin(a) * (0.78 + 0.14 * Math.sin(phase * 3)) + 9 * Math.sin(2 * a + 3 * phase);
    return x.toFixed(2) + "," + y.toFixed(2);
  });
  return "M" + coordinates.join("L") + "Z";
}).join("");

const particles = Array.from({ length: 860 }, (_, i) => {
  const height = i / 430 - 1;
  const radius = Math.sqrt(1 - height * height);
  const a = i * 2.399963;
  const x = Math.cos(a) * radius;
  const depth = Math.sin(a) * radius;
  const scale = 66 + 8 * Math.sin(height * 5 + x * 3) + 6 * depth;
  return "M" + (x * scale).toFixed(2) + "," + (height * scale).toFixed(2) + "h.1";
}).join("");

export function VesperOrb({ still, animate = false }: { still: boolean; animate?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="-105 -105 210 210" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="vesper-orb" data-still={still} data-animate={animate}>
      <defs>
        <radialGradient id={id + "-glow"}>
          <stop stopColor="white" />
          <stop offset=".08" stopColor="var(--light)" stopOpacity=".86" />
          <stop offset=".36" stopColor="var(--halo)" stopOpacity=".15" />
          <stop offset=".72" stopColor="var(--halo)" stopOpacity=".24" />
          <stop offset="1" stopColor="var(--halo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "-silk"} x2=".45" y2="1">
          <stop stopColor="var(--light)" />
          <stop offset=".45" stopColor="var(--halo)" />
          <stop offset="1" stopColor="var(--light)" />
        </linearGradient>
      </defs>
      <circle className="vesper-glow" r="101" fill={`url(#${id}-glow)`} />
      <g fill="none" stroke={`url(#${id}-silk)`}>
        <g className="vesper-spin">
          <path d={rings} strokeWidth=".55" opacity=".65" />
          <ellipse rx="92" ry="65" transform="rotate(-38)" opacity=".38" strokeWidth=".6" />
        </g>
        <g className="vesper-spin vesper-reverse">
          <path d={particles} strokeLinecap="round" strokeWidth="1.3" />
          <ellipse rx="90" ry="81" opacity=".38" strokeWidth=".6" />
          <path d={rings} transform="rotate(118) scale(.9)" strokeWidth=".45" opacity=".3" />
        </g>
      </g>
      <g fill="none" strokeLinecap="round" stroke="var(--light)">
        <ellipse rx="92" ry="65" transform="rotate(-38)" pathLength="100" strokeWidth="2.4"
          strokeDasharray="8 92" className="vesper-trail" opacity=".68" />
        <ellipse rx="92" ry="65" transform="rotate(-38)" pathLength="100" strokeWidth="7"
          strokeDasharray=".1 99.9" strokeDashoffset="-8" className="vesper-trail vesper-tip" stroke="#fffaf0" />
        <ellipse rx="90" ry="81" pathLength="100" strokeWidth="4.5"
          strokeDasharray=".1 48.9 .1 50.9" className="vesper-trail vesper-dust" strokeDashoffset="-35" />
        <circle className="vesper-ripple" r="31" opacity=".32" strokeWidth="1.8" />
      </g>
      <path className="vesper-star" fill="#fffaf0" d="M0 -19Q1 -1 16 0Q1 1 0 19Q-1 1 -16 0Q-1 -1 0 -19" />
    </svg>
  );
}
