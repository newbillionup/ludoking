// LudoKar — Jeke kabinet: Profil · Turnir · Sazlamalar
import { store, DEMO, ping } from './db.js';
import { CONFIG } from './config.js';
import { tg, getMe, loadSettings, loadLocalSettings, withTimeout, saveSettings, settings, initTelegram, haptic, toast, avatarHTML, esc, $, $$, t, leagueOf, ACCENT } from './core.js';
import { LANGS } from './i18n.js';
import { icon } from './icons.js';
import { COL } from './board.js';

let db = null;
const me = getMe();
loadLocalSettings(me);
initTelegram();

let user = null, tours = {}, tab = new URLSearchParams(location.search).get('tab') || 'profile', showAllBadges = false;

const BADGES = [
  ['first_win', '🎉', u => u.wins >= 1], ['win10', '🏅', u => u.wins >= 10], ['win50', '🎖️', u => u.wins >= 50], ['win100', '💯', u => u.wins >= 100], ['win500', '🌟', u => u.wins >= 500],
  ['streak3', '🔥', u => u.bestStreak >= 3], ['streak5', '☄️', u => u.bestStreak >= 5], ['streak10', '🌋', u => u.bestStreak >= 10],
  ['games10', '🎮', u => u.games >= 10], ['games50', '🎲', u => u.games >= 50], ['games100', '🕹️', u => u.games >= 100], ['games500', '🏟️', u => u.games >= 500], ['games1000', '🪐', u => u.games >= 1000],
  ['silver', '🥈', u => u.maxRating >= 800], ['gold', '🥇', u => u.maxRating >= 1200], ['diamond', '💎', u => u.maxRating >= 1600], ['champ', '👑', u => u.maxRating >= 2000],
  ['cap1', '⚔️', u => u.captures >= 1], ['cap100', '🗡️', u => u.captures >= 100], ['team', '🤝', u => u.teamWins >= 1],
  ['tour', '🎟️', u => u.tournaments >= 1], ['tourwin', '🏆', u => u.tourWins >= 1],
];

// ---------- maǵlıwmat ----------
const defaults = { rating: 500, games: 0, wins: 0, streak: 0, bestStreak: 0, maxRating: 500, captures: 0, teamWins: 0, tournaments: 0, tourWins: 0, last: {} };
function demoUser() {
  return { ...defaults, name: me.name, rating: 495, games: 114, wins: 41, bestStreak: 4, maxRating: 560, captures: 236, teamWins: 0,
    last: { a: { mode: 'standart', place: 1, delta: 25, n: 2, t: Date.now() - 3600e3 }, b: { mode: 'team', place: 2, delta: -20, n: 4, t: Date.now() - 7200e3 }, c: { mode: 'random', place: 2, delta: 10, n: 4, t: Date.now() - 86400e3 } } };
}

async function boot() {
  if (DEMO) { user = demoUser(); tours = demoTours(); renderAll(); return; }
  try { db = await withTimeout(store(), 10000, null); } catch { db = null; }
  if (!db) { user = { ...defaults, name: settings.nick || me.name }; renderProfile(); toast('📡 Serverge baylanıs joq'); return; }
  const before = JSON.stringify(settings);
  await loadSettings(me);
  if (JSON.stringify(settings) !== before) renderAll();
  const slow = setTimeout(() => { if (!user) { user = { ...defaults, name: settings.nick || me.name }; renderProfile(); } }, 6000);
  db.sub(`users/${me.id}`, v => { clearTimeout(slow); user = { ...defaults, ...(v || {}), name: v?.nick || v?.name || me.name }; renderProfile(); renderTour(); });
  db.sub('tournaments', v => { tours = v || {}; renderTour(); });
}

// ---------- tablar ----------
const TABS = [['profile', 'user', 'tab_profile'], ['tour', 'trophy', 'tab_tour'], ['settings', 'settings', 'tab_settings']];
function renderTabs() {
  $$('.tab').forEach((b, i) => { const [k, ic, label] = TABS[i]; b.innerHTML = `${icon(ic)}<span>${t(label)}</span>`; b.classList.toggle('on', k === tab); b.onclick = () => go(k); });
  const i = TABS.findIndex(x => x[0] === tab);
  $('#tab-ind').style.transform = `translateX(${i * 100}%)`;
  $$('.page').forEach(p => p.classList.toggle('show', p.id === 'pg-' + tab));
}
function go(k) { if (k === tab) return; tab = k; haptic('select'); renderTabs(); window.scrollTo({ top: 0, behavior: 'instant' }); }

