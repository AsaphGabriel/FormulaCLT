export type Role = 'organizer' | 'member';
export type StageStatus = 'scheduled' | 'completed' | 'cancelled';
export type SessionType = 'race' | 'qualifying' | 'heat';
export type ScoringMode = 'pending' | 'active';
export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface Championship {
  id: string;
  name: string;
  seasonYear: number;
  totalStages: number;
  scoringMode: ScoringMode;
  organizerPinHash: string;
  createdAt: string;
}

export interface Stage {
  id: string;
  championshipId: string;
  stageNumber: number;
  name: string;
  monthLabel: string;
  scheduledDate: string | null;
  status: StageStatus;
  sessionCount?: number;
}

export interface Driver {
  id: string;
  championshipId: string;
  officialName: string;
  accentColor: string;
  active: boolean;
  createdAt: string;
}

export interface DriverAlias {
  id: string;
  driverId: string;
  normalizedName: string;
  rawPdfName: string;
  createdAt: string;
}

export interface GroupMember {
  id: string;
  championshipId: string;
  displayName: string;
  contact: string | null;
  role: Role;
  driverId: string | null;
  joinedAt: string;
}

export interface GroupInvite {
  id: string;
  championshipId: string;
  token: string;
  role: Role;
  targetName: string | null;
  status: InviteStatus;
  createdByMemberId: string | null;
  createdAt: string;
}

export interface Session {
  id: string;
  stageId: string;
  title: string;
  sessionType: SessionType;
  trackName: string | null;
  eventDate: string | null;
  sourcePdfName: string;
  sourcePdfHash: string;
  overallBestLapRawName: string | null;
  overallBestLapMs: number | null;
  importedByMemberId: string | null;
  importedAt: string;
}

export interface SessionResult {
  id: string;
  sessionId: string;
  driverId: string | null;
  rawName: string;
  isOfficialDriver: boolean;
  positionRaw: string;
  positionNum: number | null;
  isNc: boolean;
  kartNumber: number | null;
  bestLapNum: number | null;
  bestLapMs: number | null;
  totalTimeMs: number | null;
  gapRaw: string | null;
  intervalRaw: string | null;
  lastLapMs: number | null;
  totalLaps: number | null;
  avgSpeedKmh: number | null;
  uf: string | null;
  isOverallBestLap: boolean;
  pointsAwarded: number;
}

export interface ParsedLapTimeRow {
  positionRaw: string;
  positionNum: number | null;
  isNc: boolean;
  kartNumber: number | null;
  rawName: string;
  bestLapNum: number | null;
  bestLapMs: number | null;
  totalTimeMs: number | null;
  gapRaw: string | null;
  intervalRaw: string | null;
  lastLapMs: number | null;
  totalLaps: number | null;
  avgSpeedKmh: number | null;
  uf: string | null;
  isOverallBestLap: boolean;
}

export interface ParsedLapTimePdf {
  sourcePdfName: string;
  sourcePdfHash: string;
  title: string;
  sessionType: SessionType;
  trackName: string | null;
  eventDate: string | null;
  overallBestLapRawName: string | null;
  overallBestLapMs: number | null;
  rows: ParsedLapTimeRow[];
}

export type MatchStatus =
  | 'matched_alias'
  | 'matched_exact'
  | 'matched_fuzzy'
  | 'ambiguous'
  | 'unmatched';

export interface DriverMatchSuggestion {
  rowIndex: number;
  rawName: string;
  status: MatchStatus;
  suggestedDriverId: string | null;
  candidates: Driver[];
  reason: string;
}

export interface ResolvedImportRow {
  row: ParsedLapTimeRow;
  driverId: string | null;
  isOfficialDriver: boolean;
  saveAlias: boolean;
}

export interface DriverStanding {
  driver: Driver;
  rank: number;
  points: number;
  sessionsCount: number;
  bestPosition: number | null;
  bestLapMs: number | null;
  overallBestLapsCount: number;
  ncCount: number;
}
