// LudoKar — oyın WebApp
import { store, DEMO, ping } from './db.js';
import { inviteLink } from './config.js';
import { tg, getMe, loadSettings, loadLocalSettings, withTimeout, saveSettings, settings, initTelegram, haptic, sfx, toast, openSheet, closeSheet, confirmBox, avatarHTML, esc, $, $$, t } from './core.js';
import * as E from './engine.js';
import { Board, Dice, diceHTML, COL } from './board.js';
import { Voice } from './voice.js';
import { icon } from './icons.js';

const MODE_IC = { standart: '👤', random: '🎲', team: '👥' };
const START_DELAY = 5500;           // baslaw túymesi 5-6 sekundtan keyin
let db = null;
const me = getMe();
loadLocalSettings(me);
initTelegram({ game: true });

let room = null, S = null, prev = null, joinedTried = false, lobbyReadyAt = 0, shownOver = false, busy = false;
let voice = null, micOn = false, lastTimeoutTry = 0, openedAt = Date.now(), myOutShown = false;
const dice = { el: null, obj: null };
const q = new URLSearchParams(location.search);
let rid = tg?.initDataUnsafe?.start_param || q.get('room') || q.get('tgWebAppStartParam');
if (rid && rid.startsWith('r_')) rid = rid.slice(2);
if (!rid && !DEMO) location.replace('cabinet.html' + location.search);


// ---------- ekranlar ----------
function show(id) { $$('.screen').forEach(s => s.classList.toggle('show', s.id === id)); $('#dock').hidden = !(id === 'lobby' || id === 'game'); }
function message(ic, title, text, btnText, onBtn) {
  $('#msg-ic').innerHTML = ic; $('#msg-title').textContent = title; $('#msg-text').textContent = text || '';
  const b = $('#msg-btn'); b.textContent = btnText || t('close'); b.onclick = onBtn || (() => tg ? tg.close() : history.back());
  show('msg');
}

let blockedUntil = 0;

// ---------- taxta ----------
const board = new Board($('#board'), { onTokenTap: k => doMove(+k.split(':')[1]), sfx });
board.setPiece(settings.piece);
dice.el = document.createElement('div'); dice.el.innerHTML = diceHTML(); dice.el = dice.el.firstElementChild;
dice.obj = new Dice(dice.el);
dice.el.addEventListener('click', doRoll);

// dock
$('#b-menu').innerHTML = icon('menu'); $('#b-chat').innerHTML = icon('chat'); $('#b-mic').innerHTML = icon('micOff');
$('#b-menu').onclick = openMenu; $('#b-chat').onclick = openChat; $('#b-mic').onclick = toggleMic;
document.addEventListener('pointerdown', () => { sfx.unlock(); voice?.resumeAudio(); }, { once: false, passive: true });

// ---------- iske túsiriw (bet hesh qashan bos qalmaydı) ----------
async function main() {
  try {
    db = await withTimeout(store(), 10000, null);
    if (!db) throw new Error('timeout');
  } catch (e) {
    message('📡', 'Serverge baylanıs joq', 'Internetti tekserip, qaytadan ashıń. (Firebase: ' + (e.message || e) + ')', 'Qayta júklew', () => location.reload());
    return;
  }
  await loadSettings(me);
  board.setPiece(settings.piece);
  if (DEMO) rid = await setupDemo();
  if (!DEMO) blockedUntil = (await withTimeout(db.once(`blocks/${me.id}`), 5000, 0)) || 0;
  // presence + chat
  db.set(`rooms/${rid}/online/${me.id}`, true); db.onLeave(`rooms/${rid}/online/${me.id}`, null);
  db.onChildAdded(`rooms/${rid}/chat`, (k, m) => { if (m && m.t > openedAt - 3000) showBubble(m); });
  const slow = setTimeout(() => { if (!room) message('📡', 'Júklenip atır…', 'Server juwap bermey atır. Internetti tekseriń.', 'Qayta júklew', () => location.reload()); }, 12000);
  db.sub(`rooms/${rid}`, r => { clearTimeout(slow); room = r; onRoom().catch(e => console.error(e)); });
  window.__lkReady = true;
}

