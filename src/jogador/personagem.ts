// Personagem (espírito/criatura mítica) e pesca. Lógica pura, sem three.js.

export interface Criatura { id: string; nome: string; origem: string; texto: string; habilidade: string; libera: string | null }

// Cada criatura é liberada ao restaurar a ilha do seu bioma (o Kodama vem com a Ilha do Jardim).
export const CRIATURAS: Criatura[] = [
  { id: 'kodama', nome: 'Kodama', origem: 'Japão', libera: null,
    texto: 'Espírito das árvores no folclore japonês. Dizem que mora nas árvores antigas da floresta.',
    habilidade: 'Passeando, às vezes acha sementes escondidas, com genes raros.' },
  { id: 'curupira', nome: 'Curupira', origem: 'Brasil', libera: 'cerrado',
    texto: 'Guardião das matas no folclore brasileiro, de cabelo de fogo e pés virados para trás.',
    habilidade: 'Protege da seca e da geada as plantas perto dele.' },
  { id: 'mariposa', nome: 'Mariposa-lunar', origem: 'inventada', libera: 'cogumelos',
    texto: 'Criatura do Bosque dos Cogumelos. Inspirada na mariposa-luna, de asas verde-claras.',
    habilidade: 'À noite, as sementes cruzadas mutam três vezes mais.' },
  { id: 'iara', nome: 'Iara', origem: 'Brasil', libera: 'lagos',
    texto: 'Mãe-d\'água do folclore brasileiro, que mora nos rios e canta.',
    habilidade: 'Os peixes mordem mais rápido e os raros aparecem mais.' },
];

export const CORES_AVATAR = ['#f4efe2', '#9fd8c4', '#f2b3c8', '#c7b3f0', '#f6d06a', '#8fc0ef'];
export const ACESSORIOS: Record<string, string> = { nenhum: 'Nenhum', chapeu: 'Chapéu de palha', flor: 'Flor', cachecol: 'Cachecol' };

export function liberadas(restauradas: string[]): string[] {
  return CRIATURAS.filter(c => !c.libera || restauradas.includes(c.libera)).map(c => c.id);
}

export type Raridade = 'comum' | 'incomum' | 'rara' | 'lendaria';
export interface Peixe { id: string; nome: string; rar: Raridade; cor: string; tam: number; texto: string; ilhas?: string[]; noite?: boolean }

export const PEIXES: Peixe[] = [
  { id: 'lambari', nome: 'Lambari', rar: 'comum', cor: '#c9d6dc', tam: 0.6, texto: 'Peixinho prateado dos rios brasileiros. Vive em cardumes.' },
  { id: 'tilapia', nome: 'Tilápia', rar: 'comum', cor: '#8a9aa0', tam: 0.9, texto: 'Veio da África e hoje é um dos peixes mais criados no mundo.' },
  { id: 'dourado', nome: 'Peixe-dourado', rar: 'incomum', cor: '#f29a2e', tam: 0.7, texto: 'Parente da carpa, criado na China há mais de mil anos.' },
  { id: 'bagre', nome: 'Bagre', rar: 'incomum', cor: '#6a5a48', tam: 1, noite: true, texto: 'Os bigodes sentem gosto: ele acha comida no escuro.' },
  { id: 'carpa', nome: 'Carpa koi', rar: 'incomum', cor: '#f4f0e8', tam: 1.1, ilhas: ['jardim'], texto: 'Criada no Japão pelas cores. Algumas vivem mais de 50 anos.' },
  { id: 'pacu', nome: 'Pacu', rar: 'incomum', cor: '#7a8a6a', tam: 1, ilhas: ['cerrado'], texto: 'Parente da piranha, mas come frutas e sementes que caem na água.' },
  { id: 'luar', nome: 'Peixe-luar', rar: 'rara', cor: '#9fdcff', tam: 0.8, noite: true, ilhas: ['cogumelos'], texto: 'Fantástico: brilha azul e só aparece à noite.' },
  { id: 'disco', nome: 'Acará-disco', rar: 'rara', cor: '#e07a3a', tam: 0.8, ilhas: ['lagos'], texto: 'Os pais alimentam os filhotes com um muco da própria pele.' },
  { id: 'tambaqui', nome: 'Tambaqui', rar: 'rara', cor: '#4a5a3a', tam: 1.3, ilhas: ['lagos', 'cerrado'], texto: 'Da Amazônia: come frutos na mata alagada e espalha as sementes.' },
  { id: 'pirarucu', nome: 'Pirarucu', rar: 'lendaria', cor: '#a8403a', tam: 1.8, ilhas: ['lagos'], texto: 'Um dos maiores peixes de água doce do mundo. Sobe à superfície para respirar ar.' },
];

const PESO: Record<Raridade, number> = { comum: 60, incomum: 28, rara: 10, lendaria: 2 };
export const PETALAS_PEIXE: Record<Raridade, number> = { comum: 4, incomum: 10, rara: 28, lendaria: 90 };

/** Peixes que podem aparecer agora nesta ilha. */
export function peixesPossiveis(ilha: string, noite: boolean): Peixe[] {
  return PEIXES.filter(p => (!p.ilhas || p.ilhas.includes(ilha)) && (!p.noite || noite));
}

/** Sorteia o peixe. Com a Iara, raros e lendários pesam o dobro. */
export function sorteiaPeixe(ilha: string, noite: boolean, iara: boolean, r: () => number): Peixe {
  const lista = peixesPossiveis(ilha, noite);
  const peso = (p: Peixe) => PESO[p.rar] * (iara && (p.rar === 'rara' || p.rar === 'lendaria') ? 2 : 1);
  let x = r() * lista.reduce((s, p) => s + peso(p), 0);
  for (const p of lista) { x -= peso(p); if (x < 0) return p; }
  return lista[lista.length - 1];
}

/** Segundos até o peixe morder. */
export function esperaMordida(iara: boolean, r: () => number): number {
  return (3 + r() * 6) * (iara ? 0.5 : 1);
}
export const JANELA_FISGADA = 1.4;
