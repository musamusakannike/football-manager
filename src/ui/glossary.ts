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
      "How fresh a player is. Below ~65% fitness, players lose pace and accuracy, commit more errors, and face higher injury risk.",
  },
  Morale: {
    term: "Morale",
    short: "Confidence & happiness (0–100)",
    explanation:
      "Wins, team talks, touchline shouts, and press answers lift morale; defeats lower it. High morale sharpens composure and finishing.",
  },
  Mentality: {
    term: "Mentality",
    short: "Risk vs. caution balance",
    explanation:
      "Controls how aggressively your team pushes forward. Attacking creates higher xG at the cost of space behind; Defensive protects leads.",
  },
  Pressing: {
    term: "Pressing Intensity",
    short: "How high and hard you hunt the ball",
    explanation:
      "High Press and Gegenpress force dangerous turnovers near the opponent's box, but drain stamina faster, raise foul/card risk, and expose space behind.",
  },
  DefensiveLine: {
    term: "Defensive Line",
    short: "Height of your back line",
    explanation:
      "A High Line compresses midfield and springs offside traps, but pacey strikers can sprint behind it. A Deep Line protects behind but invites pressure.",
  },
  PassingStyle: {
    term: "Passing Style",
    short: "Short build-up vs. direct verticality",
    explanation:
      "Short passing keeps possession and crafts patient chances (risky against high presses). Direct passing bypasses presses quickly to hit fast runners.",
  },
  Tempo: {
    term: "Tempo",
    short: "Speed of ball circulation",
    explanation:
      "Fast tempo creates more attacking sequences and stretches defenses, at the cost of lower pass accuracy and extra fatigue.",
  },
  Width: {
    term: "Tactical Width",
    short: "Horizontal spacing across the pitch",
    explanation:
      "Wide stretches back threes and boosts crosses/headers; Narrow packs the midfield and improves central combinations.",
  },
  SubWindows: {
    term: "Substitution Windows",
    short: "5 subs across 3 in-play windows (HT free)",
    explanation:
      "You can make up to 5 substitutions across 3 in-play stoppages. Making multiple subs at the same minute uses 1 window, and half-time subs are free.",
  },
  Momentum: {
    term: "Match Momentum",
    short: "Live flow of dominance (-100 to +100)",
    explanation:
      "Goals, shots, woodwork, and shouts swing momentum in your favor, temporarily boosting duel composure and attacking rhythm.",
  },
  xG: {
    term: "Expected Goals (xG)",
    short: "Quality of chances created",
    explanation:
      "Measures how likely each shot is to become a goal based on pitch coordinates, distance, angle, and situation (e.g. penalty = 0.76 xG).",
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
      "Reflects how pleased the board is with your results and press handling. High confidence (78%+) attracts job offers from top clubs.",
  },
};

export const SCREEN_TIPS: Record<string, { title: string; body: string }> = {
  home: {
    title: "Broadcast Manager Hub",
    body: "Track your next match, board mood, squad injuries, and inbox at a glance. Press Continue to advance days or Play Matchday when a fixture arrives.",
  },
  squad_roster: {
    title: "Squad Roster",
    body: "Filter by position or sort by OVR, Fitness, Morale, or Value. Tap any player to inspect their 16 attributes, injury status, or contract.",
  },
  squad_tactics: {
    title: "Interactive Tactics Board",
    body: "Drag players directly onto pitch slots — or tap any two players to swap them. Fine-tune Pressing, Tempo, Width, Defensive Line, Passing, and individual player roles.",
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
    body: "Track points, goal difference, qualification/relegation zones, and last-5 form across all 10 leagues.",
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
    body: "Higher-rated Coaches boost training growth, Physios speed up fitness & injury recovery, and Youth Coaches improve future academy prospects.",
  },
  club_board: {
    title: "Board, Job Offers & History",
    body: "Keep board confidence high through results and press conferences to attract top club offers. At the end of May, trigger Season Rollover.",
  },
  club_saves: {
    title: "Saves & Database Tools",
    body: "Careers and live matches auto-save in IndexedDB (even mid-match!). Export portable JSON backups or open the Database Editor anytime.",
  },
};
