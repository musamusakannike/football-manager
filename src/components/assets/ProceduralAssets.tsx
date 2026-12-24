"use client";

import { useId } from "react";
import { hashString, type WeatherCondition } from "@/engine";

function contrastHex(hex: string): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return "#FFFFFF";
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#0B0E14" : "#F8FAFC";
}

interface ClubCrestProps {
  clubId: string;
  shortName: string;
  primary: string;
  secondary: string;
  reputation?: number;
  size?: number;
  className?: string;
}

const SHIELD_PATHS = [
  "M12 4 L52 4 L52 34 C52 48 32 59 32 59 C32 59 12 48 12 34 Z", // classic heater
  "M32 3 L54 11 L51 37 C49 48 32 60 32 60 C32 60 15 48 13 37 L10 11 Z", // pointed crest
  "M32 4 A28 28 0 1 1 31.99 4 Z", // roundel
  "M14 6 L50 6 L55 24 L48 48 L32 60 L16 48 L9 24 Z", // geometric hex
  "M32 3 L55 26 L32 60 L9 26 Z", // diamond
  "M12 10 L22 4 L32 10 L42 4 L52 10 L52 36 C52 49 32 60 32 60 C32 60 12 49 12 36 Z", // crowned shield
] as const;

export function ClubCrest({
  clubId,
  shortName,
  primary,
  secondary,
  reputation = 65,
  size = 36,
  className = "",
}: ClubCrestProps) {
  const uid = useId().replace(/:/g, "");
  const h = hashString(clubId);
  const shieldPath = SHIELD_PATHS[h % SHIELD_PATHS.length];
  const pattern = (h >>> 4) % 8;
  const clipId = `crest_${uid}`;
  const textCol = contrastHex(primary);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${shortName} crest`}
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={shieldPath} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={primary} />

        {/* 8 deterministic heraldic patterns */}
        {pattern === 0 && (
          <>
            <rect x="16" y="0" width="9" height="64" fill={secondary} />
            <rect x="39" y="0" width="9" height="64" fill={secondary} />
          </>
        )}
        {pattern === 1 && (
          <>
            <rect x="0" y="16" width="64" height="9" fill={secondary} />
            <rect x="0" y="38" width="64" height="9" fill={secondary} />
          </>
        )}
        {pattern === 2 && <polygon points="0,54 54,0 64,0 64,12 12,64 0,64" fill={secondary} />}
        {pattern === 3 && <rect x="32" y="0" width="32" height="64" fill={secondary} />}
        {pattern === 4 && (
          <>
            <rect x="0" y="0" width="32" height="32" fill={secondary} />
            <rect x="32" y="32" width="32" height="32" fill={secondary} />
          </>
        )}
        {pattern === 5 && <polygon points="6,24 32,42 58,24 58,36 32,54 6,36" fill={secondary} />}
        {pattern === 6 && (
          <>
            <rect x="27" y="0" width="10" height="64" fill={secondary} />
            <rect x="0" y="25" width="64" height="10" fill={secondary} />
          </>
        )}
        {pattern === 7 && (
          <path d={shieldPath} fill="none" stroke={secondary} strokeWidth="7" />
        )}

        {/* Center editorial nameplate bar for clear monogram readability */}
        <rect x="8" y="22" width="48" height="19" fill={primary} fillOpacity="0.92" />
        <line x1="8" y1="22" x2="56" y2="22" stroke={secondary} strokeWidth="1.5" />
        <line x1="8" y1="41" x2="56" y2="41" stroke={secondary} strokeWidth="1.5" />
      </g>

      <path d={shieldPath} fill="none" stroke={secondary} strokeWidth="2.6" />
      {/* Keeps white or black crests visible on both themes */}
      <path d={shieldPath} fill="none" stroke="#64748B" strokeWidth="1" />

      <text
        x="32"
        y="35"
        textAnchor="middle"
        fill={textCol}
        fontSize="13.5"
        fontWeight="800"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        letterSpacing="0.5"
      >
        {shortName.slice(0, 3).toUpperCase()}
      </text>

      {reputation >= 84 && (
        <polygon
          points="32,10 33.6,14.2 38,14.2 34.4,16.8 35.8,21 32,18.4 28.2,21 29.6,16.8 26,14.2 30.4,14.2"
          fill="#FACC15"
        />
      )}
    </svg>
  );
}

interface ClubKitProps {
  clubId: string;
  primary: string;
  secondary: string;
  variant?: "home" | "away";
  number?: number | string;
  size?: number;
}

export function ClubKit({
  clubId,
  primary,
  secondary,
  variant = "home",
  number,
  size = 56,
}: ClubKitProps) {
  const uid = useId().replace(/:/g, "");
  const h = hashString(clubId);
  const pattern = (h >>> 3) % 5;
  const body = variant === "home" ? primary : secondary;
  const trim = variant === "home" ? secondary : primary;
  const textCol = contrastHex(body);
  const clipId = `kit_${uid}`;
  const shirtPath =
    "M20 10 L26 8 C28 13 36 13 38 8 L44 10 L58 20 L52 32 L45 27 L45 58 L19 58 L19 27 L12 32 L6 20 Z";

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${variant} kit`}>
      <defs>
        <clipPath id={clipId}>
          <path d={shirtPath} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={body} />
        {pattern === 0 && (
          <>
            <rect x="22" y="8" width="6" height="52" fill={trim} fillOpacity="0.88" />
            <rect x="36" y="8" width="6" height="52" fill={trim} fillOpacity="0.88" />
          </>
        )}
        {pattern === 1 && (
          <>
            <rect x="16" y="22" width="32" height="7" fill={trim} fillOpacity="0.88" />
            <rect x="16" y="38" width="32" height="7" fill={trim} fillOpacity="0.88" />
          </>
        )}
        {pattern === 2 && <polygon points="16,58 46,10 54,10 24,58" fill={trim} fillOpacity="0.88" />}
        {pattern === 3 && <rect x="32" y="8" width="28" height="52" fill={trim} fillOpacity="0.85" />}
        {/* Collar & cuffs */}
        <path d="M25 8 C28 15 36 15 39 8" fill="none" stroke={trim} strokeWidth="3" />
        <line x1="6" y1="20" x2="12" y2="32" stroke={trim} strokeWidth="3.5" />
        <line x1="58" y1="20" x2="52" y2="32" stroke={trim} strokeWidth="3.5" />
      </g>
      <path d={shirtPath} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
      {number !== undefined && (
        <text
          x="32"
          y="40"
          textAnchor="middle"
          fill={textCol}
          fontSize="15"
          fontWeight="800"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
        >
          {number}
        </text>
      )}
    </svg>
  );
}

