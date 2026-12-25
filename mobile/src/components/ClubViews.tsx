import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getClubWeeklyWageTotal,
  getFacilityUpgradeCost,
  ordinal,
  type FacilityKey,
  type StaffMember,
} from '@/engine';
import { formatDate, formatMoney, readBoard } from '@shared-ui/readings';
import { Button, HairlineMeter, More, Panel, SectionBar } from '@/components/Primitives';
import { TrophyGraphic } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { toneColor, useAppTheme } from '@/theme/tokens';

export function FinancesView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  if (!career) return null;

  const ops = career.clubOps;
  const players = getClubWeeklyWageTotal(career, career.userClubId);
  const staff = ops.staff.reduce((sum, s) => sum + s.weeklyWageEur, 0);
  const sponsors = ops.sponsors.reduce((sum, s) => sum + s.weeklyValueEur, 0);
  const net = sponsors - players - staff;
  const sign = (n: number) => `${n >= 0 ? '+' : ''}${formatMoney(n)}`;

  return (
    <View style={{ gap: 14 }}>
      <Panel style={{ padding: 18 }}>
        <Text style={{ fontSize: 13, color: theme.muted }}>In the bank</Text>
        <Text
          style={[
            styles.bigMoney,
            { color: ops.cashBalanceEur < 0 ? theme.danger : theme.foreground },
          ]}
        >
          {formatMoney(ops.cashBalanceEur)}
        </Text>

        <View style={{ marginTop: 18 }}>
          {[
            ['Sponsors', sponsors],
            ['Player wages', -players],
            ['Staff wages', -staff],
          ].map(([label, val]) => (
            <View key={String(label)} style={[styles.ledgerRow, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 14, color: theme.foreground }}>{label}</Text>
              <Text style={{ fontSize: 14, fontWeight: '600', color: theme.foreground }}>
                {sign(Number(val))}
              </Text>
            </View>
          ))}
          <View style={styles.ledgerRow}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
              Weekly net (before tickets)
            </Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: '800',
                color: net < 0 ? theme.danger : theme.good,
              }}
            >
              {sign(net)}
            </Text>
          </View>
        </View>
      </Panel>

      <Panel style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        <More
          label="Recent payments"
          note={ops.ledger.length === 0 ? 'none yet' : `${ops.ledger.length} entries`}
        >
          {ops.ledger.slice(0, 15).map((tx) => (
            <View key={tx.id} style={[styles.ledgerRow, { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 13, color: theme.foreground }}>{tx.description}</Text>
                <Text style={{ fontSize: 11, color: theme.muted, marginTop: 2 }}>
                  {formatDate(tx.date)}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: tx.type === 'income' ? theme.good : theme.foreground,
                }}
              >
                {tx.type === 'income' ? '+' : '-'}
                {formatMoney(tx.amountEur)}
              </Text>
            </View>
          ))}
        </More>
      </Panel>
    </View>
  );
}

