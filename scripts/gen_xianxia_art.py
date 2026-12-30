#!/usr/bin/env python3
"""《万劫问仙》修仙像素美术生成器（纯原创，PIL 绘制，最近邻硬边像素风）

运行：python scripts/gen_xianxia_art.py
输出：public/assets/pixel/xianxia/*.png
"""
import math
import os
import random

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'pixel', 'xianxia')
os.makedirs(OUT, exist_ok=True)

BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Canvas:
    """逻辑分辨率像素画布，保存时按整数倍最近邻放大。"""

    def __init__(self, w, h, bg=(0, 0, 0, 0)):
        self.w = w
        self.h = h
        self.img = Image.new('RGBA', (w, h), bg)
        self.px = self.img.load()

    def put(self, x, y, c, a=1.0):
        if 0 <= x < self.w and 0 <= y < self.h:
            if len(c) == 3:
                c = (c[0], c[1], c[2], 255)
            if a >= 1.0:
                self.px[x, y] = c
            elif a > 0:
                r, g, b, ba = self.px[x, y]
                na = a + (ba / 255.0) * (1 - a)
                if na <= 0:
                    return
                nr = int((c[0] * a + r * (ba / 255.0) * (1 - a)) / na)
                ng = int((c[1] * a + g * (ba / 255.0) * (1 - a)) / na)
                nb = int((c[2] * a + b * (ba / 255.0) * (1 - a)) / na)
                self.px[x, y] = (nr, ng, nb, int(na * 255))

    def rect(self, x, y, w, h, c, a=1.0):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.put(xx, yy, c, a)

    def hline(self, x0, x1, y, c, a=1.0):
        if x1 < x0:
            x0, x1 = x1, x0
        for x in range(x0, x1 + 1):
            self.put(x, y, c, a)

    def vline(self, x, y0, y1, c, a=1.0):
        if y1 < y0:
            y0, y1 = y1, y0
        for y in range(y0, y1 + 1):
            self.put(x, y, c, a)

    def line(self, x0, y0, x1, y1, c, a=1.0):
        """Bresenham 直线（像素硬边，坐标先取整防浮点死循环）"""
        x0, y0, x1, y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
        dx = abs(x1 - x0)
        dy = abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx - dy
        while True:
            self.put(x0, y0, c, a)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 > -dy:
                err -= dy
                x0 += sx
            if e2 < dx:
                err += dx
                y0 += sy

    def thick_line(self, x0, y0, x1, y1, c, width=2, a=1.0):
        for ox in range(width):
            for oy in range(width):
                self.line(x0 + ox, y0 + oy, x1 + ox, y1 + oy, c, a)

    def circle(self, cx, cy, r, c, a=1.0):
        rr = r * r
        for y in range(int(cy - r) - 1, int(cy + r) + 2):
            for x in range(int(cx - r) - 1, int(cx + r) + 2):
                if (x - cx) ** 2 + (y - cy) ** 2 <= rr:
                    self.put(x, y, c, a)

    def ellipse(self, cx, cy, rx, ry, c, a=1.0):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1:
                    self.put(x, y, c, a)

    def poly(self, pts, c, a=1.0):
        """逐行扫描多边形填充（支持凹多边形）"""
        ys = [p[1] for p in pts]
        y0 = max(0, int(math.floor(min(ys))))
        y1 = min(self.h - 1, int(math.ceil(max(ys))))
        n = len(pts)
        for y in range(y0, y1 + 1):
            xs = []
            yc = y + 0.5
            for i in range(n):
                xa, ya = pts[i]
                xb, yb = pts[(i + 1) % n]
                if ya == yb:
                    continue
                if (ya <= yc < yb) or (yb <= yc < ya):
                    t = (yc - ya) / (yb - ya)
                    xs.append(xa + (xb - xa) * t)
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(int(round(xs[i])), int(round(xs[i + 1])) + 1):
                    self.put(x, y, c, a)

    def dither(self, x0, y0, x1, y1, c, a=1.0, density=0.5, scale=1):
        """Bayer 有序抖动填充"""
        for y in range(y0, y1):
            for x in range(x0, x1):
                if (x % scale == 0 or scale == 1) and (y % scale == 0 or scale == 1):
                    th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                    if th < density:
                        self.put(x, y, c, a)

    def vgradient(self, x0, y0, x1, y1, top, bottom, dither_steps=True):
        """垂直渐变（中间用抖动过渡，避免色带生硬）"""
        h = y1 - y0
        for y in range(y0, y1):
            t = (y - y0) / max(1, h - 1)
            c = lerp(top, bottom, t)
            row_t = (y + 0.5) / max(1, h)
            c2 = lerp(top, bottom, min(1, row_t + 0.08))
            for x in range(x0, x1):
                if dither_steps and (BAYER4[y % 4][x % 4] / 16.0) < ((row_t * 8) % 1.0) * 0.6:
                    self.put(x, y, c2)
                else:
                    self.put(x, y, c)

    def glow(self, cx, cy, r, c, strength=0.35, steps=6):
        """径向柔光（抖动环，像素感）"""
        for i in range(steps, 0, -1):
            rad = r * i / steps
            a = strength * (1 - (i - 1) / steps) * 0.6
            dens = (1 - i / (steps + 1)) * 0.9
            for y in range(int(cy - rad), int(cy + rad) + 1):
                for x in range(int(cx - rad), int(cx + rad) + 1):
                    d = math.hypot(x - cx, y - cy)
                    if d <= rad:
                        th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                        if th < dens * (1 - d / rad) + 0.05:
                            self.put(x, y, c, a)

    def save(self, name, scale=2):
        if scale != 1:
            img = self.img.resize((self.w * scale, self.h * scale), Image.NEAREST)
        else:
            img = self.img
        path = os.path.join(OUT, name)
        img.save(path)
        return path


