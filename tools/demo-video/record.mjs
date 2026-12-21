// Drives the live app in headless Chrome (phone size 432x768 @2.5 = 1080x1920) along the demo order,
// saves screencast frames + an event log (taps, typing, bells, zoom targets) for compose.html.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
const OUT = process.argv[2]; rmSync(OUT + '/f', { recursive: true, force: true }); rmSync(OUT + '/_p', { recursive: true, force: true }); mkdirSync(OUT + '/f', { recursive: true });
const URL0 = process.argv[3] || 'https://jeju-mwo-heolko.vercel.app/?rec=1';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9341', '--user-data-dir=' + OUT + '/_p', '--no-first-run', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--window-size=432,768', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws;
for (let i = 0; i < 60; i++) { try { const l = await (await fetch('http://127.0.0.1:9341/json')).json(); const p = l.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch { } await sleep(250) }
await new Promise(r => ws.onopen = r); let id = 0; const pend = {}; const frames = []; let fi = 0;
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; return }
  if (m.method === 'Page.screencastFrame') {
    const p = m.params; const n = String(fi++).padStart(5, '0');
    writeFileSync(`${OUT}/f/${n}.jpg`, Buffer.from(p.data, 'base64')); frames.push([n, p.metadata.timestamp]);
    ws.send(JSON.stringify({ id: ++id, method: 'Page.screencastFrameAck', params: { sessionId: p.sessionId } }));
  }
};
const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })) });
const ev = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(expr + ' -> ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value };
const now = () => Date.now() / 1000; const log = []; const L = (kind, o = {}) => { log.push({ t: now(), kind, ...o }); console.log(kind, JSON.stringify(o).slice(0, 120)) };
// rect of the element an expression returns (css px)
const R = async (sel) => ev(`(()=>{const e=${sel};if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
const tap = async (sel, o = {}) => {
  if (o.scroll !== false) { await ev(`(()=>{const e=${sel};e&&e.scrollIntoView({block:'${o.block || 'nearest'}',behavior:'smooth'})})()`); await sleep(o.scrollWait || 500) }
  const r = await R(sel); if (!r) throw new Error('no element ' + sel);
  const x = r.x + r.w / 2, y = r.y + r.h / 2;
  L('tap', { x, y, r });
  await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await sleep(90);
  await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  return r;
};
const zoom = async (sel, o = {}) => { const r = await R(sel); if (r) L('zoom', { r, s: o.s || 0 }); return r };
const zoomR = r => L('zoom', { r });
const unzoom = () => L('unzoom');
const btnText = t => `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(t)}&&b.offsetWidth)`;

await cmd('Page.enable'); await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 432, height: 768, deviceScaleFactor: 2.5, mobile: true });
await cmd('Emulation.setTouchEmulationEnabled', { enabled: false });
await cmd('Page.navigate', { url: URL0 }); await sleep(6000);
// start from sunny, top of the page, chat closed
await ev(`(()=>{const b=document.getElementById('w-sun');if(b.getAttribute('aria-pressed')!=='true')b.click();scrollTo(0,0);return 1})()`); await sleep(2500);
await cmd('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
await sleep(400); L('start'); await sleep(1200);
const zoomBox = (r, s) => L('zoom', { r, s });
const RR = async sel => R(sel);

// 2. weather: cloud + snow
const seg = `document.querySelector('.seg')`;
await ev(`(()=>{${seg}.scrollIntoView({block:'end',behavior:'smooth'});return 1})()`); await sleep(900);
await zoom(seg, { s: 1.8 }); await sleep(800);
await tap(`document.getElementById('w-cloud')`, { scroll: false }); await sleep(650);
await tap(`document.getElementById('w-snow')`, { scroll: false }); await sleep(250); L('bell'); await sleep(450);
unzoom(); await sleep(1700);
await ev(`scrollTo({top:0,behavior:'smooth'})`); await sleep(1000);
await zoom(`document.querySelector('.rec')`, { s: 1.45 }); await sleep(1800); unzoom(); await sleep(500);
// route map
await tap(`document.getElementById('route')`, { block: 'center' }); await sleep(1200);
{ const r = await RR(`document.getElementById('mapsheet')`); zoomBox({ x: r.x, y: r.y, w: r.w, h: Math.min(330, r.h) }, 1.35) } await sleep(2000); unzoom(); await sleep(400);
await tap(`document.querySelector('#mapsheet button[aria-label="지도 닫기"]')`, { scroll: false }); await sleep(800);
await ev(`scrollTo({top:0,behavior:'smooth'})`); await sleep(600);

// 5. mission -> badge -> record -> clean mission -> clean map
if (await ev(`document.querySelector('.rec .xb').getAttribute('aria-expanded')!=='true'`)) { await tap(`document.querySelector('.rec .xb')`, { block: 'center', scrollWait: 800 }); await sleep(800) }
await tap(`document.querySelector('.rec [data-a="done"]')`, { block: 'center', scrollWait: 800 }); await sleep(500); L('bell'); await sleep(600);
{ const r = await RR(`document.getElementById('rwd')`); zoomBox({ x: r.x, y: r.y, w: r.w, h: Math.min(300, r.h * 0.55) }, 1.6) } await sleep(2000); unzoom(); await sleep(300);
await tap(`document.querySelector('#rwd [data-x="rec"]')`, { scroll: false }); await sleep(1200);
await zoom(`document.querySelector('#mrec [data-c]').closest('div')`, { s: 1.7 }); await sleep(600);
await tap(`document.querySelector('#mrec [data-c]')`, { scroll: false }); await sleep(300); L('bell'); await sleep(1000); unzoom(); await sleep(300);
await ev(`(()=>{const m=document.getElementById('mrec');const els=[...m.querySelectorAll('*')].filter(e=>e.children.length<3&&/모두의 클린 지도/.test(e.textContent));const t=els.sort((x,y)=>x.textContent.length-y.textContent.length)[0];const sc=[m,...m.querySelectorAll('*')].find(e=>e.scrollHeight>e.clientHeight+20&&/(auto|scroll)/.test(getComputedStyle(e).overflowY));(sc||m).scrollTo({top:(sc||m).scrollHeight,behavior:'smooth'});window.__cmt=t;return 1})()`); await sleep(1200);
{ const r = await RR(`window.__cmt`); zoomBox({ x: 20, y: r.y - 14, w: 392, h: Math.min(230, 756 - r.y) }, 1.4) } L('bell'); await sleep(2200); unzoom(); await sleep(300);
await ev(`(()=>{const m=document.getElementById('mrec');[m,...m.querySelectorAll('*')].forEach(e=>{if(e.scrollTop)e.scrollTo({top:0,behavior:'smooth'})});return 1})()`); await sleep(800);
await tap(`document.querySelector('#mrec [data-x="close"],#mrec .ap-x')`, { scroll: false }); await sleep(600);
await ev(`(()=>{const a=document.getElementById('mrec');if(a.classList.contains('on')){const b=a.querySelector('[data-x="close"],.ap-x');b&&b.click()}return 1})()`); await sleep(400);
await ev(`scrollTo({top:0,behavior:'smooth'})`); await sleep(600);

// 4. AI guide
await tap(`document.querySelector('button[aria-label^="AI 가이드에게 물어보기"]')`, { scroll: false }); await sleep(1000);
const inp = `document.querySelector('input[aria-label="AI 가이드에게 질문"]')`;
{ const r = await RR(inp); zoomBox({ x: r.x, y: r.y - 30, w: 300, h: r.h + 40 }, 1.75) } await sleep(500);
await tap(inp, { scroll: false }); await sleep(250);
const Q = '지금 반려동물과 같이 갈 만한 곳 추천해줘';
L('typeStart');
for (const c of Q) { await cmd('Input.insertText', { text: c }); await sleep(c === ' ' ? 80 : 120) }
L('typeEnd'); await sleep(300);
await tap(`document.querySelector('#ap button[aria-label="보내기"]')||${btnText('보내기')}`, { scroll: false }); await sleep(200); unzoom();
const n0 = await ev(`document.querySelectorAll('#ap .ap-attr,#ap .ap-pk').length`);
L('waitStart');
let ok = false; for (let i = 0; i < 180; i++) { await sleep(500); if (await ev(`document.querySelectorAll('#ap .ap-attr,#ap .ap-pk').length>${n0}`)) { ok = true; break } }
L('waitEnd', { ok, txt: await ev(`(()=>{const l=[...document.querySelectorAll('#ap .ap-pl,#ap .ap-pk')].pop();return l?l.innerText.slice(0,300):''})()`) }); await sleep(300); L('bell');
const lastAns = `(()=>{const l=[...document.querySelectorAll('#ap .ap-pl,#ap .ap-pk')].pop();return l?l.parentElement:null})()`;
await ev(`(()=>{const e=${lastAns};e&&e.scrollIntoView({block:'start',behavior:'smooth'});return 1})()`); await sleep(800);
{ const r = await RR(lastAns); zoomBox({ x: r.x, y: Math.max(20, r.y), w: r.w, h: 300 }, 1.4) } await sleep(2200);
unzoom(); await sleep(300);
await ev(`(()=>{const e=${lastAns};e&&e.scrollIntoView({block:'end',behavior:'smooth'});return 1})()`); await sleep(1300);
await tap(`document.querySelector('#ap button[aria-label="닫기"]')`, { scroll: false }); await sleep(600);
await ev(`(()=>{const a=document.getElementById('ap');if(a.classList.contains('on')||a.getAttribute('aria-hidden')==='false')a.querySelector('button[aria-label="닫기"]').click();return 1})()`); await sleep(500);

// 6. only in Jeju now
await ev(`scrollTo({top:0,behavior:'smooth'})`); await sleep(700);
await tap(`document.querySelector('button[aria-label^="지금 제주에서만"]')`, { block: 'center' }); await sleep(1300); L('bell');
{ const r = await RR(`document.getElementById('spx')`); zoomBox({ x: r.x, y: r.y, w: r.w, h: 330 }, 1.35) } await sleep(1600);
await tap(`document.querySelector('#spx [data-t="mk"]')`, { scroll: false }); await sleep(1300);
await tap(`document.querySelector('#spx [data-t="sh"]')`, { scroll: false }); await sleep(1500);
unzoom(); await sleep(1200); L('end');
await cmd('Page.stopScreencast'); await sleep(500);
writeFileSync(OUT + '/rec.json', JSON.stringify({ frames, log, vw: 432, vh: 768 }));
console.log('frames', frames.length, 'secs', (log.at(-1).t - log[0].t).toFixed(1));
ws.close(); ch.kill();
