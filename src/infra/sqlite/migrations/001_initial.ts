import type { Database } from 'sql.js';
import { INITIAL_ORGANIZER_PIN_HASH } from '../../../domain/security';

export const CHAMPIONSHIP_ID = 'champ_formulaclt_2027';

export const MIGRATION_001_VERSION = '001_initial';

export const MIGRATION_001_UP = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS championships (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  season_year INTEGER NOT NULL,
  total_stages INTEGER NOT NULL DEFAULT 12,
  scoring_mode TEXT NOT NULL DEFAULT 'pending',
  organizer_pin_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stages (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 24),
  name TEXT NOT NULL,
  month_label TEXT NOT NULL,
  scheduled_date TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  UNIQUE (championship_id, stage_number)
);

CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  official_name TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (championship_id, official_name)
);

CREATE TABLE IF NOT EXISTS driver_aliases (
  id TEXT PRIMARY KEY,
  driver_id TEXT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  normalized_name TEXT NOT NULL,
  raw_pdf_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (normalized_name)
);

CREATE TABLE IF NOT EXISTS group_members (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  contact TEXT,
  role TEXT NOT NULL CHECK (role IN ('organizer', 'member')),
  driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
  joined_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS group_invites (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('organizer', 'member')),
  target_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  created_by_member_id TEXT REFERENCES group_members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('race', 'qualifying', 'heat')),
  track_name TEXT,
  event_date TEXT,
  source_pdf_name TEXT NOT NULL,
  source_pdf_hash TEXT NOT NULL UNIQUE,
  overall_best_lap_raw_name TEXT,
  overall_best_lap_ms INTEGER,
  imported_by_member_id TEXT REFERENCES group_members(id) ON DELETE SET NULL,
  imported_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS session_results (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
  raw_name TEXT NOT NULL,
  is_official_driver INTEGER NOT NULL DEFAULT 0,
  position_raw TEXT NOT NULL,
  position_num INTEGER,
  is_nc INTEGER NOT NULL DEFAULT 0,
  kart_number INTEGER,
  best_lap_num INTEGER,
  best_lap_ms INTEGER,
  total_time_ms INTEGER,
  gap_raw TEXT,
  interval_raw TEXT,
  last_lap_ms INTEGER,
  total_laps INTEGER,
  avg_speed_kmh REAL,
  uf TEXT,
  is_overall_best_lap INTEGER NOT NULL DEFAULT 0,
  points_awarded REAL NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sessions_stage ON sessions(stage_id);
CREATE INDEX IF NOT EXISTS idx_results_session ON session_results(session_id);
CREATE INDEX IF NOT EXISTS idx_results_driver ON session_results(driver_id);
CREATE INDEX IF NOT EXISTS idx_aliases_driver ON driver_aliases(driver_id);
`;

export const MIGRATION_001_DOWN = `
PRAGMA foreign_keys = OFF;
DROP INDEX IF EXISTS idx_aliases_driver;
DROP INDEX IF EXISTS idx_results_driver;
DROP INDEX IF EXISTS idx_results_session;
DROP INDEX IF EXISTS idx_sessions_stage;
DROP TABLE IF EXISTS session_results;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS group_invites;
DROP TABLE IF EXISTS group_members;
DROP TABLE IF EXISTS driver_aliases;
DROP TABLE IF EXISTS drivers;
DROP TABLE IF EXISTS stages;
DROP TABLE IF EXISTS championships;
DELETE FROM schema_migrations WHERE version = '001_initial';
PRAGMA foreign_keys = ON;
`;

export const OFFICIAL_DRIVERS_2027: ReadonlyArray<{
  id: string;
  officialName: string;
  accentColor: string;
}> = [
  { id: 'drv_01', officialName: 'MATHEUS PERES', accentColor: '#EF4444' },
  { id: 'drv_02', officialName: 'ARTHUR ATAIDE', accentColor: '#2563EB' },
  { id: 'drv_03', officialName: 'PEDRO BOLELLI', accentColor: '#EAB308' },
  { id: 'drv_04', officialName: 'FARID FILHO', accentColor: '#16A34A' },
  { id: 'drv_05', officialName: 'FARID ZAINE', accentColor: '#F97316' },
  { id: 'drv_06', officialName: 'MURILO MARQUES', accentColor: '#9333EA' },
  { id: 'drv_07', officialName: 'ERICK BARROS', accentColor: '#EC4899' },
  { id: 'drv_08', officialName: 'ASAPH GABRIEL', accentColor: '#06B6D4' },
  { id: 'drv_09', officialName: 'ARTHUR JACQUES', accentColor: '#F8FAFC' },
  { id: 'drv_10', officialName: 'FERNANDO FERNANDES', accentColor: '#3B82F6' },
  { id: 'drv_11', officialName: 'LUISNS', accentColor: '#9CA3AF' },
  { id: 'drv_12', officialName: 'YCARO', accentColor: '#DC2626' },
  { id: 'drv_13', officialName: 'BRUNO BARROS', accentColor: '#22C55E' },
];

export const OFFICIAL_MONTHS_2027: ReadonlyArray<string> = [
  'JANEIRO',
  'FEVEREIRO',
  'MARÇO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
];

export function applyMigration001AndSeed(db: Database): void {
  db.exec(MIGRATION_001_UP);

  const checkStmt = db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
  checkStmt.bind([MIGRATION_001_VERSION]);
  const alreadyApplied = checkStmt.step();
  checkStmt.free();

  const now = new Date().toISOString();
  if (!alreadyApplied) {
    db.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
      MIGRATION_001_VERSION,
      now,
    ]);
  }

  // Seed idempotente do campeonato
  const champCheck = db.prepare('SELECT id FROM championships WHERE id = ?');
  champCheck.bind([CHAMPIONSHIP_ID]);
  const hasChamp = champCheck.step();
  champCheck.free();

  if (hasChamp) return;

  db.run(
    `INSERT INTO championships (id, name, season_year, total_stages, scoring_mode, organizer_pin_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      CHAMPIONSHIP_ID,
      'FÓRMULA CLT',
      2027,
      12,
      'pending',
      INITIAL_ORGANIZER_PIN_HASH,
      now,
    ]
  );

  OFFICIAL_MONTHS_2027.forEach((monthLabel, idx) => {
    const stageNumber = idx + 1;
    db.run(
      `INSERT INTO stages (id, championship_id, stage_number, name, month_label, scheduled_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        `stg_2027_${String(stageNumber).padStart(2, '0')}`,
        CHAMPIONSHIP_ID,
        stageNumber,
        `ETAPA ${stageNumber}`,
        monthLabel,
        null,
        'scheduled',
      ]
    );
  });

  for (const drv of OFFICIAL_DRIVERS_2027) {
    db.run(
      `INSERT INTO drivers (id, championship_id, official_name, accent_color, active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [drv.id, CHAMPIONSHIP_ID, drv.officialName, drv.accentColor, now]
    );
  }

  db.run(
    `INSERT INTO group_members (id, championship_id, display_name, contact, role, driver_id, joined_at)
     VALUES (?, ?, ?, ?, 'organizer', ?, ?)`,
    ['mbr_founder', CHAMPIONSHIP_ID, 'Asaph Gabriel', null, 'drv_08', now]
  );
}
