import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  playerName,
  type DealClauses,
  type Player,
  type SquadRole,
  type TransferDealType,
} from '@/engine';
import { formatMoney } from '@shared-ui/readings';
import { Button, Choice, HairlineMeter, More, PickerButton } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

const SQUAD_ROLE_OPTIONS: Array<{ id: SquadRole; label: string }> = [
  { id: 'star', label: 'Star Player' },
  { id: 'first_team', label: 'First Team' },
  { id: 'rotation', label: 'Rotation' },
  { id: 'prospect', label: 'Prospect' },
];

export function BidModal({ player, onClose }: { player: Player; onClose: () => void }) {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const startNegotiationAction = useGameStore((s) => s.startNegotiationAction);
  const counterNegotiationAction = useGameStore((s) => s.counterNegotiationAction);
  const walkAwayNegotiationAction = useGameStore((s) => s.walkAwayNegotiationAction);
  const signBosmanAction = useGameStore((s) => s.signBosmanAction);

  const budget = career?.transfers.budgetsByClubId[career.userClubId]?.transferBudgetEur ?? 0;
  const free = player.clubId === null;
  const value = player.marketValueEur ?? 1_000_000;
  const month = Number((career?.currentDate ?? '2025-08-01').slice(5, 7));
  const bosmanEligible =
    !free &&
    Boolean(career) &&
    month === 1 &&
    Boolean(player.contract) &&
    (player.contract?.expiresYear ?? 9999) <= (career?.season ?? 2025) + 1;

  const activeThread = (career?.transfers.negotiations ?? []).find(
    (t) => t.playerId === player.id && (t.stage === 'club_talks' || t.stage === 'personal_terms')
  );

  const [mode, setMode] = useState<'transfer' | 'loan' | 'bosman'>('transfer');
  const [fee, setFee] = useState(
    String(
      activeThread
        ? activeThread.counterFeeEur ?? activeThread.proposedFeeEur
        : free
          ? 0
          : Math.round(value)
    )
  );
  const [wage, setWage] = useState(
    String(
      activeThread
        ? activeThread.counterWageEur ?? activeThread.proposedWageEur
        : Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1)
    )
  );
  const [years, setYears] = useState(activeThread?.proposedYears ?? 3);
  const [share, setShare] = useState(activeThread?.loanWageSharePct ?? 70);
  const [squadRole, setSquadRole] = useState<SquadRole>(activeThread?.squadRole ?? 'first_team');
  const [sellOnPct, setSellOnPct] = useState(String(activeThread?.clauses.sellOnPct ?? 0));
  const [appBonus, setAppBonus] = useState(String(activeThread?.clauses.appearanceBonusEur ?? 0));
  const [loanOptionFee, setLoanOptionFee] = useState(
    String(activeThread?.clauses.loanOptionToBuyEur ?? 0)
  );
  const [loanObligation, setLoanObligation] = useState(Boolean(activeThread?.clauses.loanObligation));
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const feeNum = Math.max(0, Number(fee) || 0);
  const wageNum = Math.max(500, Number(wage) || 1000);

  const buildClauses = (dealType: TransferDealType): DealClauses => {
    const clauses: DealClauses = {};
    const so = Math.max(0, Math.min(30, Number(sellOnPct) || 0));
    const ab = Math.max(0, Number(appBonus) || 0);
    const lof = Math.max(0, Number(loanOptionFee) || 0);
    if (so > 0) clauses.sellOnPct = so;
    if (ab > 0) clauses.appearanceBonusEur = ab;
    if (dealType === 'loan' && lof > 0) {
      clauses.loanOptionToBuyEur = lof;
      clauses.loanObligation = loanObligation;
    }
    return clauses;
  };

  const handleStart = () => {
    if (mode === 'bosman') {
      const res = signBosmanAction({
        playerId: player.id,
        proposedWageEur: wageNum,
        years,
        squadRole,
      });
      if (res.ok) onClose();
      else setFeedback({ ok: false, text: res.message });
      return;
    }
    const dealType: TransferDealType = mode === 'loan' ? 'loan' : 'transfer';
    const res = startNegotiationAction({
      playerId: player.id,
      type: dealType,
      feeEur: free ? 0 : feeNum,
      proposedWageEur: wageNum,
      proposedYears: years,
      loanWageSharePct: dealType === 'loan' ? share : undefined,
      squadRole,
      clauses: buildClauses(dealType),
    });
    if (res.ok && (!res.thread || res.thread.stage === 'agreed')) {
      onClose();
    } else {
      if (res.thread?.counterFeeEur) setFee(String(res.thread.counterFeeEur));
      if (res.thread?.counterWageEur) setWage(String(res.thread.counterWageEur));
      setFeedback({ ok: res.ok, text: res.message });
    }
  };

  const handleCounter = () => {
    if (!activeThread) return;
    const res = counterNegotiationAction(activeThread.id, {
      feeEur: activeThread.stage === 'club_talks' ? feeNum : undefined,
      wageEur: activeThread.stage === 'personal_terms' ? wageNum : undefined,
      years: activeThread.stage === 'personal_terms' ? years : undefined,
      loanWageSharePct: activeThread.type === 'loan' ? share : undefined,
      squadRole,
      clauses: buildClauses(activeThread.type),
    });
    const updated = useGameStore
      .getState()
      .career?.transfers.negotiations?.find((t) => t.id === activeThread.id);
    if (res.ok && updated?.stage === 'agreed') {
      onClose();
      return;
    }
    if (updated?.counterFeeEur) setFee(String(updated.counterFeeEur));
    if (updated?.counterWageEur) setWage(String(updated.counterWageEur));
    setFeedback({ ok: res.ok, text: res.message });
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: theme.surface2, color: theme.foreground, borderColor: theme.border },
  ];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdropDismiss} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <Text style={[styles.title, { color: theme.foreground }]} numberOfLines={1}>
              {activeThread ? 'Negotiating:' : free ? 'Sign' : 'Negotiate for'} {playerName(player)}
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={theme.muted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }}>
            {activeThread ? (
              <>
                <View style={{ padding: 12, borderRadius: 10, backgroundColor: theme.surface2, gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>
                      {activeThread.stage === 'club_talks'
                        ? 'STAGE 1 · CLUB FEE TALKS'
                        : 'STAGE 2 · PERSONAL TERMS'}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted }}>
                      Round {activeThread.round}/{activeThread.maxRounds}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ fontSize: 12, color: theme.muted }}>Patience</Text>
                    <HairlineMeter value={activeThread.patience} tone="auto" />
                    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>
                      {activeThread.patience}%
                    </Text>
                  </View>
                  {activeThread.rivalBidderClubIds.length > 0 ? (
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.warning }}>
                      Bidding war: {activeThread.rivalBidderClubIds.length} rival club
                      {activeThread.rivalBidderClubIds.length > 1 ? 's' : ''} competing!
                    </Text>
                  ) : null}
                </View>

                <View
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: theme.border,
                    gap: 6,
                  }}
                >
                  {activeThread.messages.map((msg, idx) => (
                    <Text key={idx} style={{ fontSize: 12, lineHeight: 17, color: theme.foreground }}>
                      {msg}
                    </Text>
                  ))}
                </View>

                {activeThread.responseDaysLeft > 0 ? (
                  <Text style={{ fontSize: 13, color: theme.muted }}>
                    Waiting for reply ({activeThread.responseDaysLeft} day
                    {activeThread.responseDaysLeft > 1 ? 's' : ''}). Advance the calendar to continue.
                  </Text>
                ) : activeThread.stage === 'club_talks' ? (
                  <>
                    <View>
                      <Text style={[styles.label, { color: theme.foreground }]}>
                        {activeThread.type === 'loan' ? 'Counter loan fee (€)' : 'Counter fee (€)'}
                      </Text>
                      <TextInput
                        keyboardType="numeric"
                        value={fee}
                        onChangeText={setFee}
                        style={inputStyle}
                      />
                      <Text style={{ fontSize: 12, color: theme.muted, marginTop: 4 }}>
                        {formatMoney(feeNum)} · Budget {formatMoney(budget)}
                        {activeThread.counterFeeEur
                          ? ` · Asking ~${formatMoney(activeThread.counterFeeEur)}`
                          : ''}
                      </Text>
                    </View>
                    {activeThread.type === 'loan' ? (
                      <PickerButton
                        label="Wage share you pay"
                        value={share}
                        options={[20, 40, 50, 60, 70, 80, 100].map((pct) => ({
                          id: pct,
                          label: `${pct}% of wages`,
                        }))}
                        onChange={setShare}
                      />
                    ) : null}
                  </>
                ) : (
                  <>
                    <View>
                      <Text style={[styles.label, { color: theme.foreground }]}>Weekly wage (€)</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={wage}
                        onChangeText={setWage}
                        style={inputStyle}
                      />
                    </View>
                    <PickerButton
                      label="Contract length"
                      value={years}
                      options={[1, 2, 3, 4, 5].map((y) => ({
                        id: y,
                        label: `${y} year${y > 1 ? 's' : ''}`,
                      }))}
                      onChange={setYears}
                    />
                    <PickerButton
                      label="Squad role"
                      value={squadRole}
                      options={SQUAD_ROLE_OPTIONS}
                      onChange={setSquadRole}
                    />
                  </>
                )}

                {feedback ? (
                  <Text style={{ fontSize: 13, color: feedback.ok ? theme.foreground : theme.danger }}>
                    {feedback.text}
                  </Text>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button
                    kind="danger"
                    label="Walk away"
                    onPress={() => {
                      walkAwayNegotiationAction(activeThread.id);
                      onClose();
                    }}
                    style={{ flex: 1 }}
                  />
                  {activeThread.responseDaysLeft <= 0 ? (
                    <Button
                      kind="primary"
                      label="Send counter"
                      onPress={handleCounter}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                </View>
              </>
            ) : (
              <>
                {!free ? (
                  <>
                    <Choice
                      value={mode}
                      onChange={(m) => {
                        setMode(m);
                        if (m === 'loan') setFee(String(Math.round(value * 0.08)));
                        else if (m === 'transfer') setFee(String(Math.round(value)));
                        else setFee('0');
                      }}
                      options={[
                        { id: 'transfer', label: 'Buy' },
                        { id: 'loan', label: 'Loan' },
                        ...(bosmanEligible
                          ? [{ id: 'bosman' as const, label: 'Pre-Contract' }]
                          : []),
                      ]}
                    />

                    {mode !== 'bosman' ? (
                      <View>
                        <Text style={[styles.label, { color: theme.foreground }]}>
                          {mode === 'loan' ? 'Loan fee (€)' : 'Opening fee (€)'}
                        </Text>
                        <TextInput
                          keyboardType="numeric"
                          value={fee}
                          onChangeText={setFee}
                          style={inputStyle}
                        />
                        <Text style={{ fontSize: 12, color: theme.muted, marginTop: 4 }}>
                          {formatMoney(feeNum)} · Worth ~{formatMoney(value)} · Budget {formatMoney(budget)}
                        </Text>
                      </View>
                    ) : null}
                  </>
                ) : null}

                {mode === 'loan' ? (
                  <>
                    <PickerButton
                      label="Wage share you pay"
                      value={share}
                      options={[20, 40, 50, 60, 70, 80, 100].map((pct) => ({
                        id: pct,
                        label: `${pct}% of weekly wages`,
                      }))}
                      onChange={setShare}
                    />
                    <More
                      label="Option to buy"
                      note={Number(loanOptionFee) > 0 ? formatMoney(Number(loanOptionFee)) : 'None'}
                    >
                      <View style={{ gap: 10 }}>
                        <View>
                          <Text style={[styles.label, { color: theme.foreground }]}>Buy option (€)</Text>
                          <TextInput
                            keyboardType="numeric"
                            value={loanOptionFee}
                            onChangeText={setLoanOptionFee}
                            style={inputStyle}
                          />
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={{ fontSize: 13, color: theme.foreground }}>Obligation to buy</Text>
                          <Switch value={loanObligation} onValueChange={setLoanObligation} />
                        </View>
                      </View>
                    </More>
                  </>
                ) : (
                  <>
                    <More
                      label="Personal terms & role"
                      note={`${formatMoney(wageNum)}/wk · ${years}yr`}
                    >
                      <View style={{ gap: 12 }}>
                        <View>
                          <Text style={[styles.label, { color: theme.foreground }]}>Weekly wage (€)</Text>
                          <TextInput
                            keyboardType="numeric"
                            value={wage}
                            onChangeText={setWage}
                            style={inputStyle}
                          />
                        </View>
                        <PickerButton
                          label="Contract length"
                          value={years}
                          options={[1, 2, 3, 4, 5].map((y) => ({
                            id: y,
                            label: `${y} year${y > 1 ? 's' : ''}`,
                          }))}
                          onChange={setYears}
                        />
                        <PickerButton
                          label="Squad role"
                          value={squadRole}
                          options={SQUAD_ROLE_OPTIONS}
                          onChange={setSquadRole}
                        />
                      </View>
                    </More>

                    {!free && mode === 'transfer' ? (
                      <More
                        label="Clauses & add-ons"
                        note={Number(sellOnPct) > 0 || Number(appBonus) > 0 ? 'Included' : 'Optional'}
                      >
                        <View style={{ gap: 10 }}>
                          <View>
                            <Text style={[styles.label, { color: theme.foreground }]}>Sell-on % (0–30)</Text>
                            <TextInput
                              keyboardType="numeric"
                              value={sellOnPct}
                              onChangeText={setSellOnPct}
                              style={inputStyle}
                            />
                          </View>
                          <View>
                            <Text style={[styles.label, { color: theme.foreground }]}>Appearance bonus (€)</Text>
                            <TextInput
                              keyboardType="numeric"
                              value={appBonus}
                              onChangeText={setAppBonus}
                              style={inputStyle}
                            />
                          </View>
                        </View>
                      </More>
                    ) : null}
                  </>
                )}

                {feedback ? (
                  <Text style={{ fontSize: 13, color: feedback.ok ? theme.foreground : theme.danger }}>
                    {feedback.text}
                  </Text>
                ) : null}

                <Button
                  kind="primary"
                  label={
                    mode === 'bosman'
                      ? 'Sign Bosman Pre-Contract'
                      : free
                        ? 'Offer contract'
                        : 'Open negotiations'
                  }
                  onPress={handleStart}
                  fullWidth
                  style={{ minHeight: 50 }}
                />
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,16,13,0.58)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    marginTop: 6,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
