(() => {
  'use strict';

  // QR Version 5-L, byte mode, one Reed–Solomon block and mask 0.
  const size = 37;
  const dataCount = 108;
  const eccCount = 26;

  function multiply(a, b) {
    let result = 0;
    for (let bit = 7; bit >= 0; bit--) {
      result = (result << 1) ^ ((result >>> 7) * 0x11d);
      result ^= ((b >>> bit) & 1) * a;
    }
    return result;
  }

  function errorCorrection(data) {
    const divisor = new Uint8Array(eccCount);
    divisor[eccCount - 1] = 1;
    let root = 1;
    for (let index = 0; index < eccCount; index++) {
      for (let term = 0; term < eccCount; term++) {
        divisor[term] = multiply(divisor[term], root) ^ (divisor[term + 1] || 0);
      }
      root = multiply(root, 2);
    }
    const remainder = new Uint8Array(eccCount);
    for (const codeword of data) {
      const lead = codeword ^ remainder[0];
      remainder.copyWithin(0, 1);
      remainder[eccCount - 1] = 0;
      divisor.forEach((coefficient, index) => { remainder[index] ^= multiply(coefficient, lead); });
    }
    return remainder;
  }

  function codewords(text) {
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > 106) throw new RangeError('QR payload exceeds the byte capacity.');
    const bits = [];
    function append(value, width) {
      for (let bit = width - 1; bit >= 0; bit--) bits.push((value >>> bit) & 1);
    }
    append(4, 4);
    append(bytes.length, 8);
    for (const byte of bytes) append(byte, 8);
    append(0, Math.min(4, dataCount * 8 - bits.length));
    append(0, (8 - bits.length % 8) % 8);
    const data = [];
    for (let offset = 0; offset < bits.length; offset += 8) {
      data.push(bits.slice(offset, offset + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
    }
    for (let pad = 0; data.length < dataCount; pad++) data.push(pad % 2 ? 0x11 : 0xec);
    return [...data, ...errorCorrection(data)];
  }

  function createMatrix(text) {
    const grid = Array.from({ length: size }, () => Array(size).fill(null));
    const set = (x, y, dark) => {
      if (x >= 0 && y >= 0 && x < size && y < size) grid[y][x] = Boolean(dark);
    };
    for (let offset = 0; offset < size; offset++) {
      set(6, offset, offset % 2 === 0);
      set(offset, 6, offset % 2 === 0);
    }
    for (const [centerX, centerY] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let y = -4; y <= 4; y++) {
        for (let x = -4; x <= 4; x++) {
          const distance = Math.max(Math.abs(x), Math.abs(y));
          set(centerX + x, centerY + y, distance !== 2 && distance !== 4);
        }
      }
    }
    for (let y = -2; y <= 2; y++) {
      for (let x = -2; x <= 2; x++) set(30 + x, 30 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }
    const format = (index) => (0x77c4 >>> index) & 1;
    for (let index = 0; index <= 5; index++) set(8, index, format(index));
    set(8, 7, format(6));
    set(8, 8, format(7));
    set(7, 8, format(8));
    for (let index = 9; index < 15; index++) set(14 - index, 8, format(index));
    for (let index = 0; index < 8; index++) set(size - 1 - index, 8, format(index));
    for (let index = 8; index < 15; index++) set(8, size - 15 + index, format(index));
    set(8, size - 8, true);

    const words = codewords(text);
    let index = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let offset = 0; offset < size; offset++) {
        const y = ((right + 1) & 2) === 0 ? size - 1 - offset : offset;
        for (let x = right; x >= right - 1; x--) {
          if (grid[y][x] !== null) continue;
          const bit = index < words.length * 8 && (words[index >>> 3] >>> (7 - (index & 7))) & 1;
          set(x, y, Boolean(bit) !== ((x + y) % 2 === 0));
          index++;
        }
      }
    }
    return grid;
  }

  window.drawArenaQr = (canvas, text) => {
    const grid = createMatrix(text);
    const unit = 7;
    const quiet = 4;
    canvas.width = canvas.height = (size + quiet * 2) * unit;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    grid.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) ctx.fillRect((x + quiet) * unit, (y + quiet) * unit, unit, unit);
    }));
  };
})();
