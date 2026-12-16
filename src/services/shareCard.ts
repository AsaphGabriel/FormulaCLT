import type {
  Championship,
  Driver,
  DriverStanding,
  Session,
  SessionResult,
  Stage,
} from '../domain/types';
import { formatMsToLapTime } from '../domain/timeFormat';

function triggerPngDownload(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

function drawCardBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0B0E15');
  grad.addColorStop(0.5, '#121622');
  grad.addColorStop(1, '#1C0B10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Faixa superior vermelha F1
  const stripe = ctx.createLinearGradient(0, 0, w, 0);
  stripe.addColorStop(0, '#E10600');
  stripe.addColorStop(0.65, '#990400');
  stripe.addColorStop(1, 'transparent');
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, w, 12);
}

export function downloadStandingsCardPng(
  championship: Championship,
  standings: DriverStanding[],
  stages: Stage[]
) {
  const rowHeight = 56;
  const headerHeight = 220;
  const footerHeight = 96;
  const w = 1080;
  const h = Math.max(900, headerHeight + standings.length * rowHeight + footerHeight + 60);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawCardBackground(ctx, w, h);

  // Header
  ctx.fillStyle = '#E10600';
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillText(
    `CAMPEONATO DE KART  ·  TEMPORADA ${championship.seasonYear}  ·  CÓDIGO ${championship.code}`,
    64,
    78
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 800 68px "Barlow Condensed", Impact, sans-serif';
  ctx.fillText(championship.name, 64, 148);

  const doneStages = stages.filter((s) => s.status === 'completed').length;
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px Inter, sans-serif';
  ctx.fillText(
    `CLASSIFICAÇÃO GERAL  ·  ${doneStages}/${championship.totalStages} ETAPAS REALIZADAS`,
    64,
    190
  );

  // Cabecalho da tabela
  const tableTop = headerHeight + 10;
  ctx.fillStyle = '#181E2C';
  ctx.fillRect(56, tableTop, w - 112, 44);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px Inter, sans-serif';
  ctx.fillText('POS', 80, tableTop + 29);
  ctx.fillText('PILOTO', 180, tableTop + 29);
  ctx.fillText('MELHOR VOLTA', 700, tableTop + 29);
  ctx.textAlign = 'right';
  ctx.fillText('PONTOS', w - 84, tableTop + 29);
  ctx.textAlign = 'left';

  // Linhas
  standings.forEach((item, idx) => {
    const y = tableTop + 44 + idx * rowHeight;
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(17, 21, 30, 0.85)' : 'rgba(22, 27, 38, 0.85)';
    ctx.fillRect(56, y, w - 112, rowHeight - 2);

    // Posicao
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '800 26px "Barlow Condensed", sans-serif';
    ctx.fillText(`${item.rank}º`, 82, y + 36);

    // Barra inclinada colorida
    ctx.save();
    ctx.fillStyle = item.driver.accentColor;
    ctx.beginPath();
    ctx.moveTo(156, y + 12);
    ctx.lineTo(166, y + 12);
    ctx.lineTo(158, y + 44);
    ctx.lineTo(148, y + 44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Nome do piloto
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 700 28px "Barlow Condensed", sans-serif';
    ctx.fillText(item.driver.officialName, 182, y + 37);

    // Melhor volta
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(formatMsToLapTime(item.bestLapMs), 700, y + 35);

    // Pontos
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 30px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(item.points), w - 84, y + 37);
    ctx.textAlign = 'left';
  });

  // Footer
  const footerY = h - 46;
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px Inter, sans-serif';
  ctx.fillText(
    `asaphgabriel.github.io/FormulaCLT/?code=${championship.code}  ·  Gerado em ${new Date().toLocaleDateString('pt-BR')}`,
    64,
    footerY
  );

  triggerPngDownload(
    canvas,
    `${championship.code.toLowerCase()}-classificacao-${new Date().toISOString().slice(0, 10)}.png`
  );
}

export function downloadSessionCardPng(
  championship: Championship,
  stage: Stage,
  session: Session,
  results: SessionResult[],
  drivers: Driver[]
) {
  const driverMap = new Map(drivers.map((d) => [d.id, d]));
  const rows = results.slice(0, 22);
  const rowHeight = 48;
  const headerHeight = 225;
  const footerHeight = 90;
  const w = 1080;
  const h = Math.max(820, headerHeight + rows.length * rowHeight + footerHeight + 60);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawCardBackground(ctx, w, h);

  ctx.fillStyle = '#E10600';
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillText(
    `${championship.name}  ·  ${stage.name} (${stage.monthLabel})`,
    64,
    78
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 800 54px "Barlow Condensed", Impact, sans-serif';
  ctx.fillText(session.title.toUpperCase(), 64, 142);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 20px Inter, sans-serif';
  const bestLabel = session.overallBestLapRawName
    ? `Melhor Volta: ${session.overallBestLapRawName} (${formatMsToLapTime(session.overallBestLapMs)})`
    : `Arquivo: ${session.sourcePdfName}`;
  ctx.fillText(bestLabel, 64, 186);

  const tableTop = headerHeight;
  ctx.fillStyle = '#181E2C';
  ctx.fillRect(56, tableTop, w - 112, 42);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 17px Inter, sans-serif';
  ctx.fillText('POS', 78, tableTop + 27);
  ctx.fillText('PILOTO', 165, tableTop + 27);
  ctx.fillText('MELHOR VOLTA', 640, tableTop + 27);
  ctx.textAlign = 'right';
  ctx.fillText('TEMPO TOTAL', w - 82, tableTop + 27);
  ctx.textAlign = 'left';

  rows.forEach((r, idx) => {
    const y = tableTop + 42 + idx * rowHeight;
    const drv = r.driverId ? driverMap.get(r.driverId) : null;
    ctx.fillStyle = r.isOverallBestLap
      ? 'rgba(147, 51, 234, 0.22)'
      : idx % 2 === 0
      ? 'rgba(17, 21, 30, 0.85)'
      : 'rgba(22, 27, 38, 0.85)';
    ctx.fillRect(56, y, w - 112, rowHeight - 2);

    ctx.fillStyle = r.isNc ? '#FBBF24' : '#CBD5E1';
    ctx.font = '700 21px "JetBrains Mono", monospace';
    ctx.fillText(r.positionRaw, 78, y + 31);

    ctx.fillStyle = drv?.accentColor ?? '#475569';
    ctx.fillRect(148, y + 11, 6, 26);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px Inter, sans-serif';
    ctx.fillText(drv ? drv.officialName : r.rawName, 165, y + 31);

    ctx.fillStyle = r.isOverallBestLap ? '#D8B4FE' : '#E2E8F0';
    ctx.font = '600 19px "JetBrains Mono", monospace';
    ctx.fillText(formatMsToLapTime(r.bestLapMs), 640, y + 31);

    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'right';
    ctx.fillText(formatMsToLapTime(r.totalTimeMs), w - 82, y + 31);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px Inter, sans-serif';
  ctx.fillText(
    `asaphgabriel.github.io/FormulaCLT/?code=${championship.code}`,
    64,
    h - 40
  );

  triggerPngDownload(
    canvas,
    `${championship.code.toLowerCase()}-etapa-${stage.stageNumber}.png`
  );
}
