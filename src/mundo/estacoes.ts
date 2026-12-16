// Estações pelo calendário real, clima com efeito e saúde das plantas.
// Tudo aqui é lógica pura (sem three.js), para poder testar.

export type Estacao = 'primavera' | 'verao' | 'outono' | 'inverno';
export type Hemisferio = 'sul' | 'norte';
export type Clima = 'sol' | 'nublado' | 'chuva' | 'neblina' | 'seca' | 'geada';

export const ESTACOES: Estacao[] = ['primavera', 'verao', 'outono', 'inverno'];
export const NOME_ESTACAO: Record<Estacao, string> = { primavera: 'Primavera', verao: 'Verão', outono: 'Outono', inverno: 'Inverno' };
const OPOSTA: Record<Estacao, Estacao> = { primavera: 'outono', verao: 'inverno', outono: 'primavera', inverno: 'verao' };

/** Estação meteorológica (meses inteiros). No sul, setembro a novembro é primavera. */
export function estacaoDe(data: Date, hem: Hemisferio = 'sul'): Estacao {
  const m = data.getMonth(); // 0 = janeiro
  const norte: Estacao = m < 2 || m === 11 ? 'inverno' : m < 5 ? 'primavera' : m < 8 ? 'verao' : 'outono';
  return hem === 'norte' ? norte : OPOSTA[norte];
}

/** Multiplicador de crescimento: a estação preferida acelera, a oposta atrasa. */
export function fatorEstacao(prefere: Estacao | undefined, est: Estacao): number {
  if (!prefere) return 1;
  return prefere === est ? 1.4 : OPOSTA[prefere] === est ? 0.7 : 1;
}

/** Chances de cada clima por estação (somam 1). Geada só de madrugada; neblina só de manhã. */
const CHANCES: Record<Estacao, Partial<Record<Clima, number>>> = {
  primavera: { sol: 0.46, nublado: 0.2, chuva: 0.24, neblina: 0.1 },
  verao: { sol: 0.4, nublado: 0.14, chuva: 0.32, seca: 0.14 },
  outono: { sol: 0.4, nublado: 0.28, chuva: 0.18, neblina: 0.14 },
  inverno: { sol: 0.36, nublado: 0.22, chuva: 0.1, neblina: 0.12, seca: 0.08, geada: 0.12 },
};

/** Sorteia o próximo clima. `r` em [0, 1). */
export function sorteiaClima(est: Estacao, hora: number, r: number): Clima {
  let acc = 0, esc: Clima = 'sol';
  for (const [c, p] of Object.entries(CHANCES[est]) as [Clima, number][]) { acc += p; if (r < acc) { esc = c; break; } }
  const madrugada = hora >= 21 || hora < 8, manha = hora > 4.5 && hora < 9.5;
  if (esc === 'geada' && !madrugada) return 'nublado';
  if (esc === 'neblina' && !manha) return 'nublado';
  return esc;
}

/** Quanto mais rápido a água do solo some (seca evapora bem mais). */
export function evaporacao(clima: Clima): number {
  return clima === 'seca' ? 4 : 1;
}

export interface Saude { a: number; h: number }
export interface Contexto { clima: Clima; sensivel: boolean; protegida: boolean }

/**
 * Um passo de saúde (h de 0 a 1). Só dois perigos, e ambos avisados:
 * seca com a terra sem água, e geada em planta sensível sem lanterna acesa por perto.
 * Com água e sem perigo, a planta se recupera.
 */
export function passoSaude(p: Saude, dt: number, c: Contexto): number {
  let h = p.h;
  const seca = c.clima === 'seca' && p.a < 0.02;
  const geada = c.clima === 'geada' && c.sensivel && !c.protegida;
  if (seca) h -= dt / 300;
  if (geada) h -= dt / 240;
  if (!seca && !geada && p.a > 0.2) h += dt / 120;
  return Math.min(1, Math.max(0, h));
}

/**
 * Crescimento enquanto o jogo estava fechado. Ninguém perde planta por estar fora:
 * a saúde não cai na ausência. Com regador automático por perto, a água não acaba.
 */
export function cresceAusente(g: number, a: number, fora: number, taxa: number, regada: boolean, duracaoAgua = 1500): { g: number; a: number } {
  const comAgua = regada ? fora : Math.min(fora, a * duracaoAgua);
  return {
    g: Math.min(1, g + comAgua * taxa + (fora - comAgua) * taxa * 0.35),
    a: regada ? 1 : Math.max(0, a - fora / duracaoAgua),
  };
}
