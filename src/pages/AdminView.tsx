import React, { useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  Flag,
  KeyRound,
  Plus,
  RotateCcw,
  Shield,
  Upload,
  UserPlus,
} from 'lucide-react';
import type {
  Championship,
  DataBackendMode,
  ManagerProfile,
} from '../domain/types';

interface AdminViewProps {
  backendMode: DataBackendMode;
  currentManager: ManagerProfile;
  allChampionships: Championship[];
  managers: ManagerProfile[];
  onCreateChampionship: (input: {
    code: string;
    name: string;
    seasonYear: number;
    totalStages: number;
  }) => Promise<void>;
  onCreateManager: (input: {
    username: string;
    password: string;
    isMaster: boolean;
    championshipIds: string[];
  }) => Promise<void>;
  onUpdateManager: (input: {
    managerId: string;
    active?: boolean;
    newPassword?: string;
    championshipIds?: string[];
  }) => Promise<void>;
  onChangeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onExportJson: () => Promise<void>;
  onExportSqlite?: () => Promise<void>;
  onImportSqlite?: (file: File) => Promise<void>;
  onResetFactory?: () => Promise<void>;
}

export const AdminView: React.FC<AdminViewProps> = ({
  backendMode,
  currentManager,
  allChampionships,
  managers,
  onCreateChampionship,
  onCreateManager,
  onUpdateManager,
  onChangeOwnPassword,
  onExportJson,
  onExportSqlite,
  onImportSqlite,
  onResetFactory,
}) => {
  // Novo Campeonato
  const [champCode, setChampCode] = useState('');
  const [champName, setChampName] = useState('');
  const [champYear, setChampYear] = useState(2027);
  const [champStages, setChampStages] = useState(12);

  // Novo Gerenciador
  const [mgrUser, setMgrUser] = useState('');
  const [mgrPass, setMgrPass] = useState('');
  const [mgrIsMaster, setMgrIsMaster] = useState(false);
  const [mgrChampIds, setMgrChampIds] = useState<string[]>(
    allChampionships[0] ? [allChampionships[0].id] : []
  );

  // Reset de senha rapida
  const [resetPwdMap, setResetPwdMap] = useState<Record<string, string>>({});
  // M08: troca de propria senha
  const [ownCurrentPwd, setOwnCurrentPwd] = useState('');
  const [ownNewPwd, setOwnNewPwd] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleChampForNewMgr = (cid: string) => {
    setMgrChampIds((prev) =>
      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
    );
  };

  const toggleChampForExistingMgr = async (mgr: ManagerProfile, cid: string) => {
    setError(null);
    setFeedback(null);
    const next = mgr.championshipIds.includes(cid)
      ? mgr.championshipIds.filter((x) => x !== cid)
      : [...mgr.championshipIds, cid];
    try {
      await onUpdateManager({ managerId: mgr.id, championshipIds: next });
      setFeedback(`Acesso de "${mgr.username}" atualizado.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar acesso.');
    }
  };

  const handleCreateChamp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await onCreateChampionship({
        code: champCode.trim(),
        name: champName.trim(),
        seasonYear: champYear,
        totalStages: champStages,
      });
      setChampCode('');
      setChampName('');
      setFeedback('Novo campeonato criado e adicionado à sua Watchlist.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar campeonato.');
    }
  };

  const handleCreateMgr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await onCreateManager({
        username: mgrUser.trim(),
        password: mgrPass,
        isMaster: mgrIsMaster,
        championshipIds: mgrIsMaster ? [] : mgrChampIds,
      });
      setMgrUser('');
      setMgrPass('');
      setMgrIsMaster(false);
      setFeedback('Novo gerenciador criado com sucesso (sem e-mail).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar gerenciador.');
    }
  };

  const handleResetPassword = async (mgr: ManagerProfile) => {
    const newPwd = (resetPwdMap[mgr.id] ?? '').trim();
    if (newPwd.length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      await onUpdateManager({ managerId: mgr.id, newPassword: newPwd });
      setResetPwdMap((prev) => ({ ...prev, [mgr.id]: '' }));
      setFeedback(`Senha de "${mgr.username}" atualizada com sucesso.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar senha.');
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file || !onImportSqlite) return;
    setError(null);
    setFeedback(null);
    try {
      await onImportSqlite(file);
      setFeedback('Banco SQLite importado e restaurado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao importar arquivo .sqlite.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Status do Backend */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4 ${
          backendMode === 'supabase'
            ? 'border-emerald-500/40 bg-emerald-500/10'
            : 'border-amber-500/40 bg-amber-500/10'
        }`}
      >
        <div className="flex items-center gap-3">
          {backendMode === 'supabase' ? (
            <Cloud className="h-5 w-5 text-emerald-400" />
          ) : (
            <Database className="h-5 w-5 text-amber-400" />
          )}
          <div>
            <div className="font-display text-base font-bold uppercase text-white">
              {backendMode === 'supabase'
                ? 'Modo Nuvem Sincronizada (Supabase PostgreSQL + RLS)'
                : 'Modo Fallback Local (SQLite WASM)'}
            </div>
            <p className="text-xs text-slate-300">
              {backendMode === 'supabase'
                ? 'Todos os membros veem os mesmos dados em tempo real pelo código do campeonato.'
                : 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nos Secrets do GitHub para sincronizar para todos.'}
            </p>
          </div>
        </div>
        <span className="rounded-lg bg-f1-bg/70 px-3 py-1 font-mono text-xs text-slate-200">
          Logado: {currentManager.username} {currentManager.isMaster ? '(Admin Master)' : '(Gerenciador)'}
        </span>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Exclusivo Admin Master: Multi-Campeonatos + Gerenciadores */}
      {currentManager.isMaster && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Novo Campeonato */}
          <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 lg:col-span-5">
            <div className="mb-4 flex items-center gap-2">
              <Flag className="h-4 w-4 text-f1-red" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Criar Novo Campeonato / Grupo
              </h3>
            </div>
            <p className="mb-4 text-xs text-f1-muted">
              Cada campeonato tem um código único. Basta passar esse código para qualquer pessoa seguir na Watchlist.
            </p>

            <form onSubmit={handleCreateChamp} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                    Código Único
                  </label>
                  <input
                    type="text"
                    value={champCode}
                    onChange={(e) => setChampCode(e.target.value.toUpperCase())}
                    placeholder="Ex.: KART27"
                    className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 font-mono text-sm uppercase text-white focus:border-f1-red focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                    Temporada
                  </label>
                  <input
                    type="number"
                    value={champYear}
                    onChange={(e) => setChampYear(Number(e.target.value))}
                    className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                  Nome do Campeonato
                </label>
                <input
                  type="text"
                  value={champName}
                  onChange={(e) => setChampName(e.target.value)}
                  placeholder="Ex.: COPA AMIGOS DF"
                  className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                  Número de Etapas (1–24)
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={champStages}
                  onChange={(e) => setChampStages(Number(e.target.value))}
                  className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={!champCode.trim() || !champName.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Criar Campeonato
              </button>
            </form>
          </section>

          {/* Criar Gerenciador (usuario + senha, sem e-mail) */}
          <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 lg:col-span-7">
            <div className="mb-4 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-f1-red" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Criar Gerenciador (Usuário + Senha)
              </h3>
            </div>
            <p className="mb-4 text-xs text-f1-muted">
              Sem e-mail. Você define o usuário, a senha inicial e exatamente quais campeonatos essa pessoa pode gerenciar.
            </p>

            <form onSubmit={handleCreateMgr} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                    Usuário
                  </label>
                  <input
                    type="text"
                    value={mgrUser}
                    onChange={(e) => setMgrUser(e.target.value)}
                    placeholder="Ex.: erick"
                    className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                    Senha (mín. 6 caracteres)
                  </label>
                  <input
                    type="password"
                    value={mgrPass}
                    onChange={(e) => setMgrPass(e.target.value)}
                    placeholder="Senha inicial"
                    className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={mgrIsMaster}
                  onChange={(e) => setMgrIsMaster(e.target.checked)}
                  className="h-4 w-4 accent-f1-red"
                />
                <span>Admin Master (pode criar campeonatos e outros gerenciadores)</span>
              </label>

              {!mgrIsMaster && (
                <div>
                  <div className="mb-1.5 text-xs uppercase tracking-wider text-f1-muted">
                    Campeonatos liberados para este gerenciador:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {allChampionships.map((c) => {
                      const checked = mgrChampIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleChampForNewMgr(c.id)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            checked
                              ? 'border-f1-red bg-f1-red/15 text-white'
                              : 'border-f1-border bg-f1-bg text-f1-muted'
                          }`}
                        >
                          <span className="font-mono text-[10px] mr-1">{c.code}</span>
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={mgrUser.trim().length < 3 || mgrPass.trim().length < 6}
                className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                Criar Gerenciador
              </button>
            </form>
          </section>

          {/* Lista de Gerenciadores Existentes */}
          <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 lg:col-span-12">
            <div className="mb-4 flex items-center gap-2">
              <Shield className="h-4 w-4 text-f1-red" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Gerenciadores Cadastrados ({managers.length})
              </h3>
            </div>

            <div className="space-y-3">
              {managers.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-f1-border bg-f1-bg/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-sm font-bold text-white">{m.username}</span>
                      <span className="ml-2 rounded bg-f1-card px-2 py-0.5 text-[10px] uppercase text-slate-300">
                        {m.isMaster ? 'Admin Master' : 'Gerenciador'}
                      </span>
                      {m.active === false && (
                        <span className="ml-2 rounded bg-red-500/20 px-2 py-0.5 text-[10px] uppercase text-red-300">
                          Desativado
                        </span>
                      )}
                    </div>

                    {m.id !== currentManager.id && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateManager({ managerId: m.id, active: m.active === false })
                        }
                        className="rounded-lg border border-f1-border bg-f1-card px-3 py-1 text-xs text-slate-300 hover:border-f1-red"
                      >
                        {m.active === false ? 'Reativar' : 'Desativar'}
                      </button>
                    )}
                  </div>

                  {!m.isMaster && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-f1-muted mr-1">Campeonatos:</span>
                      {allChampionships.map((c) => {
                        const allowed = m.championshipIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleChampForExistingMgr(m, c.id)}
                            className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                              allowed
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                                : 'border-f1-border bg-f1-surface text-f1-muted'
                            }`}
                          >
                            {c.code}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <KeyRound className="h-3.5 w-3.5 text-f1-muted" />
                    <input
                      type="password"
                      value={resetPwdMap[m.id] ?? ''}
                      onChange={(e) =>
                        setResetPwdMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Nova senha (mín. 6)"
                      className="w-48 rounded-lg border border-f1-border bg-f1-surface px-2.5 py-1 font-mono text-xs text-white focus:border-f1-red focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleResetPassword(m)}
                      className="rounded-lg border border-f1-border bg-f1-card px-3 py-1 text-xs font-semibold text-white hover:border-f1-red"
                    >
                      Trocar Senha
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Trocar propria senha (M08 - disponivel para qualquer gerenciador) */}
      <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-f1-red" />
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Alterar Minha Senha ({currentManager.username})
          </h3>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setFeedback(null);
            try {
              await onChangeOwnPassword(ownCurrentPwd, ownNewPwd);
              setOwnCurrentPwd('');
              setOwnNewPwd('');
              setFeedback('Sua senha foi alterada com sucesso.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Erro ao alterar senha.');
            }
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <input
            type="password"
            value={ownCurrentPwd}
            onChange={(e) => setOwnCurrentPwd(e.target.value)}
            placeholder="Senha atual"
            className="rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
          />
          <input
            type="password"
            value={ownNewPwd}
            onChange={(e) => setOwnNewPwd(e.target.value)}
            placeholder="Nova senha (mín. 6)"
            className="rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
          />
          <button
            type="submit"
            disabled={!ownCurrentPwd || ownNewPwd.trim().length < 6}
            className="rounded-xl bg-f1-red px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover disabled:opacity-50"
          >
            Salvar Nova Senha
          </button>
        </form>
      </section>

      {/* Backup & Exportacao */}
      <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-f1-red" />
          <h3 className="font-display text-lg font-bold uppercase text-white">
            Exportação e Backup
          </h3>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-2 rounded-xl border border-f1-border bg-f1-card px-4 py-2.5 text-xs font-semibold text-white hover:border-f1-red"
          >
            <Download className="h-4 w-4 text-slate-300" />
            Exportar .json do Campeonato
          </button>

          {onExportSqlite && (
            <button
              type="button"
              onClick={onExportSqlite}
              className="inline-flex items-center gap-2 rounded-xl border border-f1-border bg-f1-card px-4 py-2.5 text-xs font-semibold text-white hover:border-f1-red"
            >
              <Download className="h-4 w-4 text-f1-red" />
              Exportar .sqlite local
            </button>
          )}

          {onImportSqlite && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-f1-border bg-f1-card px-4 py-2.5 text-xs font-semibold text-white hover:border-f1-red">
              <Upload className="h-4 w-4 text-emerald-400" />
              Importar .sqlite local
              <input
                type="file"
                accept=".sqlite,.db"
                className="hidden"
                onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
              />
            </label>
          )}
        </div>

        {onResetFactory && currentManager.isMaster && (
          <div className="border-t border-f1-border pt-3">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Restaurar o banco SQLite local para a semente inicial (FCLT27, 13 pilotos, 12 etapas)?'
                  )
                ) {
                  void onResetFactory();
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Resetar banco local para semente inicial
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
