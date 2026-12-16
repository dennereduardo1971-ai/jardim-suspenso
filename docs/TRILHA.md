# Trilha sonora — guia para gerar no Gemini

Formato de entrega: **OGG (Opus) 96–128 kbps** + fallback **M4A/AAC**, 44,1 kHz, estéreo, **loop perfeito** (início e fim no mesmo acorde/andamento, sem fade). Volume normalizado em **-16 LUFS**. Nomeie como `bioma_momento.ogg` (ex.: `floresta_dia.ogg`).

Estrutura em camadas (o jogo mistura por hora/clima): cada faixa principal tem 2–3 min; camadas extras de 60–90 s (`_chuva`, `_noite`).

Regras gerais de prompt (repita em todos):
> "Instrumental, cozy, relaxing game soundtrack, seamless loop, no vocals, no drums kit, soft dynamics, warm mix, [DURAÇÃO], [TOM], [BPM]."

## Ilha inicial (jardim)
| Arquivo | Prompt (inglês funciona melhor) |
|---|---|
| inicial_manha.ogg | Gentle morning garden, felt piano and kalimba, light birdsong-like flute motifs, C major, 72 BPM, 2:30, seamless loop |
| inicial_tarde.ogg | Warm lazy afternoon, nylon guitar, soft strings pad, glockenspiel accents, F major, 76 BPM, 2:30 |
| inicial_noite.ogg | Calm starry night, music box and warm synth pad, slow, A minor pentatonic, 60 BPM, 3:00 |

## Biomas
| Bioma | Prompt base |
|---|---|
| Floresta | Ancient forest, wooden flutes, marimba, soft choir pad, D dorian, 70 BPM |
| Cerrado | Brazilian savanna at golden hour, viola caipira, berimbau texture, gentle shaker, G mixolydian, 80 BPM |
| Deserto | Floating desert oasis, oud, hang drum, warm drones, E phrygian, 66 BPM |
| Gelo | Frozen island, celesta, crystal bells, airy pads, B minor, 58 BPM |
| Cogumelos | Bioluminescent mushroom grove, plucked synths, bubbly marimba, whimsical, Eb lydian, 74 BPM |
| Noite estrelada | Cosmic lullaby, vibraphone, soft analog pads, shimmering textures, F# minor, 56 BPM |
| Lagos | Peaceful lake, harp, koto, water-like arpeggios, A major pentatonic, 68 BPM |
| Nuvens | Above the clouds, breathy flute, ambient strings, wind textures, C lydian, 62 BPM |
| Vulcão adormecido | Warm volcanic island, low marimba, taiko softly far away, earthy, D minor, 70 BPM |
| Recife flutuante | Floating coral reef, steel pan, soft bass, dreamy, G major, 78 BPM |
| Bosque de cristal | Crystal grove, glass harmonica, chimes, shimmering pads, E major, 60 BPM |
| Pomar ancestral | Old orchard, accordion soft, acoustic guitar, folk lullaby, Bb major, 82 BPM |
| Ilha dos ventos | Windy cliffs, bansuri flute, tanpura drone, gentle, D major, 64 BPM |
| Jardim de outono | Autumn garden, cello and piano, nostalgic but warm, A minor, 66 BPM |
| Ilha-arco-íris | Joyful rainbow island, ukulele, toy piano, bells, C major, 90 BPM |
| Ilha do relógio | Timeless clockwork garden, harpsichord soft, ticking percussion, music box, G minor, 72 BPM |

Para cada bioma gere 3 variações: `_dia` (como acima), `_noite` (mesmo tom, -10 BPM, mais esparso, "nighttime version") e `_chuva` (camada de 60–90 s, "soft rain ambience layer, pads only").

## Estações (camada sobreposta, 60–90 s, mesmo BPM neutro de 70)
| Arquivo | Prompt |
|---|---|
| estacao_primavera.ogg | Spring blossoms layer, light pizzicato, bells, no bass |
| estacao_verao.ogg | Summer warmth layer, shimmering guitar harmonics |
| estacao_outono.ogg | Autumn layer, soft cello long notes |
| estacao_inverno.ogg | Winter layer, sleigh-bell-free, celesta and airy pad |

## Eventos
| Arquivo | Prompt |
|---|---|
| evento_festa_junina.ogg | Cozy Brazilian festa junina, sanfona and triangle, gentle forró, 95 BPM |
| evento_natal.ogg | Cozy winter holiday, celesta, soft strings, no lyrics |
| evento_hanami.ogg | Cherry blossom festival, koto and shakuhachi, gentle |
| evento_halloween.ogg | Cute spooky night, pizzicato strings, theremin-like synth, playful |
| evento_eclipse.ogg | Mysterious eclipse, deep drones, slow bells |
| evento_aurora.ogg | Aurora borealis, evolving pads, glassy arpeggios |
| evento_lendario.ogg | Arrival of a legendary creature, short 30s sting, harp glissando and choir pad |

## Momentos especiais (stings curtos, 3–8 s, sem loop)
desbloqueio_planta · hibrido_novo · bicho_fiel · ilha_restaurada · conquista · pesca_sucesso · geodo_raro
> Prompt: "Short magical game jingle, 4 seconds, [instrumento do bioma], uplifting, ends on resolved chord."

## Modos
| Arquivo | Prompt |
|---|---|
| modo_respiracao.ogg | Guided breathing ambient, 6 breaths/min (5s in, 5s out) swelling pad, 432 Hz feel, 5:00 |
| modo_foto.ogg | Minimal ambient, very sparse piano, 2:00 loop |
| menu_diario.ogg | Turning pages of a garden journal, soft piano and pencil-like percussion, 1:30 |

## SFX gravados (também podem ser gerados)
Água: gota, regar, chuva leve/forte, cachoeira (loop), riacho (loop), respingo de carpa.
Natureza: vento leve/forte (loop), folhas, grama, trovão distante.
Bichos: um por espécie (chamado curto), zumbido de abelha (loop), asa de libélula.
Ações: plantar, cavar, colher, podar, abrir geodo, construir, passos (grama/pedra/madeira), lançar linha de pesca.
UI: virar página, carimbo no álbum, moeda (pétala), clique suave.
