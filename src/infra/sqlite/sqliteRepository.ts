import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { normalizeName } from '../../domain/matcher';
import type { FormulaRepository, ImportSessionInput } from '../../domain/repositories';
import { generateId, generateInviteToken } from '../../domain/security';
import type {
  Championship,
  Driver,
  DriverAlias,
  GroupInvite,
  GroupMember,
  Role,
  Session,
  SessionResult,
  Stage,
  StageStatus,
} from '../../domain/types';
import { applyMigration001AndSeed, CHAMPIONSHIP_ID } from './migrations/001_initial';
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

  async getChampionship(): Promise<Championship> {
    const row = queryOne(this.db, 'SELECT * FROM championships WHERE id = ?', [CHAMPIONSHIP_ID]);
    if (!row) throw new Error('Campeonato não encontrado no banco local.');
    return {
      id: String(row.id),
      name: String(row.name),
      seasonYear: Number(row.season_year),
      totalStages: Number(row.total_stages),
      scoringMode: String(row.scoring_mode) as Championship['scoringMode'],
      organizerPinHash: String(row.organizer_pin_hash),
      createdAt: String(row.created_at),
    };
  }

  async updateOrganizerPinHash(newPinHash: string): Promise<void> {
    this.db.run('UPDATE championships SET organizer_pin_hash = ? WHERE id = ?', [
      newPinHash,
      CHAMPIONSHIP_ID,
    ]);
    await this.persist();
  }

  async listStages(): Promise<Stage[]> {
    const rows = queryAll(
      this.db,
      `SELECT s.*, COUNT(sess.id) AS session_count
       FROM stages s
       LEFT JOIN sessions sess ON sess.stage_id = s.id
       WHERE s.championship_id = ?
       GROUP BY s.id
       ORDER BY s.stage_number ASC`,
      [CHAMPIONSHIP_ID]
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

  async updateStageStatus(
    stageId: string,
    status: StageStatus,
    scheduledDate?: string | null
  ): Promise<void> {
    if (scheduledDate !== undefined) {
      this.db.run('UPDATE stages SET status = ?, scheduled_date = ? WHERE id = ?', [
        status,
        scheduledDate,
        stageId,
      ]);
    } else {
      this.db.run('UPDATE stages SET status = ? WHERE id = ?', [status, stageId]);
    }
    await this.persist();
  }

  async listDrivers(includeInactive = false): Promise<Driver[]> {
    const sql = includeInactive
      ? 'SELECT * FROM drivers WHERE championship_id = ? ORDER BY rowid ASC'
      : 'SELECT * FROM drivers WHERE championship_id = ? AND active = 1 ORDER BY rowid ASC';
    const rows = queryAll(this.db, sql, [CHAMPIONSHIP_ID]);
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      officialName: String(r.official_name),
      accentColor: String(r.accent_color),
      active: Number(r.active) === 1,
      createdAt: String(r.created_at),
    }));
  }

  async createDriver(officialName: string, accentColor: string): Promise<Driver> {
    const cleanName = officialName.trim().toUpperCase();
    if (!cleanName) throw new Error('Informe o nome oficial do piloto.');

    const id = generateId('drv');
    const now = new Date().toISOString();
    this.db.run(
      `INSERT INTO drivers (id, championship_id, official_name, accent_color, active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [id, CHAMPIONSHIP_ID, cleanName, accentColor, now]
    );
    await this.persist();
    return {
      id,
      championshipId: CHAMPIONSHIP_ID,
      officialName: cleanName,
      accentColor,
      active: true,
      createdAt: now,
    };
  }

  async updateDriver(
    driverId: string,
    patch: { officialName?: string; accentColor?: string; active?: boolean }
  ): Promise<void> {
    const existing = queryOne(this.db, 'SELECT * FROM drivers WHERE id = ?', [driverId]);
    if (!existing) throw new Error('Piloto não encontrado.');

    const officialName =
      patch.officialName !== undefined
        ? patch.officialName.trim().toUpperCase()
        : String(existing.official_name);
    const accentColor = patch.accentColor ?? String(existing.accent_color);
    const active = patch.active !== undefined ? (patch.active ? 1 : 0) : Number(existing.active);

    this.db.run(
      'UPDATE drivers SET official_name = ?, accent_color = ?, active = ? WHERE id = ?',
      [officialName, accentColor, active, driverId]
    );
    await this.persist();
  }

  async listAliases(): Promise<DriverAlias[]> {
    const rows = queryAll(this.db, 'SELECT * FROM driver_aliases ORDER BY created_at DESC');
    return rows.map((r) => ({
      id: String(r.id),
      driverId: String(r.driver_id),
      normalizedName: String(r.normalized_name),
      rawPdfName: String(r.raw_pdf_name),
      createdAt: String(r.created_at),
    }));
  }

  async upsertAlias(driverId: string, rawPdfName: string): Promise<DriverAlias> {
    const normalizedName = normalizeName(rawPdfName);
    if (!normalizedName) throw new Error('Apelido inválido.');

    const existing = queryOne(
      this.db,
      'SELECT * FROM driver_aliases WHERE normalized_name = ?',
      [normalizedName]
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
        driverId,
        normalizedName,
        rawPdfName: rawPdfName.trim(),
        createdAt: String(existing.created_at),
      };
    }

    const id = generateId('ali');
    this.db.run(
      `INSERT INTO driver_aliases (id, driver_id, normalized_name, raw_pdf_name, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, driverId, normalizedName, rawPdfName.trim(), now]
    );
    await this.persist();
    return {
      id,
      driverId,
      normalizedName,
      rawPdfName: rawPdfName.trim(),
      createdAt: now,
    };
  }

  async deleteAlias(aliasId: string): Promise<void> {
    this.db.run('DELETE FROM driver_aliases WHERE id = ?', [aliasId]);
    await this.persist();
  }

  async listSessions(stageId?: string): Promise<Session[]> {
    const rows = stageId
      ? queryAll(
          this.db,
          'SELECT * FROM sessions WHERE stage_id = ? ORDER BY imported_at DESC',
          [stageId]
        )
      : queryAll(this.db, 'SELECT * FROM sessions ORDER BY imported_at DESC');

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
      importedByMemberId: r.imported_by_member_id ? String(r.imported_by_member_id) : null,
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

  async listAllResults(): Promise<SessionResult[]> {
    const rows = queryAll(this.db, 'SELECT * FROM session_results');
    return rows.map((r) => this.mapResultRow(r));
  }

  async hasSessionWithHash(pdfHash: string): Promise<boolean> {
    const row = queryOne(this.db, 'SELECT id FROM sessions WHERE source_pdf_hash = ?', [pdfHash]);
    return row !== null;
  }

  async importSession(input: ImportSessionInput): Promise<Session> {
    const duplicate = await this.hasSessionWithHash(input.parsed.sourcePdfHash);
    if (duplicate) {
      throw new Error('Este arquivo PDF já foi importado anteriormente (hash SHA-256 duplicado).');
    }

    const sessionId = generateId('ses');
    const now = new Date().toISOString();

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.run(
        `INSERT INTO sessions (
          id, stage_id, title, session_type, track_name, event_date,
          source_pdf_name, source_pdf_hash, overall_best_lap_raw_name,
          overall_best_lap_ms, imported_by_member_id, imported_at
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
          input.importedByMemberId,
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
              'SELECT id FROM driver_aliases WHERE normalized_name = ?',
              [normalized]
            );
            if (existingAlias) {
              this.db.run(
                'UPDATE driver_aliases SET driver_id = ?, raw_pdf_name = ? WHERE id = ?',
                [item.driverId, r.rawName.trim(), String(existingAlias.id)]
              );
            } else {
              this.db.run(
                `INSERT INTO driver_aliases (id, driver_id, normalized_name, raw_pdf_name, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [generateId('ali'), item.driverId, normalized, r.rawName.trim(), now]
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
      importedByMemberId: input.importedByMemberId,
      importedAt: now,
    };
  }

  async deleteSession(sessionId: string): Promise<void> {
    const sess = queryOne(this.db, 'SELECT stage_id FROM sessions WHERE id = ?', [sessionId]);
    this.db.run('DELETE FROM sessions WHERE id = ?', [sessionId]);
    if (sess?.stage_id) {
      const remaining = queryOne(
        this.db,
        'SELECT COUNT(*) AS cnt FROM sessions WHERE stage_id = ?',
        [String(sess.stage_id)]
      );
      if (Number(remaining?.cnt ?? 0) === 0) {
        this.db.run("UPDATE stages SET status = 'scheduled' WHERE id = ?", [
          String(sess.stage_id),
        ]);
      }
    }
    await this.persist();
  }

  async listMembers(): Promise<GroupMember[]> {
    const rows = queryAll(
      this.db,
      'SELECT * FROM group_members WHERE championship_id = ? ORDER BY joined_at ASC',
      [CHAMPIONSHIP_ID]
    );
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      displayName: String(r.display_name),
      contact: r.contact ? String(r.contact) : null,
      role: String(r.role) as Role,
      driverId: r.driver_id ? String(r.driver_id) : null,
      joinedAt: String(r.joined_at),
    }));
  }

  async addMember(input: {
    displayName: string;
    contact?: string | null;
    role: Role;
    driverId?: string | null;
  }): Promise<GroupMember> {
    const id = generateId('mbr');
    const now = new Date().toISOString();
    this.db.run(
      `INSERT INTO group_members (id, championship_id, display_name, contact, role, driver_id, joined_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        CHAMPIONSHIP_ID,
        input.displayName.trim(),
        input.contact?.trim() || null,
        input.role,
        input.driverId ?? null,
        now,
      ]
    );
    await this.persist();
    return {
      id,
      championshipId: CHAMPIONSHIP_ID,
      displayName: input.displayName.trim(),
      contact: input.contact?.trim() || null,
      role: input.role,
      driverId: input.driverId ?? null,
      joinedAt: now,
    };
  }

  async updateMemberRole(memberId: string, role: Role): Promise<void> {
    this.db.run('UPDATE group_members SET role = ? WHERE id = ?', [role, memberId]);
    await this.persist();
  }

  async removeMember(memberId: string): Promise<void> {
    this.db.run('DELETE FROM group_members WHERE id = ?', [memberId]);
    await this.persist();
  }

  async listInvites(): Promise<GroupInvite[]> {
    const rows = queryAll(
      this.db,
      'SELECT * FROM group_invites WHERE championship_id = ? ORDER BY created_at DESC',
      [CHAMPIONSHIP_ID]
    );
    return rows.map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      token: String(r.token),
      role: String(r.role) as Role,
      targetName: r.target_name ? String(r.target_name) : null,
      status: String(r.status) as GroupInvite['status'],
      createdByMemberId: r.created_by_member_id ? String(r.created_by_member_id) : null,
      createdAt: String(r.created_at),
    }));
  }

  async createInvite(input: {
    role: Role;
    targetName?: string | null;
    createdByMemberId?: string | null;
  }): Promise<GroupInvite> {
    const id = generateId('inv');
    const token = generateInviteToken();
    const now = new Date().toISOString();

    this.db.run(
      `INSERT INTO group_invites (id, championship_id, token, role, target_name, status, created_by_member_id, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [
        id,
        CHAMPIONSHIP_ID,
        token,
        input.role,
        input.targetName?.trim() || null,
        input.createdByMemberId ?? null,
        now,
      ]
    );
    await this.persist();
    return {
      id,
      championshipId: CHAMPIONSHIP_ID,
      token,
      role: input.role,
      targetName: input.targetName?.trim() || null,
      status: 'pending',
      createdByMemberId: input.createdByMemberId ?? null,
      createdAt: now,
    };
  }

  async revokeInvite(inviteId: string): Promise<void> {
    this.db.run("UPDATE group_invites SET status = 'revoked' WHERE id = ?", [inviteId]);
    await this.persist();
  }

  async acceptInvite(
    token: string,
    displayName: string,
    contact?: string | null
  ): Promise<GroupMember> {
    const invite = queryOne(
      this.db,
      "SELECT * FROM group_invites WHERE token = ? AND status = 'pending'",
      [token.trim()]
    );
    if (!invite) {
      throw new Error('Convite inválido, revogado ou já utilizado.');
    }

    const member = await this.addMember({
      displayName: displayName.trim() || String(invite.target_name ?? 'Novo Membro'),
      contact,
      role: String(invite.role) as Role,
    });
    this.db.run("UPDATE group_invites SET status = 'accepted' WHERE id = ?", [String(invite.id)]);
    await this.persist();
    return member;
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

  async exportJsonSnapshot(): Promise<string> {
    const [championship, stages, drivers, aliases, sessions, results, members, invites] =
      await Promise.all([
        this.getChampionship(),
        this.listStages(),
        this.listDrivers(true),
        this.listAliases(),
        this.listSessions(),
        this.listAllResults(),
        this.listMembers(),
        this.listInvites(),
      ]);

    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: '001_initial',
        championship: {
          ...championship,
          organizerPinHash: '[REDACTED]',
        },
        stages,
        drivers,
        aliases,
        sessions,
        results,
        members,
        invites,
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
