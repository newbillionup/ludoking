// LudoKar — oyın dvigateli (taza logika, DOM joq). Brauzerde de, Node'da da isleydi.
export const TURN_MS = 20000;        // bir júriske waqıt
export const MAX_MISSED = 3;         // 3 ret ótkerip jiberse — oyınnan shıǵadı + 1 saat blok
export const BLOCK_MS = 60 * 60 * 1000;
export const COLORS = ['red', 'green', 'yellow', 'blue']; // saat strelkası boyınsha
export const START = { red: 0, green: 13, yellow: 26, blue: 39 };
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const STARS = [8, 21, 34, 47];

// 52 kletkalı ulıwma jol [qatar, baǵana]
export const PATH = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],
  [0,8],[1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],
  [8,14],[8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],
  [14,6],[13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],
  [6,0],
];
export const HOME = {
  red:    [[7,1],[7,2],[7,3],[7,4],[7,5]],
  green:  [[1,7],[2,7],[3,7],[4,7],[5,7]],
  yellow: [[7,13],[7,12],[7,11],[7,10],[7,9]],
  blue:   [[13,7],[12,7],[11,7],[10,7],[9,7]],
};
// oray (x,y) koordinatalarda (kletka birliginde)
export const FINISH = { red: [6.55, 7.5], green: [7.5, 6.55], yellow: [8.45, 7.5], blue: [7.5, 8.45] };
const BASE_OFF = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] }; // [x,y]
const BASE_SLOTS = [[1.95, 1.95], [4.05, 1.95], [1.95, 4.05], [4.05, 4.05]];
export const LAST = 56; // 0..50 jol, 51..55 úy baǵanası, 56 — jetti

export function absIndex(color, p) { return p >= 0 && p <= 50 ? (START[color] + p) % 52 : null; }

// tastıń ekrandaǵı orayı [x, y]
export function tokenXY(color, p, i) {
  if (p < 0) { const o = BASE_OFF[color], s = BASE_SLOTS[i]; return [o[0] + s[0], o[1] + s[1]]; }
  if (p <= 50) { const [r, c] = PATH[absIndex(color, p)]; return [c + 0.5, r + 0.5]; }
  if (p <= 55) { const [r, c] = HOME[color][p - 51]; return [c + 0.5, r + 0.5]; }
  return FINISH[color].slice();
}

// p -> np aralıǵındaǵı qádemler (animaciya ushın)
export function stepsBetween(from, to) {
  if (from < 0) return [0];
  const out = []; for (let p = from + 1; p <= to; p++) out.push(p); return out;
}

export function normalize(s) {
  if (!s) return s;
  s.out = s.out || []; s.finished = s.finished || []; s.missed = s.missed || {};
  s.outReason = s.outReason || {}; s.stats = s.stats || {}; s.teams = s.teams || null;
  s.order = s.order || []; s.tokens = s.tokens || {};
  for (const u of s.order) {
    const t = s.tokens[u]; const arr = [];
    for (let i = 0; i < 4; i++) arr.push(t && t[i] != null ? t[i] : -1);
    s.tokens[u] = arr;
  }
  return s;
}

function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Reńlerdi bóliw. players: [{uid, pref}] — qosılıw tártibinde (0 — otaw iyesi)
export function assignColors(players, mode, rnd = Math.random) {
  const map = {};
  const n = players.length;
  if (mode === 'team') {
    players.forEach((p, i) => { map[p.uid] = COLORS[i]; });
    return map;
  }
  if (mode === 'random') {
    const cols = n === 2 ? (rnd() < 0.5 ? ['red', 'yellow'] : ['green', 'blue']) : shuffle(COLORS, rnd).slice(0, n);
    shuffle(players, rnd).forEach((p, i) => { map[p.uid] = cols[i]; });
    return map;
  }
  if (n === 2) {
    const pref = players[0].pref;
    const pair = (pref === 'green' || pref === 'blue') ? ['green', 'blue'] : ['red', 'yellow'];
    const hostCol = pair.includes(pref) ? pref : pair[0];
    map[players[0].uid] = hostCol;
    map[players[1].uid] = pair.find(c => c !== hostCol);
    return map;
  }
  const free = COLORS.slice();
  const rest = [];
  for (const p of players) {
    if (p.pref && free.includes(p.pref)) { map[p.uid] = p.pref; free.splice(free.indexOf(p.pref), 1); }
    else rest.push(p);
  }
  for (const p of rest) map[p.uid] = free.shift();
  return map;
}

