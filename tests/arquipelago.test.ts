import { describe, expect, it } from 'vitest';
import { avancaRestauro, BIOMAS, faltaPonte, FLORES_RESTAURAR, relativa } from '../src/mundo/arquipelago';

describe('arquipélago', () => {
  it('ponte pede progresso, depois pétalas', () => {
    expect(faltaPonte(BIOMAS.cerrado, 3, 999, [])).toMatch(/5 flores/);
    expect(faltaPonte(BIOMAS.cerrado, 8, 50, [])).toMatch(/120 pétalas/);
    expect(faltaPonte(BIOMAS.cerrado, 8, 120, [])).toBeNull();
  });

  it('lagos só depois de restaurar o cerrado', () => {
    expect(faltaPonte(BIOMAS.lagos, 99, 999, [])).toMatch(/Cerrado/);
    expect(faltaPonte(BIOMAS.lagos, 99, 999, ['cerrado'])).toBeNull();
  });

  it('restaura com flores; nativas contam em dobro', () => {
    let r = 0;
    for (let i = 0; i < FLORES_RESTAURAR; i++) r = avancaRestauro(r, false);
    expect(r).toBeCloseTo(1);
    expect(avancaRestauro(0, true)).toBeCloseTo(2 / FLORES_RESTAURAR);
    expect(avancaRestauro(0.99, true)).toBe(1);
  });

  it('lago e morros ficam dentro de cada ilha, e ilhas não se encostam', () => {
    const lista = Object.values(BIOMAS);
    for (const b of lista) {
      expect(Math.hypot(b.lago.x, b.lago.z) + b.lago.r).toBeLessThan(6.3 * b.escala);
      for (const [x, z] of b.morros) expect(Math.hypot(x, z)).toBeLessThan(5.5 * b.escala);
      for (const o of lista) if (o !== b) {
        const [x, , z] = relativa(b, o);
        expect(Math.hypot(x, z)).toBeGreaterThan(18);
      }
    }
  });
});
