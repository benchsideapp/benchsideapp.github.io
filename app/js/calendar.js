/* BenchSide Calendar tool: day, list and connect views, event/experiment/booking/prep editor,
 * lab hours, holidays (needs a network), and the day's to-dos (shared with the note on Home).
 * Events are Store docs of kind "calevent"; settings are one "calconfig" doc. Everything draws inside a
 * shadow root so none of its styles touch the rest of the app. Exposes window.BenchCal. */
(function () {
'use strict';
let H = null;
/* ---------- icons (stroke, 24 grid) ---------- */
const IP = {
  chevL:'<path d="m15 18-6-6 6-6"/>',
  chevR:'<path d="m9 18 6-6-6-6"/>',
  chevD:'<path d="m6 9 6 6 6-6"/>',
  chevU:'<path d="m18 15-6-6-6 6"/>',
  moreV:'<circle cx="12" cy="5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>',
  moreH:'<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>',
  cal:'<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  list:'<path d="M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13"/>',
  fork:'<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9M12 12v3"/>',
  gear:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  hand:'<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  hourglass:'<path d="M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
  grip:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  link:'<path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 1 1 0 10h-2M8 12h8"/>',
  flag:'<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  flask:'<path d="M10 2v7.53a2 2 0 0 1-.21.9L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.07-10.12a2 2 0 0 1-.21-.9V2M8.5 2h7M7 16h10"/>',
  key:'<path d="M2.59 17.41A2 2 0 0 0 2 18.83V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.17a2 2 0 0 0 1.42-.59l.81-.81a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".6" fill="currentColor"/>',
  pipette:'<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>',
  trash:'<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2M10 11v6M14 11v6"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  home:'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
  tools:'<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor"/>',
  tube:'<path d="M9 2h6M10 2v16a2 2 0 0 0 4 0V2"/><path d="M10 12h4v6a2 2 0 0 1-4 0z" fill="currentColor"/>',
  zap:'<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  logIn:'<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
  logOut:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  utensils:'<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7"/><path d="m2.1 21.8 6.4-6.3"/><path d="m19 5-7 7"/>',
  globe:'<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  map:'<path d="M14.1 5.55a2 2 0 0 0 1.8 0l3.65-1.83A1 1 0 0 1 21 4.62v12.76a1 1 0 0 1-.55.9l-4.56 2.27a2 2 0 0 1-1.78 0l-4.22-2.1a2 2 0 0 0-1.78 0l-3.66 1.83A1 1 0 0 1 3 19.38V6.62a1 1 0 0 1 .55-.9l4.56-2.27a2 2 0 0 1 1.78 0zM15 5.76v15M9 3.24v15"/>',
  phases:'<circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/>',
  step:'<path d="M18 4v16"/><path d="M6 4l10 8-10 8z"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  pencil:'<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'
};
IP.plusC = IP.plusC || '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'; IP.bell = IP.bell || '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>'; IP.copy = IP.copy || '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>';
const ic = (n, s = 18, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${IP[n]}</svg>`;
/* ---------- helpers ---------- */
const $ = s => PG.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const P = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dt = (s, t = '00:00') => { const d = P(s); const [h, mi] = t.split(':').map(Number); d.setHours(h, mi, 0, 0); return d; };
const addD = (s, n) => { const d = P(s); d.setDate(d.getDate() + n); return ymd(d); };
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes()); // how a time is saved
const tm = d => BSTime.clock(d), ts = s => { const [h, m] = String(s).split(':'); return BSTime.hm(+h, +m); }; // how it is shown (Settings > Time format)
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMins = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
const DOW = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DOW3 = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MON3 = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fShort = s => { const d = P(s); return `${DOW3[d.getDay()]} ${d.getDate()} ${MON3[d.getMonth()]}`; };
const fLong = s => { const d = P(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const fDT = d => `${DOW3[d.getDay()]} ${d.getDate()} ${MON3[d.getMonth()]},<br>${tm(d)}`;
const uid = () => Math.random().toString(36).slice(2, 10);
const todayStr = () => ymd(new Date());
const mondayOf = s => { const d = P(s); return addD(s, -((d.getDay() + 6) % 7)); };
const dayDiff = (a, b) => Math.round((P(b) - P(a)) / 864e5);
function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function tint(h, a) { const [r, g, b] = hex2rgb(h); const m = v => Math.round(v + (255 - v) * a); return `rgb(${m(r)},${m(g)},${m(b)})`; }
function rgba(h, a) { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; }
function isDark(h) { const [r, g, b] = hex2rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5; }
function fmtDur(h) {
  const m = Math.round(h * 60);
  if (m < 60) return m + ' min';
  if (m % 60 === 0) return (m / 60) + ' h';
  return Math.floor(m / 60) + ' h ' + (m % 60) + ' m';
}
function parseDur(str) {
  str = String(str).trim().toLowerCase().replace(',', '.');
  if (!str) return null;
  const hM = str.match(/(\d+(?:\.\d+)?)\s*h/), mM = str.match(/(\d+)\s*m/);
  if (hM || mM) return (hM ? parseFloat(hM[1]) : 0) + (mM ? parseInt(mM[1], 10) / 60 : 0);
  const c = str.match(/^(\d+):(\d{1,2})$/); if (c) return +c[1] + +c[2] / 60;
  const n = parseFloat(str); return isNaN(n) ? null : n;
}
/* ---------- constants ---------- */
const PALETTE = ['g1','g2','g3','g4','g5','g6','g7','g8','g10','g11'];
const HUE_LABEL = { g1:'Blue', g2:'Rust', g3:'Green', g4:'Violet', g5:'Mustard', g6:'Pink', g7:'Teal', g8:'Grey', g10:'Lime', g11:'Orange' };
const TYPE_COLOR = { event:'g1', experiment:'g3', booking:'g4', prep:'g5' };
const FALLBACK = { g1:'#2F7FB0', g2:'#C1532C', g3:'#3E9B5C', g4:'#8C5BB5', g5:'#C99A1E', g6:'#C24A84', g7:'#3A9C9A', g8:'#6B7280', g10:'#7F9A1C', g11:'#D07A22' };
let hexCache = {};
const cssHex = k => { if (!k) k = 'g1'; if (k[0] === '#') return k; if (hexCache[k]) return hexCache[k]; let v = ''; try { v = getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim(); } catch (e) {} return (hexCache[k] = /^#[0-9a-f]{6}$/i.test(v) ? v : (FALLBACK[k] || '#2F7FB0')); };
const colHex = it => cssHex(it && it.color);
const darkTheme = () => document.documentElement.getAttribute('data-theme') === 'dark';
const soft = (c, a) => darkTheme() ? rgba(c, (1 - a) * 0.95) : tint(c, a);
const TYPE_ICON = { experiment:'flask', booking:'key', prep:'pipette', event:null };
const REPEATS = [['none','Does not repeat'],['daily','Every day'],['weekly','Every week'],['biweekly','Every 2 weeks'],['monthly','Every month']];
const REMINDS = [[-1,'No reminder'],[0,'When it starts'],[5,'5 min before'],[10,'10 min before'],[30,'30 min before'],[60,'1 hour before'],[1440,'1 day before']];
const TEMPLATES = [
  { name:'6-well cell passage', phases:[['hands','Aspirate & wash',0.5],['incub','Trypsinise',0.25],['hands','Neutralise & split',0.5],['incub','Attach & grow',24]] },
  { name:'Western blot', phases:[['hands','Run gel',1.5],['incub','Transfer',1.5],['incub','Block',1],['incub','Primary antibody',12],['hands','Secondary & imaging',2]] },
  { name:'Lipofection transfection', phases:[['hands','Prepare complexes',0.5],['incub','Complex formation',1 / 3],['hands','Add to cells',0.25],['incub','Expression',48]] },
  { name:'Sandwich ELISA', phases:[['hands','Coat plate',0.5],['incub','Coating',12],['hands','Block & add samples',1.5],['incub','Sample binding',2],['hands','Detect & read',1]] },
  { name:'Bacterial transformation', phases:[['hands','Thaw & mix',0.5],['incub','Heat shock & recovery',1],['hands','Plate',0.25],['incub','Overnight growth',16]] },
  { name:'Immunofluorescence staining', phases:[['hands','Fix & permeabilise',1],['incub','Primary antibody',12],['hands','Secondary & mount',1.5]] }
];
const GRID_H = 45, GRID_PAD = 12;

/* ---------- state (BenchSide Store: one doc per event, one config doc) ---------- */
const DEF_SETTINGS = { useLab:false, arrive:'08:00', leave:'18:00', weekends:'no', lunch:true, lunchAt:'12:00', lunchMin:30, showHol:false, country:'GB', region:'Nationwide only', remind:10 };
let S = { items:[], links:[], settings:Object.assign({}, DEF_SETTINGS), view:'day' };
function refresh() {
  const cfg = H.Store.get('calconfig') || {};
  S.settings = Object.assign({}, DEF_SETTINGS, cfg.settings || {});
  S.view = cfg.view || 'day';
  S.items = H.Store.list('calevent');
  const ids = new Set(S.items.map(i => i.id));
  S.links = S.items.filter(i => i.after && ids.has(i.after)).map(i => ({ from:i.after, to:i.id }));
}
function saveCfg() { const cfg = H.Store.get('calconfig') || { id:'calconfig', kind:'calconfig' }; cfg.settings = S.settings; cfg.view = S.view; H.Store.put(cfg, true); }
const ui = { sel: todayStr(), view: 'day', connecting:false, first:null };

/* ---------- holidays (Nager.Date) ---------- */
let HC = {}; try { HC = JSON.parse(localStorage.getItem('benchside.hol') || '{}'); } catch (e) {}
let COUNTRIES = null; try { COUNTRIES = JSON.parse(localStorage.getItem('benchside.countries') || 'null'); } catch (e) {}
const holPending = {};
async function ensureHol(cc, year, cb) {
  const k = cc + '-' + year;
  if (HC[k] || holPending[k]) return;
  holPending[k] = 1;
  try {
    const r = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`);
    const txt = r.ok ? await r.text() : '';
    HC[k] = txt ? JSON.parse(txt) : [];
    try { localStorage.setItem('benchside.hol', JSON.stringify(HC)); } catch (e) {}
  } catch (e) { setTimeout(() => delete holPending[k], 15000); return; }
  delete holPending[k];
  renderMain(); cb && cb();
}
async function ensureCountries(cb) {
  if (COUNTRIES) return cb && cb();
  try {
    const r = await fetch('https://date.nager.at/api/v3/AvailableCountries');
    COUNTRIES = (await r.json()).sort((a, b) => a.name.localeCompare(b.name));
    try { localStorage.setItem('benchside.countries', JSON.stringify(COUNTRIES)); } catch (e) {}
    cb && cb();
  } catch (e) { toast('Couldn\u2019t load the country list — check your connection'); }
}
const countryName = cc => (COUNTRIES && (COUNTRIES.find(c => c.countryCode === cc) || {}).name) || cc;
function regionsFor(cc) {
  const y = new Date().getFullYear(); const list = HC[cc + '-' + y] || [];
  const set = new Set(); list.forEach(h => (h.counties || []).forEach(c => set.add(c.replace(cc + '-', ''))));
  return ['Nationwide only', ...[...set].sort()];
}
function holidaysOn(ds) {
  const st = S.settings; if (!st.showHol) return [];
  const y = ds.slice(0, 4), list = HC[st.country + '-' + y];
  if (!list) { ensureHol(st.country, y); return []; }
  return list.filter(h => h.date === ds && (h.global || (st.region !== 'Nationwide only' && (h.counties || []).includes(st.country + '-' + st.region)))).map(h => h.name);
}
/* ---------- scheduling ---------- */
function weekendOk(d, st) { const w = d.getDay(); if (w === 6) return st.weekends !== 'no'; if (w === 0) return st.weekends === 'both'; return true; }
function setT(d, m) { d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d; }
function sched(it, st = S.settings) {
  const start = dt(it.startDate, it.startTime || '09:00');
  const A = mins(st.arrive), L = mins(st.leave), LS = mins(st.lunchAt), LE = LS + (+st.lunchMin || 0);
  const lab = st.useLab && L > A;
  const snap = c => {
    for (let g = 0; g < 30; g++) {
      if (!weekendOk(c, st)) { c.setDate(c.getDate() + 1); setT(c, A); continue; }
      const m = c.getHours() * 60 + c.getMinutes();
      if (m < A) { setT(c, A); continue; }
      if (m >= L) { c.setDate(c.getDate() + 1); setT(c, A); continue; }
      if (st.lunch && m >= LS && m < LE) { setT(c, LE); continue; }
      break;
    }
    return c;
  };
  let cur = new Date(start); const out = [];
  for (const p of it.phases || []) {
    if (p.dayLater) { cur = new Date(cur); cur.setDate(cur.getDate() + Math.max(1, Math.min(60, +p.dayLater || 1))); setT(cur, lab ? A : start.getHours() * 60 + start.getMinutes()); }
    let rem = Math.max(1, Math.round((+p.hours || 0) * 60));
    if (p.kind === 'hands' && lab) {
      cur = snap(new Date(cur)); const ps = new Date(cur);
      for (let g = 0; rem > 0 && g < 500; g++) {
        cur = snap(cur);
        const m = cur.getHours() * 60 + cur.getMinutes();
        let end = L; if (st.lunch && m < LS) end = Math.min(end, LS);
        const use = Math.min(rem, Math.max(1, end - m));
        cur = new Date(cur.getTime() + use * 6e4); rem -= use;
      }
      out.push(Object.assign({}, p, { s:ps, e:new Date(cur) }));
    } else {
      const ps = new Date(cur); cur = new Date(cur.getTime() + rem * 6e4);
      out.push(Object.assign({}, p, { s:ps, e:new Date(cur) }));
    }
  }
  const e = out.length ? out[out.length - 1].e : new Date(start.getTime() + 36e5);
  return { s:start, e, phases:out, dayN: dayDiff(ymd(start), ymd(e)) + 1 };
}