export function SponsorsView() {
  const theme = useAppTheme();
  const ops = useGameStore((s) => s.career?.clubOps);
  const signSponsorAction = useGameStore((s) => s.signSponsorAction);
  if (!ops) return null;
  const full = ops.sponsors.length >= 3;

  return (
    <View style={{ gap: 14 }}>
      <Panel>
        <SectionBar title="Signed" subtitle={`${ops.sponsors.length} of 3 places filled`} />
        {ops.sponsors.map((sp) => (
          <View key={sp.id} style={[styles.listRow, { borderTopColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>{sp.name}</Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                Until {sp.expiresSeason}
              </Text>
            </View>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
              {formatMoney(sp.annualValueEur)}/yr
            </Text>
          </View>
        ))}
      </Panel>

      <Panel>
        <SectionBar
          title="Offers"
          subtitle={
            ops.availableSponsorOffers.length === 0
              ? 'No new offers right now.'
              : full
                ? 'All three places are taken. Wait for a deal to end.'
                : undefined
          }
        />
        {ops.availableSponsorOffers.map((sp) => (
          <View key={sp.id} style={[styles.listRow, { borderTopColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>{sp.name}</Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                {formatMoney(sp.annualValueEur)}/yr until {sp.expiresSeason}
              </Text>
            </View>
            <Button
              disabled={full}
              label="Sign"
              onPress={() => signSponsorAction(sp.id)}
              style={{ minHeight: 36, paddingVertical: 6 }}
            />
          </View>
        ))}
      </Panel>
    </View>
  );
}

const FACILITIES: ReadonlyArray<{ key: FacilityKey; title: string; effect: string }> = [
  { key: 'training', title: 'Training ground', effect: 'Helps players under 28 improve faster.' },
  { key: 'academy', title: 'Youth academy', effect: 'Brings better young players each summer.' },
  { key: 'stadium', title: 'Stadium', effect: 'Each level adds 3,500 seats for more matchday income.' },
];

export function FacilitiesView() {
  const theme = useAppTheme();
  const ops = useGameStore((s) => s.career?.clubOps);
  const upgradeFacilityAction = useGameStore((s) => s.upgradeFacilityAction);
  if (!ops) return null;

  const confirmUpgrade = (f: (typeof FACILITIES)[number], level: number, cost: number) => {
    Alert.alert(
      'Start building?',
      `Upgrading the ${f.title.toLowerCase()} to level ${level + 1} costs ${formatMoney(cost)}. The money leaves the bank today.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start building', onPress: () => upgradeFacilityAction(f.key) },
      ]
    );
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontSize: 14, color: theme.foreground, paddingHorizontal: 2 }}>
        Bank balance: <Text style={{ fontWeight: '800' }}>{formatMoney(ops.cashBalanceEur)}</Text>
      </Text>
      <Panel>
        {FACILITIES.map((f, idx) => {
          const level = ops.facilities[f.key];
          const cost = getFacilityUpgradeCost(f.key, level);
          const maxed = level >= 5;
          const short = !maxed && ops.cashBalanceEur < cost;
          return (
            <View
              key={f.key}
              style={[
                { padding: 16, gap: 10 },
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.foreground }}>
                {f.title}
              </Text>
              <Text style={{ fontSize: 13, color: theme.muted }}>
                {maxed ? 'As good as it gets.' : f.effect}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <HairlineMeter value={level} max={5} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                  Level {level} of 5
                </Text>
              </View>
              {!maxed ? (
                <Button
                  disabled={short}
                  kind={short ? 'secondary' : 'primary'}
                  label={short ? `Need ${formatMoney(cost)}` : `Upgrade for ${formatMoney(cost)}`}
                  onPress={() => confirmUpgrade(f, level, cost)}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                />
              ) : null}
            </View>
          );
        })}
      </Panel>
    </View>
  );
}

const JOBS: ReadonlyArray<{ role: StaffMember['role']; title: string; effect: string }> = [
  { role: 'assistant', title: 'Assistant manager', effect: 'Players outside the team stay sharper.' },
  { role: 'coach', title: 'First-team coach', effect: 'Players improve faster in training.' },
  { role: 'scout', title: 'Chief scout', effect: 'Scout reports are more precise.' },
  { role: 'physio', title: 'Head physio', effect: 'Tired legs recover faster.' },
  { role: 'youth_coach', title: 'Youth coach', effect: 'Better young players every summer.' },
];

export function StaffView() {
  const theme = useAppTheme();
  const ops = useGameStore((s) => s.career?.clubOps);
  const hireStaffAction = useGameStore((s) => s.hireStaffAction);
  const fireStaffAction = useGameStore((s) => s.fireStaffAction);
  const [openRole, setOpenRole] = useState<StaffMember['role'] | null>(null);
  if (!ops) return null;

  const job = JOBS.find((j) => j.role === openRole);
  const current = ops.staff.find((s) => s.role === openRole);
  const candidates = ops.staffMarket
    .filter((s) => s.role === openRole)
    .sort((a, b) => b.rating - a.rating);

  const confirmFire = (st: StaffMember) => {
    Alert.alert(
      `Let ${st.name} go?`,
      'They leave today, and you lose their help until you hire a replacement.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Let them go',
          style: 'destructive',
          onPress: () => {
            fireStaffAction(st.id);
            setOpenRole(null);
          },
        },
      ]
    );
  };

  return (
    <>
      <Panel>
        {JOBS.map((j, idx) => {
          const person = ops.staff.find((s) => s.role === j.role);
          const available = ops.staffMarket.filter((s) => s.role === j.role).length;
          return (
            <View
              key={j.role}
              style={[
                styles.listRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, color: theme.muted }}>{j.title}</Text>
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '700',
                    color: person ? theme.foreground : theme.danger,
                    marginTop: 2,
                  }}
                >
                  {person ? person.name : 'Nobody hired'}
                </Text>
                <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                  {person
                    ? `Rated ${person.rating} · ${formatMoney(person.weeklyWageEur)}/w`
                    : j.effect}
                </Text>
              </View>
              {person || available > 0 ? (
                <Button
                  label={person ? 'Change' : 'Hire'}
                  onPress={() => setOpenRole(j.role)}
                  style={{ minHeight: 36, paddingVertical: 6 }}
                />
              ) : null}
            </View>
          );
        })}
      </Panel>

      <Modal
        visible={Boolean(job)}
        transparent
        animationType="slide"
        onRequestClose={() => setOpenRole(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpenRole(null)} />
          <View style={[styles.modalSheet, { backgroundColor: theme.surface }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: theme.foreground }}>
                {job?.title}
              </Text>
              <Pressable onPress={() => setOpenRole(null)} hitSlop={10}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
              <Text style={{ fontSize: 13, color: theme.muted }}>
                {job?.effect} A higher rating does the job better.
              </Text>
              {candidates.length === 0 ? (
                <Text style={{ fontSize: 14, color: theme.muted }}>
                  Nobody is available for this job right now.
                </Text>
              ) : (
                candidates.map((st) => (
                  <View
                    key={st.id}
                    style={[styles.listRow, { paddingHorizontal: 0, borderTopColor: theme.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                        {st.name}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                        Rated {st.rating} · {formatMoney(st.weeklyWageEur)}/w
                      </Text>
                    </View>
                    <Button
                      kind="primary"
                      label="Hire"
                      onPress={() => {
                        hireStaffAction(st.id);
                        setOpenRole(null);
                      }}
                      style={{ minHeight: 36, paddingVertical: 6 }}
                    />
                  </View>
                ))
              )}
              {current ? (
                <Button
                  kind="danger"
                  label={`Let ${current.name} go`}
                  onPress={() => confirmFire(current)}
                  fullWidth
                />
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

export function BoardView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const acceptJobOfferAction = useGameStore((s) => s.acceptJobOfferAction);
  if (!career) return null;

  const board = career.competitions.board;
  const review = career.pulse.boardReview;
  const mood = readBoard(board.confidence);
  const needed = review ? Math.max(0, review.pointsNeeded - review.points) : 0;
  const profile = career.managerProfile;
  const records = career.clubRecords;
  const sackedOffers = career.sacked ? (career.sackedJobOffers ?? []) : [];

  const confirmJob = (offerId: string, clubName: string) => {
    Alert.alert(
      `Take the job at ${clubName}?`,
      'You leave your current club today and take charge of the new one.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Take the job', onPress: () => acceptJobOfferAction(offerId) },
      ]
    );
  };

  return (
    <View style={{ gap: 14 }}>
      {career.sacked ? (
        <Panel style={{ padding: 16, gap: 10, borderWidth: 2, borderColor: theme.danger }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.danger, textTransform: 'uppercase' }}>
            Board Decision
          </Text>
          <Text style={{ fontSize: 20, fontWeight: '900', color: theme.foreground }}>
            You have been sacked
          </Text>
          <Text style={{ fontSize: 13, color: theme.muted }}>
            Your managerial career continues. Pick your next club below to rebuild your reputation.
          </Text>
          {sackedOffers.map((offer) => (
            <View key={offer.id} style={[styles.listRow, { borderTopColor: theme.border, paddingHorizontal: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                  {offer.clubName}
                </Text>
                <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                  {offer.leagueName} · Rep {offer.reputation} · {formatMoney(offer.transferBudgetEur)}
                </Text>
              </View>
              <Button
                kind="primary"
                label="Take job"
                onPress={() => acceptJobOfferAction(offer.id)}
                style={{ minHeight: 36, paddingVertical: 6 }}
              />
            </View>
          ))}
        </Panel>
      ) : null}

      <Panel style={{ padding: 18, gap: 10 }}>
        <Text style={{ fontSize: 13, color: theme.muted }}>The board is</Text>
        <Text style={[styles.bigMoney, { color: toneColor(mood.tone, theme) }]}>
          {mood.label.toLowerCase()}
        </Text>
        <HairlineMeter value={board.confidence} tone="auto" />
        <Text style={{ fontSize: 12, color: theme.muted }}>
          Confidence {board.confidence} of 100
        </Text>
        <Text style={{ fontSize: 14, color: theme.foreground, marginTop: 4 }}>
          Goal this season: <Text style={{ fontWeight: '800' }}>{board.expectationLabel.toLowerCase()}</Text>.
        </Text>
        {review ? (
          <View style={{ backgroundColor: theme.surface2, borderRadius: 10, padding: 12 }}>
            <Text style={{ fontSize: 13, lineHeight: 19, color: theme.foreground }}>
              <Text style={{ fontWeight: '800', color: theme.danger }}>They want points soon. </Text>
              Win {needed} more from the next {review.matchesLeft} league{' '}
              {review.matchesLeft === 1 ? 'match' : 'matches'}, or you risk the sack.
            </Text>
          </View>
        ) : null}
      </Panel>

      {profile ? (
        <Panel style={{ padding: 16, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 11, color: theme.muted, textTransform: 'uppercase' }}>
                Manager Profile
              </Text>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.foreground }}>
                {career.managerName}
              </Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: theme.surface2 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>
                Rep {profile.reputation}/99
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[
              { k: 'Matches', v: String(profile.matchesManaged) },
              { k: 'W-D-L', v: `${profile.wins}-${profile.draws}-${profile.losses}` },
              {
                k: 'Win %',
                v: profile.matchesManaged > 0 ? `${Math.round((profile.wins / profile.matchesManaged) * 100)}%` : '—',
              },
              { k: 'Trophies', v: String(profile.trophiesWon.length) },
            ].map((item) => (
              <View
                key={item.k}
                style={{ width: '48%', flexGrow: 1, padding: 10, borderRadius: 8, backgroundColor: theme.surface2 }}
              >
                <Text style={{ fontSize: 11, color: theme.muted }}>{item.k}</Text>
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.foreground, marginTop: 2 }}>
                  {item.v}
                </Text>
              </View>
            ))}
          </View>
        </Panel>
      ) : null}

      {records ? (
        <Panel style={{ padding: 16, gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>Club Records</Text>
          <Text style={{ fontSize: 13, color: theme.muted }}>
            Unbeaten run:{' '}
            <Text style={{ fontWeight: '700', color: theme.foreground }}>
              {records.longestUnbeatenRun}
              {records.currentUnbeatenRun > 0 ? ` (active ${records.currentUnbeatenRun})` : ''}
            </Text>
          </Text>
          <Text style={{ fontSize: 13, color: theme.muted }}>
            Biggest win:{' '}
            <Text style={{ fontWeight: '700', color: theme.foreground }}>
              {records.biggestWin ? `${records.biggestWin.score} vs ${records.biggestWin.opponent}` : 'None yet'}
            </Text>
          </Text>
          <Text style={{ fontSize: 13, color: theme.muted }}>
            Top season scorer:{' '}
            <Text style={{ fontWeight: '700', color: theme.foreground }}>
              {records.topSeasonScorer
                ? `${records.topSeasonScorer.playerName} (${records.topSeasonScorer.goals})`
                : 'None yet'}
            </Text>
          </Text>
        </Panel>
      ) : null}

      <Panel>
        <SectionBar
          title="Job offers"
          subtitle={
            board.jobOffers.length === 0
              ? 'Other clubs call when your board is delighted with you.'
              : undefined
          }
        />
        {board.jobOffers.map((offer) => (
          <View key={offer.id} style={[styles.listRow, { borderTopColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                {offer.clubName}
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                {offer.leagueName} · {formatMoney(offer.transferBudgetEur)} budget
              </Text>
            </View>
            <Button
              label="Take job"
              onPress={() => confirmJob(offer.id, offer.clubName)}
              style={{ minHeight: 36, paddingVertical: 6 }}
            />
          </View>
        ))}
      </Panel>

      <Panel>
        <SectionBar
          title="Your career"
          subtitle={
            board.history.length === 0 ? 'Finished seasons and trophies are kept here.' : undefined
          }
        />
        {board.history.map((h) => (
          <View
            key={`${h.season}-${h.userClubId}`}
            style={[styles.listRow, { borderTopColor: theme.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                {h.season}/{h.season + 1}, {h.userClubName}
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                {ordinal(h.leaguePosition)} in {h.leagueName} · {h.points} pts
              </Text>
            </View>
            {h.trophiesWon.length > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TrophyGraphic kind="league" size={26} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                  {h.trophiesWon.join(', ')}
                </Text>
              </View>
            ) : null}
          </View>
        ))}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  bigMoney: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginTop: 4,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,16,13,0.58)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
});
