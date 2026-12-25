import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { playerName, type Player, type TransferDealType } from '@/engine';
import { formatMoney } from '@shared-ui/readings';
import { Button, Choice, More, PickerButton } from '@/components/Primitives';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export function BidModal({ player, onClose }: { player: Player; onClose: () => void }) {
  const theme = useAppTheme();
  const submitBidAction = useGameStore((s) => s.submitBidAction);
  const budget = useGameStore(
    (s) => s.career?.transfers.budgetsByClubId[s.career.userClubId]?.transferBudgetEur ?? 0
  );
  const free = player.clubId === null;
  const value = player.marketValueEur ?? 1_000_000;

  const [type, setType] = useState<TransferDealType>('transfer');
  const [fee, setFee] = useState(String(free ? 0 : Math.round(value)));
  const [wage, setWage] = useState(
    String(Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1))
  );
  const [years, setYears] = useState(3);
  const [share, setShare] = useState(70);
  const [problem, setProblem] = useState<string | null>(null);

  const feeNum = Math.max(0, Number(fee) || 0);
  const wageNum = Math.max(1000, Number(wage) || 1000);

  const send = () => {
    const res = submitBidAction({
      playerId: player.id,
      type,
      feeEur: feeNum,
      proposedWageEur: wageNum,
      proposedYears: years,
      loanWageSharePct: type === 'loan' ? share : undefined,
    });
    if (res.ok) onClose();
    else setProblem(res.message);
  };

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
              {free ? 'Sign' : 'Offer for'} {playerName(player)}
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={theme.muted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18, gap: 16 }}>
            {!free ? (
              <>
                <Choice
                  value={type}
                  onChange={(t) => {
                    setType(t);
                    setFee(String(Math.round(t === 'loan' ? value * 0.08 : value)));
                  }}
                  options={[
                    { id: 'transfer', label: 'Buy' },
                    { id: 'loan', label: 'Loan for season' },
                  ]}
                />

                <View>
                  <Text style={[styles.label, { color: theme.foreground }]}>
                    {type === 'loan' ? 'Loan fee (€)' : 'Transfer fee (€)'}
                  </Text>
                  <TextInput
                    keyboardType="numeric"
                    value={fee}
                    onChangeText={setFee}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.surface2,
                        color: theme.foreground,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  <Text style={{ fontSize: 12, color: theme.muted, marginTop: 4 }}>
                    {formatMoney(feeNum)} · Worth ~{formatMoney(value)} · Budget {formatMoney(budget)}
                  </Text>
                </View>
              </>
            ) : null}

            {type === 'loan' ? (
              <PickerButton
                label="Wage share you pay"
                value={share}
                options={[20, 40, 50, 60, 70, 80, 100].map((pct) => ({
                  id: pct,
                  label: `${pct}% of weekly wages`,
                }))}
                onChange={setShare}
              />
            ) : (
              <More
                label="Contract terms"
                note={`${formatMoney(wageNum)}/week, ${years} year${years > 1 ? 's' : ''}`}
              >
                <View style={{ gap: 12 }}>
                  <View>
                    <Text style={[styles.label, { color: theme.foreground }]}>
                      Weekly wage (€)
                    </Text>
                    <TextInput
                      keyboardType="numeric"
                      value={wage}
                      onChangeText={setWage}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.surface2,
                          color: theme.foreground,
                          borderColor: theme.border,
                        },
                      ]}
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
                </View>
              </More>
            )}

            {problem ? (
              <Text style={{ fontSize: 13, color: theme.danger }}>{problem}</Text>
            ) : null}

            <Button
              kind="primary"
              label={free ? 'Offer the contract' : 'Send the offer'}
              onPress={send}
              fullWidth
              style={{ minHeight: 50 }}
            />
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
