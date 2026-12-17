import type {
  Driver,
  DriverStanding,
  ScoringMode,
  SessionResult,
  Team,
  TeamStanding,
} from './types';

export interface ScoringEngine {
  readonly mode: ScoringMode;
  readonly description: string;
  calculateSessionPoints(results: SessionResult[]): Map<string, number>;
  computeStandings(
    drivers: Driver[],
    allResults: SessionResult[],
    teams?: Team[]
  ): DriverStanding[];
  computeTeamStandings(teams: Team[], driverStandings: DriverStanding[]): TeamStanding[];
}

export class NullScoringEngine implements ScoringEngine {
  readonly mode: ScoringMode = 'pending';
  readonly description =
    'Pontuação automática desativada na Fase 1. Quando as regras forem definidas, os pontos serão calculados automaticamente a partir dos PDFs já importados.';

  calculateSessionPoints(results: SessionResult[]): Map<string, number> {
    const map = new Map<string, number>();
    for (const r of results) {
      map.set(r.id, 0);
    }
    return map;
  }

  computeStandings(
    drivers: Driver[],
    allResults: SessionResult[],
    teams: Team[] = []
  ): DriverStanding[] {
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const byDriver = new Map<string, SessionResult[]>();
    for (const r of allResults) {
      if (!r.driverId || !r.isOfficialDriver) continue;
      const list = byDriver.get(r.driverId) ?? [];
      list.push(r);
      byDriver.set(r.driverId, list);
    }

    const activeDrivers = drivers.filter((d) => d.active);

    const standings: DriverStanding[] = activeDrivers.map((driver, index) => {
      const driverResults = byDriver.get(driver.id) ?? [];
      const numericPositions = driverResults
        .filter((r) => !r.isNc && r.positionNum !== null)
        .map((r) => r.positionNum as number);
      const lapTimes = driverResults
        .filter((r) => r.bestLapMs !== null && r.bestLapMs > 0)
        .map((r) => r.bestLapMs as number);

      return {
        driver,
        team: driver.teamId ? teamMap.get(driver.teamId) ?? null : null,
        rank: index + 1,
        points: 0,
        sessionsCount: driverResults.length,
        winsCount: numericPositions.filter((p) => p === 1).length,
        podiumsCount: numericPositions.filter((p) => p >= 1 && p <= 3).length,
        bestPosition: numericPositions.length > 0 ? Math.min(...numericPositions) : null,
        bestLapMs: lapTimes.length > 0 ? Math.min(...lapTimes) : null,
        overallBestLapsCount: driverResults.filter((r) => r.isOverallBestLap).length,
        ncCount: driverResults.filter((r) => r.isNc).length,
      };
    });

    return standings.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  computeTeamStandings(teams: Team[], driverStandings: DriverStanding[]): TeamStanding[] {
    const list: TeamStanding[] = teams.map((team) => {
      const members = driverStandings.filter((s) => s.driver.teamId === team.id);
      const lapTimes = members
        .map((m) => m.bestLapMs)
        .filter((ms): ms is number => ms !== null && ms > 0);
      return {
        team,
        rank: 0,
        points: members.reduce((acc, m) => acc + m.points, 0),
        winsCount: members.reduce((acc, m) => acc + m.winsCount, 0),
        podiumsCount: members.reduce((acc, m) => acc + m.podiumsCount, 0),
        driversCount: members.length,
        bestLapMs: lapTimes.length > 0 ? Math.min(...lapTimes) : null,
      };
    });

    list.sort(
      (a, b) =>
        b.points - a.points ||
        b.winsCount - a.winsCount ||
        b.podiumsCount - a.podiumsCount ||
        (a.bestLapMs ?? Number.MAX_SAFE_INTEGER) - (b.bestLapMs ?? Number.MAX_SAFE_INTEGER) ||
        a.team.name.localeCompare(b.team.name)
    );

    return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }
}

export const defaultScoringEngine: ScoringEngine = new NullScoringEngine();