const SKIN_TONES = ["#F3D0B5", "#E2B28D", "#C98F67", "#A46B46", "#7A4B2E", "#5A3520"] as const;
const HAIR_TONES = ["#18181B", "#3B2618", "#6B4423", "#B4833E", "#27272A", "#4A2C1D"] as const;

export function PlayerAvatar({
  playerId,
  primary = "#00E5A0",
  secondary = "#081012",
  size = 40,
}: {
  playerId: string;
  primary?: string;
  secondary?: string;
  size?: number;
}) {
  const h = hashString(playerId);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_TONES[(h >>> 3) % HAIR_TONES.length];
  const hairStyle = (h >>> 6) % 5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Player portrait"
      className="shrink-0 border border-[var(--border)] bg-[var(--surface-2)]"
    >
      {/* Subtle geometric studio backdrop */}
      <rect x="0" y="0" width="64" height="64" fill="#141925" />
      <rect x="0" y="0" width="64" height="4" fill={primary} />

      {/* Shoulders / Jersey */}
      <path d="M8 64 C10 49 20 45 32 45 C44 45 54 49 56 64 Z" fill={primary} />
      <path d="M25 46 L32 54 L39 46" fill="none" stroke={secondary} strokeWidth="3" />

      {/* Neck & Head */}
      <rect x="27" y="37" width="10" height="10" rx="2" fill={skin} />
      <ellipse cx="32" cy="27" rx="12" ry="14" fill={skin} />

      {/* Hair styles (stylized vector, non-real) */}
      {hairStyle === 0 && <path d="M20 24 C20 12 44 12 44 24 C40 18 24 18 20 24 Z" fill={hair} />}
      {hairStyle === 1 && <path d="M19 26 C19 10 45 10 45 26 C42 20 38 17 32 17 C26 17 22 20 19 26 Z" fill={hair} />}
      {hairStyle === 2 && <rect x="20" y="12" width="24" height="9" rx="4" fill={hair} />}
      {hairStyle === 3 && <path d="M19 29 C18 11 46 11 45 29 C43 22 41 18 32 18 C23 18 21 22 19 29 Z" fill={hair} />}
      {/* hairStyle === 4: close-cropped / shaved */}

      {/* Minimalist broadcast facial features */}
      <circle cx="27.5" cy="27" r="1.4" fill="#0B0E14" />
      <circle cx="36.5" cy="27" r="1.4" fill="#0B0E14" />
      <path d="M28.5 34 Q32 36 35.5 34" fill="none" stroke="#0B0E14" strokeOpacity="0.45" strokeWidth="1.4" />
    </svg>
  );
}

