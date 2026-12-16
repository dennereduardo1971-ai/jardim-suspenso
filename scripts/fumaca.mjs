// Teste de fumaça: abre o build (dist/), entra no jardim e falha se houver erro de JS ou tela vazia.
// Uso: npm run build && node scripts/fumaca.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright'); // require aceita instalação global (NODE_PATH)

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.pdf': 'application/pdf' };
const srv = createServer(async (q, r) => {
  let f = join('dist', decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  try { r.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream' }); r.end(await readFile(f)); }
  catch { r.writeHead(404); r.end(); }
}).listen(0);
await new Promise(ok => srv.once('listening', ok));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
const erros = [];
page.on('pageerror', e => erros.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_/.test(m.text())) erros.push(m.text()); });
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
await page.goto(`http://localhost:${srv.address().port}/`);
await page.click('#entrar');
await page.waitForTimeout(2500);

// A cena precisa ter cor de verdade (não pode ser tela única).
// Lê dentro de um requestAnimationFrame, logo depois do jogo desenhar (o buffer do WebGL ainda está válido).
const variacao = await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => {
  const c = document.getElementById('cena');
  const o = document.createElement('canvas'); o.width = 32; o.height = 32;
  const x = o.getContext('2d'); x.drawImage(c, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data; let min = 255, max = 0;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; min = Math.min(min, l); max = Math.max(max, l); }
  ok(max - min);
})));
// Orçamento de desempenho: draw calls e triângulos por quadro em cada nível de qualidade.
// Se algo novo estourar, otimize (instancing, juntar geometrias) ou ajuste o orçamento de propósito.
const ORCAMENTO = { baixa: { calls: 120, triangulos: 220_000 }, media: { calls: 150, triangulos: 260_000 }, alta: { calls: 160, triangulos: 320_000 } };
for (const [nivel, lim] of Object.entries(ORCAMENTO)) {
  await page.evaluate(n => window.__jardim.qualidade(n), nivel);
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => window.__jardim.info());
  console.log(`${nivel}: ${info.calls} draws, ${Math.round(info.triangulos / 1000)}k triângulos`);
  if (info.calls > lim.calls) erros.push(`${nivel}: ${info.calls} draw calls (limite ${lim.calls})`);
  if (info.triangulos > lim.triangulos) erros.push(`${nivel}: ${info.triangulos} triângulos (limite ${lim.triangulos})`);
}
await browser.close(); srv.close();

if (variacao < 20) erros.push(`cena parece vazia (variação ${variacao})`);
if (erros.length) { console.error('FALHOU:\n' + erros.join('\n')); process.exit(1); }
console.log('ok: jardim carregou sem erros (variação de cor ' + variacao + ')');