/* ---------- occurrences ---------- */
function occOf(it, from, to) {
  const out = [];
  if (it.type === 'experiment') {
    const sc = sched(it);
    if (sc.e > from && sc.s < to) out.push({ it, s:sc.s, e:sc.e, allDay:false, ph:sc.phases, dayN:sc.dayN });
    return out;
  }
  const allDay = !it.timed;
  let s, e, spanDays = 0;
  if (it.timed) { s = dt(it.startDate, it.startTime); e = dt(it.endDate, it.endTime); if (e <= s) e = new Date(s.getTime() + 36e5); }
  else { s = dt(it.startDate); spanDays = Math.max(1, dayDiff(it.startDate, it.endDate) + 1); e = dt(addD(it.startDate, spanDays)); }
  const rep = it.type === 'event' ? (it.repeat || 'none') : 'none';
  if (rep === 'none') { if (e > from && s < to) out.push({ it, s, e, allDay }); return out; }
  const dur = e - s, endRep = it.repeatEnd ? dt(addD(it.repeatEnd, 1)) : null;
  const step = { daily:1, weekly:7, biweekly:14 }[rep] || 0;
  let k = 0;
  if (step) { const ap = Math.floor((from - s - dur) / (step * 864e5)); if (ap > 1) k = ap - 1; }
  for (let g = 0; g < 1500; g++, k++) {
    const sk = new Date(s);
    if (rep === 'monthly') sk.setMonth(s.getMonth() + k); else sk.setDate(s.getDate() + k * step);
    if (sk >= to || (endRep && sk >= endRep)) break;
    if (rep === 'monthly' && sk.getDate() !== s.getDate()) continue;
    let ek; if (allDay) { ek = new Date(sk); ek.setDate(ek.getDate() + spanDays); } else ek = new Date(sk.getTime() + dur);
    if (ek > from && !(it.skip || []).includes(ymd(sk))) out.push({ it, s:sk, e:ek, allDay, rep:true });
  }
  return out;
}
const allOcc = (from, to, filter) => S.items.filter(filter || (() => true)).flatMap(it => occOf(it, from, to));
const isRepeat = it => it.type === 'event' && it.repeat && it.repeat !== 'none';
function toast(msg) { H.toast(msg); }
/* ---------- layer manager ---------- */
const stack = [];
function mkLayer({ dim = 0.42, onClose } = {}) {
  const wrap = document.createElement('div'); wrap.className = 'layer';
  const ov = document.createElement('div'); ov.className = 'ov'; ov.style.background = `rgba(0,0,0,${dim})`;
  wrap.appendChild(ov); LR.appendChild(wrap); { const a = appRect(); wrap.style.left = a.left + 'px'; wrap.style.width = a.width + 'px'; }
  const L = { wrap, ov, closed:false, close() {
    if (L.closed) return; L.closed = true; if (L.back) L.back();
    const a = LR.activeElement; if (a && wrap.contains(a)) a.blur();
    wrap.classList.remove('open'); wrap.style.pointerEvents = 'none';
    const i = stack.indexOf(L); if (i >= 0) stack.splice(i, 1);
    onClose && onClose(); setTimeout(() => wrap.remove(), 340);
  } };
  ov.addEventListener('click', () => L.close());
  stack.push(L); if (window.BSBack) L.back = BSBack.open(() => L.close());
  setTimeout(() => { void wrap.offsetWidth; wrap.classList.add('open'); }, 0);
  return L;
}


function openSheet(onClose) {
  const L = mkLayer({ dim:0.42, onClose });
  const sh = document.createElement('div'); sh.className = 'sheet';
  sh.innerHTML = '<div class="grab"><i></i></div><div class="sbody"></div>';
  sh.addEventListener('click', e => { if (e.target.closest('[data-close]')) L.close(); });
  L.wrap.appendChild(sh); L.sheet = sh; L.body = sh.querySelector('.sbody');
  // drag to dismiss
  const g = sh.querySelector('.grab'); let y0 = null, dy = 0;
  g.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); sh.classList.add('drag'); });
  g.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0) / BSFit.zoom(); sh.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; sh.classList.remove('drag'); sh.style.transform = ''; if (dy > 90) L.close(); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  return L;
}
function openPop(anchor, html, { dim = 0, align = 'right', place = 'below', width, gap = 6, onClose, cls = '' } = {}) {
  const L = mkLayer({ dim, onClose });
  const p = document.createElement('div'); p.className = 'pop ' + cls; p.innerHTML = html;
  if (width) p.style.width = width + 'px';
  L.wrap.appendChild(p); L.pop = p;
  const app = appRect(), r = BSFit.rect(anchor);
  const pw = p.offsetWidth, ph = p.offsetHeight;
  let left = align === 'right' ? r.right - app.left - pw : align === 'center' ? (app.width - pw) / 2 : r.left - app.left;
  left = Math.max(10, Math.min(left, app.width - pw - 10));
  let top = place === 'over' ? r.top - app.top : r.bottom - app.top + gap;
  if (place !== 'over' && top + ph > app.height - 12) { top = r.top - app.top - ph - gap; p.style.transformOrigin = 'bottom right'; }
  top = Math.max(10, Math.min(top, app.height - ph - 10));
  p.style.left = left + 'px'; p.style.top = top + 'px';
  return L;
}
function menu(anchor, items, opts = {}) {
  const html = '<div class="menu">' + items.map((it, i) => `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? ic(it.icon, 18) : ''}${esc(it.label)}</button>`).join('') + '</div>';
  const L = openPop(anchor, html, Object.assign({ dim:0.18 }, opts));
  L.pop.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const it = items[+b.dataset.i]; L.close(); setTimeout(() => it.fn(), 60); });
  return L;
}
function optionList(anchor, options, current, onPick, opts = {}) {
  const html = '<div class="opts">' + options.map((o, i) => `<button data-i="${i}" class="${o[0] === current ? 'on' : ''}">${esc(o[1])}</button>`).join('') + '</div>';
  const L = openPop(anchor, html, Object.assign({ dim:0, align:'left', width:BSFit.rect(anchor).width }, opts));
  const app = appRect(), r = BSFit.rect(anchor);
  if (r.top - app.top > app.height * 0.45) { // like the app: lower-half dropdowns open upwards, overlapping the field a little
    const top = Math.max(10, r.top - app.top + 12 - L.pop.offsetHeight);
    L.pop.style.top = top + 'px'; L.pop.style.transformOrigin = 'bottom center';
  }
  const on = L.pop.querySelector('.on'); if (on) L.pop.querySelector('.opts').scrollTop = on.offsetTop - 120;
  L.pop.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; onPick(options[+b.dataset.i][0]); L.close(); });
  return L;
}
/* ---------- time wheel ---------- */
function openTimeWheel(anchor, value, onChange) {
  let [H, M] = value.split(':').map(Number);
  const d24 = BSTime.is24(), hours = d24 ? [...Array(24).keys()] : [1,2,3,4,5,6,7,8,9,10,11,12], minsArr = [...Array(60).keys()], ap = ['AM','PM'];
  const col = (arr, f) => `<div class="wcol"><i class="hl"></i><div class="wsc"><div class="pad"></div>${arr.map((v, i) => `<div data-i="${i}">${f(v)}</div>`).join('')}<div class="pad"></div></div></div>`;
  const html = `<div class="wheel">${col(hours, v => pad(v))}${col(minsArr, v => pad(v))}${d24 ? '' : col(ap, v => v)}</div><div class="wheel" style="padding-top:0">${(d24 ? ['Hour','Minute'] : ['Hour','Minute','AM/PM']).map(t => `<div class="wlab">${t}</div>`).join('')}</div>`;
  const app = appRect();
  const L = openPop(anchor, html, { dim:0.22, align:'center', place:'over', width:Math.min(324, app.width - 68), cls:'' });
  const p = L.pop; p.style.transformOrigin = 'center';
  const r = BSFit.rect(anchor);
  let top = r.top - app.top + r.height / 2 - 92;
  top = Math.max(12, Math.min(top, app.height - p.offsetHeight - 12)); p.style.top = top + 'px';
  const scs = [...p.querySelectorAll('.wsc')];
  const idx = () => d24 ? [H, M] : [(H % 12 || 12) - 1, M, H < 12 ? 0 : 1];
  const paint = sc => { const c = sc.scrollTop + 82.5; sc.querySelectorAll('[data-i]').forEach(el => { const d = Math.abs(el.offsetTop + 16.5 - c) / 33; el.style.opacity = Math.max(0.22, 1 - d * 0.32); }); };
  idx().forEach((v, i) => { scs[i].scrollTop = v * 33; paint(scs[i]); });
  let t;
  const settle = () => {
    const [hi, mi, ai] = scs.map(sc => Math.round(sc.scrollTop / 33));
    const h12 = Math.min(11, hi) + 1, was = H % 12 || 12, half = (ai >= 1) === (H >= 12) && ((was === 12 && h12 >= 6 && h12 < 12) || (h12 === 12 && was >= 6 && was < 12)); // past 12, AM and PM change over
    const pm = half ? H < 12 : ai >= 1; if (half && scs[2]) scs[2].scrollTop = pm ? 33 : 0;
    const nH = d24 ? Math.min(23, hi) : (h12 % 12) + (pm ? 12 : 0), nM = Math.min(59, mi);
    if (nH === H && nM === M) return;
    H = nH; M = nM; onChange(pad(H) + ':' + pad(M));
  };
  // the number in the middle can be typed too (js/kit.js). 14 on a 12-hour wheel is 2 PM.
  const go = () => { onChange(pad(H) + ':' + pad(M)); idx().forEach((v, i) => { scs[i].scrollTop = v * 33; paint(scs[i]); }); };
  const typing = c => ({ at: () => scs[c].isConnected ? scs[c].parentNode.querySelector('.hl') : null, into: p, label: c ? 'Minute' : 'Hour', get: () => (c ? M : d24 ? H : H % 12 || 12),
    type: t => { const v = +t; return v < (c ? 60 : 24) ? v : null; }, set: v => { if (c) M = v; else H = d24 || v > 12 || v === 0 ? v : (v % 12) + (H >= 12 ? 12 : 0); go(); },
    step: n => { if (c) M = (M + n + 60) % 60; else H = (H + n + 24) % 24; go(); }, next: c ? null : () => typing(1) });
  scs.forEach(sc => {
    sc.addEventListener('scroll', () => { paint(sc); clearTimeout(t); t = setTimeout(settle, 90); }, { passive:true });
    sc.addEventListener('click', e => { const el = e.target.closest('[data-i]'); if (el && +el.dataset.i === Math.round(sc.scrollTop / 33) && window.BSWheel && scs.indexOf(sc) < 2) { BSWheel.open(typing(scs.indexOf(sc))); return; } if (el) sc.scrollTo({ top:+el.dataset.i * 33, behavior:'smooth' }); });
  });
  return L;
}
/* ---------- android date dialog ---------- */
function openDatePicker(value, { min, onOk, allowClear }) {
  const L = mkLayer({ dim:0.62 });
  const d = document.createElement('div'); d.className = 'adlg'; L.wrap.appendChild(d);
  let sel = value || todayStr(); let vm = P(sel); vm.setDate(1); let mode = 'cal';
  const today = todayStr();
  const render = () => {
    const sd = P(sel);
    let h = `<div class="hd"><div class="yy ${mode === 'year' ? 'on' : ''}" data-a="year">${sd.getFullYear()}</div><div class="dd" data-a="cal">${fShort(sel)}</div></div>`;
    if (mode === 'year') {
      h += '<div class="yl">'; for (let y = 1950; y <= 2100; y++) h += `<button data-y="${y}" class="${y === sd.getFullYear() ? 'on' : ''}">${y}</button>`; h += '</div>';
    } else {
      const y = vm.getFullYear(), m = vm.getMonth();
      const minMonth = min ? (() => { const x = P(min); return x.getFullYear() * 12 + x.getMonth(); })() : -1;
      h += `<div class="mn"><button data-a="pm" class="${y * 12 + m <= minMonth ? 'hid' : ''}">${ic('chevL', 20)}</button><span>${MON[m]} ${y}</span><button data-a="nm">${ic('chevR', 20)}</button></div>`;
      h += '<div class="wd">' + ['M','T','W','T','F','S','S'].map(x => `<span>${x}</span>`).join('') + '</div><div class="dg">';
      const first = new Date(y, m, 1), off = (first.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
      for (let i = 0; i < off; i++) h += '<span></span>';
      for (let i = 1; i <= n; i++) {
        const ds = ymd(new Date(y, m, i));
        h += `<button data-d="${ds}" class="${ds === sel ? 'sel' : ''} ${ds === today ? 'today' : ''}" ${min && ds < min ? 'disabled' : ''}><span>${i}</span></button>`;
      }
      h += '</div>';
    }
    h += `<div class="ft">${allowClear ? '<button class="cl" data-a="clear">NEVER</button>' : ''}<button data-a="cancel">CANCEL</button><button data-a="ok">OK</button></div>`;
    d.innerHTML = h;
    if (mode === 'year') { const on = d.querySelector('.yl .on'); d.querySelector('.yl').scrollTop = on.offsetTop - 140; }
  };
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-d],[data-y]'); if (!b) return;
    if (b.dataset.d) { sel = b.dataset.d; render(); return; }
    if (b.dataset.y) { const sd = P(sel); sd.setFullYear(+b.dataset.y); if (min && ymd(sd) < min) sd.setTime(P(min)); sel = ymd(sd); vm = P(sel); vm.setDate(1); mode = 'cal'; render(); return; }
    const a = b.dataset.a;
    if (a === 'pm') vm.setMonth(vm.getMonth() - 1);
    else if (a === 'nm') vm.setMonth(vm.getMonth() + 1);
    else if (a === 'year') mode = 'year';
    else if (a === 'cal') { mode = 'cal'; vm = P(sel); vm.setDate(1); }
    else if (a === 'cancel') return L.close();
    else if (a === 'ok') { L.close(); return onOk(sel); }
    else if (a === 'clear') { L.close(); return onOk(null); }
    render();
  });
  // swipe months
  let sx = null; d.addEventListener('pointerdown', e => sx = e.clientX);
  d.addEventListener('pointerup', e => { if (sx == null || mode !== 'cal') return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) { vm.setMonth(vm.getMonth() + (dx < 0 ? 1 : -1)); render(); } });
  render();
  return L;
}
/* ---------- main rendering ---------- */
function renderStatic() {
  const vb = $('#vtoggle').querySelectorAll('button');
  vb[0].innerHTML = ic('cal', 20, 1.8); vb[1].innerHTML = ic('list', 20, 1.8); vb[2].innerHTML = ic('fork', 19, 1.8);
  $('#btnGear').innerHTML = ic('gear', 21, 1.7);
  $('#prevWk').innerHTML = ic('chevL', 22, 2.2); $('#nextWk').innerHTML = ic('chevR', 22, 2.2);
}

