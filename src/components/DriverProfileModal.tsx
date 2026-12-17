import React, { useState } from 'react';
import { Award, Camera, CheckCircle2, Gauge, Hash, Timer, Trophy, X, Zap } from 'lucide-react';
import { compressImageToDataUrl, getDriverInitials, sanitizeImageUrl } from '../domain/imageUtils';
import { formatMsToLapTime } from '../domain/timeFormat';
import type { Driver, Session, SessionResult, Stage, Team } from '../domain/types';

interface DriverProfileModalProps {
  driver: Driver | null;
  team: Team | null;
  stages: Stage[];
  sessions: Session[];
  allResults: SessionResult[];
  onUploadPhoto: (driverId: string, photoDataUrl: string) => Promise<void>;
  onClose: () => void;
}

export const DriverProfileModal: React.FC<DriverProfileModalProps> = ({
  driver,
  team,
  stages,
  sessions,
  allResults,
  onUploadPhoto,
  onClose,
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadOk, setUploadOk] = useState(false);

  if (!driver) return null;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploadOk(false);
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, 0.82);
      await onUploadPhoto(driver.id, dataUrl);
      setUploadOk(true);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Não foi possível atualizar a foto.');
    } finally {
      setUploading(false);
    }
  };

  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const stageMap = new Map(stages.map((st) => [st.id, st]));

  const history = allResults
    .filter((r) => r.driverId === driver.id)
    .map((r) => {
      const sess = sessionMap.get(r.sessionId);
      const stg = sess ? stageMap.get(sess.stageId) : undefined;
      return { result: r, session: sess, stage: stg };
    })
    .sort((a, b) => (a.stage?.stageNumber ?? 99) - (b.stage?.stageNumber ?? 99));

  const validPositions = history
    .filter((h) => !h.result.isNc && h.result.positionNum !== null)
    .map((h) => h.result.positionNum as number);
  const lapTimes = history
    .filter((h) => h.result.bestLapMs !== null)
    .map((h) => h.result.bestLapMs as number);
  const speeds = history
    .filter((h) => h.result.avgSpeedKmh !== null)
    .map((h) => h.result.avgSpeedKmh as number);

  const bestPos = validPositions.length > 0 ? Math.min(...validPositions) : null;
  const winsCount = validPositions.filter((p) => p === 1).length;
  const podiumsCount = validPositions.filter((p) => p >= 1 && p <= 3).length;
  const bestLap = lapTimes.length > 0 ? Math.min(...lapTimes) : null;
  const avgSpeed =
    speeds.length > 0 ? speeds.reduce((acc, v) => acc + v, 0) / speeds.length : null;
  const ncCount = history.filter((h) => h.result.isNc).length;
  const overallBestCount = history.filter((h) => h.result.isOverallBestLap).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="driver-profile-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-f1-border bg-f1-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-f1-border pb-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-block h-12 w-2 -skew-x-12 rounded-sm shrink-0"
              style={{ backgroundColor: driver.accentColor }}
            />
            {sanitizeImageUrl(driver.photoUrl) ? (
              <img
                src={sanitizeImageUrl(driver.photoUrl)!}
                alt={driver.officialName}
                className="h-14 w-14 shrink-0 rounded-full border-2 border-f1-border object-cover"
              />
            ) : (
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 bg-f1-card font-display text-lg font-bold text-white"
                style={{ borderColor: driver.accentColor }}
              >
                {getDriverInitials(driver.officialName)}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-f1-muted">
                <span>Perfil & Telemetria</span>
                {team && (
                  <span className="rounded bg-f1-card px-2 py-0.5 text-[10px] text-slate-200">
                    {team.name}
                  </span>
                )}
              </div>
              <h2
                id="driver-profile-title"
                className="font-display text-3xl font-extrabold italic uppercase text-white"
              >
                {driver.driverNumber !== null && (
                  <span className="mr-2 font-mono text-2xl not-italic text-f1-red">
                    #{driver.driverNumber}
                  </span>
                )}
                {driver.officialName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-f1-muted hover:bg-f1-card hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Upload livre de foto pelo proprio piloto */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-f1-border bg-f1-bg/60 px-4 py-3">
          <div>
            <div className="text-xs font-semibold text-white">Foto de Perfil do Piloto</div>
            <div className="text-[11px] text-f1-muted">
              PNG, JPG ou WEBP · máx. 2 MB (comprimida automaticamente · cooldown 60s)
            </div>
          </div>
          <label
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-f1-border bg-f1-card px-3.5 py-2 text-xs font-semibold text-white transition hover:border-f1-red ${
              uploading ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <Camera className="h-3.5 w-3.5 text-f1-red" />
            <span>{uploading ? 'Enviando...' : driver.photoUrl ? 'Trocar Foto' : 'Enviar Foto'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handlePhotoSelect}
            />
          </label>
        </div>

        {uploadError && (
          <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {uploadError}
          </div>
        )}
        {uploadOk && (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>Foto de perfil atualizada com sucesso!</span>
          </div>
        )}

        {/* KPIs */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-f1-border bg-f1-bg/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase text-f1-muted">
              <Trophy className="h-3.5 w-3.5 text-f1-red" />
              Vitórias / Pódios
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white">
              <span className="text-amber-300">{winsCount}</span>
              <span className="mx-1 text-base text-f1-muted">/</span>
              <span>{podiumsCount}</span>
            </div>
          </div>

          <div className="rounded-xl border border-f1-border bg-f1-bg/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase text-f1-muted">
              <Award className="h-3.5 w-3.5 text-f1-red" />
              Melhor Pos.
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white">
              {bestPos !== null ? `P${bestPos}` : '—'}
            </div>
          </div>

          <div className="rounded-xl border border-f1-border bg-f1-bg/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase text-f1-muted">
              <Timer className="h-3.5 w-3.5 text-f1-red" />
              Melhor Volta
            </div>
            <div className="mt-1 font-mono text-base font-bold text-white">
              {formatMsToLapTime(bestLap)}
            </div>
          </div>

          <div className="rounded-xl border border-f1-border bg-f1-bg/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase text-f1-muted">
              <Gauge className="h-3.5 w-3.5 text-f1-red" />
              Vel. Média
            </div>
            <div className="mt-1 font-mono text-base font-bold text-white">
              {avgSpeed !== null ? `${avgSpeed.toFixed(1)} km/h` : '—'}
            </div>
          </div>

          <div className="rounded-xl border border-f1-border bg-f1-bg/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase text-f1-muted">
              <Hash className="h-3.5 w-3.5 text-f1-red" />
              Baterias / NC
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white">
              {history.length} <span className="text-sm font-normal text-f1-muted">/ {ncCount} NC</span>
            </div>
          </div>
        </div>

        {overallBestCount > 0 && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-medium text-purple-200">
            <Zap className="h-3.5 w-3.5" />
            {overallBestCount}x Melhor Volta Geral da Bateria
          </div>
        )}

        {/* Historico */}
        <div className="mt-5">
          <h3 className="mb-2.5 font-display text-base font-bold uppercase tracking-wider text-slate-200">
            Histórico por Etapa
          </h3>

          {history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-f1-border bg-f1-bg/50 px-4 py-8 text-center text-xs text-f1-muted">
              Nenhuma bateria registrada para este piloto ainda.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-f1-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-f1-border bg-f1-bg text-[11px] uppercase text-f1-muted">
                    <th className="px-3 py-2">Etapa</th>
                    <th className="px-3 py-2">Pos</th>
                    <th className="px-3 py-2">Kart</th>
                    <th className="px-3 py-2 text-right">Melhor Volta</th>
                    <th className="px-3 py-2 text-center">Voltas</th>
                    <th className="px-3 py-2 text-right">Vel. Méd.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-f1-border/50">
                  {history.map(({ result, stage, session }) => (
                    <tr key={result.id} className="hover:bg-f1-card/40">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-white">
                          {stage ? `${stage.name} · ${stage.monthLabel}` : 'Etapa'}
                        </div>
                        {session && (
                          <div className="text-[11px] text-f1-muted">{session.title}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {result.isNc ? (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                            NC
                          </span>
                        ) : (
                          `P${result.positionRaw}`
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-f1-muted">
                        #{result.kartNumber ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-200">
                        {formatMsToLapTime(result.bestLapMs)}
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-slate-300">
                        {result.totalLaps ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-300">
                        {result.avgSpeedKmh !== null ? `${result.avgSpeedKmh.toFixed(1)} km/h` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
