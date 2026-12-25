/** Every place in the game. The sidebar, the tabs, search, and the address bar all read this. */
export const SECTIONS = [
  {
    id: "home",
    label: "Hub",
    subs: [
      { id: "today", label: "Today", hint: "Next match and what needs you" },
      { id: "press", label: "Press", hint: "Fictional newspapers, transfer strip, rumours" },
      { id: "inbox", label: "Inbox", hint: "Messages, news, decisions" },
    ],
  },
  {
    id: "squad",
    label: "Squad",
    subs: [
      { id: "roster", label: "Players", hint: "Fitness, form, injuries, contracts" },
      { id: "tactics", label: "Team & tactics", hint: "Line-up, bench, formation, style" },
      { id: "training", label: "Training", hint: "Weekly focus and intensity" },
      { id: "youth", label: "Youth", hint: "Academy players to promote" },
    ],
  },
  {
    id: "transfers",
    label: "Market",
    subs: [
      { id: "market", label: "Find players", hint: "Search, scout, buy, loan" },
      { id: "shortlist", label: "Watching", hint: "Players you follow" },
      { id: "offers", label: "Offers", hint: "Bids received and sent" },
      { id: "history", label: "Done deals", hint: "Completed transfers" },
    ],
  },
  {
    id: "league",
    label: "League",
    subs: [
      { id: "table", label: "Table", hint: "League standings" },
      { id: "fixtures", label: "Fixtures", hint: "Results and upcoming matches" },
      { id: "cups", label: "Cups", hint: "Knockout rounds" },
    ],
  },
  {
    id: "club",
    label: "Club",
    subs: [
      { id: "finances", label: "Money", hint: "Bank balance, income, wages" },
      { id: "sponsors", label: "Sponsors", hint: "Deals and offers" },
      { id: "facilities", label: "Grounds", hint: "Stadium, training ground, academy" },
      { id: "staff", label: "Staff", hint: "Coaches, scout, physio" },
      { id: "board", label: "Board", hint: "Confidence, job offers, trophies" },
    ],
  },
] as const;

export type MainTab = (typeof SECTIONS)[number]["id"];
export type SubTab = (typeof SECTIONS)[number]["subs"][number]["id"];
export type SubTabs = Record<MainTab, SubTab>;

export const FIRST_SUBS = Object.fromEntries(SECTIONS.map((s) => [s.id, s.subs[0].id])) as SubTabs;

/** Reads "#squad/tactics". Returns null for anything that is not a place in the game. */
export function parsePlace(hash: string): { tab: MainTab; sub: SubTab } | null {
  const [tab, sub] = hash.replace(/^#/, "").split("/");
  const section = SECTIONS.find((s) => s.id === tab);
  const match = section?.subs.find((x) => x.id === sub);
  return section && match ? { tab: section.id, sub: match.id } : null;
}
