import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  FileUp,
  Flag,
  Lock,
  LogOut,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { DriverProfileModal } from './components/DriverProfileModal';
import { ManagerLoginModal } from './components/ManagerLoginModal';
import { ClapIcon, SteeringWheelIcon } from './components/MotorsportIcons';
import { WatchlistBar } from './components/WatchlistBar';
import type { FormulaRepository } from './domain/repositories';
import { defaultScoringEngine } from './domain/scoring';
import type {
  Championship,
  Driver,
  DriverAlias,
  FanComment,
  FanStats,
  ManagerProfile,
  ParsedLapTimePdf,
  ResolvedImportRow,
  Session,
  SessionResult,
  Stage,
  Team,
} from './domain/types';
import {
  DEFAULT_CHAMPIONSHIP_CODE,
  getOrCreateVoterKey,
  loadStoredSessionToken,
  loadWatchlistCodes,
  normalizeChampionshipCode,
  saveStoredSessionToken,
  saveWatchlistCodes,
} from './domain/watchlist';
import { createFormulaRepository } from './infra/repositoryFactory';
import { DriversView } from './pages/DriversView';
import { StagesView } from './pages/StagesView';
import { StandingsView } from './pages/StandingsView';

// M04: Code splitting para reduzir bundle inicial no celular (pdfjs-dist carrega sob demanda)
const ImportPdfView = lazy(() =>
  import('./pages/ImportPdfView').then((m) => ({ default: m.ImportPdfView }))
);
const AdminView = lazy(() =>
  import('./pages/AdminView').then((m) => ({ default: m.AdminView }))
);
const FansView = lazy(() =>
  import('./pages/FansView').then((m) => ({ default: m.FansView }))
);

