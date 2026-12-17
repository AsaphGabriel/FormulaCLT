import { describe, expect, it } from 'vitest';
import { matchRowToDriver, normalizeName } from '../domain/matcher';
import type { Driver, DriverAlias } from '../domain/types';
import { CHAMPIONSHIP_ID, OFFICIAL_DRIVERS_2027 } from '../infra/sqlite/migrations/001_initial';

const DRIVERS: Driver[] = OFFICIAL_DRIVERS_2027.map((d) => ({
  id: d.id,
  championshipId: CHAMPIONSHIP_ID,
  officialName: d.officialName,
  accentColor: d.accentColor,
  driverNumber: null,
  photoUrl: null,
  teamId: null,
  active: true,
  createdAt: '2026-12-15T00:00:00.000Z',
}));

describe('Driver Name Matcher', () => {
  it('vincula automaticamente nomes completos e nomes truncados do LapTime', () => {
    const erick = matchRowToDriver(0, 'Erick Alves De Barros', DRIVERS, []);
    expect(erick.status).toBe('matched_fuzzy');
    expect(erick.suggestedDriverId).toBe('drv_07');

    const asaph = matchRowToDriver(1, 'Asaph Gabriel Sousa Dos Santos Fel...', DRIVERS, []);
    expect(asaph.status).toBe('matched_fuzzy');
    expect(asaph.suggestedDriverId).toBe('drv_08');

    const bolelli = matchRowToDriver(2, 'Pedro Henrique Rocha Bolelli', DRIVERS, []);
    expect(bolelli.status).toBe('matched_fuzzy');
    expect(bolelli.suggestedDriverId).toBe('drv_03');

    const jacques = matchRowToDriver(3, 'Arthur Jacques De Castro', DRIVERS, []);
    expect(jacques.status).toBe('matched_fuzzy');
    expect(jacques.suggestedDriverId).toBe('drv_09');

    const ataide = matchRowToDriver(4, 'Arthur Ataide Pereira', DRIVERS, []);
    expect(ataide.status).toBe('matched_fuzzy');
    expect(ataide.suggestedDriverId).toBe('drv_02');
  });

  it('sinaliza ambiguidade obrigatoria para os dois Farids quando nao ha alias salvo', () => {
    const farid1 = matchRowToDriver(0, 'Farid', DRIVERS, []);
    expect(farid1.status).toBe('ambiguous');
    expect(farid1.suggestedDriverId).toBeNull();
    expect(farid1.candidates.map((c) => c.officialName)).toEqual(['FARID FILHO', 'FARID ZAINE']);

    const farid2 = matchRowToDriver(1, 'Farid Rifan', DRIVERS, []);
    expect(farid2.status).toBe('ambiguous');
    expect(farid2.candidates).toHaveLength(2);
  });

  it('usa alias memorizado para apelidos divergentes (ex.: Luis 13ns -> LUISNS)', () => {
    const semAlias = matchRowToDriver(0, 'Luis 13ns', DRIVERS, []);
    expect(semAlias.status).toBe('unmatched');

    const aliases: DriverAlias[] = [
      {
        id: 'ali_1',
        championshipId: CHAMPIONSHIP_ID,
        driverId: 'drv_11',
        normalizedName: normalizeName('Luis 13ns'),
        rawPdfName: 'Luis 13ns',
        createdAt: '2026-12-15T00:00:00.000Z',
      },
    ];
    const comAlias = matchRowToDriver(0, 'Luis 13ns', DRIVERS, aliases);
    expect(comAlias.status).toBe('matched_alias');
    expect(comAlias.suggestedDriverId).toBe('drv_11');
  });

  it('classifica competidores externos como unmatched (avulsos)', () => {
    const avulso = matchRowToDriver(0, 'Andrei Helber', DRIVERS, []);
    expect(avulso.status).toBe('unmatched');
    expect(avulso.suggestedDriverId).toBeNull();
  });
});