let lastMonthKey = '';
function renderMain(dir = 0) {
  const sel = ui.sel, sd = P(sel);
  // view toggle
  const views = ['day','list','connect'], vi = views.indexOf(ui.view);
  $('#vind').style.transform = `translateX(${vi * 54}px)`;
  $('#vtoggle').querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === vi));
  // month header
  const mk = sd.getFullYear() + '-' + sd.getMonth();
  const mt = $('#mtitle');
  mt.innerHTML = `<span class="m">${MON[sd.getMonth()]}</span><span class="y">${sd.getFullYear()}</span>`;
  if (lastMonthKey && mk !== lastMonthKey) { mt.classList.remove('fade-swap'); void mt.offsetWidth; mt.classList.add('fade-swap'); }
  lastMonthKey = mk;
  $('#viewDay').classList.toggle('hidden', ui.view !== 'day');
  $('#viewList').classList.toggle('hidden', ui.view !== 'list');
  $('#viewConnect').classList.toggle('hidden', ui.view !== 'connect');
  if (ui.view === 'day') { renderStrip(); renderGrid(dir); }
  else if (ui.view === 'list') renderList();
  else renderConnect();
  renderDayCard(dir);
  renderTodos();
}

function renderStrip() {
  const mon = mondayOf(ui.sel), start = addD(mon, -1), t = todayStr();
  let h = '';
  for (let i = 0; i < 8; i++) {
    const ds = addD(start, i), d = P(ds);
    const cls = [ds === ui.sel ? 'sel' : '', ds === t ? 'today' : '', ds < t ? 'past' : ''].join(' ');
    h += `<button data-day="${ds}" class="${cls}"><span class="l">${'SMTWTFS'[d.getDay()]}</span><span class="n">${d.getDate()}</span></button>`;
  }
  $('#strip').innerHTML = h;
}

const yOf = m => GRID_PAD + (m / 60) * GRID_H;
function dayBlocks(ds) {
  const d0 = dt(ds), d1 = dt(addD(ds, 1));
  const occ = allOcc(d0, d1);
  const allDay = occ.filter(o => o.allDay);
  const blocks = [];
  const clip = (s, e) => [Math.max(0, (Math.max(s, d0) - d0) / 6e4), Math.min(1440, (Math.min(e, d1) - d0) / 6e4)];
  occ.filter(o => !o.allDay).forEach(o => {
    if (o.it.type === 'experiment') {
      o.ph.forEach(ph => { if (ph.e <= d0 || ph.s >= d1) return; const [a, b] = clip(ph.s, ph.e); blocks.push({ o, a, b, kind: ph.kind === 'incub' ? 'incub' : 'solid', label: ph.kind === 'incub' ? (ph.name || 'Incubation') : o.it.title }); });
    } else { const [a, b] = clip(o.s, o.e); blocks.push({ o, a, b, kind:'solid', label:o.it.title }); }
  });
  // column layout per overlap cluster
  blocks.sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a));
  let cluster = [], cEnd = -1, cols = [];
  const flush = () => { const n = cols.length; cluster.forEach(b => b.n = n); cluster = []; cols = []; };
  blocks.forEach(b => {
    if (b.a >= cEnd && cluster.length) flush();
    let ci = cols.findIndex(end => end <= b.a);
    if (ci < 0) { ci = cols.length; cols.push(b.b); } else cols[ci] = b.b;
    b.c = ci; cluster.push(b); cEnd = Math.max(cEnd, b.b);
  });
  flush();
  return { allDay, blocks };
}
let gridScrolledFor = null;
function renderGrid(dir) {
  const ds = ui.sel, { allDay, blocks } = dayBlocks(ds), st = S.settings;
  const hol = holidaysOn(ds);
  $('#allday').innerHTML = hol.map(n => `<div class="adbar hol">${ic('flag', 10, 2.4)}<span>${esc(n)}</span></div>`).join('') +
    allDay.map(o => { const c = colHex(o.it); return `<div class="adbar" data-occ="${o.it.id}" data-os="${+o.s}" style="background:${rgba(c, .82)};color:${isDark(c) ? '#fff' : '#1d1b20'}"><span>${esc(o.it.title)}</span></div>`; }).join('');
  let h = '';
  // lab-hour shading
  if (st.useLab) {
    const A = mins(st.arrive), Lv = mins(st.leave);
    if (!weekendOk(P(ds), st)) h += `<div class="shade" style="top:${yOf(0)}px;height:${yOf(1440) - yOf(0)}px"></div>`;
    else {
      if (A > 0) h += `<div class="shade" style="top:${yOf(0)}px;height:${yOf(A) - yOf(0)}px"></div>`;
      if (Lv < 1440) h += `<div class="shade" style="top:${yOf(Lv)}px;height:${yOf(1440) - yOf(Lv)}px"></div>`;
      if (st.lunch) { const LS = mins(st.lunchAt); h += `<div class="shade lunch" style="top:${yOf(LS)}px;height:${(st.lunchMin / 60) * GRID_H}px"></div>`; }
    }
  }
  for (let i = 0; i <= 24; i++) {
    const y = yOf(i * 60);
    h += `<div class="hline" style="top:${y}px"></div>`;
    if (i < 24) h += `<div class="hlabel" style="top:${y - 12}px">${BSTime.is24() ? pad(i) : BSTime.hour(i)}</div>`;
  }
  const W = 'calc((100% - 37px) / ', X = 37;
  blocks.forEach(b => {
    const c = colHex(b.o.it), top = yOf(b.a) + 1, ht = Math.max(14, (b.b - b.a) / 60 * GRID_H - 2);
    const left = `calc(${X}px + (100% - ${X}px) * ${b.c / b.n} + 1px)`, width = `calc((100% - ${X}px) / ${b.n} - 2px)`;
    const icn = TYPE_ICON[b.o.it.type];
    if (b.kind === 'incub') h += `<div class="blk incub" data-occ="${b.o.it.id}" data-os="${+b.o.s}" style="top:${top}px;height:${ht}px;left:${left};width:${width};background:${rgba(c, .22)};border-color:${c}"><span>${esc(b.label)}</span></div>`;
    else h += `<div class="blk" data-occ="${b.o.it.id}" data-os="${+b.o.s}" style="top:${top}px;height:${ht}px;left:${left};width:${width};background:${c};color:${isDark(c) ? '#fff' : '#1d1b20'}">${icn ? ic(icn, 10, 2.2) : ''}<span>${esc(b.label)}</span></div>`;
  });
  if (ds === todayStr()) { const n = new Date(); h += `<div class="nowline" id="nowline" style="top:${yOf(n.getHours() * 60 + n.getMinutes()) - 1}px"></div>`; }
  const gi = $('#ginner'); gi.style.height = (yOf(1440) + 14) + 'px'; gi.innerHTML = h;
  if (dir) { gi.classList.remove('slide-l', 'slide-r'); void gi.offsetWidth; gi.classList.add(dir > 0 ? 'slide-l' : 'slide-r'); }
  const gv = $('#gview');
  if (gridScrolledFor === null) { const startM = st.useLab ? Math.max(0, mins(st.arrive) - 60) : 7 * 60; gv.scrollTop = yOf(startM) - 23; gridScrolledFor = ds; }
}

function weekOcc() {
  const mon = mondayOf(ui.sel), from = dt(mon), to = dt(addD(mon, 7));
  return allOcc(from, to, it => it.type !== 'event').sort((a, b) => a.s - b.s);
}
function renderList() {
  const occ = weekOcc(); let h;
  if (!occ.length) h = '<div class="empty">No experiments, bookings or prep this week.</div>';
  else {
    h = '<div class="ltable"><div class="lrow hd"><div>Experiment</div><div>Start</div><div>End</div></div>';
    occ.forEach(o => { const c = colHex(o.it);
      h += `<div class="lrow" data-occ="${o.it.id}" data-os="${+o.s}"><div class="nm"><i style="background:${c}"></i>${ic(TYPE_ICON[o.it.type], 14, 2)}<span>${esc(o.it.title)}</span></div><div>${fDT(o.s)}</div><div>${fDT(o.e)}</div></div>`; });
    h += '</div>';
  }
  $('#viewList').innerHTML = h;
}

function itemSpan(it) { const o = occOf(it, new Date(-8.64e15), new Date(8.64e15))[0]; return o; }
function renderConnect() {
  const occ = weekOcc(), ids = new Set(occ.map(o => o.it.id));
  const byId = Object.fromEntries(occ.map(o => [o.it.id, o]));
  const links = S.links.filter(l => ids.has(l.from) && ids.has(l.to));
  const next = Object.fromEntries(links.map(l => [l.from, l.to])), hasPrev = new Set(links.map(l => l.to));
  const chains = [], used = new Set();
  occ.forEach(o => { const id = o.it.id; if (hasPrev.has(id) || !next[id]) return; const ch = [id]; used.add(id); let c = id; while (next[c] && !used.has(next[c])) { c = next[c]; ch.push(c); used.add(c); } chains.push(ch); });
  const singles = occ.filter(o => !used.has(o.it.id));
  const card = (o, prevO) => {
    const it = o.it, c = colHex(it), bad = prevO && o.s < prevO.e;
    let bar = '';
    if (it.type === 'experiment') { const tot = o.e - o.s || 1; bar = o.ph.map(p => `<i style="left:${(p.s - o.s) / tot * 100}%;width:${Math.max(2, (p.e - p.s) / tot * 100)}%;background:${p.kind === 'incub' ? 'transparent' : c}"></i>`).join(''); }
    else bar = `<i style="left:0;width:100%;background:${c}"></i>`;
    return `<div class="ccard ${ui.first === it.id ? 'first' : ''} ${bad ? 'bad' : ''}" data-cid="${it.id}" style="background:${soft(c, .72)}">${bad ? '<span class="dot" title="Starts before the previous one ends"></span>' : ''}<div class="t">${ic(TYPE_ICON[it.type], 13, 2)}<span>${esc(it.title)}</span></div><div class="d">${DOW3[o.s.getDay()]} ${tm(o.s)} → ${DOW3[o.e.getDay()]} ${tm(o.e)}</div><div class="pb" style="background:${soft(c, .45)}">${bar}</div></div>`;
  };
  let h = '';
  if (!occ.length) h = '<div class="empty">No experiments, bookings or prep this week.</div>';
  else {
    const hint = ui.connecting ? (ui.first ? 'Now tap the one that follows. Tap the same pair again to unlink.' : 'Tap the experiment that comes first.') : '';
    h += `<div class="cbar"><button class="cbtn ${ui.connecting ? 'on' : ''}" id="btnConnect">${ic('fork', 15, 2)}${ui.connecting ? 'Done' : 'Connect'}</button><div class="chint">${hint}</div></div><div class="cgrid">`;
    chains.forEach(ch => {
      h += '<div class="chain">';
      ch.forEach((id, i) => {
        const o = byId[id], prev = i ? byId[ch[i - 1]] : null;
        if (i) { const bad = o.s < prev.e, col = bad ? '#e5484d' : '#9b8fb0'; h += `<div class="arrow"><div class="ln" style="border-color:${col}"></div><div class="hd" style="border-top-color:${col}"></div></div>`; }
        h += card(o, prev);
      });
      h += '</div>';
    });
    singles.forEach(o => h += card(o));
    h += '</div>';
  }
  $('#viewConnect').innerHTML = h;
}