function renderAll() { renderTabs(); renderProfile(); renderTour(); renderSettings(); }

// ---------- PROFIL ----------
function renderProfile() {
  const u = user; const el = $('#pg-profile');
  if (!u) { el.innerHTML = `<div class="skel"></div>`; return; }
  const lg = leagueOf(u.rating);
  const winrate = u.games ? Math.round((u.wins / u.games) * 100) : 0;
  const prog = lg.next ? Math.round(((u.rating - lg.min) / (lg.next - lg.min)) * 100) : 100;
  const earned = BADGES.filter(b => b[2](u)).length;
  const list = showAllBadges ? BADGES : BADGES.slice(0, 8);
  const last = Object.values(u.last || {}).sort((a, b) => b.t - a.t).slice(0, 5);
  el.innerHTML = `
    <header class="hero">
      <div class="hero-ava">${avatarHTML(u.name, me.photo, 'xl')}<span class="hero-ring"></span></div>
      <h1>${esc(u.name)}</h1>
      <div class="hero-chips"><span class="chip glass lg-${lg.key}">${lg.icon} ${t('league_' + lg.key)}</span><span class="chip glass">ID ${esc(String(me.id).slice(-6))}</span></div>
    </header>

    <section class="card glass rating-card">
      <div class="rc-top"><span>${t('rating')}</span><b class="rc-num" data-n="${u.rating}">${u.rating}</b>
        <div class="rc-bar"><i style="width:${Math.max(4, Math.min(100, prog))}%"></i></div>
        <small>${lg.next ? t('to_next', { n: lg.next - u.rating }) : t('max_league')}</small></div>
      <div class="rc-grid">
        <div><b>${u.games}</b><span>${t('games')}</span></div>
        <div><b>${u.wins}</b><span>${t('wins')}</span></div>
        <div><b>${winrate}%</b><span>${t('winrate')}</span></div>
        <div><b>${u.bestStreak}</b><span>${t('best_streak')}</span></div>
      </div>
    </section>

    <div class="sec-h"><h2>${t('badges')}</h2><span>${earned} / ${BADGES.length}</span></div>
    <section class="badges">${list.map(([k, e, ok]) => `<div class="badge ${ok(u) ? 'on' : ''}"><div class="b-ic">${ok(u) ? e : icon('lock')}</div><span>${t('b_' + k)}</span></div>`).join('')}</section>
    <button class="btn glass-btn wide" id="all-badges">${showAllBadges ? t('hide') : t('all_badges')}</button>

    <div class="sec-h"><h2>${t('recent')}</h2></div>
    <section class="card glass recent">${last.length ? last.map(g => `
      <div class="rg"><span class="rg-m">${g.mode === 'team' ? '👥' : g.mode === 'random' ? '🎲' : g.mode === 'tour' ? '🏆' : '👤'}</span>
        <div><b>${t('mode_' + (g.mode === 'tour' ? 'standart' : g.mode))}${g.mode === 'tour' ? ' · 🏆' : ''}</b><small>${t('place', { p: g.place })} · ${ago(g.t)}</small></div>
        <span class="rdelta ${g.delta >= 0 ? 'up' : 'down'}">${g.delta >= 0 ? '+' : ''}${g.delta}</span></div>`).join('') : `<p class="empty">${t('no_games')}</p>`}
    </section>
    <p class="author">${t('author')}: <a href="https://t.me/${CONFIG.AUTHOR.replace('@', '')}">${esc(CONFIG.AUTHOR)}</a></p>`;
  $('#all-badges').onclick = () => { showAllBadges = !showAllBadges; haptic('light'); renderProfile(); };
  countUp(el.querySelector('.rc-num'));
}

function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 60) return m + 'm'; if (m < 1440) return Math.round(m / 60) + 'h'; return Math.round(m / 1440) + 'd';
}
function countUp(n) {
  if (!n || n._done) return; n._done = true;
  const to = +n.dataset.n; const t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 900); n.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------- TURNIR ----------
