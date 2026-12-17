import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

export class SupabaseFormulaRepository implements FormulaRepository {
  readonly backendMode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private mapChampionship(r: Record<string, unknown>): Championship {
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

  private mapDriver(r: Record<string, unknown>): Driver {
    return {
      id: String(r.id),
      championshipId: String(r.championship_id),
      officialName: String(r.official_name),
      accentColor: String(r.accent_color),
      driverNumber: r.driver_number !== null && r.driver_number !== undefined ? Number(r.driver_number) : null,
      photoUrl: r.photo_url ? String(r.photo_url) : null,
      teamId: r.team_id ? String(r.team_id) : null,
      active: Boolean(r.active),
      createdAt: String(r.created_at),
    };
  }

  private mapTeam(r: Record<string, unknown>): Team {
    return {
      id: String(r.id),
      championshipId: String(r.championship_id),
      name: String(r.name),
      accentColor: String(r.accent_color),
      logoUrl: r.logo_url ? String(r.logo_url) : null,
      createdAt: String(r.created_at),
    };
  }

  private mapSession(r: Record<string, unknown>): Session {
    return {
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
    };
  }

  private mapResult(r: Record<string, unknown>): SessionResult {
    return {
      id: String(r.id),
      sessionId: String(r.session_id),
      driverId: r.driver_id ? String(r.driver_id) : null,
      rawName: String(r.raw_name),
      isOfficialDriver: Boolean(r.is_official_driver),
      positionRaw: String(r.position_raw),
      positionNum: r.position_num !== null ? Number(r.position_num) : null,
      isNc: Boolean(r.is_nc),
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
      isOverallBestLap: Boolean(r.is_overall_best_lap),
      pointsAwarded: Number(r.points_awarded ?? 0),
    };
  }

  async loginManager(username: string, password: string): Promise<ManagerSession> {
    const { data, error } = await this.client.rpc('login_manager', {
      p_username: username.trim(),
      p_password: password,
    });
    if (error) throw new Error(error.message);
    return data as ManagerSession;
  }

  async whoamiManager(token: string): Promise<ManagerProfile | null> {
    const { data, error } = await this.client.rpc('whoami_manager', { p_token: token });
    if (error || !data) return null;
    return data as ManagerProfile;
  }

  async logoutManager(token: string): Promise<void> {
    await this.client.rpc('logout_manager', { p_token: token });
  }

  async changeOwnPassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const { error } = await this.client.rpc('change_own_password', {
      p_token: token,
      p_current_password: currentPassword,
      p_new_password: newPassword,
    });
    if (error) throw new Error(error.message);
  }

  async listManagers(token: string): Promise<ManagerProfile[]> {
    const { data, error } = await this.client.rpc('admin_list_managers', { p_token: token });
    if (error) throw new Error(error.message);
    return (data ?? []) as ManagerProfile[];
  }

  async createManager(token: string, input: CreateManagerInput): Promise<ManagerProfile> {
    const { data, error } = await this.client.rpc('admin_create_manager', {
      p_token: token,
      p_username: input.username,
      p_password: input.password,
      p_is_master: input.isMaster,
      p_championship_ids: input.championshipIds,
    });
    if (error) throw new Error(error.message);
    const created = data as { id: string; username: string };
    return {
      id: created.id,
      username: created.username,
      isMaster: input.isMaster,
      active: true,
      championshipIds: input.championshipIds,
    };
  }

  async updateManager(token: string, input: UpdateManagerInput): Promise<void> {
    const { error } = await this.client.rpc('admin_update_manager', {
      p_token: token,
      p_manager_id: input.managerId,
      p_active: input.active ?? null,
      p_new_password: input.newPassword ?? null,
      p_championship_ids: input.championshipIds ?? null,
    });
    if (error) throw new Error(error.message);
  }

  async createChampionship(token: string, input: CreateChampionshipInput): Promise<Championship> {
    const { data, error } = await this.client.rpc('admin_create_championship', {
      p_token: token,
      p_code: input.code,
      p_name: input.name,
      p_season_year: input.seasonYear,
      p_total_stages: input.totalStages,
    });
    if (error) throw new Error(error.message);
    const created = data as { id: string; code: string };
    const found = await this.findChampionshipByCode(created.code);
    if (!found) throw new Error('Campeonato criado mas não retornado.');
    return found;
  }

