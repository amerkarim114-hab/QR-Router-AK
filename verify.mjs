/* Validation: every version 1–10 at every level L/M/Q/H must produce exactly the
   same module matrix as the reference implementation (npm `qrcode`).
   Run with: node verify.mjs   (needs `npm i qrcode` next to this file or in ../tools) */
import QRCode from '/downloads/tools/node_modules/qrcode/lib/index.js';
import { encodeQR, pickVersion, capacity } from './assets/qr.js';

const LEVELS = ['L', 'M', 'Q', 'H'];

function textForVersion(v, level) {
  // lowercase letters keep the encoder in byte mode, which is what we compare
  let lo = 1, hi = 900, best = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    let picked;
    try { picked = pickVersion(mid, level); } catch (e) { picked = 99; }
    if (picked === v) { best = mid; lo = mid + 1; }
    else if (picked < v) lo = mid + 1;
    else hi = mid - 1;
  }
  return best ? 'a'.repeat(best) : null;
}

function compare(text, level) {
  const ref = QRCode.create(text, { errorCorrectionLevel: level });
  const size = ref.modules.size;
  let best = null;
  for (let m = 0; m < 8; m++) {
    const mine = encodeQR(text, level, m);
    if (mine.size !== size) continue;
    let diff = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((ref.modules.data[r * size + c] ? 1 : 0) !== mine.matrix[r][c]) diff++;
      }
    }
    if (!best || diff < best.diff) best = { diff, mask: m };
  }
  return { size, best };
}

let pass = 0, fail = 0;
const failures = [];
for (let v = 1; v <= 10; v++) {
  const row = [];
  for (const level of LEVELS) {
    const text = textForVersion(v, level);
    if (!text) { row.push(`${level}:n/a`); continue; }
    const r = compare(text, level);
    const ok = r.best && r.best.diff === 0;
    if (ok) pass++; else { fail++; failures.push(`v${v}-${level}`); }
    row.push(`${level}:${ok ? 'ok' : 'FAIL(' + (r.best ? r.best.diff : 'size') + ')'}`);
  }
  console.log(`v${v.toString().padStart(2)}  ` + row.join('  '));
}
console.log(`\npassed ${pass}, failed ${fail}`);
if (failures.length) console.log('failures:', failures.join(', '));
process.exitCode = fail ? 1 : 0;