async function onRoom() {
  if (!room || !room.status || room.status === 'cancelled') { message('🎲', t('room_gone'), '', t('to_cabinet'), () => location.href = 'cabinet.html' + location.search); return; }
  const players = room.players || {};
  if (room.status === 'lobby') {
    if (!players[me.id] || players[me.id].joined === false) {
      if (blockedUntil > db.now() && !players[me.id]) {
        message(icon('lock'), t('blocked'), t('blocked_left', { m: Math.ceil((blockedUntil - db.now()) / 60000) }));
        return;
      }
      if (room.kicked?.[me.id]) { message('🚫', t('you_kicked'), ''); return; }
      if (!joinedTried) { joinedTried = true; await tryJoin(); return; }
      if (!players[me.id]) { message('🎲', Object.keys(players).length >= maxPlayers() ? t('room_full') : t('not_in_room'), ''); return; }
    }
    renderLobby(); maybeAutoStartTournament(); return;
  }
  S = E.normalize(room.state);
  renderGame();
}

const maxPlayers = () => room?.max || (room?.tournament ? 2 : 4);
const minPlayers = () => room?.mode === 'team' ? 4 : 2;
const pName = uid => room?.players?.[uid]?.name || 'Oyınshı';
const pPhoto = uid => room?.players?.[uid]?.photo || '';

async function tryJoin() {
  const now = db.now();
  const res = await db.tx(`rooms/${rid}`, r => {
    if (!r || r.status !== 'lobby') return undefined;
    r.players = r.players || {};
    if (r.kicked?.[me.id]) return undefined;
    if (r.allowed && !r.allowed[me.id]) return undefined;
    const ex = r.players[me.id];
    if (ex && ex.joined !== false) return undefined;
    const count = Object.values(r.players).filter(p => p.joined !== false).length;
    if (!ex && count >= (r.max || (r.tournament ? 2 : 4))) return undefined;
    r.players[me.id] = { ...(ex || {}), name: settings.nick || me.name, photo: me.photo, pref: settings.color, joined: ex?.at || now, at: ex?.at || now };
    return r;
  });
  if (res.committed) { db.push('events', { type: 'join', rid, uid: me.id, t: now }).then(ping); haptic('success'); }
  else onRoom();
}

// ---------- LOBBY ----------
function renderLobby() {
  show('lobby');
  const players = Object.entries(room.players || {}).filter(([, p]) => p.joined !== false).sort((a, b) => a[1].joined - b[1].joined);
  const max = maxPlayers(), n = players.length;
  $('#l-mode').innerHTML = `${MODE_IC[room.mode] || '👤'} ${t('mode_' + room.mode)}${room.tournament ? ' · 🏆' : ''}`;
  $('#l-title').textContent = t('waiting');
  $('#l-n').textContent = n; $('#l-max').textContent = max;
  let html = '';
  for (let i = 0; i < max; i++) {
    const p = players[i];
    if (p) {
      const [uid, d] = p; const isMe = uid === me.id, isHost = uid === room.host;
      html += `<div class="slot glass filled ${isMe ? 'me' : ''}" data-uid="${uid}" style="--pc:${COL[d.pref]?.main || COL.red.main}">
        ${avatarHTML(d.name, d.photo)}
        <div class="slot-txt"><b>${esc(d.name)}</b><small>${isMe ? t('you') : ''}${isHost ? `<span class="host">${icon('crown')} ${t('host')}</span>` : ''}</small></div>
      </div>`;
    } else html += `<div class="slot empty"><span class="dots"><i></i><i></i><i></i></span></div>`;
  }
  $('#l-slots').innerHTML = html;
  $('#l-slots').classList.toggle('two', max === 2);

  const isHost = room.host === me.id;
  const enough = room.mode === 'team' ? n === 4 : n >= 2;
  if (enough && !lobbyReadyAt) lobbyReadyAt = Date.now();
  if (!enough) lobbyReadyAt = 0;
  const inv = $('#l-invite'); inv.innerHTML = `${icon('share')} ${t('invite')}`; inv.onclick = invite;
  inv.hidden = !!room.tournament;
  const st = $('#l-start'); st.innerHTML = `${icon('play')} ${t('start')}`; st.onclick = startGame;
  updateLobbyTimer();
}

