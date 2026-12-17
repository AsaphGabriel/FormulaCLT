import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { isValidRasterDataUrl } from '../../domain/imageUtils';
import { normalizeName } from '../../domain/matcher';
import type {
  CreateChampionshipInput,
  CreateManagerInput,
  DriverPatch,
  FormulaRepository,
  ImportSessionInput,
  TeamPatch,
  UpdateManagerInput,
} from '../../domain/repositories';
import {
  generateId,
  generateSessionToken,
  hashPassword,
  verifyPassword,
} from '../../domain/security';
import type {
  Championship,
  Driver,
  DriverAlias,
  FanComment,
  FanReaction,
  FanStats,
  ManagerProfile,
  ManagerSession,
  Session,
  SessionResult,
  Stage,
  StageStatus,
  Team,
} from '../../domain/types';
import { normalizeChampionshipCode } from '../../domain/watchlist';
import {
  applyMigration001AndSeed,
  OFFICIAL_MONTHS_2027,
} from './migrations/001_initial';
import { createDefaultStorage, type BinaryStorage } from './storage';

type RowObj = Record<string, SqlValue>;

function queryAll(db: Database, sql: string, params: SqlValue[] = []): RowObj[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: RowObj[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(db: Database, sql: string, params: SqlValue[] = []): RowObj | null {
  const rows = queryAll(db, sql, params);
  return rows[0] ?? null;
}

export class SqliteFormulaRepository implements FormulaRepository {
  readonly backendMode = 'sqlite_local' as const;
  private SQL: SqlJsStatic;
  private db: Database;
  private storage: BinaryStorage;

  private constructor(SQL: SqlJsStatic, db: Database, storage: BinaryStorage) {
    this.SQL = SQL;
    this.db = db;
    this.storage = storage;
  }

  static async create(options?: {
    storage?: BinaryStorage;
    wasmUrl?: string;
  }): Promise<SqliteFormulaRepository> {
    const storage = options?.storage ?? createDefaultStorage();
    const isBrowser = typeof window !== 'undefined';

    const SQL = await initSqlJs(
      isBrowser
        ? {
            locateFile: () => options?.wasmUrl ?? `${import.meta.env.BASE_URL}sql-wasm.wasm`,
          }
        : undefined
    );

    const savedBytes = await storage.load();
    const db = savedBytes ? new SQL.Database(savedBytes) : new SQL.Database();
    db.exec('PRAGMA foreign_keys = ON;');
    applyMigration001AndSeed(db);

    const repo = new SqliteFormulaRepository(SQL, db, storage);
    await repo.persist();
    return repo;
  }

  private async persist(): Promise<void> {
    const bytes = this.db.export();
    await this.storage.save(bytes);
  }

  getRawDatabaseForTests(): Database {
    return this.db;
  }

  private buildManagerProfile(row: RowObj): ManagerProfile {
    const isMaster = Number(row.is_master) === 1;
    const champRows = isMaster
      ? queryAll(this.db, 'SELECT id FROM championships')
      : queryAll(
          this.db,
          'SELECT championship_id AS id FROM championship_managers WHERE manager_id = ?',
          [String(row.id)]
        );
    return {
      id: String(row.id),
      username: String(row.username),
      isMaster,
      active: Number(row.active) === 1,
      championshipIds: champRows.map((c) => String(c.id)),
      createdAt: String(row.created_at),
    };
  }

  private requireManager(token: string): ManagerProfile {
    const row = queryOne(
      this.db,
      `SELECT m.*
       FROM manager_sessions s
       JOIN managers m ON m.id = s.manager_id
       WHERE s.token = ? AND s.expires_at > ? AND m.active = 1`,
      [token, new Date().toISOString()]
    );
    if (!row) {
      throw new Error('Sessão de gerenciador inválida ou expirada.');
    }
    return this.buildManagerProfile(row);
  }

  private assertCanManage(token: string, championshipId: string): ManagerProfile {
    const mgr = this.requireManager(token);
    if (mgr.isMaster) return mgr;
    if (!mgr.championshipIds.includes(championshipId)) {
      throw new Error('Sem permissão para editar este campeonato.');
    }
    return mgr;
  }

  async loginManager(username: string, password: string): Promise<ManagerSession> {
    const cleanUser = username.trim().toLowerCase();
    const row = queryOne(
      this.db,
      'SELECT * FROM managers WHERE lower(username) = ? AND active = 1',
      [cleanUser]
    );
    if (!row) {
      throw new Error('Usuário ou senha inválidos.');
    }

    const ok = await verifyPassword(password, String(row.password_hash));
    if (!ok) {
      throw new Error('Usuário ou senha inválidos.');
    }

    // Limpeza automatica de sessoes expiradas (M08)
    this.db.run('DELETE FROM manager_sessions WHERE expires_at <= ?', [new Date().toISOString()]);

    const token = generateSessionToken();
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    this.db.run(
      'INSERT INTO manager_sessions (token, manager_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      [token, String(row.id), now.toISOString(), expires.toISOString()]
    );
    await this.persist();
    return { token, manager: this.buildManagerProfile(row) };
  }

  async whoamiManager(token: string): Promise<ManagerProfile | null> {
    try {
      return this.requireManager(token);
    } catch {
      return null;
    }
  }

  async logoutManager(token: string): Promise<void> {
    this.db.run('DELETE FROM manager_sessions WHERE token = ?', [token]);
    await this.persist();
  }

  async changeOwnPassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const mgr = this.requireManager(token);
    if (newPassword.trim().length < 6) {
      throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
    }
    const row = queryOne(this.db, 'SELECT password_hash FROM managers WHERE id = ?', [mgr.id]);
    if (!row || !(await verifyPassword(currentPassword, String(row.password_hash)))) {
      throw new Error('Senha atual incorreta.');
    }
    const newHash = await hashPassword(newPassword);
    this.db.run('UPDATE managers SET password_hash = ? WHERE id = ?', [newHash, mgr.id]);
    await this.persist();
  }

  async listManagers(token: string): Promise<ManagerProfile[]> {
    const mgr = this.requireManager(token);
    if (!mgr.isMaster) {
      throw new Error('Apenas o Admin Master pode gerenciar usuários.');
    }
    const rows = queryAll(this.db, 'SELECT * FROM managers ORDER BY created_at ASC');
    return rows.map((r) => this.buildManagerProfile(r));
  }

  async createManager(token: string, input: CreateManagerInput): Promise<ManagerProfile> {
    const mgr = this.requireManager(token);
    if (!mgr.isMaster) {
      throw new Error('Apenas o Admin Master pode criar gerenciadores.');
    }
    const cleanUser = input.username.trim().toLowerCase();
    if (cleanUser.length < 3 || input.password.trim().length < 6) {
      throw new Error('Usuário (mín. 3) e senha (mín. 6) são obrigatórios.');
    }

    const id = generateId('mgr');
    const now = new Date().toISOString();
    const hash = await hashPassword(input.password);
    this.db.run(
      `INSERT INTO managers (id, username, password_hash, is_master, active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [id, cleanUser, hash, input.isMaster ? 1 : 0, now]
    );

    for (const cid of input.championshipIds) {
      this.db.run(
        'INSERT OR IGNORE INTO championship_managers (championship_id, manager_id) VALUES (?, ?)',
        [cid, id]
      );
    }

    await this.persist();
    const created = queryOne(this.db, 'SELECT * FROM managers WHERE id = ?', [id]);
    return this.buildManagerProfile(created!);
  }

  async updateManager(token: string, input: UpdateManagerInput): Promise<void> {
    const mgr = this.requireManager(token);
    if (!mgr.isMaster) {
      throw new Error('Apenas o Admin Master pode alterar gerenciadores.');
    }

    if (input.active !== undefined) {
      this.db.run('UPDATE managers SET active = ? WHERE id = ?', [
        input.active ? 1 : 0,
        input.managerId,
      ]);
    }
    if (input.newPassword && input.newPassword.trim().length >= 6) {
      const hash = await hashPassword(input.newPassword);
      this.db.run('UPDATE managers SET password_hash = ? WHERE id = ?', [hash, input.managerId]);
    }
    if (input.championshipIds !== undefined) {
      this.db.run('DELETE FROM championship_managers WHERE manager_id = ?', [input.managerId]);
      for (const cid of input.championshipIds) {
        this.db.run(
          'INSERT OR IGNORE INTO championship_managers (championship_id, manager_id) VALUES (?, ?)',
          [cid, input.managerId]
        );
      }
    }
    await this.persist();
  }

  async createChampionship(token: string, input: CreateChampionshipInput): Promise<Championship> {
    const mgr = this.requireManager(token);
    if (!mgr.isMaster) {
      throw new Error('Apenas o Admin Master pode criar novos campeonatos.');
    }

    const code = normalizeChampionshipCode(input.code);
    if (code.length < 3) {
      throw new Error('Código do campeonato deve ter ao menos 3 caracteres.');
    }
    const name = input.name.trim().toUpperCase();
    if (!name) throw new Error('Informe o nome do campeonato.');

    const totalStages = Math.max(1, Math.min(24, input.totalStages));
    const id = generateId('champ');
    const now = new Date().toISOString();

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.run(
        `INSERT INTO championships (id, code, name, season_year, total_stages, scoring_mode, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
        [id, code, name, input.seasonYear, totalStages, now]
      );

      for (let i = 1; i <= totalStages; i += 1) {
        this.db.run(
          `INSERT INTO stages (id, championship_id, stage_number, name, month_label, scheduled_date, status)
           VALUES (?, ?, ?, ?, ?, NULL, 'scheduled')`,
          [
            `${id}_stg_${String(i).padStart(2, '0')}`,
            id,
            i,
            `ETAPA ${i}`,
            OFFICIAL_MONTHS_2027[i - 1] ?? `ETAPA ${i}`,
          ]
        );
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    await this.persist();
    return {
      id,
      code,
      name,
      seasonYear: input.seasonYear,
      totalStages,
      scoringMode: 'pending',
      createdAt: now,
    };
  }

  private mapChampionship(r: RowObj): Championship {
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      seasonYear: Number(r.season_year),
      totalStages: Number(r.total_stages),
      scoringMode: String(r.scoring_mode) as Championship['scoringMode'],
      createdAt: String(r.created_at),
    };
  }

  async listAllChampionships(): Promise<Championship[]> {
    const rows = queryAll(this.db, 'SELECT * FROM championships ORDER BY created_at ASC');
    return rows.map((r) => this.mapChampionship(r));
  }

  async listChampionshipsByCodes(codes: string[]): Promise<Championship[]> {
    const clean = codes.map(normalizeChampionshipCode).filter(Boolean);
    if (clean.length === 0) return [];
    const placeholders = clean.map(() => '?').join(', ');
    const rows = queryAll(
      this.db,
      `SELECT * FROM championships WHERE upper(code) IN (${placeholders}) ORDER BY created_at ASC`,
      clean
    );
    return rows.map((r) => this.mapChampionship(r));
  }

  async findChampionshipByCode(code: string): Promise<Championship | null> {
    const clean = normalizeChampionshipCode(code);
    if (!clean) return null;
    const row = queryOne(this.db, 'SELECT * FROM championships WHERE upper(code) = ?', [clean]);
    return row ? this.mapChampionship(row) : null;
  }

  async listStages(championshipId: string): Promise<Stage[]> {
    const rows = queryAll(
      this.db,
      `SELECT s.*, COUNT(sess.id) AS session_count
       FROM stages s
       LEFT JOIN sessions sess ON sess.stage_id = s.id
       WHERE s.championship_id = ?
       GROUP BY s.id
       ORDER BY s.stage_number ASC`,
      [championshipId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      stageNumber: Number(r.stage_number),
      name: String(r.name),
      monthLabel: String(r.month_label),
      scheduledDate: r.scheduled_date ? String(r.scheduled_date) : null,
      status: String(r.status) as StageStatus,
      sessionCount: Number(r.session_count ?? 0),
    }));
  }

  async updateStage(
    token: string,
    stageId: string,
    patch: { status?: StageStatus; scheduledDate?: string | null }
  ): Promise<void> {
    const existing = queryOne(this.db, 'SELECT * FROM stages WHERE id = ?', [stageId]);
    if (!existing) throw new Error('Etapa não encontrada.');
    this.assertCanManage(token, String(existing.championship_id));

    const nextStatus = patch.status ?? (String(existing.status) as StageStatus);
    const nextDate =
      patch.scheduledDate !== undefined
        ? patch.scheduledDate?.trim() || null
        : existing.scheduled_date
        ? String(existing.scheduled_date)
        : null;

    this.db.run('UPDATE stages SET status = ?, scheduled_date = ? WHERE id = ?', [
      nextStatus,
      nextDate,
      stageId,
    ]);
    await this.persist();
  }

  async listTeams(championshipId: string): Promise<Team[]> {
    const rows = queryAll(
      this.db,
      'SELECT * FROM teams WHERE championship_id = ? ORDER BY name ASC',
      [championshipId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      name: String(r.name),
      accentColor: String(r.accent_color),
      logoUrl: r.logo_url ? String(r.logo_url) : null,
      createdAt: String(r.created_at),
    }));
  }

  async createTeam(
    token: string,
    championshipId: string,
    input: { name: string; accentColor: string; logoUrl?: string | null }
  ): Promise<Team> {
    this.assertCanManage(token, championshipId);
    const cleanName = input.name.trim().toUpperCase();
    if (!cleanName) throw new Error('Informe o nome da escuderia.');
    const id = generateId('tm');
    const now = new Date().toISOString();
    this.db.run(
      `INSERT INTO teams (id, championship_id, name, accent_color, logo_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, championshipId, cleanName, input.accentColor, input.logoUrl ?? null, now]
    );
    await this.persist();
    return {
      id,
      championshipId,
      name: cleanName,
      accentColor: input.accentColor,
      logoUrl: input.logoUrl ?? null,
      createdAt: now,
    };
  }

  async updateTeam(token: string, teamId: string, patch: TeamPatch): Promise<void> {
    const existing = queryOne(this.db, 'SELECT * FROM teams WHERE id = ?', [teamId]);
    if (!existing) throw new Error('Escuderia não encontrada.');
    this.assertCanManage(token, String(existing.championship_id));

    const name =
      patch.name !== undefined ? patch.name.trim().toUpperCase() : String(existing.name);
    const accentColor = patch.accentColor ?? String(existing.accent_color);
    const logoUrl =
      patch.logoUrl !== undefined
        ? patch.logoUrl
        : existing.logo_url
        ? String(existing.logo_url)
        : null;

    this.db.run('UPDATE teams SET name = ?, accent_color = ?, logo_url = ? WHERE id = ?', [
      name,
      accentColor,
      logoUrl,
      teamId,
    ]);
    await this.persist();
  }

  async deleteTeam(token: string, teamId: string): Promise<void> {
    const existing = queryOne(this.db, 'SELECT championship_id FROM teams WHERE id = ?', [teamId]);
    if (!existing) return;
    this.assertCanManage(token, String(existing.championship_id));
    this.db.run('UPDATE drivers SET team_id = NULL WHERE team_id = ?', [teamId]);
    this.db.run('DELETE FROM teams WHERE id = ?', [teamId]);
    await this.persist();
  }

  async listDrivers(championshipId: string, includeInactive = false): Promise<Driver[]> {
    const sql = includeInactive
      ? 'SELECT * FROM drivers WHERE championship_id = ? ORDER BY rowid ASC'
      : 'SELECT * FROM drivers WHERE championship_id = ? AND active = 1 ORDER BY rowid ASC';
    const rows = queryAll(this.db, sql, [championshipId]);
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      officialName: String(r.official_name),
      accentColor: String(r.accent_color),
      driverNumber: r.driver_number !== null && r.driver_number !== undefined ? Number(r.driver_number) : null,
      photoUrl: r.photo_url ? String(r.photo_url) : null,
      teamId: r.team_id ? String(r.team_id) : null,
      active: Number(r.active) === 1,
      createdAt: String(r.created_at),
    }));
  }

  async createDriver(
    token: string,
    championshipId: string,
    officialName: string,
    accentColor: string,
    extra?: { driverNumber?: number | null; photoUrl?: string | null; teamId?: string | null }
  ): Promise<Driver> {
    this.assertCanManage(token, championshipId);
    const cleanName = officialName.trim().toUpperCase();
    if (!cleanName) throw new Error('Informe o nome oficial do piloto.');

    const id = generateId('drv');
    const now = new Date().toISOString();
    const driverNumber = extra?.driverNumber ?? null;
    const photoUrl = extra?.photoUrl ?? null;
    const teamId = extra?.teamId ?? null;

    this.db.run(
      `INSERT INTO drivers (id, championship_id, official_name, accent_color, driver_number, photo_url, team_id, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [id, championshipId, cleanName, accentColor, driverNumber, photoUrl, teamId, now]
    );
    await this.persist();
    return {
      id,
      championshipId,
      officialName: cleanName,
      accentColor,
      driverNumber,
      photoUrl,
      teamId,
      active: true,
      createdAt: now,
    };
  }

  async updateDriver(token: string, driverId: string, patch: DriverPatch): Promise<void> {
    const existing = queryOne(this.db, 'SELECT * FROM drivers WHERE id = ?', [driverId]);
    if (!existing) throw new Error('Piloto não encontrado.');
    this.assertCanManage(token, String(existing.championship_id));

    const officialName =
      patch.officialName !== undefined
        ? patch.officialName.trim().toUpperCase()
        : String(existing.official_name);
    const accentColor = patch.accentColor ?? String(existing.accent_color);
    const driverNumber =
      patch.driverNumber !== undefined
        ? patch.driverNumber
        : existing.driver_number !== null && existing.driver_number !== undefined
        ? Number(existing.driver_number)
        : null;
    const photoUrl =
      patch.photoUrl !== undefined
        ? patch.photoUrl
        : existing.photo_url
        ? String(existing.photo_url)
        : null;
    const teamId =
      patch.teamId !== undefined
        ? patch.teamId
        : existing.team_id
        ? String(existing.team_id)
        : null;
    const active = patch.active !== undefined ? (patch.active ? 1 : 0) : Number(existing.active);

    this.db.run(
      `UPDATE drivers
       SET official_name = ?, accent_color = ?, driver_number = ?, photo_url = ?, team_id = ?, active = ?
       WHERE id = ?`,
      [officialName, accentColor, driverNumber, photoUrl, teamId, active, driverId]
    );
    await this.persist();
  }

  async uploadPublicDriverPhoto(
    driverId: string,
    voterKey: string,
    photoDataUrl: string
  ): Promise<void> {
    if (!isValidRasterDataUrl(photoDataUrl)) {
      throw new Error('Imagem inválida ou acima do limite permitido (PNG/JPG/WEBP até 120 KB comprimida).');
    }
    const existing = queryOne(this.db, 'SELECT id FROM drivers WHERE id = ? AND active = 1', [
      driverId,
    ]);
    if (!existing) throw new Error('Piloto não encontrado ou inativo.');

    const rate = queryOne(
      this.db,
      'SELECT last_upload_at FROM driver_photo_rate_limits WHERE voter_key = ?',
      [voterKey]
    );
    const now = Date.now();
    if (rate?.last_upload_at) {
      const diffMs = now - new Date(String(rate.last_upload_at)).getTime();
      if (diffMs < 60_000) {
        const waitSec = Math.ceil((60_000 - diffMs) / 1000);
        throw new Error(`Aguarde ${waitSec}s antes de enviar outra foto.`);
      }
    }

    const nowIso = new Date(now).toISOString();
    this.db.run(
      `INSERT INTO driver_photo_rate_limits (voter_key, last_upload_at) VALUES (?, ?)
       ON CONFLICT(voter_key) DO UPDATE SET last_upload_at = excluded.last_upload_at`,
      [voterKey, nowIso]
    );
    this.db.run('UPDATE drivers SET photo_url = ? WHERE id = ?', [photoDataUrl.trim(), driverId]);
    await this.persist();
  }

  async deleteDriver(token: string, driverId: string): Promise<void> {
    const existing = queryOne(this.db, 'SELECT * FROM drivers WHERE id = ?', [driverId]);
    if (!existing) throw new Error('Piloto não encontrado.');
    this.assertCanManage(token, String(existing.championship_id));

    const hasResults = queryOne(
      this.db,
      'SELECT id FROM session_results WHERE driver_id = ? LIMIT 1',
      [driverId]
    );
    if (hasResults) {
      throw new Error('Este piloto já possui corridas registradas. Desative-o em vez de excluir.');
    }

    this.db.run('DELETE FROM drivers WHERE id = ?', [driverId]);
    await this.persist();
  }

  async listAliases(championshipId: string): Promise<DriverAlias[]> {
    const rows = queryAll(
      this.db,
      'SELECT * FROM driver_aliases WHERE championship_id = ? ORDER BY created_at DESC',
      [championshipId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      driverId: String(r.driver_id),
      normalizedName: String(r.normalized_name),
      rawPdfName: String(r.raw_pdf_name),
      createdAt: String(r.created_at),
    }));
  }

  async upsertAlias(
    token: string,
    championshipId: string,
    driverId: string,
    rawPdfName: string
  ): Promise<DriverAlias> {
    this.assertCanManage(token, championshipId);
    const normalizedName = normalizeName(rawPdfName);
    if (!normalizedName) throw new Error('Apelido inválido.');

    const existing = queryOne(
      this.db,
      'SELECT * FROM driver_aliases WHERE championship_id = ? AND normalized_name = ?',
      [championshipId, normalizedName]
    );
    const now = new Date().toISOString();

    if (existing) {
      this.db.run(
        'UPDATE driver_aliases SET driver_id = ?, raw_pdf_name = ? WHERE id = ?',
        [driverId, rawPdfName.trim(), String(existing.id)]
      );
      await this.persist();
      return {
        id: String(existing.id),
        championshipId,
        driverId,
        normalizedName,
        rawPdfName: rawPdfName.trim(),
        createdAt: String(existing.created_at),
      };
    }

    const id = generateId('ali');
    this.db.run(
      `INSERT INTO driver_aliases (id, championship_id, driver_id, normalized_name, raw_pdf_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, championshipId, driverId, normalizedName, rawPdfName.trim(), now]
    );
    await this.persist();
    return {
      id,
      championshipId,
      driverId,
      normalizedName,
      rawPdfName: rawPdfName.trim(),
      createdAt: now,
    };
  }

  async deleteAlias(token: string, aliasId: string): Promise<void> {
    const existing = queryOne(this.db, 'SELECT championship_id FROM driver_aliases WHERE id = ?', [
      aliasId,
    ]);
    if (!existing) return;
    this.assertCanManage(token, String(existing.championship_id));
    this.db.run('DELETE FROM driver_aliases WHERE id = ?', [aliasId]);
    await this.persist();
  }

  async listSessions(championshipId: string, stageId?: string): Promise<Session[]> {
    const rows = stageId
      ? queryAll(
          this.db,
          'SELECT * FROM sessions WHERE stage_id = ? ORDER BY imported_at DESC',
          [stageId]
        )
      : queryAll(
          this.db,
          `SELECT sess.*
           FROM sessions sess
           JOIN stages st ON st.id = sess.stage_id
           WHERE st.championship_id = ?
           ORDER BY sess.imported_at DESC`,
          [championshipId]
        );

    return rows.map((r) => ({
      id: String(r.id),
      stageId: String(r.stage_id),
      title: String(r.title),
      sessionType: String(r.session_type) as Session['sessionType'],
      trackName: r.track_name ? String(r.track_name) : null,
      eventDate: r.event_date ? String(r.event_date) : null,
      sourcePdfName: String(r.source_pdf_name),
      sourcePdfHash: String(r.source_pdf_hash),
      overallBestLapRawName: r.overall_best_lap_raw_name
        ? String(r.overall_best_lap_raw_name)
        : null,
      overallBestLapMs: r.overall_best_lap_ms !== null ? Number(r.overall_best_lap_ms) : null,
      importedByUsername: r.imported_by_username ? String(r.imported_by_username) : null,
      importedAt: String(r.imported_at),
    }));
  }

  private mapResultRow(r: RowObj): SessionResult {
    return {
      id: String(r.id),
      sessionId: String(r.session_id),
      driverId: r.driver_id ? String(r.driver_id) : null,
      rawName: String(r.raw_name),
      isOfficialDriver: Number(r.is_official_driver) === 1,
      positionRaw: String(r.position_raw),
      positionNum: r.position_num !== null ? Number(r.position_num) : null,
      isNc: Number(r.is_nc) === 1,
      kartNumber: r.kart_number !== null ? Number(r.kart_number) : null,
      bestLapNum: r.best_lap_num !== null ? Number(r.best_lap_num) : null,
      bestLapMs: r.best_lap_ms !== null ? Number(r.best_lap_ms) : null,
      totalTimeMs: r.total_time_ms !== null ? Number(r.total_time_ms) : null,
      gapRaw: r.gap_raw ? String(r.gap_raw) : null,
      intervalRaw: r.interval_raw ? String(r.interval_raw) : null,
      lastLapMs: r.last_lap_ms !== null ? Number(r.last_lap_ms) : null,
      totalLaps: r.total_laps !== null ? Number(r.total_laps) : null,
      avgSpeedKmh: r.avg_speed_kmh !== null ? Number(r.avg_speed_kmh) : null,
      uf: r.uf ? String(r.uf) : null,
      isOverallBestLap: Number(r.is_overall_best_lap) === 1,
      pointsAwarded: Number(r.points_awarded ?? 0),
    };
  }

  async getSessionResults(sessionId: string): Promise<SessionResult[]> {
    const rows = queryAll(
      this.db,
      `SELECT * FROM session_results
       WHERE session_id = ?
       ORDER BY is_nc ASC, COALESCE(position_num, 9999) ASC, rowid ASC`,
      [sessionId]
    );
    return rows.map((r) => this.mapResultRow(r));
  }

  async listAllResults(championshipId: string): Promise<SessionResult[]> {
    const rows = queryAll(
      this.db,
      `SELECT res.*
       FROM session_results res
       JOIN sessions sess ON sess.id = res.session_id
       JOIN stages st ON st.id = sess.stage_id
       WHERE st.championship_id = ?`,
      [championshipId]
    );
    return rows.map((r) => this.mapResultRow(r));
  }

  async hasSessionWithHash(stageId: string, pdfHash: string): Promise<boolean> {
    const row = queryOne(
      this.db,
      'SELECT id FROM sessions WHERE stage_id = ? AND source_pdf_hash = ?',
      [stageId, pdfHash]
    );
    return row !== null;
  }

  async importSession(token: string, input: ImportSessionInput): Promise<Session> {
    const stageRow = queryOne(this.db, 'SELECT championship_id FROM stages WHERE id = ?', [
      input.stageId,
    ]);
    if (!stageRow) throw new Error('Etapa não encontrada.');
    const championshipId = String(stageRow.championship_id);
    const mgr = this.assertCanManage(token, championshipId);

    const duplicate = await this.hasSessionWithHash(input.stageId, input.parsed.sourcePdfHash);
    if (duplicate) {
      throw new Error('Este arquivo PDF já foi importado nesta etapa (hash SHA-256 duplicado).');
    }

    const sessionId = generateId('ses');
    const now = new Date().toISOString();

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.run(
        `INSERT INTO sessions (
          id, stage_id, title, session_type, track_name, event_date,
          source_pdf_name, source_pdf_hash, overall_best_lap_raw_name,
          overall_best_lap_ms, imported_by_username, imported_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sessionId,
          input.stageId,
          input.parsed.title,
          input.parsed.sessionType,
          input.parsed.trackName,
          input.parsed.eventDate,
          input.parsed.sourcePdfName,
          input.parsed.sourcePdfHash,
          input.parsed.overallBestLapRawName,
          input.parsed.overallBestLapMs,
          mgr.username,
          now,
        ]
      );

      for (const item of input.resolvedRows) {
        const resId = generateId('res');
        const r = item.row;
        this.db.run(
          `INSERT INTO session_results (
            id, session_id, driver_id, raw_name, is_official_driver,
            position_raw, position_num, is_nc, kart_number, best_lap_num,
            best_lap_ms, total_time_ms, gap_raw, interval_raw, last_lap_ms,
            total_laps, avg_speed_kmh, uf, is_overall_best_lap, points_awarded
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [
            resId,
            sessionId,
            item.driverId,
            r.rawName,
            item.isOfficialDriver ? 1 : 0,
            r.positionRaw,
            r.positionNum,
            r.isNc ? 1 : 0,
            r.kartNumber,
            r.bestLapNum,
            r.bestLapMs,
            r.totalTimeMs,
            r.gapRaw,
            r.intervalRaw,
            r.lastLapMs,
            r.totalLaps,
            r.avgSpeedKmh,
            r.uf,
            r.isOverallBestLap ? 1 : 0,
          ]
        );

        if (item.saveAlias && item.driverId) {
          const normalized = normalizeName(r.rawName);
          if (normalized) {
            const existingAlias = queryOne(
              this.db,
              'SELECT id FROM driver_aliases WHERE championship_id = ? AND normalized_name = ?',
              [championshipId, normalized]
            );
            if (existingAlias) {
              this.db.run(
                'UPDATE driver_aliases SET driver_id = ?, raw_pdf_name = ? WHERE id = ?',
                [item.driverId, r.rawName.trim(), String(existingAlias.id)]
              );
            } else {
              this.db.run(
                `INSERT INTO driver_aliases (id, championship_id, driver_id, normalized_name, raw_pdf_name, created_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [generateId('ali'), championshipId, item.driverId, normalized, r.rawName.trim(), now]
              );
            }
          }
        }
      }

      this.db.run("UPDATE stages SET status = 'completed' WHERE id = ?", [input.stageId]);
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    await this.persist();
    return {
      id: sessionId,
      stageId: input.stageId,
      title: input.parsed.title,
      sessionType: input.parsed.sessionType,
      trackName: input.parsed.trackName,
      eventDate: input.parsed.eventDate,
      sourcePdfName: input.parsed.sourcePdfName,
      sourcePdfHash: input.parsed.sourcePdfHash,
      overallBestLapRawName: input.parsed.overallBestLapRawName,
      overallBestLapMs: input.parsed.overallBestLapMs,
      importedByUsername: mgr.username,
      importedAt: now,
    };
  }

  async updateResultDriver(
    token: string,
    resultId: string,
    driverId: string | null,
    saveAlias: boolean
  ): Promise<void> {
    const row = queryOne(
      this.db,
      `SELECT r.raw_name, st.championship_id
       FROM session_results r
       JOIN sessions s ON s.id = r.session_id
       JOIN stages st ON st.id = s.stage_id
       WHERE r.id = ?`,
      [resultId]
    );
    if (!row) throw new Error('Resultado não encontrado.');
    const championshipId = String(row.championship_id);
    this.assertCanManage(token, championshipId);

    this.db.run(
      'UPDATE session_results SET driver_id = ?, is_official_driver = ? WHERE id = ?',
      [driverId, driverId ? 1 : 0, resultId]
    );

    if (saveAlias && driverId) {
      const rawName = String(row.raw_name);
      const normalized = normalizeName(rawName);
      if (normalized) {
        const existingAlias = queryOne(
          this.db,
          'SELECT id FROM driver_aliases WHERE championship_id = ? AND normalized_name = ?',
          [championshipId, normalized]
        );
        if (existingAlias) {
          this.db.run('UPDATE driver_aliases SET driver_id = ?, raw_pdf_name = ? WHERE id = ?', [
            driverId,
            rawName.trim(),
            String(existingAlias.id),
          ]);
        } else {
          this.db.run(
            `INSERT INTO driver_aliases (id, championship_id, driver_id, normalized_name, raw_pdf_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              generateId('ali'),
              championshipId,
              driverId,
              normalized,
              rawName.trim(),
              new Date().toISOString(),
            ]
          );
        }
      }
    }
    await this.persist();
  }

  async deleteSession(token: string, sessionId: string): Promise<void> {
    const sess = queryOne(
      this.db,
      `SELECT s.stage_id, st.championship_id
       FROM sessions s JOIN stages st ON st.id = s.stage_id
       WHERE s.id = ?`,
      [sessionId]
    );
    if (!sess) return;
    this.assertCanManage(token, String(sess.championship_id));

    this.db.run('DELETE FROM sessions WHERE id = ?', [sessionId]);
    const remaining = queryOne(
      this.db,
      'SELECT COUNT(*) AS cnt FROM sessions WHERE stage_id = ?',
      [String(sess.stage_id)]
    );
    if (Number(remaining?.cnt ?? 0) === 0) {
      this.db.run("UPDATE stages SET status = 'scheduled' WHERE id = ?", [String(sess.stage_id)]);
    }
    await this.persist();
  }

  async getFanStats(championshipId: string, voterKey: string): Promise<FanStats[]> {
    const drivers = await this.listDrivers(championshipId, false);
    const voteRows = queryAll(
      this.db,
      'SELECT driver_id, voter_key, reaction FROM fan_votes WHERE championship_id = ?',
      [championshipId]
    );

    const map = new Map<string, FanStats>();
    for (const d of drivers) {
      map.set(d.id, {
        driverId: d.id,
        likes: 0,
        favorites: 0,
        viewerLiked: false,
        viewerFavorited: false,
      });
    }

    for (const v of voteRows) {
      const entry = map.get(String(v.driver_id));
      if (!entry) continue;
      if (v.reaction === 'like') {
        entry.likes += 1;
        if (String(v.voter_key) === voterKey) entry.viewerLiked = true;
      } else if (v.reaction === 'favorite') {
        entry.favorites += 1;
        if (String(v.voter_key) === voterKey) entry.viewerFavorited = true;
      }
    }
    return Array.from(map.values());
  }

  async toggleFanVote(
    championshipId: string,
    driverId: string,
    voterKey: string,
    reaction: FanReaction
  ): Promise<boolean> {
    const existing = queryOne(
      this.db,
      'SELECT id FROM fan_votes WHERE driver_id = ? AND voter_key = ? AND reaction = ?',
      [driverId, voterKey, reaction]
    );
    if (existing) {
      this.db.run('DELETE FROM fan_votes WHERE id = ?', [String(existing.id)]);
      await this.persist();
      return false;
    }
    this.db.run(
      `INSERT INTO fan_votes (id, championship_id, driver_id, voter_key, reaction, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [generateId('fv'), championshipId, driverId, voterKey, reaction, new Date().toISOString()]
    );
    await this.persist();
    return true;
  }

  async listFanComments(championshipId: string, driverId?: string): Promise<FanComment[]> {
    const rows = driverId
      ? queryAll(
          this.db,
          'SELECT * FROM fan_comments WHERE championship_id = ? AND driver_id = ? ORDER BY created_at DESC',
          [championshipId, driverId]
        )
      : queryAll(
          this.db,
          'SELECT * FROM fan_comments WHERE championship_id = ? ORDER BY created_at DESC',
          [championshipId]
        );
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      driverId: String(r.driver_id),
      displayName: String(r.display_name),
      body: String(r.body),
      createdAt: String(r.created_at),
    }));
  }

  async submitFanComment(
    championshipId: string,
    driverId: string,
    voterKey: string,
    displayName: string,
    body: string
  ): Promise<FanComment> {
    const cleanName = displayName.replace(/\s+/g, ' ').trim();
    const cleanBody = body.trim();
    if (cleanName.length < 2 || cleanName.length > 60) {
      throw new Error('Informe seu nome ou apelido (entre 2 e 60 caracteres).');
    }
    if (cleanBody.length < 3 || cleanBody.length > 400) {
      throw new Error('O comentário deve ter entre 3 e 400 caracteres.');
    }

    const rate = queryOne(
      this.db,
      'SELECT last_comment_at FROM fan_comment_rate_limits WHERE voter_key = ?',
      [voterKey]
    );
    const now = Date.now();
    if (rate?.last_comment_at) {
      const diffMs = now - new Date(String(rate.last_comment_at)).getTime();
      if (diffMs < 30_000) {
        const waitSec = Math.ceil((30_000 - diffMs) / 1000);
        throw new Error(`Aguarde ${waitSec}s antes de enviar outro comentário.`);
      }
    }

    const nowIso = new Date(now).toISOString();
    const id = generateId('fc');
    this.db.run(
      `INSERT INTO fan_comment_rate_limits (voter_key, last_comment_at) VALUES (?, ?)
       ON CONFLICT(voter_key) DO UPDATE SET last_comment_at = excluded.last_comment_at`,
      [voterKey, nowIso]
    );
    this.db.run(
      `INSERT INTO fan_comments (id, championship_id, driver_id, display_name, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, championshipId, driverId, cleanName, cleanBody, nowIso]
    );
    await this.persist();
    return {
      id,
      championshipId,
      driverId,
      displayName: cleanName,
      body: cleanBody,
      createdAt: nowIso,
    };
  }

  async deleteFanComment(token: string, commentId: string): Promise<void> {
    const row = queryOne(this.db, 'SELECT championship_id FROM fan_comments WHERE id = ?', [
      commentId,
    ]);
    if (!row) return;
    this.assertCanManage(token, String(row.championship_id));
    this.db.run('DELETE FROM fan_comments WHERE id = ?', [commentId]);
    await this.persist();
  }

  async exportSqliteBytes(): Promise<Uint8Array> {
    return this.db.export();
  }

  async importSqliteBytes(bytes: Uint8Array): Promise<void> {
    const candidate = new this.SQL.Database(bytes);
    try {
      const check = queryOne(
        candidate,
        "SELECT name FROM sqlite_master WHERE type='table' AND name='championships'"
      );
      if (!check) {
        throw new Error('Arquivo .sqlite inválido ou não pertence ao FormulaCLT.');
      }
      candidate.exec('PRAGMA foreign_keys = ON;');
      applyMigration001AndSeed(candidate);
      this.db.close();
      this.db = candidate;
      await this.persist();
    } catch (err) {
      candidate.close();
      throw err;
    }
  }

  async exportJsonSnapshot(championshipId: string): Promise<string> {
    const [championships, stages, drivers, aliases, sessions, results] = await Promise.all([
      this.listAllChampionships(),
      this.listStages(championshipId),
      this.listDrivers(championshipId, true),
      this.listAliases(championshipId),
      this.listSessions(championshipId),
      this.listAllResults(championshipId),
    ]);

    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: '002_multichamp_managers',
        championship: championships.find((c) => c.id === championshipId) ?? null,
        stages,
        drivers,
        aliases,
        sessions,
        results,
      },
      null,
      2
    );
  }

  async resetToFactorySeed(): Promise<void> {
    this.db.close();
    await this.storage.clear();
    this.db = new this.SQL.Database();
    this.db.exec('PRAGMA foreign_keys = ON;');
    applyMigration001AndSeed(this.db);
    await this.persist();
  }
}
