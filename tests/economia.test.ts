import { describe, expect, it } from 'vitest';
import { colhe, COLHEITA, fazer, ITENS, petalasDe, podeFazer, proximoNivel, RECEITAS, valorFerramenta, vende } from '../src/economia/economia';

const sempre = (v: number) => () => v;
const receita = (id: string) => RECEITAS.find(r => r.id === id)!;

describe('economia', () => {
  it('todo item citado existe', () => {
    for (const c of Object.values(COLHEITA)) if (c) expect(ITENS[c.item]).toBeDefined();
    for (const r of RECEITAS) {
      for (const i of Object.keys(r.ingr)) expect(ITENS[i]).toBeDefined();
      if (!r.adubo) expect(ITENS[r.faz]).toBeDefined();
    }
  });

  it('colheita dá pétalas e o item da espécie; tesoura pode dobrar', () => {
    const normal = colhe('morango', 6, 4, 14, 0, sempre(0.9));
    expect(normal).toEqual({ petalas: petalasDe(6, 4), itens: { morango: 2 }, dobro: false });
    const dobro = colhe('morango', 6, 4, 14, 0.6, sempre(0.1));
    expect(dobro.petalas).toBe(normal.petalas * 2);
    expect(dobro.itens.morango).toBe(4);
  });

  it('orvalho só de manhã cedo', () => {
    expect(colhe('margarida', 0, 2, 6, 0, sempre(0.1)).itens.orvalho).toBe(1);
    expect(colhe('margarida', 0, 2, 13, 0, sempre(0.1)).itens.orvalho).toBeUndefined();
  });

  it('receita consome ingredientes e dá o produto', () => {
    const c = { camomila: 3, orvalho: 1 };
    expect(podeFazer(c, receita('cha'))).toBe(true);
    expect(fazer(c, receita('cha'))).toEqual({ cesta: { camomila: 1, cha: 1 }, adubo: 0 });
    expect(fazer({ camomila: 1 }, receita('cha'))).toBeNull();
  });

  it('adubo de cogumelo vira adubo, não item', () => {
    expect(fazer({ cogumelo: 2, fibra: 1 }, receita('adubo'))).toEqual({ cesta: {}, adubo: 3 });
  });

  it('vende por pétalas, mas não vende comedouro', () => {
    expect(vende({ geleia: 2 }, 'geleia')).toEqual({ cesta: { geleia: 1 }, petalas: ITENS.geleia.preco });
    expect(vende({ comedouro: 1 }, 'comedouro')).toBeNull();
    expect(vende({}, 'geleia')).toBeNull();
  });

  it('produto vale mais que os ingredientes soltos', () => {
    for (const r of RECEITAS) if (!r.adubo && !ITENS[r.faz].colocavel) {
      const custo = Object.entries(r.ingr).reduce((s, [i, n]) => s + ITENS[i].preco * n, 0);
      expect(ITENS[r.faz].preco * r.qtd).toBeGreaterThan(custo);
    }
  });

  it('ferramentas sobem de nível', () => {
    expect(valorFerramenta('regador', 1)).toBe(1.1);
    expect(valorFerramenta('regador', 3)).toBe(2.4);
    expect(proximoNivel('regador', 1)?.custo).toBe(60);
    expect(proximoNivel('regador', 3)).toBeNull();
  });
});