function updateLobbyTimer() {
  if (!room || room.status !== 'lobby') return;
  const isHost = room.host === me.id;
  const players = Object.values(room.players || {}).filter(p => p.joined !== false);
  const enough = room.mode === 'team' ? players.length === 4 : players.length >= 2;
  const st = $('#l-start'), hint = $('#l-hint');
  if (room.tournament) { st.hidden = true; hint.textContent = '🏆 ' + t('wait_host'); return; }
  if (!enough) { st.hidden = true; hint.textContent = room.mode === 'team' ? t('need4') : t('need_players'); $('.l-actions').classList.remove('two'); return; }
  if (!isHost) { st.hidden = true; hint.textContent = t('wait_host'); $('.l-actions').classList.remove('two'); return; }
  const left = START_DELAY - (Date.now() - lobbyReadyAt);
  if (left > 0) { st.hidden = true; hint.textContent = t('start_soon', { s: Math.ceil(left / 1000) }); $('.l-actions').classList.remove('two'); }
  else { if (st.hidden) { st.hidden = false; st.classList.add('pop'); haptic('medium'); } hint.textContent = ''; $('.l-actions').classList.add('two'); }
}
setInterval(updateLobbyTimer, 400);

function invite() {
  const link = inviteLink(rid);
  const text = `🎲 LudoKar — ${t('mode_' + room.mode)}. Qosıl!`;
  haptic('light');
  if (tg?.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
  else { navigator.clipboard?.writeText(link); toast(t('copied')); }
}

async function startGame(force = false) {
  const now = db.now();
  let ok = false;
  const res = await db.tx(`rooms/${rid}`, r => {
    if (!r || r.status !== 'lobby') return undefined;
    if (!force && r.host !== me.id) return undefined;
    const ps = Object.entries(r.players || {}).filter(([, p]) => p.joined !== false).sort((a, b) => a[1].joined - b[1].joined);
    if (r.mode === 'team' ? ps.length !== 4 : ps.length < 2) return undefined;
    // otaw iyesi birinshi (reń sonıń qálewi boyınsha)
    ps.sort((a, b) => (a[0] === r.host ? -1 : b[0] === r.host ? 1 : 0));
    for (const [u] of Object.entries(r.players)) if (r.players[u].joined === false) delete r.players[u];
    r.state = JSON.parse(JSON.stringify(E.createGame(ps.map(([uid, p]) => ({ uid, pref: p.pref })), r.mode, now)));
    r.status = 'playing'; r.started = now;
    ok = true; return r;
  });
  if (res.committed && ok) { db.push('events', { type: 'start', rid, t: now }).then(ping); haptic('heavy'); }
  else if (!force) toast(minPlayers() === 4 ? t('need4') : t('need_players'));
}

function maybeAutoStartTournament() {
  if (!room.tournament || !room.allowed) return;
  const need = Object.keys(room.allowed);
  const ps = room.players || {};
  if (need.every(u => ps[u] && ps[u].joined !== false) && need.includes(me.id)) setTimeout(() => startGame(true), 1500);
}

// ---------- OYIN ----------
const corners = ['tl', 'tr', 'bl', 'br'];
function renderGame() {
  show('game');
  const myColor = S.colors[me.id];
  if (board._view !== (myColor || 'red')) { board.setView(myColor); board._view = myColor || 'red'; }
  $('#g-mode').innerHTML = `${MODE_IC[S.mode] || '👤'} ${t('mode_' + S.mode)}${room.tournament ? ' · 🏆' : ''}`;
  $('#b-mic').hidden = false;

  // panelller
  const used = {};
  for (const u of S.order) {
    const c = S.colors[u]; const cor = board.cornerOf(c); used[cor] = u;
    const p = $('#p-' + cor);
    const out = S.out.includes(u), fin = S.finished.includes(u), active = !S.over && E.current(S) === u;
    const miss = S.missed[u] || 0;
    const team = S.teams ? `<em class="team t${S.teams[u]}">${S.teams[u] === 0 ? 'A' : 'B'}</em>` : '';
    const voiceOn = room.voice?.[u];
    p.className = `panel ${cor.endsWith('r') ? 'right' : ''} on c-${c} ${active ? 'active' : ''} ${out ? 'out' : ''} ${fin ? 'fin' : ''} ${u === me.id ? 'me' : ''}`;
    p.dataset.uid = u;
    if (!p._built || p._uid !== u) {
      p._built = true; p._uid = u;
      p.innerHTML = `<div class="pcard glass">
          <div class="pava"><svg class="timer" viewBox="0 0 44 44"><circle class="tr-bg" cx="22" cy="22" r="20"/><circle class="tr-fg" cx="22" cy="22" r="20"/></svg>${avatarHTML(pName(u), pPhoto(u))}<span class="pmic">${icon('mic')}</span></div>
          <div class="pinfo"><b class="pname"></b><div class="lives"><i></i><i></i><i></i></div></div>
        </div><div class="dslot"></div>`;
    }
    p.querySelector('.pname').innerHTML = esc(pName(u)) + (fin ? ' 🏁' : '') + (out ? ' 🚪' : '');
    const lv = p.querySelector('.lives'); lv.querySelector('.team')?.remove(); if (team) lv.insertAdjacentHTML(cor.endsWith('r') ? 'afterbegin' : 'beforeend', team);
    p.querySelectorAll('.lives i').forEach((i, k) => i.classList.toggle('lost', k < miss));
    p.querySelector('.pmic').classList.toggle('on', !!voiceOn);
    p.style.setProperty('--pc', COL[c].main);
  }
  for (const cor of corners) if (!used[cor]) { const p = $('#p-' + cor); p.className = `panel ${cor.endsWith('r') ? 'right' : ''} off`; p.innerHTML = ''; p._built = false; }

  // kubik aktiv panelge
  const cur = E.current(S);
  if (!S.over) {
    const slot = $(`#p-${board.cornerOf(S.colors[cur])} .dslot`);
    if (slot && dice.el.parentElement !== slot) slot.appendChild(dice.el);
    dice.el.classList.toggle('mine', cur === me.id && S.phase === 'roll');
    dice.el.style.setProperty('--pc', COL[S.colors[cur]].main);
  }

  // ózgerislerdi anıqlaw
  const rolled = prev && S.rollId !== prev.rollId;
  const moved = prev && S.moveId !== prev.moveId && S.lastMove;
  if (rolled) { dice.obj.show(S.dice, true); sfx.roll(); if (cur === me.id || prev && E.current(prev) === me.id) haptic('medium'); }
  else if (!prev) dice.obj.show(S.dice || 1, false);

  const mov = (!S.over && cur === me.id && S.phase === 'move') ? E.movable(S, me.id) : [];
  const delay = rolled ? 880 : 0;
  setTimeout(() => {
    board.render(S, { animate: moved ? S.lastMove : null, movable: mov, me: me.id }).then(() => {
      if (moved && S.lastMove.captured?.length) haptic(S.lastMove.uid === me.id ? 'success' : S.lastMove.captured.some(c => c.uid === me.id) ? 'error' : 'light');
      autoMove(mov);
    });
  }, moved && rolled ? 0 : delay);

  // xabarlar
  if (prev && S.lastEvent && JSON.stringify(S.lastEvent) !== JSON.stringify(prev.lastEvent)) {
    const ev = S.lastEvent;
    if (ev.type === 'missed') toast(t('missed', { n: pName(ev.uid), k: ev.n }));
    if (ev.type === 'three6') toast(t('three6'));
    if (ev.type === 'out') toast(t(ev.reason === 'afk' ? 'afk_out' : ev.reason === 'kick' ? 'kicked_out' : 'left_out', { n: pName(ev.uid) }));
  }
  if (prev && !S.over && cur === me.id && (E.current(prev) !== me.id || prev.phase !== 'roll') && S.phase === 'roll') { sfx.turn(); haptic('select'); }

  // men oyınnan shıqqan bolsam
  if (S.out.includes(me.id) && !myOutShown && !S.over) {
    myOutShown = true;
    const r = S.outReason[me.id];
    if (r !== 'left') message(r === 'afk' ? icon('lock') : '🚫', r === 'afk' ? t('you_afk') : t('you_kicked'), '');
  }
  updateHint();
  if (S.over && !shownOver) { shownOver = true; setTimeout(showResults, moved ? 1600 : 300); }
  prev = JSON.parse(JSON.stringify(S));
  voiceSync();
}

function updateHint() {
  const h = $('#g-hint'); if (!S || S.over) { h.textContent = ''; return; }
  const cur = E.current(S);
  if (!S.order.includes(me.id)) { h.textContent = '👀 ' + t('turn_of', { n: pName(cur) }); return; }
  if (cur === me.id) { h.innerHTML = `<b>${t('your_turn')}</b> ${S.phase === 'roll' ? t('roll_hint') : t('pick_hint')}`; h.className = 'g-hint mine'; }
  else { h.textContent = t('turn_of', { n: pName(cur) }); h.className = 'g-hint'; }
}

let autoT = null;
function autoMove(mov) {
  clearTimeout(autoT);
  if (!mov.length) return;
  const pos = new Set(mov.map(i => S.tokens[me.id][i]));
  if (mov.length === 1 || pos.size === 1) autoT = setTimeout(() => doMove(mov[0]), 380);
}

// --- háreketler (tranzakciya) ---
async function act(fn) {
  let became = false, afk = null;
  const res = await db.tx(`rooms/${rid}/state`, cur => {
    const s = E.normalize(cur); const was = s.over; const before = JSON.stringify(s.lastEvent);
    if (!fn(s)) return undefined;
    became = !was && s.over;
    afk = (s.lastEvent?.type === 'out' && s.lastEvent.reason === 'afk' && JSON.stringify(s.lastEvent) !== before) ? s.lastEvent.uid : null;
    return JSON.parse(JSON.stringify(s));
  });
  if (!res.committed) return false;
  const now = db.now();
  if (afk) { db.set(`blocks/${afk}`, now + E.BLOCK_MS); db.push('events', { type: 'kick', rid, uid: afk, reason: 'afk', t: now }).then(ping); }
  if (became) { await db.patch(`rooms/${rid}`, { status: 'finished', finished: now }); db.push('events', { type: 'finish', rid, t: now }).then(ping); }
  return true;
}

async function doRoll() {
  if (!S || busy || S.over || E.current(S) !== me.id || S.phase !== 'roll') return;
  busy = true; haptic('light');
  dice.el.classList.add('rolling');
  const v = 1 + Math.floor(Math.random() * 6);
  await act(s => E.roll(s, me.id, v, db.now()));
  dice.el.classList.remove('rolling');
  busy = false;
}
async function doMove(i) {
  if (!S || busy || E.current(S) !== me.id || S.phase !== 'move') return;
  busy = true; clearTimeout(autoT); haptic('light');
  await act(s => E.move(s, me.id, i, db.now()));
  busy = false;
}

// taymer + waqıt ótse
setInterval(() => {
  if (!S || S.over || room?.status !== 'playing') return;
  const left = S.deadline - db.now();
  const cur = E.current(S);
  const p = $(`#p-${board.cornerOf(S.colors[cur])} .tr-fg`);
  if (p) { const f = Math.max(0, Math.min(1, left / E.TURN_MS)); p.style.strokeDashoffset = (125.7 * (1 - f)).toFixed(1); p.classList.toggle('low', left < 5000); }
  if (left < -1300 && Date.now() - lastTimeoutTry > 1500 && S.order.includes(me.id) && !S.out.includes(me.id)) {
    lastTimeoutTry = Date.now();
    act(s => E.timeout(s, db.now()));
  }
  if (cur === me.id && left < 5000 && left > 4700) haptic('warning');
}, 200);

// ---------- nátiyjeler ----------
function showResults() {
  const res = S.results || [];
  const meR = res.find(r => r.uid === me.id);
  const iWon = meR && (meR.win || (meR.place === 1 && !res.some(r => r.team != null)));
  if (iWon) { sfx.win(); haptic('success'); confetti(); } else haptic('warning');
  const team = res.some(r => r.team != null);
  const medal = (r) => r.left ? '🚪' : team ? (r.win ? '🏆' : '•') : ['🥇', '🥈', '🥉', '4️⃣'][r.place - 1] || '•';
  const rows = res.map(r => {
    const d = E.ratingDelta(res, r);
    return `<div class="rrow c-${r.color} ${r.uid === me.id ? 'me' : ''}" style="--pc:${COL[r.color].main}">
      <span class="rmed">${medal(r)}</span>${avatarHTML(pName(r.uid), pPhoto(r.uid))}
      <b>${esc(pName(r.uid))}${r.left ? ` <small>· ${t('left_tag')}</small>` : ''}</b>
      <span class="rdelta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}</span></div>`;
  }).join('');
  const o = $('#over');
  o.innerHTML = `<div class="res-card glass">
    <div class="res-trophy">${iWon ? '🏆' : '🎲'}</div>
    <h2>${t('game_over')}</h2>
    <p class="res-sub">${team ? t('team_win') : t('winner')}: <b>${esc(res.filter(r => r.place === 1).map(r => pName(r.uid)).join(' & '))}</b></p>
    <div class="res-list">${rows}</div>
    <div class="res-btns"><button class="btn glass-btn" id="r-close">${t('close')}</button><button class="btn primary" id="r-cab">${icon('user')} ${t('to_cabinet')}</button></div>
  </div>`;
  o.classList.add('show');
  $('#r-close').onclick = () => tg ? tg.close() : o.classList.remove('show');
  $('#r-cab').onclick = () => location.href = 'cabinet.html' + location.search;
  try { tg?.disableClosingConfirmation(); } catch {}
}

function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = Object.values(COL).map(c => c.main).concat(['#fff', '#ffd54a']);
  for (let i = 0; i < 70; i++) {
    const s = document.createElement('i');
    s.style.left = Math.random() * 100 + '%'; s.style.background = cols[i % cols.length];
    s.style.animationDelay = (Math.random() * 0.8) + 's'; s.style.animationDuration = (2.2 + Math.random() * 1.6) + 's';
    s.style.transform = `rotate(${Math.random() * 360}deg)`; box.appendChild(s);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 4500);
}

