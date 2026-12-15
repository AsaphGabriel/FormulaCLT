import { describe, expect, it } from 'vitest';
import { hashOrganizerPin, verifyOrganizerPin } from '../domain/security';
import { MIGRATION_001_DOWN, applyMigration001AndSeed } from '../infra/sqlite/migrations/001_initial';
import { SqliteFormulaRepository } from '../infra/sqlite/sqliteRepository';
import { MemoryBinaryStorage } from '../infra/sqlite/storage';
import { parseLapTimeTextLines } from '../services/pdf/laptimeParser';

describe('SqliteFormulaRepository (WASM Local-Only)', () => {
  it('inicializa com 13 pilotos oficiais, 12 etapas e migration down reversivel', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });
    const champ = await repo.getChampionship();
    const drivers = await repo.listDrivers();
    const stages = await repo.listStages();

    expect(champ.name).toBe('FÓRMULA CLT');
    expect(champ.seasonYear).toBe(2027);
    expect(champ.scoringMode).toBe('pending');
    expect(drivers).toHaveLength(13);
    expect(stages).toHaveLength(12);

    // Testa migration down + reaplicacao up (DoD universal)
    const rawDb = repo.getRawDatabaseForTests();
    rawDb.exec(MIGRATION_001_DOWN);
    applyMigration001AndSeed(rawDb);
    expect((await repo.listDrivers()).length).toBe(13);
  });

  it('importa sessao PDF, bloqueia duplicata por hash SHA-256 e salva aliases', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });
    const stages = await repo.listStages();
    const parsed = parseLapTimeTextLines(
      [
        'Baterias 13/12/2026',
        'BATERIA 13:45',
        'Corrida',
        'Pista 01',
        'POS # Nome MV TMV TT Gap INT T.U.V TV VM UF',
        '9 50 Luis 13ns 14 00:56.032 14:39.207 - 1 Lap - 1 Lap 01:01.285 15 52,21 DF',
        'Melhor volta: Luis 13ns (00:56.032)',
      ],
      'etapa1.pdf',
      'sha256_unique_demo'
    );

    const session = await repo.importSession({
      stageId: stages[0].id,
      parsed,
      resolvedRows: [
        {
          row: parsed.rows[0],
          driverId: 'drv_11',
          isOfficialDriver: true,
          saveAlias: true,
        },
      ],
      importedByMemberId: 'mbr_founder',
    });

    expect(session.stageId).toBe(stages[0].id);
    expect(await repo.hasSessionWithHash('sha256_unique_demo')).toBe(true);

    // Alias salvo automaticamente
    const aliases = await repo.listAliases();
    expect(aliases.some((a) => a.driverId === 'drv_11' && a.rawPdfName === 'Luis 13ns')).toBe(true);

    // Duplicata deve ser rejeitada
    await expect(
      repo.importSession({
        stageId: stages[0].id,
        parsed,
        resolvedRows: [],
        importedByMemberId: 'mbr_founder',
      })
    ).rejects.toThrow(/já foi importado/i);
  });

  it('gerencia convites, cargos, troca de PIN e export/import binario .sqlite', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });

    // Convite + aceite
    const inv = await repo.createInvite({ role: 'organizer', targetName: 'Erick' });
    const joined = await repo.acceptInvite(inv.token, 'Erick Barros', 'erick@demo.local');
    expect(joined.role).toBe('organizer');

    // Reutilizacao do mesmo token deve falhar
    await expect(repo.acceptInvite(inv.token, 'Outro')).rejects.toThrow(/inválido/i);

    // Alteracao de PIN via hash SHA-256
    const newHash = await hashOrganizerPin('998877');
    await repo.updateOrganizerPinHash(newHash);
    const champ = await repo.getChampionship();
    expect(await verifyOrganizerPin('998877', champ.organizerPinHash)).toBe(true);
    expect(await verifyOrganizerPin('000000', champ.organizerPinHash)).toBe(false);

    // Exporta bytes .sqlite e restaura em nova instancia
    const bytes = await repo.exportSqliteBytes();
    const repo2 = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });
    await repo2.importSqliteBytes(bytes);
    const members2 = await repo2.listMembers();
    expect(members2.some((m) => m.displayName === 'Erick Barros')).toBe(true);
  });
});
