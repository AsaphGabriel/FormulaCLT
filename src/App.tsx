import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  FileUp,
  Flag,
  Lock,
  ShieldCheck,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import { InviteAcceptModal } from './components/InviteAcceptModal';
import { PinModal } from './components/PinModal';
import type { FormulaRepository } from './domain/repositories';
import { defaultScoringEngine } from './domain/scoring';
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
} from './domain/types';
import { SqliteFormulaRepository } from './infra/sqlite/sqliteRepository';
import { AdminView } from './pages/AdminView';
import { DriversView } from './pages/DriversView';
import { ImportPdfView } from './pages/ImportPdfView';
import { StagesView } from './pages/StagesView';
import { StandingsView } from './pages/StandingsView';

type TabId = 'standings' | 'stages' | 'import' | 'drivers' | 'admin';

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

  const [championship, setChampionship] = useState<Championship | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [aliases, setAliases] = useState<DriverAlias[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [allResults, setAllResults] = useState<SessionResult[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [invites, setInvites] = useState<GroupInvite[]>([]);

  const [activeTab, setActiveTab] = useState<TabId>('standings');
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [role, setRole] = useState<Role>('member');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite');
  });

  const isOrganizer = role === 'organizer';

  const refreshAll = useCallback(async (repository: FormulaRepository) => {
    const [champ, stgs, drvs, alis, sess, res, mbrs, invs] = await Promise.all([
      repository.getChampionship(),
      repository.listStages(),
      repository.listDrivers(),
      repository.listAliases(),
      repository.listSessions(),
      repository.listAllResults(),
      repository.listMembers(),
      repository.listInvites(),
    ]);
    setChampionship(champ);
    setStages(stgs);
    setDrivers(drvs);
    setAliases(alis);
    setSessions(sess);
    setAllResults(res);
    setMembers(mbrs);
    setInvites(invs);
  }, []);

  useEffect(() => {
    SqliteFormulaRepository.create()
      .then(async (instance) => {
        setRepo(instance);
        await refreshAll(instance);
      })
      .catch((err) => {
        setBootError(err instanceof Error ? err.message : 'Falha ao inicializar SQLite local.');
      });
  }, [refreshAll]);

  const standings = useMemo(
    () => defaultScoringEngine.computeStandings(drivers, allResults),
    [drivers, allResults]
  );

  const handleSelectStageFromHome = (stageId: string) => {
    setSelectedStageId(stageId);
    setActiveTab('stages');
  };

  const handleTabChange = (tab: TabId) => {
    if ((tab === 'import' || tab === 'admin') && !isOrganizer) {
      setPinModalOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-500/40 bg-f1-surface p-6 text-center">
          <h1 className="font-display text-2xl font-bold uppercase text-red-400">
            Erro ao inicializar banco SQLite
          </h1>
          <p className="mt-2 text-sm text-slate-300">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!repo || !championship) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-f1-muted">
          <Flag className="h-5 w-5 animate-pulse text-f1-red" />
          <span>Carregando SQLite local da Fórmula CLT...</span>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode; organizerOnly?: boolean }> = [
    { id: 'standings', label: 'Classificação', icon: <Trophy className="h-4 w-4" /> },
    { id: 'stages', label: 'Etapas', icon: <Calendar className="h-4 w-4" /> },
    { id: 'drivers', label: 'Pilotos', icon: <Users className="h-4 w-4" /> },
    { id: 'import', label: 'Importar PDF', icon: <FileUp className="h-4 w-4" />, organizerOnly: true },
    { id: 'admin', label: 'Grupo & SQL', icon: <ShieldCheck className="h-4 w-4" />, organizerOnly: true },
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
                Fórmula CLT
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-f1-muted">
                Kart · 2027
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
                  {item.organizerOnly && !isOrganizer && (
                    <Lock className="h-3 w-3 opacity-60" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Botao de Papel (Membro / Organizador) */}
          <button
            type="button"
            onClick={() => {
              if (isOrganizer) {
                setRole('member');
                if (activeTab === 'import' || activeTab === 'admin') {
                  setActiveTab('standings');
                }
              } else {
                setPinModalOpen(true);
              }
            }}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              isOrganizer
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-f1-border bg-f1-surface text-slate-300 hover:border-f1-red hover:text-white'
            }`}
          >
            {isOrganizer ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>{isOrganizer ? 'Organizador' : 'Membro'}</span>
          </button>
        </div>
      </header>

      {/* Conteudo Principal */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'standings' && (
          <StandingsView
            championship={championship}
            standings={standings}
            stages={stages}
            totalSessions={sessions.length}
            onSelectStage={handleSelectStageFromHome}
          />
        )}

        {activeTab === 'stages' && (
          <StagesView
            stages={stages}
            sessions={sessions}
            drivers={drivers}
            selectedStageId={selectedStageId}
            isOrganizer={isOrganizer}
            onSelectStage={setSelectedStageId}
            loadSessionResults={(sessionId) => repo.getSessionResults(sessionId)}
            onDeleteSession={async (sessionId) => {
              await repo.deleteSession(sessionId);
              await refreshAll(repo);
            }}
          />
        )}

        {activeTab === 'drivers' && (
          <DriversView
            drivers={drivers}
            aliases={aliases}
            isOrganizer={isOrganizer}
            onCreateDriver={async (name, color) => {
              await repo.createDriver(name, color);
              await refreshAll(repo);
            }}
            onAddAlias={async (driverId, rawPdfName) => {
              await repo.upsertAlias(driverId, rawPdfName);
              await refreshAll(repo);
            }}
            onDeleteAlias={async (aliasId) => {
              await repo.deleteAlias(aliasId);
              await refreshAll(repo);
            }}
          />
        )}

        {activeTab === 'import' && isOrganizer && (
          <ImportPdfView
            stages={stages}
            drivers={drivers}
            aliases={aliases}
            checkDuplicateHash={(hash) => repo.hasSessionWithHash(hash)}
            onCreateQuickDriver={async (officialName) => {
              const created = await repo.createDriver(officialName, '#E10600');
              await refreshAll(repo);
              return created;
            }}
            onConfirmImport={async (input: {
              stageId: string;
              parsed: ParsedLapTimePdf;
              resolvedRows: ResolvedImportRow[];
            }) => {
              await repo.importSession({
                ...input,
                importedByMemberId: 'mbr_founder',
              });
              await refreshAll(repo);
            }}
          />
        )}

        {activeTab === 'admin' && isOrganizer && (
          <AdminView
            members={members}
            invites={invites}
            onCreateInvite={async (inviteRole, targetName) => {
              const inv = await repo.createInvite({
                role: inviteRole,
                targetName,
                createdByMemberId: 'mbr_founder',
              });
              await refreshAll(repo);
              return inv;
            }}
            onRevokeInvite={async (inviteId) => {
              await repo.revokeInvite(inviteId);
              await refreshAll(repo);
            }}
            onUpdateMemberRole={async (memberId, newRole) => {
              await repo.updateMemberRole(memberId, newRole);
              await refreshAll(repo);
            }}
            onRemoveMember={async (memberId) => {
              await repo.removeMember(memberId);
              await refreshAll(repo);
            }}
            onUpdatePinHash={async (newPinHash) => {
              await repo.updateOrganizerPinHash(newPinHash);
              await refreshAll(repo);
            }}
            onExportSqlite={async () => {
              const bytes = await repo.exportSqliteBytes();
              const copy = new Uint8Array(bytes.byteLength);
              copy.set(bytes);
              downloadBlob(
                new Blob([copy.buffer], { type: 'application/x-sqlite3' }),
                `formulaclt-2027-${new Date().toISOString().slice(0, 10)}.sqlite`
              );
            }}
            onExportJson={async () => {
              const json = await repo.exportJsonSnapshot();
              downloadBlob(
                new Blob([json], { type: 'application/json' }),
                `formulaclt-2027-${new Date().toISOString().slice(0, 10)}.json`
              );
            }}
            onImportSqlite={async (file) => {
              const buf = await file.arrayBuffer();
              await repo.importSqliteBytes(new Uint8Array(buf));
              await refreshAll(repo);
            }}
            onResetFactory={async () => {
              await repo.resetToFactorySeed();
              await refreshAll(repo);
            }}
          />
        )}
      </main>

      {/* Navegacao Mobile Inferior */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-f1-border bg-f1-surface/95 backdrop-blur-md md:hidden"
        aria-label="Navegação mobile"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold uppercase tracking-wide transition ${
                  active ? 'text-f1-red' : 'text-f1-muted'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modais */}
      <PinModal
        isOpen={pinModalOpen}
        expectedHash={championship.organizerPinHash}
        onClose={() => setPinModalOpen(false)}
        onUnlocked={() => {
          setRole('organizer');
          setPinModalOpen(false);
        }}
      />

      <InviteAcceptModal
        token={pendingInviteToken}
        onClose={() => {
          setPendingInviteToken(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('invite');
          window.history.replaceState({}, '', url.toString());
        }}
        onAccept={async (token, displayName, contact) => {
          const member = await repo.acceptInvite(token, displayName, contact);
          await refreshAll(repo);
          return member;
        }}
      />
    </div>
  );
}
export default App;
