import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Primitives';
import { ClubCrest, TrophyGraphic } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export function CelebrationOverlay() {
  const theme = useAppTheme();
  const celebration = useGameStore((s) => s.career?.pulse.celebration ?? null);
  const club = useGameStore((s) =>
    s.career?.database.clubs.find((c) => c.id === s.career?.userClubId)
  );
  const dismiss = useGameStore((s) => s.dismissCelebration);

  if (!celebration || !club) return null;
  const isTrophy = celebration.kind === 'trophy' || celebration.kind === 'title';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <Pressable style={styles.backdrop} onPress={dismiss}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[styles.card, { backgroundColor: theme.club }]}
        >
          <View style={styles.iconsRow}>
            <ClubCrest
              clubId={club.id}
              shortName={club.shortName}
              primary={club.colors.primary}
              secondary={club.colors.secondary}
              reputation={club.reputation}
              size={isTrophy ? 60 : 76}
            />
            {isTrophy ? (
              <TrophyGraphic
                kind={celebration.kind === 'title' ? 'league' : 'domestic_cup'}
                size={84}
              />
            ) : null}
          </View>
          <Text style={[styles.title, { color: theme.clubInk }]}>{celebration.title}</Text>
          <Text style={[styles.detail, { color: theme.clubInk }]}>{celebration.detail}</Text>
          <Button
            kind="club"
            label="Carry on"
            onPress={dismiss}
            fullWidth
            style={{ marginTop: 18 }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  iconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  title: {
    marginTop: 16,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  detail: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    opacity: 0.92,
  },
});
