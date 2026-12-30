/* A dog drawn from numbers: each breed is a set of measurements, so GSAP can morph one into another. */
const DOGS = {
  corgi:  { id: "n02113023", bl: 165, bh: 74, tuck: 0.95, ll: 42, lw: 21, nl: 46, hs: 35, sl: 42, sh: 22, ea: -98, el: 50, ew: 30, tl: 20, tw: 18, ta: 205, tc: 0, c1: "#c4702f", c2: "#fff6e6" },
  saluki: { id: "n02091831", bl: 155, bh: 84, tuck: 0.52, ll: 138, lw: 13, nl: 92, hs: 27, sl: 66, sh: 17, ea: 100, el: 62, ew: 24, tl: 135, tw: 8, ta: 125, tc: 110, c1: "#a8743f", c2: "#f3e2c0" },
  husky:  { id: "n02110185", bl: 165, bh: 88, tuck: 0.82, ll: 92, lw: 21, nl: 58, hs: 37, sl: 44, sh: 24, ea: -100, el: 40, ew: 26, tl: 135, tw: 28, ta: 245, tc: 190, c1: "#475461", c2: "#f7f7f2" },
  basset: { id: "n02088238", bl: 215, bh: 84, tuck: 0.95, ll: 36, lw: 27, nl: 48, hs: 36, sl: 54, sh: 30, ea: 97, el: 84, ew: 38, tl: 90, tw: 11, ta: 235, tc: 45, c1: "#7d4122", c2: "#f8ead4" },
  dane:   { id: "n02109047", bl: 178, bh: 102, tuck: 0.64, ll: 152, lw: 19, nl: 96, hs: 34, sl: 60, sh: 29, ea: 104, el: 42, ew: 28, tl: 120, tw: 10, ta: 120, tc: 50, c1: "#2c2927", c2: "#5b524c" },
  tiny:   { id: "n02085620", bl: 105, bh: 58, tuck: 0.7, ll: 60, lw: 11, nl: 42, hs: 33, sl: 25, sh: 15, ea: -112, el: 54, ew: 34, tl: 60, tw: 7, ta: 235, tc: 90, c1: "#c98d4e", c2: "#f3dcb5" },
};

const NS = "http://www.w3.org/2000/svg";
let dogCount = 0;

class Dog {
  constructor(svg, kind) {
    this.p = { ...DOGS[kind] };
    this.wag = 0;   // degrees
    this.look = 0;  // head tilt
    this.walk = 0;  // walk phase
    this.stride = 0;
    this.lid = 1;
    this.root = document.createElementNS(NS, "g");
    svg.append(this.root);
    const id = `body-${++dogCount}`;
    const make = (tag, parent = this.root, attrs = {}) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      parent.append(el);
      return el;
    };
    const line = { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" };
    this.tail = make("path", this.root, line);
    this.far = [0, 1].map(() => make("path", this.root, line));
    const clip = make("clipPath", this.root, { id });
    this.clip = make("path", clip);
    this.neck = make("path");
    this.body = make("path");
    this.chest = make("ellipse", this.root, { "clip-path": `url(#${id})` });
    this.thigh = make("ellipse");
    this.near = [0, 1].map(() => make("path", this.root, line));
    this.paws = [0, 1].map(() => make("path", this.root, line));
    this.collar = make("path", this.root, { fill: "none", stroke: "#c8322a", "stroke-width": 11, "stroke-linecap": "round" });
    this.medal = make("circle", this.root, { r: 8, fill: "#fff", stroke: "#14302a", "stroke-width": 3 });
    this.head = make("g");
    this.farEar = make("path", this.head);
    this.skull = make("circle", this.head);
    this.snout = make("path", this.head, line);
    this.muzzle = make("path", this.head, line);
    this.nose = make("ellipse", this.head, { fill: "#14201d" });
    this.eye = make("ellipse", this.head, { fill: "#14201d" });
    this.glint = make("circle", this.head, { fill: "#fff", r: 1.8 });
    this.ear = make("path", this.head, { "stroke-width": 7, "stroke-linejoin": "round" });
    this.draw();
  }