export function StadiumBackdrop({
  stadiumName,
  capacity,
  primary,
  weather = "clear",
  compact = false,
}: {
  stadiumName: string;
  capacity: number;
  primary: string;
  weather?: WeatherCondition;
  /** A low strip for screens where the content matters more than the scene. */
  compact?: boolean;
}) {
  const tiers = capacity >= 50000 ? 3 : capacity >= 25000 ? 2 : 1;

  return (
    <svg
      viewBox="0 0 640 130"
      className={`w-full bg-[#090D15] ${compact ? "h-14 sm:h-20 lg:h-full lg:min-h-40" : "h-24 sm:h-36"}`}
      role="img"
      aria-label={`${stadiumName} stadium backdrop`}
      preserveAspectRatio="xMidYMax slice"
    >
      {/* Night sky */}
      <rect x="0" y="0" width="640" height="130" fill="#0B101B" />

      {/* Floodlight towers & beams */}
      <g opacity="0.22">
        <polygon points="80,14 210,120 40,120" fill="#E2E8F0" />
        <polygon points="560,14 600,120 430,120" fill="#E2E8F0" />
      </g>
      <rect x="74" y="14" width="12" height="6" fill="#F8FAFC" />
      <line x1="80" y1="20" x2="80" y2="80" stroke="#475569" strokeWidth="2.5" />
      <rect x="554" y="14" width="12" height="6" fill="#F8FAFC" />
      <line x1="560" y1="20" x2="560" y2="80" stroke="#475569" strokeWidth="2.5" />

      {/* Stadium tiers */}
      {tiers >= 3 && (
        <path d="M90 48 L550 48 L575 74 L65 74 Z" fill="#182032" stroke="#2D3952" strokeWidth="1" />
      )}
      {tiers >= 2 && (
        <path d="M60 66 L580 66 L600 94 L40 94 Z" fill="#131A29" stroke="#28334A" strokeWidth="1" />
      )}
      <path d="M30 88 L610 88 L630 112 L10 112 Z" fill="#1B2436" stroke="#2E3B54" strokeWidth="1" />

      {/* Crowd, some of it in club colours */}
      {Array.from({ length: tiers * 42 }).map((_, i) => {
        const tier = i % tiers;
        const seat = hashString(`${stadiumName}${i}`);
        return (
          <rect
            key={i}
            x={72 + (seat % 496)}
            y={(tier === 0 ? 93 : tier === 1 ? 72 : 54) + ((seat >>> 9) % 14)}
            width="2.4"
            height="2.4"
            fill={i % 3 === 0 ? primary : "#94A3B8"}
            fillOpacity={i % 3 === 0 ? 0.9 : 0.35}
          />
        );
      })}

      {/* Club primary fascia ribbon */}
      <rect x="40" y="86" width="560" height="4" fill={primary} />

      {/* Pitch turf strip */}
      <rect x="0" y="112" width="640" height="18" fill="#144E2E" />
      <line x1="0" y1="112" x2="640" y2="112" stroke="#F8FAFC" strokeOpacity="0.4" strokeWidth="1" />

      {/* Weather cues */}
      {weather === "rain" &&
        Array.from({ length: 24 }).map((_, i) => (
          <line
            key={i}
            x1={i * 28 + 8}
            y1={(i * 17) % 90}
            x2={i * 28 + 2}
            y2={((i * 17) % 90) + 14}
            stroke="#7DD3FC"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
        ))}
      {weather === "snow" &&
        Array.from({ length: 26 }).map((_, i) => (
          <circle key={i} cx={i * 25 + 10} cy={(i * 23) % 105} r="1.6" fill="#F8FAFC" fillOpacity="0.55" />
        ))}
    </svg>
  );
}

