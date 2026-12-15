import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import type { ManagerSession } from '../domain/types';

interface ManagerLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (username: string, password: string) => Promise<ManagerSession>;
}

export const ManagerLoginModal: React.FC<ManagerLoginModalProps> = ({
  isOpen,
  onClose,
  onLogin,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(username.trim(), password);
      setUsername('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Usuário ou senha inválidos.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manager-login-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-f1-border bg-f1-surface p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-f1-red/15 text-f1-red">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="manager-login-title"
                className="font-display text-xl font-bold uppercase tracking-wide"
              >
                Login de Gerenciador
              </h2>
              <p className="text-xs text-f1-muted">
                Apenas usuário e senha fornecidos pelo administrador (sem e-mail).
              </p>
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
            <label
              htmlFor="manager-username"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-f1-muted"
            >
              Usuário
            </label>
            <input
              id="manager-username"
              type="text"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ex.: asaph"
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-4 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-f1-red focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="manager-password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-f1-muted"
            >
              Senha
            </label>
            <input
              id="manager-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite sua senha"
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-4 py-2.5 font-mono text-sm text-white placeholder:text-slate-600 focus:border-f1-red focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-f1-border px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-f1-card"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !username.trim() || !password}
              className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-f1-redHover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
