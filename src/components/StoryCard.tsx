"use client";

import { diffDays, needsAnswer, type NewsItem } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { ChoiceCard } from "./Guide";
import { TermHint } from "./TermHint";
import { Button } from "./ui/Buttons";
import { ChevronIcon } from "./ui/Icons";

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
      {showText && <p className="max-w-prose text-sm leading-relaxed">{item.body}</p>}
      {item.effect && (
        <p className="max-w-prose text-sm leading-relaxed text-[var(--muted)]">
          {item.effect}
        </p>
      )}

      {open && (
        <div className="grid gap-2 sm:grid-cols-2">
          {item.choices!.map((c) => (
            <ChoiceCard key={c.id} label={c.label} effect={c.effect} onClick={() => answerStory(item.id, c.id)} />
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
          {chosen && <span className="font-semibold">You chose: {chosen.label}. </span>}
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
        className="flex min-h-[56px] w-full items-center gap-3 !rounded-none px-4 py-3 text-left -outline-offset-2 hover:bg-[var(--surface-2)]"
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${item.read ? "" : "bg-[var(--foreground)]"}`}
          role="img"
          aria-label={item.read ? "Read" : "Unread"}
        />
        <span className={`min-w-0 flex-1 text-sm leading-snug ${item.read ? "" : "font-semibold"}`}>{item.headline}</span>
        {waiting && (
          <span className="shrink-0 rounded-md bg-[var(--danger)] px-2 py-0.5 text-[12px] font-semibold text-[var(--on-status)]">
            Answer
          </span>
        )}
        <span className="hidden shrink-0 text-xs text-[var(--muted)] sm:block">{formatDate(item.date)}</span>
        <ChevronIcon size={16} className={`text-[var(--muted)] transition-transform ${expanded ? "rotate-90" : ""}`} />
      </button>
      {expanded && (
        <div className="px-4 pb-5 pl-9">
          <StoryBody item={item} />
        </div>
      )}
    </li>
  );
}