export function TrophyGraphic({
  kind,
  size = 44,
}: {
  kind: "league" | "domestic_cup" | "continental";
  size?: number;
}) {
  const metal = kind === "league" ? "#F59E0B" : kind === "continental" ? "#E2E8F0" : "#CBD5E1";
  const accent = kind === "continental" ? "#00E5A0" : "#FDE68A";

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${kind} trophy`}>
      <rect x="20" y="52" width="24" height="6" fill="#334155" />
      <rect x="24" y="48" width="16" height="4" fill={metal} />
      <rect x="29" y="36" width="6" height="12" fill={metal} />
      {kind === "league" ? (
        <path d="M16 10 L48 10 L44 32 C42 38 36 40 32 40 C28 40 22 38 20 32 Z" fill={metal} />
      ) : kind === "continental" ? (
        <>
          <path d="M18 10 L46 10 L41 36 L23 36 Z" fill={metal} />
          <path d="M18 14 C8 14 8 28 20 28" fill="none" stroke={metal} strokeWidth="3.5" />
          <path d="M46 14 C56 14 56 28 44 28" fill="none" stroke={metal} strokeWidth="3.5" />
        </>
      ) : (
        <>
          <path d="M19 12 L45 12 C45 29 39 38 32 38 C25 38 19 29 19 12 Z" fill={metal} />
          <path d="M19 16 C11 16 11 26 20 26" fill="none" stroke={metal} strokeWidth="3" />
          <path d="M45 16 C53 16 53 26 44 26" fill="none" stroke={metal} strokeWidth="3" />
        </>
      )}
      <circle cx="32" cy="23" r="4.5" fill={accent} />
    </svg>
  );
}

export function NewsIllustration({
  category,
  size = 44,
}: {
  category: "general" | "match" | "transfer" | "board" | "youth" | "finance";
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={`${category} illustration`}
      className="shrink-0 border border-[var(--border)] bg-[var(--surface-2)]"
    >
      {category === "match" && (
        <>
          <rect x="6" y="10" width="36" height="28" fill="#144E2E" stroke="#00E5A0" strokeWidth="1.5" />
          <line x1="24" y1="10" x2="24" y2="38" stroke="#F8FAFC" strokeOpacity="0.6" strokeWidth="1.2" />
          <circle cx="24" cy="24" r="5" fill="none" stroke="#F8FAFC" strokeOpacity="0.7" strokeWidth="1.2" />
          <circle cx="31" cy="21" r="2.5" fill="#FFFFFF" />
        </>
      )}
      {category === "transfer" && (
        <>
          <path d="M10 18 H34 L28 12" fill="none" stroke="#00E5A0" strokeWidth="2.5" />
          <path d="M38 30 H14 L20 36" fill="none" stroke="#38BDF8" strokeWidth="2.5" />
        </>
      )}
      {category === "board" && (
        <>
          <rect x="10" y="28" width="6" height="10" fill="#64748B" />
          <rect x="21" y="20" width="6" height="18" fill="#94A3B8" />
          <rect x="32" y="12" width="6" height="26" fill="#00E5A0" />
        </>
      )}
      {category === "finance" && (
        <>
          <polyline points="8,34 18,26 26,30 40,14" fill="none" stroke="#00E5A0" strokeWidth="2.5" />
          <circle cx="40" cy="14" r="3" fill="#00E5A0" />
        </>
      )}
      {category === "youth" && (
        <>
          <polygon points="24,8 28,19 40,19 30,26 34,38 24,31 14,38 18,26 8,19 20,19" fill="#F59E0B" />
        </>
      )}
      {category === "general" && (
        <>
          <rect x="10" y="12" width="28" height="24" fill="none" stroke="#94A3B8" strokeWidth="1.8" />
          <line x1="15" y1="19" x2="33" y2="19" stroke="#00E5A0" strokeWidth="2" />
          <line x1="15" y1="25" x2="29" y2="25" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="15" y1="30" x2="25" y2="30" stroke="#94A3B8" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}
