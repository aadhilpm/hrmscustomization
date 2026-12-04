// MIS Dashboard for Hrmscustomization
// For license information, please see license.txt
//
// Hrmscustomization > MIS DASHBOARD
// Data: hrmscustomization.hrmscustomization.api.mis_dashboard.get_dashboard_data (direct SQL on GL Entry / Account)

window.hrmscustomization = window.hrmscustomization || {};

hrmscustomization.mis_dashboard = hrmscustomization.mis_dashboard || (function () {
'use strict';
/* ---------- constants ---------- */
const API = 'hrmscustomization.hrmscustomization.api.mis_dashboard.get_dashboard_data';
const ROUTE = 'mis-dashboard';
let ROOT = document;
const ENT_ORDER = [];
const ENT_NAME = {'__all':'All entities'};
const ENT_KIND = {'__all':'Combined'};
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS_L = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const PAGES = {overview:'Overview', trends:'Trends', statements:'Statements', flow:'P&L Flow', projects:'Projects', payables:'Payables', receivables:'Receivables', cashbank:'Cash & Bank'};
const TITLES = {overview:['FINANCIAL OVERVIEW','النظرة المالية'], trends:['FINANCIAL TRENDS','الاتجاهات المالية'], statements:['FINANCIAL STATEMENTS','القوائم المالية'], flow:['P&L FLOW','تدفق الأرباح والخسائر'], projects:['PROJECT PROFITABILITY','ربحية المشاريع'], payables:['PAYABLES AGING','أعمار الدائنين'], receivables:['RECEIVABLES AGING','أعمار المدينين'], cashbank:['CASH & BANK','النقد والبنوك']};

const S = {
  raw:null, source:'none', syncedAt:null, status:'idle', error:null,
  page:'overview', entity:null, period:'ytd', custom:null,
  trendsTab:'rev', stmtTab:'pl', flowMode:'summary', bridge:'ebit', bridgeOpen:true, bridgeWide:false,
  mcp:true, downloads:true,
  theme:'light', sideHidden:false, fs:false, cashPlanOpen:false,
  reportTab:{projects:'projects',payables:'supplier',receivables:'customer'}
};
const REPORTS = {
  projects:{data:null,loading:false,error:null,from:'',to:'',key:'',open:{},sort:['profit',false],projectCode:'all'},
  payables:{data:null,loading:false,error:null,asOf:'',key:'',search:'',sort:['outstanding',false]},
  receivables:{data:null,loading:false,error:null,asOf:'',key:'',search:'',sort:['outstanding',false]},
  cashbank:{data:null,loading:false,error:null,asOf:'',key:''}
};
const CASH_PLANNER = {data:null,loading:false,error:null,key:'',prefsKey:'',baseline:0,reserveMonths:3,buffer:10,openingCash:null,openingCashManual:false,collections:null,other:0,included:{}};
const PREF_KEY = 'sts-qa-fin-dashboard-prefs:' + ((window.frappe && frappe.session && frappe.session.user) || 'guest');
function loadPrefs(){ let p = {}; try { p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch {}
  S.theme = p.theme === 'dark' || p.theme === 'light' ? p.theme : (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  S.sideHidden = !!p.sideHidden; }
function savePrefs(){ try { localStorage.setItem(PREF_KEY, JSON.stringify({theme:S.theme, sideHidden:S.sideHidden})); } catch {} }
function applyPrefs(){ if (ROOT === document) return; ROOT.dataset.mode = S.theme; const a = ROOT.querySelector('.app'); if (a) a.classList.toggle('collapsed', S.sideHidden); }

/* ---------- helpers ---------- */
const $ = (sel, el=ROOT) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum = a => a.reduce((x,y)=>x+(+y||0),0);
const pad = n => String(n).padStart(2,'0');
const mk = (y,m) => String(y).slice(2)+'-'+pad(m);
const entName = e => ENT_NAME[e] || (S.raw && S.raw.companies && (S.raw.companies.find(c => c.name === e) || {}).label) || e;
const MINUS = '\u2212';
function fmtC(v, opts={}){ // compact QAR
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v), sg = v < 0 ? MINUS : (opts.plus && v > 0 ? '+' : '');
  let s;
  if (a >= 1e6) s = (a/1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
  else if (a >= 1e3) s = (a/1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
  else s = Math.round(a).toString();
  return sg + s;
}
const fmtQ = (v,o) => v == null || !isFinite(v) ? '—' : 'QAR ' + fmtC(v,o);
function fmtN(v){ // full accounting
  if (v == null || !isFinite(v)) return '—';
  const r = Math.round(v); const s = Math.abs(r).toLocaleString('en-US');
  return r < 0 ? '(' + s + ')' : s;
}
const fmtP = (v, d=1) => v == null || !isFinite(v) ? '—' : (v < 0 ? MINUS : '') + Math.abs(v*100).toFixed(d) + '%';
const fmtPP = v => v == null || !isFinite(v) ? '—' : (v < 0 ? MINUS : '+') + Math.abs(v*100).toFixed(1) + ' pp';
const fmtX = (v,d=2) => v == null || !isFinite(v) ? 'n/m' : (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d) + '×';
const pct = (a,b) => (b == null || !isFinite(b) || b === 0 || a == null) ? null : (a - b) / Math.abs(b);
const ratio = (a,b) => (b == null || !b || a == null) ? null : a / b;
function dateLong(iso){ if(!iso) return '—'; const [y,m,d] = iso.split('-').map(Number); return pad(d)+' '+MONTHS_L[m-1]+' '+y; }
function dateShort(iso){ if(!iso) return '—'; const [y,m,d] = iso.split('-').map(Number); return pad(d)+' '+MONTHS[m-1]+' '+y; }
const ICON = {
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M6 13l6 6 6-6"/></svg>',
  overview:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
  trends:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
  statements:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h6"/></svg>',
  flow:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h5c4 0 4 6 8 6h3"/><path d="M4 18h5c4 0 4-6 8-6"/></svg>',
  sync:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/></svg>',
  dl:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>',
  expand:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>',
  shrink:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/></svg>',
  close:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg>',
  menu:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M15 10l2 2-2 2"/></svg>',
  panelClose:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M17 10l-2 2 2 2"/></svg>',
  sun:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  fsOn:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/></svg>',
  fsOff:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4"/><path d="M15 4v5h5"/><path d="M9 20v-5H4"/><path d="M15 20v-5h5"/></svg>',
  bridge:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 20V10"/><path d="M10 20V6"/><path d="M15 20v-8"/><path d="M20 20V4"/></svg>',
  projects:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 8h8M8 12h5M8 16h3"/></svg>',
  payables:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5M8 17h3"/></svg>',
  receivables:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h5M8 16h3"/><path d="M16 16l2 2 3-4"/></svg>',
  cashbank:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-6 9 6"/><path d="M5 10h14M5 21h14M7 10v8M11 10v8M15 10v8M19 10v8M4 21v-3h16v3"/></svg>'
};
function chip(delta, goodUp=true, fmt=fmtP){
  if (delta == null || !isFinite(delta)) return '<span class="chip na">n/a</span>';
  const fav = goodUp ? delta >= 0 : delta <= 0;
  const arrow = delta >= 0 ? ICON.up : ICON.down;
  const txt = fmt === fmtP ? (delta >= 0 ? '+' : MINUS) + Math.abs(delta*100).toFixed(1) + '%' : fmt(delta);
  return `<span class="chip ${fav?'fav':'adv'}" title="${fav?'Favourable':'Adverse'} versus comparison">${arrow}${txt}</span>`;
}

/* ---------- data model ---------- */
function entities(){
  if (!S.raw) return [];
  const keys = new Set([...Object.keys(S.raw.pl||{}), ...Object.keys(S.raw.bs||{})]);
  const ord = ENT_ORDER.filter(k => keys.has(k));
  [...keys].forEach(k => { if (!ord.includes(k)) ord.push(k); });
  return ord;
}
let NORM = {raw:null, lines:null};
function normLines(){
  if (NORM.raw === S.raw && NORM.lines) return NORM.lines;
  const out = {};
  for (const ent in (S.raw.pl || {})) out[ent] = S.raw.pl[ent].map(([sec, lab, m]) => {
    const mm = {}, dd = {};
    for (const ym in m){ const x = m[ym]; if (typeof x === 'number') mm[ym] = x; else { dd[ym] = x; mm[ym] = sum(Object.values(x)); } }
    return {sec, lab, mm, dd};
  });
  NORM = {raw:S.raw, lines:out}; return out;
}
function plLines(ent){
  if (!S.raw) return [];
  const L = normLines();
  if (ent === '__all') return Object.values(L).flat();
  return L[ent] || [];
}
function aggBy(ent, valOf, days){
  const P = {rev:{}, oi:{}, cogs:{}, opex:{}, disc:0, da:0, int:0};
  for (const line of plLines(ent)){
    const v = valOf(line); if (!v) continue; const {sec, lab} = line;
    if (sec in P && typeof P[sec] === 'object') P[sec][lab] = (P[sec][lab]||0) + v;
    else if (sec in P) P[sec] += v;
  }
  const t = o => sum(Object.values(o));
  P.gross = t(P.rev); P.net = P.gross - P.disc; P.cogsT = t(P.cogs); P.gp = P.net - P.cogsT;
  P.opexT = t(P.opex); P.ebitda = P.gp - P.opexT; P.ebit = P.ebitda - P.da; P.oiT = t(P.oi);
  P.ni = P.ebit - P.int + P.oiT;
  P.gm = ratio(P.gp, P.net); P.em = ratio(P.ebitda, P.net); P.om = ratio(P.ebit, P.net); P.nm = ratio(P.ni, P.net);
  P.days = days;
  return P;
}
function agg(ent, months){
  if (!months || !months.length) return null;
  const set = new Set(months);
  return aggBy(ent, L => { let v = 0; for (const m in L.mm) if (set.has(m)) v += L.mm[m]; return v; }, months.length * 30.42);
}
/* exact date range, day precision where the ledger has day detail */
function aggRange(ent, from, to){
  if (!from || !to || from > to) return null;
  const segs = monthSegs(from, to);
  return aggBy(ent, L => { let v = 0; for (const s of segs){
      if (s.full || !L.dd[s.ym]) { v += L.mm[s.ym] || 0; continue; }
      const days = L.dd[s.ym]; for (const d in days){ const n = +d; if (n >= s.d1 && n <= s.d2) v += days[d]; } }
    return v; }, daysIncl(from, to));
}
function series(ent, months, fn){ return months.map(m => { const p = agg(ent,[m]); return p ? fn(p) : null; }); }
function monthsWithData(ent){
  const s = new Set(); for (const [, , mm] of plLines(ent)) for (const m in mm) s.add(m); return s;
}
function bsOf(ent){
  if (!S.raw) return null;
  const list = ent === '__all' ? Object.values(S.raw.bs) : [S.raw.bs[ent] || {}];
  const B = {};
  for (const b of list) for (const k in b){ B[k] = B[k] || [0,0]; B[k][0] += b[k][0]; B[k][1] += b[k][1]; }
  const g = k => (B[k] || [0,0]);
  const at = i => {
    const v = k => g(k)[i];
    const r = {cash:v('cash'), ar:v('ar'), rp_rec:v('rp_rec'), inv:v('inv'), oca:v('oca'), ppe:v('ppe'), accdep:v('accdep'), onca:v('onca'),
      ap:-v('ap'), rp_pay:-v('rp_pay'), cc:-v('cc'), ocl:-v('ocl'), loans:-v('loans'), eosb:-v('eosb'),
      cap:-v('cap'), pca:-v('pca'), re:-v('re'), pl:-v('pl')};
    r.ca = r.cash + r.ar + r.rp_rec + r.inv + r.oca; r.nppe = r.ppe + r.accdep; r.nca = r.nppe + r.onca; r.ta = r.ca + r.nca;
    r.cl = r.ap + r.rp_pay + r.cc + r.ocl; r.ncl = r.loans + r.eosb; r.tl = r.cl + r.ncl;
    r.eq = r.cap + r.pca + r.re + r.pl; r.diff = r.ta - r.tl - r.eq;
    return r;
  };
  return [at(0), at(1)];
}

/* ---------- dates ---------- */
const iso = (y,m,d) => `${y}-${pad(m)}-${pad(d)}`;
const parts = s => s.split('-').map(Number);
const dim = (y,m) => new Date(y, m, 0).getDate();
const eom = s => { const [y,m] = parts(s); return iso(y,m,dim(y,m)); };
function daysIncl(a, b){ const [y1,m1,d1] = parts(a), [y2,m2,d2] = parts(b); return Math.round((Date.UTC(y2,m2-1,d2) - Date.UTC(y1,m1-1,d1)) / 864e5) + 1; }
function shiftY(s, n){ const [y,m,d] = parts(s); return iso(y+n, m, Math.min(d, dim(y+n,m))); }
function monthSegs(from, to){
  const out = []; let [y,m] = parts(from); const [ty,tm] = parts(to);
  while (y < ty || (y === ty && m <= tm)){
    const ms = iso(y,m,1), me = iso(y,m,dim(y,m));
    const a = from > ms ? from : ms, b = to < me ? to : me;
    out.push({ym:mk(y,m), y, m, d1:parts(a)[2], d2:parts(b)[2], full: a === ms && b === me});
    m++; if (m > 12){ m = 1; y++; }
  }
  return out;
}
function fmtRange(a, b){
  if (!a || !b) return '—';
  const [y1,m1,d1] = parts(a), [y2,m2,d2] = parts(b);
  if (a === b) return `${pad(d1)} ${MONTHS[m1-1]} ${y1}`;
  if (y1 === y2) return `${pad(d1)} ${MONTHS[m1-1]} – ${pad(d2)} ${MONTHS[m2-1]} ${y2}`;
  return `${pad(d1)} ${MONTHS[m1-1]} ${y1} – ${pad(d2)} ${MONTHS[m2-1]} ${y2}`;
}
function rangeTag(a, b){ const [y1,m1,d1] = parts(a), [y2,m2,d2] = parts(b);
  if (y1 === y2 && m1 === 1 && d1 === 1 && m2 === 12 && d2 === 31) return String(y1);
  if (y1 === y2 && m1 === m2 && d1 === 1 && d2 === dim(y2,m2)) return `${MONTHS[m1-1]} ${y1}`;
  return fmtRange(a, b); }

/* ---------- periods: quick filters + manual range ---------- */
const QUICK = [['mtd','This month'],['lm','Last month'],['qtd','This quarter'],['lq','Last quarter'],['ytd','Year to date'],['ly','Last year']];
function dataStart(){ return `${S.raw.py}-01-01`; }
function quickRange(id){
  const A = S.raw.asof; const [y,m] = parts(A); const q = Math.floor((m-1)/3);
  switch (id){
    case 'mtd': return [iso(y,m,1), A];
    case 'lm': { const pm = m === 1 ? 12 : m-1, py = m === 1 ? y-1 : y; return [iso(py,pm,1), iso(py,pm,dim(py,pm))]; }
    case 'qtd': return [iso(y,q*3+1,1), A];
    case 'lq': { const pq = q === 0 ? 3 : q-1, py = q === 0 ? y-1 : y; return [iso(py,pq*3+1,1), iso(py,pq*3+3,dim(py,pq*3+3))]; }
    case 'ly': return [`${S.raw.py}-01-01`, `${S.raw.py}-12-31`];
    default: return [iso(y,1,1), A];
  }
}
function period(){
  const R = S.raw; let id = S.period; let from, to;
  if (id === 'custom' && S.custom){ [from, to] = [S.custom.from, S.custom.to]; }
  else { if (!QUICK.some(q => q[0] === id)) id = 'ytd'; [from, to] = quickRange(id); }
  const lo = dataStart(), hi = R.asof;
  if (from < lo) from = lo; if (to > hi) to = hi; if (from > hi) from = hi; if (to < lo) to = lo;
  if (from > to) [from, to] = [to, from];
  const pfrom = shiftY(from, -1), pto = shiftY(to, -1);
  const hasCmp = pfrom >= lo;
  const name = id === 'custom' ? 'Custom range' : QUICK.find(q => q[0] === id)[1];
  const year = parts(to)[0];
  return {id, name, from, to, pfrom: hasCmp ? pfrom : null, pto: hasCmp ? pto : null,
    label: fmtRange(from, to), cmp: hasCmp ? fmtRange(pfrom, pto) : null, span: fmtRange(from, to),
    tag: rangeTag(from, to), ptag: hasCmp ? rangeTag(pfrom, pto) : null,
    days: daysIncl(from, to), year, cmpYear: year - 1 >= R.py};
}
const curA = e => { const p = period(); return aggRange(e, p.from, p.to); };
const prevA = e => { const p = period(); return p.pfrom ? aggRange(e, p.pfrom, p.pto) : null; };
/* monthly / quarterly series for the year of the period, cut at the period end; prior year cut at the same day */
function monthSeries(e, fn){
  const p = period(); const Y = p.year; const cy = [], py = [], partial = [];
  for (let m = 1; m <= 12; m++){
    const ms = iso(Y,m,1); if (ms > p.to){ cy.push(null); py.push(p.cmpYear ? fn(aggRange(e, shiftY(ms,-1), shiftY(iso(Y,m,dim(Y,m)),-1))) : null); partial.push(false); continue; }
    const me = iso(Y,m,dim(Y,m)) > p.to ? p.to : iso(Y,m,dim(Y,m));
    cy.push(fn(aggRange(e, ms, me))); py.push(p.cmpYear ? fn(aggRange(e, shiftY(ms,-1), shiftY(me,-1))) : null); partial.push(me !== iso(Y,m,dim(Y,m)));
  }
  return {cy, py, partial, year:Y};
}
function quarterSeries(e, fn){
  const p = period(); const Y = p.year; const cy = [], py = [], partial = [];
  for (let q = 1; q <= 4; q++){
    const qs = iso(Y,q*3-2,1), qe = iso(Y,q*3,dim(Y,q*3));
    if (qs > p.to){ cy.push(null); py.push(null); partial.push(false); continue; }
    const e2 = qe > p.to ? p.to : qe;
    cy.push(fn(aggRange(e, qs, e2))); py.push(p.cmpYear ? fn(aggRange(e, shiftY(qs,-1), shiftY(e2,-1))) : null); partial.push(e2 !== qe);
  }
  return {cy, py, partial, year:Y};
}

/* ---------- charts (SVG) ---------- */
const TIP = () => $('#tip');
function showTip(ev, html){ const t = TIP(); t.innerHTML = html; t.classList.add('on');
  const x = ev.clientX, y = ev.clientY, w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = Math.min(window.innerWidth - w - 8, x + 14) + 'px';
  t.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, y - h - 12)) + 'px'; }
function hideTip(){ TIP().classList.remove('on'); }
function niceMax(v){ if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
function ticks(min, max, n=4){
  if (min >= 0){ const M = niceMax(max); const st = M/n; return {min:0, max:M, t:[...Array(n+1)].map((_,i)=>i*st)}; }
  const span = niceMax((max - min)); const st = niceMax(span / n); const lo = Math.floor(min/st)*st, hi = Math.ceil(Math.max(max,0)/st)*st;
  const t=[]; for (let v=lo; v<=hi+1e-9; v+=st) t.push(Math.abs(v)<1e-9?0:v); return {min:lo, max:hi, t};
}
/* registry of hover handlers so innerHTML-rendered charts stay interactive */
const HOVER = {};
let hoverSeq = 0;
function bindHovers(root=ROOT){
  root.querySelectorAll('[data-hover]').forEach(el => {
    const h = HOVER[el.dataset.hover]; if (!h) return;
    el.addEventListener('mousemove', e => h(e, el)); el.addEventListener('mouseleave', () => { hideTip(); if (h.leave) h.leave(el); });
  });
}

/* responsive chart slots: drawn after layout at the real container width */
let CHARTS = {}; let chartSeq = 0;
function slot(fn, minW=280){ const id = 'c' + (++chartSeq); CHARTS[id] = {fn, minW}; return `<div class="chart-slot" data-chart="${id}"></div>`; }
function drawCharts(root){ root.querySelectorAll('[data-chart]').forEach(el => { const c = CHARTS[el.dataset.chart]; if (!c) return;
  const w = Math.round(el.clientWidth) || 760; if (el.dataset.w == w) return; el.dataset.w = w; el.innerHTML = c.fn(Math.max(c.minW, w)); bindHovers(el); }); }

/* line chart: monthly CY vs PY */
function lineChart(opts){
  if (!opts.W) return slot(W => lineChart({...opts, W}));
  const {labels, series, height=300, pctAxis=false, zero=true, tipRows, W} = opts; const tipTitle = opts.tipTitle || (i => labels[i]);
  const H = height, L = 56, Rr = 14, T = 16, B = 30;
  const vals = series.flatMap(s => s.values.filter(v => v != null && isFinite(v)));
  if (!vals.length) return '<p class="sub">No postings for this view.</p>';
  let mn = Math.min(...vals), mx = Math.max(...vals); if (zero) mn = Math.min(0, mn); if (mx === mn) mx = mn + 1;
  const tk = ticks(mn, mx);
  const x = i => L + (labels.length === 1 ? (W-L-Rr)/2 : i * (W - L - Rr) / (labels.length - 1));
  const y = v => T + (H - T - B) * (1 - (v - tk.min) / (tk.max - tk.min));
  let g = '';
  tk.t.forEach(v => { g += `<line x1="${L}" x2="${W-Rr}" y1="${y(v)}" y2="${y(v)}" style="stroke:${v===0?'var(--navy-60)':'var(--grid)'}" stroke-width="${v===0?1.2:1}" ${v===0?'':'stroke-dasharray="3 4"'}/>`;
    g += `<text x="${L-10}" y="${y(v)+4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${pctAxis ? fmtP(v,0) : fmtC(v)}</text>`; });
  labels.forEach((l,i) => { g += `<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="11" style="fill:var(--muted)">${esc(l)}</text>`; });
  series.forEach(s => {
    let d = '', started = false, pts = [];
    s.values.forEach((v,i) => { if (v == null || !isFinite(v)) { started = false; return; } d += (started ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' '; started = true; pts.push([x(i), y(v)]); });
    if (s.area && pts.length > 1){ g += `<path d="M${pts[0][0]} ${y(Math.max(tk.min,0))} ${pts.map(p=>'L'+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ')} L${pts[pts.length-1][0]} ${y(Math.max(tk.min,0))}Z" style="fill:var(--area)"/>`; }
    g += `<path d="${d}" fill="none" style="stroke:${s.color}" stroke-width="${s.width||2.4}" ${s.dash?'stroke-dasharray="5 5"':''} stroke-linejoin="round" stroke-linecap="round"/>`;
    if (s.dots) pts.forEach(p => g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.2" style="fill:var(--card);stroke:${s.color}" stroke-width="2"/>`);
  });
  const id = 'h' + (++hoverSeq);
  HOVER[id] = (e, el) => {
    const r = el.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * W;
    let i = Math.round((px - L) / ((W - L - Rr) / Math.max(1, labels.length - 1))); i = Math.max(0, Math.min(labels.length-1, i));
    const cur = el.querySelector('.cursor'); cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.style.opacity = 1;
    const rows = tipRows ? tipRows(i) : series.map(s => `<div class="r"><span>${esc(s.name)}</span><b>${s.values[i]==null?'—':(pctAxis?fmtP(s.values[i]):fmtQ(s.values[i]))}</b></div>`).join('');
    showTip(e, `<h4>${esc(tipTitle(i))}</h4>${rows}`);
  };
  HOVER[id].leave = el => { const c = el.querySelector('.cursor'); if (c) c.style.opacity = 0; };
  return `<div class="chart" data-hover="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(s=>s.name).join(' versus '))} by month">${g}<line class="cursor" x1="0" x2="0" y1="${T}" y2="${H-B}" style="stroke:var(--navy-60);opacity:0" stroke-dasharray="2 3"/></svg></div>`;
}

/* grouped/stacked bars: categories x stacks, optional PY outline */
function stackChart(opts){
  if (!opts.W) return slot(W => stackChart({...opts, W}));
  const {labels, stacks, py=null, height=280, W} = opts;
  const H = height, L = 56, Rr = 10, T = 14, B = 30;
  const tot = labels.map((_,i) => sum(stacks.map(s => Math.max(0, s.values[i]||0))));
  const neg = labels.map((_,i) => sum(stacks.map(s => Math.min(0, s.values[i]||0))));
  const mx = Math.max(...tot, ...(py||[0])), mn = Math.min(0, ...neg);
  const tk = ticks(mn, mx || 1);
  const y = v => T + (H - T - B) * (1 - (v - tk.min) / (tk.max - tk.min));
  const bw = (W - L - Rr) / labels.length; let g = '';
  tk.t.forEach(v => { g += `<line x1="${L}" x2="${W-Rr}" y1="${y(v)}" y2="${y(v)}" style="stroke:${v===0?'var(--navy-60)':'var(--grid)'}" ${v===0?'':'stroke-dasharray="3 4"'}/><text x="${L-10}" y="${y(v)+4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${fmtC(v)}</text>`; });
  labels.forEach((l,i) => {
    const cx = L + bw*i + bw/2, w = Math.min(64, bw*0.42);
    const xo = py ? cx - w*0.05 : cx - w/2;
    if (py && py[i] != null){ g += `<rect x="${cx - w - w*0.1}" y="${y(Math.max(py[i],0))}" width="${w*0.9}" height="${Math.abs(y(py[i]) - y(0))}" rx="2" style="fill:none;stroke:var(--py)" stroke-width="1.5"><title>${esc(l)} prior year: ${fmtQ(py[i])}</title></rect>`; }
    let up = 0, dn = 0;
    stacks.forEach(s => { const v = s.values[i]||0; if (!v) return;
      const a = v > 0 ? up : dn, b = a + v; if (v > 0) up = b; else dn = b;
      g += `<rect x="${xo}" y="${y(Math.max(a,b))}" width="${w}" height="${Math.max(1,Math.abs(y(a)-y(b)))}" style="fill:${s.color}"><title>${esc(l)} · ${esc(s.name)}: ${fmtQ(v)}</title></rect>`; });
    if (tot[i] || neg[i]) g += `<text x="${xo + w/2}" y="${y(up) - 6}" text-anchor="middle" font-size="11" font-weight="600" style="fill:var(--ink-strong)">${fmtC(up+dn)}</text>`;
    g += `<text x="${cx}" y="${H-8}" text-anchor="middle" font-size="11.5" style="fill:var(--muted)">${esc(l)}</text>`;
  });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Stacked bars by period">${g}</svg></div>`;
}

/* donut */
function donut(items, total, centerLabel){
  const R = 80, r = 54, C = 100; let a0 = -Math.PI/2, g = '';
  const pos = items.filter(i => i.value > 0); const T = sum(pos.map(i=>i.value)) || 1;
  if (pos.length === 1){ g = `<circle cx="${C}" cy="${C}" r="${(R+r)/2}" fill="none" style="stroke:${pos[0].color}" stroke-width="${R-r}"/>`; }
  else pos.forEach(it => { const a1 = a0 + it.value / T * Math.PI * 2; const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad, ang) => [C + rad*Math.cos(ang), C + rad*Math.sin(ang)];
    const [x0,y0] = p(R,a0), [x1,y1] = p(R,a1), [x2,y2] = p(r,a1), [x3,y3] = p(r,a0);
    g += `<path d="M${x0} ${y0}A${R} ${R} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 ${large} 0 ${x3} ${y3}Z" style="fill:${it.color};stroke:var(--card)" stroke-width="2"><title>${esc(it.name)}: ${fmtQ(it.value)}</title></path>`; a0 = a1; });
  return `<svg viewBox="0 0 200 200" style="max-width:240px;margin:0 auto;display:block" role="img" aria-label="Revenue mix">${g}<text x="100" y="94" text-anchor="middle" font-size="12" style="fill:var(--muted)">${esc(centerLabel)}</text><text x="100" y="116" text-anchor="middle" font-size="20" font-weight="700" style="fill:var(--ink-strong)">${fmtQ(total)}</text></svg>`;
}

/* sparkline */
function spark(cy, py, color='var(--cy)'){
  const W = 300, H = 56, vals = [...cy, ...(py||[])].filter(v => v != null && isFinite(v));
  if (!vals.length) return '';
  let mn = Math.min(...vals, 0), mx = Math.max(...vals); if (mx === mn) mx = mn + 1;
  const x = i => 2 + i * (W-4) / 11, y = v => 4 + (H-8) * (1 - (v - mn)/(mx - mn));
  const path = arr => { let d='', s=false; arr.forEach((v,i)=>{ if(v==null||!isFinite(v)){s=false;return;} d+=(s?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)+' '; s=true; }); return d; };
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:56px;display:block" aria-hidden="true">${mn<0?`<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--navy-40)" stroke-dasharray="2 3"/>`:''}${py?`<path d="${path(py)}" fill="none" style="stroke:var(--py)" stroke-width="1.6" stroke-dasharray="4 4"/>`:''}<path d="${path(cy)}" fill="none" style="stroke:${color}" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
}

/* waterfall */
function waterfall(steps, height=360, W=0){
  if (!W) return slot(w => waterfall(steps, height, w), 420);
  // steps: {label, value, kind:'total'|'delta', good?}
  const H = height, L = 60, Rr = 10, T = 34, B = 38;
  let run = 0; const bars = steps.map(s => { if (s.kind === 'total'){ run = s.value; return {...s, a:0, b:s.value}; } const a = run; run += s.value; return {...s, a, b:run}; });
  const all = bars.flatMap(b => [b.a, b.b]); const tk = ticks(Math.min(0,...all), Math.max(0,...all) || 1);
  const y = v => T + (H - T - B) * (1 - (v - tk.min) / (tk.max - tk.min));
  const bw = (W - L - Rr) / bars.length, w = Math.min(110, bw * 0.62); let g = '';
  tk.t.forEach(v => { g += `<line x1="${L}" x2="${W-Rr}" y1="${y(v)}" y2="${y(v)}" style="stroke:${v===0?'var(--navy-60)':'var(--grid)'}" ${v===0?'':'stroke-dasharray="3 4"'}/><text x="${L-10}" y="${y(v)+4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${fmtC(v)}</text>`; });
  bars.forEach((b,i) => {
    const cx = L + bw*i + bw/2, top = y(Math.max(b.a,b.b)), h = Math.max(2, Math.abs(y(b.a)-y(b.b)));
    let col; if (b.kind === 'total') col = i === 0 ? 'var(--navy-40)' : (b.value < 0 ? 'var(--burg)' : 'var(--navy)');
    else col = (b.value >= 0) ? 'var(--navy-60)' : 'var(--burg-60)';
    if (b.kind === 'total' && i !== 0) col = b.value < 0 ? 'var(--burg)' : 'var(--cy)';
    g += `<rect x="${cx-w/2}" y="${top}" width="${w}" height="${h}" rx="3" style="fill:${col}"><title>${esc(b.label)}: ${fmtQ(b.kind==='total'?b.value:b.value,{plus:b.kind!=='total'})}</title></rect>`;
    if (i < bars.length - 1){ const nx = L + bw*(i+1) + bw/2 - w/2; g += `<line x1="${cx+w/2}" x2="${nx}" y1="${y(b.b)}" y2="${y(b.b)}" style="stroke:var(--navy-40)" stroke-dasharray="3 3"/>`; }
    const lblY = (b.kind==='total' ? (b.value>=0 ? top-8 : top+h+15) : (b.b >= b.a ? top-8 : top+h+15));
    const txt = b.kind === 'total' ? fmtQ(b.value) : fmtC(b.value, {plus:true});
    const tc = b.kind==='total' ? 'var(--ink-strong)' : (b.value>=0 ? 'var(--navy-80)' : 'var(--burg)');
    g += `<text x="${cx}" y="${lblY}" text-anchor="middle" font-size="12" font-weight="600" style="fill:${tc}">${txt}</text>`;
    const words = b.label.split(' '); const l1 = words.slice(0, Math.ceil(words.length/2)).join(' '), l2 = words.slice(Math.ceil(words.length/2)).join(' ');
    g += `<text x="${cx}" y="${H-20}" text-anchor="middle" font-size="11.5" font-weight="${b.kind==='total'?600:400}" style="fill:var(--ink)">${esc(words.length>2?l1:b.label)}</text>`;
    if (words.length > 2) g += `<text x="${cx}" y="${H-6}" text-anchor="middle" font-size="11.5" font-weight="${b.kind==='total'?600:400}" style="fill:var(--ink)">${esc(l2)}</text>`;
  });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bridge chart">${g}</svg></div>`;
}

/* sankey */
function sankey(nodes, links, {height=520, width=0}={}){
  if (!width) return slot(w => sankey(nodes.map(n => ({...n})), links.map(l => ({...l})), {height, width:Math.max(w, 720)}), 720);
  const W = width, H = height, NW = 14, PAD = 22, T = 10;
  const byId = {}; nodes.forEach(n => { n.in = 0; n.out = 0; byId[n.id] = n; });
  links = links.filter(l => l.v > 0 && byId[l.s] && byId[l.t]);
  links.forEach(l => { byId[l.s].out += l.v; byId[l.t].in += l.v; });
  nodes = nodes.filter(n => n.in > 0 || n.out > 0);
  nodes.forEach(n => n.size = Math.max(n.in, n.out));
  const cols = Math.max(...nodes.map(n => n.col)) + 1;
  const colNodes = [...Array(cols)].map((_,c) => nodes.filter(n => n.col === c));
  const avail = H - T*2;
  const scale = Math.min(...colNodes.map(cn => cn.length ? (avail - PAD*(cn.length-1)) / sum(cn.map(n=>n.size)) : Infinity));
  const colX = c => c * (W - NW - 190) / Math.max(1, cols - 1);
  colNodes.forEach((cn,c) => { let yy = T; cn.forEach(n => { n.x = colX(c); n.y = yy; n.h = Math.max(2, n.size * scale); yy += n.h + PAD; n.oy = 0; n.iy = 0; }); });
  let g = '';
  links.forEach(l => { const s = byId[l.s], t = byId[l.t], h = l.v * scale;
    const x0 = s.x + NW, x1 = t.x, y0 = s.y + s.oy, y1 = t.y + t.iy; s.oy += h; t.iy += h; const xm = (x0 + x1) / 2;
    g += `<path d="M${x0} ${y0}C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}L${x1} ${y1+h}C${xm} ${y1+h} ${xm} ${y0+h} ${x0} ${y0+h}Z" style="fill:${l.color||'var(--flow-profit)'}"><title>${esc(s.label)} → ${esc(t.label)}: ${fmtQ(l.v)}</title></path>`; });
  nodes.forEach(n => {
    g += `<rect x="${n.x}" y="${n.y}" width="${NW}" height="${n.h}" rx="3" style="fill:${n.color}"><title>${esc(n.label)}: ${fmtQ(n.value ?? n.size)}</title></rect>`;
    const last = n.col === cols - 1 && cols > 1; const lx = n.x + NW + 10; const cy = n.y + n.h/2;
    const val = n.value ?? n.size; const tight = n.h < 30;
    if (tight){
      g += `<text x="${lx}" y="${cy+4}" font-size="11.5" style="fill:var(--ink)"><tspan font-weight="600">${esc(n.label)}</tspan><tspan dx="6" font-weight="700" style="fill:${n.vcolor||'var(--ink-strong)'}">${fmtQ(val)}</tspan>${n.pct!=null?`<tspan dx="6" style="fill:var(--muted)">${fmtP(n.pct)}</tspan>`:''}</text>`;
    } else {
      g += `<text x="${lx}" y="${cy-8}" font-size="12" font-weight="600" style="fill:var(--ink)">${esc(n.label)}</text>`;
      g += `<text x="${lx}" y="${cy+9}" font-size="14" font-weight="700" style="fill:${n.vcolor||'var(--ink-strong)'}">${fmtQ(val)}${n.pct!=null?`<tspan dx="8" font-size="11.5" font-weight="400" style="fill:var(--muted)">${fmtP(n.pct)} of revenue</tspan>`:''}</text>`;
    }
  });
  return `<div class="scroll-x"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="min-width:720px;width:100%;height:auto;display:block" role="img" aria-label="Profit and loss flow from revenue to net income">${g}</svg></div>`;
}

/* ---------- shell ---------- */
const COLORS = ['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)','var(--s6)','var(--s7)','var(--s8)'];
function topN(obj, n, otherLabel){
  const arr = Object.entries(obj).filter(([,v]) => Math.abs(v) >= 0.5).sort((a,b) => b[1]-a[1]);
  if (arr.length <= n) return arr;
  const head = arr.slice(0, n-1); const rest = sum(arr.slice(n-1).map(x=>x[1]));
  return [...head, [otherLabel, rest]];
}
function renderSide(){
  const ents = entities();
  const cur = S.entity;
  $('#nav').innerHTML = '<h2>Finance</h2>' + Object.entries(PAGES).map(([k,v]) => `<a href="/app/${ROUTE}/${k}" data-route="${k}" ${S.page===k?'aria-current="page"':''}>${ICON[k]}<span>${esc(v)}</span></a>`).join('');
  const list = ents.length ? [...ents, ...(ents.length > 1 ? ['__all'] : [])] : [];
  $('#ents').innerHTML = list.length ? list.map(e => `<button type="button" class="ent" data-ent="${esc(e)}" aria-pressed="${e===cur}"><span>${esc(entName(e))}</span><small>${esc(ENT_KIND[e]||'')}</small></button>`).join('') : '<p style="padding:0 12px;margin:0;color:var(--side-muted);font-size:12px">Entities appear after the first sync.</p>';
  const st = S.status;
  const dot = st === 'syncing' ? 'busy' : (S.source === 'live' ? 'live' : (S.error ? 'err' : ''));
  const label = st === 'syncing' ? 'Syncing from ERPNext' : S.source === 'live' ? 'Live from ERPNext' : S.source === 'cache' ? 'Showing last sync' : 'Not synced';
  const when = S.syncedAt ? new Date(S.syncedAt) : null;
  const whenTxt = when ? `${pad(when.getDate())} ${MONTHS[when.getMonth()]} ${when.getFullYear()}, ${pad(when.getHours())}:${pad(when.getMinutes())}` : '';
  $('#sync').innerHTML = `<div class="row"><span class="dot ${dot}"></span><span>${label}</span></div>${whenTxt?`<div class="meta">Synced ${whenTxt}${S.raw?`<br>Ledger as at ${dateShort(S.raw.asof)}`:''}</div>`:''}<button type="button" class="btn side-btn" id="syncBtn" ${st==='syncing'||!S.mcp?'disabled':''}>${ICON.sync}${st==='syncing'?'Syncing':'Sync now'}</button>`;
}
function controlsHTML(){
  const ents = entities(); const list = [...ents, ...(ents.length>1?['__all']:[])];
  return `<div class="field mobile-only"><label for="entSel">Entity</label><div class="select"><select id="entSel">${list.map(e=>`<option value="${esc(e)}" ${e===S.entity?'selected':''}>${esc(entName(e))}</option>`).join('')}</select></div></div>`;
}
function periodBar(){
  const p = period(), R = S.raw;
  const chips = QUICK.map(([id,lab]) => `<button type="button" class="qf" data-q="${id}" aria-pressed="${p.id===id}">${lab}</button>`).join('') + `<button type="button" class="qf" data-q="custom" aria-pressed="${p.id==='custom'}">Custom</button>`;
  return `<section class="period-bar" aria-label="Reporting period">
    <div class="pb-quick" role="group" aria-label="Quick periods">${chips}</div>
    <div class="pb-range">
      <div class="field"><label for="dFrom">From</label><input type="date" id="dFrom" class="date" value="${p.from}" min="${dataStart()}" max="${R.asof}"></div>
      <span class="pb-arrow" aria-hidden="true">→</span>
      <div class="field"><label for="dTo">To</label><input type="date" id="dTo" class="date" value="${p.to}" min="${dataStart()}" max="${R.asof}"></div>
      <div class="pb-cmp"><span>Compared with</span><strong>${p.cmp ? esc(p.cmp) : 'No comparison'}</strong></div>
    </div>
  </section>`;
}
function header(extra=''){
  const p = period(); const [en, ar] = TITLES[S.page];
  const cmp = p.cmp ? `compared with ${p.cmp}` : `no comparison (the ledger extract starts ${dateShort(dataStart())})`;
  return `<div class="top"><div class="title"><h1>${esc(en)}<span class="ar" lang="ar" dir="rtl">${ar}</span></h1><p>${esc(entName(S.entity))} | ${esc(p.name)}: ${esc(p.label)}, ${esc(cmp)} (${p.days} days)</p></div><div class="controls">${extra}${controlsHTML()}</div></div>` + periodBar();
}
function dataChecks(cur, ent){
  const out = []; const R = S.raw; const p = period();
  const lp = R.last_post || {};
  const ents = ent === '__all' ? entities() : [ent];
  ents.forEach(e => { if (lp[e] && lp[e] > R.asof) out.push(`${esc(entName(e))} has ledger postings dated ${dateLong(lp[e])}, after today (${dateLong(R.asof)}). Check the posting date on those entries.`); });
  if (p.to === R.asof) out.push(`The period runs to today (${dateLong(R.asof)}); postings for today may still be in progress.`);
  if (cur && cur.net === 0) out.push(`No revenue is posted for ${esc(entName(ent))} in ${esc(p.label)}.`);
  if (cur){ monthSegs(p.from, p.to).forEach(s => { const a = aggRange(ent, iso(s.y,s.m,s.d1), iso(s.y,s.m,s.d2)); if (a && a.cogsT < 0) { out.push(`Cost of revenue is negative in ${MONTHS_L[s.m-1]} ${s.y} (${fmtQ(a.cogsT)}), usually a stock adjustment reversal. Review before relying on that month's margin.`); } }); }
  if (cur && cur.gm != null && cur.gm > 1) out.push('Gross margin is above 100%. Check cost of revenue postings.');
  if (ent === '__all') out.push('All companies are added together without eliminating intercompany transactions. Treat combined totals as indicative, not consolidated.');
  const b = bsOf(ent); if (b && Math.abs(b[1].diff) > 10) out.push(`Balance sheet does not balance by ${fmtQ(b[1].diff)}.`);
  if (!out.length) return '';
  return `<details class="checks"><summary><span class="count">${out.length}</span>Data checks for this view</summary><ul>${out.map(x=>`<li>${x}</li>`).join('')}</ul></details>`;
}
function foot(){
  const R = S.raw;
  return `<div class="foot"><span>Source: ERPNext general ledger (submitted, non-cancelled entries). All amounts in QAR.</span><span>Ledger as at ${dateLong(R.asof)}</span></div>`;
}

/* ---------- overview ---------- */
function kpiCard(label, cur, prev, qCY, qPY, goodUp=true){
  const d = prev == null ? null : pct(cur, prev);
  const mx = Math.max(1, ...qCY.map(v=>Math.abs(v||0)), ...qPY.map(v=>Math.abs(v||0)));
  const q = ['Q1','Q2','Q3','Q4'].map((lab,i) => {
    const c = qCY[i], pv = qPY[i];
    const ch = c == null ? '<i class="none"></i>' : `<i class="cy ${c<0?'neg':''}" style="height:${Math.max(2, Math.abs(c)/mx*42)}px" title="${lab}: ${fmtQ(c)}"></i>`;
    const ph = pv == null ? '' : `<i class="py" style="height:${Math.max(2, Math.abs(pv)/mx*42)}px" title="${lab} prior year: ${fmtQ(pv)}"></i>`;
    return `<div class="q"><div class="bars">${ph}${ch}</div><span>${lab}</span></div>`; }).join('');
  return `<article class="card kpi"><div class="lbl">${esc(label)}</div><div class="val"><span class="cur">QAR</span><b class="num ${cur<0?'neg':''}">${fmtC(cur)}</b></div>
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${chip(d, goodUp)}<span class="cmp">vs ${prev==null?'n/a':fmtQ(prev)}</span></div><div class="qbars" aria-label="Quarterly ${esc(label)}, current year solid, prior year outline">${q}</div></article>`;
}
function pageOverview(){
  const p = period(), e = S.entity; const cur = curA(e), prev = prevA(e); const R = S.raw;
  const year = p.year, pyear = year - 1;
  const qc = fn => quarterSeries(e, fn).cy, qp = fn => quarterSeries(e, fn).py;
  const MS = monthSeries(e, a => a.net); const mCY = MS.cy, mPY = MS.py;
  const hasPY = mPY.some(v => v);
  const sparkCY = mCY, sparkPY = hasPY ? mPY : null;
  const d = prev ? pct(cur.net, prev.net) : null;
  const hero = `<article class="card kpi hero"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div class="lbl">Net revenue</div>${chip(d,true)}</div>
    <div class="val"><span class="cur">QAR</span><b class="num">${fmtC(cur.net)}</b></div>
    <div class="cmp">${prev?`${esc(p.cmp)}: ${fmtQ(prev.net)} (${fmtC(cur.net-prev.net,{plus:true})})`:'No prior-year comparison'}</div>
    ${spark(sparkCY.map(v=>v), sparkPY, 'var(--sand)')}
    <div class="split"><div><span>Gross margin</span><strong>${fmtP(cur.gm)}</strong></div><div><span>EBITDA margin</span><strong>${fmtP(cur.em)}</strong></div><div><span>Net margin</span><strong>${fmtP(cur.nm)}</strong></div></div></article>`;
  const kpis = hero
    + kpiCard('Gross profit', cur.gp, prev?.gp, qc(a=>a.gp), qp(a=>a.gp))
    + kpiCard('EBITDA', cur.ebitda, prev?.ebitda, qc(a=>a.ebitda), qp(a=>a.ebitda))
    + kpiCard('Operating income (EBIT)', cur.ebit, prev?.ebit, qc(a=>a.ebit), qp(a=>a.ebit))
    + kpiCard('Net income', cur.ni, prev?.ni, qc(a=>a.ni), qp(a=>a.ni));
  // revenue mix
  const mix = topN(cur.rev, 6, 'Other revenue');
  const mixItems = mix.map(([n,v],i) => ({name:n, value:v, color:COLORS[i % COLORS.length]}));
  const mixHTML = cur.gross > 0 ? `<div class="mix">${donut(mixItems, cur.net, 'Net revenue')}<ul>${mixItems.map(it=>`<li><span class="sw" style="background:${it.color}"></span><span class="n">${esc(it.name)}</span><span class="v num">${fmtQ(it.value)}</span><span class="p">${fmtP(it.value/cur.gross)} of gross revenue${prev&&prev.rev[it.name]!=null?` · ${fmtC(it.value-prev.rev[it.name],{plus:true})} vs prior year`:''}</span></li>`).join('')}${cur.disc?`<li><span class="sw" style="background:var(--burg-20)"></span><span class="n">Less sales discounts</span><span class="v num">${fmtQ(-cur.disc)}</span><span class="p">${fmtP(cur.disc/cur.gross)} of gross revenue</span></li>`:''}</ul></div>` : '<p class="sub">No revenue posted in this period.</p>';
  const labels = MONTHS;
  const trend = lineChart({labels, height:300, series:[
      ...(hasPY ? [{name:String(pyear), values:mPY, color:'var(--py)', dash:true, width:2}] : []),
      {name:String(year), values:mCY, color:'var(--cy)', area:true, dots:true, width:2.6}],
    tipTitle:i => `${MONTHS_L[i]}`,
    tipRows:i => { const c = mCY[i], pv = mPY[i]; const yoy = pct(c, pv);
      return `${MS.partial[i]?`<div class="r"><span>To ${dateShort(p.to)}</span><b></b></div>`:''}<div class="r"><span>${year}</span><b>${c==null?'After period end':fmtQ(c)}</b></div>${hasPY?`<div class="r"><span>${pyear}</span><b>${fmtQ(pv)}</b></div><div class="r"><span>Change</span><b>${yoy==null?'—':(yoy>=0?'+':MINUS)+Math.abs(yoy*100).toFixed(1)+'%'}</b></div>`:''}`; }});
  return header() + dataChecks(cur, e) + `<section class="grid kpis" aria-label="Key figures">${kpis}</section>
  <section class="grid g-2-1"><article class="card"><div class="card-head"><div><h3>Revenue breakdown</h3><p class="sub">${esc(p.label)}, by income account</p></div></div>${mixHTML}</article>
  <article class="card"><div class="card-head"><div><h3>Revenue trend</h3><p class="sub">Net revenue by month, QAR</p></div><div class="legend"><span><span class="sw line" style="background:var(--cy)"></span>${year}</span>${hasPY?`<span><span class="sw dash"></span>${pyear}</span>`:''}</div></div>${trend}</article></section>` + foot();
}

/* ---------- trends ---------- */
function pageTrends(){
  const p = period(), e = S.entity, R = S.raw, year = p.year, pyear = year - 1;
  const cur = curA(e), prev = prevA(e);
  const tabs = `<div class="field"><span style="font-size:12px;font-weight:500;color:var(--ink-strong)">View</span><div class="tabs" role="group" aria-label="Trend view"><button type="button" data-ttab="rev" aria-pressed="${S.trendsTab==='rev'}">Revenue and margins</button><button type="button" data-ttab="cost" aria-pressed="${S.trendsTab==='cost'}">Costs and comparison</button></div></div>`;
  const QS = fn => quarterSeries(e, fn);
  let body = '';
  if (S.trendsTab === 'rev'){
    const qs = [1,2,3,4];
    const order = topN(aggRange(e, iso(year,1,1), p.to).rev, 6, 'Other revenue').map(x=>x[0]);
    const stackVals = name => QS(a => name === 'Other revenue' ? sum(Object.entries(a.rev).filter(([k])=>!order.includes(k)).map(x=>x[1])) : (a.rev[name]||0)).cy.map(v => v || 0);
    const stacks = order.map((n,i) => ({name:n, values:stackVals(n), color:COLORS[i%COLORS.length]}));
    const discS = {name:'Sales discounts', values:QS(a => -a.disc).cy.map(v => v || 0), color:'var(--burg-20)'};
    const qn = QS(a => a.net); const pyTot = qn.py.map(v => v || null);
    const qLabels = qs.map(q => `Q${q} ${year}${qn.partial[q-1]?' to date':''}`);
    const qStack = stackChart({labels:qLabels, stacks:[...stacks, discS], py:pyTot.some(v=>v)?pyTot:null});
    const mQ = k => QS(a => a[k]).cy;
    const marg = lineChart({labels:qs.map(q=>'Q'+q), pctAxis:true, height:260, series:[
      {name:'Gross margin', values:mQ('gm'), color:'var(--s1)', dots:true},
      {name:'EBITDA margin', values:mQ('em'), color:'var(--s3)', dots:true},
      {name:'Operating margin', values:mQ('om'), color:'var(--s4)', dots:true},
      {name:'Net margin', values:mQ('nm'), color:'var(--s2)', dots:true, dash:false}], tipTitle:i=>`Q${i+1} ${year}`});
    const mcard = (lab, k, col) => { const v = cur[k], pv = prev ? prev[k] : null; const dd = pv==null||v==null ? null : v - pv;
      const w = v == null ? 0 : Math.min(100, Math.abs(v)*100);
      return `<article class="card mcard"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3>${lab}</h3>${dd==null?'<span class="chip na">n/a</span>':`<span class="chip ${dd>=0?'fav':'adv'}">${dd>=0?ICON.up:ICON.down}${fmtPP(dd)}</span>`}</div><div class="big num" style="color:${v!=null&&v<0?'var(--neg)':''}">${fmtP(v)}</div><p class="sub">${prev?`${esc(p.cmp)}: ${fmtP(pv)}`:'No prior-year comparison'}</p><div class="meter"><i style="left:${v<0?Math.max(0,50-w/2):50}%;width:${w/2}%;background:${v<0?'var(--burg)':col}"></i><span class="zero" style="left:50%"></span></div></article>`; };
    body = `<section class="grid g-3-1"><div class="grid"><article class="card"><div class="card-head"><div><h3>Quarterly revenue</h3><p class="sub">${year} by income stream to ${dateShort(p.to)}, prior-year net revenue for the same days as outline</p></div><div class="legend">${stacks.map(s=>`<span><span class="sw" style="background:${s.color}"></span>${esc(s.name)}</span>`).join('')}<span><span class="sw" style="background:var(--burg-20)"></span>Discounts</span>${pyTot.some(v=>v)?`<span><span class="sw outline"></span>${pyear} net</span>`:''}</div></div>${qStack}</article>
      <article class="card"><div class="card-head"><div><h3>Margin trends</h3><p class="sub">Quarterly margins as a share of net revenue, ${year}</p></div><div class="legend"><span><span class="sw line" style="background:var(--s1)"></span>Gross</span><span><span class="sw line" style="background:var(--s3)"></span>EBITDA</span><span><span class="sw line" style="background:var(--s4)"></span>Operating</span><span><span class="sw line" style="background:var(--s2)"></span>Net</span></div></div>${marg}</article></div>
      <div class="grid" style="align-content:start">${mcard('Gross margin','gm','var(--navy)')}${mcard('EBITDA margin','em','var(--navy-60)')}${mcard('Operating margin','om','var(--burg-60)')}${mcard('Net margin','nm','var(--navy-80)')}</div></section>`;
  } else {
    const mCY = (fn) => monthSeries(e, fn).cy;
    const mPY = (fn) => monthSeries(e, fn).py;
    const sc = (lab, k, col) => { const v = cur[k], pv = prev ? prev[k] : null;
      return `<article class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="font-size:13px;font-weight:500;color:var(--muted)">${lab}</span>${chip(pct(v,pv),true)}</div><div class="kpi"><div class="val"><span class="cur">QAR</span><b class="num ${v<0?'neg':''}" style="font-size:24px">${fmtC(v)}</b></div></div>${spark(mCY(a=>a[k]), mPY(a=>a[k]), col)}<p class="sub">${year} monthly, ${pyear} dashed</p></article>`; };
    // cost comparison
    const lines = {};
    Object.entries(cur.cogs).forEach(([k,v]) => lines['Cost of revenue · '+k] = [v, prev?.cogs[k]||0, k, 'Cost of revenue']);
    Object.entries(cur.opex).forEach(([k,v]) => lines['Opex · '+k] = [v, prev?.opex[k]||0, k, 'Operating expense']);
    if (cur.da) lines['da'] = [cur.da, prev?.da||0, 'Depreciation & amortisation', 'Non-cash'];
    if (cur.int) lines['int'] = [cur.int, prev?.int||0, 'Interest expense', 'Finance cost'];
    if (prev){ Object.entries(prev.cogs).forEach(([k,v]) => { if (!lines['Cost of revenue · '+k]) lines['Cost of revenue · '+k] = [0, v, k, 'Cost of revenue']; });
      Object.entries(prev.opex).forEach(([k,v]) => { if (!lines['Opex · '+k]) lines['Opex · '+k] = [0, v, k, 'Operating expense']; }); }
    const arr = Object.values(lines).filter(x => Math.abs(x[0]) > 0.5 || Math.abs(x[1]) > 0.5).sort((a,b) => Math.max(b[0],b[1]) - Math.max(a[0],a[1])).slice(0, 12);
    const mx = Math.max(1, ...arr.map(x => Math.max(Math.abs(x[0]), Math.abs(x[1]))));
    const totalCost = cur.cogsT + cur.opexT + cur.da + cur.int; const prevCost = prev ? prev.cogsT + prev.opexT + prev.da + prev.int : null;
    const hb = arr.map(([v, pv, name, kind]) => { const ch = prev ? pct(v, pv) : null;
      return `<div class="row"><span class="n">${esc(name)} <small style="color:var(--muted)">${esc(kind)}</small></span><span class="v num">${fmtQ(v)} ${chip(ch,false)}</span><div class="track"><i style="width:${Math.max(0,v)/mx*100}%;background:${kind==='Cost of revenue'?'var(--navy-60)':kind==='Operating expense'?'var(--navy)':'var(--burg-60)'}"></i>${prev?`<em style="left:calc(${Math.max(0,pv)/mx*100}% - 1px)" title="Prior year ${fmtQ(pv)}"></em>`:''}</div></div>`; }).join('');
    body = `<section class="grid g-1-2"><div class="grid" style="align-content:start">${sc('Net revenue','net','var(--cy)')}${sc('Gross profit','gp','var(--cy)')}${sc('Operating income (EBIT)','ebit','var(--cy)')}${sc('Net income','ni','var(--cy)')}</div>
      <article class="card"><div class="card-head"><div><h3>Cost structure</h3><p class="sub">Largest cost lines, ${esc(p.label)}${prev?` with ${esc(p.cmp)} marked`:''}. Increases show as adverse.</p></div><div style="text-align:right"><span class="sub">Total costs</span><div style="font-weight:700;color:var(--ink-strong)">${fmtQ(totalCost)} ${chip(pct(totalCost, prevCost), false)}</div></div></div>
      <div class="legend" style="margin-bottom:14px"><span><span class="sw" style="background:var(--navy-60)"></span>Cost of revenue</span><span><span class="sw" style="background:var(--navy)"></span>Operating expense</span><span><span class="sw" style="background:var(--burg-60)"></span>D&amp;A and finance</span>${prev?'<span><span class="sw" style="width:2px;background:var(--ink-strong)"></span>Prior year</span>':''}</div>
      <div class="hb">${hb || '<p class="sub">No costs posted in this period.</p>'}</div>
      <div class="stats"><div><span>Cost of revenue</span><strong class="num">${fmtQ(cur.cogsT)}</strong></div><div><span>Operating expenses</span><strong class="num">${fmtQ(cur.opexT)}</strong></div><div><span>Opex ratio</span><strong class="num">${fmtP(ratio(cur.opexT, cur.net))}</strong></div></div></article></section>`;
  }
  return header(tabs) + body + foot();
}

/* ---------- statements ---------- */
function plRows(cur, prev){
  const rows = [];
  const keys = (a,b) => { const s = new Set([...Object.keys(a||{}), ...Object.keys(b||{})]); return [...s].sort((x,y) => ((a||{})[y]||0) - ((a||{})[x]||0)); };
  const line = (label, c, pv, goodUp, cls='line') => rows.push({label, c, pv, goodUp, cls});
  rows.push({sec:'Revenue'});
  keys(cur.rev, prev?.rev).forEach(k => line(k, cur.rev[k]||0, prev ? prev.rev[k]||0 : null, true));
  if (cur.disc || prev?.disc) line('Less sales discounts', -cur.disc, prev ? -prev.disc : null, true);
  line('Net revenue', cur.net, prev?.net, true, 'sub');
  rows.push({sec:'Cost of revenue'});
  keys(cur.cogs, prev?.cogs).forEach(k => line(k, -(cur.cogs[k]||0), prev ? -(prev.cogs[k]||0) : null, true));
  line('Total cost of revenue', -cur.cogsT, prev ? -prev.cogsT : null, true, 'sub');
  line('Gross profit', cur.gp, prev?.gp, true, 'tot');
  rows.push({sec:'Operating expenses'});
  keys(cur.opex, prev?.opex).forEach(k => line(k, -(cur.opex[k]||0), prev ? -(prev.opex[k]||0) : null, true));
  line('Total operating expenses', -cur.opexT, prev ? -prev.opexT : null, true, 'sub');
  line('EBITDA', cur.ebitda, prev?.ebitda, true, 'tot');
  line('Depreciation & amortisation', -cur.da, prev ? -prev.da : null, true);
  line('Operating income (EBIT)', cur.ebit, prev?.ebit, true, 'tot');
  rows.push({sec:'Other income and finance costs'});
  keys(cur.oi, prev?.oi).forEach(k => line(k, cur.oi[k]||0, prev ? prev.oi[k]||0 : null, true));
  line('Interest expense', -cur.int, prev ? -prev.int : null, true);
  line('Net income', cur.ni, prev?.ni, true, 'tot');
  return rows;
}
function plTable(cur, prev, p){
  const rows = plRows(cur, prev);
  const body = rows.map(r => {
    if (r.sec) return `<tr class="sec"><td colspan="6">${esc(r.sec.toUpperCase())}</td></tr>`;
    const v = r.pv == null ? null : r.c - r.pv; const vp = r.pv == null ? null : pct(r.c, r.pv);
    const cls = v == null || Math.abs(v) < 0.5 ? '' : (v >= 0 ? 'fav' : 'adv');
    const pctTxt = vp == null ? '—' : (vp>=0?'+':MINUS) + Math.abs(vp*100).toFixed(1) + '%';
    return `<tr class="${r.cls}"><td>${esc(r.label)}</td><td class="num">${fmtN(r.c)}</td><td class="num">${r.pv==null?'—':fmtN(r.pv)}</td><td class="num ${cls}">${v==null?'—':(v>=0?'+':'')+fmtN(v)}</td><td class="num ${cls}">${pctTxt}</td><td class="num">${fmtP(ratio(r.c, cur.net))}</td></tr>`; }).join('');
  return `<div class="tbl-wrap"><table class="fs"><caption class="sr">Profit and loss statement</caption><thead><tr><th scope="col">LINE ITEM</th><th scope="col">${esc(p.label.toUpperCase())}</th><th scope="col">${esc((p.cmp||'PRIOR YEAR').toUpperCase())}</th><th scope="col">VAR QAR</th><th scope="col">VAR %</th><th scope="col">% OF REVENUE</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function bsTable(b){
  const R = S.raw; const d0 = `31 Dec ${R.py}`, d1 = dateShort(R.asof);
  const rows = [
    {sec:'Assets'}, {sub:'Current assets'},
    ['Cash and bank (incl. payment clearing)','cash'], ['Trade receivables','ar'], ['Due from related parties and partners','rp_rec'], ['Inventory','inv'], ['Prepayments, deposits and other','oca'],
    ['Total current assets','ca','sub'], {sub:'Non-current assets'},
    ['Property, plant and equipment (cost, incl. CWIP)','ppe'], ['Accumulated depreciation','accdep'], ['Net property, plant and equipment','nppe','sub'], ['Loans, deposits and other','onca'],
    ['Total non-current assets','nca','sub'], ['Total assets','ta','tot'],
    {sec:'Liabilities'}, {sub:'Current liabilities'},
    ['Trade payables','ap'], ['Due to related parties','rp_pay'], ['Credit cards','cc'], ['Accruals and other','ocl'], ['Total current liabilities','cl','sub'],
    {sub:'Non-current liabilities'}, ['Loans and borrowings','loans'], ['End-of-service benefits','eosb'], ['Total non-current liabilities','ncl','sub'], ['Total liabilities','tl','tot'],
    {sec:'Equity'}, ['Share capital','cap'], ['Partner current accounts','pca'], ['Retained earnings (closed)','re'], ['Profit / (loss) not yet closed to retained earnings','pl'], ['Total equity','eq','tot'],
    ['Total liabilities and equity', null, 'tot']
  ];
  const assetKeys = new Set(['cash','ar','rp_rec','inv','oca','ppe','accdep','nppe','onca','ca','nca','ta']);
  const body = rows.map(r => {
    if (r.sec) return `<tr class="sec"><td colspan="5">${esc(r.sec.toUpperCase())}</td></tr>`;
    if (r.sub) return `<tr class="sub"><td colspan="5">${esc(r.sub)}</td></tr>`;
    const [lab, k, cls='line'] = r; const a = k ? b[0][k] : b[0].tl + b[0].eq, c = k ? b[1][k] : b[1].tl + b[1].eq;
    if (cls === 'line' && Math.abs(a) < 0.5 && Math.abs(c) < 0.5) return '';
    const ch = c - a, cp = pct(c, a);
    const good = assetKeys.has(k) || ['eq','cap','pca','re','pl'].includes(k) ? ch >= 0 : ch <= 0;
    const cl = Math.abs(ch) < 0.5 || k == null ? '' : (good ? 'fav' : 'adv');
    return `<tr class="${cls}"><td>${esc(lab)}</td><td class="num">${fmtN(c)}</td><td class="num">${fmtN(a)}</td><td class="num ${cl}">${(ch>=0?'+':'')+fmtN(ch)}</td><td class="num ${cl}">${cp==null?'—':(cp>=0?'+':MINUS)+Math.abs(cp*100).toFixed(1)+'%'}</td></tr>`; }).join('');
  return `<div class="tbl-wrap"><table class="fs"><caption class="sr">Balance sheet</caption><thead><tr><th scope="col">LINE ITEM</th><th scope="col">${esc(d1.toUpperCase())}</th><th scope="col">${esc(d0.toUpperCase())}</th><th scope="col">CHANGE QAR</th><th scope="col">CHANGE %</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function ratioData(e){
  const p = period(), R = S.raw; const b = bsOf(e);
  const curP = curA(e); const fyP = agg(e, [...Array(12)].map((_,i)=>mk(R.py,i+1)));
  const ann = P => P && P.days ? 365 / P.days : 1;
  const calc = (B, P, days, annual) => ({
    gm: P?.gm, em: P?.em, om: P?.om, nm: P?.nm,
    roa: P ? ratio(P.ni*annual, B.ta) : null, roe: P && B.eq > 0 ? ratio(P.ni*annual, B.eq) : null,
    cur: ratio(B.ca, B.cl), quick: ratio(B.ca - B.inv, B.cl), cash: ratio(B.cash, B.cl), wc: B.ca - B.cl,
    de: B.eq > 0 ? ratio(B.loans, B.eq) : null, da: ratio(B.loans, B.ta), la: ratio(B.tl, B.ta), ic: P && P.int ? ratio(P.ebit, P.int) : null,
    at: P ? ratio(P.net*annual, B.ta) : null, dso: P && P.net ? B.ar / P.net * days : null, dio: P && P.cogsT > 0 ? B.inv / P.cogsT * days : null, dpo: P && P.cogsT > 0 ? B.ap / P.cogsT * days : null,
    eqv: B.eq
  });
  const isPY = p.to <= `${R.py}-12-31`;
  const now = calc(isPY ? b[0] : b[1], curP, p.days, ann(curP));
  const then = isPY ? null : calc(b[0], fyP, 365, 1);
  return {now, then, nowLabel: isPY ? `31 Dec ${R.py}` : `balances at ${dateShort(R.asof)} with results for ${p.label}`, thenLabel: `31 Dec ${R.py} with full year ${R.py}`};
}
function pageStatements(){
  const p = period(), e = S.entity; const cur = curA(e), prev = prevA(e);
  const tabs = `<div class="field"><span style="font-size:12px;font-weight:500;color:var(--ink-strong)">Statement</span><div class="tabs" role="group" aria-label="Statement"><button type="button" data-stab="pl" aria-pressed="${S.stmtTab==='pl'}">P&amp;L statement</button><button type="button" data-stab="bs" aria-pressed="${S.stmtTab==='bs'}">Balance sheet</button><button type="button" data-stab="ratios" aria-pressed="${S.stmtTab==='ratios'}">Financial ratios</button></div></div>`;
  const dl = S.downloads && S.stmtTab !== 'ratios' ? `<button type="button" class="btn" id="csvBtn">${ICON.dl}Export CSV</button>` : '';
  let body = '';
  if (S.stmtTab === 'pl'){
    const side = (lab, c, pv) => `<article class="card"><div style="font-size:13px;font-weight:500;color:var(--muted)">${lab}</div><div class="kpi"><div class="val"><span class="cur">QAR</span><b class="num ${c<0?'neg':''}" style="font-size:22px">${fmtC(c)}</b></div></div><div class="mini"><div>vs prior year<br>${chip(pv==null?null:pct(c,pv), true)}</div><div>% of revenue<br><strong style="color:var(--ink-strong)">${fmtP(ratio(c,cur.net))}</strong></div></div></article>`;
    body = `<section class="grid" style="grid-template-columns:minmax(0,240px) minmax(0,1fr)" id="plgrid"><div class="side-kpis">${side('Net revenue',cur.net,prev?.net)}${side('Gross profit',cur.gp,prev?.gp)}${side('Operating income',cur.ebit,prev?.ebit)}${side('Net income',cur.ni,prev?.ni)}</div><div>${plTable(cur, prev, p)}<p class="sub" style="margin-top:10px">Costs show in brackets. Variances are coloured by effect on profit: navy is favourable, burgundy adverse. ERPNext holds no approved budget for these accounts, so the comparison is against the prior year.</p></div></section>`;
  } else if (S.stmtTab === 'bs'){
    const b = bsOf(e);
    body = bsTable(b) + `<p class="sub">Balances include every submitted ledger entry up to each date. Profit for ${S.raw.py} and ${S.raw.cy} has not been closed to retained earnings in ERPNext, so it is shown as a separate equity line.${Math.abs(b[1].diff)>10?' The ledger does not balance at the latest date: see data checks.':''}</p>`;
  } else {
    const r = ratioData(e);
    const row = (lab, k, fmt, goodUp, hint) => { const v = r.now[k], pv = r.then ? r.then[k] : null; const d = v==null||pv==null ? null : v - pv;
      const ch = d == null ? '<span class="chip na">n/a</span>' : `<span class="chip ${(goodUp ? d >= 0 : d <= 0) ? 'fav':'adv'}">${d>=0?ICON.up:ICON.down}${fmt===fmtP?fmtPP(d):fmt===fmtD?(d>=0?'+':MINUS)+Math.abs(d).toFixed(0)+' d':fmt===fmtQ?fmtC(d,{plus:true}):(d>=0?'+':MINUS)+Math.abs(d).toFixed(2)}</span>`;
      return `<li><span class="n">${lab}${hint?`<small>${hint}</small>`:''}</span><span class="v num">${v==null?'n/m':fmt(v)}</span>${ch}</li>`; };
    const card = (t, sub, items) => `<article class="card"><h3>${t}</h3><p class="sub">${sub}</p><ul class="rl">${items}</ul></article>`;
    body = `<p class="sub" style="margin:0">Current: ${esc(r.nowLabel)}. ${r.then?`Change measured against ${esc(r.thenLabel)}.`:''} Return and turnover ratios are annualised. n/m means not meaningful, for example a return on negative equity.</p>
    <section class="grid g-2 ratios">${card('Profitability','Share of net revenue', row('Gross margin','gm',fmtP,true)+row('EBITDA margin','em',fmtP,true)+row('Operating margin','om',fmtP,true)+row('Net margin','nm',fmtP,true)+row('Return on assets','roa',fmtP,true,'Annualised net income ÷ total assets')+row('Return on equity','roe',fmtP,true, r.now.eqv<=0?'Equity is negative':'Annualised net income ÷ equity'))}
    ${card('Liquidity','Ability to meet short-term obligations', row('Current ratio','cur',fmtX,true,'Current assets ÷ current liabilities')+row('Quick ratio','quick',fmtX,true,'Excludes inventory')+row('Cash ratio','cash',fmtX,true)+row('Working capital','wc',fmtQ,true))}
    ${card('Leverage','Funding structure', row('Debt to equity','de',fmtX,false,'Loans and borrowings ÷ equity')+row('Debt to assets','da',fmtP,false)+row('Liabilities to assets','la',fmtP,false)+row('Interest coverage','ic',fmtX,true,'EBIT ÷ interest expense'))}
    ${card('Efficiency','Use of assets and working capital', row('Asset turnover','at',fmtX,true,'Annualised net revenue ÷ total assets')+row('Days sales outstanding','dso',fmtD,false,'Trade receivables ÷ net revenue')+row('Days inventory outstanding','dio',fmtD,false,'Inventory ÷ total cost of revenue')+row('Days payables outstanding','dpo',fmtD,true,'Trade payables ÷ total cost of revenue'))}</section>`;
  }
  return header(tabs + dl) + dataChecks(cur, e) + body + foot();
}
const fmtD = v => v == null || !isFinite(v) ? 'n/m' : Math.round(v) + ' days';

/* ---------- P&L flow ---------- */
function flowGraph(P, detailed){
  const N = [], L = []; const net = P.net || 1; const pc = v => v / net;
  const add = (id, label, col, color, value, vcolor) => N.push({id, label, col, color, value, pct: pc(value), vcolor});
  const streams = topN(P.rev, detailed ? 6 : 4, 'Other revenue');
  streams.forEach(([n,v],i) => { add('s'+i, n, 0, COLORS[i % COLORS.length], v); L.push({s:'s'+i, t:'rev', v, color:'var(--flow-rev)'}); });
  add('rev', 'Revenue', 1, 'var(--navy)', P.gross); N[N.length-1].pct = P.gross / net;
  // column 2
  const gpPos = Math.max(0, P.gp);
  if (gpPos > 0){ add('gp','Gross profit',2,'var(--navy-80)',P.gp); L.push({s:'rev', t:'gp', v:gpPos}); }
  const cogsItems = detailed ? topN(P.cogs, 5, 'Other cost of revenue') : [['Cost of revenue', P.cogsT]];
  let revLeft = P.gross - P.disc - gpPos; // revenue available to fund costs
  cogsItems.forEach(([n,v],i) => { if (v <= 0) return; add('c'+i, n, 2, 'var(--burg-40)', v, 'var(--burg)'); const fromRev = Math.min(v, Math.max(0,revLeft)); revLeft -= fromRev; if (fromRev>0) L.push({s:'rev', t:'c'+i, v:fromRev, color:'var(--flow-cost)'}); });
  if (P.disc > 0){ add('disc','Sales discounts',2,'var(--burg-20)',P.disc,'var(--burg)'); L.push({s:'rev', t:'disc', v:P.disc, color:'var(--flow-cost)'}); }
  if (P.gp < 0) N.push({id:'gl', label:'Gross loss', col:1, color:'var(--burg)', value:P.gp, pct:pc(P.gp), vcolor:'var(--burg)'});
  // column 3 from GP
  const opItems = detailed ? topN(P.opex, 6, 'Other operating expenses') : [['Operating expenses', P.opexT]];
  const ebitPos = Math.max(0, P.ebit);
  if (ebitPos > 0){ add('ebit','Operating income',3,'var(--navy-80)',P.ebit); L.push({s:'gp', t:'ebit', v:ebitPos}); }
  let gpLeft = gpPos - ebitPos; let lossNeed = 0;
  const fund = (id, v) => { const f = Math.min(v, Math.max(0,gpLeft)); gpLeft -= f; if (f > 0) L.push({s:'gp', t:id, v:f, color:'var(--flow-cost)'}); if (v - f > 0.5){ lossNeed += v - f; L.push({s:'oloss', t:id, v:v-f, color:'var(--flow-cost)'}); } };
  opItems.forEach(([n,v],i) => { if (v <= 0) return; add('o'+i, n, 3, 'var(--burg-40)', v, 'var(--burg)'); fund('o'+i, v); });
  if (P.da > 0){ add('da','Depreciation & amortisation',3,'var(--burg-20)',P.da,'var(--burg)'); fund('da', P.da); }
  if (lossNeed > 0.5){ N.push({id:'oloss', label:'Operating loss', col:2, color:'var(--burg)', value:-lossNeed, pct:pc(-lossNeed), vcolor:'var(--burg)'}); }
  // column 4 from EBIT
  if (ebitPos > 0){
    const fin = P.int - P.oiT;
    if (P.ni > 0){ add('ni','Net income',4,'var(--navy)',P.ni,'var(--navy)'); L.push({s:'ebit', t:'ni', v:P.ni}); }
    if (fin > 0){ add('fin', P.oiT ? 'Interest, net of other income' : 'Interest expense', 4, 'var(--burg-40)', fin, 'var(--burg)'); const f = Math.min(fin, ebitPos); L.push({s:'ebit', t:'fin', v:f, color:'var(--flow-cost)'}); if (fin - f > 0.5){ N.push({id:'nloss', label:'Net loss', col:3, color:'var(--burg)', value:P.ni, pct:pc(P.ni), vcolor:'var(--burg)'}); L.push({s:'nloss', t:'fin', v:fin-f, color:'var(--flow-cost)'}); } }
    else if (fin < 0){ add('oin','Other income, net',3,'var(--navy-40)',-fin); L.push({s:'oin', t:'ni', v:-fin}); }
  }
  return {N, L};
}
function pageFlow(){
  const p = period(), e = S.entity; const P = curA(e), prev = prevA(e);
  const tabs = `<div class="field"><span style="font-size:12px;font-weight:500;color:var(--ink-strong)">Detail</span><div class="tabs" role="group" aria-label="Detail level"><button type="button" data-fmode="summary" aria-pressed="${S.flowMode==='summary'}">Summary</button><button type="button" data-fmode="detailed" aria-pressed="${S.flowMode==='detailed'}">Detailed</button></div></div>${S.bridgeOpen?'':`<button type="button" class="btn" id="openBridge">${ICON.bridge}Bridge analysis</button>`}`;
  const fk = (lab, v) => `<div class="fk"><span>${lab}</span><strong class="num" style="${v<0?'color:var(--neg)':''}">${fmtQ(v)}</strong><div class="pbar"><i style="width:${Math.max(0,Math.min(100,(v/(P.net||1))*100))}%"></i></div><span>${fmtP(ratio(v,P.net))} of revenue</span></div>`;
  const kp = `<div class="flow-kpis">${fk('Net revenue',P.net)}${fk('Gross profit',P.gp)}${fk('EBITDA',P.ebitda)}${fk('Operating income',P.ebit)}${fk('Net income',P.ni)}</div>`;
  let flow;
  if (P.gross <= 0) flow = '<div class="empty"><h3>No revenue in this period</h3><p class="sub">Pick another period or entity to see how revenue turns into profit.</p></div>';
  else { const {N, L} = flowGraph(P, S.flowMode === 'detailed'); flow = sankey(N, L, {height: S.flowMode === 'detailed' ? 640 : 520}); }
  const lossNote = P.ebit <= 0 && P.gross > 0 ? `<p class="sub">Operating costs exceed gross profit by ${fmtQ(-P.ebit)}, shown as the operating loss that funds them. Net loss for the period is ${fmtQ(P.ni)}.</p>` : '';
  const flowCard = `<article class="card"><div class="card-head"><div><h3>How revenue becomes profit</h3><p class="sub">${esc(entName(e))}, ${esc(p.label)}. Band width is proportional to amount.</p></div><div class="legend"><span><span class="sw" style="background:var(--navy-80)"></span>Revenue and profit</span><span><span class="sw" style="background:var(--burg-40)"></span>Costs</span><span><span class="sw" style="background:var(--burg)"></span>Loss</span></div></div>${flow}${lossNote}</article>`;
  let bridge = '';
  if (S.bridgeOpen){
    let content;
    if (!prev) content = '<div class="empty"><h3>No comparison period</h3><p class="sub">Bridges need a prior-year period. Choose a period from 01 January ${S.raw.cy} onwards to compare with the same days a year earlier.</p></div>';
    else {
      const ebitSteps = [{label:`EBIT ${p.ptag}`, value:prev.ebit, kind:'total'}, {label:'Revenue change', value:P.net - prev.net, kind:'delta'}, {label:'Cost of revenue change', value:-(P.cogsT - prev.cogsT), kind:'delta'}, {label:'Opex change', value:-(P.opexT - prev.opexT), kind:'delta'}, {label:'D&A change', value:-(P.da - prev.da), kind:'delta'}, {label:`EBIT ${p.tag}`, value:P.ebit, kind:'total'}];
      const niSteps = [{label:`Net income ${p.ptag}`, value:prev.ni, kind:'total'}, {label:'EBIT change', value:P.ebit - prev.ebit, kind:'delta'}, {label:'Interest change', value:-(P.int - prev.int), kind:'delta'}, {label:'Other income change', value:P.oiT - prev.oiT, kind:'delta'}, {label:`Net income ${p.tag}`, value:P.ni, kind:'total'}];
      const isE = S.bridge === 'ebit'; const steps = isE ? ebitSteps : niSteps;
      const d1 = P.ebit - prev.ebit, d2 = P.ni - prev.ni;
      content = `<div class="bridge-tabs"><button type="button" data-bridge="ebit" aria-pressed="${isE}"><strong>EBIT bridge</strong><small>Operating income ${fmtC(d1,{plus:true})}</small></button><button type="button" data-bridge="ni" aria-pressed="${!isE}"><strong>Net income bridge</strong><small>Bottom line ${fmtC(d2,{plus:true})}</small></button></div>
      ${waterfall(steps, S.bridgeWide ? 420 : 380)}
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:8px;padding-top:12px;border-top:1px solid var(--line)"><div><span class="sub">${isE?'EBIT':'Net income'} change</span><div style="font-weight:700;color:var(--ink-strong)">${fmtQ(isE?d1:d2,{plus:true})} ${chip(pct(isE?P.ebit:P.ni, isE?prev.ebit:prev.ni), true)}</div></div><div style="text-align:right"><span class="sub">${isE?'Operating':'Net'} margin</span><div style="font-weight:700;color:var(--ink-strong)">${fmtP(isE?P.om:P.nm)} <span class="sub">from ${fmtP(isE?prev.om:prev.nm)}</span></div></div></div>`;
    }
    bridge = `<article class="card" aria-label="Bridge analysis"><div class="card-head"><div><h3>Bridge analysis</h3><p class="sub">What moved profit versus ${esc(p.cmp||'prior year')}. Navy adds to profit, burgundy reduces it.</p></div><div style="display:flex;gap:6px"><button type="button" class="icon-btn" id="wideBridge" aria-label="${S.bridgeWide?'Show beside the flow':'Expand bridge'}">${S.bridgeWide?ICON.shrink:ICON.expand}</button><button type="button" class="icon-btn" id="closeBridge" aria-label="Close bridge analysis">${ICON.close}</button></div></div>${content}</article>`;
  }
  const layout = S.bridgeOpen ? (S.bridgeWide ? 'wide' : 'open') : 'wide';
  const inner = S.bridgeOpen && S.bridgeWide ? bridge + flowCard : flowCard + bridge;
  return header(tabs) + kp + `<section class="flow-layout ${layout}">${inner}</section>` + foot();
}


/* ---------- toolbar, full screen, render (ERPNext desk) ---------- */
function renderUtil(){
  const u = $('#util'); if (!u) return;
  const st = S.status === 'syncing' ? 'busy' : S.source === 'live' ? 'live' : S.error ? 'err' : '';
  const t = S.syncedAt ? new Date(S.syncedAt) : null; const tt = t ? `${pad(t.getHours())}:${pad(t.getMinutes())}` : '';
  u.innerHTML = `<div class="grp"><button type="button" class="tb sq" id="sideBtn" aria-label="${S.sideHidden?'Show navigation':'Hide navigation'}" title="${S.sideHidden?'Show navigation':'Hide navigation'}" aria-expanded="${!S.sideHidden}">${S.sideHidden?ICON.menu:ICON.panelClose}</button>
    <div class="crumb"><span>MIS DASHBOARD</span><span aria-hidden="true">/</span><span>Finance</span><span aria-hidden="true">/</span><b>${esc(PAGES[S.page])}</b>${S.raw&&S.entity?`<span class="pill">${esc(entName(S.entity))}</span>`:''}</div></div>
  <div class="grp"><button type="button" class="tb" id="tbSync" ${S.status==='syncing'?'disabled':''} title="Reload figures from the general ledger"><span class="st ${st}"></span>${ICON.sync}<span class="lbl-txt">${S.status==='syncing'?'Refreshing':tt?'Updated '+tt:'Refresh'}</span></button>
  <div class="seg" role="group" aria-label="Colour mode" data-on="${S.theme}"><button type="button" data-theme-set="light" aria-pressed="${S.theme==='light'}">${ICON.sun}<span class="lbl-txt">Light</span></button><button type="button" data-theme-set="dark" aria-pressed="${S.theme==='dark'}">${ICON.moon}<span class="lbl-txt">Dark</span></button></div>
  <button type="button" class="tb primary" id="fsBtn" aria-pressed="${S.fs}" title="${S.fs?'Exit full screen (Esc)':'Full screen'}">${S.fs?ICON.fsOff:ICON.fsOn}<span class="lbl-txt">${S.fs?'Exit full screen':'Full screen'}</span></button></div>`;
}
function renderSideStatus(){
  const st = S.status;
  const dot = st === 'syncing' ? 'busy' : (S.source === 'live' ? 'live' : (S.error ? 'err' : ''));
  const label = st === 'syncing' ? 'Reading the ledger' : S.source === 'live' ? 'Live from the general ledger' : 'Not loaded';
  const when = S.syncedAt ? new Date(S.syncedAt) : null;
  const whenTxt = when ? `${pad(when.getDate())} ${MONTHS[when.getMonth()]} ${when.getFullYear()}, ${pad(when.getHours())}:${pad(when.getMinutes())}` : '';
  $('#sync').innerHTML = `<div class="row"><span class="dot ${dot}"></span><span>${label}</span></div>${whenTxt?`<div class="meta">Updated ${whenTxt}${S.raw?`<br>Ledger as at ${dateShort(S.raw.asof)}`:''}</div>`:''}<button type="button" class="btn side-btn" id="syncBtn" ${st==='syncing'?'disabled':''}>${ICON.sync}${st==='syncing'?'Refreshing':'Refresh now'}</button>`;
}
let toastT;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 7000); }
function setSide(hidden){ S.sideHidden = hidden; S.fsHidSide = false; savePrefs(); render(); const f = $('#sideBtn'); if (f) f.focus(); }
function fsElement(){ return document.fullscreenElement || document.webkitFullscreenElement || null; }
async function toggleFS(){
  const d = document, el = ROOT;
  if (fsElement()){ try { await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen()); } catch (e) {} return; }
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  let ok = false;
  if (req){ try { await req.call(el, {navigationUI:'hide'}); ok = !!fsElement(); } catch (e) { ok = false; } }
  if (ok){ if (!S.sideHidden){ S.sideHidden = true; S.fsHidSide = true; } render(); return; }
  if (!S.sideHidden){ S.sideHidden = true; S.fsHidSide = true; render(); }
  toast(__('Your browser blocked full screen. The menu is hidden for a wider view; press F11 (Ctrl+Cmd+F on Mac) for the whole screen.'));
}
function defaultEntity(){
  const ents = entities();
  const def = (frappe.defaults && (frappe.defaults.get_user_default('Company') || frappe.defaults.get_default('company'))) || null;
  if (def && ents.includes(def)) return def;
  return ents[0];
}
/* ---------- project profitability and party aging views ---------- */
const REPORT_API = 'hrmscustomization.hrmscustomization.api.mis_dashboard_reports.';
const REPORT_TABS = {
  projects:[['projects','Project'],['customers','Customer']],
  payables:[['supplier','By Supplier'],['detail','Detailed Payable']],
  receivables:[['customer','By Customer'],['detail','Detailed Receivable']]
};
const REPORT_BUCKETS = ['Not yet due','0–30','31–60','61–90','91–120','121+'];
function reportToday(){ return (frappe.datetime && frappe.datetime.get_today()) || new Date().toISOString().slice(0,10); }
function reportInit(page){
  const r = REPORTS[page], today = reportToday();
  if (page === 'projects' && !r.from){ r.from = today.slice(0,4) + '-01-01'; r.to = today; }
  if (page === 'cashbank' && !r.asOf) r.asOf = today;
  if (page !== 'projects' && page !== 'cashbank' && !r.asOf) r.asOf = today;
  const args = page === 'projects' ? {from_date:r.from,to_date:r.to} : {as_of:r.asOf};
  if (S.entity) args.company = S.entity;
  const key = JSON.stringify(args);
  if (r.key === key && (r.loading || r.data)) return;
  r.key = key; r.data = null; r.error = null; r.loading = true;
  const timeout = setTimeout(()=>{ if(r.key!==key||!r.loading)return; r.loading=false; r.error='This report is taking too long to respond. Try again.'; if(S.page===page)render(); },30000);
  const method = page === 'projects' ? 'get_project_data' : page === 'payables' ? 'get_payables_data' : page === 'receivables' ? 'get_receivables_data' : 'get_cash_bank_data';
  frappe.call({method:REPORT_API + method,args,
    callback:res=>{ clearTimeout(timeout); if (r.key !== key) return; r.loading = false; r.data = res && res.message; if (!r.data) r.error = 'The server returned no report data.'; if (S.page === page) render(); },
    error:()=>{ clearTimeout(timeout); if (r.key !== key) return; r.loading = false; r.error = 'Could not load this report. Check your access and try again.'; if (S.page === page) render(); }
  });
}
function rptEsc(v){ return esc(v == null ? '' : v); }
function rptNum(v, decimals=0){ return (+v||0).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}); }
function rptDate(v){ if(!v) return '—'; const d = new Date(v+'T00:00:00'); return Number.isNaN(+d) ? rptEsc(v) : d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}); }
function rptTabBar(page){ return `<nav class="report-tabs" role="tablist">${REPORT_TABS[page].map(([id,label])=>`<button type="button" role="tab" data-report-tab="${id}" aria-pressed="${S.reportTab[page]===id}">${label}</button>`).join('')}</nav>`; }
function rptHead(key,label,right=false){ const r=REPORTS[S.page], [sort,asc]=r.sort, on=sort===key; return `<th class="${right?'r':''} rpt-sort ${on?'is-sorted':''}" data-rpt-sort="${key}" aria-sort="${on?(asc?'ascending':'descending'):'none'}">${label}</th>`; }
function rptToolbar(page){
  if(page==='projects'){
    const r=REPORTS[page];
    if(page==='projects'){
      const options=r.data?Object.entries(r.data.projects||{}).sort((a,b)=>(a[1].name||a[0]).localeCompare(b[1].name||b[0])).map(([code,p])=>`<option value="${rptEsc(code)}" ${r.projectCode===code?'selected':''}>${rptEsc(code)} · ${rptEsc(p.name||code)}</option>`).join(''):'';
      const selected=r.projectCode!=='all'&&!Object.prototype.hasOwnProperty.call(r.data?.projects||{},r.projectCode)?`<option value="${rptEsc(r.projectCode)}" selected>${rptEsc(r.projectCode)}</option>`:'';
      return `<div class="rpt-controls"><label>Project <select data-project-filter><option value="all" ${r.projectCode==='all'?'selected':''}>All projects</option>${selected}${options}</select></label><label>From <input type="date" data-report-date="from" value="${r.from}"></label><label>To <input type="date" data-report-date="to" value="${r.to}"></label></div>`;
    }
  }
  if(page==='cashbank') return S.cashPlanOpen?`<div class="rpt-controls"><button type="button" class="btn" data-cash-plan-print>Print / PDF</button><button type="button" class="btn" data-cash-plan-close>Back to Cash &amp; Bank</button></div>`:`<div class="rpt-controls"><label>As of <input type="date" data-report-date="asOf" value="${REPORTS.cashbank.asOf}"></label><button type="button" class="btn primary" data-cash-plan-open>Cash planning</button></div>`;
  const r=REPORTS[page];
  return `<div class="rpt-controls"><label>As of <input type="date" data-report-date="asOf" value="${r.asOf}"></label><label class="rpt-search">Search <input type="search" data-report-search placeholder="${page==='payables'?'Supplier':'Customer'} or voucher no." value="${r.search}"></label></div>`;
}
function rptHeader(page){ const planning=page==='cashbank'&&S.cashPlanOpen, title=page==='projects'?'PROJECT PROFITABILITY':page==='payables'?'PAYABLES AGING':page==='receivables'?'RECEIVABLES AGING':planning?'CASH PLANNING':'CASH & BANK'; const sub=page==='projects'?'Income, expense and net profit by project and customer':page==='payables'?'Open supplier balances grouped by due date':page==='receivables'?'Open customer balances grouped by due date':planning?'Optional management planning estimates from this company’s P&L':'Bank and cash account balances'; const currency=planning?CASH_PLANNER.data&&CASH_PLANNER.data.currency:REPORTS[page].data&&REPORTS[page].data.currency; return `<section class="top rpt-top"><div class="title"><h1>${title}</h1><p>${sub}${currency?` · amounts in ${rptEsc(currency)}`:''}</p></div>${rptToolbar(page)}</section>${REPORT_TABS[page]?rptTabBar(page):''}`; }
function rptKpis(items){ return `<section class="grid kpis rpt-kpis ${items.length===2?'rpt-kpis-2':''}">${items.map(([label,value,sub,neg])=>`<article class="kpi ${neg?'rpt-negative':''}"><span class="lbl">${label}</span><span class="val"><b>${value}</b></span><span class="cmp">${sub||''}</span></article>`).join('')}</section>`; }
function rptLoading(page){ const r=REPORTS[page]; return r.error?`<article class="card rpt-message"><h3>Report unavailable</h3><p class="sub">${rptEsc(r.error)}</p><button class="btn primary" type="button" data-report-retry>Try again</button></article>`:`<article class="card rpt-message">Loading report…</article>`; }
function rptMoney(v,d=0){ return rptNum(v,d); }
function projectRows(data){
  const groups=new Map();
  for(const e of data.entries||[]){ if(!e.project) continue; const p=data.projects[e.project]||{}, x=groups.get(e.project)||{code:e.project,name:p.name||e.project,customer:p.customer||e.customer||'',cost_center:p.cost_center||e.cost_center||'',items:[],income:0,expense:0}; x.items.push(e); if(e.type==='income')x.income+=+e.amount||0;else x.expense+=+e.amount||0; groups.set(e.project,x); }
  return [...groups.values()].map(x=>({...x,profit:x.income-x.expense,margin:x.income?(x.income-x.expense)/x.income:null}));
}
function projectView(data){
  const r=REPORTS.projects, allEntries=data.entries||[], allProjects=projectRows(data), projects=r.projectCode==='all'?allProjects:allProjects.filter(p=>p.code===r.projectCode), entries=r.projectCode==='all'?allEntries:allEntries.filter(e=>e.project===r.projectCode), income=entries.filter(e=>e.type==='income').reduce((a,e)=>a+(+e.amount||0),0), expense=entries.filter(e=>e.type==='expense').reduce((a,e)=>a+(+e.amount||0),0), profit=income-expense;
  const rows=[...projects].sort((a,b)=>{const [k,asc]=r.sort;const x=a[k]??-Infinity,y=b[k]??-Infinity;return (typeof x==='string'?String(x).localeCompare(String(y)):(x-y))*(asc?1:-1);});
  const body=rows.map(p=>{const details=r.open[p.code]?`<tr class="rpt-detail"><td colspan="6"><div class="rpt-tree">${['income','expense'].map(type=>{const items=p.items.filter(e=>e.type===type), amount=items.reduce((a,e)=>a+(+e.amount||0),0), key=`${p.code}|${type}`, opened=!!r.open[key], parents=new Map();for(const item of items){const parent=item.parent_account||'Other';const group=parents.get(parent)||[];group.push(item);parents.set(parent,group);}return `<div class="rpt-tree-node"><button type="button" class="rpt-tree-toggle" data-project-tree="${rptEsc(p.code)}" data-tree-type="${type}" aria-expanded="${opened}"><span>${opened?'▾':'▸'}</span><b>${type==='income'?'Income':'Expenses'}</b><strong>${rptMoney(amount)}</strong></button>${opened?[...parents.entries()].map(([parent,children])=>`<div class="rpt-tree-branch"><div class="rpt-tree-parent">${rptEsc(parent.split(' - ')[0])} · ${rptEsc(parent.split(' - ')[1]||parent)}</div>${children.map(item=>`<div class="rpt-tree-leaf"><span>${rptEsc([item.account_number,item.category].filter(Boolean).join(' · '))}</span><b>${rptMoney(item.amount)}</b></div>`).join('')}</div>`).join(''):''}</div>`;}).join('')}</div></td></tr>`:'';return `<tr class="rpt-expand" data-project-open="${rptEsc(p.code)}"><td><b><span class="rpt-caret">${r.open[p.code]?'▾':'▸'}</span> ${rptEsc(p.code)}</b> · ${rptEsc(p.name)}</td><td>${rptEsc(p.customer)||'—'}</td><td class="num">${rptMoney(p.income)}</td><td class="num">${rptMoney(p.expense)}</td><td class="num ${p.profit<0?'rpt-negative':''}"><b>${rptMoney(p.profit)}</b></td><td class="num">${p.margin==null?'—':(p.margin*100).toFixed(1)+'%'}</td></tr>${details}`;}).join('');
  const customerRows=(()=>{const m=new Map();for(const p of projects){const key=p.customer||'Unassigned';const x=m.get(key)||{customer:key,projects:0,income:0,expense:0};x.projects++;x.income+=p.income;x.expense+=p.expense;m.set(key,x);}return [...m.values()].map(x=>({...x,profit:x.income-x.expense,margin:x.income?(x.income-x.expense)/x.income:null})).sort((a,b)=>b.profit-a.profit);})();
  const isCustomer=S.reportTab.projects==='customers';
  const table=isCustomer?`<div class="scroll-x"><table class="rpt-table"><thead><tr><th>Customer</th><th class="r">Projects</th><th class="r">Income</th><th class="r">Expense</th><th class="r">Net profit</th><th class="r">Margin</th></tr></thead><tbody>${customerRows.map(x=>`<tr><td>${rptEsc(x.customer)}</td><td class="num">${x.projects}</td><td class="num">${rptMoney(x.income)}</td><td class="num">${rptMoney(x.expense)}</td><td class="num ${x.profit<0?'rpt-negative':''}"><b>${rptMoney(x.profit)}</b></td><td class="num">${x.margin==null?'—':(x.margin*100).toFixed(1)+'%'}</td></tr>`).join('')}<tr class="tot"><td>Total project activity</td><td class="num">${projects.length}</td><td class="num">${rptMoney(projects.reduce((a,x)=>a+x.income,0))}</td><td class="num">${rptMoney(projects.reduce((a,x)=>a+x.expense,0))}</td><td class="num">${rptMoney(projects.reduce((a,x)=>a+x.profit,0))}</td><td></td></tr></tbody></table></div>`:`<div class="scroll-x"><table class="rpt-table"><thead><tr>${rptHead('code','Project')}${rptHead('customer','Customer')}${rptHead('income','Income',true)}${rptHead('expense','Expense',true)}${rptHead('profit','Net profit',true)}${rptHead('margin','Margin',true)}</tr></thead><tbody>${body||'<tr><td colspan="6" class="rpt-empty">No project activity in this date range.</td></tr>'}<tr class="tot"><td>Total project activity</td><td></td><td class="num">${rptMoney(projects.reduce((a,x)=>a+x.income,0))}</td><td class="num">${rptMoney(projects.reduce((a,x)=>a+x.expense,0))}</td><td class="num">${rptMoney(projects.reduce((a,x)=>a+x.profit,0))}</td><td></td></tr></tbody></table></div>`;
  return rptKpis([['Total income',rptMoney(income),`${projects.length} projects`],['Total expense',rptMoney(expense),'Project and unassigned activity'],['Net profit',rptMoney(profit),profit<0?'Loss':'Income less expense',profit<0],['Net margin',income?(profit/income*100).toFixed(1)+'%':'—',`${rptDate(data.from_date)} – ${rptDate(data.to_date)}`]])+`<article class="card"><div class="card-head"><div><h3>${isCustomer?'Profitability by customer':'Profitability by project'}</h3><p class="sub">${isCustomer?'Project income and expense grouped by customer.':'Select a project row to show its expense breakdown.'}</p></div></div>${table}</article>`;
}
function agingFiltered(page){ const r=REPORTS[page], q=(r.search||'').trim().toLowerCase(); return (r.data.rows||[]).filter(x=>!q||[x.party,x.voucher_no,x.cost_center,x.voucher_type].some(v=>String(v||'').toLowerCase().includes(q))); }
function agingTotals(rows){ const out={count:rows.length,invoiced:0,paid:0,outstanding:0,not_due:0,buckets:[0,0,0,0,0]};for(const x of rows){out.invoiced+=+x.invoiced||0;out.paid+=+x.paid||0;out.outstanding+=+x.outstanding||0;out.not_due+=+x.not_due||0;(x.buckets||[]).forEach((v,i)=>out.buckets[i]+=(+v||0));}return out; }
function agingView(page){
  const r=REPORTS[page], rows=agingFiltered(page), total=agingTotals(rows), partyLabel=page==='payables'?'Supplier':'Customer', tabs=r.reportTab||S.reportTab[page], summaryTab=page==='payables'?'supplier':'customer';
  const groupMap=new Map(); for(const x of rows){const partyKey=r.data.company==='__all'?`${x.company} · ${x.party}`:x.party;const g=groupMap.get(partyKey)||{party:partyKey,count:0,outstanding:0,not_due:0,buckets:[0,0,0,0,0]};g.count++;g.outstanding+=+x.outstanding||0;g.not_due+=+x.not_due||0;(x.buckets||[]).forEach((v,i)=>g.buckets[i]+=(+v||0));groupMap.set(partyKey,g);}
  const summary=[...groupMap.values()].sort((a,b)=>b.outstanding-a.outstanding);
  const amounts=x=>[x.not_due,...(x.buckets||[])].map(v=>`<td class="num">${rptMoney(v,2)}</td>`).join('');
  const summaryTable=`<div class="scroll-x"><table class="rpt-table"><thead><tr><th>${partyLabel}</th><th class="r">Open items</th><th class="r">Outstanding</th>${REPORT_BUCKETS.map(x=>`<th class="r">${x}</th>`).join('')}</tr></thead><tbody>${summary.map(x=>`<tr><td>${rptEsc(x.party)}</td><td class="num">${x.count}</td><td class="num"><b>${rptMoney(x.outstanding,2)}</b></td>${amounts(x)}</tr>`).join('')||`<tr><td colspan="9" class="rpt-empty">No open ${partyLabel.toLowerCase()} balances match.</td></tr>`}<tr class="tot"><td>Total</td><td class="num">${total.count}</td><td class="num">${rptMoney(total.outstanding,2)}</td>${amounts(total)}</tr></tbody></table></div>`;
  const detailTable=`<div class="scroll-x"><table class="rpt-table rpt-detail-table"><thead><tr>${r.data.company==='__all'?'<th>Company</th>':''}<th>Posting date</th><th>${partyLabel}</th><th>Cost center</th><th>Voucher</th><th>Due date</th><th class="r">Invoiced</th><th class="r">Paid / adj.</th><th class="r">Outstanding</th><th>Status</th>${REPORT_BUCKETS.map(x=>`<th class="r">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr>${r.data.company==='__all'?`<td>${rptEsc(x.company)}</td>`:''}<td>${rptDate(x.posting_date)}</td><td>${rptEsc(x.party)}</td><td>${rptEsc(x.cost_center)||'—'}</td><td><small>${rptEsc(x.voucher_type)}</small><br>${rptEsc(x.voucher_no)}</td><td>${rptDate(x.due_date)}</td><td class="num">${rptMoney(x.invoiced,2)}</td><td class="num">${rptMoney(x.paid,2)}</td><td class="num"><b>${rptMoney(x.outstanding,2)}</b></td><td>${x.age<0?'Not yet due':`${x.age} days overdue`}</td>${amounts(x)}</tr>`).join('')||`<tr><td colspan="15" class="rpt-empty">No open items match.</td></tr>`}<tr class="tot"><td colspan="${r.data.company==='__all'?6:5}">Total</td><td class="num">${rptMoney(total.invoiced,2)}</td><td class="num">${rptMoney(total.paid,2)}</td><td class="num">${rptMoney(total.outstanding,2)}</td><td></td>${amounts(total)}</tr></tbody></table></div>`;
  const overdue=total.outstanding-total.not_due, late=total.buckets[4];
  return rptKpis([['Total outstanding',rptMoney(total.outstanding,2),`${total.count} open items`],['Not yet due',rptMoney(total.not_due,2),total.outstanding?(total.not_due/total.outstanding*100).toFixed(1)+'% of outstanding':''],['Overdue',rptMoney(overdue,2),total.outstanding?(overdue/total.outstanding*100).toFixed(1)+'% of outstanding':''],['Over 120 days',rptMoney(late,2),total.outstanding?(late/total.outstanding*100).toFixed(1)+'% of outstanding':'',late>0]])+`<article class="card"><div class="card-head"><div><h3>${tabs===summaryTab?`Outstanding by ${partyLabel.toLowerCase()}`:`Detailed ${page}`}</h3><p class="sub">As of ${rptDate(r.data.as_of)} · amounts in ${rptEsc(r.data.currency)}</p></div></div>${tabs===summaryTab?summaryTable:detailTable}</article>`;
}
function cashBankView(data){
  const accounts=data.accounts||[];
  const bank=accounts.filter(a=>a.account_type==='Bank'), cash=accounts.filter(a=>a.account_type==='Cash'), totalBank=bank.reduce((n,a)=>n+(+a.balance||0),0), totalCash=cash.reduce((n,a)=>n+(+a.balance||0),0), max=Math.max(1,...accounts.map(a=>Math.abs(+a.balance||0)));
  const upcoming=data.upcoming||[], receipts=upcoming.filter(row=>row.payment_type==='Receive'), payments=upcoming.filter(row=>row.payment_type==='Pay'), receiptTotal=receipts.reduce((n,row)=>n+(+row.received_amount||0),0), paymentTotal=payments.reduce((n,row)=>n+(+row.paid_amount||0),0);
  const accountCards=(list,type)=>list.length?list.map(a=>`<article class="card cash-account"><span class="cash-account-kind">${type==='Bank'?'BANK ACCOUNT':'CASH ACCOUNT'}</span><h4>${rptEsc(data.company==='__all'?`${a.company} · ${a.account_name}`:a.account_name)}</h4><strong>${rptMoney(a.balance,2)} <small>${rptEsc(a.currency||'')}</small></strong><div class="cash-meter"><i style="width:${Math.max(2,Math.abs(+a.balance||0)/max*100)}%"></i></div></article>`).join(''):`<article class="card rpt-message">No ${type.toLowerCase()} accounts found.</article>`;
  const graph=accounts.length?`<article class="card"><div class="card-head"><div><h3>Account balance comparison</h3><p class="sub">Ledger balances as of ${rptDate(data.as_of)}</p></div></div><div class="cash-chart">${accounts.slice().sort((a,b)=>Math.abs(+b.balance||0)-Math.abs(+a.balance||0)).map(a=>`<div class="cash-chart-row"><span title="${rptEsc(a.account_name)}">${rptEsc(data.company==='__all'?`${a.company} · ${a.account_name}`:a.account_name)}</span><div class="cash-chart-track"><i class="${+a.balance<0?'negative':''}" style="width:${Math.max(1,Math.abs(+a.balance||0)/max*100)}%"></i></div><b>${rptMoney(a.balance,2)}</b></div>`).join('')}</div></article>`:'';
  const upcomingRows=upcoming.map(row=>{const incoming=row.payment_type==='Receive', transfer=row.payment_type==='Internal Transfer', amount=incoming?(+row.received_amount||0):(+row.paid_amount||0);return `<tr><td>${rptDate(row.posting_date)}</td>${data.company==='__all'?`<td>${rptEsc(row.company)}</td>`:''}<td><span class="cash-direction ${incoming?'in':'out'}">${incoming?'Money in':transfer?'Internal transfer':'Money out'}</span></td><td>${rptEsc(row.party_type&&row.party?`${row.party_type}: ${row.party}`:row.party||'—')}</td><td>${rptEsc(row.voucher_no)}</td><td>${rptEsc(row.reference_no)||'—'}</td><td>${rptEsc(row.paid_from)||'—'} → ${rptEsc(row.paid_to)||'—'}</td><td class="num">${rptMoney(amount,2)} <small>${rptEsc(row.currency||'')}</small></td></tr>`;}).join('');
  const upcomingTable=`<article class="card"><div class="card-head"><div><h3>Upcoming payment entries</h3><p class="sub">Submitted Payment Entries dated after ${rptDate(data.upcoming_from)} · ${upcoming.length} transactions</p></div></div><div class="scroll-x"><table class="rpt-table"><thead><tr><th>Date</th>${data.company==='__all'?'<th>Company</th>':''}<th>Type</th><th>Party</th><th>Payment entry</th><th>Reference</th><th>Accounts</th><th class="r">Amount</th></tr></thead><tbody>${upcomingRows||`<tr><td colspan="${data.company==='__all'?8:7}" class="rpt-empty">No future-dated submitted Payment Entries.</td></tr>`}</tbody></table></div></article>`;
  return rptKpis([['Bank balances',rptMoney(totalBank,2),`${bank.length} accounts`],['Cash balances',rptMoney(totalCash,2),`${cash.length} accounts`],['Upcoming receipts',rptMoney(receiptTotal,2),`${receipts.length} submitted entries`],['Upcoming payments',rptMoney(paymentTotal,2),`${payments.length} submitted entries`]])+
    `<article class="card"><div class="card-head"><div><h3>Bank accounts — available ledger balance</h3><p class="sub">As of ${rptDate(data.as_of)}</p></div></div><div class="cash-account-grid">${accountCards(bank,'Bank')}</div></article>`+
    `<article class="card"><div class="card-head"><div><h3>Cash accounts — ledger balance</h3><p class="sub">As of ${rptDate(data.as_of)}</p></div></div><div class="cash-account-grid">${accountCards(cash,'Cash')}</div></article>`+graph+upcomingTable;
}
function cashPlannerPrefKey(){return `mis-dashboard-cash-planner:${(frappe.session&&frappe.session.user)||'guest'}:${S.entity||'default'}`;}
function cashPlannerSelected(account){
  if(Object.prototype.hasOwnProperty.call(CASH_PLANNER.included,account.key))return !!CASH_PLANNER.included[account.key];
  if(account.section==='cogs')return false;
  return /\b(rent|salary|salaries|utilities|utility|telephone|internet|subscription|software|accommodation|google|recurring)\b/i.test(account.name||'');
}
function saveCashPlannerPrefs(){
  const key=cashPlannerPrefKey();
  try{localStorage.setItem(key,JSON.stringify({baseline:CASH_PLANNER.baseline,reserveMonths:CASH_PLANNER.reserveMonths,buffer:CASH_PLANNER.buffer,openingCash:CASH_PLANNER.openingCash,openingCashManual:CASH_PLANNER.openingCashManual,collections:CASH_PLANNER.collections,other:CASH_PLANNER.other,included:CASH_PLANNER.included}));}catch(e){}
}
function initCashPlannerPrefs(data){
  const key=`${cashPlannerPrefKey()}:${data.as_of}`; if(CASH_PLANNER.prefsKey===key)return;
  let prefs={}; try{prefs=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch(e){}
  const d=parts(data.as_of), complete=d[2]===dim(d[0],d[1]), defaultMonths=Math.max(1,d[1]-(complete?0:1));
  const defaultBankBalance=(REPORTS.cashbank.data?.accounts||[]).filter(account=>account.account_type==='Bank').reduce((total,account)=>total+(+account.balance||0),0);
  CASH_PLANNER.baseline=Math.min(12,Math.max(1,+prefs.baseline||defaultMonths));
  CASH_PLANNER.reserveMonths=+prefs.reserveMonths||3;
  CASH_PLANNER.buffer=Number.isFinite(+prefs.buffer)?+prefs.buffer:10;
  CASH_PLANNER.openingCashManual=!!prefs.openingCashManual;
  CASH_PLANNER.openingCash=prefs.openingCashManual&&prefs.openingCash!=null?+prefs.openingCash:defaultBankBalance;
  CASH_PLANNER.collections=prefs.collections==null?null:+prefs.collections;
  CASH_PLANNER.other=Number.isFinite(+prefs.other)?+prefs.other:0;
  CASH_PLANNER.included=prefs.included||{};
  CASH_PLANNER.prefsKey=key;
}
function loadCashPlanner(){
  const r=REPORTS.cashbank, args={as_of:r.asOf}; if(S.entity)args.company=S.entity;
  const key=JSON.stringify(args); if(CASH_PLANNER.key===key&&(CASH_PLANNER.loading||CASH_PLANNER.data||CASH_PLANNER.error))return;
  CASH_PLANNER.key=key; CASH_PLANNER.data=null; CASH_PLANNER.error=null; CASH_PLANNER.loading=true; CASH_PLANNER.prefsKey='';
  frappe.call({method:REPORT_API+'get_cash_planning_data',args,callback:res=>{
    if(CASH_PLANNER.key!==key)return; CASH_PLANNER.loading=false; CASH_PLANNER.data=res&&res.message;
    if(!CASH_PLANNER.data)CASH_PLANNER.error='The server returned no planning data.';else initCashPlannerPrefs(CASH_PLANNER.data);
    if(S.page==='cashbank'&&S.cashPlanOpen)render();
  },error:()=>{if(CASH_PLANNER.key!==key)return;CASH_PLANNER.loading=false;CASH_PLANNER.error='Could not load planning data. Check your access and try again.';if(S.page==='cashbank'&&S.cashPlanOpen)render();}});
}
function cashPlannerChart(labels,series){
  const W=760,H=260,L=58,R=12,T=16,B=34,values=series.flatMap(s=>s.values).filter(Number.isFinite),lo=Math.min(0,...values),hi=Math.max(1,...values),range=hi-lo||1,y=v=>T+(H-T-B)*(1-(v-lo)/range),zero=y(0),step=(W-L-R)/labels.length,group=step*.66,bw=group/Math.max(1,series.length);let svg='';
  for(let i=0;i<=4;i++){const value=lo+(hi-lo)*i/4,yy=y(value);svg+=`<line x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}" style="stroke:var(--grid)" stroke-dasharray="3 4"/><text x="${L-8}" y="${yy+4}" text-anchor="end" font-size="10" style="fill:var(--muted)">${rptEsc(fmtC(value))}</text>`;}
  labels.forEach((label,i)=>{const cx=L+step*i+step/2;svg+=`<text x="${cx}" y="${H-9}" text-anchor="middle" font-size="10" style="fill:var(--muted)">${rptEsc(label)}</text>`;series.forEach((s,j)=>{const val=+(s.values[i]||0),x=cx-group/2+j*bw,yy=Math.min(zero,y(val)),hh=Math.max(1,Math.abs(zero-y(val)));svg+=`<rect x="${x+1}" y="${yy}" width="${Math.max(2,bw-3)}" height="${hh}" rx="2" style="fill:${val<0?'var(--neg)':s.color}"><title>${rptEsc(label)} · ${rptEsc(s.name)}: ${rptMoney(val,2)}</title></rect>`;});});
  return `<div class="cash-plan-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${rptEsc(series.map(s=>s.name).join(' and '))} by month">${svg}</svg><div class="cash-plan-legend">${series.map(s=>`<span><i style="background:${s.color}"></i>${rptEsc(s.name)}</span>`).join('')}</div></div>`;
}
function cashPlannerView(){
  loadCashPlanner();
  const p=CASH_PLANNER;
  if(p.loading)return `<article class="card rpt-message">Loading planning data…</article>`;
  if(p.error||!p.data)return `<article class="card rpt-message"><h3>Planning data unavailable</h3><p class="sub">${rptEsc(p.error||'Try again to load the planning figures.')}</p><button type="button" class="btn primary" data-cash-plan-retry>Try again</button></article>`;
  const d=p.data,n=Math.max(1,Math.min(12,+p.baseline||1)),labels=MONTHS.slice(0,n),monthlyIncome=d.income.slice(0,n),monthlyExpenses=d.expense.slice(0,n),monthlyNet=monthlyIncome.map((v,i)=>v-monthlyExpenses[i]),selected=d.accounts.filter(cashPlannerSelected),fixedByMonth=MONTHS.map((_,i)=>selected.reduce((total,account)=>total+(+account.monthly[i]||0),0)),sumVals=values=>values.slice(0,n).reduce((a,b)=>a+(+b||0),0),average=values=>sumVals(values)/n;
  const income=sumVals(monthlyIncome),expense=sumVals(monthlyExpenses),profit=income-expense,fixedMonthly=average(fixedByMonth),salesMonthly=average(d.sales),directMonthly=average(d.direct),indirectMonthly=average(d.indirect),contribution=salesMonthly>0?(salesMonthly-directMonthly)/salesMonthly:null,target=(fixedMonthly+Math.max(0,+p.other||0))*(1+Math.max(0,+p.buffer||0)/100),reserve=target*(+p.reserveMonths||1),breakEven=contribution>0?indirectMonthly/contribution:null;
  const accountAverages=d.accounts.map(account=>({...account,monthlyAverage:average(account.monthly)})).sort((a,b)=>b.monthlyAverage-a.monthlyAverage);
  const selectedByAvg=selected.map(account=>({...account,monthlyAverage:average(account.monthly)})).sort((a,b)=>b.monthlyAverage-a.monthlyAverage),maxSelected=Math.max(1,...selectedByAvg.map(a=>a.monthlyAverage));
  const optionMonths=Array.from({length:12},(_,i)=>i+1).map(value=>`<option value="${value}" ${n===value?'selected':''}>Jan – ${MONTHS[value-1]} ${d.year}</option>`).join('');
  const cash=p.openingCash==null?null:+p.openingCash,collections=p.collections==null?null:+p.collections;
  const input=(key,label,value,opts={})=>`<label class="cash-plan-input">${label}<input type="${opts.type||'number'}" data-plan-input="${key}" ${opts.min!=null?`min="${opts.min}"`:''} ${opts.step?`step="${opts.step}"`:''} value="${value==null?'':rptEsc(value)}" placeholder="${opts.placeholder||''}"></label>`;
  const fixedList=selectedByAvg.map(account=>`<div class="cash-plan-cost"><span>${rptEsc(account.company!==d.company?`${account.company} · `:'')}${rptEsc(account.account_number?`${account.account_number} · `:'')}${rptEsc(account.name)}</span><b>${rptMoney(account.monthlyAverage,2)}</b><div class="cash-plan-track"><i style="width:${Math.max(1,account.monthlyAverage/maxSelected*100)}%"></i></div></div>`).join('')||'<p class="sub">Select recurring expense accounts below to estimate monthly overhead.</p>';
  const selectedAccountRows=selectedByAvg.map(account=>`<article class="cash-plan-selected-card"><button type="button" class="cash-plan-remove" data-plan-remove="${rptEsc(account.key)}" aria-label="Remove ${rptEsc(account.name)}">×</button><strong>${rptEsc(d.company==='__all'?`${account.company} · `:'')}${rptEsc(account.account_number?`${account.account_number} · `:'')}${rptEsc(account.name)}</strong><small>${account.section==='cogs'?'Direct cost':'Indirect cost'}</small><b>${rptMoney(account.monthlyAverage,2)} <small>/ month</small></b></article>`).join('')||'<p class="sub cash-plan-empty">No recurring accounts selected. Search above to add accounts.</p>';
  const cashRunway=cash==null?'Not entered':target>0?(cash/target).toFixed(1)+' months':'N/A';
  const controls=`<section class="cash-plan-controls"><label class="cash-plan-input">Baseline period<select data-plan-input="baseline">${optionMonths}</select></label><label class="cash-plan-input">Reserve months<select data-plan-input="reserveMonths">${[1,3,6].map(value=>`<option value="${value}" ${+p.reserveMonths===value?'selected':''}>${value} month${value===1?'':'s'}</option>`).join('')}</select></label>${input('buffer','Safety buffer %',p.buffer,{min:0,step:'1'})}</section>`;
  const kpis=rptKpis([['Total income',rptMoney(income,2),`Jan–${MONTHS[n-1]} ${d.year}`],['Total expenses',rptMoney(expense,2),'Selected period'],['Net profit / loss',rptMoney(profit,2),`Margin ${income?(profit/income*100).toFixed(1):'0.0'}%`,profit<0],['Monthly recurring cost',rptMoney(fixedMonthly,2),`${selected.length} mapped accounts`],['Monthly cash target',rptMoney(target,2),'Includes buffer and other obligations'],['Cash reserve target',rptMoney(reserve,2),`${p.reserveMonths} months`],['Contribution margin',contribution==null?'N/A':(contribution*100).toFixed(1)+'%','Sales less direct costs'],['Full operating break-even',breakEven==null?'Not achievable':rptMoney(breakEven,2),'At historical contribution margin']]);
  const charts=`<section class="grid g-2"><article class="card"><div class="card-head"><div><h3>Revenue vs expenditure</h3><p class="sub">Monthly totals · ${rptEsc(d.currency||'company currency')}</p></div></div>${cashPlannerChart(labels,[{name:'Income',values:monthlyIncome,color:'var(--cy)'},{name:'Expenses',values:monthlyExpenses,color:'var(--s3)'}])}</article><article class="card"><div class="card-head"><div><h3>Monthly net profit / loss</h3><p class="sub">Negative months are shown below zero.</p></div></div>${cashPlannerChart(labels,[{name:'Net result',values:monthlyNet,color:'var(--cy)'}])}</article></section>`;
  const costs=`<section class="grid g-2"><article class="card"><div class="card-head"><div><h3>Recurring expense composition</h3><p class="sub">Monthly average for the selected baseline.</p></div></div><div class="cash-plan-costs">${fixedList}</div></article><article class="card"><div class="card-head"><div><h3>Monthly fixed-cost trend</h3><p class="sub">Based on checked recurring accounts.</p></div></div>${cashPlannerChart(labels,[{name:'Mapped recurring costs',values:fixedByMonth.slice(0,n),color:'var(--cy)'}])}</article></section>`;
  const coverageInputs=`<section class="cash-plan-cash-inputs">${input('openingCash','Opening available cash',cash,{min:0,step:'0.01',placeholder:'Enter QAR'})}${input('collections','Expected monthly collections',collections,{min:0,step:'0.01',placeholder:'Enter QAR'})}${input('other','Other monthly cash obligations',p.other,{min:0,step:'0.01'})}</section>`;
  const coverage=`<article class="card cash-coverage-card"><div class="card-head"><div><h3>Cash coverage &amp; reserve planner</h3><p class="sub">Enter available cash, expected collections and other obligations below.</p></div></div>${coverageInputs}${rptKpis([['Minimum monthly target',rptMoney(target,2),'Overhead coverage'],['Collection gap',collections==null?'Not entered':rptMoney(Math.max(0,target-collections),2),'Target less expected collections',true],['Reserve funding gap',cash==null?'Not entered':rptMoney(Math.max(0,reserve-cash),2),'Reserve less available cash'],['Cash runway',cashRunway,'Available cash / monthly target']])}</article>`;
  const mapping=`<article class="card"><div class="card-head"><div><h3>Fixed / recurring expense account mapping</h3><p class="sub">Search and add accounts to include in the monthly overhead estimate. Direct project costs are excluded by default.</p></div></div><div class="cash-plan-picker"><label class="cash-plan-input">Search expense accounts<input type="search" data-plan-account-search placeholder="Type an account name or number" autocomplete="off"></label><div class="cash-plan-suggestions" data-plan-suggestions hidden></div></div><div class="cash-plan-selected">${selectedAccountRows}</div></article>`;
  const methodology=`<article class="card"><h3>Calculation methodology</h3><p class="sub">Recurring cost is the average monthly balance of selected accounts. Minimum cash target is recurring cost plus other obligations, increased by the safety buffer. Reserve target is the monthly target multiplied by selected reserve months. Break-even sales use the historical contribution margin and indirect expenses. This is a planning estimate, not a cash-flow forecast.${d.company==='__all'?' Combined company totals are not converted between currencies.':''}</p></article>`;
  const note=`<div class="cash-plan-note">Planning estimate from posted ledger activity. The selected baseline may include an incomplete month; recurring-account mapping and future collections should be reviewed.</div>`;
  return note+controls+kpis+charts+costs+coverage+mapping+methodology;
}
function renderReportPage(page){
  reportInit(page);
  const r=REPORTS[page];
  let body;
  try { body=r.loading||r.error?rptLoading(page):page==='projects'?projectView(r.data):page==='cashbank'?(S.cashPlanOpen?cashPlannerView():cashBankView(r.data)):agingView(page); }
  catch(err){ console.error('MIS report render failed',page,err); r.loading=false; r.error='The report data arrived but could not be displayed. Try again.'; body=rptLoading(page); }
  $('#view').innerHTML=rptHeader(page)+body;
  bindView();
}
function render(){
  if (ROOT === document) return;
  if (S.page !== 'cashbank') S.cashPlanOpen = false;
  if (S.raw && (!S.entity || !entities().concat('__all').includes(S.entity))) S.entity = defaultEntity();
  applyPrefs(); renderUtil();
  renderSide(); renderSideStatus();
  const v = $('#view');
  for (const k in HOVER) delete HOVER[k];
  CHARTS = {};
  if (['projects','payables','receivables','cashbank'].includes(S.page)){ renderReportPage(S.page); return; }
  if (!S.raw){ v.innerHTML = emptyState(); bindView(); return; }
  let html = '';
  try {
    html = S.page === 'trends' ? pageTrends() : S.page === 'statements' ? pageStatements() : S.page === 'flow' ? pageFlow() : pageOverview();
  } catch (err) { console.error(err); html = `<div class="notice err"><p>This view could not be drawn from the ledger data (${esc(err.message)}). Try another entity or period, or refresh.</p></div>`; }
  v.innerHTML = (S.error ? errorBanner() : '') + html;
  bindView(); bindHovers(v); drawCharts(v);
}
function emptyState(){
  if (S.status === 'syncing' || S.status === 'idle') return `<div class="top"><div class="title"><h1>FINANCIAL OVERVIEW<span class="ar" lang="ar" dir="rtl">النظرة المالية</span></h1><p>Reading the general ledger</p></div></div>
    <div class="grid kpis">${'<div class="skel" style="height:190px"></div>'.repeat(5)}</div><div class="grid g-2-1"><div class="skel" style="height:340px"></div><div class="skel" style="height:340px"></div></div>`;
  return `${S.error ? errorBanner() : ''}<article class="card empty"><h3>The dashboard could not load</h3><p class="sub" style="max-width:62ch">The MIS dashboard reads the general ledger of the companies you can access. Refresh to try again, or ask your administrator for an Accounts role if the problem is access.</p><button type="button" class="btn primary" id="emptySync">${ICON.sync}Try again</button></article>`;
}
function errorBanner(){
  const e = S.error; if (!e) return '';
  const act = e.action ? `<button type="button" class="btn" id="errAct">${esc(e.action)}</button>` : '';
  return `<div class="notice err" role="alert"><p>${esc(e.msg)}</p>${act}</div>`;
}
function bindView(){
  const v = $('#view');
  v.querySelectorAll('[data-ttab]').forEach(b => b.onclick = () => { S.trendsTab = b.dataset.ttab; render(); });
  v.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { S.stmtTab = b.dataset.stab; render(); });
  v.querySelectorAll('[data-fmode]').forEach(b => b.onclick = () => { S.flowMode = b.dataset.fmode; render(); });
  v.querySelectorAll('[data-bridge]').forEach(b => b.onclick = () => { S.bridge = b.dataset.bridge; render(); });
  const on = (id, fn) => { const el = $('#'+id, v); if (el) el.onclick = fn; };
  on('closeBridge', () => { S.bridgeOpen = false; render(); });
  on('openBridge', () => { S.bridgeOpen = true; render(); });
  on('wideBridge', () => { S.bridgeWide = !S.bridgeWide; render(); });
  on('emptySync', () => sync(true));
  on('errAct', () => { if (S.error && S.error.fn) S.error.fn(); });
  on('csvBtn', exportCSV);
  v.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q;
    if (q === 'custom'){ const p = period(); S.custom = {from:p.from, to:p.to}; S.period = 'custom'; render(); const f = $('#dFrom'); if (f) f.focus(); return; }
    S.period = q; render(); });
  const df = $('#dFrom', v), dt = $('#dTo', v);
  const applyRange = () => { if (!df.value || !dt.value) return; let a = df.value, b = dt.value; if (a > b) [a, b] = [b, a]; S.custom = {from:a, to:b}; S.period = 'custom'; render(); };
  if (df) df.onchange = applyRange; if (dt) dt.onchange = applyRange;
  const es = $('#entSel', v); if (es) es.onchange = () => { S.entity = es.value; if (['projects','payables','receivables','cashbank'].includes(S.page)){ REPORTS[S.page].key=''; REPORTS[S.page].data=null; } if(S.page==='projects')REPORTS.projects.projectCode='all'; render(); };
  v.querySelectorAll('[data-report-tab]').forEach(b => b.onclick = () => { S.reportTab[S.page] = b.dataset.reportTab; render(); });
  const projectFilter=v.querySelector('[data-project-filter]'); if(projectFilter) projectFilter.onchange=()=>{REPORTS.projects.projectCode=projectFilter.value;render();};
  const openPlanner=v.querySelector('[data-cash-plan-open]'); if(openPlanner)openPlanner.onclick=()=>{S.cashPlanOpen=true;render();};
  const closePlanner=v.querySelector('[data-cash-plan-close]'); if(closePlanner)closePlanner.onclick=()=>{S.cashPlanOpen=false;render();};
  const printPlanner=v.querySelector('[data-cash-plan-print]'); if(printPlanner)printPlanner.onclick=()=>window.print();
  const retryPlanner=v.querySelector('[data-cash-plan-retry]'); if(retryPlanner)retryPlanner.onclick=()=>{CASH_PLANNER.key='';CASH_PLANNER.data=null;CASH_PLANNER.error=null;render();};
  v.querySelectorAll('[data-plan-input]').forEach(input=>input.onchange=()=>{
    const key=input.dataset.planInput;
    if(key==='baseline'||key==='reserveMonths')CASH_PLANNER[key]=parseInt(input.value,10)||1;
    else{CASH_PLANNER[key]=input.value===''?null:(parseFloat(input.value)||0);if(key==='openingCash')CASH_PLANNER.openingCashManual=true;}
    saveCashPlannerPrefs();render();
  });
  const accountSearch=v.querySelector('[data-plan-account-search]'),accountSuggestions=v.querySelector('[data-plan-suggestions]');
  if(accountSearch&&accountSuggestions){
    const drawSuggestions=()=>{
      const term=accountSearch.value.trim().toLowerCase(),plan=CASH_PLANNER.data,n=Math.max(1,Math.min(12,+CASH_PLANNER.baseline||1));
      const matches=(plan.accounts||[]).filter(account=>!cashPlannerSelected(account)&&[account.name,account.account_number,account.company].some(value=>String(value||'').toLowerCase().includes(term))).sort((a,b)=>{
        const avg=x=>x.monthly.slice(0,n).reduce((sum,value)=>sum+(+value||0),0)/n;
        return avg(b)-avg(a);
      }).slice(0,12);
      accountSuggestions.innerHTML=matches.length?matches.map(account=>{
        const average=account.monthly.slice(0,n).reduce((sum,value)=>sum+(+value||0),0)/n;
        const name=(plan.company==='__all'?`${account.company} · `:'')+(account.account_number?`${account.account_number} · `:'')+account.name;
        return `<button type="button" class="cash-plan-option" data-plan-add="${rptEsc(account.key)}"><span>${rptEsc(name)}</span><small>${account.section==='cogs'?'Direct cost':'Indirect cost'} · ${rptMoney(average,2)} / month</small></button>`;
      }).join(''):'<div class="cash-plan-no-match">No matching expense accounts.</div>';
      accountSuggestions.hidden=false;
      accountSuggestions.querySelectorAll('[data-plan-add]').forEach(button=>button.onclick=()=>{CASH_PLANNER.included[button.dataset.planAdd]=true;saveCashPlannerPrefs();render();});
    };
    accountSearch.oninput=drawSuggestions;
    accountSearch.onfocus=drawSuggestions;
    accountSearch.onblur=()=>setTimeout(()=>{accountSuggestions.hidden=true;},120);
  }
  v.querySelectorAll('[data-plan-remove]').forEach(button=>button.onclick=()=>{CASH_PLANNER.included[button.dataset.planRemove]=false;saveCashPlannerPrefs();render();});
  v.querySelectorAll('[data-report-date]').forEach(input => input.onchange = () => {
    const r = REPORTS[S.page]; r[input.dataset.reportDate] = input.value || reportToday();
    if (S.page==='projects' && r.from && r.to && r.from > r.to) [r.from,r.to]=[r.to,r.from];
    r.key=''; r.data=null; render();
  });
  v.querySelectorAll('[data-report-search]').forEach(input => input.oninput = () => {
    const r=REPORTS[S.page], pos=input.selectionStart; r.search=input.value; render();
    const next=v.querySelector('[data-report-search]'); if(next){next.focus();next.setSelectionRange(pos,pos);}
  });
  v.querySelectorAll('[data-rpt-sort]').forEach(th => th.onclick = () => {
    const r=REPORTS[S.page], key=th.dataset.rptSort;
    r.sort=[key,r.sort[0]===key?!r.sort[1]:false]; render();
  });
  v.querySelectorAll('[data-project-open]').forEach(row => row.onclick = () => { const r=REPORTS.projects; r.open[row.dataset.projectOpen]=!r.open[row.dataset.projectOpen]; render(); });
  v.querySelectorAll('[data-project-tree]').forEach(button=>button.onclick=event=>{event.stopPropagation();const key=`${button.dataset.projectTree}|${button.dataset.treeType}`,r=REPORTS.projects;r.open[key]=!r.open[key];render();});
  const retry=v.querySelector('[data-report-retry]'); if(retry) retry.onclick=()=>{REPORTS[S.page].key='';REPORTS[S.page].data=null;render();};
}