// ---------- menyu ----------
function openMenu() {
  haptic('light');
  const isHost = room?.host === me.id;
  const list = room?.status === 'playing' && S ? S.order.filter(u => !S.out.includes(u)) : Object.keys(room?.players || {});
  const pcol = u => COL[S?.colors?.[u] || room?.players?.[u]?.pref]?.main || COL.red.main;
  const pl = list.map(u => `<div class="mrow" style="--pc:${pcol(u)}">${avatarHTML(pName(u), pPhoto(u))}<b>${esc(pName(u))}${u === room.host ? ` <span class="host">${icon('crown')}</span>` : ''}</b>
      ${isHost && u !== me.id && !(S?.over) ? `<button class="mini danger" data-kick="${u}">${t('kick')}</button>` : u === me.id ? `<small>${t('you')}</small>` : ''}</div>`).join('');
  openSheet(`<h3>${t('menu')}</h3>
    <div class="group glass-in">
      <label class="toggle">${icon('volume')}<span>${t('sound')}</span><input type="checkbox" id="m-sound" ${settings.sound ? 'checked' : ''}><i></i></label>
      <label class="toggle">${icon('vibrate')}<span>${t('vibro')}</span><input type="checkbox" id="m-vibro" ${settings.vibro ? 'checked' : ''}><i></i></label>
    </div>
    <h4>${icon('users')} ${t('players')}</h4>
    <div class="group glass-in">${pl}</div>
    <button class="btn danger wide" id="m-leave">${icon('logout')} ${t('leave')}</button>`, sh => {
    sh.querySelector('#m-sound').onchange = e => { saveSettings(me, { sound: e.target.checked }); sfx.tap(); };
    sh.querySelector('#m-vibro').onchange = e => { saveSettings(me, { vibro: e.target.checked }); haptic('medium'); };
    sh.querySelectorAll('[data-kick]').forEach(b => b.onclick = async () => {
      const u = b.dataset.kick;
      if (!(await confirmBox(t('kick_confirm', { n: pName(u) })))) return;
      closeSheet(); kick(u);
    });
    sh.querySelector('#m-leave').onclick = async () => {
      if (!(await confirmBox(t('leave_confirm')))) return;
      closeSheet(); leave();
    };
  });
}

