import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  HelpCircle,
  Plus,
  Save,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { matchAllRows } from '../domain/matcher';
import type {
  Driver,
  DriverAlias,
  DriverMatchSuggestion,
  ParsedLapTimePdf,
  ResolvedImportRow,
  SessionType,
  Stage,
} from '../domain/types';
import { extractLapTimeFromPdfBuffer, formatMsToLapTime } from '../services/pdf/laptimeParser';

interface ImportPdfViewProps {
  stages: Stage[];
  drivers: Driver[];
  aliases: DriverAlias[];
  checkDuplicateHash: (stageId: string, hash: string) => Promise<boolean>;
  onCreateQuickDriver: (officialName: string) => Promise<Driver>;
  onConfirmImport: (input: {
    stageId: string;
    parsed: ParsedLapTimePdf;
    resolvedRows: ResolvedImportRow[];
  }) => Promise<void>;
}

interface RowDecision {
  driverId: string | null; // null => avulso
  saveAlias: boolean;
  needsResolution: boolean;
}

export const ImportPdfView: React.FC<ImportPdfViewProps> = ({
  stages,
  drivers,
  aliases,
  checkDuplicateHash,
  onCreateQuickDriver,
  onConfirmImport,
}) => {
  const [selectedStageId, setSelectedStageId] = useState<string>(stages[0]?.id ?? '');
  const [sessionTypeOverride, setSessionTypeOverride] = useState<SessionType>('race');
  const [parsed, setParsed] = useState<ParsedLapTimePdf | null>(null);
  const [suggestions, setSuggestions] = useState<DriverMatchSuggestion[]>([]);
  const [decisions, setDecisions] = useState<Record<number, RowDecision>>({});
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isDuplicate, setIsDuplicate] = useState(false);

  const activeDrivers = useMemo(() => drivers.filter((d) => d.active), [drivers]);

  // M01: revalida duplicata sempre que o organizador troca a etapa no dropdown
  useEffect(() => {
    if (!parsed || !selectedStageId) return;
    let cancelled = false;
    checkDuplicateHash(selectedStageId, parsed.sourcePdfHash).then((dup) => {
      if (!cancelled) setIsDuplicate(dup);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedStageId, parsed, checkDuplicateHash]);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setSuccessMsg(null);
    setParsed(null);
    setIsDuplicate(false);

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Apenas arquivos PDF do sistema LapTime são permitidos.');
      return;
    }

    setParsing(true);
    try {
      const buffer = await file.arrayBuffer();
      const extracted = await extractLapTimeFromPdfBuffer(buffer, file.name);
      const duplicate = await checkDuplicateHash(selectedStageId, extracted.sourcePdfHash);
      setIsDuplicate(duplicate);
      setSessionTypeOverride(extracted.sessionType);

      const matches = matchAllRows(extracted.rows, activeDrivers, aliases);
      const initialDecisions: Record<number, RowDecision> = {};
      matches.forEach((m) => {
        initialDecisions[m.rowIndex] = {
          driverId: m.suggestedDriverId,
          saveAlias: m.status === 'matched_fuzzy',
          needsResolution: m.status === 'ambiguous',
        };
      });

      setParsed(extracted);
      setSuggestions(matches);
      setDecisions(initialDecisions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao ler o PDF.');
    } finally {
      setParsing(false);
    }
  };

  const unresolvedAmbiguousCount = useMemo(() => {
    return Object.values(decisions).filter((d) => d.needsResolution).length;
  }, [decisions]);

  const officialCount = useMemo(() => {
    return Object.values(decisions).filter((d) => d.driverId !== null).length;
  }, [decisions]);

  const handleDriverChoice = (rowIndex: number, driverId: string) => {
    const resolvedId = driverId === '__avulso__' ? null : driverId;
    setDecisions((prev) => ({
      ...prev,
      [rowIndex]: {
        driverId: resolvedId,
        saveAlias: resolvedId !== null,
        needsResolution: false,
      },
    }));
  };

  const handleQuickAddDriver = async (rowIndex: number, rawName: string) => {
    const suggested = rawName.replace(/\.{2,}$/g, '').trim().toUpperCase();
    const entered = window.prompt('Nome oficial do novo piloto para a Fórmula CLT:', suggested);
    if (!entered || !entered.trim()) return;
    try {
      const created = await onCreateQuickDriver(entered.trim());
      handleDriverChoice(rowIndex, created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar piloto.');
    }
  };

  const handleSave = async () => {
    if (!parsed || !selectedStageId) return;
    if (unresolvedAmbiguousCount > 0) {
      setError(
        `Resolva as ${unresolvedAmbiguousCount} ambiguidade(s) destacadas antes de confirmar a importação.`
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const resolvedRows: ResolvedImportRow[] = parsed.rows.map((row, idx) => {
        const d = decisions[idx];
        return {
          row,
          driverId: d?.driverId ?? null,
          isOfficialDriver: Boolean(d?.driverId),
          saveAlias: Boolean(d?.driverId && d?.saveAlias),
        };
      });

      await onConfirmImport({
        stageId: selectedStageId,
        parsed: { ...parsed, sessionType: sessionTypeOverride },
        resolvedRows,
      });

      setSuccessMsg(
        `Sessão "${parsed.title}" importada com sucesso (${officialCount} piloto(s) oficial(is) vinculado(s) e apelidos memorizados).`
      );
      setParsed(null);
      setSuggestions([]);
      setDecisions({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gravar sessão no banco.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-f1-border bg-f1-surface p-6">
        <div className="mb-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-f1-red">
            Exclusivo Organizador · Somente PDF LapTime
          </div>
          <h2 className="font-display text-2xl font-bold italic uppercase text-white">
            Importar Resultados de Bateria
          </h2>
          <p className="mt-1 text-xs text-f1-muted">
            O parser extrai automaticamente posições, tempos de volta, NC e melhor volta geral.
            Nomes ambíguos (ex.: os dois Farids) exigem confirmação manual e apelidos novos são memorizados.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-f1-muted">
              Etapa de Destino
            </label>
            <select
              value={selectedStageId}
              onChange={(e) => setSelectedStageId(e.target.value)}
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
            >
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.monthLabel} ({s.sessionCount ?? 0} PDF)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-f1-muted">
              Tipo de Sessão
            </label>
            <select
              value={sessionTypeOverride}
              onChange={(e) => setSessionTypeOverride(e.target.value as SessionType)}
              className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
            >
              <option value="race">Corrida</option>
              <option value="qualifying">Classificação / Tomada de Tempo</option>
              <option value="heat">Bateria Avulsa / Pré-final</option>
            </select>
          </div>
        </div>

        {/* Dropzone PDF */}
        <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-f1-border bg-f1-bg/60 px-6 py-10 text-center transition hover:border-f1-red/70 hover:bg-f1-card/40">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-f1-red/15 text-f1-red">
            {parsing ? <Upload className="h-6 w-6 animate-pulse" /> : <FileUp className="h-6 w-6" />}
          </div>
          <div className="mt-3 font-display text-lg font-bold uppercase text-white">
            {parsing ? 'Extraindo dados do PDF...' : 'Selecionar relatório PDF do LapTime'}
          </div>
          <p className="mt-1 text-xs text-f1-muted">
            Aceita exclusivamente arquivos <code>.pdf</code>. Processamento 100% local no navegador.
          </p>
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
          />
        </label>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {/* Tela de Conferencia / Vinculo */}
      {parsed && (
        <section className="rounded-2xl border border-f1-border bg-f1-surface p-6">
          <div className="flex flex-col gap-3 border-b border-f1-border pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-xl font-bold italic uppercase text-white">
                Conferência de Vínculos — {parsed.title}
              </h3>
              <p className="mt-0.5 text-xs text-f1-muted">
                {parsed.rows.length} competidor(es) extraído(s) · {officialCount} vinculado(s) à Fórmula CLT ·{' '}
                {unresolvedAmbiguousCount} ambiguidade(s) pendente(s)
              </p>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isDuplicate || unresolvedAmbiguousCount > 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-f1-red px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-f1-redHover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Gravando no SQLite...' : 'Confirmar e Gravar Sessão'}
            </button>
          </div>

          {isDuplicate && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              Este PDF já foi importado anteriormente (mesmo hash SHA-256). Remova a sessão antiga se precisar reimportar.
            </div>
          )}

          {unresolvedAmbiguousCount > 0 && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <HelpCircle className="h-4 w-4 shrink-0 text-amber-400" />
              Há {unresolvedAmbiguousCount} nome(s) ambíguo(s) (ex.: dois Farids). Escolha o piloto correspondente ou marque como Avulso para liberar a gravação.
            </div>
          )}

          <div className="mt-4 overflow-x-auto rounded-xl border border-f1-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-f1-border bg-f1-bg text-[11px] font-semibold uppercase tracking-wider text-f1-muted">
                  <th className="px-3 py-2.5">Pos</th>
                  <th className="px-3 py-2.5">Nome no PDF</th>
                  <th className="px-3 py-2.5 text-right">Melhor Volta</th>
                  <th className="px-3 py-2.5">Status do Match</th>
                  <th className="px-3 py-2.5">Vínculo Oficial</th>
                  <th className="px-3 py-2.5 text-center">Salvar Alias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-f1-border/50">
                {parsed.rows.map((row, idx) => {
                  const suggestion = suggestions[idx];
                  const decision = decisions[idx];
                  const isAmbiguous = decision?.needsResolution;

                  return (
                    <tr
                      key={`${row.positionRaw}-${row.kartNumber}-${idx}`}
                      className={isAmbiguous ? 'bg-amber-500/10' : 'hover:bg-f1-card/40'}
                    >
                      <td className="px-3 py-2.5 font-mono font-semibold">
                        {row.isNc ? (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                            NC
                          </span>
                        ) : (
                          row.positionRaw
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-white">{row.rawName}</div>
                        <div className="text-[11px] text-f1-muted">
                          Kart #{row.kartNumber ?? '—'} · {row.totalLaps ?? 0} voltas
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                        {formatMsToLapTime(row.bestLapMs)}
                      </td>
                      <td className="px-3 py-2.5">
                        {isAmbiguous ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                            <AlertTriangle className="h-3 w-3" />
                            Ambíguo — resolver
                          </span>
                        ) : decision?.driverId ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                            <UserCheck className="h-3 w-3" />
                            {suggestion?.status === 'matched_alias'
                              ? 'Alias salvo'
                              : suggestion?.status === 'matched_exact'
                              ? 'Exato'
                              : 'Vinculado'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-slate-700/70 px-2 py-0.5 text-[11px] text-slate-300">
                            Avulso
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={
                              isAmbiguous
                                ? '__pending__'
                                : decision?.driverId ?? '__avulso__'
                            }
                            onChange={(e) => {
                              if (e.target.value !== '__pending__') {
                                handleDriverChoice(idx, e.target.value);
                              }
                            }}
                            className={`w-full min-w-[190px] rounded-lg border bg-f1-bg px-2.5 py-1.5 text-xs text-white focus:outline-none ${
                              isAmbiguous
                                ? 'border-amber-400'
                                : 'border-f1-border focus:border-f1-red'
                            }`}
                          >
                            {isAmbiguous && (
                              <option value="__pending__">-- Escolha o piloto --</option>
                            )}
                            <option value="__avulso__">Avulso (fora do campeonato)</option>
                            {activeDrivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.officialName}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleQuickAddDriver(idx, row.rawName)}
                            title="Cadastrar este nome como novo piloto oficial"
                            className="rounded-lg border border-f1-border bg-f1-card p-1.5 text-slate-300 transition hover:border-f1-red hover:text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          disabled={!decision?.driverId}
                          checked={Boolean(decision?.driverId && decision?.saveAlias)}
                          onChange={(e) =>
                            setDecisions((prev) => ({
                              ...prev,
                              [idx]: {
                                ...prev[idx],
                                saveAlias: e.target.checked,
                              },
                            }))
                          }
                          className="h-4 w-4 accent-f1-red"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
