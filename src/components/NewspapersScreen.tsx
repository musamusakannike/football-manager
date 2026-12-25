"use client";

import { useMemo, useState } from "react";
import { generateNewspapers, type NewspaperEdition, type NewspaperTheme } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { EditorialArtImage, ManagerBust } from "./assets/ModularArt";
import { Button } from "./ui/Buttons";
import { NewspaperIcon, ShareIcon } from "./ui/Icons";

interface PaperPalette {
  bg: string;
  ink: string;
  muted: string;
  mastheadBg: string;
  mastheadInk: string;
  accentBg: string;
  accentInk: string;
  rule: string;
  cardBg: string;
  quoteBg: string;
  quoteInk: string;
}

const PAPER_PALETTES: Record<NewspaperTheme, PaperPalette> = {
  broadsheet: {
    bg: "#F6F1E5",
    ink: "#0B1D3A",
    muted: "#475569",
    mastheadBg: "#0B1D3A",
    mastheadInk: "#F6F1E5",
    accentBg: "#B45309",
    accentInk: "#FFFFFF",
    rule: "#CBD5E1",
    cardBg: "#EDE5D2",
    quoteBg: "#0B1D3A",
    quoteInk: "#FACC15",
  },
  tabloid: {
    bg: "#FFFFFF",
    ink: "#0F172A",
    muted: "#475569",
    mastheadBg: "#DC2626",
    mastheadInk: "#FFFFFF",
    accentBg: "#FACC15",
    accentInk: "#091326",
    rule: "#DC2626",
    cardBg: "#FEF2F2",
    quoteBg: "#111827",
    quoteInk: "#FACC15",
  },
  continental: {
    bg: "#FCE8E3",
    ink: "#1E1B18",
    muted: "#574843",
    mastheadBg: "#7F1D1D",
    mastheadInk: "#FCE8E3",
    accentBg: "#BE123C",
    accentInk: "#FFFFFF",
    rule: "#E5B9AE",
    cardBg: "#F7D9D2",
    quoteBg: "#450A0A",
    quoteInk: "#FDE68A",
  },
  wire: {
    bg: "#090F1E",
    ink: "#F8FAFC",
    muted: "#94A3B8",
    mastheadBg: "#FACC15",
    mastheadInk: "#091326",
    accentBg: "#2563EB",
    accentInk: "#FFFFFF",
    rule: "#233A63",
    cardBg: "#111E38",
    quoteBg: "#162849",
    quoteInk: "#FACC15",
  },
};

const TAG_BADGE = {
  DONE: { bg: "#16A34A", fg: "#FFFFFF" },
  LOAN: { bg: "#2563EB", fg: "#FFFFFF" },
  RUMOUR: { bg: "#FACC15", fg: "#091326" },
} as const;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

