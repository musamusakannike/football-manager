"use client";

import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function BaseIcon({ size = 16, children, className = "", ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 10.5L12 3l9 7.5V21H3V10.5z" />
      <path d="M9 21v-7h6v7" />
    </BaseIcon>
  );
}

export function SquadIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 20v-2a4 4 0 014-4h4a4 4 0 014 4v2" />
      <circle cx="17" cy="8" r="2.5" />
      <path d="M17 14h2a3 3 0 013 3v3" />
    </BaseIcon>
  );
}

export function TransfersIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 8h15l-4-4" />
      <path d="M20 16H5l4 4" />
    </BaseIcon>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M7 4h10v6a5 5 0 01-10 0V4z" />
      <path d="M7 6H4v2a3 3 0 003 3" />
      <path d="M17 6h3v2a3 3 0 01-3 3" />
      <path d="M12 15v5M8 20h8" />
    </BaseIcon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
    </BaseIcon>
  );
}

export function PitchIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="2" y="4" width="20" height="16" />
      <line x1="12" y1="4" x2="12" y2="20" />
      <circle cx="12" cy="12" r="3" />
    </BaseIcon>
  );
}

export function MedicalIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
    </BaseIcon>
  );
}

export function SoundOnIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 9h4l5-4v14l-5-4H4V9z" />
      <path d="M16.5 8.5a5 5 0 010 7" />
      <path d="M19.5 6a8.5 8.5 0 010 12" />
    </BaseIcon>
  );
}

export function SoundOffIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 9h4l5-4v14l-5-4H4V9z" />
      <path d="M16 9l5 6M21 9l-5 6" />
    </BaseIcon>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </BaseIcon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z" />
    </BaseIcon>
  );
}

export function HelpIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.8-2.5 2-2.5 3.5" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" />
    </BaseIcon>
  );
}

export function DatabaseIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </BaseIcon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </BaseIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 12.5l5 5 11-11" />
    </BaseIcon>
  );
}
