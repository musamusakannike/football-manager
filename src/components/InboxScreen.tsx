"use client";

import { useState } from "react";
import { needsAnswer, type NewsItem } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { StoryRow } from "./StoryCard";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

const PAGE = 8;

const FILTERS: ReadonlyArray<{ id: "all" | "answer" | NewsItem["category"]; label: string }> = [
  { id: "all", label: "All messages" },
  { id: "answer", label: "Waiting for an answer" },
  { id: "match", label: "Matches" },
  { id: "transfer", label: "Transfers" },
  { id: "board", label: "Board" },
  { id: "finance", label: "Money" },
  { id: "youth", label: "Youth" },
];

export function InboxScreen() {
  const news = useGameStore((s) => s.career?.news);
  const readStory = useGameStore((s) => s.readStory);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [count, setCount] = useState(PAGE);
  if (!news) return null;

  const items = news.filter((n) => filter === "all" || (filter === "answer" ? needsAnswer(n) : n.category === filter));

  return (
    <div className="space-y-3">
      <select
        aria-label="Which messages to show"
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value as typeof filter);
          setCount(PAGE);
        }}
        className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-bold"
      >
        {FILTERS.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
      </select>
      <Panel className="overflow-hidden">
        {items.length === 0 ? (
          <p className="p-5 text-sm text-[var(--muted)]">
            {filter === "all" ? "No messages yet. They arrive as the season moves." : "Nothing here at the moment."}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {items.slice(0, count).map((item) => (
              <StoryRow
                key={item.id}
                item={item}
                expanded={openId === item.id}
                onToggle={() => {
                  setOpenId((cur) => (cur === item.id ? null : item.id));
                  readStory(item.id);
                }}
              />
            ))}
          </ul>
        )}
      </Panel>
      {items.length > count && <Button onClick={() => setCount((n) => n + 12)}>Show older messages</Button>}
    </div>
  );
}
