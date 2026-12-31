import { Raster, hex, mix, mul, smoothstep, fbm, hash2, TAU } from "./procgen.mjs";
function portraitCommon(R, o) {
  const { w, h } = R;
  R.vgradient([
    [0, hex("#f4efe4")],
    [0.55, hex("#ece6d8")],
    [1, hex("#d9ddd6")]
  ]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / w, y / h, 3, 5, 5, o.seed + 3);
      const band = Math.exp(-Math.pow((y / h - (0.55 + 0.18 * Math.sin(x / w * 3 + o.seed))) / 0.2, 2));
      const a = smoothstep(0.42, 0.72, n) * band * 0.5;
      if (a > 0.01) R.blend(x, y, o.cloud[0], o.cloud[1], o.cloud[2], a);
    }
  }
  const cx = w * 0.5;
  R.glow(cx, h * 0.48, w * 0.56, o.halo, 0.35, 2.2);
  R.ring(cx, h * 0.48, w * 0.36, 3, o.halo, 0.45);
  const cy = h * 0.34;
  const hr = w * 0.176;
  R.ellipse(cx, cy + hr * 1.25, hr * 1.55, hr * 2.15, 0, o.hairDark, 1, 1.5);
  const shoulderY = cy + hr * 2.05;
  R.poly(
    [
      [cx - w * 0.42, h],
      [cx - w * 0.36, shoulderY + hr * 1.1],
      [cx - w * 0.2, shoulderY],
      [cx, shoulderY - hr * 0.18],
      [cx + w * 0.2, shoulderY],
      [cx + w * 0.36, shoulderY + hr * 1.1],
      [cx + w * 0.42, h]
    ],
    o.robe,
    1
  );
  R.poly(
    [
      [cx - w * 0.36, h],
      [cx - w * 0.34, shoulderY + hr * 1.2],
      [cx - w * 0.18, shoulderY + hr * 0.4],
      [cx - w * 0.1, h]
    ],
    mul(o.robe, 0.72),
    0.85
  );
  R.poly(
    [
      [cx + w * 0.34, h],
      [cx + w * 0.33, shoulderY + hr * 1.3],
      [cx + w * 0.2, shoulderY + hr * 0.5],
      [cx + w * 0.16, h]
    ],
    mul(o.robe, 0.78),
    0.7
  );
  for (let k = 0; k < 5; k++) {
    const x0 = cx + (k - 2) * w * 0.11;
    R.line(x0, shoulderY + hr * 0.5, x0 - w * 0.03 + k * 2, h, 2.4, mul(o.robe, 0.55), 0.5);
  }
  R.poly(
    [
      [cx - hr * 0.95, shoulderY + hr * 0.1],
      [cx, shoulderY + hr * 1.7],
      [cx + hr * 0.95, shoulderY + hr * 0.1],
      [cx + hr * 0.3, shoulderY - hr * 0.05],
      [cx - hr * 0.3, shoulderY - hr * 0.05]
    ],
    o.inner,
    1
  );
  R.line(cx - hr * 0.9, shoulderY + hr * 0.12, cx + hr * 0.05, shoulderY + hr * 1.62, 3, o.trim, 0.95);
  R.line(cx + hr * 0.9, shoulderY + hr * 0.12, cx + hr * 0.05, shoulderY + hr * 1.62, 3, o.trim, 0.95);
  R.ellipse(cx, shoulderY + hr * 1.95, hr * 1.55, hr * 0.22, 0, o.trim, 0.9, 1.2);
  R.ellipse(cx, shoulderY + hr * 1.95, hr * 0.32, hr * 0.2, 0, o.gem, 0.95, 1);
  R.ellipse(cx, cy + hr * 0.92, hr * 0.42, hr * 0.55, 0, o.skinShade, 1, 1);
  R.ellipse(cx, cy, hr * 0.86, hr * 1.06, 0, o.skin, 1, 1.4);
  R.ellipse(cx - hr * 0.25, cy - hr * 0.15, hr * 0.55, hr * 0.6, 0, o.skinLight, 0.5, 6);
  R.ellipse(cx - hr * 0.86, cy + hr * 0.1, hr * 0.12, hr * 0.24, 0, o.skinShade, 1, 1);
  R.ellipse(cx + hr * 0.86, cy + hr * 0.1, hr * 0.12, hr * 0.24, 0, o.skinShade, 1, 1);
  R.ellipse(cx - hr * 0.48, cy + hr * 0.3, hr * 0.24, hr * 0.14, 0, o.blush, 0.35, 4);
  R.ellipse(cx + hr * 0.48, cy + hr * 0.3, hr * 0.24, hr * 0.14, 0, o.blush, 0.35, 4);
  const browY = cy - hr * 0.24;
  R.polyline(
    [
      [cx - hr * 0.62, browY + hr * 0.05],
      [cx - hr * 0.38, browY - hr * 0.06],
      [cx - hr * 0.16, browY - hr * 0.02]
    ],
    3.4,
    o.brow,
    0.92
  );
  R.polyline(
    [
      [cx + hr * 0.16, browY - hr * 0.02],
      [cx + hr * 0.38, browY - hr * 0.06],
      [cx + hr * 0.62, browY + hr * 0.05]
    ],
    3.4,
    o.brow,
    0.92
  );
  for (const side of [-1, 1]) {
    const ex = cx + side * hr * 0.4;
    const ey = cy + hr * 0.08;
    R.ellipse(ex, ey, hr * 0.2, hr * 0.115, 0, [250, 248, 240], 1, 1);
    R.disc(ex + side * hr * 0.01, ey, hr * 0.095, o.eye, 1, 1);
    R.disc(ex + side * hr * 0.01, ey, hr * 0.045, [24, 20, 20], 1, 1);
    R.disc(ex + side * hr * 0.04 - hr * 0.02, ey - hr * 0.035, hr * 0.028, [255, 255, 255], 0.95, 0.5);
    R.polyline(
      [
        [ex - side * hr * 0.21, ey - hr * 0.02],
        [ex, ey - hr * 0.125],
        [ex + side * hr * 0.22, ey - hr * 0.03]
      ],
      3,
      o.lash,
      0.95
    );
  }
  R.polyline(
    [
      [cx - hr * 0.05, cy + hr * 0.24],
      [cx - hr * 0.02, cy + hr * 0.36],
      [cx + hr * 0.05, cy + hr * 0.35]
    ],
    2.2,
    o.skinShade,
    0.85
  );
  R.poly(
    [
      [cx - hr * 0.18, cy + hr * 0.58],
      [cx, cy + hr * 0.53],
      [cx + hr * 0.18, cy + hr * 0.58],
      [cx, cy + hr * 0.7]
    ],
    o.lip,
    0.95
  );
  R.line(cx - hr * 0.16, cy + hr * 0.6, cx + hr * 0.16, cy + hr * 0.6, 1.6, mul(o.lip, 0.62), 0.9);
  for (let k = 0; k < 5; k++) {
    const sx = cx - hr * 0.72 + k * hr * 0.36;
    R.ellipse(sx, cy - hr * 0.62 + Math.abs(k - 2) * hr * 0.1, hr * 0.3, hr * 0.62, (k - 2) * 0.18, o.hair, 0.96, 1.6);
    R.line(sx, cy - hr * 0.95, sx + (k - 2) * hr * 0.1, cy - hr * 0.15, 2, o.hairDark, 0.45);
  }
  R.ellipse(cx - hr * 0.86, cy + hr * 0.2, hr * 0.2, hr * 0.85, 0.1, o.hair, 0.98, 1.2);
  R.ellipse(cx + hr * 0.86, cy + hr * 0.2, hr * 0.2, hr * 0.85, -0.1, o.hair, 0.98, 1.2);
  R.ellipse(cx, cy - hr * 1.12, hr * 0.52, hr * 0.42, 0, o.hair, 1, 1.4);
  R.ellipse(cx - hr * 0.12, cy - hr * 1.2, hr * 0.24, hr * 0.2, 0, o.hairLight, 0.4, 3);
  for (let k = 0; k < 4; k++) {
    R.polyline(
      [
        [cx - hr * 0.5 + k * hr * 0.3, cy - hr * 1.2],
        [cx - hr * 0.36 + k * hr * 0.24, cy - hr * 1.5],
        [cx - hr * 0.2 + k * hr * 0.16, cy - hr * 1.28]
      ],
      2.2,
      o.hairLight,
      0.5
    );
  }
  return { cx, cy, hr };
}
function paintPortraitHero(R) {
  const o = {
    seed: 601,
    cloud: [190, 214, 226],
    halo: [150, 205, 225],
    skin: hex("#f0cfb4"),
    skinShade: hex("#d9a98e"),
    skinLight: hex("#fbe4d2"),
    blush: hex("#e8907e"),
    hair: hex("#2a2a3c"),
    hairDark: hex("#15151f"),
    hairLight: hex("#6a7aa0"),
    robe: hex("#3d6f86"),
    inner: hex("#e9e3d2"),
    trim: hex("#c9a45c"),
    gem: hex("#7fd0c4"),
    brow: hex("#2c2c3c"),
    eye: hex("#3f8f9a"),
    lash: hex("#1c1c26"),
    lip: hex("#c46a62")
  };
  const { cx, cy, hr } = portraitCommon(R, o);
  R.rotRect(cx, cy - hr * 1.42, hr * 0.92, hr * 0.26, 0, hex("#e6dcc0"), 1);
  R.rotRect(cx, cy - hr * 1.42, hr * 0.62, hr * 0.16, 0, hex("#c9a45c"), 1);
  R.disc(cx, cy - hr * 1.42, hr * 0.09, hex("#7fd0c4"), 1, 0.5);
  const { w, h } = R;
  R.polyline(
    [
      [cx + hr * 0.5, cy - hr * 1.45],
      [cx + hr * 1.2, cy - hr * 1.15],
      [cx + hr * 1.55, cy - hr * 0.55],
      [cx + hr * 1.4, cy + hr * 0.2]
    ],
    4.5,
    hex("#9fd8d0"),
    0.85
  );
  R.ellipse(cx - hr * 1.15, cy + hr * 1.35, hr * 0.3, hr * 0.9, 0.25, o.hair, 0.95, 1.5);
  R.ellipse(cx + hr * 1.15, cy + hr * 1.35, hr * 0.3, hr * 0.9, -0.25, o.hair, 0.95, 1.5);
  R.ring(cx - hr * 1.55, cy + hr * 2.35, hr * 0.34, 4, hex("#c9a45c"), 0.85);
  R.disc(cx - hr * 1.55, cy + hr * 2.35, hr * 0.13, hex("#7fd0c4"), 0.95, 0.8);
  for (let k = 0; k < 3; k++) {
    const y0 = h * (0.72 + k * 0.06);
    R.polyline(
      [
        [w * 0.06, y0],
        [w * 0.3, y0 - 26],
        [w * 0.62, y0 - 8],
        [w * 0.94, y0 - 34]
      ],
      2.4,
      [140, 215, 220],
      0.5
    );
  }
}
function paintPortraitSectMaster(R) {
  const o = {
    seed: 611,
    cloud: [188, 196, 208],
    halo: [205, 190, 150],
    skin: hex("#e3c2aa"),
    skinShade: hex("#c79a82"),
    skinLight: hex("#f2dcc8"),
    blush: hex("#c98a78"),
    hair: hex("#e4e4e8"),
    hairDark: hex("#9a9aa6"),
    hairLight: hex("#ffffff"),
    robe: hex("#22222c"),
    inner: hex("#d9cfb8"),
    trim: hex("#c9a04a"),
    gem: hex("#d8b45a"),
    brow: hex("#e8e8ee"),
    eye: hex("#3a3a48"),
    lash: hex("#3a3a48"),
    lip: hex("#a86a5e")
  };
  const { cx, cy, hr } = portraitCommon(R, o);
  const { w, h } = R;
  R.ellipse(cx - hr * 1.15, cy + hr * 1.6, hr * 0.32, hr * 1.4, 0.18, o.hair, 0.9, 2);
  R.ellipse(cx + hr * 1.15, cy + hr * 1.6, hr * 0.32, hr * 1.4, -0.18, o.hair, 0.9, 2);
  const beards = [
    [-0.28, 2.3, -0.08],
    [0, 2.8, 0],
    [0.28, 2.3, 0.08]
  ];
  for (const [dx, len, spread] of beards) {
    R.poly(
      [
        [cx + dx * hr - hr * 0.13, cy + hr * 0.62],
        [cx + dx * hr + hr * 0.13, cy + hr * 0.62],
        [cx + dx * hr + spread * hr * 2 + hr * 0.16, cy + hr * (0.62 + len)],
        [cx + dx * hr + spread * hr * 2 - hr * 0.16, cy + hr * (0.62 + len)]
      ],
      mul(o.hair, 0.97),
      0.92
    );
  }
  R.polyline(
    [
      [cx - hr * 0.62, cy - hr * 0.18],
      [cx - hr * 0.94, cy + hr * 0.1],
      [cx - hr * 1.05, cy + hr * 0.55]
    ],
    4,
    o.hair,
    0.9
  );
  R.polyline(
    [
      [cx + hr * 0.62, cy - hr * 0.18],
      [cx + hr * 0.94, cy + hr * 0.1],
      [cx + hr * 1.05, cy + hr * 0.55]
    ],
    4,
    o.hair,
    0.9
  );
  R.poly(
    [
      [cx - hr * 0.5, cy - hr * 1.32],
      [cx, cy - hr * 1.82],
      [cx + hr * 0.5, cy - hr * 1.32],
      [cx + hr * 0.42, cy - hr * 1.05],
      [cx - hr * 0.42, cy - hr * 1.05]
    ],
    hex("#2c2c38"),
    1
  );
  R.ring(cx, cy - hr * 1.42, hr * 0.2, 3.5, hex("#d8b45a"), 0.95);
  R.line(cx - hr * 0.62, cy - hr * 1.36, cx + hr * 0.62, cy - hr * 1.36, 4.5, hex("#d8b45a"), 0.95);
  for (let k = 0; k < 6; k++) {
    const x = w * (0.14 + k * 0.14);
    const y = h * (0.78 + 0.05 * Math.sin(k * 1.7));
    R.ring(x, y, 18 + k % 2 * 6, 2.6, hex("#c9a04a"), 0.55);
    R.ring(x + 16, y + 8, 10 + k % 2 * 4, 2.2, hex("#c9a04a"), 0.45);
  }
  R.ring(cx, cy + hr * 0.3, w * 0.31, 5, hex("#d8b45a"), 0.4);
}
function paintPortraitMerchant(R) {
  const o = {
    seed: 621,
    cloud: [226, 210, 186],
    halo: [232, 196, 120],
    skin: hex("#efc9a6"),
    skinShade: hex("#d6a37e"),
    skinLight: hex("#f9e2c8"),
    blush: hex("#db8a70"),
    hair: hex("#3a2a20"),
    hairDark: hex("#1e1610"),
    hairLight: hex("#8a6a4a"),
    robe: hex("#7a3f44"),
    inner: hex("#e8d8b0"),
    trim: hex("#c9a04a"),
    gem: hex("#e0b45a"),
    brow: hex("#32241c"),
    eye: hex("#4a3424"),
    lash: hex("#241a14"),
    lip: hex("#b06858")
  };
  const { cx, cy, hr } = portraitCommon(R, o);
  const { w, h } = R;
  R.ellipse(cx - hr * 0.2, cy + hr * 0.34, hr * 0.62, hr * 0.46, 0, o.skin, 0.55, 6);
  R.ellipse(cx + hr * 0.2, cy + hr * 0.34, hr * 0.62, hr * 0.46, 0, o.skin, 0.55, 6);
  R.poly(
    [
      [cx - hr * 0.44, cy + hr * 0.44],
      [cx, cy + hr * 0.34],
      [cx + hr * 0.44, cy + hr * 0.44],
      [cx + hr * 0.3, cy + hr * 0.52],
      [cx, cy + hr * 0.42],
      [cx - hr * 0.3, cy + hr * 0.52]
    ],
    o.hair,
    0.95
  );
  R.poly(
    [
      [cx - hr * 0.1, cy + hr * 0.74],
      [cx, cy + hr * 0.7],
      [cx + hr * 0.1, cy + hr * 0.74],
      [cx, cy + hr * 1.18]
    ],
    o.hair,
    0.9
  );
  R.ellipse(cx, cy - hr * 1.02, hr * 0.86, hr * 0.44, 0, hex("#2a2420"), 1, 2);
  R.rotRect(cx, cy - hr * 0.78, hr * 1.9, hr * 0.16, 0, hex("#2a2420"), 1);
  R.disc(cx, cy - hr * 1.12, hr * 0.14, hex("#e0b45a"), 1, 1);
  R.ring(cx, cy - hr * 1.12, hr * 0.18, 2.5, hex("#fff0c0"), 0.8);
  R.polyline(
    [
      [cx - hr * 0.7, cy + hr * 0.02],
      [cx - hr * 0.76, cy + hr * 0.16],
      [cx - hr * 0.66, cy + hr * 0.26]
    ],
    2.2,
    o.skinShade,
    0.7
  );
  R.polyline(
    [
      [cx + hr * 0.7, cy + hr * 0.02],
      [cx + hr * 0.76, cy + hr * 0.16],
      [cx + hr * 0.66, cy + hr * 0.26]
    ],
    2.2,
    o.skinShade,
    0.7
  );
  for (let k = 0; k < 5; k++) {
    const x = w * (0.16 + k * 0.17);
    const y = h * (0.8 + 0.06 * Math.sin(k * 2.1));
    R.ring(x, y, 20, 3, hex("#e0b45a"), 0.55);
    R.rotRect(x, y, 8, 8, 0.4, hex("#e0b45a"), 0.55);
  }
  const ax = w * 0.79;
  const ay = h * 0.78;
  R.rotRect(ax, ay, w * 0.16, h * 0.22, -0.16, hex("#5a3a22"), 1);
  R.rotRect(ax, ay, w * 0.13, h * 0.16, -0.16, hex("#c9a45c"), 1);
  for (let k = 0; k < 4; k++) {
    const py = ay - h * 0.058 + k * h * 0.039;
    R.line(ax - w * 0.055 + k * 2, py, ax + w * 0.055 + k * 2, py, 2.4, hex("#6a4a2a"), 0.9);
    for (let j = 0; j < 4; j++) {
      const bx = ax - w * 0.045 + j * w * 0.03 + k * 2;
      R.disc(bx, py + (j === 0 ? 3 : -3), 4.5, hex("#3a2618"), 1, 0.6);
    }
  }
  for (let k = 0; k < 18; k++) {
    const x = hash2(k, 3, 631) * w;
    const y = hash2(k, 5, 631) * h * 0.8;
    R.glow(x, y, 10, [255, 210, 120], 0.3, 2);
  }
}
function beastBackdrop(R, c1, c2) {
  const { w, h } = R;
  R.vgradient([
    [0, hex(c1)],
    [1, hex(c2)]
  ]);
  R.glow(w * 0.5, h * 0.46, w * 0.62, [255, 255, 255], 0.22, 2);
  R.ellipse(w * 0.5, h * 0.82, w * 0.34, h * 0.06, 0, [0, 0, 0], 0.28, 24);
}
function paintBeastWolf(R) {
  beastBackdrop(R, "#dfe9f2", "#b9cadb");
  const { w, h } = R;
  const fur = hex("#3f6a86");
  const furD = hex("#223a4e");
  const furL = hex("#7fa8c2");
  const belly = hex("#c9d8e2");
  R.ellipse(w * 0.72, h * 0.6, w * 0.17, h * 0.042, -0.62, furD, 1, 2);
  R.ellipse(w * 0.82, h * 0.52, w * 0.12, h * 0.036, -0.9, furD, 1, 2);
  R.ellipse(w * 0.88, h * 0.45, w * 0.07, h * 0.03, -1.1, furL, 0.7, 2);
  const legs = [
    [0.34, 0.58],
    [0.42, 0.6],
    [0.6, 0.58],
    [0.68, 0.6]
  ];
  for (const [fx, fy] of legs) {
    R.rotRect(w * fx, h * fy, w * 0.075, h * 0.3, 0, furD, 1);
    R.ellipse(w * fx, h * (fy + 0.15), w * 0.05, h * 0.04, 0, fur, 1, 2);
  }
  R.ellipse(w * 0.52, h * 0.52, w * 0.24, h * 0.15, -0.06, fur, 1, 2);
  R.ellipse(w * 0.48, h * 0.58, w * 0.19, h * 0.09, -0.06, belly, 0.55, 8);
  for (let k = 0; k < 6; k++) {
    const x = w * (0.34 + k * 0.07);
    const y = h * (0.4 - Math.sin(k / 6 * Math.PI) * 0.06);
    R.ellipse(x, y, w * 0.035, h * 0.06, 0.5, furD, 0.95, 2);
    R.ellipse(x + 4, y - 3, w * 0.02, h * 0.04, 0.5, furL, 0.6, 2);
  }
  const hx = w * 0.27;
  const hy = h * 0.36;
  R.ellipse(w * 0.36, h * 0.44, w * 0.1, h * 0.1, 0.2, fur, 1, 2);
  R.ellipse(hx, hy, w * 0.105, h * 0.085, -0.12, fur, 1, 2);
  R.poly(
    [
      [hx - w * 0.05, hy - h * 0.06],
      [hx - w * 0.035, hy - h * 0.16],
      [hx + w * 0.02, hy - h * 0.075]
    ],
    furD,
    1
  );
  R.poly(
    [
      [hx + w * 0.03, hy - h * 0.07],
      [hx + w * 0.085, hy - h * 0.15],
      [hx + w * 0.095, hy - h * 0.045]
    ],
    furD,
    1
  );
  R.poly(
    [
      [hx - w * 0.025, hy - h * 0.075],
      [hx - w * 0.02, hy - h * 0.125],
      [hx + w * 0.01, hy - h * 0.08]
    ],
    hex("#d9929a"),
    0.6
  );
  R.poly(
    [
      [hx - w * 0.09, hy + h * 0.02],
      [hx - w * 0.17, hy + h * 0.055],
      [hx - w * 0.15, hy + h * 0.085],
      [hx - w * 0.05, hy + h * 0.075]
    ],
    belly,
    0.95
  );
  R.ellipse(hx - w * 0.155, hy + h * 0.05, w * 0.017, h * 0.017, 0, [20, 24, 30], 1, 1);
  R.line(hx - w * 0.14, hy + h * 0.078, hx - w * 0.06, hy + h * 0.082, 2, furD, 0.9);
  R.ellipse(hx - w * 0.035, hy - h * 0.012, w * 0.026, h * 0.014, -0.3, hex("#f0c04a"), 1, 1);
  R.ellipse(hx - w * 0.037, hy - h * 0.012, w * 8e-3, h * 0.013, 0, [20, 20, 20], 1, 0.6);
  R.glow(hx - w * 0.035, hy - h * 0.012, w * 0.05, [255, 210, 90], 0.5, 2);
  R.polyline(
    [
      [hx - w * 0.07, hy - h * 0.035],
      [hx - w * 0.01, hy - h * 0.025]
    ],
    3.2,
    furD,
    0.95
  );
  for (let k = 0; k < 4; k++) {
    const y0 = h * (0.14 + k * 0.03);
    R.polyline(
      [
        [w * 0.08, y0 + 20],
        [w * 0.34, y0],
        [w * 0.66, y0 + 14],
        [w * 0.94, y0 - 6]
      ],
      2.2,
      [140, 200, 235],
      0.45
    );
  }
}
function paintBeastTiger(R) {
  beastBackdrop(R, "#f2e2d2", "#d9b89e");
  const { w, h } = R;
  const fur = hex("#d0632c");
  const furD = hex("#8a3414");
  const furL = hex("#f2a052");
  const belly = hex("#f6e6cc");
  const stripe = hex("#2a1a14");
  R.ellipse(w * 0.74, h * 0.58, w * 0.16, h * 0.04, -0.55, fur, 1, 2);
  R.ellipse(w * 0.86, h * 0.46, w * 0.08, h * 0.034, -1.1, furD, 1, 2);
  R.ellipse(w * 0.9, h * 0.4, w * 0.04, h * 0.028, -1.2, stripe, 0.95, 1);
  const legs = [
    [0.35, 0.56],
    [0.44, 0.58],
    [0.58, 0.56],
    [0.67, 0.58]
  ];
  for (const [fx, fy] of legs) {
    R.rotRect(w * fx, h * fy, w * 0.085, h * 0.32, 0, fur, 1);
    R.ellipse(w * fx, h * (fy + 0.17), w * 0.06, h * 0.04, 0, furL, 1, 2);
  }
  R.ellipse(w * 0.52, h * 0.5, w * 0.25, h * 0.16, -0.05, fur, 1, 2);
  R.ellipse(w * 0.48, h * 0.57, w * 0.2, h * 0.085, -0.05, belly, 0.6, 8);
  for (let k = 0; k < 8; k++) {
    const x = w * (0.34 + k * 0.05);
    const y = h * (0.42 - Math.sin(k / 8 * Math.PI) * 0.035);
    R.rotRect(x, y, w * 0.018, h * 0.12, 0.35, stripe, 0.9);
  }
  const hx = w * 0.28;
  const hy = h * 0.35;
  R.ellipse(w * 0.36, h * 0.43, w * 0.1, h * 0.11, 0.15, fur, 1, 2);
  R.ellipse(hx, hy, w * 0.12, h * 0.105, -0.1, fur, 1, 2);
  R.line(hx - w * 0.035, hy - h * 0.07, hx + w * 0.035, hy - h * 0.07, 5, stripe, 0.95);
  R.line(hx - w * 0.026, hy - h * 0.048, hx + w * 0.026, hy - h * 0.048, 5, stripe, 0.95);
  R.line(hx - w * 0.035, hy - h * 0.026, hx + w * 0.035, hy - h * 0.026, 5, stripe, 0.95);
  R.line(hx, hy - h * 0.095, hx, hy - h * 0.01, 5, stripe, 0.95);
  R.line(hx - w * 0.075, hy + h * 0.015, hx - w * 0.1, hy + h * 0.05, 4, stripe, 0.9);
  R.line(hx + w * 0.075, hy + h * 0.015, hx + w * 0.1, hy + h * 0.05, 4, stripe, 0.9);
  R.ellipse(hx - w * 0.075, hy - h * 0.085, w * 0.036, h * 0.04, -0.3, furD, 1, 2);
  R.ellipse(hx + w * 0.08, hy - h * 0.08, w * 0.036, h * 0.04, 0.3, furD, 1, 2);
  R.ellipse(hx - w * 0.075, hy - h * 0.085, w * 0.018, h * 0.02, -0.3, belly, 0.8, 1);
  R.ellipse(hx + w * 0.08, hy - h * 0.08, w * 0.018, h * 0.02, 0.3, belly, 0.8, 1);
  R.ellipse(hx - w * 0.08, hy + h * 0.055, w * 0.065, h * 0.045, 0, belly, 1, 2);
  R.ellipse(hx - w * 0.1, hy + h * 0.042, w * 0.014, h * 0.012, 0, hex("#e88a8a"), 1, 1);
  for (const s of [-1, 1]) {
    R.line(hx - w * 0.09 + s * w * 0.04, hy + h * 0.06, hx - w * 0.14 + s * w * 0.085, hy + h * 0.075, 1.6, [250, 245, 235], 0.9);
    R.line(hx - w * 0.085 + s * w * 0.03, hy + h * 0.068, hx - w * 0.15 + s * w * 0.07, hy + h * 0.1, 1.6, [250, 245, 235], 0.9);
  }
  for (const s of [-1, 1]) {
    const ex = hx + s * w * 0.048;
    const ey = hy - h * 0.018;
    R.ellipse(ex, ey, w * 0.026, h * 0.017, -0.3 * s, hex("#c8201a"), 1, 1);
    R.disc(ex + s * 2, ey, w * 0.01, [40, 8, 8], 1, 0.6);
    R.glow(ex, ey, w * 0.055, [255, 80, 40], 0.6, 2);
    R.polyline(
      [
        [ex - s * w * 0.03, ey - h * 0.024],
        [ex + s * w * 0.028, ey - h * 6e-3]
      ],
      3,
      stripe,
      0.95
    );
  }
  for (let k = 0; k < 14; k++) {
    const x = w * (0.14 + hash2(k, 3, 719) * 0.72);
    const y = h * (0.2 + hash2(k, 7, 719) * 0.56);
    const r = 14 + hash2(k, 11, 719) * 16;
    R.glow(x, y, r, [255, 120, 60], 0.32, 1.8);
    R.ellipse(x, y - r * 0.35, r * 0.2, r * 0.62, 0.25, [255, 150, 70], 0.35, 2);
  }
}
function paintBeastTortoise(R) {
  beastBackdrop(R, "#dbe6e4", "#a9c2bd");
  const { w, h } = R;
  const shell = hex("#2e3a3e");
  const shellL = hex("#5c6e72");
  const shellD = hex("#141c20");
  const skin = hex("#5f7e72");
  const skinD = hex("#3c554c");
  const glow = hex("#78d8e0");
  for (let k = 0; k < 5; k++) {
    const y0 = h * (0.2 + k * 0.04);
    R.polyline(
      [
        [w * 0.06, y0 + 30],
        [w * 0.32, y0],
        [w * 0.68, y0 + 22],
        [w * 0.94, y0 - 8]
      ],
      2.4,
      [130, 190, 200],
      0.4
    );
  }
  R.poly(
    [
      [w * 0.72, h * 0.62],
      [w * 0.86, h * 0.72],
      [w * 0.74, h * 0.7]
    ],
    skinD,
    1
  );
  const legs = [
    [0.28, 0.7],
    [0.72, 0.72]
  ];
  for (const [fx, fy] of legs) {
    R.rotRect(w * fx, h * fy, w * 0.12, h * 0.13, 0.1, skinD, 1);
    R.ellipse(w * fx, h * (fy + 0.06), w * 0.075, h * 0.035, 0, skin, 1, 2);
    for (let k = 0; k < 3; k++) {
      R.line(w * (fx - 0.04 + k * 0.04), h * (fy + 0.085), w * (fx - 0.05 + k * 0.05), h * (fy + 0.11), 2.4, [220, 235, 230], 0.9);
    }
  }
  const cx = w * 0.5;
  const cy = h * 0.52;
  R.ellipse(cx, cy, w * 0.28, h * 0.2, 0, shellD, 1, 3);
  R.ellipse(cx - w * 0.02, cy - h * 0.015, w * 0.26, h * 0.18, 0, shell, 1, 3);
  const cells = [
    [0, 0, 0.12],
    [-0.13, 0, 0.075],
    [0.13, 0, 0.075],
    [-0.065, -0.085, 0.075],
    [0.065, -0.085, 0.075],
    [0, 0.085, 0.07],
    [-0.19, -0.06, 0.05],
    [0.19, -0.06, 0.05],
    [-0.19, 0.06, 0.05],
    [0.19, 0.06, 0.05],
    [-0.09, 0.1, 0.05],
    [0.09, 0.1, 0.05]
  ];
  for (const [dx, dy, rr] of cells) {
    const px = cx + dx * w;
    const py = cy + dy * h;
    const r = rr * w;
    const hexPts = [];
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + k * Math.PI / 3;
      hexPts.push([px + Math.cos(a) * r, py + Math.sin(a) * r * 0.82]);
    }
    R.poly(hexPts, shell, 1);
    R.poly(
      hexPts.map(([x, y]) => [x, y - 2]),
      shellL,
      0.3
    );
    R.polyline([...hexPts, hexPts[0]], 2.4, shellD, 0.9);
  }
  R.glow(cx - w * 0.08, cy - h * 0.06, w * 0.2, [150, 220, 230], 0.4, 2);
  R.polyline(
    [
      [cx - w * 0.02, cy - h * 0.14],
      [cx - w * 0.05, cy - h * 0.08],
      [cx - w * 0.02, cy],
      [cx - w * 0.05, cy + h * 0.08],
      [cx - w * 0.02, cy + h * 0.14]
    ],
    2.6,
    glow,
    0.75
  );
  R.poly(
    [
      [w * 0.72, h * 0.5],
      [w * 0.84, h * 0.43],
      [w * 0.9, h * 0.46],
      [w * 0.88, h * 0.56],
      [w * 0.74, h * 0.6]
    ],
    skin,
    1
  );
  R.ellipse(w * 0.87, h * 0.49, w * 0.06, h * 0.06, 0, skin, 1, 2);
  R.ellipse(w * 0.875, h * 0.505, w * 0.05, h * 0.045, 0, skinD, 0.55, 4);
  R.disc(w * 0.9, h * 0.465, w * 0.016, [245, 220, 90], 1, 1);
  R.disc(w * 0.902, h * 0.465, w * 8e-3, [20, 24, 24], 1, 0.5);
  R.glow(w * 0.9, h * 0.465, w * 0.04, [255, 230, 120], 0.4, 2);
  R.polyline(
    [
      [w * 0.86, h * 0.525],
      [w * 0.9, h * 0.53],
      [w * 0.925, h * 0.51]
    ],
    2.6,
    skinD,
    0.95
  );
  for (let k = 0; k < 8; k++) {
    const x = w * (0.12 + hash2(k, 13, 729) * 0.76);
    const y = h * (0.16 + hash2(k, 17, 729) * 0.6);
    R.glow(x, y, 16, [120, 220, 230], 0.35, 2);
    R.disc(x, y, 3 + hash2(k, 19, 729) * 3, [200, 245, 250], 0.75, 1.5);
  }
}
function paintBeastCrane(R) {
  beastBackdrop(R, "#eef3f6", "#c6d8e2");
  const { w, h } = R;
  const white = hex("#f8f6ee");
  const whiteD = hex("#d4d2c6");
  const black = hex("#26262e");
  const red = hex("#d63a2a");
  for (let k = 0; k < 4; k++) {
    const r0 = w * (0.24 + k * 0.05);
    const pts = [];
    for (let s = 0; s <= 24; s++) {
      const a = -0.3 + s / 24 * 1.9;
      pts.push([w * 0.5 + Math.cos(a) * r0, h * 0.48 + Math.sin(a) * r0 * 0.8]);
    }
    R.polyline(pts, 2.6, [130, 200, 220], 0.38);
  }
  const wing = (sign, col) => {
    const pts = [
      [w * 0.46, h * 0.52],
      [w * (0.46 + sign * 0.3), h * 0.18],
      [w * (0.44 + sign * 0.44), h * 0.34],
      [w * (0.42 + sign * 0.4), h * 0.52],
      [w * (0.44 + sign * 0.24), h * 0.62]
    ];
    R.poly(pts, col, 1);
  };
  wing(-1, whiteD);
  wing(1, white);
  for (const sign of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const t = k / 7;
      const bx = w * (0.46 + sign * (0.16 + t * 0.26));
      const by = h * (0.24 + t * 0.3);
      const len = h * (0.16 - t * 0.03);
      R.ellipse(bx, by, w * 0.032, len, sign * (0.55 + t * 0.25), white, 0.95, 2);
      R.line(bx, by, bx + sign * w * 0.02, by + len * 0.9, 2, whiteD, 0.6);
    }
    for (let k = 0; k < 4; k++) {
      const t = k / 3;
      const bx = w * (0.46 + sign * (0.4 + t * 0.04));
      const by = h * (0.24 + t * 0.07);
      R.ellipse(bx, by, w * 0.022, h * 0.07, sign * 0.6, black, 0.98, 2);
    }
  }
  R.ellipse(w * 0.5, h * 0.52, w * 0.09, h * 0.14, 0, white, 1, 2);
  R.ellipse(w * 0.5, h * 0.56, w * 0.06, h * 0.09, 0, [230, 228, 220], 0.7, 6);
  for (let k = -2; k <= 2; k++) {
    R.ellipse(w * (0.5 + k * 0.028), h * 0.7, w * 0.03, h * 0.1, k * 0.16, k === 0 ? black : white, 0.98, 2);
  }
  const neck = [
    [w * 0.5, h * 0.42],
    [w * 0.47, h * 0.36],
    [w * 0.47, h * 0.3],
    [w * 0.5, h * 0.26]
  ];
  R.polyline(neck, 15, white, 1);
  R.polyline(neck, 10, [235, 232, 222], 0.6);
  R.ellipse(w * 0.47, h * 0.365, w * 0.034, h * 0.018, 0.4, black, 0.95, 1.5);
  const hx = w * 0.51;
  const hy = h * 0.245;
  R.ellipse(hx, hy, w * 0.05, h * 0.04, 0.1, white, 1, 2);
  R.ellipse(hx + w * 8e-3, hy - h * 0.028, w * 0.028, h * 0.022, 0, red, 0.95, 1.2);
  R.poly(
    [
      [hx + w * 0.045, hy - h * 4e-3],
      [hx + w * 0.16, hy + h * 0.018],
      [hx + w * 0.045, hy + h * 0.02]
    ],
    hex("#8a7a3a"),
    1
  );
  R.line(hx + w * 0.045, hy + h * 8e-3, hx + w * 0.15, hy + h * 0.016, 1.6, hex("#5a4c20"), 0.8);
  R.disc(hx + w * 0.018, hy - h * 8e-3, w * 0.012, [20, 20, 20], 1, 1);
  R.disc(hx + w * 0.022, hy - h * 0.012, w * 4e-3, [255, 255, 255], 0.95, 0.5);
  R.line(w * 0.49, h * 0.65, w * 0.48, h * 0.8, 4, hex("#3a3430"), 0.95);
  R.line(w * 0.51, h * 0.65, w * 0.52, h * 0.8, 4, hex("#3a3430"), 0.95);
  R.line(w * 0.48, h * 0.8, w * 0.44, h * 0.84, 3, hex("#3a3430"), 0.95);
  R.line(w * 0.48, h * 0.8, w * 0.51, h * 0.84, 3, hex("#3a3430"), 0.95);
  R.line(w * 0.52, h * 0.8, w * 0.56, h * 0.83, 3, hex("#3a3430"), 0.95);
  for (let k = 0; k < 12; k++) {
    const x = w * (0.1 + hash2(k, 31, 739) * 0.8);
    const y = h * (0.12 + hash2(k, 37, 739) * 0.72);
    R.glow(x, y, 14, [200, 230, 240], 0.3, 2);
  }
  R.glow(w * 0.5, h * 0.46, w * 0.3, [200, 230, 240], 0.2, 2);
}
function paintIconPill(R) {
  const { w, h } = R;
  R.glow(w * 0.5, h * 0.52, w * 0.5, [120, 220, 200], 0.35, 2.2);
  const bx = w * 0.5;
  const bodyTop = h * 0.42;
  const bodyH = h * 0.36;
  R.ellipse(bx, bodyTop + bodyH * 0.5, w * 0.17, bodyH * 0.55, 0, hex("#7fc8b8"), 1, 3);
  R.ellipse(bx - w * 0.06, bodyTop + bodyH * 0.35, w * 0.06, bodyH * 0.3, 0, hex("#c8f0e4"), 0.55, 8);
  R.ellipse(bx + w * 0.09, bodyTop + bodyH * 0.6, w * 0.045, bodyH * 0.34, 0, hex("#3f8f86"), 0.55, 8);
  R.rotRect(bx, bodyTop - h * 0.035, w * 0.12, h * 0.12, 0, hex("#8fd4c4"), 1);
  R.ellipse(bx - w * 0.02, bodyTop - h * 0.035, w * 0.025, h * 0.05, 0, hex("#d8f8f0"), 0.5, 5);
  R.rotRect(bx, bodyTop - h * 0.1, w * 0.17, h * 0.035, 0, hex("#d8b45a"), 1);
  R.rotRect(bx, bodyTop - h * 0.085, w * 0.15, h * 0.02, 0, hex("#8a6a2a"), 0.8);
  R.ring(bx, bodyTop + bodyH * 0.5, w * 0.1, 3, hex("#e0c070"), 0.8);
  R.line(bx - w * 0.12, bodyTop + bodyH * 0.45, bx + w * 0.12, bodyTop + bodyH * 0.45, 3, hex("#e0c070"), 0.75);
  R.ellipse(bx, bodyTop + bodyH * 1.02, w * 0.2, h * 0.03, 0, hex("#5a4630"), 1, 2);
  R.ellipse(bx, bodyTop + bodyH, w * 0.15, h * 0.02, 0, hex("#8a6a3a"), 0.9, 2);
  R.glow(bx, h * 0.22, w * 0.24, [255, 230, 140], 0.6, 2);
  R.ellipse(bx, h * 0.22, w * 0.075, h * 0.045, 0, hex("#d8b45a"), 0.9, 3);
  R.disc(bx, h * 0.22, w * 0.034, hex("#ffe9a0"), 1, 1.5);
  R.disc(bx - w * 8e-3, h * 0.21, w * 0.012, [255, 255, 255], 0.9, 0.8);
  for (let k = 0; k < 5; k++) {
    const x = bx + (k - 2) * w * 0.04;
    R.polyline(
      [
        [x, h * 0.2],
        [x + (k % 2 ? 8 : -8), h * 0.14],
        [x, h * 0.08]
      ],
      2.4,
      [200, 255, 230],
      0.55
    );
  }
  for (let k = 0; k < 22; k++) {
    const x = w * (0.2 + hash2(k, 3, 801) * 0.6);
    const y = h * (0.1 + hash2(k, 5, 801) * 0.78);
    R.glow(x, y, 8, [255, 235, 170], 0.35, 2);
    R.disc(x, y, 1.4, [255, 250, 220], 0.8, 0.6);
  }
}
function paintIconTalisman(R) {
  const { w, h } = R;
  R.glow(w * 0.5, h * 0.5, w * 0.5, [255, 200, 90], 0.4, 2);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const ang = -0.08;
  R.rotRect(cx + w * 0.012, cy + h * 0.012, w * 0.42, h * 0.66, ang, hex("#7a5a18"), 0.4);
  R.rotRect(cx, cy, w * 0.42, h * 0.66, ang, hex("#ecc858"), 1);
  R.rotRect(cx, cy - h * 0.33, w * 0.42, h * 0.02, ang, hex("#f6e08a"), 1);
  R.rotRect(cx, cy + h * 0.33, w * 0.42, h * 0.02, ang, hex("#d0a838"), 1);
  const red = hex("#b8281e");
  const redL = hex("#e84a36");
  const at = (dx, dy) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  };
  for (let k = 0; k < 3; k++) {
    const p = at((k - 1) * w * 0.075, -h * 0.26);
    R.disc(p[0], p[1], w * 0.022, red, 0.95, 1.2);
  }
  const strokes = [
    [
      [0, -0.19],
      [0, 0.2]
    ],
    [
      [-0.03, -0.14],
      [0.03, -0.1]
    ],
    [
      [-0.03, -0.04],
      [0.04, 0],
      [-0.04, 0.05],
      [0.04, 0.1]
    ],
    [
      [-0.06, -0.08],
      [-0.03, -0.1]
    ],
    [
      [0.06, -0.08],
      [0.03, -0.1]
    ],
    [
      [-0.05, 0.14],
      [0, 0.18],
      [0.05, 0.14]
    ],
    [
      [0, 0.2],
      [0, 0.27]
    ],
    [
      [-0.035, 0.25],
      [0.035, 0.25]
    ]
  ];
  for (const st of strokes) {
    const pts = st.map(([dx, dy]) => at(dx * w, dy * h));
    R.polyline(pts, 4, red, 0.95);
    R.polyline(
      pts.map(([x, y]) => [x + 1, y - 1]),
      1.6,
      redL,
      0.8
    );
  }
  for (const [dx, dy] of [
    [-0.15, -0.15],
    [0.15, -0.15],
    [-0.15, 0.18],
    [0.15, 0.18]
  ]) {
    const p = at(dx * w, dy * h);
    R.ring(p[0], p[1], w * 0.032, 2.6, red, 0.75);
    R.disc(p[0], p[1], w * 0.01, red, 0.8, 0.8);
  }
  for (let k = 0; k < 12; k++) {
    const t = k / 12;
    const p = at(0, (-0.18 + t * 0.45) * h);
    R.glow(p[0], p[1], 14, [255, 180, 80], 0.3, 2);
  }
}
function paintIconSword(R) {
  const { w, h } = R;
  R.glow(w * 0.5, h * 0.5, w * 0.5, [120, 210, 230], 0.32, 2);
  const ang = -0.72;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const at = (dx, dy) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  };
  const steel = hex("#9fc4d4");
  const steelL = hex("#e6f4f8");
  const steelD = hex("#3c6272");
  const gold = hex("#d8b45a");
  const blade = [
    at(-0.14 * w, -0.035 * h),
    at(0.24 * w, -0.022 * h),
    at(0.36 * w, 0),
    at(0.24 * w, 0.022 * h),
    at(-0.14 * w, 0.035 * h)
  ];
  R.poly(blade, steel, 1);
  R.line(...at(-0.14 * w, 0), ...at(0.34 * w, 0), 4, steelL, 0.9);
  R.line(...at(-0.14 * w, 0.018 * h), ...at(0.24 * w, 0.012 * h), 3, steelD, 0.8);
  R.line(...at(-0.14 * w, -0.024 * h), ...at(0.24 * w, -0.015 * h), 2.4, [255, 255, 255], 0.8);
  R.glow(...at(0.34 * w, 0), 26, [200, 245, 255], 0.6, 2);
  const gp = [
    at(-0.17 * w, -0.11 * h),
    at(-0.13 * w, -0.11 * h),
    at(-0.13 * w, 0.11 * h),
    at(-0.17 * w, 0.11 * h)
  ];
  R.poly(gp, gold, 1);
  R.poly(
    [
      at(-0.17 * w, -0.11 * h),
      at(-0.165 * w, -0.11 * h),
      at(-0.165 * w, 0.11 * h),
      at(-0.17 * w, 0.11 * h)
    ],
    hex("#fff0b0"),
    0.8
  );
  R.disc(...at(-0.15 * w, 0), w * 0.022, hex("#7fd8e0"), 1, 1);
  R.glow(...at(-0.15 * w, 0), 16, [150, 230, 240], 0.5, 2);
  const handle = [
    at(-0.31 * w, -0.022 * h),
    at(-0.17 * w, -0.022 * h),
    at(-0.17 * w, 0.022 * h),
    at(-0.31 * w, 0.022 * h)
  ];
  R.poly(handle, hex("#3a4e5a"), 1);
  for (let k = 0; k < 4; k++) {
    R.line(...at((-0.29 + k * 0.032) * w, -0.02 * h), ...at((-0.275 + k * 0.032) * w, 0.02 * h), 2.4, gold, 0.8);
  }
  R.disc(...at(-0.335 * w, 0), w * 0.028, gold, 1, 1.2);
  R.disc(...at(-0.34 * w, 0), w * 0.012, hex("#7fd8e0"), 0.95, 0.7);
  const knot = at(-0.335 * w, 0);
  R.polyline(
    [
      [knot[0], knot[1]],
      [knot[0] - 14, knot[1] + 14],
      [knot[0] - 10, knot[1] + 34],
      [knot[0] - 18, knot[1] + 54]
    ],
    3.2,
    hex("#c8402e"),
    0.9
  );
  R.polyline(
    [
      [knot[0], knot[1]],
      [knot[0] - 22, knot[1] + 10],
      [knot[0] - 20, knot[1] + 30]
    ],
    2.6,
    hex("#e06048"),
    0.85
  );
  for (let k = 0; k < 3; k++) {
    const off = (k - 1) * 0.06 * h;
    R.polyline(
      [
        at(-0.08 * w, off - 0.05 * h),
        at(0.06 * w, off - 0.08 * h + k * 4),
        at(0.22 * w, off - 0.05 * h)
      ],
      2.4,
      [180, 240, 250],
      0.45
    );
  }
  for (let k = 0; k < 10; k++) {
    const p = at((hash2(k, 3, 831) - 0.2) * w * 0.8, (hash2(k, 5, 831) - 0.5) * h * 0.6);
    R.glow(p[0], p[1], 10, [190, 245, 255], 0.45, 2);
  }
}
function paintRuneArray(R) {
  const { w, h } = R;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const R0 = w * 0.46;
  const gold = hex("#e0b95a");
  const goldL = hex("#fff0b0");
  const cyan = hex("#6fd8e0");
  R.glow(cx, cy, R0 * 1.12, [120, 200, 220], 0.28, 2.4);
  R.glow(cx, cy, R0 * 0.7, [230, 190, 90], 0.18, 2.2);
  R.ring(cx, cy, R0, 5, gold, 0.95);
  R.ring(cx, cy, R0 * 0.955, 2.4, cyan, 0.8);
  R.ring(cx, cy, R0 * 0.74, 3.4, gold, 0.9);
  R.ring(cx, cy, R0 * 0.46, 3, cyan, 0.85);
  R.ring(cx, cy, R0 * 0.28, 2.6, gold, 0.9);
  for (let k = 0; k < 72; k++) {
    const a = k / 72 * TAU;
    const r0 = R0 * (k % 9 === 0 ? 0.88 : 0.9);
    const r1 = R0 * 0.945;
    R.line(
      cx + Math.cos(a) * r0,
      cy + Math.sin(a) * r0,
      cx + Math.cos(a) * r1,
      cy + Math.sin(a) * r1,
      k % 9 === 0 ? 3 : 1.6,
      gold,
      k % 9 === 0 ? 0.85 : 0.5
    );
  }
  const TRIGRAMS = [
    [1, 1, 1],
    [0, 1, 1],
    [1, 0, 1],
    [0, 0, 1],
    [1, 1, 0],
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 0]
  ];
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU - Math.PI / 2;
    const rMid = R0 * 0.845;
    const tx = cx + Math.cos(a) * rMid;
    const ty = cy + Math.sin(a) * rMid;
    const rot = a + Math.PI / 2;
    const tri = TRIGRAMS[k];
    const bw = R0 * 0.11;
    const gap = R0 * 0.045;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let y = 0; y < 3; y++) {
      const off = (y - 1) * gap;
      const px = tx - off * s;
      const py = ty + off * c;
      if (tri[y]) {
        R.line(px - c * bw, py - s * bw, px + c * bw, py + s * bw, 4.2, gold, 0.95);
      } else {
        R.line(px - c * bw, py - s * bw, px - c * bw * 0.28, py - s * bw * 0.28, 4.2, gold, 0.95);
        R.line(px + c * bw * 0.28, py + s * bw * 0.28, px + c * bw, py + s * bw, 4.2, gold, 0.95);
      }
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TAU - Math.PI / 2;
    const rr = R0 * 0.6;
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    R.ring(px, py, R0 * 0.085, 3.2, cyan, 0.85);
    R.ring(px, py, R0 * 0.05, 2.4, gold, 0.9);
    R.disc(px, py, R0 * 0.018, goldL, 0.95, 0.8);
    R.line(px, py, cx + Math.cos(a) * R0 * 0.68, cy + Math.sin(a) * R0 * 0.68, 2.2, gold, 0.55);
    R.line(px, py, cx + Math.cos(a) * R0 * 0.34, cy + Math.sin(a) * R0 * 0.34, 2.2, cyan, 0.45);
  }
  R.disc(cx, cy, R0 * 0.2, gold, 0.14, 6);
  R.ellipse(cx, cy - R0 * 0.06, R0 * 0.09, R0 * 0.06, 0, cyan, 0.75, 3);
  R.ellipse(cx, cy + R0 * 0.06, R0 * 0.09, R0 * 0.06, 0, gold, 0.75, 3);
  R.disc(cx, cy, R0 * 0.035, goldL, 0.95, 2);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU + Math.PI / 8;
    R.line(cx + Math.cos(a) * R0 * 0.3, cy + Math.sin(a) * R0 * 0.3, cx + Math.cos(a) * R0 * 0.44, cy + Math.sin(a) * R0 * 0.44, 2.2, gold, 0.5);
  }
  for (let k = 0; k < 26; k++) {
    const a = hash2(k, 3, 861) * TAU;
    const rr = R0 * (0.3 + hash2(k, 5, 861) * 0.66);
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    R.glow(px, py, 10, k % 2 ? [230, 200, 110] : [130, 220, 230], 0.4, 2);
  }
}
function paintRuneTalisman(R) {
  const { w, h } = R;
  const cx = w * 0.5;
  const gold = hex("#d8b04a");
  const red = hex("#c83028");
  const cyan = hex("#6fd0e0");
  const x0 = w * 0.12;
  const x1 = w * 0.88;
  const y0 = h * 0.05;
  const y1 = h * 0.95;
  R.polyline(
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0]
    ],
    6,
    gold,
    0.95
  );
  R.polyline(
    [
      [x0 + 10, y0 + 10],
      [x1 - 10, y0 + 10],
      [x1 - 10, y1 - 10],
      [x0 + 10, y1 - 10],
      [x0 + 10, y0 + 10]
    ],
    2.4,
    cyan,
    0.8
  );
  const corners = [
    [x0 + 22, y0 + 22, 1, 1],
    [x1 - 22, y0 + 22, -1, 1],
    [x0 + 22, y1 - 22, 1, -1],
    [x1 - 22, y1 - 22, -1, -1]
  ];
  for (const [px, py, sx, sy] of corners) {
    R.polyline(
      [
        [px + sx * 26, py],
        [px, py],
        [px, py + sy * 26]
      ],
      4.2,
      gold,
      0.95
    );
    R.ring(px + sx * 12, py + sy * 12, 8, 2.6, cyan, 0.8);
  }
  for (let k = -1; k <= 1; k++) {
    R.disc(cx + k * 24, y0 + 52, 7, red, 0.95, 1.2);
    R.glow(cx + k * 24, y0 + 52, 20, [255, 120, 90], 0.35, 2);
  }
  const strokes = [
    [
      [0, 0.13],
      [0, 0.68]
    ],
    [
      [-0.11, 0.18],
      [0.11, 0.18]
    ],
    [
      [-0.07, 0.24],
      [0.09, 0.3],
      [-0.09, 0.36],
      [0.08, 0.42]
    ],
    [
      [-0.16, 0.28],
      [-0.1, 0.3]
    ],
    [
      [0.16, 0.28],
      [0.1, 0.3]
    ],
    [
      [-0.13, 0.48],
      [0.13, 0.48]
    ],
    [
      [-0.09, 0.54],
      [0.09, 0.54]
    ],
    [
      [0, 0.48],
      [0, 0.64]
    ],
    [
      [-0.15, 0.66],
      [0, 0.74],
      [0.15, 0.66]
    ],
    [
      [0, 0.74],
      [0, 0.86]
    ],
    [
      [-0.07, 0.8],
      [0.07, 0.8]
    ],
    [
      [-0.045, 0.85],
      [0.045, 0.85]
    ]
  ];
  for (const st of strokes) {
    const pts = st.map(([dx, dy]) => [cx + dx * w, dy * h]);
    R.polyline(pts, 6.5, red, 0.95);
    R.polyline(
      pts.map(([x, y]) => [x + 1.4, y - 1.4]),
      2.6,
      [255, 120, 80],
      0.75
    );
  }
  for (let row = 0; row < 2; row++) {
    const by = h * (row === 0 ? 0.3 : 0.56);
    for (let k = 0; k < 5; k++) {
      const px = x0 + 42 + k * ((x1 - x0 - 84) / 4);
      R.ring(px, by, 15, 2.8, gold, 0.55);
      R.ring(px, by, 7, 2.4, cyan, 0.55);
    }
  }
  for (let k = 0; k < 14; k++) {
    const y = h * (0.12 + k * 0.056);
    R.glow(cx + Math.sin(k * 1.9) * 26, y, 14, [140, 230, 240], 0.32, 2);
  }
}
function paintUiPanel(R) {
  const { w, h } = R;
  const dark = hex("#141a22");
  const dark2 = hex("#1f2834");
  const gold = hex("#c9a45c");
  R.each((x, y, u, v) => {
    const n = fbm(u, v, 6, 6, 5, 901);
    const vein = fbm(u + v * 0.4, v * 0.3, 3, 8, 4, 907);
    let c = mix(dark, dark2, smoothstep(0.35, 0.72, n));
    c = mix(c, hex("#2c3a48"), smoothstep(0.62, 0.85, vein) * 0.35);
    const b = 0.92 + fbm(u, v, 2, 2, 2, 911) * 0.14;
    return [c[0] * b, c[1] * b, c[2] * b, 1];
  });
  const m = w * 0.045;
  const rect = (inset) => [
    [inset, inset + 8],
    [inset + 12, inset],
    [w - inset - 12, inset],
    [w - inset, inset + 8],
    [w - inset, h - inset - 8],
    [w - inset - 12, h - inset],
    [inset + 12, h - inset],
    [inset, h - inset - 8],
    [inset, inset + 8]
  ];
  R.polyline(rect(m), 6, gold, 0.95);
  R.polyline(rect(m + 14), 2.4, hex("#8a6a3a"), 0.9);
  const corners = [
    [1, 1, m + 34, m + 34],
    [-1, 1, w - m - 34, m + 34],
    [1, -1, m + 34, h - m - 34],
    [-1, -1, w - m - 34, h - m - 34]
  ];
  for (const [sx, sy, px, py] of corners) {
    R.ring(px, py, 22, 3.2, gold, 0.85);
    R.ring(px + sx * 4, py + sy * 4, 12, 2.6, gold, 0.7);
    R.disc(px, py, 4, gold, 0.95, 1);
    R.polyline(
      [
        [px + sx * 22, py],
        [px + sx * 46, py],
        [px + sx * 58, py + sy * 12],
        [px + sx * 58, py + sy * 34]
      ],
      3.2,
      gold,
      0.8
    );
    R.polyline(
      [
        [px, py + sy * 22],
        [px, py + sy * 46],
        [px + sx * 12, py + sy * 58],
        [px + sx * 34, py + sy * 58]
      ],
      3.2,
      gold,
      0.8
    );
  }
  R.ring(w * 0.5, m + 4, 16, 3, gold, 0.9);
  R.ring(w * 0.5 - 22, m + 10, 10, 2.6, gold, 0.75);
  R.ring(w * 0.5 + 22, m + 10, 10, 2.6, gold, 0.75);
  R.disc(w * 0.5, m + 4, 5, hex("#e8cc8a"), 0.95, 1);
  for (let k = 0; k < 26; k++) {
    const x = hash2(k, 3, 921) * w;
    const y = hash2(k, 5, 921) * h;
    R.line(x, y, x + 26, y - 14, 1.4, [90, 110, 130], 0.12);
  }
  R.glow(w * 0.5, h * 0.5, w * 0.46, [90, 120, 150], 0.16, 2.2);
}
function paintUiButton(R) {
  const { w, h } = R;
  const jade = hex("#2e6f6a");
  const jadeL = hex("#4f9a92");
  const gold = hex("#d0a850");
  const cut = h * 0.22;
  const pts = [
    [cut, 6],
    [w - cut, 6],
    [w - 6, cut],
    [w - 6, h - cut],
    [w - cut, h - 6],
    [cut, h - 6],
    [6, h - cut],
    [6, cut]
  ];
  R.glow(w * 0.5, h * 0.5, w * 0.6, [80, 160, 150], 0.2, 2);
  R.poly(pts, jade, 1);
  for (let y = 6; y < h - 6; y++) {
    const t = (y - 6) / (h - 12);
    const a = t < 0.5 ? (0.5 - t) * 0.5 : (t - 0.5) * 0.45;
    const col = t < 0.5 ? jadeL : hex("#163c3a");
    for (let x = 8; x < w - 8; x++) R.blend(x, y, col[0], col[1], col[2], a * 0.6);
  }
  R.ellipse(w * 0.5, h * 0.32, w * 0.34, h * 0.14, 0, [200, 250, 240], 0.18, 14);
  for (let k = 0; k < 6; k++) {
    const x = w * (0.18 + hash2(k, 3, 931) * 0.64);
    const y = h * (0.25 + hash2(k, 5, 931) * 0.5);
    R.polyline(
      [
        [x, y],
        [x + 18, y - 8],
        [x + 34, y + 2]
      ],
      2,
      [170, 230, 220],
      0.22
    );
  }
  R.polyline([...pts, pts[0]], 5, gold, 0.95);
  const inner = pts.map(([x, y]) => [w * 0.5 + (x - w * 0.5) * 0.9, h * 0.5 + (y - h * 0.5) * 0.72]);
  R.polyline([...inner, inner[0]], 2.2, hex("#f0d890"), 0.7);
  for (const sx of [w * 0.14, w * 0.86]) {
    R.rotRect(sx, h * 0.5, 16, 16, Math.PI / 4, gold, 0.95);
    R.rotRect(sx, h * 0.5, 7, 7, Math.PI / 4, hex("#8fe0d0"), 0.9);
  }
  R.ellipse(w * 0.5, h - 4, w * 0.36, 5, 0, [10, 30, 30], 0.4, 3);
}
const SPRITE_PAINTERS = {
  portrait_hero: paintPortraitHero,
  portrait_sect_master: paintPortraitSectMaster,
  portrait_merchant: paintPortraitMerchant,
  beast_wolf: paintBeastWolf,
  beast_tiger: paintBeastTiger,
  beast_tortoise: paintBeastTortoise,
  beast_crane: paintBeastCrane,
  icon_pill: paintIconPill,
  icon_talisman: paintIconTalisman,
  icon_sword: paintIconSword,
  rune_array: paintRuneArray,
  rune_talisman: paintRuneTalisman,
  ui_panel: paintUiPanel,
  ui_button: paintUiButton
};
function hasSpritePainter(key) {
  return key in SPRITE_PAINTERS;
}
function paintSprite(key, w, h) {
  const fn = SPRITE_PAINTERS[key];
  if (!fn) return null;
  const R = new Raster(w, h);
  fn(R);
  return R;
}
export {
  Raster,
  hasSpritePainter,
  paintSprite
};
