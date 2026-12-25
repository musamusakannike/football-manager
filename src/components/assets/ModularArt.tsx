"use client";

import Image from "next/image";
import { hashString } from "@/engine";

const PLAYER_PORTRAITS = [
  "/art/players/player_01.webp",
  "/art/players/player_02.webp",
  "/art/players/player_03.webp",
  "/art/players/player_04.webp",
  "/art/players/player_05.webp",
  "/art/players/player_06.webp",
  "/art/players/player_07.webp",
  "/art/players/player_08.webp",
] as const;

const MANAGER_PORTRAITS = [
  "/art/managers/manager_01.webp",
  "/art/managers/manager_02.webp",
  "/art/managers/manager_03.webp",
  "/art/managers/manager_04.webp",
] as const;

export function getPlayerPortraitSrc(playerId: string): string {
  return PLAYER_PORTRAITS[hashString(`p_art:${playerId}`) % PLAYER_PORTRAITS.length];
}

export function getManagerPortraitSrc(managerSeed: string): string {
  return MANAGER_PORTRAITS[hashString(`m_art:${managerSeed}`) % MANAGER_PORTRAITS.length];
}

/**
 * Modular semi-3D footballer bust: combines a deterministic WebP head/bust from the
 * shared modular set with a live club-colored jersey tint & collar trim overlay.
 * Lazy-loaded via next/image with instant navy studio placeholder.
 */
export function PlayerBust({
  playerId,
  primary = "#1d4ed8",
  secondary = "#facc15",
  size = 56,
  shirtNumber,
  className = "",
}: {
  playerId: string;
  primary?: string;
  secondary?: string;
  size?: number;
  shirtNumber?: number;
  className?: string;
}) {
  const src = getPlayerPortraitSrc(playerId);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-xl border-2 border-[#2a4576] bg-[#0b1528] shadow-md ${className}`}
    >
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        sizes={`${size}px`}
        loading="lazy"
        className="h-full w-full object-cover object-top"
      />
      {/* Deterministic club-colored kit shoulder/torso tint layer */}
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <path
          d="M 4 100 L 12 72 Q 30 63 39 67 Q 50 76 61 67 Q 70 63 88 72 L 96 100 Z"
          fill={primary}
          fillOpacity={0.78}
          style={{ mixBlendMode: "multiply" }}
        />
        <path
          d="M 4 100 L 12 72 Q 30 63 39 67 Q 50 76 61 67 Q 70 63 88 72 L 96 100 Z"
          fill={primary}
          fillOpacity={0.32}
        />
        <path
          d="M 38 66 Q 50 78 62 66"
          fill="none"
          stroke={secondary}
          strokeWidth={4.2}
          strokeLinecap="round"
        />
        <path
          d="M 14 73 L 26 67 M 86 73 L 74 67"
          fill="none"
          stroke={secondary}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeOpacity={0.9}
        />
      </svg>
      {shirtNumber !== undefined && (
        <span
          style={{ backgroundColor: primary, color: "#ffffff", borderColor: secondary }}
          className="absolute bottom-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded border px-0.5 text-[9px] font-black leading-none tabular-nums shadow"
        >
          {shirtNumber}
        </span>
      )}
    </div>
  );
}

/**
 * Modular semi-3D manager portrait with club tie/lapel accent ring.
 */
export function ManagerBust({
  seedId,
  accent = "#facc15",
  size = 84,
  className = "",
  priority = false,
}: {
  seedId: string;
  accent?: string;
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  const src = getManagerPortraitSrc(seedId);
  return (
    <div
      style={{ width: size, height: size, borderColor: accent }}
      className={`relative shrink-0 overflow-hidden rounded-2xl border-2 bg-[#0b1528] shadow-lg ${className}`}
    >
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        sizes={`${size}px`}
        priority={priority}
        loading={priority ? undefined : "lazy"}
        className="h-full w-full object-cover object-top"
      />
    </div>
  );
}

/**
 * Lazy-loaded stadium atmosphere backdrop with dark navy scrim for crisp foreground legibility.
 */
export function StadiumBackdropImage({
  variant = "night",
  className = "",
  priority = false,
}: {
  variant?: "night" | "tunnel";
  className?: string;
  priority?: boolean;
}) {
  const src =
    variant === "tunnel"
      ? "/art/backdrops/stadium_tunnel.webp"
      : "/art/backdrops/stadium_night.webp";
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#071021] ${className}`} aria-hidden="true">
      <Image
        src={src}
        alt=""
        fill
        sizes="(max-width: 768px) 100vw, 1280px"
        priority={priority}
        loading={priority ? undefined : "lazy"}
        className="object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#071021]/65 via-[#071021]/50 to-[#071021]/95" />
    </div>
  );
}

export function EditorialArtImage({
  kind,
  className = "",
}: {
  kind: "trophy" | "transfer" | "stadium";
  className?: string;
}) {
  const src =
    kind === "trophy"
      ? "/art/news/news_trophy.webp"
      : kind === "transfer"
        ? "/art/news/news_transfer.webp"
        : "/art/backdrops/stadium_night.webp";
  return (
    <div className={`relative overflow-hidden bg-[#0b1528] ${className}`}>
      <Image
        src={src}
        alt=""
        fill
        sizes="(max-width: 768px) 100vw, 640px"
        loading="lazy"
        className="object-cover"
      />
    </div>
  );
}
