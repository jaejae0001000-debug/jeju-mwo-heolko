import { spawn } from 'node:child_process';
const Q = process.argv[2] || '';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9342', '--user-data-dir=' + process.cwd() + '/_cp', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--window-size=540,960', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws;
for (let i = 0; i < 60; i++) { try { const l = await (await fetch('http://127.0.0.1:9342/json')).json(); const p = l.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch { } await sleep(250) }
await new Promise(r => ws.onopen = r); let id = 0; const pend = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id] } else if (m.method === 'Runtime.consoleAPICalled') console.log('page:', m.params.args.map(a => a.value).join(' ')); else if (m.method === 'Runtime.exceptionThrown') console.log('EXC', JSON.stringify(m.params.exceptionDetails).slice(0, 600)) };
const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })) });
await cmd('Runtime.enable');
await cmd('Page.navigate', { url: 'http://127.0.0.1:8770/compose.html' + Q });
for (let i = 0; i < 400; i++) { await sleep(1000); const r = await cmd('Runtime.evaluate', { expression: 'String(window.__status)+"|"+(window.__u||0).toFixed(1)', returnByValue: true }); const v = r.result.result.value; if (i % 10 === 0) console.log(v); if (/^done/.test(v)) { console.log(v); break } }
ws.close(); ch.kill();
