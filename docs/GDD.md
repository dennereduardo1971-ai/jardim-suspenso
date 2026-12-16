# Jardim Suspenso — Game Design Document

> Nome provisório (será trocado depois). Definido em entrevista de 20 rodadas, dez/2026.

## 1. Visão
Jogo **cozy** de jardinagem num **arquipélago de ilhas flutuantes**, para **gamers casuais**, no **celular e no computador por igual**. Escala "gigante" em quatro eixos: mais conteúdo, mundo maior, sistemas mais profundos e visual mais polido, **sem perder eficiência**.

Pilares: calma · descoberta/coleção · mundo vivo que reage ao tempo real · leveza técnica.

## 2. Estado atual (v1)
- `index.html` único (~3.500 linhas), three.js r128 via CDN, sem build, save em `localStorage` (`jardim-suspenso.v1`).
- 11 plantas, 8 visitantes, 16 cristais, decoração, dia/noite pelo relógio, chuva/neblina/arco-íris, áudio procedural, bloom.

## 3. Mundo
- **Arquipélago**: a ilha atual vira a **ilha inicial** (save migrado).
- Câmera livre (padrão) + **personagem opcional** (ver §6).
- **Estações pelo calendário real** (hemisfério configurável).
- **Desbloqueio de ilhas misto**: progresso, moeda (pontes), estação/evento.
- **Restaurar ilhas**: ilhas áridas que voltam a florescer.

### Biomas (cada um com criatura mítica, mitologia mundial misturada)
| Bioma | Criatura mítica (exemplo) | Habilidade única |
|---|---|---|
| Floresta | Kodama (JP) | Revela plantas escondidas |
| Cerrado | Curupira (BR) | Protege plantas de pragas |
| Deserto | Fênix (greco-egípcia) | Revive planta morta 1×/dia |
| Gelo | Kitsune de nove caudas (JP) | Aquece canteiros contra geada |
| Cogumelos | Mariposa lunar (inventada) | Brilho noturno atrai raros |
| Noite estrelada | Tanuki (JP) | Sorte em geodos |
| Lagos | Iara (BR) | Carpas e pesca melhores |
| Nuvens | Dragão de nuvem (CN) | Chama chuva sob demanda |
| Vulcão adormecido | Salamandra (europeia) | Terreno fértil de cinzas |
| Recife flutuante | Kappa (JP) | Plantas aquáticas crescem mais |
| Bosque de cristal | Qilin (CN) | Mutações genéticas mais frequentes |
| Pomar ancestral | Dríade (GR) | Frutos em dobro |
| Ilha dos ventos | Garuda (IN) | Sementes viajam entre ilhas |
| Jardim de outono | Fada-raposa (inventada) | Folhas viram adubo |
| Ilha-arco-íris | Unicórnio (europeu) | Hibridização de cores raras |
| Ilha do relógio | Tartaruga cósmica (IN/CN) | Acelera tempo de uma planta |

Criaturas são **avatares editáveis** liberados por condição (ex.: restaurar o bioma, completar página do álbum).

## 4. Plantas
- **30 a 50 espécies** detalhadas: flores atuais + frutas/hortaliças, árvores grandes (ipê, cerejeira, baobá), aquáticas, suculentas, fantásticas (brilham, flutuam, cantam).
- **Genética**: polinização (por abelhas/borboletas ou manual) gera **híbridos de cor e forma** (genes: cor primária/secundária, tamanho, nº de pétalas, padrão, brilho). Herança mendeliana simples + mutação rara.
- **Podem morrer**; ao morrer **viram adubo ou semente** (suavização cozy).
- **Plantas musicais**: tocam notas e formam melodias.

## 5. Fauna e ecossistema
- Muitas espécies novas por bioma, algumas raras e **visitantes lendários** (1×/mês).
- **Ecossistema real**: abelhas polinizam, pássaros espalham sementes, sapos comem pragas.
- **Bichos fiéis**: alguns se mudam para a ilha e ganham nome.
- Sem NPCs com diálogo; **sem história** (sandbox pura).

## 6. Personagem (opcional)
- Espírito/criatura mítica, escolhida entre as liberadas; cores e acessórios editáveis.
- Ações: andar, **regar e plantar de perto**, **pescar no lago** (minijogo calmo), **sentar e contemplar**.
- Controles: **tocar para andar** + **joystick virtual** (jogador escolhe); teclado/mouse no PC.