def lerp(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


# ── 通用元素 ──────────────────────────────────────────────

def ridge_profile(w, peaks, base_y, sharp=1.25):
    ys = [float(base_y)] * w
    for (px, py, ls, rs) in peaks:
        for x in range(max(0, int(px - ls)), min(w, int(px + rs) + 1)):
            if x < px:
                t = (px - x) / max(1e-6, ls)
                yy = py + (base_y - py) * (t ** sharp)
            else:
                t = (x - px) / max(1e-6, rs)
                yy = py + (base_y - py) * (t ** sharp)
            if yy < ys[x]:
                ys[x] = yy
    return ys


def draw_mountain(cv, peaks, base_y, body, edge, snow=None, light_dir=1, seed=1, jag=0.0, mist_c=None):
    """按山脊剖面填充山体，带迎光边、雪顶与可选的雾气消隐"""
    rng = random.Random(seed)
    w = cv.w
    ys = ridge_profile(w, peaks, base_y)
    if jag > 0:
        for x in range(w):
            ys[x] += rng.uniform(-jag, jag) * 0.8
    for x in range(w):
        top = int(round(ys[x]))
        if top >= base_y:
            continue
        for y in range(max(0, top), min(cv.h, base_y)):
            depth = y - top
            shade = depth / max(1, base_y - top)
            if depth <= 1:
                cv.put(x, y, edge)
            elif snow is not None and depth <= 5 + (x % 3):
                th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                if th < 0.8 - depth * 0.12:
                    cv.put(x, y, snow)
                else:
                    cv.put(x, y, body)
            elif depth <= 4:
                cv.put(x, y, lerp(edge, body, 0.45))
            else:
                c = lerp(body, edge, 0.25 * shade)
                if mist_c is not None and shade > 0.72:
                    th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                    if th < (shade - 0.72) / 0.28:
                        c = lerp(body, mist_c, 0.7)
                cv.put(x, y, c)


def draw_cloud_band(cv, y_top, y_bot, c_hi, c_mid, c_lo, seed=3, alpha_hi=0.95, fade_bottom=True, x0=0, x1=None):
    """云海带：顶部起伏云团，底部渐隐抖动"""
    rng = random.Random(seed)
    if x1 is None:
        x1 = cv.w
    h = y_bot - y_top
    # 低频起伏
    phase = rng.random() * 6.28
    bumps = [(rng.randint(x0, x1), rng.randint(2, max(3, h // 2)), rng.randint(8, 26)) for _ in range(max(4, (x1 - x0) // 30))]
    for x in range(x0, x1):
        wave = int((math.sin(x * 0.05 + phase) + 1) * h * 0.18)
        for (bx, by, br) in bumps:
            dx = abs(x - bx)
            if dx < br:
                wave += int((1 - dx / br) * by)
        top = y_top - wave
        for y in range(max(0, top), min(cv.h, y_bot)):
            d = y - top
            if d < 2:
                cv.put(x, y, c_hi, alpha_hi)
            elif d < 5:
                th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                cv.put(x, y, c_hi if th < 0.55 else c_mid, alpha_hi)
            elif d < h * 0.55:
                th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                cv.put(x, y, c_mid if th < 0.72 else c_lo, alpha_hi * 0.95)
            else:
                if fade_bottom:
                    k = (y - (top + h * 0.55)) / max(1, y_bot - (top + h * 0.55))
                    if (BAYER4[y % 4][x % 4] + 0.5) / 16.0 < 0.82 * (1 - k):
                        cv.put(x, y, c_lo, alpha_hi * 0.9)
                else:
                    th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                    if th < 0.5:
                        cv.put(x, y, c_lo, alpha_hi * 0.95)


def draw_stars(cv, region, count, seed=7, colors=None):
    rng = random.Random(seed)
    x0, y0, x1, y1 = region
    cols = colors or [(214, 228, 255), (255, 246, 214), (170, 200, 255), (255, 220, 170)]
    for i in range(count):
        x = rng.randint(x0, x1)
        y = rng.randint(y0, y1)
        c = rng.choice(cols)
        a = rng.uniform(0.35, 1.0)
        cv.put(x, y, c, a)
        if rng.random() < 0.14:
            cv.put(x - 1, y, c, a * 0.5)
            cv.put(x + 1, y, c, a * 0.5)
            cv.put(x, y - 1, c, a * 0.5)
            cv.put(x, y + 1, c, a * 0.5)
        if rng.random() < 0.05:
            cv.vline(x, y - 2, y + 2, c, a * 0.35)
            cv.hline(x - 2, x + 2, y, c, a * 0.35)


def draw_moon(cv, cx, cy, r, core=(255, 244, 212), edge=(226, 196, 128), halo=(186, 206, 255)):
    # 光晕
    cv.glow(cx, cy, r * 3.4, halo, strength=0.30, steps=8)
    cv.glow(cx, cy, r * 1.9, (255, 232, 170), strength=0.35, steps=4)
    # 月体
    cv.circle(cx, cy, r, edge)
    cv.circle(cx - r * 0.12, cy - r * 0.12, r * 0.9, core)
    # 环形山（低对比）
    for (dx, dy, rr) in [(-0.35, -0.3, 0.20), (0.3, 0.15, 0.26), (-0.1, 0.45, 0.14), (0.45, -0.4, 0.11)]:
        cv.circle(cx + dx * r, cy + dy * r, r * rr, lerp(core, edge, 0.45))
        cv.circle(cx + dx * r - 1, cy + dy * r - 1, r * rr * 0.72, core)
    # 月牙暗部（右侧冷影）
    for y in range(int(cy - r), int(cy + r) + 1):
        for x in range(int(cx - r), int(cx + r) + 1):
            d = math.hypot(x - cx, y - cy)
            if d <= r and (x - cx) * 0.9 + (y - cy) * 0.35 > r * 0.62:
                cv.put(x, y, lerp(core, (110, 140, 200), 0.45), 0.55)


def draw_pine(cv, x, base_y, h, c=(8, 18, 34), hi=(24, 44, 66)):
    """松树剪影：主干 + 三层伞盖"""
    cv.vline(x, base_y - h, base_y, c)
    for i in range(4):
        yy = base_y - h * (0.45 + i * 0.16)
        half = int(h * (0.42 - i * 0.07))
        cv.poly([(x - half, yy + 6), (x - half * 0.5, yy - 4), (x, yy - 8), (x + half * 0.5, yy - 4), (x + half, yy + 6), (x, yy + 3)], c)
        cv.hline(x - half // 2, x + half // 2, int(yy - 2), hi, 0.6)


def draw_pavilion(cv, cx, base_y, scale=1.0, c=(12, 20, 36), hi=(38, 58, 92), lit=(248, 196, 86)):
    """山巅楼阁剪影（飞檐 + 窗灯）"""
    w = int(18 * scale)
    body_h = int(8 * scale)
    roof_w = int(28 * scale)
    cv.rect(cx - w // 2, base_y - body_h, w, body_h, c)
    # 飞檐屋顶（两层）
    cv.poly([(cx - roof_w // 2, base_y - body_h), (cx - roof_w // 2 + int(4 * scale), base_y - body_h - int(5 * scale)), (cx, base_y - body_h - int(9 * scale)), (cx + roof_w // 2 - int(4 * scale), base_y - body_h - int(5 * scale)), (cx + roof_w // 2, base_y - body_h), (cx + roof_w // 2 - int(3 * scale), base_y - body_h + int(1.5 * scale)), (cx - roof_w // 2 + int(3 * scale), base_y - body_h + int(1.5 * scale))], c)
    cv.hline(cx - roof_w // 2 + 2, cx + roof_w // 2 - 2, base_y - body_h - 1, hi, 0.8)
    # 二层小阁
    cv.rect(cx - int(w * 0.28), base_y - body_h - int(9 * scale), int(w * 0.56), int(5 * scale), c)
    cv.poly([(cx - int(w * 0.55), base_y - body_h - int(9 * scale)), (cx, base_y - body_h - int(14 * scale)), (cx + int(w * 0.55), base_y - body_h - int(9 * scale))], c)
    cv.hline(cx - int(w * 0.3), cx + int(w * 0.3), base_y - body_h - int(10 * scale), hi, 0.7)
    # 窗灯
    cv.put(cx - int(w * 0.22), base_y - int(body_h * 0.6), lit, 0.9)
    cv.put(cx + int(w * 0.15), base_y - int(body_h * 0.6), lit, 0.9)
    cv.put(cx, base_y - body_h - int(11 * scale), lit, 0.75)


def draw_waterfall(cv, x, y0, y1, width=3, c=(130, 210, 220), c2=(206, 246, 255), mist=(190, 220, 240)):
    for i in range(width):
        for y in range(y0, y1):
            jitter = int(math.sin(y * 0.35 + i * 2.1) * 1.2)
            xx = x + i + jitter
            if (y + i) % 5 == 0:
                cv.put(xx, y, c2, 0.95)
            else:
                cv.put(xx, y, c, 0.85)
    # 瀑底水雾
    cv.glow(x + width // 2, y1, 12, mist, 0.4, 5)


def draw_crane(cv, x, y, size=1, c=(235, 242, 255)):
    """飞鹤：简单 V 形翅"""
    for i in range(size + 2):
        cv.put(x - i, y - int(i * 0.5), c, 0.9)
        cv.put(x + i, y - int(i * 0.5), c, 0.9)
        if i < size:
            cv.put(x - i, y - int(i * 0.5) + 1, c, 0.7)
            cv.put(x + i, y - int(i * 0.5) + 1, c, 0.7)


def draw_sword_light(cv, x0, y0, x1, y1, c=(140, 230, 255), core=(236, 250, 255)):
    """飞剑流光：斜向长拖尾"""
    cv.line(x0, y0, x1, y1, c, 0.35)
    cv.thick_line((x0 + x1) // 2, (y0 + y1) // 2, x1, y1, c, 2, 0.55)
    cv.line((x0 * 2 + x1) // 3, (y0 * 2 + y1) // 3, x1, y1, core, 0.95)
    # 剑锷/光点
    cv.circle(x1, y1, 2, core, 1.0)
    cv.glow(x1, y1, 10, c, 0.35, 4)


def draw_cultivator(cv, cx, foot_y, h, robe=(30, 48, 84), robe_hi=(88, 120, 180), sash=(232, 190, 92), hair=(12, 14, 24), glow=(120, 230, 255), sword=True):
    """崖边修士剪影：长袍、发髻、负剑，带灵气微光"""
    head_r = max(2, int(h * 0.10))
    head_y = foot_y - h + head_r
    # 长袍（上窄下宽）
    top_w = max(3, int(h * 0.20))
    hem_w = max(6, int(h * 0.42))
    cv.poly([(cx - top_w, head_y + head_r + 1), (cx + top_w, head_y + head_r + 1), (cx + hem_w, foot_y), (cx + hem_w - 2, foot_y + 1), (cx - hem_w + 2, foot_y + 1), (cx - hem_w, foot_y)], robe)
    # 迎光边
    cv.line(cx + top_w - 1, head_y + head_r + 1, cx + hem_w - 1, foot_y, robe_hi, 0.85)
    cv.line(cx - top_w + 1, head_y + head_r + 2, cx - hem_w + 2, foot_y - 1, robe_hi, 0.35)
    # 腰带
    wy = int(head_y + head_r + (foot_y - head_y) * 0.42)
    cv.hline(cx - top_w - 1, cx + top_w + 1, wy, sash, 0.95)
    cv.vline(cx, wy + 1, wy + max(3, int(h * 0.18)), sash, 0.8)
    # 头 + 发髻
    cv.circle(cx, head_y, head_r, (214, 196, 170))
    cv.circle(cx, head_y - head_r - 1, max(1, head_r - 1), hair)
    cv.hline(cx - head_r, cx + head_r, head_y - 1, hair, 0.95)
    # 剑（负于背或斜指）
    if sword:
        cv.line(cx - top_w - 2, head_y - 2, cx - hem_w - 3, foot_y - h * 0.32, glow, 0.9)
        cv.line(cx - top_w - 1, head_y - 2, cx - hem_w - 2, foot_y - h * 0.32, (230, 250, 255), 0.8)
        cv.put(cx - top_w - 2, head_y - 1, sash, 1.0)
    # 灵气微光
    cv.glow(cx, foot_y - h * 0.55, max(6, h * 0.5), glow, 0.16, 4)


def vignette(cv, strength=0.55, c=(3, 5, 12)):
    w, h = cv.w, cv.h
    for y in range(h):
        for x in range(w):
            dx = (x / w - 0.5) * 2
            dy = (y / h - 0.5) * 2
            d = min(1.0, math.sqrt(dx * dx * 0.85 + dy * dy * 0.85))
            if d > 0.62:
                a = ((d - 0.62) / 0.38) ** 1.6 * strength
                cv.put(x, y, c, a)


def draw_mist(cv, y0, y1, c=(150, 185, 225), seed=5, alpha=0.35, x0=0, x1=None):
    rng = random.Random(seed)
    if x1 is None:
        x1 = cv.w
    for i in range(7):
        cy = rng.randint(y0, y1)
        cx = rng.randint(x0 - 40, x1)
        rx = rng.randint(40, 110)
        ry = rng.randint(4, 12)
        for y in range(cy - ry, cy + ry):
            for x in range(cx - rx, cx + rx):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1:
                    th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                    if th < 0.42:
                        cv.put(x, y, c, alpha)


def draw_stairs(cv, cx, y_bottom, y_top, half_bottom, half_top, c_stone=(56, 76, 110), c_hi=(110, 140, 190), c_glow=(110, 220, 230), glow_a=0.5):
    """山门石阶（自下而上收窄），中间带阵纹微光"""
    steps = max(4, int((y_bottom - y_top) / 4))
    for i in range(steps):
        t = i / (steps - 1)
        y = int(y_bottom + (y_top - y_bottom) * t)
        hw = int(half_bottom + (half_top - half_bottom) * t)
        cv.hline(cx - hw, cx + hw, y, c_stone)
        cv.hline(cx - hw, cx + hw, y - 1, c_hi, 0.55)
        if i % 3 == 0:
            cv.hline(cx - hw + 2, cx + hw - 2, y, c_glow, glow_a)


# ═══════════════════════════════════════════════════════════
# 1. 主背景：万丈仙山 · 云海 · 星穹
# ═══════════════════════════════════════════════════════════

def gen_bg_xian_mountain():
    W, H = 640, 360
    cv = Canvas(W, H)
    cv.vgradient(0, 0, W, H, hexc('#04060f'), hexc('#16264a'))
    # 星穹
    draw_stars(cv, (0, 0, W, 190), 260, seed=11)
    # 天穹极光带
    for x in range(W):
        t = x / W
        yb = 74 + int(math.sin(t * 6.2 + 1.0) * 16 + math.sin(t * 13.0) * 6)
        for y in range(yb - 8, yb + 12):
            th = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
            if th < 0.20 * (1 - abs(y - yb) / 16):
                cv.put(x, y, (110, 200, 220), 0.55)
    # 月
    draw_moon(cv, 472, 70, 24)

    # 远山（三层，越远越淡）
    draw_mountain(
        cv,
        [(60, 150, 70, 90), (150, 126, 60, 80), (330, 132, 80, 95), (560, 148, 80, 100), (620, 160, 60, 80)],
        260, hexc('#1c2c50'), hexc('#314a7c'), snow=hexc('#8ea8d6'), seed=21, jag=0.6,
    )
    draw_cloud_band(cv, 196, 246, hexc('#c9dcfa'), hexc('#8da8d8'), hexc('#4c6596'), seed=31, alpha_hi=0.9)

    # 中景：主峰（万丈仙山） + 左右次峰
    main_peaks = [
        (214, 42, 74, 96),
        (282, 86, 56, 74),
        (152, 104, 52, 64),
        (404, 128, 80, 96),
        (520, 150, 60, 70),
    ]
    draw_mountain(cv, main_peaks, 300, hexc('#12203c'), hexc('#3a568a'), snow=hexc('#c2d2ee'), seed=41, jag=1.0)
    # 主峰迎光纹理（右侧月光）
    rng = random.Random(42)
    for i in range(26):
        x = rng.randint(160, 310)
        y0 = rng.randint(70, 220)
        cv.line(x, y0, x + rng.randint(-6, 10), y0 + rng.randint(10, 34), hexc('#25406e'), 0.6)
    # 山间瀑布
    draw_waterfall(cv, 232, 118, 250, width=3)
    draw_waterfall(cv, 250, 150, 248, width=2)
    draw_sword_light(cv, 380, 40, 442, 112, hexc('#8fe6ff'))
    draw_sword_light(cv, 90, 54, 132, 104, hexc('#e8b64c'), hexc('#fff2c8'))

    # 云海（中景两层，盖住山脚）
    draw_cloud_band(cv, 236, 300, hexc('#e6f0ff'), hexc('#9cb6e2'), hexc('#546d9c'), seed=51, alpha_hi=0.95)
    draw_cloud_band(cv, 266, 336, hexc('#f2f7ff'), hexc('#a8c1ea'), hexc('#5d77a6'), seed=55, alpha_hi=0.95)

    # 浮空仙峰（倒锥 + 瀑布 + 楼阁）
    for (fx, fy, fw, sc) in [(452, 150, 26, 0.8), (548, 190, 20, 0.62), (94, 172, 18, 0.55)]:
        cv.poly([(fx - fw, fy), (fx + fw, fy), (fx + fw * 0.45, fy + 14 * sc + 8), (fx, fy + 26 * sc + 10), (fx - fw * 0.4, fy + 12 * sc + 8)], hexc('#162846'))
        cv.hline(fx - fw, fx + fw, fy, hexc('#35507f'))
        cv.hline(fx - fw + 2, fx + fw - 2, fy + 1, hexc('#1d3054'))
        # 顶面草/雪 + 楼阁
        cv.hline(fx - fw + 2, fx + fw - 2, fy - 1, hexc('#8fb2d8'), 0.9)
        draw_pavilion(cv, fx, fy - 1, sc * 0.9)
        draw_waterfall(cv, fx + int(fw * 0.4), fy + 2, fy + 26, width=2, c=(120, 200, 220))
        cv.glow(fx, fy + 30, 22, hexc('#9cc8ee'), 0.30, 5)

    # 主峰山门楼阁（云海之上）
    draw_pavilion(cv, 214, 58, 1.25)
    cv.glow(214, 56, 26, hexc('#ffd88a'), 0.28, 5)
    # 断崖 + 崖边修士（主峰前）
    cv.poly([(120, 300), (150, 262), (188, 258), (202, 276), (246, 290), (260, 300)], hexc('#0d172c'))
    cv.hline(150, 186, 262, hexc('#35507f'), 0.7)
    draw_pine(cv, 140, 276, 26)
    draw_cultivator(cv, 176, 268, 30)

    # 飞鹤
    for (x, y, s) in [(354, 120, 2), (368, 130, 1), (344, 134, 1), (584, 108, 1)]:
        draw_crane(cv, x, y, s)

    # 前景：暗山脊 + 松林剪影
    draw_mountain(
        cv,
        [(0, 300, 40, 70), (80, 286, 50, 64), (150, 306, 40, 60), (520, 292, 60, 80), (620, 276, 60, 70)],
        360, hexc('#070d1c'), hexc('#1a2c4c'), seed=61, jag=0.4,
    )
    for (px, ph) in [(34, 26), (52, 20), (88, 30), (600, 28), (574, 22), (628, 24)]:
        draw_pine(cv, px, 346, ph)
    draw_mist(cv, 300, 352, hexc('#5c78a8'), seed=71, alpha=0.28)
    vignette(cv, 0.45)
    cv.save('bg_xian_mountain.png', 2)


# ═══════════════════════════════════════════════════════════
# 2. 宗门山门背景
# ═══════════════════════════════════════════════════════════

def gen_bg_sect_gate():
    W, H = 640, 360
    cv = Canvas(W, H)
    cv.vgradient(0, 0, W, H, hexc('#050812'), hexc('#1a2a4e'))
    draw_stars(cv, (0, 0, W, 170), 220, seed=12)
    draw_moon(cv, 110, 70, 20)

    # 远峰
    draw_mountain(cv, [(420, 110, 90, 110), (560, 140, 70, 80), (300, 150, 50, 70)], 250, hexc('#1b2c50'), hexc('#324d80'), snow=hexc('#93aedb'), seed=22, jag=0.7)
    draw_cloud_band(cv, 186, 240, hexc('#d4e3fc'), hexc('#90abd9'), hexc('#4d6696'), seed=32)

    # 主山体（宗门所在山峰）
    draw_mountain(cv, [(340, 60, 130, 150), (200, 130, 80, 90), (500, 120, 90, 100)], 300, hexc('#111e38'), hexc('#324e80'), snow=hexc('#b7c9e8'), seed=43, jag=0.9)

    # 山门台阶
    draw_stairs(cv, 320, 300, 178, 104, 26, c_stone=hexc('#2c3e60'), c_hi=hexc('#7c9ccc'), c_glow=hexc('#67e0e0'), glow_a=0.55)

    # 山门牌楼：两根巨柱 + 三重飞檐
    gate_y = 150
    for sx in (-38, 38):
        cv.rect(320 + sx - 5, gate_y, 10, 58, hexc('#1a2740'))
        cv.vline(320 + sx - 5, gate_y, gate_y + 57, hexc('#4f6ea4'), 0.85)
        cv.vline(320 + sx + 4, gate_y, gate_y + 57, hexc('#0d1528'), 0.9)
        cv.hline(320 + sx - 6, 320 + sx + 6, gate_y + 56, hexc('#6f8fc2'), 0.8)
    for i, (ry, rw) in enumerate([(gate_y, 132), (gate_y - 18, 104), (gate_y - 34, 74)]):
        cv.poly([
            (320 - rw // 2, ry), (320 - rw // 2 + 14, ry - 8), (320, ry - 16), (320 + rw // 2 - 14, ry - 8), (320 + rw // 2, ry),
            (320 + rw // 2 - 8, ry + 4), (320 - rw // 2 + 8, ry + 4),
        ], hexc('#142138'))
        cv.hline(320 - rw // 2 + 8, 320 + rw // 2 - 8, ry - 2, hexc('#5b7bb2'), 0.85)
        cv.hline(320 - rw // 2 + 14, 320 + rw // 2 - 14, ry - 7, hexc('#38547f'), 0.8)
        if i == 0:
            # 匾额
            cv.rect(320 - 26, ry + 8, 52, 18, hexc('#2a1512'))
            cv.hline(320 - 26, 320 + 25, ry + 8, hexc('#e8b64c'), 0.95)
            cv.hline(320 - 26, 320 + 25, ry + 25, hexc('#e8b64c'), 0.95)
            cv.vline(320 - 26, ry + 8, ry + 25, hexc('#e8b64c'), 0.95)
            cv.vline(320 + 25, ry + 8, ry + 25, hexc('#e8b64c'), 0.95)
            # 匾额「道」纹（像素笔画）
            cv.hline(317, 322, ry + 12, hexc('#f2c14e'))
            cv.hline(315, 324, ry + 15, hexc('#f2c14e'))
            cv.hline(318, 321, ry + 18, hexc('#f2c14e'))
            cv.hline(311, 312, ry + 23, hexc('#f2c14e'))
            cv.rect(316, ry + 20, 2, 4, hexc('#f2c14e'))
            cv.hline(324, 329, ry + 21, hexc('#f2c14e'))
            cv.vline(331, ry + 12, ry + 22, hexc('#f2c14e'))

    # 灯笼（挂于门柱）
    for sx in (-52, 52):
        cv.vline(320 + sx, gate_y + 26, gate_y + 32, hexc('#e8b64c'), 0.8)
        cv.rect(320 + sx - 3, gate_y + 32, 7, 9, hexc('#d9534f'))
        cv.hline(320 + sx - 2, 320 + sx + 2, gate_y + 34, hexc('#ffd98a'), 0.9)
        cv.glow(320 + sx, gate_y + 36, 13, hexc('#ffb45c'), 0.35, 5)

    # 台基云海
    draw_cloud_band(cv, 278, 330, hexc('#e2edff'), hexc('#9ab4e2'), hexc('#526b9a'), seed=53, alpha_hi=0.92)

    # 两侧松枝与灯笼串
    draw_pine(cv, 64, 340, 70, c=(7, 14, 28), hi=(22, 40, 62))
    draw_pine(cv, 590, 340, 64, c=(7, 14, 28), hi=(22, 40, 62))
    draw_pine(cv, 132, 316, 40, c=(9, 18, 34), hi=(26, 46, 70))

    # 台阶两侧的弟子剪影
    draw_cultivator(cv, 250, 268, 22, sword=False)
    draw_cultivator(cv, 392, 260, 20, sword=False)

    draw_mist(cv, 300, 355, hexc('#5f7cad'), seed=73, alpha=0.25)
    vignette(cv, 0.5)
    cv.save('bg_sect_gate.png', 2)


# ═══════════════════════════════════════════════════════════
# 3. 山巅斗法背景
# ═══════════════════════════════════════════════════════════

def gen_bg_combat_peak():
    W, H = 640, 360
    cv = Canvas(W, H)
    cv.vgradient(0, 0, W, H, hexc('#0a0710'), hexc('#241a3a'))
    draw_stars(cv, (0, 0, W, 150), 140, seed=13, colors=[(214, 228, 255), (255, 220, 200), (170, 190, 255)])
    # 血月
    draw_moon(cv, 320, 66, 22, core=(255, 214, 190), edge=(200, 110, 90), halo=(200, 120, 110))
    # 雷云
    draw_cloud_band(cv, 96, 150, hexc('#6a5a9e'), hexc('#43356c'), hexc('#271f44'), seed=14, alpha_hi=0.9)

    # 远山
    draw_mountain(cv, [(90, 150, 80, 90), (560, 150, 80, 90), (200, 190, 50, 60), (450, 188, 50, 60)], 260, hexc('#1b1a36'), hexc('#343059'), snow=hexc('#8f8fc0'), seed=24, jag=0.6)

    # 云海
    draw_cloud_band(cv, 230, 300, hexc('#8f8cc2'), hexc('#5c5a8e'), hexc('#35335c'), seed=54, alpha_hi=0.9)

    # 左右斗法石台
    cv.poly([(0, 300), (0, 224), (90, 214), (250, 214), (282, 232), (296, 268), (300, 300)], hexc('#121328'))
    cv.hline(90, 250, 215, hexc('#5a5c9e'), 0.9)
    cv.hline(92, 250, 216, hexc('#2e3058'), 0.9)
    cv.poly([(340, 300), (338, 250), (360, 222), (400, 212), (560, 212), (640, 222), (640, 300)], hexc('#121328'))
    cv.hline(400, 562, 213, hexc('#5a5c9e'), 0.9)
    cv.hline(402, 560, 214, hexc('#2e3058'), 0.9)

    # 石台阵纹
    for (cx, cy) in [(170, 232), (486, 232)]:
        for r in (22, 16):
            for ang in range(0, 360, 6):
                x = cx + int(math.cos(math.radians(ang)) * r)
                y = cy + int(math.sin(math.radians(ang)) * r * 0.28)
                cv.put(x, y, hexc('#6fe6d6'), 0.75 if r == 22 else 0.45)
        # 斜置符文点
        for i in range(6):
            cv.put(cx - 18 + i * 7, cy - 2 + (i % 2) * 3, hexc('#9ef0e6'), 0.8)

    # 双方修士剪影：左持剑青锋，右合掌紫焰
    draw_cultivator(cv, 156, 226, 46, robe=(20, 34, 64), robe_hi=(90, 130, 200), sash=(110, 220, 230), glow=(120, 230, 255), sword=True)
    draw_cultivator(cv, 500, 226, 46, robe=(40, 20, 52), robe_hi=(150, 100, 190), sash=(232, 150, 90), glow=(210, 120, 255), sword=False)
    # 剑光 / 法印
    cv.line(196, 186, 300, 164, hexc('#9ef0ff'), 0.55)
    cv.line(206, 184, 300, 164, hexc('#e8fbff'), 0.95)
    cv.glow(300, 164, 18, hexc('#9ef0ff'), 0.35, 5)
    cv.glow(468, 176, 16, hexc('#d98cff'), 0.35, 5)
    for a in range(0, 360, 30):
        cv.put(468 + int(math.cos(math.radians(a)) * 9), 176 + int(math.sin(math.radians(a)) * 9), hexc('#f0c8ff'), 0.8)

    # 闪电（像素折线）
    def bolt(x0, y0, x1, y1, col):
        pts = [(x0, y0), (x1, y1)]
        steps = 9
        px, py = x0, y0
        rng = random.Random(x0 * 13 + y0)
        for i in range(steps):
            t = (i + 1) / steps
            nx = int(x0 + (x1 - x0) * t + rng.randint(-16, 16) * (1 - t * 0.4))
            ny = int(y0 + (y1 - y0) * t + rng.randint(-4, 4))
            cv.thick_line(px, py, nx, ny, col, 2, 0.95)
            cv.line(px, py, nx, ny, (240, 250, 255), 1.0)
            px, py = nx, ny
    bolt(320, 20, 360, 130, hexc('#b9a8ff'))
    bolt(280, 10, 250, 110, hexc('#9a8cff'))
    cv.glow(320, 70, 60, hexc('#9a8cff'), 0.25, 6)

    # 飘散灵光
    rng = random.Random(99)
    for i in range(40):
        x = rng.randint(40, 600); y = rng.randint(140, 300)
        cv.put(x, y, rng.choice([hexc('#9ef0ff'), hexc('#f2c14e'), hexc('#d98cff')]), rng.uniform(0.3, 0.85))

    vignette(cv, 0.55)
    cv.save('bg_combat_peak.png', 2)


# ═══════════════════════════════════════════════════════════
# 4. 事件卡插画（128x80 逻辑像素 → 256x160）
# ═══════════════════════════════════════════════════════════

IW, IH = 128, 80


def ev_canvas(top='#05070f', bottom='#182a4c'):
    cv = Canvas(IW, IH)
    cv.vgradient(0, 0, IW, IH, hexc(top), hexc(bottom))
    return cv


def ev_sect_hall():
    cv = ev_canvas('#070b18', '#1d2e54')
    draw_stars(cv, (0, 0, IW, 34), 40, seed=101)
    draw_moon(cv, 102, 16, 8)
    draw_mountain(cv, [(14, 40, 24, 24), (110, 42, 26, 22)], 66, hexc('#13213e'), hexc('#2c4672'), snow=hexc('#8aa6d0'), seed=3, jag=0.6)
    # 大殿
    cv.rect(34, 40, 60, 28, hexc('#1b2438'))
    for x in (38, 50, 64, 78, 88):
        cv.vline(x, 42, 68, hexc('#3a4a68'), 0.9)
    cv.poly([(22, 40), (34, 26), (64, 18), (94, 26), (106, 40), (96, 44), (32, 44)], hexc('#0e1526'))
    cv.hline(30, 98, 38, hexc('#4b6a9e'), 0.9)
    cv.hline(40, 88, 28, hexc('#35507f'), 0.85)
    cv.poly([(42, 28), (64, 16), (86, 28), (82, 32), (46, 32)], hexc('#101a30'))
    cv.hline(48, 80, 26, hexc('#6c8ec4'), 0.75)
    # 匾额
    cv.rect(56, 34, 16, 8, hexc('#2a1512'))
    cv.hline(56, 71, 34, hexc('#e8b64c'))
    cv.hline(56, 71, 41, hexc('#e8b64c'))
    # 门内暖光与台阶
    cv.rect(58, 48, 12, 20, hexc('#f2c14e'), 0.35)
    cv.rect(61, 52, 6, 16, hexc('#ffd88a'), 0.8)
    draw_stairs(cv, 64, 78, 68, 22, 10, c_stone=hexc('#2c3e60'), c_hi=hexc('#7c9ccc'), c_glow=hexc('#67e0e0'), glow_a=0.5)
    for sx in (32, 96):
        cv.rect(sx - 2, 46, 4, 6, hexc('#d9534f'))
        cv.glow(sx, 49, 8, hexc('#ffb45c'), 0.35, 4)
    draw_cultivator(cv, 50, 64, 14, sword=False)
    draw_cultivator(cv, 78, 64, 14, sword=False)
    cv.save('ev_sect_hall.png', 2)


def ev_tomb_ruin():
    cv = ev_canvas('#060812', '#15233f')
    draw_stars(cv, (0, 0, IW, 40), 50, seed=102)
    draw_moon(cv, 26, 14, 7, core=(220, 232, 250), edge=(150, 170, 210))
    # 山崖与墓门
    cv.poly([(0, 80), (0, 26), (20, 18), (52, 22), (80, 30), (108, 24), (128, 32), (128, 80)], hexc('#0f1930'))
    cv.hline(18, 56, 24, hexc('#33507e'), 0.8)
    cv.rect(48, 34, 34, 40, hexc('#080d18'))
    # 拱门
    cv.poly([(52, 74), (52, 50), (65, 40), (78, 50), (78, 74)], hexc('#050810'))
    cv.poly([(56, 74), (56, 52), (65, 44), (74, 52), (74, 74)], hexc('#0d1a2e'))
    cv.hline(56, 74, 52, hexc('#4c709e'), 0.8)
    # 门内幽光
    cv.glow(65, 62, 12, hexc('#67e0d6'), 0.35, 5)
    for i in range(5):
        cv.vline(60 + i * 3, 58 + (i % 2), 70 - (i % 2) * 2, hexc('#6fe6d6'), 0.55)
    # 符文石柱
    for sx in (40, 90):
        cv.rect(sx - 3, 42, 6, 32, hexc('#172540'))
        cv.vline(sx - 3, 42, 73, hexc('#3d5a88'), 0.8)
        for j in range(3):
            cv.put(sx, 48 + j * 8, hexc('#6fe6d6'), 0.85)
            cv.put(sx - 1, 48 + j * 8 + 1, hexc('#6fe6d6'), 0.5)
    # 雾与碎石
    cv.poly([(0, 80), (0, 66), (24, 62), (44, 70), (80, 66), (110, 60), (128, 64), (128, 80)], hexc('#0a1220'))
    draw_mist(cv, 60, 78, hexc('#5f7cad'), seed=103, alpha=0.4)
    for (x, y) in [(34, 70), (96, 68), (110, 74), (28, 74)]:
        cv.rect(x, y, 4, 3, hexc('#22324e'))
        cv.hline(x, x + 3, y, hexc('#44608e'), 0.7)
    draw_cultivator(cv, 34, 78, 15)
    cv.glow(104, 40, 10, hexc('#9ef0ff'), 0.2, 3)
    cv.save('ev_tomb_ruin.png', 2)


def ev_cloud_market():
    cv = ev_canvas('#080a1a', '#22305a')
    draw_stars(cv, (0, 0, IW, 34), 46, seed=104)
    draw_moon(cv, 104, 14, 7)
    draw_cloud_band(cv, 56, 80, hexc('#dce9ff'), hexc('#9ab4e0'), hexc('#546a98'), seed=105, alpha_hi=0.85)
    # 浮岛
    cv.poly([(14, 44), (114, 44), (100, 56), (86, 60), (78, 72), (64, 66), (50, 74), (40, 62), (26, 56)], hexc('#141f3a'))
    cv.hline(14, 114, 44, hexc('#e8b64c'), 0.7)
    cv.hline(16, 112, 45, hexc('#33486e'), 0.9)
    # 摊位与棚架
    for (bx, c1) in [(30, '#b85a4a'), (52, '#4a7fa8'), (74, '#b9852c'), (94, '#6a7fa8')]:
        cv.rect(bx - 6, 30, 12, 10, hexc('#1e2a44'))
        cv.poly([(bx - 9, 30), (bx, 22), (bx + 9, 30)], hexc('#2a3654'))
        cv.hline(bx - 7, bx + 7, 29, hexc(c1), 0.95)
        cv.rect(bx - 5, 35, 10, 4, hexc('#2a3550'))
        cv.put(bx, 27, hexc('#ffd88a'), 0.95)
        cv.glow(bx, 28, 7, hexc('#ffb45c'), 0.28, 4)
    # 灯笼串
    for i in range(7):
        x = 22 + i * 13
        y = 20 + int(math.sin(i * 1.1) * 2)
        cv.put(x, y, hexc('#ffd98a'), 0.95)
        cv.put(x, y + 1, hexc('#d9534f'), 0.8)
    # 虹桥与小径
    for i in range(22):
        x = 26 + i * 3
        y = 42 - int(math.sin(i / 21 * math.pi) * 4)
        cv.put(x, y, hexc('#6fe6d6'), 0.7)
    draw_cultivator(cv, 62, 42, 13, sword=False)
    draw_cultivator(cv, 84, 42, 12, sword=False)
    cv.save('ev_cloud_market.png', 2)


def ev_alchemy_cauldron():
    cv = ev_canvas('#0a0912', '#2a1d2e')
    # 洞府岩壁
    cv.rect(0, 0, IW, IH, hexc('#160f22'))
    cv.poly([(0, 0), (28, 0), (20, 30), (0, 42)], hexc('#0d0a18'))
    cv.poly([(128, 0), (96, 0), (108, 34), (128, 48)], hexc('#0d0a18'))
    # 台面与炉
    cv.rect(0, 66, 128, 14, hexc('#1c1426'))
    cv.hline(0, 127, 66, hexc('#4a3758'), 0.9)
    # 三足丹炉
    cx = 64
    cv.poly([(46, 44), (82, 44), (78, 64), (50, 64)], hexc('#3a2a3a'))
    cv.hline(46, 82, 44, hexc('#b9852c'), 0.95)
    cv.hline(48, 80, 45, hexc('#6a4a54'), 0.9)
    cv.rect(44, 42, 40, 4, hexc('#241a2a'))
    cv.hline(44, 83, 42, hexc('#e8b64c'), 0.9)
    for lx in (50, 64, 78):
        cv.vline(lx, 64, 72, hexc('#241a2a'))
    # 炉盖与烟
    cv.poly([(54, 42), (64, 34), (74, 42)], hexc('#2e2136'))
    cv.circle(64, 32, 2, hexc('#e8b64c'), 0.9)
    rng = random.Random(7)
    for i in range(14):
        x = 64 + int(math.sin(i * 0.9) * (5 + i * 0.5)) + rng.randint(-2, 2)
        y = 26 - i * 1.6
        cv.circle(x, y, max(1.5, 4.5 - i * 0.25), hexc('#8a7aaa'), 0.14 + 0.03 * i)
    # 丹火
    cv.glow(64, 68, 22, hexc('#ff9a3c'), 0.45, 6)
    for i in range(7):
        x = 54 + i * 3
        h = 5 + (i * 37) % 6
        cv.poly([(x - 2, 72), (x, 72 - h), (x + 2, 72)], hexc('#ffb347'), 0.9)
        cv.poly([(x - 1, 72), (x, 72 - h * 0.6), (x + 1, 72)], hexc('#fff2c8'), 0.9)
    # 两侧药架/丹瓶
    for sx in (16, 104):
        cv.rect(sx - 6, 46, 12, 20, hexc('#221830'))
        cv.rect(sx - 4, 40, 8, 6, hexc('#67e0d6'), 0.75)
        cv.rect(sx - 3, 38, 6, 3, hexc('#e8b64c'), 0.8)
    # 高光丹珠
    for (x, y) in [(48, 56), (64, 58), (80, 56)]:
        cv.circle(x, y, 1.5, hexc('#fff0b8'), 0.95)
    vignette(cv, 0.35)
    cv.save('ev_alchemy_cauldron.png', 2)


def ev_thunder_tril():
    cv = ev_canvas('#090814', '#21204c')
    draw_moon(cv, 64, 20, 12, core=(230, 220, 255), edge=(130, 110, 200), halo=(150, 130, 255))
    draw_cloud_band(cv, 26, 46, hexc('#6a5a9e'), hexc('#43356c'), hexc('#271f44'), seed=61, alpha_hi=0.95)
    draw_cloud_band(cv, 52, 72, hexc('#40366a'), hexc('#262048'), hexc('#161330'), seed=62, alpha_hi=0.9)
    # 山峰剪影
    cv.poly([(0, 80), (0, 62), (24, 56), (64, 44), (104, 56), (128, 62), (128, 80)], hexc('#0b0a1a'))
    cv.hline(48, 80, 44, hexc('#3b3a70'), 0.8)
    # 雷柱
    def bolt(x0, y0, x1, y1, col):
        rng = random.Random(x0 * 7 + x1)
        px, py = x0, y0
        steps = 8
        for i in range(steps):
            t = (i + 1) / steps
            nx = int(x0 + (x1 - x0) * t + rng.randint(-12, 12) * (1 - t * 0.5))
            ny = int(y0 + (y1 - y0) * t + rng.randint(-3, 3))
            cv.thick_line(px, py, nx, ny, col, 2, 0.95)
            cv.line(px, py, nx, ny, (245, 250, 255), 1.0)
            px, py = nx, ny
    bolt(64, 10, 64, 44, hexc('#c8b8ff'))
    bolt(52, 14, 44, 44, hexc('#9a8cff'))
    bolt(78, 12, 88, 44, hexc('#9a8cff'))
    cv.glow(64, 46, 22, hexc('#d8c8ff'), 0.5, 6)
    # 光环冲击波
    for r in (14, 22, 32):
        for ang in range(0, 360, 8):
            x = 64 + int(math.cos(math.radians(ang)) * r)
            y = 48 + int(math.sin(math.radians(ang)) * r * 0.32)
            cv.put(x, y, hexc('#e8dcff'), 0.7 if r < 30 else 0.35)
    draw_cultivator(cv, 64, 52, 16, robe=(30, 26, 64), robe_hi=(140, 130, 255), sash=(232, 190, 92), glow=(190, 160, 255))
    vignette(cv, 0.4)
    cv.save('ev_thunder_tril.png', 2)


def ev_heart_demon():
    cv = ev_canvas('#12091a', '#2c1438')
    draw_mist(cv, 8, 58, hexc('#a070c8'), seed=201, alpha=0.35)
    # 黑潭
    cv.ellipse(64, 66, 50, 14, hexc('#0a0614'))
    cv.ellipse(64, 66, 42, 10, hexc('#150d24'))
    cv.ellipse(64, 66, 30, 7, hexc('#1f1236'), 0.8)
    # 潭面碎镜
    for i in range(8):
        x = 36 + i * 7
        cv.line(x, 64 + (i % 2), x + 5, 68 - (i % 3), hexc('#b48ce0'), 0.45)
    # 心魔幻影
    cv.poly([(64, 22), (72, 40), (78, 62), (64, 58), (50, 62), (56, 40)], hexc('#2a173e'), 0.92)
    cv.poly([(64, 22), (72, 40), (78, 62), (64, 58)], hexc('#4a2a66'), 0.65)
    cv.circle(64, 18, 5, hexc('#1e1030'), 0.95)
    # 眼
    for (ex, ey) in [(61, 17), (67, 17)]:
        cv.put(ex, ey, hexc('#ffe8ff'), 1.0)
        cv.put(ex + 1, ey, hexc('#ff9ad8'), 0.9)
    # 镜像重影
    cv.poly([(64, 28), (70, 42), (74, 60), (64, 57), (54, 60), (58, 42)], hexc('#6a3a8c'), 0.28)
    cv.glow(64, 44, 24, hexc('#c86ad8'), 0.25, 6)
    # 四周眼睛
    rng = random.Random(22)
    for i in range(9):
        x = rng.randint(8, 120); y = rng.randint(10, 50)
        if abs(x - 64) < 16 and y < 60:
            continue
        cv.ellipse(x, y, 3, 1.6, hexc('#ffe8ff'), 0.55)
        cv.put(x, y, hexc('#2a173e'), 0.9)
    draw_cultivator(cv, 30, 72, 18, robe=(26, 24, 52), robe_hi=(110, 90, 150), glow=(200, 130, 230))
    vignette(cv, 0.45)
    cv.save('ev_heart_demon.png', 2)


def ev_caravan_road():
    cv = ev_canvas('#0a1020', '#2a3558')
    draw_stars(cv, (0, 0, IW, 30), 40, seed=106)
    draw_moon(cv, 100, 14, 8)
    draw_mountain(cv, [(20, 34, 30, 30), (96, 38, 30, 26)], 58, hexc('#1a2848'), hexc('#34507e'), snow=hexc('#98b2da'), seed=9, jag=0.5)
    # 古道
    cv.rect(0, 58, 128, 22, hexc('#0c1424'))
    cv.poly([(20, 58), (74, 58), (118, 80), (0, 80)], hexc('#2a3048'))
    cv.hline(24, 70, 58, hexc('#5a6288'), 0.7)
    for i in range(6):
        cv.hline(14 + i * 12, 26 + i * 12, 62 + i * 3, hexc('#6a7298'), 0.45)
    # 商队：三辆马车/骆驼剪影 + 灯笼
    def cart(x, y, s):
        x = int(x); y = int(y)
        cv.rect(int(x - 8 * s), int(y - 8 * s), int(16 * s), int(6 * s), hexc('#1a2036'))
        cv.poly([(x - 10 * s, y - 8 * s), (x, y - 15 * s), (x + 10 * s, y - 8 * s)], hexc('#2a3454'))
        cv.hline(int(x - 9 * s), int(x + 9 * s), int(y - 8 * s), hexc('#b9852c'), 0.85)
        cv.circle(x - 6 * s, y - 2 * s, max(1, int(2 * s)), hexc('#0c1220'))
        cv.circle(x + 6 * s, y - 2 * s, max(1, int(2 * s)), hexc('#0c1220'))
        cv.put(int(x + 11 * s), int(y - 9 * s), hexc('#ffd98a'))
        cv.glow(int(x + 11 * s), int(y - 8 * s), 8, hexc('#ffb45c'), 0.32, 4)
    cart(36, 62, 1.0)
    cart(66, 66, 0.85)
    cart(92, 70, 0.72)
    # 小旗
    cv.vline(44, 42, 56, hexc('#4a3a2a'))
    cv.poly([(44, 42), (54, 45), (44, 49)], hexc('#b85a4a'), 0.9)
    draw_cultivator(cv, 18, 68, 17, sword=True)
    cv.save('ev_caravan_road.png', 2)


def ev_star_ruin():
    cv = ev_canvas('#050a16', '#122046')
    draw_stars(cv, (0, 0, IW, 60), 90, seed=107)
    # 星轨
    for i in range(3):
        for ang in range(20, 160, 4):
            r = 26 + i * 8
            x = 84 + int(math.cos(math.radians(ang)) * r * 1.5)
            y = 44 + int(math.sin(math.radians(ang)) * r * 0.6)
            if 0 <= x < IW and 0 <= y < IH:
                cv.put(x, y, hexc('#7fb0ff'), 0.25 + i * 0.08)
    # 陨坑与残垣
    cv.poly([(0, 80), (0, 54), (24, 50), (44, 56), (64, 50), (90, 56), (112, 50), (128, 56), (128, 80)], hexc('#0c1730'))
    cv.ellipse(64, 62, 34, 10, hexc('#080f20'))
    cv.ellipse(64, 62, 28, 7, hexc('#1a3050'))
    # 星核 / 巨剑插在坑中
    cv.poly([(62, 64), (60, 36), (64, 26), (68, 36), (66, 64)], hexc('#67e0d6'), 0.95)
    cv.line(64, 28, 64, 62, hexc('#e8fbff'), 0.95)
    cv.hline(56, 72, 46, hexc('#e8b64c'), 0.95)
    cv.vline(64, 46, 52, hexc('#e8b64c'), 0.9)
    cv.glow(64, 46, 26, hexc('#7fe3ff'), 0.5, 6)
    # 环状光
    for ang in range(0, 360, 6):
        x = 64 + int(math.cos(math.radians(ang)) * 22)
        y = 58 + int(math.sin(math.radians(ang)) * 6)
        cv.put(x, y, hexc('#9ef0ff'), 0.6)
    # 残柱
    for sx, sh in [(24, 20), (34, 12), (98, 22), (108, 14)]:
        cv.rect(sx, 62 - sh, 5, sh, hexc('#182848'))
        cv.vline(sx, 62 - sh, 61, hexc('#3d5a88'), 0.8)
        cv.put(sx + 2, 62 - sh + 4, hexc('#6fe6d6'), 0.75)
    draw_cultivator(cv, 86, 72, 16, robe=(20, 30, 60), robe_hi=(110, 170, 220), glow=(140, 230, 255))
    vignette(cv, 0.45)
    cv.save('ev_star_ruin.png', 2)


def ev_spirit_spring():
    cv = ev_canvas('#06100e', '#16344a')
    draw_mountain(cv, [(24, 14, 30, 34), (104, 18, 34, 28), (64, 6, 30, 34)], 64, hexc('#10263a'), hexc('#2b5670'), snow=hexc('#7fb0c8'), seed=33, jag=0.7)
    # 洞口
    cv.poly([(40, 60), (42, 34), (64, 24), (86, 34), (88, 60)], hexc('#07101c'))
    cv.poly([(46, 60), (48, 38), (64, 30), (80, 38), (82, 60)], hexc('#0d2130'))
    # 瀑布
    draw_waterfall(cv, 58, 30, 60, width=4, c=(120, 210, 220), c2=(220, 250, 255), mist=(190, 230, 240))
    # 灵泉池
    cv.ellipse(64, 68, 40, 9, hexc('#123a48'))
    cv.ellipse(64, 68, 32, 6, hexc('#1f6a78'), 0.85)
    cv.ellipse(64, 68, 20, 4, hexc('#6fe6d6'), 0.5)
    for i in range(5):
        cv.hline(44 + i * 4, 54 + i * 4, 68 + (i % 2) * 2, hexc('#c8fbff'), 0.55)
    # 灵草与萤光
    for sx in (16, 22, 104, 112, 30, 96):
        cv.vline(sx, 62, 70, hexc('#3f9a6a'))
        cv.circle(sx, 61, 2, hexc('#8ff0b0'), 0.75)
    cv.glow(64, 62, 30, hexc('#6fe6d6'), 0.28, 6)
    rng = random.Random(44)
    for i in range(18):
        cv.put(rng.randint(10, 118), rng.randint(20, 70), hexc('#d8fbff'), rng.uniform(0.4, 0.9))
    draw_cultivator(cv, 26, 72, 15)
    cv.save('ev_spirit_spring.png', 2)


def ev_beast_tide():
    cv = ev_canvas('#0c0810', '#2a1418')
    draw_moon(cv, 64, 20, 12, core=(255, 200, 180), edge=(190, 90, 80), halo=(200, 90, 80))
    # 林线剪影
    for (x, h) in [(8, 26), (22, 32), (36, 24), (98, 30), (112, 26), (122, 20)]:
        cv.poly([(x - 8, 70), (x, 70 - h), (x + 8, 70)], hexc('#0a0812'))
    # 妖潮：无数红眼
    rng = random.Random(55)
    for i in range(46):
        x = rng.randint(4, 124); y = rng.randint(44, 70)
        cv.put(x, y, hexc('#ff5a4a'), rng.uniform(0.45, 0.95))
        cv.put(x + 1, y, hexc('#ffb07a') if rng.random() < 0.3 else hexc('#ff5a4a'), 0.8)
    # 巨兽剪影
    cv.poly([(30, 70), (36, 44), (50, 36), (66, 40), (82, 34), (98, 44), (104, 70)], hexc('#0a0812'))
    cv.poly([(46, 44), (52, 32), (58, 44)], hexc('#0a0812'))
    cv.poly([(74, 42), (82, 30), (88, 44)], hexc('#0a0812'))
    for ex in (52, 78):
        cv.ellipse(ex, 48, 4, 2.2, hexc('#ff5a4a'), 0.95)
        cv.put(ex, 48, hexc('#ffe0a0'), 1.0)
    cv.hline(50, 86, 66, hexc('#2a1622'), 0.8)
    draw_cultivator(cv, 114, 72, 18, robe=(24, 20, 40), robe_hi=(130, 100, 150), glow=(255, 120, 100), sword=True)
    cv.glow(64, 58, 36, hexc('#c0392b'), 0.2, 5)
    vignette(cv, 0.5)
    cv.save('ev_beast_tide.png', 2)


def ev_sword_mound():
    cv = ev_canvas('#070b16', '#1c2648')
    draw_stars(cv, (0, 0, IW, 36), 50, seed=108)
    draw_moon(cv, 100, 16, 9)
    cv.poly([(0, 80), (0, 50), (28, 44), (60, 36), (92, 46), (128, 52), (128, 80)], hexc('#0c1428'))
    # 插地巨剑群
    rng = random.Random(66)
    for i in range(16):
        x = 10 + i * 7 + rng.randint(-2, 2)
        h = 14 + rng.randint(0, 16)
        y0 = 52 + rng.randint(-2, 4)
        cv.line(x, y0, x + rng.randint(-2, 2), y0 - h, hexc('#5a6a90'), 0.85)
        cv.line(x - 1, y0, x - 1, y0 - h + 2, hexc('#9fb2d8'), 0.45)
        cv.hline(x - 3, x + 3, y0 - h + 3, hexc('#e8b64c'), 0.85)
    # 中央主剑
    cv.poly([(62, 66), (62, 22), (64, 14), (66, 22), (66, 66)], hexc('#6fe6ff'), 0.95)
    cv.line(64, 16, 64, 64, hexc('#f0fbff'), 1.0)
    cv.hline(54, 74, 30, hexc('#f2c14e'), 0.95)
    cv.vline(64, 30, 40, hexc('#f2c14e'), 0.9)
    cv.glow(64, 30, 26, hexc('#8fe6ff'), 0.42, 6)
    cv.ellipse(64, 70, 44, 7, hexc('#0a1224'))
    cv.hline(30, 98, 70, hexc('#3d5a88'), 0.5)
    draw_cultivator(cv, 30, 74, 17)
    vignette(cv, 0.4)
    cv.save('ev_sword_mound.png', 2)


def ev_spirit_field():
    cv = ev_canvas('#081018', '#1c3440')
    draw_moon(cv, 102, 14, 7)
    draw_mountain(cv, [(20, 30, 26, 28), (100, 32, 28, 26)], 52, hexc('#14253a'), hexc('#37607a'), seed=12, jag=0.5)
    # 梯田灵田
    for row in range(4):
        y = 48 + row * 8
        cv.poly([(0, y + 8), (0, y), (20 + row * 6, y - 2), (128, y + 2), (128, y + 8)], hexc('#1e3a34') if row < 2 else hexc('#284a3e'))
        cv.hline(8 + row * 8, 100, y, hexc('#5f8a6a'), 0.6)
        for col in range(9):
            x = 12 + col * 13 + row * 4
            if x > 122:
                break
            cv.vline(x, y - 3, y + 2, hexc('#6fe6a0'), 0.7)
            cv.put(x, y - 4, hexc('#d8fbff'), 0.85)
    # 月光水渠
    cv.line(0, 68, 128, 64, hexc('#6fe6d6'), 0.35)
    cv.line(0, 69, 128, 65, hexc('#9ef0ff'), 0.18)
    draw_cultivator(cv, 24, 66, 17, sword=False)
    cv.glow(64, 44, 34, hexc('#6fe6a0'), 0.15, 4)
    cv.save('ev_spirit_field.png', 2)


def ev_demon_rift():
    cv = ev_canvas('#0a0714', '#2a1830')
    draw_stars(cv, (0, 0, IW, 36), 30, seed=109)
    # 空间裂隙
    cv.poly([(56, 6), (70, 20), (64, 34), (76, 46), (66, 62), (72, 78), (56, 60), (60, 44), (50, 28)], hexc('#3a1c42'), 0.95)
    cv.poly([(60, 12), (68, 24), (63, 36), (72, 46), (64, 60), (57, 44), (54, 28)], hexc('#8a3a8c'), 0.8)
    cv.line(64, 16, 68, 56, hexc('#ffb0ff'), 0.95)
    cv.glow(64, 40, 34, hexc('#d86ae0'), 0.4, 6)
    # 裂隙边缘的碎晶
    for (x, y) in [(44, 22), (82, 30), (48, 52), (86, 56)]:
        cv.poly([(x, y - 5), (x + 4, y), (x, y + 6), (x - 4, y)], hexc('#b48ce0'), 0.75)
    # 地面与祭坛
    cv.poly([(0, 80), (0, 64), (40, 62), (64, 68), (88, 62), (128, 64), (128, 80)], hexc('#0c0a1a'))
    for ang in range(0, 360, 12):
        x = 64 + int(math.cos(math.radians(ang)) * 26)
        y = 70 + int(math.sin(math.radians(ang)) * 5)
        cv.put(x, y, hexc('#c86ad8'), 0.6)
    draw_cultivator(cv, 30, 74, 18, robe=(26, 20, 48), robe_hi=(140, 110, 190), glow=(200, 140, 255))
    draw_cultivator(cv, 98, 74, 16, robe=(30, 18, 40), robe_hi=(160, 100, 160), glow=(255, 130, 200))
    vignette(cv, 0.45)
    cv.save('ev_demon_rift.png', 2)


# ═══════════════════════════════════════════════════════════
# 5. 地标精灵 64x64（32x32 逻辑 × 2）
# ═══════════════════════════════════════════════════════════

def landmark(name, draw_fn):
    cv = Canvas(32, 32)
    draw_fn(cv)
    cv.save(name, 2)


def lm_mountain(cv):
    """青绿远山：赭石山体 + 金顶 + 朱峰，像宋人青绿山水"""
    cv.poly([(2, 30), (11, 12), (16, 17), (21, 9), (30, 30)], hexc('#3f6a5e'))
    cv.poly([(11, 12), (16, 17), (14, 30), (8, 30)], hexc('#28483f'))
    cv.poly([(21, 9), (30, 30), (23, 30), (19, 16)], hexc('#5f8f76'))
    cv.poly([(11, 12), (14, 15), (12, 19), (10, 15)], hexc('#e8d49a'))
    cv.poly([(21, 9), (25, 15), (23, 19), (19, 14)], hexc('#d8b86a'))
    cv.poly([(15, 18), (18, 22), (16, 26), (13, 21)], hexc('#c96b3a'), 0.85)
    cv.hline(3, 29, 30, hexc('#7a4a2a'))
    cv.line(19, 14, 24, 30, hexc('#8a5a2a'), 0.45)
    cv.glow(22, 9, 10, hexc('#ffd27a'), 0.28, 3)


def lm_pagoda(cv):
    """金顶朱檐楼阁（宗门）"""
    cv.rect(12, 15, 8, 15, hexc('#6a2f24'))
    cv.rect(13, 16, 2, 14, hexc('#8a3f2c'), 0.9)
    cv.poly([(7, 15), (16, 7), (25, 15)], hexc('#c9872e'))
    cv.poly([(7, 15), (16, 7), (12, 15)], hexc('#e8b64c'), 0.9)
    cv.hline(7, 25, 15, hexc('#f0c45a'))
    cv.rect(13, 18, 6, 3, hexc('#f2c14e'), 0.9)
    cv.rect(15, 3, 2, 5, hexc('#b56a22'))
    cv.vline(16, 1, 8, hexc('#ffd66e'))
    cv.hline(2, 30, 30, hexc('#5a3320'))
    cv.put(16, 30, hexc('#e8b64c'))
    cv.glow(16, 20, 11, hexc('#ffb45c'), 0.30, 3)


def lm_furnace(cv):
    """赤铜丹炉：赭铜炉身 + 炉火金光"""
    cv.poly([(9, 14), (23, 14), (21, 27), (11, 27)], hexc('#8a4a2a'))
    cv.poly([(10, 15), (16, 15), (15, 26), (11, 26)], hexc('#c47a36'), 0.7)
    cv.hline(9, 23, 14, hexc('#f2c14e'))
    cv.poly([(10, 14), (16, 8), (22, 14)], hexc('#5a2a1e'))
    cv.vline(11, 27, 30, hexc('#4a2418'))
    cv.vline(21, 27, 30, hexc('#4a2418'))
    cv.vline(16, 27, 30, hexc('#6a3320'))
    cv.glow(16, 22, 10, hexc('#ff8a3c'), 0.38, 4)
    for x in (13, 16, 19):
        cv.vline(x, 20, 25, hexc('#ffcf6a'), 0.85)


def lm_tree(cv):
    """仙桃古树：苍干 + 金绿树冠 + 灵果点点"""
    cv.rect(15, 17, 3, 13, hexc('#5a3a22'))
    cv.poly([(15, 24), (11, 20), (12, 22), (15, 23)], hexc('#5a3a22'))
    for (cx, cy, r, c1, c2) in [(16, 12, 8, '#3c6b45', '#6aa35a'), (10, 15, 5, '#3c6b45', '#7ab86a'), (22, 15, 6, '#3c6b45', '#5f9552')]:
        cv.circle(cx, cy, r, hexc(c1))
        cv.circle(cx - 1, cy - 1, r - 2, hexc(c2), 0.85)
    for (x, y) in [(12, 10), (18, 9), (22, 13), (15, 14), (9, 14)]:
        cv.put(x, y, hexc('#f2c14e'))
        cv.put(x + 1, y, hexc('#ff8a4a'), 0.7)
    cv.hline(4, 28, 30, hexc('#6a4a2a'))
    for i in range(4):
        cv.put(7 + i * 5, 8 + (i % 2) * 3, hexc('#ffe6a0'), 0.65)


def lm_bamboo(cv):
    """翠竹"""
    for (x, h) in [(11, 26), (18, 28), (24, 24)]:
        cv.vline(x, 30 - h, 30, hexc('#5a8a3c'))
        cv.vline(x + 1, 30 - h + 2, 30, hexc('#3a6a2a'))
        for j in range(3):
            cv.hline(x - 3, x + 3, 30 - h + 4 + j * 6, hexc('#9ec96a'), 0.75)
            cv.poly([(x + 1, 30 - h + 4 + j * 6), (x + 8, 30 - h + 1 + j * 6), (x + 3, 30 - h + 6 + j * 6)], hexc('#6aa34a'), 0.85)
    cv.hline(4, 28, 30, hexc('#6a4a2a'))


def lm_pond(cv):
    """灵泉碧潭：青绿水面 + 金边"""
    cv.ellipse(16, 22, 13, 7, hexc('#3a7a78'))
    cv.ellipse(16, 22, 10, 5, hexc('#5aa89e'))
    cv.hline(10, 22, 21, hexc('#b8f0e0'), 0.65)
    cv.hline(12, 18, 24, hexc('#e8fff4'), 0.5)
    cv.rect(2, 28, 28, 3, hexc('#6a5a3a'))
    cv.poly([(6, 20), (9, 14), (11, 20)], hexc('#6a8a6a'))
    cv.poly([(21, 20), (24, 13), (26, 20)], hexc('#c98a3a'))
    cv.glow(16, 20, 12, hexc('#9ef0c0'), 0.20, 3)


def lm_sword(cv):
    """飞剑：白金剑身 + 赤金剑格"""
    cv.vline(16, 5, 28, hexc('#fff2d0'))
    cv.vline(17, 7, 28, hexc('#d8a85a'))
    cv.hline(11, 21, 20, hexc('#f2c14e'))
    cv.hline(12, 20, 21, hexc('#b56a22'))
    cv.vline(16, 20, 25, hexc('#c9872e'))
    cv.poly([(14, 28), (16, 30), (18, 28), (16, 26)], hexc('#c0392b'))
    cv.hline(4, 28, 30, hexc('#5a3320'))
    cv.glow(16, 14, 12, hexc('#ffe0a0'), 0.30, 4)


def lm_altar(cv):
    """法阵祭坛：赤玉台 + 金阵纹"""
    cv.ellipse(16, 24, 12, 5, hexc('#7a4a2a'))
    cv.ellipse(16, 24, 9, 3, hexc('#c98a3a'))
    for ang in range(0, 360, 30):
        x = 16 + int(math.cos(math.radians(ang)) * 9)
        y = 24 + int(math.sin(math.radians(ang)) * 3)
        cv.put(x, y, hexc('#ffe08a'), 0.9)
    cv.rect(15, 8, 2, 14, hexc('#8a3f2c'), 0.95)
    cv.circle(16, 7, 2, hexc('#ffe9a8'))
    cv.glow(16, 10, 12, hexc('#ffd27a'), 0.36, 4)


def lm_cave(cv):
    """幽谷洞府：赭石山体 + 赤霞洞口"""
    cv.poly([(2, 30), (6, 12), (12, 6), (20, 8), (28, 14), (30, 30)], hexc('#5a4a3a'))
    cv.poly([(6, 12), (12, 6), (14, 14), (10, 30), (5, 30)], hexc('#3f3328'))
    cv.poly([(11, 30), (11, 18), (16, 12), (21, 18), (21, 30)], hexc('#1a100a'))
    cv.hline(11, 21, 18, hexc('#c98a3a'), 0.7)
    cv.poly([(21, 18), (21, 30), (19, 30), (19, 19)], hexc('#c0392b'), 0.5)
    cv.put(13, 22, hexc('#ffb347'), 0.85)
    cv.put(19, 22, hexc('#ffb347'), 0.85)
    cv.hline(2, 30, 30, hexc('#4a2e1a'))
    cv.glow(16, 22, 9, hexc('#ff9a4a'), 0.25, 3)


def lm_field(cv):
    """灵田：金绿稻浪 + 灵穗"""
    cv.rect(2, 22, 28, 8, hexc('#7a5a2e'))
    for i in range(5):
        x = 5 + i * 6
        cv.vline(x, 14, 24, hexc('#c9c95a'))
        cv.put(x, 13, hexc('#fff0b0'))
        cv.put(x - 1, 16, hexc('#9ab84a'), 0.9)
        cv.put(x + 1, 18, hexc('#9ab84a'), 0.9)
    cv.hline(2, 30, 30, hexc('#4a2e1a'))
    cv.hline(2, 30, 22, hexc('#e8c46a'), 0.8)


def lm_market(cv):
    """云集坊市：朱柱 + 金顶 + 灯笼"""
    cv.rect(5, 14, 22, 14, hexc('#8a3f2c'))
    cv.rect(8, 16, 16, 2, hexc('#f2e0b0'), 0.85)
    cv.poly([(2, 14), (16, 5), (30, 14)], hexc('#c9872e'))
    cv.hline(2, 30, 12, hexc('#f0c45a'))
    cv.hline(4, 28, 10, hexc('#8a3f2c'), 0.7)
    cv.rect(7, 18, 18, 5, hexc('#a34a30'))
    cv.rect(8, 25, 16, 5, hexc('#5a2a1e'))
    cv.rect(11, 18, 4, 4, hexc('#ffe08a'))
    cv.rect(17, 18, 4, 4, hexc('#ffe08a'))
    cv.put(16, 13, hexc('#c0392b'))
    cv.put(16, 14, hexc('#ffd66e'))
    cv.glow(16, 16, 12, hexc('#ffb45c'), 0.30, 3)
    cv.hline(2, 30, 30, hexc('#4a2e1a'))


def lm_waterfall(cv):
    """灵瀑：青绿山崖 + 白金飞瀑"""
    cv.poly([(0, 30), (4, 8), (12, 4), (22, 8), (28, 14), (32, 30)], hexc('#4a7a68'))
    cv.poly([(12, 4), (22, 8), (18, 16), (12, 20)], hexc('#6a9a7a'), 0.8)
    cv.poly([(12, 4), (22, 8), (20, 14)], hexc('#d8c07a'), 0.7)
    cv.vline(15, 10, 29, hexc('#fff4d8'))
    cv.vline(16, 8, 29, hexc('#e8d49a'))
    cv.vline(17, 12, 29, hexc('#fff4d8'), 0.85)
    cv.ellipse(16, 28, 7, 3, hexc('#ffe9a8'), 0.55)
    cv.hline(2, 30, 30, hexc('#4a2e1a'))
    cv.glow(16, 28, 10, hexc('#ffe0a0'), 0.28, 3)


def lm_peak_cloud(cv):
    """云海仙峰：青绿危峰 + 金顶 + 云带"""
    cv.poly([(4, 30), (12, 11), (18, 17), (24, 9), (30, 30)], hexc('#4f7a66'))
    cv.poly([(12, 11), (18, 17), (15, 30), (8, 30)], hexc('#33564a'))
    cv.poly([(12, 11), (15, 15), (12, 19), (10, 15)], hexc('#e8d49a'))
    cv.poly([(24, 9), (28, 16), (26, 20), (22, 14)], hexc('#d8b86a'))
    for (cx, cy, w) in [(10, 26, 8), (22, 28, 10)]:
        cv.ellipse(cx, cy, w, 3, hexc('#fff0d0'), 0.85)
    cv.glow(24, 14, 10, hexc('#ffd27a'), 0.28, 3)


# ═══════════════════════════════════════════════════════════
# 6. 状态图标 16x16（逻辑 8x8 × 2 或直接 16x16 画）
# ═══════════════════════════════════════════════════════════

def icon(name, draw_fn):
    cv = Canvas(16, 16)
    draw_fn(cv)
    cv.save(name, 2)


def ic_hp(cv):
    for y in range(16):
        for x in range(16):
            dx = (x - 7.5) / 6.0; dy = (y - 8.5) / 6.0
            if dx * dx + dy * dy <= 1:
                cv.put(x, y, hexc('#7a1c24'))
            if dx * dx + dy * dy <= 0.62:
                cv.put(x, y, hexc('#e45a5a'))
    cv.rect(5, 5, 3, 3, hexc('#ffd0c8'), 0.7)
    cv.hline(11, 13, 3, hexc('#ffd0c8'), 0.6)
    # 水滴
    cv.poly([(8, 1), (11, 6), (8, 10), (5, 6)], hexc('#b85a5a'), 0.55)


def ic_qi(cv):
    # 灵气旋涡
    for ang in range(0, 720, 14):
        r = 1 + ang / 90
        x = 8 + int(math.cos(math.radians(ang)) * r)
        y = 8 + int(math.sin(math.radians(ang)) * r)
        cv.put(x, y, hexc('#8ff0f0') if ang < 360 else hexc('#3fb7b0'), 0.9)
    cv.put(8, 8, hexc('#f8fbff'))
    cv.glow(8, 8, 7, hexc('#6fe6d6'), 0.25, 3)


def ic_mind(cv):
    cv.poly([(8, 2), (13, 6), (11, 12), (8, 14), (5, 12), (3, 6)], hexc('#8a5fb5'))
    cv.poly([(8, 4), (11, 7), (10, 11), (8, 12)], hexc('#b48ce0'), 0.8)
    cv.put(6, 7, hexc('#ffe8ff'), 0.9)
    cv.put(9, 7, hexc('#ffe8ff'), 0.9)


def ic_karma(cv):
    # 因果轮
    for ang in range(0, 360, 6):
        x = 8 + int(math.cos(math.radians(ang)) * 6)
        y = 8 + int(math.sin(math.radians(ang)) * 6)
        cv.put(x, y, hexc('#e8b64c'), 0.95)
    for ang in range(0, 360, 60):
        x = 8 + int(math.cos(math.radians(ang)) * 6)
        y = 8 + int(math.sin(math.radians(ang)) * 6)
        cv.line(8, 8, x, y, hexc('#b9852c'), 0.85)
    cv.circle(8, 8, 2, hexc('#fff0b8'))


def ic_age(cv):
    # 沙漏
    cv.hline(3, 12, 2, hexc('#c8d0e0'))
    cv.hline(3, 12, 13, hexc('#c8d0e0'))
    cv.poly([(4, 3), (11, 3), (8, 8), (11, 12), (4, 12), (8, 8)], hexc('#9fb0cc'), 0.55)
    cv.poly([(6, 9), (10, 9), (8, 12)], hexc('#f2c14e'))
    cv.poly([(5, 3), (11, 3), (8, 6)], hexc('#f2c14e'), 0.5)


def ic_stone(cv):
    # 灵石
    cv.poly([(8, 1), (13, 6), (11, 13), (5, 13), (3, 6)], hexc('#2a7a8a'))
    cv.poly([(8, 3), (11, 7), (10, 12), (8, 12), (7, 7)], hexc('#8ff0f0'))
    cv.line(8, 4, 8, 11, hexc('#f8fbff'))
    cv.glow(8, 8, 7, hexc('#6fe6d6'), 0.3, 3)


def ic_sword(cv):
    cv.line(4, 12, 12, 4, hexc('#e8f8ff'))
    cv.line(5, 12, 12, 5, hexc('#8fc8f0'))
    cv.line(3, 13, 5, 11, hexc('#e8b64c'))
    cv.line(10, 5, 12, 3, hexc('#ffffff'))
    cv.line(2, 14, 4, 12, hexc('#b9852c'))


def ic_flame(cv):
    cv.poly([(8, 1), (12, 7), (11, 12), (8, 14), (5, 12), (4, 7)], hexc('#e07a3c'))
    cv.poly([(8, 5), (10, 9), (9, 13), (7, 13), (6, 9)], hexc('#ffd98a'))
    cv.poly([(8, 9), (9, 11), (8, 13), (7, 11)], hexc('#fffbe8'))


def ic_talisman(cv):
    cv.rect(5, 1, 6, 14, hexc('#e8d07a'))
    cv.vline(5, 1, 14, hexc('#b9852c'), 0.8)
    cv.vline(10, 1, 14, hexc('#b9852c'), 0.8)
    cv.line(8, 3, 8, 12, hexc('#b8302a'))
    cv.hline(6, 9, 5, hexc('#b8302a'))
    cv.hline(6, 9, 10, hexc('#b8302a'))
    cv.put(8, 14, hexc('#b8302a'))


def ic_shield(cv):
    cv.poly([(8, 1), (13, 3), (13, 9), (8, 15), (3, 9), (3, 3)], hexc('#2f5a88'))
    cv.poly([(8, 3), (11, 4), (11, 8), (8, 13), (5, 8), (5, 4)], hexc('#6aa6d8'))
    cv.line(8, 4, 8, 12, hexc('#d8f0ff'), 0.8)
    cv.line(4, 6, 12, 6, hexc('#d8f0ff'), 0.5)


def ic_scroll(cv):
    cv.rect(2, 3, 12, 10, hexc('#e8d8a8'))
    cv.hline(2, 13, 3, hexc('#b9852c'))
    cv.hline(2, 13, 12, hexc('#b9852c'))
    cv.vline(2, 3, 12, hexc('#b9852c'), 0.7)
    cv.vline(13, 3, 12, hexc('#b9852c'), 0.7)
    for y in (6, 8, 10):
        cv.hline(4, 11, y, hexc('#6a5a3a'), 0.8)


def ic_star(cv):
    cv.line(8, 1, 8, 15, hexc('#e8f8ff'))
    cv.line(1, 8, 15, 8, hexc('#e8f8ff'))
    cv.line(4, 4, 12, 12, hexc('#9ecbff'), 0.7)
    cv.line(12, 4, 4, 12, hexc('#9ecbff'), 0.7)
    cv.circle(8, 8, 2, hexc('#fff6d8'))
    cv.glow(8, 8, 7, hexc('#f2c14e'), 0.3, 3)


# ═══════════════════════════════════════════════════════════
# 7. 界面装饰：印章 / 云纹分隔 / 卷轴框
# ═══════════════════════════════════════════════════════════

def draw_seal(cv, ox, oy, size, glyph):
    """红底白文方印（像素字，8x8 内 4x4 笔画）"""
    cv.rect(ox, oy, size, size, hexc('#9b2f2f'))
    cv.rect(ox + 1, oy + 1, size - 2, size - 2, hexc('#c0392b'))
    cv.hline(ox + 2, ox + size - 3, oy + 2, hexc('#e8b64c'), 0.8)
    # 边框缺口（印泥斑驳）
    cv.put(ox + size // 2, oy, (0, 0, 0, 0), 0)
    cv.put(ox, oy + size // 2, (0, 0, 0, 0), 0)
    cv.rect(ox + size // 2, oy + size // 2, 1, 1, hexc('#c0392b'), 0)
    # 笔画
    x0, y0 = ox + 3, oy + 3
    p = size - 6
    white = hexc('#f8e8c8')
    if glyph == '道':
        cv.hline(x0 + 1, x0 + p - 2, y0, white); cv.hline(x0, x0 + p - 1, y0 + 1, white)
        cv.vline(x0 + 1, y0 + 2, y0 + 3, white); cv.hline(x0 + 2, x0 + p - 3, y0 + 2, white)
        cv.vline(x0 + p // 2, y0 + 1, y0 + 3, white)
        cv.hline(x0 + 1, x0 + p - 2, y0 + 4, white)
        cv.vline(x0 + p // 2, y0 + 4, y0 + p - 2, white)
        cv.hline(x0, x0 + p - 1, y0 + p - 2, white)
        cv.hline(x0 + 2, x0 + p - 3, y0 + p - 1, white)
    elif glyph == '仙':
        cv.vline(x0 + 1, y0 + 1, y0 + p - 2, white)
        cv.hline(x0 + 2, x0 + 3, y0 + 3, white)
        cv.vline(x0 + p // 2, y0, y0 + p - 2, white)
        cv.vline(x0 + p - 2, y0 + 1, y0 + p - 2, white)
        cv.hline(x0 + p // 2, x0 + p - 2, y0 + p - 2, white)
        cv.hline(x0 + p // 2, x0 + p - 2, y0 + p - 1, white)
        cv.hline(x0 + p // 2 + 1, x0 + p - 2, y0 + p - 5, white)
    elif glyph == '劫':
        cv.hline(x0, x0 + 3, y0 + 1, white); cv.vline(x0 + 1, y0 + 1, y0 + 4, white)
        cv.vline(x0, y0 + 2, y0 + 4, white); cv.hline(x0, x0 + 3, y0 + 4, white)
        cv.vline(x0 + p - 3, y0, y0 + 5, white); cv.vline(x0 + p - 1, y0 + 1, y0 + 4, white)
        cv.poly([(x0 + 3, y0 + 5), (x0 + p - 2, y0 + 5), (x0 + 1, y0 + p - 1), (x0 + p - 3, y0 + p - 1)], white)
    else:
        cv.vline(x0 + p // 2, y0, y0 + p - 1, white)
        cv.line(x0, y0, x0 + p - 1, y0 + p - 1, white)
        cv.line(x0 + p - 1, y0, x0, y0 + p - 1, white)


def gen_ui_decor():
    # 三枚朱印 24x24 → 48x48
    for glyph, name in [('道', 'seal_dao.png'), ('仙', 'seal_xian.png'), ('劫', 'seal_jie.png')]:
        cv = Canvas(24, 24)
        draw_seal(cv, 1, 1, 22, glyph)
        # 少许印泥飞溅
        for (x, y) in [(0, 5), (23, 12), (6, 23), (18, 0)]:
            cv.put(x, y, hexc('#c0392b'), 0.7)
        cv.save(name, 2)

    # 云纹分隔线 240x16 逻辑 → 480x32
    cv = Canvas(120, 8)
    for x in range(120):
        cv.put(x, 4, hexc('#e8b64c'), 0.35)
    for (cx, rx) in [(12, 8), (108, 8), (30, 5), (90, 5), (60, 14)]:
        for x in range(cx - rx, cx + rx + 1):
            t = (x - cx) / rx
            yy = int(4 + math.sin(t * math.pi * 2) * 2)
            cv.put(x, yy, hexc('#e8b64c'), 0.75)
    cv.circle(60, 4, 2, hexc('#f8fbff'))
    cv.save('ui_cloud_divider.png', 4)

    # 卷轴端头 64x24 逻辑 → 128x48（左右对称滚动轴）
    cv = Canvas(64, 16)
    cv.rect(6, 3, 52, 10, hexc('#2a2235'))
    cv.hline(6, 57, 3, hexc('#e8b64c'), 0.85)
    cv.hline(6, 57, 12, hexc('#b9852c'), 0.85)
    for ex in (2, 57):
        cv.rect(ex, 1, 5, 14, hexc('#b9852c'))
        cv.vline(ex + 1, 2, 13, hexc('#f2c14e'), 0.9)
        cv.put(ex + 2, 0, hexc('#e8b64c'))
        cv.put(ex + 2, 15, hexc('#e8b64c'))
    # 云纹
    for x in range(12, 52, 8):
        cv.put(x, 7, hexc('#8a7a9a'), 0.6); cv.put(x + 1, 6, hexc('#e8b64c'), 0.5); cv.put(x + 2, 7, hexc('#8a7a9a'), 0.6)
    cv.save('ui_scroll_rod.png', 2)

    # 修仙纹理面板底图 96x96 逻辑（深色云纹暗纹，用于中栏/事件底板平铺）
    cv = Canvas(96, 96, (0, 0, 0, 0))
    rng = random.Random(123)
    for i in range(30):
        cx = rng.randint(0, 95); cy = rng.randint(0, 95)
        for k in range(3):
            cv.put(cx + k, cy, hexc('#3a4a6a'), 0.30)
            cv.put(cx + k, cy + 1, hexc('#3a4a6a'), 0.16)
        cv.line(cx, cy + 2, cx + 8, cy + 2, hexc('#3a4a6a'), 0.16)
    cv.save('tex_panel_cloud.png', 2)

    # 顶部滚动星点纹理
    cv = Canvas(64, 64, (0, 0, 0, 0))
    rng = random.Random(77)
    for i in range(24):
        x = rng.randint(0, 63); y = rng.randint(0, 63)
        cv.put(x, y, hexc('#9fb8e8'), rng.uniform(0.15, 0.45))
    cv.save('tex_starfield.png', 2)


# ═══════════════════════════════════════════════════════════
# 8. 特效序列帧（横条 32x32 × 4 帧）
# ═══════════════════════════════════════════════════════════

def fx_strip(name, draw_fn):
    cv = Canvas(32 * 4, 32)
    for i in range(4):
        tmp = Canvas(32, 32)
        draw_fn(tmp, i)
        cv.img.paste(tmp.img, (i * 32, 0))
    cv.save(name, 2)


def fx_sword(cv, i):
    # 剑气弧光
    col = hexc('#bff4ff')
    col2 = hexc('#6fe6d6')
    r = 10 + i * 2
    cx, cy = 4, 24
    for ang in range(-70 + i * 6, 20, 2):
        x = cx + int(math.cos(math.radians(ang)) * r)
        y = cy + int(math.sin(math.radians(ang)) * r)
        cv.put(x, y, col if (ang // 2 + i) % 2 == 0 else col2, 0.9 - i * 0.12)
        cv.put(x + 1, y + 1, col2, 0.4 - i * 0.07)
    cv.line(cx + 2, cy - 2, cx + r + 2, cy - r - 2, hexc('#f8fbff'), 0.9 - i * 0.15)


def fx_lightning(cv, i):
    rng = random.Random(900 + i * 17)
    x, y = 16, 2
    for k in range(6):
        nx = x + rng.randint(-7, 7)
        ny = y + 4 + k
        cv.thick_line(x, y, nx, ny, hexc('#b48ce0'), 2, 0.85)
        cv.line(x, y, nx, ny, hexc('#f8fbff'), 1.0 if i < 2 else 0.7)
        x, y = nx, ny
    cv.glow(x, y, 8, hexc('#b48ce0'), 0.45 - i * 0.1, 3)


def fx_fire(cv, i):
    for k in range(4):
        w = 4 + i * 1.2
        h = 18 - i * 3
        cv.poly([(16 - w, 28), (16, 28 - h), (16 + w, 28)], hexc('#e07a3c'), 0.85 - i * 0.15)
        cv.poly([(16 - w * 0.5, 28), (16, 28 - h * 0.7), (16 + w * 0.5, 28)], hexc('#ffd98a'), 0.9 - i * 0.15)
    cv.glow(16, 22, 12, hexc('#ff9a3c'), 0.35 - i * 0.08, 3)


def fx_shield(cv, i):
    r = 8 + i * 2
    for ang in range(0, 360, 5):
        x = 16 + int(math.cos(math.radians(ang)) * r)
        y = 16 + int(math.sin(math.radians(ang)) * r)
        cv.put(x, y, hexc('#6aa6d8'), 0.85 - i * 0.18)
        cv.put(x, y + 1, hexc('#d8f0ff'), 0.35 - i * 0.06)
    cv.circle(16, 16, 2, hexc('#d8f0ff'), 0.5 - i * 0.1)


def gen_fx():
    fx_strip('fx_sword_sheet.png', fx_sword)
    fx_strip('fx_lightning_sheet.png', fx_lightning)
    fx_strip('fx_fire_sheet.png', fx_fire)
    fx_strip('fx_shield_sheet.png', fx_shield)


# ═══════════════════════════════════════════════════════════
# 8b. P23 宣纸暖色地格底纹（青绿山水上的明快地块）
# ═══════════════════════════════════════════════════════════


def _wput(cv, x, y, c, a=1.0):
    cv.put(x % 24, y % 24, c, a)


def _wrect(cv, x, y, w, h, c, a=1.0):
    for yy in range(h):
        for xx in range(w):
            _wput(cv, x + xx, y + yy, c, a)


def _night_tile(name, base, seed, draw_fn):
    cv = Canvas(24, 24, hexc(base))
    rng = random.Random(seed)
    draw_fn(cv, rng)
    cv.save(name, 2)


def _tile_wild(cv, rng):
    """山野：暖黄坡地，碎石点缀。"""
    for y in range(0, 24, 6):
        for x in range(24):
            if (x * 7 + y * 3) % 5 < 3:
                _wput(cv, x, y + rng.randint(0, 3), hexc('#d9c79c'))
    for _ in range(7):
        x, y = rng.randrange(24), rng.randrange(22)
        _wput(cv, x, y, hexc('#c4ad7e'))
        _wput(cv, x + 1, y, hexc('#d0b98a'))
        _wput(cv, x, y + 1, hexc('#b89f70'))
    for _ in range(4):
        x, y = rng.randrange(24), rng.randrange(22)
        _wput(cv, x, y, hexc('#7f9a5a'))
        _wput(cv, x, y - 1, hexc('#9ab46c'))
    for _ in range(2):
        x, y = rng.randrange(22), rng.randrange(20)
        _wput(cv, x, y, hexc('#8f7a52'))
        _wput(cv, x + 1, y, hexc('#8f7a52'))
        _wput(cv, x, y + 1, hexc('#a08a60'))


def _tile_herb(cv, rng):
    """药圃：浅黄绿田垄，灵草成簇。"""
    for y in range(0, 24, 5):
        for x in range(24):
            if (x + y) % 4 != 0:
                _wput(cv, x, y, hexc('#cfd39a'))
    for _ in range(7):
        x, y = rng.randrange(23), rng.randrange(22)
        _wput(cv, x + 1, y, hexc('#5d8a42'))
        _wput(cv, x, y + 1, hexc('#6f9d4c'))
        _wput(cv, x + 2, y + 1, hexc('#6f9d4c'))
        _wput(cv, x + 1, y + 2, hexc('#4f7a38'))
        _wput(cv, x + 1, y - 1, hexc('#a8c86a'))
    for _ in range(4):
        x, y = rng.randrange(24), rng.randrange(24)
        _wput(cv, x, y, hexc('#f0e6a2'))


def _tile_river(cv, rng):
    """碧水：浅青绿河面，波光粼粼。"""
    for y in range(1, 24, 4):
        x = rng.randrange(0, 8)
        while x < 22:
            ln = rng.randint(4, 7)
            for k in range(ln):
                _wput(cv, x + k, y, hexc('#6fa9a0'))
                if k % 2 == 0:
                    _wput(cv, x + k, y + 1, hexc('#84bdb2'))
            if ln >= 5:
                _wput(cv, x + 1, y, hexc('#c9ece0'))
                _wput(cv, x + 2, y, hexc('#e2f6ea'))
            x += ln + rng.randint(3, 6)
    for _ in range(3):
        x, y = rng.randrange(24), rng.randrange(24)
        _wput(cv, x, y, hexc('#f2fbf0'))


def _tile_spirit(cv, rng):
    """灵脉：浅赭地脉，金紫灵光微闪。"""
    for _ in range(6):
        x, y = rng.randrange(23), rng.randrange(23)
        _wrect(cv, x, y, 2, 2, hexc('#d8c290'), 0.6)
    for (x, y) in [(5, 5), (15, 9), (8, 17), (19, 19)]:
        _wput(cv, x, y, hexc('#e6b04a'))
        _wput(cv, x - 1, y, hexc('#c98f3a'))
        _wput(cv, x + 1, y, hexc('#c98f3a'))
        _wput(cv, x, y - 1, hexc('#c98f3a'))
        _wput(cv, x, y + 1, hexc('#c98f3a'))
        _wput(cv, x, y - 2, hexc('#fbe6a8'))
    for (x, y) in [(20, 5), (4, 13), (13, 21)]:
        _wput(cv, x, y, hexc('#a474c6'))
        _wput(cv, x, y - 1, hexc('#cd9fe4'))


def _tile_sect(cv, rng):
    """宗门：浅青石铺地，金线勾栏。"""
    for i in (0, 8, 16):
        for k in range(24):
            _wput(cv, k, i, hexc('#b9a37c'))
            _wput(cv, i, k, hexc('#b9a37c'))
    for (x, y) in [(1, 1), (9, 1), (17, 1), (1, 9), (9, 9), (17, 9), (1, 17), (9, 17), (17, 17)]:
        _wput(cv, x, y, hexc('#f0dcae'))
        _wput(cv, x + 1, y, hexc('#dcc79c'))
    for (x, y) in [(6, 6), (14, 14), (22, 6), (6, 22)]:
        _wput(cv, x, y, hexc('#e0a850'))
        _wput(cv, x, y - 1, hexc('#f7d27a'))


def _tile_town(cv, rng):
    """城镇：暖瓦屋顶错落，檐下暖灯。"""
    for row in range(0, 24, 6):
        off = 0 if (row // 6) % 2 == 0 else 3
        for col in range(0, 24, 6):
            x, y = (col + off) % 24, row
            _wrect(cv, x + 1, y + 1, 4, 4, hexc('#c8a070'))
            _wput(cv, x + 1, y + 1, hexc('#e2bd88'))
            _wput(cv, x + 4, y + 1, hexc('#e2bd88'))
            _wput(cv, x + 2, y + 2, hexc('#f0c860'))
    for _ in range(3):
        x, y = rng.randrange(24), rng.randrange(24)
        _wput(cv, x, y, hexc('#b8804a'))


def _tile_village(cv, rng):
    """村落：浅黄土地，茅檐篱笆。"""
    for y in range(2, 24, 4):
        for x in range(24):
            if (x + y) % 3 != 0:
                _wput(cv, x, y, hexc('#e0c898'))
            if (x + y) % 6 == 0:
                _wput(cv, x, y, hexc('#c9ae7c'))
    for _ in range(5):
        x, y = rng.randrange(23), rng.randrange(24)
        _wrect(cv, x, y, 2, 1, hexc('#c9a34e'))
    for _ in range(3):
        x, y = rng.randrange(24), rng.randrange(23)
        _wput(cv, x, y, hexc('#f0d27a'))
        _wput(cv, x + 1, y, hexc('#b88e4a'))


def _tile_secret(cv, rng):
    """秘境：浅褐岩地，裂隙透出幽紫灵纹。"""
    pts = [(3, 4), (7, 9), (12, 7), (16, 13), (20, 10), (5, 17), (11, 20), (18, 19)]
    for i in range(0, len(pts) - 1, 2):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        steps = max(abs(x1 - x0), abs(y1 - y0))
        for st in range(steps + 1):
            x = int(x0 + (x1 - x0) * st / max(1, steps))
            y = int(y0 + (y1 - y0) * st / max(1, steps))
            _wput(cv, x, y, hexc('#a07aa4'))
    for (x, y) in [(7, 9), (16, 13), (11, 20)]:
        _wput(cv, x, y, hexc('#c88ad8'))
        _wput(cv, x + 1, y, hexc('#9a66b0'))
    for _ in range(5):
        x, y = rng.randrange(24), rng.randrange(24)
        _wput(cv, x, y, hexc('#c0a8b8'))


def gen_night_tiles():
    _night_tile('tile_xx_wild.png', '#e0d0a8', 11, _tile_wild)
    _night_tile('tile_xx_herb.png', '#d8dca8', 12, _tile_herb)
    _night_tile('tile_xx_river.png', '#8fc0b6', 13, _tile_river)
    _night_tile('tile_xx_spirit.png', '#e4d2a6', 14, _tile_spirit)
    _night_tile('tile_xx_sect.png', '#d2bd93', 15, _tile_sect)
    _night_tile('tile_xx_town.png', '#dcc196', 16, _tile_town)
    _night_tile('tile_xx_village.png', '#e3cfa0', 17, _tile_village)
    _night_tile('tile_xx_secret.png', '#d2b9c4', 18, _tile_secret)


def gen_ui_ornaments():
    gold = hexc('#c9a44c')
    gold_dim = hexc('#6a552e')
    # 面板左上角云纹角饰 16x16 逻辑 → 32x32（其余三角由运行时翻转）
    cv = Canvas(16, 16)
    cv.hline(0, 11, 0, gold)
    cv.hline(0, 9, 1, gold_dim)
    cv.vline(0, 0, 11, gold)
    cv.vline(1, 0, 9, gold_dim)
    cv.hline(3, 8, 3, gold)
    cv.vline(3, 3, 7, gold)
    cv.hline(3, 6, 6, gold)
    cv.put(6, 5, gold)
    cv.put(2, 2, gold_dim)
    cv.put(10, 2, gold, 0.8)
    cv.put(2, 10, gold, 0.8)
    cv.save('ui_corner_cloud.png', 2)

    # 小节标记（菱形）8x8 逻辑 → 16x16
    cv = Canvas(8, 8)
    cv.poly([(3.5, 0), (7, 3.5), (3.5, 7), (0, 3.5)], gold)
    cv.poly([(3.5, 2), (5.5, 3.5), (3.5, 5), (1.5, 3.5)], hexc('#3a2e18'))
    cv.put(3, 3, gold)
    cv.save('ui_section_mark.png', 2)

    # 云纹横带 96x16 逻辑 → 192x32（面板标题下方轻云）
    cv = Canvas(96, 16)
    for x in range(96):
        y = 8 + int(math.sin(x / 96.0 * math.pi * 4) * 2)
        cv.put(x, y, hexc('#3e5278'), 0.55)
        cv.put(x, y + 1, hexc('#2a3a58'), 0.35)
        if x % 16 < 6:
            cv.put(x, y - 2, hexc('#54688e'), 0.5)
    for cx in (16, 48, 80):
        for k in range(-3, 4):
            cv.put(cx + k, 5 + abs(k) // 2, hexc('#c9a44c'), 0.8)
    cv.save('ui_cloud_band.png', 2)

    # 金色分隔线 96x6 逻辑 → 192x12
    cv = Canvas(96, 6)
    cv.hline(0, 95, 3, hexc('#8a6d34'), 0.7)
    cv.hline(20, 75, 3, hexc('#c9a44c'), 0.9)
    cv.poly([(48, 0), (51, 3), (48, 5), (45, 3)], gold)
    cv.put(48, 2, hexc('#3a2e18'))
    cv.save('ui_divider_gold.png', 2)


# ═══════════════════════════════════════════════════════════
# 9. 汇总
# ═══════════════════════════════════════════════════════════

def main():
    gen_bg_xian_mountain()
    gen_bg_sect_gate()
    gen_bg_combat_peak()
    ev_sect_hall()
    ev_tomb_ruin()
    ev_cloud_market()
    ev_alchemy_cauldron()
    ev_thunder_tril()
    ev_heart_demon()
    ev_caravan_road()
    ev_star_ruin()
    ev_spirit_spring()
    ev_beast_tide()
    ev_sword_mound()
    ev_spirit_field()
    ev_demon_rift()
    landmark('lm_mountain.png', lm_mountain)
    landmark('lm_pagoda.png', lm_pagoda)
    landmark('lm_furnace.png', lm_furnace)
    landmark('lm_tree.png', lm_tree)
    landmark('lm_bamboo.png', lm_bamboo)
    landmark('lm_pond.png', lm_pond)
    landmark('lm_sword.png', lm_sword)
    landmark('lm_altar.png', lm_altar)
    landmark('lm_cave.png', lm_cave)
    landmark('lm_field.png', lm_field)
    landmark('lm_market.png', lm_market)
    landmark('lm_waterfall.png', lm_waterfall)
    landmark('lm_peak_cloud.png', lm_peak_cloud)
    icon('ic_hp.png', ic_hp)
    icon('ic_qi.png', ic_qi)
    icon('ic_mind.png', ic_mind)
    icon('ic_karma.png', ic_karma)
    icon('ic_age.png', ic_age)
    icon('ic_stone.png', ic_stone)
    icon('ic_sword.png', ic_sword)
    icon('ic_flame.png', ic_flame)
    icon('ic_talisman.png', ic_talisman)
    icon('ic_shield.png', ic_shield)
    icon('ic_scroll.png', ic_scroll)
    icon('ic_star.png', ic_star)
    gen_ui_decor()
    gen_night_tiles()
    gen_ui_ornaments()
    gen_fx()
    print('generated xianxia art ->', OUT)


if __name__ == '__main__':
    main()
