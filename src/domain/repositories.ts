import type {
  Championship,
  DataBackendMode,
  Driver,
  DriverAlias,
  ManagerProfile,
  ManagerSession,
  ParsedLapTimePdf,
  ResolvedImportRow,
  Session,
  SessionResult,
  Stage,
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

  // Dados por campeonato
  listStages(championshipId: string): Promise<Stage[]>;
  updateStage(
    token: string,
    stageId: string,
    patch: { status?: Stage['status']; scheduledDate?: string | null }
  ): Promise<void>;
  listDrivers(championshipId: string, includeInactive?: boolean): Promise<Driver[]>;
  createDriver(
    token: string,
    championshipId: string,
    officialName: string,
    accentColor: string
  ): Promise<Driver>;
  updateDriver(
    token: string,
    driverId: string,
    patch: { officialName?: string; accentColor?: string; active?: boolean }
  ): Promise<void>;
  deleteDriver(token: string, driverId: string): Promise<void>;

  listAliases(championshipId: string): Promise<DriverAlias[]>;
  upsertAlias(
    token: string,
    championshipId: string,
    driverId: string,
    rawPdfName: string
  ): Promise<DriverAlias>;
  deleteAlias(token: string, aliasId: string): Promise<void>;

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

  // Exportacao / backup (SQLite local opcional)
  exportJsonSnapshot(championshipId: string): Promise<string>;
  exportSqliteBytes?(): Promise<Uint8Array>;
  importSqliteBytes?(bytes: Uint8Array): Promise<void>;
  resetToFactorySeed?(): Promise<void>;
}
