import { describe, expect, it } from 'vitest';
import {
  formatMsToLapTime,
  parseDurationToMs,
  parseLapTimeTextLines,
} from '../services/pdf/laptimeParser';

const SAMPLE_LAPTIME_LINES = [
  'Baterias 13/12/2026',
  'BATERIA 13:45',
  'Corrida',
  'Pista 01',
  'DATA/HORA: 13/12/2026 15:30:50',
  'INDOOR',
  'POS # Nome MV TMV TT Gap INT T.U.V TV VM UF',
  '1 32 Andrei Helber 4 00:53.004 14:32.853 --- --- 01:01.270 16 56,09 DF',
  '2 20 Charlisson Mendes 5 00:53.071 14:43.441 0:10.588 0:10.588 01:02.595 16 55,42 DF',
  '3 38 Rene Moreira 10 00:52.877 14:45.586 0:12.733 0:02.145 01:12.335 16 55,29 DF',
  '4 48 Erick Alves De Barros 11 00:53.586 14:47.398 0:14.545 0:01.812 00:57.774 16 55,17 DF',
  '5 34 Wilton Gabriel Nascimento Fonseca 14 00:52.947 15:11.400 0:38.547 0:24.002 01:15.669 16 53,72 DF',
  '6 26 Gustavo José Diorgenes Freitas 15 00:53.769 15:16.049 0:43.196 0:04.649 01:16.773 16 53,45 DF',
  '7 6 Renata Freitas 6 00:54.800 15:17.798 0:44.945 0:01.749 01:17.457 16 53,35 DF',
  '8 49 Pedro Henrique Rocha Bolelli 1 00:53.104 15:26.907 0:54.054 0:09.109 01:03.313 16 52,82 DF',
  '9 50 Luis 13ns 14 00:56.032 14:39.207 - 1 Lap - 1 Lap 01:01.285 15 52,21 DF',
  '10 10 Competidor 10 13 00:56.564 14:51.703 - 1 Lap 0:12.496 01:00.563 15 51,48 SP',
  '11 18 Farid 1 00:55.819 15:02.216 - 1 Lap 0:10.513 01:05.939 15 50,88 SP',
  '12 44 Gabriel Nunes 5 01:00.665 15:05.885 - 2 Lap(s) - 1 Lap 01:09.656 14 47,29 DF',
  '13 3 Carlos 11 00:59.675 14:27.423 - 3 Lap(s) - 1 Lap 01:09.502 13 45,86 SP',
  '14 7 Asaph Gabriel Sousa Dos Santos Fel... 9 00:59.535 14:29.052 - 3 Lap(s) 0:01.629 01:01.839 13 45,77 DF',
  '15 41 Maria Cecília Santos Alves Da Silv... 1 01:02.703 15:04.871 - 3 Lap(s) 0:35.819 01:15.676 13 43,96 DF',
  '16 36 Arthur Jacques De Castro 1 00:59.875 14:30.726 - 4 Lap(s) - 1 Lap 01:18.750 12 42,17 DF',
  'NC 29 Farid Rifan 11 00:52.632 09:52.327 - 5 Lap(s) - 1 Lap 00:52.632 11 56,83 DF',
  'NC 35 Geovana Pereira Da Silva 10 01:11.054 14:53.147 - 5 Lap(s) 5:00.820 01:15.879 11 37,69 DF',
  'NC 4 Arthur Ataide Pereira 7 00:55.909 14:53.746 - 6 Lap(s) - 1 Lap 01:04.219 10 34,24 DF',
  'NC 30 Juliana Pereira Da Silva 1 01:15.813 14:06.452 - 8 Lap(s) - 2 Lap(s) 01:17.092 8 28,92 DF',
  'NC 51 Isabely 8 01:24.063 14:31.293 - 8 Lap(s) 0:24.841 01:24.063 8 28,10 SP',
  'Melhor volta: Farid Rifan (00:52.632)',
  'LapTime - Sistema de Cronometragem - www.laptime.com.br',
];

describe('LapTime PDF Parser', () => {
  it('converte duracoes corretamente para milissegundos e formata de volta', () => {
    expect(parseDurationToMs('00:52.632')).toBe(52632);
    expect(parseDurationToMs('14:32.853')).toBe(872853);
    expect(parseDurationToMs('---')).toBeNull();
    expect(formatMsToLapTime(52632)).toBe('00:52.632');
  });

  it('extrai todas as 21 linhas do PDF de exemplo incluindo NC, truncados e melhor volta geral', () => {
    const parsed = parseLapTimeTextLines(SAMPLE_LAPTIME_LINES, 'bateria_1345.pdf', 'hash_demo');

    expect(parsed.rows).toHaveLength(21);
    expect(parsed.sessionType).toBe('race');
    expect(parsed.trackName).toBe('Pista 01');
    expect(parsed.eventDate).toBe('2026-12-13 15:30:50');
    expect(parsed.overallBestLapRawName).toBe('Farid Rifan');
    expect(parsed.overallBestLapMs).toBe(52632);

    // 1o colocado
    expect(parsed.rows[0].positionNum).toBe(1);
    expect(parsed.rows[0].rawName).toBe('Andrei Helber');
    expect(parsed.rows[0].avgSpeedKmh).toBeCloseTo(56.09, 2);

    // Nome truncado
    const asaph = parsed.rows.find((r) => r.kartNumber === 7);
    expect(asaph?.rawName).toBe('Asaph Gabriel Sousa Dos Santos Fel...');
    expect(asaph?.positionNum).toBe(14);
    expect(asaph?.bestLapMs).toBe(59535);

    // NC + Melhor volta geral
    const faridRifan = parsed.rows.find((r) => r.kartNumber === 29);
    expect(faridRifan?.isNc).toBe(true);
    expect(faridRifan?.positionNum).toBeNull();
    expect(faridRifan?.isOverallBestLap).toBe(true);
    expect(faridRifan?.bestLapMs).toBe(52632);

    // Total de NCs
    expect(parsed.rows.filter((r) => r.isNc)).toHaveLength(5);
  });

  it('rejeita PDF fora do padrao LapTime', () => {
    expect(() =>
      parseLapTimeTextLines(['Documento qualquer', 'Sem tabela de corrida'], 'boleto.pdf', 'h1')
    ).toThrow(/PDF inválido/i);
  });
});
