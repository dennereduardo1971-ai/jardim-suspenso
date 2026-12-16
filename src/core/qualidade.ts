// Níveis de qualidade gráfica: o jogo escolhe sozinho pelo FPS, mas o jogador pode fixar um nível.

export type Nivel = 'baixa' | 'media' | 'alta';
export type Escolha = Nivel | 'auto';
export const NIVEIS: readonly Nivel[] = ['baixa', 'media', 'alta'];

export interface Perfil {
  /** Teto da densidade de pixels. */
  pixelRatio: number;
  /** Lado do mapa de sombra do sol. */
  sombra: number;
  /** Atualiza a sombra a cada N quadros. */
  sombraCada: number;
  bloom: boolean;
  /** Fração das folhas de grama desenhadas (0..1). */
  grama: number;
  /** Raio do filtro de pinceladas (0 desliga). */
  pintura: number;
  /** Nuvens pintadas no céu. */
  nuvensCeu: boolean;
}

const BASE: Record<Nivel, Perfil> = {
  baixa: { pixelRatio: 1, sombra: 1024, sombraCada: 3, bloom: false, grama: 0.35, pintura: 0, nuvensCeu: false },
  media: { pixelRatio: 1.5, sombra: 1024, sombraCada: 1, bloom: true, grama: 0.6, pintura: 1, nuvensCeu: true },
  alta: { pixelRatio: 2, sombra: 2048, sombraCada: 1, bloom: true, grama: 1, pintura: 2, nuvensCeu: true },
};

export function perfil(nivel: Nivel, dpr = 1): Perfil {
  const p = BASE[nivel];
  return { ...p, pixelRatio: Math.max(1, Math.min(dpr || 1, p.pixelRatio)) };
}

export function nivelInicial(movel: boolean): Nivel {
  return movel ? 'media' : 'alta';
}

export const CHAVE_QUALIDADE = 'jardim-suspenso.qualidade';

export function leEscolha(store: Pick<Storage, 'getItem'> = localStorage): Escolha {
  try {
    const v = store.getItem(CHAVE_QUALIDADE);
    return v === 'auto' || NIVEIS.includes(v as Nivel) ? (v as Escolha) : 'auto';
  } catch { return 'auto'; }
}

export function gravaEscolha(e: Escolha, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(CHAVE_QUALIDADE, e); } catch { /* sem armazenamento */ }
}

/**
 * Ajuste automático por FPS, medido em janelas de alguns segundos.
 * Desce um nível quando fica lento; sobe só se sobrar folga por várias janelas seguidas
 * e nunca acima de um nível que já se mostrou lento (evita ficar oscilando).
 */
export class AutoAjuste {
  nivel: Nivel;
  private teto: number;
  private t = 0;
  private n = 0;
  private folgas = 0;

  constructor(inicial: Nivel, readonly janela = 4, readonly fpsMin = 42, readonly fpsFolga = 57, readonly janelasParaSubir = 3) {
    this.nivel = inicial;
    this.teto = NIVEIS.indexOf(inicial);
  }

  /** Registra um quadro (dt em segundos). Devolve o novo nível quando muda. */
  amostra(dt: number): Nivel | null {
    this.t += dt; this.n++;
    if (this.t < this.janela) return null;
    const fps = this.n / this.t;
    this.t = 0; this.n = 0;
    const i = NIVEIS.indexOf(this.nivel);
    if (fps < this.fpsMin && i > 0) {
      this.teto = i - 1; this.folgas = 0;
      return (this.nivel = NIVEIS[i - 1]);
    }
    if (fps > this.fpsFolga && i < this.teto) {
      if (++this.folgas >= this.janelasParaSubir) { this.folgas = 0; return (this.nivel = NIVEIS[i + 1]); }
    } else this.folgas = 0;
    return null;
  }
}
