import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const assetsDir = path.resolve('assets');
fs.mkdirSync(assetsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function signedDistanceRoundedRect(px, py, halfW, halfH, radius) {
  const qx = Math.abs(px) - (halfW - radius);
  const qy = Math.abs(py) - (halfH - radius);
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - radius;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const halfBox = size * 0.45;
  const cornerRadius = size * 0.22;
  const sparkRadius = size * 0.31;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const nx = dx / sparkRadius;
      const ny = dy / sparkRadius;

      const boxDist = signedDistanceRoundedRect(dx, dy, halfBox, halfBox, cornerRadius);
      const bgAlpha = clamp(1 - (boxDist + 0.5), 0, 1);

      if (bgAlpha <= 0) {
        continue;
      }

      // Rich dark indigo-slate base gradient
      const gx = x / size;
      const gy = y / size;
      let r = mix(15, 28, gx * 0.6 + gy * 0.4);
      let g = mix(20, 34, gx * 0.5 + gy * 0.5);
      let b = mix(38, 66, gx * 0.4 + gy * 0.6);

      // Subtle inner border glow
      if (boxDist > -size * 0.032) {
        const edgeMix = clamp(1 - Math.abs(boxDist + size * 0.014) / (size * 0.022), 0, 1);
        r = mix(r, 96, edgeMix * 0.45);
        g = mix(g, 165, edgeMix * 0.45);
        b = mix(b, 250, edgeMix * 0.55);
      }

      // Ambient halo behind central Gemini 4-point star
      const radial = Math.hypot(nx, ny);
      const glow = Math.exp(-radial * radial * 2.2) * 0.32;
      r = mix(r, 56, glow);
      g = mix(g, 189, glow);
      b = mix(b, 248, glow);

      // 4-point superellipse star: |nx|^0.58 + |ny|^0.58 <= 1
      const starVal = Math.pow(Math.abs(nx), 0.58) + Math.pow(Math.abs(ny), 0.58);
      const starEdge = (1 - starVal) * (sparkRadius * 0.38);
      const starAlpha = clamp(starEdge + 0.5, 0, 1);

      if (starAlpha > 0) {
        // Multi-stop Google AI gradient across the star (blue -> violet -> cyan -> emerald)
        const t = clamp((nx + ny + 1.4) / 2.8, 0, 1);
        let sr, sg, sb;
        if (t < 0.35) {
          const k = t / 0.35;
          sr = mix(66, 139, k);
          sg = mix(133, 92, k);
          sb = mix(244, 246, k);
        } else if (t < 0.7) {
          const k = (t - 0.35) / 0.35;
          sr = mix(139, 56, k);
          sg = mix(92, 189, k);
          sb = mix(246, 248, k);
        } else {
          const k = (t - 0.7) / 0.3;
          sr = mix(56, 52, k);
          sg = mix(189, 211, k);
          sb = mix(248, 153, k);
        }
        // Bright white highlight core
        const core = Math.exp(-radial * radial * 10) * 0.55;
        sr = mix(sr, 255, core);
        sg = mix(sg, 255, core);
        sb = mix(sb, 255, core);

        r = mix(r, sr, starAlpha);
        g = mix(g, sg, starAlpha);
        b = mix(b, sb, starAlpha);
      }

      // Small Ultra gold accent spark in top-right quadrant
      const sx = (dx - size * 0.22) / (size * 0.085);
      const sy = (dy + size * 0.22) / (size * 0.085);
      const miniVal = Math.pow(Math.abs(sx), 0.62) + Math.pow(Math.abs(sy), 0.62);
      const miniAlpha = clamp((1 - miniVal) * (size * 0.05) + 0.5, 0, 1);
      if (miniAlpha > 0) {
        r = mix(r, 251, miniAlpha);
        g = mix(g, 191, miniAlpha);
        b = mix(b, 36, miniAlpha);
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = clamp(Math.round(r));
      rgba[idx + 1] = clamp(Math.round(g));
      rgba[idx + 2] = clamp(Math.round(b));
      rgba[idx + 3] = clamp(Math.round(bgAlpha * 255));
    }
  }

  return encodePng(size, size, rgba);
}

fs.writeFileSync(path.join(assetsDir, 'icon.png'), renderIcon(256));
fs.writeFileSync(path.join(assetsDir, 'tray-icon.png'), renderIcon(32));
console.log('Generated assets/icon.png (256x256) and assets/tray-icon.png (32x32)');
