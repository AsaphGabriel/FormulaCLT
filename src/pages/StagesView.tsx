import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Filter,
  Pencil,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  Championship,
  Driver,
  Session,
  SessionResult,
  Stage,
  StageStatus,
} from '../domain/types';
import { formatMsToLapTime } from '../domain/timeFormat';
import { downloadSessionCardPng } from '../services/shareCard';

interface StagesViewProps {
  championship: Championship;
  stages: Stage[];
  sessions: Session[];
  drivers: Driver[];
  selectedStageId: string | null;
  isOrganizer: boolean;
  onSelectStage: (stageId: string) => void;
  loadSessionResults: (sessionId: string) => Promise<SessionResult[]>;
  onUpdateStage: (
    stageId: string,
    patch: { status?: StageStatus; scheduledDate?: string | null }
  ) => Promise<void>;
  onUpdateResultDriver: (
    resultId: string,
    driverId: string | null,
    saveAlias: boolean
  ) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
}

const SESSION_TYPE_LABELS: Record<Session['sessionType'], string> = {
  race: 'Corrida',
  qualifying: 'Classificação',
  heat: 'Bateria',
};

export const StagesView: React.FC<StagesViewProps> = ({
  championship,
  stages,
  sessions,
  drivers,
  selectedStageId,
  isOrganizer,
  onSelectStage,
  loadSessionResults,
  onUpdateStage,
  onUpdateResultDriver,
  onDeleteSession,
}) => {
  const activeStageId = selectedStageId ?? stages[0]?.id ?? null;
  const stageSessions = sessions.filter((s) => s.stageId === activeStageId);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [results, setResults] = useState<SessionResult[]>([]);
  const [onlyOfficial, setOnlyOfficial] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);

  // M03: edicao de etapa (data e status)
  const [editingStage, setEditingStage] = useState(false);
  const [stageDateInput, setStageDateInput] = useState('');
  const [stageStatusInput, setStageStatusInput] = useState<StageStatus>('scheduled');

  // M02: correcao de vinculo pos-importacao
  const [editingResultId, setEditingResultId] = useState<string | null>(null);
  const [editDriverChoice, setEditDriverChoice] = useState<string>('__avulso__');
  const [editSaveAlias, setEditSaveAlias] = useState(true);

  const driverMap = new Map(drivers.map((d) => [d.id, d]));
  const activeDrivers = drivers.filter((d) => d.active);

  useEffect(() => {
    const firstId = stageSessions[0]?.id ?? null;
    setActiveSessionId(firstId);
    setEditingStage(false);
    setEditingResultId(null);
  }, [activeStageId, sessions.length]);

  const reloadResults = async (sessionId: string) => {
    setLoadingResults(true);
    try {
      const rows = await loadSessionResults(sessionId);
      setResults(rows);
    } finally {
      setLoadingResults(false);
    }
  };

  useEffect(() => {
    if (!activeSessionId) {
      setResults([]);
      return;
    }
    void reloadResults(activeSessionId);
  }, [activeSessionId]);

  const activeStage = stages.find((s) => s.id === activeStageId);
  const activeSession = stageSessions.find((s) => s.id === activeSessionId);
  const visibleResults = onlyOfficial ? results.filter((r) => r.isOfficialDriver) : results;

  const openStageEdit = () => {
    if (!activeStage) return;
    setStageDateInput(activeStage.scheduledDate ?? '');
    setStageStatusInput(activeStage.status);
    setEditingStage(true);
  };

  const handleSaveStage = async () => {
    if (!activeStage) return;
    await onUpdateStage(activeStage.id, {
      scheduledDate: stageDateInput.trim() || null,
      status: stageStatusInput,
    });
    setEditingStage(false);
  };

  const openResultEdit = (row: SessionResult) => {
    setEditingResultId(row.id);
    setEditDriverChoice(row.driverId ?? '__avulso__');
    setEditSaveAlias(true);
  };

  const handleSaveResultDriver = async (resultId: string) => {
    const targetDriverId = editDriverChoice === '__avulso__' ? null : editDriverChoice;
    await onUpdateResultDriver(resultId, targetDriverId, Boolean(targetDriverId && editSaveAlias));
    setEditingResultId(null);
    if (activeSessionId) {
      await reloadResults(activeSessionId);
    }
  };

  const handleDelete = async (sessionId: string) => {
    if (!window.confirm('Remover esta sessão importada e seus resultados?')) return;
    await onDeleteSession(sessionId);
  };

  return (
    <div className="space-y-6">
      {/* Seletor horizontal de etapas */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {stages.map((stage) => {
          const selected = stage.id === activeStageId;
          const hasSessions = (stage.sessionCount ?? 0) > 0;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectStage(stage.id)}
              className={`shrink-0 rounded-xl border px-3.5 py-2.5 text-left transition ${
                selected
                  ? 'border-f1-red bg-f1-red/15 text-white'
                  : 'border-f1-border bg-f1-surface text-slate-300 hover:bg-f1-card'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
                {stage.status === 'cancelled' ? (
                  <X className="h-3.5 w-3.5 text-red-400" />
                ) : hasSessions || stage.status === 'completed' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                )}
                <span>{stage.name}</span>
              </div>
              <div className="mt-0.5 font-display text-sm font-bold uppercase tracking-wide">
                {stage.monthLabel}
              </div>
              {stage.scheduledDate && (
                <div className="mt-0.5 font-mono text-[10px] text-f1-muted">
                  {stage.scheduledDate}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Cabecalho da Etapa */}
      {activeStage && (
        <div className="rounded-2xl border border-f1-border bg-f1-surface p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-f1-red">
                <span>
                  {activeStage.name} · {activeStage.monthLabel} {championship.seasonYear}
                </span>
                {activeStage.scheduledDate && (
                  <span className="rounded bg-f1-bg px-2 py-0.5 font-mono text-[11px] text-slate-200">
                    {activeStage.scheduledDate}
                  </span>
                )}
                {activeStage.status === 'cancelled' && (
                  <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">
                    Cancelada
                  </span>
                )}
              </div>
              <h2 className="font-display text-2xl font-bold italic uppercase text-white">
                Sessões e Resultados Importados
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOrganizer && !editingStage && (
                <button
                  type="button"
                  onClick={openStageEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-f1-border bg-f1-card px-3 py-2 text-xs font-semibold text-slate-200 hover:border-f1-red"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar Etapa
                </button>
              )}

              {stageSessions.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setOnlyOfficial((v) => !v)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      onlyOfficial
                        ? 'border-f1-red/50 bg-f1-red/15 text-white'
                        : 'border-f1-border bg-f1-card text-slate-300'
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    {onlyOfficial ? 'Só Campeonato' : 'Bateria Completa'}
                  </button>

                  {activeSession && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadSessionCardPng(
                          championship,
                          activeStage,
                          activeSession,
                          visibleResults,
                          drivers
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-f1-border bg-f1-card px-3 py-2 text-xs font-semibold text-slate-200 hover:border-f1-red"
                    >
                      <Download className="h-3.5 w-3.5 text-f1-red" />
                      Card PNG
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* M03: Formulario inline de edicao de etapa */}
          {editingStage && isOrganizer && (
            <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-f1-border bg-f1-bg/70 p-4">
              <div>
                <label className="mb-1 block text-[11px] uppercase tracking-wider text-f1-muted">
                  Data / Local Agendado
                </label>
                <input
                  type="text"
                  value={stageDateInput}
                  onChange={(e) => setStageDateInput(e.target.value)}
                  placeholder="Ex.: 18/01 · Kart Point Pista 01"
                  className="w-60 rounded-lg border border-f1-border bg-f1-surface px-3 py-1.5 text-xs text-white focus:border-f1-red focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] uppercase tracking-wider text-f1-muted">
                  Status
                </label>
                <select
                  value={stageStatusInput}
                  onChange={(e) => setStageStatusInput(e.target.value as StageStatus)}
                  className="rounded-lg border border-f1-border bg-f1-surface px-3 py-1.5 text-xs text-white focus:border-f1-red focus:outline-none"
                >
                  <option value="scheduled">Agendada</option>
                  <option value="completed">Realizada</option>
                  <option value="cancelled">Cancelada</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSaveStage}
                  className="inline-flex items-center gap-1 rounded-lg bg-f1-red px-3 py-1.5 text-xs font-semibold text-white hover:bg-f1-redHover"
                >
                  <Check className="h-3.5 w-3.5" />
                  Salvar
                </button>
                <button
                  type="button"
                  onClick={() => setEditingStage(false)}
                  className="rounded-lg border border-f1-border px-3 py-1.5 text-xs text-slate-300"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {stageSessions.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-f1-border bg-f1-bg/50 px-6 py-10 text-center">
              <Calendar className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-300">
                Nenhum PDF importado para {activeStage.name} ({activeStage.monthLabel}).
              </p>
              <p className="mt-1 text-xs text-f1-muted">
                Um Gerenciador pode subir um ou mais PDFs do LapTime na aba Importar PDF.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {/* Tabs de sessoes da etapa */}
              <div className="flex flex-wrap gap-2">
                {stageSessions.map((sess) => (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => setActiveSessionId(sess.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                      sess.id === activeSessionId
                        ? 'border-f1-red bg-f1-card text-white'
                        : 'border-f1-border bg-f1-bg/60 text-f1-muted hover:text-white'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5 text-f1-red" />
                    <span>{sess.title}</span>
                    <span className="rounded bg-f1-surface px-1.5 py-0.5 text-[10px] uppercase">
                      {SESSION_TYPE_LABELS[sess.sessionType]}
                    </span>
                  </button>
                ))}
              </div>

              {/* Metadados da sessao selecionada */}
              {activeSession && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-f1-border bg-f1-bg/60 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-slate-300">
                    <span>
                      <strong className="text-f1-muted">Arquivo:</strong> {activeSession.sourcePdfName}
                    </span>
                    {activeSession.trackName && (
                      <span>
                        <strong className="text-f1-muted">Pista:</strong> {activeSession.trackName}
                      </span>
                    )}
                    {activeSession.eventDate && (
                      <span>
                        <strong className="text-f1-muted">Data:</strong> {activeSession.eventDate}
                      </span>
                    )}
                    {activeSession.overallBestLapRawName && (
                      <span className="inline-flex items-center gap-1 text-purple-300">
                        <Zap className="h-3.5 w-3.5" />
                        Melhor Volta: {activeSession.overallBestLapRawName} (
                        {formatMsToLapTime(activeSession.overallBestLapMs)})
                      </span>
                    )}
                  </div>

                  {isOrganizer && (
                    <button
                      type="button"
                      onClick={() => handleDelete(activeSession.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir Sessão
                    </button>
                  )}
                </div>
              )}

              {/* Tabela de tempos */}
              <div className="overflow-x-auto rounded-xl border border-f1-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-f1-border bg-f1-bg text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
                      <th className="px-3 py-2.5">Pos</th>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Piloto</th>
                      <th className="px-3 py-2.5 text-right">Melhor Volta</th>
                      <th className="px-3 py-2.5 text-right">Tempo Total</th>
                      <th className="hidden px-3 py-2.5 text-right md:table-cell">Gap</th>
                      <th className="hidden px-3 py-2.5 text-center sm:table-cell">Voltas</th>
                      <th className="hidden px-3 py-2.5 text-right lg:table-cell">Vel. Méd.</th>
                      {isOrganizer && <th className="px-3 py-2.5 text-center">Vínculo</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-f1-border/50">
                    {loadingResults ? (
                      <tr>
                        <td colSpan={isOrganizer ? 9 : 8} className="px-4 py-8 text-center text-f1-muted">
                          Carregando resultados...
                        </td>
                      </tr>
                    ) : visibleResults.length === 0 ? (
                      <tr>
                        <td colSpan={isOrganizer ? 9 : 8} className="px-4 py-8 text-center text-f1-muted">
                          Nenhum piloto oficial vinculado nesta sessão. Alterne o filtro para ver a bateria completa.
                        </td>
                      </tr>
                    ) : (
                      visibleResults.map((row) => {
                        const drv = row.driverId ? driverMap.get(row.driverId) : null;
                        const isEditingRow = editingResultId === row.id;

                        return (
                          <tr
                            key={row.id}
                            className={`transition hover:bg-f1-card/60 ${
                              row.isOverallBestLap ? 'bg-purple-500/10' : ''
                            }`}
                          >
                            <td className="px-3 py-2.5 font-mono font-semibold tabular-nums">
                              {row.isNc ? (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                                  NC
                                </span>
                              ) : (
                                row.positionRaw
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-f1-muted">
                              {row.kartNumber ?? '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              {isEditingRow ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={editDriverChoice}
                                    onChange={(e) => setEditDriverChoice(e.target.value)}
                                    className="rounded-lg border border-f1-red bg-f1-bg px-2 py-1 text-xs text-white"
                                  >
                                    <option value="__avulso__">Avulso (fora do campeonato)</option>
                                    {activeDrivers.map((d) => (
                                      <option key={d.id} value={d.id}>
                                        {d.officialName}
                                      </option>
                                    ))}
                                  </select>
                                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                                    <input
                                      type="checkbox"
                                      checked={editSaveAlias}
                                      onChange={(e) => setEditSaveAlias(e.target.checked)}
                                      className="accent-f1-red"
                                    />
                                    Alias
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveResultDriver(row.id)}
                                    className="rounded bg-f1-red px-2 py-1 text-[11px] font-semibold text-white"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingResultId(null)}
                                    className="rounded border border-f1-border px-2 py-1 text-[11px] text-slate-300"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span
                                    className="inline-block h-4 w-1 -skew-x-12 rounded-sm shrink-0"
                                    style={{ backgroundColor: drv?.accentColor ?? '#475569' }}
                                  />
                                  <div>
                                    <div className="font-semibold text-white">
                                      {drv ? drv.officialName : row.rawName}
                                      {!row.isOfficialDriver && (
                                        <span className="ml-2 rounded bg-slate-700/80 px-1.5 py-0.5 text-[10px] font-normal text-slate-300">
                                          Avulso
                                        </span>
                                      )}
                                    </div>
                                    {drv &&
                                      drv.officialName.toLowerCase() !== row.rawName.toLowerCase() && (
                                        <div className="text-[11px] text-f1-muted">
                                          PDF: {row.rawName}
                                        </div>
                                      )}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              <span
                                className={
                                  row.isOverallBestLap
                                    ? 'font-bold text-purple-300'
                                    : 'text-slate-200'
                                }
                              >
                                {formatMsToLapTime(row.bestLapMs)}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                              {formatMsToLapTime(row.totalTimeMs)}
                            </td>
                            <td className="hidden px-3 py-2.5 text-right font-mono tabular-nums text-f1-muted md:table-cell">
                              {row.gapRaw ?? '—'}
                            </td>
                            <td className="hidden px-3 py-2.5 text-center font-mono tabular-nums text-slate-300 sm:table-cell">
                              {row.totalLaps ?? '—'}
                            </td>
                            <td className="hidden px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 lg:table-cell">
                              {row.avgSpeedKmh !== null ? `${row.avgSpeedKmh.toFixed(2)} km/h` : '—'}
                            </td>
                            {isOrganizer && (
                              <td className="px-3 py-2.5 text-center">
                                {!isEditingRow && (
                                  <button
                                    type="button"
                                    onClick={() => openResultEdit(row)}
                                    className="rounded-md border border-f1-border bg-f1-card p-1 text-slate-300 hover:border-f1-red hover:text-white"
                                    title="Corrigir vínculo do piloto"
                                    aria-label={`Corrigir vínculo de ${row.rawName}`}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