type TabId = 'standings' | 'stages' | 'drivers' | 'fans' | 'import' | 'admin';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [repo, setRepo] = useState<FormulaRepository | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  // Watchlist & Multi-campeonato
  const [watchlistCodes, setWatchlistCodes] = useState<string[]>(() => {
    const base = loadWatchlistCodes();
    const urlCode = new URLSearchParams(window.location.search).get('code');
    if (urlCode) {
      return saveWatchlistCodes([...base, urlCode]);
    }
    return base;
  });
  const [watchlistChamps, setWatchlistChamps] = useState<Championship[]>([]);
  const [allChampionships, setAllChampionships] = useState<Championship[]>([]);
  const [activeChampionshipId, setActiveChampionshipId] = useState<string>('');

  // Dados do campeonato ativo
  const [stages, setStages] = useState<Stage[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [aliases, setAliases] = useState<DriverAlias[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [allResults, setAllResults] = useState<SessionResult[]>([]);
  const [fanStats, setFanStats] = useState<FanStats[]>([]);
  const [fanComments, setFanComments] = useState<FanComment[]>([]);
  const voterKey = useMemo(() => getOrCreateVoterKey(), []);

  // Sessao de Gerenciador (usuario + senha, sem e-mail)
  const [sessionToken, setSessionToken] = useState<string | null>(() => loadStoredSessionToken());
  const [manager, setManager] = useState<ManagerProfile | null>(null);
  const [managersList, setManagersList] = useState<ManagerProfile[]>([]);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>('standings');
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [profileDriver, setProfileDriver] = useState<Driver | null>(null);

  const activeChampionship = useMemo(
    () =>
      watchlistChamps.find((c) => c.id === activeChampionshipId) ??
      watchlistChamps[0] ??
      null,
    [watchlistChamps, activeChampionshipId]
  );

  const canManageCurrent = useMemo(() => {
    if (!manager || !activeChampionship) return false;
    return manager.isMaster || manager.championshipIds.includes(activeChampionship.id);
  }, [manager, activeChampionship]);

  const loadChampionshipData = useCallback(
    async (repository: FormulaRepository, champId: string) => {
      const [stgs, tms, drvs, alis, sess, res, fStats, fComments] = await Promise.all([
        repository.listStages(champId),
        repository.listTeams(champId),
        repository.listDrivers(champId, true),
        repository.listAliases(champId),
        repository.listSessions(champId),
        repository.listAllResults(champId),
        repository.getFanStats(champId, voterKey),
        repository.listFanComments(champId),
      ]);
      setStages(stgs);
      setTeams(tms);
      setDrivers(drvs);
      setAliases(alis);
      setSessions(sess);
      setAllResults(res);
      setFanStats(fStats);
      setFanComments(fComments);
    },
    [voterKey]
  );

  const refreshWatchlist = useCallback(
    async (repository: FormulaRepository, codes: string[], preferredCode?: string) => {
      const [watched, all] = await Promise.all([
        repository.listChampionshipsByCodes(codes),
        repository.listAllChampionships(),
      ]);
      const resolvedWatched = watched.length > 0 ? watched : all.slice(0, 1);
      setWatchlistChamps(resolvedWatched);
      setAllChampionships(all);

      const target =
        (preferredCode
          ? resolvedWatched.find(
              (c) => c.code === normalizeChampionshipCode(preferredCode)
            )
          : null) ??
        resolvedWatched.find((c) => c.id === activeChampionshipId) ??
        resolvedWatched[0];

      if (target) {
        setActiveChampionshipId(target.id);
        await loadChampionshipData(repository, target.id);
      }
    },
    [activeChampionshipId, loadChampionshipData]
  );

  const refreshManagersIfMaster = useCallback(
    async (repository: FormulaRepository, token: string | null, mgr: ManagerProfile | null) => {
      if (token && mgr?.isMaster) {
        const list = await repository.listManagers(token);
        setManagersList(list);
      } else {
        setManagersList([]);
      }
    },
    []
  );

  useEffect(() => {
    createFormulaRepository()
      .then(async (instance) => {
        setRepo(instance);
        const urlCode = new URLSearchParams(window.location.search).get('code') ?? undefined;
        await refreshWatchlist(instance, watchlistCodes, urlCode);

        const storedToken = loadStoredSessionToken();
        if (storedToken) {
          const who = await instance.whoamiManager(storedToken);
          if (who) {
            setManager(who);
            setSessionToken(storedToken);
            await refreshManagersIfMaster(instance, storedToken, who);
          } else {
            saveStoredSessionToken(null);
            setSessionToken(null);
          }
        }
      })
      .catch((err) => {
        setBootError(err instanceof Error ? err.message : 'Falha ao inicializar banco de dados.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const standings = useMemo(
    () => defaultScoringEngine.computeStandings(drivers, allResults, teams),
    [drivers, allResults, teams]
  );
  const teamStandings = useMemo(
    () => defaultScoringEngine.computeTeamStandings(teams, standings),
    [teams, standings]
  );

  const fanLeader = useMemo(() => {
    const driverMap = new Map(drivers.map((d) => [d.id, d]));
    let best: { driverName: string; totalVotes: number } | null = null;
    for (const s of fanStats) {
      const total = s.likes + s.favorites;
      if (total > 0 && (!best || total > best.totalVotes)) {
        const drv = driverMap.get(s.driverId);
        if (drv) best = { driverName: drv.officialName, totalVotes: total };
      }
    }
    return best;
  }, [drivers, fanStats]);

  const handleSelectChampionship = async (champId: string) => {
    if (!repo) return;
    setActiveChampionshipId(champId);
    setSelectedStageId(null);
    await loadChampionshipData(repo, champId);
  };

  const handleAddByCode = async (rawCode: string) => {
    if (!repo) return;
    const found = await repo.findChampionshipByCode(rawCode);
    if (!found) {
      throw new Error(`Nenhum campeonato encontrado com o código "${rawCode.toUpperCase()}".`);
    }
    const nextCodes = saveWatchlistCodes([...watchlistCodes, found.code]);
    setWatchlistCodes(nextCodes);
    await refreshWatchlist(repo, nextCodes, found.code);
  };

  const handleRemoveFromWatchlist = async (code: string) => {
    if (!repo) return;
    const filtered = watchlistCodes.filter((c) => c !== normalizeChampionshipCode(code));
    const nextCodes = saveWatchlistCodes(
      filtered.length > 0 ? filtered : [DEFAULT_CHAMPIONSHIP_CODE]
    );
    setWatchlistCodes(nextCodes);
    await refreshWatchlist(repo, nextCodes);
  };

  const handleTabChange = (tab: TabId) => {
    if ((tab === 'import' || tab === 'admin') && !manager) {
      setLoginModalOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  const handleLogout = async () => {
    if (repo && sessionToken) {
      await repo.logoutManager(sessionToken);
    }
    saveStoredSessionToken(null);
    setSessionToken(null);
    setManager(null);
    setManagersList([]);
    if (activeTab === 'import' || activeTab === 'admin') {
      setActiveTab('standings');
    }
  };

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-500/40 bg-f1-surface p-6 text-center">
          <h1 className="font-display text-2xl font-bold uppercase text-red-400">
            Erro ao inicializar banco
          </h1>
          <p className="mt-2 text-sm text-slate-300">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!repo || !activeChampionship) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-f1-muted">
          <Flag className="h-5 w-5 animate-pulse text-f1-red" />
          <span>Carregando campeonato...</span>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: TabId;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    managerOnly?: boolean;
  }> = [
    { id: 'standings', label: 'Classificação', mobileLabel: 'Tabela', icon: <Trophy className="h-4 w-4" /> },
    { id: 'stages', label: 'Etapas', mobileLabel: 'Etapas', icon: <Calendar className="h-4 w-4" /> },
    { id: 'drivers', label: 'Pilotos', mobileLabel: 'Pilotos', icon: <SteeringWheelIcon className="h-4 w-4" /> },
    { id: 'fans', label: 'Torcida', mobileLabel: 'Torcida', icon: <ClapIcon className="h-4 w-4" /> },
    { id: 'import', label: 'Importar PDF', mobileLabel: 'PDF', icon: <FileUp className="h-4 w-4" />, managerOnly: true },
    { id: 'admin', label: 'Gestão', mobileLabel: 'Gestão', icon: <ShieldCheck className="h-4 w-4" />, managerOnly: true },
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-10">
      {/* Header fixo */}
      <header className="sticky top-0 z-30 border-b border-f1-border bg-f1-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('standings')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-f1-red text-white shadow-lg shadow-f1-red/25">
              <Flag className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display text-xl font-extrabold italic uppercase leading-none tracking-wide text-white">
                {activeChampionship.name}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-f1-muted">
                {activeChampionship.code} · {activeChampionship.seasonYear}
              </div>
            </div>
          </button>

          {/* Navegacao Desktop */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                    active
                      ? 'bg-f1-red text-white'
                      : 'text-slate-300 hover:bg-f1-card hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.managerOnly && !manager && <Lock className="h-3 w-3 opacity-60" />}
                </button>
              );
            })}
          </nav>

          {/* Botao Login / Logout de Gerenciador */}
          {manager ? (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              title="Sair do modo Gerenciador"
            >
              <span>{manager.username}</span>
              <LogOut className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-f1-border bg-f1-surface px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-f1-red hover:text-white"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Gerenciar</span>
            </button>
          )}
        </div>
      </header>

      {/* Barra Watchlist por Codigo */}
      <WatchlistBar
        championships={watchlistChamps}
        activeChampionshipId={activeChampionship.id}
        onSelect={handleSelectChampionship}
        onAddByCode={handleAddByCode}
        onRemoveFromWatchlist={handleRemoveFromWatchlist}
      />

      {/* Conteudo Principal */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'standings' && (
          <StandingsView
            championship={activeChampionship}
            standings={standings}
            teamStandings={teamStandings}
            stages={stages}
            totalSessions={sessions.length}
            fanLeader={fanLeader}
            onSelectStage={(stageId) => {
              setSelectedStageId(stageId);
              setActiveTab('stages');
            }}
            onSelectDriver={(driver) => setProfileDriver(driver)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'stages' && (
          <StagesView
            championship={activeChampionship}
            stages={stages}
            sessions={sessions}
            drivers={drivers}
            selectedStageId={selectedStageId}
            isOrganizer={canManageCurrent}
            onSelectStage={setSelectedStageId}
            loadSessionResults={(sessionId) => repo.getSessionResults(sessionId)}
            onUpdateStage={async (stageId, patch) => {
              if (!sessionToken) return;
              await repo.updateStage(sessionToken, stageId, patch);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onUpdateResultDriver={async (resultId, driverId, saveAlias) => {
              if (!sessionToken) return;
              await repo.updateResultDriver(sessionToken, resultId, driverId, saveAlias);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onDeleteSession={async (sessionId) => {
              if (!sessionToken) return;
              await repo.deleteSession(sessionToken, sessionId);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
          />
        )}

        {activeTab === 'drivers' && (
          <DriversView
            drivers={drivers}
            teams={teams}
            aliases={aliases}
            canManage={canManageCurrent}
            onCreateDriver={async (name, color, extra) => {
              if (!sessionToken) return;
              await repo.createDriver(sessionToken, activeChampionship.id, name, color, extra);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onUpdateDriver={async (driverId, patch) => {
              if (!sessionToken) return;
              await repo.updateDriver(sessionToken, driverId, patch);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onDeleteDriver={async (driverId) => {
              if (!sessionToken) return;
              await repo.deleteDriver(sessionToken, driverId);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onCreateTeam={async (input) => {
              if (!sessionToken) return;
              await repo.createTeam(sessionToken, activeChampionship.id, input);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onUpdateTeam={async (teamId, patch) => {
              if (!sessionToken) return;
              await repo.updateTeam(sessionToken, teamId, patch);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onDeleteTeam={async (teamId) => {
              if (!sessionToken) return;
              await repo.deleteTeam(sessionToken, teamId);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onAddAlias={async (driverId, rawPdfName) => {
              if (!sessionToken) return;
              await repo.upsertAlias(sessionToken, activeChampionship.id, driverId, rawPdfName);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
            onDeleteAlias={async (aliasId) => {
              if (!sessionToken) return;
              await repo.deleteAlias(sessionToken, aliasId);
              await loadChampionshipData(repo, activeChampionship.id);
            }}
          />
        )}

        {activeTab === 'fans' && (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-f1-border bg-f1-surface p-8 text-center text-xs text-f1-muted">
                Carregando arquibancada da torcida...
              </div>
            }
          >
            <FansView
              drivers={drivers}
              teams={teams}
              fanStats={fanStats}
              comments={fanComments}
              canModerate={canManageCurrent}
              onToggleVote={async (driverId, reaction) => {
                await repo.toggleFanVote(activeChampionship.id, driverId, voterKey, reaction);
                const updated = await repo.getFanStats(activeChampionship.id, voterKey);
                setFanStats(updated);
              }}
              onSubmitComment={async (driverId, displayName, body) => {
                await repo.submitFanComment(
                  activeChampionship.id,
                  driverId,
                  voterKey,
                  displayName,
                  body
                );
                const updated = await repo.listFanComments(activeChampionship.id);
                setFanComments(updated);
              }}
              onDeleteComment={async (commentId) => {
                if (!sessionToken) return;
                await repo.deleteFanComment(sessionToken, commentId);
                const updated = await repo.listFanComments(activeChampionship.id);
                setFanComments(updated);
              }}
            />
          </Suspense>
        )}

        {activeTab === 'import' && manager && sessionToken && (
          canManageCurrent ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-f1-border bg-f1-surface p-8 text-center text-xs text-f1-muted">
                  Carregando extrator de PDF LapTime...
                </div>
              }
            >
              <ImportPdfView
                stages={stages}
                drivers={drivers}
                aliases={aliases}
                checkDuplicateHash={(stageId, hash) => repo.hasSessionWithHash(stageId, hash)}
                onCreateQuickDriver={async (officialName) => {
                  const created = await repo.createDriver(
                    sessionToken,
                    activeChampionship.id,
                    officialName,
                    '#E10600'
                  );
                  await loadChampionshipData(repo, activeChampionship.id);
                  return created;
                }}
                onConfirmImport={async (input: {
                  stageId: string;
                  parsed: ParsedLapTimePdf;
                  resolvedRows: ResolvedImportRow[];
                }) => {
                  await repo.importSession(sessionToken, input);
                  await loadChampionshipData(repo, activeChampionship.id);
                }}
              />
            </Suspense>
          ) : (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-sm text-amber-200">
              Seu usuário (<strong>{manager.username}</strong>) não tem permissão para importar PDFs no campeonato <strong>{activeChampionship.name} ({activeChampionship.code})</strong>.
            </div>
          )
        )}

        {activeTab === 'admin' && manager && sessionToken && (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-f1-border bg-f1-surface p-8 text-center text-xs text-f1-muted">
                Carregando painel de gestão...
              </div>
            }
          >
            <AdminView
              backendMode={repo.backendMode}
              currentManager={manager}
              allChampionships={allChampionships}
              managers={managersList}
              onCreateChampionship={async (input) => {
                const created = await repo.createChampionship(sessionToken, input);
                const nextCodes = saveWatchlistCodes([...watchlistCodes, created.code]);
                setWatchlistCodes(nextCodes);
                await refreshWatchlist(repo, nextCodes, created.code);
                const refreshedWho = await repo.whoamiManager(sessionToken);
                if (refreshedWho) setManager(refreshedWho);
              }}
              onCreateManager={async (input) => {
                await repo.createManager(sessionToken, input);
                await refreshManagersIfMaster(repo, sessionToken, manager);
              }}
              onUpdateManager={async (input) => {
                await repo.updateManager(sessionToken, input);
                await refreshManagersIfMaster(repo, sessionToken, manager);
              }}
              onChangeOwnPassword={async (currentPwd, newPwd) => {
                await repo.changeOwnPassword(sessionToken, currentPwd, newPwd);
              }}
              onExportJson={async () => {
                const json = await repo.exportJsonSnapshot(activeChampionship.id);
                downloadBlob(
                  new Blob([json], { type: 'application/json' }),
                  `${activeChampionship.code.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`
                );
              }}
              onExportSqlite={
                repo.exportSqliteBytes
                  ? async () => {
                      const bytes = await repo.exportSqliteBytes!();
                      const copy = new Uint8Array(bytes.byteLength);
                      copy.set(bytes);
                      downloadBlob(
                        new Blob([copy.buffer], { type: 'application/x-sqlite3' }),
                        `formulaclt-local-${new Date().toISOString().slice(0, 10)}.sqlite`
                      );
                    }
                  : undefined
              }
              onImportSqlite={
                repo.importSqliteBytes
                  ? async (file) => {
                      const buf = await file.arrayBuffer();
                      await repo.importSqliteBytes!(new Uint8Array(buf));
                      await refreshWatchlist(repo, watchlistCodes);
                    }
                  : undefined
              }
              onResetFactory={
                repo.resetToFactorySeed
                  ? async () => {
                      await repo.resetToFactorySeed!();
                      const nextCodes = saveWatchlistCodes([DEFAULT_CHAMPIONSHIP_CODE]);
                      setWatchlistCodes(nextCodes);
                      await refreshWatchlist(repo, nextCodes, DEFAULT_CHAMPIONSHIP_CODE);
                    }
                  : undefined
              }
            />
          </Suspense>
        )}
      </main>

      {/* Navegacao Mobile Inferior */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-f1-border bg-f1-surface/95 backdrop-blur-md md:hidden"
        aria-label="Navegação mobile"
      >
        <div className="grid grid-cols-6 px-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-1 px-0.5 py-2.5 text-[10px] font-semibold uppercase leading-tight tracking-tight transition ${
                  active ? 'text-f1-red' : 'text-f1-muted'
                }`}
              >
                {item.icon}
                <span className="max-w-full truncate">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Perfil do Piloto (M09 + Upload de foto pelo proprio piloto) */}
      <DriverProfileModal
        driver={
          profileDriver ? drivers.find((d) => d.id === profileDriver.id) ?? profileDriver : null
        }
        team={
          profileDriver?.teamId
            ? teams.find((t) => t.id === profileDriver.teamId) ?? null
            : null
        }
        stages={stages}
        sessions={sessions}
        allResults={allResults}
        onUploadPhoto={async (driverId, photoDataUrl) => {
          await repo.uploadPublicDriverPhoto(driverId, voterKey, photoDataUrl);
          await loadChampionshipData(repo, activeChampionship.id);
        }}
        onClose={() => setProfileDriver(null)}
      />

      {/* Modal Login Gerenciador */}
      <ManagerLoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLogin={async (username, password) => {
          const sess = await repo.loginManager(username, password);
          saveStoredSessionToken(sess.token);
          setSessionToken(sess.token);
          setManager(sess.manager);
          await refreshManagersIfMaster(repo, sess.token, sess.manager);
          return sess;
        }}
      />
    </div>
  );
}

export default App;
