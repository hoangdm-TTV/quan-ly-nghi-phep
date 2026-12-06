#!/usr/bin/env node
/**
 * Kiểm tra responsive: chụp màn hình toàn trang + đo phần tử tràn ngang.
 * Không cần cài thêm thư viện (dùng Chrome/Edge có sẵn qua DevTools Protocol, Node >= 22).
 *
 * Dùng:
 *   node scripts/ui-check.mjs [--widths=375,768,1440] [--out=<thư mục>] /path1 /path2 ...
 *
 * Biến môi trường:
 *   UI_BASE_URL    mặc định http://localhost:3000
 *   UI_SESSION_ID  giá trị cookie app_session_id (để xem trang cần đăng nhập). KHÔNG commit giá trị này.
 *   CHROME_PATH    đường dẫn Chrome/Edge nếu không tự tìm được
 *
 * Git Bash trên Windows: đặt MSYS_NO_PATHCONV=1 để "/leave" không bị đổi thành đường dẫn Windows.
 * Thoát với mã 1 nếu có trang bị tràn ngang.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
};
const widths = opt("widths", "375,768,1440").split(",").map(Number);
const outDir = path.resolve(opt("out", path.join(os.tmpdir(), "ui-check")));
const paths = args.filter((a) => !a.startsWith("--"));
if (paths.length === 0) paths.push("/login");

const BASE = process.env.UI_BASE_URL || "http://localhost:3000";
const SESSION = process.env.UI_SESSION_ID;
const CHROME =
  process.env.CHROME_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error("Không tìm thấy Chrome/Edge. Đặt biến CHROME_PATH.");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MEASURE = `(() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= 0) continue; // bỏ qua phần tử ẩn ngoài màn hình (sidebar off-canvas)
    let p = el.parentElement, clipped = false;
    while (p && p !== document.body) {
      if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) { clipped = true; break; }
      p = p.parentElement;
    }
    if (!clipped && r.right > vw + 1) {
      const cls = (el.className?.baseVal ?? el.className ?? '').toString().split(' ').slice(0, 4).join('.');
      out.push(el.tagName.toLowerCase() + '.' + cls + ' right=' + Math.round(r.right));
    }
  }
  return JSON.stringify({ vw, scrollW: document.documentElement.scrollWidth, overflow: out.slice(0, 10) });
})()`;

async function runWidth(width) {
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ui-check-profile-"));
  const chrome = spawn(
    CHROME,
    ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
     "--no-first-run", "--no-sandbox", "--disable-gpu", "about:blank"],
    { stdio: "ignore" },
  );
  try {
    let wsUrl;
    for (let i = 0; i < 150 && !wsUrl; i++) {
      await sleep(200);
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
      } catch {}
    }
    if (!wsUrl) throw new Error("Không kết nối được Chrome DevTools");

    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let id = 0;
    const pending = new Map();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    });
    const send = (method, params = {}) =>
      new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

    const mobile = width < 768;
    const baseH = mobile ? 812 : 900;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height: baseH, deviceScaleFactor: 1, mobile });
    if (SESSION) await send("Network.setCookie", { name: "app_session_id", value: SESSION, url: BASE });

    let failed = 0;
    for (const p of paths) {
      await send("Page.navigate", { url: BASE + p });
      await sleep(5000);
      const m = JSON.parse((await send("Runtime.evaluate", { expression: MEASURE, returnByValue: true })).result.result.value);
      const h = (await send("Runtime.evaluate", { expression: "document.documentElement.scrollHeight", returnByValue: true })).result.result.value;
      await send("Emulation.setDeviceMetricsOverride", { width, height: Math.min(h || baseH, 6000), deviceScaleFactor: 1, mobile });
      await sleep(400);
      const shot = await send("Page.captureScreenshot", { format: "png" });
      const file = path.join(outDir, `${width}_${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root"}.png`);
      fs.writeFileSync(file, Buffer.from(shot.result.data, "base64"));
      await send("Emulation.setDeviceMetricsOverride", { width, height: baseH, deviceScaleFactor: 1, mobile });

      const bad = m.scrollW > m.vw || m.overflow.length > 0;
      if (bad) failed++;
      console.log(`${bad ? "TRÀN" : "OK  "} ${width}px ${p}  -> ${file}`);
      if (bad) m.overflow.forEach((o) => console.log("       " + o));
    }
    ws.close();
    return failed;
  } finally {
    chrome.kill();
  }
}

fs.mkdirSync(outDir, { recursive: true });
const results = await Promise.all(widths.map(runWidth));
const total = results.reduce((a, b) => a + b, 0);
console.log(total ? `\n${total} trang bị tràn ngang.` : "\nKhông trang nào bị tràn ngang.");
process.exit(total ? 1 : 0);
