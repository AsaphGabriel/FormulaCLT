import React, { useState } from 'react';
import { Check, Eye, EyeOff, Pencil, Plus, Tag, Trash2, Users, X } from 'lucide-react';
import { ColorWheelPicker } from '../components/ColorWheelPicker';
import type { Driver, DriverAlias } from '../domain/types';

interface DriversViewProps {
  drivers: Driver[];
  aliases: DriverAlias[];
  canManage: boolean;
  onCreateDriver: (officialName: string, accentColor: string) => Promise<void>;
  onUpdateDriver: (
    driverId: string,
    patch: { officialName?: string; accentColor?: string; active?: boolean }
  ) => Promise<void>;
  onDeleteDriver: (driverId: string) => Promise<void>;
  onAddAlias: (driverId: string, rawPdfName: string) => Promise<void>;
  onDeleteAlias: (aliasId: string) => Promise<void>;
}

export const DriversView: React.FC<DriversViewProps> = ({
  drivers,
  aliases,
  canManage,
  onCreateDriver,
  onUpdateDriver,
  onDeleteDriver,
  onAddAlias,
  onDeleteAlias,
}) => {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#E10600');
  const [aliasDriverId, setAliasDriverId] = useState(drivers[0]?.id ?? '');
  const [aliasRaw, setAliasRaw] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#E10600');
  const [savingEdit, setSavingEdit] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const visibleDrivers = showInactive ? drivers : drivers.filter((d) => d.active);
  const activeDrivers = drivers.filter((d) => d.active);

  const aliasesByDriver = new Map<string, DriverAlias[]>();
  for (const a of aliases) {
    const list = aliasesByDriver.get(a.driverId) ?? [];
    list.push(a);
    aliasesByDriver.set(a.driverId, list);
  }

  const startEdit = (driver: Driver) => {
    setError(null);
    setEditingDriverId(driver.id);
    setEditName(driver.officialName);
    setEditColor(driver.accentColor);
  };

  const handleSaveEdit = async (driverId: string) => {
    if (!editName.trim()) return;
    setError(null);
    setSavingEdit(true);
    try {
      await onUpdateDriver(driverId, {
        officialName: editName.trim(),
        accentColor: editColor,
      });
      setEditingDriverId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar piloto.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (driver: Driver) => {
    setError(null);
    try {
      await onUpdateDriver(driver.id, { active: !driver.active });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar status do piloto.');
    }
  };

  const handleDeleteDriver = async (driver: Driver) => {
    if (
      !window.confirm(
        `Excluir "${driver.officialName}"? Só é permitido se o piloto não tiver corridas registradas.`
      )
    ) {
      return;
    }
    setError(null);
    try {
      await onDeleteDriver(driver.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o piloto.');
    }
  };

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
    const targetId = aliasDriverId || activeDrivers[0]?.id;
    if (!targetId || !aliasRaw.trim()) return;
    try {
      await onAddAlias(targetId, aliasRaw.trim());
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

      {canManage && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Novo Piloto com Roda Radial de Cores */}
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
              <label className="mb-2 block text-xs uppercase tracking-wider text-f1-muted">
                Cor do Piloto (Seletor Radial)
              </label>
              <ColorWheelPicker value={newColor} onChange={setNewColor} size={140} />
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
                value={aliasDriverId || activeDrivers[0]?.id || ''}
                onChange={(e) => setAliasDriverId(e.target.value)}
                className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
              >
                {activeDrivers.map((d) => (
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
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold italic uppercase text-white">
              Pilotos Oficializados ({activeDrivers.length})
            </h2>
            <span className="text-xs text-f1-muted">
              {aliases.length} apelido(s) memorizado(s)
            </span>
          </div>

          {canManage && drivers.some((d) => !d.active) && (
            <button
              type="button"
              onClick={() => setShowInactive((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-f1-border bg-f1-card px-3 py-1.5 text-xs text-slate-300 hover:border-f1-red"
            >
              {showInactive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showInactive ? 'Ocultar inativos' : 'Mostrar inativos'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleDrivers.map((driver, idx) => {
            const drvAliases = aliasesByDriver.get(driver.id) ?? [];
            const isEditing = editingDriverId === driver.id;

            return (
              <div
                key={driver.id}
                className={`rounded-xl border p-4 transition ${
                  driver.active
                    ? 'border-f1-border bg-f1-bg/70'
                    : 'border-f1-border/50 bg-f1-bg/30 opacity-65'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-f1-red">
                        Editar Piloto
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingDriverId(null)}
                        className="text-f1-muted hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-lg border border-f1-border bg-f1-surface px-3 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
                    />
                    <ColorWheelPicker value={editColor} onChange={setEditColor} size={132} />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingDriverId(null)}
                        className="rounded-lg border border-f1-border px-3 py-1.5 text-xs text-slate-300"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit || !editName.trim()}
                        onClick={() => handleSaveEdit(driver.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-f1-red px-3 py-1.5 text-xs font-semibold text-white hover:bg-f1-redHover disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Salvar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-block h-6 w-1.5 -skew-x-12 rounded-sm shrink-0"
                          style={{ backgroundColor: driver.accentColor }}
                        />
                        <div>
                          <div className="text-[10px] font-mono uppercase text-f1-muted">
                            Piloto #{String(idx + 1).padStart(2, '0')} · {driver.accentColor}
                            {!driver.active && ' · INATIVO'}
                          </div>
                          <div className="font-display text-lg font-bold italic uppercase text-white">
                            {driver.officialName}
                          </div>
                        </div>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(driver)}
                            className="rounded-lg border border-f1-border bg-f1-card p-1.5 text-slate-300 transition hover:border-f1-red hover:text-white"
                            title="Editar nome e cor"
                            aria-label={`Editar ${driver.officialName}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(driver)}
                            className="rounded-lg border border-f1-border bg-f1-card p-1.5 text-slate-300 transition hover:border-amber-400 hover:text-amber-300"
                            title={driver.active ? 'Desativar piloto' : 'Reativar piloto'}
                          >
                            {driver.active ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDriver(driver)}
                            className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 transition hover:bg-red-500/20"
                            title="Excluir piloto (apenas se sem corridas)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {drvAliases.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-f1-border/60 pt-2.5">
                        {drvAliases.map((al) => (
                          <span
                            key={al.id}
                            className="inline-flex items-center gap-1 rounded-md bg-f1-card px-2 py-0.5 text-[11px] text-slate-300"
                          >
                            {al.rawPdfName}
                            {canManage && (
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
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
