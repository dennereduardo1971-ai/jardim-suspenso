import { describe, expect, it } from 'vitest';
import { AutoAjuste, gravaEscolha, leEscolha, perfil } from '../src/core/qualidade';

const quadros = (a: AutoAjuste, fps: number, seg: number) => {
  const mudou: (string | null)[] = [];
  for (let i = 0; i < fps * seg; i++) { const r = a.amostra(1 / fps); if (r) mudou.push(r); }
  return mudou;
};

describe('qualidade', () => {
  it('limita a densidade de pixels ao aparelho', () => {
    expect(perfil('alta', 3).pixelRatio).toBe(2);
    expect(perfil('alta', 1).pixelRatio).toBe(1);
    expect(perfil('baixa', 3).pixelRatio).toBe(1);
  });

  it('desce um nível por vez quando fica lento', () => {
    const a = new AutoAjuste('alta');
    expect(quadros(a, 30, 4.1)).toEqual(['media']);
    expect(quadros(a, 30, 4.1)).toEqual(['baixa']);
    expect(quadros(a, 30, 8.2)).toEqual([]);
  });

  it('não sobe acima de um nível que já foi lento', () => {
    const a = new AutoAjuste('alta');
    quadros(a, 30, 4.1);
    expect(a.nivel).toBe('media');
    expect(quadros(a, 60, 40)).toEqual([]);
  });

  it('sobe com folga sustentada até o teto', () => {
    const a = new AutoAjuste('alta');
    quadros(a, 30, 4.1); quadros(a, 30, 4.1); // alta -> media -> baixa, teto = baixa
    expect(quadros(a, 60, 40)).toEqual([]);
    const b = new AutoAjuste('media');
    b.nivel = 'baixa'; // começou baixo por escolha externa, teto continua media
    expect(quadros(b, 60, 12.5)).toEqual(['media']);
  });

  it('lê e grava a escolha manual', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(leEscolha(s)).toBe('auto');
    gravaEscolha('baixa', s);
    expect(leEscolha(s)).toBe('baixa');
    m.set('jardim-suspenso.qualidade', 'ultra');
    expect(leEscolha(s)).toBe('auto');
  });
});
