import React, { useMemo } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLatestBreakingNews } from '@/engine';
import { formatDate } from '@shared-ui/readings';
import { EditorialArtImage, ManagerBust, PlayerBust, StadiumBackdropImage } from '@/components/ModularArt';
import { Button } from '@/components/Primitives';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore } from '@/store/gameStore';

/**
 * Signature full-screen Breaking News takeover card shown for club appointments,
 * big wins, marquee transfers, trophies, and manager sackings.
 */
export function BreakingNewsModal() {
  const insets = useSafeAreaInsets();
  const career = useGameStore((s) => s.career);
  const dismissedIds = useGameStore((s) => s.dismissedBreakingNewsIds);
  const dismissBreakingNews = useGameStore((s) => s.dismissBreakingNews);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);

  const card = useMemo(() => {
    if (!career || career.liveMatch) return null;
    const latest = getLatestBreakingNews(career);
    if (!latest || dismissedIds.includes(latest.id)) return null;
    return latest;
  }, [career, dismissedIds]);

  if (!card) return null;

  const handleContinue = () => {
    triggerFeedback('tap', hapticsEnabled);
    dismissBreakingNews(card.id);
  };

  return (
    <Modal visible animationType="fade" transparent statusBarTranslucent onRequestClose={handleContinue}>
      <View style={styles.overlay}>
        <StadiumBackdropImage variant="tunnel" opacity={0.55} />

        <View
          style={[
            styles.content,
            {
              paddingTop: Math.max(insets.top, 20) + 12,
              paddingBottom: Math.max(insets.bottom, 20) + 12,
            },
          ]}
        >
          {/* Top red Breaking News broadcast ribbon */}
          <View style={styles.topRibbon}>
            <View style={styles.liveDot} />
            <Text style={styles.bannerText} numberOfLines={1}>
              {card.banner.toUpperCase()}
            </Text>
          </View>

          {/* Center hero card */}
          <View style={[styles.card, { borderColor: card.clubSecondary }]}>
            <View style={[styles.clubStripe, { backgroundColor: card.clubPrimary }]}>
              <Text style={styles.clubStripeText} numberOfLines={1}>
                {card.clubName.toUpperCase()}
              </Text>
              <Text style={styles.dateBadge}>{formatDate(card.date, true).toUpperCase()}</Text>
            </View>

            <View style={styles.portraitStage}>
              {card.portraitKind === 'trophy' ? (
                <EditorialArtImage
                  kind="trophy"
                  height={164}
                  style={{ borderRadius: 14, borderWidth: 2, borderColor: '#FACC15' }}
                />
              ) : card.portraitKind === 'player' ? (
                <View style={styles.bustFrame}>
                  <PlayerBust
                    playerId={card.portraitSeedId}
                    primary={card.clubPrimary}
                    secondary={card.clubSecondary}
                    size={136}
                  />
                </View>
              ) : (
                <View style={styles.bustFrame}>
                  <ManagerBust
                    seedId={card.portraitSeedId}
                    accent={card.clubSecondary || '#FACC15'}
                    size={136}
                  />
                </View>
              )}
            </View>

            {/* Crimson breaking bar */}
            <View style={styles.breakingStrip}>
              <Text style={styles.breakingStripText}>TOUCHLINE EXCLUSIVE</Text>
            </View>

            <View style={styles.copyBox}>
              <Text style={styles.headline}>{card.headline.toUpperCase()}</Text>
              <Text style={styles.subhead}>{card.subhead}</Text>
            </View>
          </View>

          {/* Bottom chunky yellow CTA */}
          <View style={styles.footer}>
            <Button kind="primary" fullWidth label="Continue" onPress={handleContinue} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#050B18',
  },
  content: {
    flex: 1,
    paddingHorizontal: 18,
    justifyContent: 'space-between',
    gap: 16,
  },
  topRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DC2626',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderBottomWidth: 4,
    borderBottomColor: '#991B1B',
  },
  liveDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FEF08A',
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  card: {
    backgroundColor: 'rgba(11, 22, 44, 0.94)',
    borderRadius: 18,
    borderWidth: 2,
    borderBottomWidth: 5,
    overflow: 'hidden',
  },
  clubStripe: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  clubStripeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
    flex: 1,
  },
  dateBadge: {
    color: '#FACC15',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  portraitStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 18,
    backgroundColor: '#071021',
  },
  bustFrame: {
    padding: 6,
    borderRadius: 28,
    backgroundColor: '#162849',
    borderWidth: 2,
    borderColor: '#345388',
  },
  breakingStrip: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
  },
  breakingStripText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  copyBox: {
    padding: 18,
    gap: 10,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  subhead: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  footer: {
    paddingTop: 4,
  },
});
