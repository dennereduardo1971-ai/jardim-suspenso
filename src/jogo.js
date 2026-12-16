// Código do jogo herdado da v1 (arquivo único). Será quebrado em módulos TypeScript aos poucos (ver docs/GDD.md §16).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './render/BloomV1.js';
import { carrega, grava, exportaTexto, importaTexto } from './core/save';
import { ITENS, RECEITAS, FERRAMENTAS, colhe, fazer, vende, soma, podeFazer, nomeReceita, valorFerramenta, proximoNivel, COLHEITA } from './economia/economia';
import { CRIATURAS, CORES_AVATAR, ACESSORIOS, liberadas as criaturasLiberadas, PEIXES, PETALAS_PEIXE, sorteiaPeixe, esperaMordida, JANELA_FISGADA } from './jogador/personagem';
import { BIOMAS, faltaPonte, avancaRestauro, relativa } from './mundo/arquipelago';
import { MUTACAO, genomaSelvagem, fenotipo, cruza, chaveFenotipo, descreve } from './plantas/genetica';
import { estacaoDe, fatorEstacao, sorteiaClima, evaporacao, passoSaude, cresceAusente, NOME_ESTACAO } from './mundo/estacoes';
import { shaderPintura } from './render/pintura';
import { AutoAjuste, perfil, nivelInicial, leEscolha, gravaEscolha } from './core/qualidade';

/* =========================================================
   Utilidades
   ========================================================= */
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const suave = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const escolhe = a => a[(Math.random() * a.length) | 0];
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeBack = t => { t = clamp(t, 0, 1); const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function aleat(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function ruido(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
function angDif(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

// Cores: tudo em espaço linear (a imagem final é convertida no último passe)
const _cores = new Map();
function lin(hex) {
  let c = _cores.get(hex);
  if (!c) { c = new THREE.Color(hex).convertSRGBToLinear(); _cores.set(hex, c); }
  return c;
}
const C = new THREE.Color();
function grad(a, b, t) { return C.copy(lin(a)).lerp(lin(b), clamp(t, 0, 1)); }
function jit(hex, amt, seed) { return C.copy(lin(hex)).multiplyScalar(1 + (hash2(seed | 0, 17) - 0.5) * amt); }
function tomHex(hex, dl, ds = 0) {
  const c = new THREE.Color(hex); c.offsetHSL(0, ds, dl);
  return '#' + c.getHexString();
}

/* =========================================================
   Dados do jardim
   ========================================================= */
const ESPECIES = [
  { id: 'margarida', nome: 'Margarida', min: 2, ico: 'raios', centro: '#f2b92a', prefere: 'primavera', porte: 'p', desb: 0, nota: 0, cor: '#f7f4e6', melifera: true,
    texto: 'Abre de manhã e fecha à noite. O nome vem do grego margarites, que quer dizer pérola.' },
  { id: 'tulipa', nome: 'Tulipa', min: 3, ico: 'taca', prefere: 'primavera', porte: 'p', desb: 0, nota: 2, cor: '#e0404c', tubular: true,
    texto: 'Cada tulipa nasce de um bulbo. Mesmo cortada, continua crescendo um pouquinho no vaso.' },
  { id: 'dente', nome: 'Dente-de-leão', min: 2.5, prefere: 'primavera', porte: 'p', desb: 0, nota: 4, cor: '#f4f4ee',
    texto: 'Quando virar uma bolinha branca, toque nela: o vento leva as sementes e nascem mudas novas.' },
  { id: 'lavanda', nome: 'Lavanda', min: 4, ico: 'espiga', prefere: 'verao', porte: 'm', desb: 1, nota: 5, cor: '#8c6cc8', melifera: true, tubular: true,
    texto: 'Perfume calmante que as abelhas adoram. Floresce em espigas roxas.' },
  { id: 'cogumelo', nome: 'Cogumelo-luminoso', min: 3, prefere: 'outono', porte: 'p', desb: 2, nota: 7, cor: '#56e6d4', semFlor: true,
    texto: 'Brilha no escuro como os fungos bioluminescentes da Mata Atlântica. Fica lindo à noite.' },
  { id: 'samambaia', nome: 'Samambaia', min: 4, porte: 'm', desb: 3, nota: 3, cor: '#4f9a45', semFlor: true,
    texto: 'Planta antiga, do tempo dos dinossauros. As folhas novas nascem enroladinhas.' },
  { id: 'hortensia', nome: 'Hortênsia', min: 5, ico: 'arbusto', prefere: 'verao', porte: 'm', desb: 5, nota: 6, cor: '#86a6e6', melifera: true, tubular: true,
    texto: 'A cor muda com o solo: azul em terra ácida e rosa em terra alcalina.' },
  { id: 'girassol', nome: 'Girassol', min: 5, ico: 'raios', centro: '#5a3a18', prefere: 'verao', sensivel: true, porte: 'm', desb: 7, nota: 1, cor: '#f5c21c', melifera: true,
    texto: 'Acompanha o sol durante o dia. Aqui ele vira devagar para onde o sol está.' },
  { id: 'vitoria', nome: 'Vitória-régia', min: 6, ico: 'lotus', prefere: 'verao', sensivel: true, porte: 'm', desb: 9, nota: 8, cor: '#f1a8c4', agua: true,
    texto: 'Planta da Amazônia. Só nasce na água: plante no meio do lago.' },
  { id: 'cerejeira', nome: 'Cerejeira', min: 10, ico: 'arvore', prefere: 'primavera', porte: 'a', desb: 12, nota: 9, cor: '#f5b3c9', arvore: true,
    texto: 'No Japão a florada vira festa, o hanami: as pessoas param só para olhar as flores.' },
  { id: 'ipe', nome: 'Ipê-amarelo', min: 12, ico: 'arvore', prefere: 'inverno', porte: 'a', desb: 16, nota: 10, cor: '#f4c20f', arvore: true,
    texto: 'Árvore símbolo do Brasil. No fim do inverno perde as folhas e se cobre inteira de flores amarelas.' },
  { id: 'camomila', nome: 'Camomila', min: 2.5, porte: 'p', desb: 2, nota: 2, cor: '#fbfaf2', prefere: 'primavera', melifera: true, ico: 'raios', centro: '#f2c12e',
    texto: 'Usada em chá há milhares de anos. O miolo amarelo é feito de centenas de florzinhas minúsculas.' },
  { id: 'cosmos', nome: 'Cosmos', min: 3, porte: 'p', desb: 4, nota: 4, cor: '#ee8ec0', prefere: 'verao', melifera: true, ico: 'raios', centro: '#f0b52a',
    texto: 'Veio do México. O nome vem do grego kosmos, que quer dizer ordem e harmonia, por causa das pétalas bem arrumadas.' },
  { id: 'morango', nome: 'Morangueiro', min: 4, porte: 'p', desb: 6, nota: 7, cor: '#fbfaf3', prefere: 'primavera', melifera: true, ico: 'morango',
    texto: 'Os pontinhos de fora do morango é que são os frutos de verdade: cada um guarda uma semente.' },
  { id: 'zinia', nome: 'Zínia', min: 3.5, porte: 'p', desb: 8, nota: 5, cor: '#f2683a', prefere: 'verao', melifera: true, ico: 'raios', centro: '#c9a13a',
    texto: 'Nativa do México. Em 2016 uma zínia floresceu na Estação Espacial Internacional: foi uma das primeiras flores do espaço.' },
  { id: 'acafrao', nome: 'Açafrão', min: 3, porte: 'p', desb: 10, nota: 9, cor: '#9b6fd6', prefere: 'outono', ico: 'taca',
    texto: 'Floresce no outono. Os fiozinhos vermelhos do meio viram o tempero açafrão, colhido à mão: é a especiaria mais cara do mundo.' },
  { id: 'gerbera', nome: 'Gérbera', min: 4, porte: 'p', desb: 11, nota: 0, cor: '#e8344a', prefere: 'primavera', melifera: true, ico: 'raios', centro: '#4a3218',
    texto: 'Da África do Sul, parente do girassol. Cada "flor" é um buquê de centenas de florzinhas juntas.' },
  { id: 'salvia', nome: 'Sálvia-vermelha', min: 4, porte: 'm', desb: 13, nota: 6, cor: '#e02a2a', prefere: 'verao', tubular: true, ico: 'espiga',
    texto: 'Nativa do Brasil. As flores em tubo são feitas sob medida para o bico do beija-flor.' },
  { id: 'lirio', nome: 'Lírio', min: 5, porte: 'm', desb: 14, nota: 8, cor: '#f39040', prefere: 'primavera', ico: 'taca',
    texto: 'Nasce de um bulbo feito de escamas. O pólen alaranjado mancha a roupa com facilidade.' },
  { id: 'suculenta', nome: 'Echevéria', min: 5, porte: 'p', desb: 15, nota: 3, cor: '#f6a05a', prefere: 'verao', resisteSeca: true, ico: 'roseta',
    texto: 'Suculenta que guarda água nas folhas grossas. Uma folha caída pode virar uma planta nova inteira. Aguenta a seca.' },
  { id: 'tremoco', nome: 'Tremoço', min: 5, porte: 'm', desb: 18, nota: 10, cor: '#6a7fe0', prefere: 'primavera', melifera: true, ico: 'espiga',
    texto: 'Parente do feijão. Nas raízes vivem bactérias que tiram nitrogênio do ar e adubam a terra.' },
  { id: 'azaleia', nome: 'Azaleia', min: 6, porte: 'm', desb: 20, nota: 1, cor: '#f2649e', prefere: 'inverno', ico: 'arbusto',
    texto: 'Floresce no fim do inverno e cobre o arbusto inteiro de flores. Muito plantada nos jardins do sul do Brasil.' },
  { id: 'equinacea', nome: 'Equinácea', min: 5, porte: 'm', desb: 22, nota: 4, cor: '#c86aa8', prefere: 'verao', melifera: true, ico: 'raios', centro: '#c8622a',
    texto: 'O nome vem do grego echinos, ouriço, por causa do miolo espetado. As pétalas caem para baixo como uma saia.' },
  { id: 'rudbequia', nome: 'Rudbéquia', min: 5, porte: 'm', desb: 24, nota: 2, cor: '#f6c21f', prefere: 'verao', melifera: true, ico: 'raios', centro: '#3a2414',
    texto: 'As pétalas têm um alvo em ultravioleta que nós não enxergamos, mas as abelhas sim: ele mostra o caminho do néctar.' },
  { id: 'amanita', nome: 'Amanita', min: 4, porte: 'p', desb: 26, nota: 7, cor: '#d8312a', prefere: 'outono', semFlor: true, ico: 'cogumelo',
    texto: 'O cogumelo vermelho de bolinhas dos contos de fada. É bonito, mas venenoso: só para olhar.' },
  { id: 'cacto', nome: 'Cacto', min: 7, porte: 'm', desb: 28, nota: 9, cor: '#f2609a', prefere: 'verao', resisteSeca: true, ico: 'cacto',
    texto: 'Guarda água no caule e trocou as folhas por espinhos para perder menos água. A seca não o assusta.' },
  { id: 'lotus', nome: 'Lótus', min: 7, porte: 'm', desb: 30, nota: 11, cor: '#f4a0c0', prefere: 'verao', agua: true, sensivel: true, ico: 'lotus',
    texto: 'Só nasce na água. As folhas repelem água e sujeira: as gotas rolam e levam a poeira junto, o chamado efeito lótus.' },
  { id: 'jacaranda', nome: 'Jacarandá', min: 12, porte: 'a', desb: 34, nota: 12, cor: '#a58ae0', prefere: 'primavera', arvore: true, ico: 'arvore',
    texto: 'Árvore sul-americana que, na primavera, pinta ruas inteiras de lilás e forra o chão de flores.' },
  { id: 'flamboyant', nome: 'Flamboyant', min: 13, porte: 'a', desb: 38, nota: 13, cor: '#e8442a', prefere: 'verao', arvore: true, ico: 'arvore',
    texto: 'Veio de Madagascar e se espalhou pelos trópicos. No verão a copa fica vermelho-fogo.' },
  { id: 'florlua', nome: 'Flor-da-lua', min: 8, porte: 'p', desb: 45, nota: 14, cor: '#8fd8ff', prefere: 'inverno', ico: 'raios', centro: '#e8f6ff', fantastica: true,
    texto: 'Fantástica: só existe neste arquipélago. Brilha azul no escuro, como se guardasse um pedaço do luar.' },
];
const ESP = Object.fromEntries(ESPECIES.map(e => [e.id, e]));

const DECORS = [
  { id: 'pedras', nome: 'Pedras', raio: 0.42 },
  { id: 'caminho', nome: 'Pedra de caminho', raio: 0.34 },
  { id: 'lanterna', nome: 'Lanterna', raio: 0.32, texto: 'Acende sozinha quando escurece. Toque para apagar ou acender.' },
  { id: 'banco', nome: 'Banco', raio: 0.55 },
  { id: 'sino', nome: 'Sino dos ventos', raio: 0.32, texto: 'Toca com o vento. Toque nele também.' },
  { id: 'casinha', nome: 'Casinha de pássaro', raio: 0.3, texto: 'Atrai o sabiá-laranjeira.' },
  { id: 'toco', nome: 'Toco com musgo', raio: 0.42 },
  { id: 'comedouro', nome: 'Comedouro', raio: 0.3, item: true, texto: 'Atrai o sabiá e outros passarinhos.' },
  { id: 'bebedouro', nome: 'Bebedouro de néctar', raio: 0.3, item: true, texto: 'O beija-flor aparece mais.' },
  { id: 'aspersor', nome: 'Regador automático', raio: 0.3, custo: 2, desb: 4, texto: 'Rega sozinho as plantas em volta, até quando você está fora. Custa 2 adubos.' },
];
const DEC = Object.fromEntries(DECORS.map(d => [d.id, d]));

const VISITANTES = [
  { id: 'koi', nome: 'Carpa koi', texto: 'Mora no lago. Toque na água e ela vem ver o que caiu.', dica: 'Sempre no lago.' },
  { id: 'azul', nome: 'Borboleta-azul', texto: 'A morpho azul brilha porque as escamas das asas refletem a luz, e não por causa de pigmento.', dica: 'Aparece de dia quando há flores abertas.' },
  { id: 'monarca', nome: 'Borboleta-monarca', texto: 'Laranja com veias pretas. Algumas voam milhares de quilômetros na migração.', dica: 'Aparece de dia quando há flores abertas.' },
  { id: 'limao', nome: 'Borboleta-limão', texto: 'Amarelinha e muito comum nos jardins brasileiros.', dica: 'Aparece de dia quando há flores abertas.' },
  { id: 'abelha', nome: 'Abelha', texto: 'Visita flor por flor levando pólen. Adora lavanda, girassol e margarida.', dica: 'Plante várias flores com néctar, como margarida e lavanda.' },
  { id: 'beijaflor', nome: 'Beija-flor', texto: 'Bate as asas até 80 vezes por segundo e consegue voar parado e até de ré.', dica: 'Gosta de flores em forma de tubo: tulipa, lavanda e hortênsia.' },
  { id: 'joaninha', nome: 'Joaninha', texto: 'Anda devagar entre as plantas. Dizem que dá sorte quando pousa na gente.', dica: 'Aparece de dia quando o jardim tem plantas.' },
  { id: 'sabia', nome: 'Sabiá-laranjeira', texto: 'Ave símbolo do Brasil, famosa pelo canto bonito no começo da manhã.', dica: 'Precisa de uma árvore crescida ou de uma casinha de pássaro.' },
  { id: 'libelula', nome: 'Libélula', texto: 'Voa sobre o lago em disparadas rápidas e para no ar de repente.', dica: 'Aparece sobre o lago de dia, sem chuva.' },
  { id: 'sapo', nome: 'Sapinho', texto: 'Canta na beira do lago à noite e nos dias de chuva.', dica: 'Aparece à noite ou quando chove.' },
  { id: 'vagalume', nome: 'Vaga-lume', texto: 'A luz dele é fria: quase toda a energia vira luz, sem esquentar.', dica: 'Aparece à noite quando não está chovendo.' },
];
const VIS = Object.fromEntries(VISITANTES.map(v => [v.id, v]));

const RARIDADE = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', lendaria: 'Lendária' };
const PESO_RAR = { comum: 55, incomum: 30, rara: 12, lendaria: 3 };
const NOTA_CHAKRA = { 'Raiz': 0, 'Sacro': 2, 'Plexo solar': 4, 'Cardíaco': 5, 'Laríngeo': 7, 'Terceiro olho': 9, 'Coroa': 11 };
const CRISTAIS = [
  { id: 'quartzo', nome: 'Quartzo transparente', rar: 'comum', forma: 'ponta', cor: '#eef6ff', cor2: '#c4d6e6', brilho: '#cfe6ff', opac: 0.7, rough: 0.04,
    palavra: 'Clareza', chakra: 'Coroa', elemento: 'Todos',
    sig: 'Chamado de mestre curador. A tradição diz que ele amplifica as intenções e a energia das outras pedras, e ajuda a clarear os pensamentos.',
    uso: 'Segure por alguns minutos enquanto pensa no que quer entender melhor.' },
  { id: 'rosa', nome: 'Quartzo rosa', rar: 'comum', forma: 'bruta', cor: '#f6b7c8', cor2: '#e992ad', brilho: '#ffb3c9', opac: 0.86, rough: 0.2,
    palavra: 'Amor', chakra: 'Cardíaco', elemento: 'Água',
    sig: 'A pedra do amor incondicional, inclusive do amor-próprio. Dizem que acalma o coração, suaviza mágoas e convida à gentileza.',
    uso: 'Deixe perto da cama ou carregue no bolso, do lado do coração.' },
  { id: 'ametista', nome: 'Ametista', rar: 'comum', forma: 'drusa', cor: '#a878e0', cor2: '#6a3fae', brilho: '#b98bff', opac: 0.88, rough: 0.08,
    palavra: 'Calma', chakra: 'Coroa', elemento: 'Ar',
    sig: 'Associada à serenidade e à proteção espiritual. O nome vem do grego amethystos, "não embriagado": os gregos acreditavam que ela mantinha a mente sóbria.',
    uso: 'Deixe na cabeceira para um sono tranquilo, ou segure durante a meditação.' },
  { id: 'turmalina', nome: 'Turmalina negra', rar: 'comum', forma: 'prisma', cor: '#2a2a33', cor2: '#101014', brilho: '#3a3a52', opac: 1, rough: 0.28, metal: 0.35,
    palavra: 'Proteção', chakra: 'Raiz', elemento: 'Terra',
    sig: 'Uma das pedras de proteção mais usadas. Acredita-se que ela absorve energias pesadas e ajuda a manter os pés no chão.',
    uso: 'Coloque perto da porta de entrada ou do computador.' },
  { id: 'citrino', nome: 'Citrino', rar: 'incomum', forma: 'ponta', cor: '#f7b73a', cor2: '#d9801a', brilho: '#ffb640', opac: 0.84, rough: 0.05,
    palavra: 'Alegria', chakra: 'Plexo solar', elemento: 'Fogo',
    sig: 'Conhecido como pedra do comerciante. Carrega a energia do sol: prosperidade, otimismo e ânimo. Dizem que não acumula energia negativa.',
    uso: 'Guarde na carteira, no caixa ou num canto bem iluminado da casa.' },
  { id: 'aguamarinha', nome: 'Água-marinha', rar: 'incomum', forma: 'prisma', cor: '#8fdbe8', cor2: '#5bb4c8', brilho: '#8fe8ff', opac: 0.76, rough: 0.05,
    palavra: 'Serenidade', chakra: 'Laríngeo', elemento: 'Água',
    sig: 'A pedra dos marinheiros, que a levavam para ter mares calmos. Ligada à coragem de falar o que se sente, com tranquilidade.',
    uso: 'Segure antes de uma conversa difícil ou deixe perto da água.' },
  { id: 'selenita', nome: 'Selenita', rar: 'incomum', forma: 'torre', cor: '#f6f3ea', cor2: '#ddd6c6', brilho: '#fff6e0', opac: 0.94, rough: 0.4,
    palavra: 'Paz', chakra: 'Coroa', elemento: 'Ar',
    sig: 'O nome vem de Selene, a deusa da lua. A tradição diz que ela limpa o ambiente e as outras pedras e traz uma paz profunda.',
    uso: 'Deixe as outras pedras descansando sobre ela. Não molhe: é macia e se dissolve.' },
  { id: 'olhodetigre', nome: 'Olho de tigre', rar: 'incomum', forma: 'rolada', cor: '#b27a2e', cor2: '#5e3a14', brilho: '#d49a3a', opac: 1, rough: 0.18, metal: 0.25, tex: 'faixas',
    palavra: 'Coragem', chakra: 'Plexo solar', elemento: 'Fogo e terra',
    sig: 'Une a energia do sol e da terra. Usada para coragem, foco e confiança nas próprias decisões. Soldados romanos a levavam para a batalha.',
    uso: 'Carregue no bolso em dias de decisão.' },
  { id: 'jade', nome: 'Jade', rar: 'incomum', forma: 'rolada', cor: '#5aa877', cor2: '#2f7a4c', brilho: '#6fd09a', opac: 0.96, rough: 0.22, tex: 'mancha',
    palavra: 'Harmonia', chakra: 'Cardíaco', elemento: 'Terra',
    sig: 'Venerada há milênios na China como pedra da sorte, da longevidade e da harmonia. Dizem que traz equilíbrio para as relações.',
    uso: 'Segure quando precisar de paciência.' },
  { id: 'pirita', nome: 'Pirita', rar: 'incomum', forma: 'cubos', cor: '#d3b25a', cor2: '#8f7430', brilho: '#e0c060', opac: 1, rough: 0.28, metal: 0.95,
    palavra: 'Abundância', chakra: 'Plexo solar', elemento: 'Fogo',
    sig: 'O "ouro dos tolos". Seus cubos quase perfeitos se formam sozinhos na natureza. Símbolo de abundância, força de vontade e proteção contra o desânimo.',
    uso: 'Deixe na mesa de trabalho.' },
  { id: 'pedradalua', nome: 'Pedra-da-lua', rar: 'rara', forma: 'rolada', cor: '#e6ebf3', cor2: '#c6cfdc', brilho: '#bcd4ff', opac: 0.92, rough: 0.1, iris: [0.55, 0.75, 1.0], irisArco: 0, irisForca: 1.4,
    palavra: 'Intuição', chakra: 'Sacro', elemento: 'Água',
    sig: 'Pedra dos ciclos e dos recomeços. Associada à lua, à intuição e ao equilíbrio das emoções. Tem um brilho azulado que parece flutuar dentro dela.',
    uso: 'Deixe na janela numa noite de lua cheia.' },
  { id: 'lapis', nome: 'Lápis-lazúli', rar: 'rara', forma: 'rolada', cor: '#2c52aa', cor2: '#1a2f6e', brilho: '#3f6ae0', opac: 1, rough: 0.3, tex: 'pintas',
    palavra: 'Sabedoria', chakra: 'Terceiro olho', elemento: 'Água',
    sig: 'No Egito antigo enfeitava as joias dos faraós e era moída para virar tinta azul. Associada à verdade, à sabedoria e ao autoconhecimento.',
    uso: 'Segure enquanto escreve ou estuda.' },
  { id: 'fluorita', nome: 'Fluorita', rar: 'rara', forma: 'octaedro', cor: '#8fd6b2', cor2: '#9b7ad8', brilho: '#a8f0d0', opac: 0.8, rough: 0.06,
    palavra: 'Foco', chakra: 'Terceiro olho', elemento: 'Ar',
    sig: 'Chamada de pedra do gênio. A tradição diz que ela organiza os pensamentos, ajuda nos estudos e afasta a confusão mental.',
    uso: 'Deixe perto dos livros ou da mesa de estudo.' },
  { id: 'malaquita', nome: 'Malaquita', rar: 'rara', forma: 'rolada', cor: '#1f9a62', cor2: '#0b4f33', brilho: '#2fe08f', opac: 1, rough: 0.16, tex: 'aneis',
    palavra: 'Transformação', chakra: 'Cardíaco', elemento: 'Terra',
    sig: 'Pedra da transformação, com anéis verdes que parecem ondas. Dizem que ajuda a atravessar mudanças. É delicada: não molhe e lave as mãos depois de tocar a pedra bruta.',
    uso: 'Segure em momentos de mudança.' },
  { id: 'labradorita', nome: 'Labradorita', rar: 'lendaria', forma: 'rolada', cor: '#4d5862', cor2: '#2c343c', brilho: '#4fb0ff', opac: 1, rough: 0.2, iris: [0.2, 0.7, 1.0], irisArco: 0.45, irisForca: 2.2,
    palavra: 'Magia', chakra: 'Laríngeo', elemento: 'Água',
    sig: 'Uma lenda inuíte diz que a aurora boreal ficou presa dentro dessas pedras. Pedra da magia, da transformação e da proteção da aura.',
    uso: 'Gire devagar na luz e olhe os reflexos mudando de cor.' },
  { id: 'opala', nome: 'Opala', rar: 'lendaria', forma: 'rolada', cor: '#eef2f6', cor2: '#d5dde6', brilho: '#ffffff', opac: 0.95, rough: 0.08, iris: [1, 1, 1], irisArco: 1, irisForca: 1.8,
    palavra: 'Esperança', chakra: 'Coroa', elemento: 'Água',
    sig: 'Guarda todas as cores do arco-íris. Os romanos a consideravam a mais preciosa das pedras, símbolo de esperança e pureza.',
    uso: 'Olhe para ela quando quiser lembrar das coisas boas que ainda vão chegar.' },
];
const CRI = Object.fromEntries(CRISTAIS.map(c => [c.id, c]));

/* ---------- Estado salvo ---------- */
function novoJardim() {
  const agora = Date.now();
  return {
    v: 6, avatar: { ativo: false, criatura: 'kodama', cor: 0, acess: 'nenhum', joy: false }, peixes: {}, ilhaAtual: 'jardim', ilhas: {}, pontes: [], hem: 'sul', adubo: 0, sementes: [], fenos: {}, petalas: 0, cesta: {}, receitas: {}, ferr: { regador: 1, tesoura: 1, cesto: 1 }, criado: agora, visto: agora, floridas: 0, espFlor: {}, liberadas: ['margarida', 'tulipa', 'dente'],
    cristais: {}, visitantes: { koi: true }, dicas: {}, som: true, musica: true, proxGeodo: 200,
    plantas: [
      { e: 'cerejeira', x: -2.5, z: -2.3, g: 1, a: 1, s: 1234567, f: true },
      { e: 'margarida', x: -1.7, z: 2.9, g: 1, a: 1, s: 110, f: true },
      { e: 'margarida', x: -2.25, z: 3.45, g: 1, a: 1, s: 222, f: true },
      { e: 'margarida', x: -1.3, z: 3.6, g: 0.5, a: 0.6, s: 333, f: false },
      { e: 'tulipa', x: 0.55, z: 0.95, g: 1, a: 1, s: 440, f: true },
      { e: 'tulipa', x: 1.15, z: 0.25, g: 0.45, a: 0.5, s: 552, f: false },
      { e: 'dente', x: -2.7, z: 1.5, g: 1, a: 1, s: 666, f: true },
    ],
    decor: [
      { t: 'lanterna', x: 0.75, z: 3.55, r: 0.4 },
      { t: 'pedras', x: 4.3, z: -0.2, r: 1 },
      { t: 'caminho', x: -0.05, z: 4.7, r: 0.2 },
      { t: 'caminho', x: 0.15, z: 4.0, r: 1.1 },
      { t: 'caminho', x: 0.0, z: 3.3, r: 2.3 },
      { t: 'caminho', x: 0.2, z: 2.6, r: 0.7 },
      { t: 'toco', x: -3.9, z: 0.6, r: 0.5 },
    ],
    geodos: [{ x: -0.8, z: 1.6 }],
  };
}
let dados;
dados = carrega(novoJardim);
// Ilha em que o jogador está. As outras ficam guardadas em dados.ilhas e aparecem ao longe.
dados.ilhaAtual = BIOMAS[dados.ilhaAtual] ? dados.ilhaAtual : 'jardim'; dados.ilhas = dados.ilhas || {}; dados.pontes = dados.pontes || [];
const ILHA = BIOMAS[dados.ilhaAtual];
const infoIlha = id => dados.ilhas[id] || (dados.ilhas[id] = { rest: id === 'jardim' ? 1 : 0 });
const restauradas = () => Object.keys(BIOMAS).filter(id => infoIlha(id).rest >= 1);
let importando = false; // ao importar, nada pode gravar por cima antes do reload
function salvar() {
  if (importando) return;
  dados.plantas = plantas.map(p => p.d);
  dados.decor = decors.map(d => d.d);
  dados.geodos = geodos.map(g => ({ x: g.x, z: g.z }));
  dados.visto = Date.now();
  grava(dados);
}

/* =========================================================
   Renderização e pós-processamento
   ========================================================= */
const cvs = $('cena');
// Mantém o visual da v1 (three r128): cores sem gestão automática (o passe final converte para sRGB)
// e luzes multiplicadas por PI, que era o fator implícito do modo de luz antigo.
THREE.ColorManagement.enabled = false;
const LUZ_PI = Math.PI;
const renderer = new THREE.WebGLRenderer({ canvas: cvs, antialias: false, powerPreference: 'high-performance', stencil: false });
const MOVEL = window.matchMedia('(pointer: coarse)').matches;
let pr = Math.min(window.devicePixelRatio || 1, 2);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const GL2 = true; // three.js atual só usa WebGL2
const FLOAT = GL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
const rtOpc = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: FLOAT ? THREE.HalfFloatType : THREE.UnsignedByteType };
let rtBase;
if (!MOVEL) rtBase = new THREE.WebGLRenderTarget(4, 4, { ...rtOpc, samples: 4 });
else rtBase = new THREE.WebGLRenderTarget(4, 4, rtOpc);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 1400);
scene.fog = new THREE.Fog(0xffffff, 90, 420);
const U = { tempo: { value: 0 }, escala: { value: 500 }, aurora: { value: 0 } };
// Tinta da estação (grama e terra) e geada
const U_EST = { cor: { value: new THREE.Vector3(1, 1, 1) }, geada: { value: 0 }, seco: { value: 0 } };


const GLSL_RUIDO = `
  float hsh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rdo(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), u.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), u.x), u.y); }
`;
const VERT_UV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const composer = new EffectComposer(renderer, rtBase);
const passeCena = new RenderPass(scene, camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 1.4);
const passeFinal = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTilt: { value: 0 }, uExpo: { value: 1 },
    uVig: { value: 0.34 }, uSat: { value: 1.16 }, uTempo: U.tempo, uPapel: { value: 0.035 }, uPr: { value: 1 },
  },
  vertexShader: VERT_UV,
  fragmentShader: GLSL_RUIDO + `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTilt, uExpo, uVig, uSat, uTempo, uPapel, uPr;
    varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(vec3(0.0031308), c)); }
    float h12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float faixa = smoothstep(0.17, 0.5, abs(vUv.y - 0.5));
      float r = faixa * uTilt;
      if (r > 0.35) {
        vec2 px = r / uRes; vec3 s = c; float n = 1.0;
        for (int i = 0; i < 12; i++) {
          float fi = float(i); float a = fi * 2.39996; float rr = sqrt((fi + 0.5) / 12.0);
          s += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * rr * px).rgb; n += 1.0;
        }
        c = s / n;
      }
      c = aces(c * uExpo);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVig * dot(q, q) * 1.5;
      c = srgb(clamp(c, 0.0, 1.0));
      // Textura de papel de aquarela, fixa na tela
      vec2 fp = gl_FragCoord.xy / uPr;
      float papel = rdo(fp / 4.0) * 0.45 + rdo(fp / 18.0 - 5.0) * 0.55;
      c *= 1.0 - uPapel * (papel - 0.5) * 2.0;
      c += (h12(gl_FragCoord.xy + fract(uTempo) * 61.0) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
});
passeFinal.uniforms.uTempo = U.tempo;
const passePintura = new ShaderPass(shaderPintura());
composer.addPass(passeCena);
composer.addPass(passePintura);
composer.addPass(bloom);
composer.addPass(passeFinal);

/* =========================================================
   Céu, ambiente, estrelas e mar de nuvens
   ========================================================= */
const ceuMat = new THREE.ShaderMaterial({
  uniforms: {
    uTopo: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uBaixo: { value: new THREE.Color() },
    uSolDir: { value: V(0, 1, 0) }, uSolCor: { value: new THREE.Color() }, uLuaDir: { value: V(0, -1, 0) }, uNoite: { value: 0 },
    uTempo: U.tempo, uNuvens: { value: 0.3 }, uNuvAtiva: { value: 1 }, uAurora: U.aurora,
  },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: GLSL_RUIDO + `
    uniform vec3 uTopo, uHor, uBaixo, uSolDir, uSolCor, uLuaDir; uniform float uNoite, uTempo, uNuvens, uNuvAtiva, uAurora; varying vec3 vDir;
    float fbmC(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * rdo(p); p = p * 2.07 + vec2(1.7, 9.2); a *= 0.5; } return v; }
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 c = h > 0.0 ? mix(uHor, uTopo, pow(clamp(h, 0.0, 1.0), 0.45)) : mix(uHor, uBaixo, pow(clamp(-h, 0.0, 1.0), 0.35));
      float s = max(dot(d, uSolDir), 0.0);
      c += uSolCor * (pow(s, 1400.0) * 36.0 + pow(s, 60.0) * 0.55 + pow(s, 5.0) * 0.16);
      float m = max(dot(d, uLuaDir), 0.0);
      c += vec3(0.78, 0.84, 1.0) * (smoothstep(0.99955, 0.99972, m) * 3.2 + pow(m, 40.0) * 0.1) * uNoite;
      // Aurora: cortinas que ondulam devagar (só em algumas noites limpas)
      if (uAurora > 0.01 && h > 0.0) {
        float ang = atan(d.z, d.x);
        float base = 0.04 + 0.05 * sin(ang * 3.0 + uTempo * 0.04) + 0.04 * rdo(vec2(ang * 2.0, uTempo * 0.03));
        float cortina = smoothstep(base - 0.02, base + 0.03, h) * (1.0 - smoothstep(base + 0.06, base + 0.4, h));
        float raios = 0.55 + 0.45 * rdo(vec2(ang * 38.0, uTempo * 0.12));
        vec3 corA = mix(vec3(0.15, 1.0, 0.55), vec3(0.65, 0.3, 1.0), smoothstep(base, base + 0.3, h));
        c += corA * cortina * raios * uAurora * 0.8;
      }
      // Nuvens pintadas no domo
      if (uNuvAtiva > 0.5 && h > 0.0) {
        vec2 q = d.xz / (h + 0.14) * 1.6 + vec2(uTempo * 0.006, uTempo * 0.002);
        float n = fbmC(q) * 0.8 + fbmC(q * 2.3 + 4.0) * 0.28;
        float limiar = 0.62 - uNuvens * 0.3;
        float dens = smoothstep(limiar, limiar + 0.14, n) * smoothstep(0.0, 0.05, h);
        float luzN = smoothstep(limiar, limiar + 0.35, n);
        vec3 claro = mix(uHor, vec3(1.0), 0.55) + uSolCor * 0.08;
        vec3 escuro = mix(uTopo, uHor, 0.6) * 0.82;
        vec3 nuv = mix(claro, escuro, luzN * 0.55) * (1.0 - uNoite * 0.55);
        c = mix(c, nuv, dens * 0.85);
      }
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>

    }`,
  side: THREE.BackSide, depthWrite: false, fog: false,
});
const ceu = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 16), ceuMat);
ceu.renderOrder = -10; ceu.frustumCulled = false;
scene.add(ceu);

const envCena = new THREE.Scene();
envCena.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), ceuMat));
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
function atualizaEnv() {
  const novo = pmrem.fromScene(envCena, 0.04, 0.1, 100);
  if (envRT) envRT.dispose();
  envRT = novo;
  scene.environment = envRT.texture;
}

const estrelas = (() => {
  const n = 1100, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, y = 0.04 + Math.pow(Math.random(), 0.8) * 0.96, r = Math.sqrt(1 - y * y);
    p[i * 3] = Math.cos(a) * r * 560; p[i * 3 + 1] = y * 560; p[i * 3 + 2] = Math.sin(a) * r * 560;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, color: new THREE.Color(2.2, 2.2, 2.4), transparent: true, opacity: 0, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, m); pts.renderOrder = -9; pts.frustumCulled = false; scene.add(pts);
  return pts;
})();

const marMat = new THREE.ShaderMaterial({
  uniforms: { uTempo: U.tempo, uLuz: { value: new THREE.Color() }, uSombra: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCam: { value: V() }, uAurora: U.aurora },
  vertexShader: 'varying vec3 vM; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vM = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: GLSL_RUIDO + `
    uniform float uTempo, uAurora; uniform vec3 uLuz, uSombra, uHor, uCam; varying vec3 vM;
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * rdo(p); p = p * 2.03 + vec2(3.1, 1.7); a *= 0.5; } return v; }
    void main(){
      vec2 p = vM.xz * 0.018 + vec2(uTempo * 0.006, uTempo * 0.0025);
      float n = fbm(p) * 0.75 + fbm(p * 2.6 + 7.0) * 0.35;
      float nuvem = smoothstep(0.34, 0.78, n);
      vec3 c = mix(uSombra, uLuz, nuvem);
      c = mix(c, uLuz * 1.08, smoothstep(0.7, 0.95, n) * 0.5);
      // Reflexo da aurora no topo das nuvens
      if (uAurora > 0.01) {
        float fx = rdo(vM.xz * 0.006 + vec2(uTempo * 0.012, -uTempo * 0.005));
        float faixa = smoothstep(0.35, 0.75, rdo(vec2(vM.x * 0.004 + uTempo * 0.008, vM.z * 0.012)));
        c += mix(vec3(0.12, 0.9, 0.5), vec3(0.55, 0.28, 1.0), fx) * faixa * smoothstep(0.3, 0.85, n) * uAurora * 0.26;
      }
      float d = length(vM.xz - uCam.xz);
      c = mix(c, uHor, smoothstep(90.0, 520.0, d));
      gl_FragColor = vec4(c, 1.0);
    }`,
  fog: false,
});
const mar = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), marMat);
mar.rotation.x = -Math.PI / 2; mar.position.y = -36; mar.renderOrder = -8;
scene.add(mar);

/* =========================================================
   Luzes
   ========================================================= */
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.35);
scene.add(hemi);
const sol = new THREE.DirectionalLight(0xffffff, 2);
sol.castShadow = true;
sol.shadow.mapSize.set(MOVEL ? 1024 : 2048, MOVEL ? 1024 : 2048);
Object.assign(sol.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 5, far: 80 });
sol.shadow.bias = -0.0006;
sol.shadow.normalBias = 0.035;
scene.add(sol, sol.target);
// Poucas luzes de verdade (cada uma pesa em todos os pixels); vão para as lanternas mais perto da câmera.
// Toda lanterna acesa também ganha uma poça de luz no chão, que é leve e não tem limite.
// decay 0 + alcance menor imita a queda linear das luzes antigas (r128)
const luzesLanterna = Array.from({ length: MOVEL ? 3 : 4 }, () => { const l = new THREE.PointLight(0xffb45a, 0, 4.2, 0); scene.add(l); return l; });

/* =========================================================
   Kit de modelagem (junta várias peças numa geometria só)
   ========================================================= */
class Kit {
  constructor(uv) { this.p = []; this.n = []; this.c = []; this.u = uv ? [] : null; }
  add(geo, cor, m, plano) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (plano || !g.attributes.normal) { g.deleteAttribute('normal'); g.computeVertexNormals(); }
    const fn = typeof cor === 'function';
    const loc = fn ? g.attributes.position.array.slice() : null;
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const fixa = fn ? null : (cor.isColor ? cor.clone() : lin(cor));
    for (let i = 0; i < P.length; i += 3) {
      this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]);
      const c = fixa || cor(loc[i], loc[i + 1], loc[i + 2], P[i], P[i + 1], P[i + 2], i / 3);
      this.c.push(c.r, c.g, c.b);
    }
    if (this.u) { const A = g.attributes.uv ? g.attributes.uv.array : null; for (let i = 0; i < P.length / 3; i++) this.u.push(A ? A[i * 2] : 0, A ? A[i * 2 + 1] : 0); }
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}
const _o = new THREE.Object3D(); _o.rotation.order = 'YXZ';
function M(px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _o.position.set(px, py, pz); _o.rotation.set(rx, ry, rz); _o.scale.set(sx, sy, sz); _o.updateMatrix();
  return _o.matrix.clone();
}
const _q = new THREE.Quaternion(), _a = V(), _b = V(), _c = V(), UP = V(0, 1, 0);
function MY(pos, dir, sx = 1, sy = 1, sz = 1) {
  _q.setFromUnitVectors(UP, _a.copy(dir).normalize());
  return new THREE.Matrix4().compose(pos, _q, _b.set(sx, sy, sz));
}
function MB(pos, zDir, yDir, sx, sy, sz) {
  const z = _a.copy(zDir).normalize(); const x = _b.crossVectors(yDir, z).normalize(); const y = _c.crossVectors(z, x);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V(sx, sy, sz)); m.setPosition(pos);
  return m;
}
function tronco(k, A, B, rA, rB, cor, lados = 6, plano = false) {
  const d = V().subVectors(B, A), len = d.length();
  const g = new THREE.CylinderGeometry(rB, rA, len, lados, 1, false);
  k.add(g, cor, MY(V().addVectors(A, B).multiplyScalar(0.5), d), plano);
  g.dispose();
}
// Deforma vértices de forma consistente (mesma posição = mesmo deslocamento)
function deforma(geo, amt, semente = 1) {
  const P = geo.attributes.position.array;
  for (let i = 0; i < P.length; i += 3) {
    const kx = Math.round(P[i] * 200), ky = Math.round(P[i + 1] * 200), kz = Math.round(P[i + 2] * 200);
    const h = hash2(kx * 31 + kz + semente, ky * 17 - kz);
    P[i] += (hash2(kx + semente, ky) - 0.5) * amt; P[i + 1] += (h - 0.5) * amt; P[i + 2] += (hash2(kz, kx - semente) - 0.5) * amt;
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

const GEO = {
  petala: new THREE.SphereGeometry(1, 8, 5).translate(0, 0, 1),
  esfera: new THREE.SphereGeometry(1, 14, 9),
  esferaP: new THREE.SphereGeometry(1, 7, 5),
  icosa0: new THREE.IcosahedronGeometry(1, 0),
  icosa1: new THREE.IcosahedronGeometry(1, 1),
  icosa2: new THREE.IcosahedronGeometry(1, 2),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  dodeca1: new THREE.DodecahedronGeometry(1, 1),
  caixa: new THREE.BoxGeometry(1, 1, 1),
  octa: new THREE.OctahedronGeometry(1, 0),
  hit: new THREE.SphereGeometry(1, 8, 6),
};

const MAT = {
  veg: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.9 }),
  solido: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, envMapIntensity: 0.85 }),
  terreno: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.85 }),
  metal: new THREE.MeshStandardMaterial({ color: lin('#dfe3e8'), metalness: 0.9, roughness: 0.2 }),
  monte: new THREE.MeshStandardMaterial({ color: lin('#5a3e2c'), roughness: 1 }),
  hit: new THREE.MeshBasicMaterial({ visible: false }),
};

/* =========================================================
   A ilha
   ========================================================= */
function raioDe(b, th) { return b.escala * (6.9 + 0.55 * Math.sin(3 * th + 0.8 + b.fase) + 0.3 * Math.sin(5 * th + 2.1 + b.fase * 1.7) + 0.18 * Math.sin(9 * th + 0.3 + b.fase * 2.3)); }
function raioIlha(th) { return raioDe(ILHA, th); }
const LAGO = ILHA.lago;
const NIVEL = -0.12;
const dirC = new THREE.Vector2(LAGO.x, LAGO.z).normalize();
const RC = raioIlha(Math.atan2(LAGO.z, LAGO.x));
const S0 = { x: LAGO.x + dirC.x * LAGO.r * 0.45, z: LAGO.z + dirC.y * LAGO.r * 0.45 };
const P0 = { x: LAGO.x + dirC.x * LAGO.r * 0.75, z: LAGO.z + dirC.y * LAGO.r * 0.75 };
const PE = { x: dirC.x * (RC + 0.05), z: dirC.y * (RC + 0.05) };
let _cd = 0, _ct = 0;
function canalCalc(x, z) {
  const vx = PE.x - P0.x, vz = PE.z - P0.z, L2 = vx * vx + vz * vz;
  const t = clamp(((x - P0.x) * vx + (z - P0.z) * vz) / L2, 0, 1);
  _ct = t; _cd = Math.hypot(x - (P0.x + vx * t), z - (P0.z + vz * t));
}
function hTerreno(x, z) {
  const r = Math.hypot(x, z), R = raioIlha(Math.atan2(z, x)), e = r / R;
  let h = 0.22 * (1 - e * e) + 0.14 * ruido(x * 0.42 + 3.1, z * 0.42 - 1.7) + 0.05 * ruido(x * 1.4, z * 1.4);
  for (const [mx, mz, ma, ml] of ILHA.morros) h += ma * Math.exp(-((x - mx) ** 2 + (z - mz) ** 2) / ml);
  const dl = Math.hypot(x - LAGO.x, z - LAGO.z) / LAGO.r;
  h = lerp(h, -0.62, 1 - suave((dl - 0.2) / 1.0));
  canalCalc(x, z);
  if (_cd < 0.55) h = lerp(h, -0.32, suave(1 - _cd / 0.55));
  if (e > 0.82) h -= Math.pow((e - 0.82) / 0.18, 2) * 0.65;
  return h;
}
function dentroDaIlha(x, z, margem) { const r = Math.hypot(x, z); return r < raioIlha(Math.atan2(z, x)) - margem; }

// Terreno de cima
const NR = 38, NS = 150;
function corTerreno(c, x, y, z) {
  const n = ruido(x * 0.8 + 11, z * 0.8 - 5) * 0.5 + 0.5, n2 = ruido(x * 2.5, z * 2.5) * 0.5 + 0.5;
  c.copy(lin(ILHA.verde[0])).lerp(lin(ILHA.verde[1]), n).lerp(lin(ILHA.verde[2]), n2 * 0.35);
  const e = Math.hypot(x, z) / raioIlha(Math.atan2(z, x));
  if (e > 0.8) c.lerp(lin(ILHA.borda), suave((e - 0.8) / 0.2) * 0.35);
  const dl = Math.hypot(x - LAGO.x, z - LAGO.z) / LAGO.r;
  canalCalc(x, z);
  const perto = Math.max(1 - suave((dl - 0.9) / 0.4), 1 - suave((_cd - 0.5) / 0.3));
  if (perto > 0) {
    const areia = (1 - suave((y - NIVEL - 0.03) / 0.16)) * perto;
    c.lerp(lin('#b8a57a'), areia * 0.85);
    if (y < NIVEL - 0.02) c.lerp(lin('#51604a'), suave((NIVEL - 0.02 - y) / 0.3) * perto);
  }
}
const terreno = (() => {
  const pos = [], cor = [], idx = [], c = new THREE.Color();
  const pv = (x, z) => { const y = hTerreno(x, z); pos.push(x, y, z); corTerreno(c, x, y, z); cor.push(c.r, c.g, c.b); };
  pv(0, 0);
  for (let i = 1; i <= NR; i++) {
    const f = i / NR;
    for (let j = 0; j < NS; j++) { const th = j / NS * TAU, R = raioIlha(th); pv(Math.cos(th) * R * f, Math.sin(th) * R * f); }
  }
  const id = (i, j) => i === 0 ? 0 : 1 + (i - 1) * NS + (j % NS);
  for (let j = 0; j < NS; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < NR; i++) for (let j = 0; j < NS; j++) {
    const a = id(i, j), b = id(i, j + 1), c2 = id(i + 1, j), d = id(i + 1, j + 1);
    idx.push(a, b, c2, b, d, c2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) {
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    g.setIndex(idx); g.computeVertexNormals();
  }
  MAT.terreno.onBeforeCompile = sh => {
    sh.uniforms.uEstCor = U_EST.cor; sh.uniforms.uGeada = U_EST.geada; sh.uniforms.uSeco = U_EST.seco;
    sh.fragmentShader = 'uniform vec3 uEstCor; uniform float uGeada; uniform float uSeco;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float verde = clamp((vColor.g - max(vColor.r, vColor.b)) * 6.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.5, 1.12, 0.65), uSeco * verde);
        diffuseColor.rgb *= mix(vec3(1.0), uEstCor, verde); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.98), uGeada * 0.55 * verde); }`);
  };
  const m = new THREE.Mesh(g, MAT.terreno);
  m.receiveShadow = true; m.castShadow = true;
  m.userData.tipo = 'chao';
  scene.add(m);
  return m;
})();

// Rocha de baixo, em camadas
const ESTRATOS = ['#9c7f62', '#85684e', '#b19878', '#77604a', '#a68a6a', '#6b5544'];
function profRocha(th) { return 8.2 + 1.4 * ruido(Math.cos(th) * 1.3 + 4, Math.sin(th) * 1.3 - 2) + 0.6 * Math.sin(th * 2 + 1); }
function pontoRocha(th, t, out) {
  const R = raioIlha(th);
  const yTopo = hTerreno(Math.cos(th) * R, Math.sin(th) * R);
  const k = Math.pow(1 - t, 0.72);
  const deg = 1 + suave(t / 0.06) * (0.075 * ruido(th * 2.3 + 7, t * 5.2) + 0.035 * (Math.sin(t * 34 + th * 3) > 0.55 ? 1 : 0));
  const r = R * k * deg;
  const y = yTopo - 0.28 * Math.min(1, t / 0.03) - profRocha(th) * Math.pow(t, 1.05);
  const off = t * t * 0.9;
  return out.set(Math.cos(th) * r + off * 0.6, y, Math.sin(th) * r - off * 0.4);
}
function corRocha(c, y, th, t) {
  if (t < 0.03) return c.copy(lin('#4f3a2a'));
  let k = Math.floor(y * 1.6 + ruido(th * 3, y * 0.4) * 1.1); k = ((k % 6) + 6) % 6;
  c.copy(lin(ESTRATOS[k]));
  if (t < 0.4 && ruido(th * 5 + 2, y * 1.2) > 0.32) c.lerp(lin('#5d7c3b'), 0.75);
  c.multiplyScalar(0.9 + hash2((th * 100) | 0, (y * 50) | 0) * 0.2);
  return c;
}
const rocha = (() => {
  const NK = 18, aneis = [];
  for (let k = 0; k <= NK; k++) {
    const t = Math.pow(k / NK, 1.25), anel = [];
    for (let j = 0; j < NS; j++) anel.push(pontoRocha(j / NS * TAU, t, V()));
    aneis.push({ t, anel });
  }
  const pos = [], cor = [], c = new THREE.Color();
  const tri = (a, b, d, t, th) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    corRocha(c, (a.y + b.y + d.y) / 3, th, t);
    for (let i = 0; i < 3; i++) cor.push(c.r, c.g, c.b);
  };
  for (let k = 0; k < NK; k++) for (let j = 0; j < NS; j++) {
    const A = aneis[k].anel, B = aneis[k + 1].anel, j2 = (j + 1) % NS;
    const th = (j + 0.5) / NS * TAU, tm = (aneis[k].t + aneis[k + 1].t) / 2;
    tri(A[j], B[j], A[j2], tm, th); tri(A[j2], B[j], B[j2], tm, th);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.computeVertexNormals();
  const n0 = V(g.attributes.normal.getX(3 * NS * 2), g.attributes.normal.getY(3 * NS * 2), g.attributes.normal.getZ(3 * NS * 2));
  const a0 = aneis[1].anel[0];
  if (n0.x * a0.x + n0.z * a0.z < 0) {
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
  }
  const m = new THREE.Mesh(g, MAT.solido);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  return m;
})();

// Raízes e cipós pendurados
(() => {
  const k = new Kit(), r = aleat(77);
  for (let i = 0; i < 11; i++) {
    const th = r() * TAU, t0 = 0.06 + r() * 0.3;
    const p = pontoRocha(th, t0, V()); p.multiplyScalar(0.985); p.y += 0.02;
    const out = V(Math.cos(th), 0, Math.sin(th));
    const len = 1.4 + r() * 2.6, pts = [p.clone()];
    for (let s = 1; s <= 4; s++) pts.push(p.clone().addScaledVector(out, 0.12 * s + (r() - 0.5) * 0.25).add(V((r() - 0.5) * 0.3, -len * s / 4, (r() - 0.5) * 0.3)));
    const tubo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.025 + r() * 0.03, 5);
    k.add(tubo, (lx, ly, lz, x, y) => grad('#4a3527', '#7a5a42', (p.y - y) / len), null);
    tubo.dispose();
  }
  // Cipós verdes perto da cascata
  const thC = Math.atan2(dirC.y, dirC.x);
  for (let i = 0; i < 7; i++) {
    const th = thC + (i < 4 ? -1 : 1) * (0.12 + r() * 0.35), p = pontoRocha(th, 0.02, V());
    const out = V(Math.cos(th), 0, Math.sin(th)), len = 0.9 + r() * 1.8, pts = [];
    for (let s = 0; s <= 5; s++) pts.push(p.clone().addScaledVector(out, 0.06 + Math.sin(s) * 0.05).add(V(0, -len * s / 5, 0)));
    const curva = new THREE.CatmullRomCurve3(pts);
    const tubo = new THREE.TubeGeometry(curva, 14, 0.012, 4);
    k.add(tubo, '#3f7a34'); tubo.dispose();
    for (let s = 1; s < 12; s++) {
      const q = curva.getPoint(s / 12), a = r() * TAU;
      k.add(GEO.petala, (lx, ly, lz) => grad('#3c7a32', '#78b55a', lz / 2), M(q.x, q.y, q.z, 0.4 + r() * 0.6, a, 0, 0.04, 0.01, 0.055));
    }
  }
  const m = new THREE.Mesh(k.build(), MAT.veg);
  m.castShadow = true;
  scene.add(m);
})();

/* ---------- Água: lago, riacho e cascata ---------- */
const ondas = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0));
let ondaIdx = 0;
function onda(x, z, forca = 1) { ondas[ondaIdx].set(x, z, U.tempo.value, forca); ondaIdx = (ondaIdx + 1) % ondas.length; }
const U_ESPUMA = { value: 1 }; // espuma some um pouco à noite (a lanterna perto do lago a deixava estourada)
const aguaMat = new THREE.MeshStandardMaterial({ color: lin('#2b7a86'), roughness: 0.06, metalness: 0, transparent: true, opacity: 0.8, envMapIntensity: 1.3 });
aguaMat.onBeforeCompile = sh => {
  sh.uniforms.uTempo = U.tempo;
  sh.uniforms.uRip = { value: ondas };
  sh.uniforms.uEspuma = U_ESPUMA;
  sh.uniforms.uRaso = { value: lin('#62c6bf') }; sh.uniforms.uFundo = { value: lin('#174f66') };
  sh.vertexShader = 'attribute float prof; varying float vProf; varying vec3 vMundo;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz; vProf = prof;');
  sh.fragmentShader = GLSL_RUIDO + 'uniform float uTempo; uniform vec4 uRip[6]; uniform vec3 uRaso, uFundo; uniform float uEspuma; varying vec3 vMundo; varying float vProf;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    {
      // Raso claro, fundo escuro e espuma mexendo na beira
      float k = smoothstep(0.0, 0.42, vProf);
      diffuseColor.rgb = mix(uRaso, uFundo, k);
      diffuseColor.a = mix(0.5, 0.88, k);
      float n = rdo(vMundo.xz * 7.0 + vec2(uTempo * 0.25, -uTempo * 0.18)) * 0.6 + rdo(vMundo.xz * 15.0 - uTempo * 0.3) * 0.4;
      float espuma = (1.0 - smoothstep(0.015, 0.075 + n * 0.05, vProf)) * smoothstep(0.3, 0.6, n + 0.25);
      espuma *= uEspuma;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), espuma * 0.85);
      diffuseColor.a = max(diffuseColor.a, espuma * 0.95);
    }`).replace('#include <normal_fragment_maps>', `
    #include <normal_fragment_maps>
    {
      vec2 p = vMundo.xz; float t = uTempo;
      vec2 g = vec2(
        cos(p.x * 2.7 + t * 1.1) * 0.5 + cos((p.x + p.y) * 4.1 - t * 1.6) * 0.35 + cos(p.x * 9.0 - t * 2.3) * 0.12,
        cos(p.y * 2.3 - t * 0.9) * 0.5 + cos((p.x - p.y) * 3.7 + t * 1.3) * 0.35 + cos(p.y * 8.0 + t * 2.1) * 0.12) * 0.07;
      for (int i = 0; i < 6; i++) {
        vec4 r = uRip[i]; float idade = t - r.z;
        if (idade > 0.0 && idade < 4.0) {
          vec2 dd = p - r.xy; float d = length(dd) + 0.0001; float frente = idade * 0.9;
          float env = exp(-abs(d - frente) * 5.0) * exp(-idade * 0.9) * r.w;
          g += (dd / d) * sin((d - frente) * 22.0) * env * 0.5;
        }
      }
      normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz);
    }`);
};
// Disco do lago em anéis, com a profundidade de cada ponto (para cor e espuma)
function geoLago() {
  const NA = 22, NSL = 96, R = LAGO.r * 1.12, pos = [0, 0, 0], prof = [Math.max(0, NIVEL - hTerreno(LAGO.x, LAGO.z))], idx = [];
  for (let i = 1; i <= NA; i++) for (let j = 0; j < NSL; j++) {
    const th = j / NSL * TAU, rr = R * i / NA, x = Math.cos(th) * rr, z = Math.sin(th) * rr;
    pos.push(x, 0, z); prof.push(Math.max(0, NIVEL - hTerreno(LAGO.x + x, LAGO.z + z)));
  }
  const id = (i, j) => i === 0 ? 0 : 1 + (i - 1) * NSL + (j % NSL);
  for (let j = 0; j < NSL; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < NA; i++) for (let j = 0; j < NSL; j++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('prof', new THREE.Float32BufferAttribute(prof, 1));
  g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const lago = new THREE.Mesh(geoLago(), aguaMat);
lago.position.set(LAGO.x, NIVEL, LAGO.z);
lago.receiveShadow = true; lago.userData.tipo = 'agua';
scene.add(lago);

function matFluxo(vel, fade) {
  return new THREE.ShaderMaterial({
    uniforms: { uTempo: U.tempo, uCor: { value: lin('#cfeef5').clone() }, uLuz: { value: 1 }, uVel: { value: vel }, uFade: { value: fade } },
    vertexShader: VERT_UV,
    fragmentShader: GLSL_RUIDO + `
      uniform float uTempo, uLuz, uVel, uFade; uniform vec3 uCor; varying vec2 vUv;
      void main(){
        float n1 = rdo(vec2(vUv.x * 9.0, vUv.y * 5.0 - uTempo * uVel));
        float n2 = rdo(vec2(vUv.x * 23.0 + 3.0, vUv.y * 11.0 - uTempo * uVel * 1.4));
        float s = n1 * 0.6 + n2 * 0.4;
        float borda = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float fim = mix(1.0, 1.0 - smoothstep(0.4, 1.0, vUv.y), uFade);
        float a = (0.32 + 0.68 * smoothstep(0.25, 0.8, s)) * borda * fim;
        vec3 c = mix(uCor * 0.75, vec3(1.0), smoothstep(0.45, 0.9, s)) * uLuz;
        gl_FragColor = vec4(c, a * 0.88);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}
function faixaGeo(pontos, perp) {
  const pos = [], uv = [], idx = [], n = pontos.length;
  pontos.forEach((pt, i) => {
    pos.push(pt.p.x - perp.x * pt.w, pt.p.y, pt.p.z - perp.z * pt.w, pt.p.x + perp.x * pt.w, pt.p.y, pt.p.z + perp.z * pt.w);
    const v = i / (n - 1); uv.push(0, v, 1, v);
    if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const perpC = V(-dirC.y, 0, dirC.x);
const yLip = hTerreno(PE.x, PE.z) + 0.05;
const matRiacho = matFluxo(1.3, 0), matQueda = matFluxo(2.4, 1), matQueda2 = matFluxo(3.1, 1);
(() => {
  const pts = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, x = lerp(S0.x, PE.x, t), z = lerp(S0.z, PE.z, t);
    const leito = hTerreno(x, z);
    const y = Math.min(NIVEL - 0.004, Math.max(leito + 0.05, lerp(NIVEL - 0.004, yLip, Math.pow(t, 2.2))));
    pts.push({ p: V(x, y, z), w: 0.26 });
  }
  const riacho = new THREE.Mesh(faixaGeo(pts, perpC), matRiacho); riacho.renderOrder = 2; scene.add(riacho);
  const q1 = [], q2 = [], out = V(dirC.x, 0, dirC.y);
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;
    const base = V(PE.x, yLip, PE.z).addScaledVector(out, 0.02 + 1.15 * Math.sqrt(s));
    base.y -= 13 * Math.pow(s, 1.45);
    q1.push({ p: base.clone(), w: 0.27 + 0.55 * s });
    q2.push({ p: base.clone().addScaledVector(out, 0.06), w: 0.2 + 0.45 * s });
  }
  const queda = new THREE.Mesh(faixaGeo(q1, perpC), matQueda); queda.renderOrder = 3; scene.add(queda);
  const queda2 = new THREE.Mesh(faixaGeo(q2, perpC), matQueda2); queda2.renderOrder = 4; scene.add(queda2);
})();

/* ---------- Grama com vento ---------- */
const gramaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.8 });
const U_VENTO = { value: 1 };
gramaMat.onBeforeCompile = sh => {
  sh.uniforms.uTempo = U.tempo; sh.uniforms.uVento = U_VENTO; sh.uniforms.uEstCor = U_EST.cor; sh.uniforms.uGeada = U_EST.geada; sh.uniforms.uSeco = U_EST.seco;
  sh.fragmentShader = 'uniform vec3 uEstCor; uniform float uGeada; uniform float uSeco; varying float vAltF;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.45, 1.1, 0.62), uSeco);
    diffuseColor.rgb *= uEstCor; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.98), uGeada * (0.25 + 0.5 * vAltF));`);
  sh.vertexShader = 'uniform float uTempo; uniform float uVento; varying float vAltF;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    {
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float hb = position.y; vAltF = clamp(hb, 0.0, 1.0);
      float w = sin(uTempo * 1.6 + ip.x * 0.7 + ip.z * 0.5) * 0.6 + sin(uTempo * 2.7 + ip.x * 1.9 - ip.z * 1.1) * 0.25 + sin(uTempo * 0.45 + ip.x * 0.2) * 0.45;
      transformed.x += w * uVento * hb * hb * 0.09;
      transformed.z += w * uVento * hb * hb * 0.05;
    }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
};
const grama = (() => {
  const pos = [], nor = [], col = [], idx = [];
  const cb = lin(ILHA.grama[0]), cm = lin(ILHA.grama[1]), cp = lin(ILHA.grama[2]);
  [[0, 1.0, 0], [2.1, 0.8, 0.05], [4.2, 0.65, -0.05]].forEach(([a, h, d]) => {
    const base = pos.length / 3, w = 0.032, ca = Math.cos(a), sa = Math.sin(a);
    [[-w, 0, 0], [w, 0, 0], [-w * 0.62, 0.5 * h, 0.035], [w * 0.62, 0.5 * h, 0.035], [0, h, 0.1]].forEach(([x, y, z], i) => {
      pos.push(x * ca + z * sa + ca * d, y, -x * sa + z * ca - sa * d);
      nor.push(0, 1, 0);
      const c = i < 2 ? cb : i < 4 ? cm : cp; col.push(c.r, c.g, c.b);
    });
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const N = MOVEL ? 6000 : 10000; // máximo; a qualidade escolhe quantas desenhar
  const m = new THREE.InstancedMesh(g, gramaMat, N);
  m.receiveShadow = true; m.frustumCulled = false;
  let n = 0, tent = 0;
  while (n < N && tent < N * 8) {
    tent++;
    const th = Math.random() * TAU, R = raioIlha(th), r = Math.sqrt(Math.random()) * (R - 0.22);
    const x = Math.cos(th) * r, z = Math.sin(th) * r, h = hTerreno(x, z);
    if (h < NIVEL + 0.06) continue;
    canalCalc(x, z); if (_cd < 0.62) continue;
    const alt = 0.2 + 0.2 * (ruido(x * 0.7 + 30, z * 0.7) * 0.5 + 0.5) + Math.random() * 0.08;
    _o.position.set(x, h - 0.02, z); _o.rotation.set(0, Math.random() * TAU, 0); _o.scale.set(1, alt, 1); _o.updateMatrix();
    m.setMatrixAt(n, _o.matrix);
    const v = 0.8 + Math.random() * 0.32, seco = suave((r / R - 0.8) / 0.2);
    C.setRGB(v * (1 + seco * 0.35), v, v * (1 - seco * 0.3)); m.setColorAt(n, C);
    n++;
  }
  m.count = n; m.userData.total = n;
  scene.add(m);
  return m;
})();
// Florzinhas no meio da grama
const florzinhas = (() => {
  const N = 240, m = new THREE.InstancedMesh(GEO.esferaP, new THREE.MeshStandardMaterial({ roughness: 0.6 }), N);
  m.frustumCulled = false;
  const cores = ILHA.florzinhas;
  let n = 0, tent = 0;
  while (n < N && tent < N * 10) {
    tent++;
    const th = Math.random() * TAU, R = raioIlha(th), r = Math.sqrt(Math.random()) * (R - 0.4);
    const x = Math.cos(th) * r, z = Math.sin(th) * r, h = hTerreno(x, z);
    if (h < NIVEL + 0.1) continue; canalCalc(x, z); if (_cd < 0.7) continue;
    _o.position.set(x, h + 0.16 + Math.random() * 0.14, z); _o.rotation.set(0, 0, 0); _o.scale.set(0.034, 0.02, 0.034); _o.updateMatrix();
    m.setMatrixAt(n, _o.matrix); m.setColorAt(n, lin(escolhe(cores))); n++;
  }
  m.count = n; m.userData.total = n;
  scene.add(m);
  return m;
})();

/* ---------- Nuvens em volta e ilhotas soltas ---------- */
const matNuvem = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.1, envMapIntensity: 1.1 });
const nuvens3d = [];
(() => {
  const r = aleat(9);
  for (let i = 0; i < 9; i++) {
    const k = new Kit(), nb = 5 + (r() * 4 | 0);
    for (let b = 0; b < nb; b++) {
      const x = (r() - 0.5) * 3.2, s = (0.65 + r() * 0.6) * (1 - Math.abs(x) / 3.4);
      k.add(GEO.icosa2, (lx, ly, lz, X, Y) => grad('#c3cfdf', '#ffffff', (Y + 0.25) / 1.3), M(x, r() * 0.45, (r() - 0.5) * 1.4, 0, 0, 0, s * 1.1, s * 0.85, s));
    }
    const g = k.build(), P = g.attributes.position.array;
    for (let j = 1; j < P.length; j += 3) if (P[j] < -0.1) P[j] = -0.1 + (P[j] + 0.1) * 0.25;
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, matNuvem);
    const esc = 1.3 + r() * 1.1; m.scale.setScalar(esc);
    m.userData.tipo = 'nuvem';
    const baixo = i % 3 === 0;
    nuvens3d.push({ m, raio: 13 + r() * 10, ang: r() * TAU, alt: baixo ? -7 - r() * 5 : 2 + r() * 6, vel: (0.006 + r() * 0.012) * (r() < 0.5 ? -1 : 1), fase: r() * TAU, esc });
    scene.add(m);
  }
})();
const ilhotas = [];
(() => {
  const r = aleat(31);
  [[-10.5, -1.2, -5], [10, 1.8, -6.5], [-8, -4.5, 7.5], [11.5, -3.2, 3.5], [-2, 4.5, -12]].forEach(([x, y, z], i) => {
    const s = 0.55 + r() * 0.7, k = new Kit();
    const cone = deforma(new THREE.ConeGeometry(s, s * 2, 7, 3).toNonIndexed(), s * 0.18, i + 3);
    k.add(cone, (lx, ly, lz, X, Y, Z, iv) => jit(ESTRATOS[((Math.floor(ly * 3) % 6) + 6) % 6], 0.2, iv / 3), M(0, -s, 0, Math.PI, 0, 0), true);
    k.add(new THREE.CylinderGeometry(s * 1.03, s * 0.97, s * 0.16, 7), (lx, ly) => ly > 0 ? lin('#5d9a45') : lin('#4f3a2a'), M(0, 0, 0), true);
    k.add(GEO.icosa0, '#3f7a34', M(s * 0.2, s * 0.22, -s * 0.1, 0, 0, 0, s * 0.3), true);
    if (i === 1) { tronco(k, V(-s * 0.2, 0, 0), V(-s * 0.2, s * 0.9, 0), 0.05, 0.03, '#5d3e35'); k.add(GEO.icosa1, '#f3b0c6', M(-s * 0.2, s * 1.05, 0, 0, 0, 0, s * 0.5), true); }
    const m = new THREE.Mesh(k.build(), MAT.solido);
    m.position.set(x, y, z);
    if (i !== 2 && i !== 4) {
      // Fiozinho de água caindo da beira da ilhota
      const a = r() * TAU, out = V(Math.cos(a), 0, Math.sin(a)), perp = V(-out.z, 0, out.x), pts = [], L = 4 + r() * 3;
      for (let j = 0; j <= 24; j++) {
        const t = j / 24;
        pts.push({ p: out.clone().multiplyScalar(s * 0.9 + 0.22 * Math.sqrt(t)).setY(s * 0.07 - L * Math.pow(t, 1.45)), w: 0.05 + 0.13 * t });
      }
      const q = new THREE.Mesh(faixaGeo(pts, perp), matQueda); q.renderOrder = 3; m.add(q);
    }
    ilhotas.push({ m, y, fase: r() * TAU });
    scene.add(m);
  });
})();

/* =========================================================
   Modelos das plantas
   ========================================================= */
const verde = (a, b) => (lx, ly, lz) => grad(a, b, lz / 2);
const CORES_TULIPA = [['#b81d2b', '#f0515a'], ['#d9557f', '#f7a6c2'], ['#e39a10', '#fad44c'], ['#e9e0d2', '#ffffff'], ['#5f3690', '#9c72cf']];
const CORES_HORT = [['#5f86d6', '#a9c4f5'], ['#df7fab', '#f7c1d8'], ['#9579d1', '#d3c3f2']];
const CORES_COG = [['#2fbfad', '#9ff5e8', '#2fe6d0'], ['#8f58e8', '#d7b8ff', '#a35cff']];

function mMargarida(r, v) {
  const pet = v ? '#f7c3d6' : '#fdfcf5', petB = v ? '#e48db0' : '#efe8c6';
  const alt = 0.56 + r() * 0.12, topo = V(0.02, alt, 0.01);
  const k = new Kit(), f = new Kit();
  tronco(k, V(), topo, 0.022, 0.015, '#5b973a', 5);
  for (let i = 0; i < 5; i++) k.add(GEO.petala, verde('#4a8a33', '#8cc664'), M(0, 0.02, 0, -0.3 - r() * 0.35, i / 5 * TAU + r(), 0, 0.05, 0.012, 0.1));
  const n = 15;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    f.add(GEO.petala, (lx, ly, lz) => grad(petB, pet, lz * 0.8), M(Math.sin(a) * 0.045, 0, Math.cos(a) * 0.045, -0.2 + (i % 2) * 0.1, a, 0, 0.034, 0.009, 0.076));
  }
  f.add(GEO.esfera, (lx, ly) => grad('#e0900f', '#f8d23c', ly * 0.5 + 0.5), M(0, 0.012, 0, 0, 0, 0, 0.068, 0.04, 0.068));
  return { planta: k.build(), flor: f.build(), florPos: topo, inclina: -0.2, hitR: 0.28, hitY: 0.42, corFlor: pet };
}
function mTulipa(r, v) {
  const [cb, ct] = CORES_TULIPA[v % 5];
  const alt = 0.48 + r() * 0.12, topo = V(0.01, alt, 0);
  const k = new Kit(), f = new Kit();
  tronco(k, V(), topo, 0.018, 0.013, '#5a963c', 5);
  const a0 = r() * TAU;
  k.add(GEO.petala, verde('#447f33', '#86bf5d'), M(0, 0.01, 0, -1.1 - r() * 0.2, a0, 0, 0.06, 0.012, 0.18));
  k.add(GEO.petala, verde('#447f33', '#86bf5d'), M(0, 0.01, 0, -1.2 - r() * 0.2, a0 + Math.PI + r() * 0.6, 0, 0.055, 0.012, 0.16));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, dentro = i % 2;
    f.add(GEO.petala, (lx, ly, lz) => grad(cb, ct, lz * 0.55), M(Math.sin(a) * 0.016, -0.01, Math.cos(a) * 0.016, -1.3 + (dentro ? 0.15 : 0), a, 0, dentro ? 0.05 : 0.058, 0.028, 0.082));
  }
  return { planta: k.build(), flor: f.build(), florPos: topo, inclina: 0, hitR: 0.26, hitY: 0.38, corFlor: cb };
}
function mDente(r) {
  const alt = 0.5 + r() * 0.1, topo = V(0.015, alt, 0);
  const k = new Kit(), f = new Kit();
  for (let i = 0; i < 6; i++) k.add(GEO.petala, verde('#3f7d2e', '#77b252'), M(0, 0.015, 0, -0.12 - r() * 0.15, i / 6 * TAU + r() * 0.4, 0, 0.042, 0.01, 0.12));
  tronco(k, V(), topo, 0.011, 0.008, '#6a9c45', 4);
  f.add(GEO.esferaP, '#c9b99a', M(0, 0, 0, 0, 0, 0, 0.028));
  const n = 64, haste = new THREE.CylinderGeometry(0.0024, 0.0024, 0.1, 3);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2; if (y < -0.55) continue;
    const rr = Math.sqrt(1 - y * y), th = i * 2.39996, d = V(Math.cos(th) * rr, y, Math.sin(th) * rr);
    f.add(haste, '#e9e6dc', MY(d.clone().multiplyScalar(0.075), d));
    f.add(GEO.esferaP, '#fbfbf6', M(d.x * 0.135, d.y * 0.135, d.z * 0.135, 0, 0, 0, 0.02));
  }
  haste.dispose();
  return { planta: k.build(), flor: f.build(), florPos: topo, inclina: 0, hitR: 0.26, hitY: 0.42 };
}
function mLavanda(r) {
  const k = new Kit(), f = new Kit(), P = V(0, 0.3, 0);
  for (let i = 0; i < 16; i++) k.add(GEO.petala, verde('#6f8f6a', '#a9c3a2'), M((r() - 0.5) * 0.1, 0.02, (r() - 0.5) * 0.1, -0.8 - r() * 0.5, r() * TAU, 0, 0.018, 0.008, 0.085));
  for (let i = 0; i < 10; i++) {
    const a = r() * TAU, t = 0.1 + r() * 0.4, L = 0.4 + r() * 0.2;
    const dir = V(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)), topo = dir.clone().multiplyScalar(L);
    tronco(k, V(0, 0.02, 0), topo, 0.007, 0.005, '#7a9a6a', 4);
    for (let j = 0; j < 8; j++) {
      const p = topo.clone().addScaledVector(dir, j * 0.021 - 0.02).sub(P), s = 0.026 - j * 0.0016;
      f.add(GEO.esferaP, grad('#5f40a6', '#b89ce8', j / 7), M(p.x, p.y, p.z, 0, 0, 0, s, s * 1.15, s));
    }
  }
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.36, hitY: 0.35 };
}
function mCogumelo(r, v) {
  const [cb, ct] = CORES_COG[v % 2];
  const k = new Kit(), f = new Kit(), P = V(0, 0.1, 0);
  const cap = new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), disco = new THREE.CircleGeometry(1, 12);
  const n = 3 + (r() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, rr = i === 0 ? 0 : 0.07 + r() * 0.08, h = i === 0 ? 0.26 : 0.1 + r() * 0.15;
    const base = V(Math.sin(a) * rr, 0, Math.cos(a) * rr), topo = base.clone().add(V((r() - 0.5) * 0.03, h, (r() - 0.5) * 0.03));
    tronco(k, base, topo, 0.02, 0.013, '#efe7d4', 6);
    const c = 0.045 + h * 0.22, p = topo.clone().sub(P);
    f.add(cap, (lx, ly) => grad(cb, ct, ly), M(p.x, p.y - 0.005, p.z, 0, 0, 0, c, c * 0.72, c));
    f.add(disco, lin(cb).clone().multiplyScalar(0.55), M(p.x, p.y - 0.004, p.z, Math.PI / 2, 0, 0, c * 0.96));
  }
  cap.dispose(); disco.dispose();
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, emissivo: CORES_COG[v % 2][2], hitR: 0.24, hitY: 0.16 };
}
function mSamambaia(r) {
  const k = new Kit(), f = new Kit(), P = V(0, 0.1, 0);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + r() * 0.4, L = 0.5 + r() * 0.22, up = 0.42 + r() * 0.16;
    const pt = t => V(Math.sin(a) * L * t, 0.03 + up * Math.sin(t * Math.PI * 0.95) - t * t * 0.12, Math.cos(a) * L * t);
    let ant = pt(0);
    for (let s = 1; s <= 12; s++) {
      const t = s / 12, p = pt(t), T = V().subVectors(p, ant).normalize();
      tronco(k, ant, p, 0.006, 0.005, '#4c7a33', 3);
      const S = V().crossVectors(UP, T).normalize(), tam = 0.07 * (1 - t * 0.72);
      for (const lado of [-1, 1]) {
        const dir = S.clone().multiplyScalar(lado).addScaledVector(T, 0.35).normalize();
        k.add(GEO.petala, (lx, ly, lz) => grad('#2d7430', '#72bb5b', t * 0.6 + lz * 0.2), MB(p, dir, UP, tam * 0.3, tam * 0.08, tam * 0.5));
      }
      ant = p;
    }
  }
  const toro = new THREE.TorusGeometry(0.03, 0.009, 5, 12, Math.PI * 1.5);
  for (let i = 0; i < 3; i++) f.add(toro, '#a3d56c', M((r() - 0.5) * 0.08, 0.05 + r() * 0.05, (r() - 0.5) * 0.08, 0, r() * TAU, 0));
  toro.dispose();
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.36, hitY: 0.3 };
}
function mHortensia(r, v) {
  const [ca, cb] = CORES_HORT[v % 3];
  const k = new Kit(), f = new Kit(), P = V(0, 0.42, 0);
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, rr = 0.05 + r() * 0.2;
    k.add(GEO.petala, verde('#2e6c33', '#5c9f4f'), M(Math.sin(a) * rr, 0.06 + r() * 0.3, Math.cos(a) * rr, 0.1 - r() * 0.5, a, 0, 0.085, 0.013, 0.11));
  }
  const centros = [V(0, 0.08, 0), V(0.17, -0.03, 0.08), V(-0.14, -0.04, 0.11), V(0.03, -0.05, -0.16)];
  const nb = 3 + (r() < 0.5 ? 1 : 0);
  for (let b = 0; b < nb; b++) {
    const c0 = centros[b], raio = 0.13 + r() * 0.04;
    tronco(k, V(0, 0.05, 0), c0.clone().add(P), 0.012, 0.009, '#4f7d3a', 4);
    for (let i = 0; i < 30; i++) {
      const y = 1 - (i + 0.5) / 30 * 2; if (y < -0.4) continue;
      const rr = Math.sqrt(1 - y * y), th = i * 2.39996, d = V(Math.cos(th) * rr, y, Math.sin(th) * rr);
      const p = c0.clone().addScaledVector(d, raio), z = V().crossVectors(d, V(0.3, 0.1, 1)).normalize();
      f.add(GEO.esferaP, grad(ca, cb, hash2(i, b * 7 + v)), MB(p, z, d, 0.045, 0.016, 0.045));
    }
  }
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.42, hitY: 0.4, corFlor: ca };
}
function mGirassol(r) {
  const alt = 1.45 + r() * 0.25, meio = V(0.03, alt * 0.55, 0), topo = V(0.02, alt, 0.03);
  const k = new Kit(), f = new Kit();
  tronco(k, V(), meio, 0.042, 0.034, '#4e8a32', 6);
  tronco(k, meio, topo, 0.034, 0.026, '#4e8a32', 6);
  for (let i = 0; i < 5; i++) {
    const h = alt * (0.22 + 0.14 * i), a = i * 2.4 + r() * 0.3;
    k.add(GEO.petala, verde('#3a772b', '#6caa4b'), M(Math.sin(a) * 0.03, h, Math.cos(a) * 0.03, 0.25 + r() * 0.25, a, 0, 0.13 - i * 0.012, 0.016, 0.12 - i * 0.01));
  }
  const disco = new THREE.CylinderGeometry(0.16, 0.15, 0.06, 22);
  f.add(disco, (lx, ly) => ly < 0 ? lin('#4c7a2e') : lin('#3a220e'), M(0, 0, 0, Math.PI / 2, 0, 0));
  disco.dispose();
  for (let i = 0; i < 40; i++) {
    const rr = 0.145 * Math.sqrt((i + 0.5) / 40), a = i * 2.39996;
    f.add(GEO.esferaP, i % 3 ? '#6b4420' : '#8a5a26', M(Math.cos(a) * rr, Math.sin(a) * rr, 0.031, 0, 0, 0, 0.013, 0.013, 0.006));
  }
  for (let anel = 0; anel < 2; anel++) for (let i = 0; i < 20; i++) {
    const a = (i + anel * 0.5) / 20 * TAU, d = V(Math.cos(a), Math.sin(a), anel ? 0.05 : 0.2).normalize();
    f.add(GEO.petala, (lx, ly, lz) => anel ? grad('#d98b0b', '#f2b21a', lz * 0.6) : grad('#f0a90f', '#ffd83f', lz * 0.6),
      MB(d.clone().multiplyScalar(0.14).add(V(0, 0, anel ? -0.012 : 0.004)), d, V(0, 0, 1), 0.045, 0.012, anel ? 0.078 : 0.088));
  }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, d = V(Math.cos(a), Math.sin(a), -0.5).normalize();
    f.add(GEO.petala, verde('#3a772b', '#5d9a40'), MB(d.clone().multiplyScalar(0.1).add(V(0, 0, -0.03)), d, V(0, 0, 1), 0.03, 0.01, 0.05));
  }
  return { planta: k.build(), flor: f.build(), florPos: topo, inclina: -0.35, girassol: true, hitR: 0.45, hitY: 1.0 };
}
function mVitoria(r) {
  const k = new Kit(), f = new Kit();
  const perfil = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0.56, 0.012), new THREE.Vector2(0.595, 0.06), new THREE.Vector2(0.6, 0.075)];
  const folha = new THREE.LatheGeometry(perfil, 30);
  k.add(folha, (lx, ly, lz) => {
    if (ly > 0.02) return grad('#a8453a', '#d77558', ly / 0.075);
    const rr = Math.hypot(lx, lz), ang = Math.atan2(lz, lx);
    C.copy(lin('#4d8f33')).lerp(lin('#76b353'), rr / 0.6); C.multiplyScalar(0.9 + 0.12 * Math.cos(ang * 14)); return C;
  });
  const peq = new THREE.CylinderGeometry(0.28, 0.28, 0.012, 20);
  k.add(peq, '#5a9a3c', M(0.66, -0.004, 0.32));
  k.add(peq, '#4e8e36', M(-0.52, -0.004, 0.55, 0, 0, 0, 0.8, 1, 0.8));
  folha.dispose(); peq.dispose();
  for (let c = 0; c < 3; c++) for (let i = 0; i < 9; i++) {
    const a = (i + c * 0.33) / 9 * TAU;
    f.add(GEO.petala, (lx, ly, lz) => grad('#fbf6ef', c === 0 ? '#f19abd' : '#f7c9da', lz * 0.55), M(Math.sin(a) * 0.02, 0.01 + c * 0.012, Math.cos(a) * 0.02, -0.25 - c * 0.4, a, 0, 0.035, 0.012, 0.075 - c * 0.012));
  }
  f.add(GEO.esferaP, '#f2c43a', M(0, 0.04, 0, 0, 0, 0, 0.032));
  return { planta: k.build(), flor: f.build(), florPos: V(0, 0.03, 0), inclina: 0, hitR: 0.5, hitY: 0.1 };
}
function mArvore(r, ipe, coresArv) {
  const k = new Kit(), f = new Kit();
  const alt = ipe ? 2.1 : 1.55, cT = ipe ? '#4f3b2d' : '#5e3f36', topo = V(0.06, alt, 0.03);
  tronco(k, V(), topo, ipe ? 0.12 : 0.16, ipe ? 0.07 : 0.1, cT, 7);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + r(); tronco(k, V(Math.sin(a) * 0.2, -0.02, Math.cos(a) * 0.2), V(0, 0.28, 0), 0.025, 0.07, cT, 5); }
  const nG = ipe ? 5 : 4, pontas = [];
  for (let i = 0; i < nG; i++) {
    const a = i / nG * TAU + r() * 0.6, ang = ipe ? 0.4 + r() * 0.25 : 0.75 + r() * 0.3, len = ipe ? 0.95 + r() * 0.3 : 0.85 + r() * 0.3;
    const base = topo.clone().add(V(0, -r() * 0.3, 0)), dir = V(Math.sin(a) * Math.sin(ang), Math.cos(ang), Math.cos(a) * Math.sin(ang));
    const fim = base.clone().addScaledVector(dir, len);
    tronco(k, base, fim, 0.065, 0.03, cT, 5);
    pontas.push(fim);
  }
  const P = topo.clone().add(V(0, 0.3, 0));
  const cores = coresArv || (ipe ? ['#f4c20f', '#ffd84a', '#eea70b', '#ffe27a'] : ['#f6b3c9', '#f9c9da', '#ec9aba', '#fbd7e4']);
  const blobs = pontas.map(p => p.clone().add(V((r() - 0.5) * 0.2, 0.1 + r() * 0.15, (r() - 0.5) * 0.2)));
  blobs.push(topo.clone().add(V(0, 0.75, 0)), topo.clone().add(V(0.25, 0.5, -0.2)));
  if (!ipe) pontas.forEach(p => blobs.push(p.clone().add(V((r() - 0.5) * 0.5, -0.1, (r() - 0.5) * 0.5))));
  blobs.forEach((b, bi) => {
    const s = ipe ? 0.34 + r() * 0.16 : 0.42 + r() * 0.2, q = b.sub(P);
    f.add(GEO.icosa1, (lx, ly, lz, X, Y, Z, iv) => {
      C.copy(lin(cores[(hash2((iv / 3) | 0, bi * 13 + 5) * cores.length) | 0]));
      if (ly < -0.25) C.multiplyScalar(0.8);
      return C;
    }, M(q.x, q.y, q.z, r(), r() * 3, r(), s, s * 0.86, s), true);
  });
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, arvore: true, hitR: 1.1, hitY: 2.0, corFlor: cores[0] };
}

/* ---------- Construtores das espécies novas (Fase 3) ---------- */
// Flor de raios (margarida, gérbera, cosmos...)
const mRaios = o => r => {
  const alt = o.alt + r() * 0.1, topo = V(0.02, alt, 0.01);
  const k = new Kit(), f = new Kit();
  tronco(k, V(), topo, 0.02, 0.014, '#5b973a', 5);
  for (let i = 0; i < 5; i++) k.add(GEO.petala, verde('#4a8a33', '#8cc664'), M(0, 0.02, 0, -0.3 - r() * 0.35, i / 5 * TAU + r(), 0, 0.05, 0.012, 0.1));
  for (let i = 0; i < o.n; i++) {
    const a = i / o.n * TAU;
    f.add(GEO.petala, (lx, ly, lz) => grad(o.petB, o.pet, lz * 0.8), M(Math.sin(a) * o.raio, 0, Math.cos(a) * o.raio, (o.caida ?? -0.2) + (i % 2) * 0.1, a, 0, o.larg, 0.009, o.comp));
  }
  f.add(GEO.esfera, (lx, ly) => grad(o.cen[0], o.cen[1], ly * 0.5 + 0.5), M(0, 0.012, 0, 0, 0, 0, o.cenR, o.cenH, o.cenR));
  return { planta: k.build(), flor: f.build(), florPos: topo, inclina: -0.2, hitR: 0.28, hitY: alt * 0.72, corFlor: o.pet, emissivo: o.emissivo };
};
// Flor em taça (lírio, açafrão)
const mTaca = o => r => {
  const alt = o.alt + r() * 0.08, topo = V(0.01, alt, 0);
  const k = new Kit(), f = new Kit();
  tronco(k, V(), topo, 0.016, 0.012, '#5a963c', 5);
  for (let i = 0; i < o.folhas; i++) k.add(GEO.petala, verde('#447f33', '#86bf5d'), M(0, 0.01, 0, -1.15 - r() * 0.25, i / o.folhas * TAU + r(), 0, o.folhaL, 0.012, alt * 0.38));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, dentro = i % 2;
    f.add(GEO.petala, (lx, ly, lz) => grad(o.cb, o.ct, lz * 0.55), M(Math.sin(a) * 0.016, -0.01, Math.cos(a) * 0.016, -1.3 + o.abre + (dentro ? 0.15 : 0), a, 0, o.larg, o.esp, o.comp));
  }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; tronco(f, V(), V(Math.sin(a) * 0.02, 0.05, Math.cos(a) * 0.02), 0.003, 0.003, o.estame, 3); f.add(GEO.esferaP, o.estame, M(Math.sin(a) * 0.02, 0.052, Math.cos(a) * 0.02, 0, 0, 0, 0.008)); }
  return { planta: k.build(), flor: f.build(), florPos: topo, inclina: 0, hitR: 0.26, hitY: alt * 0.78, corFlor: o.ct };
};
// Espigas (sálvia, tremoço)
const mEspiga = o => r => {
  const k = new Kit(), f = new Kit(), P = V(0, 0.3, 0);
  for (let i = 0; i < 12; i++) k.add(GEO.petala, verde(o.folha[0], o.folha[1]), M((r() - 0.5) * 0.1, 0.02, (r() - 0.5) * 0.1, -0.7 - r() * 0.5, r() * TAU, 0, 0.03, 0.008, 0.09));
  for (let i = 0; i < o.n; i++) {
    const a = r() * TAU, t = 0.05 + r() * 0.3, L = o.alt + r() * 0.15;
    const dir = V(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)), topo = dir.clone().multiplyScalar(L);
    tronco(k, V(0, 0.02, 0), topo, 0.009, 0.006, o.folha[0], 4);
    for (let j = 0; j < o.contas; j++) {
      const p = topo.clone().addScaledVector(dir, j * o.passo - 0.02).sub(P), sz = o.tam * (1 - j / o.contas * 0.55);
      f.add(GEO.esferaP, grad(o.cores[0], o.cores[1], j / (o.contas - 1)), M(p.x, p.y, p.z, 0, 0, 0, sz, sz * 1.25, sz));
    }
  }
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.34, hitY: 0.36, corFlor: o.cores[0] };
};
function mAzaleia(r) {
  const k = new Kit(), f = new Kit(), P = V(0, 0.32, 0);
  tronco(k, V(), V(0, 0.18, 0), 0.025, 0.02, '#6a4a32', 5);
  const blobs = [V(0, 0.32, 0), V(0.17, 0.24, 0.05), V(-0.15, 0.24, 0.08), V(0.02, 0.24, -0.16), V(0.05, 0.42, 0.06)];
  blobs.forEach((b, i) => k.add(GEO.icosa1, pedraCor('#2f6a32', 0.25), M(b.x, b.y, b.z, r(), r() * 3, 0, 0.17, 0.13, 0.17), true));
  for (let i = 0; i < 46; i++) {
    const b = blobs[i % blobs.length], y = r() * 0.9 + 0.1, th = r() * TAU, rr = Math.sqrt(1 - y * y);
    const d = V(Math.cos(th) * rr, y, Math.sin(th) * rr), p = b.clone().add(V(d.x * 0.17, d.y * 0.13, d.z * 0.17)).sub(P);
    f.add(GEO.esferaP, grad('#e0457f', '#f8a9c8', r()), MB(p, V().crossVectors(d, V(0.3, 0.1, 1)).normalize(), d, 0.05, 0.016, 0.05));
  }
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.38, hitY: 0.3, corFlor: '#e0457f' };
}
function mAmanita(r) {
  const k = new Kit(), f = new Kit(), P = V(0, 0.1, 0);
  const cap = new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), disco = new THREE.CircleGeometry(1, 12);
  const n = 1 + (r() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, rr = i === 0 ? 0 : 0.1, h = i === 0 ? 0.3 : 0.16;
    const base = V(Math.sin(a) * rr, 0, Math.cos(a) * rr), topo = base.clone().add(V(0, h, 0));
    tronco(k, base, topo, 0.03, 0.02, '#f2ece0', 6);
    const c = 0.07 + h * 0.25, p = topo.clone().sub(P);
    f.add(cap, (lx, ly) => grad('#b8221c', '#e8442e', ly), M(p.x, p.y - 0.005, p.z, 0, 0, 0, c, c * 0.7, c));
    f.add(disco, '#efe6d2', M(p.x, p.y - 0.004, p.z, Math.PI / 2, 0, 0, c * 0.96));
    for (let j = 0; j < 9; j++) {
      const y = 0.25 + r() * 0.7, th = r() * TAU, q = Math.sqrt(1 - y * y);
      f.add(GEO.esferaP, '#fbf8ef', M(p.x + Math.cos(th) * q * c, p.y - 0.005 + y * c * 0.7, p.z + Math.sin(th) * q * c, 0, 0, 0, 0.012, 0.006, 0.012));
    }
  }
  cap.dispose(); disco.dispose();
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.24, hitY: 0.18, corFlor: '#e8442e' };
}
function mLotus(r) {
  const k = new Kit(), f = new Kit();
  const folha = new THREE.CylinderGeometry(0.3, 0.3, 0.012, 22);
  k.add(folha, (lx, ly, lz) => grad('#3f8a3a', '#7cbf58', Math.hypot(lx, lz) / 0.3), M(0.18, 0, -0.1));
  k.add(folha, (lx, ly, lz) => grad('#3f8a3a', '#7cbf58', Math.hypot(lx, lz) / 0.3), M(-0.22, 0, 0.16, 0, 0, 0, 0.7, 1, 0.7));
  folha.dispose();
  tronco(k, V(), V(0.01, 0.2, 0), 0.012, 0.01, '#5a8f3c', 5);
  for (let c = 0; c < 3; c++) for (let i = 0; i < 8; i++) {
    const a = (i + c * 0.5) / 8 * TAU;
    f.add(GEO.petala, (lx, ly, lz) => grad('#fbeef2', c === 2 ? '#f6c2d6' : '#ef86ad', lz * 0.6), M(Math.sin(a) * 0.02, 0.005 + c * 0.012, Math.cos(a) * 0.02, -0.55 - c * 0.35, a, 0, 0.04, 0.018, 0.09 - c * 0.014));
  }
  f.add(new THREE.CylinderGeometry(0.03, 0.022, 0.03, 12), '#e9c84a', M(0, 0.04, 0));
  return { planta: k.build(), flor: f.build(), florPos: V(0.01, 0.2, 0), inclina: 0, hitR: 0.45, hitY: 0.15, corFlor: '#ef86ad' };
}
function mCacto(r) {
  const k = new Kit(), f = new Kit(), alt = 0.62 + r() * 0.12, topo = V(0, alt, 0);
  const col = new THREE.CylinderGeometry(0.085, 0.095, alt, 12, 4);
  const listra = (lx, ly, lz) => { const a = Math.atan2(lz, lx); return C.copy(lin('#3f8a4a')).multiplyScalar(0.82 + 0.25 * Math.abs(Math.cos(a * 6))); };
  k.add(col, listra, M(0, alt / 2, 0)); col.dispose();
  k.add(GEO.esfera, '#4d9a55', M(0, alt, 0, 0, 0, 0, 0.085, 0.05, 0.085));
  [[1, 0.32, 0.2], [-1, 0.42, 0.16]].forEach(([l, h, L]) => {
    const a = V(0.07 * l, alt * h, 0), b = V(0.07 * l + 0.12 * l, alt * h, 0), c = b.clone().add(V(0, L, 0));
    tronco(k, a, b, 0.045, 0.045, '#3f8a4a', 8); tronco(k, b, c, 0.045, 0.04, '#3f8a4a', 8);
    k.add(GEO.esfera, '#4d9a55', M(c.x, c.y, c.z, 0, 0, 0, 0.04, 0.025, 0.04));
  });
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; f.add(GEO.petala, (lx, ly, lz) => grad('#e0457f', '#f9a0c4', lz * 0.7), M(Math.sin(a) * 0.012, 0.01, Math.cos(a) * 0.012, -0.9, a, 0, 0.03, 0.01, 0.06)); }
  f.add(GEO.esferaP, '#f7d35a', M(0, 0.022, 0, 0, 0, 0, 0.014));
  return { planta: k.build(), flor: f.build(), florPos: topo.clone().add(V(0, 0.04, 0)), inclina: 0, hitR: 0.3, hitY: alt * 0.55, corFlor: '#e0457f' };
}
function mSuculenta(r) {
  const k = new Kit(), f = new Kit();
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39996, t = i / 22, s = 0.5 + 0.5 * (1 - t);
    k.add(GEO.petala, (lx, ly, lz) => grad('#5f9a8a', '#b4d6c4', lz * 0.7).lerp(lin('#e8a0a8'), Math.max(0, lz - 0.85) * 2), M(Math.sin(a) * 0.01, 0.02 + t * 0.05, Math.cos(a) * 0.01, -0.25 - t * 0.9, a, 0, 0.05 * s, 0.025 * s, 0.13 * s));
  }
  const P = V(0.04, 0.32, 0);
  tronco(f, V(-0.04, -0.28, 0), V(0, 0, 0), 0.008, 0.006, '#c07a5a', 4);
  for (let i = 0; i < 5; i++) f.add(GEO.esferaP, grad('#f08a3a', '#f9c27a', i / 4), M(0.004 * i, -0.02 - i * 0.035, 0.012 * (i % 2 ? 1 : -1), 0, 0, 0, 0.018, 0.024, 0.018));
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.24, hitY: 0.14, corFlor: '#f08a3a' };
}
function mMorango(r) {
  const k = new Kit(), f = new Kit(), P = V(0, 0.16, 0);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + r() * 0.4, L = 0.14 + r() * 0.05, p = V(Math.sin(a) * L, 0.12 + r() * 0.05, Math.cos(a) * L);
    tronco(k, V(0, 0.01, 0), p, 0.006, 0.005, '#5a8f3c', 3);
    for (let j = -1; j <= 1; j++) k.add(GEO.petala, verde('#3d7f33', '#6fb24c'), M(p.x, p.y, p.z, -0.3, a + j * 0.7, 0, 0.045, 0.01, 0.075));
  }
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.4, q = V(Math.sin(a) * 0.12, -0.02, Math.cos(a) * 0.12);
    for (let j = 0; j < 5; j++) { const b = j / 5 * TAU; f.add(GEO.petala, '#fbfaf3', M(q.x + Math.sin(b) * 0.01, q.y + 0.03, q.z + Math.cos(b) * 0.01, -1.2, b, 0, 0.022, 0.006, 0.03)); }
    f.add(GEO.esferaP, '#f2c43a', M(q.x, q.y + 0.034, q.z, 0, 0, 0, 0.009));
    const m = V(Math.sin(a + 1) * 0.16, -0.1, Math.cos(a + 1) * 0.16);
    f.add(GEO.esfera, (lx, ly) => grad('#b8141e', '#ec3a3a', ly * 0.5 + 0.5), M(m.x, m.y, m.z, 0, 0, 0, 0.032, 0.042, 0.032));
    f.add(GEO.petala, '#4f8f35', M(m.x, m.y + 0.04, m.z, -1.4, 0, 0, 0.03, 0.006, 0.03));
  }
  return { planta: k.build(), flor: f.build(), florPos: P, inclina: 0, hitR: 0.26, hitY: 0.12, corFlor: '#fbfaf3' };
}
const GEO_BROTO = (() => {
  const k = new Kit();
  tronco(k, V(), V(0, 0.08, 0), 0.01, 0.008, '#86c45e', 4);
  k.add(GEO.petala, verde('#7fc05a', '#b6e58a'), M(0, 0.08, 0, -0.45, 0, 0, 0.03, 0.009, 0.034));
  k.add(GEO.petala, verde('#7fc05a', '#b6e58a'), M(0, 0.08, 0, -0.45, Math.PI, 0, 0.03, 0.009, 0.034));
  return k.build();
})();
const GEO_MONTE = new THREE.CircleGeometry(0.2, 14);
const VARIANTES = { margarida: 2, tulipa: 5, hortensia: 3, cogumelo: 2 };
const CONSTRUTOR = {
  margarida: mMargarida, tulipa: mTulipa, dente: mDente, lavanda: mLavanda, cogumelo: mCogumelo, samambaia: mSamambaia,
  hortensia: mHortensia, girassol: mGirassol, vitoria: mVitoria, cerejeira: r => mArvore(r, false), ipe: r => mArvore(r, true),
  camomila: mRaios({ pet: '#fbfaf2', petB: '#efe9cf', cen: ['#e8a80f', '#f8d43c'], n: 13, alt: 0.4, raio: 0.035, larg: 0.024, comp: 0.05, cenR: 0.05, cenH: 0.05 }),
  cosmos: mRaios({ pet: '#ee8ec0', petB: '#d9609a', cen: ['#e0900f', '#f6c63a'], n: 8, alt: 0.62, raio: 0.03, larg: 0.05, comp: 0.085, cenR: 0.04, cenH: 0.03 }),
  zinia: mRaios({ pet: '#f2683a', petB: '#d8452a', cen: ['#8a5a1a', '#e0b23a'], n: 18, alt: 0.5, raio: 0.035, larg: 0.035, comp: 0.07, cenR: 0.05, cenH: 0.035, caida: -0.35 }),
  gerbera: mRaios({ pet: '#e8344a', petB: '#c21f36', cen: ['#2a1a0c', '#5a3a1a'], n: 22, alt: 0.5, raio: 0.045, larg: 0.026, comp: 0.095, cenR: 0.055, cenH: 0.025 }),
  equinacea: mRaios({ pet: '#c86aa8', petB: '#a84a88', cen: ['#8a3a14', '#e0702a'], n: 14, alt: 0.72, raio: 0.04, larg: 0.03, comp: 0.1, cenR: 0.055, cenH: 0.065, caida: 0.55 }),
  rudbequia: mRaios({ pet: '#f6c21f', petB: '#e09a10', cen: ['#1e120a', '#4a2e18'], n: 14, alt: 0.62, raio: 0.04, larg: 0.03, comp: 0.09, cenR: 0.05, cenH: 0.045, caida: 0.15 }),
  florlua: mRaios({ pet: '#8fd8ff', petB: '#4a8ae8', cen: ['#bfe6ff', '#ffffff'], n: 10, alt: 0.55, raio: 0.035, larg: 0.035, comp: 0.1, cenR: 0.04, cenH: 0.04, emissivo: '#7fd0ff' }),
  lirio: mTaca({ cb: '#e0641a', ct: '#f9a048', alt: 0.62, folhas: 5, folhaL: 0.04, abre: 0.95, larg: 0.04, esp: 0.012, comp: 0.12, estame: '#a8401a' }),
  acafrao: mTaca({ cb: '#6a40b0', ct: '#b89ae8', alt: 0.18, folhas: 6, folhaL: 0.014, abre: 0.35, larg: 0.035, esp: 0.02, comp: 0.07, estame: '#e02a1a' }),
  salvia: mEspiga({ cores: ['#c81e1e', '#f04a3a'], folha: ['#3f7d2e', '#77b252'], n: 6, alt: 0.42, contas: 9, passo: 0.024, tam: 0.024 }),
  tremoco: mEspiga({ cores: ['#4a5ad0', '#d8dcff'], folha: ['#4a8a3a', '#8cc664'], n: 5, alt: 0.55, contas: 12, passo: 0.022, tam: 0.026 }),
  azaleia: mAzaleia, amanita: mAmanita, lotus: mLotus, cacto: mCacto, suculenta: mSuculenta, morango: mMorango,
  jacaranda: r => mArvore(r, true, ['#a58ae0', '#bca6ee', '#8f70d0', '#cdb8f5']),
  flamboyant: r => mArvore(r, true, ['#e8442a', '#f26a3a', '#c8301e', '#ff8a4a']),
};
const matsBrilho = [];
function matEmissivo(hex) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: lin(hex).clone(), emissiveIntensity: 0.4, side: THREE.DoubleSide });
  matsBrilho.push(m);
  return m;
}
const _modelos = new Map();
function modeloPlanta(e, s) {
  const nv = VARIANTES[e] || 1, v = s % nv, forma = ((s / nv) | 0) % 3, chave = e + ':' + v + ':' + forma;
  let m = _modelos.get(chave);
  if (!m) {
    m = CONSTRUTOR[e](aleat(forma * 7919 + v * 104729 + e.charCodeAt(0) * 31 + e.length * 977 + 7), v);
    if (m.emissivo) m.matFlor = matEmissivo(m.emissivo);
    _modelos.set(chave, m);
  }
  return m;
}

/* =========================================================
   Modelos de decoração
   ========================================================= */
const pedraCor = (base, amt = 0.16) => (lx, ly, lz, x, y, z, iv) => jit(base, amt, (iv / 3) | 0);
const MAT_LANT_ACESA = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: lin('#ffb14a').clone(), emissiveIntensity: 0.7, roughness: 0.5 });
const U_LANT = { value: 0 };
const matPocaLuz = new THREE.ShaderMaterial({
  uniforms: { uForca: U_LANT, uCor: { value: lin('#ffb45a').clone() } },
  vertexShader: VERT_UV,
  fragmentShader: `uniform float uForca; uniform vec3 uCor; varying vec2 vUv;
    void main(){ float d = length(vUv); float a = pow(max(0.0, 1.0 - d), 2.2) * uForca; if (a < 0.003) discard; gl_FragColor = vec4(uCor * a * 0.55, 1.0); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, fog: false,
});
// Disco que acompanha o relevo em volta da lanterna (uv = deslocamento normalizado pelo raio)
function geoPocaLuz(cx, cz, R = 1.5, n = 14) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const u = i / n * 2 - 1, v = j / n * 2 - 1, x = cx + u * R, z = cz + v * R;
    pos.push(x, Math.max(hTerreno(x, z), NIVEL) + 0.025, z); uv.push(u, v);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
const MAT_LANT_APAGADA = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, color: lin('#cfc6b4').clone() });
const _decModelos = new Map();
function modeloDecor(t) {
  if (_decModelos.has(t)) return _decModelos.get(t);
  const k = new Kit(), r = aleat(t.length * 97 + t.charCodeAt(0) * 3);
  const res = { hitR: 0.35, hitY: 0.2 };
  if (t === 'pedras') {
    [[0, 0, 0.22], [0.26, 0.12, 0.15], [-0.14, 0.24, 0.11]].forEach(([x, z, s], i) => {
      const g = deforma(GEO.dodeca1.clone(), 0.18, i + 1);
      k.add(g, (lx, ly, lz, X, Y, Z, iv) => ly > 0.45 ? jit('#6f8f4a', 0.2, iv / 3) : jit('#8f928b', 0.22, iv / 3), M(x, s * 0.45, z, r(), r() * 3, 0, s, s * 0.75, s * 0.95), true);
      g.dispose();
    });
    res.hitR = 0.42;
  } else if (t === 'caminho') {
    const g = deforma(new THREE.CylinderGeometry(0.3, 0.32, 0.07, 10).toNonIndexed(), 0.03, 5);
    k.add(g, pedraCor('#aaa698', 0.12), M(0, 0.02, 0, 0, 0, 0, 1, 1, 0.82), true); g.dispose();
    res.hitR = 0.32; res.hitY = 0.05;
  } else if (t === 'lanterna') {
    const pc = pedraCor('#a3a198', 0.14);
    k.add(new THREE.CylinderGeometry(0.17, 0.21, 0.08, 6), pc, M(0, 0.04, 0), true);
    k.add(new THREE.CylinderGeometry(0.05, 0.065, 0.34, 6), pc, M(0, 0.25, 0), true);
    k.add(new THREE.CylinderGeometry(0.16, 0.13, 0.05, 6), pc, M(0, 0.445, 0), true);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; k.add(GEO.caixa, pc, M(Math.sin(a) * 0.09, 0.56, Math.cos(a) * 0.09, 0, a, 0, 0.035, 0.18, 0.035), true); }
    k.add(new THREE.ConeGeometry(0.23, 0.15, 6), (lx, ly, lz, x, y, z, iv) => ly > 0 ? jit('#7e8f58', 0.15, iv / 3) : jit('#9d9b92', 0.14, iv / 3), M(0, 0.725, 0), true);
    k.add(GEO.esferaP, pc, M(0, 0.81, 0, 0, 0, 0, 0.03), true);
    const j = new Kit(); j.add(GEO.caixa, '#fff1d0', M(0, 0.56, 0, 0, 0, 0, 0.13, 0.15, 0.13));
    res.luz = j.build(); res.luzPos = V(0, 0.56, 0); res.hitR = 0.35; res.hitY = 0.45; res.poleiro = V(0, 0.84, 0);
  } else if (t === 'banco') {
    for (let i = 0; i < 3; i++) k.add(GEO.caixa, (lx, ly, lz, x, y, z, iv) => jit('#9a6a45', 0.12, i * 50 + ((iv / 3) | 0)), M(0, 0.33, -0.11 + i * 0.11, 0, 0, 0, 0.9, 0.035, 0.1), true);
    for (let i = 0; i < 2; i++) k.add(GEO.caixa, '#8b5c3a', M(0, 0.5 + i * 0.11, -0.2, -0.12, 0, 0, 0.9, 0.08, 0.03), true);
    [[-0.38, 0.1], [0.38, 0.1], [-0.38, -0.12], [0.38, -0.12]].forEach(([x, z]) => k.add(GEO.caixa, '#6d4a30', M(x, 0.16, z, 0, 0, 0, 0.06, 0.32, 0.06), true));
    [-0.38, 0.38].forEach(x => k.add(GEO.caixa, '#6d4a30', M(x, 0.45, -0.2, -0.12, 0, 0, 0.05, 0.3, 0.04), true));
    res.hitR = 0.5; res.hitY = 0.3; res.poleiro = V(0.2, 0.36, 0);
  } else if (t === 'sino') {
    tronco(k, V(), V(0, 1.02, 0), 0.03, 0.022, '#7a5236', 6);
    k.add(GEO.caixa, '#6d482f', M(0.14, 1.0, 0, 0, 0, 0, 0.32, 0.03, 0.03), true);
    tronco(k, V(0.27, 0.99, 0), V(0.27, 0.9, 0), 0.003, 0.003, '#d8d0c0', 3);
    k.add(new THREE.CylinderGeometry(0.06, 0.06, 0.016, 10), '#8b5c3a', M(0.27, 0.9, 0), true);
    const kt = new Kit();
    [0.2, 0.17, 0.15, 0.13, 0.11].forEach((len, i) => {
      const a = i / 5 * TAU, g = new THREE.CylinderGeometry(0.009, 0.009, len, 7);
      kt.add(g, '#e6e9ee', M(Math.cos(a) * 0.042, -0.03 - len / 2, Math.sin(a) * 0.042)); g.dispose();
    });
    res.tubos = kt.build(); res.pivo = V(0.27, 0.89, 0); res.hitR = 0.35; res.hitY = 0.7; res.poleiro = V(0.05, 1.04, 0);
  } else if (t === 'casinha') {
    tronco(k, V(), V(0, 0.8, 0), 0.035, 0.03, '#7a5236', 6);
    k.add(GEO.caixa, '#eadfc4', M(0, 0.9, 0, 0, 0, 0, 0.22, 0.22, 0.2), true);
    k.add(GEO.caixa, '#c65a3f', M(-0.075, 1.05, 0, 0, 0, 0.72, 0.18, 0.02, 0.26), true);
    k.add(GEO.caixa, '#b44f37', M(0.075, 1.05, 0, 0, 0, -0.72, 0.18, 0.02, 0.26), true);
    k.add(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 12), '#2a1d14', M(0, 0.93, 0.101, Math.PI / 2, 0, 0));
    tronco(k, V(0, 0.86, 0.1), V(0, 0.86, 0.17), 0.007, 0.007, '#6d482f', 4);
    res.hitR = 0.3; res.hitY = 0.85; res.poleiro = V(0, 1.13, 0);
  } else if (t === 'toco') {
    k.add(new THREE.CylinderGeometry(0.26, 0.32, 0.36, 10), pedraCor('#6b4a33', 0.2), M(0, 0.18, 0), true);
    k.add(new THREE.RingGeometry(0.001, 0.258, 10, 6), (lx, ly) => grad('#b98a5c', '#e2c093', 0.5 + 0.5 * Math.sin(Math.hypot(lx, ly) * 70)), M(0, 0.362, 0, -Math.PI / 2, 0, 0));
    for (let i = 0; i < 6; i++) { const a = r() * TAU; k.add(GEO.icosa1, pedraCor('#5f8f3c', 0.25), M(Math.sin(a) * 0.27, 0.04 + r() * 0.25, Math.cos(a) * 0.27, 0, 0, 0, 0.08, 0.05, 0.08), true); }
    for (let i = 0; i < 2; i++) {
      const a = 1 + i * 0.7, x = Math.sin(a) * 0.37, z = Math.cos(a) * 0.37, h = 0.07 + i * 0.03;
      tronco(k, V(x, 0, z), V(x, h, z), 0.012, 0.01, '#efe6d2', 5);
      k.add(new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2), '#e0823a', M(x, h, z, 0, 0, 0, 0.04, 0.03, 0.04));
    }
    res.hitR = 0.4; res.hitY = 0.2; res.poleiro = V(0, 0.37, 0);
  } else if (t === 'comedouro') {
    tronco(k, V(), V(0, 0.75, 0), 0.03, 0.025, '#7a5236', 6);
    k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 14), '#9a6a45', M(0, 0.76, 0), true);
    k.add(new THREE.TorusGeometry(0.19, 0.018, 5, 18), '#7a5236', M(0, 0.78, 0, Math.PI / 2, 0, 0));
    for (let i = 0; i < 26; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * 0.16; k.add(GEO.esferaP, i % 3 ? '#4a3a28' : '#d8c8a0', M(Math.cos(a) * rr, 0.785, Math.sin(a) * rr, 0, 0, 0, 0.014, 0.008, 0.009)); }
    res.hitR = 0.3; res.hitY = 0.6; res.poleiro = V(0.18, 0.8, 0);
  } else if (t === 'bebedouro') {
    tronco(k, V(), V(0, 0.7, 0), 0.025, 0.02, '#4f9f8a', 6);
    k.add(new THREE.CylinderGeometry(0.05, 0.07, 0.2, 12), '#e85a6a', M(0, 0.82, 0), true);
    k.add(new THREE.SphereGeometry(0.05, 12, 6, 0, TAU, 0, Math.PI / 2), '#e85a6a', M(0, 0.92, 0));
    k.add(new THREE.CylinderGeometry(0.13, 0.1, 0.03, 14), '#d64050', M(0, 0.71, 0), true);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; k.add(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 8), '#f5d23a', M(Math.cos(a) * 0.1, 0.73, Math.sin(a) * 0.1), true); }
    res.hitR = 0.28; res.hitY = 0.6; res.poleiro = V(0.12, 0.74, 0);
  } else if (t === 'aspersor') {
    k.add(new THREE.CylinderGeometry(0.11, 0.14, 0.06, 10), pedraCor('#8f928b', 0.15), M(0, 0.03, 0), true);
    tronco(k, V(0, 0.05, 0), V(0, 0.42, 0), 0.025, 0.022, '#4f9f8a', 8);
    k.add(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10), '#3f8a75', M(0, 0.43, 0), true);
    const kc = new Kit();
    kc.add(new THREE.SphereGeometry(0.05, 10, 6), '#d6b24a');
    [0, 1, 2].forEach(i => { const a = i / 3 * TAU; tronco(kc, V(), V(Math.cos(a) * 0.12, 0.02, Math.sin(a) * 0.12), 0.012, 0.009, '#c9a23c', 5); });
    res.cabeca = kc.build(); res.pivo = V(0, 0.48, 0); res.hitR = 0.3; res.hitY = 0.3; res.poleiro = V(0, 0.55, 0);
  }
  res.base = k.build();
  _decModelos.set(t, res);
  return res;
}

/* =========================================================
   Cristais
   ========================================================= */
function texturaPedra(c) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d'), r = aleat(c.id.length * 131 + 5);
  if (c.tex === 'faixas') {
    for (let x = 0; x < 256; x++) {
      const t = 0.5 + 0.5 * Math.sin(x * 0.19 + Math.sin(x * 0.043) * 2.2);
      g.fillStyle = t > 0.62 ? '#e0ac48' : t > 0.32 ? '#8f5e24' : '#3a2410';
      g.fillRect(x, 0, 1, 128);
    }
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,230,160,0)'); gr.addColorStop(0.5, 'rgba(255,230,160,0.35)'); gr.addColorStop(1, 'rgba(255,230,160,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  } else if (c.tex === 'aneis') {
    const img = g.createImageData(256, 128), d = img.data;
    for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
      const dd = Math.hypot(x - 128, (y - 64) * 1.6) + ruido(x * 0.05, y * 0.05) * 8;
      const t = 0.5 + 0.5 * Math.sin(dd * 0.42);
      const i = (y * 256 + x) * 4;
      d[i] = lerp(10, 70, t); d[i + 1] = lerp(80, 200, t); d[i + 2] = lerp(50, 125, t); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  } else if (c.tex === 'pintas') {
    g.fillStyle = '#2448a0'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(20,40,110,0.5)' : 'rgba(70,110,210,0.4)'; g.beginPath(); g.arc(r() * 256, r() * 128, 6 + r() * 16, 0, TAU); g.fill(); }
    for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(225,232,245,0.45)'; g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(r() * 256, r() * 128); g.bezierCurveTo(r() * 256, r() * 128, r() * 256, r() * 128, r() * 256, r() * 128); g.stroke(); }
    for (let i = 0; i < 90; i++) { g.fillStyle = '#e8c65a'; g.beginPath(); g.arc(r() * 256, r() * 128, 0.8 + r() * 1.6, 0, TAU); g.fill(); }
  } else if (c.tex === 'mancha') {
    g.fillStyle = '#5aa877'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 50; i++) { g.fillStyle = r() < 0.5 ? 'rgba(40,110,70,0.35)' : 'rgba(150,215,170,0.3)'; g.beginPath(); g.arc(r() * 256, r() * 128, 8 + r() * 22, 0, TAU); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}
const matsCristal = {};
function matCristal(c) {
  if (matsCristal[c.id]) return matsCristal[c.id];
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: c.rough, metalness: c.metal || 0.05, transparent: c.opac < 1, opacity: c.opac,
    emissive: lin(c.brilho).clone(), emissiveIntensity: 0.08, envMapIntensity: 1.8, flatShading: c.forma !== 'rolada',
  });
  if (c.tex) m.map = texturaPedra(c);
  if (c.iris) {
    m.onBeforeCompile = sh => {
      sh.uniforms.uTempo = U.tempo;
      sh.uniforms.uIrisCor = { value: V(c.iris[0], c.iris[1], c.iris[2]) };
      sh.uniforms.uIrisArco = { value: c.irisArco };
      sh.uniforms.uIrisForca = { value: c.irisForca };
      sh.fragmentShader = 'uniform float uTempo, uIrisArco, uIrisForca; uniform vec3 uIrisCor;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        {
          vec3 vd = normalize(vViewPosition);
          float fr = 1.0 - abs(dot(normal, vd));
          float fase = fr * 3.0 + dot(normal, vec3(1.3, 2.1, 0.7)) * 1.6 + uTempo * 0.12;
          vec3 arco = 0.5 + 0.5 * cos(6.2831 * (fase + vec3(0.0, 0.33, 0.67)));
          float faixa = smoothstep(0.2, 0.9, sin(dot(normal, vec3(2.0, 3.0, 1.0)) * 3.0 + uTempo * 0.3) * 0.5 + 0.5);
          totalEmissiveRadiance += mix(uIrisCor, arco, uIrisArco) * (0.35 + 0.65 * faixa) * pow(fr, 1.3) * uIrisForca * 0.35;
        }`);
    };
  }
  matsCristal[c.id] = m;
  return m;
}
const _criModelos = new Map();
function modeloCristal(id) {
  if (_criModelos.has(id)) return _criModelos.get(id);
  const c = CRI[id], r = aleat(id.length * 7 + id.charCodeAt(0) * 13 + 1);
  const k = new Kit(c.forma === 'rolada'), base = new Kit();
  const cor = t => grad(c.cor2, c.cor, t);
  const ponta = (pos, dir, h, rad, lados = 6, tip = 1.7, estria = false) => {
    const pg = new THREE.CylinderGeometry(rad, rad * 1.04, h, lados);
    k.add(pg, (lx, ly, lz) => {
      const cc = cor(0.25 + (ly / h + 0.5) * 0.6);
      if (estria) cc.multiplyScalar(0.86 + 0.14 * Math.sign(Math.sin(Math.atan2(lz, lx) * lados * 2)));
      return cc;
    }, MY(pos.clone().addScaledVector(dir, h / 2), dir), true);
    if (tip > 0) { const cn = new THREE.ConeGeometry(rad, rad * tip, lados); k.add(cn, cor(1), MY(pos.clone().addScaledVector(dir, h + rad * tip / 2), dir), true); cn.dispose(); }
    pg.dispose();
  };
  const rochaBase = (sx, sy, sz) => {
    const g = deforma(GEO.dodeca1.clone(), 0.2, 9);
    base.add(g, (lx, ly, lz, x, y, z, iv) => jit('#77726b', 0.25, iv / 3), M(0, sy * 0.35, 0, 0, r() * 3, 0, sx, sy, sz), true);
    g.dispose();
  };
  const direcao = (t, a) => V(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t));
  let altura = 0.4;
  if (c.forma === 'ponta') {
    rochaBase(0.17, 0.09, 0.15);
    const n = 4 + (r() * 2 | 0);
    for (let i = 0; i < n; i++) {
      const t = i === 0 ? 0.05 : 0.35 + r() * 0.5, a = r() * TAU, h = i === 0 ? 0.34 : 0.13 + r() * 0.15;
      ponta(V((r() - 0.5) * 0.08, 0.05, (r() - 0.5) * 0.08), direcao(t, a), h, h * 0.19);
    }
    altura = 0.45;
  } else if (c.forma === 'drusa') {
    rochaBase(0.24, 0.1, 0.21);
    for (let i = 0; i < 16; i++) {
      const t = r() * 0.8, a = r() * TAU, h = 0.06 + r() * 0.11, rr = r() * 0.15;
      ponta(V(Math.sin(a) * rr, 0.05, Math.cos(a) * rr), direcao(t, a), h, 0.022 + r() * 0.015, 6, 1.6);
    }
    altura = 0.3;
  } else if (c.forma === 'prisma') {
    const turm = id === 'turmalina';
    for (let i = 0; i < 3; i++) {
      const t = i === 0 ? 0.05 : 0.3 + r() * 0.4, a = i * 2.1 + r(), h = i === 0 ? 0.42 : 0.2 + r() * 0.12;
      ponta(V(Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04), direcao(t, a), h, turm ? 0.05 : 0.045, turm ? 9 : 6, turm ? 0.5 : 0, true);
    }
    altura = 0.45;
  } else if (c.forma === 'torre') {
    ponta(V(0, 0, 0), V(0.05, 1, 0).normalize(), 0.55, 0.06, 6, 1.2, true);
    ponta(V(0.1, 0, 0.05), V(0.5, 1, 0.3).normalize(), 0.28, 0.04, 6, 1.2, true);
    altura = 0.65;
  } else if (c.forma === 'bruta') {
    for (let i = 0; i < 3; i++) {
      const g = deforma(GEO.icosa0.clone(), 0.35, i + 2), s = 0.13 - i * 0.025;
      k.add(g, (lx, ly, lz, x, y, z, iv) => jit(i ? c.cor : c.cor2, 0.2, iv / 3), M((i - 1) * 0.14, s * 0.7, (i % 2) * 0.08, r(), r() * 3, r(), s, s * 0.9, s * 1.1), true);
      g.dispose();
    }
    altura = 0.3;
  } else if (c.forma === 'cubos') {
    rochaBase(0.16, 0.06, 0.14);
    for (let i = 0; i < 6; i++) {
      const s = 0.06 + r() * 0.06;
      k.add(GEO.caixa, (lx, ly, lz, x, y, z, iv) => jit(c.cor, 0.18, iv / 3 + i * 10), M((r() - 0.5) * 0.18, 0.06 + s * 0.4 + r() * 0.05, (r() - 0.5) * 0.16, r() * 0.5, r() * 3, r() * 0.5, s), true);
    }
    altura = 0.3;
  } else if (c.forma === 'octaedro') {
    for (let i = 0; i < 3; i++) {
      const s = 0.12 - i * 0.025;
      k.add(GEO.octa, (lx, ly) => grad(c.cor, c.cor2, ly * 0.5 + 0.5), M((i - 1) * 0.13, s * 0.9, (i % 2) * 0.07, r() * 0.4, r() * 3, r() * 0.4, s, s * 1.05, s), true);
    }
    altura = 0.3;
  } else {
    [[0, 0, 0.12], [0.2, 0.1, 0.09], [-0.12, 0.17, 0.075]].forEach(([x, z, s]) =>
      k.add(GEO.esfera, c.tex ? lin('#ffffff') : (lx, ly) => grad(c.cor2, c.cor, ly * 0.5 + 0.6), M(x, s * 0.6, z, r() * 0.4, r() * 3, r() * 0.4, s, s * 0.62, s * 0.8)));
    altura = 0.2;
  }
  const res = { cristal: k.build(), base: base.p.length ? base.build() : null, altura };
  _criModelos.set(id, res);
  return res;
}

/* =========================================================
   Partículas
   ========================================================= */
function texturaCanvas(desenha) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; desenha(cv.getContext('2d')); return new THREE.CanvasTexture(cv); }
const texDisco = texturaCanvas(g => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});
const texEstrela = texturaCanvas(g => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.moveTo(32, 2); g.lineTo(35, 29); g.lineTo(62, 32); g.lineTo(35, 35); g.lineTo(32, 62); g.lineTo(29, 35); g.lineTo(2, 32); g.lineTo(29, 29); g.closePath(); g.fill();
});
const PART_VERT = `attribute float aTam; attribute float aAlfa; attribute vec3 aCor; uniform float uEscala; varying float vA; varying vec3 vC;
  void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aTam * uEscala / max(-mv.z, 0.1); gl_Position = projectionMatrix * mv; vA = aAlfa; vC = aCor; }`;
const PART_FRAG = `uniform sampler2D uTex; varying float vA; varying vec3 vC;
  void main(){ vec4 t = texture2D(uTex, gl_PointCoord); float a = t.a * vA; if (a < 0.004) discard; gl_FragColor = vec4(vC * t.rgb, a); }`;
function sistema(n, aditivo, tex, ordem = 5) {
  const pos = new Float32Array(n * 3), cor = new Float32Array(n * 3), tam = new Float32Array(n), alfa = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aCor', new THREE.BufferAttribute(cor, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aTam', new THREE.BufferAttribute(tam, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aAlfa', new THREE.BufferAttribute(alfa, 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uEscala: U.escala }, vertexShader: PART_VERT, fragmentShader: PART_FRAG,
    transparent: true, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = ordem; scene.add(pts);
  return { g, pos, cor, tam, alfa, n, prox: 0, ps: Array.from({ length: n }, () => ({ vivo: false })) };
}
const SN = sistema(520, false, texDisco, 6), SA = sistema(520, true, texEstrela, 7);
const BRANCO = lin('#ffffff');
function emite(S, o) {
  const i = S.prox; S.prox = (S.prox + 1) % S.n;
  const p = S.ps[i], c = o.cor || BRANCO;
  p.vivo = true; p.t = 0; p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
  p.vida = o.vida || 1.5; p.tam0 = o.tam || 0.08; p.cresce = o.cresce || 0; p.grav = o.grav || 0; p.arrasto = o.arrasto == null ? 0.6 : o.arrasto;
  p.onda = o.onda || 0; p.a = o.a == null ? 1 : o.a; p.piso = o.piso == null ? -1e9 : o.piso; p.entra = o.entra || 0.06; p.sai = o.sai || 0.4; p.pisca = o.pisca || 0;
  p.r = c.r * (o.forca || 1); p.g = c.g * (o.forca || 1); p.b = c.b * (o.forca || 1);
}
function atualizaSistema(S, dt) {
  const t = U.tempo.value;
  for (let i = 0; i < S.n; i++) {
    const p = S.ps[i];
    if (!p.vivo) { S.alfa[i] = 0; continue; }
    p.t += dt;
    if (p.t >= p.vida) { p.vivo = false; S.alfa[i] = 0; continue; }
    p.vy -= p.grav * dt;
    const dr = Math.exp(-p.arrasto * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
    if (p.onda) { p.vx += Math.sin(t * 2.1 + i) * p.onda * dt; p.vz += Math.cos(t * 1.7 + i * 1.3) * p.onda * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < p.piso) { p.y = p.piso; p.vx = p.vy = p.vz = 0; }
    const k = p.t / p.vida;
    let a = p.a * Math.min(1, p.t / p.entra) * (1 - suave((k - (1 - p.sai)) / p.sai));
    if (p.pisca) a *= 0.5 + 0.5 * Math.sin(t * p.pisca + i * 1.7);
    S.pos[i * 3] = p.x; S.pos[i * 3 + 1] = p.y; S.pos[i * 3 + 2] = p.z;
    S.cor[i * 3] = p.r; S.cor[i * 3 + 1] = p.g; S.cor[i * 3 + 2] = p.b;
    S.tam[i] = p.tam0 * (1 + p.cresce * k); S.alfa[i] = a;
  }
  const at = S.g.attributes;
  at.position.needsUpdate = at.aCor.needsUpdate = at.aTam.needsUpdate = at.aAlfa.needsUpdate = true;
}
function explode(p, cor, n, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = (o.vel || 1) * (0.4 + Math.random() * 0.8);
    emite(o.normal ? SN : SA, {
      x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vy: (o.sobe || 1) * (0.5 + Math.random()) * v, vz: Math.sin(a) * v,
      vida: (o.vida || 1.2) * (0.7 + Math.random() * 0.6), tam: (o.tam || 0.09) * (0.6 + Math.random() * 0.8), cor: Array.isArray(cor) ? lin(escolhe(cor)) : cor,
      grav: o.grav == null ? 1.2 : o.grav, arrasto: 1.6, forca: o.forca || 2.2, pisca: o.pisca || 0,
    });
  }
}

// Vaga-lumes
const SV = sistema(70, true, texDisco, 8);
const vagas = Array.from({ length: 70 }, () => ({ x: 0, y: 0, z: 0, f: rnd(0.3, 1), p: rnd(0, TAU) }));
function poeVaga(v) {
  for (let i = 0; i < 12; i++) {
    const th = Math.random() * TAU, r = Math.sqrt(Math.random()) * (raioIlha(th) - 0.4);
    v.x = Math.cos(th) * r; v.z = Math.sin(th) * r; v.y = Math.max(hTerreno(v.x, v.z), NIVEL) + rnd(0.25, 1.6);
    if (hTerreno(v.x, v.z) > NIVEL + 0.05 || Math.random() < 0.2) return;
  }
}
vagas.forEach(poeVaga);
let brilhoVaga = 0;
function atualizaVagas(t) {
  const S = SV, cor = lin('#d6ff7a');
  for (let i = 0; i < vagas.length; i++) {
    const v = vagas[i];
    const pisca = Math.max(0, Math.sin(t * v.f * 1.9 + v.p)) ** 3;
    S.pos[i * 3] = v.x + Math.sin(t * v.f * 0.7 + v.p) * 0.5;
    S.pos[i * 3 + 1] = v.y + Math.sin(t * v.f + v.p * 2) * 0.25;
    S.pos[i * 3 + 2] = v.z + Math.cos(t * v.f * 0.6 + v.p) * 0.5;
    S.cor[i * 3] = cor.r * 3.5; S.cor[i * 3 + 1] = cor.g * 3.5; S.cor[i * 3 + 2] = cor.b * 3.5;
    S.tam[i] = 0.13; S.alfa[i] = brilhoVaga * (0.15 + 0.85 * pisca);
    if (Math.random() < 0.0015) poeVaga(v);
  }
  const at = S.g.attributes;
  at.position.needsUpdate = at.aCor.needsUpdate = at.aTam.needsUpdate = at.aAlfa.needsUpdate = true;
}

// Chuva
const NCH = MOVEL ? 650 : 1100;
const chuvaPos = new Float32Array(NCH * 6);
const chuvaGeo = new THREE.BufferGeometry();
chuvaGeo.setAttribute('position', new THREE.BufferAttribute(chuvaPos, 3).setUsage(THREE.DynamicDrawUsage));
const chuvaMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.1, 1.2, 1.3), transparent: true, opacity: 0, depthWrite: false });
const linhasChuva = new THREE.LineSegments(chuvaGeo, chuvaMat);
linhasChuva.frustumCulled = false; linhasChuva.renderOrder = 9;
scene.add(linhasChuva);
const gotas = Array.from({ length: NCH }, () => ({ x: rnd(-14, 14), y: rnd(-9, 16), z: rnd(-14, 14), v: rnd(13, 18) }));

/* =========================================================
   Estado do mundo: hora e clima
   ========================================================= */
const _agora = new Date();
let hora = _agora.getHours() + _agora.getMinutes() / 60;
{ const qh = parseFloat(new URLSearchParams(location.search).get('hora')); if (qh >= 0 && qh < 24) hora = qh; } // ?hora=22 para testar a noite
const HORAS_SEG = 24 / (14 * 60);              // um dia inteiro a cada 14 minutos
let noite = 0, chuva = 0, nuvens = 0.25, neblina = 0, vento = 0.7, arco = 0;
let clima = 'sol', proxClima = rnd(150, 240), chuvaForcada = 0, arcoT = 0, chuvaAntes = 0, secura = 0, geada = 0;
const _qs = new URLSearchParams(location.search);
// ?estacao=inverno e ?clima=geada servem para testar
let estacao = ['primavera', 'verao', 'outono', 'inverno'].includes(_qs.get('estacao')) ? _qs.get('estacao') : estacaoDe(new Date(), dados.hem);
if (['sol', 'nublado', 'chuva', 'neblina', 'seca', 'geada'].includes(_qs.get('clima'))) { clima = _qs.get('clima'); proxClima = 400; secura = +(clima === 'seca'); geada = +(clima === 'geada'); }
const RAIO_ASPERSOR = 2;
const dirSol = V(0, 1, 0), dirLua = V(0, -1, 0);
const VEL_CRESC = 1;
const TAM = 1.55;
const RAIO_PORTE = { p: 0.3, m: 0.45, a: 1.1 };
const plantas = [], decors = [], geodos = [], bichos = [];
let novasOffline = [];

/* =========================================================
   Plantas
   ========================================================= */
const texGota = texturaCanvas(g => {
  g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(32, 32, 30, 0, TAU); g.fill();
  g.fillStyle = '#3d8fd6'; g.beginPath(); g.moveTo(32, 12); g.bezierCurveTo(44, 28, 46, 34, 46, 38); g.arc(32, 38, 14, 0, Math.PI); g.bezierCurveTo(18, 34, 20, 28, 32, 12); g.fill();
});
const matGota = new THREE.SpriteMaterial({ map: texGota, depthTest: false, transparent: true });
class Planta {
  constructor(d) {
    this.d = d; this.e = ESP[d.e]; this.m = modeloPlanta(d.e, d.s); this.vivo = true;
    this.corBase = (this.m.corFlor || this.e.cor).toLowerCase();
    this.gen = temGenetica(this.e) ? (d.gen || (d.gen = genomaSelvagem(this.corBase, aleat(d.s * 7 + 17)))) : null;
    this.fen = this.gen ? fenotipo(this.gen) : null;
    this.T = TAM * (this.fen ? this.fen.tam : 1);
    const G = this.G = new THREE.Group();
    G.position.set(d.x, this.e.agua ? NIVEL + 0.006 : hTerreno(d.x, d.z) - 0.01, d.z);
    G.rotation.y = (d.s % 997) / 997 * TAU;
    this.base = new THREE.Group(); this.base.scale.setScalar(this.T); G.add(this.base);
    this.broto = new THREE.Mesh(GEO_BROTO, MAT.veg); this.broto.castShadow = true;
    this.planta = new THREE.Mesh(this.m.planta, MAT.veg); this.planta.castShadow = true; this.planta.receiveShadow = true;
    this.flor = new THREE.Mesh(this.m.flor, d.e === 'cerejeira' && estacao === 'outono' ? MAT_OUTONO : this.m.matFlor || MAT.veg); this.flor.castShadow = true;
    this.flor.rotation.order = 'YXZ'; this.flor.rotation.x = this.m.inclina;
    if (this.fen) {
      if (this.fen.cor !== this.corBase || this.fen.brilha) this.flor.material = matRecolor(this.corBase, this.fen.cor, this.fen.brilha);
      if (this.fen.dobrada) { const d2 = new THREE.Mesh(this.m.flor, this.flor.material); d2.scale.setScalar(0.74); d2.rotation.y = 0.35; d2.position.y = 0.012; this.flor.add(d2); }
    }
    this.base.add(this.broto, this.planta, this.flor);
    if (!this.e.agua) {
      this.monte = new THREE.Mesh(GEO_MONTE, MAT.monte); this.monte.rotation.x = -Math.PI / 2; this.monte.position.y = 0.025; this.monte.receiveShadow = true;
      G.add(this.monte);
    }
    this.hit = new THREE.Mesh(GEO.hit, MAT.hit);
    this.hit.scale.setScalar(this.m.hitR * this.T); this.hit.position.y = this.m.hitY * this.T;
    this.hit.userData = { tipo: 'planta', obj: this };
    G.add(this.hit);
    scene.add(G); G.updateMatrixWorld(true);
    this.fase = Math.random() * TAU; this.pulo = 0; this.gVis = -1; this.gota = null; this.sp = 1;
    this.visual();
  }
  visual() {
    const g = this.d.g; this.gVis = g;
    const sb = g < 0.3 ? suave(g / 0.05) * (1 - suave((g - 0.16) / 0.1)) : 0;
    this.broto.visible = sb > 0.01; this.broto.scale.setScalar(Math.max(sb, 0.001));
    const sp = this.sp = g < 0.1 ? 0 : 0.12 + 0.88 * easeOut((g - 0.1) / 0.62);
    this.planta.visible = sp > 0.005; this.planta.scale.setScalar(Math.max(sp, 0.001));
    const b = g < 0.72 ? 0 : easeBack((g - 0.72) / 0.28);
    this.flor.visible = b > 0.005; this.flor.scale.setScalar(Math.max(b * sp, 0.001));
    this.flor.position.copy(this.m.florPos).multiplyScalar(sp);
    if (this.monte) { const mv = 1 - suave((g - 0.3) / 0.3); this.monte.visible = mv > 0.01; this.monte.scale.setScalar(Math.max(mv, 0.001)); }
  }
  cabeca(out) { return this.flor.getWorldPosition(out); }
  atualiza(dt, t) {
    const d = this.d;
    if (d.m) { this.atualizaSeca(dt, t); return; }
    if (d.g < 1) {
      d.g = Math.min(1, d.g + dt * taxaCresc(this) * (d.a > 0.02 ? 1 : 0.35));
      if (d.g >= 1 && !d.f) floresceu(this);
    }
    if (Math.abs(d.g - this.gVis) > 0.0008) this.visual();
    d.a = Math.max(0, d.a - dt * evaporacao(clima) / 1500);
    if (chuva > 0.35) d.a = Math.min(1, d.a + dt * 0.12 * chuva);
    if (this.e.agua) d.a = 1;
    const h0 = d.h ?? 1;
    const guardada = curupiraPerto(this);
    d.h = passoSaude({ a: d.a, h: h0 }, dt, { clima: guardada || (this.e.resisteSeca && clima === 'seca') ? 'sol' : clima, sensivel: !!this.e.sensivel, protegida: protegida(this) });
    if (d.h <= 0) { secou(this); return; }
    let sx = this.T, sy = this.T;
    if (this.pulo > 0) {
      this.pulo = Math.max(0, this.pulo - dt * 1.4);
      const w = Math.sin((1 - this.pulo) * 20) * 0.1 * this.pulo;
      sy = this.T * (1 + w); sx = this.T * (1 - w * 0.6);
    }
    const murcha = 1 - suave(d.h / 0.6);
    this.base.scale.set(sx, sy * (1 - murcha * 0.18), sx);
    const amp = (this.m.arvore ? 0.012 : 0.035) * vento;
    this.base.rotation.x = Math.sin(t * 1.3 + this.fase) * amp + (this.m.arvore ? 0 : murcha * 0.45);
    this.base.rotation.z = Math.cos(t * 1.05 + this.fase * 1.7) * amp;
    if (this.m.girassol && d.g > 0.72) {
      const dia = dirSol.y > 0.02;
      const alvo = dia ? Math.atan2(dirSol.x, dirSol.z) - this.G.rotation.y : 0;
      this.flor.rotation.y += angDif(this.flor.rotation.y, alvo) * Math.min(1, dt * 0.25);
      this.flor.rotation.x += ((dia ? -0.3 - dirSol.y * 0.4 : 0.45) - this.flor.rotation.x) * Math.min(1, dt * 0.25);
    }
    if (this.m.arvore && d.g >= 1 && Math.random() < dt * 1.1) {
      const c = this.cabeca(_pv);
      const x = c.x + rnd(-1, 1) * TAM, z = c.z + rnd(-1, 1) * TAM;
      emite(SN, { x, y: c.y + rnd(-0.3, 0.5), z, vx: rnd(-0.2, 0.2), vy: -0.15, vz: rnd(-0.2, 0.2), grav: 0.25, arrasto: 1.2, onda: 0.9 * vento, vida: 7, tam: 0.075,
        cor: lin(d.e === 'ipe' ? escolhe(['#ffd84a', '#f4c20f']) : estacao === 'outono' ? escolhe(['#d9822b', '#c4502a', '#e0a23a']) : escolhe(['#f9c9da', '#f6b3c9', '#ffffff'])), piso: hTerreno(x, z) + 0.03, sai: 0.25 });
    }
    const luz = this.m.emissivo || (this.fen && this.fen.brilha && this.fen.cor);
    if (luz && noite > 0.5 && d.g > 0.75 && Math.random() < dt * 0.9) {
      const c = this.cabeca(_pv);
      emite(SA, { x: c.x + rnd(-0.15, 0.15), y: c.y + 0.1, z: c.z + rnd(-0.15, 0.15), vy: 0.12, onda: 0.2, arrasto: 0.3, vida: 3, tam: 0.05, cor: lin(luz), forca: 3, pisca: 4 });
    }
    if (ferramenta === 'regar' && d.a < 0.3 && (d.g < 1 || secura > 0.3)) {
      if (!this.gota) { this.gota = new THREE.Sprite(matGota); this.gota.scale.setScalar(0.3); this.G.add(this.gota); }
      this.gota.visible = true;
      this.gota.position.y = (this.m.hitY * 2 * this.sp + 0.25) * this.T + Math.sin(t * 3 + this.fase) * 0.04;
    } else if (this.gota) this.gota.visible = false;
  }
  // Planta seca: fica marrom e caída até virar adubo
  pintaSeca() {
    this.planta.material = MAT_SECA; this.flor.traverse(o => { o.material = MAT_SECA; });
    this.base.rotation.set(0.5, 0, 0.15); this.base.scale.set(this.T, this.T * 0.75, this.T);
    if (this.gota) this.gota.visible = false;
  }
  atualizaSeca() { if (this.planta.material !== MAT_SECA) this.pintaSeca(); }
  remove() { this.vivo = false; scene.remove(this.G); }
}
const MAT_OUTONO = MAT.veg.clone(); MAT_OUTONO.color = lin('#ffa04a').clone();
const MAT_SECA = new THREE.MeshStandardMaterial({ color: lin('#8a6a45'), roughness: 0.95, side: THREE.DoubleSide });
const _pv = V();
function temGenetica(e) { return !e.semFlor && e.id !== 'dente'; }
// Material que troca a cor das pétalas pela cor herdada, mantendo luz e sombra do modelo
const _recolor = new Map();
function matRecolor(base, alvo, brilha) {
  const k = base + alvo + brilha;
  let m = _recolor.get(k);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  if (brilha) { m.emissive = lin(alvo).clone(); m.emissiveIntensity = 0.4; matsBrilho.push(m); }
  const uB = { value: lin(base).clone() }, uA = { value: lin(alvo).clone() };
  m.onBeforeCompile = sh => {
    sh.uniforms.uBase = uB; sh.uniforms.uAlvo = uA;
    sh.fragmentShader = 'uniform vec3 uBase; uniform vec3 uAlvo;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 vc = diffuseColor.rgb;
        float w = 1.0 - smoothstep(0.12, 0.3, distance(normalize(vc + 0.02), normalize(uBase + 0.02)));
        float lb = dot(uBase, vec3(0.3, 0.59, 0.11)) + 0.01, lv = dot(vc, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(vc, min(uAlvo * (lv / lb), vec3(1.2)), w); }`);
  };
  m.customProgramCacheKey = () => 'recolor';
  _recolor.set(k, m);
  return m;
}
// Polinização: o bicho leva o pólen da última flor e às vezes cruza com a próxima da mesma espécie
let ultAvisoPol = -99, polenMao = null;
const limiteSementes = () => valorFerramenta('cesto', dados.ferr.cesto);
function novaSemente(mae, genPai) {
  const taxa = habilidade('mariposa') && noite > 0.5 ? MUTACAO * 3 : MUTACAO;
  const g = cruza(mae.gen, genPai, Math.random, taxa), sem = { e: mae.d.e, g, base: mae.corBase };
  dados.sementes.push(sem);
  explode(mae.cabeca(V()), ['#fff3a0', '#ffd84a', '#ffffff'], 10, { vel: 0.4, vida: 1, tam: 0.06, grav: -0.2, forca: 2.5 });
  if (!$('bandeja').hidden && ferramenta === 'semear') abreBandeja('semear');
  salvar();
  return sem;
}
function poliniza(b, p) {
  if (!p || !p.gen || p.d.m || p.d.g < 1) return;
  const pol = b.polen;
  b.polen = { e: p.d.e, gen: p.gen, p };
  if (!pol || pol.e !== p.d.e || pol.p === p || !pol.p.vivo) return;
  if (Math.random() > 0.35 || dados.sementes.length >= limiteSementes()) return;
  const sem = novaSemente(p, pol.gen);
  if (comecou && U.tempo.value - ultAvisoPol > 25) {
    ultAvisoPol = U.tempo.value;
    const v = VIS[b.sub] || VIS[b.tipo];
    aviso('Polinização', (v ? v.nome : 'Um bicho') + ' cruzou ' + p.e.nome.toLowerCase() + ' · semente nova', iconeEspecie(p.d.e, fenotipo(sem.g).cor));
  }
}
function taxaCresc(p) { return VEL_CRESC * (ILHA.nativas.includes(p.e.id) ? 1.5 : 1) * fatorEstacao(p.e.prefere, estacao) * (p.d.ad ? 2 : 1) / (p.e.min * 60); }
function protegida(p) {
  if (clima !== 'geada') return false;
  return decors.some(o => o.luz && o.aceso && Math.hypot(o.d.x - p.d.x, o.d.z - p.d.z) < 1.8);
}
function perto(o, p, r) { return Math.hypot(o.d.x - p.d.x, o.d.z - p.d.z) < r; }
function temAspersor(p) { return decors.some(o => o.d.t === 'aspersor' && perto(o, p, RAIO_ASPERSOR)); }
function secou(p) {
  p.d.m = 1; p.d.h = 0; p.pintaSeca();
  explode(p.G.position.clone().add(V(0, 0.2, 0)), ['#8a6a45', '#a88a5c'], 8, { vel: 0.4, vida: 0.9, tam: 0.06, grav: 1.5, forca: 1 });
  aviso(clima === 'geada' ? 'A geada queimou' : 'A seca levou', p.e.nome + ' · toque nela para virar adubo', iconeEspecie(p.e.id));
  salvar();
}
function colher(p) {
  const e = p.e, r = colhe(e.id, e.desb, e.min, hora, valorFerramenta('tesoura', dados.ferr.tesoura), Math.random);
  dados.petalas += r.petalas; dados.cesta = soma(dados.cesta, r.itens);
  const c = p.cabeca(V());
  explode(c, ['#f7b6c8', '#ffd84a', '#ffffff'], 16, { vel: 0.7, vida: 1.1, tam: 0.07, grav: 0.6 });
  p.d.g = p.m.arvore ? 0.86 : 0.8; p.d.f = false; p.visual(); p.pulo = 1;
  Som.desbloqueio();
  const partes = Object.entries(r.itens).map(([i, n]) => n + ' ' + ITENS[i].nome.toLowerCase());
  aviso(r.dobro ? 'Colheita em dobro' : 'Colheita', '+' + r.petalas + ' pétalas' + (partes.length ? ' · ' + partes.join(' · ') : ''), iconePetala());
  atualizaPetalas(); salvar();
}
function iconePetala() { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c4 3 6 7 6 10a6 6 0 0 1-12 0c0-3 2-7 6-10z" fill="#f59ab8"/><path d="M12 6c2 2.5 3 5 3 7" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".7"/></svg>'; }
function atualizaPetalas() { $('nPetalas').textContent = dados.petalas; }
function viraAdubo(p) {
  removePlanta(p);
  dados.adubo = (dados.adubo || 0) + 1;
  aviso('Virou adubo', 'Você tem ' + dados.adubo + (dados.adubo === 1 ? ' adubo' : ' adubos'), iconeAdubo());
  salvar();
}
function floresceu(p, silencioso) {
  p.d.f = true;
  restaura(p, silencioso);
  if (p.fen) {
    const k = chaveFenotipo(p.fen), lista = dados.fenos[p.d.e] || (dados.fenos[p.d.e] = []);
    if (!lista.includes(k)) {
      lista.push(k);
      const desc = descreve(p.fen, p.corBase);
      if (desc && !silencioso) setTimeout(() => aviso('Variedade nova', p.e.nome + ' ' + desc, iconeEspecie(p.d.e, p.fen.cor)), 1500);
    }
  }
  dados.floridas++;
  dados.espFlor[p.d.e] = (dados.espFlor[p.d.e] || 0) + 1;
  if (!silencioso) {
    const c = p.cabeca(V());
    explode(c, [p.e.cor, '#ffffff', '#fff3b0'], 18, { vel: 0.9, vida: 1.3, tam: 0.1, grav: 0.4 });
    Som.floresce(p.e.nota);
    aviso('Floresceu', p.e.nome, iconeEspecie(p.e.id));
    p.pulo = 1;
  }
  verificaDesbloqueios(silencioso);
}
function verificaDesbloqueios(silencioso) {
  for (const e of ESPECIES) if (e.desb <= dados.floridas && !dados.liberadas.includes(e.id)) {
    dados.liberadas.push(e.id);
    if (silencioso) novasOffline.push(e.nome);
    else setTimeout(() => { aviso('Nova semente', e.nome, iconeEspecie(e.id)); Som.desbloqueio(); if (!$('bandeja').hidden && ferramenta === 'semear') abreBandeja('semear'); }, 1100);
  }
}
function criaPlanta(e, x, z, g = 0, a = 0.6, gen) {
  const d = { e, x: +x.toFixed(3), z: +z.toFixed(3), g, a, s: (Math.random() * 1e6) | 0, f: false };
  if (gen) d.gen = gen;
  const p = new Planta(d);
  plantas.push(p);
  return p;
}
function removePlanta(p) {
  p.remove();
  plantas.splice(plantas.indexOf(p), 1);
  explode(V(p.d.x, p.G.position.y + 0.1, p.d.z), ['#7a5a3c', '#5f8f3c', '#a88a5c'], 14, { normal: true, vel: 0.9, vida: 0.9, tam: 0.07, grav: 3, forca: 1 });
}
function soprarDente(p) {
  const c = p.cabeca(V());
  for (let i = 0; i < 36; i++) {
    const a = Math.random() * TAU;
    emite(SN, { x: c.x, y: c.y, z: c.z, vx: Math.cos(a) * rnd(0.2, 0.7) + 0.4, vy: rnd(0.3, 0.9), vz: Math.sin(a) * rnd(0.2, 0.7), grav: -0.05, arrasto: 0.5, onda: 1.1, vida: rnd(3.5, 6), tam: 0.06, cor: lin('#f7f7f2'), sai: 0.3 });
  }
  Som.sopro();
  p.d.g = 0.62; p.visual();
  let nascidas = 0;
  const dentes = plantas.filter(q => q.d.e === 'dente').length;
  for (let i = 0; i < 12 && nascidas < 2 && dentes + nascidas < 12 && plantas.length < LIMITE_PLANTAS; i++) {
    const a = Math.random() * TAU, r = rnd(0.7, 1.8), x = p.d.x + Math.cos(a) * r, z = p.d.z + Math.sin(a) * r;
    if (!checaLugar(x, z, RAIO_PORTE.p, false)) { const q = criaPlanta('dente', x, z, 0.02, 0.4); q.pulo = 1; nascidas++; }
  }
  if (nascidas) setTimeout(() => aviso('O vento levou as sementes', nascidas === 1 ? 'Nasceu uma muda nova' : 'Nasceram ' + nascidas + ' mudas novas', iconeEspecie('dente')), 1200);
}

/* =========================================================
   Decoração
   ========================================================= */
class Decor {
  constructor(d) {
    this.d = d; this.vivo = true;
    const G = this.G = new THREE.Group();
    G.position.set(d.x, hTerreno(d.x, d.z) - 0.01, d.z); G.rotation.y = d.r || 0;
    if (d.t === 'cristal') {
      const m = modeloCristal(d.c);
      if (m.base) { const b = new THREE.Mesh(m.base, MAT.solido); b.castShadow = b.receiveShadow = true; G.add(b); }
      this.cris = new THREE.Mesh(m.cristal, matCristal(CRI[d.c])); this.cris.castShadow = true; G.add(this.cris);
      this.raio = 0.32; this.hitR = 0.34; this.hitY = 0.18; this.alt = m.altura;
    } else {
      const m = this.m = modeloDecor(d.t);
      const b = new THREE.Mesh(m.base, MAT.solido); b.castShadow = b.receiveShadow = true; G.add(b);
      if (m.luz) {
        this.aceso = d.aceso !== false; this.luz = new THREE.Mesh(m.luz, this.aceso ? MAT_LANT_ACESA : MAT_LANT_APAGADA); G.add(this.luz);
        this.poca = new THREE.Mesh(geoPocaLuz(d.x, d.z), matPocaLuz); this.poca.renderOrder = 1; this.poca.visible = this.aceso; scene.add(this.poca);
      }
      if (m.cabeca) { this.cabeca = new THREE.Mesh(m.cabeca, MAT_BRILHOSO); this.cabeca.position.copy(m.pivo); this.cabeca.castShadow = true; G.add(this.cabeca); this.borrifo = rnd(2, 6); }
      if (m.tubos) { this.tubos = new THREE.Mesh(m.tubos, MAT.metal); this.tubos.position.copy(m.pivo); this.tubos.castShadow = true; G.add(this.tubos); }
      this.raio = DEC[d.t].raio; this.hitR = m.hitR; this.hitY = m.hitY;
    }
    this.hit = new THREE.Mesh(GEO.hit, MAT.hit);
    this.hit.scale.setScalar(this.hitR); this.hit.position.y = this.hitY;
    this.hit.userData = { tipo: 'decor', obj: this };
    G.add(this.hit);
    scene.add(G); G.updateMatrixWorld(true);
    this.fase = Math.random() * TAU; this.pulo = 0; this.toca = 0;
  }
  get nome() { return this.d.t === 'cristal' ? CRI[this.d.c].nome : DEC[this.d.t].nome; }
  atualiza(dt, t) {
    if (this.tubos) {
      this.tubos.rotation.z = Math.sin(t * 1.7 + this.fase) * 0.06 * vento + this.toca * Math.sin(t * 9) * 0.25;
      this.tubos.rotation.x = Math.cos(t * 1.3 + this.fase) * 0.05 * vento;
      this.toca = Math.max(0, this.toca - dt * 0.7);
      if (Math.random() < dt * 0.05 * vento * vento) Som.sino(0.45);
    }
    if (this.cabeca) this.rega(dt);
    if (this.pulo > 0) {
      this.pulo = Math.max(0, this.pulo - dt * 1.8);
      const w = Math.sin((1 - this.pulo) * 18) * 0.07 * this.pulo;
      this.G.scale.set(1 - w * 0.5, 1 + w, 1 - w * 0.5);
    }
    if (this.cris && Math.random() < dt * (0.15 + noite * 0.6)) {
      const c = CRI[this.d.c];
      emite(SA, { x: this.d.x + rnd(-0.15, 0.15), y: this.G.position.y + rnd(0.08, this.alt), z: this.d.z + rnd(-0.15, 0.15), vy: 0.05, vida: 0.9, tam: rnd(0.08, 0.16), cor: lin(c.brilho), forca: 2.5, arrasto: 1, sai: 0.6 });
    }
  }
  // Regador automático: quando alguma planta em volta fica com sede, gira e borrifa
  rega(dt) {
    this.borrifo -= dt;
    const gira = this.borrifo < 0 && this.borrifo > -2.5;
    this.cabeca.rotation.y += dt * (gira ? 7 : 0.3);
    if (gira) {
      if (Math.random() < dt * 40) {
        const a = this.cabeca.rotation.y + rnd(-0.3, 0.3), v = rnd(1.2, 2);
        emite(SN, { x: this.d.x, y: this.G.position.y + 0.5, z: this.d.z, vx: Math.cos(a) * v, vy: rnd(0.8, 1.4), vz: Math.sin(a) * v, grav: 4, arrasto: 0.4, vida: 0.9, tam: 0.04, cor: lin('#a9dcf5'), forca: 1.3, sai: 0.3 });
      }
    } else if (this.borrifo <= -2.5) {
      this.borrifo = 3 + Math.random() * 3;
    }
    if (this.borrifo > 0 && this.borrifo < 0.1) {
      let sede = false;
      for (const p of plantas) if (!p.d.m && perto(this, p, RAIO_ASPERSOR) && p.d.a < 0.5) { p.d.a = 1; sede = true; }
      if (!sede) this.borrifo = 3 + Math.random() * 3;
    }
  }
  remove() { this.vivo = false; scene.remove(this.G); if (this.poca) { scene.remove(this.poca); this.poca.geometry.dispose(); } }
  acende(on) { this.aceso = on; this.d.aceso = on; this.luz.material = on ? MAT_LANT_ACESA : MAT_LANT_APAGADA; this.poca.visible = on; }
}
function criaDecor(d) { const o = new Decor(d); decors.push(o); return o; }
function removeDecor(o) {
  o.remove(); decors.splice(decors.indexOf(o), 1);
  explode(V(o.d.x, o.G.position.y + 0.15, o.d.z), ['#a8a397', '#ffffff'], 12, { normal: true, vel: 0.8, vida: 0.8, tam: 0.07, grav: 2.5, forca: 1 });
}
function cristaisLivres(id) { return (dados.cristais[id] || 0) - decors.filter(o => o.d.t === 'cristal' && o.d.c === id).length; }

/* =========================================================
   Geodos: cristais brotando da terra
   ========================================================= */
const matBrilhoGeodo = new THREE.MeshStandardMaterial({ color: lin('#efe6ff'), emissive: lin('#c9a8ff').clone(), emissiveIntensity: 2.4, roughness: 0.2, flatShading: true });
const feixeMat = new THREE.ShaderMaterial({
  uniforms: { uTempo: U.tempo, uCor: { value: lin('#dccaff').clone() } },
  vertexShader: VERT_UV,
  fragmentShader: `uniform float uTempo; uniform vec3 uCor; varying vec2 vUv;
    void main(){ float a = pow(1.0 - vUv.y, 1.6) * (0.55 + 0.45 * sin(uTempo * 3.0 + vUv.x * 12.566)); gl_FragColor = vec4(uCor * 1.8, a * 0.32); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
});
const GEO_FENDA = (() => {
  const k = new Kit();
  k.add(new THREE.CircleGeometry(0.2, 9), '#2a2230', M(0, 0.02, 0, -Math.PI / 2, 0, 0));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const g = deforma(GEO.dodeca.clone(), 0.2, i); k.add(g, pedraCor('#8a857c', 0.25), M(Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.22, 0, a, 0, 0.07, 0.04, 0.06), true); g.dispose(); }
  return k.build();
})();
const GEO_LASCAS = (() => {
  const k = new Kit(), cone = new THREE.ConeGeometry(0.035, 0.16, 6);
  [[0, 0.06, 0, 0.15, 0], [0.06, 0.04, 0.03, -0.5, 0.4], [-0.05, 0.04, -0.02, 0.5, -0.5]].forEach(([x, y, z, rz, rx]) => k.add(cone, '#ffffff', M(x, y, z, rx, 0, rz), true));
  cone.dispose(); return k.build();
})();
const GEO_FEIXE = new THREE.CylinderGeometry(0.06, 0.17, 1.2, 14, 1, true);
class Geodo {
  constructor(x, z) {
    this.x = x; this.z = z;
    const G = this.G = new THREE.Group(); G.position.set(x, hTerreno(x, z) - 0.01, z);
    const f = new THREE.Mesh(GEO_FENDA, MAT.solido); f.receiveShadow = true; G.add(f);
    this.lascas = new THREE.Mesh(GEO_LASCAS, matBrilhoGeodo); G.add(this.lascas);
    this.feixe = new THREE.Mesh(GEO_FEIXE, feixeMat); this.feixe.position.y = 0.62; G.add(this.feixe);
    this.hit = new THREE.Mesh(GEO.hit, MAT.hit); this.hit.scale.setScalar(0.5); this.hit.position.y = 0.25;
    this.hit.userData = { tipo: 'geodo', obj: this }; G.add(this.hit);
    scene.add(G); G.updateMatrixWorld(true);
    this.fase = Math.random() * TAU; this.cavando = -1;
  }
  atualiza(dt, t) {
    if (this.cavando >= 0) {
      this.cavando += dt;
      const k = this.cavando / 0.9;
      this.lascas.position.y = easeOut(k) * 0.5; this.lascas.rotation.y += dt * 10;
      this.lascas.scale.setScalar(1 + k * 0.6);
      this.feixe.scale.set(1 + k * 2, 1 + k, 1 + k * 2);
      if (k >= 1) { this.remove(); return; }
      return;
    }
    this.lascas.position.y = Math.sin(t * 2 + this.fase) * 0.02;
    this.lascas.rotation.y += dt * 0.4;
    if (Math.random() < dt * 3) emite(SA, { x: this.x + rnd(-0.2, 0.2), y: this.G.position.y + rnd(0.05, 0.3), z: this.z + rnd(-0.2, 0.2), vy: rnd(0.2, 0.5), vida: 1.2, tam: rnd(0.07, 0.13), cor: lin('#e4d4ff'), forca: 2.5, arrasto: 0.8 });
  }
  remove() { scene.remove(this.G); const i = geodos.indexOf(this); if (i >= 0) geodos.splice(i, 1); }
}
function novoGeodo() {
  if (geodos.length >= 2) return false;
  for (let i = 0; i < 60; i++) {
    const th = Math.random() * TAU, r = Math.sqrt(Math.random()) * (raioIlha(th) - 1.1);
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    if (!checaLugar(x, z, 0.35, false)) { geodos.push(new Geodo(x, z)); return true; }
  }
  return false;
}
function sorteiaCristal() {
  if (!Object.keys(dados.cristais).length) return 'ametista';
  let x = Math.random() * 100, rar = 'comum';
  for (const k in PESO_RAR) { x -= PESO_RAR[k]; if (x <= 0) { rar = k; break; } }
  const lista = CRISTAIS.filter(c => c.rar === rar), novos = lista.filter(c => !dados.cristais[c.id]);
  return (novos.length && Math.random() < 0.6 ? escolhe(novos) : escolhe(lista)).id;
}
function cavaGeodo(g) {
  if (g.cavando >= 0) return;
  g.cavando = 0;
  const id = sorteiaCristal(), c = CRI[id];
  const novo = !dados.cristais[id];
  dados.cristais[id] = (dados.cristais[id] || 0) + 1;
  const p = V(g.x, g.G.position.y + 0.3, g.z);
  explode(p, [c.brilho, '#ffffff', c.cor], 40, { vel: 1.6, vida: 1.6, tam: 0.12, grav: 0.8, forca: 3 });
  Som.achado(); setTimeout(() => Som.tigela(c), 450);
  salvar();
  setTimeout(() => mostraAchado(id, novo), 750);
}

/* =========================================================
   Lugar livre?
   ========================================================= */
const LIMITE_PLANTAS = 70;
function checaLugar(x, z, raio, agua, ignora) {
  if (agua) {
    if (Math.hypot(x - LAGO.x, z - LAGO.z) > LAGO.r * 0.62) return 'A vitória-régia precisa ficar no meio do lago.';
  } else {
    if (!dentroDaIlha(x, z, 0.5)) return 'Muito perto da beirada.';
    if (hTerreno(x, z) < NIVEL + 0.05) return 'Aqui é água. Só a vitória-régia nasce no lago.';
    canalCalc(x, z); if (_cd < 0.5) return 'Aqui passa o riacho.';
  }
  for (const p of plantas) if (p !== ignora && Math.hypot(p.d.x - x, p.d.z - z) < (raio + RAIO_PORTE[p.e.porte]) * 0.8) return 'Muito perto de outra planta.';
  for (const o of decors) if (o !== ignora && Math.hypot(o.d.x - x, o.d.z - z) < (raio + o.raio) * 0.8) return 'Já tem uma decoração aqui.';
  for (const g of geodos) if (Math.hypot(g.x - x, g.z - z) < raio + 0.35) return 'Tem algo brilhando aqui. Toque para desenterrar.';
  return null;
}

/* =========================================================
   Visitantes
   ========================================================= */
const MAT_ASA = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.1 });
const MAT_VIDRO = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.45, depthWrite: false });
const MAT_BRILHOSO = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.45 });
const CORES_BORB = {
  azul: { base: '#2f6fe0', borda: '#0e1628', meio: '#6ab4ff' },
  monarca: { base: '#f08a24', borda: '#1a1210', meio: '#f7a64a', veias: true },
  limao: { base: '#f3dc48', borda: '#dcb92a', meio: '#fff38f' },
};
const _geoBicho = {};
function geoCache(chave, fn) { return _geoBicho[chave] || (_geoBicho[chave] = fn()); }
function geoAsaBorb(sub) {
  return geoCache('asa-' + sub, () => {
    const c = CORES_BORB[sub], k = new Kit(), anel = new THREE.RingGeometry(0.001, 1, 20, 5);
    const cor = (lx, ly) => {
      const r = Math.hypot(lx, ly), a = Math.atan2(ly, lx);
      C.copy(lin(c.meio)).lerp(lin(c.base), clamp(r * 1.4 - 0.2, 0, 1));
      if (c.veias && Math.abs(Math.sin(a * 5)) < 0.14 && r > 0.25) C.copy(lin(c.borda));
      if (r > 0.8) C.copy(lin(c.borda));
      if (sub !== 'limao' && r > 0.84 && r < 0.95 && Math.sin(a * 11) > 0.55) C.copy(lin('#ffffff'));
      return C;
    };
    k.add(anel, cor, M(0.1, 0, 0.025, -Math.PI / 2, 0, 0, 0.1, 0.075, 1));
    k.add(anel, cor, M(0.068, 0, -0.045, -Math.PI / 2, 0, 0, 0.072, 0.06, 1));
    anel.dispose();
    return k.build();
  });
}
function geoAsaSimples(len, larg, cor) {
  return geoCache('asaS-' + len + larg + cor, () => {
    const k = new Kit(), anel = new THREE.RingGeometry(0.001, 1, 16, 2);
    k.add(anel, cor, M(len, 0, 0, -Math.PI / 2, 0, 0, len, larg, 1)); anel.dispose();
    return k.build();
  });
}
function par(b, geo, mat, x, y, z) {
  b.asaD = new THREE.Mesh(geo, mat); b.asaE = new THREE.Mesh(geo, mat); b.asaE.scale.x = -1;
  b.asaD.position.set(x, y, z); b.asaE.position.set(-x, y, z);
  b.G.add(b.asaD, b.asaE);
}
const MODELO_BICHO = {
  borboleta(b) {
    const corpo = geoCache('corpoBorb', () => {
      const k = new Kit();
      k.add(GEO.esferaP, '#2a2320', M(0, 0, 0, 0, 0, 0, 0.012, 0.012, 0.07));
      k.add(GEO.esferaP, '#2a2320', M(0, 0.004, 0.07, 0, 0, 0, 0.016));
      tronco(k, V(0.005, 0.01, 0.08), V(0.03, 0.045, 0.13), 0.002, 0.002, '#2a2320', 3);
      tronco(k, V(-0.005, 0.01, 0.08), V(-0.03, 0.045, 0.13), 0.002, 0.002, '#2a2320', 3);
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT.veg));
    par(b, geoAsaBorb(b.sub), MAT_ASA, 0, 0, 0);
    b.escala = 1.8; b.hitR = 0.16;
  },
  abelha(b) {
    const corpo = geoCache('corpoAbelha', () => {
      const k = new Kit();
      k.add(GEO.esfera, (lx, ly, lz) => (Math.floor((lz + 1) * 3.2) % 2) ? lin('#f2c230') : lin('#1c1a17'), M(0, 0, 0, 0, 0, 0, 0.035, 0.034, 0.055));
      k.add(GEO.esferaP, '#1c1a17', M(0, 0.005, 0.055, 0, 0, 0, 0.026));
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT.veg));
    par(b, geoAsaSimples(0.04, 0.02, '#eef4f8'), MAT_VIDRO, 0.01, 0.03, 0.01);
    b.escala = 2; b.hitR = 0.12;
  },
  beijaflor(b) {
    const corpo = geoCache('corpoBF', () => {
      const k = new Kit();
      k.add(GEO.esfera, (lx, ly) => ly > -0.1 ? lin('#2c9e68') : lin('#e8ecef'), M(0, 0, 0, 0, 0, 0, 0.035, 0.035, 0.075));
      k.add(GEO.esfera, '#2a8f5f', M(0, 0.02, 0.07, 0, 0, 0, 0.03));
      k.add(GEO.esferaP, '#d13a4a', M(0, 0.0, 0.085, 0, 0, 0, 0.018));
      tronco(k, V(0, 0.02, 0.095), V(0, 0.012, 0.2), 0.004, 0.0015, '#1c1c1c', 4);
      k.add(GEO.petala, '#1f5e44', M(0, 0, -0.05, 0.2, Math.PI, 0, 0.025, 0.006, 0.05));
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT_BRILHOSO));
    par(b, geoAsaSimples(0.05, 0.018, '#7c8f88'), MAT_VIDRO, 0.02, 0.03, 0.01);
    b.escala = 1.8; b.hitR = 0.14;
  },
  joaninha(b) {
    const corpo = geoCache('joaninha', () => {
      const k = new Kit(), pts = [[0.4, 0.6, 0.3], [-0.4, 0.6, 0.3], [0.45, 0.5, -0.4], [-0.45, 0.5, -0.4], [0, 0.9, -0.1]];
      k.add(new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2), (lx, ly, lz) => {
        for (const [x, y, z] of pts) if (Math.hypot(lx - x, ly - y, lz - z) < 0.3) return lin('#141414');
        return Math.abs(lx) < 0.05 && ly > 0.3 ? lin('#141414') : lin('#d62f2a');
      }, M(0, 0, 0, 0, 0, 0, 0.035, 0.028, 0.042));
      k.add(GEO.esferaP, '#141414', M(0, 0.006, 0.038, 0, 0, 0, 0.018));
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT_BRILHOSO));
    b.escala = 2.4; b.hitR = 0.08;
  },
  sabia(b) {
    const corpo = geoCache('sabia', () => {
      const k = new Kit();
      k.add(GEO.esfera, (lx, ly, lz) => ly > 0.1 ? grad('#6f6150', '#8a7a62', lz * 0.5 + 0.5) : grad('#e39a4e', '#c9742e', -ly), M(0, 0, 0, 0, 0, 0, 0.07, 0.065, 0.11));
      k.add(GEO.esfera, (lx, ly) => ly < -0.4 ? lin('#c9b79a') : lin('#80735f'), M(0, 0.07, 0.09, 0, 0, 0, 0.055));
      const bico = new THREE.ConeGeometry(0.014, 0.05, 6); k.add(bico, '#c9a64a', MY(V(0, 0.065, 0.155), V(0, 0, 1))); bico.dispose();
      k.add(GEO.esferaP, '#101010', M(0.036, 0.085, 0.12, 0, 0, 0, 0.009)); k.add(GEO.esferaP, '#101010', M(-0.036, 0.085, 0.12, 0, 0, 0, 0.009));
      k.add(GEO.caixa, '#5d5040', M(0, 0.02, -0.14, -0.3, 0, 0, 0.05, 0.012, 0.11));
      tronco(k, V(0.02, -0.05, 0), V(0.02, -0.11, 0.01), 0.004, 0.004, '#8a6a4a', 3);
      tronco(k, V(-0.02, -0.05, 0), V(-0.02, -0.11, 0.01), 0.004, 0.004, '#8a6a4a', 3);
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT.solido));
    par(b, geoAsaSimples(0.075, 0.04, '#6a5c48'), MAT.veg, 0.03, 0.04, -0.01);
    b.escala = 1.6; b.hitR = 0.17;
    b.G.children.forEach(c => c.castShadow = true);
  },
  libelula(b) {
    const corpo = geoCache('libelula', () => {
      const k = new Kit();
      tronco(k, V(0, 0, -0.14), V(0, 0, 0.05), 0.005, 0.009, '#2f7bd6', 5);
      k.add(GEO.esferaP, '#2a6cc0', M(0, 0, 0.065, 0, 0, 0, 0.018));
      k.add(GEO.esferaP, '#1d4f8f', M(0, 0.004, 0.09, 0, 0, 0, 0.017));
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT_BRILHOSO));
    const asa = geoAsaSimples(0.05, 0.012, '#dfeaf2');
    par(b, asa, MAT_VIDRO, 0.005, 0.008, 0.07);
    b.asa2D = new THREE.Mesh(asa, MAT_VIDRO); b.asa2E = new THREE.Mesh(asa, MAT_VIDRO); b.asa2E.scale.x = -1;
    b.asa2D.position.set(0.005, 0.008, 0.045); b.asa2E.position.set(-0.005, 0.008, 0.045);
    b.G.add(b.asa2D, b.asa2E);
    b.escala = 1.9; b.hitR = 0.12;
  },
  sapo(b) {
    const corpo = geoCache('sapo', () => {
      const k = new Kit();
      k.add(GEO.esfera, (lx, ly) => ly < -0.35 ? lin('#d9e6a8') : grad('#3f7f2a', '#6db24a', ly * 0.5 + 0.5), M(0, 0, 0, 0, 0, 0, 0.09, 0.062, 0.1));
      for (const s of [-1, 1]) {
        k.add(GEO.esferaP, '#5aa23c', M(s * 0.045, 0.055, 0.055, 0, 0, 0, 0.028));
        k.add(GEO.esferaP, '#111111', M(s * 0.05, 0.065, 0.075, 0, 0, 0, 0.013));
        k.add(GEO.esferaP, '#4d8f33', M(s * 0.075, -0.025, -0.04, 0, 0, 0, 0.045, 0.03, 0.07));
        k.add(GEO.esferaP, '#4d8f33', M(s * 0.06, -0.04, 0.06, 0, 0, 0, 0.02, 0.02, 0.035));
      }
      return k.build();
    });
    b.G.add(new THREE.Mesh(corpo, MAT_BRILHOSO));
    b.papo = new THREE.Mesh(GEO.esferaP, new THREE.MeshStandardMaterial({ color: lin('#e8f0b0'), roughness: 0.3 }));
    b.papo.position.set(0, -0.02, 0.075); b.papo.scale.setScalar(0.03); b.G.add(b.papo);
    b.escala = 1.6; b.hitR = 0.14;
  },
  koi(b) {
    const cores = ['#f06a24', '#e0342a', '#f2b134'], ca = cores[b.n % 3], s = b.n * 3.7 + 1, manchas = b.n % 2 === 0;
    const k = new Kit();
    k.add(GEO.esfera, (lx, ly, lz) => {
      if (ly < -0.35) return lin('#f4f1ea');
      const n = ruido(lx * 3 + s, lz * 4 + s * 2);
      if (manchas && n < -0.5) return lin('#1a1a1a');
      return n > 0.05 ? lin(ca) : lin('#f7f3ec');
    }, M(0, 0, 0, 0, 0, 0, 0.05, 0.04, 0.13));
    k.add(GEO.petala, ca, M(0.04, -0.01, 0.03, 0.3, 1.9, 0, 0.02, 0.004, 0.03));
    k.add(GEO.petala, ca, M(-0.04, -0.01, 0.03, 0.3, -1.9, 0, 0.02, 0.004, 0.03));
    b.G.add(new THREE.Mesh(k.build(), MAT_BRILHOSO));
    const kc = new Kit(); kc.add(GEO.petala, ca, M(0, 0, 0, 0, Math.PI, 0, 0.05, 0.006, 0.035));
    b.cauda = new THREE.Mesh(kc.build(), MAT.veg); b.cauda.position.z = -0.115; b.G.add(b.cauda);
    b.escala = 1.7; b.hitR = 0.14;
  },
};

const _v = V(), _w = V();
function voa(b, alvo, vmax, dt, acel = 2.5) {
  _v.subVectors(alvo, b.pos);
  const dist = _v.length(), vel = Math.min(vmax, dist * 2.2);
  if (dist > 1e-5) _v.multiplyScalar(vel / dist); else _v.set(0, 0, 0);
  b.vel.lerp(_v, Math.min(1, dt * acel));
  b.pos.addScaledVector(b.vel, dt);
  if (Math.hypot(b.vel.x, b.vel.z) > 0.04) { b.yaw += angDif(b.yaw, Math.atan2(b.vel.x, b.vel.z)) * Math.min(1, dt * 6); b.G.rotation.y = b.yaw; }
  return dist;
}
function pontoAr(minY, maxY) {
  const th = Math.random() * TAU, r = Math.sqrt(Math.random()) * 5.2, x = Math.cos(th) * r, z = Math.sin(th) * r;
  return V(x, Math.max(hTerreno(x, z), NIVEL) + rnd(minY, maxY), z);
}
function pontoFora() { const a = Math.random() * TAU; return V(Math.cos(a) * 15, rnd(2, 5), Math.sin(a) * 15); }
function floresAbertas(filtro) { return plantas.filter(p => p.d.g >= 1 && !p.e.semFlor && !p.m.arvore && (!filtro || filtro(p))); }
function margemLago() {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * TAU, r = LAGO.r * rnd(0.7, 0.85), x = LAGO.x + Math.cos(a) * r, z = LAGO.z + Math.sin(a) * r, h = hTerreno(x, z);
    canalCalc(x, z);
    if (h > NIVEL + 0.005 && h < NIVEL + 0.14 && _cd > 0.6) return V(x, h, z);
  }
  return V(LAGO.x - LAGO.r * 0.8, hTerreno(LAGO.x - LAGO.r * 0.8, LAGO.z), LAGO.z);
}
function pontoLago(raio = 0.95) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * raio; return V(LAGO.x + Math.cos(a) * r, NIVEL, LAGO.z + Math.sin(a) * r); }
function poleiros() {
  const lista = [];
  for (const p of plantas) if (p.m.arvore && p.d.g > 0.85) { const c = p.cabeca(V()); c.y += 1.15; lista.push(c); }
  for (const o of decors) if (o.m && o.m.poleiro) lista.push(o.G.localToWorld(o.m.poleiro.clone()));
  for (let i = 0; i < 3; i++) { const q = pontoAr(0, 0); q.y = hTerreno(q.x, q.z); if (q.y > NIVEL + 0.06 && dentroDaIlha(q.x, q.z, 0.8)) { q.chao = true; lista.push(q); } }
  return lista;
}

class Bicho {
  constructor(tipo, sub, n = 0) {
    this.tipo = tipo; this.sub = sub || tipo; this.n = n;
    this.G = new THREE.Group(); this.pos = this.G.position; this.vel = V(); this.alvo = V(); this.tmp = V();
    this.estado = 'voando'; this.t = 0; this.saindo = false; this.morto = false; this.fase = Math.random() * TAU; this.yaw = 0;
    MODELO_BICHO[tipo](this);
    this.G.scale.setScalar(this.escala);
    this.hit = new THREE.Mesh(GEO.hit, MAT.hit); this.hit.scale.setScalar(this.hitR / this.escala * 1.6);
    this.hit.userData = { tipo: 'bicho', obj: this }; this.G.add(this.hit);
    scene.add(this.G);
    COMPORTA[tipo].inicio(this);
  }
  remove() { this.morto = true; scene.remove(this.G); }
}
function asas(b, ang) { if (b.asaD) { b.asaD.rotation.z = ang; b.asaE.rotation.z = -ang; } }
const COMPORTA = {
  borboleta: {
    inicio(b) { b.pos.copy(pontoFora()); b.t = 0; },
    passo(b, dt, t) {
      let abre;
      if (b.saindo) { voa(b, b.fora || (b.fora = pontoFora().multiplyScalar(1.4)), 1.8, dt); abre = 0.5 + 0.5 * Math.sin(t * 16 + b.fase); if (b.pos.length() > 19) b.remove(); }
      else if (b.estado === 'pousada') {
        if (b.flor && b.flor.vivo && b.flor.d.g >= 1) { b.flor.cabeca(b.tmp); b.tmp.y += 0.05; b.pos.lerp(b.tmp, Math.min(1, dt * 8)); } else b.estado = 'voando';
        b.t -= dt; if (b.t <= 0) { b.estado = 'voando'; b.flor = null; b.t = 0; }
        abre = 0.5 + 0.5 * Math.sin(t * 2.4 + b.fase);
      } else {
        b.t -= dt;
        if (b.t <= 0) { const fl = floresAbertas(); b.flor = fl.length && Math.random() < 0.85 ? escolhe(fl) : null; b.t = rnd(5, 10); if (!b.flor) b.alvo.copy(pontoAr(0.5, 1.6)); }
        if (b.flor) { if (!b.flor.vivo) { b.flor = null; b.t = 0; } else { b.flor.cabeca(b.alvo); b.alvo.y += 0.05; } }
        const perto = b.flor ? Math.min(1, b.pos.distanceTo(b.alvo)) : 1;
        b.tmp.copy(b.alvo); b.tmp.y += Math.sin(t * 3 + b.fase) * 0.14 * perto; b.tmp.x += Math.sin(t * 1.3 + b.fase) * 0.2 * perto;
        const d = voa(b, b.tmp, 1.2, dt, 2);
        if (b.flor && d < 0.07) { b.estado = 'pousada'; b.t = rnd(3, 8); poliniza(b, b.flor); }
        abre = 0.5 + 0.5 * Math.sin(t * 16 + b.fase);
      }
      asas(b, 0.12 + abre * 1.15);
    },
    toque(b) { b.estado = 'voando'; b.flor = null; b.alvo.copy(pontoAr(1.2, 2.2)); b.t = rnd(3, 5); b.vel.y += 1.5; },
  },
  abelha: {
    inicio(b) { b.pos.copy(pontoFora()); b.t = 0; },
    passo(b, dt, t) {
      if (b.saindo) { voa(b, b.fora || (b.fora = pontoFora().multiplyScalar(1.4)), 2.2, dt); if (b.pos.length() > 19) b.remove(); }
      else if (b.estado === 'pousada') {
        if (b.flor && b.flor.vivo) { b.flor.cabeca(b.tmp); b.tmp.y += 0.07 + Math.sin(t * 9 + b.fase) * 0.012; b.tmp.x += Math.sin(t * 5 + b.fase) * 0.02; b.pos.lerp(b.tmp, Math.min(1, dt * 6)); }
        b.t -= dt; if (b.t <= 0 || !b.flor || !b.flor.vivo) { b.estado = 'voando'; b.flor = null; b.t = 0; }
      } else {
        b.t -= dt;
        if (b.t <= 0) { const fl = floresAbertas(p => p.e.melifera); const tudo = fl.length ? fl : floresAbertas(); b.flor = tudo.length ? escolhe(tudo) : null; b.t = rnd(3, 6); if (!b.flor) b.alvo.copy(pontoAr(0.4, 1.2)); }
        if (b.flor) { if (!b.flor.vivo) { b.flor = null; b.t = 0; } else { b.flor.cabeca(b.alvo); b.alvo.y += 0.07; } }
        b.tmp.copy(b.alvo); b.tmp.y += Math.sin(t * 7 + b.fase) * 0.05;
        const d = voa(b, b.tmp, 1.7, dt, 3);
        if (b.flor && d < 0.06) { b.estado = 'pousada'; b.t = rnd(1.5, 3.5); poliniza(b, b.flor); }
      }
      asas(b, 0.4 + Math.sin(t * 95 + b.fase) * 0.5);
    },
    toque(b) { Som.zumbido(); b.estado = 'voando'; b.flor = null; b.alvo.copy(pontoAr(0.8, 1.8)); b.t = rnd(2, 3); },
  },
  beijaflor: {
    inicio(b) { b.pos.copy(pontoFora()); b.visitas = 0; b.t = 0; },
    passo(b, dt, t) {
      if (b.saindo) { voa(b, b.fora || (b.fora = pontoFora().multiplyScalar(1.4)), 4, dt, 4); if (b.pos.length() > 19) b.remove(); }
      else if (b.estado === 'pairando') {
        b.tmp.copy(b.alvo); b.tmp.y += Math.sin(t * 6) * 0.015; b.pos.lerp(b.tmp, Math.min(1, dt * 5));
        if (b.flor && b.flor.vivo) { b.flor.cabeca(_w); b.yaw += angDif(b.yaw, Math.atan2(_w.x - b.pos.x, _w.z - b.pos.z)) * Math.min(1, dt * 8); b.G.rotation.y = b.yaw; }
        b.t -= dt;
        if (b.t <= 0) { b.estado = 'voando'; b.flor = null; b.visitas++; if (b.visitas > 5) b.saindo = true; }
      } else {
        if (!b.flor || !b.flor.vivo) {
          const fl = floresAbertas(p => p.e.tubular); const tudo = fl.length ? fl : floresAbertas();
          if (!tudo.length) { b.saindo = true; return; }
          b.flor = escolhe(tudo);
        }
        b.flor.cabeca(b.alvo);
        _w.set(b.alvo.x, 0, b.alvo.z); if (_w.lengthSq() < 0.01) _w.set(0, 0, 1); _w.normalize();
        b.alvo.addScaledVector(_w, 0.2); b.alvo.y += 0.03;
        if (voa(b, b.alvo, 3.4, dt, 4) < 0.05) { b.estado = 'pairando'; b.t = rnd(1.2, 2.2); Som.piu(1.6); poliniza(b, b.flor); }
      }
      asas(b, 0.6 + Math.sin(t * 80) * 0.9);
    },
    toque(b) { Som.piu(1.8); b.estado = 'voando'; b.flor = null; b.visitas += 2; if (b.visitas > 5) b.saindo = true; },
  },
  joaninha: {
    inicio(b) {
      const base = plantas.filter(p => !p.e.agua);
      const p = base.length ? escolhe(base) : null;
      const x = p ? p.d.x + rnd(-0.3, 0.3) : rnd(-2, 2), z = p ? p.d.z + rnd(-0.3, 0.3) : rnd(-2, 2);
      b.pos.set(x, hTerreno(x, z) + 0.005, z); b.dir = Math.random() * TAU; b.pausa = 0; b.pulo = 0;
      b.G.scale.setScalar(0.001); b.cresce = 0;
    },
    passo(b, dt) {
      b.cresce = Math.min(1, b.cresce + dt * 2);
      if (b.saindo) { b.pos.y += dt * 0.9; b.G.scale.setScalar(b.escala * Math.max(0.001, 1 - (b.sobe = (b.sobe || 0) + dt * 0.6))); if (b.sobe >= 1) b.remove(); return; }
      b.G.scale.setScalar(b.escala * b.cresce);
      if (b.pausa > 0) b.pausa -= dt;
      else {
        b.dir += (Math.random() - 0.5) * dt * 4;
        const nx = b.pos.x + Math.sin(b.dir) * 0.07 * dt, nz = b.pos.z + Math.cos(b.dir) * 0.07 * dt;
        if (!dentroDaIlha(nx, nz, 0.8) || hTerreno(nx, nz) < NIVEL + 0.05) b.dir += Math.PI * 0.7;
        else { b.pos.x = nx; b.pos.z = nz; }
        if (Math.random() < dt * 0.15) b.pausa = rnd(1, 3);
      }
      b.pulo = Math.max(0, b.pulo - dt * 2.5);
      b.pos.y = hTerreno(b.pos.x, b.pos.z) + 0.005 + Math.sin(b.pulo * Math.PI) * 0.25;
      b.yaw += angDif(b.yaw, b.dir) * Math.min(1, dt * 5); b.G.rotation.y = b.yaw;
    },
    toque(b) { b.pulo = 1; b.dir += Math.PI; },
  },
  sabia: {
    inicio(b) { b.pos.copy(pontoFora()); b.poleiro = null; b.canto = rnd(3, 8); b.t = 0; },
    passo(b, dt, t) {
      if (b.saindo) { b.estado = 'voando'; voa(b, b.fora || (b.fora = pontoFora().multiplyScalar(1.4)), 3, dt); asas(b, 0.2 + Math.sin(t * 22) * 0.9); if (b.pos.length() > 19) b.remove(); return; }
      if (b.estado === 'pousado') {
        b.pos.copy(b.poleiro).y += 0.15;
        b.G.rotation.y = b.yaw + Math.sin(Math.floor(t * 0.8 + b.fase) * 2.1) * 0.5;
        b.G.rotation.x = b.poleiro.chao ? Math.max(0, Math.sin(t * 3 + b.fase)) ** 8 * 0.6 : 0;
        asas(b, 0.02);
        b.canto -= dt; if (b.canto <= 0) { Som.sabia(); b.canto = rnd(9, 18); }
        b.t -= dt; if (b.t <= 0) { b.estado = 'voando'; b.poleiro = null; b.G.rotation.x = 0; }
      } else {
        if (!b.poleiro) { const ps = poleiros(); b.poleiro = ps.length ? escolhe(ps) : pontoAr(0.5, 1); }
        b.tmp.copy(b.poleiro); b.tmp.y += 0.15 + Math.min(1.2, b.pos.distanceTo(b.poleiro) * 0.3);
        const d = voa(b, b.tmp, 2.8, dt, 3);
        asas(b, 0.2 + Math.sin(t * 22) * 0.9);
        if (d < 0.08) { b.estado = 'pousado'; b.t = rnd(6, 14); }
      }
    },
    toque(b) { Som.piu(1); b.estado = 'voando'; b.poleiro = null; b.G.rotation.x = 0; },
  },
  libelula: {
    inicio(b) { b.pos.copy(pontoFora()); b.t = 0; },
    passo(b, dt, t) {
      if (b.saindo) { voa(b, b.fora || (b.fora = pontoFora().multiplyScalar(1.4)), 3.5, dt); if (b.pos.length() > 19) b.remove(); }
      else {
        b.t -= dt;
        if (b.t <= 0) { b.alvo.copy(pontoLago(1.1)); b.alvo.y = NIVEL + rnd(0.3, 0.8); b.t = rnd(1.5, 3.5); }
        b.tmp.copy(b.alvo); b.tmp.y += Math.sin(t * 5 + b.fase) * 0.02;
        voa(b, b.tmp, 3, dt, 5);
      }
      const a = 0.2 + Math.sin(t * 60 + b.fase) * 0.35;
      asas(b, a); b.asa2D.rotation.z = -a * 0.8 + 0.3; b.asa2E.rotation.z = a * 0.8 - 0.3;
    },
    toque(b) { b.alvo.copy(pontoLago(1.1)); b.alvo.y = NIVEL + 1.2; b.t = 1.5; },
  },
  sapo: {
    inicio(b) { COMPORTA.sapo.senta(b); b.croak = rnd(2, 6); },
    senta(b) {
      const pads = plantas.filter(p => p.e.agua && p.d.g > 0.6);
      const p = pads.length && Math.random() < 0.6 ? escolhe(pads) : null;
      if (p) b.pos.set(p.d.x + 0.1, NIVEL + 0.06, p.d.z); else b.pos.copy(margemLago()).y += 0.07;
      b.yaw = Math.atan2(LAGO.x - b.pos.x, LAGO.z - b.pos.z) + rnd(-0.5, 0.5); b.G.rotation.y = b.yaw;
      b.estado = 'sentado'; b.G.visible = true; b.cresce = 0;
    },
    passo(b, dt, t) {
      if (b.estado === 'sentado') {
        b.cresce = Math.min(1, b.cresce + dt * 2); b.G.scale.setScalar(b.escala * b.cresce);
        b.croak -= dt;
        if (b.croak <= 0) { Som.sapo(); b.papoT = 0.9; b.croak = rnd(5, 12); }
        if (b.papoT > 0) { b.papoT -= dt; b.papo.scale.setScalar(0.03 * (1 + Math.max(0, Math.sin((0.9 - b.papoT) * 14)) * 0.9)); }
        if (b.saindo) COMPORTA.sapo.toque(b);
      } else if (b.estado === 'pulando') {
        b.t += dt / 0.6; const k = Math.min(1, b.t);
        b.pos.lerpVectors(b.p0, b.p1, k); b.pos.y += Math.sin(k * Math.PI) * 0.4;
        if (k >= 1) { onda(b.p1.x, b.p1.z, 1.3); Som.plop(); explode(b.p1, ['#dff3f7', '#ffffff'], 10, { normal: true, vel: 0.7, vida: 0.6, tam: 0.06, grav: 3, forca: 1.2 }); b.G.visible = false; b.estado = 'sumido'; b.t = rnd(10, 18); if (b.saindo) b.remove(); }
      } else if (b.estado === 'sumido') { if (b.saindo) { b.remove(); return; } b.t -= dt; if (b.t <= 0) COMPORTA.sapo.senta(b); }
    },
    toque(b) {
      if (b.estado !== 'sentado') return;
      b.p0 = b.pos.clone(); b.p1 = pontoLago(0.8); b.p1.y = NIVEL; b.t = 0; b.estado = 'pulando';
      b.yaw = Math.atan2(b.p1.x - b.p0.x, b.p1.z - b.p0.z); b.G.rotation.y = b.yaw;
    },
  },
  koi: {
    inicio(b) { b.pos.copy(pontoLago(0.8)); b.pos.y = NIVEL - 0.1 - b.n * 0.03; b.alvo.copy(pontoLago(0.9)); b.chamado = 0; },
    passo(b, dt, t) {
      const alvo = b.chamado > 0 ? b.alvoCham : b.alvo;
      b.chamado -= dt;
      alvo.y = b.pos.y;
      const d = voa(b, alvo, b.chamado > 0 ? 0.6 : 0.3, dt, 1.2);
      if (d < 0.15 && b.chamado <= 0) b.alvo.copy(pontoLago(0.9));
      const sp = b.vel.length();
      b.cauda.rotation.y = Math.sin(t * (5 + sp * 12) + b.fase) * (0.3 + sp);
      b.G.rotation.y = b.yaw + Math.sin(t * 5 + b.fase) * 0.06;
    },
    toque(b) { b.alvo.copy(pontoLago(0.9)); b.vel.multiplyScalar(-1); b.chamado = 0; onda(b.pos.x, b.pos.z, 0.8); },
  },
};
function chamaKoi(x, z) {
  for (const b of bichos) if (b.tipo === 'koi') {
    const dx = x - LAGO.x, dz = z - LAGO.z, r = Math.hypot(dx, dz), k = r > 0.95 ? 0.95 / r : 1;
    b.alvoCham = V(LAGO.x + dx * k + rnd(-0.1, 0.1), b.pos.y, LAGO.z + dz * k + rnd(-0.1, 0.1)); b.chamado = 4;
  }
}
function novoBicho(tipo, sub) {
  const n = bichos.filter(b => b.tipo === tipo).length;
  const b = new Bicho(tipo, sub, n);
  bichos.push(b);
  const id = sub || tipo;
  if (!dados.visitantes[id]) { dados.visitantes[id] = true; aviso('Novo visitante', VIS[id].nome, iconeVisitante(id)); }
  return b;
}
let proxAvaliacao = 1;
function gerenciaBichos(dt) {
  proxAvaliacao -= dt;
  if (proxAvaliacao > 0) return;
  proxAvaliacao = 2.5;
  const dia = 1 - noite, bom = chuva < 0.3;
  const flores = floresAbertas();
  const temArvore = plantas.some(p => p.m.arvore && p.d.g > 0.85), temCasinha = decors.some(o => o.d.t === 'casinha' || o.d.t === 'comedouro');
  const temBebedouro = decors.some(o => o.d.t === 'bebedouro');
  const desejado = {
    borboleta: dia > 0.5 && bom ? Math.min(5, Math.ceil(flores.length / 2.5)) : 0,
    abelha: dia > 0.5 && bom ? Math.min(3, Math.floor(floresAbertas(p => p.e.melifera).length / 2)) : 0,
    beijaflor: -1,
    joaninha: dia > 0.3 && plantas.length >= 3 ? 2 : 0,
    sabia: dia > 0.3 && chuva < 0.5 && (temArvore || temCasinha) ? 1 : 0,
    libelula: dia > 0.5 && chuva < 0.2 ? 1 : 0,
    sapo: noite > 0.5 || chuva > 0.4 ? (plantas.some(p => p.e.agua) ? 2 : 1) : 0,
    koi: 3,
  };
  for (const tipo in desejado) {
    const vivos = bichos.filter(b => b.tipo === tipo && !b.saindo);
    if (tipo === 'beijaflor') {
      const pode = dia > 0.5 && bom && (temBebedouro || floresAbertas(p => p.e.tubular).length > 0);
      if (!pode) vivos.forEach(b => b.saindo = true);
      else if (!vivos.length && Math.random() < (temBebedouro ? 0.4 : 0.12)) novoBicho('beijaflor');
      continue;
    }
    const alvo = desejado[tipo];
    if (vivos.length < alvo) novoBicho(tipo, tipo === 'borboleta' ? escolhe(['azul', 'monarca', 'limao']) : undefined);
    else if (vivos.length > alvo) vivos[0].saindo = true;
  }
  if (noite > 0.6 && chuva < 0.5 && !dados.visitantes.vagalume) { dados.visitantes.vagalume = true; aviso('Novo visitante', VIS.vagalume.nome, iconeVisitante('vagalume')); }
}

/* =========================================================
   Céu por hora do dia + clima
   ========================================================= */
const NOITE_K = { topo: '#070f26', hor: '#1a2848', baixo: '#223458', sol: '#8ea6e0', solI: 0, hemiC: '#2a3d6b', hemiG: '#0c1118', hemiI: 0.26, expo: 1.18, bloom: 0.95, marL: '#2a3a5e', marS: '#0e1830' };
const CEU = [
  { h: 0, ...NOITE_K }, { h: 4.7, ...NOITE_K },
  { h: 5.7, topo: '#2f4a86', hor: '#ee9e7c', baixo: '#d59b91', sol: '#ffab76', solI: 1.4, hemiC: '#c3a2ae', hemiG: '#3a2f33', hemiI: 0.35, expo: 1.15, bloom: 0.7, marL: '#f2bba4', marS: '#7d6d8e' },
  { h: 7.4, topo: '#2f78d0', hor: '#9fc9ea', baixo: '#b4d3ec', sol: '#fff1da', solI: 2.3, hemiC: '#cfe3f7', hemiG: '#48583a', hemiI: 0.32, expo: 0.9, bloom: 0.45, marL: '#f3f8fd', marS: '#7fa4cc' },
  { h: 15.8, topo: '#2c74cc', hor: '#a6cce8', baixo: '#bcd7ec', sol: '#fff0d4', solI: 2.4, hemiC: '#d6e5f4', hemiG: '#4a5a38', hemiI: 0.32, expo: 0.9, bloom: 0.45, marL: '#f5f9fd', marS: '#86a8cf' },
  { h: 17.7, topo: '#5070b4', hor: '#f5bb84', baixo: '#efcdb0', sol: '#ffae62', solI: 2.2, hemiC: '#f0c3a2', hemiG: '#4a3b2c', hemiI: 0.35, expo: 1.03, bloom: 0.6, marL: '#ffe0bf', marS: '#a58ba0' },
  { h: 19.0, topo: '#26306a', hor: '#dc7a66', baixo: '#b27681', sol: '#ff8a5c', solI: 0.9, hemiC: '#7d6a92', hemiG: '#231c22', hemiI: 0.38, expo: 1.15, bloom: 0.85, marL: '#d4958a', marS: '#473f64' },
  { h: 20.4, ...NOITE_K }, { h: 24, ...NOITE_K },
];
function fatorNoite(h) {
  if (h < 4.9 || h > 20.3) return 1;
  if (h < 6.3) return 1 - suave((h - 4.9) / 1.4);
  if (h > 18.8) return suave((h - 18.8) / 1.5);
  return 0;
}
const _cz = new THREE.Color();
function acinzenta(c, k, escurece) {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  _cz.setRGB(l * 0.92, l * 0.98, l * 1.06);
  c.lerp(_cz, k).multiplyScalar(1 - escurece);
}
const arcoMat = new THREE.ShaderMaterial({
  uniforms: { uForca: { value: 0 } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uForca; varying vec3 vP;
    vec3 matiz(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
    void main(){
      float t = (length(vP.xy) - 54.0) / 10.0;
      float banda = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.82, t);
      float pe = smoothstep(0.0, 18.0, vP.y);
      gl_FragColor = vec4(matiz(0.8 - t * 0.8) * 1.3, banda * pe * uForca * 0.38);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
});
const arcoIris = new THREE.Mesh(new THREE.RingGeometry(54, 64, 96, 1, 0, Math.PI), arcoMat);
arcoIris.renderOrder = -6; arcoIris.visible = false; scene.add(arcoIris);

// Aurora é rara: aparece em ~1 de cada 7 noites (sorteado pela data, igual para a noite toda).
const AURORA_HOJE = hash2(Math.floor((Date.now() / 3600000 - 12) / 24), 4242) < 0.15 || /[?&]aurora/.test(location.search) ? 1 : 0;
function aplicaCeu() {
  const h = hora;
  let i = 0; while (i < CEU.length - 2 && CEU[i + 1].h <= h) i++;
  const A = CEU[i], B = CEU[i + 1], t = suave((h - A.h) / (B.h - A.h));
  const mix = (k, out) => out.copy(lin(A[k])).lerp(lin(B[k]), t);
  const num = k => A[k] + (B[k] - A[k]) * t;
  noite = fatorNoite(h);
  const cinza = Math.max(chuva * 0.75, nuvens * 0.28, neblina * 0.35), escuro = chuva * 0.3;
  const u = ceuMat.uniforms;
  for (const k of ['topo', 'hor', 'baixo']) { const alvo = u[k === 'topo' ? 'uTopo' : k === 'hor' ? 'uHor' : 'uBaixo'].value; mix(k, alvo); acinzenta(alvo, cinza, escuro); }
  const ang = (h - 6) / 12 * Math.PI;
  dirSol.set(Math.cos(ang) * 0.8, Math.sin(ang), 0.55).normalize();
  dirLua.set(-Math.cos(ang) * 0.8, -Math.sin(ang), 0.45).normalize();
  u.uSolDir.value.copy(dirSol); mix('sol', u.uSolCor.value); u.uSolCor.value.multiplyScalar(suave((dirSol.y + 0.05) / 0.15) * (1 - Math.max(chuva, nuvens * 0.6)));
  u.uLuaDir.value.copy(dirLua); u.uNoite.value = noite * (1 - Math.max(chuva * 0.8, nuvens * 0.4));
  const kSol = suave((dirSol.y + 0.02) / 0.18), kLua = suave((dirLua.y - 0.02) / 0.2) * noite;
  const sombraNuvem = 1 - Math.max(chuva * 0.8, nuvens * 0.45, neblina * 0.3);
  if (kSol * num('solI') >= kLua * 0.6) { sol.position.copy(dirSol).multiplyScalar(40); mix('sol', sol.color); sol.intensity = LUZ_PI * num('solI') * kSol * sombraNuvem; }
  else { sol.position.copy(dirLua).multiplyScalar(40); sol.color.copy(lin('#8aa3e0')); sol.intensity = LUZ_PI * 0.42 * kLua * (1 - chuva * 0.7); }
  mix('hemiC', hemi.color); mix('hemiG', hemi.groundColor); hemi.intensity = LUZ_PI * num('hemiI') * (1 + chuva * 0.3);
  scene.fog.color.copy(u.uHor.value);
  scene.fog.near = lerp(90, 20, neblina); scene.fog.far = lerp(420, 105, neblina);
  mix('marL', marMat.uniforms.uLuz.value); acinzenta(marMat.uniforms.uLuz.value, cinza, escuro);
  mix('marS', marMat.uniforms.uSombra.value); acinzenta(marMat.uniforms.uSombra.value, cinza, escuro);
  marMat.uniforms.uHor.value.copy(u.uHor.value);
  passeFinal.uniforms.uExpo.value = num('expo') * (1 - chuva * 0.05);
  bloom.strength = num('bloom');
  passeFinal.uniforms.uSat.value = lerp(1.16, 0.82, noite) * (1 - chuva * 0.15);
  bloom.threshold = lerp(1.5, 0.5, noite);
  estrelas.material.opacity = noite * (1 - Math.max(nuvens * 0.7, chuva));
  u.uNuvens.value = Math.max(nuvens, chuva);
  U.aurora.value = AURORA_HOJE * noite * (1 - Math.max(nuvens, chuva, neblina));
  matNuvem.color.setScalar((1 - chuva * 0.45) * (1 - noite * 0.6));
  matNuvem.emissiveIntensity = 0.1 * (1 - noite) * (1 - chuva * 0.6);
  const luzAgua = lerp(1.05, 0.28, noite) * (1 - chuva * 0.3);
  matRiacho.uniforms.uLuz.value = matQueda.uniforms.uLuz.value = matQueda2.uniforms.uLuz.value = luzAgua;
  U_ESPUMA.value = lerp(1, 0.3, noite);
  for (const m of matsBrilho) m.emissiveIntensity = 0.25 + noite * 3.2;
  for (const id in matsCristal) matsCristal[id].emissiveIntensity = 0.05 + noite * 1.1;
  MAT_LANT_ACESA.emissiveIntensity = 0.7 + noite * 4;
  U_LANT.value = noite * (1 - chuva * 0.3);
  matBrilhoGeodo.emissiveIntensity = 1.4 + noite * 2.5;
  brilhoVaga = suave((noite - 0.4) / 0.4) * (1 - chuva);
  chuvaMat.opacity = chuva * 0.42;
  arcoMat.uniforms.uForca.value = arco * (1 - noite);
  arcoIris.visible = arco > 0.01;
  U_VENTO.value = vento;
}
function atualizaClima(dt) {
  proxClima -= dt;
  if (proxClima <= 0) {
    const antes = clima;
    clima = sorteiaClima(estacao, hora, Math.random());
    proxClima = clima === 'chuva' ? rnd(70, 130) : clima === 'seca' || clima === 'geada' ? rnd(120, 200) : rnd(150, 260);
    if (comecou && clima !== antes) avisaClima();
  }
  const alvo = { sol: [0, 0.25, 0], nublado: [0, 0.85, 0.1], chuva: [1, 1, 0.25], neblina: [0, 0.45, 1], seca: [0, 0.03, 0], geada: [0, 0.12, 0.35] }[clima];
  secura += ((clima === 'seca' ? 1 : 0) - secura) * Math.min(1, dt * 0.08);
  geada += ((clima === 'geada' ? 1 : 0) - geada) * Math.min(1, dt * 0.08);
  let cA = alvo[0];
  if (chuvaForcada > 0) { chuvaForcada -= dt; cA = Math.max(cA, 0.85); }
  chuvaAntes = chuva;
  chuva += (cA - chuva) * Math.min(1, dt * 0.12);
  nuvens += (Math.max(alvo[1], cA) - nuvens) * Math.min(1, dt * 0.1);
  neblina += (alvo[2] - neblina) * Math.min(1, dt * 0.08);
  if (chuvaAntes > 0.5 && chuva <= 0.5 && cA < 0.1) {
    if (noite < 0.4) arcoT = 50;
    if (Math.random() < 0.5 && novoGeodo() && comecou) aviso('Depois da chuva', 'Algo brilha na terra', iconeCristal(CRI.quartzo));
  }
  arcoT -= dt;
  arco += ((arcoT > 0 ? 1 : 0) - arco) * Math.min(1, dt * 0.3);
  vento = 0.6 + chuva * 0.9 + 0.25 * Math.sin(U.tempo.value * 0.13) - neblina * 0.2;
  aplicaEstacao();
}
function avisaClima() {
  if (clima === 'seca') aviso('Dia de seca', 'A terra seca rápido: regue as plantas', iconeClima('seca'));
  else if (clima === 'geada') {
    const sens = plantas.some(p => p.e.sensivel && !p.d.m);
    aviso('Geada esta madrugada', sens ? 'Lanternas acesas protegem girassóis e vitórias-régias' : 'O jardim amanhece branquinho', iconeClima('geada'));
  }
}
// Cor da grama e da terra por estação, com seca amarelando e geada branqueando
const TINTA_EST = { primavera: [1, 1.05, 0.92], verao: [1.12, 1.03, 0.72], outono: [1.55, 0.92, 0.42], inverno: [0.84, 0.92, 1.02] };
function aplicaEstacao() {
  const [r, g, b] = TINTA_EST[estacao];
  U_EST.cor.value.set(r * (1 + secura * 0.35), g * (1 - secura * 0.05), b * (1 - secura * 0.5));
  U_EST.geada.value = geada * (1 - suave((hora - 9) / 2) * (hora < 20 ? 1 : 0));
}

/* =========================================================
   Som (tudo gerado no navegador)
   ========================================================= */
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const freqPenta = (n, base = 523.25) => base * Math.pow(2, PENTA[((n % PENTA.length) + PENTA.length) % PENTA.length] / 12);
const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const ACORDES = [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]];
function bufferRuido(ctx, seg, marrom) {
  const n = Math.floor(ctx.sampleRate * seg), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let u = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (marrom) { u = (u + 0.02 * w) / 1.02; d[i] = u * 3.5; } else d[i] = w; }
  return b;
}
const Som = {
  ctx: null, ligado: dados.som !== false, musicaOn: dados.musica !== false, acorde: 0,
  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || this.ctx) return;
    const ctx = this.ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(ctx.destination);
    this.mestre = ctx.createGain(); this.mestre.gain.value = this.ligado ? 0.9 : 0; this.mestre.connect(comp);
    const conv = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 3.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    conv.buffer = ir;
    const molhado = ctx.createGain(); molhado.gain.value = 0.42; conv.connect(molhado).connect(this.mestre);
    this.eco = conv;
    this.amb = ctx.createGain(); this.amb.connect(this.mestre);
    this.mus = ctx.createGain(); this.mus.gain.value = this.musicaOn ? 0.9 : 0; this.mus.connect(this.mestre);
    const musEco = ctx.createGain(); musEco.gain.value = 0.8; this.mus.connect(musEco).connect(conv);
    this.ruido = bufferRuido(ctx, 3, false);
    const laco = (buf, filtros, ganho) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      let n = s; for (const f of filtros) { n.connect(f); n = f; }
      const g = ctx.createGain(); g.gain.value = ganho; n.connect(g).connect(this.amb); s.start();
      return g;
    };
    const filtro = (tipo, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; return b; };
    const marrom = bufferRuido(ctx, 6, true);
    const fv = filtro('lowpass', 420, 0.6);
    this.gVento = laco(marrom, [fv], 0.14);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.06; lg.gain.value = 200; lfo.connect(lg).connect(fv.frequency); lfo.start();
    this.gChuva = laco(this.ruido, [filtro('highpass', 700), filtro('lowpass', 6500)], 0);
    this.gCascata = laco(this.ruido, [filtro('bandpass', 950, 0.6)], 0.035);
    laco(marrom, [filtro('lowpass', 260)], 0.05);
    this.grilos = [0, 1, 2, 3].map(() => ({ prox: 0, periodo: rnd(0.7, 1.3), freq: rnd(4100, 4800), pan: rnd(-0.9, 0.9) }));
    this.proxAcorde = ctx.currentTime + 1.5;
    setInterval(() => this.tick(), 120);
  },
  saida(pan = 0, eco = 0.3, bus) {
    const ctx = this.ctx, g = ctx.createGain(); let n = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); n = p; }
    n.connect(bus || this.mestre);
    if (eco > 0) { const e = ctx.createGain(); e.gain.value = eco; n.connect(e); e.connect(this.eco); }
    return g;
  },
  nota(freq, t, dur, vol, dest, tipo = 'sine', ataque = 0.008) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  },
  sininho(freq, t, vol, dest, dur = 1.6) { this.nota(freq, t, dur, vol, dest); this.nota(freq * 2.01, t, dur * 0.5, vol * 0.3, dest); this.nota(freq * 3.03, t, dur * 0.25, vol * 0.12, dest); },
  tick() {
    const ctx = this.ctx; if (!ctx || !comecou) return;
    const now = ctx.currentTime, dia = 1 - noite;
    this.gChuva.gain.setTargetAtTime(chuva * 0.3, now, 0.6);
    this.gVento.gain.setTargetAtTime(0.09 + vento * 0.09, now, 0.8);
    if (Math.random() < 0.035 * dia * (1 - chuva)) this.passaro();
    if (Math.random() < 0.0025 * noite * (1 - chuva)) this.coruja();
    if (chuva > 0.2 && Math.random() < chuva * 0.3) this.gotinha();
    if (noite > 0.2 && chuva < 0.6) for (const gr of this.grilos) if (now > gr.prox) {
      const out = this.saida(gr.pan, 0.2, this.amb);
      for (let i = 0; i < 3; i++) this.nota(gr.freq, now + 0.05 + i * 0.045, 0.03, 0.011 * noite, out);
      gr.prox = now + gr.periodo + rnd(-0.1, 0.25);
    }
    if (now > this.proxAcorde - 0.3) { if (this.musicaOn) this.tocaAcorde(this.proxAcorde); this.proxAcorde += 9; }
  },
  tocaAcorde(t) {
    const ctx = this.ctx, notas = ACORDES[this.acorde++ % ACORDES.length];
    const corte = 600 + (1 - noite) * 600;
    notas.slice(0, 4).forEach((m, i) => {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = corte; f.Q.value = 0.3;
      const g = ctx.createGain(), v = 0.016 - i * 0.002;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 3); g.gain.setValueAtTime(v, t + 7); g.gain.linearRampToValueAtTime(0.0001, t + 11.5);
      f.connect(g).connect(this.mus);
      for (const det of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + 11.6); }
    });
    const n = noite > 0.5 ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const tt = t + 0.8 + i * rnd(1.4, 2.2), m = escolhe(notas) + (Math.random() < 0.3 ? 24 : 12);
      const out = this.saida(rnd(-0.7, 0.7), 0.6, this.mus);
      this.sininho(midi(m), tt, 0.022, out, 2.4);
    }
  },
  passaro() {
    const ctx = this.ctx, t = ctx.currentTime + 0.05, dest = this.saida(rnd(-0.85, 0.85), 0.35, this.amb), vol = rnd(0.018, 0.045), e = Math.random();
    if (e < 0.45) { const n = 2 + (Math.random() * 3 | 0), f0 = rnd(2400, 3400); for (let i = 0; i < n; i++) { const ti = t + i * 0.17, o = this.nota(f0, ti, 0.11, vol, dest); o.frequency.exponentialRampToValueAtTime(f0 * 1.35, ti + 0.08); } }
    else if (e < 0.75) { const n = 7 + (Math.random() * 6 | 0), f0 = rnd(3600, 4600); for (let i = 0; i < n; i++) { const ti = t + i * 0.055, o = this.nota(f0 * (i % 2 ? 0.92 : 1), ti, 0.045, vol * 0.8, dest); o.frequency.exponentialRampToValueAtTime(f0 * 0.85, ti + 0.04); } }
    else { const f0 = rnd(1700, 2300), o = this.nota(f0, t, 0.75, vol * 0.9, dest, 'sine', 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 1.3, t + 0.3); o.frequency.exponentialRampToValueAtTime(f0 * 1.05, t + 0.7); }
  },
  sabia() {
    if (!this.ctx) return;
    const out = this.saida(rnd(-0.6, 0.6), 0.45, this.amb), escala = [1568, 1760, 1976, 2093, 2349, 2637];
    let t = this.ctx.currentTime + 0.05;
    for (let i = 0, n = 4 + (Math.random() * 3 | 0); i < n; i++) {
      const f = escolhe(escala), d = rnd(0.14, 0.3), o = this.nota(f, t, d + 0.06, 0.045, out, 'sine', 0.025);
      o.frequency.linearRampToValueAtTime(f * rnd(0.85, 1.15), t + d);
      t += d + rnd(0.04, 0.12);
    }
  },
  piu(mult = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02, out = this.saida(rnd(-0.5, 0.5), 0.3, this.amb);
    for (let i = 0; i < 2; i++) { const o = this.nota(2800 * mult, t + i * 0.12, 0.08, 0.04, out); o.frequency.exponentialRampToValueAtTime(3900 * mult, t + i * 0.12 + 0.06); }
  },
  coruja() {
    const ctx = this.ctx, t = ctx.currentTime + 0.05, dest = this.saida(rnd(-0.7, 0.7), 0.6, this.amb);
    for (let i = 0; i < 2; i++) { const o = this.nota(385, t + i * 0.6, 0.5, 0.05, dest, 'sine', 0.12); o.frequency.exponentialRampToValueAtTime(330, t + i * 0.6 + 0.45); }
  },
  gotinha() {
    const t = this.ctx.currentTime + 0.02, f = rnd(1400, 2600), o = this.nota(f, t, 0.1, 0.018 * chuva, this.saida(rnd(-0.8, 0.8), 0.4, this.amb));
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.08);
  },
  sapo() {
    if (!this.ctx) return;
    const ctx = this.ctx, out = this.saida(rnd(-0.4, 0.4), 0.35, this.amb);
    for (let k = 0; k < 2; k++) {
      const t = ctx.currentTime + 0.05 + k * 0.32, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(105, t + 0.2);
      bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 2.5;
      g.gain.setValueAtTime(0, t);
      for (let j = 0; j < 7; j++) { g.gain.setValueAtTime(0.09, t + j * 0.03); g.gain.setValueAtTime(0.015, t + j * 0.03 + 0.018); }
      g.gain.setValueAtTime(0, t + 0.22);
      o.connect(bp).connect(g).connect(out); o.start(t); o.stop(t + 0.25);
    }
  },
  zumbido() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02, o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 215; vib.frequency.value = 18; vg.gain.value = 14; vib.connect(vg).connect(o.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.04, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(bp).connect(g).connect(this.saida(0, 0.2)); o.start(t); vib.start(t); o.stop(t + 0.75); vib.stop(t + 0.75);
  },
  plop() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01, o = this.nota(760, t, 0.14, 0.08, this.saida(0, 0.4));
    o.frequency.exponentialRampToValueAtTime(190, t + 0.12);
  },
  ruidoCurto(t, dur, f, q, vol, tipo = 'bandpass', dest) {
    const ctx = this.ctx, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.ruido; b.type = tipo; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.05, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(dest || this.mestre); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
    return { b, g };
  },
  sopro() { if (!this.ctx) return; const t = this.ctx.currentTime + 0.01, r = this.ruidoCurto(t, 1.3, 800, 0.8, 0.08); r.b.frequency.exponentialRampToValueAtTime(3200, t + 1.1); },
  regar(dur = 0.9) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01, r = this.ruidoCurto(t, dur, 3200, 0.9, 0.05, 'bandpass', this.saida(0, 0.2));
    for (let i = 0; i < 10; i++) r.g.gain.setValueAtTime(0.03 + Math.random() * 0.03, t + 0.08 + i * dur / 12);
  },
  plantar() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.ruidoCurto(t, 0.18, 260, 0.9, 0.2, 'lowpass');
    this.sininho(freqPenta(5), t + 0.08, 0.035, this.saida(0, 0.4), 1);
  },
  notaPlanta(n) { if (!this.ctx) return; this.sininho(freqPenta(n), this.ctx.currentTime + 0.01, 0.05, this.saida(rnd(-0.3, 0.3), 0.5), 1.6); },
  floresce(n) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02, out = this.saida(0, 0.6);
    for (let i = 0; i < 3; i++) this.sininho(freqPenta(n + i * 2), t + i * 0.12, 0.05, out, 2);
  },
  desbloqueio() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02, out = this.saida(0, 0.6);
    for (let i = 0; i < 5; i++) this.sininho(freqPenta(i * 2, 523.25), t + i * 0.09, 0.045, out, 1.8);
  },
  achado() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02, out = this.saida(0, 0.7);
    for (let i = 0; i < 7; i++) this.sininho(freqPenta(i + 4, 1046.5), t + i * 0.06, 0.03, out, 1.2);
  },
  tigela(c) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02, out = this.saida(0, 0.7), f = 261.63 * Math.pow(2, (NOTA_CHAKRA[c.chakra] || 0) / 12);
    [[1, 1], [2.76, 0.4], [5.4, 0.16], [8.9, 0.06]].forEach(([mult, amp]) => {
      for (const det of [1, 1.0035]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), dur = 6.5 / (mult * 0.4 + 0.6);
        o.frequency.value = f * mult * det;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * amp, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.1);
      }
    });
  },
  sino(forca = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02, out = this.saida(rnd(-0.4, 0.4), 0.6);
    for (let i = 0, n = 2 + (Math.random() * 3 | 0); i < n; i++) this.sininho(freqPenta((Math.random() * 7) | 0, 1046.5), t + i * rnd(0.1, 0.25), 0.028 * forca, out, 2.4);
  },
  lanterna(acesa) { if (!this.ctx) return; this.sininho(acesa ? 659.25 : 440, this.ctx.currentTime + 0.01, 0.035, this.saida(0, 0.4), 1); },
  clique() { if (!this.ctx) return; this.nota(1250, this.ctx.currentTime + 0.005, 0.05, 0.02, this.mestre); },
  nao() { if (!this.ctx) return; const t = this.ctx.currentTime + 0.01, o = this.nota(330, t, 0.25, 0.04, this.saida(0, 0.2), 'triangle'); o.frequency.linearRampToValueAtTime(260, t + 0.2); },
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { salvar(); if (Som.ctx) Som.ctx.suspend(); }
  else if (Som.ctx && comecou) Som.ctx.resume();
});
window.addEventListener('pagehide', salvar);

/* =========================================================
   Ícones
   ========================================================= */
const SVI = (inner, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICO = {
  mao: SVI('<path d="M8 12.5V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4a1.5 1.5 0 0 1 3 0v7"/><path d="M14 10.5V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 11a1.5 1.5 0 0 1 3 0v3.5a7.5 7.5 0 0 1-7.5 7.5h-.8a6 6 0 0 1-4.9-2.6L4.3 15.2a1.6 1.6 0 0 1 2.6-1.9L8 14.5"/>'),
  semear: SVI('<path d="M12 21v-9"/><path d="M12 12c0-4.2 3-6.5 7.5-6.5 0 4.2-3 6.5-7.5 6.5z"/><path d="M12 10.5C12 7.2 9.8 5 5 5c0 3.6 2.4 5.5 7 5.5z"/><path d="M7.5 21h9"/>'),
  regar: SVI('<path d="M4 9.5h10.5v7.5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M14.5 12l5.5-4.5"/><path d="M18.6 5.6l2.6 3.1"/><path d="M6.5 9.5V8a2.8 2.8 0 0 1 5.5 0v1.5"/>'),
  decorar: SVI('<path d="M12 2.5v2"/><path d="M6.5 8L12 4.5 17.5 8"/><path d="M8.5 8h7v7h-7z"/><path d="M12 15v4.5"/><path d="M8 21h8"/><path d="M11 10.5h2v2h-2z"/>'),
  caderno: SVI('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M9 8h6"/>'),
  somOn: SVI('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>'),
  somOff: SVI('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
  musOn: SVI('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  musOff: SVI('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M3 3l18 18"/>'),
  fechar: SVI('<path d="M6 6l12 12M18 6L6 18"/>'),
  seta: SVI('<path d="M6 9l6 6 6-6"/>'),
};
function iconeClima(estado) {
  const lua = '<path d="M17 14.8A7.2 7.2 0 0 1 9.2 4.6a7.4 7.4 0 1 0 7.8 10.2z" fill="#f1e5b0"/>';
  const solz = '<circle cx="12" cy="12" r="4.6" fill="#f5b83d"/><g stroke="#f5b83d" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></g>';
  const nuvem = (dy = 0) => `<path d="M6.5 ${17.5 + dy}h11a3.6 3.6 0 0 0 .3-7.2 5.2 5.2 0 0 0-10-1.2A4.2 4.2 0 0 0 6.5 ${17.5 + dy}z" fill="#ffffff" stroke="#93a3ad" stroke-width="1.3"/>`;
  let s;
  if (estado === 'chuva') s = nuvem(-3) + '<g stroke="#4a92d8" stroke-width="1.8" stroke-linecap="round"><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/></g>';
  else if (estado === 'seca') s = '<circle cx="12" cy="11" r="5" fill="#f08a2c"/><g stroke="#f08a2c" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M3 11h2M19 11h2M5.6 4.6l1.4 1.4M17 6l1.4-1.4"/></g><path d="M4 20c2-1.5 4 1.5 6 0s4 1.5 6 0 3 1 4 0" stroke="#c98a4a" stroke-width="1.6" fill="none"/>';
  else if (estado === 'geada') s = '<g stroke="#7fb6e0" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/></g>';
  else if (estado === 'neblina') s = '<g stroke="#8ea0aa" stroke-width="2" stroke-linecap="round"><path d="M4 9h16M6 13h13M4 17h15"/></g>';
  else if (estado === 'nublado') s = (noite > 0.5 ? '<g transform="translate(4 -3) scale(.75)">' + lua + '</g>' : '<g transform="translate(5 -4) scale(.7)">' + solz + '</g>') + nuvem(1);
  else s = noite > 0.5 ? lua : solz;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${s}</svg>`;
}
function estadoClima() { return chuva > 0.4 ? 'chuva' : geada > 0.5 ? 'geada' : secura > 0.5 ? 'seca' : neblina > 0.5 ? 'neblina' : nuvens > 0.6 ? 'nublado' : 'limpo'; }
const NOME_CLIMA = { chuva: 'Chuva', neblina: 'Neblina', nublado: 'Nublado', limpo: 'Céu limpo', seca: 'Seca', geada: 'Geada' };
function iconeAdubo() { return '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 38c2-9 8-14 16-14s14 5 16 14z" fill="#6b4a30"/><path d="M14 33c3-2 6-2 8 0M26 31c3-2 6-1 8 1" stroke="#8a6a44" stroke-width="2" fill="none"/><path d="M24 24c0-6 3-10 9-11-1 6-4 10-9 11z" fill="#7ac04a"/><path d="M24 24c-1-5-4-8-9-8 1 5 4 8 9 8z" fill="#5f9f3c"/></svg>'; }
const TEXTO_ESTACAO = {
  primavera: 'Margaridas, tulipas e cerejeiras crescem mais rápido',
  verao: 'Calor e chuva forte. Girassol, lavanda e vitória-régia adoram. Cuidado com a seca',
  outono: 'Folhas caem laranja. Bom tempo para cogumelos',
  inverno: 'Madrugadas de geada: lanternas protegem as sensíveis. O ipê floresce',
};
const pet = (cx, cy, n, rx, ry, d, fill, extra = '') => Array.from({ length: n }, (_, i) => `<ellipse cx="${cx}" cy="${cy - d}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra} transform="rotate(${(i * 360 / n).toFixed(1)} ${cx} ${cy})"/>`).join('');
const circulos = (pts, r, cores) => pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${cores[i % cores.length]}"/>`).join('');
const ICONES_ESP = {
  margarida: `<path d="M24 26v19" stroke="#4f8f35" stroke-width="2.5" stroke-linecap="round"/><path d="M24 39c-5-.5-8-3.5-8.5-7 4.5 0 7.5 2.5 8.5 7z" fill="#6aa84a"/>${pet(24, 17, 14, 2.6, 6.5, 7, '#ffffff', 'stroke="#d6cfb8" stroke-width=".7"')}<circle cx="24" cy="17" r="5" fill="#f2b92a"/>`,
  tulipa: `<path d="M24 26v19" stroke="#4f8f35" stroke-width="2.5" stroke-linecap="round"/><path d="M24 44c-6-3-9-9-8-17 5 3 8 9 8 17z" fill="#6aa84a"/><path d="M15 11c0 9 4 16 9 16s9-7 9-16l-4.5 4L24 7l-4.5 8z" fill="#e0404c"/><path d="M24 7l-4.5 8 4.5 12z" fill="#f47c80"/>`,
  dente: `<path d="M24 25v20" stroke="#6a9c45" stroke-width="2" stroke-linecap="round"/><path d="M24 45c-7-1-11-4-12-7 5 0 9 3 12 7zM24 45c7-1 11-4 12-7-5 0-9 3-12 7z" fill="#6aa84a"/>${Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU, x = 24 + Math.cos(a) * 11, y = 16 + Math.sin(a) * 11; return `<path d="M24 16L${x.toFixed(1)} ${y.toFixed(1)}" stroke="#b8b4a6" stroke-width=".8"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.8" fill="#fff" stroke="#c9c5b8" stroke-width=".6"/>`; }).join('')}<circle cx="24" cy="16" r="2.5" fill="#c9b99a"/>`,
  lavanda: `<g stroke="#7a9a6a" stroke-width="1.6" stroke-linecap="round"><path d="M24 44V14M24 44l-7-26M24 44l7-26"/></g>${[[24, 8], [17, 12], [31, 12]].map(([x, y]) => Array.from({ length: 5 }, (_, i) => `<ellipse cx="${x}" cy="${y + i * 3.6}" rx="${2.6 - i * 0.15}" ry="2.2" fill="${i % 2 ? '#8c6cc8' : '#a88ae0'}"/>`).join('')).join('')}`,
  cogumelo: `<circle cx="24" cy="26" r="17" fill="#56e6d4" opacity=".18"/><path d="M29 30h5l1 13h-7z" fill="#efe6d2"/><path d="M22 36h3.5l.5 8h-4.5z" fill="#efe6d2"/><path d="M22 31c0-7 5-12 9.5-12S41 24 41 31z" fill="#2fbfad"/><path d="M15 37c0-4.5 3-8 7.5-8S30 32.5 30 37z" fill="#56e6d4"/><circle cx="29" cy="24" r="1.6" fill="#c9fff6"/><circle cx="35" cy="26" r="1.3" fill="#c9fff6"/>`,
  samambaia: `<path d="M24 44C24 30 18 18 8 12M24 44c0-14 6-26 16-32M24 44V10" stroke="#4c7a33" stroke-width="1.5" fill="none" stroke-linecap="round"/>${[[12, 16], [15, 21], [18, 27], [21, 33], [36, 16], [33, 21], [30, 27], [27, 33], [24, 14], [24, 20], [24, 26], [24, 32]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="1.6" fill="${i % 2 ? '#3f8f3c' : '#5aa84a'}" transform="rotate(${i % 4 < 2 ? -30 : 30} ${x} ${y})"/>`).join('')}`,
  hortensia: `<path d="M12 38c2-6 7-8 12-8M36 38c-2-6-7-8-12-8" stroke="#3f7d3a" stroke-width="2" fill="none"/><path d="M8 40c4-5 9-5 12-2-3 3-8 4-12 2zM40 40c-4-5-9-5-12-2 3 3 8 4 12 2z" fill="#4f8f45"/>${circulos([[24, 14], [18, 17], [30, 17], [15, 23], [21, 22], [27, 22], [33, 23], [18, 28], [24, 27], [30, 28], [24, 20]], 4, ['#86a6e6', '#a9c4f5', '#7394dc'])}`,
  girassol: `<path d="M24 28v17" stroke="#4e8a32" stroke-width="3" stroke-linecap="round"/><path d="M24 38c-6 0-10-3-11-7 5-1 9 2 11 7z" fill="#5d9a40"/>${pet(24, 18, 18, 2.6, 6, 9, '#f5c21c')}<circle cx="24" cy="18" r="7" fill="#5a3818"/><circle cx="24" cy="18" r="4.5" fill="#3a220e"/>`,
  vitoria: `<ellipse cx="24" cy="32" rx="19" ry="9" fill="#a8453a"/><ellipse cx="24" cy="31" rx="18" ry="8" fill="#5a9a3c"/><path d="M24 31l14-3" stroke="#4a8a30" stroke-width="1.5"/>${pet(24, 24, 9, 2.4, 6, 5, '#f7c9da', 'stroke="#e79ab8" stroke-width=".6"')}<circle cx="24" cy="24" r="2.6" fill="#f2c43a"/>`,
  cerejeira: `<path d="M22 44l1-14-6-6M24 30l7-7" stroke="#5e3f36" stroke-width="3" fill="none" stroke-linecap="round"/>${circulos([[16, 18], [24, 12], [32, 17], [20, 23], [29, 24], [12, 24], [36, 23], [24, 19]], 6.5, ['#f6b3c9', '#f9c9da', '#ec9aba'])}`,
  ipe: `<path d="M23 45V26l-7-8M23 28l8-9M23 26V14" stroke="#4f3b2d" stroke-width="2.6" fill="none" stroke-linecap="round"/>${circulos([[14, 16], [23, 10], [32, 15], [18, 21], [29, 21], [10, 22], [36, 22]], 5.5, ['#f4c20f', '#ffd84a', '#eea70b'])}`,
};

function iconeGerado(e, cor) {
  const c = cor || e.cor, cen = e.centro || '#f2b92a', haste = '<path d="M24 26v19" stroke="#4f8f35" stroke-width="2.5" stroke-linecap="round"/><path d="M24 39c-5-.5-8-3.5-8.5-7 4.5 0 7.5 2.5 8.5 7z" fill="#6aa84a"/>';
  switch (e.ico) {
    case 'raios': return haste + pet(24, 17, 12, 2.8, 6.5, 7, c, 'stroke="#0002" stroke-width=".6"') + `<circle cx="24" cy="17" r="4.8" fill="${cen}"/>`;
    case 'taca': return haste + `<path d="M14 10c1 10 5 16 10 16s9-6 10-16l-5 5-5-9-5 9z" fill="${c}"/><path d="M24 6l-5 9 5 11z" fill="#fff4"/>`;
    case 'espiga': return '<path d="M24 44V12" stroke="#5a8f3c" stroke-width="2"/>' + Array.from({ length: 8 }, (_, i) => `<ellipse cx="${24 + (i % 2 ? 3 : -3)}" cy="${12 + i * 3.6}" rx="3.2" ry="2.6" fill="${c}"/>`).join('') + '<path d="M24 44c-6-1-9-4-10-8 5 0 8 3 10 8z" fill="#6aa84a"/>';
    case 'arbusto': return '<ellipse cx="24" cy="32" rx="15" ry="10" fill="#3a7a3a"/>' + [[16, 26], [24, 22], [32, 26], [20, 32], [29, 33], [24, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="${c}" stroke="#0002" stroke-width=".6"/>`).join('');
    case 'cogumelo': return `<rect x="21" y="24" width="6" height="16" rx="3" fill="#f2ece0"/><path d="M8 26c0-9 7-15 16-15s16 6 16 15z" fill="${c}"/><g fill="#fff"><circle cx="17" cy="19" r="2"/><circle cx="27" cy="16" r="2.3"/><circle cx="33" cy="22" r="1.7"/><circle cx="22" cy="23" r="1.5"/></g>`;
    case 'lotus': return '<ellipse cx="24" cy="38" rx="17" ry="5" fill="#5a9f44"/>' + `<path d="M24 34c-8 0-12-6-12-12 5 1 9 5 12 12zM24 34c8 0 12-6 12-12-5 1-9 5-12 12z" fill="${c}"/><path d="M24 34c-4-4-5-10-0-18 5 8 4 14 0 18z" fill="${c}" stroke="#fff6" stroke-width="1"/>`;
    case 'arvore': return '<path d="M22 44V28h4v16z" fill="#6b4a33"/>' + [[16, 22, 9], [30, 20, 10], [23, 14, 9], [24, 25, 8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#0002" stroke-width=".6"/>`).join('');
    case 'cacto': return `<rect x="19" y="14" width="10" height="30" rx="5" fill="#3f8a4a"/><path d="M19 30h-5v-8" stroke="#3f8a4a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M29 26h5v-6" stroke="#3f8a4a" stroke-width="5" fill="none" stroke-linecap="round"/>` + pet(24, 12, 6, 2.2, 4, 3.5, c);
    case 'roseta': return pet(24, 34, 9, 4, 9, 6, '#7fb0a0', 'stroke="#4f8a7a" stroke-width=".7"') + `<path d="M30 30q4-10 2-20" stroke="#c07a5a" stroke-width="1.5" fill="none"/>` + [12, 16, 20].map(y => `<circle cx="32" cy="${y}" r="2.2" fill="${c}"/>`).join('');
    case 'morango': return '<path d="M24 22v8" stroke="#4f8f35" stroke-width="2"/>' + pet(16, 16, 5, 2.6, 3.6, 3.8, c, 'stroke="#d6cfb8" stroke-width=".6"') + '<circle cx="16" cy="16" r="2" fill="#f2c43a"/><path d="M30 26c5 0 7 4 6 8s-4 8-6 8-5-4-6-8 1-8 6-8z" fill="#e0302e"/><path d="M27 26l3 2 3-2-3-1z" fill="#4f8f35"/><path d="M8 40c5-6 12-8 18-6-4 5-11 7-18 6z" fill="#5a9f44"/>';
  }
  return '';
}
function iconeEspecie(id, cor) { return `<svg viewBox="0 0 48 48" aria-hidden="true">${!cor && ICONES_ESP[id] || iconeGerado(ESP[id], cor)}</svg>`; }
const ICONES_DEC = {
  comedouro: '<path d="M24 44V22" stroke="#7a5236" stroke-width="3"/><ellipse cx="24" cy="21" rx="15" ry="4.5" fill="#9a6a45"/><ellipse cx="24" cy="19.5" rx="12" ry="3" fill="#4a3a28"/><g fill="#d8c8a0"><circle cx="19" cy="19" r="1.2"/><circle cx="27" cy="20" r="1.2"/><circle cx="23" cy="18.5" r="1"/></g>',
  bebedouro: '<path d="M24 44V30" stroke="#4f9f8a" stroke-width="3"/><ellipse cx="24" cy="30" rx="12" ry="3.5" fill="#d64050"/><path d="M19 30V16a5 5 0 0 1 10 0v14z" fill="#e85a6a"/><g fill="#f5d23a"><circle cx="15" cy="30" r="1.6"/><circle cx="33" cy="30" r="1.6"/></g>',
  aspersor: '<rect x="16" y="40" width="16" height="4" rx="1" fill="#8f928b"/><rect x="22" y="20" width="4" height="21" fill="#4f9f8a"/><circle cx="24" cy="18" r="4" fill="#d6b24a"/><path d="M24 18l-11-4M24 18l11-4" stroke="#c9a23c" stroke-width="2.4" stroke-linecap="round"/><g fill="#7cc4ea"><circle cx="9" cy="12" r="1.8"/><circle cx="39" cy="12" r="1.8"/><circle cx="12" cy="7" r="1.5"/><circle cx="36" cy="7" r="1.5"/></g>',
  pedras: '<ellipse cx="20" cy="33" rx="11" ry="8" fill="#8f928b"/><ellipse cx="20" cy="29" rx="8" ry="3.5" fill="#6f8f4a"/><ellipse cx="33" cy="36" rx="7" ry="5" fill="#a3a69e"/><ellipse cx="29" cy="24" rx="5" ry="4" fill="#7d807a"/>',
  caminho: '<ellipse cx="24" cy="30" rx="16" ry="9" fill="#8f8b80"/><ellipse cx="24" cy="28" rx="16" ry="9" fill="#b3ae9f"/>',
  lanterna: '<rect x="18" y="38" width="12" height="4" fill="#9d9b92"/><rect x="22" y="28" width="4" height="10" fill="#a3a198"/><rect x="16" y="26" width="16" height="3" fill="#9d9b92"/><rect x="17" y="17" width="14" height="9" fill="#9d9b92"/><rect x="20" y="19" width="8" height="5" fill="#ffc861"/><path d="M12 17l12-8 12 8z" fill="#7e8f58"/>',
  banco: '<rect x="8" y="24" width="32" height="3.5" rx="1" fill="#9a6a45"/><rect x="8" y="16" width="32" height="3" rx="1" fill="#8b5c3a"/><rect x="10" y="27" width="3" height="13" fill="#6d4a30"/><rect x="35" y="27" width="3" height="13" fill="#6d4a30"/><rect x="10" y="16" width="3" height="10" fill="#6d4a30"/><rect x="35" y="16" width="3" height="10" fill="#6d4a30"/>',
  sino: '<path d="M12 44V8h22" stroke="#7a5236" stroke-width="3" fill="none"/><path d="M30 8v5" stroke="#bbb" stroke-width="1"/><ellipse cx="30" cy="14" rx="6" ry="1.8" fill="#8b5c3a"/><g stroke="#c6ccd4" stroke-width="2.2" stroke-linecap="round"><path d="M26 17v12M29 17v15M32 17v10M35 17v8"/></g>',
  casinha: '<path d="M24 26v19" stroke="#7a5236" stroke-width="3"/><rect x="15" y="14" width="18" height="15" fill="#eadfc4"/><path d="M12 15l12-9 12 9z" fill="#c65a3f"/><circle cx="24" cy="21" r="3" fill="#2a1d14"/>',
  toco: '<path d="M11 18v18c0 3 6 5 13 5s13-2 13-5V18z" fill="#6b4a33"/><ellipse cx="24" cy="18" rx="13" ry="5" fill="#d9b286"/><ellipse cx="24" cy="18" rx="8" ry="3" fill="none" stroke="#b98a5c"/><ellipse cx="24" cy="18" rx="4" ry="1.5" fill="none" stroke="#b98a5c"/><ellipse cx="14" cy="36" rx="5" ry="3" fill="#5f8f3c"/>',
};
function iconeDecor(id) { return `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONES_DEC[id]}</svg>`; }
const ICONES_VIS = {
  koi: '<path d="M8 24c6-8 20-9 28 0-8 9-22 8-28 0z" fill="#f7f3ec"/><path d="M14 20c5-3 12-3 16 1-4 2-11 2-16-1zM20 27c4 2 8 2 11 0" fill="#f06a24"/><path d="M36 24l8-6v12z" fill="#f06a24"/><circle cx="13" cy="23" r="1.3" fill="#222"/>',
  azul: '<path d="M24 22C18 8 6 10 8 20c1 6 9 6 16 4zM24 22c6-14 18-12 16-2-1 6-9 6-16 4z" fill="#2f6fe0" stroke="#0e1628" stroke-width="1.5"/><path d="M24 25c-6 2-12 8-8 12 3 2 7-4 8-10zM24 25c6 2 12 8 8 12-3 2-7-4-8-10z" fill="#4f8ff0" stroke="#0e1628" stroke-width="1.5"/><path d="M24 16v20" stroke="#2a2320" stroke-width="2.2" stroke-linecap="round"/>',
  monarca: '<path d="M24 22C18 8 6 10 8 20c1 6 9 6 16 4zM24 22c6-14 18-12 16-2-1 6-9 6-16 4z" fill="#f08a24" stroke="#1a1210" stroke-width="1.8"/><path d="M24 25c-6 2-12 8-8 12 3 2 7-4 8-10zM24 25c6 2 12 8 8 12-3 2-7-4-8-10z" fill="#f7a64a" stroke="#1a1210" stroke-width="1.8"/><path d="M24 16v20" stroke="#1a1210" stroke-width="2.2" stroke-linecap="round"/><path d="M13 15l6 6M35 15l-6 6" stroke="#1a1210"/>',
  limao: '<path d="M24 22C18 8 6 10 8 20c1 6 9 6 16 4zM24 22c6-14 18-12 16-2-1 6-9 6-16 4z" fill="#f3dc48" stroke="#c9a92a" stroke-width="1.2"/><path d="M24 25c-6 2-12 8-8 12 3 2 7-4 8-10zM24 25c6 2 12 8 8 12-3 2-7-4-8-10z" fill="#fff08a" stroke="#c9a92a" stroke-width="1.2"/><path d="M24 16v20" stroke="#5a4a20" stroke-width="2.2" stroke-linecap="round"/>',
  abelha: '<ellipse cx="17" cy="16" rx="7" ry="4" fill="#dcecf6" opacity=".9" transform="rotate(-25 17 16)"/><ellipse cx="29" cy="15" rx="7" ry="4" fill="#dcecf6" opacity=".9" transform="rotate(25 29 15)"/><ellipse cx="24" cy="28" rx="9" ry="11" fill="#f2c230"/><path d="M15.5 25h17M15 30h18M17 35h14" stroke="#1c1a17" stroke-width="3"/><circle cx="24" cy="16" r="5" fill="#1c1a17"/>',
  beijaflor: '<path d="M10 28c4-8 14-10 20-6 4 3 4 8 0 10-6 3-14 2-20-4z" fill="#2c9e68"/><path d="M28 21l16-6" stroke="#1c1c1c" stroke-width="1.6"/><path d="M12 22C10 12 16 6 20 8c0 6-2 10-8 14z" fill="#7c8f88" opacity=".8"/><path d="M10 28l-6 6 8-2z" fill="#1f5e44"/><circle cx="27" cy="22" r="1.3" fill="#111"/><path d="M22 27c2 1 4 1 6 0" stroke="#d13a4a" stroke-width="2"/>',
  joaninha: '<circle cx="24" cy="27" r="13" fill="#d62f2a"/><path d="M24 14v26" stroke="#141414" stroke-width="1.8"/><circle cx="24" cy="14" r="5" fill="#141414"/>' + circulos([[18, 22], [30, 22], [17, 31], [31, 31], [21, 36], [27, 36]], 2.4, ['#141414']),
  sabia: '<path d="M8 26c2-9 14-13 22-8 6 4 6 12 0 15-8 4-18 2-22-7z" fill="#80735f"/><path d="M12 30c6 4 14 5 20 1-4 6-14 7-20-1z" fill="#e39a4e"/><circle cx="32" cy="20" r="6" fill="#80735f"/><path d="M37 20l7 1-7 2z" fill="#c9a64a"/><circle cx="33" cy="19" r="1.3" fill="#111"/><path d="M8 26l-5-3 3 7z" fill="#5d5040"/>',
  libelula: '<path d="M24 10v30" stroke="#2f7bd6" stroke-width="3" stroke-linecap="round"/><ellipse cx="14" cy="16" rx="10" ry="3" fill="#dfeaf2" stroke="#9fb6c6" stroke-width=".8"/><ellipse cx="34" cy="16" rx="10" ry="3" fill="#dfeaf2" stroke="#9fb6c6" stroke-width=".8"/><ellipse cx="15" cy="22" rx="9" ry="2.6" fill="#dfeaf2" stroke="#9fb6c6" stroke-width=".8"/><ellipse cx="33" cy="22" rx="9" ry="2.6" fill="#dfeaf2" stroke="#9fb6c6" stroke-width=".8"/><circle cx="24" cy="10" r="3.5" fill="#1d4f8f"/>',
  sapo: '<ellipse cx="24" cy="30" rx="15" ry="10" fill="#5aa23c"/><ellipse cx="24" cy="33" rx="9" ry="6" fill="#d9e6a8"/><circle cx="17" cy="21" r="5" fill="#5aa23c"/><circle cx="31" cy="21" r="5" fill="#5aa23c"/><circle cx="17" cy="20" r="2.4" fill="#111"/><circle cx="31" cy="20" r="2.4" fill="#111"/>',
  vagalume: '<circle cx="24" cy="30" r="12" fill="#d6ff7a" opacity=".35"/><circle cx="24" cy="30" r="6" fill="#e9ff9a"/><ellipse cx="24" cy="20" rx="4" ry="6" fill="#3a3326"/><ellipse cx="18" cy="18" rx="5" ry="2.4" fill="#cfd8dc" opacity=".8"/><ellipse cx="30" cy="18" rx="5" ry="2.4" fill="#cfd8dc" opacity=".8"/>',
};
function iconeVisitante(id) { return `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONES_VIS[id]}</svg>`; }
let _gid = 0;
function iconeCristal(c) {
  const id = 'c' + (_gid++), cl = tomHex(c.cor, 0.12), es = tomHex(c.cor, -0.2), cor = c.cor;
  const ponta = (cx, by, w, h, tip, rot = 0) => {
    const x0 = cx - w, x1 = cx + w, yT = by - h, yP = yT - tip;
    return `<g transform="rotate(${rot} ${cx} ${by})"><polygon points="${x0},${by} ${x0},${yT} ${cx},${yP} ${cx},${by + 2}" fill="${cl}"/><polygon points="${cx},${by + 2} ${cx},${yP} ${x1},${yT} ${x1},${by}" fill="${es}"/><polygon points="${x0},${yT} ${cx},${yP} ${cx},${yT + 3}" fill="#ffffff" opacity=".4"/></g>`;
  };
  const rocha = '<ellipse cx="24" cy="41" rx="15" ry="5" fill="#77726b"/>';
  const cubo = (x, y, s) => `<polygon points="${x},${y - s} ${x + s},${y - s / 2} ${x},${y} ${x - s},${y - s / 2}" fill="${cl}"/><polygon points="${x - s},${y - s / 2} ${x},${y} ${x},${y + s} ${x - s},${y + s / 2}" fill="${cor}"/><polygon points="${x + s},${y - s / 2} ${x},${y} ${x},${y + s} ${x + s},${y + s / 2}" fill="${es}"/>`;
  let s = '';
  switch (c.forma) {
    case 'ponta': s = rocha + ponta(16, 40, 4, 12, 5, -25) + ponta(33, 40, 4, 11, 5, 28) + ponta(24, 41, 6, 22, 8); break;
    case 'drusa': s = '<path d="M5 40c2-10 10-16 19-16s17 6 19 16z" fill="#6f6a63"/>' + [[12, 38, -30], [17, 36, -12], [23, 35, 0], [29, 36, 12], [35, 38, 30], [20, 39, -5], [27, 39, 6]].map(([x, y, r]) => ponta(x, y, 2.6, 7 + (x % 3) * 2, 3.5, r)).join(''); break;
    case 'prisma': s = ponta(18, 42, 4.5, 22, c.id === 'turmalina' ? 3 : 1.5, -12) + ponta(28, 43, 5.5, 30, c.id === 'turmalina' ? 3 : 1.5, 6); break;
    case 'torre': s = ponta(24, 44, 5, 30, 6) + `<g stroke="${es}" stroke-width=".6" opacity=".6"><path d="M20 16v26M22 14v29M26 14v29M28 16v26"/></g>`; break;
    case 'bruta': s = `<polygon points="8,38 14,20 26,14 38,20 42,36 28,42" fill="${cor}"/><polygon points="14,20 26,14 24,28" fill="${cl}"/><polygon points="26,14 38,20 24,28" fill="${tomHex(c.cor, 0.05)}"/><polygon points="24,28 38,20 42,36 28,42" fill="${es}"/><polygon points="8,38 14,20 24,28 28,42" fill="${tomHex(c.cor, -0.08)}"/>`; break;
    case 'cubos': s = rocha + cubo(17, 30, 8) + cubo(31, 32, 7) + cubo(24, 22, 9); break;
    case 'octaedro': s = `<polygon points="24,4 38,24 24,44 10,24" fill="${cor}"/><polygon points="24,4 10,24 24,26" fill="${cl}"/><polygon points="24,4 38,24 24,26" fill="${es}"/><polygon points="10,24 24,26 24,44" fill="${c.cor2}"/><polygon points="38,24 24,26 24,44" fill="${tomHex(c.cor2, -0.15)}"/>`; break;
    default: {
      let extra = '';
      if (c.tex === 'faixas') extra = `<g clip-path="url(#k${id})" stroke-width="3" fill="none">${[10, 16, 22, 28, 34, 40].map((y, i) => `<path d="M4 ${y}q20 -6 40 0" stroke="${i % 2 ? '#e0ac48' : '#3a2410'}" opacity=".85"/>`).join('')}</g>`;
      else if (c.tex === 'aneis') extra = `<g clip-path="url(#k${id})" fill="none" stroke="#0b4f33" stroke-width="1.6">${[4, 8, 12, 16, 20].map(r => `<ellipse cx="18" cy="26" rx="${r}" ry="${r * 0.7}"/>`).join('')}</g>`;
      else if (c.tex === 'pintas') extra = circulos([[16, 20], [28, 18], [22, 30], [33, 28], [14, 29], [26, 24]], 1.1, ['#e8c65a']);
      else if (c.tex === 'mancha') extra = '<ellipse cx="18" cy="22" rx="6" ry="4" fill="#8fd0a8" opacity=".5"/><ellipse cx="30" cy="30" rx="5" ry="3" fill="#2f7a4c" opacity=".4"/>';
      if (c.iris) extra += `<ellipse cx="24" cy="25" rx="15" ry="11" fill="url(#i${id})" opacity=".75"/>`;
      s = `<defs><radialGradient id="r${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${cl}"/><stop offset=".6" stop-color="${cor}"/><stop offset="1" stop-color="${c.cor2}"/></radialGradient>
        <linearGradient id="i${id}" x1="0" y1="0" x2="1" y2="1">${c.irisArco > 0.5 ? '<stop offset="0" stop-color="#ff7ad9" stop-opacity=".0"/><stop offset=".3" stop-color="#7affd0"/><stop offset=".55" stop-color="#7ab8ff"/><stop offset=".8" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff7ad9" stop-opacity="0"/>' : c.irisArco > 0 ? '<stop offset="0" stop-color="#2f6fd6" stop-opacity="0"/><stop offset=".4" stop-color="#3fd1ff"/><stop offset=".65" stop-color="#6fe08a"/><stop offset="1" stop-color="#e0c04a" stop-opacity="0"/>' : '<stop offset="0" stop-color="#9fc4ff" stop-opacity="0"/><stop offset=".5" stop-color="#9fc4ff"/><stop offset="1" stop-color="#9fc4ff" stop-opacity="0"/>'}</linearGradient>
        <clipPath id="k${id}"><ellipse cx="24" cy="26" rx="17" ry="12"/></clipPath></defs>
        <ellipse cx="24" cy="38" rx="15" ry="3" fill="#000" opacity=".12"/><ellipse cx="24" cy="26" rx="17" ry="12" fill="url(#r${id})"/>${extra}<ellipse cx="18" cy="20" rx="6" ry="3" fill="#fff" opacity=".45"/>`;
    }
  }
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${s}</svg>`;
}

/* =========================================================
   Interface
   ========================================================= */
let ferramenta = 'mao', comecou = false;
const sel = { semente: null, decor: null, hib: null };
const avisosGuardados = [];
function aviso(rotulo, texto, icone) {
  // Na tela de abertura o aviso ficaria escondido atrás dela e se perderia: guarda para depois
  if (!comecou) { if (avisosGuardados.length < 4) avisosGuardados.push([rotulo, texto, icone]); return; }
  const el = document.createElement('div');
  el.className = 'aviso vidro';
  el.innerHTML = (icone ? '<span class="ic">' + icone + '</span>' : '') + '<div><small>' + rotulo + '</small>' + texto + '</div>';
  const box = $('avisos'); box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.classList.add('sai'); setTimeout(() => el.remove(), 450); }, 3000);
}
function atualizaDica() {
  const el = $('dica');
  if (!comecou) { el.hidden = true; return; }
  let t = '';
  if (ferramenta === 'semear') t = sel.semente ? 'Toque ' + (ESP[sel.semente].agua ? 'no lago' : 'na grama') + ' para plantar ' + ESP[sel.semente].nome.toLowerCase() + (sel.hib != null ? ' cruzada' : '') : 'Escolha uma semente';
  else if (AV.pesca && ferramenta === 'mao') t = AV.pesca.estado === 'fisgada' ? 'Agora! Toque para puxar' : 'Esperando o peixe. Toque quando a boia afundar';
  else if (pegaAv().ativo && ferramenta === 'mao' && !polenMao) t = 'Toque no chão para andar. Toque no lago para pescar';
  else if (polenMao && ferramenta === 'mao') t = 'Pólen de ' + polenMao.p.e.nome.toLowerCase() + ' na mão: toque em outra florida';
  else if (ferramenta === 'regar') t = 'Toque nas plantas para regar. Segure para regar mais';
  else if (ferramenta === 'decorar') t = sel.decor ? 'Toque no chão para colocar' : 'Escolha um item, ou toque num objeto para girar ou tirar';
  else if (!dados.dicas.semeou) t = 'Toque em Semear para plantar';
  else if (!dados.dicas.regou) t = 'Agora toque em Regar e dê água às mudas';
  else if (geodos.length && !dados.dicas.cavou) t = 'Algo brilha na terra. Toque para desenterrar';
  else if (!dados.dicas.girou) t = MOVEL ? 'Arraste para girar a ilha. Belisque para aproximar' : 'Arraste para girar a ilha. Use a rodinha para aproximar';
  el.textContent = t; el.hidden = !t;
}
function abreBandeja(tipo) {
  const lista = $('bandejaLista'), rolagem = lista.scrollLeft;
  lista.innerHTML = '';
  const carta = (icone, nome, extra, ativo, trancada, qtd, acao, ok = true) => {
    const b = document.createElement('button');
    b.className = 'carta' + (trancada ? ' trancada' : '');
    b.setAttribute('aria-pressed', String(!!ativo && ok));
    b.innerHTML = icone + '<span>' + nome + '</span>' + (extra ? '<small>' + extra + '</small>' : '') + (qtd != null ? '<span class="qtd">' + qtd + '</span>' : '');
    b.onclick = acao; lista.appendChild(b);
  };
  if (tipo === 'semear') {
    $('bandejaTitulo').textContent = 'Sementes';
    $('bandejaSub').textContent = dados.liberadas.length + ' de ' + ESPECIES.length + ' liberadas' + (dados.sementes.length ? ' · ' + dados.sementes.length + ' cruzadas' : '');
    for (const e of ESPECIES) {
      const lib = dados.liberadas.includes(e.id), falta = e.desb - dados.floridas;
      carta(iconeEspecie(e.id), e.nome, lib ? '' : (falta === 1 ? 'falta 1 flor' : 'faltam ' + falta + ' flores'), sel.semente === e.id, !lib, null, () => {
        if (!lib) { aviso('Ainda trancada', 'Faça mais ' + falta + (falta === 1 ? ' planta florescer' : ' plantas florescerem'), iconeEspecie(e.id)); Som.nao(); return; }
        sel.hib = null; sel.semente = sel.semente === e.id ? null : e.id; Som.clique(); abreBandeja('semear'); atualizaDica();
      }, sel.hib == null);
    }
    if (dados.sementes.length) {
      const sep = document.createElement('span'); sep.className = 'bandeja-sep'; lista.appendChild(sep);
      dados.sementes.forEach((sm, i) => {
        const e = ESP[sm.e], f = fenotipo(sm.g);
        carta(iconeEspecie(e.id, f.cor), e.nome, descreve(f, sm.base || e.cor) || 'cruzada', sel.hib === i, false, null, () => {
          if (sel.hib === i) { sel.hib = null; sel.semente = null; } else { sel.hib = i; sel.semente = e.id; }
          Som.clique(); abreBandeja('semear'); atualizaDica();
        });
      });
    }
  } else {
    $('bandejaTitulo').textContent = 'Decoração';
    $('bandejaSub').textContent = 'Toque num objeto para girar ou tirar';
    for (const d of DECORS.filter(x => !x.item)) {
      const falta = (d.desb || 0) - dados.floridas, tranc = falta > 0;
      const extra = tranc ? (falta === 1 ? 'falta 1 flor' : 'faltam ' + falta + ' flores') : d.custo ? d.custo + ' adubos · tem ' + dados.adubo : '';
      carta(iconeDecor(d.id), d.nome, extra, sel.decor && sel.decor.t === d.id, tranc, null, () => {
      if (tranc) { aviso('Ainda trancado', 'Faça mais ' + falta + (falta === 1 ? ' planta florescer' : ' plantas florescerem'), iconeDecor(d.id)); Som.nao(); return; }
      if (d.custo && dados.adubo < d.custo) { aviso('Precisa de ' + d.custo + ' adubos', 'Plantas tiradas ou secas viram adubo', iconeAdubo()); Som.nao(); return; }
      sel.decor = sel.decor && sel.decor.t === d.id ? null : { t: d.id }; Som.clique(); abreBandeja('decorar'); atualizaDica();
      });
    }
    for (const d of DECORS.filter(x => x.item && (dados.cesta[x.id] || 0) > 0)) carta(iconeDecor(d.id), d.nome, 'da cesta', sel.decor && sel.decor.t === d.id, false, dados.cesta[d.id], () => {
      sel.decor = sel.decor && sel.decor.t === d.id ? null : { t: d.id }; Som.clique(); abreBandeja('decorar'); atualizaDica();
    });
    const sep = document.createElement('span'); sep.className = 'bandeja-sep'; lista.appendChild(sep);
    const meus = CRISTAIS.filter(c => dados.cristais[c.id]);
    if (!meus.length) { const v = document.createElement('span'); v.className = 'bandeja-vazia'; v.textContent = 'Seus cristais aparecem aqui'; lista.appendChild(v); }
    for (const c of meus) {
      const livres = cristaisLivres(c.id);
      carta(iconeCristal(c), c.nome, '', sel.decor && sel.decor.t === 'cristal' && sel.decor.c === c.id, false, livres, () => {
        if (livres <= 0) { aviso('Todos já estão no jardim', c.nome, iconeCristal(c)); Som.nao(); return; }
        sel.decor = sel.decor && sel.decor.c === c.id ? null : { t: 'cristal', c: c.id }; Som.clique(); abreBandeja('decorar'); atualizaDica();
      });
    }
  }
  lista.scrollLeft = rolagem;
  $('bandeja').hidden = false; document.body.classList.add('com-bandeja');
}
function fechaBandeja() { $('bandeja').hidden = true; document.body.classList.remove('com-bandeja'); }
// No computador a lista também rola com a rodinha e arrastando com o mouse (no celular o dedo já resolve)
(() => {
  const lista = $('bandejaLista');
  lista.addEventListener('wheel', e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d || lista.scrollWidth <= lista.clientWidth) return;
    e.preventDefault();
    lista.scrollLeft += d * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? lista.clientWidth : 1);
  }, { passive: false });
  let arr = null, arrastou = false;
  lista.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    arr = { x: e.clientX, s: lista.scrollLeft, id: e.pointerId }; arrastou = false;
  });
  lista.addEventListener('pointermove', e => {
    if (!arr || e.pointerId !== arr.id) return;
    const dx = e.clientX - arr.x;
    if (!arrastou && Math.abs(dx) > 6) { arrastou = true; lista.style.scrollSnapType = 'none'; try { lista.setPointerCapture(e.pointerId); } catch (err) {} }
    if (arrastou) lista.scrollLeft = arr.s - dx;
  });
  const solta = () => { if (!arr) return; arr = null; lista.style.scrollSnapType = ''; };
  lista.addEventListener('pointerup', solta);
  lista.addEventListener('pointercancel', solta);
  // Depois de arrastar, o clique que vem junto não escolhe a carta
  lista.addEventListener('click', e => { if (arrastou) { e.stopPropagation(); e.preventDefault(); arrastou = false; } }, true);
})();
function escolheFerramenta(f) {
  if (f === 'caderno') { abreCaderno(); return; }
  ferramenta = f;
  document.querySelectorAll('.ferr').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ferr === f)));
  fechaBolha();
  if (f === 'semear') abreBandeja('semear');
  else if (f === 'decorar') abreBandeja('decorar');
  else fechaBandeja();
  Som.clique(); atualizaDica();
}

// Bolha presa a um ponto do jardim
let bolha = null;
const _pb = V();
function mostraBolha(pos, html, dur = 0) {
  const el = $('bolha'); el.innerHTML = html; el.hidden = false;
  bolha = { pos: pos.clone(), ate: dur ? U.tempo.value + dur : 0 };
  posicionaBolha();
  return el;
}
function fechaBolha() { $('bolha').hidden = true; bolha = null; }
function posicionaBolha() {
  if (!bolha) return;
  if (bolha.ate && U.tempo.value > bolha.ate) { fechaBolha(); return; }
  const p = _pb.copy(bolha.pos).project(camera), el = $('bolha');
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = clamp((p.x * 0.5 + 0.5) * innerWidth, w / 2 + 12, innerWidth - w / 2 - 12) + 'px';
  el.style.top = clamp((-p.y * 0.5 + 0.5) * innerHeight, h + 80, innerHeight - 110) + 'px';
}

// Caderno
let abaCaderno = 'plantas';
function diaN() { return Math.floor((Date.now() - dados.criado) / 86400000) + 1; }
function iconeItem(id) {
  const pote = (cor, tampa = '#c9a45a') => `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="13" y="15" width="22" height="26" rx="6" fill="${cor}"/><rect x="12" y="10" width="24" height="7" rx="2" fill="${tampa}"/><rect x="17" y="22" width="14" height="10" rx="2" fill="#fff8" /></svg>`;
  const esp = { flores: 'margarida', camomila: 'camomila', lavanda: 'lavanda', morango: 'morango', girassol: 'girassol', cogumelo: 'cogumelo', fibra: 'samambaia', nectar: 'salvia', acafrao: 'acafrao', lua: 'florlua' }[id];
  if (esp) return iconeEspecie(esp);
  if (id === 'orvalho') return '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 8c7 10 11 16 11 22a11 11 0 0 1-22 0c0-6 4-12 11-22z" fill="#8fd0f0"/><path d="M19 30a5 5 0 0 0 5 5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  if (id === 'comedouro' || id === 'bebedouro') return iconeDecor(id);
  if (id === 'buque') return iconeEspecie('cosmos');
  if (id === 'adubo') return iconeAdubo();
  return pote({ cha: '#d9a441', sache: '#9b7ad6', geleia: '#d8323e', risoto: '#f2c43a', luar: '#7fc8f0' }[id] || '#ccc');
}
function htmlCesta() {
  let h = `<div class="entrada"><div class="ico">${iconePetala()}</div><div><h3>${dados.petalas} pétalas</h3><p>Colha flores tocando nelas no modo Olhar. Venda itens e faça receitas para ganhar mais.</p></div></div>`;
  const itens = Object.entries(dados.cesta).filter(([, n]) => n > 0);
  h += '<h4 class="titulo-sec">Cesta</h4>';
  if (!itens.length) h += '<p class="rodape-caderno" style="text-align:left">Vazia. Toque numa planta florida e escolha Colher.</p>';
  for (const [id, n] of itens) {
    const it = ITENS[id];
    const bt = it.colocavel ? `<button class="bt" data-acao="colocar" data-id="${id}">Colocar</button>` : `<button class="bt" data-acao="vender" data-id="${id}">Vender · ${it.preco}</button>`;
    h += `<div class="entrada"><div class="ico">${iconeItem(id)}</div><div><h3>${it.nome} <span class="qtd-cesta">×${n}</span></h3><p>${it.texto}</p><div class="acoes">${bt}</div></div></div>`;
  }
  h += '<h4 class="titulo-sec">Receitas</h4>';
  for (const r of RECEITAS) {
    const feita = dados.receitas[r.id] || 0, pode = podeFazer(dados.cesta, r);
    const ingr = Object.entries(r.ingr).map(([i, n]) => `<span class="${(dados.cesta[i] || 0) >= n ? 'tem' : 'falta-i'}">${ITENS[i].nome} ${Math.min(dados.cesta[i] || 0, n)}/${n}</span>`).join('');
    const faz = r.adubo ? r.adubo + ' adubos' : ITENS[r.faz].texto;
    h += `<div class="entrada${feita ? '' : ' nova'}"><div class="ico">${iconeItem(r.adubo ? 'adubo' : r.faz)}</div><div><h3>${nomeReceita(r)}${feita ? '' : ' <span class="pilula incomum">Nova</span>'}</h3><p>${faz}</p><div class="ingr">${ingr}</div><div class="acoes"><button class="bt${pode ? ' forte' : ''}" data-acao="fazer" data-id="${r.id}"${pode ? '' : ' disabled'}>Fazer</button>${feita ? `<span class="meta">feita ${feita}×</span>` : ''}</div></div></div>`;
  }
  h += '<h4 class="titulo-sec">Ferramentas</h4>';
  for (const [id, f] of Object.entries(FERRAMENTAS)) {
    const nv = dados.ferr[id], atual = f.niveis[nv - 1], prox = proximoNivel(id, nv);
    const bt = prox ? `<button class="bt${dados.petalas >= prox.custo ? ' forte' : ''}" data-acao="melhorar" data-id="${id}"${dados.petalas >= prox.custo ? '' : ' disabled'}>Melhorar · ${prox.custo} pétalas</button><span class="meta">depois: ${prox.desc.toLowerCase()}</span>` : '<span class="meta">nível máximo</span>';
    const ico = id === 'regador' ? ICO.regar : id === 'tesoura' ? ICO_TESOURA : ICO_CESTO;
    h += `<div class="entrada"><div class="ico">${ico}</div><div><h3>${f.nome} <span class="pilula comum">Nível ${nv}</span></h3><p>${f.texto} ${atual.desc}.</p><div class="acoes">${bt}</div></div></div>`;
  }
  return h;
}
const ICO_CESTO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 20h28l-4 20H14z" fill="#c9935a"/><path d="M12 26h24M13 32h22M18 20l2 20M24 20v20M30 20l-2 20" stroke="#a06e3c" stroke-width="1.6"/><path d="M15 20c0-8 18-8 18 0" stroke="#a06e3c" stroke-width="3" fill="none"/></svg>';
const ICO_TESOURA = '<svg viewBox="0 0 24 24" fill="none" stroke="#2f6a50" stroke-width="1.8" stroke-linecap="round"><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 16L19 4M16 16L5 4"/></svg>';
$('cadCorpo').addEventListener('click', e => {
  const b = e.target.closest('[data-acao]');
  if (!b || b.disabled) return;
  const id = b.dataset.id, acao = b.dataset.acao;
  if (acao === 'vender') {
    const r = vende(dados.cesta, id); if (!r) return;
    dados.cesta = r.cesta; dados.petalas += r.petalas; Som.clique();
  } else if (acao === 'fazer') {
    const rec = RECEITAS.find(x => x.id === id), r = fazer(dados.cesta, rec); if (!r) return;
    const nova = !dados.receitas[id];
    dados.cesta = r.cesta; dados.adubo += r.adubo; dados.receitas[id] = (dados.receitas[id] || 0) + 1;
    Som.desbloqueio(); aviso(nova ? 'Receita nova' : 'Pronto', nomeReceita(rec), iconeItem(rec.adubo ? 'adubo' : rec.faz));
  } else if (acao === 'melhorar') {
    const prox = proximoNivel(id, dados.ferr[id]); if (!prox || dados.petalas < prox.custo) return;
    dados.petalas -= prox.custo; dados.ferr[id]++; Som.desbloqueio();
    aviso(FERRAMENTAS[id].nome + ' melhorado', prox.desc, iconePetala());
  } else if (acao === 'avatar') { ligaAvatar(!pegaAv().ativo); if (pegaAv().ativo) { $('caderno').hidden = true; escolheFerramenta('mao'); return; } }
  else if (acao === 'sentar') { $('caderno').hidden = true; senta(); return; }
  else if (acao === 'joy') { pegaAv().joy = !pegaAv().joy; $('joy').hidden = !(pegaAv().ativo && pegaAv().joy); }
  else if (acao === 'criatura') { pegaAv().criatura = id; montaAvatar(); Som.clique(); }
  else if (acao === 'cor') { pegaAv().cor = +id; montaAvatar(); }
  else if (acao === 'acess') { pegaAv().acess = id; montaAvatar(); }
  else if (acao === 'colocar') {
    $('caderno').hidden = true; sel.decor = { t: id }; escolheFerramenta('decorar'); return;
  }
  atualizaPetalas(); salvar();
  const y = $('cadCorpo').scrollTop; desenhaCaderno(); $('cadCorpo').scrollTop = y;
});
function abreCaderno(aba, abrirId) {
  if (aba) abaCaderno = aba;
  desenhaCaderno(abrirId);
  $('caderno').hidden = false; fechaBolha(); Som.clique();
  if (abrirId) { const el = document.getElementById('cr-' + abrirId); if (el) el.scrollIntoView({ block: 'center' }); }
}
function desenhaCaderno(abrirId) {
  const nEsp = dados.liberadas.length, nCri = CRISTAIS.filter(c => dados.cristais[c.id]).length, nVis = VISITANTES.filter(v => dados.visitantes[v.id]).length;
  $('nPlantas').textContent = ' ' + nEsp + '/' + ESPECIES.length;
  $('nCristais').textContent = ' ' + nCri + '/' + CRISTAIS.length;
  $('nBichos').textContent = ' ' + nVis + '/' + VISITANTES.length;
  $('nEsp').textContent = ' ' + criaturasLiberadas(restauradas()).length + '/' + CRIATURAS.length;
  $('cadResumo').textContent = 'Dia ' + diaN() + ' · ' + plantas.length + (plantas.length === 1 ? ' planta' : ' plantas') + ' · ' + dados.floridas + ' flores já abriram · ' + dados.adubo + (dados.adubo === 1 ? ' adubo' : ' adubos');
  document.querySelectorAll('.aba').forEach(b => b.setAttribute('aria-selected', String(b.dataset.aba === abaCaderno)));
  let h = '';
  $('nCesta').textContent = ' ' + Object.keys(dados.receitas).length + '/' + RECEITAS.length;
  if (abaCaderno === 'cesta') h += htmlCesta();
  else if (abaCaderno === 'espirito') h += htmlEspirito();
  else if (abaCaderno === 'plantas') {
    for (const e of ESPECIES) {
      const lib = dados.liberadas.includes(e.id), n = dados.espFlor[e.id] || 0;
      const meta = !lib ? 'Libera quando ' + e.desb + ' flores tiverem aberto (' + Math.min(dados.floridas, e.desb) + '/' + e.desb + ')' : n ? (e.semFlor ? 'Cresceu ' : 'Floresceu ') + n + (n === 1 ? ' vez' : ' vezes') : 'Leva uns ' + String(e.min).replace('.', ',') + ' min com água para ' + (e.semFlor ? 'crescer' : 'florir');
      const vars = dados.fenos[e.id] || [];
      const varH = vars.length ? `<div class="variedades">${vars.map(k => `<i style="background:${k.slice(0, 7)}" title="${k.slice(7).includes('d') ? 'dobrada ' : ''}${k.slice(7).includes('l') ? 'luminosa' : ''}"></i>`).join('')}<span>${vars.length === 1 ? '1 variedade' : vars.length + ' variedades'}</span></div>` : '';
      const est = e.prefere ? ' · prefere ' + NOME_ESTACAO[e.prefere].toLowerCase() : '';
      h += `<div class="entrada${lib ? '' : ' falta'}"><div class="ico">${iconeEspecie(e.id)}</div><div><h3>${e.nome}${e.fantastica ? ' <span class="pilula lendaria">Fantástica</span>' : ''}</h3><p>${e.texto}</p><div class="meta">${meta}${lib ? est : ''}</div>${varH}</div></div>`;
    }
  } else if (abaCaderno === 'cristais') {
    h += '<p class="rodape-caderno" style="text-align:left;padding:0 2px 4px">Os cristais brotam da terra de tempos em tempos e depois da chuva. Os significados seguem a tradição popular dos cristais.</p>';
    for (const c of CRISTAIS) {
      const n = dados.cristais[c.id] || 0;
      if (!n) { h += `<div class="entrada falta"><div class="ico">${iconeCristal(c)}</div><div><h3>??? <span class="pilula ${c.rar}">${RARIDADE[c.rar]}</span></h3><p>Ainda não encontrado.</p></div></div>`; continue; }
      const noJardim = n - cristaisLivres(c.id);
      h += `<details class="entrada" id="cr-${c.id}"${abrirId === c.id ? ' open' : ''}><summary><div class="ico" style="background:${c.cor}22">${iconeCristal(c)}</div><div><h3>${c.nome} <span class="pilula ${c.rar}">${RARIDADE[c.rar]}</span></h3><div class="palavra">${c.palavra}</div></div><span class="seta">${ICO.seta}</span></summary>
        <div class="cristal-texto"><div class="tags"><span class="tag">Chakra ${c.chakra}</span><span class="tag">Elemento: ${c.elemento}</span><span class="tag">${n}× encontrado · ${noJardim} no jardim</span></div>
        <p>${c.sig}</p><p><span class="rot">Na tradição</span>${c.uso}</p></div></details>`;
    }
  } else {
    for (const v of VISITANTES) {
      const visto = dados.visitantes[v.id];
      h += `<div class="entrada${visto ? '' : ' falta'}"><div class="ico">${iconeVisitante(v.id)}</div><div><h3>${visto ? v.nome : '???'}</h3><p>${visto ? v.texto : v.dica}</p></div></div>`;
    }
    h += '<h4 class="titulo-sec">Peixes · pescados e soltos</h4>';
    for (const f of PEIXES) {
      const n = dados.peixes[f.id] || 0, onde = f.ilhas ? f.ilhas.map(i => BIOMAS[i].nome).join(', ') : 'Qualquer ilha';
      h += `<div class="entrada${n ? '' : ' falta'}"><div class="ico">${iconePeixe(f.cor)}</div><div><h3>${n ? f.nome : '???'} <span class="pilula ${f.rar}">${RARIDADE[f.rar]}</span></h3><p>${n ? f.texto : onde + (f.noite ? ', só à noite' : '') + '.'}</p>${n ? `<div class="meta">Pescado ${n}×</div>` : ''}</div></div>`;
    }
  }
  $('cadCorpo').innerHTML = h;
  $('cadCorpo').scrollTop = 0;
}
document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => { abaCaderno = b.dataset.aba; desenhaCaderno(); Som.clique(); }));
$('cadFechar').innerHTML = ICO.fechar;
$('cadFechar').onclick = () => { $('caderno').hidden = true; };
$('caderno').addEventListener('click', e => { if (e.target.id === 'caderno') $('caderno').hidden = true; });

// Cristal encontrado
let achadoAtual = null;
function mostraAchado(id, novo) {
  const c = CRI[id]; achadoAtual = id;
  $('achTopo').style.setProperty('--aura', c.brilho);
  $('achTopo').innerHTML = iconeCristal(c);
  $('achSobre').textContent = novo ? 'Cristal novo no caderno' : 'Você encontrou mais um';
  $('achNome').textContent = c.nome;
  $('achTags').innerHTML = `<span class="pilula ${c.rar}">${RARIDADE[c.rar]}</span><span class="tag">Chakra ${c.chakra}</span><span class="tag">Elemento: ${c.elemento}</span>`;
  $('achPalavra').textContent = c.palavra;
  $('achSig').textContent = c.sig;
  $('achUso').textContent = c.uso;
  $('achado').hidden = false;
  dados.dicas.cavou = true; atualizaDica();
}
$('achado').addEventListener('click', e => { if (e.target.id === 'achado') $('achado').hidden = true; });
$('achGuardar').onclick =() => { $('achado').hidden = true; Som.clique(); };
$('achColocar').onclick = () => { $('achado').hidden = true; sel.decor = { t: 'cristal', c: achadoAtual }; escolheFerramenta('decorar'); };

// HUD
function pintaBotoesSom() {
  $('btSom').innerHTML = Som.ligado ? ICO.somOn : ICO.somOff;
  $('btSom').classList.toggle('desligado', !Som.ligado);
  $('btSom').setAttribute('aria-label', Som.ligado ? 'Desligar som' : 'Ligar som');
  $('btMusica').innerHTML = Som.musicaOn ? ICO.musOn : ICO.musOff;
  $('btMusica').classList.toggle('desligado', !Som.musicaOn);
  $('btMusica').setAttribute('aria-label', Som.musicaOn ? 'Desligar música' : 'Ligar música');
}
$('btSom').onclick = () => {
  Som.ligado = !Som.ligado; dados.som = Som.ligado;
  if (Som.ctx) Som.mestre.gain.setTargetAtTime(Som.ligado ? 0.9 : 0, Som.ctx.currentTime, 0.15);
  pintaBotoesSom(); salvar();
};
$('btMusica').onclick = () => {
  Som.musicaOn = !Som.musicaOn; dados.musica = Som.musicaOn;
  if (Som.ctx) Som.mus.gain.setTargetAtTime(Som.musicaOn ? 0.9 : 0, Som.ctx.currentTime, 0.4);
  pintaBotoesSom(); salvar();
};
$('chipPetalas').onclick = () => abreCaderno('cesta');
$('btEspirito').onclick = () => abreCaderno('espirito');
$('btEspirito').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><ellipse cx="12" cy="10" rx="6" ry="5"/><path d="M8.5 14.5c0 3 1.5 5.5 3.5 5.5s3.5-2.5 3.5-5.5"/><circle cx="10" cy="10" r=".8" fill="currentColor"/><circle cx="14" cy="10" r=".8" fill="currentColor"/></svg>';
$('chipPetalas').querySelector('.i').innerHTML = iconePetala();
atualizaPetalas();
$('chipTempo').onclick = () => { const e = estadoClima(); aviso(NOME_ESTACAO[estacao] + ' · ' + NOME_CLIMA[e], e === 'seca' ? 'Regue as plantas ou chame a chuva numa nuvem' : e === 'geada' ? 'Lanternas acesas protegem as plantas sensíveis' : 'Toque numa nuvem para chamar a chuva', iconeClima(e)); };
document.querySelectorAll('.ferr').forEach(b => { b.querySelector('.i').outerHTML = ICO[b.dataset.ferr]; b.addEventListener('click', () => escolheFerramenta(b.dataset.ferr)); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('achado').hidden) $('achado').hidden = true;
  else if (!$('caderno').hidden) $('caderno').hidden = true;
  else fechaBolha();
});
pintaBotoesSom();

/* =========================================================
   Câmera e toques
   ========================================================= */
const cam = { az: 0.42, pol: 1.02, zoom: 0.8, base: 40, vAz: 0, vPol: 0, desloc: 0 };
const _alvoCam = V(), _centro = V();
let ultimaInteracao = -99, arrastando = false;
function distanciaBase() {
  const tv = Math.tan(camera.fov * Math.PI / 360), th = tv * camera.aspect;
  return Math.max(8.4 / th, 10.8 / tv);
}
function atualizaCamera(dt) {
  if (!arrastando) {
    cam.az += cam.vAz; cam.pol = clamp(cam.pol + cam.vPol, 0.5, 1.36);
    const k = Math.pow(0.9, dt * 60); cam.vAz *= k; cam.vPol *= k;
  }
  if (!comecou || U.tempo.value - ultimaInteracao > 25) cam.az += dt * 0.03;
  if (AV.sentado) { cam.az += dt * 0.06; cam.zoom += (0.55 - cam.zoom) * Math.min(1, dt * 0.5); }
  const segue = pegaAv().ativo ? 0.85 : 0;
  _centro.x += (AV.pos.x * segue - _centro.x) * Math.min(1, dt * 2.5); _centro.z += (AV.pos.z * segue - _centro.z) * Math.min(1, dt * 2.5);
  const dist = cam.base * cam.zoom, alvoY = lerp(-1.5, 0.3, clamp((1 - cam.zoom) / 0.6, 0, 1));
  camera.position.set(_centro.x + Math.sin(cam.pol) * Math.sin(cam.az) * dist, alvoY + Math.cos(cam.pol) * dist, _centro.z + Math.sin(cam.pol) * Math.cos(cam.az) * dist);
  camera.lookAt(_alvoCam.set(_centro.x, alvoY, _centro.z));
  const desejo = $('bandeja').hidden ? 0 : Math.min(140, innerHeight * 0.16);
  cam.desloc += (desejo - cam.desloc) * Math.min(1, dt * 6);
  if (Math.abs(cam.desloc) > 0.5) camera.setViewOffset(innerWidth, innerHeight, 0, cam.desloc, innerWidth, innerHeight);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function raio(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const alvos = [terreno, lago];
  for (const p of plantas) alvos.push(p.hit);
  for (const o of decors) alvos.push(o.hit);
  for (const g of geodos) alvos.push(g.hit);
  for (const b of bichos) if (!b.morto && b.G.visible) alvos.push(b.hit);
  for (const n of nuvens3d) if (n.m.visible) alvos.push(n.m);
  for (const il of ilhasLonge) alvos.push(il.hit);
  for (const k in pontes) alvos.push(pontes[k]);
  return ray.intersectObjects(alvos, false);
}
function pontoChao(x, y) { const h = raio(x, y).find(k => k.object === terreno || k.object === lago); return h ? h.point : null; }

const toques = new Map();
let gesto = null, regando = null;
cvs.addEventListener('pointerdown', e => {
  if (!comecou) return;
  try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
  toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
  ultimaInteracao = U.tempo.value;
  if (toques.size === 1) {
    gesto = { tipo: 'talvez', x0: e.clientX, y0: e.clientY, t0: performance.now(), id: e.pointerId };
    cam.vAz = cam.vPol = 0;
    regando = ferramenta === 'regar' ? { x: e.clientX, y: e.clientY, t: 0, cd: 0 } : null;
  } else if (toques.size === 2) {
    const [a, b] = [...toques.values()];
    gesto = { tipo: 'pinca', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: cam.zoom, mx: (a.x + b.x) / 2 };
    regando = null; arrastando = true;
  }
});
cvs.addEventListener('pointermove', e => {
  const tq = toques.get(e.pointerId); if (!tq) return;
  const dx = e.clientX - tq.x, dy = e.clientY - tq.y;
  tq.x = e.clientX; tq.y = e.clientY;
  if (!gesto) return;
  ultimaInteracao = U.tempo.value;
  if (gesto.tipo === 'talvez' && Math.hypot(e.clientX - gesto.x0, e.clientY - gesto.y0) > 9) {
    gesto.tipo = 'girar'; arrastando = true; regando = null; fechaBolha();
    if (!dados.dicas.girou) { dados.dicas.girou = true; atualizaDica(); }
  }
  if (gesto.tipo === 'girar') {
    cam.az -= dx * 0.0062; cam.pol = clamp(cam.pol - dy * 0.0045, 0.5, 1.36);
    cam.vAz = -dx * 0.0037; cam.vPol = -dy * 0.0027;
  } else if (gesto.tipo === 'pinca' && toques.size >= 2) {
    const [a, b] = [...toques.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2;
    cam.zoom = clamp(gesto.z0 * gesto.d0 / Math.max(d, 1), 0.4, 1.2);
    cam.az -= (mx - gesto.mx) * 0.005; gesto.mx = mx;
  }
  if (regando) { regando.x = e.clientX; regando.y = e.clientY; }
});
function soltaPonteiro(e) {
  if (!toques.has(e.pointerId)) return;
  toques.delete(e.pointerId);
  if (gesto && gesto.tipo === 'talvez' && e.pointerId === gesto.id && performance.now() - gesto.t0 < 650 && !(regando && regando.t > 0.3)) toqueEm(e.clientX, e.clientY);
  if (toques.size === 0) { gesto = null; arrastando = false; regando = null; }
  else if (gesto && gesto.tipo === 'pinca') gesto = { tipo: 'girar' };
}
cvs.addEventListener('pointerup', soltaPonteiro);
cvs.addEventListener('pointercancel', soltaPonteiro);
cvs.addEventListener('contextmenu', e => e.preventDefault());
cvs.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); cam.zoom = clamp(cam.zoom * (1 + clamp(d, -120, 120) * 0.0012), 0.4, 1.2); ultimaInteracao = U.tempo.value; }, { passive: false });

function toqueEm(x, y) {
  if (AV.sentado) { levanta(); return; }
  const hits = raio(x, y);
  if (!hits.length) { fechaBolha(); return; }
  const tipoDe = h => h.object.userData.tipo;
  if (AV.pesca) {
    if (AV.pesca.estado === 'fisgada' || hits[0].object === lago) return pescaToque();
    paraPesca();
  }
  if (pegaAv().ativo && toqueAvatar(hits, tipoDe)) return;
  const geo = hits.find(h => tipoDe(h) === 'geodo');
  if (geo && geo.distance < hits[0].distance + 1.5) { fechaBolha(); cavaGeodo(geo.object.userData.obj); return; }
  let h = hits[0];
  const bicho = hits.find(k => tipoDe(k) === 'bicho');
  if (bicho && bicho.distance < h.distance + 1) h = bicho;
  if (tipoDe(h) === 'ilha') return tocaIlha(h.object.userData.id);
  if (ferramenta === 'semear') return semearEm(hits);
  if (ferramenta === 'regar') { const p = tipoDe(h) === 'planta' ? h.object.userData.obj.G.position.clone() : (pontoChao(x, y) || h.point); return rega(p, true); }
  if (ferramenta === 'decorar') return decorarEm(hits, h);
  interage(h);
}
// Com o espírito passeando, ele vai até o lugar antes de agir
function toqueAvatar(hits, tipoDe) {
  const h = hits[0], tipo = tipoDe(h), obj = h.object.userData.obj;
  if (tipo === 'ilha' || tipo === 'bicho' || tipo === 'nuvem') return false;
  if (ferramenta === 'decorar') return false;
  const alvo = tipo === 'planta' || tipo === 'decor' ? obj.G.position : tipo === 'geodo' ? V(obj.x, 0, obj.z) : h.point;
  if (ferramenta === 'semear') { vaiAte(alvo, 0.7, () => semearEm(hits)); return true; }
  if (ferramenta === 'regar') { const p = alvo.clone(); if (tipo !== 'planta') p.y = h.point.y; else p.copy(obj.G.position); vaiAte(alvo, 0.9, () => rega(p, true)); return true; }
  if (tipo === 'agua' || h.object === lago) {
    const d = V(h.point.x - LAGO.x, 0, h.point.z - LAGO.z); if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize();
    let m = V(LAGO.x + d.x * LAGO.r * 1.08, 0, LAGO.z + d.z * LAGO.r * 1.08);
    for (let i = 0; i < 12 && !andavel(m.x, m.z); i++) m = V(LAGO.x + d.x * LAGO.r * (1.08 + i * 0.06), 0, LAGO.z + d.z * LAGO.r * (1.08 + i * 0.06));
    const pt = h.point.clone();
    vaiAte(m, 0.12, () => comecaPesca(pt)); return true;
  }
  if (tipo === 'geodo') { vaiAte(alvo, 0.7, () => cavaGeodo(obj)); return true; }
  if (tipo === 'decor' && obj.d.t === 'banco') { vaiAte(alvo, 0.5, () => { AV.rot = obj.G.rotation.y; senta(); }); return true; }
  if (tipo === 'planta' || tipo === 'decor') { vaiAte(alvo, 0.8, () => interage(h)); return true; }
  if (h.object === terreno) { fechaBolha(); vaiAte(h.point, 0.12, null); explode(h.point.clone().add(V(0, 0.03, 0)), ['#ffffff', '#e9ffc8'], 5, { normal: true, vel: 0.3, vida: 0.5, tam: 0.04, grav: 1, forca: 1.5 }); return true; }
  return false;
}
function falha(p, msg) {
  aviso('Não dá aqui', msg); Som.nao();
  explode(V(p.x, p.y + 0.08, p.z), ['#ff8f7a'], 6, { vel: 0.4, vida: 0.5, tam: 0.07, grav: 0, forca: 1.4 });
}
function semearEm(hits) {
  if (!sel.semente) { aviso('Escolha uma semente', 'Toque numa das sementes da bandeja', iconeEspecie('margarida')); return; }
  const e = ESP[sel.semente];
  const h = hits.find(k => k.object === (e.agua ? lago : terreno)) || hits.find(k => k.object === terreno || k.object === lago);
  if (!h) return;
  const p = h.point;
  if (plantas.length >= LIMITE_PLANTAS) return falha(p, 'O jardim está cheio. Tire alguma planta no modo Decorar.');
  const erro = checaLugar(p.x, p.z, RAIO_PORTE[e.porte], !!e.agua);
  if (erro) return falha(p, erro);
  const hib = sel.hib != null ? dados.sementes[sel.hib] : null;
  const nova = criaPlanta(e.id, p.x, p.z, 0.02, 0.6, hib && hib.g);
  if (hib) { dados.sementes.splice(sel.hib, 1); sel.hib = null; sel.semente = null; abreBandeja('semear'); }
  nova.pulo = 1;
  explode(V(p.x, p.y + 0.05, p.z), ['#6b4a30', '#8a6a44', '#9fd66a'], 10, { normal: true, vel: 0.6, vida: 0.7, tam: 0.06, grav: 3, forca: 1 });
  Som.plantar();
  if (!dados.dicas.semeou) dados.dicas.semeou = true;
  atualizaDica(); salvar();
}
function decorarEm(hits, h) {
  const tipo = h.object.userData.tipo, obj = h.object.userData.obj;
  if (tipo === 'planta' || tipo === 'decor') return editaObjeto(obj, tipo);
  if (!sel.decor) { aviso('Escolha um item', 'Ou toque num objeto do jardim para girar ou tirar'); return; }
  const hc = hits.find(k => k.object === terreno); if (!hc) return;
  const p = hc.point, cristal = sel.decor.t === 'cristal';
  if (cristal && cristaisLivres(sel.decor.c) <= 0) { aviso('Todos já estão no jardim', CRI[sel.decor.c].nome); return; }
  const erro = checaLugar(p.x, p.z, cristal ? 0.32 : DEC[sel.decor.t].raio, false);
  if (erro) return falha(p, erro);
  const custo = !cristal && DEC[sel.decor.t].custo || 0, doItem = !cristal && DEC[sel.decor.t].item;
  if (doItem && !(dados.cesta[sel.decor.t] > 0)) { sel.decor = null; abreBandeja('decorar'); return; }
  if (doItem) dados.cesta = soma(dados.cesta, { [sel.decor.t]: 1 }, -1);
  if (custo && dados.adubo < custo) { sel.decor = null; abreBandeja('decorar'); return falha(p, 'Precisa de ' + custo + ' adubos'); }
  dados.adubo -= custo;
  const r = Math.atan2(camera.position.x - p.x, camera.position.z - p.z) + rnd(-0.3, 0.3);
  const o = criaDecor(Object.assign({}, sel.decor, { x: +p.x.toFixed(3), z: +p.z.toFixed(3), r: +r.toFixed(2) }));
  o.pulo = 1;
  Som.plantar();
  explode(V(p.x, p.y + 0.05, p.z), ['#a8a397', '#d9d2c0'], 8, { normal: true, vel: 0.6, vida: 0.6, tam: 0.06, grav: 3, forca: 1 });
  if (cristal) { Som.tigela(CRI[sel.decor.c]); if (cristaisLivres(sel.decor.c) <= 0) sel.decor = null; abreBandeja('decorar'); atualizaDica(); }
  if (doItem) { const t = sel.decor.t; if (!(dados.cesta[t] > 0)) sel.decor = null; abreBandeja('decorar'); atualizaDica(); aviso(DEC[t].nome, DEC[t].texto, iconeDecor(t)); }
  if (custo) { if (dados.adubo < custo) sel.decor = null; abreBandeja('decorar'); atualizaDica(); aviso('Regador automático', 'Rega sozinho tudo em volta', iconeDecor('aspersor')); }
  salvar();
}
function editaObjeto(obj, tipo) {
  const ehPlanta = tipo === 'planta', cristal = !ehPlanta && obj.d.t === 'cristal';
  const nome = ehPlanta ? obj.e.nome : obj.nome;
  const alt = ehPlanta ? obj.m.hitY * 2 * obj.sp * TAM + 0.1 : obj.hitY * 2 + 0.1;
  const el = mostraBolha(obj.G.position.clone().add(V(0, alt, 0)), `<h4>${nome}</h4><div class="bolha-bts">${ehPlanta ? '' : '<button class="bt" data-a="girar">Girar</button>'}<button class="bt perigo" data-a="tirar">${cristal || DEC[obj.d.t]?.item ? 'Guardar' : ehPlanta ? 'Virar adubo' : 'Tirar'}</button><button class="bt" data-a="x">Fechar</button></div>`);
  el.querySelector('[data-a=tirar]').onclick = () => {
    if (ehPlanta) { fechaBolha(); viraAdubo(obj); }
    else { const c = DEC[obj.d.t] && DEC[obj.d.t].custo, it = DEC[obj.d.t] && DEC[obj.d.t].item; removeDecor(obj); if (c) dados.adubo += c; if (it) dados.cesta = soma(dados.cesta, { [obj.d.t]: 1 }); }
    Som.plantar(); fechaBolha(); salvar();
    if (!$('bandeja').hidden && ferramenta === 'decorar') abreBandeja('decorar');
  };
  const g = el.querySelector('[data-a=girar]');
  if (g) g.onclick = () => { obj.d.r = +(((obj.d.r || 0) + Math.PI / 4) % TAU).toFixed(3); obj.G.rotation.y = obj.d.r; obj.pulo = 1; Som.clique(); salvar(); };
  el.querySelector('[data-a=x]').onclick = fechaBolha;
}
function interage(h) {
  const tipo = h.object.userData.tipo, obj = h.object.userData.obj, p = h.point;
  if (tipo === 'planta') tocaPlanta(obj);
  else if (tipo === 'decor') tocaDecor(obj);
  else if (tipo === 'bicho') { COMPORTA[obj.tipo].toque(obj); mostraBolha(obj.pos.clone().add(V(0, 0.25, 0)), `<h4>${VIS[obj.sub].nome}</h4>`, 1.8); }
  else if (tipo === 'nuvem') { chuvaForcada = 25; aviso('Chuvinha', 'A nuvem vai regar o jardim', iconeClima('chuva')); Som.clique(); }
  else if (tipo === 'agua') { onda(p.x, p.z, 1); Som.plop(); chamaKoi(p.x, p.z); explode(p, ['#dff3f7', '#ffffff'], 6, { normal: true, vel: 0.5, vida: 0.5, tam: 0.05, grav: 3, forca: 1.2 }); fechaBolha(); }
  else { fechaBolha(); explode(V(p.x, p.y + 0.05, p.z), ['#b8e08a', '#e9ffc8'], 5, { vel: 0.35, vida: 0.7, tam: 0.05, grav: 0.3, forca: 1.6 }); }
}
function tocaPlanta(p) {
  const d = p.d, pct = Math.round(d.g * 100);
  if (d.m) {
    const el = mostraBolha(p.G.position.clone().add(V(0, 0.5, 0)), `<h4>${p.e.nome}</h4><p>Secou</p><div class="bolha-bts"><button class="bt forte" data-a="adubo">Virar adubo</button></div>`, 5);
    el.querySelector('[data-a=adubo]').onclick = () => { fechaBolha(); viraAdubo(p); Som.plantar(); };
    return;
  }
  p.pulo = 1; Som.notaPlanta(p.e.nota);
  if (d.g >= 1) {
    if (d.e === 'dente') { soprarDente(p); fechaBolha(); return; }
    const c = p.cabeca(V());
    if (p.m.arvore) {
      for (let i = 0; i < 28; i++) {
        const x = c.x + rnd(-1, 1) * TAM, z = c.z + rnd(-1, 1) * TAM;
        emite(SN, { x, y: c.y + rnd(-0.3, 0.6), z, vx: rnd(-0.3, 0.3), vy: -0.1, vz: rnd(-0.3, 0.3), grav: 0.3, arrasto: 1.2, onda: 1, vida: 6, tam: 0.075, cor: lin(d.e === 'ipe' ? '#ffd84a' : escolhe(['#f9c9da', '#f6b3c9'])), piso: hTerreno(x, z) + 0.03 });
      }
    } else explode(c, ['#fff3a0', '#ffd84a', p.fen ? p.fen.cor : p.e.cor], 12, { vel: 0.5, vida: 1.2, tam: 0.07, grav: -0.1, forca: 2.5 });
    if (!p.gen) {
      const el = mostraBolha(c.clone().add(V(0, 0.25, 0)), `<h4>${p.e.nome}</h4><p>${p.e.semFlor ? 'Crescida' : 'Florida'}</p><div class="bolha-bts"><button class="bt forte" data-a="colher">Colher</button></div>`, 4);
      el.querySelector('[data-a=colher]').onclick = () => { fechaBolha(); colher(p); };
      return;
    }
    const podeCruzar = polenMao && polenMao.e === d.e && polenMao.p !== p && polenMao.p.vivo;
    const desc = descreve(p.fen, p.corBase);
    const el = mostraBolha(c.clone().add(V(0, 0.25, 0)), `<h4>${p.e.nome}</h4><p>Florida${desc ? ' · ' + desc : ''}</p><div class="bolha-bts">${podeCruzar ? '<button class="bt forte" data-a="cruzar">Polinizar</button>' : '<button class="bt forte" data-a="colher">Colher</button>'}<button class="bt" data-a="polen">${polenMao && polenMao.p === p ? 'Pólen na mão' : 'Pegar pólen'}</button></div>`, 5);
    const bh = el.querySelector('[data-a=colher]');
    if (bh) bh.onclick = () => { fechaBolha(); colher(p); };
    const bc = el.querySelector('[data-a=cruzar]');
    if (bc) bc.onclick = () => {
      fechaBolha();
      if (dados.sementes.length >= limiteSementes()) { aviso('Bolsa de sementes cheia', 'Plante algumas antes de cruzar mais', iconeEspecie(d.e)); Som.nao(); return; }
      const sem = novaSemente(p, polenMao.gen); polenMao = null; Som.desbloqueio();
      aviso('Semente nova', p.e.nome + ' cruzada · veja em Semear', iconeEspecie(d.e, fenotipo(sem.g).cor)); atualizaDica();
    };
    el.querySelector('[data-a=polen]').onclick = () => {
      polenMao = { e: d.e, gen: p.gen, p }; fechaBolha(); Som.clique();
      explode(c, ['#ffe27a', '#ffd84a'], 8, { vel: 0.3, vida: 0.8, tam: 0.05, grav: -0.1, forca: 2.5 });
      aviso('Pólen na mão', 'Toque em outra ' + p.e.nome.toLowerCase() + ' florida para polinizar', iconeEspecie(d.e, p.fen.cor)); atualizaDica();
    };
  } else {
    const sede = d.a < 0.02, fraca = (d.h ?? 1) < 0.6, f = fatorEstacao(p.e.prefere, estacao);
    const est = f > 1 ? ' · adora o ' + NOME_ESTACAO[estacao].toLowerCase() : f < 1 ? ' · devagar no ' + NOME_ESTACAO[estacao].toLowerCase() : '';
    const adubar = !d.ad && dados.adubo > 0 ? `<div class="bolha-bts"><button class="bt forte" data-a="adubar">Adubar (${dados.adubo})</button></div>` : '';
    const el = mostraBolha(p.G.position.clone().add(V(0, (p.m.hitY * 2 * p.sp + 0.15) * TAM, 0)),
      `<h4>${p.e.nome}</h4><p>Crescendo · ${pct}% · ${fraca ? 'murchando' : sede ? 'com sede' : 'regada'}${d.ad ? ' · adubada' : ''}${est}</p><div class="barra"><i style="width:${pct}%"></i></div>${adubar}`, adubar ? 5 : 3);
    const b = el.querySelector('[data-a=adubar]');
    if (b) b.onclick = () => {
      d.ad = 1; dados.adubo--; fechaBolha(); Som.plantar(); p.pulo = 1;
      explode(p.G.position.clone().add(V(0, 0.1, 0)), ['#6b4a30', '#9fd66a', '#e6ffd0'], 10, { normal: true, vel: 0.5, vida: 0.9, tam: 0.06, grav: 1, forca: 1.5 });
      aviso('Adubada', p.e.nome + ' cresce duas vezes mais rápido', iconeAdubo()); salvar();
    };
  }
}
function tocaDecor(o) {
  o.pulo = 1;
  if (o.d.t === 'cristal') {
    const c = CRI[o.d.c];
    Som.tigela(c);
    explode(o.G.position.clone().add(V(0, 0.25, 0)), [c.brilho, '#ffffff'], 12, { vel: 0.5, vida: 1.2, tam: 0.1, grav: -0.2, forca: 2.6 });
    const el = mostraBolha(o.G.position.clone().add(V(0, 0.55, 0)), `<h4>${c.nome}</h4><p>${c.palavra} · chakra ${c.chakra}</p><div class="bolha-bts"><button class="bt forte" data-a="ler">Ler o significado</button></div>`, 6);
    el.querySelector('[data-a=ler]').onclick = () => abreCaderno('cristais', c.id);
  } else if (o.d.t === 'lanterna') {
    o.acende(!o.aceso); Som.lanterna(o.aceso); salvar();
    const txt = o.aceso ? (noite > 0.3 ? 'Acesa' : 'Acesa · brilha mais quando escurecer') : 'Apagada';
    mostraBolha(o.G.position.clone().add(V(0, 1, 0)), `<h4>Lanterna</h4><p>${txt}</p>`, 2);
  }
  else if (o.d.t === 'sino') { o.toca = 1; Som.sino(1); }
  else if (o.d.t === 'casinha') Som.piu(1);
  else Som.notaPlanta(3);
}

// Regador
const regador = (() => {
  const k = new Kit();
  k.add(new THREE.CylinderGeometry(0.13, 0.15, 0.24, 16), '#4f9f8a');
  tronco(k, V(0.1, -0.05, 0), V(0.35, 0.12, 0), 0.026, 0.016, '#4f9f8a', 8);
  k.add(new THREE.CylinderGeometry(0.04, 0.02, 0.03, 10), '#3f8a75', MY(V(0.36, 0.13, 0), V(1, 0.6, 0)));
  k.add(new THREE.TorusGeometry(0.09, 0.016, 6, 16, Math.PI), '#3f8a75', M(-0.03, 0.12, 0));
  const m = new THREE.Mesh(k.build(), MAT_BRILHOSO); m.visible = false; m.castShadow = true; m.rotation.order = 'YXZ';
  scene.add(m);
  return m;
})();
let regadorT = 0;
const _tip = V();
function rega(p, comSom) {
  const ya = cam.az;
  regador.rotation.set(0, ya, -0.5);
  _tip.set(0.37 * Math.cos(ya), -0.05, -0.37 * Math.sin(ya));
  regador.position.set(p.x - _tip.x, p.y + 0.95 - _tip.y, p.z - _tip.z);
  regador.visible = true; regadorT = 0.9;
  for (let i = 0; i < 16; i++) emite(SN, {
    x: p.x + rnd(-0.06, 0.06), y: p.y + 0.9, z: p.z + rnd(-0.06, 0.06), vx: rnd(-0.25, 0.25), vy: rnd(-0.6, -0.1), vz: rnd(-0.25, 0.25),
    grav: 6, arrasto: 0.2, vida: 0.65, tam: 0.05, cor: lin('#a9dcf5'), forca: 1.3, piso: p.y + 0.02, sai: 0.25,
  });
  if (comSom) Som.regar(0.9);
  if (p.y <= NIVEL + 0.03) onda(p.x, p.z, 0.6);
  let n = 0;
  for (const pl of plantas) {
    if (Math.hypot(pl.d.x - p.x, pl.d.z - p.z) > valorFerramenta('regador', dados.ferr.regador)) continue;
    pl.d.a = 1; n++;
    if (pl.d.g < 1 && U.tempo.value - (pl.ultRega || -9) > 1.2) {
      pl.ultRega = U.tempo.value;
      pl.d.g = Math.min(1, pl.d.g + 0.06);
      if (pl.d.g >= 1 && !pl.d.f) floresceu(pl);
      explode(pl.G.position.clone().add(V(0, 0.2, 0)), ['#9ff0b0', '#e6ffd0'], 5, { vel: 0.4, vida: 0.8, tam: 0.06, grav: -0.3, forca: 2 });
    }
    pl.pulo = Math.max(pl.pulo, 0.5);
  }
  if (n && !dados.dicas.regou) { dados.dicas.regou = true; atualizaDica(); }
}

/* =========================================================
   Início
   ========================================================= */
for (const d of dados.plantas) if (ESP[d.e]) { const p = new Planta(d); plantas.push(p); if (d.m) p.pintaSeca(); }
dados.adubo = dados.adubo || 0; dados.hem = dados.hem || 'sul'; dados.sementes = dados.sementes || []; dados.fenos = dados.fenos || {};
dados.avatar = Object.assign({ ativo: false, criatura: 'kodama', cor: 0, acess: 'nenhum', joy: false }, dados.avatar); dados.peixes = dados.peixes || {};
dados.petalas = dados.petalas || 0; dados.cesta = dados.cesta || {}; dados.receitas = dados.receitas || {}; dados.ferr = Object.assign({ regador: 1, tesoura: 1, cesto: 1 }, dados.ferr);
verificaDesbloqueios(true); // espécies novas de uma versão nova já liberadas pelo progresso
for (const d of dados.decor || []) if (d.t === 'cristal' ? CRI[d.c] : DEC[d.t]) decors.push(new Decor(d));
for (const g of dados.geodos || []) geodos.push(new Geodo(g.x, g.z));
dados.espFlor = dados.espFlor || {}; dados.dicas = dados.dicas || {}; dados.cristais = dados.cristais || {}; dados.visitantes = dados.visitantes || { koi: true };
const resumoFora = (() => {
  const fora = clamp((Date.now() - (dados.visto || Date.now())) / 1000, 0, 7 * 86400);
  if (fora < 60) return null;
  let cresceram = 0, floresceram = 0, novos = 0;
  for (const p of plantas) {
    const d = p.d;
    if (d.m) continue;
    const r = cresceAusente(d.g, d.a, fora, taxaCresc(p), temAspersor(p) || !!p.e.agua), g0 = d.g;
    if (d.g < 1) {
      d.g = r.g;
      if (d.g > g0 + 0.01) cresceram++;
      if (d.g >= 1 && !d.f) { floresceu(p, true); floresceram++; }
      p.visual();
    }
    d.a = r.a;
  }
  for (let i = 0, n = Math.floor(fora / 1800); i < n; i++) if (novoGeodo()) novos++;
  return { cresceram, floresceram, novos };
})();


/* =========================================================
   Arquipélago: ilhas ao longe, pontes, viagem e restauração
   ========================================================= */
function restAtual() { return infoIlha(ILHA.id).rest; }
function aplicaRestauro() {
  U_EST.seco.value = (1 - restAtual()) * 0.85;
  grama.count = Math.round(grama.userData.total * perfil(nivelQ, window.devicePixelRatio || 1).grama * (0.3 + 0.7 * restAtual()));
  florzinhas.visible = restAtual() > 0.55;
}
function restaura(p, silencioso) {
  const info = infoIlha(ILHA.id);
  if (info.rest >= 1) return;
  const antes = info.rest;
  info.rest = avancaRestauro(info.rest, ILHA.nativas.includes(p.e.id));
  if (silencioso) return; // no carregamento, aplicaRestauro roda depois da qualidade
  aplicaRestauro();
  if (info.rest >= 1) {
    dados.petalas += 200; atualizaPetalas();
    setTimeout(() => { aviso('Ilha restaurada', ILHA.nome + ' voltou a florescer · +200 pétalas', iconeEspecie(ILHA.nativas[0])); Som.desbloqueio(); }, 1800);
    explode(V(0, 2, 0), ['#9ff0b0', '#ffffff', '#fff3a0'], 40, { vel: 2, vida: 2, tam: 0.12, grav: 0.4 });
  } else if (Math.floor(antes * 4) < Math.floor(info.rest * 4)) {
    setTimeout(() => aviso('A ilha está voltando', ILHA.nome + ' · ' + Math.round(info.rest * 100) + '% restaurada', iconeEspecie(ILHA.nativas[0])), 1800);
  }
}
// Modelo simples de uma ilha vista de longe (um só desenho por ilha)
function modeloIlhaLonge(b) {
  const k = new Kit(), r = aleat(Math.floor(b.fase * 1000) + 7), seca = infoIlha(b.id).rest < 1;
  const cor = i => seca ? ['#9a8a5a', '#b8a46a', '#8a7a4e'][i] : b.verde[i];
  const topo = new THREE.CircleGeometry(1, 40, 0, TAU);
  const P = topo.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), th = Math.atan2(y, x), s = raioDe(b, th); P.setXY(i, x * s, y * s); }
  k.add(topo, (lx, ly) => grad(cor(2), cor(1), ruido(lx * 0.5, ly * 0.5) * 0.5 + 0.5), M(0, 0, 0, -Math.PI / 2, 0, 0)); topo.dispose();
  const baixo = new THREE.ConeGeometry(1, 1, 40, 5, true);
  const Q = baixo.attributes.position;
  for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), th = Math.atan2(z, x), s = raioDe(b, th) * (1 + 0.08 * ruido(x * 3, y * 4 + z)); Q.setXYZ(i, x * s, y * 7, z * s); }
  k.add(baixo, (lx, ly) => jit(ESTRATOS[((Math.floor(-ly * 2.5) % 6) + 6) % 6], 0.15, Math.floor(-ly * 4)), M(0, -3.5, 0, Math.PI, 0, 0)); baixo.dispose();
  k.add(new THREE.CircleGeometry(b.lago.r, 24), '#3f8fa0', M(b.lago.x, 0.04, b.lago.z, -Math.PI / 2, 0, 0));
  const nArv = seca ? 2 : 6;
  for (let i = 0; i < nArv; i++) {
    const a = r() * TAU, d = 1.5 + r() * 3.5, x = Math.cos(a) * d * b.escala, z = Math.sin(a) * d * b.escala;
    if (Math.hypot(x - b.lago.x, z - b.lago.z) < b.lago.r + 0.6) continue;
    tronco(k, V(x, 0, z), V(x, 1.2, z), 0.12, 0.08, '#5e3f36', 5);
    k.add(GEO.icosa1, seca ? '#8a7a52' : escolhe(b.florzinhas.concat(b.verde[1], b.verde[0])), M(x, 1.6, z, r(), r(), 0, 0.8, 0.7, 0.8), true);
  }
  return k.build();
}
const ilhasLonge = [];
for (const b of Object.values(BIOMAS)) {
  if (b.id === ILHA.id) continue;
  const [x, y, z] = relativa(ILHA, b);
  const m = new THREE.Mesh(modeloIlhaLonge(b), MAT.solido);
  m.position.set(x, y, z); m.receiveShadow = false;
  const hit = new THREE.Mesh(GEO.hit, MAT.hit); hit.scale.set(7 * b.escala, 4, 7 * b.escala); hit.position.y = -1;
  hit.userData = { tipo: 'ilha', id: b.id }; m.add(hit);
  scene.add(m);
  ilhasLonge.push({ b, m, hit, y, fase: Math.random() * TAU });
}
// Ponte de corda: tábuas penduradas entre a beira desta ilha e a outra
function pontePara(b) {
  const [x, y, z] = relativa(ILHA, b), th = Math.atan2(z, x);
  const ini = V(Math.cos(th) * (raioIlha(th) - 0.4), 0, Math.sin(th) * (raioIlha(th) - 0.4));
  ini.y = hTerreno(ini.x, ini.z) + 0.02;
  const thB = th + Math.PI, fim = V(x + Math.cos(thB) * (raioDe(b, thB) - 0.6), y + 0.05, z + Math.sin(thB) * (raioDe(b, thB) - 0.6));
  const k = new Kit(), dir = V().subVectors(fim, ini), L = dir.length(), lado = V(-dir.z, 0, dir.x).normalize(), N = Math.round(L / 0.42);
  const ponto = t => V().lerpVectors(ini, fim, t).add(V(0, -Math.sin(t * Math.PI) * L * 0.07, 0));
  let ant = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = ponto(t), q = ponto(Math.min(1, t + 0.01)), fr = V().subVectors(q, p).normalize();
    k.add(GEO.caixa, jit('#9a6a45', 0.2, i), MB(p, fr, UP, 0.95, 0.05, 0.26), true);
    for (const l of [-1, 1]) {
      const c = p.clone().addScaledVector(lado, 0.5 * l).add(V(0, 0.5, 0));
      if (ant) tronco(k, ant[l < 0 ? 0 : 1], c, 0.018, 0.018, '#c9b48a', 4);
      if (i % 5 === 0) tronco(k, p.clone().addScaledVector(lado, 0.48 * l), c, 0.03, 0.03, '#7a5236', 5);
    }
    ant = [p.clone().addScaledVector(lado, -0.5).add(V(0, 0.5, 0)), p.clone().addScaledVector(lado, 0.5).add(V(0, 0.5, 0))];
  }
  const m = new THREE.Mesh(k.build(), MAT.solido); m.castShadow = false; m.receiveShadow = true;
  m.userData = { tipo: 'ilha', id: b.id };
  scene.add(m);
  return m;
}
const pontes = {};
function desenhaPontes() {
  for (const b of Object.values(BIOMAS)) {
    if (b.id === ILHA.id || pontes[b.id]) continue;
    // Toda ponte sai da Ilha do Jardim; das outras ilhas, só a ponte de volta
    const ligada = ILHA.id === 'jardim' ? dados.pontes.includes(b.id) : b.id === 'jardim';
    if (ligada) pontes[b.id] = pontePara(b);
  }
}
desenhaPontes();
function tocaIlha(id) {
  const b = BIOMAS[id], aberta = id === 'jardim' || dados.pontes.includes(id), info = infoIlha(id);
  const il = ilhasLonge.find(o => o.b.id === id), pos = il ? il.m.position.clone().add(V(0, 2.5, 0)) : V(0, 2, 0);
  const rest = id === 'jardim' ? '' : ` · ${Math.round(info.rest * 100)}% restaurada`;
  const nativas = b.nativas.slice(0, 4).map(e => ESP[e].nome.toLowerCase()).join(', ');
  let corpo, bt = '';
  if (aberta) { corpo = `${b.texto}${rest}`; bt = `<button class="bt forte" data-a="ir">Viajar</button>`; }
  else {
    const falta = faltaPonte(b, dados.floridas, dados.petalas, restauradas());
    corpo = `${b.texto} Nativas crescem mais rápido: ${nativas}.`;
    bt = falta ? `<p class="falta-ponte">${falta}</p>` : `<button class="bt forte" data-a="ponte">Construir ponte · ${b.ponte.custo} pétalas</button>`;
  }
  const el = mostraBolha(pos, `<h4>${b.nome}</h4><p>${corpo}</p><div class="bolha-bts">${bt}<button class="bt" data-a="x">Fechar</button></div>`, 8);
  el.querySelector('[data-a=x]').onclick = fechaBolha;
  const bp = el.querySelector('[data-a=ponte]');
  if (bp) bp.onclick = () => {
    if (faltaPonte(b, dados.floridas, dados.petalas, restauradas())) return;
    dados.petalas -= b.ponte.custo; dados.pontes.push(id); atualizaPetalas(); fechaBolha();
    desenhaPontes(); Som.desbloqueio();
    aviso('Ponte pronta', 'Toque na ' + b.nome + ' para viajar', iconeEspecie(b.nativas[0])); salvar();
  };
  const bi = el.querySelector('[data-a=ir]');
  if (bi) bi.onclick = () => viaja(id);
}
function viaja(id) {
  if (id === ILHA.id) return;
  fechaBolha(); salvar();
  const aqui = infoIlha(ILHA.id);
  aqui.plantas = dados.plantas; aqui.decor = dados.decor; aqui.geodos = dados.geodos; aqui.proxGeodo = dados.proxGeodo;
  const la = infoIlha(id);
  dados.plantas = la.plantas || []; dados.decor = la.decor || []; dados.geodos = la.geodos || [{ x: 0.5, z: -1.2 }];
  if (la.proxGeodo != null) dados.proxGeodo = la.proxGeodo;
  delete la.plantas; delete la.decor; delete la.geodos;
  dados.ilhaAtual = id; dados.visto = Date.now();
  importando = true; grava(dados); // nada mais grava por cima até recarregar
  try { sessionStorage.setItem('jardim-viagem', id); } catch (e) {}
  Som.clique();
  $('viagem').querySelector('b').textContent = BIOMAS[id].nome;
  $('viagem').hidden = false; requestAnimationFrame(() => $('viagem').classList.add('on'));
  setTimeout(() => location.reload(), 900);
}


/* =========================================================
   Personagem: espírito que passeia, rega e planta de perto, pesca e contempla
   ========================================================= */
const AV = { G: null, corpo: null, asas: null, vara: null, pos: V(0, 0, 3.6), alvo: null, raioAlvo: 0.2, cb: null, rot: 0, sentado: false, pesca: null, achado: 45, joy: { x: 0, y: 0 }, teclas: new Set(), passo: 0 };
const pegaAv = () => dados.avatar;
function habilidade(id) { return pegaAv().ativo && pegaAv().criatura === id; }
function curupiraPerto(p) { return habilidade('curupira') && Math.hypot(p.d.x - AV.pos.x, p.d.z - AV.pos.z) < 3; }
function modeloAvatar(id, cor, acess) {
  const k = new Kit(), out = { cabecaY: 0.5 };
  const olhos = (y, z, s = 1) => { for (const l of [-1, 1]) k.add(GEO.esferaP, '#1e1a18', M(l * 0.055 * s, y, z, 0, 0, 0, 0.022 * s, 0.032 * s, 0.012)); };
  if (id === 'kodama') {
    k.add(GEO.esfera, cor, M(0, 0.2, 0, 0, 0, 0, 0.1, 0.16, 0.09));
    k.add(GEO.esfera, cor, M(0, 0.45, 0, 0.1, 0, 0, 0.17, 0.14, 0.15));
    olhos(0.46, 0.135); k.add(GEO.esferaP, '#1e1a18', M(0, 0.4, 0.14, 0, 0, 0, 0.02, 0.012, 0.01));
    for (const l of [-1, 1]) tronco(k, V(l * 0.08, 0.27, 0), V(l * 0.15, 0.17, 0.02), 0.025, 0.02, cor, 5);
    out.cabecaY = 0.58;
  } else if (id === 'curupira') {
    k.add(GEO.esfera, cor, M(0, 0.22, 0, 0, 0, 0, 0.11, 0.15, 0.09));
    k.add(GEO.esfera, '#c98a5a', M(0, 0.46, 0, 0, 0, 0, 0.12, 0.12, 0.115));
    olhos(0.47, 0.105, 0.8);
    for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2, d = V(Math.sin(a) * 0.5, 0.8, -0.6).normalize(); k.add(new THREE.ConeGeometry(0.045, 0.2, 6), i % 2 ? '#ff6a1a' : '#e8341a', MY(V(Math.sin(a) * 0.08, 0.53, -0.04).addScaledVector(d, 0.08), d)); }
    for (const l of [-1, 1]) { tronco(k, V(l * 0.05, 0.1, 0), V(l * 0.05, 0.01, 0), 0.025, 0.022, '#c98a5a', 5); k.add(GEO.esfera, '#c98a5a', M(l * 0.05, 0.015, -0.04, 0, 0, 0, 0.03, 0.02, 0.05)); }
    for (const l of [-1, 1]) tronco(k, V(l * 0.09, 0.28, 0), V(l * 0.16, 0.18, 0.03), 0.022, 0.018, '#c98a5a', 5);
    out.cabecaY = 0.6;
  } else if (id === 'mariposa') {
    k.add(GEO.esfera, cor, M(0, 0.25, 0, 0, 0, 0, 0.1, 0.17, 0.1));
    k.add(GEO.esfera, cor, M(0, 0.47, 0.02, 0, 0, 0, 0.1, 0.09, 0.09));
    olhos(0.48, 0.09, 0.8);
    for (const l of [-1, 1]) { tronco(k, V(l * 0.03, 0.54, 0.03), V(l * 0.09, 0.68, 0.06), 0.006, 0.005, '#8a7a5a', 3); k.add(GEO.esferaP, '#f4e6b0', M(l * 0.09, 0.68, 0.06, 0, 0, 0, 0.02)); }
    const ka = new Kit();
    for (const l of [-1, 1]) {
      ka.add(GEO.petala, (lx, ly, lz) => grad('#9fe0b0', '#d8f8d0', lz * 0.8).lerp(lin('#c84a6a'), Math.max(0, 1 - Math.hypot(lx, lz - 0.55) * 6)), M(l * 0.04, 0.32, -0.03, -0.25, l * 1.3, 0, 0.22, 0.01, 0.3));
      ka.add(GEO.petala, verde('#8fd0a0', '#c8f0c0'), M(l * 0.03, 0.2, -0.03, 0.5, l * 2.0, 0, 0.12, 0.01, 0.24));
    }
    out.asas = ka.build(); out.cabecaY = 0.56; out.voa = true;
  } else {
    k.add(new THREE.ConeGeometry(0.1, 0.32, 10), '#3aa0a0', M(0, 0.16, 0, Math.PI, 0, 0));
    k.add(GEO.petala, '#5ac0b8', M(0, 0.02, -0.02, -1.2, 0, 0, 0.12, 0.012, 0.1));
    k.add(GEO.esfera, cor, M(0, 0.38, 0, 0, 0, 0, 0.1, 0.12, 0.085));
    k.add(GEO.esfera, '#b07a5a', M(0, 0.55, 0, 0, 0, 0, 0.1, 0.11, 0.1));
    k.add(GEO.esfera, '#2a1a14', M(0, 0.53, -0.05, 0.25, 0, 0, 0.12, 0.2, 0.08));
    olhos(0.56, 0.09, 0.8);
    out.cabecaY = 0.66; out.voa = true;
  }
  const y = out.cabecaY;
  if (acess === 'chapeu') { k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 16), '#e6c46a', M(0, y, 0), true); k.add(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 12), '#d8b45a', M(0, y + 0.045, 0), true); k.add(new THREE.CylinderGeometry(0.102, 0.102, 0.02, 12), '#c84a3a', M(0, y + 0.012, 0)); }
  else if (acess === 'flor') { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.add(GEO.petala, '#f59ab8', M(0.1 + Math.cos(a) * 0.012, y - 0.04, 0.04 + Math.sin(a) * 0.012, -1.3, a, 0, 0.022, 0.006, 0.04)); } k.add(GEO.esferaP, '#f6d24a', M(0.1, y - 0.035, 0.04, 0, 0, 0, 0.014)); }
  else if (acess === 'cachecol') { k.add(new THREE.TorusGeometry(0.085, 0.03, 6, 16), '#d8443a', M(0, y - 0.2, 0, Math.PI / 2, 0, 0)); k.add(GEO.caixa, '#d8443a', M(0.04, y - 0.28, 0.07, 0.2, 0, 0.2, 0.04, 0.12, 0.02)); }
  out.corpo = k.build();
  return out;
}
const matAvatar = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: new THREE.Color(0, 0, 0) });
const matAsas = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, emissive: lin('#9fe0b0').clone(), emissiveIntensity: 0 });
const ESC_AV = 1.35;
function montaAvatar() {
  if (AV.G) { scene.remove(AV.G); AV.corpo.geometry.dispose(); if (AV.asas) AV.asas.geometry.dispose(); }
  const a = pegaAv(), m = modeloAvatar(a.criatura, CORES_AVATAR[a.cor] || CORES_AVATAR[0], a.acess);
  AV.G = new THREE.Group(); AV.G.scale.setScalar(ESC_AV); AV.m = m;
  AV.corpo = new THREE.Mesh(m.corpo, matAvatar); AV.corpo.castShadow = true; AV.G.add(AV.corpo);
  AV.asas = m.asas ? new THREE.Mesh(m.asas, matAsas) : null; if (AV.asas) AV.G.add(AV.asas);
  const kv = new Kit(); tronco(kv, V(0.12, 0.25, 0.05), V(0.2, 0.62, 0.42), 0.008, 0.005, '#8a5a36', 4);
  AV.vara = new THREE.Mesh(kv.build(), MAT.solido); AV.vara.visible = false; AV.G.add(AV.vara);
  AV.G.visible = a.ativo;
  scene.add(AV.G);
}
// Linha e boia da pesca
const boia = new THREE.Mesh(GEO.esferaP, new THREE.MeshStandardMaterial({ color: lin('#e8443a'), roughness: 0.4 }));
boia.scale.setScalar(0.06); boia.visible = false; scene.add(boia);
const linhaGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
const linha = new THREE.Line(linhaGeo, new THREE.LineBasicMaterial({ color: 0xf4f0e0, transparent: true, opacity: 0.7 })); linha.visible = false; linha.frustumCulled = false; scene.add(linha);
const peixeMesh = new THREE.Mesh(GEO.esfera, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 })); peixeMesh.visible = false; scene.add(peixeMesh);
let peixeSalto = null;

function chao(x, z) { return Math.max(hTerreno(x, z), NIVEL - 0.08); }
function andavel(x, z) { return dentroDaIlha(x, z, 0.45) && hTerreno(x, z) > NIVEL - 0.25; }
function ligaAvatar(on) {
  const a = pegaAv(); a.ativo = on;
  if (on) {
    if (!andavel(AV.pos.x, AV.pos.z)) AV.pos.set(0, 0, 3.6);
    if (!andavel(AV.pos.x, AV.pos.z)) for (let i = 0; i < 40; i++) { const x = rnd(-4, 4), z = rnd(-4, 4); if (andavel(x, z)) { AV.pos.set(x, 0, z); break; } }
    explode(V(AV.pos.x, chao(AV.pos.x, AV.pos.z) + 0.4, AV.pos.z), ['#ffffff', '#d8f8d0', '#fff3a0'], 16, { vel: 0.6, vida: 1.2, tam: 0.08, grav: -0.2, forca: 2 });
  } else { paraPesca(); levanta(); AV.alvo = null; }
  AV.G.visible = on; $('joy').hidden = !(on && a.joy);
  salvar(); atualizaDica();
}
function vaiAte(p, raio, cb) {
  if (AV.sentado) levanta();
  if (AV.pesca) paraPesca();
  AV.alvo = V(p.x, 0, p.z); AV.raioAlvo = raio; AV.cb = cb;
  if (Math.hypot(p.x - AV.pos.x, p.z - AV.pos.z) <= raio) { AV.alvo = null; AV.cb = null; if (cb) cb(); }
}
const _mv = V();
function atualizaAvatar(dt, t) {
  if (!pegaAv().ativo || !AV.G) return;
  // teclado e joystick, no sentido da câmera
  let jx = AV.joy.x, jy = AV.joy.y;
  if (AV.teclas.has('a') || AV.teclas.has('arrowleft')) jx -= 1;
  if (AV.teclas.has('d') || AV.teclas.has('arrowright')) jx += 1;
  if (AV.teclas.has('w') || AV.teclas.has('arrowup')) jy -= 1;
  if (AV.teclas.has('s') || AV.teclas.has('arrowdown')) jy += 1;
  _mv.set(0, 0, 0);
  if (Math.hypot(jx, jy) > 0.15) {
    if (AV.sentado) levanta(); if (AV.pesca) paraPesca();
    AV.alvo = null; AV.cb = null;
    _mv.set(-Math.sin(cam.az) * -jy + Math.cos(cam.az) * jx, 0, -Math.cos(cam.az) * -jy - Math.sin(cam.az) * jx);
    if (_mv.length() > 1) _mv.normalize();
  } else if (AV.alvo) {
    _mv.set(AV.alvo.x - AV.pos.x, 0, AV.alvo.z - AV.pos.z);
    const d = _mv.length();
    if (d <= AV.raioAlvo) { const cb = AV.cb; AV.alvo = null; AV.cb = null; _mv.set(0, 0, 0); if (cb) cb(); }
    else _mv.multiplyScalar(Math.min(1, d / 0.3) / d);
  }
  const anda = _mv.length() > 0.01;
  if (anda) {
    const vel = 1.7, nx = AV.pos.x + _mv.x * vel * dt, nz = AV.pos.z + _mv.z * vel * dt;
    if (andavel(nx, nz)) AV.pos.set(nx, 0, nz);
    else if (andavel(nx, AV.pos.z)) AV.pos.x = nx;
    else if (andavel(AV.pos.x, nz)) AV.pos.z = nz;
    else if (AV.alvo) { const cb = AV.cb; AV.alvo = null; AV.cb = null; if (cb) cb(); }
    AV.rot += angDif(AV.rot, Math.atan2(_mv.x, _mv.z)) * Math.min(1, dt * 10);
    AV.passo += dt * 11;
    ultimaInteracao = U.tempo.value;
  }
  const voa = AV.m.voa, y0 = chao(AV.pos.x, AV.pos.z) + (voa ? 0.18 + Math.sin(t * 2.2) * 0.05 : 0);
  AV.G.position.set(AV.pos.x, y0 + (anda && !voa ? Math.abs(Math.sin(AV.passo)) * 0.05 : 0) - (AV.sentado ? 0.06 : 0), AV.pos.z);
  AV.G.rotation.set(anda ? 0.12 : 0, AV.rot, anda && !voa ? Math.sin(AV.passo) * 0.08 : 0);
  if (AV.asas) { AV.asas.rotation.y = 0; AV.asas.scale.x = 0.7 + 0.3 * Math.abs(Math.sin(t * (anda ? 14 : 4))); matAsas.emissiveIntensity = noite * 0.9; }
  matAvatar.emissiveIntensity = 0;
  // Kodama acha sementes escondidas enquanto passeia
  if (habilidade('kodama') && anda) {
    AV.achado -= dt;
    if (AV.achado <= 0) {
      AV.achado = rnd(50, 90);
      if (Math.random() < 0.6 && dados.sementes.length < limiteSementes()) {
        const e = escolhe(dados.liberadas.map(i => ESP[i]).filter(temGenetica)), r = Math.random;
        const g = genomaSelvagem(e.cor.toLowerCase(), r);
        if (r() < 0.6) g.p[1] = 'd'; if (r() < 0.35) g.b[1] = 'l'; if (r() < 0.3) g.t = ['G', 'G'];
        dados.sementes.push({ e: e.id, g, base: e.cor.toLowerCase() });
        explode(AV.G.position.clone().add(V(0, 0.2, 0)), ['#9ff0b0', '#ffffff'], 12, { vel: 0.5, vida: 1, tam: 0.07, grav: -0.2, forca: 2 });
        aviso('O kodama achou uma semente', e.nome + ' escondida na terra · veja em Semear', iconeEspecie(e.id)); salvar();
      }
    }
  }
  atualizaPesca(dt, t);
}
// Pesca: espera, a boia afunda, toque a tempo. O peixe é solto de volta.
function comecaPesca(pt) {
  const dir = V(pt.x - LAGO.x, 0, pt.z - LAGO.z); if (dir.lengthSq() < 0.01) dir.set(1, 0, 0); dir.normalize();
  AV.rot = Math.atan2(-dir.x, -dir.z);
  const b = V(LAGO.x + dir.x * LAGO.r * 0.55, NIVEL + 0.02, LAGO.z + dir.z * LAGO.r * 0.55);
  AV.pesca = { estado: 'espera', t: esperaMordida(habilidade('iara'), Math.random), boia: b };
  AV.vara.visible = true; boia.visible = true; linha.visible = true; boia.position.copy(b);
  onda(b.x, b.z, 0.5); Som.plop(); atualizaDica();
}
function paraPesca() { if (!AV.pesca) return; AV.pesca = null; AV.vara.visible = false; boia.visible = false; linha.visible = false; atualizaDica(); }
const _ponta = V();
function atualizaPesca(dt, t) {
  if (peixeSalto) {
    peixeSalto.t += dt / 1.1;
    const k = peixeSalto.t, P = peixeSalto.de;
    peixeMesh.position.set(P.x + peixeSalto.dx * k, P.y + Math.sin(k * Math.PI) * 0.9, P.z + peixeSalto.dz * k);
    peixeMesh.rotation.set(0, Math.atan2(peixeSalto.dx, peixeSalto.dz), (k - 0.5) * 2.4);
    if (k >= 1) { peixeMesh.visible = false; onda(peixeMesh.position.x, peixeMesh.position.z, 1.2); Som.plop(); explode(peixeMesh.position.clone(), ['#dff3f7', '#ffffff'], 10, { normal: true, vel: 0.7, vida: 0.6, tam: 0.06, grav: 3, forca: 1.2 }); peixeSalto = null; }
  }
  const P = AV.pesca; if (!P) return;
  AV.G.localToWorld(_ponta.set(0.2, 0.62, 0.42));
  const b = P.boia;
  let afunda = 0;
  if (P.estado === 'espera') { P.t -= dt; if (P.t <= 0) { P.estado = 'fisgada'; P.t = JANELA_FISGADA; onda(b.x, b.z, 1); Som.plop(); atualizaDica(); } }
  else if (P.estado === 'fisgada') { afunda = 0.06; P.t -= dt; if (P.t <= 0) { aviso('Escapou', 'O peixe soltou a isca. Espere de novo', iconePeixe('#8a9aa0')); P.estado = 'espera'; P.t = esperaMordida(habilidade('iara'), Math.random); atualizaDica(); } }
  else if (P.estado === 'pausa') { P.t -= dt; if (P.t <= 0) { P.estado = 'espera'; P.t = esperaMordida(habilidade('iara'), Math.random); atualizaDica(); } }
  boia.position.set(b.x, b.y + Math.sin(t * 2) * 0.012 - afunda + (afunda ? Math.sin(t * 30) * 0.015 : 0), b.z);
  const a = linhaGeo.attributes.position; a.setXYZ(0, _ponta.x, _ponta.y, _ponta.z); a.setXYZ(1, boia.position.x, boia.position.y, boia.position.z); a.needsUpdate = true;
}
function pescaToque() {
  const P = AV.pesca;
  if (P.estado === 'fisgada') {
    const peixe = sorteiaPeixe(ILHA.id, noite > 0.5, habilidade('iara'), Math.random), novo = !dados.peixes[peixe.id];
    dados.peixes[peixe.id] = (dados.peixes[peixe.id] || 0) + 1;
    const pt = PETALAS_PEIXE[peixe.rar]; dados.petalas += pt; atualizaPetalas();
    peixeMesh.material.color.copy(lin(peixe.cor)); peixeMesh.scale.set(0.07 * peixe.tam, 0.06 * peixe.tam, 0.16 * peixe.tam); peixeMesh.visible = true;
    peixeMesh.material.emissive = peixe.id === 'luar' ? lin('#7fd0ff').clone() : new THREE.Color(0, 0, 0);
    const dx = rnd(-0.6, 0.6), dz = rnd(-0.6, 0.6);
    peixeSalto = { t: 0, de: P.boia.clone(), dx, dz };
    explode(P.boia.clone(), ['#dff3f7', '#ffffff'], 12, { normal: true, vel: 0.8, vida: 0.6, tam: 0.06, grav: 3, forca: 1.2 });
    Som.desbloqueio();
    aviso(novo ? 'Peixe novo' : 'Pescou', peixe.nome + ' · +' + pt + ' pétalas · solto de volta no lago', iconePeixe(peixe.cor));
    if (novo) setTimeout(() => aviso(peixe.nome, peixe.texto, iconePeixe(peixe.cor)), 1600);
    P.estado = 'pausa'; P.t = 2.5; salvar(); atualizaDica();
  } else if (P.estado === 'espera') {
    aviso('Calma', 'Espere a boia afundar', iconePeixe('#8a9aa0'));
    P.t = Math.max(P.t, 2);
  }
}
function iconePeixe(cor) { return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 24c6-9 18-11 26-4l8-6v20l-8-6c-8 7-20 5-26-4z" fill="${cor}" stroke="#0003" stroke-width="1"/><circle cx="15" cy="22" r="2" fill="#1e1a18"/><path d="M22 18q3 6 0 12" stroke="#0002" stroke-width="1.5" fill="none"/></svg>`; }
// Contemplar: senta, a interface some e a câmera gira devagar
function senta() {
  if (AV.pesca) paraPesca();
  AV.sentado = true; AV.zoomAntes = cam.zoom; document.body.classList.add('zen'); fechaBolha();
  Som.clique();
}
function levanta() {
  if (!AV.sentado) return;
  AV.sentado = false; document.body.classList.remove('zen');
  if (AV.zoomAntes) cam.zoom = AV.zoomAntes;
}
// Joystick virtual (celular) e teclado (computador)
(() => {
  const base = $('joy'), bola = base.querySelector('i');
  let id = null;
  const move = e => {
    const r = base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let x = (e.clientX - cx) / (r.width / 2), y = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    AV.joy.x = x; AV.joy.y = y; bola.style.transform = `translate(${x * 30}px, ${y * 30}px)`;
  };
  base.addEventListener('pointerdown', e => { id = e.pointerId; base.setPointerCapture(id); move(e); e.stopPropagation(); });
  base.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  const solta = e => { if (e.pointerId !== id) return; id = null; AV.joy.x = AV.joy.y = 0; bola.style.transform = ''; };
  base.addEventListener('pointerup', solta); base.addEventListener('pointercancel', solta);
  const util = e => pegaAv().ativo && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (util() && /^(w|a|s|d|arrow(up|down|left|right))$/.test(k)) { AV.teclas.add(k); e.preventDefault(); } });
  addEventListener('keyup', e => AV.teclas.delete(e.key.toLowerCase()));
  addEventListener('blur', () => AV.teclas.clear());
})();
function htmlEspirito() {
  const a = pegaAv(), libs = criaturasLiberadas(restauradas());
  let h = `<div class="entrada"><div class="ico">${iconeCriatura(a.criatura)}</div><div><h3>Passear com o espírito</h3><p>Toque no chão para andar${MOVEL ? ' ou use o joystick' : ', ou use W A S D e as setas'}. Com ele, você rega e planta de perto, pesca tocando no lago e senta para contemplar.</p><div class="acoes"><button class="bt${a.ativo ? '' : ' forte'}" data-acao="avatar">${a.ativo ? 'Guardar o espírito' : 'Passear'}</button>${a.ativo ? '<button class="bt" data-acao="sentar">Sentar e contemplar</button>' : ''}${MOVEL ? `<button class="bt" data-acao="joy">Joystick: ${a.joy ? 'ligado' : 'desligado'}</button>` : ''}</div></div></div>`;
  h += '<h4 class="titulo-sec">Criaturas</h4>';
  for (const c of CRIATURAS) {
    const lib = libs.includes(c.id), escolhida = a.criatura === c.id;
    h += `<div class="entrada${lib ? '' : ' falta'}"><div class="ico">${iconeCriatura(c.id)}</div><div><h3>${c.nome} <span class="pilula comum">${c.origem}</span></h3><p>${c.texto}</p><div class="meta">${lib ? c.habilidade : 'Libera ao restaurar a ' + BIOMAS[c.libera].nome}</div>${lib ? `<div class="acoes"><button class="bt${escolhida ? '' : ' forte'}" data-acao="criatura" data-id="${c.id}"${escolhida ? ' disabled' : ''}>${escolhida ? 'Escolhida' : 'Escolher'}</button></div>` : ''}</div></div>`;
  }
  h += '<h4 class="titulo-sec">Aparência</h4><div class="entrada"><div class="ico">' + iconeCriatura(a.criatura) + '</div><div><h3>Cor</h3><div class="acoes">' +
    CORES_AVATAR.map((c, i) => `<button class="amostra${a.cor === i ? ' on' : ''}" style="background:${c}" data-acao="cor" data-id="${i}" aria-label="Cor ${i + 1}"></button>`).join('') +
    '</div><h3 style="margin-top:10px">Acessório</h3><div class="acoes">' +
    Object.entries(ACESSORIOS).map(([id, n]) => `<button class="bt${a.acess === id ? ' forte' : ''}" data-acao="acess" data-id="${id}">${n}</button>`).join('') + '</div></div></div>';
  return h;
}
function iconeCriatura(id) {
  const c = CORES_AVATAR[pegaAv().cor] || '#f4efe2';
  const olhos = '<circle cx="20" cy="22" r="2.2" fill="#1e1a18"/><circle cx="28" cy="22" r="2.2" fill="#1e1a18"/>';
  const f = {
    kodama: `<ellipse cx="24" cy="36" rx="7" ry="9" fill="${c}"/><ellipse cx="24" cy="21" rx="12" ry="10" fill="${c}" stroke="#0002"/>${olhos}`,
    curupira: `<path d="M14 18c0-10 6-12 10-6 4-6 10-4 10 6z" fill="#e8441a"/><circle cx="24" cy="22" r="8" fill="#c98a5a"/>${olhos}<ellipse cx="24" cy="37" rx="7" ry="8" fill="${c}"/>`,
    mariposa: `<path d="M24 26C12 8 4 16 8 26s12 8 16 2zM24 26c12-18 20-10 16 0s-12 8-16 2z" fill="#a8e8b8"/><circle cx="14" cy="22" r="2.5" fill="#c84a6a"/><circle cx="34" cy="22" r="2.5" fill="#c84a6a"/><ellipse cx="24" cy="30" rx="4" ry="10" fill="${c}"/>`,
    iara: `<path d="M18 30q6 14 0 14l6-4 6 4q-6 0 0-14z" fill="#3aa0a0"/><ellipse cx="24" cy="30" rx="6" ry="6" fill="${c}"/><path d="M14 22c0-12 20-12 20 0v12h-4V22H18v12h-4z" fill="#2a1a14"/><circle cx="24" cy="20" r="6.5" fill="#b07a5a"/><circle cx="21.5" cy="20" r="1.5" fill="#1e1a18"/><circle cx="26.5" cy="20" r="1.5" fill="#1e1a18"/>`,
  }[id];
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${f}</svg>`;
}
montaAvatar();

function redimensiona() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < h ? 40 : 34; camera.updateProjectionMatrix();
  passeFinal.uniforms.uRes.value.set(w * pr, h * pr);
  passeFinal.uniforms.uPr.value = pr;
  passePintura.uniforms.uRes.value.set(w * pr, h * pr);
  passePintura.uniforms.uPasso.value = Math.max(1, pr * 0.75);
  passeFinal.uniforms.uTilt.value = (w < h ? 3.2 : 4.2) * pr;
  U.escala.value = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
  cam.base = distanciaBase();
  if (!cam.ajustado) { cam.zoom = w < h ? 1.0 : 0.8; cam.ajustado = true; }
}
/* ---------- Qualidade gráfica ---------- */
let escolhaQ = leEscolha(), sombraCada = 1;
const autoQ = new AutoAjuste(nivelInicial(MOVEL));
let nivelQ = escolhaQ === 'auto' ? autoQ.nivel : escolhaQ;
function aplicaQualidade(n) {
  nivelQ = n;
  const P = perfil(n, window.devicePixelRatio || 1);
  pr = P.pixelRatio;
  bloom.enabled = P.bloom;
  passePintura.enabled = P.pintura > 0; passePintura.uniforms.uRaio.value = P.pintura;
  ceuMat.uniforms.uNuvAtiva.value = P.nuvensCeu ? 1 : 0;
  grama.count = Math.round(grama.userData.total * P.grama * (0.3 + 0.7 * restAtual()));
  florzinhas.visible = restAtual() > 0.55;
  if (sol.shadow.mapSize.x !== P.sombra) {
    sol.shadow.mapSize.set(P.sombra, P.sombra);
    if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; }
  }
  sombraCada = P.sombraCada; renderer.shadowMap.autoUpdate = sombraCada === 1;
  redimensiona();
}
$('cadHem').value = dados.hem;
$('cadHem').addEventListener('change', e => {
  dados.hem = e.target.value;
  if (!_qs.get('estacao')) estacao = estacaoDe(new Date(), dados.hem);
  dados.ultEst = estacao; aplicaEstacao(); salvar(); desenhaCaderno();
  aviso(NOME_ESTACAO[estacao] + ' no jardim', TEXTO_ESTACAO[estacao], iconeClima(estacao === 'inverno' ? 'geada' : 'limpo'));
});
$('cadQualidade').value = escolhaQ;
$('cadQualidade').addEventListener('change', e => {
  escolhaQ = e.target.value; gravaEscolha(escolhaQ);
  aplicaQualidade(escolhaQ === 'auto' ? autoQ.nivel : escolhaQ);
});
// ?fps mostra um painel com desempenho; __jardim serve aos testes automáticos.
const painelFps = /[?&]fps/.test(location.search) ? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'painelFps' })) : null;
window.__jardim = { cam, info: () => ({ calls: renderer.info.render.calls, triangulos: renderer.info.render.triangles, nivel: nivelQ }), qualidade: aplicaQualidade, plantas: () => plantas.map(p => p.d), dados: () => dados, colher: i => colher(plantas[i]), ilha: id => tocaIlha(id), av: AV, camera, toque: (x, y) => toqueEm(x, y), tempo: () => U.tempo.value };
renderer.info.autoReset = false;

window.addEventListener('resize', redimensiona);
aplicaQualidade(nivelQ);
aplicaRestauro();
aplicaCeu();
atualizaEnv();

/* ---------- Exportar / importar progresso ---------- */
$('cadExportar').addEventListener('click', () => {
  salvar();
  const url = URL.createObjectURL(new Blob([exportaTexto(dados)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'jardim-suspenso-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('cadImportar').addEventListener('click', () => $('cadArquivo').click());
$('cadArquivo').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  const novo = importaTexto(await f.text());
  if (!novo) { aviso('Arquivo inválido', 'Não parece um jardim salvo', iconeEspecie('dente')); return; }
  if (!confirm('Trocar o jardim atual pelo do arquivo?')) return;
  importando = true; grava(novo); location.reload();
});

let chegouDeViagem = null;
try { chegouDeViagem = sessionStorage.getItem('jardim-viagem'); sessionStorage.removeItem('jardim-viagem'); } catch (e) {}
$('entrar').addEventListener('click', () => {
  Som.init();
  if (Som.ctx && Som.ctx.state === 'suspended') Som.ctx.resume();
  comecou = true;
  $('abertura').classList.add('some');
  setTimeout(() => { $('abertura').hidden = true; }, 1000);
  $('hud').hidden = false; $('doca').hidden = false;
  ultimaInteracao = U.tempo.value;
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
  setTimeout(() => {
    if (resumoFora && (resumoFora.cresceram || resumoFora.novos)) {
      const partes = [];
      if (resumoFora.cresceram) partes.push(resumoFora.cresceram + (resumoFora.cresceram === 1 ? ' planta cresceu' : ' plantas cresceram'));
      if (resumoFora.floresceram) partes.push(resumoFora.floresceram + (resumoFora.floresceram === 1 ? ' floresceu' : ' floresceram'));
      aviso('Enquanto você esteve fora', partes.join(' · ') || 'O jardim descansou', iconeEspecie('margarida'));
      if (resumoFora.novos) setTimeout(() => aviso('Algo brilha na terra', 'Toque para desenterrar', iconeCristal(CRI.quartzo)), 1400);
    } else aviso('Bem-vindo', dados.floridas || dados.dicas.semeou ? 'Seu jardim estava esperando' : 'Esta ilhota agora é sua', iconeEspecie('margarida'));
    if (ILHA.id !== 'jardim' && restAtual() < 1) setTimeout(() => aviso(ILHA.nome, `${Math.round(restAtual() * 100)}% restaurada · cada flor que abre aqui ajuda, e as nativas ajudam em dobro`, iconeEspecie(ILHA.nativas[0])), 1200);
    else if (chegouDeViagem) setTimeout(() => aviso('Chegou', ILHA.nome, iconeEspecie(ILHA.nativas[0])), 600);
    if (dados.ultEst !== estacao) { dados.ultEst = estacao; setTimeout(() => aviso(NOME_ESTACAO[estacao] + ' no jardim', TEXTO_ESTACAO[estacao], iconeClima(estacao === 'inverno' ? 'geada' : 'limpo')), 2000); }
    if (clima === 'seca' || clima === 'geada') setTimeout(avisaClima, 3400);
    if (novasOffline.length) setTimeout(() => aviso('Nova semente', novasOffline.join(', '), iconeEspecie('lavanda')), 2800);
    avisosGuardados.splice(0).forEach((a, i) => setTimeout(() => aviso(...a), 4200 + i * 1500));
    atualizaDica();
  }, 700);
});

/* =========================================================
   Laço principal
   ========================================================= */
const relogio = new THREE.Clock();
let envHora = hora, envChuva = chuva, envNeb = neblina, ultTexto = -1, climaTexto = '', salvoEm = 0;
let fpsT = 0, fpsN = 0, quadroN = 0;
const _f = V();
function quadro() {
  requestAnimationFrame(quadro);
  const bruto = relogio.getDelta(), dt = Math.min(bruto, 0.05);
  const t = (U.tempo.value += dt);
  quadroN++;

  if (comecou) {
    hora = (hora + dt * HORAS_SEG) % 24;
    dados.proxGeodo -= dt;
    if (dados.proxGeodo <= 0) { dados.proxGeodo = rnd(180, 300); if (novoGeodo()) aviso('Algo brilha na terra', 'Toque para desenterrar', iconeCristal(CRI.quartzo)); }
  }
  atualizaClima(dt);
  aplicaCeu();
  if (Math.abs(hora - envHora) > 0.2 || Math.abs(chuva - envChuva) > 0.12 || Math.abs(neblina - envNeb) > 0.2) { atualizaEnv(); envHora = hora; envChuva = chuva; envNeb = neblina; }

  atualizaCamera(dt);
  ceu.position.copy(camera.position); estrelas.position.copy(camera.position);
  mar.position.x = camera.position.x; mar.position.z = camera.position.z;
  marMat.uniforms.uCam.value.copy(camera.position);
  if (arcoIris.visible) {
    _f.set(-camera.position.x, 0, -camera.position.z).normalize();
    arcoIris.position.set(_f.x * 150, -24, _f.z * 150);
    arcoIris.lookAt(camera.position.x, -24, camera.position.z);
  }

  nuvens3d.forEach((n, i) => {
    n.ang += n.vel * dt;
    n.m.position.set(Math.cos(n.ang) * n.raio, n.alt + Math.sin(t * 0.2 + n.fase) * 0.3, Math.sin(n.ang) * n.raio);
    n.m.rotation.y = -n.ang;
    const alvo = i < 3 + nuvens * 6.5 ? n.esc : 0.001;
    const e = lerp(n.m.scale.x, alvo, Math.min(1, dt * 0.4));
    n.m.scale.setScalar(e); n.m.visible = e > 0.05;
  });
  for (const il of ilhotas) { il.m.position.y = il.y + Math.sin(t * 0.4 + il.fase) * 0.25; il.m.rotation.y += dt * 0.02; }
  for (const il of ilhasLonge) il.m.position.y = il.y + Math.sin(t * 0.25 + il.fase) * 0.35;

  atualizaAvatar(dt, t);
  for (const p of plantas) p.atualiza(dt, t);
  for (const o of decors) o.atualiza(dt, t);
  for (let i = geodos.length - 1; i >= 0; i--) geodos[i].atualiza(dt, t);
  gerenciaBichos(dt);
  for (const b of bichos) if (!b.morto) COMPORTA[b.tipo].passo(b, dt, t);
  for (let i = bichos.length - 1; i >= 0; i--) if (bichos[i].morto) { scene.remove(bichos[i].G); bichos.splice(i, 1); }

  let li = 0;
  const acesas = decors.filter(o => o.luz && o.aceso);
  if (acesas.length > luzesLanterna.length) acesas.sort((a, b) => camera.position.distanceToSquared(a.G.position) - camera.position.distanceToSquared(b.G.position));
  for (const o of acesas) {
    if (li >= luzesLanterna.length) break;
    const L = luzesLanterna[li++];
    o.G.localToWorld(L.position.copy(o.m.luzPos));
    L.intensity = LUZ_PI * noite * 1.8 * (0.92 + 0.08 * Math.sin(t * 13 + o.fase) * Math.sin(t * 7.3));
  }
  for (; li < luzesLanterna.length; li++) luzesLanterna[li].intensity = 0;

  // Chuva
  if (chuva > 0.02) {
    linhasChuva.visible = true;
    const inc = vento * 0.35;
    for (let i = 0; i < NCH; i++) {
      const g = gotas[i]; g.y -= g.v * dt;
      if (g.y < -9) { g.y = 14 + Math.random() * 3; g.x = rnd(-14, 14); g.z = rnd(-14, 14); }
      const o = i * 6;
      chuvaPos[o] = g.x; chuvaPos[o + 1] = g.y; chuvaPos[o + 2] = g.z;
      chuvaPos[o + 3] = g.x - inc; chuvaPos[o + 4] = g.y + 0.45; chuvaPos[o + 5] = g.z;
    }
    chuvaGeo.attributes.position.needsUpdate = true;
    chuvaGeo.setDrawRange(0, Math.floor(NCH * chuva) * 2);
    if (Math.random() < chuva * dt * 3) { const q = pontoLago(1.2); onda(q.x, q.z, 0.5); }
    for (let k = 0; k < 2; k++) if (Math.random() < chuva * dt * 14) {
      const q = pontoAr(0, 0), hg = Math.max(hTerreno(q.x, q.z), NIVEL);
      emite(SN, { x: q.x, y: hg + 0.02, z: q.z, vx: rnd(-0.3, 0.3), vy: rnd(0.4, 0.8), vz: rnd(-0.3, 0.3), grav: 5, vida: 0.35, tam: 0.04, cor: lin('#e3f0f7'), forca: 1.2 });
    }
  } else linhasChuva.visible = false;

  // Névoa da cascata
  if (Math.random() < dt * 9) {
    const s = Math.random();
    emite(SN, { x: PE.x + dirC.x * (0.1 + 1.1 * Math.sqrt(s)) + rnd(-0.3, 0.3), y: yLip - 13 * Math.pow(s, 1.45), z: PE.z + dirC.y * (0.1 + 1.1 * Math.sqrt(s)) + rnd(-0.3, 0.3),
      vx: dirC.x * 0.2, vy: -0.4, vz: dirC.y * 0.2, arrasto: 0.4, vida: 2.2, tam: 0.35, cresce: 1.5, cor: lin('#eef7fa'), a: 0.25 * (1 - noite * 0.6), sai: 0.6, entra: 0.4 });
  }

  // Regar segurando
  if (regando && ferramenta === 'regar' && gesto && gesto.tipo === 'talvez') {
    regando.t += dt;
    if (regando.t > 0.3) { regando.cd -= dt; if (regando.cd <= 0) { const p = pontoChao(regando.x, regando.y); if (p) { rega(p, regando.cd < -0.5 || regando.t < 0.4); } regando.cd = 0.25; } }
  }
  if (regadorT > 0) { regadorT -= dt; if (regadorT <= 0) regador.visible = false; }

  atualizaSistema(SN, dt); atualizaSistema(SA, dt); atualizaVagas(t);
  posicionaBolha();

  if (t - ultTexto > 0.5) {
    ultTexto = t;
    const hh = Math.floor(hora), mm = Math.floor((hora - hh) * 60);
    $('relogio').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    $('estHud').textContent = NOME_ESTACAO[estacao]; $('diaN').textContent = 'Dia ' + diaN();
    const ec = estadoClima() + (noite > 0.5 ? 'n' : 'd');
    if (ec !== climaTexto) { climaTexto = ec; $('icoClima').innerHTML = iconeClima(estadoClima()); }
  }

  if (sombraCada > 1) renderer.shadowMap.needsUpdate = quadroN % sombraCada === 0;
  renderer.info.reset();
  composer.render(dt);

  // Qualidade automática (ignora o quadro que volta de uma aba escondida)
  if (comecou && escolhaQ === 'auto' && bruto < 0.25) { const nv = autoQ.amostra(bruto); if (nv) aplicaQualidade(nv); }
  if (painelFps) {
    fpsT += bruto; fpsN++;
    if (fpsT > 0.5) { const ri = renderer.info.render; painelFps.textContent = `${Math.round(fpsN / fpsT)} fps · ${nivelQ} · ${ri.calls} draws · ${Math.round(ri.triangles / 1000)}k tri`; fpsT = 0; fpsN = 0; }
  }
  if (comecou && t - salvoEm > 15) { salvoEm = t; salvar(); }
}
requestAnimationFrame(quadro);

$('joy').hidden = !(pegaAv().ativo && pegaAv().joy);
// Depois de uma viagem, entra direto (o som volta no primeiro toque)
if (chegouDeViagem) {
  $('entrar').click();
  addEventListener('pointerdown', () => { if (Som.ctx && Som.ctx.state === 'suspended') Som.ctx.resume(); }, { once: true });
}
