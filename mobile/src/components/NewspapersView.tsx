import React, { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { generateNewspapers, type NewspaperEdition, type NewspaperTheme } from '@/engine';
import { formatDate } from '@shared-ui/readings';
import { EditorialArtImage, ManagerBust } from '@/components/ModularArt';
import { Button } from '@/components/Primitives';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

interface PaperPalette {
  paperBg: string;
  headerBg: string;
  headerText: string;
  accentBg: string;
  accentText: string;
  ink: string;
  muted: string;
  rule: string;
  cardBg: string;
  quoteBg: string;
  serif: boolean;
}

const PAPER_STYLES: Record<NewspaperTheme, PaperPalette> = {
  broadsheet: {
    paperBg: '#F6F1E4',
    headerBg: '#111827',
    headerText: '#F9FAFB',
    accentBg: '#B91C1C',
    accentText: '#FFFFFF',
    ink: '#111827',
    muted: '#4B5563',
    rule: '#CBD5E1',
    cardBg: '#ECE5D3',
    quoteBg: '#E2D8C0',
    serif: true,
  },
  tabloid: {
    paperBg: '#FFFFFF',
    headerBg: '#DC2626',
    headerText: '#FFFFFF',
    accentBg: '#FACC15',
    accentText: '#091326',
    ink: '#0F172A',
    muted: '#475569',
    rule: '#E2E8F0',
    cardBg: '#F1F5F9',
    quoteBg: '#FEF08A',
    serif: false,
  },
  continental: {
    paperBg: '#FCE7EC',
    headerBg: '#881337',
    headerText: '#FFF1F2',
    accentBg: '#1D4ED8',
    accentText: '#FFFFFF',
    ink: '#1F1221',
    muted: '#6B364A',
    rule: '#F3B8C8',
    cardBg: '#F9D6DF',
    quoteBg: '#F6C2D0',
    serif: true,
  },
  wire: {
    paperBg: '#0B162C',
    headerBg: '#0F254A',
    headerText: '#38BDF8',
    accentBg: '#FACC15',
    accentText: '#091326',
    ink: '#F8FAFC',
    muted: '#94A8C7',
    rule: '#21375E',
    cardBg: '#132445',
    quoteBg: '#18305C',
    serif: false,
  },
};

export function NewspapersView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const setToast = useGameStore((s) => s.setToast);
  const go = useGameStore((s) => s.go);

  const editions = useMemo(() => (career ? generateNewspapers(career) : []), [career]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [sharing, setSharing] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paperRef = useRef<any>(null);

  if (!career || editions.length === 0) return null;

  const edition: NewspaperEdition = editions[Math.min(selectedIdx, editions.length - 1)];
  const p = PAPER_STYLES[edition.theme];

  const handleSharePage = async () => {
    triggerFeedback('tap', hapticsEnabled);
    if (!paperRef.current) return;
    if (Platform.OS === 'web') {
      setToast(`${edition.paperName} front page ready — native image share runs on Android & iOS.`);
      return;
    }
    setSharing(true);
    try {
      const uri = await captureRef(paperRef, {
        format: 'png',
        quality: 0.95,
        result: 'tmpfile',
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: `${edition.paperName} — Issue #${edition.issueNumber}`,
        });
      } else {
        setToast('Image captured, but sharing is unavailable on this device.');
      }
    } catch {
      setToast('Could not capture newspaper page right now.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Paper selector tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {editions.map((ed, idx) => {
          const active = idx === selectedIdx;
          const swatch = PAPER_STYLES[ed.theme];
          return (
            <Pressable
              key={ed.id}
              onPress={() => {
                triggerFeedback('tap', hapticsEnabled);
                setSelectedIdx(idx);
              }}
              style={[
                styles.editionPill,
                {
                  backgroundColor: active ? theme.accent : theme.surface,
                  borderColor: active ? theme.accentLip : theme.border,
                  borderBottomWidth: active ? 4 : 2,
                },
              ]}
            >
              <View style={[styles.swatchDot, { backgroundColor: swatch.headerBg }]} />
              <Text
                style={[
                  styles.editionPillText,
                  { color: active ? theme.accentContrast : theme.foreground },
                ]}
                numberOfLines={1}
              >
                {ed.paperName.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Capturable Newspaper Front Page */}
      <View
        ref={paperRef}
        collapsable={false}
        style={[
          styles.paperSheet,
          { backgroundColor: p.paperBg, borderColor: p.rule },
        ]}
      >
        {/* Masthead */}
        <View style={[styles.masthead, { backgroundColor: p.headerBg }]}>
          <View style={styles.metaRow}>
            <Text style={[styles.metaText, { color: p.headerText }]}>
              ISSUE #{edition.issueNumber}
            </Text>
            <Text style={[styles.metaText, { color: p.headerText }]}>
              {formatDate(edition.date, true).toUpperCase()}
            </Text>
            <Text style={[styles.metaText, { color: p.headerText }]}>{edition.priceLabel}</Text>
          </View>
          <Text
            style={[
              styles.paperTitle,
              {
                color: p.headerText,
                fontStyle: p.serif ? 'italic' : 'normal',
              },
            ]}
          >
            {edition.paperName.toUpperCase()}
          </Text>
          <Text style={[styles.tagline, { color: p.headerText }]}>
            {edition.tagline.toUpperCase()}
          </Text>
        </View>

        {/* Lead story */}
        <View style={styles.leadBox}>
          <View style={[styles.kickerPill, { backgroundColor: p.accentBg }]}>
            <Text style={[styles.kickerText, { color: p.accentText }]}>
              {edition.lead.kicker.toUpperCase()}
            </Text>
          </View>
          <Text style={[styles.leadHeadline, { color: p.ink }]}>
            {edition.lead.headline.toUpperCase()}
          </Text>

          {/* Lead visual */}
          <View style={styles.artWrap}>
            {edition.lead.artKind === 'manager' ? (
              <View style={[styles.managerLeadCard, { backgroundColor: p.cardBg, borderColor: p.rule }]}>
                <ManagerBust
                  seedId={edition.lead.portraitSeedId ?? `mgr:${career.managerName}`}
                  accent={p.accentBg}
                  size={84}
                />
                <Text style={[styles.leadSummary, { color: p.ink, flex: 1 }]}>
                  {edition.lead.summary}
                </Text>
              </View>
            ) : (
              <>
                <EditorialArtImage
                  kind={
                    edition.lead.artKind === 'trophy'
                      ? 'trophy'
                      : edition.lead.artKind === 'transfer'
                        ? 'transfer'
                        : 'stadium'
                  }
                  height={152}
                  style={{ borderRadius: 10 }}
                />
                <Text style={[styles.leadSummary, { color: p.ink, marginTop: 10 }]}>
                  {edition.lead.summary}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Pull Quote */}
        <View style={[styles.quoteBox, { backgroundColor: p.quoteBg, borderLeftColor: p.accentBg }]}>
          <Text style={[styles.quoteText, { color: p.ink }]}>"{edition.quote.text}"</Text>
          <Text style={[styles.quoteSpeaker, { color: p.muted }]}>
            — {edition.quote.speaker.toUpperCase()}
          </Text>
        </View>

        {/* Sidebars */}
        <View style={[styles.sidebarsWrap, { borderTopColor: p.rule }]}>
          {edition.sidebars.map((sb, i) => (
            <View
              key={`${sb.kicker}_${i}`}
              style={[styles.sidebarCard, { backgroundColor: p.cardBg, borderColor: p.rule }]}
            >
              <Text style={[styles.sbKicker, { color: p.accentBg === '#FACC15' ? '#B45309' : p.accentBg }]}>
                {sb.kicker.toUpperCase()}
              </Text>
              <Text style={[styles.sbHeadline, { color: p.ink }]}>
                {sb.headline.toUpperCase()}
              </Text>
              <Text style={[styles.sbSummary, { color: p.muted }]}>{sb.summary}</Text>
            </View>
          ))}
        </View>

        {/* Transfer Ticker Strip */}
        <View style={[styles.stripWrap, { backgroundColor: p.headerBg }]}>
          <Text style={[styles.stripHeading, { color: p.headerText }]}>TRANSFER WIRE</Text>
          <View style={{ gap: 6 }}>
            {edition.transferStrip.map((item, idx) => {
              const badgeColor =
                item.tag === 'DONE'
                  ? '#16A34A'
                  : item.tag === 'LOAN'
                    ? '#2563EB'
                    : '#D97706';
              return (
                <View key={`${item.label}_${idx}`} style={styles.stripRow}>
                  <View style={[styles.stripTag, { backgroundColor: badgeColor }]}>
                    <Text style={styles.stripTagText}>{item.tag}</Text>
                  </View>
                  <Text style={[styles.stripLabel, { color: p.headerText }]} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={styles.stripFee}>{item.feeText}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* Action buttons */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button
          kind="secondary"
          label={sharing ? 'Capturing…' : 'Share Front Page'}
          disabled={sharing}
          onPress={() => void handleSharePage()}
          style={{ flex: 1 }}
          icon={<Ionicons name="share-social" size={16} color="#FFFFFF" />}
        />
        <Button
          kind="primary"
          label="Market"
          onPress={() => go('transfers', 'market')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  editionPillText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  paperSheet: {
    borderRadius: 16,
    borderWidth: 2,
    overflow: 'hidden',
  },
  masthead: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    alignItems: 'center',
    gap: 4,
  },
  metaRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    opacity: 0.85,
  },
  metaText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  paperTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 2,
  },
  tagline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    opacity: 0.85,
  },
  leadBox: {
    padding: 16,
    gap: 10,
  },
  kickerPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  kickerText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  leadHeadline: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  artWrap: {
    marginTop: 2,
  },
  managerLeadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  leadSummary: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
  },
  quoteBox: {
    marginHorizontal: 16,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderLeftWidth: 4,
    borderRadius: 8,
    gap: 4,
  },
  quoteText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  quoteSpeaker: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sidebarsWrap: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  sidebarCard: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  sbKicker: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  sbHeadline: {
    fontSize: 14,
    fontWeight: '900',
    lineHeight: 18,
  },
  sbSummary: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  stripWrap: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  stripHeading: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stripTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stripTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  stripLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  stripFee: {
    color: '#FACC15',
    fontSize: 12,
    fontWeight: '900',
  },
});