function chipHTML(o, ds) {
  const it = o.it, c = colHex(it), icn = TYPE_ICON[it.type];
  let when = '', sub = '';
  if (it.type === 'experiment') {
    when = tm(o.s) + ' – ' + (ymd(o.e) === ymd(o.s) ? tm(o.e) : `${DOW3[o.e.getDay()]} ${tm(o.e)}`);
    sub = o.ph.map(p => { const sameS = ymd(p.s) === ds, sameE = ymd(p.e) === ymd(p.s); return `${sameS ? '' : DOW3[p.s.getDay()] + ' '}${tm(p.s)}–${sameE ? '' : DOW3[p.e.getDay()] + ' '}${tm(p.e)} ${esc(p.name || (p.kind === 'incub' ? 'Incubation' : 'Hands-on'))}`; }).join(' · ');
  } else if (!o.allDay) {
    when = tm(o.s) + ' – ' + (ymd(o.e) === ymd(o.s) || (hm(o.e) === '00:00' && dayDiff(ymd(o.s), ymd(o.e)) === 1) ? tm(o.e) : `${DOW3[o.e.getDay()]} ${tm(o.e)}`);
  }
  if (it.protocol) sub = (sub ? sub + '<br>' : '') + `<span class="lnk">${ic('link', 13, 2)}${esc(it.protocol)}</span>`;
  if (isRepeat(it)) when += ic('repeat', 13, 2);
  return `<div class="chip" data-occ="${it.id}" data-os="${+o.s}" style="background:${soft(c, .84)}"><i class="bar" style="background:${c}"></i><div class="top"><div class="t">${icn ? ic(icn, 16, 1.9) : ''}<span>${esc(it.title)}</span></div><div class="tm">${when}</div></div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}
function renderDayCard(dir) {
  const ds = ui.sel, d0 = dt(ds), d1 = dt(addD(ds, 1));
  const occ = allOcc(d0, d1);
  const timed = occ.filter(o => !o.allDay).sort((a, b) => a.s - b.s), alld = occ.filter(o => o.allDay);
  let h = `<h2>${fLong(ds)}</h2>`;
  holidaysOn(ds).forEach(n => h += `<div class="chip hol"><i class="bar" style="background:#b9b9bf"></i><div class="top"><div class="t">${ic('flag', 15, 2)}<span>${esc(n)}</span></div><div class="tm">Holiday</div></div></div>`);
  [...timed, ...alld].forEach(o => h += chipHTML(o, ds));
  h += `<button class="addbtn" id="addEvent">${ic('plus', 16, 1.8)}Add</button>`;
  const dc = $('#dayCard'); dc.innerHTML = h;
  if (dir) { dc.classList.remove('slide-l', 'slide-r'); void dc.offsetWidth; dc.classList.add(dir > 0 ? 'slide-l' : 'slide-r'); }
}
function renderTodos() {
  const list = H.dayList(ui.sel).tasks || [];
  let h = '<h2>To-dos</h2>';
  list.forEach(t => h += `<div class="todo ${t.done ? 'done' : ''}" data-tid="${t.id}"><button class="cbtnbox" data-ta="tog" role="checkbox" aria-checked="${!!t.done}" aria-label="Done"><span class="cbox ${t.done ? 'on' : ''}">${t.done ? ic('check', 14, 3) : ''}</span></button><input value="${esc(t.t)}" placeholder="Add a to-do..." maxlength="120" data-ta="txt" aria-label="To-do"><button class="del" data-ta="del" aria-label="Delete to-do">${ic('trash', 18, 1.8)}</button></div>`);
  h += `<button class="addbtn" id="addTodo" style="margin-top:${list.length ? 8 : 0}px">${ic('plus', 16, 1.8)}Add</button>`;
  h += `<div class="sdesc" style="margin:10px 2px 0;font-size:12.5px">${ui.sel === todayStr() ? 'These are the same to-dos as the note on Home.' : 'Each day has its own list. Today\u2019s list is the note on Home.'}</div>`;
  $('#todoCard').innerHTML = h;
}

/* ---------- navigation ---------- */
function selectDay(ds) {
  if (ds === ui.sel) return;
  const dir = ds > ui.sel ? 1 : -1; ui.sel = ds; ui.first = null;
  renderMain(dir);
}

/* ---------- item actions ---------- */
function findItem(id) { return S.items.find(i => i.id === id); }
const put = (it, msg, before) => { H.Store.put(it, true); refresh(); renderMain(); if (msg) H.toast(msg, 'Undo', () => { H.Store.put(before, true); refresh(); renderMain(); }); };
const copy = o => JSON.parse(JSON.stringify(o));
const firstOcc = it => occOf(it, new Date(-8.64e15), new Date(8.64e15))[0];
/* the one before: the item it is linked after, else the latest timed one that starts before it (or ends before it) */
function previousOf(it) {
  const link = it.after && findItem(it.after), at = firstOcc(it); if (link) return firstOcc(link); if (!at) return null;
  const o = S.items.filter(x => x.id !== it.id && x.after !== it.id && !isRepeat(x) && (x.type === 'experiment' || x.timed)).map(firstOcc).filter(Boolean);
  return o.filter(x => x.s <= at.s && !(+x.s === +at.s && x.it.id > it.id)).sort((a, b) => b.e - a.e)[0] || null;
}
function moveTo(it, d) { // keep the length, change the start
  const o = firstOcc(it), len = o.e - o.s; it.startDate = ymd(d); it.startTime = hm(d);
  if (it.type === 'experiment') it.endDate = it.startDate; else { const e = new Date(+d + len); it.endDate = ymd(e); it.endTime = hm(e); }
}
function extendMenu(anchor, id) {
  const go = h => () => {
    const it = findItem(id); if (!it) return; const before = copy(it);
    if (it.type === 'experiment') { // the last incubation grows; without one, the last phase
      const ph = it.phases || [], p = [...ph].reverse().find(x => x.kind === 'incub') || ph[ph.length - 1]; if (!p) return;
      p.hours = Math.min(720, (+p.hours || 0) + h); put(it, `${p.name || 'Incubation'} is now ${fmtDur(p.hours)}`, before);
    } else { const e = new Date(+dt(it.endDate, it.endTime) + h * 36e5); it.endDate = ymd(e); it.endTime = hm(e); put(it, `Ends ${DOW3[e.getDay()]} ${tm(e)}`, before); }
  };
  menu(anchor, [{ label:'+1 h', icon:'plusC', fn:go(1) }, { label:'+2 h', icon:'plusC', fn:go(2) }, { label:'+4 h', icon:'plusC', fn:go(4) }, { label:'+1 day', icon:'cal', fn:go(24) }], { align:'right' });
}
function itemMenu(anchor, id, day) {
  const it = findItem(id); if (!it) return;
  const items = [{ label:'Edit', icon:'pencil', fn:() => openEditor(it) }];
  const o = firstOcc(it), exp = it.type === 'experiment', moves = o && !isRepeat(it) && (exp || it.timed);
  if (it.protocolId && H.hasProtocol && H.hasProtocol(it.protocolId)) items.push({ label:'Open the protocol', icon:'link', fn:() => H.openProtocol(it.protocolId) });
  if (moves) items.push({ label:'Extend', icon:'clock', fn:() => extendMenu(anchor.isConnected ? anchor : $(`[data-occ="${id}"]`) || $('.cal2'), id) });
  const ph = exp && it.phases || [], last = [...ph].reverse().find(p => p.kind === 'hands');
  if (last && ph.indexOf(last) > 0) items.push({ label:`Move ${(last.name || 'last step').toLowerCase().slice(0, 18)} to next day`, icon:'step', fn:() => {
    const before = copy(it); last.dayLater = (+last.dayLater || 0) + 1; const e = sched(it).e; put(it, `Now ends ${fShort(ymd(e))}, ${tm(e)}`, before); } });
  if (moves) items.push({ label:'Start after previous', icon:'phases', fn:() => {
    const pr = previousOf(it); if (!pr) return H.toast('Nothing before this one to follow'); const before = copy(it);
    moveTo(it, pr.e); if (it.type !== 'event' && pr.it.type !== 'event' && !S.items.some(x => x.id !== it.id && x.after === pr.it.id)) it.after = pr.it.id;
    ui.sel = it.startDate; put(it, `Starts ${fShort(it.startDate)}, ${ts(it.startTime)}, after \u201c${pr.it.title}\u201d`, before); } });
  if (moves) items.push({ label:'Duplicate', icon:'copy', fn:() => { const d = copy(it); d.id = uid(); d.created = Date.now(); delete d.after; H.Store.put(d, true); refresh(); renderMain(); openEditor(findItem(d.id)); } });
  if (moves) items.push({ label:'Save as calendar file', icon:'file', fn:() => H.saveIcs(it.title, ymd(o.s), hm(o.s), Math.max(15, Math.round((o.e - o.s) / 6e4)), it.notes) });
  if (isRepeat(it) && day) items.push({ label:'Delete only this day', icon:'trash', danger:true, fn:() => { const before = copy(it); it.skip = (it.skip || []).concat(day); put(it, 'Deleted on ' + fShort(day), before); } });
  items.push({ label: isRepeat(it) ? 'Delete all repeats' : 'Delete', icon:'trash', danger:true, fn:() => {
    const dependents = S.items.filter(i => i.after === id).map(copy), snap = copy(it);
    dependents.forEach(d => { const x = findItem(d.id); if (x) { delete x.after; H.Store.put(x, true); } });
    H.Store.remove(id); refresh(); renderMain();
    H.toast(`Deleted \u201c${it.title}\u201d`, 'Undo', () => { H.Store.put(snap, true); dependents.forEach(d => H.Store.put(d, true)); refresh(); renderMain(); });
  } });
  menu(anchor, items, { align:'right' });
}

function newPhase(kind, name = '', hours) { return { id:uid(), kind, name, hours: hours ?? (kind === 'hands' ? 1 : 10), dayLater:false }; }
/* ---------- editor sheet ---------- */

const defaultPhases = () => [newPhase('hands', 'Setup', 1), newPhase('incub', 'Incubation', 10), newPhase('hands', 'Analysis', 1)];
function openEditor(existing, preset = {}) {
  const F = existing ? JSON.parse(JSON.stringify(existing)) : Object.assign({
    id:null, type:'event', title:'', notes:'', color:TYPE_COLOR.event, startDate:ui.sel, endDate:ui.sel, timed:false,
    startTime:'09:00', endTime:'10:00', repeat:'none', repeatEnd:null, phases:defaultPhases(), protocol:null
  }, preset);
  if (!F.phases || !F.phases.length) F.phases = defaultPhases();
  F.kind = 'calevent'; let colorTouched = !!existing, saved = false;
  /* Closing without saving (back, ✕, a tap outside) keeps what was typed: the next Create event opens with it. */
  const plain = !existing && !preset.title && !preset.protocolId; let kept = false;
  if (plain && ui.draft) { Object.assign(F, ui.draft); if (preset.startTime) { F.timed = true; F.startTime = preset.startTime; F.endTime = preset.endTime; } F.id = null; kept = true; }
  const first = JSON.stringify(F);
  const L = openSheet(() => {
    if (saved) { if (plain) ui.draft = null; return; }
    if (JSON.stringify(F) === first && !kept) return;
    if (plain) { if (F.title.trim() || F.notes.trim()) { ui.draft = JSON.parse(JSON.stringify(F)); if (!L.dropped) toast('Draft kept. It opens with the next Create event.'); } }
    else if (existing && JSON.stringify(F) !== first) { const mine = JSON.parse(JSON.stringify(F)); (H.toastDo || toast)('Changes not saved.', 'Keep them', () => { mine.id = existing.id; mine.title = mine.title.trim() || existing.title; H.Store.put(mine, true); refresh(); renderMain(); }); }
  });
  const types = ['event','experiment','booking','prep'], tLabels = ['Event','Experiment','Booking','Prep'];
  L.body.innerHTML = `<div class="stitle" id="fHead"></div>
    <div class="seg" id="fSeg"><i class="ind"></i>${tLabels.map((t, i) => `<button data-t="${types[i]}">${t}</button>`).join('')}</div>
    <div id="fBody"></div>`;
  const B = L.body, body = B.querySelector('#fBody');
  const head = () => {
    const exp = F.type === 'experiment';
    B.querySelector('#fHead').innerHTML = ic('cal', 20, 1.8) + `<span style="flex:1">${existing ? (exp ? 'Edit experiment' : 'Edit event') : (exp ? 'Plan experiment' : 'Create event')}</span>` + (kept ? '<button class="shx txt" id="fDrop">Discard draft</button>' : '') + `<button class="shx" data-close aria-label="Close">${ic('x', 20, 2.2)}</button>`;
    const i = types.indexOf(F.type);
    B.querySelector('#fSeg .ind').style.transform = `translateX(${i * 100}%)`;
    B.querySelectorAll('#fSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === F.type));
  };
  const valid = () => F.title.trim().length > 0;
  const updBtn = () => B.querySelector('#fSubmit').classList.toggle('on', valid());
  const endsText = () => { const sc = sched(F); return `Ends ${fShort(ymd(sc.e))}, ${tm(sc.e)} · day ${sc.dayN}`; };
  const phaseRow = (p, i) => `<div class="prow ${p.kind === 'incub' ? 'incub' : ''}" data-pi="${i}">
      <span class="grip">${ic('grip', 18, 2)}</span>${ic(p.kind === 'incub' ? 'hourglass' : 'hand', 19, 1.8)}
      <input value="${esc(p.name)}" placeholder="${p.kind === 'incub' ? 'Incubation' : 'Hands-on'}" data-pa="name">
      ${p.dayLater ? `<span class="tag">+${+p.dayLater || 1} d</span>` : ''}
      <button class="dur" data-pa="dur">${fmtDur(p.hours)}</button>
      <button class="pmore" data-pa="more">${ic('moreH', 20, 2)}</button></div>`;
  const renderPhases = () => { const pl = B.querySelector('#fPhases'); if (pl) pl.innerHTML = F.phases.map(phaseRow).join(''); const en = B.querySelector('#fEnds'); if (en) en.innerHTML = ic('flag', 15, 2) + endsText(); };
  const updEnds = () => { const en = B.querySelector('#fEnds'); if (en) en.innerHTML = ic('flag', 15, 2) + endsText(); };
  const render = () => {
    head();
    const exp = F.type === 'experiment';
    let h = `<div class="rt"><input class="field title-in" id="fTitle" placeholder="Title" value="${esc(F.title)}" autocomplete="off" enterkeyhint="next"><button class="swatch" id="fSwatch" style="background:${colHex(F)}" aria-label="Colour"></button></div>
      <textarea class="field" id="fNotes" placeholder="Notes, location, details...">${esc(F.notes)}</textarea>`;
    if (exp) {
      h += `<label class="lbl" style="margin-top:20px">Start date</label><button class="field" data-pick="startDate"><span>${fShort(F.startDate)}</span>${ic('cal', 18, 1.6)}</button>
        <label class="lbl">Start time</label><button class="field" data-pick="startTime"><span>${ts(F.startTime)}</span>${ic('clock', 18, 1.6)}</button>
        <div class="phead">${ic('phases', 15, 2)}Phases</div>
        <button class="linkrow ${F.protocol ? 'linked' : ''}" id="fLink">${ic('link', 18, 1.8)}<span>${F.protocol ? esc(F.protocol) : 'Link a protocol'}</span>${F.protocol ? `<span class="x" id="fUnlink">${ic('x', 16, 2)}</span>` : `<span style="margin-left:auto">${ic('chevR', 18, 2)}</span>`}</button>
        <div class="plist" id="fPhases"></div>
        <div class="addph"><button data-add="hands">${ic('plus', 15, 1.8)}Hands-on</button><button data-add="incub">${ic('plus', 15, 1.8)}Incubation</button></div>
        <div class="ends" id="fEnds"></div>`;
    } else {
      h += `<div class="r2" style="margin-top:20px"><label class="lbl" style="margin:0 0 8px">Start date</label><label class="lbl" style="margin:0 0 8px">End date</label></div>
        <div class="r2"><button class="field" data-pick="startDate"><span>${fShort(F.startDate)}</span>${ic('cal', 18, 1.6)}</button><button class="field" data-pick="endDate"><span>${fShort(F.endDate)}</span>${ic('cal', 18, 1.6)}</button></div>
        <div class="trow"><span class="k">${ic('clock', 15, 2)}Time</span><button class="sw" role="switch" aria-checked="${!!F.timed}" id="fTimed" aria-label="Time"><span class="bs-sw" aria-hidden="true"></span></button></div>`;
      if (F.timed) h += `<div class="appear"><div class="r2" style="margin-top:12px"><label class="lbl" style="margin:0 0 8px">Start time</label><label class="lbl" style="margin:0 0 8px">End time</label></div>
        <div class="r2"><button class="field" data-pick="startTime"><span>${ts(F.startTime)}</span>${ic('clock', 18, 1.6)}</button><button class="field" data-pick="endTime"><span>${ts(F.endTime)}</span>${ic('clock', 18, 1.6)}</button></div></div>`;
      if (F.type === 'event') {
        const rp = F.repeat !== 'none', rb = `<button class="field" id="fRepeat"><span>${(REPEATS.find(r => r[0] === F.repeat) || REPEATS[0])[1]}</span>${ic('chevD', 20, 2)}</button>`;
        h += rp ? `<div class="r2" style="margin:14px 0 8px"><span class="phead" style="margin:0">${ic('repeat', 15, 2)}Repeat</span><label class="lbl" style="margin:0">End repeat</label></div><div class="r2">${rb}<button class="field" data-pick="repeatEnd"><span>${F.repeatEnd ? fShort(F.repeatEnd) : 'Never'}</span>${ic('cal', 18, 1.6)}</button></div>`
          : `<div class="trow" style="margin-bottom:8px"><span class="k">${ic('repeat', 15, 2)}Repeat</span></div>${rb}`;
      }
    }
    const rm = F.remind === undefined ? S.settings.remind : +F.remind;
    if (!exp) h += `<div class="phead" style="margin-top:20px">${ic('file', 15, 2)}Protocol</div>
        <button class="linkrow ${F.protocol ? 'linked' : ''}" id="fLink">${ic('link', 18, 1.8)}<span>${F.protocol ? esc(F.protocol) : 'Link a protocol'}</span>${F.protocol ? `<span class="x" id="fUnlink">${ic('x', 16, 2)}</span>` : `<span style="margin-left:auto">${ic('chevR', 18, 2)}</span>`}</button>`;
    h += `<div class="phead" style="margin-top:20px">${ic('bell', 15, 2)}Reminder</div>
      <button class="field" id="fRemind"><span>${(REMINDS.find(r => r[0] === rm) || REMINDS[3])[1]}</span>${ic('chevD', 20, 2)}</button>
      <p class="sdesc" style="margin:8px 2px 0;font-size:12.5px">${rm < 0 ? 'This one stays quiet.' : exp ? 'Your phone reminds you before every hands-on phase, and when the last incubation ends.' : F.timed ? 'Your phone reminds you, also when it is locked.' : rm === 1440 ? `All-day items remind you at ${ts('08:00')} the day before.` : `All-day items remind you at ${ts('08:00')}.`}</p>`;
    const btn = existing ? 'Save changes' : (exp ? 'Plan experiment' : 'Create event');
    h += `<button class="primary" id="fSubmit">${ic(existing ? 'check' : 'plus', 18, 1.8)}${btn}</button>`;
    body.innerHTML = h;
    renderPhases(); updBtn();
  };
  render();

  // --- events
  B.querySelector('#fHead').addEventListener('click', e => { if (e.target.closest('#fDrop')) { ui.draft = null; L.dropped = saved = true; L.close(); openEditor(null, preset); } });
  B.querySelector('#fSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.t === F.type) return; F.type = b.dataset.t; if (!colorTouched) F.color = TYPE_COLOR[F.type]; render(); });
  body.addEventListener('input', e => {
    if (e.target.id === 'fTitle') { F.title = e.target.value; updBtn(); }
    else if (e.target.id === 'fNotes') F.notes = e.target.value;
    else if (e.target.dataset.pa === 'name') F.phases[+e.target.closest('.prow').dataset.pi].name = e.target.value;
  });
  body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'fTitle') { e.preventDefault(); body.querySelector('#fNotes').focus(); } });
  body.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('#fSwatch')) return openPalette(t.closest('#fSwatch'));
    if (t.closest('#fTimed')) { F.timed = !F.timed; return render(); }
    if (t.closest('#fRepeat')) { const a = t.closest('#fRepeat'); a.querySelector('svg').outerHTML = ic('chevU', 20, 2);
      return optionList(a, REPEATS, F.repeat, v => { F.repeat = v; render(); }, { onClose:() => { const s = body.querySelector('#fRepeat svg'); if (s) s.outerHTML = ic('chevD', 20, 2); } }); }
    if (t.closest('#fRemind')) return optionList(t.closest('#fRemind'), REMINDS, F.remind === undefined ? S.settings.remind : +F.remind, v => { F.remind = v; render(); });
    if (t.closest('#fUnlink')) { e.stopPropagation(); F.protocol = null; F.protocolId = null; return render(); }
    if (t.closest('#fLink')) return openProtocols(F, () => render());
    const add = t.closest('[data-add]'); if (add) { F.phases.push(newPhase(add.dataset.add)); renderPhases(); const rows = body.querySelectorAll('.prow'); const inp = rows[rows.length - 1].querySelector('input'); inp && inp.focus(); return; }
    const pick = t.closest('[data-pick]'); if (pick) return pickField(pick, pick.dataset.pick);
    const pa = t.closest('[data-pa]'); if (pa) {
      const i = +pa.closest('.prow').dataset.pi, p = F.phases[i];
      if (pa.dataset.pa === 'more') return menu(pa, [
        { label: p.dayLater ? 'One more day later' : 'Start a day later', icon:'step', fn:() => { p.dayLater = (+p.dayLater || 0) + 1; renderPhases(); } },
        ...(p.dayLater ? [{ label:'Start same day', icon:'undo', fn:() => { p.dayLater = false; renderPhases(); } }] : []),
        ...(i ? [{ label:'Move up', icon:'chevU', fn:() => { F.phases.splice(i - 1, 0, F.phases.splice(i, 1)[0]); renderPhases(); } }] : []),
        ...(i < F.phases.length - 1 ? [{ label:'Move down', icon:'chevD', fn:() => { F.phases.splice(i + 1, 0, F.phases.splice(i, 1)[0]); renderPhases(); } }] : []),
        { label:'Remove phase', icon:'trash', danger:true, fn:() => { F.phases.splice(i, 1); renderPhases(); } }
      ], { align:'right' });
      if (pa.dataset.pa === 'dur' && !pa.querySelector('input')) {
        pa.innerHTML = `<input inputmode="decimal" value="${+(+p.hours).toFixed(2)}" aria-label="Hours">`;
        const inp = pa.querySelector('input'); inp.focus(); inp.select();
        const done = () => { const v = parseDur(inp.value); if (v && v > 0) p.hours = Math.min(720, v); pa.textContent = fmtDur(p.hours); updEnds(); };
        inp.addEventListener('blur', done, { once:true });
        inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') inp.blur(); });
      }
    }
    if (t.closest('#fSubmit')) submit();
  });
  // drag to reorder phases
  body.addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g) return;
    e.preventDefault();
    const row = g.closest('.prow'), list = row.parentElement, rows = [...list.children], from = rows.indexOf(row);
    const pitch = row.offsetHeight + 9, y0 = e.clientY; let to = from;
    row.classList.add('dragging'); g.setPointerCapture(e.pointerId);
    const move = ev => {
      const dy = (ev.clientY - y0) / BSFit.zoom(); row.style.transform = `translateY(${dy}px)`;
      to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / pitch)));
      rows.forEach((r, i) => { if (r === row) return; let s = 0; if (from < to && i > from && i <= to) s = -pitch; if (from > to && i < from && i >= to) s = pitch; r.style.transform = s ? `translateY(${s}px)` : ''; });
    };
    const up = () => {
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      row.classList.remove('dragging'); rows.forEach(r => r.style.transform = '');
      if (to !== from) { const [p] = F.phases.splice(from, 1); F.phases.splice(to, 0, p); }
      renderPhases();
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });

  function pickField(btn, f) {
    if (f === 'startTime' || f === 'endTime') {
      return openTimeWheel(btn, F[f], v => {
        if (f === 'startTime' && F.type !== 'experiment') { const d = mins(F.endTime) - mins(F.startTime); F.startTime = v; if (F.startDate === F.endDate) F.endTime = fromMins(mins(v) + (d > 0 ? d : 60)); if (mins(F.endTime) < mins(v) && F.startDate === F.endDate) F.endTime = '23:59'; }
        else F[f] = v;
        body.querySelectorAll('[data-pick]').forEach(b => { const k = b.dataset.pick; if (k === 'startTime' || k === 'endTime') b.querySelector('span').textContent = ts(F[k]); });
        updEnds();
      });
    }
    const min = f === 'endDate' ? F.startDate : f === 'repeatEnd' ? F.startDate : null;
    openDatePicker(F[f] || F.startDate, { min, allowClear: f === 'repeatEnd', onOk: v => {
      F[f] = v;
      if (f === 'startDate') { if (F.endDate < v) F.endDate = v; if (F.repeatEnd && F.repeatEnd < v) F.repeatEnd = v; }
      render();
    } });
  }
  function openPalette(sw) {
    const html = `<div class="pal"><div class="g">${PALETTE.map(c => `<button class="c ${c === F.color ? 'on' : ''}" data-c="${c}" style="background:${cssHex(c)}" aria-label="${HUE_LABEL[c] || c}"></button>`).join('')}</div><hr><label class="rainbow" aria-label="Pick any colour">${ic('plus', 18, 2)}<input type="color" value="${colHex(F)}"></label></div>`;
    const P2 = openPop(sw, html, { dim:0.12, align:'right', gap:9 });
    const set = c => { F.color = c; colorTouched = true; sw.style.background = colHex(F); };
    P2.pop.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { set(b.dataset.c); P2.close(); } });
    const ci = P2.pop.querySelector('input'); ci.addEventListener('input', () => set(ci.value)); ci.addEventListener('change', () => { set(ci.value); P2.close(); });
  }
  function submit() {
    if (!valid()) return;
    const it = JSON.parse(JSON.stringify(F)); it.title = it.title.trim();
    if (it.type !== 'event') { it.repeat = 'none'; it.repeatEnd = null; }
    if (it.type !== 'experiment') {
      if (it.endDate < it.startDate) it.endDate = it.startDate;
      if (it.timed && it.endDate === it.startDate && mins(it.endTime) <= mins(it.startTime)) it.endTime = fromMins(Math.min(1439, mins(it.startTime) + 60));
      delete it.phases;
    } else { it.endDate = it.startDate; it.timed = true; delete it.repeat; delete it.repeatEnd; }
    if (existing) it.id = existing.id; else { it.id = uid(); it.created = Date.now(); }
    it.kind = 'calevent'; delete it.colorTouched;
    H.Store.put(it, true); refresh(); saved = true; L.close();
    const target = it.startDate;
    if (target !== ui.sel) { const dir = target > ui.sel ? 1 : -1; ui.sel = target; renderMain(dir); } else renderMain();
    if (ui.view === 'day' && it.timed) { const m = it.type === 'experiment' || it.timed ? mins(it.startTime) : 0; const gv = $('#gview'); const y = yOf(m); if (y < gv.scrollTop || y > gv.scrollTop + gv.clientHeight - 50) gv.scrollTo({ top:y - 60, behavior:'smooth' }); }
  }
}

/* ---------- protocol picker: your saved protocols first, then starter templates ---------- */
function phasesFromProtocol(p) {
  const out = []; let handsN = 0, handsName = '', handsMin = 0;
  const flush = () => { if (handsMin > 0) { out.push(newPhase('hands', handsN > 1 ? handsName + ' +' + (handsN - 1) : handsName, Math.max(5, handsMin) / 60)); } handsN = 0; handsName = ''; handsMin = 0; };
  (p.steps || []).forEach((s, i) => {
    const secs = (s.timers || []).reduce((a, t) => a + (+t.seconds || 0), 0);
    const name = H.stepName ? H.stepName(s, i) : (s.title || 'Step ' + (i + 1));
    if (secs >= 300) { flush(); out.push(newPhase('incub', name, secs / 3600)); }
    else { if (!handsN) handsName = name; handsN++; handsMin += Math.max(5, Math.round(secs / 60)); }
  });
  flush();
  return out.length ? out : defaultPhases();
}
function openProtocols(F, done) {
  const plan = F.type === 'experiment'; // starter templates only bring phases, so they are offered for experiments
  const L = openSheet(); L.sheet.style.height = 'min(640px, calc(100% - 80px))';
  L.body.innerHTML = `<div class="psrch"><label class="field">${ic('search', 18, 1.8)}<input placeholder="Search protocols" id="pq" autocomplete="off" aria-label="Search protocols"></label><button class="sqx" id="px" aria-label="Close">${ic('x', 18, 2)}</button></div><div class="sdesc" style="margin:-6px 2px 14px">Steps with a timer of 5 minutes or more become incubations; the rest are grouped as hands-on time. It is a first guess: change any duration afterwards.</div><div id="pl"></div>`;
  const list = L.body.querySelector('#pl');
  const mine = () => (H.protocols() || []);
  const draw = q => {
    q = q.toLowerCase();
    const my = mine().filter(p => (p.title || '').toLowerCase().includes(q));
    const tp = plan ? TEMPLATES.filter(p => p.name.toLowerCase().includes(q)) : [];
    const row = (key, name, ds, on) => `<button class="pitem" data-p="${esc(key)}"><span class="nm">${esc(name)}<span class="ds">${esc(ds)}</span></span><span class="cbtnbox" style="width:30px"><span class="cbox ${on ? 'on' : ''}">${on ? ic('check', 14, 3) : ''}</span></span></button>`;
    let h = '';
    if (my.length) h += '<div class="plh">Your protocols</div>' + my.map(p => { const ph = phasesFromProtocol(p); return row('my:' + p.id, p.title || 'Untitled', `${(p.steps || []).length} steps · ${fmtDur(ph.reduce((a, x) => a + x.hours, 0))}`, F.protocolId === p.id); }).join('');
    if (tp.length) h += '<div class="plh" style="margin-top:14px">Starter templates</div>' + tp.map(p => row('tp:' + p.name, p.name, `${p.phases.length} phases · ${fmtDur(p.phases.reduce((a, x) => a + x[2], 0))}`, !F.protocolId && F.protocol === p.name)).join('');
    list.innerHTML = h || `<div class="empty" style="margin:20px 0">${q ? 'No protocols match.' : 'No protocols saved yet. Write one in Protocols, then link it here.'}</div>`;
  };
  draw('');
  L.body.querySelector('#pq').addEventListener('input', e => draw(e.target.value));
  L.body.querySelector('#px').addEventListener('click', () => L.close());
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const [kind, key] = [b.dataset.p.slice(0, 2), b.dataset.p.slice(3)];
    if (kind === 'my') { const p = mine().find(x => x.id === key); if (!p) return; F.protocol = p.title || 'Untitled'; F.protocolId = p.id; if (plan) F.phases = phasesFromProtocol(p); if (!F.title.trim()) F.title = F.protocol; }
    else { const p = TEMPLATES.find(x => x.name === key); if (!p) return; F.protocol = p.name; F.protocolId = null; F.phases = p.phases.map(([k, n, h]) => newPhase(k, n, h)); if (!F.title.trim()) F.title = p.name; }
    draw(L.body.querySelector('#pq').value);
    setTimeout(() => { L.close(); done(); }, 220);
  });
}

/* ---------- settings sheet ---------- */
function openSettings() {
  const D = JSON.parse(JSON.stringify(S.settings));
  const L = openSheet(); const B = L.body;
  const render = () => {
    let h = `<div class="stitle">${ic('gear', 20, 1.8)}<span style="flex:1">Calendar settings</span><button class="shx" data-close aria-label="Close">${ic('x', 20, 2.2)}</button></div>
      <div class="sh">Lab hours</div><p class="sdesc">Hands-on steps are planned inside these hours. Incubations keep running overnight.</p>
      <div class="scard rowc">${ic('clock', 16, 2)}Use lab hours<button class="sw" role="switch" aria-checked="${!!D.useLab}" data-s="useLab" aria-label="Use lab hours"><span class="bs-sw" aria-hidden="true"></span></button></div>`;
    if (D.useLab) {
      h += `<div class="appear"><div class="r2"><label class="lbl" style="margin:4px 0 8px">Arrive</label><label class="lbl" style="margin:4px 0 8px">Leave</label></div>
        <div class="r2" style="margin-bottom:12px"><button class="field" data-t="arrive"><span class="lead">${ic('logIn', 16, 1.8)}<span>${ts(D.arrive)}</span></span>${ic('clock', 17, 1.6)}</button><button class="field" data-t="leave"><span class="lead">${ic('logOut', 16, 1.8)}<span>${ts(D.leave)}</span></span>${ic('clock', 17, 1.6)}</button></div>
        <div class="scard"><div class="rowc">${ic('cal', 16, 1.8)}Weekends</div><div class="seg3">${[['no','No'],['sat','Saturday'],['both','Sat + Sun']].map(([v, l]) => `<button data-wk="${v}" class="${D.weekends === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="scard"><div class="rowc">${ic('utensils', 16, 1.8)}Lunch break<button class="sw" role="switch" aria-checked="${!!D.lunch}" data-s="lunch" aria-label="Lunch break"><span class="bs-sw" aria-hidden="true"></span></button></div>
        ${D.lunch ? `<div class="appear"><div class="sub-l">Lunch at</div><button class="field" data-t="lunchAt"><span class="lead">${ic('clock', 16, 1.8)}<span>${ts(D.lunchAt)}</span></span>${ic('clock', 17, 1.6)}</button>
        <div class="seg4">${[15, 30, 45, 60].map(m => `<button data-lm="${m}" class="${+D.lunchMin === m ? 'on' : ''}">${m} min</button>`).join('')}</div></div>` : ''}</div></div>`;
    }
    h += `<div class="sh sh2">Reminders</div><p class="sdesc">Used for anything without its own reminder. Notifications need the Android app.</p>
      <button class="scard rowc" data-dd="remind">${ic('bell', 16, 1.8)}Remind me<span class="val">${(REMINDS.find(r => r[0] === +D.remind) || REMINDS[3])[1]}${ic('chevD', 18, 2)}</span></button>`;
    h += `<div class="sh sh2">Holidays</div>
      <div class="scard rowc" style="margin-top:10px">${ic('flag', 16, 1.8)}Show holidays<button class="sw" role="switch" aria-checked="${!!D.showHol}" data-s="showHol" aria-label="Show holidays"><span class="bs-sw" aria-hidden="true"></span></button></div>`;
    if (D.showHol) h += `<div class="appear"><button class="scard rowc" data-dd="country">${ic('globe', 16, 1.8)}Country<span class="val">${esc(countryName(D.country))}${ic('chevD', 18, 2)}</span></button>
      <button class="scard rowc" data-dd="region">${ic('map', 16, 1.8)}Region<span class="val">${esc(D.region)}${ic('chevD', 18, 2)}</span></button></div>`;
    h += `<button class="primary on" id="sSave">${ic('check', 18, 2)}Save</button>`;
    B.innerHTML = h;
  };
  render();
  if (D.showHol) ensureCountries(render);
  B.addEventListener('click', e => {
    const t = e.target;
    const s = t.closest('[data-s]'); if (s) { const k = s.dataset.s; D[k] = !D[k]; if (k === 'showHol' && D[k]) { ensureCountries(render); ensureHol(D.country, new Date().getFullYear()); } return render(); }
    const wk = t.closest('[data-wk]'); if (wk) { D.weekends = wk.dataset.wk; return render(); }
    const lm = t.closest('[data-lm]'); if (lm) { D.lunchMin = +lm.dataset.lm; return render(); }
    const tf = t.closest('[data-t]'); if (tf) return openTimeWheel(tf, D[tf.dataset.t], v => { D[tf.dataset.t] = v; tf.querySelector('.lead span').textContent = ts(v); });
    const dd = t.closest('[data-dd]'); if (dd) {
      const flip = up => { const sv = dd.querySelector('.val svg'); if (sv) sv.outerHTML = ic(up ? 'chevU' : 'chevD', 18, 2); };
      if (dd.dataset.dd === 'remind') { flip(true); return optionList(dd, REMINDS, +D.remind, v => { D.remind = v; render(); }, { onClose:() => flip(false) }); }
      if (dd.dataset.dd === 'country') {
        if (!COUNTRIES) return ensureCountries(() => { render(); });
        flip(true);
        return optionList(dd, COUNTRIES.map(c => [c.countryCode, c.name]), D.country, v => { if (v !== D.country) { D.country = v; D.region = 'Nationwide only'; ensureHol(v, new Date().getFullYear()); } render(); }, { onClose:() => flip(false) });
      } else {
        const opts = regionsFor(D.country);
        if (opts.length === 1) ensureHol(D.country, new Date().getFullYear(), () => {});
        flip(true);
        return optionList(dd, opts.map(r => [r, r]), D.region, v => { D.region = v; render(); }, { onClose:() => flip(false) });
      }
    }
    if (t.closest('#sSave')) {
      if (mins(D.leave) <= mins(D.arrive)) { toast('Leave time must be after arrive time'); return; }
      S.settings = D; saveCfg(); L.close(); gridScrolledFor = null; renderMain();
    }
  });
}
function setLinks(links) {
  const t2f = {}; links.forEach(l => t2f[l.to] = l.from);
  S.items.forEach(it => { const nf = t2f[it.id] || null; if ((it.after || null) !== nf) { if (nf) it.after = nf; else delete it.after; H.Store.put(it, true); } });
  refresh();
}
function connectTap(id) {
  if (!ui.connecting) return;
  if (!ui.first) { ui.first = id; return renderConnect(); }
  if (ui.first === id) { ui.first = null; return renderConnect(); }
  const a = ui.first, b = id;
  let links = S.links.map(l => ({ from:l.from, to:l.to }));
  const ex = links.findIndex(l => (l.from === a && l.to === b) || (l.from === b && l.to === a));
  if (ex >= 0) links.splice(ex, 1);
  else {
    let c = b, cyc = false; const nx = Object.fromEntries(links.map(l => [l.from, l.to]));
    for (let g = 0; g < 200 && c; g++) { if (c === a) { cyc = true; break; } c = nx[c]; }
    if (cyc) { H.toast('That would create a loop'); ui.first = null; return renderConnect(); }
    links = links.filter(l => l.from !== a && l.to !== b);
    links.push({ from:a, to:b });
  }
  ui.first = null; setLinks(links); renderConnect();
}


