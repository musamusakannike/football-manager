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
  TransferWindow: {
    term: "Transfer Window",
    short: "Months when club-to-club signings are open",
    explanation:
      "Clubs can buy or loan players from other clubs during July–August (summer) and January (winter). Free agents can be signed anytime.",
  },
  Loan: {
    term: "Season Loan",
    short: "Temporary signing for the current season",
    explanation:
      "Borrow a player from another club by paying a smaller loan fee and covering a share of their weekly wage. They return at season rollover.",
  },
  BoardConfidence: {
    term: "Board Confidence",
    short: "Club ownership approval (0–100%)",
    explanation:
      "Reflects how pleased the club board is with your results. High confidence (78%+) can attract managerial job offers from bigger clubs.",
  },
};

export const SCREEN_TIPS: Record<string, { title: string; body: string }> = {
  home: {
    title: "Your Manager Hub",
    body: "Use the single Continue button to move forward day by day. On matchdays it switches to Play Matchday.",
  },
  squad_roster: {
    title: "Squad Roster",
    body: "Filter by position or sort by OVR, Fitness, or Value. Tap any player row to view their 16 attributes or renew their contract.",
  },
  squad_tactics: {
    title: "Tactics & Lineup",
    body: "Tap Pick Best XI to auto-select your strongest fit starters, or tap any two players to swap them between Starting XI, Bench, and Reserves.",
  },
  squad_training: {
    title: "Training & Youth Academy",
    body: "Training runs every Monday and helps players under 28 grow. Promote promising academy youngsters onto affordable €2K/wk senior deals.",
  },
  transfers: {
    title: "Transfers & Scouting",
    body: "Scout players to narrow down their true OVR and POT, add targets to your Shortlist, and submit permanent or loan bids during open windows (Jul–Aug, Jan).",
  },
  league_table: {
    title: "League Standings",
    body: "Track points, goal difference, and last-5 form. Use the league dropdown to inspect any of the 10 competitions.",
  },
  league_cups: {
    title: "Knockout Cups",
    body: "Compete in your Domestic National Cup and the Continental Champions Trophy. Drawn knockout ties are decided by penalty shootouts.",
  },
  club_finances: {
    title: "Finances & Facilities",
    body: "Wages and sponsor income settle every Monday, while home matches bring gate receipts. Invest spare cash in Training, Academy, or Stadium upgrades.",
  },
  club_staff: {
    title: "Backroom Staff",
    body: "Higher-rated Coaches boost training growth, Physios speed up fitness recovery, and Youth Coaches improve future academy prospects.",
  },
  club_board: {
    title: "Board, Job Offers & History",
    body: "Keep board confidence high to attract offers from top clubs. At the end of May, trigger Season Rollover to archive trophies and start the next season.",
  },
  club_saves: {
    title: "Saves & Database Tools",
    body: "Careers auto-save in IndexedDB. Export portable JSON backups anytime or open the Database Editor to customize clubs and players.",
  },
};
