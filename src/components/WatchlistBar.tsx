import React, { useState } from 'react';
import { Bookmark, Check, Copy, Plus, X } from 'lucide-react';
import type { Championship } from '../domain/types';
import { DEFAULT_CHAMPIONSHIP_CODE } from '../domain/watchlist';

interface WatchlistBarProps {
  championships: Championship[];
  activeChampionshipId: string;
  onSelect: (championshipId: string) => void;
  onAddByCode: (code: string) => Promise<void>;
  onRemoveFromWatchlist: (code: string) => void;
}

export const WatchlistBar: React.FC<WatchlistBarProps> = ({
  championships,
  activeChampionshipId,
  onSelect,
  onAddByCode,
  onRemoveFromWatchlist,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const activeChamp = championships.find((c) => c.id === activeChampionshipId);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setError(null);
    setAdding(true);
    try {
      await onAddByCode(codeInput.trim());
      setCodeInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código não encontrado.');
    } finally {
      setAdding(false);
    }
  };

  const handleCopyShareLink = async (code: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('code', code);
    await navigator.clipboard.writeText(url.toString());
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="border-b border-f1-border/70 bg-f1-surface/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
            <Bookmark className="h-3.5 w-3.5 text-f1-red" />
            Watchlist:
          </span>

          {championships.map((champ) => {
            const isActive = champ.id === activeChampionshipId;
            const canRemove =
              championships.length > 1 && champ.code !== DEFAULT_CHAMPIONSHIP_CODE;
            return (
              <div
                key={champ.id}
                className={`inline-flex items-center rounded-lg border text-xs transition ${
                  isActive
                    ? 'border-f1-red bg-f1-red/15 text-white'
                    : 'border-f1-border bg-f1-bg/70 text-slate-300 hover:bg-f1-card'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(champ.id)}
                  className="flex items-center gap-1.5 px-2.5 py-1 font-medium"
                >
                  <span className="font-mono text-[10px] text-f1-red">{champ.code}</span>
                  <span>{champ.name}</span>
                </button>
                {canRemove && (
                  <button
                    type="button"
                    onClick={() => onRemoveFromWatchlist(champ.code)}
                    className="pr-2 text-f1-muted hover:text-red-400"
                    title="Remover da Watchlist"
                    aria-label={`Remover ${champ.code}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}

          {activeChamp && (
            <button
              type="button"
              onClick={() => handleCopyShareLink(activeChamp.code)}
              className="inline-flex items-center gap-1 rounded-lg border border-f1-border bg-f1-bg/60 px-2 py-1 text-[11px] text-f1-muted transition hover:border-f1-red hover:text-white"
              title="Copiar link direto deste campeonato"
            >
              {copiedCode === activeChamp.code ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span className="text-emerald-300">Link copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Compartilhar {activeChamp.code}</span>
                </>
              )}
            </button>
          )}
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-1.5">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="Adicionar código..."
            aria-label="Código do campeonato para Watchlist"
            className="w-36 rounded-lg border border-f1-border bg-f1-bg px-2.5 py-1 font-mono text-xs uppercase text-white placeholder:text-slate-600 focus:border-f1-red focus:outline-none sm:w-40"
          />
          <button
            type="submit"
            disabled={adding || !codeInput.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-f1-card border border-f1-border px-2.5 py-1 text-xs font-semibold text-white transition hover:border-f1-red disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 text-f1-red" />
            <span>Seguir</span>
          </button>
        </form>
      </div>
      {error && (
        <div className="mx-auto max-w-7xl px-4 pb-2 text-xs text-red-300 sm:px-6">{error}</div>
      )}
    </div>
  );
};
