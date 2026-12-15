import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { normalizeName } from '../../domain/matcher';
import { sha256Hex } from '../../domain/security';
import type { ParsedLapTimePdf, ParsedLapTimeRow, SessionType } from '../../domain/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function parseDurationToMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned || cleaned === '---' || cleaned.toLowerCase().includes('lap')) return null;

  // Suporta HH:MM:SS.mmm ou MM:SS.mmm ou M:SS.mmm
  const match = cleaned.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})\.(\d{1,3})$/);
  if (!match) return null;

  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseInt(match[3], 10);
  const millis = Number.parseInt(match[4].padEnd(3, '0'), 10);

  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

export function formatMsToLapTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const millis = ms % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(
    millis
  ).padStart(3, '0')}`;
}

function parseBrazilianDecimal(raw: string): number | null {
  const normalized = raw.replace(',', '.').trim();
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? num : null;
}

function detectSessionType(lines: string[]): SessionType {
  const joined = lines.join(' ').toLowerCase();
  if (joined.includes('classifica') || joined.includes('tomada de tempo') || joined.includes('qualif')) {
    return 'qualifying';
  }
  if (joined.includes('corrida')) {
    return 'race';
  }
  return 'heat';
}

/**
 * Faz o parse de uma linha da tabela LapTime:
 * POS # Nome MV TMV TT Gap INT T.U.V TV VM UF
 * Exemplo:
 * 1 32 Andrei Helber 4 00:53.004 14:32.853 --- --- 01:01.270 16 56,09 DF
 * NC 29 Farid Rifan 11 00:52.632 09:52.327 - 5 Lap(s) - 1 Lap 00:52.632 11 56,83 DF
 */
export function parseLapTimeRowLine(line: string): ParsedLapTimeRow | null {
  const trimmed = line.replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;

  const pattern =
    /^(NC|\d+)\s+(\d+)\s+(.+?)\s+(\d+)\s+(\d{1,2}:\d{2}\.\d{3})\s+(\d{1,2}:\d{2}\.\d{3})\s+(---|-\s*\d+\s*Lap(?:\(s\))?|\d{1,2}:\d{2}\.\d{3})\s+(---|-\s*\d+\s*Lap(?:\(s\))?|\d{1,2}:\d{2}\.\d{3})\s+(\d{1,2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+[.,]\d+)(?:\s+([A-Z]{2}))?$/;

  const m = trimmed.match(pattern);
  if (!m) return null;

  const positionRaw = m[1];
  const isNc = positionRaw === 'NC';
  const positionNum = isNc ? null : Number.parseInt(positionRaw, 10);

  return {
    positionRaw,
    positionNum,
    isNc,
    kartNumber: Number.parseInt(m[2], 10),
    rawName: m[3].trim(),
    bestLapNum: Number.parseInt(m[4], 10),
    bestLapMs: parseDurationToMs(m[5]),
    totalTimeMs: parseDurationToMs(m[6]),
    gapRaw: m[7] === '---' ? null : m[7],
    intervalRaw: m[8] === '---' ? null : m[8],
    lastLapMs: parseDurationToMs(m[9]),
    totalLaps: Number.parseInt(m[10], 10),
    avgSpeedKmh: parseBrazilianDecimal(m[11]),
    uf: m[12] ?? null,
    isOverallBestLap: false,
  };
}

export function parseLapTimeTextLines(
  lines: string[],
  sourcePdfName: string,
  sourcePdfHash: string
): ParsedLapTimePdf {
  const cleanLines = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

  const hasHeaderSignature = cleanLines.some(
    (l) =>
      /\bPOS\b/i.test(l) && /\bNome\b/i.test(l) && /\bTMV\b/i.test(l) && /\bTT\b/i.test(l)
  );
  const hasLapTimeBrand = cleanLines.some((l) => /laptime|kart point|melhor volta:/i.test(l));

  const rows: ParsedLapTimeRow[] = [];
  for (const line of cleanLines) {
    const parsedRow = parseLapTimeRowLine(line);
    if (parsedRow) {
      rows.push(parsedRow);
    }
  }

  if (rows.length === 0 || (!hasHeaderSignature && !hasLapTimeBrand)) {
    throw new Error(
      'PDF inválido ou fora do padrão LapTime. Verifique se o arquivo é uma folha oficial de resultados (com colunas POS, #, Nome, MV, TMV, TT).'
    );
  }

  // Metadados do cabecalho
  const bateriaLine = cleanLines.find((l) => /^BATERIA\b/i.test(l));
  const bateriasDateLine = cleanLines.find((l) => /^Baterias\s+\d{2}\/\d{2}\/\d{4}/i.test(l));
  const trackLine = cleanLines.find((l) => /^Pista\s+/i.test(l));
  const dataHoraLine = cleanLines.find((l) => /^DATA\/HORA:/i.test(l));

  let eventDate: string | null = null;
  const dateSource = dataHoraLine ?? bateriasDateLine ?? '';
  const dateMatch = dateSource.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/);
  if (dateMatch) {
    const [, dd, mm, yyyy, hhmm] = dateMatch;
    eventDate = hhmm ? `${yyyy}-${mm}-${dd} ${hhmm}` : `${yyyy}-${mm}-${dd}`;
  }

  const titleParts = [bateriaLine, bateriasDateLine].filter(Boolean);
  const title =
    titleParts.length > 0
      ? titleParts.join(' · ')
      : sourcePdfName.replace(/\.pdf$/i, '');

  // Rodape: Melhor volta: Farid Rifan (00:52.632)
  let overallBestLapRawName: string | null = null;
  let overallBestLapMs: number | null = null;
  const bestLapLine = cleanLines.find((l) => /^Melhor volta:/i.test(l));
  if (bestLapLine) {
    const bestMatch = bestLapLine.match(/^Melhor volta:\s*(.+?)\s*\((\d{1,2}:\d{2}\.\d{3})\)/i);
    if (bestMatch) {
      overallBestLapRawName = bestMatch[1].trim();
      overallBestLapMs = parseDurationToMs(bestMatch[2]);
    }
  }

  // Marca a linha detentora da melhor volta geral
  if (overallBestLapRawName || overallBestLapMs !== null) {
    const normBest = overallBestLapRawName ? normalizeName(overallBestLapRawName) : null;
    for (const row of rows) {
      const sameTime = overallBestLapMs !== null && row.bestLapMs === overallBestLapMs;
      const sameName = normBest !== null && normalizeName(row.rawName) === normBest;
      if (sameName && (overallBestLapMs === null || sameTime)) {
        row.isOverallBestLap = true;
      } else if (!normBest && sameTime) {
        row.isOverallBestLap = true;
      }
    }
  }

  return {
    sourcePdfName,
    sourcePdfHash,
    title,
    sessionType: detectSessionType(cleanLines),
    trackName: trackLine ?? null,
    eventDate,
    overallBestLapRawName,
    overallBestLapMs,
    rows,
  };
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
}

/**
 * Agrupa itens de texto extraidos do PDF em linhas usando tolerancia vertical (y),
 * ordenando cada linha da esquerda para a direita (x).
 */
export function reconstructLinesFromPositionedItems(items: PositionedTextItem[]): string[] {
  const filtered = items.filter((i) => i.str.trim().length > 0);
  // PDF tem origem no canto inferior esquerdo -> y maior vem primeiro
  filtered.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const grouped: PositionedTextItem[][] = [];
  for (const item of filtered) {
    const lastGroup = grouped[grouped.length - 1];
    if (lastGroup && Math.abs(lastGroup[0].y - item.y) <= 3.5) {
      lastGroup.push(item);
    } else {
      grouped.push([item]);
    }
  }

  return grouped.map((group) => {
    group.sort((a, b) => a.x - b.x);
    return group.map((g) => g.str.trim()).join(' ');
  });
}

export async function extractLapTimeFromPdfBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ParsedLapTimePdf> {
  if (!fileName.toLowerCase().endsWith('.pdf')) {
    throw new Error('Apenas arquivos PDF são aceitos para importação de resultados.');
  }

  const fileHash = await sha256Hex(buffer);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const allLines: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PositionedTextItem[] = [];

    for (const rawItem of content.items) {
      if ('str' in rawItem && 'transform' in rawItem) {
        items.push({
          str: rawItem.str,
          x: rawItem.transform[4],
          y: rawItem.transform[5],
        });
      }
    }
    allLines.push(...reconstructLinesFromPositionedItems(items));
  }

  return parseLapTimeTextLines(allLines, fileName, fileHash);
}
