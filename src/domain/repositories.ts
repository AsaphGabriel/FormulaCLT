import type {
  Championship,
  DataBackendMode,
  Driver,
  DriverAlias,
  FanComment,
  FanReaction,
  FanStats,
  ManagerProfile,
  ManagerSession,
  ParsedLapTimePdf,
  ResolvedImportRow,
  Session,
  SessionResult,
  Stage,
  Team,
} from './types';

export interface ImportSessionInput {
  stageId: string;
  parsed: ParsedLapTimePdf;
  resolvedRows: ResolvedImportRow[];
}

export interface CreateChampionshipInput {
  code: string;
  name: string;
  seasonYear: number;
  totalStages: number;
}

export interface CreateManagerInput {
  username: string;
  password: string;
  isMaster: boolean;
  championshipIds: string[];
}

export interface UpdateManagerInput {
  managerId: string;
  active?: boolean;
  newPassword?: string;
  championshipIds?: string[];
}

export interface DriverPatch {
  officialName?: string;
  accentColor?: string;
  driverNumber?: number | null;
  photoUrl?: string | null;
  teamId?: string | null;
  active?: boolean;
}

export interface TeamPatch {
  name?: string;
  accentColor?: string;
  logoUrl?: string | null;
}

export interface FormulaRepository {
  readonly backendMode: DataBackendMode;

  // Autenticacao de gerenciadores (usuario + senha, sem e-mail)
  loginManager(username: string, password: string): Promise<ManagerSession>;
  whoamiManager(token: string): Promise<ManagerProfile | null>;
  logoutManager(token: string): Promise<void>;
  changeOwnPassword(token: string, currentPassword: string, newPassword: string): Promise<void>;

  // Admin Master
  listManagers(token: string): Promise<ManagerProfile[]>;
  createManager(token: string, input: CreateManagerInput): Promise<ManagerProfile>;
  updateManager(token: string, input: UpdateManagerInput): Promise<void>;
  createChampionship(token: string, input: CreateChampionshipInput): Promise<Championship>;

  // Campeonatos & Watchlist (leitura publica)
  listAllChampionships(): Promise<Championship[]>;
  listChampionshipsByCodes(codes: string[]): Promise<Championship[]>;
  findChampionshipByCode(code: string): Promise<Championship | null>;

  // Etapas
  listStages(championshipId: string): Promise<Stage[]>;
  updateStage(
    token: string,
    stageId: string,
    patch: { status?: Stage['status']; scheduledDate?: string | null }
  ): Promise<void>;

  // Escuderias / Equipes (A03)
  listTeams(championshipId: string): Promise<Team[]>;
  createTeam(
    token: string,
    championshipId: string,
    input: { name: string; accentColor: string; logoUrl?: string | null }
  ): Promise<Team>;
  updateTeam(token: string, teamId: string, patch: TeamPatch): Promise<void>;
  deleteTeam(token: string, teamId: string): Promise<void>;

  // Pilotos & Aliases
  listDrivers(championshipId: string, includeInactive?: boolean): Promise<Driver[]>;
  createDriver(
    token: string,
    championshipId: string,
    officialName: string,
    accentColor: string,
    extra?: { driverNumber?: number | null; photoUrl?: string | null; teamId?: string | null }
  ): Promise<Driver>;
  updateDriver(token: string, driverId: string, patch: DriverPatch): Promise<void>;
  uploadPublicDriverPhoto(driverId: string, voterKey: string, photoDataUrl: string): Promise<void>;
  deleteDriver(token: string, driverId: string): Promise<void>;

  listAliases(championshipId: string): Promise<DriverAlias[]>;
  upsertAlias(
    token: string,
    championshipId: string,
    driverId: string,
    rawPdfName: string
  ): Promise<DriverAlias>;
  deleteAlias(token: string, aliasId: string): Promise<void>;

  // Sessoes & Resultados PDF
  listSessions(championshipId: string, stageId?: string): Promise<Session[]>;
  getSessionResults(sessionId: string): Promise<SessionResult[]>;
  listAllResults(championshipId: string): Promise<SessionResult[]>;
  hasSessionWithHash(stageId: string, pdfHash: string): Promise<boolean>;
  importSession(token: string, input: ImportSessionInput): Promise<Session>;
  updateResultDriver(
    token: string,
    resultId: string,
    driverId: string | null,
    saveAlias: boolean
  ): Promise<void>;
  deleteSession(token: string, sessionId: string): Promise<void>;

  // Torcida / Engajamento (A04)
  getFanStats(championshipId: string, voterKey: string): Promise<FanStats[]>;
  toggleFanVote(
    championshipId: string,
    driverId: string,
    voterKey: string,
    reaction: FanReaction
  ): Promise<boolean>;
  listFanComments(championshipId: string, driverId?: string): Promise<FanComment[]>;
  submitFanComment(
    championshipId: string,
    driverId: string,
    voterKey: string,
    displayName: string,
    body: string
  ): Promise<FanComment>;
  deleteFanComment(token: string, commentId: string): Promise<void>;

  // Exportacao / backup
  exportJsonSnapshot(championshipId: string): Promise<string>;
  exportSqliteBytes?(): Promise<Uint8Array>;
  importSqliteBytes?(bytes: Uint8Array): Promise<void>;
  resetToFactorySeed?(): Promise<void>;
}
