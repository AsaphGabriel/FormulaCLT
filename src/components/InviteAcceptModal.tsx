import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { GroupMember } from '../domain/types';

interface InviteAcceptModalProps {
  token: string | null;
  onClose: () => void;
  onAccept: (token: string, displayName: string, contact: string) => Promise<GroupMember>;
}

export const InviteAcceptModal: React.FC<InviteAcceptModalProps> = ({
  token,
  onClose,
  onAccept,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!token) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Informe seu nome para entrar no grupo.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onAccept(token, displayName.trim(), contact.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aceitar o convite.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-f1-border bg-f1-surface p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold uppercase tracking-wide">
                Convite para Fórmula CLT
              </h2>
              <p className="text-xs text-f1-muted">Confirme seu nome para registrar o acesso no grupo local.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-f1-muted transition hover:bg-f1-card hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-f1-muted">
              Seu Nome
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex.: Matheus Peres"
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-f1-muted">
              Contato (opcional)
            </label>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="WhatsApp ou e-mail"
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-f1-border px-4 py-2 text-sm text-slate-300 hover:bg-f1-card"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-f1-red px-5 py-2 text-sm font-semibold text-white hover:bg-f1-redHover disabled:opacity-50"
            >
              {loading ? 'Registrando...' : 'Aceitar Convite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
