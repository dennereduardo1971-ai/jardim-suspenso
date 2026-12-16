import { describe, expect, it } from 'vitest';
import { carrega, CHAVE, exportaTexto, importaTexto, migra, type Dados } from '../src/core/save';

const base = (v = 6): Dados => ({ v, criado: 1, visto: 2, plantas: [{ e: 'margarida', x: 0, z: 0, g: 1, a: 1, s: 1, f: true }], decor: [], geodos: [] });
const memoria = (inicial: Record<string, string> = {}) => {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('save', () => {
  it('aceita save atual sem mudar', () => {
    expect(migra(base())).toEqual(base());
  });

  it('rejeita lixo e versões futuras', () => {
    expect(migra(null)).toBeNull();
    expect(migra({ v: 1 })).toBeNull();
    expect(migra(base(99))).toBeNull();
  });

  it('migra v1 até a versão atual preservando a ilha', () => {
    const v1 = { v: 1, criado: 1, visto: 2, floridas: 5, plantas: [{ e: 'tulipa', x: 1, z: 2, g: 0.5, a: 1, s: 9, f: false }], decor: [], geodos: [] };
    expect(migra(v1)).toMatchObject({ v: 6, peixes: {}, ilhaAtual: 'jardim', pontes: [], petalas: 0, cesta: {}, floridas: 5, hem: 'sul', adubo: 0, sementes: [], fenos: {}, plantas: [{ e: 'tulipa', x: 1, g: 0.5, h: 1 }] });
  });

  it('aplica migrações em cadeia', () => {
    const migs = { 1: (d: Record<string, unknown>) => ({ ...d, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, b: 2 }) };
    expect(migra(base(1), migs, 3)).toMatchObject({ v: 3, a: 1, b: 2, plantas: base().plantas });
  });

  it('carrega do armazenamento ou cria jardim novo', () => {
    const novo = () => base();
    expect(carrega(novo, memoria({ [CHAVE]: JSON.stringify({ ...base(), floridas: 7 }) }))).toMatchObject({ floridas: 7 });
    expect(carrega(novo, memoria({ [CHAVE]: '{quebrado' }))).toEqual(base());
    expect(carrega(novo, memoria())).toEqual(base());
  });

  it('exporta e importa ida e volta', () => {
    const d = { ...base(), floridas: 3 };
    expect(importaTexto(exportaTexto(d))).toEqual(d);
    expect(importaTexto(JSON.stringify(d))).toEqual(d);
    expect(importaTexto('não é json')).toBeNull();
  });
});
