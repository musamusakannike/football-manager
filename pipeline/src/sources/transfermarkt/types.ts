export interface RawCompetitionRow {
  competition_id: string;
  competition_code: string;
  name: string;
  sub_type: string;
  type: string;
  country_id: string;
  country_name: string;
  domestic_league_code: string;
  confederation: string;
  total_clubs: string;
  url: string;
}

export interface RawClubRow {
  club_id: string;
  club_code: string;
  name: string;
  domestic_competition_id: string;
  total_market_value: string;
  squad_size: string;
  average_age: string;
  foreigners_number: string;
  foreigners_percentage: string;
  national_team_players: string;
  stadium_name: string;
  stadium_seats: string;
  net_transfer_record: string;
  coach_name: string;
  last_season: string;
  filename: string;
  url: string;
}

export interface RawPlayerRow {
  player_id: string;
  first_name: string;
  last_name: string;
  name: string;
  last_season: string;
  current_club_id: string;
  player_code: string;
  country_of_birth: string;
  city_of_birth: string;
  country_of_citizenship: string;
  date_of_birth: string;
  sub_position: string;
  position: string;
  foot: string;
  height_in_cm: string;
  contract_expiration_date: string;
  agent_name: string;
  image_url: string;
  international_caps: string;
  international_goals: string;
  current_national_team_id: string;
  url: string;
  current_club_domestic_competition_id: string;
  current_club_name: string;
  market_value_in_eur: string;
  highest_market_value_in_eur: string;
}

export interface RawPlayerValuationRow {
  player_id: string;
  date: string;
  market_value_in_eur: string;
  current_club_name: string;
  current_club_id: string;
  player_club_domestic_competition_id: string;
}

export interface RawCountryRow {
  country_id: string;
  country_name: string;
  country_code: string;
  confederation: string;
  total_clubs: string;
  total_players: string;
  average_age: string;
  url: string;
}

export interface RawNationalTeamRow {
  national_team_id: string;
  name: string;
  team_code: string;
  country_id: string;
  country_name: string;
  country_code: string;
  confederation: string;
  team_image_url: string;
  squad_size: string;
  average_age: string;
  foreigners_number: string;
  foreigners_percentage: string;
  total_market_value: string;
  coach_name: string;
  fifa_ranking: string;
  last_season: string;
  url: string;
}