## 7. Economia e progressão
- **Moeda**: pétalas (colheita, missões).
- **Ingredientes de crafting**: frutos, água, fibras, cinzas, orvalho.
- **Colheita** → **receitas** (livro colecionável) e **comedouros** para atrair visitantes.
- **Ferramentas com upgrades**: regador, pá, tesoura de poda, rede, vara de pesca.
- **Regador automático** e outros itens cuidam da ilha na ausência.
- **Metas**: completar o álbum, restaurar ilhas, missões diárias/semanais, conquistas.
- **Cristais**: mantidos como estão (16, coleção + geodos).

## 8. Decoração e construção
- Estruturas: estufa, gazebo, ponte, moinho, torre.
- **Moldar terreno**: cavar lagos, morros, caminhos.
- Mobiliário e luzes; **temas** (japonês, rústico, místico).

## 9. Clima, tempo e eventos
- Dia/noite e estações pelo relógio real.
- **Clima afeta o jogo**: chuva rega, seca exige cuidado, geada mata espécies sensíveis.
- Eventos: **datas reais** (festa junina, Natal, Hanami, Halloween), **fenômenos raros** (eclipse, meteoros, aurora, lua cheia), visitantes lendários.

## 10. Visual
- Estilo **estilizado pintado** (aquarela, original).
- Prioridades: **água e cachoeiras** caindo das ilhas, **vento e grama densa**, **luz e céu** (nuvens volumétricas, auroras, estrelas).
- Qualidade **automática por FPS + menu manual** (baixa/média/alta).
- Assets **mistos**: plantas procedurais (necessário para genética), criaturas modeladas em GLB.

## 11. Áudio
- **Trilha gravada** (gerada pelo Gemini; ver `docs/TRILHA.md`): por bioma, estação e hora.
- **SFX gravados** com som 3D posicional.
- Plantas musicais mantêm síntese procedural.

## 12. Interface
- Estilo **livro/diário de jardinagem** ilustrado.
- **Onboarding** por dicas nas páginas do diário.
- Idiomas: **PT + EN**.
- Acessibilidade: daltônico, tamanho de texto, reduzir movimento, jogar com uma mão.
- Bem-estar: **modo respiração**, **modo foto** (filtros, salvar/compartilhar).

## 13. Social
- Visitar ilhas de amigos (link, somente leitura).
- Trocar sementes/presentes (híbridos).
- Compartilhar foto.

## 14. Save (decisão técnica)
1. **Agora**: `localStorage`/IndexedDB com **esquema versionado + migrações** (v1 → v2 preserva a ilha) e **exportar/importar arquivo**.
2. **Fase social**: backend leve (Supabase ou Firebase) com **login opcional** para sincronizar PC↔celular, visitas e trocas. Sem login, o jogo segue 100% local.

## 15. Monetização
Gratuito; **cosméticos opcionais** (temas de decoração, skins de criatura). Nada pay-to-win.

## 16. Arquitetura técnica
- **Vite + TypeScript + three.js atual**, módulos ES, deploy automático no GitHub Pages (Actions).
- **PWA**: cache offline + **notificações gentis opcionais**.
- Carregamento **por bioma** (code-splitting + assets sob demanda). Sem limite rígido de tamanho, mas mira em início rápido.
- Desempenho: `InstancedMesh` para grama/flores, LOD, pooling de partículas, qualidade adaptativa.
- Qualidade: **Vitest** (crescimento, genética, save), **Playwright** (screenshots), **orçamento de FPS/draw calls** no CI.

Estrutura alvo:
```
src/
  core/      (loop, tempo real, rng, save+migrações, i18n, qualidade)
  mundo/     (ilha, terreno, água, céu, clima, estações, arquipélago)
  plantas/   (espécies, genética, modelos procedurais)
  fauna/     (visitantes, ecossistema, criaturas míticas)
  jogador/   (câmera, avatar, controles)
  economia/  (inventário, crafting, receitas, missões)
  audio/     (trilha, sfx 3D, síntese)
  ui/        (diário, hud, foto, acessibilidade)
```

