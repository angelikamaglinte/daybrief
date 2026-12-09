import { cn } from "@/lib/utils";

/**
 * Decorative 3D-looking orb with a tilted ring, drawn in SVG so it needs no image,
 * stays sharp at any size and costs nothing to load. Hidden from screen readers.
 */
export function Orb({ className, id = "orb" }: { className?: string; id?: string }) {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" focusable="false" className={cn("pointer-events-none select-none", className)}>
      <defs>
        <radialGradient id={`${id}-body`} cx="34%" cy="28%" r="78%">
          <stop offset="0" stopColor="#fff7ef" />
          <stop offset="0.16" stopColor="#ffd2ad" />
          <stop offset="0.42" stopColor="#ff7a2e" />
          <stop offset="0.72" stopColor="#c8340d" />
          <stop offset="1" stopColor="#3b0f05" />
        </radialGradient>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.35" stopColor="#ffe1c8" stopOpacity="0.95" />
          <stop offset="0.7" stopColor="#ff8a45" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ff6a1f" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-moon`} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffb07a" />
        </radialGradient>
        <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22" /></filter>
        <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
        <clipPath id={`${id}-back`}><rect x="0" y="0" width="400" height="200" /></clipPath>
        <clipPath id={`${id}-front`}><rect x="0" y="200" width="400" height="200" /></clipPath>
      </defs>
      <circle cx="200" cy="205" r="150" fill="#ff5a14" opacity="0.5" filter={`url(#${id}-blur)`} />
      <g transform="rotate(-16 200 200)">
        <ellipse cx="200" cy="200" rx="178" ry="48" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="3" clipPath={`url(#${id}-back)`} opacity="0.7" />
      </g>
      <g className="animate-float">
        <circle cx="200" cy="200" r="112" fill={`url(#${id}-body)`} />
        <ellipse cx="162" cy="150" rx="40" ry="24" fill="#fff" opacity="0.55" filter={`url(#${id}-soft)`} transform="rotate(-28 162 150)" />
      </g>
      <g transform="rotate(-16 200 200)">
        <ellipse cx="200" cy="200" rx="178" ry="48" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="5" clipPath={`url(#${id}-front)`} />
      </g>
      <g className="animate-orbit">
        <circle cx="352" cy="118" r="13" fill={`url(#${id}-moon)`} />
      </g>
    </svg>
  );
}
