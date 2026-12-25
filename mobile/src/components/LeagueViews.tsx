import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  computeCupLeaguePhaseTable,
  computeExpectedLeagueTable,
  computeLeagueTable,
  computeSeasonAwards,
} from '@/engine';
import { formatDate } from '@shared-ui/readings';
import { SeasonPositionChart } from '@/components/AnalyticsCharts';
import { Button, Choice, FormStrip, Panel, PickerButton, SectionBar, SegmentedTabs } from '@/components/Primitives';
import { Crest, TrophyGraphic } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

function LeaguePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const leagues = useGameStore((s) => s.career?.database.leagues) ?? [];
  const own = useGameStore((s) => s.career?.userLeagueId);
  return (
    <PickerButton
      label="League"
      value={value}
      options={leagues.map((l) => ({
        id: l.id,
        label: l.id === own ? `${l.name} (yours)` : l.name,
      }))}
      onChange={onChange}
    />
  );
}

export function LeagueTableView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const [picked, setPicked] = useState('');
  const [mode, setMode] = useState<'standings' | 'xg' | 'awards'>('standings');
  const leagueId = picked || career?.userLeagueId || '';

  const { table, expectedTable, clubsById, awards } = useMemo(() => {
    const clubs = (career?.database.clubs ?? []).filter((c) => c.leagueId === leagueId);
    const fixtures = (career?.fixtures ?? []).filter((f) => f.competitionId === leagueId);
    return {
      table: career ? computeLeagueTable(clubs, fixtures, career.resultsByFixtureId) : [],
      expectedTable: career ? computeExpectedLeagueTable(clubs, fixtures, career.resultsByFixtureId) : [],
      clubsById: new Map(clubs.map((c) => [c.id, c])),
      awards: career && leagueId ? computeSeasonAwards(career, leagueId) : null,
    };
  }, [career, leagueId]);

  if (!career) return null;

  const league = career.database.leagues.find((l) => l.id === leagueId);
  const hasLowerDivision = career.database.leagues.some(
    (l) => l.nationId === league?.nationId && l.tier === (league?.tier ?? 0) + 1
  );
  const dropPlaces = hasLowerDivision ? Math.min(3, Math.floor(table.length / 4)) : 0;

  return (
    <View style={{ gap: 12 }}>
      <LeaguePicker value={leagueId} onChange={setPicked} />
      <SegmentedTabs
        value={mode}
        onChange={setMode}
        items={[
          { id: 'standings', label: 'Table' },
          { id: 'xg', label: 'xG / xPts' },
          { id: 'awards', label: 'Awards' },
        ]}
      />

      {mode === 'standings' && (
        <>
          <Panel>
            <View style={[styles.tableHeader, { backgroundColor: theme.surface2 }]}>
              <Text style={[styles.thPos, { color: theme.muted }]}>#</Text>
              <Text style={[styles.thClub, { color: theme.muted }]}>Club</Text>
              <Text style={[styles.thNum, { color: theme.muted }]}>P</Text>
              <Text style={[styles.thNum, { color: theme.muted }]}>GD</Text>
              <Text style={[styles.thPts, { color: theme.muted }]}>Pts</Text>
            </View>

            {table.map((row) => {
              const club = clubsById.get(row.clubId);
              const mine = row.clubId === career.userClubId;
              const dropLine = dropPlaces > 0 && row.position === table.length - dropPlaces + 1;
              return (
                <View
                  key={row.clubId}
                  style={[
                    styles.tableRow,
                    {
                      borderTopColor: dropLine ? theme.danger : theme.border,
                      borderTopWidth: dropLine ? 2 : StyleSheet.hairlineWidth,
                      backgroundColor: mine ? theme.surfaceHover : 'transparent',
                    },
                  ]}
                >
                  <Text style={[styles.tdPos, { color: theme.muted }]}>{row.position}</Text>
                  <View style={styles.tdClub}>
                    {club ? <Crest club={club} size={22} /> : null}
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: mine ? '800' : '600',
                          color: theme.foreground,
                        }}
                        numberOfLines={1}
                      >
                        {row.clubName}
                      </Text>
                      {row.form.length > 0 ? (
                        <View style={{ marginTop: 3 }}>
                          <FormStrip form={row.form} />
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <Text style={[styles.tdNum, { color: theme.muted }]}>{row.played}</Text>
                  <Text style={[styles.tdNum, { color: theme.muted }]}>
                    {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                  </Text>
                  <Text style={[styles.tdPts, { color: theme.foreground }]}>{row.points}</Text>
                </View>
              );
            })}
          </Panel>
          <Text style={{ fontSize: 12, color: theme.muted, paddingHorizontal: 4 }}>
            A win is worth 3 points, a draw 1.
            {dropPlaces > 0
              ? ` The ${dropPlaces} clubs below the red line are relegated.`
              : ' Level clubs are split by goal difference.'}
          </Text>

          {leagueId === career.userLeagueId && (career.leaguePositionHistory?.length ?? 0) >= 2 ? (
            <Panel style={{ padding: 14, gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.muted, textTransform: 'uppercase' }}>
                Your Position Trend
              </Text>
              <SeasonPositionChart points={career.leaguePositionHistory ?? []} clubCount={table.length} />
            </Panel>
          ) : null}
        </>
      )}

      {mode === 'xg' && (
        <Panel>
          <View style={[styles.tableHeader, { backgroundColor: theme.surface2 }]}>
            <Text style={[styles.thPos, { color: theme.muted }]}>#</Text>
            <Text style={[styles.thClub, { color: theme.muted }]}>Club</Text>
            <Text style={[styles.thNum, { color: theme.muted }]}>xG</Text>
            <Text style={[styles.thNum, { color: theme.muted }]}>xPts</Text>
            <Text style={[styles.thPts, { color: theme.muted }]}>+/-</Text>
          </View>
          {expectedTable.map((row, idx) => {
            const mine = row.clubId === career.userClubId;
            return (
              <View
                key={row.clubId}
                style={[
                  styles.tableRow,
                  {
                    borderTopColor: theme.border,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    backgroundColor: mine ? theme.surfaceHover : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.tdPos, { color: theme.muted }]}>{idx + 1}</Text>
                <Text
                  style={{ flex: 1, fontSize: 13, fontWeight: mine ? '800' : '600', color: theme.foreground }}
                  numberOfLines={1}
                >
                  {row.clubName}
                </Text>
                <Text style={[styles.tdNum, { color: theme.muted }]}>{row.xgFor.toFixed(1)}</Text>
                <Text style={[styles.tdNum, { color: theme.foreground, fontWeight: '700' }]}>
                  {row.expectedPoints.toFixed(1)}
                </Text>
                <Text
                  style={[
                    styles.tdPts,
                    { fontSize: 12, color: row.pointsDelta >= 0 ? theme.good : theme.warning },
                  ]}
                >
                  {row.pointsDelta >= 0 ? `+${row.pointsDelta.toFixed(1)}` : row.pointsDelta.toFixed(1)}
                </Text>
              </View>
            );
          })}
        </Panel>
      )}

      {mode === 'awards' && awards ? (
        <Panel style={{ padding: 14, gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
            {league?.name} · Season {career.season}/{String((career.season + 1) % 100).padStart(2, '0')} Awards
          </Text>
          {[
            { label: 'Golden Boot', winner: awards.goldenBoot },
            { label: 'Playmaker', winner: awards.playmaker },
            { label: 'Golden Glove', winner: awards.goldenGlove },
            { label: 'Player of the Season', winner: awards.playerOfTheSeason },
          ].map(({ label, winner }) => (
            <View key={label} style={{ padding: 10, borderRadius: 8, backgroundColor: theme.surface2 }}>
              <Text style={{ fontSize: 11, color: theme.muted }}>{label}</Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground, marginTop: 2 }}>
                {winner ? winner.name : 'TBD'}
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted }}>
                {winner ? `${winner.clubName} · ${winner.statLabel}` : 'Play matches to unlock'}
              </Text>
            </View>
          ))}
        </Panel>
      ) : null}
    </View>
  );
}