export function createGame(players, mode, now, rnd = Math.random) {
  const colors = assignColors(players, mode, rnd);
  const order = players.map(p => p.uid).sort((a, b) => COLORS.indexOf(colors[a]) - COLORS.indexOf(colors[b]));
  const tokens = {}; const stats = {};
  for (const u of order) { tokens[u] = [-1, -1, -1, -1]; stats[u] = { captures: 0, sixes: 0 }; }
  if (mode === 'random') for (const u of order) tokens[u][0] = 0; // hár kimniń bir tası taxtada baslanadı
  let teams = null;
  if (mode === 'team') { teams = {}; for (const u of order) teams[u] = (colors[u] === 'red' || colors[u] === 'yellow') ? 0 : 1; }
  return normalize({
    mode, order, colors, tokens, teams, stats,
    turn: mode === 'random' ? Math.floor(rnd() * order.length) : 0,
    phase: 'roll', dice: 0, rollId: 0, moveId: 0, sixes: 0,
    deadline: now + TURN_MS, updated: now,
    missed: {}, out: [], outReason: {}, finished: [],
    over: false, results: null, lastMove: null, lastEvent: null,
  });
}

export const isActive = (s, u) => !s.out.includes(u) && !s.finished.includes(u);
const sameTeam = (s, a, b) => a === b || (s.teams && s.teams[a] === s.teams[b]);
export const current = s => s.order[s.turn];

export function movable(s, uid, dice = s.dice) {
  const res = [];
  if (!dice) return res;
  s.tokens[uid].forEach((p, i) => {
    if (p < 0) { if (dice === 6) res.push(i); }
    else if (p < LAST && p + dice <= LAST) res.push(i);
  });
  return res;
}

function nextTurn(s, now) {
  s.sixes = 0; s.phase = 'roll'; s.deadline = now + TURN_MS;
  const n = s.order.length;
  for (let k = 1; k <= n; k++) {
    const idx = (s.turn + k) % n;
    if (isActive(s, s.order[idx])) { s.turn = idx; return; }
  }
}

function finishGame(s, winnersTeam = null) {
  s.over = true; s.phase = 'over';
  const results = []; let place = 1;
  if (s.teams) {
    const win = winnersTeam;
    for (const u of s.order) {
      const left = s.out.includes(u);
      results.push({ uid: u, team: s.teams[u], win: s.teams[u] === win, place: s.teams[u] === win ? 1 : 2, left, color: s.colors[u] });
    }
    results.sort((a, b) => a.place - b.place);
  } else {
    for (const u of s.finished) results.push({ uid: u, place: place++, left: false, color: s.colors[u] });
    for (const u of s.order) if (isActive(s, u)) results.push({ uid: u, place: place++, left: false, color: s.colors[u] });
    for (const u of s.out.slice().reverse()) results.push({ uid: u, place: place++, left: true, reason: s.outReason[u] || 'left', color: s.colors[u] });
  }
  s.results = results;
}

function checkOver(s) {
  if (s.teams) {
    for (const T of [0, 1]) {
      const mem = s.order.filter(u => s.teams[u] === T);
      if (mem.length && mem.every(u => s.finished.includes(u))) { finishGame(s, T); return true; }
    }
    for (const T of [0, 1]) {
      const mem = s.order.filter(u => s.teams[u] === T);
      if (!mem.some(u => isActive(s, u))) { finishGame(s, 1 - T); return true; } // aktiv aǵzası qalmadı
    }
    return false;
  }
  if (s.order.filter(u => isActive(s, u)).length <= 1) { finishGame(s); return true; }
  return false;
}

// ---- Háreketler. Hár biri state'ti ózgertedi hám true/false qaytaradı ----
export function roll(s, uid, dice, now) {
  normalize(s);
  if (s.over || current(s) !== uid || s.phase !== 'roll') return false;
  s.dice = dice; s.rollId++; s.updated = now; s.lastEvent = null;
  if (dice === 6) { s.sixes++; s.stats[uid].sixes = (s.stats[uid].sixes || 0) + 1; } else s.sixes = 0;
  if (s.sixes >= 3) { s.lastEvent = { type: 'three6', uid }; nextTurn(s, now); return true; }
  if (movable(s, uid).length === 0) { nextTurn(s, now); return true; }
  s.phase = 'move'; s.deadline = now + TURN_MS;
  return true;
}

