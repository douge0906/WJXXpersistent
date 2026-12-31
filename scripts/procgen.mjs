import zlib from "node:zlib";
const TAU = Math.PI * 2;
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function mix(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
function mul(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}
function hash2(ix, iy, seed = 0) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 144665) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function wrapi(i, p) {
  i %= p;
  return i < 0 ? i + p : i;
}
function vnoise(x, y, px, py, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = wrapi(x0, px);
  const ix1 = wrapi(x0 + 1, px);
  const iy0 = wrapi(y0, py);
  const iy1 = wrapi(y0 + 1, py);
  const a = hash2(ix0, iy0, seed);
  const b = hash2(ix1, iy0, seed);
  const c = hash2(ix0, iy1, seed);
  const d = hash2(ix1, iy1, seed);
  const top = a + (b - a) * sx;
  const bot = c + (d - c) * sx;
  return top + (bot - top) * sy;
}
function fbm(u, v, fx, fy, oct = 4, seed = 0, gain = 0.5) {
  let amp = 0.5;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    const s = 1 << i;
    const px = fx * s;
    const py = fy * s;
    sum += vnoise(u * px, v * py, px, py, seed + i * 131) * amp;
    norm += amp;
    amp *= gain;
  }
  return sum / norm;
}
class Raster {
  w;
  h;
  data;
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  /** 普通 alpha 混合（非预乘） */
  blend(x, y, r, g, b, a) {
    if (a <= 0) return;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    const da = d[i + 3] / 255;
    const oa = a + da * (1 - a);
    if (oa <= 0) return;
    d[i] = (r * a + d[i] * da * (1 - a)) / oa;
    d[i + 1] = (g * a + d[i + 1] * da * (1 - a)) / oa;
    d[i + 2] = (b * a + d[i + 2] * da * (1 - a)) / oa;
    d[i + 3] = oa * 255;
  }
  /** 加色混合（发光） */
  add(x, y, r, g, b, a) {
    if (a <= 0) return;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    d[i] = d[i] + r * a;
    d[i + 1] = d[i + 1] + g * a;
    d[i + 2] = d[i + 2] + b * a;
    d[i + 3] = Math.min(255, d[i + 3] + 255 * a);
  }
  fill(r, g, b, a = 1) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.blend(x, y, r, g, b, a);
  }
  /** 竖向渐变：stops = [[t, rgb], ...] */
  vgradient(stops) {
    for (let y = 0; y < this.h; y++) {
      const t = y / (this.h - 1);
      let i = 0;
      while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
      const a = stops[i];
      const b = stops[Math.min(stops.length - 1, i + 1)];
      const k = clamp01((t - a[0]) / Math.max(1e-6, b[0] - a[0]));
      const c = mix(a[1], b[1], k);
      for (let x = 0; x < this.w; x++) {
        const o = (y * this.w + x) * 4;
        this.data[o] = c[0];
        this.data[o + 1] = c[1];
        this.data[o + 2] = c[2];
        this.data[o + 3] = 255;
      }
    }
  }
  /** 实心圆/柔边圆盘 */
  disc(cx, cy, r, color, alpha = 1, feather = 1) {
    const x0 = Math.max(0, Math.floor(cx - r - feather));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + feather));
    const y0 = Math.max(0, Math.floor(cy - r - feather));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + feather));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const cov = feather <= 0 ? d <= r ? 1 : 0 : 1 - smoothstep(r - feather, r, d);
        if (cov > 0) this.blend(x, y, color[0], color[1], color[2], cov * alpha);
      }
    }
  }
  /** 椭圆（可旋转），rot 为弧度 */
  ellipse(cx, cy, rx, ry, rot, color, alpha = 1, feather = 1) {
    const rm = Math.max(rx, ry) + feather;
    const x0 = Math.max(0, Math.floor(cx - rm));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rm));
    const y0 = Math.max(0, Math.floor(cy - rm));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + rm));
    const cs = Math.cos(-rot);
    const sn = Math.sin(-rot);
    const rmin = Math.min(rx, ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const px = (dx * cs - dy * sn) / rx;
        const py = (dx * sn + dy * cs) / ry;
        const d = Math.hypot(px, py);
        const cov = feather <= 0 ? d <= 1 ? 1 : 0 : 1 - smoothstep(1 - feather / rmin, 1, d);
        if (cov > 0) this.blend(x, y, color[0], color[1], color[2], cov * alpha);
      }
    }
  }
  /** 圆环 */
  ring(cx, cy, r, width, color, alpha = 1) {
    const x0 = Math.max(0, Math.floor(cx - r - width));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + width));
    const y0 = Math.max(0, Math.floor(cy - r - width));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + width));
    const hw = width / 2;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r);
        const cov = clamp01(hw + 0.5 - d);
        if (cov > 0) this.blend(x, y, color[0], color[1], color[2], cov * alpha);
      }
    }
  }
  /** 线段（圆头） */
  line(x0, y0, x1, y1, width, color, alpha = 1) {
    const hw = width / 2;
    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - hw - 1));
    const bx1 = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + hw + 1));
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - hw - 1));
    const by1 = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + hw + 1));
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy || 1;
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        const t = clamp01((px * dx + py * dy) / len2);
        const d = Math.hypot(px - dx * t, py - dy * t);
        const cov = clamp01(hw + 0.5 - d);
        if (cov > 0) this.blend(x, y, color[0], color[1], color[2], cov * alpha);
      }
    }
  }
  /** 折线 */
  polyline(points, width, color, alpha = 1) {
    for (let i = 0; i < points.length - 1; i++) {
      this.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], width, color, alpha);
    }
  }
  /** 多边形填充（2x 子采样扫描线抗锯齿） */
  poly(points, color, alpha = 1) {
    const n = points.length;
    if (n < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const p of points) {
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    const bx0 = Math.max(0, Math.floor(minX));
    const bx1 = Math.min(this.w - 1, Math.ceil(maxX));
    if (bx1 < bx0 || y1 < y0) return;
    const cov = new Float32Array(bx1 - bx0 + 1);
    for (let y = y0; y <= y1; y++) {
      cov.fill(0);
      for (const sub of [0.25, 0.75]) {
        const sy = y + sub;
        const xs = [];
        for (let i = 0; i < n; i++) {
          const a = points[i];
          const b = points[(i + 1) % n];
          if (a[1] <= sy && b[1] > sy || b[1] <= sy && a[1] > sy) {
            const t = (sy - a[1]) / (b[1] - a[1]);
            xs.push(a[0] + (b[0] - a[0]) * t);
          }
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xa = xs[k];
          const xb = xs[k + 1];
          const ia = Math.max(bx0, Math.floor(xa));
          const ib = Math.min(bx1, Math.ceil(xb) - 1);
          for (let x = ia; x <= ib; x++) {
            const ov = Math.min(x + 1, xb) - Math.max(x, xa);
            if (ov > 0) cov[x - bx0] += ov * 0.5;
          }
        }
      }
      for (let x = bx0; x <= bx1; x++) {
        const c = cov[x - bx0];
        if (c > 1e-3) this.blend(x, y, color[0], color[1], color[2], Math.min(1, c) * alpha);
      }
    }
  }
  /** 径向发光（高斯衰减叠加）：透明底与不透明底都能呈现柔和光晕 */
  glow(cx, cy, r, color, intensity, power = 2) {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
        if (d >= 1) continue;
        const a = Math.pow(1 - d, power) * intensity;
        if (a > 0.002) this.blend(x, y, color[0], color[1], color[2], Math.min(1, a));
      }
    }
  }
  /** 旋转矩形 */
  rotRect(cx, cy, w, h, rot, color, alpha = 1) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const pts = [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2]
    ].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
    this.poly(pts, color, alpha);
  }
  /** 对每个像素做函数式着色（底层纹理用） */
  each(fn) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        const c = fn(x, y, x / this.w, y / this.h, i);
        if (!c) continue;
        const d = this.data;
        const a = clamp01(c[3]);
        if (a >= 0.999) {
          d[i] = c[0];
          d[i + 1] = c[1];
          d[i + 2] = c[2];
          d[i + 3] = 255;
        } else if (a > 0) {
          d[i] = c[0];
          d[i + 1] = c[1];
          d[i + 2] = c[2];
          d[i + 3] = a * 255;
        }
      }
    }
  }
}
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 4294967295;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function encodePng(r) {
  const { w, h, data } = r;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * stride + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const chunk = (type, payload) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(payload.length, 0);
    const td = Buffer.concat([Buffer.from(type, "ascii"), payload]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td), 0);
    return Buffer.concat([len, td, crc]);
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0))
  ]);
}
const SKY_PALETTES = {
  sky_dawn: [
    [0, "#16224a"],
    [0.3, "#4f4b86"],
    [0.55, "#b9788a"],
    [0.76, "#f0a06f"],
    [0.9, "#ffd28f"],
    [1, "#ffe9b8"]
  ],
  sky_noon: [
    [0, "#1a5aa6"],
    [0.4, "#4f9bd8"],
    [0.72, "#93cdee"],
    [0.9, "#cfeaf8"],
    [1, "#eef8fc"]
  ],
  sky_dusk: [
    [0, "#1d1440"],
    [0.3, "#5c2a68"],
    [0.55, "#b0456b"],
    [0.76, "#f07a52"],
    [0.9, "#ffb95e"],
    [1, "#ffe19a"]
  ],
  sky_night: [
    [0, "#03061a"],
    [0.45, "#0a1738"],
    [0.8, "#17285a"],
    [1, "#2e4478"]
  ]
};
function cloudPass(R, o) {
  const { w, h, data } = R;
  const oct = o.oct ?? 5;
  const top = o.top ?? 0;
  const bottom = o.bottom ?? 1;
  const bias = o.bias ?? 0;
  const rim = o.rim ?? 0;
  const seed = o.seed;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    if (v < top || v > bottom) continue;
    // 上下边界平滑淡出，避免硬切出横线
    const edge = smoothstep(top, top + 0.08, v) * (1 - smoothstep(bottom - 0.08, bottom, v));
    if (edge <= 0.001) continue;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      // 域扭曲：用低频噪声推移采样坐标，打散噪声网格的方块感
      const wx = fbm(u, v, 2, 2, 3, seed + 501) - 0.5;
      const wy = fbm(u, v, 2, 2, 3, seed + 503) - 0.5;
      const uu = u + wx * 0.24;
      const vv = v + wy * 0.16;
      const n = fbm(uu, vv, o.fx, o.fy, oct, seed);
      const t = o.threshold + bias * (1 - v);
      const c = smoothstep(t, t + o.soft, n) * edge;
      if (c <= 0.002) continue;
      let k = clamp01((n - t) / o.soft);
      if (rim > 0) {
        const nu = fbm(uu + 4e-3, vv, o.fx, o.fy, oct, seed);
        const nv = fbm(uu, vv + 4e-3, o.fx, o.fy, oct, seed);
        const g = clamp01((n - nu) * 14 + (n - nv) * 10);
        k = clamp01(k * (1 - rim) + k * (1 - g) * rim * 2);
      }
      const col = mix(o.shadow, o.light, Math.pow(k, 1.4));
      const a = c * o.opacity;
      const i = (y * w + x) * 4;
      data[i] = data[i] + (col[0] - data[i]) * a;
      data[i + 1] = data[i + 1] + (col[1] - data[i + 1]) * a;
      data[i + 2] = data[i + 2] + (col[2] - data[i + 2]) * a;
    }
  }
}
function mountainLayer(R, opts) {
  const { w, h } = R;
  const peaks = opts.peaks ?? 3;
  const rough = opts.rough ?? 0.5;
  const ph = [hash2(1, 7, opts.seed) * TAU, hash2(2, 9, opts.seed) * TAU, hash2(3, 11, opts.seed) * TAU, hash2(4, 13, opts.seed) * TAU];
  for (let x = 0; x < w; x++) {
    const u = x / w;
    const n = fbm(u, 0.37, 8, 1, 4, opts.seed + 5);
    const ridge = 0.5 + 0.34 * (1 - Math.abs(Math.sin(peaks * u * Math.PI + ph[0]))) + 0.18 * (1 - Math.abs(Math.sin(peaks * 2.3 * u * Math.PI + ph[1]))) + 0.12 * (1 - Math.abs(Math.sin(peaks * 5.1 * u * Math.PI + ph[2]))) + rough * (n - 0.5);
    const top = (opts.baseY - opts.amp * clamp01(ridge)) * h;
    const rimPx = Math.max(1.5, h * 6e-3);
    for (let y = Math.max(0, Math.floor(top)); y < h; y++) {
      const dy = y - top;
      const i = (y * w + x) * 4;
      const d = R.data;
      let c = opts.color;
      if (opts.rim && dy < rimPx) c = mix(opts.rim, opts.color, dy / rimPx);
      c = mul(c, 0.96 + 0.08 * hash2(x, y, 71));
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
}
function crane(R, x, y, s, color, alpha = 0.85) {
  R.line(x - s, y, x - s * 0.2, y - s * 0.32, Math.max(1, s * 0.16), color, alpha);
  R.line(x - s * 0.2, y - s * 0.32, x, y, Math.max(1, s * 0.16), color, alpha);
  R.line(x, y, x + s * 0.25, y - s * 0.3, Math.max(1, s * 0.16), color, alpha);
  R.line(x + s * 0.25, y - s * 0.3, x + s, y - s * 0.12, Math.max(1, s * 0.16), color, alpha);
}
function paintSky(R, key) {
  const w = R.w;
  const h = R.h;
  const pal = SKY_PALETTES[key].map(([t, c]) => [t, hex(c)]);
  R.vgradient(pal);
  if (key === "sky_night") {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const center = 0.16 + u * 0.42;
        const d = (v - center) / 0.11;
        const band = Math.exp(-d * d);
        const n = fbm(u, v, 4, 4, 5, 21);
        const dust = smoothstep(0.42, 0.72, n);
        const a = band * (0.25 + 0.55 * dust) * 0.55;
        if (a > 0.01) {
          const i = (y * w + x) * 4;
          R.data[i] += 110 * a;
          R.data[i + 1] += 125 * a;
          R.data[i + 2] += 190 * a;
        }
      }
    }
    for (let k = 0; k < 2600; k++) {
      const x = hash2(k, 1, 301) * w;
      const y = Math.pow(hash2(k, 2, 301), 1.35) * h * 0.86;
      const b = hash2(k, 3, 301);
      const size = b > 0.985 ? 2.4 : b > 0.93 ? 1.6 : 1;
      const col = b > 0.8 ? [200, 220, 255] : b > 0.5 ? [255, 240, 220] : [235, 240, 255];
      const a = 0.35 + b * 0.6;
      R.disc(x, y, size, col, a, 0.6);
      if (b > 0.985) R.glow(x, y, 9, col, 0.55, 2);
    }
    const mx = w * 0.73;
    const my = h * 0.21;
    const mr = w * 0.058;
    R.glow(mx, my, mr * 4.2, [150, 175, 255], 0.55, 2.4);
    R.disc(mx, my, mr, [246, 247, 255], 1, 1.5);
    R.disc(mx - mr * 0.3, my - mr * 0.25, mr * 0.21, [214, 220, 240], 0.55, 1);
    R.disc(mx + mr * 0.28, my + mr * 0.18, mr * 0.16, [214, 220, 240], 0.5, 1);
    R.disc(mx + mr * 0.1, my - mr * 0.45, mr * 0.1, [214, 220, 240], 0.4, 1);
  }
  if (key === "sky_noon") {
    const sx = w * 0.78;
    const sy = h * 0.16;
    R.glow(sx, sy, w * 0.42, [255, 248, 215], 0.85, 2.2);
    R.disc(sx, sy, w * 0.042, [255, 255, 244], 1, 3);
    cloudPass(R, {
      seed: 201,
      fx: 5,
      fy: 8,
      threshold: 0.47,
      soft: 0.2,
      opacity: 0.55,
      shadow: [176, 204, 228],
      light: [255, 255, 255],
      top: 0,
      bottom: 0.55,
      bias: 0.06
    });
    cloudPass(R, {
      seed: 207,
      fx: 6,
      fy: 10,
      threshold: 0.5,
      soft: 0.14,
      opacity: 0.92,
      shadow: [168, 196, 224],
      light: [255, 255, 255],
      top: 0.12,
      bottom: 0.66,
      bias: 0.02,
      rim: 0.55
    });
    cloudPass(R, {
      seed: 213,
      fx: 6,
      fy: 12,
      threshold: 0.56,
      soft: 0.12,
      opacity: 0.6,
      shadow: [190, 212, 232],
      light: [255, 255, 255],
      top: 0.3,
      bottom: 0.74
    });
    const bcol = [244, 248, 252];
    crane(R, w * 0.26, h * 0.3, 16, bcol, 0.85);
    crane(R, w * 0.33, h * 0.36, 11, bcol, 0.75);
    crane(R, w * 0.2, h * 0.4, 9, bcol, 0.65);
    crane(R, w * 0.4, h * 0.25, 8, bcol, 0.6);
  }
  if (key === "sky_dawn") {
    const sx = w * 0.66;
    const sy = h * 0.79;
    R.glow(sx, sy, w * 0.52, [255, 190, 120], 0.95, 2.3);
    R.glow(sx, sy, w * 0.2, [255, 226, 170], 0.8, 2);
    R.disc(sx, sy, w * 0.03, [255, 240, 200], 1, 4);
    cloudPass(R, {
      seed: 101,
      fx: 8,
      fy: 12,
      threshold: 0.47,
      soft: 0.2,
      opacity: 0.6,
      shadow: [96, 74, 118],
      light: [255, 176, 150],
      top: 0.04,
      bottom: 0.66,
      bias: 0.04
    });
    cloudPass(R, {
      seed: 107,
      fx: 7,
      fy: 11,
      threshold: 0.5,
      soft: 0.16,
      opacity: 0.88,
      shadow: [84, 62, 104],
      light: [255, 196, 132],
      top: 0.08,
      bottom: 0.72,
      bias: 0.05,
      rim: 0.7
    });
    cloudPass(R, {
      seed: 113,
      fx: 7,
      fy: 12,
      threshold: 0.55,
      soft: 0.14,
      opacity: 0.65,
      shadow: [168, 104, 120],
      light: [255, 220, 160],
      top: 0.3,
      bottom: 0.78
    });
  }
  if (key === "sky_dusk") {
    const sx = w * 0.36;
    const sy = h * 0.8;
    R.glow(sx, sy, w * 0.55, [255, 140, 78], 1, 2.3);
    R.glow(sx, sy, w * 0.22, [255, 190, 110], 0.8, 2);
    R.disc(sx, sy, w * 0.036, [255, 218, 150], 1, 4);
    cloudPass(R, {
      seed: 301,
      fx: 8,
      fy: 12,
      threshold: 0.46,
      soft: 0.2,
      opacity: 0.7,
      shadow: [70, 34, 82],
      light: [240, 112, 110],
      top: 0,
      bottom: 0.64,
      bias: 0.04
    });
    cloudPass(R, {
      seed: 307,
      fx: 7,
      fy: 11,
      threshold: 0.5,
      soft: 0.15,
      opacity: 0.9,
      shadow: [66, 28, 74],
      light: [255, 146, 92],
      top: 0.1,
      bottom: 0.72,
      bias: 0.05,
      rim: 0.75
    });
    cloudPass(R, {
      seed: 313,
      fx: 7,
      fy: 13,
      threshold: 0.55,
      soft: 0.14,
      opacity: 0.6,
      shadow: [140, 58, 88],
      light: [255, 196, 120],
      top: 0.34,
      bottom: 0.78
    });
  }
  if (key === "sky_night") {
    cloudPass(R, {
      seed: 401,
      fx: 8,
      fy: 12,
      threshold: 0.5,
      soft: 0.2,
      opacity: 0.5,
      shadow: [18, 28, 62],
      light: [72, 92, 150],
      top: 0.3,
      bottom: 0.8,
      bias: 0.03
    });
    cloudPass(R, {
      seed: 407,
      fx: 8,
      fy: 12,
      threshold: 0.53,
      soft: 0.16,
      opacity: 0.55,
      shadow: [14, 22, 52],
      light: [92, 110, 168],
      top: 0.42,
      bottom: 0.8,
      rim: 0.5
    });
  }
  const mtn = {
    sky_dawn: [
      { baseY: 0.84, amp: 0.12, color: "#463a68", rim: "#d18a86", seed: 11, peaks: 3, rough: 0.3 },
      { baseY: 0.92, amp: 0.11, color: "#2a2148", rim: "#8a5e78", seed: 12, peaks: 5, rough: 0.4 },
      { baseY: 1, amp: 0.12, color: "#16142c", seed: 13, peaks: 4, rough: 0.5 }
    ],
    sky_noon: [
      { baseY: 0.86, amp: 0.13, color: "#7aa8c8", rim: "#cfe6f4", seed: 21, peaks: 3, rough: 0.3 },
      { baseY: 0.93, amp: 0.12, color: "#5484aa", rim: "#a9cfe6", seed: 22, peaks: 5, rough: 0.4 },
      { baseY: 1, amp: 0.13, color: "#38658a", seed: 23, peaks: 4, rough: 0.5 }
    ],
    sky_dusk: [
      { baseY: 0.84, amp: 0.12, color: "#42264e", rim: "#e88a62", seed: 31, peaks: 3, rough: 0.3 },
      { baseY: 0.92, amp: 0.12, color: "#2a163c", rim: "#9a4a5c", seed: 32, peaks: 5, rough: 0.4 },
      { baseY: 1, amp: 0.12, color: "#140a20", seed: 33, peaks: 4, rough: 0.5 }
    ],
    sky_night: [
      { baseY: 0.86, amp: 0.1, color: "#141d3e", rim: "#3a4c86", seed: 41, peaks: 3, rough: 0.3 },
      { baseY: 0.93, amp: 0.11, color: "#0b1128", rim: "#253360", seed: 42, peaks: 5, rough: 0.4 },
      { baseY: 1, amp: 0.12, color: "#04060f", seed: 43, peaks: 4, rough: 0.5 }
    ]
  };
  for (const m of mtn[key]) {
    mountainLayer(R, {
      baseY: m.baseY,
      amp: m.amp,
      color: hex(m.color),
      rim: m.rim ? hex(m.rim) : void 0,
      seed: m.seed,
      peaks: m.peaks,
      rough: m.rough
    });
  }
}
function spots(R, count, seed, fn) {
  for (let k = 0; k < count; k++) {
    const x = hash2(k, 11, seed) * R.w;
    const y = hash2(k, 23, seed) * R.h;
    fn(x, y, k);
  }
}
function wrap(fn, w, h) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(dx, dy);
}
function paintGroundPlains(R) {
  const base = hex("#6f9a4e");
  const alt = hex("#8fbf62");
  const dark = hex("#4f7a3c");
  R.each((x, y, u, v) => {
    const n = fbm(u, v, 4, 4, 5, 11);
    const n2 = fbm(u, v, 12, 12, 4, 23);
    let c = mix(base, alt, smoothstep(0.38, 0.7, n));
    c = mix(c, dark, smoothstep(0.55, 0.82, n2) * 0.45);
    const b = 0.9 + fbm(u, v, 3, 3, 3, 31) * 0.24;
    return [c[0] * b, c[1] * b, c[2] * b, 1];
  });
  const grassA = hex("#3f6a34");
  const grassB = hex("#a8cf70");
  for (let k = 0; k < 900; k++) {
    const x = hash2(k, 5, 33) * R.w;
    const y = hash2(k, 9, 33) * R.h;
    const len = 3 + hash2(k, 3, 33) * 7;
    const col = k % 3 === 0 ? grassB : grassA;
    const a = 0.35 + hash2(k, 7, 33) * 0.35;
    const lean = (hash2(k, 13, 33) - 0.5) * 4;
    wrap((dx, dy) => {
      R.line(x + dx, y + dy, x + dx + lean, y + dy - len, 1.2, col, a);
    }, R.w, R.h);
  }
  const petals = [hex("#fff6d0"), hex("#ffe08a"), hex("#ffd0dd"), hex("#f2f6ff")];
  for (let k = 0; k < 130; k++) {
    const x = hash2(k, 41, 55) * R.w;
    const y = hash2(k, 43, 55) * R.h;
    const col = petals[k % petals.length];
    const r = 1.2 + hash2(k, 47, 55) * 1.6;
    wrap((dx, dy) => {
      R.disc(x + dx, y + dy, r + 1.2, mul(col, 0.8), 0.4, 1.5);
      R.disc(x + dx, y + dy, r, col, 0.95, 0.8);
    }, R.w, R.h);
  }
}
function paintGroundForest(R) {
  const base = hex("#2f5a30");
  const alt = hex("#4a7a3c");
  const moss = hex("#6a9a3e");
  const soil = hex("#3c3324");
  R.each((x, y, u, v) => {
    const n = fbm(u, v, 4, 4, 5, 61);
    const n2 = fbm(u, v, 10, 10, 4, 67);
    let c = mix(base, alt, smoothstep(0.35, 0.7, n));
    c = mix(c, moss, smoothstep(0.6, 0.85, n2) * 0.5);
    c = mix(c, soil, smoothstep(0.62, 0.88, fbm(u, v, 5, 5, 4, 69)) * 0.35);
    const b = 0.85 + fbm(u, v, 3, 3, 3, 71) * 0.3;
    return [c[0] * b, c[1] * b, c[2] * b, 1];
  });
  for (let k = 0; k < 26; k++) {
    let x = hash2(k, 3, 73) * R.w;
    let y = hash2(k, 5, 73) * R.h;
    const angle = hash2(k, 7, 73) * TAU;
    const steps = 8 + Math.floor(hash2(k, 9, 73) * 10);
    const pts = [[x, y]];
    let a = angle;
    for (let s = 0; s < steps; s++) {
      a += (hash2(k, s, 77) - 0.5) * 0.9;
      x += Math.cos(a) * 9;
      y += Math.sin(a) * 9;
      pts.push([x, y]);
    }
    for (const dx of [-R.w, 0, R.w]) {
      for (const dy of [-R.h, 0, R.h]) {
        R.polyline(pts.map(([px, py]) => [px + dx, py + dy]), 2.6, hex("#241c14"), 0.5);
        R.polyline(pts.map(([px, py]) => [px + dx + 1.2, py + dy - 1.2]), 0.9, hex("#5b4a32"), 0.35);
      }
    }
  }
  for (let k = 0; k < 220; k++) {
    const x = hash2(k, 17, 81) * R.w;
    const y = hash2(k, 19, 81) * R.h;
    const col = [hex("#a8843c"), hex("#7a5a2c"), hex("#b86a3a"), hex("#5f7a3a")][k % 4];
    const r = 2 + hash2(k, 23, 81) * 2.4;
    wrap((dx, dy) => {
      R.ellipse(x + dx, y + dy, r, r * 0.55, hash2(k, 29, 81) * TAU, col, 0.75, 0.8);
    }, R.w, R.h);
  }
  for (let k = 0; k < 14; k++) {
    const x = hash2(k, 31, 83) * R.w;
    const y = hash2(k, 37, 83) * R.h;
    const r = 20 + hash2(k, 41, 83) * 30;
    wrap((dx, dy) => {
      R.glow(x + dx, y + dy, r, [190, 220, 120], 0.16, 1.6);
    }, R.w, R.h);
  }
}
function paintGroundMountain(R) {
  const base = hex("#7a7468");
  const alt = hex("#9a9386");
  const dark = hex("#56514a");
  R.each((x, y, u, v) => {
    const n = fbm(u, v, 4, 3, 5, 91);
    const strata = fbm(u * 1, v * 1, 2, 9, 4, 97);
    let c = mix(base, alt, smoothstep(0.35, 0.72, n));
    c = mix(c, dark, smoothstep(0.5, 0.8, strata) * 0.45);
    const facet = hash2(Math.floor(u * 26 + Math.floor(v * 18) * 0.5), Math.floor(v * 18), 99);
    c = mul(c, 0.88 + facet * 0.22);
    return [c[0], c[1], c[2], 1];
  });
  for (let k = 0; k < 16; k++) {
    let x = hash2(k, 3, 101) * R.w;
    let y = hash2(k, 5, 101) * R.h;
    let a = hash2(k, 7, 101) * TAU;
    const pts = [[x, y]];
    for (let s = 0; s < 9; s++) {
      a += (hash2(k, s, 103) - 0.5) * 1.2;
      x += Math.cos(a) * 12;
      y += Math.sin(a) * 12;
      pts.push([x, y]);
    }
    for (const dx of [-R.w, 0, R.w]) {
      for (const dy of [-R.h, 0, R.h]) {
        R.polyline(pts.map(([px, py]) => [px + dx, py + dy]), 2.2, hex("#2c2824"), 0.6);
        R.polyline(pts.map(([px, py]) => [px + dx + 1.5, py + dy + 1.5]), 0.8, hex("#b9b2a4"), 0.3);
      }
    }
  }
  for (let k = 0; k < 12; k++) {
    const x = hash2(k, 53, 107) * R.w;
    const y = hash2(k, 59, 107) * R.h;
    const col = k % 2 === 0 ? [120, 230, 220] : [240, 210, 120];
    const a0 = hash2(k, 61, 107) * TAU;
    const pts = [[x, y]];
    let a = a0;
    let px = x;
    let py = y;
    for (let s = 0; s < 5; s++) {
      a += (hash2(k, s, 109) - 0.5) * 0.8;
      px += Math.cos(a) * 8;
      py += Math.sin(a) * 8;
      pts.push([px, py]);
    }
    for (const dx of [-R.w, 0, R.w]) {
      for (const dy of [-R.h, 0, R.h]) {
        const q = pts.map(([qx, qy]) => [qx + dx, qy + dy]);
        R.polyline(q, 5, col, 0.1);
        R.polyline(q, 1.6, col, 0.75);
        R.disc(q[0][0], q[0][1], 4, col, 0.45, 3);
      }
    }
  }
}
function paintGroundSnow(R) {
  const base = hex("#dfe8f0");
  const alt = hex("#f4f8fc");
  const shade = hex("#a9c0d8");
  R.each((x, y, u, v) => {
    const n = fbm(u, v, 4, 4, 5, 121);
    const n2 = fbm(u, v, 10, 10, 4, 127);
    let c = mix(base, alt, smoothstep(0.35, 0.72, n));
    c = mix(c, shade, smoothstep(0.55, 0.85, n2) * 0.55);
    const ridge = fbm(u + 4e-3, v, 5, 5, 4, 121) - n;
    c = mul(c, 1 + clamp01(ridge * 4) * 0.1);
    return [c[0], c[1], c[2], 1];
  });
  for (let k = 0; k < 260; k++) {
    const x = hash2(k, 13, 131) * R.w;
    const y = hash2(k, 17, 131) * R.h;
    const r = 1 + hash2(k, 19, 131) * 1.6;
    const col = k % 3 === 0 ? [255, 255, 255] : [170, 225, 250];
    wrap((dx, dy) => {
      R.glow(x + dx, y + dy, r * 4.5, col, 0.35, 2);
      R.disc(x + dx, y + dy, r, col, 0.9, 0.8);
    }, R.w, R.h);
  }
  for (let k = 0; k < 10; k++) {
    const x = hash2(k, 23, 137) * R.w;
    const y = hash2(k, 29, 137) * R.h;
    const pts = [[x, y]];
    let a = hash2(k, 31, 137) * TAU;
    let px = x;
    let py = y;
    for (let s = 0; s < 5; s++) {
      a += (hash2(k, s, 139) - 0.5) * 1.4;
      px += Math.cos(a) * 14;
      py += Math.sin(a) * 14;
      pts.push([px, py]);
    }
    for (const dx of [-R.w, 0, R.w]) {
      for (const dy of [-R.h, 0, R.h]) {
        R.polyline(pts.map(([qx, qy]) => [qx + dx, qy + dy]), 1.6, [140, 190, 230], 0.35);
      }
    }
  }
}
function paintGroundDesert(R) {
  const base = hex("#c9a86a");
  const alt = hex("#e0c288");
  const shade = hex("#a8874e");
  R.each((x, y, u, v) => {
    const warp = fbm(u, v, 4, 4, 4, 151) - 0.5;
    const ripple = 0.5 + 0.5 * Math.sin((u * 6 + v * 9 + warp * 3.2) * TAU);
    const n = fbm(u, v, 5, 5, 5, 153);
    let c = mix(base, alt, smoothstep(0.3, 0.75, n));
    c = mix(c, shade, smoothstep(0.62, 0.95, ripple) * 0.35);
    const streak = fbm(u, v, 14, 3, 4, 157);
    c = mix(c, shade, smoothstep(0.6, 0.86, streak) * 0.35);
    return [c[0], c[1], c[2], 1];
  });
  for (let k = 0; k < 90; k++) {
    const x = hash2(k, 3, 161) * R.w;
    const y = hash2(k, 5, 161) * R.h;
    wrap((dx, dy) => {
      R.disc(x + dx, y + dy, 1.4 + hash2(k, 7, 161) * 1.2, [230, 214, 170], 0.7, 1);
    }, R.w, R.h);
  }
}
function paintGroundSwamp(R) {
  const base = hex("#4f6448");
  const alt = hex("#657c56");
  const mud = hex("#3a4034");
  const water = hex("#2f4f52");
  R.each((x, y, u, v) => {
    const n = fbm(u, v, 4, 4, 5, 171);
    const n2 = fbm(u, v, 9, 9, 4, 173);
    let c = mix(base, alt, smoothstep(0.35, 0.7, n));
    c = mix(c, mud, smoothstep(0.55, 0.82, n2) * 0.55);
    return [c[0], c[1], c[2], 1];
  });
  for (let k = 0; k < 12; k++) {
    const x = hash2(k, 3, 181) * R.w;
    const y = hash2(k, 5, 181) * R.h;
    const rx = 18 + hash2(k, 7, 181) * 34;
    const ry = rx * (0.4 + hash2(k, 9, 181) * 0.3);
    wrap((dx, dy) => {
      R.ellipse(x + dx, y + dy, rx, ry, hash2(k, 11, 181) * TAU, water, 0.8, 4);
      R.ellipse(x + dx - rx * 0.2, y + dy - ry * 0.25, rx * 0.5, ry * 0.3, 0, [110, 150, 140], 0.32, 6);
    }, R.w, R.h);
  }
  for (let k = 0; k < 190; k++) {
    const x = hash2(k, 21, 191) * R.w;
    const y = hash2(k, 23, 191) * R.h;
    const r = 2 + hash2(k, 27, 191) * 3;
    const col = k % 4 === 0 ? hex("#8fbf5a") : hex("#5f8f4a");
    wrap((dx, dy) => {
      R.disc(x + dx, y + dy, r, col, 0.8, 1);
    }, R.w, R.h);
  }
  for (let y = 0; y < R.h; y++) {
    for (let x = 0; x < R.w; x++) {
      const n = fbm(x / R.w, y / R.h, 3, 3, 4, 197);
      const a = smoothstep(0.52, 0.8, n) * 0.22;
      if (a > 0.01) R.blend(x, y, 200, 220, 205, a);
    }
  }
}
function paintWaterNormal(R) {
  const { w, h } = R;
  const waves = [
    { kx: 2, ky: 3, a: 0.5, ph: 0.3 },
    { kx: -3, ky: 2, a: 0.42, ph: 1.7 },
    { kx: 5, ky: 4, a: 0.26, ph: 0.9 },
    { kx: 4, ky: -6, a: 0.22, ph: 2.4 },
    { kx: 8, ky: 3, a: 0.16, ph: 1.2 },
    { kx: -7, ky: 9, a: 0.13, ph: 0.2 },
    { kx: 12, ky: -8, a: 0.1, ph: 2.9 }
  ];
  const height = (u, v) => {
    let s = 0;
    for (const wv of waves) s += wv.a * Math.sin(TAU * (wv.kx * u + wv.ky * v) + wv.ph);
    s += (fbm(u, v, 5, 5, 4, 501) - 0.5) * 1.1;
    return s;
  };
  const eps = 1 / Math.max(w, h);
  const strength = 26e-4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const hx = (height(u + eps, v) - height(u - eps, v)) / (2 * eps);
      const hy = (height(u, v + eps) - height(u, v - eps)) / (2 * eps);
      const sx = -hx * strength;
      const sy = -hy * strength;
      const inv = 1 / Math.sqrt(sx * sx + sy * sy + 1);
      const nx = sx * inv;
      const ny = sy * inv;
      const nz = inv;
      const i = (y * w + x) * 4;
      R.data[i] = (nx * 0.5 + 0.5) * 255;
      R.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      R.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      R.data[i + 3] = 255;
    }
  }
}
const PAINTERS = {
  sky_dawn: (R) => paintSky(R, "sky_dawn"),
  sky_noon: (R) => paintSky(R, "sky_noon"),
  sky_dusk: (R) => paintSky(R, "sky_dusk"),
  sky_night: (R) => paintSky(R, "sky_night"),
  ground_plains: (R) => paintGroundPlains(R),
  ground_forest: (R) => paintGroundForest(R),
  ground_mountain: (R) => paintGroundMountain(R),
  ground_snow: (R) => paintGroundSnow(R),
  ground_desert: (R) => paintGroundDesert(R),
  ground_swamp: (R) => paintGroundSwamp(R),
  water_normal: (R) => paintWaterNormal(R)
};
function hasPainter(key) {
  return key in PAINTERS;
}
function paintProcedural(key, w, h) {
  const fn = PAINTERS[key];
  if (!fn) return null;
  const R = new Raster(w, h);
  fn(R, w, h);
  return R;
}
export {
  Raster,
  TAU,
  clamp01,
  encodePng,
  fbm,
  hasPainter,
  hash2,
  hex,
  lerp,
  mix,
  mul,
  paintProcedural,
  smoothstep
};
