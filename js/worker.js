import loadGhostscript from '../vendor/ghostpdl-wasm/gs.js';

let wasmModule = null;
let localWasmGz = null;

async function prepare(expectedSize) {
  if (wasmModule) return;
  let body, total;
  if (localWasmGz) {
    body = localWasmGz.stream().pipeThrough(new DecompressionStream('gzip'));
    total = expectedSize || 0;
  } else {
    const res = await fetch(new URL('../vendor/ghostpdl-wasm/gs.wasm', import.meta.url));
    if (!res.ok) throw new Error(`エンジン（gs.wasm）を取得できません（HTTP ${res.status}）`);
    total = expectedSize || Number(res.headers.get('Content-Length')) || 0;
    body = res.body;
  }
  const reader = body.getReader();
  const chunks = [];
  let loaded = 0, lastPost = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    const now = Date.now();
    if (now - lastPost > 100) { postMessage({ type: 'load', loaded, total }); lastPost = now; }
  }
  postMessage({ type: 'load', loaded, total: Math.max(total, loaded) });
  const bytes = new Uint8Array(loaded);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.length; }
  wasmModule = await WebAssembly.compile(bytes);
}

async function runGs(id, args, inputs, outputs) {
  const log = [];
  let pages = 0;
  const onLine = (s, isErr) => {
    log.push(isErr ? 'E: ' + s : s);
    let m = /^Processing pages (\d+) through (\d+)\./.exec(s);
    if (m) { pages = Number(m[2]) - Number(m[1]) + 1; postMessage({ type: 'progress', id, page: 0, pages }); return; }
    m = /^Page (\d+)$/.exec(s);
    if (m) postMessage({ type: 'progress', id, page: Number(m[1]), pages });
  };
  const gs = await loadGhostscript({
    print: s => onLine(s, false),
    printErr: s => onLine(s, true),
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(wasmModule, imports).then(inst => done(inst, wasmModule));
      return {};
    },
  });
  for (const [name, data] of Object.entries(inputs)) gs.FS.writeFile(name, data);
  let rc;
  try {
    rc = gs.callMain(args);
  } catch (e) {
    const msg = String(e && e.message || e);
    return { ok: false, code: /memory|Cannot enlarge|out of bounds|RangeError/i.test(msg) ? 'memory' : 'crash', message: msg, log };
  }
  const text = log.join('\n');
  if (/Password did not work/i.test(text)) return { ok: false, code: 'badpassword', message: 'パスワードが違います', log };
  if (/requires a password/i.test(text)) return { ok: false, code: 'password', message: 'パスワードが必要です', log };
  if (rc !== 0 || /Couldn't initialise file|Unrecoverable error/i.test(text)) {
    return { ok: false, code: 'failed', message: `Ghostscriptがエラーを返しました（終了コード${rc}）`, log };
  }
  const files = {};
  for (const name of outputs) {
    try { files[name] = gs.FS.readFile(name); } catch (e) { }
  }
  if (!Object.keys(files).length) return { ok: false, code: 'failed', message: '出力ファイルが作られませんでした', log };
  return { ok: true, files, pages, log };
}

self.onmessage = async ev => {
  const msg = ev.data;
  if (msg.type === 'localWasm') { localWasmGz = msg.gz; return; }
  try {
    if (msg.type === 'prepare') {
      await prepare(msg.expectedSize);
      postMessage({ type: 'ready' });
    } else if (msg.type === 'run') {
      await prepare(msg.expectedSize);
      const r = await runGs(msg.id, msg.args, msg.inputs, msg.outputs);
      const transfer = r.ok ? Object.values(r.files).map(f => f.buffer) : [];
      postMessage({ type: 'result', id: msg.id, ...r }, transfer);
    }
  } catch (e) {
    postMessage({ type: msg.type === 'prepare' ? 'loadError' : 'result', id: msg.id, ok: false, code: 'crash', message: String(e && e.message || e), log: [] });
  }
};