export function move(s, uid, ti, now, fromTimeout = false) {
  normalize(s);
  if (s.over || current(s) !== uid || s.phase !== 'move') return false;
  if (!movable(s, uid).includes(ti)) return false;
  const color = s.colors[uid];
  const from = s.tokens[uid][ti];
  const to = from < 0 ? 0 : from + s.dice;
  s.tokens[uid][ti] = to;
  const captured = [];
  let extra = s.dice === 6;
  if (to <= 50) {
    const a = absIndex(color, to);
    if (!SAFE.has(a)) {
      for (const o of s.order) {
        if (sameTeam(s, o, uid) || !isActive(s, o)) continue;
        s.tokens[o].forEach((p, j) => {
          if (p >= 0 && p <= 50 && absIndex(s.colors[o], p) === a) { s.tokens[o][j] = -1; captured.push({ uid: o, ti: j, from: p }); }
        });
      }
    }
  }
  if (captured.length) { extra = true; s.stats[uid].captures = (s.stats[uid].captures || 0) + captured.length; }
  let done = false;
  if (to === LAST) {
    extra = true;
    if (s.tokens[uid].every(p => p === LAST)) { s.finished.push(uid); done = true; }
  }
  s.moveId++; s.updated = now;
  s.lastMove = { uid, ti, from, to, captured, id: s.moveId };
  if (checkOver(s)) return true;
  if (extra && !done && !fromTimeout) { s.phase = 'roll'; s.deadline = now + TURN_MS; }
  else nextTurn(s, now);
  return true;
}

export function removePlayer(s, uid, reason, now) {
  normalize(s);
  if (s.over || !s.order.includes(uid) || s.out.includes(uid) || s.finished.includes(uid)) return false;
  const wasTurn = current(s) === uid;
  s.out.push(uid); s.outReason[uid] = reason;
  s.lastEvent = { type: 'out', uid, reason };
  s.updated = now;
  if (checkOver(s)) return true;
  if (wasTurn) nextTurn(s, now);
  return true;
}

// Waqıt ótip ketse (qálegen klient shaqıra aladı — tranzakciya ishinde)
export function timeout(s, now, grace = 1200) {
  normalize(s);
  if (s.over || now < s.deadline + grace) return false;
  const uid = current(s);
  s.missed[uid] = (s.missed[uid] || 0) + 1;
  if (s.missed[uid] >= MAX_MISSED) return removePlayer(s, uid, 'afk', now);
  s.lastEvent = { type: 'missed', uid, n: s.missed[uid] };
  nextTurn(s, now); s.updated = now;
  return true;
}

// Reyting ózgerisi (bot ta usı formulanı qollanadı)
export function ratingDelta(results, r) {
  if (r.left) return -25;
  if (results.some(x => x.team != null)) return r.win ? 20 : -20;
  const n = results.length;
  const table = { 2: [25, -25], 3: [25, 5, -20], 4: [25, 10, -10, -25] }[n] || [25, -25];
  return table[r.place - 1] ?? -25;
}

// Avtomat oyınshı (demo / test ushın): eń jaqsı júristi tańlaydı
export function botPick(s, uid) {
  const mv = movable(s, uid); if (!mv.length) return -1;
  const color = s.colors[uid];
  let best = mv[0], bestScore = -1e9;
  for (const i of mv) {
    const p = s.tokens[uid][i]; const to = p < 0 ? 0 : p + s.dice; let sc = to;
    if (to === LAST) sc += 60;
    if (p < 0) sc += 40;
    if (to <= 50) {
      const a = absIndex(color, to);
      if (SAFE.has(a)) sc += 15;
      for (const o of s.order) if (!sameTeam(s, o, uid) && isActive(s, o))
        s.tokens[o].forEach(q => { if (q >= 0 && q <= 50 && absIndex(s.colors[o], q) === a && !SAFE.has(a)) sc += 80; });
    }
    if (sc > bestScore) { bestScore = sc; best = i; }
  }
  return best;
}
