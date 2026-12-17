import React, { useEffect, useMemo, useState } from 'react';
import { Heart, MessageSquare, Send, Star, Trash2 } from 'lucide-react';
import { ChampagneIcon } from '../components/MotorsportIcons';
import { getDriverInitials, sanitizeImageUrl } from '../domain/imageUtils';
import type {
  Driver,
  FanComment,
  FanReaction,
  FanStats,
  Team,
} from '../domain/types';
import { loadSavedFanName, saveFanName } from '../domain/watchlist';

interface FansViewProps {
  drivers: Driver[];
  teams: Team[];
  fanStats: FanStats[];
  comments: FanComment[];
  canModerate: boolean;
  onToggleVote: (driverId: string, reaction: FanReaction) => Promise<void>;
  onSubmitComment: (driverId: string, displayName: string, body: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

export const FansView: React.FC<FansViewProps> = ({
  drivers,
  teams,
  fanStats,
  comments,
  canModerate,
  onToggleVote,
  onSubmitComment,
  onDeleteComment,
}) => {
  const activeDrivers = useMemo(() => drivers.filter((d) => d.active), [drivers]);
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);
  const statsMap = useMemo(() => new Map(fanStats.map((s) => [s.driverId, s])), [fanStats]);

  const [displayName, setDisplayName] = useState(() => loadSavedFanName());
  const [selectedDriverId, setSelectedDriverId] = useState(activeDrivers[0]?.id ?? '');
  const [body, setBody] = useState('');
  const [filterDriverId, setFilterDriverId] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [votingKey, setVotingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedDriverId && activeDrivers[0]) {
      setSelectedDriverId(activeDrivers[0].id);
    }
  }, [activeDrivers, selectedDriverId]);

  const leaderboard = useMemo(() => {
    return activeDrivers
      .map((driver) => {
        const s = statsMap.get(driver.id) ?? {
          driverId: driver.id,
          likes: 0,
          favorites: 0,
          viewerLiked: false,
          viewerFavorited: false,
        };
        return { driver, stats: s, score: s.likes + s.favorites * 2 };
      })
      .sort((a, b) => b.score - a.score || b.stats.favorites - a.stats.favorites);
  }, [activeDrivers, statsMap]);

  const visibleComments = useMemo(
    () =>
      filterDriverId === 'all'
        ? comments
        : comments.filter((c) => c.driverId === filterDriverId),
    [comments, filterDriverId]
  );

  const handleVote = async (driverId: string, reaction: FanReaction) => {
    setError(null);
    const key = `${driverId}:${reaction}`;
    setVotingKey(key);
    try {
      await onToggleVote(driverId, reaction);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar voto.');
    } finally {
      setVotingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const targetId = selectedDriverId || activeDrivers[0]?.id;
    if (!targetId) return;
    setSubmitting(true);
    try {
      await onSubmitComment(targetId, displayName.trim(), body.trim());
      saveFanName(displayName.trim());
      setBody('');
      setFeedback('Comentário publicado no mural da torcida!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o comentário.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecalho Torcida */}
      <section className="rounded-2xl border border-f1-border bg-gradient-to-r from-f1-surface via-f1-card to-[#1a0d11] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-f1-red">
              <ChampagneIcon className="h-4 w-4" />
              Arquibancada & Engajamento
            </div>
            <h2 className="font-display text-3xl font-extrabold italic uppercase text-white">
              Torcida da Fórmula CLT
            </h2>
            <p className="mt-1 text-xs text-f1-muted">
              Curta e favorite seus pilotos sem precisar criar conta, e mande recados no mural (cooldown de 30s).
            </p>
          </div>
          {leaderboard[0] && leaderboard[0].score > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                Piloto da Galera
              </div>
              <div className="font-display text-xl font-bold italic uppercase text-white">
                {leaderboard[0].driver.officialName}
              </div>
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Grid de Votacao */}
      <section className="rounded-2xl border border-f1-border bg-f1-surface p-5">
        <h3 className="mb-4 font-display text-xl font-bold italic uppercase text-white">
          Ranking da Torcida
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {leaderboard.map(({ driver, stats }, idx) => {
            const team = driver.teamId ? teamMap.get(driver.teamId) : null;
            return (
              <div
                key={driver.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-f1-border bg-f1-bg/70 p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="font-display text-lg font-bold text-f1-muted">
                    {idx + 1}º
                  </span>
                  {sanitizeImageUrl(driver.photoUrl) ? (
                    <img
                      src={sanitizeImageUrl(driver.photoUrl)!}
                      alt={driver.officialName}
                      className="h-10 w-10 shrink-0 rounded-full border border-f1-border object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-f1-card font-display text-xs font-bold text-white"
                      style={{ borderColor: driver.accentColor }}
                    >
                      {getDriverInitials(driver.officialName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold italic uppercase text-white">
                      {driver.driverNumber !== null && (
                        <span className="mr-1 font-mono text-xs not-italic text-f1-red">
                          #{driver.driverNumber}
                        </span>
                      )}
                      {driver.officialName}
                    </div>
                    {team && <div className="truncate text-[11px] text-f1-muted">{team.name}</div>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={votingKey === `${driver.id}:like`}
                    onClick={() => handleVote(driver.id, 'like')}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      stats.viewerLiked
                        ? 'border-f1-red bg-f1-red/20 text-white'
                        : 'border-f1-border bg-f1-card text-slate-300 hover:border-f1-red'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${stats.viewerLiked ? 'fill-f1-red text-f1-red' : ''}`}
                    />
                    <span>{stats.likes}</span>
                  </button>
                  <button
                    type="button"
                    disabled={votingKey === `${driver.id}:favorite`}
                    onClick={() => handleVote(driver.id, 'favorite')}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      stats.viewerFavorited
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-f1-border bg-f1-card text-slate-300 hover:border-amber-400'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        stats.viewerFavorited ? 'fill-amber-400 text-amber-400' : ''
                      }`}
                    />
                    <span>{stats.favorites}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mural de Comentarios */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-3 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-f1-red" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Mandar Recado no Mural
            </h3>
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
              Seu Nome ou Apelido
            </label>
            <input
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex.: Asaph / Bolelli"
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
              Para qual piloto?
            </label>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
            >
              {activeDrivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.officialName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs uppercase tracking-wider text-f1-muted">
              <span>Comentário</span>
              <span className="font-mono">{body.length}/400</span>
            </div>
            <textarea
              rows={3}
              maxLength={400}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Bora acelerar na próxima etapa..."
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || displayName.trim().length < 2 || body.trim().length < 3}
            className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? 'Enviando...' : 'Publicar Comentário'}
          </button>
        </form>

        <section className="rounded-2xl border border-f1-border bg-f1-surface p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Mural ({visibleComments.length})
            </h3>
            <select
              value={filterDriverId}
              onChange={(e) => setFilterDriverId(e.target.value)}
              className="rounded-lg border border-f1-border bg-f1-bg px-2.5 py-1.5 text-xs text-white focus:border-f1-red focus:outline-none"
            >
              <option value="all">Todos os pilotos</option>
              {activeDrivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.officialName}
                </option>
              ))}
            </select>
          </div>

          {visibleComments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-f1-border bg-f1-bg/50 px-4 py-10 text-center text-xs text-f1-muted">
              Nenhum recado ainda. Seja o primeiro a comentar!
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {visibleComments.map((c) => {
                const drv = driverMap.get(c.driverId);
                return (
                  <article
                    key={c.id}
                    className="rounded-xl border border-f1-border bg-f1-bg/70 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-semibold text-white">{c.displayName}</span>
                        {drv && (
                          <span className="ml-2 rounded bg-f1-card px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                            {drv.officialName}
                          </span>
                        )}
                        <div className="mt-0.5 text-[10px] text-f1-muted">
                          {new Date(c.createdAt).toLocaleString('pt-BR')}
                        </div>
                      </div>
                      {canModerate && (
                        <button
                          type="button"
                          onClick={() => onDeleteComment(c.id)}
                          className="rounded-lg border border-red-500/30 bg-red-500/10 p-1 text-red-300 hover:bg-red-500/20"
                          title="Excluir comentário (moderação)"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-slate-200 leading-relaxed">
                      {c.body}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
