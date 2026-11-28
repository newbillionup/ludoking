// Taxta (SVG), taslar hám 3D kubik
import { PATH, HOME, STARS, START, COLORS, tokenXY, stepsBetween, LAST } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
export const COL = {
  red:    { main: '#f0435a', light: '#ff8a96', dark: '#b51f36' },
  green:  { main: '#1fbf6a', light: '#6fe7a6', dark: '#0f8a49' },
  yellow: { main: '#f9b70f', light: '#ffe07a', dark: '#c58800' },
  blue:   { main: '#2e7bf6', light: '#86b6ff', dark: '#1a52b8' },
};
const ROT_STEPS = { red: 3, green: 2, yellow: 1, blue: 0 }; // óz reńiń tómengi-shepte turadı
const CORNERS = ['tl', 'tr', 'br', 'bl'];
const COLOR_CORNER = { red: 0, green: 1, yellow: 2, blue: 3 };

const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e); return e;
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const starPath = (cx, cy, R = 0.32, r = 0.14) => {
  let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(3) + ' ' + (cy + rr * Math.sin(a)).toFixed(3); }
  return d + 'Z';
};

export class Board {
  constructor(svg, { onTokenTap, sfx } = {}) {
    this.svg = svg; this.onTokenTap = onTokenTap; this.sfx = sfx || {};
    this.rot = 0; this.tokens = new Map(); this.queue = Promise.resolve(); this.piece = 'classic';
    svg.setAttribute('viewBox', '-0.3 -0.3 15.6 15.6');
    this.draw();
  }

  cornerOf(color) { return CORNERS[(COLOR_CORNER[color] + this.rot) % 4]; }

  setView(myColor) {
    this.rot = myColor ? ROT_STEPS[myColor] : 0;
    this.rotG.setAttribute('transform', `rotate(${this.rot * 90} 7.5 7.5)`);
    for (const t of this.tokens.values()) t.body.setAttribute('transform', `rotate(${-this.rot * 90})`);
  }

  setPiece(p) { this.piece = p; this.svg.dataset.piece = p; for (const [k, t] of this.tokens) { t.g.remove(); } this.tokens.clear(); }

