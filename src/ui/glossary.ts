export interface GlossaryEntry {
  term: string;
  short: string;
  explanation: string;
}

export const GLOSSARY: Record<string, GlossaryEntry> = {
  OVR: {
    term: "Overall (OVR)",
    short: "How good a player is right now, out of 99",
    explanation:
      "One number for how good a player is today. In this league 95 is world class, 90 is a star, and 80 is a solid squad player. It drops when someone plays out of position.",
  },
  POT: {
    term: "Potential (POT)",
    short: "How good a player could become",
    explanation:
      "The best overall a player can reach. Young players climb towards it by training and playing.",
  },
  Fitness: {
    term: "Fitness",
    short: "How fresh the legs are, 0 to 100%",
    explanation:
      "Matches use it up, rest brings it back in about a week. Below 80% a player is tired: slower, less accurate, and easier to injure.",
  },
  Morale: {
    term: "Morale",
    short: "How happy a player is, 0 to 100",
    explanation:
      "Winning, starting matches, and kind words raise it. Defeats and broken promises lower it. Happy players keep calm in front of goal.",
  },
  Mentality: {
    term: "Mentality",
    short: "How much risk the team takes",
    explanation:
      "Attacking sends more players forward and creates more chances, but leaves space behind. Defending protects a lead, but you will see less of the ball.",
  },
  Pressing: {
    term: "Pressing",
    short: "How hard you chase the ball",
    explanation:
      "Pressing high wins the ball near their goal, but tires legs, brings more cards, and leaves gaps if they play through it.",
  },
  DefensiveLine: {
    term: "Back line",
    short: "How far up the pitch your defenders stand",
    explanation:
      "High squeezes the other team, but quick forwards can run in behind. Deep protects that space, but invites pressure.",
  },
  PassingStyle: {
    term: "Passing",
    short: "Short and patient, or long and quick",
    explanation:
      "Short keeps the ball and waits for a gap. Direct skips the midfield and suits fast forwards, but loses the ball more often.",
  },
  Tempo: {
    term: "Tempo",
    short: "How quickly you move the ball",
    explanation:
      "Fast makes more attacks and more mistakes. Slow saves legs and keeps the ball.",
  },
  Width: {
    term: "Width",
    short: "How spread out the team is",
    explanation:
      "Wide suits wingers and crosses. Narrow packs the middle.",
  },
  SubWindows: {
    term: "Substitutions",
    short: "Five changes, three stoppages",
    explanation:
      "You can make five substitutions, but only stop play three times to do it. Two at once use one stoppage. Half-time is free.",
  },
  Momentum: {
    term: "Momentum",
    short: "Which team is on top at the moment",
    explanation:
      "Chances, goals, and shouts swing it. The team on top wins more duels for a while.",
  },
  xG: {
    term: "Expected goals (xG)",
    short: "How good the chances were",
    explanation:
      "Each shot gets a score for how often it would go in. A penalty is about 0.8, a long shot about 0.03. Add them up to see who made the better chances.",
  },
  Fit: {
    term: "Position",
    short: "How natural the position is",
    explanation:
      "Players are at their best in their own position, a little weaker in a second one, and much weaker anywhere else.",
  },
  Form: {
    term: "Form",
    short: "The last five league results",
    explanation:
      "Oldest on the left. W is a win, D a draw, L a loss.",
  },
  Wage: {
    term: "Weekly Wage",
    short: "Player salary per week",
    explanation:
      "What the club pays this player every week in Euros until their contract expires.",
  },
  TransferWindow: {
    term: "Transfer window",
    short: "When clubs can buy and sell",
    explanation:
      "Open in July and August, and again in January. The last day is deadline day. Players without a club can sign at any time.",
  },
  Loan: {
    term: "Loan",
    short: "Borrow a player for the season",
    explanation:
      "Pay a small fee and part of the wages. The player goes back to their club in the summer.",
  },
  BoardConfidence: {
    term: "Board mood",
    short: "What your bosses think of you",
    explanation:
      "Results and press answers move it. If it falls too low the board sets you a points target. When it is very high, other clubs offer you jobs.",
  },
  Sharpness: {
    term: "Match sharpness",
    short: "How used to playing a player is",
    explanation:
      "Goes up by playing, fades when a player sits out. A rusty player is a little slower to react, even with fresh legs.",
  },
  Suspension: {
    term: "Suspension",
    short: "Banned from playing because of cards",
    explanation:
      "Five yellow cards cost one match. Two yellows in one match also cost one. A straight red costs three. A banned player cannot be picked until the ban is served.",
  },
  ExtraTime: {
    term: "Extra time and penalties",
    short: "How a level cup match is settled",
    explanation:
      "A cup match that is level after 90 minutes gets 30 more. Still level? Five penalties each, then one each until someone misses.",
  },
};

export const SCREEN_TIPS: Record<string, { title: string; body: string }> = {
  home: {
    title: "Your desk",
    body: "The green button always moves the game on. Everything else can wait.",
  },
  squad_roster: {
    title: "Your players",
    body: "Red means a player cannot play, and says why. Tap a name to see fitness, mood, and contract.",
  },
  squad_tactics: {
    title: "Your team",
    body: "Tap two players to swap them. Start with mentality and leave the rest until you want it.",
  },
  squad_training: {
    title: "Training",
    body: "Pick one focus and leave it. Lower the intensity before a busy week.",
  },
  transfers: {
    title: "Buying and selling",
    body: "Scout a player first to see how good they really are. Offers for your own players wait under Offers.",
  },
  league_table: {
    title: "The table",
    body: "Win for three points, draw for one. Your club is highlighted.",
  },
  league_cups: {
    title: "Cups",
    body: "Lose and you are out. Level after 90 minutes means extra time, then penalties.",
  },
  club_finances: {
    title: "Money",
    body: "Wages go out and sponsor money comes in every Monday. Home matches bring ticket money.",
  },
  club_staff: {
    title: "Your staff",
    body: "One person per job. Better people cost more each week.",
  },
  club_board: {
    title: "The board",
    body: "Results raise their mood. Your past seasons and trophies are kept here too.",
  },
  club_saves: {
    title: "Saves",
    body: "The game saves itself, even in the middle of a match.",
  },
};
