export type StageStatus = 'scheduled' | 'completed' | 'cancelled';
export type SessionType = 'race' | 'qualifying' | 'heat';
export type ScoringMode = 'pending' | 'active';
export type DataBackendMode = 'supabase' | 'sqlite_local';
export type FanReaction = 'like' | 'favorite';

export interface Championship {
  id: string;
  code: string;
  name: string;
  seasonYear: number;
  totalStages: number;
  scoringMode: ScoringMode;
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

export interface Team {
  id: string;
  championshipId: string;
  name: string;
  accentColor: string;
  logoUrl: string | null;
  createdAt: string;
}

export interface Driver {
  id: string;
  championshipId: string;
  officialName: string;
  accentColor: string;
  driverNumber: number | null;
  photoUrl: string | null;
  teamId: string | null;
  active: boolean;
  createdAt: string;
}

export interface DriverAlias {
  id: string;
  championshipId: string;
  driverId: string;
  normalizedName: string;
  rawPdfName: string;
  createdAt: string;
}

export interface ManagerProfile {
  id: string;
  username: string;
  isMaster: boolean;
  active?: boolean;
  championshipIds: string[];
  createdAt?: string;
}

export interface ManagerSession {
  token: string;
  manager: ManagerProfile;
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
  importedByUsername: string | null;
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
  team: Team | null;
  rank: number;
  points: number;
  sessionsCount: number;
  winsCount: number;
  podiumsCount: number;
  bestPosition: number | null;
  bestLapMs: number | null;
  overallBestLapsCount: number;
  ncCount: number;
}

export interface TeamStanding {
  team: Team;
  rank: number;
  points: number;
  winsCount: number;
  podiumsCount: number;
  driversCount: number;
  bestLapMs: number | null;
}

export interface FanStats {
  driverId: string;
  likes: number;
  favorites: number;
  viewerLiked: boolean;
  viewerFavorited: boolean;
}

export interface FanComment {
  id: string;
  championshipId: string;
  driverId: string;
  displayName: string;
  body: string;
  createdAt: string;
}
