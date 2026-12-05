import { useId } from "react";
import { COLOR_SYMBOL, type CardColor } from "@arena/shared";

const PATHS: Record<string, string> = {
  diamond: "M12 2 22 12 12 22 2 12Z", triangle: "M12 3 22 21H2Z", circle: "M12 2a10 10 0 1 0 .01 0Z", square: "M3 3h18v18H3Z",
  cross: "M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z", hexagon: "M12 2 21 7v10l-9 5-9-5V7Z",
  star: "M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.3L12 17.8 5.7 21.5l1.7-7.3L2 9.5l7.1-.6Z", crescent: "M16 3a10 10 0 1 0 5 15A8 8 0 0 1 16 3Z",
};

/** White ink reaches 4.5:1 only on these fills; every other colour gets dark ink. */
const LIGHT_INK = new Set<CardColor>(["RED", "BLUE", "PURPLE"]);
const DARK = "#10141a";

export type CardProps = {
  color?: CardColor | null | undefined; value?: number | undefined; action?: "SKIP" | "REVERSE" | "WILD" | undefined;
  label?: string | undefined; faceDown?: boolean | undefined; dim?: boolean | undefined;
};

const Shape = ({ name, x, y, size, fill, opacity = 1 }: { name: string; x: number; y: number; size: number; fill: string; opacity?: number }) => (
  <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" opacity={opacity}><path d={PATHS[name]} fill={fill} /></svg>
);

