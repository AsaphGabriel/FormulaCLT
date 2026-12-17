import React, { useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Shield,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { ColorWheelPicker } from '../components/ColorWheelPicker';
import { SteeringWheelIcon } from '../components/MotorsportIcons';
import { compressImageToDataUrl, getDriverInitials, sanitizeImageUrl } from '../domain/imageUtils';
import type { DriverPatch, TeamPatch } from '../domain/repositories';
import type { Driver, DriverAlias, Team } from '../domain/types';

interface DriversViewProps {
  drivers: Driver[];
  teams: Team[];
  aliases: DriverAlias[];
  canManage: boolean;
  onCreateDriver: (
    officialName: string,
    accentColor: string,
    extra?: { driverNumber?: number | null; photoUrl?: string | null; teamId?: string | null }
  ) => Promise<void>;
  onUpdateDriver: (driverId: string, patch: DriverPatch) => Promise<void>;
  onDeleteDriver: (driverId: string) => Promise<void>;
  onCreateTeam: (input: {
    name: string;
    accentColor: string;
    logoUrl?: string | null;
  }) => Promise<void>;
  onUpdateTeam: (teamId: string, patch: TeamPatch) => Promise<void>;
  onDeleteTeam: (teamId: string) => Promise<void>;
  onAddAlias: (driverId: string, rawPdfName: string) => Promise<void>;
  onDeleteAlias: (aliasId: string) => Promise<void>;
}

export const DriversView: React.FC<DriversViewProps> = ({
  drivers,
  teams,
  aliases,
  canManage,
  onCreateDriver,
  onUpdateDriver,
  onDeleteDriver,
  onCreateTeam,
  onUpdateTeam,
  onDeleteTeam,
  onAddAlias,
  onDeleteAlias,
}) => {
  const [subTab, setSubTab] = useState<'drivers' | 'teams'>('drivers');

  // Novo Piloto
  const [newName, setNewName] = useState('');
  const [newNumber, setNewNumber] = useState('');
  const [newTeamId, setNewTeamId] = useState('');
  const [newColor, setNewColor] = useState('#E10600');
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | null>(null);

  // Novo Alias
  const [aliasDriverId, setAliasDriverId] = useState(drivers[0]?.id ?? '');
  const [aliasRaw, setAliasRaw] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  // Edicao de Piloto
  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNumber, setEditNumber] = useState('');
  const [editTeamId, setEditTeamId] = useState('');
  const [editColor, setEditColor] = useState('#E10600');
  const [editPhotoUrl, setEditPhotoUrl] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Nova Escuderia
  const [teamName, setTeamName] = useState('');
  const [teamColor, setTeamColor] = useState('#E10600');
  const [teamLogoUrl, setTeamLogoUrl] = useState<string | null>(null);

  // Edicao de Escuderia
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editTeamName, setEditTeamName] = useState('');
  const [editTeamColor, setEditTeamColor] = useState('#E10600');
  const [editTeamLogo, setEditTeamLogo] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const visibleDrivers = showInactive ? drivers : drivers.filter((d) => d.active);
  const activeDrivers = drivers.filter((d) => d.active);
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const aliasesByDriver = new Map<string, DriverAlias[]>();
  for (const a of aliases) {
    const list = aliasesByDriver.get(a.driverId) ?? [];
    list.push(a);
    aliasesByDriver.set(a.driverId, list);
  }

  const handleImagePick = async (
    file: File | null,
    setter: (dataUrl: string | null) => void
  ) => {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, 0.82);
      setter(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    }
  };

  const startEdit = (driver: Driver) => {
    setError(null);
    setEditingDriverId(driver.id);
    setEditName(driver.officialName);
    setEditNumber(driver.driverNumber !== null ? String(driver.driverNumber) : '');
    setEditTeamId(driver.teamId ?? '');
    setEditColor(driver.accentColor);
    setEditPhotoUrl(driver.photoUrl);
  };

  const handleSaveEdit = async (driverId: string) => {
    if (!editName.trim()) return;
    setError(null);
    setSavingEdit(true);
    try {
      const parsedNum = editNumber.trim() ? Number.parseInt(editNumber.trim(), 10) : null;
      await onUpdateDriver(driverId, {
        officialName: editName.trim(),
        accentColor: editColor,
        driverNumber: Number.isFinite(parsedNum) ? parsedNum : null,
        teamId: editTeamId || null,
        photoUrl: editPhotoUrl,
      });
      setEditingDriverId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar piloto.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) return;
    try {
      const parsedNum = newNumber.trim() ? Number.parseInt(newNumber.trim(), 10) : null;
      await onCreateDriver(newName.trim(), newColor, {
        driverNumber: Number.isFinite(parsedNum) ? parsedNum : null,
        teamId: newTeamId || null,
        photoUrl: newPhotoUrl,
      });
      setNewName('');
      setNewNumber('');
      setNewTeamId('');
      setNewPhotoUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar o piloto.');
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!teamName.trim()) return;
    try {
      await onCreateTeam({
        name: teamName.trim(),
        accentColor: teamColor,
        logoUrl: teamLogoUrl,
      });
      setTeamName('');
      setTeamLogoUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar escuderia.');
    }
  };

  const startEditTeam = (team: Team) => {
    setEditingTeamId(team.id);
    setEditTeamName(team.name);
    setEditTeamColor(team.accentColor);
    setEditTeamLogo(team.logoUrl);
  };

  const handleSaveTeam = async (teamId: string) => {
    if (!editTeamName.trim()) return;
    setError(null);
    try {
      await onUpdateTeam(teamId, {
        name: editTeamName.trim(),
        accentColor: editTeamColor,
        logoUrl: editTeamLogo,
      });
      setEditingTeamId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar escuderia.');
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
      {/* Sub-abas Pilotos | Escuderias */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('drivers')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
            subTab === 'drivers'
              ? 'bg-f1-red text-white'
              : 'border border-f1-border bg-f1-surface text-slate-300 hover:bg-f1-card'
          }`}
        >
          <SteeringWheelIcon className="h-4 w-4" />
          Pilotos ({activeDrivers.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('teams')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
            subTab === 'teams'
              ? 'bg-f1-red text-white'
              : 'border border-f1-border bg-f1-surface text-slate-300 hover:bg-f1-card'
          }`}
        >
          <Shield className="h-4 w-4" />
          Escuderias ({teams.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {subTab === 'teams' ? (
        <div className="space-y-6">
          {canManage && (
            <form
              onSubmit={handleAddTeam}
              className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-f1-red" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Criar Nova Escuderia / Equipe
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                      Nome da Escuderia
                    </label>
                    <input
                      type="text"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Ex.: SCUDERIA CLT"
                      className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2.5 text-sm text-white focus:border-f1-red focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    {teamLogoUrl && (
                      <img
                        src={teamLogoUrl}
                        alt="Logo preview"
                        className="h-12 w-12 rounded-lg border border-f1-border bg-f1-bg object-contain p-1"
                      />
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-f1-border bg-f1-card px-3.5 py-2 text-xs font-semibold text-white hover:border-f1-red">
                      <Camera className="h-4 w-4 text-f1-red" />
                      {teamLogoUrl ? 'Trocar Logo' : 'Enviar Logo (opcional)'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImagePick(e.target.files?.[0] ?? null, setTeamLogoUrl)}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs uppercase tracking-wider text-f1-muted">
                    Cor da Escuderia (Seletor Radial)
                  </label>
                  <ColorWheelPicker value={teamColor} onChange={setTeamColor} size={132} />
                </div>
              </div>

              <button
                type="submit"
                disabled={!teamName.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-f1-red px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-f1-redHover disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Criar Escuderia
              </button>
            </form>
          )}

          <section className="rounded-2xl border border-f1-border bg-f1-surface p-5">
            <h2 className="mb-4 font-display text-xl font-bold italic uppercase text-white">
              Escuderias ({teams.length})
            </h2>
            {teams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-f1-border bg-f1-bg/50 px-6 py-10 text-center text-xs text-f1-muted">
                Nenhuma escuderia criada ainda. Crie escuderias acima e vincule pilotos para ativar o campeonato de Construtores.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {teams.map((team) => {
                  const members = activeDrivers.filter((d) => d.teamId === team.id);
                  const isEditing = editingTeamId === team.id;
                  const safeLogo = sanitizeImageUrl(team.logoUrl);
                  return (
                    <div
                      key={team.id}
                      className="hud-card rounded-2xl border border-f1-border bg-f1-bg/75 p-5"
                    >
                      {isEditing ? (
                        <div className="space-y-3">
                          <input
                            type="text"
                            value={editTeamName}
                            onChange={(e) => setEditTeamName(e.target.value)}
                            className="w-full rounded-lg border border-f1-border bg-f1-surface px-3 py-2 text-sm text-white"
                          />
                          <ColorWheelPicker
                            value={editTeamColor}
                            onChange={setEditTeamColor}
                            size={126}
                          />
                          <div className="flex items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-f1-border bg-f1-card px-2.5 py-1.5 text-xs text-slate-200">
                              <Camera className="h-3.5 w-3.5 text-f1-red" />
                              Logo
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImagePick(e.target.files?.[0] ?? null, setEditTeamLogo)
                                }
                              />
                            </label>
                            {editTeamLogo && (
                              <button
                                type="button"
                                onClick={() => setEditTeamLogo(null)}
                                className="text-xs text-red-400"
                              >
                                Remover logo
                              </button>
                            )}
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTeamId(null)}
                              className="rounded-lg border border-f1-border px-3 py-1 text-xs text-slate-300"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveTeam(team.id)}
                              className="rounded-lg bg-f1-red px-3 py-1 text-xs font-semibold text-white"
                            >
                              Salvar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <span
                                className="inline-block h-12 w-2 -skew-x-12 rounded-sm shrink-0"
                                style={{ backgroundColor: team.accentColor }}
                              />
                              {safeLogo ? (
                                <img
                                  src={safeLogo}
                                  alt={team.name}
                                  className="h-14 w-14 shrink-0 rounded-xl object-contain"
                                />
                              ) : (
                                <div
                                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border bg-f1-card font-display text-base font-bold text-white"
                                  style={{ borderColor: team.accentColor }}
                                >
                                  {getDriverInitials(team.name)}
                                </div>
                              )}
                              <div>
                                <div className="font-display text-2xl font-extrabold italic uppercase text-white">
                                  {team.name}
                                </div>
                                <div className="text-xs text-f1-muted">
                                  {members.length} piloto(s) vinculado(s)
                                </div>
                              </div>
                            </div>

                            {canManage && (
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditTeam(team)}
                                  className="rounded-lg border border-f1-border bg-f1-card p-1.5 text-slate-300 hover:border-f1-red hover:text-white"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Excluir a escuderia "${team.name}"?`)) {
                                      void onDeleteTeam(team.id);
                                    }
                                  }}
                                  className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          {members.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-f1-border/50 pt-2.5">
                              {members.map((m) => (
                                <span
                                  key={m.id}
                                  className="rounded-md bg-f1-card px-2 py-0.5 text-[11px] text-slate-200"
                                >
                                  {m.officialName}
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
            )}
          </section>
        </div>
      ) : (
        <>
          {canManage && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Novo Piloto */}
              <form
                onSubmit={handleAddDriver}
                className="rounded-2xl border border-f1-border bg-f1-surface p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <SteeringWheelIcon className="h-4 w-4 text-f1-red" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Cadastrar Novo Piloto Oficial
                  </h3>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                      Nome Oficial
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Ex.: CARLOS SILVA"
                      className="w-full rounded-xl border border-f1-border bg-f1-bg px-3.5 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                      Nº (#)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={newNumber}
                      onChange={(e) => setNewNumber(e.target.value)}
                      placeholder="27"
                      className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 font-mono text-sm text-white focus:border-f1-red focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs uppercase tracking-wider text-f1-muted">
                      Escuderia (opcional)
                    </label>
                    <select
                      value={newTeamId}
                      onChange={(e) => setNewTeamId(e.target.value)}
                      className="w-full rounded-xl border border-f1-border bg-f1-bg px-3 py-2 text-sm text-white focus:border-f1-red focus:outline-none"
                    >
                      <option value="">Sem escuderia</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end gap-2">
                    {newPhotoUrl && (
                      <img
                        src={newPhotoUrl}
                        alt="Avatar"
                        className="h-10 w-10 rounded-full border border-f1-border object-cover"
                      />
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-f1-border bg-f1-card px-3 py-2 text-xs font-semibold text-white hover:border-f1-red">
                      <Camera className="h-4 w-4 text-f1-red" />
                      {newPhotoUrl ? 'Trocar Foto' : 'Foto (opcional)'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleImagePick(e.target.files?.[0] ?? null, setNewPhotoUrl)
                        }
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs uppercase tracking-wider text-f1-muted">
                    Cor do Piloto (Seletor Radial)
                  </label>
                  <ColorWheelPicker value={newColor} onChange={setNewColor} size={136} />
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
                  {showInactive ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  {showInactive ? 'Ocultar inativos' : 'Mostrar inativos'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibleDrivers.map((driver, idx) => {
                const drvAliases = aliasesByDriver.get(driver.id) ?? [];
                const team = driver.teamId ? teamMap.get(driver.teamId) : null;
                const isEditing = editingDriverId === driver.id;
                const safePhoto = sanitizeImageUrl(driver.photoUrl);

                return (
                  <div
                    key={driver.id}
                    className={`hud-card rounded-2xl border p-5 transition ${
                      driver.active
                        ? 'border-f1-border bg-f1-bg/75'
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
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="col-span-2 rounded-lg border border-f1-border bg-f1-surface px-2.5 py-1.5 text-xs text-white focus:border-f1-red focus:outline-none"
                          />
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={editNumber}
                            onChange={(e) => setEditNumber(e.target.value)}
                            placeholder="#Nº"
                            className="rounded-lg border border-f1-border bg-f1-surface px-2 py-1.5 font-mono text-xs text-white focus:border-f1-red focus:outline-none"
                          />
                        </div>
                        <select
                          value={editTeamId}
                          onChange={(e) => setEditTeamId(e.target.value)}
                          className="w-full rounded-lg border border-f1-border bg-f1-surface px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">Sem escuderia</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          {editPhotoUrl && (
                            <img
                              src={editPhotoUrl}
                              alt="Avatar"
                              className="h-9 w-9 rounded-full border border-f1-border object-cover"
                            />
                          )}
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-f1-border bg-f1-card px-2.5 py-1.5 text-xs text-slate-200 hover:border-f1-red">
                            <Camera className="h-3.5 w-3.5 text-f1-red" />
                            {editPhotoUrl ? 'Trocar Foto' : 'Enviar Foto'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleImagePick(e.target.files?.[0] ?? null, setEditPhotoUrl)
                              }
                            />
                          </label>
                          {editPhotoUrl && (
                            <button
                              type="button"
                              onClick={() => setEditPhotoUrl(null)}
                              className="text-xs text-red-400"
                            >
                              Remover
                            </button>
                          )}
                        </div>
                        <ColorWheelPicker value={editColor} onChange={setEditColor} size={126} />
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
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className="inline-block h-12 w-2 -skew-x-12 rounded-sm shrink-0"
                              style={{ backgroundColor: driver.accentColor }}
                            />
                            {safePhoto ? (
                              <img
                                src={safePhoto}
                                alt={driver.officialName}
                                className="h-14 w-14 shrink-0 rounded-full border-2 border-f1-border object-cover"
                              />
                            ) : (
                              <div
                                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 bg-f1-card font-display text-base font-bold text-white"
                                style={{ borderColor: driver.accentColor }}
                              >
                                {getDriverInitials(driver.officialName)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-mono uppercase text-f1-muted">
                                {driver.driverNumber !== null
                                  ? `#${driver.driverNumber}`
                                  : `Piloto #${String(idx + 1).padStart(2, '0')}`}
                                {team ? ` · ${team.name}` : ''}
                                {!driver.active && ' · INATIVO'}
                              </div>
                              <div className="truncate font-display text-xl font-extrabold italic uppercase text-white">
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
                                title="Editar piloto, foto, equipe e cor"
                                aria-label={`Editar ${driver.officialName}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdateDriver(driver.id, { active: !driver.active })
                                }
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
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Excluir "${driver.officialName}"? Só é permitido se o piloto não tiver corridas registradas.`
                                    )
                                  ) {
                                    void onDeleteDriver(driver.id).catch((err) =>
                                      setError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Não foi possível excluir.'
                                      )
                                    );
                                  }
                                }}
                                className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 transition hover:bg-red-500/20"
                                title="Excluir piloto"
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
        </>
      )}
    </div>
  );
};
