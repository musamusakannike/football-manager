import fs from "node:fs";
import path from "node:path";
import type { Club } from "../../../src/engine/data/schemas/club.js";
import type { League } from "../../../src/engine/data/schemas/league.js";
import type { Player } from "../../../src/engine/data/schemas/player.js";
import { PIPELINE_OUTPUT_DIR } from "../lib/paths.js";
import { logger } from "../lib/log.js";
import { createSeededRng, pickOne } from "../lib/prng.js";
import type { ConvertedDataset } from "./convert.js";

export interface LeagueReviewItem {
  id: string;
  sourceName: string;
  draftName: string;
  approvedName: string | null;
}

export interface ClubReviewItem {
  id: string;
  leagueId: string;
  sourceName: string;
  draftName: string;
  approvedName: string | null;
  draftShortName: string;
  approvedShortName: string | null;
  sourceStadium: string;
  draftStadium: string;
  approvedStadium: string | null;
}

export interface PlayerReviewItem {
  id: string;
  clubId: string | null;
  nationId: string;
  marketValueEur: number;
  sourceName: string;
  draftFirstName: string;
  draftLastName: string;
  approvedFirstName: string | null;
  approvedLastName: string | null;
}

export interface PseudonymReviewFile {
  generatedAt: string;
  instructions: string;
  leagues: LeagueReviewItem[];
  clubs: ClubReviewItem[];
  featuredPlayers: PlayerReviewItem[];
}

export interface PseudonymizedDataset extends ConvertedDataset {
  reviewPath: string;
}

const LEAGUE_PARODY_DEFAULTS: Record<string, string> = {
  l_GB1: "Albion Premiership",
  l_ES1: "Iberian Primera",
  l_IT1: "Calcio Serie Uno",
  l_L1: "Teutonic Liga",
  l_FR1: "Hexagone Division 1",
  l_PO1: "Lusitania Primera",
  l_NL1: "Lowlands Ereklasse",
  l_TR1: "Anatolian Super Liga",
  l_MLS1: "North American Major League",
  l_SA1: "Arabian Pro Division",
};

const CLUB_ADJECTIVES_BY_LEAGUE: Record<string, readonly string[]> = {
  l_GB1: ["Albion", "Crown", "Thames", "Mercia", "Severn", "Pennine", "Solent", "Tyne", "Mersey", "Avon", "Wessex", "Trent", "Clyde", "Ouse", "Humber", "Weald", "Chiltern", "Mendip", "Cotswold", "Calder"],
  l_ES1: ["Corona", "Castilla", "Sol", "Sierra", "Costa", "Iberia", "Meseta", "Levante", "Norte", "Sur", "Mar", "Valle", "Río", "Vega", "Monte", "Alba", "Oro", "Estrella", "Brisa", "Tierra"],
  l_IT1: ["Azzurra", "Lombarda", "Tirreno", "Adriatico", "Appennino", "Corona", "Stella", "Vento", "Valle", "Ponte", "Monte", "Torre", "Lago", "Piazza", "Borgo", "Villa", "Sole", "Alba", "Faro", "Rocca"],
  l_L1: ["Rhein", "Elbe", "Donau", "Main", "Weser", "Spree", "Isar", "Neckar", "Ruhr", "Harz", "Taunus", "Eifel", "Alpen", "Nord", "Süd", "West", "Ost", "Wald", "Berg", "Tal"],
  l_FR1: ["Seine", "Loire", "Rhône", "Garonne", "Azur", "Bretagne", "Normandie", "Provence", "Alsace", "Val", "Côte", "Mont", "Port", "Étoile", "Lumière", "Soleil", "Rive", "Croix", "Fleur", "Chêne"],
  l_PO1: ["Tejo", "Douro", "Atlântico", "Minho", "Algarve", "Estrela", "Brisa", "Maré", "Costa", "Vale", "Serra", "Vento", "Faro", "Ponte", "Sol", "Ouro", "Luso", "Porto", "Barra", "Cabo"],
  l_NL1: ["Rijn", "Maas", "Amstel", "IJssel", "Noord", "Zuid", "Kust", "Polder", "Dijk", "Wind", "Molen", "Kroon", "Ster", "Veld", "Brug", "Haven", "Zand", "Bos", "Meer", "Gracht"],
  l_TR1: ["Boğaz", "Anadolu", "Ege", "Marmara", "Toros", "Yıldız", "Güneş", "Kartal", "Aslan", "Şahin", "Deniz", "Tepe", "Kale", "Liman", "Ova", "Vadi", "Hisar", "Fener", "Demir", "Altın"],
  l_MLS1: ["Harbor", "Summit", "Metro", "Cascade", "Prairie", "Bay", "Canyon", "Liberty", "Frontier", "Lakeside", "Redwood", "Sierra", "Delta", "Coast", "Horizon", "Beacon", "Pioneers", "Keystone", "Timber", "Ridge", "Sound", "Mesa", "Crest", "Valley", "Tide", "Port", "Peak", "Plains", "River", "Star"],
  l_SA1: ["Al-Najm", "Al-Fajr", "Al-Saqr", "Al-Noor", "Al-Bahr", "Al-Majd", "Al-Qimma", "Al-Waha", "Al-Riyadh", "Al-Shams", "Al-Safa", "Al-Amal", "Al-Fursan", "Al-Ula", "Al-Sada", "Al-Badr", "Al-Watan", "Al-Qasr"],
};