## 17. Roadmap (fases jogáveis)
| Fase | Entrega |
|---|---|
| 0 ✅ | Migração Vite + TS + three.js atual, jogo idêntico, deploy CI, save versionado |
| 1 ✅ | Visual pintado, água/cachoeiras, céu/nuvens, grama densa, qualidade adaptativa |
| 2 ✅ | Estações reais, clima com efeito, morte→adubo, regador automático |
| 3 ✅ | Genética e polinização, álbum com fatos reais, 30+ plantas |
| 4 ✅ | Economia: pétalas, colheita, crafting, receitas, ferramentas |
| 5 ✅ | Arquipélago: 4 primeiros biomas, pontes, restauração de ilhas |
| 6 ✅ | Personagem/criaturas míticas, pesca, contemplar |
| 7 | Fauna ampliada, ecossistema, bichos fiéis, lendários |
| 8 | Construção, terreno, temas de decoração |
| 9 | Trilha e SFX gravados, som 3D, plantas musicais |
| 10 | UI diário completa, PT/EN, acessibilidade, respiração, foto |
| 11 | PWA, notificações, eventos sazonais, missões e conquistas |
| 12 | Social (sync, visitas, trocas) e cosméticos |
| 13+ | Biomas restantes e novas espécies |

## 18. Registro das fases

### Fase 1: visual pintado
![Antes e depois](fase1-antes-depois.png)

- **Pintura**: filtro de Kuwahara (pinceladas que preservam bordas), pigmento acumulado nas bordas e textura de papel de aquarela (`src/render/pintura.ts`).
- **Céu**: nuvens pintadas no domo, que acompanham o clima, e **aurora** em cerca de 1 a cada 7 noites limpas, refletida no mar de nuvens (`?aurora` força a aurora para testes).
- **Água**: lago com raso claro, fundo escuro e espuma animada na beira; fios de cachoeira caindo de 3 ilhotas.
- **Grama**: até 10 mil folhas no PC e 6 mil no celular; a quantidade depende da qualidade.
- **Qualidade** (`src/core/qualidade.ts`): níveis Leve, Médio e Bonito, ajuste automático por FPS (desce rápido, sobe devagar e sem oscilar) e escolha manual no Caderno.
- **Orçamento de desempenho** no CI: draw calls e triângulos por nível (`scripts/fumaca.mjs`). `?fps` mostra um painel de desempenho.

### Fase 2: estações e clima com efeito
![As quatro estações](fase2-estacoes.jpg)

- **Estações pelo calendário real** (`src/mundo/estacoes.ts`): hemisfério sul por padrão, escolha no Caderno. Cada estação pinta a grama e a terra (verão amarelado, outono dourado com a cerejeira laranja, inverno frio) e muda as chances de clima.
- **Estação preferida**: cada espécie cresce 1,4× na sua estação e 0,7× na oposta (girassol no verão, cerejeira na primavera, ipê no inverno, cogumelo no outono). A bolha da planta diz quando ela "adora" ou vai "devagar".
- **Clima com efeito**: chuva rega; **seca** (verão e inverno) evapora a água 4× mais rápido e machuca planta sem água; **geada** (madrugadas de inverno) machuca girassol e vitória-régia, a menos que haja **lanterna acesa** por perto. Os dois são avisados quando começam e a planta murcha (tomba) antes de secar.
- **Morte → adubo**: planta seca fica marrom; tocar vira adubo. Tirar qualquer planta também vira adubo. Adubar uma planta faz ela crescer 2× mais rápido.
- **Regador automático**: libera com 4 flores e custa 2 adubos (devolvidos se tirar). Rega tudo num raio de 2 m, inclusive com o jogo fechado.
- **Ausência gentil**: com o jogo fechado nenhuma planta morre; só cresce mais devagar sem água.
- **Save v2** com migração (hemisfério, adubo, saúde). Testes: `?estacao=inverno&clima=geada&hora=3`.

### Fase 3: genética, polinização e 30 plantas
![Variedades de dia e de noite](fase3-variedades.jpg)

- **30 espécies** (19 novas): camomila, cosmos, morangueiro, zínia, açafrão, gérbera, sálvia-vermelha, lírio, echevéria, tremoço, azaleia, equinácea, rudbéquia, amanita, cacto, lótus, jacarandá, flamboyant e a fantástica flor-da-lua. Cada uma com fato real no Caderno, estação preferida e ícone. Cacto e echevéria aguentam a seca.
- **Genética** (`src/plantas/genetica.ts`), dois alelos por gene:
  - **cor** com dominância incompleta (vermelho × branco = rosa, como na boca-de-leão);
  - **tamanho** aditivo (GG grande, pp miúda);
  - **pétala dobrada** e **brilho no escuro** recessivos: só aparecem quando os dois alelos são recessivos. Sementes comuns às vezes escondem esses genes, então cruzar duas plantas normais pode revelar uma dobrada (1/4, como Mendel);
  - **mutação** rara (1/40 por gene) cria cores novas.
