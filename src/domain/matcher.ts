import type { Driver, DriverAlias, DriverMatchSuggestion, ParsedLapTimeRow } from './types';

export function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.{2,}$/g, '') // remove truncamento "..." do LapTime
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function tokenize(normalized: string): string[] {
  return normalized
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !['de', 'da', 'do', 'dos', 'das'].includes(t));
}

export function matchRowToDriver(
  rowIndex: number,
  rawName: string,
  drivers: Driver[],
  aliases: DriverAlias[]
): DriverMatchSuggestion {
  const normalized = normalizeName(rawName);
  const activeDrivers = drivers.filter((d) => d.active);
  const driverById = new Map(activeDrivers.map((d) => [d.id, d]));

  if (!normalized) {
    return {
      rowIndex,
      rawName,
      status: 'unmatched',
      suggestedDriverId: null,
      candidates: [],
      reason: 'Nome vazio no PDF.',
    };
  }

  // 1. Match exato por alias previamente salvo
  const aliasMatch = aliases.find((a) => a.normalizedName === normalized);
  if (aliasMatch && driverById.has(aliasMatch.driverId)) {
    return {
      rowIndex,
      rawName,
      status: 'matched_alias',
      suggestedDriverId: aliasMatch.driverId,
      candidates: [driverById.get(aliasMatch.driverId)!],
      reason: 'Reconhecido por apelido salvo.',
    };
  }

  // 2. Match exato pelo nome oficial
  const exactMatch = activeDrivers.find((d) => normalizeName(d.officialName) === normalized);
  if (exactMatch) {
    return {
      rowIndex,
      rawName,
      status: 'matched_exact',
      suggestedDriverId: exactMatch.id,
      candidates: [exactMatch],
      reason: 'Nome idêntico ao cadastro oficial.',
    };
  }

  const isTruncated = /\.{2,}\s*$/.test(rawName.trim());
  const rawTokens = tokenize(normalized);
  const lastRawToken = rawTokens[rawTokens.length - 1];

  // 3. Match completo de tokens: todos os tokens do nome oficial aparecem no nome do PDF
  // Ex.: "Erick Alves De Barros" contem ["erick", "barros"] -> ERICK BARROS
  // Ex.: "Asaph Gabriel Sousa Dos Santos Fel..." contem ["asaph", "gabriel"] -> ASAPH GABRIEL
  // Prefixo (ot.startsWith(rt)) so vale para o ultimo token quando o PDF truncou com "..."
  const fullTokenMatches = activeDrivers.filter((driver) => {
    const officialTokens = tokenize(normalizeName(driver.officialName));
    if (officialTokens.length === 0) return false;
    return officialTokens.every((ot) =>
      rawTokens.some(
        (rt) => rt === ot || (isTruncated && rt === lastRawToken && rt.length >= 4 && ot.startsWith(rt))
      )
    );
  });

  if (fullTokenMatches.length === 1) {
    return {
      rowIndex,
      rawName,
      status: 'matched_fuzzy',
      suggestedDriverId: fullTokenMatches[0].id,
      candidates: fullTokenMatches,
      reason: 'Correspondência automática por nome/sobrenome.',
    };
  }

  if (fullTokenMatches.length > 1) {
    return {
      rowIndex,
      rawName,
      status: 'ambiguous',
      suggestedDriverId: null,
      candidates: fullTokenMatches,
      reason: 'Mais de um piloto oficial corresponde a este nome. Escolha manualmente.',
    };
  }

  // 4. Deteccao de ambiguidade por primeiro nome (ex.: "Farid" ou "Farid Rifan" vs FARID FILHO / FARID ZAINE)
  const firstToken = rawTokens[0];
  if (firstToken && firstToken.length >= 4) {
    const firstNameMatches = activeDrivers.filter((driver) => {
      const officialTokens = tokenize(normalizeName(driver.officialName));
      return officialTokens[0] === firstToken;
    });

    if (firstNameMatches.length > 1) {
      return {
        rowIndex,
        rawName,
        status: 'ambiguous',
        suggestedDriverId: null,
        candidates: firstNameMatches,
        reason: `Há ${firstNameMatches.length} pilotos oficiais com o primeiro nome "${firstToken.toUpperCase()}". Confirme quem é.`,
      };
    }

    // Se o PDF tiver apenas 1 token (ex.: "Ycaro" ou "Luisns") e bater com piloto unico
    if (firstNameMatches.length === 1 && rawTokens.length === 1) {
      return {
        rowIndex,
        rawName,
        status: 'matched_fuzzy',
        suggestedDriverId: firstNameMatches[0].id,
        candidates: firstNameMatches,
        reason: 'Correspondência por primeiro nome único.',
      };
    }
  }

  // 5. Piloto nao reconhecido (avulso ou apelido ainda nao mapeado, ex.: "Luis 13ns")
  return {
    rowIndex,
    rawName,
    status: 'unmatched',
    suggestedDriverId: null,
    candidates: [],
    reason: 'Piloto não reconhecido (avulso ou apelido ainda não vinculado).',
  };
}

export function matchAllRows(
  rows: ParsedLapTimeRow[],
  drivers: Driver[],
  aliases: DriverAlias[]
): DriverMatchSuggestion[] {
  return rows.map((row, idx) => matchRowToDriver(idx, row.rawName, drivers, aliases));
}
