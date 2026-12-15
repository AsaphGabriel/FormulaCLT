import React, { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  KeyRound,
  Link2,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { hashOrganizerPin } from '../domain/security';
import type { GroupInvite, GroupMember, Role } from '../domain/types';

interface AdminViewProps {
  members: GroupMember[];
  invites: GroupInvite[];
  onCreateInvite: (role: Role, targetName: string) => Promise<GroupInvite>;
  onRevokeInvite: (inviteId: string) => Promise<void>;
  onUpdateMemberRole: (memberId: string, role: Role) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onUpdatePinHash: (newPinHash: string) => Promise<void>;
  onExportSqlite: () => Promise<void>;
  onExportJson: () => Promise<void>;
  onImportSqlite: (file: File) => Promise<void>;
  onResetFactory: () => Promise<void>;
}

export const AdminView: React.FC<AdminViewProps> = ({
  members,
  invites,
  onCreateInvite,
  onRevokeInvite,
  onUpdateMemberRole,
  onRemoveMember,
  onUpdatePinHash,
  onExportSqlite,
  onExportJson,
  onImportSqlite,
  onResetFactory,
}) => {
  const [targetName, setTargetName] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildInviteUrl = (token: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('invite', token);
    return url.toString();
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await onCreateInvite(inviteRole, targetName.trim());
      setTargetName('');
      setFeedback('Link de convite gerado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar convite.');
    }
  };

  const handleCopy = async (invite: GroupInvite) => {
    await navigator.clipboard.writeText(buildInviteUrl(invite.token));
    setCopiedId(invite.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (newPin.trim().length < 4) {
      setError('O novo PIN deve ter pelo menos 4 caracteres.');
      return;
    }
    const hash = await hashOrganizerPin(newPin.trim());
    await onUpdatePinHash(hash);
    setNewPin('');
    setFeedback('PIN de Organizador atualizado (armazenado apenas como hash SHA-256).');
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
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

      {/* Convites e Membros */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-f1-red" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Gerar Convite para o Grupo
            </h3>
          </div>
          <p className="mb-4 text-xs text-f1-muted">
            O esquema de membros, cargos e tokens já está pronto para migração ao Supabase Auth na Fase 2.
          </p>

          <form onSubmit={handleCreateInvite} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                Nome do Convidado (opcional)
              </label>
              <input
                type="text"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="Ex.: Erick Barros"
                className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                Cargo no Grupo
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Role)}
                className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
              >
                <option value="member">Membro (visualiza resultados e histórico)</option>
                <option value="organizer">Organizador (sobe PDFs, pilotos e convites)</option>
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover"
            >
              <Link2 className="h-4 w-4" />
              Gerar Link de Convite
            </button>
          </form>

          {invites.length > 0 && (
            <div className="mt-5 space-y-2 border-t border-f1-border pt-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-f1-muted">
                Convites Gerados ({invites.length})
              </div>
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-f1-border bg-f1-bg/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-white">
                      {inv.targetName || 'Convite Aberto'}{' '}
                      <span className="ml-1 rounded bg-f1-card px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                        {inv.role === 'organizer' ? 'Organizador' : 'Membro'}
                      </span>
                    </div>
                    <div className="text-[11px] text-f1-muted">Status: {inv.status}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {inv.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopy(inv)}
                          className="rounded-lg border border-f1-border bg-f1-card p-1.5 text-slate-200 hover:border-f1-red"
                          title="Copiar link de convite"
                        >
                          {copiedId === inv.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRevokeInvite(inv.id)}
                          className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20"
                          title="Revogar convite"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Membros atuais */}
        <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-f1-red" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Membros e Cargos ({members.length})
            </h3>
          </div>

          <div className="space-y-2">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-f1-border bg-f1-bg/60 px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{m.displayName}</div>
                  <div className="text-[11px] text-f1-muted">
                    {m.contact || 'Membro registrado localmente'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={m.role}
                    onChange={(e) => onUpdateMemberRole(m.id, e.target.value as Role)}
                    className="rounded-lg border border-f1-border bg-f1-card px-2.5 py-1.5 text-xs text-white focus:border-f1-red focus:outline-none"
                  >
                    <option value="member">Membro</option>
                    <option value="organizer">Organizador</option>
                  </select>
                  {m.id !== 'mbr_founder' && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m.id)}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20"
                      title="Remover membro"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Banco SQLite Local + Seguranca PIN */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-f1-red" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Banco SQL Local-Only (SQLite WASM)
            </h3>
          </div>
          <p className="text-xs text-f1-muted">
            Enquanto o banco sincronizado na nuvem (Supabase/Turso) não for ativado, você pode exportar
            o arquivo <code>.sqlite</code> consolidado para backup ou compartilhar com outro Organizador.
          </p>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onExportSqlite}
              className="inline-flex items-center gap-2 rounded-xl bg-f1-card px-4 py-2.5 text-xs font-semibold text-white border border-f1-border hover:border-f1-red"
            >
              <Download className="h-4 w-4 text-f1-red" />
              Exportar .sqlite
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-2 rounded-xl bg-f1-card px-4 py-2.5 text-xs font-semibold text-white border border-f1-border hover:border-f1-red"
            >
              <Download className="h-4 w-4 text-slate-400" />
              Exportar .json
            </button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-f1-card px-4 py-2.5 text-xs font-semibold text-white border border-f1-border hover:border-f1-red">
              <Upload className="h-4 w-4 text-emerald-400" />
              Importar .sqlite
              <input
                type="file"
                accept=".sqlite,.db"
                className="hidden"
                onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="border-t border-f1-border pt-3">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Restaurar o banco local para o estado inicial da Temporada 2027 (13 pilotos, 12 etapas, 0 sessões)?'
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
        </section>

        <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-f1-red" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Alterar PIN de Organizador
            </h3>
          </div>
          <p className="text-xs text-f1-muted">
            O PIN é gravado apenas como hash SHA-256 com salt no banco SQLite local.
          </p>
          <form onSubmit={handleChangePin} className="flex flex-col gap-3 sm:flex-row">
            <input
              type="password"
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Novo PIN (mín. 4 dígitos)"
              className="flex-1 rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
            />
            <button
              type="submit"
              disabled={newPin.trim().length < 4}
              className="rounded-xl bg-f1-red px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover disabled:opacity-50"
            >
              Atualizar PIN
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
