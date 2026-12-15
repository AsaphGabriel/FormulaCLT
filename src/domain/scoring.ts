import type { Driver, DriverStanding, ScoringMode, SessionResult } from './types';

export interface ScoringEngine {
  readonly mode: ScoringMode;
  readonly description: string;
  calculateSessionPoints(results: SessionResult[]): Map<string, number>;
  computeStandings(drivers: Driver[], allResults: SessionResult[]): DriverStanding[];
}

/**
 * Fase 1: Pontuacao automatica desativada ate o grupo definir as regras oficiais.
 * Todas as metricas brutas do PDF (posicao, NC, melhor volta, tempo total, voltas)
 * ja ficam salvas no SQLite para recalculo retroativo quando a Fase 2 for ativada.
 */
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

  computeStandings(drivers: Driver[], allResults: SessionResult[]): DriverStanding[] {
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
        rank: index + 1,
        points: 0,
        sessionsCount: driverResults.length,
        bestPosition: numericPositions.length > 0 ? Math.min(...numericPositions) : null,
        bestLapMs: lapTimes.length > 0 ? Math.min(...lapTimes) : null,
        overallBestLapsCount: driverResults.filter((r) => r.isOverallBestLap).length,
        ncCount: driverResults.filter((r) => r.isNc).length,
      };
    });

    // Mantem a ordem oficial do campeonato enquanto pontuacao estiver pendente;
    // quando houver pontos ativos, ordenara por pontos DESC, melhor posicao ASC, melhor volta ASC.
    return standings.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }
}

export const defaultScoringEngine: ScoringEngine = new NullScoringEngine();
