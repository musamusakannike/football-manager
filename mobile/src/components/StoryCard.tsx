import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { diffDays, needsAnswer, type NewsItem } from '@/engine';
import { formatDate } from '@shared-ui/readings';
import { Button, Panel } from '@/components/Primitives';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore, type TutorialSteps } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type GuideKey = Exclude<keyof TutorialSteps, 'coach'>;

export const GUIDE_STEPS: ReadonlyArray<{
  key: GuideKey;
  short: string;
  title: string;
  why: string;
}> = [
  {
    key: 'pickTeam',
    short: 'Pick team',
    title: 'First, pick your starting XI',
    why: 'Your starting eleven walks out in the pre-match Line-up Reveal. Let your assistant pick the strongest XI or open Squad → Tactics.',
  },
  {
    key: 'setTactic',
    short: 'Tactics',
    title: 'Set your tactical blueprint',
    why: 'Pick a starting mentality now, then explore Squad → Tactics for 5 live-arrow play selectors, Formation Creator, and Tactical Effectiveness.',
  },
  {
    key: 'decide',
    short: 'Board',
    title: 'The board wants your vision',
    why: 'Answer the welcome briefing below. Watch Hub → Press for 4 fictional newspapers reacting to your decisions.',
  },
  {
    key: 'playMatch',
    short: 'Matchday',
    title: 'Ready for kick-off!',
    why: 'Press the yellow Continue button to reach matchday. You will see the Line-up Reveal before coaching live from the touchline.',
  },
];

export function useGuideStep(): number | 'done' | null {
  const dismissed = useGameStore((s) => s.tutorialDismissed);
  const steps = useGameStore((s) => s.tutorialSteps);
  if (dismissed) return null;
  const index = GUIDE_STEPS.findIndex((g) => !steps[g.key]);
  return index === -1 ? 'done' : index;
}

