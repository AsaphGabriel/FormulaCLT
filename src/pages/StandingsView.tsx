import React from 'react';
import { Calendar, CheckCircle2, Clock, Download, Flag, Info, Trophy, Users, Zap } from 'lucide-react';
import type { Championship, Driver, DriverStanding, Stage } from '../domain/types';
import { formatMsToLapTime } from '../domain/timeFormat';
import { downloadStandingsCardPng } from '../services/shareCard';

interface StandingsViewProps {
  championship: Championship;
  standings: DriverStanding[];
  stages: Stage[];
  totalSessions: number;
  onSelectStage: (stageId: string) => void;
  onSelectDriver: (driver: Driver) => void;
}

export const StandingsView: React.FC<StandingsViewProps> = ({
  championship,
  standings,
  stages,
  totalSessions,
  onSelectStage,
  onSelectDriver,
}) => {
  const completedStages = stages.filter((s) => s.status === 'completed').length;

  return (
    <div className="space-y-6">
      {/* Hero Banner inspirado no cartaz oficial */}
      <section className="relative overflow-hidden rounded-2xl border border-f1-border bg-gradient-to-br from-f1-surface via-f1-card to-[#1a0d11] p-6 sm:p-8">
        <div className="absolute right-0 top-0 h-1 w-full f1-stripe" />
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-f1-red/40 bg-f1-red/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-f1-red">
                <Flag className="h-3.5 w-3.5" />
                Campeonato de Kart · Temporada {championship.seasonYear}
              </span>
              <span className="rounded-full border border-f1-border bg-f1-bg/80 px-3 py-1 font-mono text-xs font-semibold text-slate-200">
                CÓDIGO: {championship.code}
              </span>
            </div>
            <h1 className="font-display text-4xl font-extrabold italic uppercase tracking-tight text-white sm:text-5xl">
              {championship.name}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-f1-muted">
              Resultados oficiais extraídos exclusivamente dos relatórios PDF do LapTime.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-f1-border bg-f1-bg/70 px-3.5 py-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-xs uppercase text-f1-muted">
                <Trophy className="h-3.5 w-3.5 text-f1-red" />
                <span>Etapas</span>
              </div>
              <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-white">
                {completedStages}/{championship.totalStages}
              </div>
            </div>
            <div className="rounded-xl border border-f1-border bg-f1-bg/70 px-3.5 py-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-xs uppercase text-f1-muted">
                <Users className="h-3.5 w-3.5 text-f1-red" />
                <span>Pilotos</span>
              </div>
              <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-white">
                {standings.length}
              </div>
            </div>
            <div className="rounded-xl border border-f1-border bg-f1-bg/70 px-3.5 py-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-xs uppercase text-f1-muted">
                <Calendar className="h-3.5 w-3.5 text-f1-red" />
                <span>PDFs</span>
              </div>
              <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-white">
                {totalSessions}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Aviso transparente sobre pontuacao futura */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p>
          <strong className="font-semibold text-amber-100">Pontuação automática em definição:</strong>{' '}
          os pontos permanecem zerados enquanto as regras do campeonato não forem oficializadas. Todos
          os tempos, posições, voltas e melhores voltas dos PDFs já ficam gravados no SQLite para
          cálculo retroativo automático na Fase 2.
        </p>
      </div>

      {/* Grid Principal: Classificacao (esquerda) + Calendario de Etapas (direita) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Tabela de Classificacao */}
        <div className="rounded-2xl border border-f1-border bg-f1-surface lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-f1-border px-5 py-4">
            <h2 className="font-display text-xl font-bold italic uppercase tracking-wide text-white">
              Classificação do Campeonato
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadStandingsCardPng(championship, standings, stages)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-f1-border bg-f1-card px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-f1-red hover:text-white"
                title="Baixar imagem pronta para WhatsApp"
              >
                <Download className="h-3.5 w-3.5 text-f1-red" />
                <span>Card PNG</span>
              </button>
              <span className="rounded-md bg-f1-card px-2.5 py-1 text-xs font-medium text-f1-muted">
                {championship.seasonYear}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-f1-border/80 bg-f1-bg/50 text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
                  <th className="px-4 py-3">Pos.</th>
                  <th className="px-4 py-3">Piloto</th>
                  <th className="hidden px-3 py-3 text-center sm:table-cell">Baterias</th>
                  <th className="hidden px-3 py-3 text-center md:table-cell">Melhor Pos.</th>
                  <th className="hidden px-3 py-3 text-right sm:table-cell">Melhor Volta</th>
                  <th className="px-4 py-3 text-right">Pontos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-f1-border/60">
                {standings.map((item) => (
                  <tr
                    key={item.driver.id}
                    onClick={() => onSelectDriver(item.driver)}
                    className="cursor-pointer transition hover:bg-f1-card/70"
                    title="Toque para ver telemetria e histórico do piloto"
                  >
                    <td className="px-4 py-3.5 font-display text-lg font-bold tabular-nums text-slate-300">
                      {item.rank}º
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-block h-5 w-1.5 -skew-x-12 rounded-sm shrink-0"
                          style={{ backgroundColor: item.driver.accentColor }}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="font-display text-base font-bold italic uppercase tracking-wide text-white sm:text-lg">
                            {item.driver.officialName}
                          </div>
                          {item.overallBestLapsCount > 0 && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-purple-300">
                              <Zap className="h-3 w-3" />
                              {item.overallBestLapsCount}x Melhor Volta Geral
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3.5 text-center font-mono text-xs tabular-nums text-slate-300 sm:table-cell">
                      {item.sessionsCount}
                    </td>
                    <td className="hidden px-3 py-3.5 text-center font-mono text-xs tabular-nums text-slate-300 md:table-cell">
                      {item.bestPosition !== null ? `P${item.bestPosition}` : '—'}
                    </td>
                    <td className="hidden px-3 py-3.5 text-right font-mono text-xs tabular-nums text-slate-300 sm:table-cell">
                      {formatMsToLapTime(item.bestLapMs)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-display text-xl font-bold tabular-nums text-white">
                      {item.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Calendario de Etapas */}
        <aside className="rounded-2xl border border-f1-border bg-f1-surface lg:col-span-4">
          <div className="flex items-center justify-between border-b border-f1-border px-5 py-4">
            <h2 className="font-display text-xl font-bold italic uppercase tracking-wide text-white">
              Calendário de Etapas
            </h2>
            <span className="text-xs text-f1-muted">1 por mês</span>
          </div>
          <div className="divide-y divide-f1-border/50 p-2">
            {stages.map((stage) => {
              const isDone = stage.status === 'completed';
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => onSelectStage(stage.id)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-f1-card"
                >
                  <div className="flex items-center gap-3">
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <div>
                      <div className="font-display text-sm font-bold uppercase tracking-wider text-white">
                        {stage.name}
                        <span className="mx-1.5 text-f1-muted">—</span>
                        <span className="text-slate-300">{stage.monthLabel}</span>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${
                      (stage.sessionCount ?? 0) > 0
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-f1-card text-f1-muted'
                    }`}
                  >
                    {(stage.sessionCount ?? 0) > 0
                      ? `${stage.sessionCount} PDF`
                      : 'Agendada'}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
};
