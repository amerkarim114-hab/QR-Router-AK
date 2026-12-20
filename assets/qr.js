/* QR Router AK — QR encoder written from scratch.
   Byte mode, versions 1–10, error-correction levels L/M/Q/H, all eight masks
   scored with the standard penalty rules. Returns a boolean module matrix. */

const TOTAL_CW = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];

// [ecCodewordsPerBlock, blockCount] per version, levels L,M,Q,H
const EC_TABLE = {
  1: { L: [7, 1], M: [10, 1], Q: [13, 1], H: [17, 1] },
  2: { L: [10, 1], M: [16, 1], Q: [22, 1], H: [28, 1] },
  3: { L: [15, 1], M: [26, 1], Q: [18, 2], H: [22, 2] },
  4: { L: [20, 1], M: [18, 2], Q: [26, 2], H: [16, 4] },
  5: { L: [26, 1], M: [24, 2], Q: [18, 4], H: [22, 4] },
  6: { L: [18, 2], M: [16, 4], Q: [24, 4], H: [28, 4] },
  7: { L: [20, 2], M: [18, 4], Q: [18, 6], H: [26, 5] },
  8: { L: [24, 2], M: [22, 4], Q: [22, 6], H: [26, 6] },
  9: { L: [30, 2], M: [22, 5], Q: [20, 8], H: [24, 8] },
  10: { L: [18, 4], M: [26, 5], Q: [24, 8], H: [28, 8] }
};

const ALIGN = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
};

const ECC_BITS = { L: 1, M: 0, Q: 3, H: 2 };

/* ---------------- Reed–Solomon over GF(256), poly 0x11D ---------------- */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(function initGF() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const res = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let i = 0; i < ecCount; i++) res[i] ^= gfMul(gen[i + 1], factor);
  }
  return res;
}

/* ---------------- data encoding ---------------- */
export function capacity(version, level) {
  const [ec, blocks] = EC_TABLE[version][level];
  return TOTAL_CW[version] - ec * blocks;
}

export function pickVersion(byteLength, level) {
  for (let v = 1; v <= 10; v++) {
    const header = 4 + (v <= 9 ? 8 : 16);
    const need = Math.ceil((header + byteLength * 8) / 8);
    if (need <= capacity(v, level)) return v;
  }
  throw new Error('too much data for versions 1–10');
}

function buildData(bytes, version, level) {
  const cap = capacity(version, level);
  const bits = [];
  const push = (value, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const maxBits = cap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  const pads = [0xec, 0x11];
  let k = 0;
  while (data.length < cap) data.push(pads[k++ % 2]);
  return data;
}

function interleave(data, version, level) {
  const [ecLen, blocks] = EC_TABLE[version][level];
  const totalData = data.length;
  const base = Math.floor(totalData / blocks);
  const extra = totalData % blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < blocks; b++) {
    // Standard block order: the shorter blocks come first, the last `extra`
    // blocks carry one more data codeword. Getting this order wrong breaks
    // interleaving for every version whose block sizes are uneven.
    const len = base + (b >= blocks - extra ? 1 : 0);
    const block = data.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(block);
    ecBlocks.push(rsEncode(block, ecLen));
  }
  const out = [];
  const maxLen = base + (extra > 0 ? 1 : 0);
  for (let i = 0; i < maxLen; i++) {
    for (const block of dataBlocks) if (i < block.length) out.push(block[i]);
  }
  for (let i = 0; i < ecLen; i++) {
    for (const block of ecBlocks) out.push(block[i]);
  }
  return out;
}

/* ---------------- matrix construction ---------------- */
function newMatrix(size) {
  return Array.from({ length: size }, () => new Array(size).fill(null));
}

function placeFinder(m, row, col) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || cc < 0 || rr >= m.length || cc >= m.length) continue;
      const dark = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
                   (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
                   (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      m[rr][cc] = dark ? 1 : 0;
    }
  }
}

function placeAlignment(m, version) {
  const pos = ALIGN[version];
  for (const r of pos) {
    for (const c of pos) {
      if ((r === 6 && c === 6) || (r === 6 && c === pos[pos.length - 1]) || (c === 6 && r === pos[pos.length - 1])) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          m[r + dr][c + dc] = dark ? 1 : 0;
        }
      }
    }
  }
}