export function FixturesView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const [show, setShow] = useState<'mine' | 'next' | 'results'>('mine');
  const [picked, setPicked] = useState('');
  const [count, setCount] = useState(14);
  const leagueId = picked || career?.userLeagueId || '';

  const list = useMemo(() => {
    if (!career) return [];
    const mine = career.userClubId;
    const wanted = career.fixtures
      .filter((f) =>
        show === 'mine'
          ? f.status === 'scheduled' && (f.homeClubId === mine || f.awayClubId === mine)
          : f.competitionId === leagueId &&
            (show === 'next' ? f.status === 'scheduled' : Boolean(career.resultsByFixtureId[f.id]))
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    return show === 'results' ? wanted.reverse() : wanted;
  }, [career, show, leagueId]);

  if (!career) return null;
  const clubsById = new Map(career.database.clubs.map((c) => [c.id, c]));
  const cupName = (id: string) => career.competitions.cups.find((c) => c.id === id)?.name;

  return (
    <View style={{ gap: 12 }}>
      <Choice
        value={show}
        onChange={(v) => {
          setShow(v);
          setCount(14);
        }}
        options={[
          { id: 'mine', label: 'Your matches' },
          { id: 'next', label: 'Whole league' },
          { id: 'results', label: 'Results' },
        ]}
      />
      {show !== 'mine' ? <LeaguePicker value={leagueId} onChange={setPicked} /> : null}

      <Panel>
        {list.length === 0 ? (
          <Text style={{ padding: 18, fontSize: 14, color: theme.muted }}>
            {show === 'results'
              ? 'Results appear here after the first round.'
              : 'No matches left to play.'}
          </Text>
        ) : (
          list.slice(0, count).map((f, i) => {
            const home = clubsById.get(f.homeClubId);
            const away = clubsById.get(f.awayClubId);
            const res = career.resultsByFixtureId[f.id];
            const mine = show !== 'mine' && [f.homeClubId, f.awayClubId].includes(career.userClubId);
            const showDate = f.date !== list[i - 1]?.date;
            return (
              <View key={f.id}>
                {showDate ? (
                  <Text
                    style={[
                      styles.dateHead,
                      { backgroundColor: theme.surface2, color: theme.foreground },
                    ]}
                  >
                    {formatDate(f.date)}
                    {cupName(f.competitionId) ? ` · ${cupName(f.competitionId)}` : ''}
                  </Text>
                ) : null}
                <View style={[styles.fixtureRow, { borderTopColor: theme.border }]}>
                  <View style={styles.fixtureSideRight}>
                    <Text
                      style={{
                        flex: 1,
                        textAlign: 'right',
                        fontSize: 13,
                        fontWeight: mine ? '800' : '600',
                        color: theme.foreground,
                      }}
                      numberOfLines={1}
                    >
                      {home?.shortName ?? home?.name}
                    </Text>
                    {home ? <Crest club={home} size={22} /> : null}
                  </View>
                  <Text style={[styles.scoreCol, { color: res ? theme.foreground : theme.muted }]}>
                    {res ? `${res.homeGoals}–${res.awayGoals}` : 'v'}
                  </Text>
                  <View style={styles.fixtureSideLeft}>
                    {away ? <Crest club={away} size={22} /> : null}
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: mine ? '800' : '600',
                        color: theme.foreground,
                      }}
                      numberOfLines={1}
                    >
                      {away?.shortName ?? away?.name}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </Panel>

      {list.length > count ? (
        <Button label="Show more matches" onPress={() => setCount((n) => n + 20)} />
      ) : null}
    </View>
  );
}

export function CupsView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const [cupId, setCupId] = useState('');
  const [pickedRound, setPickedRound] = useState<number | null>(null);
  if (!career) return null;

  const { cups } = career.competitions;
  const isMine = (t: { homeClubId: string; awayClubId: string }) =>
    t.homeClubId === career.userClubId || t.awayClubId === career.userClubId;
  const cup =
    cups.find((c) => c.id === cupId) ??
    cups.find((c) => c.ties.some(isMine) || c.leaguePhaseClubIds?.includes(career.userClubId)) ??
    cups[0];
  if (!cup) {
    return (
      <Panel style={{ padding: 18 }}>
        <Text style={{ fontSize: 14, color: theme.muted }}>No cups this season.</Text>
      </Panel>
    );
  }

  const clubsById = new Map(career.database.clubs.map((c) => [c.id, c]));
  const rounds = [...new Set(cup.ties.map((t) => t.round))].sort((a, b) => a - b);
  const round =
    pickedRound !== null && rounds.includes(pickedRound) ? pickedRound : (rounds.at(-1) ?? 1);
  const ties = cup.ties
    .filter((t) => t.round === round)
    .sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const champion = cup.championClubId ? clubsById.get(cup.championClubId) : undefined;
  const hasLeaguePhase = Boolean(cup.leaguePhaseClubIds && cup.leaguePhaseClubIds.length > 0);
  const leaguePhaseTable = hasLeaguePhase
    ? computeCupLeaguePhaseTable(cup, clubsById, career.fixtures, career.resultsByFixtureId)
    : [];

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PickerButton
          label="Cup"
          value={cup.id}
          options={cups.map((c) => ({ id: c.id, label: c.name }))}
          onChange={(id) => {
            setCupId(id);
            setPickedRound(null);
          }}
        />
        {rounds.length > 1 ? (
          <PickerButton
            label="Round"
            value={round}
            options={rounds.map((r) => ({
              id: r,
              label: cup.ties.find((t) => t.round === r)?.roundName ?? `Round ${r}`,
            }))}
            onChange={setPickedRound}
          />
        ) : null}
      </View>

      {hasLeaguePhase ? (
        <Panel>
          <SectionBar
            title="League Phase Standings"
            subtitle={cup.leaguePhaseComplete ? 'Top 8 qualified' : 'Top 8 reach two-legged QFs'}
            right={<TrophyGraphic kind={cup.kind} size={34} />}
          />
          <View style={[styles.tableHeader, { backgroundColor: theme.surface2 }]}>
            <Text style={[styles.thPos, { color: theme.muted }]}>#</Text>
            <Text style={[styles.thClub, { color: theme.muted }]}>Club</Text>
            <Text style={[styles.thNum, { color: theme.muted }]}>P</Text>
            <Text style={[styles.thNum, { color: theme.muted }]}>GD</Text>
            <Text style={[styles.thPts, { color: theme.muted }]}>Pts</Text>
          </View>
          {leaguePhaseTable.map((row, idx) => {
            const mine = row.clubId === career.userClubId;
            return (
              <View
                key={row.clubId}
                style={[
                  styles.tableRow,
                  {
                    borderTopColor: idx === 8 ? theme.accent : theme.border,
                    borderTopWidth: idx === 8 ? 2 : StyleSheet.hairlineWidth,
                    backgroundColor: mine ? theme.surfaceHover : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.tdPos, { color: theme.muted }]}>{idx + 1}</Text>
                <Text
                  style={{ flex: 1, fontSize: 12, fontWeight: mine ? '800' : '600', color: theme.foreground }}
                  numberOfLines={1}
                >
                  {row.clubName}
                </Text>
                <Text style={[styles.tdNum, { color: theme.muted }]}>{row.played}</Text>
                <Text style={[styles.tdNum, { color: theme.muted }]}>
                  {row.gd > 0 ? `+${row.gd}` : row.gd}
                </Text>
                <Text style={[styles.tdPts, { color: theme.foreground }]}>{row.points}</Text>
              </View>
            );
          })}
        </Panel>
      ) : null}

      {ties.length > 0 ? (
        <Panel>
          <SectionBar
            title={ties[0]?.roundName ?? 'Draw to come'}
            subtitle={champion ? `Won by ${champion.name}` : ties[0] ? formatDate(ties[0].date) : undefined}
            right={<TrophyGraphic kind={cup.kind} size={38} />}
          />
          {ties.map((tie) => {
            const home = clubsById.get(tie.homeClubId);
            const away = clubsById.get(tie.awayClubId);
            const res = career.resultsByFixtureId[tie.fixtureId];
            const res2 = tie.secondLegFixtureId ? career.resultsByFixtureId[tie.secondLegFixtureId] : undefined;
            const isTwoLegged = Boolean(tie.secondLegFixtureId);
            return (
              <View
                key={tie.id}
                style={[
                  styles.cupTie,
                  {
                    borderTopColor: theme.border,
                    backgroundColor: isMine(tie) ? theme.surfaceHover : 'transparent',
                  },
                ]}
              >
                <View style={styles.fixtureRowInner}>
                  <View style={styles.fixtureSideRight}>
                    <Text
                      style={{
                        flex: 1,
                        textAlign: 'right',
                        fontSize: 13,
                        fontWeight:
                          tie.winnerClubId && tie.winnerClubId !== tie.homeClubId ? '400' : '700',
                        color:
                          tie.winnerClubId && tie.winnerClubId !== tie.homeClubId
                            ? theme.muted
                            : theme.foreground,
                      }}
                      numberOfLines={1}
                    >
                      {home?.shortName ?? home?.name}
                    </Text>
                    {home ? <Crest club={home} size={22} /> : null}
                  </View>
                  <Text style={[styles.scoreCol, { color: res || tie.aggregateScore ? theme.foreground : theme.muted }]}>
                    {tie.aggregateScore
                      ? `${tie.aggregateScore[0]}–${tie.aggregateScore[1]}`
                      : res
                        ? `${res.homeGoals}–${res.awayGoals}`
                        : 'v'}
                  </Text>
                  <View style={styles.fixtureSideLeft}>
                    {away ? <Crest club={away} size={22} /> : null}
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight:
                          tie.winnerClubId && tie.winnerClubId !== tie.awayClubId ? '400' : '700',
                        color:
                          tie.winnerClubId && tie.winnerClubId !== tie.awayClubId
                            ? theme.muted
                            : theme.foreground,
                      }}
                      numberOfLines={1}
                    >
                      {away?.shortName ?? away?.name}
                    </Text>
                  </View>
                </View>
                {isTwoLegged ? (
                  <Text style={{ fontSize: 11, color: theme.muted, textAlign: 'center', marginTop: 4 }}>
                    Leg 1: {res ? `${res.homeGoals}–${res.awayGoals}` : formatDate(tie.date)} · Leg 2:{' '}
                    {res2 ? `${res2.awayGoals}–${res2.homeGoals}` : tie.secondLegDate ? formatDate(tie.secondLegDate) : 'TBD'}
                  </Text>
                ) : null}
                {tie.decidedByPenalties || tie.afterExtraTime ? (
                  <Text style={{ fontSize: 11, color: theme.muted, textAlign: 'center', marginTop: 4 }}>
                    {tie.decidedByPenalties
                      ? `${clubsById.get(tie.winnerClubId ?? '')?.name ?? 'Winner'} won${
                          tie.penaltyScore
                            ? ` ${Math.max(...tie.penaltyScore)}–${Math.min(...tie.penaltyScore)}`
                            : ''
                        } on penalties`
                      : 'After extra time'}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Panel>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  thPos: { width: 26, fontSize: 11, fontWeight: '700' },
  thClub: { flex: 1, fontSize: 11, fontWeight: '700' },
  thNum: { width: 32, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  thPts: { width: 36, textAlign: 'right', fontSize: 11, fontWeight: '700' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tdPos: { width: 26, fontSize: 13, fontWeight: '700' },
  tdClub: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 4 },
  tdNum: { width: 32, textAlign: 'center', fontSize: 13 },
  tdPts: { width: 36, textAlign: 'right', fontSize: 15, fontWeight: '800' },
  dateHead: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  fixtureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  cupTie: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fixtureRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fixtureSideRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  fixtureSideLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scoreCol: {
    minWidth: 42,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
  },
});