const CLUB_SUFFIXES_BY_LEAGUE: Record<string, readonly string[]> = {
  l_GB1: ["Union", "Athletic", "Rovers", "Wanderers", "Borough", "Town", "City", "Albion", "Rangers", "Sporting"],
  l_ES1: ["CF", "Deportivo", "Atlético", "Unión", "Sporting", "Balompié", "Club", "SC"],
  l_IT1: ["Calcio", "Sportiva", "Unione", "AC", "Sporting", "Club", "Atletico"],
  l_L1: ["SV", "SC", "Eintracht", "Union", "Fortuna", "Viktoria", "Sportfreunde", "SG"],
  l_FR1: ["Olympique", "Sporting", "Athlétique", "Union", "Stade", "AS", "Racing"],
  l_PO1: ["SC", "Clube", "Atlético", "União", "Desportivo", "CF"],
  l_NL1: ["SV", "SC", "VV", "United", "Sport", "Club"],
  l_TR1: ["SK", "Spor", "FK", "Gücü", "Birliği"],
  l_MLS1: ["SC", "FC", "United", "Athletic", "City", "Crew", "Union", "Wave"],
  l_SA1: ["SC", "Club", "United", "FC"],
};

const STADIUM_SUFFIXES = ["Ground", "Park", "Bowl", "Field", "Arena", "Oval", "Stadium", "Terrace", "Commons", "Gardens"] as const;

type NamePoolKey = "anglo" | "iberian" | "italian" | "germanic" | "french" | "turkish" | "arabic" | "nordic" | "slavic" | "african" | "asian";

