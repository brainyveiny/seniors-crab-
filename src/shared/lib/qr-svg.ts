/**
 * Minimal zero-dependency ISO/IEC 18004 QR code SVG generator (byte mode, EC level L,
 * versions 1..10, max ~271 UTF-8 bytes — plenty for otpauth://totp/... URIs).
 *
 * Keeps TOTP secrets strictly local; never sends otpauth URIs to third-party QR APIs.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

// Version 1..10 tables for EC Level L (ISO/IEC 18004)
// [totalDataCodewords, ecCodewordsPerBlock, group1Blocks, group1Data, group2Blocks, group2Data]
const VERSION_L_SPECS: Array<[number, number, number, number, number, number]> = [
  [0, 0, 0, 0, 0, 0], // unused index 0
  [19, 7, 1, 19, 0, 0],
  [34, 10, 1, 34, 0, 0],
  [55, 15, 1, 55, 0, 0],
  [80, 20, 1, 80, 0, 0],
  [108, 26, 1, 108, 0, 0],
  [136, 18, 2, 68, 0, 0],
  [156, 20, 2, 78, 0, 0],
  [194, 24, 2, 97, 0, 0],
  [232, 30, 2, 116, 0, 0],
  [274, 18, 2, 68, 2, 69],
];

const ALIGNMENT_CENTERS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

// BCH(15,5) format strings for EC Level L (01) and masks 0..7
const FORMAT_BITS_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// BCH(18,6) version strings for versions 7..10
const VERSION_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

function selectVersion(byteLength: number): number {
  for (let v = 1; v <= 10; v += 1) {
    const countBits = v < 10 ? 8 : 16;
    const headerBits = 4 + countBits;
    const maxBytes = Math.floor((VERSION_L_SPECS[v][0] * 8 - headerBits) / 8);
    if (byteLength <= maxBytes) return v;
  }
  throw new Error("QR payload exceeds supported length (version 10, EC L)");
}

function encodeCodewords(payload: Uint8Array, version: number): Uint8Array {
  const [totalData, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = VERSION_L_SPECS[version];
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };

  // Byte mode indicator (0100) + character count
  pushBits(0b0100, 4);
  pushBits(payload.length, version < 10 ? 8 : 16);
  for (const byte of payload) pushBits(byte, 8);

  // Terminator (up to 4 zero bits)
  const capacityBits = totalData * 8;
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  for (let i = 0; i < terminatorLen; i += 1) bits.push(0);

  // Byte alignment
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(totalData);
  let pos = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i + j];
    data[pos++] = b;
  }
  const pads = [0xec, 0x11];
  let p = 0;
  while (pos < totalData) {
    data[pos++] = pads[p % 2];
    p += 1;
  }

  // Split into RS blocks and interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < g1Blocks; b += 1) {
    const block = data.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEc(block, ecPerBlock));
  }
  for (let b = 0; b < g2Blocks; b += 1) {
    const block = data.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEc(block, ecPerBlock));
  }

  const maxDataLen = Math.max(g1Data, g2Data);
  const out: number[] = [];
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const block of ecBlocks) out.push(block[i]);
  }
  return new Uint8Array(out);
}

export function encodeQrMatrix(text: string): boolean[][] {
  const payload = new TextEncoder().encode(text);
  const version = selectVersion(payload.length);
  const size = version * 4 + 17;
  const codewords = encodeCodewords(payload, version);

  const grid: Array<Array<boolean | null>> = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null),
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  const setModule = (r: number, c: number, dark: boolean, isReserved = true) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    grid[r][c] = dark;
    if (isReserved) reserved[r][c] = true;
  };

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const inSep = r === -1 || r === 7 || c === -1 || c === 7;
        setModule(rr, cc, !inSep && (inBorder || inCore), true);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setModule(6, i, i % 2 === 0, true);
    setModule(i, 6, i % 2 === 0, true);
  }

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version];
  for (const cr of centers) {
    for (const cc of centers) {
      if (reserved[cr][cc]) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          setModule(cr + r, cc + c, dark, true);
        }
      }
    }
  }

  // Dark module
  setModule(4 * version + 9, 8, true, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8][i]) { grid[8][i] = false; reserved[8][i] = true; }
    if (!reserved[i][8]) { grid[i][8] = false; reserved[i][8] = true; }
  }
  for (let i = 0; i < 8; i += 1) {
    if (!reserved[8][size - 1 - i]) { grid[8][size - 1 - i] = false; reserved[8][size - 1 - i] = true; }
    if (!reserved[size - 1 - i][8]) { grid[size - 1 - i][8] = false; reserved[size - 1 - i][8] = true; }
  }

  // Version info (v >= 7)
  if (version >= 7) {
    const bits = VERSION_BITS[version];
    for (let i = 0; i < 18; i += 1) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      setModule(a, b, dark, true);
      setModule(b, a, dark, true);
    }
  }

  // Place data bits (zigzag) + apply mask 0 ((r + c) % 2 === 0)
  const mask = 0;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (reserved[r][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          bit = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
        }
        bitIdx += 1;
        const invert = (r + c) % 2 === 0;
        grid[r][c] = invert ? !bit : bit;
      }
    }
    upward = !upward;
  }

  // Write format bits for EC L + mask 0
  const fmt = FORMAT_BITS_L[mask];
  for (let i = 0; i < 15; i += 1) {
    const dark = ((fmt >>> i) & 1) === 1;
    if (i < 6) setModule(i, 8, dark, true);
    else if (i < 8) setModule(i + 1, 8, dark, true);
    else setModule(size - 15 + i, 8, dark, true);

    if (i < 8) setModule(8, size - i - 1, dark, true);
    else if (i < 9) setModule(8, 15 - i, dark, true);
    else setModule(8, 15 - i - 1, dark, true);
  }

  return grid.map((row) => row.map((cell) => Boolean(cell)));
}

export function renderQrSvg(text: string, options?: { size?: number; margin?: number }): string {
  const matrix = encodeQrMatrix(text);
  const count = matrix.length;
  const margin = options?.margin ?? 4;
  const total = count + margin * 2;
  const size = options?.size ?? 192;

  const paths: string[] = [];
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (matrix[r][c]) {
        paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR code for authenticator setup"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths.join("")}" fill="#000000"/></svg>`;
}
