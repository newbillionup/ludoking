// Ulıwma: Telegram, paydalanıwshı, sazlamalar, dawıs, vibraciya, toast
import { store, DEMO } from './db.js';
import { setLang, guessLang, t } from './i18n.js';

export const tg = window.Telegram?.WebApp || null;
export const ACCENT = { red: '#ff4d5e', green: '#2fd27a', yellow: '#ffc53d', blue: '#3d8bff' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function getMe() {
  const u = tg?.initDataUnsafe?.user;
  if (u) return { id: String(u.id), name: [u.first_name, u.last_name].filter(Boolean).join(' '), photo: u.photo_url || '', lang: u.language_code };
  // brauzerde test ushın
  const q = new URLSearchParams(location.search);
  let id = q.get('uid') || localStorage.getItem('lk_uid');
  if (!id) { id = 'g' + Math.floor(Math.random() * 1e9); localStorage.setItem('lk_uid', id); }
  return { id, name: q.get('name') || (DEMO ? 'Erlan' : 'Guest ' + id.slice(-3)), photo: '', lang: 'kaa' };
}

export const DEFAULT_SETTINGS = { lang: null, theme: 'classic', piece: 'classic', color: 'red', sound: true, vibro: true, nick: '' };
export let settings = { ...DEFAULT_SETTINGS };

export const withTimeout = (p, ms, fallback) => Promise.race([p, new Promise(r => setTimeout(() => r(fallback), ms))]);

// Tez: tek telefondaǵı sazlamalar (bet birden kórinedi)
export function loadLocalSettings(me) {
  try { Object.assign(settings, JSON.parse(localStorage.getItem('lk_settings') || '{}')); } catch {}
  if (DEMO) { const q = new URLSearchParams(location.search); for (const k of ['theme', 'piece', 'color', 'lang']) if (q.get(k)) settings[k] = q.get(k); }
  setLang(settings.lang || guessLang(me.lang));
  applyAccent();
  return settings;
}

// Serverdegi sazlamalar (waqıt sheklewi menen — bet hesh qashan «qatıp» qalmaydı)
export async function loadSettings(me) {
  loadLocalSettings(me);
  if (!DEMO) {
    try {
      const db = await withTimeout(store(), 6000, null);
      if (db) {
        const u = await withTimeout(db.once(`users/${me.id}`), 4000, null);
        if (u?.settings) Object.assign(settings, u.settings);
        if (!u?.settings?.lang && u?.lang) settings.lang = u.lang;
        if (u?.nick && !settings.nick) settings.nick = u.nick;
        localStorage.setItem('lk_settings', JSON.stringify(settings));
      }
    } catch (e) { console.warn('settings', e); }
  }
  if (DEMO) { const q = new URLSearchParams(location.search); for (const k of ['theme', 'piece', 'color', 'lang']) if (q.get(k)) settings[k] = q.get(k); }
  setLang(settings.lang || guessLang(me.lang));
  applyAccent();
  return settings;
}

export async function saveSettings(me, patch) {
  Object.assign(settings, patch);
  localStorage.setItem('lk_settings', JSON.stringify(settings));
  applyAccent();
  if (patch.lang) setLang(patch.lang);
  if (!DEMO) {
    const db = await store();
    const p = {}; for (const k in patch) p['settings/' + k] = patch[k];
    if (patch.lang) p.lang = patch.lang;
    if (patch.nick !== undefined) p.nick = patch.nick;
    await db.patch(`users/${me.id}`, p);
  }
}

export function applyAccent() {
  const c = ACCENT[settings.color] || ACCENT.red;
  document.documentElement.style.setProperty('--accent', c);
  document.documentElement.dataset.board = settings.theme;
}

export function initTelegram({ game = false } = {}) {
  if (!tg) return;
  tg.ready(); tg.expand();
  try { tg.setHeaderColor('#0a0f1f'); tg.setBackgroundColor('#0a0f1f'); } catch {}
  if (game) { try { tg.disableVerticalSwipes(); } catch {} try { tg.enableClosingConfirmation(); } catch {} }
}

// ---- Vibraciya ----
export function haptic(kind = 'light') {
  if (!settings.vibro) return;
  const h = tg?.HapticFeedback;
  if (h) {
    if (['success', 'warning', 'error'].includes(kind)) h.notificationOccurred(kind);
    else if (kind === 'select') h.selectionChanged();
    else h.impactOccurred(kind);
  } else if (navigator.vibrate) navigator.vibrate(kind === 'heavy' ? 40 : 15);
}

// ---- Sintez dawıslar (fayl kerek emes) ----
let ac = null;
function ctx() { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; }
function tone(freq, dur, type = 'sine', vol = 0.15, when = 0, slide = 0) {
  const a = ctx(), o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + when;
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
export const sfx = {
  roll() { if (!settings.sound) return; for (let i = 0; i < 7; i++) tone(180 + Math.random() * 220, 0.05, 'square', 0.04, i * 0.055); },
  step() { if (!settings.sound) return; tone(620, 0.07, 'triangle', 0.09, 0, 120); },
  capture() { if (!settings.sound) return; tone(520, 0.28, 'sawtooth', 0.08, 0, -380); tone(260, 0.3, 'square', 0.04, 0.08, -150); },
  home() { if (!settings.sound) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.1, i * 0.08)); },
  turn() { if (!settings.sound) return; tone(880, 0.12, 'sine', 0.08); tone(1320, 0.16, 'sine', 0.06, 0.09); },
  win() { if (!settings.sound) return; [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, i * 0.12)); },
  tap() { if (!settings.sound) return; tone(1000, 0.04, 'sine', 0.05); },
  unlock() { try { ctx(); } catch {} },
};

// ---- Toast & sheet ----
export function toast(msg, ms = 2200) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function openSheet(html, onMount) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div><div class="sheet glass"><div class="sheet-grip"></div>${html}</div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  wrap.querySelector('.sheet-backdrop').onclick = closeSheet;
  onMount?.(wrap.querySelector('.sheet'));
  return wrap;
}
export function closeSheet() {
  const w = $('.sheet-wrap'); if (!w) return;
  w.classList.remove('open'); setTimeout(() => w.remove(), 280);
}

export function confirmBox(text) {
  return new Promise(res => {
    if (tg?.showConfirm) { try { tg.showConfirm(text, ok => res(!!ok)); return; } catch {} }
    res(window.confirm(text));
  });
}

export function avatarHTML(name, photo, cls = '') {
  const letter = esc((name || '?').trim().charAt(0).toUpperCase() || '?');
  return photo ? `<div class="ava ${cls}"><img src="${esc(photo)}" alt="" onerror="this.remove()"><span>${letter}</span></div>`
               : `<div class="ava ${cls}"><span>${letter}</span></div>`;
}

export function leagueOf(r) {
  if (r >= 2000) return { key: 'champ', icon: '👑', min: 2000, next: null };
  if (r >= 1600) return { key: 'diamond', icon: '💎', min: 1600, next: 2000 };
  if (r >= 1200) return { key: 'gold', icon: '🥇', min: 1200, next: 1600 };
  if (r >= 800) return { key: 'silver', icon: '🥈', min: 800, next: 1200 };
  return { key: 'bronze', icon: '🥉', min: 0, next: 800 };
}

export { t, DEMO };
