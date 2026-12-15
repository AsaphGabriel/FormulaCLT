import type {
  Championship,
  Driver,
  DriverAlias,
  GroupInvite,
  GroupMember,
  ParsedLapTimePdf,
  ResolvedImportRow,
  Role,
  Session,
  SessionResult,
  Stage,
  StageStatus,
} from './types';

export interface ImportSessionInput {
  stageId: string;
  parsed: ParsedLapTimePdf;
  resolvedRows: ResolvedImportRow[];
  importedByMemberId: string | null;
}

export interface FormulaRepository {
  getChampionship(): Promise<Championship>;
  updateOrganizerPinHash(newPinHash: string): Promise<void>;

  listStages(): Promise<Stage[]>;
  updateStageStatus(stageId: string, status: StageStatus, scheduledDate?: string | null): Promise<void>;

  listDrivers(includeInactive?: boolean): Promise<Driver[]>;
  createDriver(officialName: string, accentColor: string): Promise<Driver>;
  updateDriver(driverId: string, patch: { officialName?: string; accentColor?: string; active?: boolean }): Promise<void>;

  listAliases(): Promise<DriverAlias[]>;
  upsertAlias(driverId: string, rawPdfName: string): Promise<DriverAlias>;
  deleteAlias(aliasId: string): Promise<void>;

  listSessions(stageId?: string): Promise<Session[]>;
  getSessionResults(sessionId: string): Promise<SessionResult[]>;
  listAllResults(): Promise<SessionResult[]>;
  hasSessionWithHash(pdfHash: string): Promise<boolean>;
  importSession(input: ImportSessionInput): Promise<Session>;
  deleteSession(sessionId: string): Promise<void>;

  listMembers(): Promise<GroupMember[]>;
  addMember(input: {
    displayName: string;
    contact?: string | null;
    role: Role;
    driverId?: string | null;
  }): Promise<GroupMember>;
  updateMemberRole(memberId: string, role: Role): Promise<void>;
  removeMember(memberId: string): Promise<void>;

  listInvites(): Promise<GroupInvite[]>;
  createInvite(input: {
    role: Role;
    targetName?: string | null;
    createdByMemberId?: string | null;
  }): Promise<GroupInvite>;
  revokeInvite(inviteId: string): Promise<void>;
  acceptInvite(token: string, displayName: string, contact?: string | null): Promise<GroupMember>;

  exportSqliteBytes(): Promise<Uint8Array>;
  importSqliteBytes(bytes: Uint8Array): Promise<void>;
  exportJsonSnapshot(): Promise<string>;
  resetToFactorySeed(): Promise<void>;
}