const NAME_POOLS: Record<NamePoolKey, { first: readonly string[]; last: readonly string[] }> = {
  anglo: {
    first: ["Callum", "Owen", "Declan", "Harvey", "Kieran", "Mason", "Jude", "Finley", "Connor", "Reece", "Liam", "Toby", "Ellis", "Rowan", "Miles", "Aiden", "Logan", "Gavin", "grant", "Blake", "Caleb", "Dylan", "Ethan", "Fraser", "Graham", "Hayden", "Isaac", "Jordan", "Kyle", "Lewis", "Nathan", "Oliver", "Parker", "Quinn", "Riley", "Sam", "Tyler", "Wyatt", "Zane", "Cole"],
    last: ["Ashford", "Bramwell", "Caldwell", "Dawson", "Elliot", "Fletcher", "Gallagher", "Hartley", "Irving", "Jennings", "Kensington", "Langford", "Marlowe", "Norris", "Oakley", "Pritchard", "Quinlan", "Radcliffe", "Sinclair", "Thornton", "Underwood", "Vance", "Whitaker", "Yates", "Aldridge", "Barton", "Carlisle", "Davenport", "Everett", "Fairfax", "Granger", "Holloway", "Kendrick", "Lawson", "Mercer", "Nolan", "Osborne", "Prescott", "Redmond", "Sutton"],
  },
  iberian: {
    first: ["Mateo", "Lucas", "Hugo", "Adrián", "Álvaro", "Diego", "Javier", "Sergio", "Raúl", "Iker", "Marcos", "Pablo", "Rubén", "Óscar", "Bruno", "Tiago", "Diogo", "Rafael", "Gonçalo", "João", "Pedro", "Tomás", "Nuno", "André", "Fábio", "Vítor", "Duarte", "Rui", "Nicolás", "Emilio", "Esteban", "Martín", "Gael", "Enzo", "Leandro", "Rodrigo", "Sebastián", "Andrés", "Camilo", "Dante"],
    last: ["Almeida", "Barros", "Castillo", "Delgado", "Espinoza", "Fonseca", "Guerrero", "Herrera", "Ibáñez", "Jiménez", "Lozano", "Mendoza", "Navarro", "Ortega", "Pacheco", "Quintero", "Ríos", "Salazar", "Toledo", "Uribe", "Valdez", "Zamora", "Azevedo", "Batista", "Campos", "Domingues", "Ferreira", "Guedes", "Henriques", "Lopes", "Machado", "Nogueira", "Oliveira", "Pereira", "Ribeiro", "Sampaio", "Tavares", "Vargas", "Medina", "Cordero"],
  },
  italian: {
    first: ["Lorenzo", "Matteo", "Alessandro", "Davide", "Simone", "Federico", "Andrea", "Marco", "Luca", "Giacomo", "Niccolò", "Filippo", "Tommaso", "Edoardo", "Gabriele", "Riccardo", "Stefano", "Pietro", "Daniele", "Emanuele", "Alessio", "Samuele", "Cristian", "Giorgio", "Alberto", "Claudio", "Enrico", "Fabio", "Giulio", "Paolo"],
    last: ["Bellini", "Cattaneo", "De Santis", "Esposito", "Ferraro", "Galli", "Lombardi", "Marchetti", "Moretti", "Neri", "Orlando", "Pellegrini", "Rinaldi", "Santoro", "Testa", "Valentini", "Vitale", "Barone", "Caruso", "D'Angelo", "Fabbri", "Gentile", "Leone", "Mancini", "Monti", "Pagano", "Rizzi", "Serra", "Sorrentino", "Villa"],
  },
  germanic: {
    first: ["Lukas", "Jonas", "Felix", "Maximilian", "Leon", "Tim", "Julian", "Niklas", "Jan", "Florian", "Fabian", "Moritz", "Philipp", "Tobias", "Timo", "Bram", "Daan", "Sem", "Stijn", "Thijs", "Luuk", "Niels", "Wouter", "Koen", "Jeroen", "Lars", "Sander", "Stefan", "hendrik", "Bastian"],
    last: ["Bauer", "Becker", "Brandt", "Dietrich", "Engel", "Franke", "Graf", "Hartmann", "Hoffmann", "Jäger", "Keller", "Krämer", "Krüger", "Lehmann", "Lorenz", "Maier", "Neumann", "Otto", "Pfeiffer", "Richter", "Sauer", "Schäfer", "Seidel", "Sommer", "Vogel", "Wagner", "Weber", "Winkler", "Bakker", "Brouwer", "De Vries", "Dekker", "Jansen", "Koster", "Meijer", "Mulder", "Smit", "Vermeer", "Visser", "Vos"],
  },
  french: {
    first: ["Théo", "Lucas", "Hugo", "Enzo", "Nathan", "Raphaël", "Louis", "Arthur", "Jules", "Maël", "Clément", "Romain", "Maxime", "Baptiste", "Antoine", "Julien", "Adrien", "Florent", "Mathieu", "Quentin", "Valentin", "Yanis", "Kylian", "Aurélien", "Corentin", "Damien", "Gaël", "Léo", "Nolan", "Sacha"],
    last: ["Beaumont", "Blanchard", "Caron", "Chevalier", "Delacroix", "Dumont", "Faure", "Fontaine", "Garnier", "Gauthier", "Girard", "Lacroix", "Lambert", "Laurent", "Lefèvre", "Lemaire", "Marchand", "Mercier", "Meunier", "Moreau", "Morin", "Noël", "Perrin", "Picard", "Renard", "Rivière", "Roche", "Rousseau", "Roux", "Vidal"],
  },
  turkish: {
    first: ["Emre", "Kerem", "Arda", "Barış", "Burak", "Can", "Deniz", "Efe", "Furkan", "Hakan", "İsmail", "Kaan", "Mert", "Murat", "Oğuz", "Onur", "Serkan", "Taha", "Umut", "Yusuf", "Alp", "Berk", "Cem", "Doruk", "Eren", "Gökhan", "Koray", "Okan", "Selim", "Tolga"],
    last: ["Aksoy", "Arslan", "Aydın", "Bulut", "Çelik", "Demir", "Doğan", "Erdoğan", "Güneş", "Kaplan", "Karahan", "Kaya", "Keskin", "Koç", "Kurt", "Öztürk", "Polat", "Şahin", "Taş", "Turan", "Uçar", "Ünal", "Yalçın", "Yavuz", "Yıldırım", "Yıldız", "Yılmaz", "Zengin", "Aktaş", "Bozkurt"],
  },
  arabic: {
    first: ["Salem", "Fahad", "Nasser", "Khalid", "Tariq", "Omar", "Yasser", "Saud", "Faisal", "Waleed", "Majed", "Rami", "Karim", "Ziad", "Hamza", "Bilal", "Ayman", "Adel", "Badr", "Hassan", "Ibrahim", "Jamal", "Mansour", "Nawaf", "Rayan", "Sami", "Sultan", "Turki", "Youssef", "Zayd"],
    last: ["Al-Harbi", "Al-Dosari", "Al-Qahtani", "Al-Ghamdi", "Al-Shahrani", "Al-Mutairi", "Al-Zahrani", "Al-Otaibi", "Al-Subaie", "Al-Anazi", "Al-Rashid", "Al-Mansour", "Al-Jaber", "Al-Nasser", "Al-Faraj", "Al-Amri", "Al-Bishi", "Al-Khaibari", "Al-Malki", "Al-Tamimi", "Haddad", "Khoury", "Mansouri", "Nassar", "Qasim", "Rahimi", "Salim", "Sharif", "Taleb", "Zaki"],
  },
  nordic: {
    first: ["Mikkel", "Kasper", "Anders", "Emil", "Oskar", "Sander", "Henrik", "Tobias", "Viktor", "Filip", "Magnus", "Jonas", "Rasmus", "Frederik", "Christian", "Lasse", "Mads", "Nicolai", "Oliver", "Sebastian", "Eirik", "Håkon", "Isak", "Kristoffer", "Linus", "Martin", "Noah", "Peder", "Sigurd", "Vetle"],
    last: ["Andersen", "Berg", "Dahl", "Eriksen", "Hagen", "Hansen", "Holm", "Jensen", "Johansen", "Karlsen", "Kristensen", "Larsen", "Lind", "Lund", "Madsen", "Møller", "Nielsen", "Nilsen", "Nyström", "Olsen", "Pedersen", "Persson", "Rasmussen", "Solberg", "Sørensen", "Strand", "Svensson", "Vik", "Wallin", "Åkerman"],
  },
  slavic: {
    first: ["Luka", "Marko", "Ivan", "Nikola", "Stefan", "Filip", "Matej", "Jakub", "Kacper", "Piotr", "Tomasz", "Marek", "David", "Adam", "Jan", "Pavel", "Andriy", "Taras", "Oleg", "Viktor", "Aleksandar", "Bojan", "Darko", "Goran", "Igor", "Milan", "Nemanja", "Petar", "Uroš", "Zoran"],
    last: ["Babić", "Horvat", "Janković", "Kovač", "Kovačević", "Kowalski", "Kralj", "Lukić", "Marković", "Matić", "Mazurek", "Nikolić", "Novak", "Nowak", "Pavlović", "Petrović", "Popović", "Radić", "Savić", "Shevchenko", "Simić", "Stojanović", "Tomić", "Varga", "Vuković", "Wójcik", "Zieliński", "Živković", "Bondar", "Kravchuk"],
  },
  african: {
    first: ["Chidi", "Tunde", "Kelechi", "Ibrahim", "Sadio", "Ismaïla", "Moussa", "Amadou", "Cheikh", "Pape", "Kofi", "Kwame", "Yaw", "Samuel", "Emmanuel", "Victor", "Wilfred", "Taiwo", "Ademola", "Youssef", "Achraf", "Hakim", "Sofyan", "Riyad", "Baghdad", "Franck", "Sébastien", "Eric", "André", "Jean"],
    last: ["Adeyemi", "Afolabi", "Appiah", "Bamba", "Bassey", "Camara", "Cissé", "Coulibaly", "Diallo", "Diatta", "Diop", "Eze", "Fofana", "Gueye", "Iheanacho", "Kalu", "Kamara", "Keïta", "Konaté", "Koné", "Kouyaté", "Mensah", "Ndiaye", "Ndidi", "Okafor", "Okoye", "Onana", "Osei", "Sarr", "Traoré"],
  },
  asian: {
    first: ["Haruto", "Ren", "Sora", "Yuto", "Riku", "Kaito", "Daiki", "Takumi", "Shota", "Yuki", "Min-jun", "Seo-jun", "Ji-hoon", "Hyun-woo", "Jae-sung", "Dong-hyuk", "Tae-ho", "Seung-ho", "Kang-in", "Hee-chan", "Wei", "Jie", "Hao", "Ali", "Reza", "Mehdi", "Sardar", "Liam", "Lachlan", "Callum"],
    last: ["Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Ito", "Yamamoto", "Nakamura", "Kobayashi", "Kato", "Kim", "Lee", "Park", "Choi", "Jung", "Kang", "Cho", "Yoon", "Jang", "Lim", "Chen", "Wang", "Zhang", "Liu", "Taremi", "Azmoun", "Jahanbakhsh", "Boyle", "Irvine", "Souttar"],
  },
};

