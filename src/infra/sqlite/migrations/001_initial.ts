import type { Database } from 'sql.js';
import {
  INITIAL_MASTER_PASSWORD_HASH,
  INITIAL_MASTER_USERNAME,
} from '../../../domain/security';

export const CHAMPIONSHIP_ID = 'champ_formulaclt_2027';
export const CHAMPIONSHIP_CODE = 'FCLT27';
export const MIGRATION_001_VERSION = '002_multichamp_managers';

export const MIGRATION_001_UP = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS championships (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  season_year INTEGER NOT NULL,
  total_stages INTEGER NOT NULL DEFAULT 12,
  scoring_mode TEXT NOT NULL DEFAULT 'pending',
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

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  logo_url TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (championship_id, name)
);

CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  official_name TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  driver_number INTEGER,
  photo_url TEXT,
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (championship_id, official_name)
);

CREATE TABLE IF NOT EXISTS driver_aliases (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  normalized_name TEXT NOT NULL,
  raw_pdf_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (championship_id, normalized_name)
);

CREATE TABLE IF NOT EXISTS managers (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_master INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS championship_managers (
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  manager_id TEXT NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
  PRIMARY KEY (championship_id, manager_id)
);

CREATE TABLE IF NOT EXISTS manager_sessions (
  token TEXT PRIMARY KEY,
  manager_id TEXT NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  stage_id TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('race', 'qualifying', 'heat')),
  track_name TEXT,
  event_date TEXT,
  source_pdf_name TEXT NOT NULL,
  source_pdf_hash TEXT NOT NULL,
  overall_best_lap_raw_name TEXT,
  overall_best_lap_ms INTEGER,
  imported_by_username TEXT,
  imported_at TEXT NOT NULL,
  UNIQUE (stage_id, source_pdf_hash)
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

CREATE TABLE IF NOT EXISTS fan_votes (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  reaction TEXT NOT NULL CHECK (reaction IN ('like', 'favorite')),
  created_at TEXT NOT NULL,
  UNIQUE (driver_id, voter_key, reaction)
);

CREATE TABLE IF NOT EXISTS fan_comments (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES championships(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fan_comment_rate_limits (
  voter_key TEXT PRIMARY KEY,
  last_comment_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS driver_photo_rate_limits (
  voter_key TEXT PRIMARY KEY,
  last_upload_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_teams_champ ON teams(championship_id);
CREATE INDEX IF NOT EXISTS idx_fan_votes_driver ON fan_votes(driver_id, reaction);
CREATE INDEX IF NOT EXISTS idx_fan_comments_champ ON fan_comments(championship_id, created_at);
CREATE INDEX IF NOT EXISTS idx_stages_champ ON stages(championship_id);
CREATE INDEX IF NOT EXISTS idx_drivers_champ ON drivers(championship_id);
CREATE INDEX IF NOT EXISTS idx_aliases_champ ON driver_aliases(championship_id);
CREATE INDEX IF NOT EXISTS idx_sessions_stage ON sessions(stage_id);
CREATE INDEX IF NOT EXISTS idx_results_session ON session_results(session_id);
CREATE INDEX IF NOT EXISTS idx_results_driver ON session_results(driver_id);
`;

export const MIGRATION_001_DOWN = `
PRAGMA foreign_keys = OFF;
DROP INDEX IF EXISTS idx_fan_comments_champ;
DROP INDEX IF EXISTS idx_fan_votes_driver;
DROP INDEX IF EXISTS idx_teams_champ;
DROP INDEX IF EXISTS idx_results_driver;
DROP INDEX IF EXISTS idx_results_session;
DROP INDEX IF EXISTS idx_sessions_stage;
DROP INDEX IF EXISTS idx_aliases_champ;
DROP INDEX IF EXISTS idx_drivers_champ;
DROP INDEX IF EXISTS idx_stages_champ;
DROP TABLE IF EXISTS driver_photo_rate_limits;
DROP TABLE IF EXISTS fan_comment_rate_limits;
DROP TABLE IF EXISTS fan_comments;
DROP TABLE IF EXISTS fan_votes;
DROP TABLE IF EXISTS session_results;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS manager_sessions;
DROP TABLE IF EXISTS championship_managers;
DROP TABLE IF EXISTS managers;
DROP TABLE IF EXISTS driver_aliases;
DROP TABLE IF EXISTS drivers;
DROP TABLE IF EXISTS teams;
DROP TABLE IF EXISTS stages;
DROP TABLE IF EXISTS championships;
DELETE FROM schema_migrations WHERE version = '002_multichamp_managers';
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

  // Migracao aditiva segura para bancos v2 ja existentes no navegador (adiciona colunas em drivers)
  const colStmt = db.prepare('PRAGMA table_info(drivers)');
  const existingCols = new Set<string>();
  while (colStmt.step()) {
    const info = colStmt.getAsObject();
    if (info.name) existingCols.add(String(info.name));
  }
  colStmt.free();
  if (!existingCols.has('driver_number')) {
    db.exec('ALTER TABLE drivers ADD COLUMN driver_number INTEGER;');
  }
  if (!existingCols.has('photo_url')) {
    db.exec('ALTER TABLE drivers ADD COLUMN photo_url TEXT;');
  }
  if (!existingCols.has('team_id')) {
    db.exec('ALTER TABLE drivers ADD COLUMN team_id TEXT REFERENCES teams(id) ON DELETE SET NULL;');
  }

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

  // Seed idempotente do Admin Master
  const masterCheck = db.prepare('SELECT id FROM managers WHERE id = ?');
  masterCheck.bind(['mgr_master']);
  const hasMaster = masterCheck.step();
  masterCheck.free();
  if (!hasMaster) {
    db.run(
      `INSERT INTO managers (id, username, password_hash, is_master, active, created_at)
       VALUES (?, ?, ?, 1, 1, ?)`,
      ['mgr_master', INITIAL_MASTER_USERNAME, INITIAL_MASTER_PASSWORD_HASH, now]
    );
  }

  // Seed idempotente do campeonato Formula CLT 2027
  const champCheck = db.prepare('SELECT id FROM championships WHERE id = ?');
  champCheck.bind([CHAMPIONSHIP_ID]);
  const hasChamp = champCheck.step();
  champCheck.free();
  if (hasChamp) return;

  db.run(
    `INSERT INTO championships (id, code, name, season_year, total_stages, scoring_mode, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [CHAMPIONSHIP_ID, CHAMPIONSHIP_CODE, 'FÓRMULA CLT', 2027, 12, 'pending', now]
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
}
