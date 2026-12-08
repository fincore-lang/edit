// Web Worker hosting FinCore's full compiler Language Server (`finc_lsp.wasm`)
// over JSPI (`WebAssembly.Suspending` / `WebAssembly.promising`) + in-memory VFS.
import { createFinCoreHost, inspectWasmMemoryImport } from "./finc_host.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8");

let hostRef = null;
const pendingStdin = [];

// Byte-accurate Content-Length LSP stdout deframer
let rxBuf = new Uint8Array(0);
function appendRx(chunk) {
  const next = new Uint8Array(rxBuf.length + chunk.length);
  next.set(rxBuf, 0);
  next.set(chunk, rxBuf.length);
  rxBuf = next;
  drainFrames();
}

function findHeaderEnd(u8) {
  for (let i = 0; i + 3 < u8.length; i++) {
    if (u8[i] === 13 && u8[i + 1] === 10 && u8[i + 2] === 13 && u8[i + 3] === 10) {
      return i;
    }
  }
  return -1;
}

function drainFrames() {
  while (true) {
    const hdrEnd = findHeaderEnd(rxBuf);
    if (hdrEnd < 0) return;
    const hdrStr = dec.decode(rxBuf.subarray(0, hdrEnd));
    const m = hdrStr.match(/Content-Length:\s*(\d+)/i);
    if (!m) {
      rxBuf = rxBuf.subarray(hdrEnd + 4);
      continue;
    }
    const len = Number(m[1]);
    const bodyStart = hdrEnd + 4;
    const total = bodyStart + len;
    if (rxBuf.length < total) return;
    const body = rxBuf.slice(bodyStart, total);
    rxBuf = rxBuf.slice(total);
    self.postMessage({ type: "lsp_msg", body }, [body.buffer]);
  }
}

async function bootLsp({ wasmUrl, vfs }) {
  const resp = await fetch(wasmUrl);
  if (!resp.ok) throw new Error(`Failed to fetch ${wasmUrl}: ${resp.status}`);
  const bytes = new Uint8Array(await resp.arrayBuffer());
  const memInfo = inspectWasmMemoryImport(bytes);
  const mod = await WebAssembly.compile(bytes);
  const host = await createFinCoreHost(mod, memInfo, {
    printStdout: false,
    vfs,
    onStdout: (text) => appendRx(enc.encode(text)),
    onStderr: (text) => self.postMessage({ type: "lsp_log", text }),
    onVfsWrite: (path, bytes) => {
      const copy = bytes.slice();
      self.postMessage({ type: "vfs_write", path, bytes: copy }, [copy.buffer]);
    },
  });
  hostRef = host;
  for (const chunk of pendingStdin.splice(0)) {
    host.pushStdin(chunk);
  }
  const inst = await WebAssembly.instantiate(mod, host.imports);
  if (inst.exports.memory) host.setMemory(inst.exports.memory);
  if (typeof inst.exports._fc_init_memory === "function") inst.exports._fc_init_memory();

  self.postMessage({ type: "ready" });

  const startFn =
    typeof WebAssembly.promising === "function"
      ? WebAssembly.promising(inst.exports._start)
      : (...a) => Promise.resolve(inst.exports._start(...a));
  await startFn();
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg) return;
  if (msg.type === "boot") {
    bootLsp(msg).catch((err) => {
      self.postMessage({ type: "error", message: String((err && err.stack) || err) });
    });
  } else if (msg.type === "lsp_send") {
    const u8 = msg.bytes instanceof Uint8Array ? msg.bytes : new Uint8Array(msg.bytes);
    if (hostRef) hostRef.pushStdin(u8);
    else pendingStdin.push(u8);
  } else if (msg.type === "vfs_update") {
    if (hostRef) hostRef.vfsSetFile(msg.path, msg.bytes);
  }
};