  draw() {
    const s = this.svg; s.innerHTML = '';
    const defs = el('defs', {}, s);
    for (const c of COLORS) {
      const C = COL[c];
      const rg = el('radialGradient', { id: 'tk-' + c, cx: '35%', cy: '30%', r: '75%' }, defs);
      el('stop', { offset: '0%', 'stop-color': C.light }, rg); el('stop', { offset: '55%', 'stop-color': C.main }, rg); el('stop', { offset: '100%', 'stop-color': C.dark }, rg);
      const lg = el('linearGradient', { id: 'q-' + c, x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
      el('stop', { offset: '0%', 'stop-color': C.light, class: 'qs1' }, lg); el('stop', { offset: '100%', 'stop-color': C.main }, lg);
    }
    const fl = el('linearGradient', { id: 'flame', x1: 0, y1: 1, x2: 0, y2: 0 }, defs);
    el('stop', { offset: '0%', 'stop-color': '#ff3d00' }, fl); el('stop', { offset: '55%', 'stop-color': '#ff9100' }, fl); el('stop', { offset: '100%', 'stop-color': '#ffe57f' }, fl);
    const sh = el('filter', { id: 'soft', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
    el('feGaussianBlur', { stdDeviation: '0.06' }, sh);
    const glow = el('filter', { id: 'glow', x: '-80%', y: '-80%', width: '260%', height: '260%' }, defs);
    el('feGaussianBlur', { stdDeviation: '0.12', result: 'b' }, glow);
    const m = el('feMerge', {}, glow); el('feMergeNode', { in: 'b' }, m); el('feMergeNode', { in: 'SourceGraphic' }, m);

    const rot = this.rotG = el('g', {}, s);
    // bir úlken quti
    el('rect', { x: 0, y: 0, width: 15, height: 15, rx: 0.9, class: 'b-bg' }, rot);
    // bazalar
    const base = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] };
    for (const c of COLORS) {
      const [x, y] = base[c];
      const rr = { red: '0.9 0 0 0', green: '0 0.9 0 0', yellow: '0 0 0.9 0', blue: '0 0 0 0.9' };
      el('path', { d: roundRect(x, y, 6, 6, c), fill: `url(#q-${c})`, class: 'b-quad' }, rot);
      el('rect', { x: x + 0.85, y: y + 0.85, width: 4.3, height: 4.3, rx: 0.7, class: 'b-inner' }, rot);
      for (const [sx, sy] of [[1.95, 1.95], [4.05, 1.95], [1.95, 4.05], [4.05, 4.05]]) {
        el('circle', { cx: x + sx, cy: y + sy, r: 0.66, class: 'b-slot', stroke: COL[c].main, fill: COL[c].main }, rot);
      }
    }
    // reńli kletkalar
    const fill = (r, c, color) => el('rect', { x: c, y: r, width: 1, height: 1, fill: COL[color].main, class: 'b-cell' }, rot);
    for (const c of COLORS) { HOME[c].forEach(([r, cc]) => fill(r, cc, c)); const [sr, sc] = PATH[START[c]]; fill(sr, sc, c); }
    // sızıqlar — qollar boyınsha bir torda
    const lines = el('g', { class: 'b-lines' }, rot);
    const L = (x1, y1, x2, y2) => el('line', { x1, y1, x2, y2 }, lines);
    for (let i = 6; i <= 9; i++) { L(i, 0, i, 6); L(i, 9, i, 15); L(0, i, 6, i); L(9, i, 15, i); }
    for (let i = 1; i <= 5; i++) { L(6, i, 9, i); L(6, 15 - i, 9, 15 - i); L(i, 6, i, 9); L(15 - i, 6, 15 - i, 9); }
    // juldızlar (qáwipsiz kletkalar)
    for (const a of STARS) { const [r, c] = PATH[a]; el('path', { d: starPath(c + 0.5, r + 0.5), class: 'b-star' }, rot); }
    for (const c of COLORS) { const [r, cc] = PATH[START[c]]; el('path', { d: starPath(cc + 0.5, r + 0.5, 0.26, 0.11), class: 'b-star on' }, rot); }
    // kiriw strelkaları
    const arrows = [[0.5, 7.5, 0, 'red'], [7.5, 0.5, 90, 'green'], [14.5, 7.5, 180, 'yellow'], [7.5, 14.5, 270, 'blue']];
    for (const [x, y, a, c] of arrows) el('path', { d: 'M-0.26 0 H0.22 M0.06 -0.17 L0.24 0 L0.06 0.17', transform: `translate(${x} ${y}) rotate(${a})`, class: 'b-arrow', stroke: COL[c].main }, rot);
    // oray
    const tri = { red: '6,6 6,9 7.5,7.5', green: '6,6 9,6 7.5,7.5', yellow: '9,6 9,9 7.5,7.5', blue: '6,9 9,9 7.5,7.5' };
    for (const c of COLORS) el('polygon', { points: tri[c], fill: `url(#q-${c})`, class: 'b-tri' }, rot);
    el('circle', { cx: 7.5, cy: 7.5, r: 0.42, class: 'b-hub' }, rot);
    el('rect', { x: 0, y: 0, width: 15, height: 15, rx: 0.9, class: 'b-frame' }, rot);
    this.tokenLayer = el('g', { class: 'tokens' }, rot);
    this.fxLayer = el('g', { class: 'fx' }, rot);

    function roundRect(x, y, w, h, c) {
      const r = 0.9;
      if (c === 'red') return `M${x} ${y + r}Q${x} ${y} ${x + r} ${y}H${x + w}V${y + h}H${x}Z`;
      if (c === 'green') return `M${x} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}H${x}Z`;
      if (c === 'yellow') return `M${x} ${y}H${x + w}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x}Z`;
      return `M${x} ${y}H${x + w}V${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}Z`;
    }
  }

  makeToken(key, color) {
    const g = el('g', { class: 'tk', 'data-k': key, 'data-c': color }, this.tokenLayer);
    const body = el('g', { class: 'tk-body', transform: `rotate(${-this.rot * 90})` }, g);
    const inner = el('g', { class: 'tk-in' }, body);
    el('circle', { r: 0.62, class: 'tk-hit' }, inner);
    el('circle', { r: 0.5, class: 'tk-ring' }, inner);
    if (this.piece === 'phoenix') {
      el('path', { d: 'M0 -0.78 C0.22 -0.5 0.5 -0.32 0.42 0.06 C0.36 0.34 0.16 0.42 0 0.42 C-0.16 0.42 -0.36 0.34 -0.42 0.06 C-0.5 -0.32 -0.22 -0.5 0 -0.78Z', fill: 'url(#flame)', class: 'tk-flame', filter: 'url(#glow)' }, inner);
      el('path', { d: 'M-0.36 0 C-0.62 -0.12 -0.72 -0.34 -0.66 -0.5 C-0.5 -0.34 -0.42 -0.22 -0.3 -0.16Z M0.36 0 C0.62 -0.12 0.72 -0.34 0.66 -0.5 C0.5 -0.34 0.42 -0.22 0.3 -0.16Z', fill: '#ff9100', class: 'tk-wing' }, inner);
      el('ellipse', { cx: 0, cy: 0.33, rx: 0.33, ry: 0.1, fill: '#000', opacity: 0.25, filter: 'url(#soft)' }, inner);
      el('circle', { r: 0.3, cy: 0.04, fill: `url(#tk-${color})`, stroke: '#fff', 'stroke-width': 0.06 }, inner);
      el('circle', { r: 0.1, cy: 0.04, fill: '#ffe57f' }, inner);
    } else {
      el('ellipse', { cx: 0, cy: 0.34, rx: 0.36, ry: 0.11, fill: '#000', opacity: 0.28, filter: 'url(#soft)' }, inner);
      el('circle', { r: 0.4, cy: 0.07, fill: COL[color].dark }, inner);
      el('circle', { r: 0.4, fill: `url(#tk-${color})` }, inner);
      el('circle', { r: 0.25, fill: 'none', stroke: '#fff', 'stroke-width': 0.075, opacity: 0.95 }, inner);
      el('circle', { r: 0.1, fill: '#fff', opacity: 0.95 }, inner);
      el('ellipse', { cx: -0.13, cy: -0.17, rx: 0.15, ry: 0.08, fill: '#fff', opacity: 0.5, transform: 'rotate(-25 -0.13 -0.17)' }, inner);
    }
    g.addEventListener('click', () => { if (g.classList.contains('can')) this.onTokenTap?.(key); });
    const t = { g, body, inner, color, x: null, y: null, s: 1 };
    this.tokens.set(key, t);
    return t;
  }

  place(t, x, y, s = 1, instant = false) {
    if (instant) t.g.style.transition = 'none';
    t.g.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    t.x = x; t.y = y; t.s = s;
    if (instant) { t.g.getBoundingClientRect(); t.g.style.transition = ''; }
  }

  // Barlıq taslardıń aqırǵı ornı (bir kletkadaǵılar kishireyip qatar turadı)
  layout(state) {
    const res = new Map(); const groups = new Map();
    for (const u of state.order) {
      if (state.out.includes(u)) continue;
      const c = state.colors[u];
      state.tokens[u].forEach((p, i) => {
        const [x, y] = tokenXY(c, p, i);
        const key = `${u}:${i}`;
        const big = p < 0;
        const cell = big ? key : `${x.toFixed(2)},${y.toFixed(2)}`;
        if (!groups.has(cell)) groups.set(cell, []);
        groups.get(cell).push({ key, x, y, big, fin: p === LAST });
      });
    }
    for (const arr of groups.values()) {
      const n = arr.length;
      arr.forEach((o, k) => {
        if (n === 1) { res.set(o.key, [o.x, o.y, o.big ? 1.32 : o.fin ? 0.7 : 1]); return; }
        const sc = o.fin ? 0.5 : n === 2 ? 0.74 : 0.62;
        const rad = o.fin ? 0.18 : n === 2 ? 0.2 : 0.25;
        const a = (Math.PI * 2 * k) / n - Math.PI / 4;
        res.set(o.key, [o.x + Math.cos(a) * rad, o.y + Math.sin(a) * rad, sc]);
      });
    }
    return res;
  }

  render(state, { animate = null, movable = [], me = null } = {}) {
    this.queue = this.queue.then(() => this._render(state, animate, movable, me)).catch(e => console.error(e));
    return this.queue;
  }

  async _render(state, mv, movable, me) {
    const target = this.layout(state);
    // jańa taslar
    for (const u of state.order) for (let i = 0; i < 4; i++) {
      const key = `${u}:${i}`;
      if (!this.tokens.has(key) && !state.out.includes(u)) { const t = this.makeToken(key, state.colors[u]); const p = target.get(key); if (p) this.place(t, ...p, true); }
    }
    // shıqqan oyınshılardıń tasları
    for (const [key, t] of this.tokens) if (!target.has(key)) { t.g.classList.add('gone'); setTimeout(() => t.g.remove(), 400); this.tokens.delete(key); }
    for (const t of this.tokens.values()) t.g.classList.remove('can');

    if (mv) {
      const key = `${mv.uid}:${mv.ti}`; const t = this.tokens.get(key);
      if (t) {
        this.tokenLayer.appendChild(t.g);
        const color = state.colors[mv.uid];
        for (const p of stepsBetween(mv.from, mv.to)) {
          const [x, y] = tokenXY(color, p, mv.ti);
          this.place(t, x, y, 1.08);
          t.inner.classList.remove('hop'); void t.inner.getBBox(); t.inner.classList.add('hop');
          this.sfx.step?.();
          await wait(mv.from < 0 ? 260 : 165);
        }
        if (mv.captured?.length) {
          this.burst(t.x, t.y, COL[color].main);
          this.sfx.capture?.();
          await wait(120);
        } else if (mv.to === LAST) { this.burst(t.x, t.y, '#ffd54a'); this.sfx.home?.(); }
      }
    }
    for (const [key, p] of target) { const t = this.tokens.get(key); if (t) this.place(t, ...p); }
    for (const i of movable) { const t = this.tokens.get(`${me}:${i}`); if (t) { t.g.classList.add('can'); this.tokenLayer.appendChild(t.g); } }
    await wait(mv?.captured?.length ? 380 : 60);
  }

  burst(x, y, color) {
    const g = el('g', { transform: `translate(${x} ${y})`, class: 'burst' }, this.fxLayer);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const c = el('circle', { r: 0.09, fill: color }, g);
      c.style.setProperty('--dx', (Math.cos(a) * 0.9).toFixed(2) + 'px');
      c.style.setProperty('--dy', (Math.sin(a) * 0.9).toFixed(2) + 'px');
    }
    el('circle', { r: 0.3, fill: 'none', stroke: color, 'stroke-width': 0.08, class: 'ring' }, g);
    setTimeout(() => g.remove(), 700);
  }
}

// ---------- 3D kubik ----------
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };

export function diceHTML() {
  let faces = '';
  for (let f = 1; f <= 6; f++) {
    let pips = ''; for (let i = 1; i <= 9; i++) pips += `<i class="${PIPS[f].includes(i) ? 'on' : ''}"></i>`;
    faces += `<div class="face f${f}">${pips}</div>`;
  }
  return `<div class="dice"><div class="cube">${faces}</div></div>`;
}

export class Dice {
  constructor(root) { this.root = root; this.cube = root.querySelector('.cube'); this.spinX = 0; this.spinY = 0; this.value = 1; this.show(1, false); }
  show(v, anim = true) {
    const [fx, fy] = FACE_ROT[v] || [0, 0];
    if (anim) { this.spinX += 720 + 360 * Math.floor(Math.random() * 2); this.spinY += 720 + 360 * Math.floor(Math.random() * 2); }
    this.cube.style.transition = anim ? 'transform .85s cubic-bezier(.2,.9,.25,1.05)' : 'none';
    this.cube.style.transform = `rotateX(${this.spinX + fx - 18}deg) rotateY(${this.spinY + fy + 22}deg)`;
    this.value = v;
    if (anim) { this.root.classList.remove('bounce'); void this.root.offsetWidth; this.root.classList.add('bounce'); }
  }
}