/** Card face — bigger symbols, richer corners, gloss shimmer stripe. */
export function Card({ color = null, value, action, label, faceDown, dim }: CardProps) {
  const clip = "c" + useId().replace(/:/g, "");
  const gloss = "g" + useId().replace(/:/g, "");
  const wild = !color;
  const fill = faceDown || wild ? "#1d1f2b" : `var(--c-${color.toLowerCase()})`;
  const ink = wild || LIGHT_INK.has(color) ? "#fff" : DARK;
  const sym = color ? COLOR_SYMBOL[color] : null;
  const text = label ?? (value !== undefined ? String(value) : "");
  const name = faceDown ? "Face-down card" : `${color ?? "Wild"} ${label ?? value ?? action ?? ""}`.trim();

  /* Corner pip: number/label + shape symbol below it */
  /* For REVERSE, corners show a small double-arrow icon instead of text+symbol */
  const reverseCornerPip = (
    <svg width="22" height="18" viewBox="0 0 22 18" x="2" y="6">
      {/* Top arrow → */}
      <path d="M2 5 Q11 1 18 5 L15 2 M18 5 L15 8" fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Bottom arrow ← */}
      <path d="M20 13 Q11 17 4 13 L7 16 M4 13 L7 10" fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const corner = (
    <g>
      {action === "REVERSE" ? (
        reverseCornerPip
      ) : (
        <>
          {text && action !== "WILD" && (
            <text x="9" y="25" fontSize="18" fontWeight="900" fill={ink} fontFamily="var(--font-display)"
              stroke={ink === "#fff" ? "none" : "rgba(255,255,255,.15)"} strokeWidth="3" paintOrder="stroke">{text}</text>
          )}
          {sym && <Shape name={sym} x={7} y={30} size={16} fill={ink} opacity={0.9} />}
        </>
      )}
    </g>
  );

  const icon = {
    x: 25, y: 48, width: 50, height: 50, viewBox: "0 0 24 24",
    fill: "none", stroke: ink, strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
  };

  return (
    <svg
      className="card"
      data-dim={dim || undefined}
      viewBox="0 0 100 145"
      role="img"
      aria-label={name}
      style={dim ? { opacity: 0.55 } : undefined}
    >
      <defs>
        <clipPath id={clip}><rect width="100" height="145" rx="11" /></clipPath>
        {/* Gloss gradient */}
        <linearGradient id={gloss} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"  stopColor="#fff" stopOpacity="0.18" />
          <stop offset="45%" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.10" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clip})`}>
        {/* Base fill */}
        <rect width="100" height="145" fill={fill} />

        {/* Diagonal shimmer stripe (keeps design lively) */}
        <path d="M-15 105 115 48v30L-15 135Z" fill="#fff" opacity=".08" />

        {/* Gloss overlay */}
        <rect width="100" height="145" fill={`url(#${gloss})`} />

        {faceDown ? (
          /* Face-down back design */
          <g>
            {/* Outer decorative ring */}
            <circle cx="50" cy="72" r="32" fill="none" stroke="#f2b84b" strokeWidth="3" opacity="0.6" />
            <circle cx="50" cy="72" r="24" fill="none" stroke="#f2b84b" strokeWidth="1.5" opacity="0.3" />
            {/* UNO card symbol */}
            <rect x="37" y="50" width="26" height="44" rx="5" fill="#d7353f" transform="rotate(-16 50 72)" />
            <rect x="37" y="50" width="26" height="44" rx="5" fill="none" stroke="#fff" strokeWidth="1.5" strokeOpacity="0.4" transform="rotate(-16 50 72)" />
          </g>
        ) : (
          <g>
            {/* Large watermark shape behind everything */}
            {sym && <Shape name={sym} x={10} y={28} size={80} fill={ink} opacity={0.13} />}

            {/* Wild: four colored quadrants */}
            {action === "WILD" && (
              <g>
                {([ ["red", 22, 30], ["yellow", 50, 30], ["green", 22, 72], ["blue", 50, 72]] as const).map(([c, x, y]) => (
                  <rect key={c} x={x} y={y} width="28" height="42" fill={`var(--c-${c})`} />
                ))}
                {/* Oval overlay on wild */}
                <ellipse cx="50" cy="72" rx="22" ry="30" fill={DARK} opacity="0.18" />
              </g>
            )}

            {/* Skip icon */}
            {action === "SKIP" && (
              <svg {...icon}>
                <circle cx="12" cy="12" r="8" />
                <line x1="6.5" y1="17.5" x2="17.5" y2="6.5" strokeWidth="2.8" />
              </svg>
            )}

            {/* Reverse icon — classic UNO double-arrow oval design */}
            {action === "REVERSE" && (() => {
              const rInk = wild || LIGHT_INK.has(color as CardColor) ? "#fff" : DARK;
              const drk = rInk === "#fff" ? "#000" : "#fff";
              return (
                <g>
                  {/* ── Oval ring ── */}
                  <ellipse cx="50" cy="72" rx="30" ry="42"
                    fill="none" stroke={drk} strokeWidth="9" strokeOpacity="0.5" />
                  <ellipse cx="50" cy="72" rx="30" ry="42"
                    fill="none" stroke={rInk} strokeWidth="6" />

                  {/* ── Top arrow: curves from bottom-left to top-right, arrowhead at top-right ── */}
                  {/* Outline (dark shadow) */}
                  <path d="M31 74 C31 56 42 46 55 48 L50 40 L67 55 L52 58 L57 50 C46 48 37 57 37 74 Z"
                    fill={drk} opacity="0.5" />
                  {/* Fill */}
                  <path d="M31 74 C31 56 42 46 55 48 L50 40 L67 55 L52 58 L57 50 C46 48 37 57 37 74 Z"
                    fill={rInk} />

                  {/* ── Bottom arrow: mirrors top, curves from top-right to bottom-left, arrowhead at bottom-left ── */}
                  {/* Outline */}
                  <path d="M69 70 C69 88 58 98 45 96 L50 104 L33 89 L48 86 L43 94 C54 96 63 87 63 70 Z"
                    fill={drk} opacity="0.5" />
                  {/* Fill */}
                  <path d="M69 70 C69 88 58 98 45 96 L50 104 L33 89 L48 86 L43 94 C54 96 63 87 63 70 Z"
                    fill={rInk} />
                </g>
              );
            })()}

            {/* Centre number / label */}
            {text && (
              <text
                x="50" y="90"
                textAnchor="middle"
                fontSize={text.length > 2 ? 34 : 50}
                fontWeight="900"
                fill={ink}
                stroke={action === "WILD" ? DARK : (ink === "#fff" ? "rgba(0,0,0,.25)" : "rgba(255,255,255,.2)")}
                strokeWidth="5"
                paintOrder="stroke"
                fontFamily="var(--font-display)"
              >{text}</text>
            )}

            {/* Corner pips */}
            {corner}
            <g transform="rotate(180 50 72.5)">{corner}</g>
          </g>
        )}
      </g>

      {/* Outer border — bright on regular, gold-tinted on face-down */}
      <rect
        x="3" y="3" width="94" height="139" rx="9"
        fill="none"
        stroke={faceDown ? "#f2b84b" : "#fff"}
        strokeOpacity={faceDown ? 0.5 : 0.85}
        strokeWidth="2.5"
      />
      {/* Subtle inner highlight line at top */}
      {!faceDown && (
        <rect x="6" y="6" width="88" height="40" rx="7"
          fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="1" />
      )}
    </svg>
  );
}
