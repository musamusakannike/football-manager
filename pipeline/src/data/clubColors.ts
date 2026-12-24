/**
 * Authentic club identity colors (primary & secondary hex) keyed by ADR 8 club ID (`c_<clubId>`).
 * Covers all 198 active clubs across the 10 selected competitions so clubs keep their real visual identity.
 */
export const CLUB_IDENTITY_COLORS: Record<string, { primary: string; secondary: string }> = {
  // === l_GB1 (Premier League) ===
  c_11: { primary: "#EF0107", secondary: "#FFFFFF" }, // Arsenal
  c_281: { primary: "#6CABDD", secondary: "#FFFFFF" }, // Man City
  c_631: { primary: "#034694", secondary: "#FFFFFF" }, // Chelsea
  c_1237: { primary: "#0057B8", secondary: "#FFFFFF" }, // Brighton
  c_148: { primary: "#FFFFFF", secondary: "#132257" }, // Tottenham
  c_31: { primary: "#C8102E", secondary: "#FFFFFF" }, // Liverpool
  c_703: { primary: "#DD0000", secondary: "#FFFFFF" }, // Nottingham Forest
  c_762: { primary: "#111111", secondary: "#FFFFFF" }, // Newcastle
  c_985: { primary: "#DA291C", secondary: "#FFFFFF" }, // Man United
  c_989: { primary: "#DA291C", secondary: "#111111" }, // Bournemouth
  c_1148: { primary: "#E30613", secondary: "#FFFFFF" }, // Brentford
  c_289: { primary: "#EB172B", secondary: "#FFFFFF" }, // Sunderland
  c_29: { primary: "#003399", secondary: "#FFFFFF" }, // Everton
  c_379: { primary: "#7A263A", secondary: "#1BB1E7" }, // West Ham
  c_399: { primary: "#FFFFFF", secondary: "#1D428A" }, // Leeds
  c_405: { primary: "#670E36", secondary: "#95BFE5" }, // Aston Villa
  c_543: { primary: "#FDB913", secondary: "#231F20" }, // Wolves
  c_873: { primary: "#1B458F", secondary: "#C4122E" }, // Crystal Palace
  c_931: { primary: "#FFFFFF", secondary: "#111111" }, // Fulham
  c_1132: { primary: "#6C1D45", secondary: "#99D6EA" }, // Burnley

  // === l_ES1 (LaLiga) ===
  c_131: { primary: "#A50044", secondary: "#004D98" }, // Barcelona
  c_418: { primary: "#FFFFFF", secondary: "#FEBE10" }, // Real Madrid
  c_1050: { primary: "#FFE667", secondary: "#005187" }, // Villarreal
  c_13: { primary: "#CB3524", secondary: "#FFFFFF" }, // Atletico Madrid
  c_12321: { primary: "#CD2534", secondary: "#FFFFFF" }, // Girona
  c_150: { primary: "#0BB363", secondary: "#FFFFFF" }, // Real Betis
  c_621: { primary: "#EE2523", secondary: "#FFFFFF" }, // Athletic Bilbao
  c_681: { primary: "#0067B1", secondary: "#FFFFFF" }, // Real Sociedad
  c_940: { primary: "#8AC3EE", secondary: "#FFFFFF" }, // Celta Vigo
  c_1049: { primary: "#FFFFFF", secondary: "#111111" }, // Valencia
  c_1531: { primary: "#008542", secondary: "#FFFFFF" }, // Elche
  c_331: { primary: "#D91A21", secondary: "#0A346F" }, // Osasuna
  c_3368: { primary: "#005CA9", secondary: "#B51E2E" }, // Levante
  c_367: { primary: "#FFFFFF", secondary: "#E53027" }, // Rayo Vallecano
  c_368: { primary: "#F43333", secondary: "#FFFFFF" }, // Sevilla
  c_3709: { primary: "#005999", secondary: "#FFFFFF" }, // Getafe
  c_714: { primary: "#007FC8", secondary: "#FFFFFF" }, // Espanyol
  c_1108: { primary: "#0057A6", secondary: "#FFFFFF" }, // Alaves
  c_237: { primary: "#E20613", secondary: "#111111" }, // Mallorca
  c_2497: { primary: "#0053A0", secondary: "#FFFFFF" }, // Real Oviedo

  // === l_IT1 (Serie A) ===
  c_1047: { primary: "#005BA9", secondary: "#FFFFFF" }, // Como
  c_12: { primary: "#8E1F2F", secondary: "#F0BC42" }, // Roma
  c_46: { primary: "#010E80", secondary: "#111111" }, // Inter Milan
  c_5: { primary: "#FB090B", secondary: "#111111" }, // AC Milan
  c_506: { primary: "#111111", secondary: "#FFFFFF" }, // Juventus
  c_6195: { primary: "#12A0D7", secondary: "#FFFFFF" }, // Napoli
  c_800: { primary: "#1E71B8", secondary: "#111111" }, // Atalanta
  c_1025: { primary: "#A21C26", secondary: "#1A2F48" }, // Bologna
  c_398: { primary: "#87D8F7", secondary: "#FFFFFF" }, // Lazio
  c_410: { primary: "#111111", secondary: "#FFFFFF" }, // Udinese
  c_430: { primary: "#482E92", secondary: "#FFFFFF" }, // Fiorentina
  c_6574: { primary: "#00A752", secondary: "#111111" }, // Sassuolo
  c_1005: { primary: "#FFED00", secondary: "#D91A21" }, // Lecce
  c_130: { primary: "#FFDD00", secondary: "#003DA5" }, // Parma
  c_1390: { primary: "#002350", secondary: "#A50021" }, // Cagliari
  c_252: { primary: "#AD1919", secondary: "#002B5C" }, // Genoa
  c_416: { primary: "#8A1E03", secondary: "#FFFFFF" }, // Torino
  c_4172: { primary: "#00529B", secondary: "#111111" }, // Pisa
  c_2239: { primary: "#999999", secondary: "#E30613" }, // Cremonese
  c_276: { primary: "#005395", secondary: "#FFED00" }, // Hellas Verona

  // === l_L1 (Bundesliga) ===
  c_27: { primary: "#DC052D", secondary: "#FFFFFF" }, // Bayern Munich
  c_15: { primary: "#E32221", secondary: "#111111" }, // Bayer Leverkusen
  c_16: { primary: "#FDE100", secondary: "#111111" }, // Borussia Dortmund
  c_23826: { primary: "#DD0741", secondary: "#FFFFFF" }, // RB Leipzig
  c_24: { primary: "#E1000F", secondary: "#111111" }, // Eintracht Frankfurt
  c_79: { primary: "#E32219", secondary: "#FFFFFF" }, // Stuttgart
  c_533: { primary: "#1961B5", secondary: "#FFFFFF" }, // Hoffenheim
  c_60: { primary: "#E30613", secondary: "#111111" }, // Freiburg
  c_86: { primary: "#1D9053", secondary: "#FFFFFF" }, // Werder Bremen
  c_167: { primary: "#BA3733", secondary: "#FFFFFF" }, // Augsburg
  c_18: { primary: "#111111", secondary: "#FFFFFF" }, // Monchengladbach
  c_3: { primary: "#ED1C24", secondary: "#FFFFFF" }, // Koln
  c_39: { primary: "#C3141E", secondary: "#FFFFFF" }, // Mainz
  c_41: { primary: "#005CA9", secondary: "#FFFFFF" }, // Hamburger SV
  c_82: { primary: "#65B32E", secondary: "#FFFFFF" }, // Wolfsburg
  c_89: { primary: "#EB1923", secondary: "#FFFFFF" }, // Union Berlin
  c_2036: { primary: "#E2001A", secondary: "#003D7C" }, // Heidenheim
  c_35: { primary: "#624839", secondary: "#FFFFFF" }, // St. Pauli

  // === l_FR1 (Ligue 1) ===
  c_583: { primary: "#004170", secondary: "#DA291C" }, // PSG
  c_162: { primary: "#E51B22", secondary: "#FFFFFF" }, // Monaco
  c_244: { primary: "#2FAEE0", secondary: "#FFFFFF" }, // Marseille
  c_667: { primary: "#009FE3", secondary: "#FFFFFF" }, // Strasbourg
  c_1041: { primary: "#14387F", secondary: "#DA291C" }, // Lyon
  c_1082: { primary: "#E01E13", secondary: "#FFFFFF" }, // Lille
  c_273: { primary: "#E4002B", secondary: "#111111" }, // Rennes
  c_417: { primary: "#D81E05", secondary: "#111111" }, // Nice
  c_826: { primary: "#FFDD00", secondary: "#E30613" }, // Lens
  c_10004: { primary: "#1B3D70", secondary: "#FFFFFF" }, // Paris FC
  c_1158: { primary: "#F47920", secondary: "#111111" }, // Lorient
  c_1420: { primary: "#111111", secondary: "#FFFFFF" }, // Angers
  c_290: { primary: "#0066B3", secondary: "#FFFFFF" }, // Auxerre
  c_347: { primary: "#7D1528", secondary: "#FFFFFF" }, // Metz
  c_3911: { primary: "#E30613", secondary: "#FFFFFF" }, // Brest
  c_415: { primary: "#6B2D8F", secondary: "#FFFFFF" }, // Toulouse
  c_995: { primary: "#FFED00", secondary: "#009640" }, // Nantes
  c_738: { primary: "#7CC6E8", secondary: "#13294B" }, // Le Havre

  // === l_PO1 (Liga Portugal) ===
  c_336: { primary: "#008057", secondary: "#FFFFFF" }, // Sporting CP
  c_720: { primary: "#00428C", secondary: "#FFFFFF" }, // FC Porto
  c_1075: { primary: "#E30613", secondary: "#FFFFFF" }, // Braga
  c_294: { primary: "#E83030", secondary: "#FFFFFF" }, // Benfica
  c_3329: { primary: "#003B79", secondary: "#FFFFFF" }, // Famalicao
  c_1465: { primary: "#FFDD00", secondary: "#004B9B" }, // Estoril
  c_2420: { primary: "#111111", secondary: "#FFFFFF" }, // Vitoria Guimaraes
  c_2521: { primary: "#0055A4", secondary: "#E30613" }, // Alverca
  c_2423: { primary: "#E30613", secondary: "#FFFFFF" }, // Santa Clara
  c_2424: { primary: "#E30613", secondary: "#004B9B" }, // Gil Vicente
  c_2425: { primary: "#00843D", secondary: "#FFFFFF" }, // Rio Ave
  c_2431: { primary: "#E30613", secondary: "#00843D" }, // Estrela Amadora
  c_3268: { primary: "#111111", secondary: "#FFFFFF" }, // Casa Pia
  c_7179: { primary: "#FFDD00", secondary: "#00843D" }, // Tondela
  c_8024: { primary: "#FFDD00", secondary: "#0055A4" }, // Arouca
  c_979: { primary: "#00843D", secondary: "#FFFFFF" }, // Moreirense
  c_982: { primary: "#111111", secondary: "#FFFFFF" }, // Nacional
  c_110302: { primary: "#E30613", secondary: "#FFFFFF" }, // AVS

  // === l_NL1 (Eredivisie) ===
  c_1090: { primary: "#DB0021", secondary: "#FFFFFF" }, // AZ Alkmaar
  c_234: { primary: "#E30613", secondary: "#FFFFFF" }, // Feyenoord
  c_383: { primary: "#ED1C24", secondary: "#FFFFFF" }, // PSV
  c_200: { primary: "#E30613", secondary: "#FFFFFF" }, // Utrecht
  c_317: { primary: "#E30613", secondary: "#FFFFFF" }, // Twente
  c_610: { primary: "#D2122E", secondary: "#FFFFFF" }, // Ajax
  c_306: { primary: "#005CA9", secondary: "#FFFFFF" }, // Heerenveen
  c_467: { primary: "#E30613", secondary: "#00843D" }, // NEC
  c_1269: { primary: "#005CA9", secondary: "#FFFFFF" }, // PEC Zwolle
  c_1435: { primary: "#E30613", secondary: "#FFDD00" }, // Go Ahead Eagles
  c_202: { primary: "#00843D", secondary: "#FFFFFF" }, // Groningen
  c_468: { primary: "#E30613", secondary: "#FFFFFF" }, // Sparta Rotterdam
  c_1304: { primary: "#111111", secondary: "#FFFFFF" }, // Heracles
  c_132: { primary: "#FFDD00", secondary: "#111111" }, // NAC Breda
  c_1434: { primary: "#FFFFFF", secondary: "#005CA9" }, // Telstar
  c_385: { primary: "#FFDD00", secondary: "#00843D" }, // Fortuna Sittard
  c_724: { primary: "#F47920", secondary: "#111111" }, // Volendam
  c_798: { primary: "#E30613", secondary: "#111111" }, // Excelsior

  // === l_TR1 (Super Lig) ===
  c_114: { primary: "#111111", secondary: "#FFFFFF" }, // Besiktas
  c_141: { primary: "#A90432", secondary: "#FDB912" }, // Galatasaray
  c_36: { primary: "#FFED00", secondary: "#002D72" }, // Fenerbahce
  c_449: { primary: "#811B33", secondary: "#39B5E6" }, // Trabzonspor
  c_11282: { primary: "#F47920", secondary: "#00843D" }, // Alanyaspor
  c_126: { primary: "#00843D", secondary: "#0055A4" }, // Rizespor
  c_1467: { primary: "#FFDD00", secondary: "#E30613" }, // Goztepe
  c_152: { primary: "#E30613", secondary: "#FFFFFF" }, // Samsunspor
  c_6890: { primary: "#F47920", secondary: "#1A2F48" }, // Basaksehir
  c_10484: { primary: "#004B9B", secondary: "#FFFFFF" }, // Kasimpasa
  c_120: { primary: "#00843D", secondary: "#111111" }, // Kocaelispor
  c_2293: { primary: "#00843D", secondary: "#FFFFFF" }, // Konyaspor
  c_2832: { primary: "#E30613", secondary: "#111111" }, // Gaziantep
  c_3205: { primary: "#FFDD00", secondary: "#E30613" }, // Kayserispor
  c_7160: { primary: "#5B2C6F", secondary: "#FFDD00" }, // Eyupspor
  c_820: { primary: "#E30613", secondary: "#111111" }, // Genclerbirligi
  c_589: { primary: "#E30613", secondary: "#FFFFFF" }, // Antalyaspor
  c_6646: { primary: "#E30613", secondary: "#111111" }, // Fatih Karagumruk

  // === l_MLS1 (MLS) ===
  c_1061: { primary: "#00245D", secondary: "#FFD200" }, // LA Galaxy
  c_11141: { primary: "#B81137", secondary: "#FFFFFF" }, // Toronto FC
  c_114977: { primary: "#041E42", secondary: "#00A3E0" }, // San Diego FC
  c_1247: { primary: "#862633", secondary: "#8BB8E8" }, // Colorado Rapids
  c_40058: { primary: "#6CACE4", secondary: "#041E42" }, // NYCFC
  c_4291: { primary: "#00482B", secondary: "#EAE827" }, // Portland Timbers
  c_432: { primary: "#FF0000", secondary: "#141946" }, // Chicago Fire
  c_45604: { primary: "#633492", secondary: "#FDE192" }, // Orlando City
  c_51663: { primary: "#80000A", secondary: "#111111" }, // Atlanta United
  c_51772: { primary: "#003087", secondary: "#FE5000" }, // FC Cincinnati
  c_51828: { primary: "#111111", secondary: "#C39E6D" }, // LAFC
  c_623: { primary: "#ED1E36", secondary: "#FFFFFF" }, // NY Red Bulls
  c_6321: { primary: "#00245E", secondary: "#9DC2EA" }, // Vancouver Whitecaps
  c_63966: { primary: "#ECE83A", secondary: "#1F1646" }, // Nashville SC
  c_6643: { primary: "#B30838", secondary: "#013A81" }, // Real Salt Lake
  c_69261: { primary: "#F7B5CD", secondary: "#111111" }, // Inter Miami
  c_72309: { primary: "#00B140", secondary: "#111111" }, // Austin FC
  c_78435: { primary: "#1A85C8", secondary: "#111111" }, // Charlotte FC
  c_813: { primary: "#FEDD00", secondary: "#111111" }, // Columbus Crew
  c_8816: { primary: "#BF0D3E", secondary: "#00205B" }, // FC Dallas
  c_9636: { primary: "#5D9741", secondary: "#005595" }, // Seattle Sounders
  c_218: { primary: "#0067B1", secondary: "#111111" }, // San Jose Earthquakes
  c_2440: { primary: "#111111", secondary: "#EF3E42" }, // DC United
  c_25467: { primary: "#071B2C", secondary: "#B19B69" }, // Philadelphia Union
  c_4078: { primary: "#0033A1", secondary: "#111111" }, // CF Montreal
  c_4284: { primary: "#91B0D5", secondary: "#002F65" }, // Sporting KC
  c_56089: { primary: "#231F20", secondary: "#8CD2F4" }, // Minnesota United
  c_626: { primary: "#0A2240", secondary: "#CE0E2D" }, // New England Revolution
  c_82686: { primary: "#DD004A", secondary: "#001544" }, // St. Louis City
  c_9168: { primary: "#FF6B00", secondary: "#111111" }, // Houston Dynamo

  // === l_SA1 (Saudi Pro League) ===
  c_1114: { primary: "#0033A0", secondary: "#FFFFFF" }, // Al-Hilal
  c_18487: { primary: "#006847", secondary: "#FFFFFF" }, // Al-Ahli
  c_18544: { primary: "#FFDD00", secondary: "#0033A0" }, // Al-Nassr
  c_26069: { primary: "#E30613", secondary: "#FFDD00" }, // Al-Qadsiah
  c_8023: { primary: "#FDE100", secondary: "#111111" }, // Al-Ittihad
  c_34911: { primary: "#0B2545", secondary: "#D4AF37" }, // Neom SC
  c_27221: { primary: "#0055A4", secondary: "#FFFFFF" }, // Al-Fateh
  c_28844: { primary: "#FFDD00", secondary: "#0033A0" }, // Al-Taawoun
  c_7732: { primary: "#00843D", secondary: "#E30613" }, // Al-Ettifaq
  c_9840: { primary: "#111111", secondary: "#FFFFFF" }, // Al-Shabab
  c_31008: { primary: "#E30613", secondary: "#111111" }, // Al-Riyadh
  c_32328: { primary: "#00843D", secondary: "#FFFFFF" }, // Al-Najma
  c_50531: { primary: "#F47920", secondary: "#0055A4" }, // Al-Fayha
  c_50532: { primary: "#E30613", secondary: "#FFDD00" }, // Damac
  c_6070: { primary: "#FFDD00", secondary: "#00843D" }, // Al-Khaleej
  c_71665: { primary: "#0055A4", secondary: "#FFFFFF" }, // Al-Okhdood
  c_9131: { primary: "#E30613", secondary: "#FFDD00" }, // Al-Hazem
  c_91427: { primary: "#E30613", secondary: "#00843D" }, // Al-Kholood
};
