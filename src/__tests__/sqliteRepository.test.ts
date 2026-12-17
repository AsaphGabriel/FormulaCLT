import { describe, expect, it } from 'vitest';
import {
  CHAMPIONSHIP_CODE,
  CHAMPIONSHIP_ID,
  MIGRATION_001_DOWN,
  applyMigration001AndSeed,
} from '../infra/sqlite/migrations/001_initial';
import { SqliteFormulaRepository } from '../infra/sqlite/sqliteRepository';
import { MemoryBinaryStorage } from '../infra/sqlite/storage';
import { parseLapTimeTextLines } from '../services/pdf/laptimeParser';

describe('SqliteFormulaRepository v2 (Multi-Campeonato, Gerenciadores e Watchlist)', () => {
  it('inicializa FCLT27 com 13 pilotos, 12 etapas e migration down reversivel', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });
    const champ = await repo.findChampionshipByCode(CHAMPIONSHIP_CODE);
    expect(champ?.id).toBe(CHAMPIONSHIP_ID);
    expect(champ?.name).toBe('FÓRMULA CLT');

    const drivers = await repo.listDrivers(CHAMPIONSHIP_ID);
    const stages = await repo.listStages(CHAMPIONSHIP_ID);
    expect(drivers).toHaveLength(13);
    expect(stages).toHaveLength(12);

    // Testa migration down + reaplicacao up
    const rawDb = repo.getRawDatabaseForTests();
    rawDb.exec(MIGRATION_001_DOWN);
    applyMigration001AndSeed(rawDb);
    expect((await repo.listDrivers(CHAMPIONSHIP_ID)).length).toBe(13);
  });

  it('autentica Admin Master, cria novo campeonato por codigo e restringe gerenciador por campeonato', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });

    // Senha errada falha
    await expect(repo.loginManager('asaph', 'errada123')).rejects.toThrow(/inválidos/i);

    // Cria sessao master trocando senha para teste isolado
    const rawDb = repo.getRawDatabaseForTests();
    const { hashPassword } = await import('../domain/security');
    rawDb.run('UPDATE managers SET password_hash = ? WHERE username = ?', [
      await hashPassword('master123'),
      'asaph',
    ]);

    const masterSession = await repo.loginManager('asaph', 'master123');
    expect(masterSession.manager.isMaster).toBe(true);

    // Cria segundo campeonato com codigo KART27
    const champ2 = await repo.createChampionship(masterSession.token, {
      code: 'KART27',
      name: 'Copa Amigos',
      seasonYear: 2027,
      totalStages: 6,
    });
    expect(champ2.code).toBe('KART27');
    expect(await repo.listStages(champ2.id)).toHaveLength(6);

    // Cria gerenciador restrito apenas ao KART27
    await repo.createManager(masterSession.token, {
      username: 'erick',
      password: 'senha_erick',
      isMaster: false,
      championshipIds: [champ2.id],
    });
    const erickSession = await repo.loginManager('erick', 'senha_erick');
    expect(erickSession.manager.isMaster).toBe(false);

    // Pode criar piloto no KART27
    const newDrv = await repo.createDriver(erickSession.token, champ2.id, 'Piloto Novo', '#00FF88');
    expect(newDrv.accentColor).toBe('#00FF88');

    // Pode editar nome/cor e excluir se sem corridas
    await repo.updateDriver(erickSession.token, newDrv.id, {
      officialName: 'Piloto Editado',
      accentColor: '#FF00AA',
    });
    await repo.deleteDriver(erickSession.token, newDrv.id);
    expect(await repo.listDrivers(champ2.id)).toHaveLength(0);

    // NAO pode editar o FCLT27
    await expect(
      repo.createDriver(erickSession.token, CHAMPIONSHIP_ID, 'Intruso', '#FFFFFF')
    ).rejects.toThrow(/Sem permissão/i);
  });

  it('importa PDF, bloqueia exclusao de piloto com corrida e bloqueia PDF duplicado', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });
    const rawDb = repo.getRawDatabaseForTests();
    const { hashPassword } = await import('../domain/security');
    rawDb.run('UPDATE managers SET password_hash = ? WHERE username = ?', [
      await hashPassword('master123'),
      'asaph',
    ]);
    const master = await repo.loginManager('asaph', 'master123');

    const stages = await repo.listStages(CHAMPIONSHIP_ID);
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

    await repo.importSession(master.token, {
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
    });

    // Piloto com corrida nao pode ser excluido
    await expect(repo.deleteDriver(master.token, 'drv_11')).rejects.toThrow(/já possui corridas/i);

    // M02: corrigir vinculo pos-importacao + salvar alias
    const sessions = await repo.listSessions(CHAMPIONSHIP_ID, stages[0].id);
    const resList = await repo.getSessionResults(sessions[0].id);
    await repo.updateResultDriver(master.token, resList[0].id, 'drv_08', true);
    const updatedRes = await repo.getSessionResults(sessions[0].id);
    expect(updatedRes[0].driverId).toBe('drv_08');

    // M03: atualizar data/status da etapa
    await repo.updateStage(master.token, stages[1].id, {
      scheduledDate: '15/02 · Pista 01',
      status: 'cancelled',
    });
    const stagesAfter = await repo.listStages(CHAMPIONSHIP_ID);
    expect(stagesAfter[1].scheduledDate).toBe('15/02 · Pista 01');
    expect(stagesAfter[1].status).toBe('cancelled');

    // M08: troca de propria senha
    await repo.changeOwnPassword(master.token, 'master123', 'novaSenha456');
    const relogin = await repo.loginManager('asaph', 'novaSenha456');
    expect(relogin.manager.username).toBe('asaph');

    // Duplicata bloqueada
    await expect(
      repo.importSession(master.token, {
        stageId: stages[0].id,
        parsed,
        resolvedRows: [],
      })
    ).rejects.toThrow(/já foi importado/i);
  });

  it('gerencia escuderias, fotos/numero do piloto e aba Torcida (votos, comentarios, cooldown e moderacao)', async () => {
    const repo = await SqliteFormulaRepository.create({ storage: new MemoryBinaryStorage() });
    const rawDb = repo.getRawDatabaseForTests();
    const { hashPassword } = await import('../domain/security');
    rawDb.run('UPDATE managers SET password_hash = ? WHERE username = ?', [
      await hashPassword('master123'),
      'asaph',
    ]);
    const master = await repo.loginManager('asaph', 'master123');

    // A03: criar escuderia e vincular piloto com numero e foto
    const team = await repo.createTeam(master.token, CHAMPIONSHIP_ID, {
      name: 'Scuderia CLT',
      accentColor: '#E10600',
    });
    expect(team.name).toBe('SCUDERIA CLT');

    await repo.updateDriver(master.token, 'drv_08', {
      driverNumber: 27,
      teamId: team.id,
      photoUrl: 'data:image/webp;base64,demo',
    });
    const drvs = await repo.listDrivers(CHAMPIONSHIP_ID);
    const asaph = drvs.find((d) => d.id === 'drv_08');
    expect(asaph?.driverNumber).toBe(27);
    expect(asaph?.teamId).toBe(team.id);
    expect(asaph?.photoUrl).toBe('data:image/webp;base64,demo');

    // A04: curtir, favoritar, comentar e validar cooldown de 30s + moderacao
    const liked = await repo.toggleFanVote(CHAMPIONSHIP_ID, 'drv_08', 'voter-1', 'like');
    expect(liked).toBe(true);
    const faved = await repo.toggleFanVote(CHAMPIONSHIP_ID, 'drv_08', 'voter-1', 'favorite');
    expect(faved).toBe(true);

    const stats = await repo.getFanStats(CHAMPIONSHIP_ID, 'voter-1');
    const sAsaph = stats.find((s) => s.driverId === 'drv_08');
    expect(sAsaph?.likes).toBe(1);
    expect(sAsaph?.favorites).toBe(1);
    expect(sAsaph?.viewerLiked).toBe(true);

    const comment = await repo.submitFanComment(
      CHAMPIONSHIP_ID,
      'drv_08',
      'voter-1',
      'Bolelli',
      'Bora acelerar nessa temporada!'
    );
    expect(comment.displayName).toBe('Bolelli');

    // Cooldown 30s deve bloquear segundo comentario imediato
    await expect(
      repo.submitFanComment(CHAMPIONSHIP_ID, 'drv_08', 'voter-1', 'Bolelli', 'Spam imediato')
    ).rejects.toThrow(/Aguarde/i);

    // Moderacao por gerenciador remove o comentario
    await repo.deleteFanComment(master.token, comment.id);
    expect(await repo.listFanComments(CHAMPIONSHIP_ID)).toHaveLength(0);

    // Upload livre de foto pelo proprio piloto: rejeita SVG/payload invalido, aceita WebP e aplica cooldown 60s
    await expect(
      repo.uploadPublicDriverPhoto('drv_01', 'voter-photo-1', 'data:image/svg+xml;base64,PHN2Zy8+')
    ).rejects.toThrow(/inválida/i);

    await repo.uploadPublicDriverPhoto(
      'drv_01',
      'voter-photo-1',
      'data:image/webp;base64,UklGRh4AAABXRUJQ'
    );
    const updatedDrv = (await repo.listDrivers(CHAMPIONSHIP_ID)).find((d) => d.id === 'drv_01');
    expect(updatedDrv?.photoUrl).toBe('data:image/webp;base64,UklGRh4AAABXRUJQ');

    await expect(
      repo.uploadPublicDriverPhoto(
        'drv_01',
        'voter-photo-1',
        'data:image/webp;base64,UklGRh4AAABXRUJQ'
      )
    ).rejects.toThrow(/Aguarde/i);
  });
});