/* add a single timed event from outside (Home note: "add to calendar") */
function addQuick(opts) {
  const { title, date, time, mins: len, notes } = opts;
  refresh();
  const it = { id:uid(), kind:'calevent', created:Date.now(), type:'event', title:String(title || 'Event').slice(0, 120), notes:notes || '', color:TYPE_COLOR.event, startDate:date, endDate:date,
    timed:true, startTime:time, endTime:fromMins(Math.min(1439, mins(time) + (len || 60))), repeat:'none', repeatEnd:null };
  if (mins(time) + (len || 60) > 1439) it.endTime = '23:59';
  H.Store.put(it, true); refresh();
  return it;
}


/* ---------- mount ---------- */
const SKELETON = `<div class="cal2">
  <div class="toolbar">
    <div class="vtoggle" id="vtoggle" role="group" aria-label="Calendar view">
      <i class="ind" id="vind"></i>
      <button data-view="day" aria-label="Day view"></button>
      <button data-view="list" aria-label="List view"></button>
      <button data-view="connect" aria-label="Connect view"></button>
    </div>
    <button class="gear" id="btnGear" aria-label="Calendar settings"></button>
  </div>
  <div class="mhead">
    <button class="nav" id="prevWk" aria-label="Previous week"></button>
    <div class="mtitle" id="mtitle"></div>
    <button class="nav" id="nextWk" aria-label="Next week"></button>
  </div>
  <div id="viewDay">
    <div class="strip" id="strip"></div>
    <div class="gridwrap" id="gridwrap"><div class="allday" id="allday"></div><div class="gview" id="gview"><div class="ginner" id="ginner"></div></div></div>
  </div>
  <div id="viewList" class="hidden"></div>
  <div id="viewConnect" class="hidden"></div>
  <div class="side"><div class="tubi peek" aria-hidden="true">${window.BSTubi ? BSTubi.svg({ w: 100, arms: "pencil", fill: 0.4 }) : ""}</div><section class="card" id="dayCard"></section>
  <section class="card" id="todoCard"></section></div>
</div>`;
let PG = null, LR = null, LH = null, tickT = null, wired = false;
const appRect = () => { const r = PG && PG.host ? BSFit.rect(PG.host) : { left:0, width:BSFit.w() }; const w = Math.min(Math.max(r.width, 240), BSFit.w()); return { left: Math.max(0, r.left), width: w, top:0, height: BSFit.h() }; };
const CSS = ":host{all:initial;display:block;text-rendering:geometricPrecision;font-family:inherit;color:var(--ink);--ink2:var(--ink);--muted2:var(--muted);--gline:var(--line);--purple:var(--chosen,#F2BE62);--purple-soft:var(--surface-2);--field:var(--surface-2);--field-b:var(--line);--red:var(--dead);--now:var(--dead);--cyan:var(--accent)}\n*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\nbutton{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}\ninput,textarea{font:inherit;color:inherit}\nsvg{display:block;flex:none}\n.cal2{display:block;color:var(--ink);font-family:inherit;padding-bottom:8px}\n\n/* ---------- header ---------- */\n\n/* ---------- toolbar ---------- */\n.toolbar{display:flex;align-items:center;justify-content:space-between;margin:2px 0 0}\n.vtoggle{position:relative;display:flex;gap:2px;padding:3px;background:var(--surface);box-shadow:0 0 0 2px var(--out);border-radius:14px}\n.vtoggle .ind{position:absolute;top:3px;left:3px;width:52px;height:44px;border-radius:11px;background:var(--purple);border:2px solid var(--out);transition:transform .28s cubic-bezier(.3,.8,.3,1)}\n.vtoggle button{position:relative;width:52px;height:44px;display:grid;place-items:center;color:var(--muted);transition:color .2s}\n.vtoggle button.on{color:var(--ink)}\n.gear{width:44px;height:44px;display:grid;place-items:center;border-radius:10px}\n\n/* ---------- month head ---------- */\n.mhead{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;margin:10px 0 0}\n.mhead .nav{width:44px;height:44px;display:grid;place-items:center;border-radius:12px}\n.mhead .nav:active{background:var(--surface-2)}\n.mtitle{text-align:center;line-height:1}\n.peek{display:none}@media (max-width:759px){.side{position:relative}.peek{display:var(--tubi,block);position:absolute;right:10px;top:-54px;width:112px;height:54px;overflow:hidden;pointer-events:none;z-index:0}.peek svg{overflow:hidden!important}#viewDay.hidden~.side .peek{display:none}}\n.mtitle .m{font-family:var(--f-head,inherit);font-size:40px;font-weight:700;letter-spacing:-.04em;display:block}\n.mtitle .y{font-size:15px;font-weight:700;color:var(--muted);display:block;margin-top:8px}\n.fade-swap{animation:fadeSwap .28s ease}\n@keyframes fadeSwap{from{opacity:.2;transform:translateY(4px)}to{opacity:1;transform:none}}\n\n/* ---------- week strip ---------- */\n.strip{display:grid;grid-template-columns:repeat(8,1fr);margin:14px 0 0;padding-bottom:10px;border-bottom:1px solid var(--line)}\n.strip button{min-height:48px;display:flex;flex-direction:column;align-items:center;gap:6px}\n.strip .l{font-size:11px;font-weight:600;color:var(--muted)}\n.strip .n{width:28px;height:28px;display:grid;place-items:center;border-radius:8px;font-size:16px;font-weight:700;border:1.5px solid transparent;transition:background .2s,color .2s,border-color .2s}\n.strip .past .n{color:var(--muted)}\n.strip .today .n{border-color:var(--ink);color:var(--ink)}\n.strip .sel .n{background:var(--ink);color:var(--bg);border-color:var(--ink)}\n.strip .sel.past .n{background:var(--muted);border-color:var(--muted);color:var(--bg)}\n.strip .sel.today .n{background:var(--purple);color:var(--ink);border-color:var(--ink)}\n\n/* ---------- grid ---------- */\n.gridwrap{margin:0;border-bottom:1px solid var(--line);overflow:hidden}\n.allday{padding:4px 1px 0 38px;display:flex;flex-direction:column;gap:3px}\n.allday:empty{display:none}\n.adbar{height:17px;border-radius:4px;font-size:10px;font-weight:700;padding:0 5px;display:flex;align-items:center;gap:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;color:var(--ink)}\n.adbar.hol{background:var(--surface-2);color:var(--ink);cursor:default}\n.gview{height:457px;overflow-y:auto;scrollbar-width:none;position:relative;touch-action:pan-y}\n.gview::-webkit-scrollbar{display:none}\n.ginner{position:relative}\n.hlabel{position:absolute;left:0;width:32px;text-align:right;font-size:10px;line-height:12px;color:var(--muted);font-weight:500}\n.hline{position:absolute;left:37px;right:0;height:1px;background:var(--gline)}\n.shade{position:absolute;left:37px;right:0;background:rgba(0,0,0,.035);pointer-events:none}\n.shade.lunch{background:repeating-linear-gradient(135deg,rgba(0,0,0,.05) 0 4px,transparent 4px 8px)}\n.nowline{position:absolute;left:37px;right:0;height:2px;background:var(--now);z-index:5;pointer-events:none}\n.blk{position:absolute;border-radius:6px;padding:3px 4px;font-size:10px;font-weight:700;line-height:12px;color:var(--ink);overflow:hidden;cursor:pointer;z-index:3;display:flex;align-items:flex-start;gap:2px;transition:filter .15s}\n.blk:active{filter:brightness(.95)}\n.blk.incub{border:1px dashed;font-weight:500;color:var(--ink);z-index:2;border-radius:4px}\n.blk span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.slide-l{animation:slideL .26s cubic-bezier(.25,.8,.3,1)}\n.slide-r{animation:slideR .26s cubic-bezier(.25,.8,.3,1)}\n@keyframes slideL{from{transform:translateX(46px);opacity:.15}to{transform:none;opacity:1}}\n@keyframes slideR{from{transform:translateX(-46px);opacity:.15}to{transform:none;opacity:1}}\n\n/* ---------- cards ---------- */\n.card{margin:14px 0 0;background:var(--surface);border:2px solid var(--out);border-radius:22px;padding:16px 14px 14px}\n.card h2{margin:0 0 14px;font-size:19px;font-weight:700;letter-spacing:-.2px}\n.addbtn{width:100%;height:48px;border:1.5px dashed var(--muted);border-radius:10px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;color:var(--ink);transition:background .15s}\n.addbtn:active{background:var(--surface-2)}\n.chip{position:relative;background:var(--purple-soft);border-radius:10px;padding:14px 14px 14px 26px;margin-bottom:12px;cursor:pointer;transition:transform .12s}\n.chip:active{transform:scale(.985)}\n.chip .bar{position:absolute;left:11px;top:9px;bottom:9px;width:3px;border-radius:2px}\n.chip .top{display:flex;align-items:center;gap:8px}\n.chip .t{font-size:16px;font-weight:700;flex:1;min-width:0;display:flex;align-items:center;gap:7px}\n.chip .t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.chip .tm{font-size:14px;font-weight:500;color:var(--ink);white-space:nowrap;display:flex;align-items:center;gap:8px}\n.chip .sub{font-size:13px;color:var(--ink);margin-top:6px;line-height:1.4}\n.chip.hol{background:var(--surface-2);cursor:default}\n.todo{display:flex;align-items:center;gap:2px;min-height:48px}\n.cbtnbox{width:44px;height:44px;display:grid;place-items:center;flex:none}\n.cbox{width:22px;height:22px;border-radius:6px;border:1.5px solid var(--muted);display:grid;place-items:center;flex:none;transition:background .15s}\n.cbox.on{background:var(--ink);border-color:var(--ink);color:var(--bg)}\n.todo input{flex:1;min-width:0;min-height:44px;border:0;outline:0;background:none;font-size:15px;padding:6px 0}\n.todo input::placeholder{color:var(--muted)}\n.todo.done input{text-decoration:line-through;color:var(--muted)}\n.todo .del{color:var(--red);width:44px;height:44px;display:grid;place-items:center}\n\n/* ---------- list view ---------- */\n.ltable{margin:16px 0 0}\n.lrow{display:grid;grid-template-columns:1fr 100px 86px;align-items:center;min-height:50px;border-bottom:1px solid var(--line);font-size:13.5px;cursor:pointer}\n.lrow.hd{min-height:30px;background:var(--surface-2);font-size:11px;font-weight:600;color:var(--muted2);letter-spacing:.5px;text-transform:uppercase;cursor:default;border:0}\n.lrow>div{padding:6px 8px;line-height:1.3}\n.lrow .nm{display:flex;align-items:center;gap:7px;font-weight:600;font-size:15px;min-width:0}\n.lrow .nm i{width:3px;height:18px;border-radius:2px;flex:none}\n.lrow .nm span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.empty{text-align:center;color:var(--muted2);font-size:14px;margin:34px 0}\n\n/* ---------- connect view ---------- */\n.cbar{display:flex;align-items:center;gap:10px;margin:16px 0 0}\n.cbtn{height:44px;border-radius:10px;border:1.5px solid var(--accent);background:var(--surface);display:flex;align-items:center;gap:6px;padding:0 13px;font-size:14px;font-weight:600;flex:none;transition:background .2s,color .2s}\n.cbtn.on{background:var(--ink);color:var(--bg)}\n.chint{font-size:12.5px;color:var(--muted2);line-height:1.35}\n.cgrid{display:flex;flex-wrap:wrap;gap:12px;margin:14px 0 0}\n.chain{width:100%;display:flex;flex-direction:column;align-items:center}\n.ccard{position:relative;width:calc(50% - 6px);min-height:84px;border-radius:10px;border:1.5px solid var(--ink);padding:10px 10px 12px;cursor:pointer;transition:transform .15s,box-shadow .15s,border-color .15s;display:flex;flex-direction:column}\n.chain .ccard{width:calc(50% - 6px)}\n.ccard:active{transform:scale(.97)}\n.ccard.first{border-width:2.5px;border-color:var(--ink);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 35%,transparent)}\n.ccard.bad{border-color:#e0707e;border-width:2px}\n.ccard .dot{position:absolute;top:11px;right:10px;width:8px;height:8px;border-radius:50%;background:var(--red)}\n.ccard .t{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:600;padding-right:12px}\n.ccard .t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.ccard .d{font-size:11.5px;color:var(--muted2);margin-top:8px;white-space:nowrap}\n.ccard .pb{position:relative;height:5px;border-radius:3px;margin-top:auto;overflow:hidden}\n.ccard .pb i{position:absolute;top:0;bottom:0;border-radius:3px}\n.arrow{height:40px;display:flex;flex-direction:column;align-items:center}\n.arrow .ln{flex:1;border-left:1.5px dashed}\n.arrow .hd{width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:6px solid}\n\n/* ---------- bottom nav ---------- */\n\n/* ---------- layers ---------- */\n\n.layer{position:fixed;top:0;bottom:0;pointer-events:auto;z-index:80}\n.ov{position:fixed;inset:0;opacity:0;transition:opacity .28s ease}\n.layer.open .ov{opacity:1}\n.sheet{color:var(--ink);position:absolute;left:0;right:0;bottom:0;max-height:calc(100% - 28px);border:1px solid var(--line);border-bottom:0;background:var(--surface);border-radius:26px 26px 0 0;transform:translateY(100%);transition:transform .34s cubic-bezier(.22,.8,.24,1);display:flex;flex-direction:column}\n.layer.open .sheet{transform:none}\n.sheet.drag{transition:none}\n.sheet .grab{height:30px;flex:none;display:grid;place-items:center;cursor:grab;touch-action:none}\n.sheet .grab i{width:36px;height:4px;border-radius:2px;background:var(--line)}\n.sbody{overflow-y:auto;padding:0 20px calc(28px + var(--sa-b,0px));scrollbar-width:none;overscroll-behavior:contain}\n.sbody::-webkit-scrollbar{display:none}\n.stitle{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:700;margin:14px 0 18px;letter-spacing:-.2px}\n.seg{position:relative;display:grid;grid-template-columns:repeat(4,1fr);background:var(--surface-2);border-radius:11px;padding:3px;height:50px;margin-bottom:18px}\n.seg .ind{position:absolute;top:3px;bottom:3px;left:3px;width:calc((100% - 6px)/4);background:var(--purple);border:1.5px solid var(--accent);border-radius:9px;transition:transform .28s cubic-bezier(.3,.8,.3,1)}\n.seg button{position:relative;font-size:12px;font-weight:500;color:var(--ink);transition:color .2s}\n.seg button.on{color:var(--ink)}\n.field{display:flex;align-items:center;width:100%;height:46px;background:var(--field);border:1.5px solid var(--field-b);border-radius:10px;padding:0 14px;font-size:17px;font-weight:500;outline:0;text-align:left;transition:border-color .15s}\n.field:focus{border-color:var(--muted)}\n.field::placeholder{color:var(--muted)}\nbutton.field{justify-content:space-between;gap:8px}\nbutton.field svg{color:var(--ink)}\nbutton.field>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}\nbutton.field>svg{flex:none}\n.r2 .field{padding:0 11px;flex-wrap:wrap;align-content:flex-start;overflow:hidden}\n.r2 .field>span{flex:1 0 auto;line-height:43px}\n.r2 .field>svg{height:43px}\n.field .lead{display:flex;align-items:center;gap:10px}\n.title-in{font-size:20px;font-weight:600}\n.title-in::placeholder{font-weight:500}\ntextarea.field{height:102px;padding:12px 16px;font-size:15px;resize:none;display:block;line-height:1.4}\n.r2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}\n.rt{display:flex;gap:9px;align-items:center;margin-bottom:16px}\n.swatch{width:48px;height:48px;border-radius:10px;border:1.5px solid var(--accent);flex:none;transition:transform .12s}\n.swatch:active{transform:scale(.93)}\n.lbl{display:block;font-size:14px;font-weight:700;margin:18px 0 8px}\n.lbl:first-child{margin-top:0}\n.trow{display:flex;align-items:center;justify-content:space-between;margin:15px 0 2px}\n.trow .k{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700}\n.shx{width:44px;height:44px;border-radius:13px;border:2px solid var(--out);background:var(--surface);display:grid;place-items:center;flex:none;padding:0}.shx.txt{width:auto;padding:0 12px;font-size:14px;font-weight:600}.sw{width:64px;height:48px;border:0;background:none;padding:0;display:grid;place-items:center;flex:none}\n.primary{width:100%;height:54px;margin-top:22px;border-radius:12px;border:1.5px solid var(--line);background:var(--surface-2);color:var(--muted);font-size:16px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;transition:background .2s,color .2s,border-color .2s,transform .12s;pointer-events:none}\n.primary.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);pointer-events:auto}\n.primary.on:active{transform:scale(.985)}\n.appear{animation:appear .24s ease}\n@keyframes appear{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}\n\n/* phases */\n.phead{display:flex;align-items:center;gap:7px;font-size:14px;font-weight:700;margin:20px 0 10px}\n.linkrow{width:100%;height:46px;border:1.5px dashed var(--line);border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 12px 0 14px;font-size:16px;color:var(--ink);margin-bottom:10px}\n.linkrow .x{margin-left:auto;width:44px;height:44px;display:grid;place-items:center;border-radius:8px}\n.linkrow.linked{border-style:solid;border-color:var(--accent);background:var(--accent-soft);color:var(--ink);font-weight:600}\n.plist{position:relative}\n.prow{display:flex;align-items:center;gap:10px;height:56px;border:1.5px solid var(--field-b);border-radius:10px;background:var(--field);padding:0 8px 0 12px;margin-bottom:9px;position:relative;transition:transform .2s cubic-bezier(.3,.8,.3,1)}\n.prow.incub{border-style:dashed}\n.prow.dragging{transition:none;z-index:5;box-shadow:0 8px 22px rgba(0,0,0,.16);background:var(--surface)}\n.prow .grip{width:28px;height:40px;display:grid;place-items:center;touch-action:none;cursor:grab;color:var(--ink)}\n.prow input{flex:1;min-width:0;border:0;outline:0;background:none;font-size:16px;font-weight:500}\n.prow input::placeholder{color:var(--muted)}\n.dur{min-width:44px;height:44px;padding:0 8px;border-radius:7px;background:var(--surface-2);font-size:16px;font-weight:500;display:grid;place-items:center;white-space:nowrap}\n.dur input{width:54px;text-align:center;font-size:15px}\n.tag{font-size:11px;font-weight:700;background:var(--accent-soft);color:var(--accent);border-radius:6px;padding:3px 6px;white-space:nowrap}\n.pmore{width:44px;height:44px;display:grid;place-items:center;border-radius:8px}\n.addph{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n.addph button{height:44px;border:1.5px dashed var(--line);border-radius:10px;font-size:15px;color:var(--ink);display:flex;align-items:center;justify-content:center;gap:6px}\n.ends{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;color:var(--ink);margin-top:14px}\n\n/* popovers */\n.pop{position:absolute;background:var(--surface);border-radius:14px;box-shadow:0 10px 34px rgba(0,0,0,.18),0 0 0 1px rgba(0,0,0,.04);opacity:0;transform:scale(.96);transform-origin:top right;transition:opacity .16s ease,transform .16s ease;overflow:hidden}\n.layer.open .pop{opacity:1;transform:none}\n.menu button{display:flex;align-items:center;gap:12px;width:100%;height:48px;padding:0 18px;font-size:15px;font-weight:500;white-space:nowrap}\n.menu button:active{background:var(--surface-2)}\n.menu .danger{color:var(--red)}\n.opts{padding:8px;max-height:330px;overflow-y:auto}\n.opts button{display:block;width:100%;text-align:left;height:44px;padding:0 10px;font-size:14px;font-weight:600;border-radius:8px;border:1.5px solid transparent;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.opts button.on{background:var(--accent-soft);border-color:var(--accent)}\n.pal{padding:12px}\n.pal .g{display:grid;grid-template-columns:repeat(5,44px);gap:8px}\n.pal .c{width:44px;height:44px;border-radius:10px;border:1.5px solid var(--accent);transition:transform .12s}\n.pal .c:active{transform:scale(.9)}\n.pal .c.on{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--ink)}\n.pal hr{border:0;border-top:1.5px solid var(--ink);margin:12px -12px}\n.rainbow{width:44px;height:44px;border-radius:10px;border:1.5px solid var(--accent);background:conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red);display:grid;place-items:center;position:relative;overflow:hidden}\n.rainbow input{position:absolute;inset:0;opacity:0;cursor:pointer}\n\n/* time wheel */\n.wheel{padding:10px 8px 8px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}\n.wcol{position:relative;height:165px}\n.wcol .hl{position:absolute;left:4px;right:4px;top:66px;height:33px;border-radius:6px;background:var(--accent-soft);border:1.5px solid var(--accent)}\n.wsc{position:absolute;inset:0;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;overscroll-behavior:contain;-webkit-mask-image:linear-gradient(transparent,#000 22%,#000 78%,transparent);mask-image:linear-gradient(transparent,#000 22%,#000 78%,transparent)}\n.wsc::-webkit-scrollbar{display:none}\n.wsc div{height:33px;display:grid;place-items:center;font-size:22px;scroll-snap-align:center;cursor:pointer;user-select:none}\n.wsc .pad{height:66px;scroll-snap-align:none}\n.wlab{text-align:center;font-size:12px;font-weight:600;color:var(--ink);padding-top:6px}\n\n/* android date dialog */\n.adlg{position:absolute;left:50%;top:50%;width:308px;background:#424242;color:#fff;border-radius:3px;box-shadow:0 12px 40px rgba(0,0,0,.5);transform:translate(-50%,-50%) scale(.92);opacity:0;transition:transform .2s ease,opacity .2s ease;font-family:Roboto,var(--font);overflow:hidden}\n.layer.open .adlg{transform:translate(-50%,-50%);opacity:1}\n.adlg .hd{background:#4d4d4d;padding:20px 24px 16px}\n.adlg .hd .yy{font-size:15px;color:rgba(255,255,255,.68);cursor:pointer;display:inline-block}\n.adlg .hd .dd{font-size:34px;margin-top:4px;letter-spacing:-.2px;cursor:pointer}\n.adlg .hd .on{color:#fff}\n.adlg .mn{display:flex;align-items:center;justify-content:space-between;height:56px;padding:0 10px;font-size:14px;font-weight:500}\n.adlg .mn button{width:44px;height:44px;display:grid;place-items:center;border-radius:50%;color:#fff}\n.adlg .mn button:active{background:rgba(255,255,255,.1)}\n.adlg .mn button.hid{visibility:hidden}\n.adlg .wd,.adlg .dg{display:grid;grid-template-columns:repeat(7,44px);justify-content:center}\n.adlg .wd span{text-align:center;font-size:12px;color:rgba(255,255,255,.6);height:28px}\n.adlg .dg{grid-auto-rows:44px;min-height:246px;align-content:start}\n.adlg .dg button{display:grid;place-items:center;font-size:13px;color:#fff;position:relative}\n.adlg .dg button::before{content:\"\";position:absolute;width:40px;height:40px;border-radius:50%;left:2px;top:2px;transition:background .15s}\n.adlg .dg button span{position:relative}\n.adlg .dg button.today span{color:#E2A048}\n.adlg .dg button.sel::before{background:#E2A048}\n.adlg .dg button.sel span{color:#212121;font-weight:500}\n.adlg .dg button:disabled{color:rgba(255,255,255,.3);cursor:default}\n.adlg .ft{display:flex;justify-content:flex-end;gap:4px;padding:8px 10px 10px}\n.adlg .ft button{color:#E2A048;font-size:14px;font-weight:500;letter-spacing:.6px;height:44px;padding:0 12px;border-radius:3px}\n.adlg .ft button:active{background:rgba(128,203,196,.12)}\n.adlg .ft .cl{margin-right:auto}\n.adlg .yl{height:328px;overflow-y:auto;scrollbar-width:none}\n.adlg .yl button{display:block;width:100%;height:48px;font-size:16px;color:#fff}\n.adlg .yl button.on{color:#E2A048;font-size:24px;font-weight:500}\n\n/* settings */\n.sh{font-size:17px;font-weight:700;margin:0 0 4px}\n.sdesc{font-size:14px;color:var(--ink);margin:0 0 14px;line-height:1.35}\n.scard{border:1.5px solid var(--field-b);border-radius:12px;background:var(--field);padding:14px 14px;margin-bottom:12px;width:100%;text-align:left;display:block}\n.scard .field{background:var(--surface)}\n.rowc{display:flex;align-items:center;gap:10px;font-size:16px;font-weight:600}\n.rowc .sw{margin-left:auto}\n.rowc .val{margin-left:auto;font-weight:500;color:var(--ink);display:flex;align-items:center;gap:8px}\n.seg3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}\n.seg4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}\n.seg3 button,.seg4 button{height:44px;border-radius:10px;border:1.5px solid var(--accent);background:var(--surface);font-size:14px;font-weight:600;transition:background .18s,color .18s}\n.seg3 button.on,.seg4 button.on{background:var(--ink);color:var(--bg)}\n.sub-l{font-size:14px;font-weight:700;margin:12px 0 8px}\n.sbody .sh2{margin-top:22px}\n\n/* protocol sheet */\n.psrch{display:flex;gap:10px;margin:6px 0 18px}\n.psrch .field{font-size:16px;gap:10px}\n.psrch .field input{border:0;outline:0;background:none;flex:1;min-width:0;font-size:16px}\n.sqx{width:46px;height:46px;border-radius:10px;border:1.5px solid var(--field-b);background:var(--field);display:grid;place-items:center;flex:none}\n.plh{font-size:13px;font-weight:700;color:var(--ink);margin-bottom:8px}\n.pitem{display:flex;align-items:center;gap:12px;width:100%;min-height:54px;padding:8px 14px;border:1.5px solid var(--field-b);border-radius:10px;background:var(--field);margin-bottom:9px;text-align:left}\n.pitem .nm{flex:1;font-size:16px;font-weight:600}\n.pitem .ds{display:block;font-size:12.5px;color:var(--muted);font-weight:500;margin-top:3px}\n\n/* misc */\n.hidden{display:none!important}\n.layer .sheet{max-width:720px;margin:0 auto}\n.ccard .t,.ccard .d{color:var(--ink)}\n.chip{background:var(--surface-2)}\n.blk.incub{color:var(--ink)}\n.strip .l{color:var(--muted)}\n.todo input{color:var(--ink)}\n.sdesc,.chint{color:var(--muted)}\n.cbox.on{background:var(--ink);border-color:var(--ink);color:var(--bg)}\n.btnrow{display:flex;gap:10px;margin-top:14px}\n.btnrow button{flex:1;height:48px;border-radius:12px;border:1.5px solid var(--line);background:var(--surface-2);font-weight:600;font-size:15px}\n.btnrow button.danger{color:var(--red)}\n.evrow{display:flex;gap:8px;align-items:center}\n\n@media (min-width:760px){.cal2{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);column-gap:20px;align-items:start}.cal2>*{grid-column:1}.cal2>.side{grid-column:2;grid-row:1/span 6;position:sticky;top:90px}.cal2 .gview{height:max(457px,calc(calc(var(--vh,1vh)*100) - 330px))}}\n.chip .sub .lnk{display:inline-flex;align-items:center;gap:5px;font-weight:600}\n.chip{animation:chipIn .32s cubic-bezier(.2,1.1,.3,1) backwards}@keyframes chipIn{from{opacity:0;transform:translateY(8px)}}";
function ensureLayers() {
  if (LH && document.body.contains(LH)) return;
  LH = document.createElement('div'); LH.id = 'calLayersHost'; LH.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:80';
  LR = LH.attachShadow({ mode:'open' }); LR.innerHTML = '<style>' + (window.BSSwitch ? BSSwitch.CSS : '') + CSS + '</style>';
  document.body.appendChild(LH);
}
function wire() {
  renderStatic();
  $('#btnGear').innerHTML = ic('gear', 21, 1.7);
  $('#prevWk').innerHTML = ic('chevL', 22, 2.2); $('#nextWk').innerHTML = ic('chevR', 22, 2.2);
  $('#btnGear').addEventListener('click', openSettings);
  $('#vtoggle').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.view === ui.view) return; ui.view = b.dataset.view; const cfg = H.Store.get('calconfig') || { id:'calconfig', kind:'calconfig' }; cfg.view = ui.view; cfg.settings = S.settings; H.Store.put(cfg, true); ui.connecting = false; ui.first = null; H.haptic('tick'); renderMain(); });
  $('#prevWk').addEventListener('click', () => { ui.sel = addD(ui.sel, -7); ui.first = null; renderMain(-1); });
  $('#nextWk').addEventListener('click', () => { ui.sel = addD(ui.sel, 7); ui.first = null; renderMain(1); });
  $('#strip').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { H.haptic('tick'); selectDay(b.dataset.day); } });
  const root = $('.cal2');
  root.addEventListener('click', e => {
    const occ = e.target.closest('[data-occ]');
    if (occ) return itemMenu(occ, occ.dataset.occ, occ.dataset.os ? ymd(new Date(+occ.dataset.os)) : ui.sel);
    const cc = e.target.closest('[data-cid]'); if (cc) return connectTap(cc.dataset.cid);
    if (e.target.closest('#btnConnect')) { ui.connecting = !ui.connecting; ui.first = null; return renderConnect(); }
    if (e.target.closest('#addEvent')) return openEditor(null);
    if (e.target.closest('#addTodo')) {
      const l = H.dayList(ui.sel); l.tasks = l.tasks || [];
      if (l.tasks.length >= 14) { H.toast('That\u2019s a full list. Tick something off first.'); return; }
      l.tasks.push({ id:uid(), t:'', done:false }); H.saveDayList(l); renderTodos();
      const rows = PG.querySelectorAll('#todoCard .todo input'); rows[rows.length - 1].focus(); return;
    }
    const ta = e.target.closest('[data-ta]');
    if (ta && ta.dataset.ta !== 'txt') {
      const id = ta.closest('.todo').dataset.tid, l = H.dayList(ui.sel), t = (l.tasks || []).find(x => x.id === id); if (!t) return;
      if (ta.dataset.ta === 'tog') { t.done = !t.done; H.haptic(t.done ? 'long' : 'tap'); } else l.tasks = l.tasks.filter(x => x.id !== id);
      H.saveDayList(l); renderTodos();
    }
  });
  $('#todoCard').addEventListener('input', e => {
    if (e.target.dataset.ta !== 'txt') return;
    const id = e.target.closest('.todo').dataset.tid, l = H.dayList(ui.sel), t = (l.tasks || []).find(x => x.id === id);
    if (t) { t.t = e.target.value; H.saveDayList(l); }
  });
  $('#todoCard').addEventListener('focusout', e => {
    if (e.target.dataset.ta !== 'txt' || e.target.value.trim()) return;
    const id = e.target.closest('.todo').dataset.tid, l = H.dayList(ui.sel);
    l.tasks = (l.tasks || []).filter(x => x.id !== id); H.saveDayList(l); setTimeout(renderTodos, 0);
  });
  $('#todoCard').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.ta === 'txt') e.target.blur(); });
  // grid: tap an empty slot to create a timed event, swipe to change day
  const gv = $('#gview'); let sx = null, sy = 0, moved = false;
  gv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; moved = false; });
  gv.addEventListener('pointermove', e => { if (sx != null && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) moved = true; });
  gv.addEventListener('pointerup', e => {
    if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) { selectDay(addD(ui.sel, dx < 0 ? 1 : -1)); moved = true; }
  });
  gv.addEventListener('click', e => {
    if (moved || e.target.closest('[data-occ]')) return;
    const r = $('#ginner').getBoundingClientRect(), z = BSFit.zoom(), x = (e.clientX - r.left) / z; if (x < 37) return;
    const m = Math.floor(((e.clientY - r.top) / z - GRID_PAD) / GRID_H) * 60; if (m < 0 || m >= 1440) return;
    openEditor(null, { timed:true, startTime:fromMins(m), endTime:fromMins(Math.min(1439, m + 60)) });
  });
}
function mount(host, helpers, opts = {}) {
  H = helpers; refresh();
  stack.length = 0; hexCache = {};
  if (!host.shadowRoot) host.attachShadow({ mode:'open' });
  PG = host.shadowRoot; PG.innerHTML = '<style>' + (window.BSSwitch ? BSSwitch.CSS : '') + CSS + '</style>' + SKELETON;
  ensureLayers(); LR.querySelectorAll('.layer').forEach(n => n.remove());
  if (opts.today || !ui.sel) ui.sel = todayStr();
  ui.view = S.view || 'day'; ui.connecting = false; ui.first = null; lastMonthKey = ''; gridScrolledFor = null;
  wire(); renderMain();
  clearInterval(tickT);
  tickT = setInterval(() => {
    if (!PG || !PG.host.isConnected) { clearInterval(tickT); return; }
    const nl = PG.getElementById('nowline');
    if (nl) { const n = new Date(); nl.style.top = (yOf(n.getHours() * 60 + n.getMinutes()) - 1) + 'px'; }
    if (ui.view === 'day' && PG.querySelector('#strip .today') == null && PG.querySelector(`#strip [data-day="${todayStr()}"]`)) renderMain();
  }, 30000);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });
