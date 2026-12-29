/* Chrome (o Edge) sin ventana, con un perfil vacío, contra la nube local de servidor-local.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const EXE = [process.env.NAVEGADOR, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(x => x && fs.existsSync(x));
const espera = ms => new Promise(r => setTimeout(r, ms));
async function navegador() {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'deporte-nav-'));
  const p = spawn(EXE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + perfil, '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, ko) => { let s = ''; p.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => ko(new Error('El navegador no arranca')), 15000).unref(); });
  const ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; }); let n = 0; const esp = {}, oye = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const e = esp[d.id]; delete esp[d.id]; d.error ? e[1](new Error(d.error.message)) : e[0](d.result); } else oye.slice().forEach(f => f(d)); };
  const cdp = (method, params, sessionId) => new Promise((ok, ko) => { esp[++n] = [ok, ko]; ws.send(JSON.stringify({ id: n, method, params: params || {}, sessionId })); });
  const pagina = async contexto => {
    const { targetId } = await cdp('Target.createTarget', Object.assign({ url: 'about:blank' }, contexto ? { browserContextId: contexto } : {})), { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true }), s = (m, x) => cdp(m, x, sessionId), errores = [];
    await s('Page.enable'); await s('Runtime.enable'); await s('Network.enable');
    oye.push(d => { if (d.sessionId !== sessionId) return; if (d.method === 'Runtime.exceptionThrown') { const e = d.params.exceptionDetails; errores.push((e.exception && e.exception.description) || e.text); } if (d.method === 'Page.javascriptDialogOpening') s('Page.handleJavaScriptDialog', { accept: api.acepta }).catch(() => {}); });
    await s('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const m=()=>{const e=document.getElementById('entrada'),p=document.getElementById('main');if(!window.__vista&&e&&e.style.display==='none'&&p&&p.querySelector('.card'))window.__vista=performance.now()};new MutationObserver(m).observe(document,{childList:true,subtree:true,attributes:true})})()` });
    const js = async e => { const r = await s('Runtime.evaluate', { expression: '(async()=>{return ' + e + '})()', awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
    const hasta = async (e, ms, que) => { const f = Date.now() + (ms || 8000); while (Date.now() < f) { try { if (await js(e)) return; } catch (x) {} await espera(15); } throw new Error('No llega: ' + (que || e)); };
    const api = { acepta: true, s, js, hasta, errores, ir: u => s('Page.navigate', { url: u }), foto: async f => fs.writeFileSync(f, Buffer.from((await s('Page.captureScreenshot', { format: 'png' })).data, 'base64')), movil: () => s('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true }).then(() => s('Emulation.setTouchEmulationEnabled', { enabled: true })), red: (lat, mbps) => s('Network.emulateNetworkConditions', { offline: false, latency: lat, downloadThroughput: mbps * 125000, uploadThroughput: mbps * 60000 }), cpu: rate => s('Emulation.setCPUThrottlingRate', { rate }), cierra: () => cdp('Target.closeTarget', { targetId }) };
    return api;
  };
  return { pagina, contexto: async () => (await cdp('Target.createBrowserContext', {})).browserContextId, cierra: async () => { try { await cdp('Browser.close'); } catch (e) {} await new Promise(r => { p.once('exit', r); setTimeout(r, 4000); }); try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} } };
}
async function servidor(puerto, retraso, web, grande, env) {
  const p = spawn(process.execPath, [path.join(__dirname, 'servidor-local.js'), puerto, retraso, web || path.join(__dirname, '..'), grande ? 'grande' : ''].map(String), { stdio: ['ignore', 'pipe', 'inherit'], env: Object.assign({}, process.env, env) });
  await new Promise((ok, ko) => { p.stdout.once('data', ok); p.once('exit', () => ko(new Error('El servidor local no arranca'))); });
  const u = 'http://localhost:' + puerto + '/', n = 'http://localhost:' + (puerto + 1) + '/', get = async x => (await fetch(n + x)).json(); return { u, get, sql: q => get('_sql?q=' + encodeURIComponent(q)), cierra: () => p.kill() };
}
module.exports = { navegador, servidor, espera };
