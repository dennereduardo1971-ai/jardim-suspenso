// Genética simples das flores (Mendel + mutação rara). Lógica pura, sem three.js.
//
// Genes (cada planta tem dois alelos de cada, um do pai e um da mãe):
//  c  cor da flor: dominância incompleta, os dois alelos se misturam (vermelho × branco = rosa, como na boca-de-leão)
//  t  tamanho: aditivo, 'G' grande e 'p' pequeno (GG > Gp > pp)
//  p  pétalas: 'S' simples domina 'd' dobrada (só dd mostra a flor dobrada)
//  b  brilho: 'n' normal domina 'l' luminosa (só ll brilha no escuro)

export interface Genoma { c: [string, string]; t: [string, string]; p: [string, string]; b: [string, string] }
export interface Fenotipo { cor: string; tam: number; dobrada: boolean; brilha: boolean }
export type Rng = () => number;

export const MUTACAO = 1 / 40;

const hex2 = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
function rgb(h: string): [number, number, number] { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function hex([r, g, b]: number[]): string { return '#' + hex2(r) + hex2(g) + hex2(b); }

export function misturaCor(a: string, b: string): string {
  const A = rgb(a), B = rgb(b);
  return hex(A.map((v, i) => (v + B[i]) / 2));
}

function rgbParaHsl([r, g, b]: number[]): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslParaRgb(h: number, s: number, l: number): number[] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const f = (p: number, q: number, t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
}

/** Mutação de cor: gira o matiz e garante cor viva (branco vira uma cor clarinha). */
export function mutaCor(c: string, r: Rng): string {
  const [h, s, l] = rgbParaHsl(rgb(c));
  return hex(hslParaRgb((h + 0.15 + r() * 0.7) % 1, Math.max(s, 0.55), Math.min(0.75, Math.max(0.45, l))));
}

/** Genoma de uma semente comum da espécie. Algumas escondem genes recessivos. */
export function genomaSelvagem(cor: string, r: Rng): Genoma {
  return {
    c: [cor, cor],
    t: [r() < 0.5 ? 'G' : 'p', r() < 0.5 ? 'G' : 'p'],
    p: ['S', r() < 0.25 ? 'd' : 'S'],
    b: ['n', r() < 0.12 ? 'l' : 'n'],
  };
}

const um = <T,>(par: [T, T], r: Rng) => par[r() < 0.5 ? 0 : 1];

/** Cruza mãe × pai: cada um passa um alelo de cada gene. Mutação rara. */
export function cruza(mae: Genoma, pai: Genoma, r: Rng, taxa = MUTACAO): Genoma {
  const c: [string, string] = [um(mae.c, r), um(pai.c, r)];
  const t: [string, string] = [um(mae.t, r), um(pai.t, r)];
  const p: [string, string] = [um(mae.p, r), um(pai.p, r)];
  const b: [string, string] = [um(mae.b, r), um(pai.b, r)];
  if (r() < taxa) c[r() < 0.5 ? 0 : 1] = mutaCor(c[0], r);
  if (r() < taxa) t[0] = t[0] === 'G' ? 'p' : 'G';
  if (r() < taxa) p[0] = 'd';
  if (r() < taxa) b[0] = 'l';
  return { c, t, p, b };
}

export function fenotipo(g: Genoma): Fenotipo {
  const nG = g.t.filter(a => a === 'G').length;
  return {
    cor: misturaCor(g.c[0], g.c[1]),
    tam: [0.82, 1, 1.2][nG],
    dobrada: g.p[0] === 'd' && g.p[1] === 'd',
    brilha: g.b[0] === 'l' && g.b[1] === 'l',
  };
}

/** Chave curta da variedade, para o álbum saber o que já foi descoberto. */
export function chaveFenotipo(f: Fenotipo): string {
  return f.cor + (f.tam > 1.1 ? 'G' : f.tam < 0.9 ? 'p' : 'm') + (f.dobrada ? 'd' : '') + (f.brilha ? 'l' : '');
}

/** Descrição da variedade em palavras. */
export function descreve(f: Fenotipo, corPadrao: string): string {
  const partes: string[] = [];
  if (f.cor.toLowerCase() !== corPadrao.toLowerCase()) partes.push('cor nova');
  if (f.tam > 1.1) partes.push('grande'); else if (f.tam < 0.9) partes.push('miúda');
  if (f.dobrada) partes.push('dobrada');
  if (f.brilha) partes.push('luminosa');
  return partes.join(' · ');
}