/* what Home needs: today's events and the next one, without mounting the calendar */
function eventsOn(ds) {
  refresh();
  return allOcc(dt(ds), dt(addD(ds, 1))).map(o => ({ id:o.it.id, title:o.it.title, type:o.it.type, allDay:o.allDay, s:o.s, e:o.e, color:o.it.color || 'g1' })).sort((a, b) => (a.allDay - b.allDay) || a.s - b.s);
}
function summary() {
  const ds = todayStr(), ev = eventsOn(ds), now = new Date();
  const timed = ev.filter(x => !x.allDay), next = timed.find(x => x.e > now) || null;
  return { n:ev.length, events:ev, next, nextTime: next ? tm(next.s) : '' };
}
/* Reminders for the next days, soonest first: { key, title, body, at }. The app turns them into phone notifications. */
function reminders(days = 30, max = 60) {
  refresh(); const now = Date.now(), from = new Date(now - 864e5), to = new Date(now + (days + 1) * 864e5), out = [];
  allOcc(from, to).forEach(o => {
    const it = o.it, r = it.remind === undefined ? +S.settings.remind : +it.remind; if (!(r >= 0)) return;
    const kind = it.type === 'booking' ? 'booking' : 'event', add = (k, at, title, lead, where) => { if (at > now + 1000 && at < now + days * 864e5) out.push({ key:`cal-${it.id}-${k}`, kind, name:title, lead, where:where || '', at }); };
    const when = r === 0 ? 'now' : r === 1440 ? 'tomorrow' : r === 60 ? 'in 1 hour' : 'in ' + r + ' min', name = it.title || 'Calendar';
    if (it.type === 'experiment') {
      o.ph.forEach((p, i) => { if (p.kind === 'hands' || !i) add('p' + i, +p.s - r * 6e4, `${name}: ${p.name || 'hands-on'}`, when, tm(p.s)); });
      const z = o.ph[o.ph.length - 1]; if (z && z.kind === 'incub') add('end', +z.e, `${name}: ${z.name || 'incubation'} done`, '', tm(z.e));
    } else if (o.allDay) { const d = new Date(o.s); d.setHours(8, 0, 0, 0); add(ymd(o.s), +d - (r === 1440 ? 864e5 : 0), name, r === 1440 ? 'tomorrow' : 'today', 'All day'); }
    else add(ymd(o.s), +o.s - r * 6e4, name, when, `${tm(o.s)}${it.notes ? ' · ' + String(it.notes).slice(0, 60) : ''}`);
  });
  return out.sort((a, b) => a.at - b.at).slice(0, max);
}
/* a protocol sends itself here: open the planner with it linked and its phases filled in */
function plan(id) { const p = (H.protocols() || []).find(x => x.id === id); if (!p) return; openEditor(null, { type:'experiment', color:TYPE_COLOR.experiment, title:p.title || 'Untitled', protocol:p.title || 'Untitled', protocolId:p.id, phases:phasesFromProtocol(p) }); }
window.BenchCal = { init(helpers) { H = helpers; }, mount, eventsOn, summary, addQuick, reminders, plan, version:2, redraw() { if (PG && PG.isConnected) renderMain(); } };

})();
