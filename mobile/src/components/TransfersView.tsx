import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getAgeOnDate,
  getClubWeeklyWageTotal,
  getDatabaseIndexes,
  getPositionGroup,
  getTransferDeadline,
  playerName,
  type Player,
  type ScoutFocus,
} from '@/engine';
import { formatDate, formatMoney, POSITION_NAMES } from '@shared-ui/readings';
import { BidModal } from '@/components/BidModal';
import { PlayerBust } from '@/components/ModularArt';
import { Button, More, Panel, PickerButton, SectionBar } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

type PosFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type MarketSub = 'market' | 'shortlist' | 'offers' | 'history';
const PAGE = 40;

export function TransfersView({ view }: { view: MarketSub }) {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const scoutPlayerAction = useGameStore((s) => s.scoutPlayerAction);
  const toggleShortlistAction = useGameStore((s) => s.toggleShortlistAction);
  const respondOfferAction = useGameStore((s) => s.respondOfferAction);
  const walkAwayNegotiationAction = useGameStore((s) => s.walkAwayNegotiationAction);
  const exerciseLoanOptionAction = useGameStore((s) => s.exerciseLoanOptionAction);
  const startScoutAssignmentAction = useGameStore((s) => s.startScoutAssignmentAction);
  const toggleFogOfWarAction = useGameStore((s) => s.toggleFogOfWarAction);

  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [freeOnly, setFreeOnly] = useState(false);
  const [scoutFocus, setScoutFocus] = useState<ScoutFocus>('wonderkids');
  const [scoutPos, setScoutPos] = useState<PosFilter>('ALL');
  const [maxFeeM, setMaxFeeM] = useState(() =>
    Math.min(
      200,
      Math.max(
        5,
        Math.floor(
          (career?.transfers.budgetsByClubId[career.userClubId]?.transferBudgetEur ?? 0) / 1_000_000
        )
      )
    )
  );
  const [count, setCount] = useState(PAGE);
  const [bidTarget, setBidTarget] = useState<Player | null>(null);

  const indexes = career ? getDatabaseIndexes(career.database) : null;
  const clubsById = indexes?.clubsById ?? new Map();
  const playersById = indexes?.playersById ?? new Map();

  const found = useMemo(() => {
    if (!career || view !== 'market') return [];
    const { clubsById: cMap } = getDatabaseIndexes(career.database);
    const q = query.trim().toLowerCase();
    return career.database.players
      .filter((p) => {
        if (p.clubId === career.userClubId) return false;
        if (freeOnly ? p.clubId !== null : (p.marketValueEur ?? 0) > maxFeeM * 1_000_000) {
          return false;
        }
        if (posFilter !== 'ALL' && getPositionGroup(p.positions.primary) !== posFilter) return false;
        const clubName = p.clubId ? (cMap.get(p.clubId)?.name ?? '') : '';
        return !q || `${p.firstName} ${p.lastName} ${clubName}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (b.marketValueEur ?? 0) - (a.marketValueEur ?? 0));
  }, [career, view, query, posFilter, freeOnly, maxFeeM]);

  if (!career) return null;

  const deadline = getTransferDeadline(career.currentDate);
  const budget = career.transfers.budgetsByClubId[career.userClubId];
  const wageRoom = Math.max(
    0,
    (budget?.weeklyWageBudgetEur ?? 0) - getClubWeeklyWageTotal(career, career.userClubId)
  );

  const activeNegotiations = (career.transfers.negotiations ?? []).filter(
    (n) => n.stage === 'club_talks' || n.stage === 'personal_terms'
  );
  const preContracts = (career.transfers.preContracts ?? []).filter(
    (pc) => pc.toClubId === career.userClubId
  );
  const incomingLoans = career.transfers.activeLoans.filter(
    (l) => l.loanClubId === career.userClubId
  );
  const scoutAssignments = career.transfers.scoutAssignments ?? [];

  const incoming = career.transfers.offers.filter(
    (o) => o.status === 'pending' && o.fromClubId === career.userClubId
  );
  const outgoing = career.transfers.offers.filter((o) => o.toClubId === career.userClubId);
  const done = career.transfers.completedTransfers;
  const nameOf = (id: string) =>
    playersById.has(id) ? playerName(playersById.get(id)) : 'A former player';

  const confirmAcceptOffer = (offerId: string, label: string) => {
    Alert.alert('Accept this offer?', label, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Accept', onPress: () => respondOfferAction(offerId, true) },
    ]);
  };

  const renderPlayerList = (players: Player[], emptyMsg: string) => (
    <Panel style={{ overflow: 'hidden' }}>
      {players.length === 0 ? (
        <Text style={{ padding: 18, fontSize: 14, color: theme.muted }}>{emptyMsg}</Text>
      ) : (
        <FlatList
          data={players}
          keyExtractor={(p) => p.id}
          nestedScrollEnabled
          style={{ maxHeight: 540 }}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: p, index: idx }) => {
            const club = p.clubId ? clubsById.get(p.clubId) : null;
            const report = career.transfers.scoutReportsByPlayerId[p.id];
            const watched = career.transfers.shortlistPlayerIds.includes(p.id);
            const openThread = activeNegotiations.find((t) => t.playerId === p.id);
            return (
              <View
                style={[
                  styles.playerCard,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                ]}
              >
                <View style={styles.playerTopRow}>
                  <Pressable
                    onPress={() => toggleShortlistAction(p.id)}
                    hitSlop={8}
                    style={{ padding: 4 }}
                  >
                    <Ionicons
                      name={watched ? 'star' : 'star-outline'}
                      size={20}
                      color={watched ? theme.warning : theme.muted}
                    />
                  </Pressable>
                  <Pressable onPress={() => setSelectedPlayerId(p.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <PlayerBust
                      playerId={p.id}
                      primary={club?.colors.primary}
                      secondary={club?.colors.secondary}
                      size={38}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }} numberOfLines={1}>
                        {playerName(p)}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }} numberOfLines={1}>
                        {POSITION_NAMES[p.positions.primary]}, {getAgeOnDate(p.dateOfBirth, career.currentDate)} ·{' '}
                        {club?.name ?? 'Free agent'}
                      </Text>
                    </View>
                  </Pressable>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                      {p.clubId === null ? 'Free' : formatMoney(p.marketValueEur)}
                    </Text>
                    {report ? (
                      <Text style={{ fontSize: 11, color: theme.muted }}>
                        OVR {report.estimatedOvrMin}–{report.estimatedOvrMax}
                      </Text>
                    ) : career.transfers.fogOfWar ? (
                      <Text style={{ fontSize: 11, color: theme.muted }}>Unscouted</Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.playerActions}>
                  {!report ? (
                    <Button
                      label="Scout"
                      onPress={() => scoutPlayerAction(p.id)}
                      style={{ minHeight: 36, paddingVertical: 6 }}
                    />
                  ) : null}
                  <Button
                    kind="primary"
                    label={openThread ? 'Resume' : p.clubId === null ? 'Sign' : 'Offer'}
                    onPress={() => setBidTarget(p)}
                    style={{ minHeight: 36, paddingVertical: 6 }}
                  />
                </View>
              </View>
            );
          }}
        />
      )}
    </Panel>
  );

  return (
    <View style={{ gap: 12 }}>
      {(view === 'market' || view === 'shortlist') && (
        <Panel style={{ padding: 14 }}>
          <Text style={{ fontSize: 13, lineHeight: 19, color: theme.foreground }}>
            Transfer budget <Text style={{ fontWeight: '800' }}>{formatMoney(budget?.transferBudgetEur ?? 0)}</Text>
            {' · '}Wage room <Text style={{ fontWeight: '800' }}>{formatMoney(wageRoom)}/w</Text>
          </Text>
          <Text style={{ fontSize: 12, color: theme.muted, marginTop: 4 }}>
            {!deadline
              ? 'Transfer window is closed — free agents can still be signed.'
              : career.pulse.deadlineHour !== null
                ? `Deadline day · ${career.pulse.deadlineHour}:00.`
                : `Window open until ${formatDate(deadline)}.`}
          </Text>
        </Panel>
      )}

      {view === 'market' && (
        <>
          <Panel style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
            <More
              label="Scouting Hub"
              note={career.transfers.fogOfWar ? 'Fog-of-War ON' : `${scoutAssignments.length} assignments`}
            >
              <View style={{ gap: 10, paddingBottom: 8 }}>
                <View style={styles.switchRow}>
                  <Text style={{ fontSize: 14, color: theme.foreground }}>Fog-of-War Scouting</Text>
                  <Switch
                    value={Boolean(career.transfers.fogOfWar)}
                    onValueChange={(v) => toggleFogOfWarAction(v)}
                  />
                </View>
                <PickerButton
                  label="Scout focus"
                  value={scoutFocus}
                  options={[
                    { id: 'wonderkids', label: 'Wonderkids (U22)' },
                    { id: 'first_team', label: 'First-Team Ready' },
                    { id: 'bargains', label: 'Value Bargains' },
                    { id: 'expiring', label: 'Expiring Contracts' },
                  ]}
                  onChange={setScoutFocus}
                />
                <PickerButton
                  label="Target position"
                  value={scoutPos}
                  options={[
                    { id: 'ALL', label: 'Any position' },
                    { id: 'GK', label: 'GK' },
                    { id: 'DEF', label: 'DEF' },
                    { id: 'MID', label: 'MID' },
                    { id: 'FWD', label: 'FWD' },
                  ]}
                  onChange={setScoutPos}
                />
                <Button
                  kind="primary"
                  label="Dispatch Scout"
                  onPress={() =>
                    startScoutAssignmentAction({
                      focus: scoutFocus,
                      positionGroup: scoutPos === 'ALL' ? undefined : scoutPos,
                    })
                  }
                  fullWidth
                />
                {scoutAssignments.slice(-3).reverse().map((asgn) => (
                  <View
                    key={asgn.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      backgroundColor: theme.surface2,
                      gap: 6,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.foreground }}>
                      {asgn.focus.replace('_', ' ').toUpperCase()}{' '}
                      {asgn.positionGroup ? `(${asgn.positionGroup})` : ''} ·{' '}
                      {asgn.status === 'completed'
                        ? `${asgn.foundPlayerIds.length} found`
                        : `Returns ${formatDate(asgn.completesDate)}`}
                    </Text>
                    {asgn.foundPlayerIds.length > 0 ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {asgn.foundPlayerIds.map((pid) => (
                          <Pressable
                            key={pid}
                            onPress={() => setSelectedPlayerId(pid)}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 6,
                              backgroundColor: theme.surface,
                            }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.accent }}>
                              {nameOf(pid)}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            </More>
          </Panel>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                setCount(PAGE);
              }}
              placeholder="Player or club…"
              placeholderTextColor={theme.muted}
              style={[
                styles.searchInput,
                { backgroundColor: theme.surface, color: theme.foreground, borderColor: theme.border },
              ]}
            />
            <View style={{ width: 130 }}>
              <PickerButton
                label="Position"
                value={posFilter}
                options={[
                  { id: 'ALL', label: 'Any' },
                  { id: 'GK', label: 'GK' },
                  { id: 'DEF', label: 'DEF' },
                  { id: 'MID', label: 'MID' },
                  { id: 'FWD', label: 'FWD' },
                ]}
                onChange={(v) => {
                  setPosFilter(v);
                  setCount(PAGE);
                }}
              />
            </View>
          </View>

          <Panel style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
            <More label="Price filter" note={freeOnly ? 'free agents only' : `up to €${maxFeeM}M`}>
              <View style={{ gap: 10, paddingBottom: 8 }}>
                <View style={styles.switchRow}>
                  <Text style={{ fontSize: 14, color: theme.foreground }}>Free agents only</Text>
                  <Switch
                    value={freeOnly}
                    onValueChange={(v) => {
                      setFreeOnly(v);
                      setCount(PAGE);
                    }}
                  />
                </View>
                {!freeOnly ? (
                  <PickerButton
                    label="Max value"
                    value={maxFeeM}
                    options={[2, 5, 10, 20, 40, 75, 120, 200].map((m) => ({
                      id: m,
                      label: `Up to €${m}M`,
                    }))}
                    onChange={(v) => {
                      setMaxFeeM(v);
                      setCount(PAGE);
                    }}
                  />
                ) : null}
              </View>
            </More>
          </Panel>

          {renderPlayerList(found, 'No players match. Try a higher max value or another position.')}
        </>
      )}

      {view === 'shortlist' &&
        renderPlayerList(
          career.transfers.shortlistPlayerIds
            .map((id) => playersById.get(id))
            .filter((p): p is Player => p !== undefined && p.clubId !== career.userClubId),
          'Tap the star next to any player in the market to watch them here.'
        )}

      {view === 'offers' && (
        <View style={{ gap: 14 }}>
          {activeNegotiations.length > 0 ? (
            <Panel>
              <SectionBar title="Active negotiations" />
              {activeNegotiations.map((thread) => {
                const target = playersById.get(thread.playerId);
                return (
                  <View key={thread.id} style={[styles.offerRow, { borderTopColor: theme.border, flexDirection: 'column', alignItems: 'stretch' }]}>
                    <View>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                        {nameOf(thread.playerId)} · Patience {thread.patience}%
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                        {thread.messages[thread.messages.length - 1]}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                      <Button
                        label="Walk away"
                        onPress={() => walkAwayNegotiationAction(thread.id)}
                        style={{ flex: 1, minHeight: 36 }}
                      />
                      {target ? (
                        <Button
                          kind="primary"
                          label="Open room"
                          onPress={() => setBidTarget(target)}
                          style={{ flex: 1, minHeight: 36 }}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </Panel>
          ) : null}

          {preContracts.length > 0 ? (
            <Panel>
              <SectionBar title="Bosman pre-contracts agreed" />
              {preContracts.map((pc) => (
                <View key={pc.id} style={[styles.offerRow, { borderTopColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                      {nameOf(pc.playerId)}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      {formatMoney(pc.agreedWageEur)}/wk · {pc.years}yr · Arrives {pc.effectiveSeason}
                    </Text>
                  </View>
                </View>
              ))}
            </Panel>
          ) : null}

          {incomingLoans.length > 0 ? (
            <Panel>
              <SectionBar title="Active loans in your squad" />
              {incomingLoans.map((loan) => (
                <View key={loan.playerId} style={[styles.offerRow, { borderTopColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                      {nameOf(loan.playerId)}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      From {clubsById.get(loan.parentClubId)?.name ?? 'parent club'}
                      {loan.optionToBuyEur ? ` · Option ${formatMoney(loan.optionToBuyEur)}` : ''}
                    </Text>
                  </View>
                  {loan.optionToBuyEur && !loan.obligationToBuy ? (
                    <Button
                      kind="primary"
                      label="Buy now"
                      onPress={() => exerciseLoanOptionAction(loan.playerId)}
                      style={{ minHeight: 36, paddingHorizontal: 12 }}
                    />
                  ) : null}
                </View>
              ))}
            </Panel>
          ) : null}

          <Panel>
            <SectionBar
              title="Bids for your players"
              subtitle={incoming.length === 0 ? 'No clubs have bid for your players right now.' : undefined}
            />
            {incoming.map((o) => {
              const buyer = clubsById.get(o.toClubId)?.name ?? 'A club';
              return (
                <View key={o.id} style={[styles.offerRow, { borderTopColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                      {nameOf(o.playerId)}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                      {buyer} · {o.type === 'loan' ? 'Loan' : formatMoney(o.feeEur)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      label="Reject"
                      onPress={() => respondOfferAction(o.id, false)}
                      style={{ minHeight: 36, paddingHorizontal: 12 }}
                    />
                    <Button
                      kind="primary"
                      label="Accept"
                      onPress={() =>
                        confirmAcceptOffer(
                          o.id,
                          `Sell ${nameOf(o.playerId)} to ${buyer} for ${formatMoney(o.feeEur)}?`
                        )
                      }
                      style={{ minHeight: 36, paddingHorizontal: 12 }}
                    />
                  </View>
                </View>
              );
            })}
          </Panel>

          <Panel>
            <SectionBar
              title="Your offers"
              subtitle={outgoing.length === 0 ? 'Offers you send appear here.' : undefined}
            />
            {outgoing.slice().reverse().slice(0, 20).map((o) => (
              <View key={o.id} style={[styles.offerRow, { borderTopColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                    {nameOf(o.playerId)}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                    {o.type === 'loan' ? 'Loan' : formatMoney(o.feeEur)} · {o.status}
                    {o.reason ? ` — ${o.reason}` : ''}
                  </Text>
                </View>
              </View>
            ))}
          </Panel>
        </View>
      )}

      {view === 'history' && (
        <Panel>
          <SectionBar
            title="Completed transfers"
            subtitle={done.length === 0 ? 'Completed deals appear here.' : undefined}
          />
          {done.slice().reverse().slice(0, 30).map((t) => (
            <View key={t.id} style={[styles.offerRow, { borderTopColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                  {nameOf(t.playerId)}
                </Text>
                <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                  {(t.fromClubId ? clubsById.get(t.fromClubId)?.name : 'Free agent') ?? 'Free agent'} →{' '}
                  {(t.toClubId ? clubsById.get(t.toClubId)?.name : 'Free agent') ?? t.toClubId ?? 'Free agent'} · {formatDate(t.date)}
                </Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.foreground }}>
                {t.type === 'loan' ? 'Loan' : t.feeEur > 0 ? formatMoney(t.feeEur) : 'Free'}
              </Text>
            </View>
          ))}
        </Panel>
      )}

      {bidTarget ? <BidModal player={bidTarget} onClose={() => setBidTarget(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  searchInput: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playerCard: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  playerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingLeft: 32,
  },
  offerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