async function kick(u) {
  if (room.status === 'lobby') {
    await db.tx(`rooms/${rid}`, r => { if (!r || r.host !== me.id || !r.players?.[u]) return undefined; delete r.players[u]; r.kicked = r.kicked || {}; r.kicked[u] = true; return r; });
    db.push('events', { type: 'join', rid, t: db.now() }).then(ping);
  } else await act(s => E.removePlayer(s, u, 'kick', db.now()));
  haptic('heavy');
}

async function leave() {
  if (room.status === 'lobby') {
    await db.tx(`rooms/${rid}`, r => {
      if (!r?.players?.[me.id]) return undefined;
      delete r.players[me.id];
      const rest = Object.entries(r.players).sort((a, b) => a[1].joined - b[1].joined);
      if (r.host === me.id) { if (rest.length) r.host = rest[0][0]; else r.status = 'cancelled'; }
      return r;
    });
    db.push('events', { type: 'join', rid, t: db.now() }).then(ping);
  } else if (S && !S.over) await act(s => E.removePlayer(s, me.id, 'left', db.now()));
  try { tg?.disableClosingConfirmation(); } catch {}
  tg ? tg.close() : location.href = 'cabinet.html' + location.search;
}

// ---------- chat ----------
const QUICK = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];
const EMOJI = ['😀', '😂', '😎', '😡', '😭', '🔥', '👏', '❤️', '🎲', '🍀', '🤝', '😴'];
function openChat() {
  haptic('light');
  openSheet(`<h3>${t('chat')}</h3>
    <div class="quick">${QUICK.map(k => `<button class="qbtn glass-in" data-k="${k}">${esc(t(k))}</button>`).join('')}</div>
    <div class="emojis">${EMOJI.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div>`, sh => {
    sh.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { send({ k: b.dataset.k }); closeSheet(); });
    sh.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { send({ e: b.dataset.e }); closeSheet(); });
  });
}
function send(m) { db.push(`rooms/${rid}/chat`, { uid: me.id, ...m, t: db.now() }); haptic('select'); }
function showBubble(m) {
  const txt = m.e ? m.e : t(m.k);
  let anchor = $(`.panel[data-uid="${m.uid}"] .pcard`) || $(`.slot[data-uid="${m.uid}"]`);
  if (!anchor) return;
  const b = document.createElement('div'); b.className = 'bubble' + (m.e ? ' big' : ''); b.textContent = txt;
  anchor.appendChild(b); sfx.tap();
  setTimeout(() => b.classList.add('hide'), 2600); setTimeout(() => b.remove(), 3000);
}

