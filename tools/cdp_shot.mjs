#!/usr/bin/env node
// Minimal Chrome DevTools Protocol screenshot / interaction driver.
// Usage:
//   node tools/cdp_shot.mjs --port 9223 --url URL --out shot.png --width 1440 --height 900
//       [--settle 6000] [--seed seed.js] [--eval script.js]
//       [--click-selector SELECTOR] [--click-text TEXT] [--click-at X,Y]
//       [--mobile] [--dpr 1]
//
// Every action can be repeated by passing a JSON actions file with --actions.
// Actions: {type:'eval', code}, {type:'click', x, y}, {type:'clickText', text},
//          {type:'wait', ms}, {type:'shot', path}, {type:'key', key, code?}.

import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
function arg(name, fallback = null) {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : fallback;
}
const port = Number(arg('port', '9223'));
const url = arg('url');
const out = arg('out', '.shots/shot.png');
const width = Number(arg('width', '1440'));
const height = Number(arg('height', '900'));
const dpr = Number(arg('dpr', '1'));
const settle = Number(arg('settle', '6000'));
const mobile = argv.includes('--mobile');
const seedFile = arg('seed');
const evalFile = arg('eval');
const actionsFile = arg('actions');
const probeFile = arg('probe');
const showConsole = argv.includes('--console');

const version = await fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.json());
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});
let seq = 0;
const pending = new Map();
ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
function send(method, params = {}, sessionId) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (method, params = {}) => send(method, params, sessionId);

await call('Page.enable');
await call('Runtime.enable');
if (showConsole) {
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.consoleAPICalled') {
      console.log('[console.' + msg.params.type + ']', msg.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      console.log('[page-error]', msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
  });
}
await call('Emulation.setDeviceMetricsOverride', {
  width, height, deviceScaleFactor: dpr, mobile,
  screenWidth: width, screenHeight: height,
});
if (mobile) {
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await call('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
  });
}
if (seedFile) {
  const source = fs.readFileSync(seedFile, 'utf8');
  await call('Page.addScriptToEvaluateOnNewDocument', { source });
}
if (url) {
  await call('Page.navigate', { url });
  await new Promise(r => setTimeout(r, 1200));
}
async function evaluate(code, awaitPromise = true) {
  const res = await call('Runtime.evaluate', {
    expression: code, awaitPromise, returnByValue: true, userGesture: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || JSON.stringify(res.exceptionDetails));
  }
  return res.result?.value;
}
async function wait(ms) {
  await new Promise(r => setTimeout(r, ms));
}
async function shot(file) {
  const res = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(res.data, 'base64'));
  console.log('wrote', file);
}
async function click(x, y) {
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function clickText(text) {
  const ok = await evaluate(`(() => {
    const all = [...document.querySelectorAll('button, a, [role=button], label, .vl-tab, .dose-row, .plan-row')];
    const el = all.find(e => (e.innerText || e.textContent || '').trim().includes(${JSON.stringify(text)}));
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    window.__cdpClick = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return true;
  })()`);
  if (!ok) throw new Error('clickText not found: ' + text);
  const p = await evaluate('window.__cdpClick');
  await click(p.x, p.y);
}
async function clickSelector(selector) {
  const p = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!p) throw new Error('selector not found: ' + selector);
  await click(p.x, p.y);
}

if (evalFile) await evaluate(fs.readFileSync(evalFile, 'utf8'));
if (argv.includes('--click-selector')) await clickSelector(arg('click-selector'));
if (argv.includes('--click-text')) await clickText(arg('click-text'));
if (argv.includes('--click-at')) {
  const [x, y] = arg('click-at').split(',').map(Number);
  await click(x, y);
}
if (actionsFile) {
  const actions = JSON.parse(fs.readFileSync(actionsFile, 'utf8'));
  for (const a of actions) {
    if (a.type === 'eval') await evaluate(a.code);
    else if (a.type === 'click') await click(a.x, a.y);
    else if (a.type === 'clickText') await clickText(a.text);
    else if (a.type === 'clickSelector') await clickSelector(a.selector);
    else if (a.type === 'wait') await wait(a.ms ?? 500);
    else if (a.type === 'shot') await shot(a.path);
    else if (a.type === 'key') {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: a.key, code: a.code || a.key, windowsVirtualKeyCode: a.vk ?? 0 });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: a.key, code: a.code || a.key, windowsVirtualKeyCode: a.vk ?? 0 });
    } else if (a.type === 'wheel') {
      await call('Input.dispatchMouseEvent', {
        type: 'mouseWheel', x: a.x, y: a.y, deltaX: a.dx ?? 0, deltaY: a.dy ?? 0,
      });
      await wait(a.settle ?? 400);
    } else if (a.type === 'resize') {
      await call('Emulation.setDeviceMetricsOverride', {
        width: a.width, height: a.height, deviceScaleFactor: dpr, mobile: a.mobile ?? mobile,
        screenWidth: a.width, screenHeight: a.height,
      });
    } else {
      throw new Error('unknown action ' + JSON.stringify(a));
    }
  }
}
await wait(settle);
if (probeFile) {
  const result = await evaluate(fs.readFileSync(probeFile, 'utf8'));
  console.log('PROBE ' + JSON.stringify(result, null, 2));
}
if (out) await shot(out);
await call('Target.closeTarget', { targetId }).catch(() => {});
ws.close();
