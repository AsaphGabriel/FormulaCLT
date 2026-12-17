import React, { useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Gauge,
  Info,
  Shield,
  Zap,
} from 'lucide-react';
import { ChampagneIcon, SteeringWheelIcon } from '../components/MotorsportIcons';
import { getDriverInitials, sanitizeImageUrl } from '../domain/imageUtils';
import { formatMsToLapTime } from '../domain/timeFormat';
import type {
  Championship,
  Driver,
  DriverStanding,
  Stage,
  TeamStanding,
} from '../domain/types';
import { downloadStandingsCardPng } from '../services/shareCard';

interface StandingsViewProps {
  championship: Championship;
  standings: DriverStanding[];
  teamStandings: TeamStanding[];
  stages: Stage[];
  totalSessions: number;
  fanLeader: { driverName: string; totalVotes: number } | null;
  onSelectStage: (stageId: string) => void;
  onSelectDriver: (driver: Driver) => void;
  onNavigateTab: (tab: 'stages' | 'drivers' | 'fans') => void;
}

export const StandingsView: React.FC<StandingsViewProps> = ({
  championship,
  standings,
  teamStandings,
  stages,
  totalSessions,
  fanLeader,
  onSelectStage,
  onSelectDriver,
  onNavigateTab,
}) => {
  const [boardTab, setBoardTab] = useState<'drivers' | 'constructors'>('drivers');
  const completedStages = stages.filter((s) => s.status === 'completed').length;
  const nextStage = stages.find((s) => s.status === 'scheduled') ?? null;
  const progressPct = Math.round((completedStages / Math.max(1, championship.totalStages)) * 100);

  return (
    <div className="space-y-6">
      {/* Hero Banner Dark Motorsport */}
      <section className="relative overflow-hidden rounded-2xl border border-f1-border bg-gradient-to-br from-f1-surface via-f1-card to-[#1e0b10] p-6 sm:p-8">
        <div className="absolute right-0 top-0 h-1 w-full f1-stripe" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 -top-8 select-none font-display text-[140px] font-black italic leading-none text-white/[0.03] sm:text-[190px]"
        >
          {championship.seasonYear}
        </div>

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-f1-red/50 bg-f1-red/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-f1-red">
                <Flag className="h-3.5 w-3.5" />
                Temporada {championship.seasonYear} · Cronometragem LapTime
              </span>
              <span className="rounded-full border border-f1-border bg-f1-bg/80 px-3 py-1 font-mono text-[11px] font-semibold text-slate-200">
                CÓDIGO: {championship.code}
              </span>
            </div>

            <h1 className="font-display text-4xl font-extrabold italic uppercase tracking-tight text-white sm:text-5xl">
              {championship.name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {championship.totalStages} etapas, {standings.length} pilotos e {teamStandings.length}{' '}
              escuderias na pista — <span className="text-white font-medium">sem atalho, sem achismo: só tempo oficial no PDF.</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('fans')}
              className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-f1-red/20 transition hover:bg-f1-redHover"
            >
              <ChampagneIcon className="h-4 w-4" />
              <span>Abrir Torcida</span>
            </button>
            <button
              type="button"
              onClick={() => downloadStandingsCardPng(championship, standings, stages)}
              className="inline-flex items-center gap-2 rounded-xl border border-f1-border bg-f1-bg/80 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-100 transition hover:border-f1-red hover:text-white"
            >
              <Download className="h-4 w-4 text-f1-red" />
              <span>Card WhatsApp</span>
            </button>
          </div>
        </div>

        {/* Barra de progresso da temporada */}
        <div className="relative mt-6 pt-4 border-t border-f1-border/60">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
            <span className="text-f1-muted">Progresso da Temporada</span>
            <span className="font-mono text-slate-200">
              {completedStages} de {championship.totalStages} etapas ({progressPct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-f1-bg">
            <div
              className="h-full rounded-full bg-gradient-to-r from-f1-red to-rose-400 transition-all duration-500"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>
      </section>

      {/* 4 Cards KPI Interativos (Clicaveis) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => (nextStage ? onSelectStage(nextStage.id) : onNavigateTab('stages'))}
          className="hud-card group rounded-2xl border border-f1-border bg-f1-surface p-4 text-left"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-f1-red" />
              Próxima Largada
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-f1-red" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold italic uppercase text-white">
            {nextStage ? `${nextStage.name} · ${nextStage.monthLabel}` : 'Temporada Encerrada'}
          </div>
          <div className="mt-0.5 truncate text-xs text-f1-muted">
            {nextStage?.scheduledDate || 'Toque para ver detalhes da etapa'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('drivers')}
          className="hud-card group rounded-2xl border border-f1-border bg-f1-surface p-4 text-left"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
            <span className="inline-flex items-center gap-1.5">
              <SteeringWheelIcon className="h-3.5 w-3.5 text-f1-red" />
              Grid Oficial
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-f1-red" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold italic uppercase text-white">
            {standings.length} Pilotos · {teamStandings.length} Equipes
          </div>
          <div className="mt-0.5 text-xs text-f1-muted">
            Ver perfis, escuderias e apelidos do PDF
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('stages')}
          className="hud-card group rounded-2xl border border-f1-border bg-f1-surface p-4 text-left"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
            <span className="inline-flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-f1-red" />
              Baterias Oficiais
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-f1-red" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold italic uppercase text-white">
            {totalSessions} PDF{totalSessions === 1 ? '' : 's'} Importado{totalSessions === 1 ? '' : 's'}
          </div>
          <div className="mt-0.5 text-xs text-f1-muted">
            Tempos de volta, NC e melhores voltas
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('fans')}
          className="hud-card group rounded-2xl border border-f1-border bg-f1-surface p-4 text-left"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
            <span className="inline-flex items-center gap-1.5">
              <ChampagneIcon className="h-3.5 w-3.5 text-amber-400" />
              Piloto da Galera
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-f1-red" />
          </div>
          <div className="mt-2 truncate font-display text-2xl font-extrabold italic uppercase text-white">
            {fanLeader ? fanLeader.driverName : 'Votação Aberta'}
          </div>
          <div className="mt-0.5 text-xs text-f1-muted">
            {fanLeader
              ? `${fanLeader.totalVotes} reação(ões) · Vote na Torcida`
              : 'Curta, favorite e mande recados no mural'}
          </div>
        </button>
      </section>

      {/* Aviso transparente sobre pontuacao futura */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p>
          <strong className="font-semibold text-amber-100">Regulamento de pontos em definição:</strong>{' '}
          vitórias, pódios e melhores voltas já são extraídos automaticamente dos PDFs; a pontuação
          será recalculada retroativamente assim que a tabela oficial for fechada.
        </p>
      </div>

      {/* Grid Principal: Tabela Classificacao (8 cols) + Painel Proxima Etapa (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-f1-border bg-f1-surface lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-f1-border px-5 py-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-f1-red">
                Disputa pelo Título
              </div>
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBoardTab('drivers')}
                  className={`rounded-lg px-3 py-1.5 font-display text-base font-bold italic uppercase tracking-wide transition ${
                    boardTab === 'drivers'
                      ? 'bg-f1-red text-white'
                      : 'bg-f1-card text-f1-muted hover:text-white'
                  }`}
                >
                  Pilotos
                </button>
                <button
                  type="button"
                  onClick={() => setBoardTab('constructors')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-display text-base font-bold italic uppercase tracking-wide transition ${
                    boardTab === 'constructors'
                      ? 'bg-f1-red text-white'
                      : 'bg-f1-card text-f1-muted hover:text-white'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Construtores ({teamStandings.length})
                </button>
              </div>
            </div>

            <span className="rounded-lg border border-f1-border bg-f1-bg px-2.5 py-1 font-mono text-[11px] text-f1-muted">
              Toque no piloto p/ telemetria
            </span>
          </div>

          {boardTab === 'drivers' ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-f1-border/80 bg-f1-bg/50 text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
                    <th className="px-4 py-3">Pos.</th>
                    <th className="px-4 py-3">Piloto</th>
                    <th className="hidden px-2.5 py-3 text-center sm:table-cell">Vit / Pód</th>
                    <th className="hidden px-2.5 py-3 text-right md:table-cell">Melhor Volta</th>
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
                            className="inline-block h-7 w-1.5 -skew-x-12 rounded-sm shrink-0"
                            style={{ backgroundColor: item.driver.accentColor }}
                            aria-hidden="true"
                          />
                          {sanitizeImageUrl(item.driver.photoUrl) ? (
                            <img
                              src={sanitizeImageUrl(item.driver.photoUrl)!}
                              alt={item.driver.officialName}
                              className="h-10 w-10 shrink-0 rounded-full border border-f1-border object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-f1-border bg-f1-card font-display text-xs font-bold text-white"
                              style={{ borderColor: `${item.driver.accentColor}66` }}
                            >
                              {getDriverInitials(item.driver.officialName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.driver.driverNumber !== null && (
                                <span className="rounded bg-f1-bg px-1.5 py-0.5 font-mono text-[11px] font-bold text-f1-red">
                                  #{item.driver.driverNumber}
                                </span>
                              )}
                              <span className="font-display text-base font-bold italic uppercase tracking-wide text-white sm:text-lg">
                                {item.driver.officialName}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-f1-muted">
                              {item.team && (
                                <span className="inline-flex items-center gap-1 text-slate-300">
                                  <span
                                    className="inline-block h-2 w-2 rounded-full"
                                    style={{ backgroundColor: item.team.accentColor }}
                                  />
                                  {item.team.name}
                                </span>
                              )}
                              {item.overallBestLapsCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 font-medium text-purple-300">
                                  <Zap className="h-3 w-3" />
                                  {item.overallBestLapsCount}x VR
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-2.5 py-3.5 text-center font-mono text-xs tabular-nums text-slate-300 sm:table-cell">
                        <span className="text-amber-300 font-semibold">{item.winsCount}</span>
                        <span className="mx-1 text-f1-muted">/</span>
                        <span>{item.podiumsCount}</span>
                      </td>
                      <td className="hidden px-2.5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-300 md:table-cell">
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
          ) : teamStandings.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Shield className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-300">
                Nenhuma escuderia cadastrada neste campeonato.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-f1-border/80 bg-f1-bg/50 text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
                    <th className="px-4 py-3">Pos.</th>
                    <th className="px-4 py-3">Escuderia</th>
                    <th className="px-3 py-3 text-center">Pilotos</th>
                    <th className="hidden px-3 py-3 text-center sm:table-cell">Vit / Pód</th>
                    <th className="hidden px-3 py-3 text-right md:table-cell">Melhor Volta</th>
                    <th className="px-4 py-3 text-right">Pontos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-f1-border/60">
                  {teamStandings.map((ts) => (
                    <tr key={ts.team.id} className="transition hover:bg-f1-card/70">
                      <td className="px-4 py-3.5 font-display text-lg font-bold tabular-nums text-slate-300">
                        {ts.rank}º
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="inline-block h-7 w-1.5 -skew-x-12 rounded-sm shrink-0"
                            style={{ backgroundColor: ts.team.accentColor }}
                          />
                          {sanitizeImageUrl(ts.team.logoUrl) ? (
                            <img
                              src={sanitizeImageUrl(ts.team.logoUrl)!}
                              alt={ts.team.name}
                              className="h-10 w-10 shrink-0 rounded-xl object-contain"
                            />
                          ) : (
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-f1-border bg-f1-card font-display text-xs font-bold text-white"
                              style={{ borderColor: `${ts.team.accentColor}66` }}
                            >
                              {getDriverInitials(ts.team.name)}
                            </div>
                          )}
                          <span className="font-display text-lg font-bold italic uppercase text-white">
                            {ts.team.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono text-xs text-slate-300">
                        {ts.driversCount}
                      </td>
                      <td className="hidden px-3 py-3.5 text-center font-mono text-xs sm:table-cell">
                        <span className="text-amber-300 font-semibold">{ts.winsCount}</span>
                        <span className="mx-1 text-f1-muted">/</span>
                        <span className="text-slate-300">{ts.podiumsCount}</span>
                      </td>
                      <td className="hidden px-3 py-3.5 text-right font-mono text-xs text-slate-300 md:table-cell">
                        {formatMsToLapTime(ts.bestLapMs)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-display text-xl font-bold text-white">
                        {ts.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Painel Lateral "Proxima Etapa" com Marca D'agua estilo F1 */}
        <aside className="flex flex-col gap-6 lg:col-span-4">
          <div className="relative overflow-hidden rounded-2xl border border-f1-border bg-gradient-to-b from-f1-surface to-[#170b0f] p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-f1-red">
                  Agenda de Corrida
                </div>
                <h2 className="font-display text-2xl font-extrabold italic uppercase text-white">
                  Próxima <span className="text-f1-red">Etapa</span>
                </h2>
              </div>
              <span className="rounded-lg border border-f1-border bg-f1-bg px-2.5 py-1 font-mono text-xs font-bold text-white">
                {nextStage ? String(nextStage.stageNumber).padStart(2, '0') : '—'} /{' '}
                {championship.totalStages}
              </span>
            </div>

            <div className="relative my-6 flex flex-col items-center rounded-2xl border border-f1-border/70 bg-f1-bg/70 px-5 py-8 text-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center select-none font-display text-[128px] font-black italic leading-none text-white/[0.04]"
              >
                {nextStage ? String(nextStage.stageNumber).padStart(2, '0') : '12'}
              </div>
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-f1-red/15 text-f1-red">
                <Flag className="h-6 w-6" />
              </div>
              <span className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-f1-red/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-f1-red">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-f1-red" />
                {nextStage ? 'Próxima Corrida' : 'Temporada Concluída'}
              </span>
              <div className="relative mt-2 font-display text-2xl font-extrabold italic uppercase text-white">
                {nextStage ? `${nextStage.name} — ${nextStage.monthLabel}` : 'Fim de Temporada'}
              </div>
              <p className="relative mt-1 text-xs text-slate-300">
                {nextStage?.scheduledDate || 'Data e pista serão anunciadas pela organização.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => (nextStage ? onSelectStage(nextStage.id) : onNavigateTab('stages'))}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-f1-border bg-f1-card px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:border-f1-red"
            >
              <span>Abrir Agenda & Resultados</span>
              <ArrowUpRight className="h-4 w-4 text-f1-red" />
            </button>
          </div>

          {/* Mini card de Escuderias */}
          {teamStandings.length > 0 && (
            <div className="rounded-2xl border border-f1-border bg-f1-surface p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-f1-red">
                    Grid de Construtores
                  </div>
                  <h3 className="font-display text-lg font-bold italic uppercase text-white">
                    {teamStandings.length} Escuderias Inscritas
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('drivers')}
                  className="text-xs font-semibold text-f1-red hover:underline"
                >
                  Ver todas
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {teamStandings.map((ts) => (
                  <button
                    key={ts.team.id}
                    type="button"
                    onClick={() => setBoardTab('constructors')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-f1-border bg-f1-bg/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-f1-red"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: ts.team.accentColor }}
                    />
                    <span>{ts.team.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Road to the Title — Mini-Grid Interativo do Calendario */}
      <section className="rounded-2xl border border-f1-border bg-f1-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-f1-red">
              Road to the Title
            </div>
            <h2 className="font-display text-2xl font-extrabold italic uppercase text-white">
              Calendário <span className="text-f1-red">{championship.seasonYear}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('stages')}
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-200 transition hover:text-f1-red"
          >
            <span>Todas as Etapas</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stages.map((stage) => {
            const isNext = nextStage?.id === stage.id;
            const isDone = stage.status === 'completed';
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => onSelectStage(stage.id)}
                className={`hud-card flex flex-col justify-between rounded-xl border p-3.5 text-left ${
                  isNext
                    ? 'border-f1-red/70 bg-f1-red/10'
                    : isDone
                    ? 'border-emerald-500/35 bg-emerald-500/5'
                    : 'border-f1-border bg-f1-bg/60'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-f1-muted">
                  <span>ETAPA {String(stage.stageNumber).padStart(2, '0')}</span>
                  {isNext ? (
                    <span className="h-2 w-2 animate-pulse rounded-full bg-f1-red" />
                  ) : isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Clock className="h-3 w-3 text-slate-600" />
                  )}
                </div>
                <div className="my-2 font-display text-lg font-extrabold italic uppercase text-white">
                  {stage.monthLabel}
                </div>
                <div className="flex items-center justify-between text-[10px] text-f1-muted">
                  <span className="truncate">
                    {stage.scheduledDate || (isDone ? 'Concluída' : 'A definir')}
                  </span>
                  <span className="font-mono">
                    {(stage.sessionCount ?? 0) > 0 ? `${stage.sessionCount} PDF` : ''}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
