import React, { useState } from 'react';
import { Plus, Tag, Trash2, Users } from 'lucide-react';
import type { Driver, DriverAlias } from '../domain/types';

interface DriversViewProps {
  drivers: Driver[];
  aliases: DriverAlias[];
  isOrganizer: boolean;
  onCreateDriver: (officialName: string, accentColor: string) => Promise<void>;
  onAddAlias: (driverId: string, rawPdfName: string) => Promise<void>;
  onDeleteAlias: (aliasId: string) => Promise<void>;
}

const PRESET_COLORS = [
  '#EF4444',
  '#2563EB',
  '#EAB308',
  '#16A34A',
  '#F97316',
  '#9333EA',
  '#EC4899',
  '#06B6D4',
  '#F8FAFC',
  '#22C55E',
];

export const DriversView: React.FC<DriversViewProps> = ({
  drivers,
  aliases,
  isOrganizer,
  onCreateDriver,
  onAddAlias,
  onDeleteAlias,
}) => {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);
  const [aliasDriverId, setAliasDriverId] = useState(drivers[0]?.id ?? '');
  const [aliasRaw, setAliasRaw] = useState('');
  const [error, setError] = useState<string | null>(null);

  const aliasesByDriver = new Map<string, DriverAlias[]>();
  for (const a of aliases) {
    const list = aliasesByDriver.get(a.driverId) ?? [];
    list.push(a);
    aliasesByDriver.set(a.driverId, list);
  }

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) return;
    try {
      await onCreateDriver(newName.trim(), newColor);
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar o piloto.');
    }
  };

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!aliasDriverId || !aliasRaw.trim()) return;
    try {
      await onAddAlias(aliasDriverId, aliasRaw.trim());
      setAliasRaw('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar apelido.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {isOrganizer && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Novo Piloto */}
          <form
            onSubmit={handleAddDriver}
            className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-f1-red" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Cadastrar Novo Piloto Oficial
              </h3>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                Nome Oficial no Campeonato
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: CARLOS SILVA"
                className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs uppercase tracking-wider text-f1-muted">
                Cor da Barra
              </label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewColor(hex)}
                    className={`h-7 w-7 rounded-lg border-2 transition ${
                      newColor === hex ? 'scale-110 border-white' : 'border-transparent opacity-75'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Cor ${hex}`}
                  />
                ))}
              </div>
            </div>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-f1-redHover disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Adicionar Piloto
            </button>
          </form>

          {/* Novo Alias */}
          <form
            onSubmit={handleAddAlias}
            className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-f1-red" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Vincular Apelido do PDF (Alias)
              </h3>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                Piloto Oficial
              </label>
              <select
                value={aliasDriverId}
                onChange={(e) => setAliasDriverId(e.target.value)}
                className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
              >
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.officialName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                Nome como aparece no PDF do LapTime
              </label>
              <input
                type="text"
                value={aliasRaw}
                onChange={(e) => setAliasRaw(e.target.value)}
                placeholder="Ex.: Luis 13ns ou Farid Rifan"
                className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!aliasRaw.trim()}
              className="inline-flex items-center gap-2 rounded-xl border border-f1-border bg-f1-card px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:border-f1-red disabled:opacity-50"
            >
              <Tag className="h-4 w-4" />
              Salvar Apelido
            </button>
          </form>
        </div>
      )}

      {/* Lista de Pilotos */}
      <section className="rounded-2xl border border-f1-border bg-f1-surface p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold italic uppercase text-white">
            Pilotos Oficializados ({drivers.length})
          </h2>
          <span className="text-xs text-f1-muted">{aliases.length} apelido(s) memorizado(s)</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {drivers.map((driver, idx) => {
            const drvAliases = aliasesByDriver.get(driver.id) ?? [];
            return (
              <div
                key={driver.id}
                className="rounded-xl border border-f1-border bg-f1-bg/70 p-4"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="inline-block h-6 w-1.5 -skew-x-12 rounded-sm shrink-0"
                    style={{ backgroundColor: driver.accentColor }}
                  />
                  <div>
                    <div className="text-[10px] font-mono uppercase text-f1-muted">
                      Piloto #{String(idx + 1).padStart(2, '0')}
                    </div>
                    <div className="font-display text-lg font-bold italic uppercase text-white">
                      {driver.officialName}
                    </div>
                  </div>
                </div>

                {drvAliases.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-f1-border/60 pt-2.5">
                    {drvAliases.map((al) => (
                      <span
                        key={al.id}
                        className="inline-flex items-center gap-1 rounded-md bg-f1-card px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        {al.rawPdfName}
                        {isOrganizer && (
                          <button
                            type="button"
                            onClick={() => onDeleteAlias(al.id)}
                            className="text-slate-500 hover:text-red-400"
                            aria-label={`Remover alias ${al.rawPdfName}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
