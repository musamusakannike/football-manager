import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { needsAnswer, type NewsItem } from '@/engine';
import { Button, Panel, PickerButton } from '@/components/Primitives';
import { StoryRow } from '@/components/StoryCard';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

const PAGE = 10;

const FILTERS: ReadonlyArray<{ id: 'all' | 'answer' | NewsItem['category']; label: string }> = [
  { id: 'all', label: 'All messages' },
  { id: 'answer', label: 'Waiting for an answer' },
  { id: 'match', label: 'Matches' },
  { id: 'transfer', label: 'Transfers' },
  { id: 'board', label: 'Board' },
  { id: 'finance', label: 'Money' },
  { id: 'youth', label: 'Youth' },
];

export function InboxView() {
  const theme = useAppTheme();
  const news = useGameStore((s) => s.career?.news);
  const readStory = useGameStore((s) => s.readStory);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [count, setCount] = useState(PAGE);

  if (!news) return null;

  const items = news.filter(
    (n) => filter === 'all' || (filter === 'answer' ? needsAnswer(n) : n.category === filter)
  );

  return (
    <View style={{ gap: 12 }}>
      <PickerButton
        label="Filter messages"
        value={filter}
        options={FILTERS}
        onChange={(v) => {
          setFilter(v);
          setCount(PAGE);
        }}
      />

      <Panel>
        {items.length === 0 ? (
          <Text style={{ padding: 18, fontSize: 14, color: theme.muted }}>
            {filter === 'all'
              ? 'No messages yet. They arrive as the season moves.'
              : 'Nothing here at the moment.'}
          </Text>
        ) : (
          items.slice(0, count).map((item) => (
            <StoryRow
              key={item.id}
              item={item}
              expanded={openId === item.id}
              onToggle={() => {
                setOpenId((cur) => (cur === item.id ? null : item.id));
                readStory(item.id);
              }}
            />
          ))
        )}
      </Panel>

      {items.length > count ? (
        <Button label="Show older messages" onPress={() => setCount((n) => n + 12)} />
      ) : null}
    </View>
  );
}
