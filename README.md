# Jardim Suspenso

Uma ilhota 3D flutuando no céu para plantar, regar e ver crescer com calma.

**Jogar:** https://dennereduardo1971-ai.github.io/jardim-suspenso/

- 11 plantas para liberar, que continuam crescendo com o app fechado
- Visitantes: borboletas, abelha, beija-flor, sabiá, libélula, sapinho, carpas e vaga-lumes
- Dia e noite no ritmo do relógio, chuva, neblina e arco-íris
- Decoração e 16 cristais com seus significados na tradição
- Sons e música gerados no próprio navegador

Funciona no navegador do celular ou do computador. O progresso fica salvo no aparelho.
A lista completa está em [Jardim-Suspenso-funcionalidades.pdf](public/Jardim-Suspenso-funcionalidades.pdf).
O plano de crescimento está em [docs/GDD.md](docs/GDD.md).

## Desenvolvimento

Feito com [three.js](https://threejs.org/), [Vite](https://vite.dev/) e TypeScript.

```bash
npm install
npm run dev        # servidor local com recarga automática
npm test           # testes da lógica (Vitest)
npm run build      # checa tipos e gera dist/
npm run fumaca     # abre o build num navegador e procura erros
```

Cada push na `main` roda os testes e publica `dist/` no GitHub Pages (`.github/workflows/ci.yml`).

- `src/jogo.js`: código herdado da v1, sendo dividido aos poucos em módulos TypeScript.
- `src/core/save.ts`: save versionado com migrações, exportar e importar.
- `src/render/BloomV1.js`: bloom do three r128, mantido para preservar o visual.
- `src/render/pintura.ts`: passe de pinceladas (visual pintado).
- `src/core/qualidade.ts`: níveis de qualidade e ajuste automático por FPS.

Abra com `?fps` para ver o painel de desempenho, ou `?aurora` para forçar a aurora.
