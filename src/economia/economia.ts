// Economia: pétalas (moeda), colheita, cesta de itens, receitas e ferramentas.
// Lógica pura, sem three.js.

export type Cesta = Record<string, number>;

export interface Item { nome: string; preco: number; texto: string; colocavel?: boolean }

export const ITENS: Record<string, Item> = {
  flores: { nome: 'Flores', preco: 3, texto: 'Um punhado de flores colhidas no jardim.' },
  camomila: { nome: 'Camomila', preco: 4, texto: 'Florzinhas secas, boas para chá.' },
  lavanda: { nome: 'Lavanda', preco: 5, texto: 'Raminhos perfumados.' },
  morango: { nome: 'Morango', preco: 5, texto: 'Docinho e vermelho.' },
  girassol: { nome: 'Sementes de girassol', preco: 4, texto: 'Os passarinhos adoram.' },
  cogumelo: { nome: 'Cogumelo', preco: 6, texto: 'Colhido com cuidado, sem arrancar a raiz.' },
  fibra: { nome: 'Fibra', preco: 3, texto: 'Folhas e talos que viram cordão e trama.' },
  nectar: { nome: 'Néctar', preco: 6, texto: 'O doce que o beija-flor procura.' },
  acafrao: { nome: 'Açafrão', preco: 14, texto: 'Fiozinhos vermelhos, colhidos um a um.' },
  orvalho: { nome: 'Orvalho', preco: 4, texto: 'Só aparece em colheitas bem cedo, entre 5h e 9h.' },
  lua: { nome: 'Pó de lua', preco: 20, texto: 'Brilho que cai da flor-da-lua.' },
  cha: { nome: 'Chá de camomila', preco: 26, texto: 'Calmante e cheiroso.' },
  sache: { nome: 'Sachê de lavanda', preco: 30, texto: 'Perfuma gavetas por meses.' },
  geleia: { nome: 'Geleia de morango', preco: 34, texto: 'Pote de vidro com laço de fibra.' },
  buque: { nome: 'Buquê do jardim', preco: 22, texto: 'Para dar de presente.' },
  risoto: { nome: 'Risoto de açafrão', preco: 70, texto: 'Dourado e perfumado.' },
  luar: { nome: 'Vidro de luar', preco: 120, texto: 'Um vidrinho que brilha no escuro.' },
  comedouro: { nome: 'Comedouro', preco: 0, colocavel: true, texto: 'Coloque no jardim: o sabiá vem mesmo sem árvore, e os passarinhos aparecem mais.' },
  bebedouro: { nome: 'Bebedouro de néctar', preco: 0, colocavel: true, texto: 'Coloque no jardim: o beija-flor visita com mais frequência.' },
};

/** O que cada espécie dá na colheita (além das pétalas). */
export const COLHEITA: Record<string, { item: string; qtd: number } | null> = {
  margarida: { item: 'flores', qtd: 1 }, tulipa: { item: 'flores', qtd: 1 }, lavanda: { item: 'lavanda', qtd: 2 },
  cogumelo: { item: 'cogumelo', qtd: 1 }, samambaia: { item: 'fibra', qtd: 2 }, hortensia: { item: 'flores', qtd: 2 },
  girassol: { item: 'girassol', qtd: 3 }, vitoria: { item: 'flores', qtd: 2 }, cerejeira: { item: 'flores', qtd: 3 }, ipe: { item: 'flores', qtd: 3 },
  camomila: { item: 'camomila', qtd: 2 }, cosmos: { item: 'flores', qtd: 1 }, morango: { item: 'morango', qtd: 2 }, zinia: { item: 'flores', qtd: 1 },
  acafrao: { item: 'acafrao', qtd: 1 }, gerbera: { item: 'flores', qtd: 1 }, salvia: { item: 'nectar', qtd: 1 }, lirio: { item: 'flores', qtd: 2 },
  suculenta: { item: 'fibra', qtd: 1 }, tremoco: { item: 'fibra', qtd: 1 }, azaleia: { item: 'flores', qtd: 2 }, equinacea: { item: 'flores', qtd: 1 },
  rudbequia: { item: 'flores', qtd: 1 }, amanita: null, cacto: { item: 'fibra', qtd: 1 }, lotus: { item: 'flores', qtd: 2 },
  jacaranda: { item: 'flores', qtd: 3 }, flamboyant: { item: 'flores', qtd: 3 }, florlua: { item: 'lua', qtd: 1 }, dente: null,
};

/** Pétalas por colheita: espécies mais difíceis de liberar rendem mais. */
export function petalasDe(desb: number, minutos: number): number {
  return Math.round(2 + desb * 0.35 + minutos * 0.6);
}