// ---------- mikrofon (bepul) ----------
function voiceSync() {
  if (DEMO || room?.status !== 'playing' || !S?.order.includes(me.id)) return;
  if (!voice) voice = new Voice(db, rid, me.id);
  const online = Object.keys(room.online || {}).filter(u => S.order.includes(u) && !S.out.includes(u));
  voice.sync(online);
}
async function toggleMic() {
  if (DEMO) { micOn = !micOn; $('#b-mic').innerHTML = icon(micOn ? 'mic' : 'micOff'); $('#b-mic').classList.toggle('on', micOn); toast(t(micOn ? 'mic_on' : 'mic_off')); return; }
  if (!voice) voiceSync();
  if (!voice) return;
  try {
    micOn = !micOn; await voice.setMic(micOn);
    db.set(`rooms/${rid}/voice/${me.id}`, micOn || null);
    if (micOn) db.onLeave(`rooms/${rid}/voice/${me.id}`, null);
    $('#b-mic').innerHTML = icon(micOn ? 'mic' : 'micOff'); $('#b-mic').classList.toggle('on', micOn);
    toast(t(micOn ? 'mic_on' : 'mic_off')); haptic('medium');
  } catch (e) { micOn = false; toast(t('mic_denied')); }
}

// ---------- DEMO (Firebase'siz kórip shıǵıw) ----------
async function setupDemo() {
  const id = 'demo';
  const mode = q.get('mode') || 'standart';
  const n = mode === 'team' ? 4 : Math.min(4, Math.max(2, +(q.get('n') || 2)));
  const bots = [['b1', 'Sayora'], ['b2', 'Aziz'], ['b3', 'Malika']];
  const now = db.now();
  await db.set(`rooms/${id}`, { mode, host: me.id, status: 'lobby', created: now, players: { [me.id]: { name: me.name, photo: '', pref: settings.color, joined: now, at: now } } });
  joinedTried = true;
  bots.slice(0, n - 1).forEach(([uid, name], i) => setTimeout(() => db.patch(`rooms/${id}/players`, { [uid]: { name, photo: '', pref: 'green', joined: now + i + 1, at: now } }), 700 + i * 900));
  setInterval(async () => {
    const s = E.normalize((await db.once(`rooms/${id}/state`)));
    if (!s || s.over) return;
    const cur = E.current(s);
    const auto = q.has('auto');
    if (!cur.startsWith('b') && !auto) return;
    if (s.phase === 'roll') await act(x => E.roll(x, cur, 1 + Math.floor(Math.random() * 6), db.now()));
    else if (s.phase === 'move') { const i = E.botPick(s, cur); await act(x => E.move(x, cur, i, db.now())); }
  }, q.has('fast') ? 120 : 1300);
  if (q.has('auto')) setTimeout(() => startGame(true), 5000);
  return id;
}

main();