function selectPoolForNation(nationId: string, confederation?: string): NamePoolKey {
  const code = nationId.replace(/^n_/, "").toUpperCase();
  if (["ENG", "SCO", "WAL", "NIR", "IRL", "USA", "CAN", "AUS", "NZL", "JAM"].includes(code)) return "anglo";
  if (["ESP", "POR", "BRA", "ARG", "URU", "COL", "CHI", "ECU", "PAR", "PER", "VEN", "MEX", "CRC", "PAN"].includes(code)) return "iberian";
  if (["ITA", "SMR"].includes(code)) return "italian";
  if (["GER", "AUT", "SUI", "NED", "BEL", "LUX"].includes(code)) return "germanic";
  if (["FRA", "HAI", "MTQ", "GLP"].includes(code)) return "french";
  if (["TUR", "AZE"].includes(code)) return "turkish";
  if (["KSA", "EGY", "MAR", "ALG", "TUN", "QAT", "UAE", "IRQ", "JOR", "SYR", "LBN", "OMA", "KWT", "BHR"].includes(code)) return "arabic";
  if (["DEN", "NOR", "SWE", "FIN", "ISL"].includes(code)) return "nordic";
  if (["CRO", "SRB", "POL", "CZE", "SVK", "UKR", "RUS", "SVN", "BIH", "MNE", "MKD", "BUL", "ROU", "HUN", "GRE"].includes(code)) return "slavic";
  if (["JPN", "KOR", "CHN", "IRN", "UZB", "IND", "THA", "VNM", "IDN"].includes(code)) return "asian";
  if (confederation === "CAF") return "african";
  if (confederation === "AFC") return "asian";
  if (confederation === "CONMEBOL") return "iberian";
  if (confederation === "CONCACAF") return "anglo";
  return "anglo";
}

function capitalizeWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function buildClubParody(
  club: Club,
  indexInLeague: number,
  usedClubNames: Set<string>,
  usedShortNames: Set<string>,
  usedStadiums: Set<string>,
): { name: string; shortName: string; stadiumName: string; city: string } {
  const rng = createSeededRng(`parody-club:${club.id}`);
  const adjPool = CLUB_ADJECTIVES_BY_LEAGUE[club.leagueId] ?? CLUB_ADJECTIVES_BY_LEAGUE.l_GB1;
  const sufPool = CLUB_SUFFIXES_BY_LEAGUE[club.leagueId] ?? CLUB_SUFFIXES_BY_LEAGUE.l_GB1;

  // Deterministic, collision-free parody club name
  let baseAdj = adjPool[indexInLeague % adjPool.length];
  let suffix = sufPool[(indexInLeague + Math.floor(rng() * sufPool.length)) % sufPool.length];
  let name = `${baseAdj} ${suffix}`;
  let attempt = 0;

  while (
    usedClubNames.has(name.toLowerCase()) ||
    name.toLowerCase() === club.name.toLowerCase()
  ) {
    attempt++;
    baseAdj = adjPool[(indexInLeague + attempt) % adjPool.length];
    suffix = sufPool[(indexInLeague + attempt * 3) % sufPool.length];
    const dir = ["North", "South", "East", "West", "Royal", "New", "Grand", "Central"][attempt % 8];
    name = attempt < sufPool.length ? `${baseAdj} ${suffix}` : `${dir} ${baseAdj} ${suffix}`;
  }
  usedClubNames.add(name.toLowerCase());

  // Derive 3-letter shortName from parody name
  const cleanTokens = name
    .replace(/[^A-Za-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !["FC", "SC", "CF", "AC", "AS", "SV", "SK", "VV", "AL"].includes(w.toUpperCase()));
  let shortName =
    cleanTokens.length >= 2
      ? (cleanTokens[0].slice(0, 2) + cleanTokens[1].slice(0, 1)).toUpperCase()
      : (cleanTokens[0] ?? name.replace(/[^A-Za-z]/g, "")).slice(0, 3).toUpperCase();
  shortName = shortName.padEnd(3, "X").slice(0, 3);

  let shortAttempt = 0;
  while (usedShortNames.has(shortName)) {
    shortAttempt++;
    const base = (cleanTokens[0] ?? "CLB").replace(/[^A-Za-z]/g, "").toUpperCase();
    const altChar = "ABCDEFGHJKLMNPQRSTUVWXYZ"[shortAttempt % 24];
    shortName = (base.slice(0, 2).padEnd(2, "X") + altChar).slice(0, 3);
  }
  usedShortNames.add(shortName);

  // Parody stadium name
  const stadiumSuffix = STADIUM_SUFFIXES[(indexInLeague + Math.floor(rng() * STADIUM_SUFFIXES.length)) % STADIUM_SUFFIXES.length];
  let stadiumName = `${baseAdj} ${stadiumSuffix}`;
  let stAttempt = 0;
  while (
    usedStadiums.has(stadiumName.toLowerCase()) ||
    stadiumName.toLowerCase() === club.stadium.name.toLowerCase()
  ) {
    stAttempt++;
    stadiumName = `${baseAdj} ${STADIUM_SUFFIXES[(indexInLeague + stAttempt) % STADIUM_SUFFIXES.length]}`;
    if (stAttempt > STADIUM_SUFFIXES.length) {
      stadiumName = `${name} Ground`;
      break;
    }
  }
  usedStadiums.add(stadiumName.toLowerCase());

  return {
    name,
    shortName,
    stadiumName,
    city: baseAdj.replace(/^Al-/, ""),
  };
}

export function pseudonymizePlayerName(
  playerId: string,
  sourceFirst: string,
  sourceLast: string,
  nationId: string,
  confederation?: string,
): { firstName: string; lastName: string } {
  const pool = NAME_POOLS[selectPoolForNation(nationId, confederation)];
  const rng = createSeededRng(`parody-player:${playerId}`);

  let firstName = capitalizeWord(pickOne(pool.first, rng));
  let lastName = capitalizeWord(pickOne(pool.last, rng));

  // Guarantee no accidental match with source name
  let guard = 0;
  while (
    (firstName.toLowerCase() === sourceFirst.toLowerCase() &&
      lastName.toLowerCase() === sourceLast.toLowerCase()) ||
    lastName.toLowerCase() === sourceLast.toLowerCase()
  ) {
    guard++;
    firstName = capitalizeWord(pool.first[(Math.floor(rng() * pool.first.length) + guard) % pool.first.length]);
    lastName = capitalizeWord(pool.last[(Math.floor(rng() * pool.last.length) + guard * 2) % pool.last.length]);
    if (guard > 10) break;
  }

  return { firstName, lastName };
}

export function runPseudonymizeStage(): PseudonymizedDataset {
  const convertedPath = path.join(PIPELINE_OUTPUT_DIR, "converted.json");
  if (!fs.existsSync(convertedPath)) {
    throw new Error(`Converted dataset not found at ${convertedPath}. Run "pnpm pipeline:convert" first.`);
  }

  const converted = JSON.parse(fs.readFileSync(convertedPath, "utf-8")) as ConvertedDataset;
  const reviewPath = path.join(PIPELINE_OUTPUT_DIR, "pseudonym-review.json");

  // Preserve any existing approved overrides if review file already exists
  const existingReview: Partial<PseudonymReviewFile> = fs.existsSync(reviewPath)
    ? (JSON.parse(fs.readFileSync(reviewPath, "utf-8")) as Partial<PseudonymReviewFile>)
    : {};
  const existingLeagues = new Map((existingReview.leagues ?? []).map((l) => [l.id, l]));
  const existingClubs = new Map((existingReview.clubs ?? []).map((c) => [c.id, c]));
  const existingPlayers = new Map((existingReview.featuredPlayers ?? []).map((p) => [p.id, p]));

  const nationConfMap = new Map(converted.nations.map((n) => [n.id, n.confederation]));

  // 1. Pseudonymize Leagues
  const leagueReviewItems: LeagueReviewItem[] = [];
  const leagues: League[] = converted.leagues.map((league) => {
    const sourceName = converted.sourceMeta.leagueSourceNames[league.id] ?? league.name;
    const draftName = LEAGUE_PARODY_DEFAULTS[league.id] ?? `${league.name.replace(/League|Liga/i, "").trim()} Premier Division`;
    const prev = existingLeagues.get(league.id);
    leagueReviewItems.push({
      id: league.id,
      sourceName,
      draftName,
      approvedName: prev?.approvedName ?? null,
    });
    return {
      ...league,
      name: prev?.approvedName || draftName,
    };
  });

  // 2. Pseudonymize Clubs & Stadiums
  const usedClubNames = new Set<string>();
  const usedShortNames = new Set<string>();
  const usedStadiums = new Set<string>();
  const leagueIndexCounter = new Map<string, number>();
  const clubReviewItems: ClubReviewItem[] = [];

  const clubs: Club[] = converted.clubs.map((club) => {
    const idx = leagueIndexCounter.get(club.leagueId) ?? 0;
    leagueIndexCounter.set(club.leagueId, idx + 1);

    const sourceName = converted.sourceMeta.clubSourceNames[club.id] ?? club.name;
    const sourceStadium = converted.sourceMeta.stadiumSourceNames[club.id] ?? club.stadium.name;
    const parody = buildClubParody(club, idx, usedClubNames, usedShortNames, usedStadiums);
    const prev = existingClubs.get(club.id);

    clubReviewItems.push({
      id: club.id,
      leagueId: club.leagueId,
      sourceName,
      draftName: parody.name,
      approvedName: prev?.approvedName ?? null,
      draftShortName: parody.shortName,
      approvedShortName: prev?.approvedShortName ?? null,
      sourceStadium,
      draftStadium: parody.stadiumName,
      approvedStadium: prev?.approvedStadium ?? null,
    });

    return {
      ...club,
      name: prev?.approvedName || parody.name,
      shortName: prev?.approvedShortName || parody.shortName,
      city: parody.city,
      stadium: {
        ...club.stadium,
        name: prev?.approvedStadium || parody.stadiumName,
      },
    };
  });

  // 3. Pseudonymize Players
  const players: Player[] = converted.players.map((player) => {
    const src = converted.sourceMeta.playerSourceNames[player.id] ?? {
      firstName: player.firstName,
      lastName: player.lastName,
      fullName: `${player.firstName} ${player.lastName}`,
    };
    const draft = pseudonymizePlayerName(
      player.id,
      src.firstName,
      src.lastName,
      player.nationId,
      nationConfMap.get(player.nationId),
    );
    const prev = existingPlayers.get(player.id);
    const firstName = prev?.approvedFirstName || draft.firstName;
    const lastName = prev?.approvedLastName || draft.lastName;
    return {
      ...player,
      firstName,
      lastName,
    };
  });

  // 4. Export top 100 highest-value players to review file for AI polish & human spot-check
  const topPlayers = [...players]
    .sort((a, b) => (b.marketValueEur ?? 0) - (a.marketValueEur ?? 0))
    .slice(0, 100);

  const featuredPlayers: PlayerReviewItem[] = topPlayers.map((p) => {
    const src = converted.sourceMeta.playerSourceNames[p.id];
    const prev = existingPlayers.get(p.id);
    return {
      id: p.id,
      clubId: p.clubId,
      nationId: p.nationId,
      marketValueEur: p.marketValueEur ?? 0,
      sourceName: src?.fullName ?? `${p.firstName} ${p.lastName}`,
      draftFirstName: p.firstName,
      draftLastName: p.lastName,
      approvedFirstName: prev?.approvedFirstName ?? null,
      approvedLastName: prev?.approvedLastName ?? null,
    };
  });

  const reviewFile: PseudonymReviewFile = {
    generatedAt: new Date().toISOString(),
    instructions:
      "Review draft parody names below. Fill in approvedName / approvedShortName / approvedStadium / approvedFirstName / approvedLastName to override any draft, then run `pnpm pipeline:build`.",
    leagues: leagueReviewItems,
    clubs: clubReviewItems,
    featuredPlayers,
  };

  fs.writeFileSync(reviewPath, JSON.stringify(reviewFile, null, 2) + "\n", "utf-8");
  logger.success(`Wrote pseudonym review file to ${reviewPath}`);

  const pseudonymized: PseudonymizedDataset = {
    ...converted,
    leagues,
    clubs,
    players,
    reviewPath,
  };

  const pseudoPath = path.join(PIPELINE_OUTPUT_DIR, "pseudonymized.json");
  fs.writeFileSync(pseudoPath, JSON.stringify(pseudonymized, null, 2) + "\n", "utf-8");
  logger.success(`Wrote pseudonymized dataset to ${pseudoPath}`);

  return pseudonymized;
}