- **Polinização**: abelhas, borboletas e beija-flores levam o pólen da última flor; ao pousar noutra da mesma espécie, às vezes nasce uma semente cruzada. **Manual**: toque numa flor, "Pegar pólen", depois toque noutra e "Polinizar".
- **Sementes cruzadas** aparecem na bandeja de Semear com a cor herdada (até 30 guardadas).
- **Álbum**: cada espécie mostra as variedades já descobertas (bolinhas de cor) e avisa quando uma variedade nova floresce.
- **Save v3** com migração; o genoma das plantas antigas nasce da semente de cada uma.

### Fase 4: economia
![Colheita e cesta no celular](fase4-cesta.jpg)

- **Pétalas** (moeda) no topo da tela; tocar abre a Cesta (`src/economia/economia.ts`).
- **Colheita**: no modo Olhar, toque numa planta florida e escolha **Colher**. Rende pétalas (mais nas espécies difíceis) e o item da espécie: flores, camomila, lavanda, morango, sementes de girassol, cogumelo, fibra, néctar, açafrão ou pó de lua. Entre 5h e 9h pode vir **orvalho**. A planta volta a botão e floresce de novo.
- **Cesta** (nova aba do Caderno): vender itens, fazer **9 receitas** (buquê, chá, sachê, geleia, risoto, vidro de luar, adubo de cogumelo, comedouro e bebedouro) e melhorar **ferramentas**. Cada receita vale mais que os ingredientes soltos (há teste para isso).
- **Ferramentas**: regador (raio de 1 m a 2,4 m), tesoura de poda (até 60% de colheita em dobro) e cesto (até 50 sementes cruzadas).
- **Comedouro** (o sabiá vem mesmo sem árvore) e **bebedouro de néctar** (o beija-flor aparece mais), colocados pelo modo Decorar.
- **Celular**: o relógio fica numa linha só (esconde o "Dia N" em telas estreitas) e o rodapé do Caderno quebra em linhas.
- **Save v4** com migração.

### Fase 5: arquipélago
![A ponte para o Cerrado e a chegada](fase5-arquipelago.jpg)

- **4 ilhas** (`src/mundo/arquipelago.ts`): Ilha do Jardim (a de sempre, Floresta), Ilha do Cerrado, Bosque dos Cogumelos e Ilha dos Lagos. Cada uma tem formato, morros, lago, cores de terra e grama e **espécies nativas** próprias (crescem 1,5× mais rápido lá).
- **Ilhas ao longe**: as outras aparecem flutuando em volta. Toque numa para ver o que precisa.
- **Pontes** (desbloqueio misto): Cerrado pede 8 flores + 120 pétalas; Cogumelos, 15 flores + 250; Lagos, restaurar o Cerrado + 400. A ponte de corda aparece ligando as ilhas.
- **Viagem**: tocar na ilha com ponte e "Viajar". Uma tela de nuvens faz a transição; cada ilha guarda as próprias plantas, decorações e geodos. Pétalas, cesta, sementes e álbum são do jogador e vão junto.
- **Restauração**: ilhas novas chegam secas (grama amarelada e rala). Cada flor que abre ali restaura 5%, e as nativas 10%. Aos 100%, a ilha fica verde e dá 200 pétalas.
- Limite atual: enquanto você está numa ilha, as outras ficam paradas no tempo (não crescem).
- **Save v5** com migração (o jardim de sempre vira a Ilha do Jardim).


### Fase 6: personagem, pesca e contemplar
![Kodama, Curupira, Mariposa-lua e Iara](fase6-criaturas.jpg)

- **Espírito opcional** (`src/jogador/personagem.ts`): ligado no Caderno → Espírito. Anda tocando no chão, com W A S D/setas no computador ou joystick no celular. A câmera segue. Ações de plantar, regar e colher fazem ele andar até lá antes.
- **4 criaturas**: Kodama (livre, acha sementes passeando), Curupira (libera ao restaurar o Cerrado; afasta seca e geada a 3 m), Mariposa-lua (Cogumelos; à noite triplica mutações nas sementes) e Iara (Lagos; peixes raros 2× e mordida mais rápida). 6 cores e 3 acessórios.
- **Pesca**: tocar no lago leva o espírito até a margem. A boia afunda e há 1,4 s para tocar. 10 peixes por ilha, hora e raridade (o pirarucu é lendário); todos voltam ao lago, dão pétalas e entram no álbum de Visitantes.
- **Contemplar**: sentar (botão ou tocar num banco) esconde a interface e a câmera gira devagar. Tocar levanta.
- **Save v6** com migração.
