// Save versionado: cada mudança de formato ganha uma migração, assim nenhum jardim se perde.

export const CHAVE = 'jardim-suspenso.v1';
export const VERSAO_ATUAL = 6;

export interface PlantaSalva { e: string; x: number; z: number; g: number; a: number; s: number; f: boolean; [k: string]: unknown }
export interface DecorSalva { t: string; x: number; z: number; r: number; [k: string]: unknown }

export interface Dados {
  v: number;
  criado: number;
  visto: number;
  plantas: PlantaSalva[];
  decor: DecorSalva[];
  geodos: { x: number; z: number }[];
  [k: string]: unknown;
}

type Migracao = (d: Record<string, unknown>) => Record<string, unknown>;

// MIGRACOES[n] leva um save da versão n para n + 1.
export const MIGRACOES: Record<number, Migracao> = {
  // v2 (Fase 2): hemisfério das estações, adubo e saúde das plantas.
  1: d => ({
    ...d, hem: d.hem ?? 'sul', adubo: d.adubo ?? 0,
    plantas: (d.plantas as PlantaSalva[]).map(p => ({ ...p, h: p.h ?? 1 })),
  }),
  // v3 (Fase 3): sementes cruzadas e variedades descobertas. O genoma de cada planta nasce na primeira vez que ela carrega.
  2: d => ({ ...d, sementes: d.sementes ?? [], fenos: d.fenos ?? {} }),
  // v4 (Fase 4): pétalas, cesta de itens, receitas feitas e nível das ferramentas.
  // v5 (Fase 5): arquipélago. A ilha de sempre vira a Ilha do Jardim; as outras ficam em ilhas.
  // v6 (Fase 6): personagem e álbum de peixes.
  5: d => ({ ...d, avatar: d.avatar ?? { ativo: false, criatura: 'kodama', cor: 0, acess: 'nenhum', joy: false }, peixes: d.peixes ?? {} }),
  4: d => ({ ...d, ilhaAtual: d.ilhaAtual ?? 'jardim', ilhas: d.ilhas ?? {}, pontes: d.pontes ?? [] }),
  3: d => ({ ...d, petalas: d.petalas ?? 0, cesta: d.cesta ?? {}, receitas: d.receitas ?? {}, ferr: d.ferr ?? { regador: 1, tesoura: 1, cesto: 1 } }),
};

export function valido(d: unknown): d is Dados {
  if (!d || typeof d !== 'object') return false;
  const o = d as Record<string, unknown>;
  return typeof o.v === 'number' && Array.isArray(o.plantas);
}

/** Aplica as migrações até a versão atual. Devolve null se o save for de uma versão futura ou estiver quebrado. */
export function migra(bruto: unknown, migracoes = MIGRACOES, alvo = VERSAO_ATUAL): Dados | null {
  if (!valido(bruto)) return null;
  let d: Record<string, unknown> = { ...bruto };
  while ((d.v as number) < alvo) {
    const m = migracoes[d.v as number];
    if (!m) return null;
    d = { ...m(d), v: (d.v as number) + 1 };
  }
  return d.v === alvo && valido(d) ? d : null;
}

export function carrega(novo: () => Dados, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Dados {
  let bruto: unknown = null;
  let texto: string | null = null;
  try { texto = store.getItem(CHAVE); bruto = texto ? JSON.parse(texto) : null; } catch { bruto = null; }
  const d = migra(bruto);
  if (d) {
    // Guarda uma cópia do formato antigo antes de gravar por cima.
    if (texto && (bruto as Dados).v !== d.v) { try { store.setItem(`${CHAVE}.backup-v${(bruto as Dados).v}`, texto); } catch { /* sem espaço */ } }
    return d;
  }
  return novo();
}

export function grava(d: Dados, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(CHAVE, JSON.stringify(d)); } catch { /* armazenamento cheio ou bloqueado */ }
}

export function exportaTexto(d: Dados): string {
  return JSON.stringify({ app: 'jardim-suspenso', exportado: new Date().toISOString(), dados: d });
}

/** Lê um arquivo exportado (ou um save cru) e devolve os dados já migrados. */
export function importaTexto(texto: string): Dados | null {
  let o: unknown;
  try { o = JSON.parse(texto); } catch { return null; }
  if (o && typeof o === 'object' && 'dados' in o) o = (o as { dados: unknown }).dados;
  return migra(o);
}