/* ---------- CSV export ---------- */
function exportCSV(){
  const p = period(), e = S.entity; let rows, name;
  const q = s => '"' + String(s).replace(/"/g,'""') + '"';
  if (S.stmtTab === 'bs'){
    const b = bsOf(e); const keys = [['Cash and bank','cash'],['Trade receivables','ar'],['Due from related parties','rp_rec'],['Inventory','inv'],['Other current assets','oca'],['Total current assets','ca'],['PPE cost','ppe'],['Accumulated depreciation','accdep'],['Other non-current assets','onca'],['Total assets','ta'],['Trade payables','ap'],['Due to related parties','rp_pay'],['Credit cards','cc'],['Accruals and other','ocl'],['Total current liabilities','cl'],['Loans and borrowings','loans'],['End-of-service benefits','eosb'],['Total liabilities','tl'],['Share capital','cap'],['Partner current accounts','pca'],['Retained earnings','re'],['Unclosed profit/(loss)','pl'],['Total equity','eq']];
    rows = [['Line item', S.raw.asof, `${S.raw.py}-12-31`], ...keys.map(([l,k]) => [l, Math.round(b[1][k]), Math.round(b[0][k])])];
    name = `balance-sheet-${entName(e)}-${S.raw.asof}.csv`;
  } else {
    const cur = curA(e), prev = prevA(e);
    rows = [['Line item', p.label, p.cmp || ''], ...plRows(cur, prev).filter(r => !r.sec).map(r => [r.label, Math.round(r.c), r.pv==null?'':Math.round(r.pv)])];
    name = `pl-${entName(e)}-${p.from}-to-${p.to}.csv`;
  }
  const csv = '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  const a = document.createElement('a'); a.href = url; a.download = name.replace(/[^A-Za-z0-9._-]+/g,'-');
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- data from the MIS DASHBOARD API ---------- */
function errorFor(err){
  const r = err || {}; const type = r.exc_type || (r.exc && String(r.exc).match(/frappe\.exceptions\.(\w+)/) || [])[1];
  if (type === 'PermissionError') return {msg:'You do not have access to the MIS dashboard. Ask your administrator for an Accounts role and access to the companies you need.'};
  if (r.status === 0 || r.statusText === 'timeout') return {msg:'The server did not respond. Check your connection and try again.', action:'Try again', fn:() => sync(true)};
  return {msg:'The ledger figures could not be loaded. Try again; if it keeps failing, check the Error Log in ERPNext.', action:'Try again', fn:() => sync(true)};
}
let syncing = false;
function sync(force=false){
  if (syncing) return; syncing = true;
  S.status = 'syncing'; S.error = null; render();
  frappe.call({method: API, args: {refresh: force ? 1 : 0}, freeze: false,
    callback: r => {
      const data = r && r.message;
      if (!data || !data.pl || !data.bs || !data.asof){ S.status = 'error'; S.error = {msg:'The server returned incomplete ledger data.', action:'Try again', fn:() => sync(true)}; }
      else { S.raw = data; S.source = 'live'; S.syncedAt = Date.now(); S.status = 'ok'; }
      syncing = false; render();
    },
    error: r => { S.status = 'error'; S.error = errorFor(r); syncing = false; render(); }
  });
}

/* ---------- mount inside the Frappe page ---------- */
function shell(){
  return `<div class="app">
  <aside class="side" aria-label="Dashboard navigation">
    <div class="logo" aria-label="MIS DASHBOARD">MIS DASHBOARD</div>
    <nav class="nav" id="nav" aria-label="Finance views"></nav>
    <div class="ent-block"><h2>Entity</h2><div class="ents" id="ents"></div></div>
    <div class="sync" id="sync" aria-live="polite"></div>
  </aside>
  <main class="main"><div class="toolbar" id="util"></div><div class="wrap" id="view"></div></main>
</div>
<div class="tip" id="tip" role="tooltip"></div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}
function loadFonts(){
  if (document.getElementById('tfd-fonts')) return;
  const l = document.createElement('link'); l.id = 'tfd-fonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&family=Tajawal:wght@500;700&display=swap';
  document.head.appendChild(l);
}
function routePage(){
  const r = frappe.get_route() || [];
  return r[0] === ROUTE && PAGES[r[1]] ? r[1] : 'overview';
}
function mount(page, wrapper){
  loadFonts();
  ROOT = document.createElement('div'); ROOT.className = 'tfd';
  ROOT.innerHTML = shell();
  page.main.get(0).appendChild(ROOT);
  loadPrefs();
  S.page = routePage();
  ROOT.addEventListener('click', e => {
    const link = e.target.closest('a[data-route]');
    if (link){ e.preventDefault(); e.stopPropagation(); const k = link.dataset.route; if (k !== S.page){ S.page = k; render(); window.scrollTo(0,0); } frappe.set_route(ROUTE, k); return; }
    const ent = e.target.closest('[data-ent]'); if (ent){ S.entity = ent.dataset.ent; if (['projects','payables','receivables','cashbank'].includes(S.page)){ REPORTS[S.page].key=''; REPORTS[S.page].data=null; } if(S.page==='projects')REPORTS.projects.projectCode='all'; render(); }
    if (e.target.closest('#syncBtn') || e.target.closest('#tbSync')) sync(true);
    if (e.target.closest('#sideBtn')) setSide(!S.sideHidden);
    const th = e.target.closest('[data-theme-set]'); if (th){ S.theme = th.dataset.themeSet; savePrefs(); render(); }
    if (e.target.closest('#fsBtn')) toggleFS();
  });
  const onFS = () => { S.fs = fsElement() === ROOT; if (!S.fs && S.fsHidSide){ S.sideHidden = false; S.fsHidSide = false; } render(); };
  document.addEventListener('fullscreenchange', onFS); document.addEventListener('webkitfullscreenchange', onFS);
  let lastW = 0, rt;
  if (window.ResizeObserver) new ResizeObserver(en => { const w = Math.round(en[0].contentRect.width); if (w === lastW) return; lastW = w; clearTimeout(rt); rt = setTimeout(() => drawCharts($('#view')), 90); }).observe($('#view'));
  if (frappe.router && frappe.router.on) frappe.router.on('change', () => { const r = frappe.get_route() || []; if (r[0] !== ROUTE) return; const k = routePage(); if (k !== S.page){ S.page = k; render(); } });
  render();
  sync(false);
}
function show(){ const k = routePage(); if (k !== S.page){ S.page = k; render(); } }

return { mount: mount, show: show };
})();

frappe.pages['mis-dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('MIS DASHBOARD'),
		single_column: true,
	});
	hrmscustomization.mis_dashboard.mount(page, wrapper);
};

frappe.pages['mis-dashboard'].on_page_show = function () {
	hrmscustomization.mis_dashboard.show();
};
