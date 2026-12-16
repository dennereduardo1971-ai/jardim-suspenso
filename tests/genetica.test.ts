import { describe, expect, it } from 'vitest';
import { chaveFenotipo, cruza, fenotipo, genomaSelvagem, misturaCor, mutaCor, type Genoma } from '../src/plantas/genetica';

// Gerador previsível para os testes
const semente = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

const g = (c: [string, string], t: [string, string] = ['G', 'p'], p: [string, string] = ['S', 'S'], b: [string, string] = ['n', 'n']): Genoma => ({ c, t, p, b });

describe('genética', () => {
  it('cor tem dominância incompleta: vermelho × branco dá rosa', () => {
    expect(fenotipo(g(['#ff0000', '#ffffff'])).cor).toBe('#ff8080');
    expect(misturaCor('#000000', '#ffffff')).toBe('#808080');
  });

  it('pétala dobrada e brilho só aparecem com dois alelos recessivos', () => {
    expect(fenotipo(g(['#fff', '#fff'], ['G', 'p'], ['S', 'd'])).dobrada).toBe(false);
    expect(fenotipo(g(['#ffffff', '#ffffff'], ['G', 'p'], ['d', 'd'])).dobrada).toBe(true);
    expect(fenotipo(g(['#ffffff', '#ffffff'], ['G', 'p'], ['S', 'S'], ['l', 'l'])).brilha).toBe(true);
  });

  it('tamanho soma os alelos', () => {
    const tam = (t: [string, string]) => fenotipo(g(['#ffffff', '#ffffff'], t)).tam;
    expect(tam(['p', 'p'])).toBeLessThan(tam(['G', 'p']));
    expect(tam(['G', 'p'])).toBeLessThan(tam(['G', 'G']));
  });

  it('dois portadores dão cerca de 1/4 de flores dobradas (Mendel)', () => {
    const r = semente(42), portador = g(['#ffffff', '#ffffff'], ['G', 'p'], ['S', 'd']);
    let dobradas = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) if (fenotipo(cruza(portador, portador, r, 0)).dobrada) dobradas++;
    expect(dobradas / N).toBeGreaterThan(0.22);
    expect(dobradas / N).toBeLessThan(0.28);
  });

  it('filho herda um alelo de cada pai', () => {
    const r = semente(7);
    for (let i = 0; i < 200; i++) {
      const f = cruza(g(['#ff0000', '#ff0000']), g(['#0000ff', '#0000ff']), r, 0);
      expect(f.c.sort()).toEqual(['#0000ff', '#ff0000']);
    }
  });

  it('mutação muda a cor para uma cor viva diferente', () => {
    const r = semente(3);
    const m = mutaCor('#ffffff', r);
    expect(m).toMatch(/^#[0-9a-f]{6}$/);
    expect(m).not.toBe('#ffffff');
  });

  it('sementes comuns às vezes escondem genes recessivos', () => {
    const r = semente(11);
    const gs = Array.from({ length: 400 }, () => genomaSelvagem('#ffffff', r));
    expect(gs.some(x => x.p.includes('d'))).toBe(true);
    expect(gs.every(x => !fenotipo(x).dobrada)).toBe(true);
  });

  it('chave distingue variedades', () => {
    const a = chaveFenotipo(fenotipo(g(['#ffffff', '#ffffff'])));
    const b = chaveFenotipo(fenotipo(g(['#ffffff', '#ffffff'], ['G', 'p'], ['d', 'd'])));
    expect(a).not.toBe(b);
  });
});