  static earPath(x, y, angle, len, w) {
    const a = (angle * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
    const P = (d, s) => `${x + ux * d + nx * s} ${y + uy * d + ny * s}`;
    return `M${P(-4, w * 0.45)}C${P(len * 0.45, w * 0.75)} ${P(len * 0.85, w * 0.3)} ${P(len, 0)}C${P(len * 0.85, -w * 0.3)} ${P(len * 0.45, -w * 0.75)} ${P(-4, -w * 0.45)}Z`;
  }

  draw() {
    const p = this.p, set = (el, a) => { for (const k in a) el.setAttribute(k, a[k]); };
    const top = -(p.ll + p.bh), L = -p.bl / 2, R = p.bl / 2, belly = top + p.bh * p.tuck;

    // Body
    const body = `M${L} ${top + 4}C${L * 0.3} ${top - 3} ${R * 0.4} ${top + 5} ${R - 4} ${top - 2}
      C${R + p.bh * 0.4} ${top + p.bh * 0.12} ${R + p.bh * 0.38} ${top + p.bh * 0.85} ${R - 4} ${top + p.bh}
      C${R * 0.3} ${top + p.bh * 1.06} ${L * 0.2} ${belly} ${L * 0.62} ${belly}
      C${L - p.bh * 0.06} ${belly + p.bh * 0.12} ${L - p.bh * 0.34} ${top + p.bh * 0.72} ${L - p.bh * 0.26} ${top + p.bh * 0.34}
      C${L - p.bh * 0.2} ${top + p.bh * 0.1} ${L - 8} ${top + 5} ${L} ${top + 4}Z`;
    set(this.body, { d: body, fill: p.c1 });
    this.clip.setAttribute("d", body);
    set(this.chest, { cx: R + p.bh * 0.1, cy: top + p.bh * 0.98, rx: p.bl * 0.42, ry: p.bh * 0.36, fill: p.c2 });

    // Legs
    const leg = (x, back, phase) => {
      const s = Math.sin(this.walk + phase) * this.stride, lift = Math.max(0, Math.cos(this.walk + phase)) * this.stride * 0.35;
      const y0 = top + p.bh * (back ? 0.62 : 0.74), foot = -p.lw / 2 - lift, knee = y0 + (foot - y0) * 0.5;
      const kx = back ? x + p.lw * 0.35 + s * 0.35 : x + s * 0.4, hx = back ? x - p.lw * 0.45 + s * 0.7 : x + s * 0.7, fx = x + s;
      const hy = back ? knee + (foot - knee) * 0.42 : knee;
      return { d: `M${x} ${y0}L${kx} ${knee}L${hx} ${hy}L${fx} ${foot}l${p.lw * 0.42} 0`, paw: `M${fx} ${foot}l${p.lw * 0.42} 0` };
    };
    const hind = L + p.lw * 0.1, fore = R - p.lw * 0.2;
    const dark = gsap.utils.interpolate(p.c1, "#14201d", 0.32);
    [leg(hind + p.lw * 1.5, true, Math.PI), leg(fore - p.lw * 1.5, false, 0)].forEach((g, i) => set(this.far[i], { d: g.d, stroke: dark, "stroke-width": p.lw }));
    [leg(hind, true, 0), leg(fore, false, Math.PI)].forEach((g, i) => {
      set(this.near[i], { d: g.d, stroke: p.c1, "stroke-width": p.lw });
      set(this.paws[i], { d: g.paw, stroke: p.c2, "stroke-width": p.lw });
    });

    set(this.thigh, { cx: hind + p.lw * 0.2, cy: top + p.bh * 0.68, rx: p.bh * 0.27 + p.lw * 0.25, ry: p.bh * 0.36 + p.ll * 0.07, fill: p.c1 });

    // Tail
    let a = ((p.ta + this.wag) * Math.PI) / 180, x = L - p.bh * 0.12, y = top + p.bh * 0.2, d = `M${x} ${y}`;
    for (let i = 0; i < 16; i++) { x += Math.cos(a) * p.tl / 16; y += Math.sin(a) * p.tl / 16; d += `L${x} ${y}`; a += (p.tc * Math.PI) / 180 / 16; }
    set(this.tail, { d, stroke: p.c1, "stroke-width": p.tw });

    // Neck and collar
    const sx = R - p.bh * 0.02, sy = top + p.bh * 0.3, hx = sx + p.nl * 0.62, hy = sy - p.nl * 0.95 - p.hs * 0.35;
    const ang = Math.atan2(hy - sy, hx - sx), nx = -Math.sin(ang), ny = Math.cos(ang);
    const wBase = p.bh * 0.42, wTop = p.hs * 0.72;
    set(this.neck, { fill: p.c1, d: `M${sx + nx * wBase * 0.6} ${sy + p.bh * 0.3}Q${sx + nx * wBase * 0.95} ${sy + ny * wBase * 0.3} ${hx + nx * wTop} ${hy + ny * wTop}L${hx - nx * wTop} ${hy - ny * wTop}L${sx - nx * wBase} ${sy - ny * wBase}Z` });
    const t = 0.46, cx = sx + (hx - sx) * t, cy = sy + (hy - sy) * t, cw = (wBase + (wTop - wBase) * t) * 0.95;
    set(this.collar, { d: `M${cx - nx * cw} ${cy - ny * cw}Q${cx - Math.cos(ang) * 9} ${cy - Math.sin(ang) * 9} ${cx + nx * cw} ${cy + ny * cw}` });
    set(this.medal, { cx: cx + nx * cw * 0.95 + 3, cy: cy + ny * cw * 0.95 + 13 });

    // Head
    const tip = hx + p.hs * 0.55 + p.sl, sny = hy + p.hs * 0.3;
    set(this.skull, { cx: hx, cy: hy, r: p.hs, fill: p.c1 });
    set(this.snout, { d: `M${hx + p.hs * 0.3} ${sny - 3}L${tip - p.sh / 2} ${sny + 1}`, stroke: p.c1, "stroke-width": p.sh + 5 });
    set(this.muzzle, { d: `M${hx + p.hs * 0.45} ${sny + 5}L${tip - p.sh / 2} ${sny + 3}`, stroke: p.c2, "stroke-width": p.sh * 0.8 });
    set(this.nose, { cx: tip, cy: sny - p.sh * 0.28, rx: p.sh * 0.3 + 2, ry: p.sh * 0.24 + 2 });
    const ex = hx + p.hs * 0.42, ey = hy - p.hs * 0.16;
    set(this.eye, { cx: ex, cy: ey, rx: 4.6, ry: 5.4 * this.lid });
    set(this.glint, { cx: ex + 1.6, cy: ey - 2, opacity: this.lid > 0.6 ? 1 : 0 });
    const earColor = gsap.utils.interpolate(p.c1, "#14201d", 0.22), up = p.ea < 0, eax = hx - p.hs * (up ? 0.3 : 0.4), eay = hy - p.hs * (up ? 0.62 : 0.5);
    set(this.ear, { d: Dog.earPath(eax, eay, p.ea, p.el, p.ew), fill: earColor, stroke: earColor });
    set(this.farEar, { d: Dog.earPath(eax + p.hs * 0.7, eay - 2, up ? p.ea + 22 : p.ea - 12, p.el * (up ? 0.92 : 0.5), p.ew * 0.85), fill: dark });
    this.head.setAttribute("transform", `rotate(${this.look} ${hx - p.hs * 0.4} ${hy + p.hs * 0.5})`);
  }
}