  async listAllChampionships(): Promise<Championship[]> {
    const { data, error } = await this.client
      .from('championships')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapChampionship(r));
  }

  async listChampionshipsByCodes(codes: string[]): Promise<Championship[]> {
    const clean = codes.map(normalizeChampionshipCode).filter(Boolean);
    if (clean.length === 0) return [];
    const { data, error } = await this.client
      .from('championships')
      .select('*')
      .in('code', clean)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapChampionship(r));
  }

  async findChampionshipByCode(code: string): Promise<Championship | null> {
    const clean = normalizeChampionshipCode(code);
    if (!clean) return null;
    const { data, error } = await this.client
      .from('championships')
      .select('*')
      .eq('code', clean)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapChampionship(data) : null;
  }

  async listStages(championshipId: string): Promise<Stage[]> {
    const [{ data: stagesData, error: stErr }, { data: sessData, error: seErr }] =
      await Promise.all([
        this.client
          .from('stages')
          .select('*')
          .eq('championship_id', championshipId)
          .order('stage_number', { ascending: true }),
        this.client.from('sessions').select('id, stage_id'),
      ]);
    if (stErr) throw new Error(stErr.message);
    if (seErr) throw new Error(seErr.message);

    const counts = new Map<string, number>();
    for (const s of sessData ?? []) {
      const sid = String(s.stage_id);
      counts.set(sid, (counts.get(sid) ?? 0) + 1);
    }

    return (stagesData ?? []).map((r) => ({
      id: String(r.id),
      championshipId: String(r.championship_id),
      stageNumber: Number(r.stage_number),
      name: String(r.name),
      monthLabel: String(r.month_label),
      scheduledDate: r.scheduled_date ? String(r.scheduled_date) : null,
      status: String(r.status) as StageStatus,
      sessionCount: counts.get(String(r.id)) ?? 0,
    }));
  }

  async updateStage(
    token: string,
    stageId: string,
    patch: { status?: StageStatus; scheduledDate?: string | null }
  ): Promise<void> {
    const { error } = await this.client.rpc('manage_update_stage', {
      p_token: token,
      p_stage_id: stageId,
      p_status: patch.status ?? null,
      p_scheduled_date: patch.scheduledDate === undefined ? null : patch.scheduledDate,
    });
    if (error) throw new Error(error.message);
  }

  async listTeams(championshipId: string): Promise<Team[]> {
    const { data, error } = await this.client
      .from('teams')
      .select('*')
      .eq('championship_id', championshipId)
      .order('name', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapTeam(r));
  }

  async createTeam(
    token: string,
    championshipId: string,
    input: { name: string; accentColor: string; logoUrl?: string | null }
  ): Promise<Team> {
    const { data, error } = await this.client.rpc('manage_create_team', {
      p_token: token,
      p_championship_id: championshipId,
      p_name: input.name,
      p_accent_color: input.accentColor,
      p_logo_url: input.logoUrl ?? null,
    });
    if (error) throw new Error(error.message);
    const created = data as { id: string };
    return {
      id: created.id,
      championshipId,
      name: input.name.trim().toUpperCase(),
      accentColor: input.accentColor,
      logoUrl: input.logoUrl ?? null,
      createdAt: new Date().toISOString(),
    };
  }

  async updateTeam(token: string, teamId: string, patch: TeamPatch): Promise<void> {
    const { error } = await this.client.rpc('manage_update_team', {
      p_token: token,
      p_team_id: teamId,
      p_name: patch.name ?? null,
      p_accent_color: patch.accentColor ?? null,
      p_logo_url: patch.logoUrl === undefined ? '__KEEP__' : patch.logoUrl,
    });
    if (error) throw new Error(error.message);
  }

  async deleteTeam(token: string, teamId: string): Promise<void> {
    const { error } = await this.client.rpc('manage_delete_team', {
      p_token: token,
      p_team_id: teamId,
    });
    if (error) throw new Error(error.message);
  }

  async listDrivers(championshipId: string, includeInactive = false): Promise<Driver[]> {
    let query = this.client
      .from('drivers')
      .select('*')
      .eq('championship_id', championshipId)
      .order('created_at', { ascending: true });
    if (!includeInactive) {
      query = query.eq('active', true);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapDriver(r));
  }

  async createDriver(
    token: string,
    championshipId: string,
    officialName: string,
    accentColor: string,
    extra?: { driverNumber?: number | null; photoUrl?: string | null; teamId?: string | null }
  ): Promise<Driver> {
    const { data, error } = await this.client.rpc('manage_create_driver', {
      p_token: token,
      p_championship_id: championshipId,
      p_official_name: officialName,
      p_accent_color: accentColor,
      p_driver_number: extra?.driverNumber ?? null,
      p_photo_url: extra?.photoUrl ?? null,
      p_team_id: extra?.teamId ?? null,
    });
    if (error) throw new Error(error.message);
    const created = data as { id: string };
    return {
      id: created.id,
      championshipId,
      officialName: officialName.trim().toUpperCase(),
      accentColor,
      driverNumber: extra?.driverNumber ?? null,
      photoUrl: extra?.photoUrl ?? null,
      teamId: extra?.teamId ?? null,
      active: true,
      createdAt: new Date().toISOString(),
    };
  }

  async updateDriver(token: string, driverId: string, patch: DriverPatch): Promise<void> {
    const { error } = await this.client.rpc('manage_update_driver', {
      p_token: token,
      p_driver_id: driverId,
      p_official_name: patch.officialName ?? null,
      p_accent_color: patch.accentColor ?? null,
      p_active: patch.active ?? null,
      p_driver_number: patch.driverNumber === undefined ? -1 : patch.driverNumber,
      p_photo_url: patch.photoUrl === undefined ? '__KEEP__' : patch.photoUrl,
      p_team_id: patch.teamId === undefined ? '__KEEP__' : patch.teamId,
    });
    if (error) throw new Error(error.message);
  }

  async uploadPublicDriverPhoto(
    driverId: string,
    voterKey: string,
    photoDataUrl: string
  ): Promise<void> {
    const { error } = await this.client.rpc('public_update_driver_photo', {
      p_driver_id: driverId,
      p_voter_key: voterKey,
      p_photo_url: photoDataUrl,
    });
    if (error) throw new Error(error.message);
  }

  async deleteDriver(token: string, driverId: string): Promise<void> {
    const { error } = await this.client.rpc('manage_delete_driver', {
      p_token: token,
      p_driver_id: driverId,
    });
    if (error) throw new Error(error.message);
  }

  async listAliases(championshipId: string): Promise<DriverAlias[]> {
    const { data, error } = await this.client
      .from('driver_aliases')
      .select('*')
      .eq('championship_id', championshipId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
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
    const normalizedName = normalizeName(rawPdfName);
    const { error } = await this.client.rpc('manage_upsert_alias', {
      p_token: token,
      p_championship_id: championshipId,
      p_driver_id: driverId,
      p_normalized_name: normalizedName,
      p_raw_pdf_name: rawPdfName.trim(),
    });
    if (error) throw new Error(error.message);
    return {
      id: `ali_${normalizedName}`,
      championshipId,
      driverId,
      normalizedName,
      rawPdfName: rawPdfName.trim(),
      createdAt: new Date().toISOString(),
    };
  }

  async deleteAlias(token: string, aliasId: string): Promise<void> {
    const { error } = await this.client.rpc('manage_delete_alias', {
      p_token: token,
      p_alias_id: aliasId,
    });
    if (error) throw new Error(error.message);
  }

  async listSessions(championshipId: string, stageId?: string): Promise<Session[]> {
    if (stageId) {
      const { data, error } = await this.client
        .from('sessions')
        .select('*')
        .eq('stage_id', stageId)
        .order('imported_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => this.mapSession(r));
    }

    const stages = await this.listStages(championshipId);
    const stageIds = stages.map((s) => s.id);
    if (stageIds.length === 0) return [];
    const { data, error } = await this.client
      .from('sessions')
      .select('*')
      .in('stage_id', stageIds)
      .order('imported_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapSession(r));
  }

  async getSessionResults(sessionId: string): Promise<SessionResult[]> {
    const { data, error } = await this.client
      .from('session_results')
      .select('*')
      .eq('session_id', sessionId)
      .order('is_nc', { ascending: true })
      .order('position_num', { ascending: true, nullsFirst: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapResult(r));
  }

  async listAllResults(championshipId: string): Promise<SessionResult[]> {
    const sessions = await this.listSessions(championshipId);
    const sessionIds = sessions.map((s) => s.id);
    if (sessionIds.length === 0) return [];
    const { data, error } = await this.client
      .from('session_results')
      .select('*')
      .in('session_id', sessionIds);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => this.mapResult(r));
  }

  async hasSessionWithHash(stageId: string, pdfHash: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('sessions')
      .select('id')
      .eq('stage_id', stageId)
      .eq('source_pdf_hash', pdfHash)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data !== null;
  }

  async importSession(token: string, input: ImportSessionInput): Promise<Session> {
    const payloadResults = input.resolvedRows.map((item) => ({
      driverId: item.driverId,
      rawName: item.row.rawName,
      normalizedName: normalizeName(item.row.rawName),
      isOfficialDriver: item.isOfficialDriver,
      saveAlias: item.saveAlias,
      positionRaw: item.row.positionRaw,
      positionNum: item.row.positionNum,
      isNc: item.row.isNc,
      kartNumber: item.row.kartNumber,
      bestLapNum: item.row.bestLapNum,
      bestLapMs: item.row.bestLapMs,
      totalTimeMs: item.row.totalTimeMs,
      gapRaw: item.row.gapRaw,
      intervalRaw: item.row.intervalRaw,
      lastLapMs: item.row.lastLapMs,
      totalLaps: item.row.totalLaps,
      avgSpeedKmh: item.row.avgSpeedKmh,
      uf: item.row.uf,
      isOverallBestLap: item.row.isOverallBestLap,
    }));

    const { data, error } = await this.client.rpc('manage_import_session', {
      p_token: token,
      p_stage_id: input.stageId,
      p_session: {
        title: input.parsed.title,
        sessionType: input.parsed.sessionType,
        trackName: input.parsed.trackName,
        eventDate: input.parsed.eventDate,
        sourcePdfName: input.parsed.sourcePdfName,
        sourcePdfHash: input.parsed.sourcePdfHash,
        overallBestLapRawName: input.parsed.overallBestLapRawName,
        overallBestLapMs: input.parsed.overallBestLapMs,
      },
      p_results: payloadResults,
    });
    if (error) throw new Error(error.message);
    const created = data as { id: string };
    return {
      id: created.id,
      stageId: input.stageId,
      title: input.parsed.title,
      sessionType: input.parsed.sessionType,
      trackName: input.parsed.trackName,
      eventDate: input.parsed.eventDate,
      sourcePdfName: input.parsed.sourcePdfName,
      sourcePdfHash: input.parsed.sourcePdfHash,
      overallBestLapRawName: input.parsed.overallBestLapRawName,
      overallBestLapMs: input.parsed.overallBestLapMs,
      importedByUsername: null,
      importedAt: new Date().toISOString(),
    };
  }

  async updateResultDriver(
    token: string,
    resultId: string,
    driverId: string | null,
    saveAlias: boolean
  ): Promise<void> {
    const { error } = await this.client.rpc('manage_update_result_driver', {
      p_token: token,
      p_result_id: resultId,
      p_driver_id: driverId,
      p_save_alias: saveAlias,
    });
    if (error) throw new Error(error.message);
  }

  async deleteSession(token: string, sessionId: string): Promise<void> {
    const { error } = await this.client.rpc('manage_delete_session', {
      p_token: token,
      p_session_id: sessionId,
    });
    if (error) throw new Error(error.message);
  }

  async getFanStats(championshipId: string, voterKey: string): Promise<FanStats[]> {
    const { data, error } = await this.client.rpc('get_fan_stats', {
      p_championship_id: championshipId,
      p_voter_key: voterKey,
    });
    if (error) throw new Error(error.message);
    return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      driverId: String(r.driver_id),
      likes: Number(r.likes ?? 0),
      favorites: Number(r.favorites ?? 0),
      viewerLiked: Boolean(r.viewer_liked),
      viewerFavorited: Boolean(r.viewer_favorited),
    }));
  }

  async toggleFanVote(
    championshipId: string,
    driverId: string,
    voterKey: string,
    reaction: FanReaction
  ): Promise<boolean> {
    const { data, error } = await this.client.rpc('toggle_fan_vote', {
      p_championship_id: championshipId,
      p_driver_id: driverId,
      p_voter_key: voterKey,
      p_reaction: reaction,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  }

  async listFanComments(championshipId: string, driverId?: string): Promise<FanComment[]> {
    let query = this.client
      .from('fan_comments')
      .select('*')
      .eq('championship_id', championshipId)
      .order('created_at', { ascending: false });
    if (driverId) {
      query = query.eq('driver_id', driverId);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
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
    const { data, error } = await this.client.rpc('submit_fan_comment', {
      p_championship_id: championshipId,
      p_driver_id: driverId,
      p_voter_key: voterKey,
      p_display_name: displayName,
      p_body: body,
    });
    if (error) throw new Error(error.message);
    const r = data as Record<string, unknown>;
    return {
      id: String(r.id),
      championshipId: String(r.championship_id),
      driverId: String(r.driver_id),
      displayName: String(r.display_name),
      body: String(r.body),
      createdAt: String(r.created_at),
    };
  }

  async deleteFanComment(token: string, commentId: string): Promise<void> {
    const { error } = await this.client.rpc('manage_delete_fan_comment', {
      p_token: token,
      p_comment_id: commentId,
    });
    if (error) throw new Error(error.message);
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
        backend: 'supabase',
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
}