export function ChoiceCard({
  label,
  effect,
  onPress,
}: {
  label: string;
  effect: string;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  return (
    <Pressable
      onPress={() => {
        triggerFeedback('tap', hapticsEnabled);
        onPress();
      }}
      style={({ pressed }) => [
        styles.choiceCard,
        {
          backgroundColor: theme.surface2,
          borderWidth: 1.5,
          borderColor: theme.borderStrong,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.choiceTitle, { color: theme.foreground }]}>{label.toUpperCase()}</Text>
        <Text style={[styles.choiceSub, { color: theme.muted }]}>{effect}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.accent} />
    </Pressable>
  );
}

export function GuideCard({ step }: { step: 0 | 1 | 2 }) {
  const theme = useAppTheme();
  const managerName = useGameStore((s) => s.career?.managerName ?? '');
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const completeTutorialStep = useGameStore((s) => s.completeTutorialStep);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const setMentality = useGameStore((s) => s.setMentality);
  const answerStory = useGameStore((s) => s.answerStory);
  const openTarget = useGameStore((s) => s.openTarget);
  const question = useGameStore((s) =>
    s.career?.news.find((n) => n.kind === 'welcome' && needsAnswer(n))
  );
  const { key, title, why } = GUIDE_STEPS[step];

  return (
    <Panel style={{ padding: 18 }}>
      <View style={styles.progressRow}>
        {GUIDE_STEPS.map((g, i) => (
          <View
            key={g.key}
            style={[
              styles.progressBar,
              { backgroundColor: i <= step ? theme.accent : theme.surfaceHover },
            ]}
          />
        ))}
      </View>

      {step === 0 && managerName ? (
        <Text style={[styles.welcomeLabel, { color: theme.accent, fontWeight: '900' }]}>
          WELCOME, {managerName.toUpperCase()}.
        </Text>
      ) : null}

      <Text style={[styles.guideTitle, { color: theme.foreground }]}>{title.toUpperCase()}</Text>
      <Text style={[styles.guideWhy, { color: theme.muted }]}>
        {key === 'decide' && !question
          ? 'You have already answered. Nothing more to do here.'
          : why}
      </Text>

      <View style={{ gap: 8, marginTop: 18 }}>
        {key === 'pickTeam' && (
          <>
            <Button kind="primary" label="Pick the best team for me" onPress={pickBestXI} fullWidth />
            <Button
              label="I will choose them myself"
              onPress={() => openTarget('tactics')}
              fullWidth
            />
          </>
        )}
        {key === 'setTactic' && (
          <>
            <ChoiceCard
              label="Careful"
              effect="Harder to beat, but fewer chances to score."
              onPress={() => setMentality('defensive')}
            />
            <ChoiceCard
              label="Balanced"
              effect="A bit of both. The safe way to start."
              onPress={() => setMentality('balanced')}
            />
            <ChoiceCard
              label="Go for it"
              effect="More chances to score, more space behind you."
              onPress={() => setMentality('attacking')}
            />
          </>
        )}
        {key === 'decide' &&
          (question ? (
            question.choices!.map((c) => (
              <ChoiceCard
                key={c.id}
                label={c.label}
                effect={c.effect}
                onPress={() => answerStory(question.id, c.id)}
              />
            ))
          ) : (
            <Button
              kind="primary"
              label="Continue"
              onPress={() => completeTutorialStep('decide')}
              fullWidth
            />
          ))}
      </View>

      <Pressable onPress={skipTutorial} style={{ marginTop: 14, alignSelf: 'flex-start', paddingVertical: 6 }}>
        <Text style={{ fontSize: 13, color: theme.muted }}>Skip the first-week guide</Text>
      </Pressable>
    </Panel>
  );
}

export function StoryBody({ item, showText = true }: { item: NewsItem; showText?: boolean }) {
  const theme = useAppTheme();
  const answerStory = useGameStore((s) => s.answerStory);
  const openTarget = useGameStore((s) => s.openTarget);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const today = useGameStore((s) => s.career?.currentDate);

  const open = needsAnswer(item);
  const daysLeft = open && item.expiresDate && today ? diffDays(today, item.expiresDate) : null;
  const chosen = item.choices?.find((c) => c.id === item.chosenId);

  return (
    <View style={{ gap: 10 }}>
      {showText ? (
        <Text style={[styles.bodyText, { color: theme.foreground }]}>{item.body}</Text>
      ) : null}
      {item.effect ? (
        <Text style={[styles.bodyText, { color: theme.muted }]}>{item.effect}</Text>
      ) : null}

      {open && item.choices ? (
        <View style={{ gap: 8 }}>
          {item.choices.map((c) => (
            <ChoiceCard
              key={c.id}
              label={c.label}
              effect={c.effect}
              onPress={() => answerStory(item.id, c.id)}
            />
          ))}
        </View>
      ) : null}

      {daysLeft !== null && daysLeft <= 7 ? (
        <Text style={{ fontSize: 12, color: theme.muted }}>
          {daysLeft <= 1 ? 'Last day to answer.' : `${daysLeft} days to answer.`} If you say nothing:{' '}
          {item.choices?.find((c) => c.id === item.defaultChoiceId)?.label.toLowerCase()}.
        </Text>
      ) : null}

      {item.outcome ? (
        <Text style={{ fontSize: 13, lineHeight: 19, color: theme.muted }}>
          {chosen ? (
            <Text style={{ fontWeight: '700', color: theme.foreground }}>
              You chose: {chosen.label}.{' '}
            </Text>
          ) : null}
          {item.outcome}
        </Text>
      ) : null}

      {item.link || item.playerId ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
          {item.link ? (
            <Button label={item.link.label} onPress={() => openTarget(item.link!.target)} />
          ) : null}
          {item.playerId ? (
            <Button label="View player" onPress={() => setSelectedPlayerId(item.playerId!)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function StoryRow({
  item,
  expanded,
  onToggle,
}: {
  item: NewsItem;
  expanded: boolean;
  onToggle: () => void;
}) {
  const theme = useAppTheme();
  const waiting = needsAnswer(item);

  return (
    <View style={[styles.rowBorder, { borderBottomColor: theme.border }]}>
      <Pressable onPress={onToggle} style={styles.storyRowBtn}>
        <View
          style={[
            styles.unreadDot,
            { backgroundColor: item.read ? 'transparent' : theme.foreground },
          ]}
        />
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.headline,
              { color: theme.foreground, fontWeight: item.read ? '500' : '700' },
            ]}
          >
            {item.headline}
          </Text>
          <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
            {formatDate(item.date)}
          </Text>
        </View>
        {waiting ? (
          <View style={[styles.answerBadge, { backgroundColor: theme.danger }]}>
            <Text style={[styles.answerBadgeText, { color: theme.onStatus }]}>Answer</Text>
          </View>
        ) : null}
        <Ionicons
          name={expanded ? 'chevron-down' : 'chevron-forward'}
          size={16}
          color={theme.muted}
        />
      </Pressable>

      {expanded ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, paddingLeft: 32 }}>
          <StoryBody item={item} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  progressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  progressBar: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
  welcomeLabel: {
    marginTop: 18,
    fontSize: 14,
  },
  guideTitle: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  guideWhy: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 22,
  },
  choiceCard: {
    minHeight: 68,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  choiceTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  choiceSub: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 21,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  storyRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 58,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  headline: {
    fontSize: 14,
    lineHeight: 19,
  },
  answerBadge: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  answerBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
