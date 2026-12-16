// Arquipélago: biomas, pontes (desbloqueio) e restauração. Lógica pura.

export interface Bioma {
  id: string; nome: string; bioma: string; texto: string;
  pos: [number, number, number];          // posição no arquipélago
  escala: number; fase: number;           // formato da ilha
  lago: { x: number; z: number; r: number };
  morros: [number, number, number, number][]; // x, z, altura, largura²
  verde: [string, string, string]; borda: string; grama: [string, string, string]; florzinhas: string[];
  nativas: string[];
  ponte?: { custo: number; floridas?: number; restaurada?: string };
}

export const BIOMAS: Record<string, Bioma> = {
  jardim: {
    id: 'jardim', nome: 'Ilha do Jardim', bioma: 'Floresta', texto: 'A ilha onde tudo começou.',
    pos: [0, 0, 0], escala: 1, fase: 0, lago: { x: 2.7, z: 2.2, r: 1.85 },
    morros: [[-2.5, -2.3, 1.05, 4.6], [3.0, -2.8, 0.4, 2.6]],
    verde: ['#4c8c38', '#78b352', '#3c7430'], borda: '#8ea556', grama: ['#2a5f27', '#4c9040', '#a6d670'],
    florzinhas: ['#ffffff', '#fff3a8', '#f4c6e4', '#cdbaf5', '#ffffff'], nativas: ['margarida', 'tulipa', 'cerejeira', 'morango', 'camomila'],
  },
  cerrado: {
    id: 'cerrado', nome: 'Ilha do Cerrado', bioma: 'Cerrado', texto: 'Capim dourado e árvores de casca grossa. Ipês e girassóis se sentem em casa.',
    pos: [19, -2, -9], escala: 0.95, fase: 1.4, lago: { x: -2.2, z: 2.6, r: 1.15 },
    morros: [[1.8, -1.5, 0.7, 6], [-2.6, -2.4, 0.35, 3]],
    verde: ['#8a9a3a', '#b5ae55', '#6f7a30'], borda: '#c2a85e', grama: ['#5f6a24', '#a19a3e', '#e6d47a'],
    florzinhas: ['#f6d24a', '#ffffff', '#f2a04a'], nativas: ['ipe', 'girassol', 'cacto', 'suculenta', 'salvia', 'equinacea', 'rudbequia'],
    ponte: { custo: 120, floridas: 8 },
  },
  cogumelos: {
    id: 'cogumelos', nome: 'Bosque dos Cogumelos', bioma: 'Cogumelos', texto: 'Úmido e sombreado. À noite, tudo que brilha brilha mais.',
    pos: [-17, -4, -11], escala: 0.9, fase: 2.6, lago: { x: 1.6, z: -2.6, r: 1.3 },
    morros: [[-2, 1.5, 0.9, 3.5], [2.4, 2.2, 0.6, 2.4], [-3, -2.5, 0.5, 2]],
    verde: ['#3d6a4c', '#5a8a62', '#2c5040'], borda: '#6a8a6a', grama: ['#1f4a35', '#3c7055', '#86b89a'],
    florzinhas: ['#bfe6ff', '#d7b8ff', '#ffffff'], nativas: ['cogumelo', 'amanita', 'samambaia', 'florlua', 'hortensia', 'azaleia'],
    ponte: { custo: 250, floridas: 15 },
  },
  lagos: {
    id: 'lagos', nome: 'Ilha dos Lagos', bioma: 'Lagos', texto: 'Mais água que terra. Lótus e vitórias-régias crescem depressa.',
    pos: [4, -6, 20], escala: 1.05, fase: 4.1, lago: { x: 0.6, z: 0.4, r: 3.0 },
    morros: [[-3.6, -2.8, 0.5, 2.5], [3.8, -3.2, 0.4, 2]],
    verde: ['#3f8f4a', '#6fbf6a', '#2f7040'], borda: '#9ab86a', grama: ['#1f5a35', '#3f9050', '#a6e08a'],
    florzinhas: ['#ffffff', '#cde6ff', '#f4c6e4'], nativas: ['vitoria', 'lotus', 'tremoco', 'lirio', 'acafrao'],
    ponte: { custo: 400, restaurada: 'cerrado' },
  },
};

export const FLORES_RESTAURAR = 20;

/** Quanto falta para a ponte. Devolve null se já pode construir. */
export function faltaPonte(b: Bioma, floridas: number, petalas: number, restauradas: string[]): string | null {
  const p = b.ponte;
  if (!p) return null;
  if (p.floridas && floridas < p.floridas) return `Faça ${p.floridas - floridas} ${p.floridas - floridas === 1 ? 'flor abrir' : 'flores abrirem'}`;
  if (p.restaurada && !restauradas.includes(p.restaurada)) return `Restaure a ${BIOMAS[p.restaurada].nome}`;
  if (petalas < p.custo) return `Junte ${p.custo} pétalas (tem ${petalas})`;
  return null;
}

/** Avanço da restauração quando uma flor abre na ilha. Nativas contam em dobro. */
export function avancaRestauro(rest: number, nativa: boolean): number {
  return Math.min(1, rest + (nativa ? 2 : 1) / FLORES_RESTAURAR);
}

/** Posição de uma ilha vista a partir de outra. */
export function relativa(de: Bioma, para: Bioma): [number, number, number] {
  return [para.pos[0] - de.pos[0], para.pos[1] - de.pos[1], para.pos[2] - de.pos[2]];
}