function bchFormat(data) {
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersion(version) {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function placeFormat(m, level, mask) {
  const bits = bchFormat((ECC_BITS[level] << 3) | mask);
  const size = m.length;
  for (let i = 0; i < 15; i++) {
    const bit = (bits >> i) & 1;
    // vertical strip next to the top-left finder
    if (i < 6) m[i][8] = bit;
    else if (i < 8) m[i + 1][8] = bit;
    else m[size - 15 + i][8] = bit;
    // horizontal strip
    if (i < 8) m[8][size - i - 1] = bit;
    else if (i < 9) m[8][15 - i - 1 + 1] = bit;
    else m[8][15 - i - 1] = bit;
  }
  m[size - 8][8] = 1; // dark module
}

function placeVersion(m, version) {
  if (version < 7) return;
  const bits = bchVersion(version);
  const size = m.length;
  for (let i = 0; i < 18; i++) {
    const bit = (bits >> i) & 1;
    const row = Math.floor(i / 3);
    const col = i % 3;
    m[size - 11 + col][row] = bit;
    m[row][size - 11 + col] = bit;
  }
}

function reserveFunction(m, version) {
  const size = m.length;
  placeFinder(m, 0, 0);
  placeFinder(m, 0, size - 7);
  placeFinder(m, size - 7, 0);
  placeAlignment(m, version);
  // timing patterns
  for (let i = 8; i < size - 8; i++) {
    const v = i % 2 === 0 ? 1 : 0;
    if (m[6][i] === null) m[6][i] = v;
    if (m[i][6] === null) m[i][6] = v;
  }
  // format areas (reserved, values written later)
  for (let i = 0; i < 9; i++) {
    if (m[8][i] === null) m[8][i] = 0;
    if (m[i][8] === null) m[i][8] = 0;
  }
  for (let i = 0; i < 8; i++) {
    if (m[8][size - 1 - i] === null) m[8][size - 1 - i] = 0;
    if (m[size - 1 - i][8] === null) m[size - 1 - i][8] = 0;
  }
  if (version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        if (m[size - 11 + j][i] === null) m[size - 11 + j][i] = 0;
        if (m[i][size - 11 + j] === null) m[i][size - 11 + j] = 0;
      }
    }
  }
}

function placeData(m, codewords) {
  const size = m.length;
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--; // skip the vertical timing column
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (let c = 0; c < 2; c++) {
        const cc = col - c;
        if (m[row][cc] !== null) continue;
        const bit = bitIndex < totalBits ? (codewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1 : 0;
        m[row][cc] = bit;
        bitIndex++;
      }
    }
    upward = !upward;
  }
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function applyMask(m, mask, isFunction) {
  const size = m.length;
  const out = m.map((row) => row.slice());
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFunction[r][c]) continue;
      if (maskBit(mask, r, c)) out[r][c] ^= 1;
    }
  }
  return out;
}

function penalty(m) {
  const size = m.length;
  let score = 0;
  // rule 1: runs of five or more
  for (let r = 0; r < size; r++) {
    for (const dir of [0, 1]) {
      let run = 1;
      for (let i = 1; i < size; i++) {
        const a = dir === 0 ? m[r][i] : m[i][r];
        const b = dir === 0 ? m[r][i - 1] : m[i - 1][r];
        if (a === b) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
  }
  // rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }
  // rule 3: finder-like patterns
  const pattern = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const reverse = pattern.slice().reverse();
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size - 10; c++) {
      let okA = true, okB = true;
      for (let k = 0; k < 11; k++) {
        if (m[r][c + k] !== pattern[k]) okA = false;
        if (m[r][c + k] !== reverse[k]) okB = false;
      }
      if (okA || okB) score += 40;
      okA = true; okB = true;
      for (let k = 0; k < 11; k++) {
        if (m[c + k][r] !== pattern[k]) okA = false;
        if (m[c + k][r] !== reverse[k]) okB = false;
      }
      if (okA || okB) score += 40;
    }
  }
  // rule 4: dark module balance
  let dark = 0;
  for (const row of m) for (const v of row) if (v) dark++;
  const ratio = (dark * 100) / (size * size);
  const dev = Math.floor(Math.abs(ratio - 50) / 5);
  score += dev * 10;
  return score;
}

/** Encode text (UTF-8) into a QR module matrix. */
export function encodeQR(text, level = 'M', forceMask = null) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const version = pickVersion(bytes.length, level);
  const size = version * 4 + 17;
  const data = buildData(bytes, version, level);
  const codewords = interleave(data, version, level);

  const base = newMatrix(size);
  reserveFunction(base, version);
  placeData(base, codewords);
  placeVersion(base, version);

  const isFunction = base.map((row) => row.map((v, i) => v !== null && !isDataCell(v)));
  // rebuild the function map precisely: a cell is functional if it was set before data placement
  const funcMap = newMatrix(size);
  const probe = newMatrix(size);
  reserveFunction(probe, version);
  placeVersion(probe, version);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) funcMap[r][c] = probe[r][c] !== null;
  }

  let best = null;
  let bestScore = Infinity;
  const masks = forceMask == null ? [0,1,2,3,4,5,6,7] : [forceMask];
  for (const mask of masks) {
    const candidate = applyMask(base, mask, funcMap);
    placeFormat(candidate, level, mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return { matrix: best, version, level, size, penalty: bestScore };
}

function isDataCell() { return true; }

export { TOTAL_CW, EC_TABLE };
