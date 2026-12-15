import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { verifyOrganizerPin } from '../domain/security';

interface PinModalProps {
  isOpen: boolean;
  expectedHash: string;
  onClose: () => void;
  onUnlocked: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
  isOpen,
  expectedHash,
  onClose,
  onUnlocked,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const valid = await verifyOrganizerPin(pin, expectedHash);
      if (!valid) {
        setError('PIN inválido. Verifique o código de Organizador.');
        return;
      }
      setPin('');
      onUnlocked();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-f1-border bg-f1-surface p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-f1-red/15 text-f1-red">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 id="pin-modal-title" className="font-display text-xl font-bold uppercase tracking-wide">
                Acesso de Organizador
              </h2>
              <p className="text-xs text-f1-muted">
                Necessário para subir PDFs, cadastrar pilotos e gerenciar convites.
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
            <label htmlFor="organizer-pin-input" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-f1-muted">
              PIN de Organizador
            </label>
            <input
              id="organizer-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Digite o PIN"
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-4 py-3 font-mono text-lg tracking-widest text-white placeholder:text-slate-600 focus:border-f1-red focus:outline-none"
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
              disabled={submitting || !pin.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-f1-redHover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Verificando...' : 'Destravar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