async function renderNewspaperPng(edition: NewspaperEdition): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  const W = 900;
  const H = 1220;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const p = PAPER_PALETTES[edition.theme];

  // Background paper
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);

  // Outer newsprint border
  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Masthead block
  ctx.fillStyle = p.mastheadBg;
  ctx.fillRect(36, 36, W - 72, 138);

  ctx.fillStyle = p.mastheadInk;
  ctx.textAlign = "center";
  ctx.font = "900 54px 'Barlow Condensed', Impact, Arial Narrow, sans-serif";
  ctx.fillText(edition.paperName, W / 2, 108, W - 110);

  ctx.font = "700 18px Archivo, system-ui, sans-serif";
  ctx.globalAlpha = 0.88;
  ctx.fillText(edition.tagline.toUpperCase(), W / 2, 146, W - 120);
  ctx.globalAlpha = 1;

  // Issue meta strip
  ctx.fillStyle = p.accentBg;
  ctx.fillRect(36, 174, W - 72, 40);
  ctx.fillStyle = p.accentInk;
  ctx.font = "800 16px Archivo, system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`ISSUE #${edition.issueNumber}`, 54, 200);
  ctx.textAlign = "center";
  ctx.fillText(formatDate(edition.date, true).toUpperCase(), W / 2, 200);
  ctx.textAlign = "right";
  ctx.fillText(edition.priceLabel, W - 54, 200);

  // Kicker badge
  ctx.textAlign = "left";
  ctx.fillStyle = p.accentBg;
  ctx.fillRect(46, 236, Math.min(360, edition.lead.kicker.length * 13 + 32), 34);
  ctx.fillStyle = p.accentInk;
  ctx.font = "900 17px 'Barlow Condensed', sans-serif";
  ctx.fillText(edition.lead.kicker.toUpperCase(), 60, 259);

  // Giant lead headline
  ctx.fillStyle = p.ink;
  ctx.font = "900 56px 'Barlow Condensed', Impact, sans-serif";
  const headlineLines = wrapCanvasText(ctx, edition.lead.headline, W - 96, 3);
  let y = 326;
  for (const line of headlineLines) {
    ctx.fillText(line, 46, y);
    y += 58;
  }

  // Lead summary
  y += 6;
  ctx.fillStyle = p.muted;
  ctx.font = "600 22px Archivo, system-ui, sans-serif";
  const summaryLines = wrapCanvasText(ctx, edition.lead.summary, W - 96, 3);
  for (const line of summaryLines) {
    ctx.fillText(line, 46, y);
    y += 30;
  }

  // Divider
  y += 14;
  ctx.strokeStyle = p.rule;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, y);
  ctx.lineTo(W - 46, y);
  ctx.stroke();

  // Sidebars (3 columns)
  y += 28;
  const colW = (W - 124) / Math.max(1, edition.sidebars.length);
  edition.sidebars.forEach((sb, idx) => {
    const x = 46 + idx * (colW + 16);
    ctx.fillStyle = p.cardBg;
    ctx.fillRect(x, y, colW, 185);
    ctx.fillStyle = p.accentBg;
    ctx.font = "800 14px Archivo, sans-serif";
    ctx.fillText(sb.kicker.toUpperCase(), x + 14, y + 26, colW - 28);

    ctx.fillStyle = p.ink;
    ctx.font = "900 22px 'Barlow Condensed', sans-serif";
    const sHead = wrapCanvasText(ctx, sb.headline, colW - 28, 3);
    let sy = y + 54;
    for (const l of sHead) {
      ctx.fillText(l, x + 14, sy);
      sy += 24;
    }
    ctx.fillStyle = p.muted;
    ctx.font = "500 15px Archivo, sans-serif";
    const sBody = wrapCanvasText(ctx, sb.summary, colW - 28, 3);
    sy += 6;
    for (const l of sBody) {
      ctx.fillText(l, x + 14, sy);
      sy += 20;
    }
  });

  // Quote callout
  y += 212;
  ctx.fillStyle = p.quoteBg;
  ctx.fillRect(46, y, W - 92, 128);
  ctx.fillStyle = p.quoteInk;
  ctx.font = "italic 700 22px Archivo, Georgia, serif";
  const qLines = wrapCanvasText(ctx, edition.quote.text, W - 140, 2);
  qLines.forEach((l, i) => ctx.fillText(l, 70, y + 44 + i * 30));
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 15px Archivo, sans-serif";
  ctx.fillText(`— ${edition.quote.speaker.toUpperCase()}`, 70, y + 108);

  // Transfer Strip
  y += 154;
  ctx.fillStyle = p.ink;
  ctx.font = "900 24px 'Barlow Condensed', sans-serif";
  ctx.fillText("TRANSFER STRIP · DONE DEALS & RUMOURS", 46, y);
  y += 14;

  edition.transferStrip.slice(0, 5).forEach((item, idx) => {
    const ry = y + idx * 44;
    ctx.fillStyle = p.cardBg;
    ctx.fillRect(46, ry, W - 92, 36);

    const badge = TAG_BADGE[item.tag];
    ctx.fillStyle = badge.bg;
    ctx.fillRect(54, ry + 6, 86, 24);
    ctx.fillStyle = badge.fg;
    ctx.font = "900 14px 'Barlow Condensed', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(item.tag, 97, ry + 23);

    ctx.textAlign = "left";
    ctx.fillStyle = p.ink;
    ctx.font = "700 16px Archivo, sans-serif";
    ctx.fillText(item.label, 154, ry + 24, W - 320);

    ctx.textAlign = "right";
    ctx.fillStyle = p.ink;
    ctx.font = "900 17px Archivo, sans-serif";
    ctx.fillText(item.feeText, W - 62, ry + 24);
    ctx.textAlign = "left";
  });

  // Footer watermark
  ctx.fillStyle = p.muted;
  ctx.font = "800 14px Archivo, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("TOUCHLINE FOOTBALL MANAGER · PRESS ROOM FRONT PAGE", W / 2, H - 38);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