const stageName = n => n === 2 ? 'Final' : n === 4 ? '1/2 final' : n === 8 ? '1/4 final' : `1/${n / 2} final`;
function renderTour() {
  const el = $('#pg-tour');
  const all = Object.entries(tours).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.created || 0) - (a.created || 0));
  const active = all.filter(x => x.status !== 'done'), done = all.filter(x => x.status === 'done').slice(0, 5);
  el.innerHTML = `
    <header class="tour-hero card">
      <div class="th-glow"></div>
      <div class="th-cup">🏆</div>
      <div><small>CLASSIC TURNIR</small><h1>Ludo Cup</h1><p>32 · 64 ${t('participants').toLowerCase()}</p></div>
    </header>
    <section class="card glass how">
      <h3>${icon('info')} ${t('how_join')}</h3>
      ${['how1', 'how2', 'how3', 'how4'].map((k, i) => `<div class="how-s"><b>${i + 1}</b><span>${t(k)}</span></div>`).join('')}
    </section>
    <div class="sec-h"><h2>${t('active_tours')}</h2></div>
    ${active.length ? active.map(tourCard).join('') : `<section class="card glass"><p class="empty">${t('no_tours')}</p></section>`}
    ${done.length ? `<div class="sec-h"><h2>${t('finished_tours')}</h2></div>${done.map(tourCard).join('')}` : ''}`;
  el.querySelectorAll('[data-join]').forEach(b => b.onclick = () => joinTour(b.dataset.join));
  el.querySelectorAll('[data-link]').forEach(b => b.onclick = () => { const l = b.dataset.link; tg?.openTelegramLink && l.includes('t.me') ? tg.openTelegramLink(l) : window.open(l, '_blank'); });
}

function tourCard(x) {
  const n = Object.keys(x.players || {}).length, size = x.size || 32;
  const st = x.status === 'reg' ? 'reg' : x.status === 'run' ? 'run' : 'done';
  const joined = !!x.players?.[me.id];
  const stages = []; for (let k = size; k >= 2; k /= 2) stages.push(k);
  const curRound = x.round ?? -1;
  const prizes = (x.prizes || '').split('\n').filter(Boolean);
  const rounds = x.rounds ? Object.values(x.rounds) : [];
  const cur = rounds[curRound] ? Object.values(rounds[curRound]) : [];
  return `<article class="card glass tcard st-${st}">
    <div class="tc-head"><div><h3>🏆 ${esc(x.name || 'LUDO CUP')}</h3><small>Classic · ${size} ${t('participants').toLowerCase()}</small></div>
      <span class="tstat ${st}">${t('st_' + st)}</span></div>
    ${st === 'done' && x.champion ? `<div class="champ">👑 ${t('champion')}: <b>${esc(x.champion.name)}</b></div>` : ''}
    <div class="tc-count"><b>${n}</b><span>/ ${size}</span><em>${t('participants')}</em></div>
    <div class="tc-bar"><i style="width:${Math.round((n / size) * 100)}%"></i></div>
    <table class="stages"><thead><tr><th>${t('stage')}</th><th>${t('stage_players')}</th></tr></thead><tbody>
      ${stages.map((k, i) => `<tr class="${i === curRound ? 'cur' : i < curRound ? 'past' : ''}"><td>${stageName(k)}</td><td>${k}</td></tr>`).join('')}
    </tbody></table>
    ${st === 'run' && cur.length ? `<div class="matches"><h4>${icon('swords')} ${stageName(cur.length * 2)}</h4>${cur.map(m => `
      <div class="mt"><span class="${m.w === m.a ? 'w' : m.w ? 'l' : ''}">${esc(m.an || '—')}</span><i>vs</i><span class="${m.w === m.b ? 'w' : m.w ? 'l' : ''}">${esc(m.b ? m.bn : t('bye'))}</span></div>`).join('')}</div>` : ''}
    ${prizes.length ? `<div class="prizes"><h4>${icon('gift')} ${t('prizes')}</h4>${prizes.map(p => `<div>${esc(p)}</div>`).join('')}</div>` : ''}
    <div class="tc-act">
      ${st === 'reg' ? (joined ? `<div class="joined">${t('joined')}</div>` : `<button class="btn accent wide" data-join="${x.id}">${icon('check')} ${t('join_tour')}</button>`) : ''}
      ${x.link ? `<button class="btn glass-btn wide" data-link="${esc(x.link)}">${icon('link')} ${t('open_group')}</button>` : ''}
    </div>
  </article>`;
}

