-- NATIONS.IO weekly World Cup (PostgreSQL / Supabase)
-- This schema is safe to run repeatedly; the server also applies it automatically
-- on startup when DATABASE_URL / SUPABASE_DB_URL is configured.

CREATE TABLE IF NOT EXISTS tournament_countries (
  week_start TEXT NOT NULL,
  country TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (week_start, country)
);

CREATE TABLE IF NOT EXISTS tournament_weeks (
  week_start TEXT PRIMARY KEY,
  week_end TEXT NOT NULL,
  winner_country TEXT,
  winner_points INTEGER,
  standings JSONB NOT NULL DEFAULT '[]'::jsonb,
  finalized_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tournament_rounds (
  round_key TEXT PRIMARY KEY,
  week_start TEXT NOT NULL,
  room_code TEXT NOT NULL,
  end_reason TEXT,
  eligible BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  human_count INTEGER NOT NULL DEFAULT 0,
  players JSONB NOT NULL DEFAULT '[]'::jsonb,
  ended_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tournament_awards (
  round_key TEXT NOT NULL REFERENCES tournament_rounds(round_key) ON DELETE CASCADE,
  player_key TEXT NOT NULL,
  country TEXT NOT NULL,
  place INTEGER NOT NULL,
  points INTEGER NOT NULL CHECK (points >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (round_key, player_key)
);

CREATE TABLE IF NOT EXISTS tournament_matchups (
  week_start TEXT NOT NULL,
  pair_key TEXT NOT NULL,
  rounds INTEGER NOT NULL DEFAULT 0 CHECK (rounds >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (week_start, pair_key)
);

CREATE INDEX IF NOT EXISTS idx_tournament_countries_week ON tournament_countries (week_start);
CREATE INDEX IF NOT EXISTS idx_tournament_rounds_week ON tournament_rounds (week_start);
CREATE INDEX IF NOT EXISTS idx_tournament_matchups_week ON tournament_matchups (week_start);
