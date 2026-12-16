import { describe, expect, it } from 'vitest';
import { cresceAusente, estacaoDe, fatorEstacao, passoSaude, sorteiaClima } from '../src/mundo/estacoes';

describe('estações', () => {
  it('segue o calendário e inverte no hemisfério norte', () => {
    expect(estacaoDe(new Date(2026, 11, 16), 'sul')).toBe('verao');
    expect(estacaoDe(new Date(2026, 11, 16), 'norte')).toBe('inverno');
    expect(estacaoDe(new Date(2026, 6, 1), 'sul')).toBe('inverno');
    expect(estacaoDe(new Date(2026, 9, 10), 'sul')).toBe('primavera');
    expect(estacaoDe(new Date(2026, 3, 10), 'sul')).toBe('outono');
  });

  it('acelera na estação preferida e atrasa na oposta', () => {
    expect(fatorEstacao('verao', 'verao')).toBeGreaterThan(1);
    expect(fatorEstacao('verao', 'inverno')).toBeLessThan(1);
    expect(fatorEstacao('verao', 'outono')).toBe(1);
    expect(fatorEstacao(undefined, 'inverno')).toBe(1);
  });

  it('só gela de madrugada e no inverno', () => {
    for (let r = 0; r < 1; r += 0.01) {
      expect(sorteiaClima('verao', 3, r)).not.toBe('geada');
      expect(sorteiaClima('inverno', 14, r)).not.toBe('geada');
    }
    expect(Array.from({ length: 100 }, (_, i) => sorteiaClima('inverno', 3, i / 100))).toContain('geada');
  });
});

describe('saúde', () => {
  const sol = { clima: 'sol' as const, sensivel: true, protegida: false };
  it('não perde saúde em dia comum, mesmo sem água', () => {
    expect(passoSaude({ a: 0, h: 0.8 }, 600, sol)).toBe(0.8);
  });
  it('seca sem água machuca; com água, não', () => {
    expect(passoSaude({ a: 0, h: 1 }, 150, { ...sol, clima: 'seca' })).toBeCloseTo(0.5);
    expect(passoSaude({ a: 1, h: 1 }, 150, { ...sol, clima: 'seca' })).toBe(1);
  });
  it('geada só machuca sensível sem proteção', () => {
    const geada = { ...sol, clima: 'geada' as const };
    expect(passoSaude({ a: 1, h: 1 }, 240, geada)).toBe(0);
    expect(passoSaude({ a: 1, h: 1 }, 240, { ...geada, protegida: true })).toBe(1);
    expect(passoSaude({ a: 1, h: 1 }, 240, { ...geada, sensivel: false })).toBe(1);
  });
  it('recupera com água', () => {
    expect(passoSaude({ a: 1, h: 0.2 }, 60, sol)).toBeCloseTo(0.7);
  });
});

describe('ausência', () => {
  it('regador automático mantém a planta crescendo no ritmo cheio', () => {
    const taxa = 1 / 600;
    const sem = cresceAusente(0, 0, 300, taxa, false);
    const com = cresceAusente(0, 0, 300, taxa, true);
    expect(com.g).toBeCloseTo(0.5);
    expect(sem.g).toBeCloseTo(0.175);
    expect(com.a).toBe(1);
    expect(sem.a).toBe(0);
  });
});