async function joinTour(tid) {
  haptic('medium');
  if (DEMO) { tours[tid].players[me.id] = me.name; renderTour(); toast(t('joined')); return; }
  if (!db) return toast('📡 Serverge baylanıs joq');
  await db.push('events', { type: 't_join', tid, uid: me.id, name: settings.nick || me.name, t: db.now() }); ping();
  toast('⏳ ' + t('joined'));
}

// ---------- SAZLAMALAR ----------
function renderSettings() {
  const el = $('#pg-settings');
  const miniBoard = th => `<svg viewBox="0 0 15 15" class="mini-b ${th}"><rect width="15" height="15" rx="1.4" class="mb-bg"/>
    <rect width="6" height="6" fill="${COL.red.main}" rx="1"/><rect x="9" width="6" height="6" fill="${COL.green.main}" rx="1"/>
    <rect x="9" y="9" width="6" height="6" fill="${COL.yellow.main}" rx="1"/><rect y="9" width="6" height="6" fill="${COL.blue.main}" rx="1"/>
    <rect x="1.2" y="1.2" width="3.6" height="3.6" rx=".6" class="mb-in"/><rect x="10.2" y="1.2" width="3.6" height="3.6" rx=".6" class="mb-in"/>
    <rect x="10.2" y="10.2" width="3.6" height="3.6" rx=".6" class="mb-in"/><rect x="1.2" y="10.2" width="3.6" height="3.6" rx=".6" class="mb-in"/>
    <polygon points="6,6 9,6 7.5,7.5" fill="${COL.green.main}"/><polygon points="9,6 9,9 7.5,7.5" fill="${COL.yellow.main}"/><polygon points="6,9 9,9 7.5,7.5" fill="${COL.blue.main}"/><polygon points="6,6 6,9 7.5,7.5" fill="${COL.red.main}"/></svg>`;
  const piece = p => p === 'phoenix'
    ? `<div class="pc-prev phoenix">${['red', 'green', 'yellow', 'blue'].map(c => `<span style="--c:${COL[c].main}"><i></i></span>`).join('')}</div>`
    : `<div class="pc-prev classic">${['red', 'green', 'yellow', 'blue'].map(c => `<span style="--c:${COL[c].main}"></span>`).join('')}</div>`;
  el.innerHTML = `
    <header class="set-h"><h1>${t('tab_settings')}</h1></header>
    <div class="sec-h"><h2>${icon('globe')} ${t('language')}</h2></div>
    <section class="card glass list">${LANGS.map(l => `<button class="li" data-lang="${l.code}"><span class="flag">${l.flag}</span><b>${l.name}</b>${(settings.lang || 'kaa') === l.code ? icon('check', 'ok') : ''}</button>`).join('')}</section>

    <div class="sec-h"><h2>${icon('edit')} ${t('nickname')}</h2></div>
    <section class="card glass nick"><input id="nick" maxlength="20" placeholder="${esc(me.name)}" value="${esc(settings.nick || '')}"><button class="btn accent" id="nick-save">${t('save')}</button></section>

    <div class="sec-h"><h2>${icon('palette')} ${t('board_style')}</h2></div>
    <section class="tiles">
      ${['classic', 'dark'].map(th => `<button class="tile glass ${settings.theme === th ? 'on' : ''}" data-theme="${th}">${miniBoard(th)}<b>${t('theme_' + th)}</b></button>`).join('')}
    </section>

    <div class="sec-h"><h2>${icon('flame')} ${t('piece_style')}</h2></div>
    <section class="tiles">
      ${['classic', 'phoenix'].map(p => `<button class="tile glass ${settings.piece === p ? 'on' : ''} ${p}" data-piece="${p}">${piece(p)}<b>${t('piece_' + p)}</b>${p === 'phoenix' ? `<small>${t('piece_phoenix_d')}</small>` : ''}</button>`).join('')}
    </section>

    <div class="sec-h"><h2>${icon('dice')} ${t('fav_color')}</h2></div>
    <section class="card glass colors">
      <div class="sw-row">${['red', 'green', 'yellow', 'blue'].map(c => `<button class="sw ${settings.color === c ? 'on' : ''}" data-color="${c}" style="--c:${ACCENT[c]}"><i></i><span>${t(c)}</span></button>`).join('')}</div>
      <p class="hint">${t('fav_hint')}</p>
    </section>

    <section class="card glass list" style="margin-top:14px">
      <label class="toggle">${icon('volume')}<span>${t('sound')}</span><input type="checkbox" id="s-sound" ${settings.sound ? 'checked' : ''}><i></i></label>
      <label class="toggle">${icon('vibrate')}<span>${t('vibro')}</span><input type="checkbox" id="s-vibro" ${settings.vibro ? 'checked' : ''}><i></i></label>
    </section>
    <p class="author">LudoKar · ${t('author')}: <a href="https://t.me/${CONFIG.AUTHOR.replace('@', '')}">${esc(CONFIG.AUTHOR)}</a></p>`;

  el.querySelectorAll('[data-lang]').forEach(b => b.onclick = async () => { await saveSettings(me, { lang: b.dataset.lang }); haptic('select'); renderAll(); });
  el.querySelectorAll('[data-theme]').forEach(b => b.onclick = async () => { await saveSettings(me, { theme: b.dataset.theme }); haptic('select'); renderSettings(); });
  el.querySelectorAll('[data-piece]').forEach(b => b.onclick = async () => { await saveSettings(me, { piece: b.dataset.piece }); haptic('select'); renderSettings(); });
  el.querySelectorAll('[data-color]').forEach(b => b.onclick = async () => { await saveSettings(me, { color: b.dataset.color }); haptic('select'); renderAll(); });
  $('#s-sound').onchange = e => saveSettings(me, { sound: e.target.checked });
  $('#s-vibro').onchange = e => { saveSettings(me, { vibro: e.target.checked }); haptic('medium'); };
  $('#nick-save').onclick = async () => {
    const v = $('#nick').value.trim().slice(0, 20);
    await saveSettings(me, { nick: v }); if (user) user.name = v || me.name;
    haptic('success'); toast(t('saved')); renderProfile();
  };
}

