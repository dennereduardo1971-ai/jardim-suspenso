import { describe, expect, it } from 'vitest';
import { esperaMordida, liberadas, peixesPossiveis, PEIXES, sorteiaPeixe } from '../src/jogador/personagem';
import { BIOMAS } from '../src/mundo/arquipelago';

const semente = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

describe('personagem', () => {
  it('Kodama vem liberado; os outros, ao restaurar a ilha', () => {
    expect(liberadas(['jardim'])).toEqual(['kodama']);
    expect(liberadas(['jardim', 'cerrado'])).toEqual(['kodama', 'curupira']);
  });

  it('peixes respeitam ilha e noite', () => {
    const dia = peixesPossiveis('jardim', false).map(p => p.id);
    expect(dia).toContain('carpa');
    expect(dia).not.toContain('bagre');
    expect(dia).not.toContain('pirarucu');
    expect(peixesPossiveis('lagos', true).map(p => p.id)).toContain('pirarucu');
  });

  it('toda ilha tem peixe e todo peixe tem ilha existente', () => {
    for (const id of Object.keys(BIOMAS)) expect(peixesPossiveis(id, false).length).toBeGreaterThan(1);
    for (const p of PEIXES) for (const i of p.ilhas || []) expect(BIOMAS[i]).toBeDefined();
  });

  it('a Iara faz os raros aparecerem mais e a mordida vir antes', () => {
    const conta = (iara: boolean) => {
      const r = semente(9); let raros = 0;
      for (let i = 0; i < 5000; i++) { const p = sorteiaPeixe('lagos', true, iara, r); if (p.rar === 'rara' || p.rar === 'lendaria') raros++; }
      return raros;
    };
    expect(conta(true)).toBeGreaterThan(conta(false) * 1.5);
    expect(esperaMordida(true, () => 0.5)).toBe(esperaMordida(false, () => 0.5) / 2);
  });
});
