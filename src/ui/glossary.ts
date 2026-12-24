export interface GlossaryEntry {
  term: string;
  short: string;
  explanation: string;
}

export const GLOSSARY: Record<string, GlossaryEntry> = {
  OVR: {
    term: "Overall (OVR)",
    short: "Current match ability (1–99)",
    explanation:
      "A summary of how effective this player is in their role right now, weighted from their 16 core attributes.",
  },
  POT: {
    term: "Potential (POT)",
    short: "Future ceiling (1–99)",
    explanation:
      "The highest overall ability this player can reach with playing time and training. Younger players have more room to grow.",
  },
  Fitness: {
    term: "Fitness",
    short: "Match energy (0–100%)",
    explanation:
      "How fresh a player is. Tired players lose effectiveness during matches and recover energy on rest days.",
  },
  Morale: {
    term: "Morale",
    short: "Confidence & happiness (0–100)",
    explanation:
      "Wins and playing time lift morale; heavy defeats lower it. High morale helps players perform reliably.",
  },
  Mentality: {
    term: "Mentality",
    short: "Risk vs. caution balance",
    explanation:
      "Controls how aggressively your team attacks. Attacking creates more chances and uses more energy; Defensive protects your lead.",
  },
  xG: {
    term: "Expected Goals (xG)",
    short: "Quality of chances created",
    explanation:
      "Measures how likely a team's shots were to become goals. Higher xG means better scoring opportunities.",
  },
  Fit: {
    term: "Positional Fit",
    short: "How natural the role is",
    explanation:
      "Players perform at 100% in their primary position, ~92% in secondary positions, and lower if played out of position.",
  },
  Form: {
    term: "Recent Form",
    short: "Last 5 league results",
    explanation:
      "Shows the club's most recent five league matches from oldest to newest: W (Win), D (Draw), L (Loss).",
  },
  Wage: {
    term: "Weekly Wage",
    short: "Player salary per week",
    explanation:
      "What the club pays this player every week in Euros until their contract expires.",
  },
};