// ---------- demo turnirler ----------
function demoTours() {
  const names = ['Aziz', 'Sayora', 'Malika', 'Dilshod', 'Aruzhan', 'Bekzat', 'Nodira', 'Timur', 'Gulnara', 'Ruslan', 'Kamila', 'Jasur', 'Asel', 'Ermek', 'Laylo', 'Daniyar', 'Zarina', 'Akbar'];
  const pl = {}; names.forEach((n, i) => pl['u' + i] = n);
  const full = {}; for (let i = 0; i < 32; i++) full['p' + i] = names[i % names.length] + (i >= names.length ? ' ' + i : '');
  const r0 = {}; for (let m = 0; m < 16; m++) r0[m] = { a: 'p' + (2 * m), b: 'p' + (2 * m + 1), an: full['p' + (2 * m)], bn: full['p' + (2 * m + 1)], w: m < 9 ? 'p' + (2 * m) : null };
  return {
    t1: { name: 'LUDO CUP #3', size: 32, status: 'reg', players: pl, prizes: '🥇 1-orın: 500 000 so‘m\n🥈 2-orın: 200 000 so‘m\n🥉 3-orın: 100 000 so‘m', link: 'https://t.me/ludo_qaraqalpaqstan', created: Date.now() },
    t2: { name: 'Nókis Chempionatı', size: 32, status: 'run', round: 0, players: full, rounds: { 0: r0 }, prizes: '🥇 1-orın: 300 000 so‘m', created: Date.now() - 1e6 },
    t3: { name: 'LUDO CUP #2', size: 32, status: 'done', round: 4, players: full, champion: { name: 'Dilshod' }, created: Date.now() - 9e6 },
  };
}

renderAll();
window.__lkReady = true;
boot();
