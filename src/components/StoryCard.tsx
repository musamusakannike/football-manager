"use client";

import { diffDays, needsAnswer, type NewsItem } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { NewsIllustration } from "./assets/ProceduralAssets";
import { TermHint } from "./TermHint";
import { Button } from "./ui/Buttons";

/** What happened, why it matters, and the answers with their trade-offs. */
export function StoryBody({ item, showText = true }: { item: NewsItem; showText?: boolean }) {
  const answerStory = useGameStore((s) => s.answerStory);
  const openTarget = useGameStore((s) => s.openTarget);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const today = useGameStore((s) => s.career?.currentDate);
  const open = needsAnswer(item);
  const daysLeft = open && item.expiresDate && today ? diffDays(today, item.expiresDate) : null;
  const explain = ["Sharpness", "Fitness", "Morale"].filter((k) =>
    item.choices?.some((c) => c.effect.toLowerCase().includes(k.toLowerCase())),
  );
  const chosen = item.choices?.find((c) => c.id === item.chosenId);

  return (
    <div className="space-y-3">
      {showText && <p className="text-[13px] leading-relaxed text-[var(--foreground)]">{item.body}</p>}
      {item.effect && (
        <p className="border-l-2 border-[var(--accent)] pl-2.5 text-xs leading-relaxed text-[var(--muted)]">
          {item.effect}
        </p>
      )}

      {open && (
        <div className="grid gap-2 sm:grid-cols-2">
          {item.choices!.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => answerStory(item.id, c.id)}
              className="min-h-[44px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2.5 text-left transition hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span className="block text-[13px] font-bold">{c.label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-[var(--muted)]">{c.effect}</span>
            </button>
          ))}
        </div>
      )}
      {open && explain.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 text-xs text-[var(--muted)]">
          What do these mean?
          {explain.map((k) => (
            <TermHint key={k} termKey={k} />
          ))}
        </p>
      )}
      {daysLeft !== null && daysLeft <= 7 && (
        <p className="text-xs text-[var(--muted)]">
          {daysLeft <= 1 ? "Last day to answer." : `${daysLeft} days to answer.`} If you say nothing:{" "}
          {item.choices!.find((c) => c.id === item.defaultChoiceId)?.label.toLowerCase()}.
        </p>
      )}
      {item.outcome && (
        <p className="text-xs leading-relaxed">
          {chosen && <span className="font-bold">You chose: {chosen.label}. </span>}
          <span className="text-[var(--muted)]">{item.outcome}</span>
        </p>
      )}

      {(item.link || item.playerId) && (
        <div className="flex flex-wrap gap-2">
          {item.link && <Button onClick={() => openTarget(item.link!.target)}>{item.link.label}</Button>}
          {item.playerId && (
            <Button onClick={() => setSelectedPlayerId(item.playerId!)}>View player</Button>
          )}
        </div>
      )}
    </div>
  );
}

/** One line in the inbox; tap for the detail. */
export function StoryRow({
  item,
  expanded,
  onToggle,
}: {
  item: NewsItem;
  expanded: boolean;
  onToggle: () => void;
}) {
  const waiting = needsAnswer(item);
  return (
    <li id={`story-${item.id}`}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
      >
        <NewsIllustration category={item.category} size={36} />
        <span className="min-w-0 flex-1">
          <span className={`block text-[13px] leading-snug ${item.read ? "font-medium text-[var(--muted)]" : "font-bold"}`}>
            {!item.read && (
              <span className="mr-1.5 inline-block h-2 w-2 -translate-y-px bg-[var(--accent)]" aria-label="Unread" />
            )}
            {item.headline}
          </span>
          <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
            {formatDate(item.date)}
            {waiting && <span className="font-bold text-[var(--warning)]"> · Waiting for your answer</span>}
          </span>
        </span>
        <span aria-hidden="true" className="shrink-0 font-mono text-sm text-[var(--muted)]">
          {expanded ? "–" : "+"}
        </span>
      </button>
      {expanded && (
        <div className="px-4 pb-4 sm:pl-16">
          <StoryBody item={item} />
        </div>
      )}
    </li>
  );
}