export interface Ferramenta { nome: string; texto: string; niveis: { custo: number; valor: number; desc: string }[] }
export const FERRAMENTAS: Record<string, Ferramenta> = {
  regador: { nome: 'Regador', texto: 'Rega uma área maior.', niveis: [
    { custo: 0, valor: 1.1, desc: 'Rega em volta de 1 m' },
    { custo: 60, valor: 1.7, desc: 'Rega em volta de 1,7 m' },
    { custo: 180, valor: 2.4, desc: 'Rega em volta de 2,4 m' },
  ] },
  tesoura: { nome: 'Tesoura de poda', texto: 'Chance de colheita em dobro.', niveis: [
    { custo: 0, valor: 0, desc: 'Colheita normal' },
    { custo: 80, valor: 0.3, desc: '30% de chance de colher em dobro' },
    { custo: 220, valor: 0.6, desc: '60% de chance de colher em dobro' },
  ] },
  cesto: { nome: 'Cesto', texto: 'Guarda mais sementes cruzadas.', niveis: [
    { custo: 0, valor: 30, desc: 'Até 30 sementes cruzadas' },
    { custo: 100, valor: 50, desc: 'Até 50 sementes cruzadas' },
  ] },
};

export function valorFerramenta(id: string, nivel: number): number {
  const n = FERRAMENTAS[id].niveis;
  return n[Math.min(n.length, Math.max(1, nivel)) - 1].valor;
}
export function proximoNivel(id: string, nivel: number) {
  return FERRAMENTAS[id].niveis[nivel] ?? null; // nivel começa em 1; o índice nivel é o próximo
}

export interface Colheita { petalas: number; itens: Cesta; dobro: boolean }
/** Colhe uma planta. `hora` decide o orvalho; `chanceDobro` vem da tesoura. */
export function colhe(especie: string, desb: number, minutos: number, hora: number, chanceDobro: number, r: () => number): Colheita {
  const dobro = r() < chanceDobro, k = dobro ? 2 : 1;
  const itens: Cesta = {};
  const c = COLHEITA[especie];
  if (c) itens[c.item] = c.qtd * k;
  if (hora >= 5 && hora < 9 && r() < 0.6) itens.orvalho = (itens.orvalho || 0) + 1;
  return { petalas: petalasDe(desb, minutos) * k, itens, dobro };
}

export interface Receita { id: string; ingr: Cesta; faz: string; qtd: number; adubo?: number }
export const RECEITAS: Receita[] = [
  { id: 'buque', ingr: { flores: 3 }, faz: 'buque', qtd: 1 },
  { id: 'cha', ingr: { camomila: 2, orvalho: 1 }, faz: 'cha', qtd: 1 },
  { id: 'sache', ingr: { lavanda: 2, fibra: 1 }, faz: 'sache', qtd: 1 },
  { id: 'geleia', ingr: { morango: 3, fibra: 1 }, faz: 'geleia', qtd: 1 },
  { id: 'comedouro', ingr: { girassol: 3, fibra: 2 }, faz: 'comedouro', qtd: 1 },
  { id: 'bebedouro', ingr: { nectar: 2, flores: 1 }, faz: 'bebedouro', qtd: 1 },
  { id: 'adubo', ingr: { cogumelo: 2, fibra: 1 }, faz: 'adubo', qtd: 3, adubo: 3 },
  { id: 'risoto', ingr: { acafrao: 1, cogumelo: 1, orvalho: 1 }, faz: 'risoto', qtd: 1 },
  { id: 'luar', ingr: { lua: 2, flores: 1 }, faz: 'luar', qtd: 1 },
];

export function nomeReceita(r: Receita): string { return r.adubo ? 'Adubo de cogumelo' : ITENS[r.faz].nome; }

export function soma(c: Cesta, d: Cesta, k = 1): Cesta {
  const o: Cesta = { ...c };
  for (const [i, n] of Object.entries(d)) { o[i] = (o[i] || 0) + n * k; if (o[i] <= 0) delete o[i]; }
  return o;
}
export function podeFazer(c: Cesta, r: Receita): boolean {
  return Object.entries(r.ingr).every(([i, n]) => (c[i] || 0) >= n);
}
/** Faz a receita: devolve a cesta nova e o adubo ganho, ou null se faltar algo. */
export function fazer(c: Cesta, r: Receita): { cesta: Cesta; adubo: number } | null {
  if (!podeFazer(c, r)) return null;
  const sem = soma(c, r.ingr, -1);
  return r.adubo ? { cesta: sem, adubo: r.adubo } : { cesta: soma(sem, { [r.faz]: r.qtd }), adubo: 0 };
}
/** Vende n unidades: devolve cesta nova e pétalas ganhas, ou null. */
export function vende(c: Cesta, item: string, n = 1): { cesta: Cesta; petalas: number } | null {
  const it = ITENS[item];
  if (!it || it.colocavel || (c[item] || 0) < n) return null;
  return { cesta: soma(c, { [item]: n }, -1), petalas: it.preco * n };
}