export function NewspapersScreen() {
  const career = useGameStore((s) => s.career);
  const setToast = useGameStore((s) => s.setToast);
  const [selectedId, setSelectedId] = useState<string>("chronicle");
  const [exporting, setExporting] = useState(false);

  const editions = useMemo(() => (career ? generateNewspapers(career) : []), [career]);

  if (!career || editions.length === 0) return null;

  const edition = editions.find((e) => e.id === selectedId) ?? editions[0];
  const palette = PAPER_PALETTES[edition.theme];

  const handleShare = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await renderNewspaperPng(edition);
      if (!blob) {
        setToast("Could not render front page image.");
        return;
      }
      const filename = `touchline-${edition.id}-${edition.date}.png`;
      const file = new File([blob], filename, { type: "image/png" });

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
        await nav.share({
          files: [file],
          title: `${edition.paperName} — ${edition.lead.headline}`,
          text: `${edition.paperName}: ${edition.lead.headline}`,
        });
        setToast("Front page shared!");
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setToast(`Saved front page PNG (${edition.paperName}).`);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setToast("Could not export front page image.");
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Paper Switcher + Share Front Page CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Fictional football newspapers"
          className="flex flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
        >
          {editions.map((ed) => {
            const active = ed.id === edition.id;
            const pal = PAPER_PALETTES[ed.theme];
            return (
              <button
                key={ed.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedId(ed.id)}
                className={`display flex min-h-[46px] shrink-0 items-center gap-2 rounded-xl border-2 px-3.5 text-sm tracking-wide transition-all ${
                  active
                    ? "border-[#FACC15] bg-[#FACC15] text-[#091326] shadow-md"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 rounded-full border border-black/25"
                  style={{ backgroundColor: pal.mastheadBg }}
                />
                {ed.paperName}
              </button>
            );
          })}
        </div>

        <Button
          kind="secondary"
          disabled={exporting}
          onClick={handleShare}
          className="w-full shrink-0 sm:w-auto"
        >
          <ShareIcon size={18} />
          {exporting ? "EXPORTING…" : "SHARE FRONT PAGE"}
        </Button>
      </div>

      {/* Authentic Distinct Front Page Layout */}
      <article
        key={edition.id}
        style={{
          backgroundColor: palette.bg,
          color: palette.ink,
          borderColor: palette.rule,
        }}
        className="animate-broadcast-in overflow-hidden rounded-2xl border-2 shadow-[0_18px_48px_rgba(2,8,23,0.45)]"
      >
        {/* Masthead Header */}
        <header
          style={{ backgroundColor: palette.mastheadBg, color: palette.mastheadInk }}
          className={`px-4 py-4 sm:px-7 sm:py-5 ${
            edition.theme === "tabloid" ? "border-b-4 border-[#FACC15]" : ""
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-widest opacity-85">
            <span>ISSUE #{edition.issueNumber}</span>
            <span>{formatDate(edition.date, true)}</span>
            <span>{edition.priceLabel}</span>
          </div>
          <div className="mt-2 flex items-center justify-center gap-3 text-center">
            <NewspaperIcon size={26} className="hidden shrink-0 sm:block" />
            <h2
              className={`display text-3xl leading-none sm:text-5xl ${
                edition.theme === "broadsheet"
                  ? "tracking-[0.06em]"
                  : edition.theme === "tabloid"
                    ? "italic tracking-tight"
                    : "tracking-wider"
              }`}
            >
              {edition.paperName}
            </h2>
          </div>
          <p className="mt-1.5 text-center text-xs font-bold uppercase tracking-[0.18em] opacity-85">
            {edition.tagline}
          </p>
        </header>

        {/* Sub-banner accent strip */}
        <div
          style={{ backgroundColor: palette.accentBg, color: palette.accentInk }}
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs font-black uppercase tracking-wider sm:px-7"
        >
          <span>{edition.lead.kicker}</span>
          <span>SPECIAL EDITION · EXCLUSIVE</span>
        </div>

        {/* Front Page Body */}
        <div className="p-4 sm:p-7">
          {/* Lead Story Block */}
          <div
            className={`grid gap-5 ${
              edition.theme === "tabloid"
                ? "lg:grid-cols-[1.2fr_0.8fr]"
                : "lg:grid-cols-[1.35fr_0.85fr]"
            }`}
          >
            <div className="min-w-0">
              <h3
                className={`display leading-[0.98] ${
                  edition.theme === "tabloid"
                    ? "text-4xl sm:text-6xl"
                    : "text-3xl sm:text-5xl"
                }`}
              >
                {edition.lead.headline}
              </h3>
              <p
                style={{ color: palette.muted }}
                className="mt-3 text-sm font-medium leading-relaxed sm:text-base"
              >
                {edition.lead.summary}
              </p>

              {/* Pull Quote */}
              <blockquote
                style={{ backgroundColor: palette.quoteBg, color: palette.quoteInk }}
                className="mt-5 rounded-xl p-4 shadow-sm"
              >
                <p className="text-sm font-bold italic leading-snug sm:text-base">
                  {edition.quote.text}
                </p>
                <footer className="mt-2 text-xs font-extrabold uppercase tracking-wider text-white/90">
                  — {edition.quote.speaker}
                </footer>
              </blockquote>
            </div>

            {/* Lead Artwork */}
            <div className="min-w-0">
              {edition.lead.artKind === "manager" ? (
                <div
                  style={{ backgroundColor: palette.cardBg, borderColor: palette.rule }}
                  className="flex flex-col items-center justify-center rounded-2xl border p-5 text-center"
                >
                  <ManagerBust
                    seedId={edition.lead.portraitSeedId ?? `mgr_${career.managerName}`}
                    accent={palette.accentBg}
                    size={148}
                  />
                  <p className="display mt-3 text-lg">{career.managerName}</p>
                  <p style={{ color: palette.muted }} className="text-xs font-semibold">
                    In the touchline spotlight
                  </p>
                </div>
              ) : (
                <div
                  style={{ borderColor: palette.rule }}
                  className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-2"
                >
                  <EditorialArtImage
                    kind={
                      edition.lead.artKind === "trophy"
                        ? "trophy"
                        : edition.lead.artKind === "transfer"
                          ? "transfer"
                          : "stadium"
                    }
                    className="h-full w-full"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Sidebar Stories Grid */}
          {edition.sidebars.length > 0 && (
            <div
              style={{ borderColor: palette.rule }}
              className="mt-6 grid gap-3 border-t-2 pt-5 md:grid-cols-3"
            >
              {edition.sidebars.map((story, idx) => (
                <div
                  key={`${story.headline}-${idx}`}
                  style={{ backgroundColor: palette.cardBg, borderColor: palette.rule }}
                  className="rounded-xl border p-3.5"
                >
                  <p
                    style={{ color: palette.accentBg === "#FACC15" ? "#DC2626" : palette.accentBg }}
                    className="text-[11px] font-black uppercase tracking-wider"
                  >
                    {story.kicker}
                  </p>
                  <h4 className="display mt-1 text-lg leading-tight">{story.headline}</h4>
                  <p
                    style={{ color: palette.muted }}
                    className="mt-1.5 line-clamp-3 text-xs leading-relaxed"
                  >
                    {story.summary}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Transfer Strip */}
          {edition.transferStrip.length > 0 && (
            <div
              style={{ borderColor: palette.rule }}
              className="mt-6 border-t-2 pt-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h4 className="display text-xl tracking-wide">TRANSFER STRIP</h4>
                <span
                  style={{ color: palette.muted }}
                  className="text-[11px] font-extrabold uppercase tracking-widest"
                >
                  DONE · LOANS · RUMOURS
                </span>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {edition.transferStrip.map((tr, idx) => {
                  const badge = TAG_BADGE[tr.tag];
                  return (
                    <li
                      key={`${tr.label}-${idx}`}
                      style={{ backgroundColor: palette.cardBg, borderColor: palette.rule }}
                      className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5"
                    >
                      <span
                        style={{ backgroundColor: badge.bg, color: badge.fg }}
                        className="display shrink-0 rounded-md px-2 py-0.5 text-[11px] tracking-wider"
                      >
                        {tr.tag}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-bold sm:text-sm">
                        {tr.label}
                      </span>
                      <span className="shrink-0 text-xs font-black tabular-nums">
                        {tr.feeText}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
