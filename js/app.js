/* Quadra — budget a base zero. Tutti i dati restano sul dispositivo (localStorage).
   Importi sempre in centesimi (interi). Date come 'AAAA-MM-GG' in ora locale. */
{
const KEY = 'quadra.v1';
const $ = s => document.querySelector(s);
const main = $('#main');

/* ---------- utilità ---------- */
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const eur = c => {
  const a = Math.abs(Math.round(c)), int = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (c < 0 ? '-' : '') + int + ',' + pad(a % 100) + '\u00a0€';
};
const fmtIn = c => c ? (c / 100).toFixed(2).replace('.', ',') : '';
function parseNum(s) {
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
/* Importo in centesimi. Accetta anche calcoli: 120+35,50 · 300/3 · (40+10)*2.
   Con base (l'importo già presente) un operatore iniziale lavora su quello: "+50" aggiunge 50. */
function parseAmt(s, base) {
  s = String(s ?? '').replace(/[\s€]/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!s) return 0;
  if (base != null && /^[+\-*/]/.test(s)) s = '(' + base / 100 + ')' + s;
  const tk = s.match(/\d[\d.,]*|[+\-*/()]/g) || [];
  if (tk.join('') !== s) return NaN;
  let i = 0;
  const expr = () => { let v = term(); while (tk[i] === '+' || tk[i] === '-') v = tk[i++] === '+' ? v + term() : v - term(); return v; };
  const term = () => { let v = fact(); while (tk[i] === '*' || tk[i] === '/') v = tk[i++] === '*' ? v * fact() : v / fact(); return v; };
  const fact = () => {
    const x = tk[i++];
    if (x === '-') return -fact();
    if (x === '+') return fact();
    if (x === '(') { const v = expr(); if (tk[i++] !== ')') return NaN; return v; }
    return x == null ? NaN : parseNum(x);
  };
  const v = expr();
  return i === tk.length && Number.isFinite(v) ? Math.round(v * 100) : NaN;
}
const OPS = `<div class="ops">${[['+', 'Più'], ['−', 'Meno'], ['×', 'Per'], ['÷', 'Diviso']].map(([o, l]) =>
  `<button type="button" data-op="${o}" aria-label="${l}">${o}</button>`).join('')}<span class="calc" aria-live="polite"></span></div>`;
/* Tasti + − × ÷ sotto un campo importo (la tastiera numerica di iPhone non li ha) e anteprima del risultato. */
function wireCalc(s, inp, base) {
  const out = s.querySelector('.calc');
  const upd = () => {
    const v = inp.value.trim();
    if (!/[+\-−*×/÷]/.test(v.replace(/^-/, ''))) { out.textContent = ''; return; }
    const r = parseAmt(v, base);
    out.textContent = Number.isNaN(r) ? '…' : '= ' + eur(r);
  };
  inp.addEventListener('input', upd);
  s.querySelectorAll('.ops [data-op]').forEach(b => {
    b.addEventListener('pointerdown', e => e.preventDefault());
    b.onclick = () => { inp.value = inp.value.replace(/[+\-−×÷*/]$/, '') + b.dataset.op; inp.focus(); upd(); };
  });
  upd();
  return upd;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthOf = d => d.slice(0, 7);
function addMonth(m, k) {
  let [y, mm] = m.split('-').map(Number);
  mm += k;
  while (mm > 12) { mm -= 12; y++; }
  while (mm < 1) { mm += 12; y--; }
  return `${y}-${pad(mm)}`;
}
const MESI = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const mLabel = m => MESI[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const dLabel = d => { const [y, m, g] = d.split('-'); return `${+g} ${MESI[+m - 1].slice(0, 3).toLowerCase()}${y === today().slice(0, 4) ? '' : ' ' + y}`; };
const byOrder = a => [...a].sort((x, y) => x.order - y.order);

/* ---------- dati ---------- */
const TYPES = {
  corrente: ['Conto corrente', 'cash'], risparmi: ['Conto risparmio', 'cash'], contanti: ['Contanti', 'cash'],
  carta: ['Carta di credito', 'credit'], prestito: ['Mutuo o prestito', 'loan'],
  investimento: ['Investimenti', 'track'], bene: ['Bene (casa, auto, moto…)', 'track']
};
const AGROUPS = {cash: 'Liquidità', credit: 'Carte di credito', loan: 'Mutui e prestiti', track: 'Patrimonio fuori budget'};
const tName = k => TYPES[k]?.[0] || k;
const aGroup = a => TYPES[a.type]?.[1] || 'cash';
const onBudget = a => ['cash', 'credit'].includes(aGroup(a));
const onBudgetId = id => { const a = S.accounts.find(x => x.id === id); return a ? onBudget(a) : false; };
const ICON = {
  cash: '<rect x="3" y="7" width="18" height="11" rx="2"/><circle cx="12" cy="12.5" r="2.5"/>',
  credit: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  loan: '<path d="M4 6l6 7 4-3 6 8"/><path d="M4 19h16"/>',
  track: '<path d="M4 17l6-7 4 3 6-8"/><path d="M4 19h16"/>'
};
const aIcon = g => `<span class="aic ${g}"><svg viewBox="0 0 24 24">${ICON[g]}</svg></span>`;
const DEFAULT = [
  ['Spese fisse', ['Affitto o mutuo', 'Bollette', 'Internet e telefono', 'Assicurazioni']],
  ['Vita quotidiana', ['Spesa', 'Trasporti', 'Salute', 'Casa e manutenzione']],
  ['Svago', ['Ristoranti', 'Abbonamenti', 'Hobby', 'Regali']],
  ['Risparmi e obiettivi', ['Fondo emergenza', 'Vacanze', 'Spese annuali']]
];
function blank() {
  const groups = [], categories = [];
  DEFAULT.forEach(([g, cs], i) => {
    const gid = uid();
    groups.push({id: gid, name: g, order: i});
    cs.forEach((c, j) => categories.push({id: uid(), groupId: gid, name: c, order: j, hidden: false}));
  });
  return {version: 1, accounts: [], groups, categories, assigned: {}, tx: [], rec: [], prefs: {compact: false, collapsed: {}}};
}
function valid(d) { return d && d.version === 1 && ['accounts', 'groups', 'categories', 'tx'].every(k => Array.isArray(d[k])) && typeof d.assigned === 'object'; }
const migrate = d => { d.rec ??= []; d.prefs ??= {compact: false, collapsed: {}}; d.prefs.collapsed ??= {}; return d; };
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (valid(d)) return migrate(d); } catch (e) {}
  return blank();
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Non riesco a salvare sul dispositivo'); }
}
const snapshot = () => JSON.stringify(S);
const restore = snap => () => { S = JSON.parse(snap); save(); render(); };

const accName = id => S.accounts.find(a => a.id === id)?.name || 'Conto eliminato';
const catName = id => id === 'ready' ? 'Da assegnare' : (S.categories.find(c => c.id === id)?.name || 'Senza categoria');
const balance = id => S.tx.reduce((s, t) => t.acc === id ? s + t.amount : s, 0);

/* ---------- calcolo del budget ----------
   Disponibile(cat, mese) = riporto + assegnato + attività del mese.
   Il riporto è il disponibile positivo del mese prima. Uno sforamento (disponibile negativo)
   non si riporta sulla categoria: viene tolto da "Da assegnare" del mese successivo.
   Da assegnare(mese) = entrate fino al mese − tutto l'assegnato (anche mesi futuri) − sforamenti dei mesi precedenti. */
function compute(month) {
  let first = month;
  const act = {}, inc = {};
  for (const t of S.tx) {
    const m = monthOf(t.date);
    if (m < first) first = m;
    if ((t.transfer && !t.cat) || !onBudgetId(t.acc)) continue;
    if (t.cat === 'ready') inc[m] = (inc[m] || 0) + t.amount;
    else if (t.cat) { act[m] ??= {}; act[m][t.cat] = (act[m][t.cat] || 0) + t.amount; }
  }
  for (const m in S.assigned) if (m < first) first = m;
  const carry = {};
  let income = 0, overspent = 0, cats = {};
  for (let m = first; m <= month; m = addMonth(m, 1)) {
    income += inc[m] || 0;
    cats = {};
    for (const c of S.categories) {
      const a = S.assigned[m]?.[c.id] || 0, ac = act[m]?.[c.id] || 0, cr = carry[c.id] || 0;
      cats[c.id] = {carry: cr, assigned: a, activity: ac, avail: cr + a + ac};
    }
    if (m === month) break;
    for (const id in cats) {
      const av = cats[id].avail;
      carry[id] = Math.max(av, 0);
      if (av < 0) overspent -= av;
    }
  }
  let assignedAll = 0;
  for (const m in S.assigned) for (const id in S.assigned[m]) assignedAll += S.assigned[m][id];
  return {cats, rta: income - assignedAll - overspent};
}

/* ---------- interfaccia di base ---------- */
const V = {rMonth: monthOf(today()), rAll: false, tab: 'budget', acc: null, manage: false, month: monthOf(today()), q: '', qAcc: '', limit: 200};
function go(tab) { V.tab = tab; V.acc = null; V.manage = false; render(); main.scrollTop = 0; }
function render() {
  main.innerHTML = V.tab === 'budget' ? vBudget()
    : V.tab === 'conti' ? (V.acc ? vRegister() : vAccounts())
    : V.tab === 'spese' ? vSpese()
    : V.tab === 'ricorrenti' ? vRecurring()
    : V.tab === 'report' ? vReport()
    : V.manage ? vManage() : vMore();
  document.querySelectorAll('.tab [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === V.tab));
  const n = pending().length, rb = $('.tab [data-tab=ricorrenti]');
  rb.dataset.badge = n || ''; rb.classList.toggle('has-badge', n > 0);
}

function sheet(html, mount) {
  closeSheet();
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  ov.addEventListener('click', e => { if (e.target === ov) closeSheet(); });
  document.body.appendChild(ov);
  mount?.(ov.querySelector('.sheet'));
}
function closeSheet() { document.querySelectorAll('.ov').forEach(o => o.remove()); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function ask(title, text, okLabel, fn) {
  sheet(`<h2>${esc(title)}</h2>${text ? `<p class="help">${esc(text)}</p>` : ''}
    <div class="row2"><button class="btn" id="q-no">Annulla</button><button class="btn pri" id="q-ok">${esc(okLabel)}</button></div>`,
  s => { s.querySelector('#q-no').onclick = closeSheet; s.querySelector('#q-ok').onclick = () => { closeSheet(); fn(); }; });
}

let toastTimer;
function toast(msg, undo, label = 'Annulla', ms) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button id="undo">${esc(label)}</button>` : ''}`;
  t.classList.add('on');
  if (undo) t.querySelector('#undo').onclick = () => { undo(); t.classList.remove('on'); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms || (undo ? 6000 : 2500));
}

/* ---------- Budget ---------- */
const LOGO = `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="24" fill="var(--terra)"/>
<rect x="20" y="20" width="27" height="27" rx="7" fill="#fbf5ea"/><rect x="53" y="20" width="27" height="27" rx="7" fill="#fbf5ea"/>
<rect x="20" y="53" width="27" height="27" rx="7" fill="#fbf5ea"/><rect x="55.5" y="55.5" width="22" height="22" rx="5" fill="none" stroke="#fbf5ea" stroke-width="5"/></svg>`;

let RS = {up: {}};
function vBudget() {
  if (!S.accounts.length) return `<div class="welcome">${LOGO}<h2>Benvenuto in Quadra</h2>
    <p>Ogni euro ha un compito. Aggiungi il tuo primo conto con il saldo di oggi: quei soldi finiscono in "Da assegnare" e li distribuisci tra le categorie.</p>
    <button class="btn pri wide" data-act="addAcc">Aggiungi il primo conto</button>
    <button class="btn wide" data-act="sample">Prova con dati di esempio</button></div>`;
  const {cats, rta} = compute(V.month);
  const cls = rta < 0 ? 'neg' : rta === 0 ? 'zero' : 'pos';
  const hint = rta > 0 ? 'Dai un compito a questi euro: tocca una categoria per assegnarli.'
    : rta === 0 ? 'Tutto assegnato: ogni euro ha un compito.'
    : 'Hai assegnato più di quanto hai. Tocca qui per scegliere da dove toglierli.';
  RS = recSummary(V.month, cats);
  const P = S.prefs;
  const groups = byOrder(S.groups).map(g => {
    const cs = byOrder(S.categories.filter(c => c.groupId === g.id && (!c.hidden || cats[c.id].avail)));
    if (!cs.length) return '';
    const tot = cs.reduce((s, c) => s + cats[c.id].avail, 0), ta = cs.reduce((s, c) => s + cats[c.id].assigned, 0);
    const shut = P.collapsed[g.id];
    return `<section class="grp"><button class="gh2${shut ? ' shut' : ''}" data-act="fold" data-id="${g.id}" aria-expanded="${!shut}">
      <span class="gname"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>${esc(g.name)}</span>
      <span class="gcol"><small>Assegnati</small>${eur(ta)}</span><span class="gcol"><small>Disponibili</small>${eur(tot)}</span></button>
      ${shut ? '' : `<div class="env${P.compact ? ' compact' : ''}">${cs.map(c => P.compact ? catRowC(c, cats[c.id]) : catRow(c, cats[c.id])).join('')}</div>`}</section>`;
  }).join('');
  const pend = V.month === monthOf(today()) ? pending().length : 0;
  const card = `<small>Da assegnare</small><b>${eur(rta)}</b><p>${hint}</p>${RS.total ? `<span class="rem">Ricorrenti del mese: ${eur(RS.total)} · coperti ${eur(RS.covered)}
    <span class="bar"><span style="width:${Math.min(100, RS.covered / RS.total * 100)}%"></span></span></span>` : ''}`;
  const now = monthOf(today());
  return `<header class="hd bh">
    <button class="mini ic" data-act="toggleView" aria-label="${P.compact ? 'Vista dettagliata' : 'Vista compatta'}"><svg viewBox="0 0 24 24">${P.compact
      ? '<rect x="4" y="5" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/>' : '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>'}</svg></button>
    <div class="mon"><button data-act="prevM" aria-label="Mese precedente">‹</button><span>${mLabel(V.month)}</span>
    <button data-act="nextM" aria-label="Mese successivo">›</button></div>
    <button class="mini ic" data-act="settings" aria-label="Impostazioni"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button></header>
    ${V.month !== now ? `<button class="today" data-act="today">Torna a ${mLabel(now).toLowerCase()}</button>` : ''}
    ${rta < 0 ? `<button class="tba neg" data-act="fixRta">${card}</button>` : `<div class="tba ${cls}">${card}</div>`}
    ${pend ? `<button class="banner" data-act="goRec"><span>${pend === 1 ? '1 ricorrente da confermare' : pend + ' ricorrenti da confermare'}</span><span class="chev">›</span></button>` : ''}${groups}`;
}
function catRowC(c, d) {
  const ti = targetInfo(c, d, V.month);
  const recNeed = Math.max(0, (RS.up[c.id] || 0) - Math.max(0, d.avail));
  const cls = d.avail < 0 ? 'bad' : ti?.rem || recNeed ? 'warn' : d.avail > 0 ? 'ok' : 'zero';
  return `<button class="cat crow" data-act="cat" data-id="${c.id}"><span class="nm">${esc(c.name)}</span>
    <span class="ca">${eur(d.assigned)}</span><span><span class="pill ${cls}">${eur(d.avail)}</span></span></button>`;
}

/* Obiettivi: "X € ogni mese" oppure "X € entro un mese". Restituisce quanto serve questo mese. */
const monthsBetween = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5)) - (+a.slice(0, 4) * 12 + +a.slice(5));
const mShort = m => MESI[+m.slice(5) - 1].toLowerCase() + ' ' + m.slice(0, 4);
function targetInfo(c, d, month) {
  const t = c.target;
  if (!t) return null;
  if (t.type === 'month') {
    const rem = Math.max(0, t.amount - d.assigned);
    return {rem, need: t.amount, text: rem ? `Servono ancora ${eur(rem)} questo mese` : `Obiettivo del mese coperto · ${eur(t.amount)}`};
  }
  const left = monthsBetween(month, t.by) + 1;
  if (d.avail >= t.amount) return {rem: 0, need: 0, pct: 100, text: `Obiettivo raggiunto · ${eur(t.amount)} entro ${mShort(t.by)}`};
  if (left <= 0) return {rem: 0, need: 0, pct: Math.max(0, d.avail) / t.amount * 100, text: `Scadenza passata · mancano ${eur(t.amount - d.avail)}`};
  const need = Math.max(0, Math.ceil((t.amount - d.carry) / left));
  const rem = Math.max(0, need - d.assigned);
  return {rem, need, pct: Math.max(0, d.avail) / t.amount * 100,
    text: rem ? `Servono ${eur(rem)} questo mese per avere ${eur(t.amount)} entro ${mShort(t.by)}`
      : `In linea per ${eur(t.amount)} entro ${mShort(t.by)}`};
}
function catRow(c, d) {
  const spent = Math.max(0, -d.activity);
  const base = d.carry + d.assigned;
  const ti = targetInfo(c, d, V.month);
  let pct = base > 0 ? Math.min(100, spent / base * 100) : spent ? 100 : 0;
  if (ti?.pct !== undefined && !spent) pct = Math.min(100, ti.pct);
  const recNeed = Math.max(0, (RS.up[c.id] || 0) - Math.max(0, d.avail));
  const cls = d.avail < 0 ? 'bad' : ti?.rem || recNeed ? 'warn' : d.avail > 0 ? 'ok' : 'zero';
  return `<button class="cat" data-act="cat" data-id="${c.id}">
    <span class="r1"><span class="nm">${esc(c.name)}</span><span class="pill ${cls}">${eur(d.avail)}</span></span>
    <span class="trk"><span class="${d.avail < 0 ? 'over' : ti?.rem ? 'part' : ''}" style="width:${pct}%"></span></span>
    ${d.avail < 0 ? `<span class="note bad-t">Sforato di ${eur(-d.avail)}: tocca per coprirlo</span>`
      : recNeed ? `<span class="note">Mancano ${eur(recNeed)} per le ricorrenti del mese</span>`
      : ti ? `<span class="note ${ti.rem ? '' : 'ok-t'}">${ti.text}</span>` : ''}
    <span class="r2"><span>Assegnati ${eur(d.assigned)}</span><span>Spesi ${eur(spent)}</span></span></button>`;
}

function addAssigned(month, id, delta) {
  S.assigned[month] ??= {};
  const v = (S.assigned[month][id] || 0) + delta;
  if (v) S.assigned[month][id] = v; else delete S.assigned[month][id];
  if (!Object.keys(S.assigned[month]).length) delete S.assigned[month];
}

/* Chiede da dove prendere i soldi mancanti.
   target = id di una categoria sforata, oppure null per un "Da assegnare" negativo. */
function coverSheet(month, target, need, title) {
  const {cats, rta} = compute(month);
  const srcs = S.categories.filter(c => c.id !== target && cats[c.id].avail > 0)
    .sort((a, b) => cats[b.id].avail - cats[a.id].avail);
  const rows = [];
  if (target && rta > 0) rows.push(['ready', 'Da assegnare', rta]);
  srcs.forEach(c => rows.push([c.id, c.name, cats[c.id].avail]));
  const tName = target ? catName(target) : 'Da assegnare';
  sheet(`<h2>${esc(title || `Copri ${eur(need)}`)}</h2>
    <p class="sub">${target ? `${esc(tName)} è sforata di ${eur(need)}` : `Hai assegnato ${eur(need)} più di quanto hai`}. Da dove prendi i soldi?</p>
    ${rows.length ? `<div class="env">${rows.map(([id, n, av]) => `<button class="li" data-src="${id}">
      <span><span class="nm">${esc(n)}</span><small>Disponibili ${eur(av)}</small></span>
      <span class="pill ok">prendi ${eur(Math.min(need, av))}</span></button>`).join('')}</div>`
      : '<div class="empty"><p>Nessuna categoria ha soldi disponibili questo mese.</p></div>'}
    <button class="btn wide" id="cv-later">Più tardi</button>
    ${target ? '<button class="btn wide" id="cv-open">Apri la categoria</button>' : ''}`, s => {
    s.querySelector('#cv-later').onclick = closeSheet;
    if (target) s.querySelector('#cv-open').onclick = () => assignSheet(target);
    s.querySelectorAll('[data-src]').forEach(b => b.onclick = () => {
      const id = b.dataset.src, av = rows.find(r => r[0] === id)[2], x = Math.min(need, av);
      if (id !== 'ready') addAssigned(month, id, -x);
      if (target) addAssigned(month, target, x);
      save(); closeSheet(); render();
      toast(`Spostati ${eur(x)} da ${id === 'ready' ? 'Da assegnare' : catName(id)}`);
      if (x < need) coverSheet(month, target, need - x);
    });
  });
}

const recNeedOf = (id, d) => Math.max(0, (recSummary(V.month, compute(V.month).cats).up[id] || 0) - Math.max(0, d.avail));
function assignSheet(id) {
  const c = S.categories.find(x => x.id === id);
  const d = compute(V.month).cats[id];
  const p = compute(addMonth(V.month, -1)).cats[id];
  const lastSpent = Math.max(0, -p.activity);
  const ti = targetInfo(c, d, V.month);
  const t = c.target;
  sheet(`<h2>${esc(c.name)}</h2><p class="sub">${mLabel(V.month)}</p>
    <dl class="kv"><dt>Riportato dal mese prima</dt><dd>${eur(d.carry)}</dd><dt>Spesi questo mese</dt><dd>${eur(Math.max(0, -d.activity))}</dd>
    <dt>Disponibile</dt><dd class="${d.avail < 0 ? 'amt neg' : ''}">${eur(d.avail)}</dd></dl>
    ${d.avail < 0 ? `<button class="btn pri wide" id="a-cover">Copri lo sforamento di ${eur(-d.avail)}</button>` : ''}
    <label for="asg">Assegnato in ${MESI[+V.month.slice(5) - 1].toLowerCase()}</label>
    <input id="asg" class="big" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${fmtIn(d.assigned)}">
    ${OPS}<p class="help">Puoi fare i calcoli: aggiungi «+50» dopo l'importo per assegnare 50 € in più.</p>
    <div class="chips">
      ${ti?.rem ? `<button data-v="${d.assigned + ti.rem}">Assegna quanto serve · ${eur(ti.rem)}</button>` : ''}
      ${recNeedOf(id, d) ? `<button data-v="${d.assigned + recNeedOf(id, d)}">Copri le ricorrenti · ${eur(recNeedOf(id, d))}</button>` : ''}
      <button data-v="${p.assigned}">Come il mese scorso · ${eur(p.assigned)}</button>
      <button data-v="${lastSpent}">Speso il mese scorso · ${eur(lastSpent)}</button>
      <button data-v="0">Azzera</button></div>
    <p class="err" id="a-err"></p>
    <button class="btn pri wide" id="a-save">Salva</button>
    <div class="goal"><div><b>Obiettivo</b><small>${t ? esc(t.type === 'month' ? `${eur(t.amount)} ogni mese` : `${eur(t.amount)} entro ${mShort(t.by)}`)
      : 'Per una spesa futura: quanto ti serve e entro quando'}</small></div>
      <button class="mini" id="a-goal">${t ? 'Modifica' : 'Imposta'}</button></div>`, s => {
    const inp = s.querySelector('#asg');
    const upd = wireCalc(s, inp, d.assigned);
    s.querySelectorAll('.chips button').forEach(b => b.onclick = () => { inp.value = fmtIn(+b.dataset.v); inp.focus(); upd(); });
    s.querySelector('#a-goal').onclick = () => targetSheet(c);
    if (d.avail < 0) s.querySelector('#a-cover').onclick = () => coverSheet(V.month, id, -d.avail);
    s.querySelector('#a-save').onclick = () => {
      const v = parseAmt(inp.value, d.assigned);
      if (Number.isNaN(v)) { s.querySelector('#a-err').textContent = 'Non riesco a calcolarlo: controlla l\'importo, per esempio 120,50+30'; return; }
      if (v < 0) { s.querySelector('#a-err').textContent = 'Il risultato è negativo: l\'assegnato non può scendere sotto zero'; return; }
      addAssigned(V.month, id, v - d.assigned);
      save(); closeSheet(); render();
      const r = compute(V.month).rta;
      if (v > d.assigned && r < 0) coverSheet(V.month, null, -r, 'Non hai abbastanza da assegnare');
    };
  });
}

function targetSheet(c) {
  const t = c.target;
  let type = t?.type || 'date';
  sheet(`<h2>Obiettivo per ${esc(c.name)}</h2>
    <div class="seg two" role="group" aria-label="Tipo di obiettivo"><button data-k="date">Entro una data</button><button data-k="month">Ogni mese</button></div>
    <label for="g-amt">Mi servono</label><input id="g-amt" class="big" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${fmtIn(t?.amount)}">
    <div id="g-byf"><label for="g-by">Entro</label><input id="g-by" type="month" value="${t?.by || addMonth(monthOf(today()), 6)}" min="${monthOf(today())}"></div>
    <p class="help" id="g-help"></p>
    <p class="err" id="g-err"></p>
    <button class="btn pri wide" id="g-save">Salva obiettivo</button>
    ${t ? '<button class="btn danger wide" id="g-del">Togli obiettivo</button>' : ''}`, s => {
    const q = x => s.querySelector(x);
    const setType = k => {
      type = k;
      s.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
      q('#g-byf').classList.toggle('hide', k !== 'date');
      q('#g-help').textContent = k === 'date'
        ? 'Per una spesa futura, come le vacanze o il bollo auto: Quadra divide la cifra nei mesi che mancano e ti dice quanto mettere da parte.'
        : 'Per le spese di ogni mese: Quadra ti segnala se hai assegnato meno di questa cifra.';
    };
    s.querySelectorAll('.seg button').forEach(b => b.onclick = () => setType(b.dataset.k));
    setType(type);
    q('#g-save').onclick = () => {
      const amount = parseAmt(q('#g-amt').value);
      if (!(amount > 0)) { q('#g-err').textContent = 'Scrivi quanto ti serve'; return; }
      const by = q('#g-by').value;
      if (type === 'date' && !/^\d{4}-\d{2}$/.test(by)) { q('#g-err').textContent = 'Scegli il mese entro cui ti serve'; return; }
      c.target = type === 'date' ? {type, amount, by} : {type, amount};
      save(); closeSheet(); render(); toast('Obiettivo salvato');
    };
    if (t) q('#g-del').onclick = () => { delete c.target; save(); closeSheet(); render(); toast('Obiettivo tolto'); };
  });
}

/* ---------- Conti e transazioni ---------- */
function vAccounts() {
  let assets = 0, debts = 0;
  for (const a of S.accounts) { const b = balance(a.id); if (b >= 0) assets += b; else debts += b; }
  const groups = Object.entries(AGROUPS).map(([k, label]) => {
    const as = S.accounts.filter(a => aGroup(a) === k);
    if (!as.length) return '';
    const shut = S.prefs.collapsed['acc-' + k];
    return `<section class="grp"><button class="gh2 acc${shut ? ' shut' : ''}" data-act="fold" data-id="acc-${k}" aria-expanded="${!shut}">
      <span class="gname"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>${label}</span><span class="gcol">${eur(as.reduce((s, a) => s + balance(a.id), 0))}</span></button>
      ${shut ? '' : `<div class="env">${as.map(a => {
        const b = balance(a.id);
        return `<button class="li" data-act="acc" data-id="${a.id}"><span class="aname">${aIcon(k)}<span><span class="nm">${esc(a.name)}</span><small>${tName(a.type)}</small></span></span>
          <span class="amt ${b < 0 ? 'neg' : b > 0 ? 'pos' : ''}">${eur(b)}</span></button>`;
      }).join('')}</div>`}</section>`;
  }).join('');
  return `<header class="hd"><h1>Conti</h1><button class="mini" data-act="addAcc">Aggiungi</button></header>
    <div class="tba alt"><small>Patrimonio netto</small><b class="${assets + debts < 0 ? 'amt neg' : ''}">${eur(assets + debts)}</b>
      <p class="nw"><span>Attività <b>${eur(assets)}</b></span><span>Debiti <b class="amt neg">${eur(debts)}</b></span></p></div>
    ${S.accounts.length ? groups + '<button class="btn wide addacc" data-act="addAcc">+ Aggiungi un conto</button>'
      : `<div class="grp empty"><b>Nessun conto</b><p>Aggiungi il conto corrente, le carte o i contanti che usi.</p></div>`}`;
}
function txLabel(t) {
  if (t.transfer) {
    const o = S.tx.find(x => x.id === t.transfer);
    return {title: t.amount < 0 ? `Verso ${accName(o?.acc)}` : `Da ${accName(o?.acc)}`, sub: t.cat ? 'Giroconto · ' + catName(t.cat) : 'Giroconto'};
  }
  return {title: t.payee || (t.amount > 0 ? 'Entrata' : 'Uscita'), sub: t.cat ? catName(t.cat) : 'Fuori budget'};
}
function txRow(t, showAcc) {
  const l = txLabel(t);
  return `<button class="li" data-act="tx" data-id="${t.id}"><span><span class="nm">${esc(l.title)}</span>
    <small>${showAcc ? esc(accName(t.acc)) : dLabel(t.date)} · ${esc(l.sub)}${t.memo ? ' · ' + esc(t.memo) : ''}</small></span>
    <span class="amt ${t.amount > 0 ? 'pos' : ''}">${t.amount > 0 ? '+' : ''}${eur(t.amount)}</span></button>`;
}
function vRegister() {
  const a = S.accounts.find(x => x.id === V.acc);
  if (!a) { V.acc = null; return vAccounts(); }
  const txs = S.tx.filter(t => t.acc === a.id).sort((x, y) => y.date.localeCompare(x.date) || y.ts - x.ts);
  const b = balance(a.id);
  return `<header class="hd"><button class="back" data-act="back">‹ Conti</button><button class="mini" data-act="editAcc" data-id="${a.id}">Modifica</button></header>
    <h1 class="ttl">${esc(a.name)}</h1>
    <button class="tba alt" data-act="revalue" data-id="${a.id}"><small>Saldo · ${tName(a.type)} · tocca per correggerlo</small><b class="${b < 0 ? 'amt neg' : ''}">${eur(b)}</b>
      ${onBudget(a) ? '' : '<p>Fuori budget: questo conto non entra in "Da assegnare". Le rate pagate da un conto del budget sono giroconti con una categoria.</p>'}</button>
    ${onBudget(a) ? `<button class="btn pri wide" data-act="newTx" data-id="${a.id}">Nuova transazione</button>`
      : `<div class="row2"><button class="btn pri" data-act="revalue" data-id="${a.id}">Aggiorna ${aGroup(a) === 'loan' ? 'debito' : 'valore'}</button><button class="btn" data-act="newTx" data-id="${a.id}">Giroconto o movimento</button></div>`}
    ${txs.length ? `<div class="grp"><div class="env">${txs.map(txRow).join('')}</div></div>`
      : `<div class="grp empty"><b>Nessuna transazione</b><p>Le spese e le entrate di questo conto compariranno qui.</p></div>`}`;
}

function accountSheet(a) {
  const ed = !!a;
  sheet(`<h2>${ed ? 'Modifica conto' : 'Nuovo conto'}</h2>
    <label for="c-name">Nome</label><input id="c-name" autocomplete="off" placeholder="Es. Conto corrente" value="${esc(a?.name)}">
    <label for="c-type">Tipo</label><select id="c-type">${Object.entries(AGROUPS).map(([g, gl]) => {
      const ks = Object.keys(TYPES).filter(k => TYPES[k][1] === g && (!ed || !S.tx.some(t => t.acc === a.id) || ['cash', 'credit'].includes(g) === onBudget(a)));
      return ks.length ? `<optgroup label="${gl}">${ks.map(k => `<option value="${k}" ${a?.type === k ? 'selected' : ''}>${tName(k)}</option>`).join('')}</optgroup>` : '';
    }).join('')}</select>
    ${ed ? '' : `<label for="c-bal" id="c-ball">Saldo di oggi</label><input id="c-bal" class="big" inputmode="decimal" placeholder="0,00" autocomplete="off">`}
    <p class="help" id="c-help"></p>
    <p class="err" id="c-err"></p>
    <button class="btn pri wide" id="c-save">Salva</button>
    ${ed ? '<button class="btn danger wide" id="c-del">Elimina conto</button>' : ''}`, s => {
    const help = () => {
      const g = TYPES[s.querySelector('#c-type').value][1];
      s.querySelector('#c-help').textContent = {
        cash: ed ? '' : 'Il saldo finisce in "Da assegnare", pronto da distribuire tra le categorie.',
        credit: ed ? '' : 'Se la carta ha un debito da saldare, scrivi il segno meno: -150,00.',
        loan: 'Fuori budget. Scrivi il debito residuo: verrà registrato in negativo. Le rate pagate dal conto corrente si registrano come giroconto con la categoria del mutuo.',
        track: 'Fuori budget: serve solo a seguire il valore di casa, auto, investimenti nel patrimonio netto.'
      }[g];
      if (!ed) s.querySelector('#c-ball').textContent = g === 'loan' ? 'Debito residuo' : g === 'track' ? 'Valore di oggi' : 'Saldo di oggi';
    };
    s.querySelector('#c-type').onchange = help; help();
    s.querySelector('#c-save').onclick = () => {
      const name = s.querySelector('#c-name').value.trim(), type = s.querySelector('#c-type').value;
      const err = s.querySelector('#c-err');
      if (!name) { err.textContent = 'Dai un nome al conto'; return; }
      if (ed) { a.name = name; a.type = type; }
      else {
        let bal = parseAmt(s.querySelector('#c-bal').value);
        if (Number.isNaN(bal)) { err.textContent = 'Scrivi un saldo valido, per esempio 1.250,00'; return; }
        const acc = {id: uid(), name, type, order: S.accounts.length};
        S.accounts.push(acc);
        if (TYPES[type][1] === 'loan') bal = -Math.abs(bal);
        if (bal) S.tx.push({id: uid(), date: today(), acc: acc.id, payee: 'Saldo iniziale', cat: onBudget(acc) ? 'ready' : null, amount: bal, memo: '', ts: Date.now()});
      }
      save(); closeSheet(); render(); toast(ed ? 'Conto aggiornato' : 'Conto aggiunto');
    };
    if (ed) s.querySelector('#c-del').onclick = () => ask(`Eliminare ${a.name}?`,
      'Spariscono anche tutte le sue transazioni e i giroconti collegati.', 'Elimina', () => {
        const snap = snapshot();
        const ids = new Set(S.tx.filter(t => t.acc === a.id).flatMap(t => [t.id, t.transfer]));
        S.tx = S.tx.filter(t => !ids.has(t.id));
        S.accounts = S.accounts.filter(x => x.id !== a.id);
        V.acc = null; save(); render(); toast('Conto eliminato', restore(snap));
      });
  });
}

function catOptions(sel, income) {
  const head = income
    ? `<option value="ready" ${sel === 'ready' ? 'selected' : ''}>Da assegnare (entrata)</option>`
    : `<option value="" ${!sel ? 'selected' : ''}>Scegli una categoria</option>`;
  return head + byOrder(S.groups).map(g => {
    const cs = byOrder(S.categories.filter(c => c.groupId === g.id && (!c.hidden || c.id === sel)));
    return cs.length ? `<optgroup label="${esc(g.name)}">${cs.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>` : '';
  }).join('');
}
function txSheet(t, accId, pre, onDone) {
  if (!S.accounts.length) { go('conti'); accountSheet(); toast('Prima aggiungi un conto'); return; }
  const ed = !!t;
  const link = t?.transfer ? S.tx.find(x => x.id === t.transfer) : null;
  const src = t?.transfer ? (t.amount < 0 ? t : link) : t;
  const dst = t?.transfer ? (t.amount < 0 ? link : t) : null;
  let kind = !t ? (pre?.to ? 'giro' : pre?.amount > 0 ? 'in' : 'out') : t.transfer ? 'giro' : t.amount > 0 ? 'in' : 'out';
  let cat = t ? (t.transfer ? src.cat || dst.cat || '' : t.cat || '') : pre?.cat || '';
  let catTouched = ed || !!pre;
  const P = t ? src : pre;
  const acc0 = P?.acc || accId || V.acc || S.accounts[0].id;
  const accOpts = sel => S.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  const other = S.accounts.find(a => a.id !== acc0)?.id;
  const payees = [...new Set(S.tx.filter(x => !x.transfer && x.payee && x.payee !== 'Saldo iniziale').map(x => x.payee))];
  sheet(`<h2>${ed ? 'Modifica transazione' : pre ? 'Conferma ricorrente' : 'Nuova transazione'}</h2>
    <div class="seg" role="group" aria-label="Tipo"><button data-k="out">Uscita</button><button data-k="in">Entrata</button><button data-k="giro">Giroconto</button></div>
    <label for="t-amt">Importo</label><input id="t-amt" class="big" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${P ? fmtIn(Math.abs(P.amount)) : ''}">${OPS}
    <label for="t-acc" id="l-acc">Conto</label><select id="t-acc">${accOpts(acc0)}</select>
    <div id="f-to"><label for="t-to">Verso il conto</label><select id="t-to">${accOpts(dst?.acc || pre?.to || other)}</select></div>
    <div id="f-pay"><label for="t-pay">Beneficiario</label><input id="t-pay" list="payees" autocomplete="off" placeholder="Es. Supermercato" value="${esc(P?.payee)}">
      <datalist id="payees">${payees.map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
    <div id="f-cat"><label for="t-cat" id="l-cat">Categoria</label><select id="t-cat"></select></div>
    <label for="t-date">Data</label><input id="t-date" type="date" value="${P?.date || today()}">
    <label for="t-memo">Nota</label><input id="t-memo" autocomplete="off" value="${esc(P?.memo)}">
    <p class="err" id="t-err"></p>
    <button class="btn pri wide" id="t-save">Salva</button>
    ${ed ? '<button class="btn danger wide" id="t-del">Elimina</button>' : ''}`, s => {
    const q = x => s.querySelector(x);
    /* Serve una categoria se i soldi entrano o escono dal budget. In un giroconto verso un conto
       fuori budget (es. la rata del mutuo) la categoria va sul lato del conto del budget. */
    const catMode = () => {
      const fOn = onBudgetId(q('#t-acc').value);
      if (kind !== 'giro') return fOn ? (kind === 'in' ? 'in' : 'out') : null;
      const tOn = onBudgetId(q('#t-to').value);
      return fOn === tOn ? null : fOn ? 'out' : 'in';
    };
    const refresh = () => {
      const m = catMode();
      q('#f-cat').classList.toggle('hide', !m);
      if (!m) return;
      if (m === 'in' && !cat) cat = 'ready';
      if (m === 'out' && cat === 'ready') cat = '';
      q('#l-cat').textContent = kind === 'giro' ? (m === 'out' ? 'Categoria (i soldi escono dal budget)' : 'Categoria (i soldi entrano nel budget)') : 'Categoria';
      q('#t-cat').innerHTML = catOptions(cat, m === 'in');
    };
    const setKind = k => {
      kind = k;
      s.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
      q('#f-to').classList.toggle('hide', k !== 'giro');
      q('#f-pay').classList.toggle('hide', k === 'giro');
      q('#l-acc').textContent = k === 'giro' ? 'Dal conto' : 'Conto';
      refresh();
    };
    q('#t-acc').onchange = refresh; q('#t-to').onchange = refresh;
    s.querySelectorAll('.seg button').forEach(b => b.onclick = () => setKind(b.dataset.k));
    q('#t-cat').onchange = e => { cat = e.target.value; catTouched = true; };
    q('#t-pay').onchange = e => {
      if (catTouched) return;
      const v = e.target.value.trim().toLowerCase();
      const last = [...S.tx].reverse().find(x => !x.transfer && x.payee?.toLowerCase() === v && x.cat);
      if (last && (last.cat !== 'ready' || kind === 'in')) { cat = last.cat; q('#t-cat').innerHTML = catOptions(cat, kind === 'in'); }
    };
    setKind(kind);
    wireCalc(s, q('#t-amt'));
    if (!ed) setTimeout(() => q('#t-amt').focus(), 250);
    q('#t-save').onclick = () => {
      const err = q('#t-err');
      const amt = parseAmt(q('#t-amt').value);
      if (!(amt > 0)) { err.textContent = Number.isNaN(amt) ? 'Non riesco a calcolare l\'importo' : 'Scrivi un importo maggiore di zero'; return; }
      const date = q('#t-date').value || today();
      const acc = q('#t-acc').value, memo = q('#t-memo').value.trim(), ts = Date.now();
      const m = catMode();
      if (m && !cat) { err.textContent = 'Scegli una categoria'; return; }
      const c2 = m ? cat : null;
      const before = c2 && c2 !== 'ready' ? compute(monthOf(date)).cats[c2]?.avail : null;
      const ri = t?.rec ? {rec: t.rec, occ: t.occ} : link?.rec ? {rec: link.rec, occ: link.occ} : pre?.rec ? {rec: pre.rec, occ: pre.occ} : {};
      if (kind === 'giro') {
        const to = q('#t-to').value;
        if (to === acc) { err.textContent = 'Scegli due conti diversi'; return; }
        if (ed) removeTx(t);
        const a = uid(), b = uid();
        S.tx.push({id: a, date, acc, payee: '', cat: m === 'out' ? c2 : null, amount: -amt, memo, transfer: b, ts, ...ri},
                  {id: b, date, acc: to, payee: '', cat: m === 'in' ? c2 : null, amount: amt, memo, transfer: a, ts});
      } else {
        if (ed) removeTx(t);
        S.tx.push({id: ed && !t.transfer ? t.id : uid(), date, acc, payee: q('#t-pay').value.trim(), cat: c2, amount: kind === 'out' ? -amt : amt, memo, ts,
          ...ri});
      }
      save(); closeSheet(); onDone?.(); render(); toast(ed ? 'Transazione aggiornata' : 'Transazione salvata');
      const after = before == null ? null : compute(monthOf(date)).cats[c2]?.avail;
      if (after < 0 && after < before) coverSheet(monthOf(date), c2, -after, `Hai superato il budget di ${catName(c2)}`);
    };
    if (ed) q('#t-del').onclick = () => {
      const snap = snapshot();
      removeTx(t); save(); closeSheet(); render(); toast('Transazione eliminata', restore(snap));
    };
  });
}
function removeTx(t) { S.tx = S.tx.filter(x => x.id !== t.id && x.id !== t.transfer); }

/* ---------- Spese: tutte le transazioni ---------- */
function vSpese() {
  return `<header class="hd"><h1>Spese</h1></header>
    <div class="filters"><input id="s-q" type="search" placeholder="Cerca" autocomplete="off" value="${esc(V.q)}" aria-label="Cerca">
    <select id="s-acc" aria-label="Conto"><option value="">Tutti i conti</option>${S.accounts.map(a => `<option value="${a.id}" ${V.qAcc === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
    ${upcomingBlock()}<div id="s-list">${speseList()}</div>
    <div class="dock"><button class="btn pri" data-act="newTx">Nuova transazione</button></div>`;
}
function upcomingBlock() {
  const t0 = today(), to = addDay(t0, 14), items = [];
  for (const r of S.rec) for (const o of occBetween(r, t0, to)) if (o > t0 || r.auto) items.push([o, r]);
  if (!items.length) return '';
  items.sort((a, b) => a[0].localeCompare(b[0]));
  return `<section class="grp"><div class="gh"><span>In arrivo nei prossimi 14 giorni</span></div><div class="env">${items.map(([o, r]) =>
    `<button class="li dim" data-act="recOpen" data-id="${r.id}"><span><span class="nm">${esc(recName(r))}<span class="tag">${r.auto ? 'auto' : 'da confermare'}</span></span>
    <small>${dLabel(o)} · ${esc(accName(r.acc))} · ${esc(recSub(r))}</small></span>
    <span class="amt">${r.amount > 0 ? '+' : ''}${eur(r.amount)}</span></button>`).join('')}</div></section>`;
}
function speseList() {
  const q = V.q.trim().toLowerCase();
  const txs = S.tx.filter(t => (!V.qAcc || t.acc === V.qAcc) && (!q || [txLabel(t).title, txLabel(t).sub, t.memo, accName(t.acc)].join(' ').toLowerCase().includes(q)))
    .sort((x, y) => y.date.localeCompare(x.date) || y.ts - x.ts);
  if (!txs.length) return `<div class="grp empty"><b>${S.tx.length ? 'Nessun risultato' : 'Nessuna transazione'}</b><p>${S.tx.length ? 'Prova con un\'altra ricerca.' : 'Registra la prima spesa con il pulsante qui sotto.'}</p></div>`;
  const shown = txs.slice(0, V.limit), days = {};
  shown.forEach(t => (days[t.date] ??= []).push(t));
  const t0 = today(), d = new Date(); d.setDate(d.getDate() - 1);
  const ieri = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return Object.entries(days).map(([day, ts]) => {
    const tot = ts.filter(t => !t.transfer).reduce((s, t) => s + t.amount, 0);
    return `<section class="grp"><div class="gh"><span>${day === t0 ? 'Oggi' : day === ieri ? 'Ieri' : dLabel(day)}</span><span>${tot ? eur(tot) : ''}</span></div>
      <div class="env">${ts.map(t => txRow(t, true)).join('')}</div></section>`;
  }).join('') + (txs.length > V.limit ? `<button class="btn wide" data-act="more">Mostra altre ${Math.min(200, txs.length - V.limit)}</button>` : '');
}

/* ---------- Ricorrenti ----------
   Ogni ricorrente ha una data di partenza (start), una frequenza e la prossima scadenza non ancora gestita (next).
   Alla scadenza: se "auto" la transazione si registra da sola, altrimenti aspetta Conferma / Modifica / Salta. */
const FREQ = {
  w1: ['Ogni settimana', 'd', 7, 52 / 12], w2: ['Ogni 2 settimane', 'd', 14, 26 / 12],
  m1: ['Ogni mese', 'm', 1, 1], m2: ['Ogni 2 mesi', 'm', 2, 1 / 2], m3: ['Ogni 3 mesi', 'm', 3, 1 / 3],
  m6: ['Ogni 6 mesi', 'm', 6, 1 / 6], y1: ['Ogni anno', 'm', 12, 1 / 12]
};
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fromDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function occ(r, i) {
  const [, unit, n] = FREQ[r.freq], s = toDate(r.start);
  if (unit === 'd') { s.setDate(s.getDate() + i * n); return fromDate(s); }
  const day = s.getDate(), t = new Date(s.getFullYear(), s.getMonth() + i * n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last));
  return fromDate(t);
}
const ended = (r, d) => r.end && d > r.end;
function nextAfter(r, d) {
  for (let i = 0; i < 5000; i++) { const o = occ(r, i); if (o > d) return o; }
  return '9999-12-31';
}
function occBetween(r, from, to) {
  const out = [];
  for (let i = 0; i < 5000; i++) {
    const o = occ(r, i);
    if (o > to || ended(r, o)) break;
    if (o >= from && o >= r.next) out.push(o);
  }
  return out;
}
const recName = r => r.payee || (r.to ? 'Verso ' + accName(r.to) : catName(r.cat));
const recSub = r => r.to ? `Giroconto → ${accName(r.to)}${r.cat ? ' · ' + catName(r.cat) : ''}` : catName(r.cat);
/* Solo la parte che esce dal budget conta come spesa: un giroconto tra due conti del budget no. */
const recOut = r => r.amount < 0 && r.cat && r.cat !== 'ready' && (!r.to || (onBudgetId(r.acc) && !onBudgetId(r.to)));
function recTx(r, date, ts) {
  const memo = r.memo || '';
  if (r.to) {
    const a = uid(), b = uid(), fOn = onBudgetId(r.acc), tOn = onBudgetId(r.to), amt = Math.abs(r.amount);
    S.tx.push({id: a, date, acc: r.acc, payee: '', cat: fOn && !tOn ? r.cat : null, amount: -amt, memo, transfer: b, rec: r.id, occ: date, ts},
              {id: b, date, acc: r.to, payee: '', cat: tOn && !fOn ? r.cat : null, amount: amt, memo, transfer: a, ts});
  } else S.tx.push({id: uid(), date, acc: r.acc, payee: r.payee, cat: r.cat, amount: r.amount, memo, rec: r.id, occ: date, ts});
}
/* Registra da sole le ricorrenti automatiche scadute. */
function processDue() {
  const t0 = today();
  let n = 0;
  for (const r of S.rec) {
    if (!r.auto) continue;
    while (r.next <= t0 && !ended(r, r.next)) {
      recTx(r, r.next, Date.now() + n);
      r.next = nextAfter(r, r.next); n++;
    }
  }
  if (n) { save(); toast(n === 1 ? '1 ricorrente registrata in automatico' : `${n} ricorrenti registrate in automatico`); }
}
const pending = () => S.rec.filter(r => !r.auto && r.next <= today() && !ended(r, r.next)).sort((a, b) => a.next.localeCompare(b.next));
function advance(r) { r.next = nextAfter(r, r.next); }
function confirmRec(r) {
  recTx(r, r.next, Date.now());
  const name = recName(r), m = monthOf(r.next), cat = recOut(r) ? r.cat : null;
  advance(r); save(); render(); toast(`${name} registrata`);
  const av = cat ? compute(m).cats[cat]?.avail : 0;
  if (av < 0) coverSheet(m, cat, -av, `Hai superato il budget di ${catName(cat)}`);
}
function editOccurrence(r) {
  txSheet(null, r.acc, {acc: r.acc, to: r.to, payee: r.payee, cat: r.cat, amount: r.amount, memo: r.memo, date: r.next, rec: r.id, occ: r.next},
    () => { const x = S.rec.find(y => y.id === r.id); if (x) { advance(x); save(); render(); } });
}
function skipRec(r) {
  const snap = snapshot(), name = recName(r);
  advance(r); save(); render(); toast(`${name} saltata questa volta`, restore(snap));
}

/* Promemoria per il budget: quanto serve per le ricorrenti del mese e quanto è già coperto. */
function recSummary(month, cats) {
  let paid = 0, covered = 0;
  const up = {};
  for (const t of S.tx) if (t.rec && t.amount < 0 && monthOf(t.date) === month) paid -= t.amount;
  if (month >= monthOf(today())) {
    for (const r of S.rec) {
      if (!recOut(r)) continue;
      const n = occBetween(r, month + '-01', month + '-31').length;
      if (n) up[r.cat] = (up[r.cat] || 0) - r.amount * n;
    }
  }
  let upcoming = 0;
  for (const c in up) { upcoming += up[c]; covered += Math.min(up[c], Math.max(0, cats[c]?.avail || 0)); }
  return {total: paid + upcoming, covered: paid + covered, up};
}

function vRecurring() {
  const pend = pending();
  const out = S.rec.filter(r => r.amount < 0 && (!r.to || r.cat) && !ended(r, r.next)).reduce((s, r) => s - r.amount * FREQ[r.freq][3], 0);
  const inc = S.rec.filter(r => r.amount > 0 && !ended(r, r.next)).reduce((s, r) => s + r.amount * FREQ[r.freq][3], 0);
  const list = [...S.rec].sort((a, b) => (ended(a, a.next) - ended(b, b.next)) || a.next.localeCompare(b.next));
  return `<header class="hd"><h1>Ricorrenti</h1><button class="mini" data-act="addRec">Aggiungi</button></header>
    ${pend.map(r => `<div class="due"><small>${r.next === today() ? 'In scadenza oggi' : 'Scaduta il ' + dLabel(r.next)} · da confermare</small>
      <div class="r1"><span class="nm">${esc(recName(r))}</span><span class="big-amt">${r.amount > 0 ? '+' : ''}${eur(r.amount)}</span></div>
      <div class="r2"><span>${esc(accName(r.acc))} · ${esc(recSub(r))}</span><span>${FREQ[r.freq][0].toLowerCase()}</span></div>
      <div class="btns"><button data-act="recOk" data-id="${r.id}">Conferma</button><button data-act="recEdit" data-id="${r.id}">Modifica</button><button data-act="recSkip" data-id="${r.id}">Salta</button></div></div>`).join('')}
    ${S.rec.length ? `<div class="sum"><div><small>Uscite fisse al mese</small><b>${eur(Math.round(out))}</b></div><div><small>Entrate fisse al mese</small><b>${eur(Math.round(inc))}</b></div></div>
      <section class="grp"><div class="gh"><span>Prossime scadenze</span></div><div class="env">${list.map(r => {
        const fin = ended(r, r.next);
        return `<button class="li${fin ? ' dim' : ''}" data-act="recOpen" data-id="${r.id}"><span><span class="nm">${esc(recName(r))}${r.auto ? '<span class="tag">auto</span>' : ''}</span>
          <small>${fin ? 'Terminata' : dLabel(r.next)} · ${FREQ[r.freq][0].toLowerCase()} · ${esc(recSub(r))}</small></span>
          <span class="pill ${r.amount > 0 ? 'ok' : 'zero'}">${r.amount > 0 ? '+' : ''}${eur(r.amount)}</span></button>`;
      }).join('')}</div></section>`
      : `<div class="empty"><b>Nessuna spesa ricorrente</b><p>Aggiungi affitto, bollette, abbonamenti e stipendio: alla scadenza Quadra ti chiede di confermarli, o li registra da solo se l'importo è fisso.</p></div>`}`;
}

function recSheet(r) {
  if (!S.accounts.length) { go('conti'); accountSheet(); toast('Prima aggiungi un conto'); return; }
  const ed = !!r;
  let kind = r?.to ? 'giro' : r && r.amount > 0 ? 'in' : 'out';
  let cat = r?.cat || '';
  const accOpts = sel => S.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  const acc0 = r?.acc || S.accounts.find(onBudget)?.id || S.accounts[0].id;
  sheet(`<h2>${ed ? 'Modifica ricorrente' : 'Nuova ricorrente'}</h2>
    <div class="seg" role="group" aria-label="Tipo"><button data-k="out">Uscita</button><button data-k="in">Entrata</button><button data-k="giro">Giroconto</button></div>
    <label for="r-amt">Importo</label><input id="r-amt" class="big" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${r ? fmtIn(Math.abs(r.amount)) : ''}">${OPS}
    <div id="rf-pay"><label for="r-pay">Beneficiario</label><input id="r-pay" autocomplete="off" placeholder="Es. Affitto, Stipendio, Bolletta luce" value="${esc(r?.payee)}"></div>
    <label for="r-acc" id="rl-acc">Conto</label><select id="r-acc">${accOpts(acc0)}</select>
    <div id="rf-to"><label for="r-to">Verso il conto</label><select id="r-to">${accOpts(r?.to || S.accounts.find(a => a.id !== acc0 && !onBudget(a))?.id || S.accounts.find(a => a.id !== acc0)?.id)}</select></div>
    <div id="rf-cat"><label for="r-cat" id="rl-cat">Categoria</label><select id="r-cat"></select></div>
    <p class="help" id="r-hint"></p>
    <label for="r-freq">Frequenza</label><select id="r-freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${(r?.freq || 'm1') === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
    <div class="row2"><div><label for="r-next">${ed ? 'Prossima scadenza' : 'Prima scadenza'}</label><input id="r-next" type="date" value="${r?.next || today()}"></div>
      <div><label for="r-end">Fine (facoltativa)</label><input id="r-end" type="date" value="${r?.end || ''}"></div></div>
    <label class="check"><input type="checkbox" id="r-auto" ${r?.auto ? 'checked' : ''}><span><b>Registra in automatico</b><small>Per gli importi sempre uguali, come affitto e abbonamenti. Altrimenti alla scadenza ti chiede conferma.</small></span></label>
    <label for="r-memo">Nota</label><input id="r-memo" autocomplete="off" value="${esc(r?.memo)}">
    <p class="err" id="r-err"></p>
    <button class="btn pri wide" id="r-save">Salva</button>
    ${ed ? '<button class="btn danger wide" id="r-del">Elimina ricorrente</button>' : ''}`, s => {
    const q = x => s.querySelector(x);
    const catMode = () => {
      const fOn = onBudgetId(q('#r-acc').value);
      if (kind !== 'giro') return fOn ? kind : null;
      const tOn = onBudgetId(q('#r-to').value);
      return fOn === tOn ? null : fOn ? 'out' : 'in';
    };
    const refresh = () => {
      const m = catMode();
      q('#rf-to').classList.toggle('hide', kind !== 'giro');
      q('#rf-pay').classList.toggle('hide', kind === 'giro');
      q('#rf-cat').classList.toggle('hide', !m);
      q('#rl-acc').textContent = kind === 'giro' ? 'Dal conto' : 'Conto';
      q('#r-hint').textContent = kind !== 'giro' ? '' : m === 'out'
        ? 'Il conto di arrivo è fuori budget (es. PAC o mutuo): la categoria dice da quale busta escono i soldi.'
        : m === 'in' ? 'I soldi entrano nel budget da un conto fuori budget.' : 'Giroconto tra due conti del budget: non serve una categoria.';
      if (!m) return;
      if (m === 'in' && !cat) cat = 'ready';
      if (m === 'out' && cat === 'ready') cat = '';
      q('#r-cat').innerHTML = catOptions(cat, m === 'in');
    };
    const setKind = k => { kind = k; s.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.k === k)); refresh(); };
    s.querySelectorAll('.seg button').forEach(b => b.onclick = () => setKind(b.dataset.k));
    q('#r-acc').onchange = refresh; q('#r-to').onchange = refresh;
    q('#r-cat').onchange = e => { cat = e.target.value; };
    setKind(kind);
    wireCalc(s, q('#r-amt'));
    q('#r-save').onclick = () => {
      const err = q('#r-err'), amt = parseAmt(q('#r-amt').value), next = q('#r-next').value, end = q('#r-end').value;
      const m = catMode(), acc = q('#r-acc').value, to = q('#r-to').value;
      if (!(amt > 0)) { err.textContent = 'Scrivi un importo maggiore di zero'; return; }
      if (kind === 'giro' && to === acc) { err.textContent = 'Scegli due conti diversi'; return; }
      if (m && !cat) { err.textContent = 'Scegli una categoria'; return; }
      if (!next) { err.textContent = 'Scegli la data della scadenza'; return; }
      if (end && end < next) { err.textContent = 'La fine è prima della scadenza'; return; }
      const freq = q('#r-freq').value;
      const data = {amount: kind === 'in' ? amt : -amt, payee: kind === 'giro' ? '' : q('#r-pay').value.trim(), cat: m ? cat : null, acc,
        to: kind === 'giro' ? to : '', freq, end: end || '', auto: q('#r-auto').checked, memo: q('#r-memo').value.trim()};
      if (ed) {
        if (next !== r.next || freq !== r.freq) { data.start = next; data.next = next; }
        Object.assign(r, data);
      } else S.rec.push({id: uid(), ...data, start: next, next});
      processDue(); save(); closeSheet(); render(); toast(ed ? 'Ricorrente aggiornata' : 'Ricorrente salvata');
    };
    if (ed) q('#r-del').onclick = () => ask(`Eliminare ${recName(r)}?`, 'Le transazioni già registrate restano.', 'Elimina', () => {
      const snap = snapshot(); S.rec = S.rec.filter(x => x.id !== r.id); save(); render(); toast('Ricorrente eliminata', restore(snap));
    });
  });
}

/* Correzione del saldo: registra la differenza. Nei conti del budget va in "Da assegnare"
   (in più o in meno); nei conti fuori budget aggiorna solo il valore. */
function revalueSheet(a) {
  const b = balance(a.id), g = aGroup(a), loan = g === 'loan', on = onBudget(a);
  sheet(`<h2>${esc(a.name)}</h2><p class="sub">${loan ? 'Debito residuo' : 'Saldo'} in Quadra: ${eur(b)}</p>
    <label for="v-new">${loan ? 'Debito residuo effettivo' : on ? 'Saldo effettivo' : 'Valore di oggi'}</label>
    <input id="v-new" class="big" inputmode="decimal" autocomplete="off" value="${loan ? fmtIn(Math.abs(b)) : fmtIn(b)}">${OPS}
    <p class="help" id="v-diff"></p>
    <label for="v-date">Data</label><input id="v-date" type="date" value="${today()}">
    <p class="err" id="v-err"></p><button class="btn pri wide" id="v-save">Salva</button>`, s => {
    const inp = s.querySelector('#v-new'), diff = s.querySelector('#v-diff');
    const val = () => { const v = parseAmt(inp.value); return Number.isNaN(v) ? v : loan ? -Math.abs(v) : v; };
    const upd = () => {
      const v = val();
      diff.textContent = Number.isNaN(v) || v === b ? (on ? 'Scrivi il saldo che vedi nell\'app della banca: Quadra registra la differenza.' : '')
        : `Differenza ${v > b ? '+' : ''}${eur(v - b)}${on ? (v > b ? ': viene aggiunta a "Da assegnare".' : ': viene tolta da "Da assegnare".') : '.'}`;
    };
    inp.addEventListener('input', upd); wireCalc(s, inp); upd();
    s.querySelector('#v-save').onclick = () => {
      const v = val();
      if (Number.isNaN(v)) { s.querySelector('#v-err').textContent = 'Scrivi un importo valido'; return; }
      if (v !== b) S.tx.push({id: uid(), date: s.querySelector('#v-date').value || today(), acc: a.id,
        payee: on ? 'Correzione saldo' : loan ? 'Aggiornamento debito' : 'Aggiornamento valore', cat: on ? 'ready' : null, amount: v - b, memo: '', ts: Date.now()});
      save(); closeSheet(); render(); toast(v === b ? 'Saldo invariato' : on ? 'Saldo corretto' : 'Valore aggiornato');
    };
  });
}

/* ---------- Report ---------- */
const PAL = ['#c4572f', '#4f7d47', '#c9962b', '#8a4f7d', '#3f7f8c', '#a89880'];
const monthEnd = m => m + '-31';
function spentBy(month) {
  const by = {};
  for (const t of S.tx) {
    if (!t.cat || t.cat === 'ready' || monthOf(t.date) !== month || !onBudgetId(t.acc)) continue;
    by[t.cat] = (by[t.cat] || 0) - t.amount;
  }
  return Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
}
const incomeOf = month => S.tx.reduce((s, t) => t.cat === 'ready' && t.amount > 0 && t.payee !== 'Saldo iniziale' && monthOf(t.date) === month && onBudgetId(t.acc) ? s + t.amount : s, 0);
function netWorthAt(d) { return S.tx.reduce((s, t) => t.date <= d && S.accounts.some(a => a.id === t.acc) ? s + t.amount : s, 0); }
/* Età del denaro: i soldi spesi escono dalle entrate più vecchie (FIFO). Media dei giorni delle ultime 10 spese. */
function ageSeries() {
  const ev = S.tx.filter(t => onBudgetId(t.acc) && !(t.transfer && !t.cat)).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  const q = [], outs = [];
  for (const t of ev) {
    if (t.amount > 0) { q.push({d: toDate(t.date), left: t.amount}); continue; }
    let need = -t.amount, w = 0, tot = 0;
    const d = toDate(t.date);
    while (need > 0 && q.length) {
      const x = q[0], take = Math.min(need, x.left);
      w += take * (d - x.d) / 864e5; tot += take; x.left -= take; need -= take;
      if (!x.left) q.shift();
    }
    if (tot) outs.push({date: t.date, age: w / tot});
  }
  return outs;
}
const ageAt = (outs, d) => { const o = outs.filter(x => x.date <= d).slice(-10); return o.length ? Math.round(o.reduce((s, x) => s + x.age, 0) / o.length) : null; };
function vReport() {
  if (!S.accounts.length) return `<header class="hd"><h1>Report</h1></header><div class="empty"><b>Ancora niente da mostrare</b><p>Aggiungi un conto e qualche spesa: qui vedrai dove vanno i tuoi soldi.</p></div>`;
  const M = V.rMonth, months = Array.from({length: 6}, (_, i) => addMonth(M, i - 5));
  const sp = spentBy(M), total = sp.reduce((s, x) => s + x[1], 0);
  const top = V.rAll ? sp : sp.slice(0, 5), rest = V.rAll ? 0 : sp.slice(5).reduce((s, x) => s + x[1], 0);
  const segs = [...top.map(([id, v], i) => [catName(id), v, PAL[Math.min(i, 4)]]), ...(rest ? [['Tutte le altre', rest, PAL[5]]] : [])];
  if (V.rAll) segs.forEach((x, i) => x[2] = PAL[i % 5]);
  const ie = months.map(m => [m, incomeOf(m), spentBy(m).reduce((s, x) => s + x[1], 0)]);
  const ieMax = Math.max(1, ...ie.flatMap(x => [x[1], x[2]]));
  const [, inc, out] = ie[5];
  const ieText = !inc && !out ? 'Nessun movimento in questo mese.' : inc >= out ? `Hai speso ${eur(inc - out)} meno di quanto è entrato.` : `Hai speso ${eur(out - inc)} più di quanto è entrato.`;
  let assets = 0, debts = 0;
  for (const a of S.accounts) { const b = S.tx.reduce((s, t) => t.acc === a.id && t.date <= monthEnd(M) ? s + t.amount : s, 0); if (b >= 0) assets += b; else debts += b; }
  const nws = months.map(m => [m, netWorthAt(monthEnd(m))]), nwMax = Math.max(1, ...nws.map(x => Math.abs(x[1])));
  const outs = ageSeries(), ages = months.map(m => [m, ageAt(outs, monthEnd(m))]), aMax = Math.max(1, ...ages.map(x => x[1] || 0));
  const age = ages[5][1];
  const lab = m => MESI[+m.slice(5) - 1].slice(0, 3);
  return `<header class="hd bh"><h1>Report</h1><div class="mon"><button data-act="rPrev" aria-label="Mese precedente">‹</button><span>${mLabel(M)}</span>
    <button data-act="rNext" aria-label="Mese successivo">›</button></div></header>
    <section class="rc"><h3>Spese per categoria</h3><b class="big-n">${eur(total)}</b>
      ${total ? `<div class="stack">${segs.map(([, v, c]) => `<span style="width:${v / total * 100}%;background:${c}"></span>`).join('')}</div>
      <div class="leg">${segs.map(([n, v, c]) => `<div><span class="dot" style="background:${c}"></span><span class="nm">${esc(n)}</span><span class="amt">${eur(v)}</span></div>`).join('')}</div>
      ${sp.length > 5 ? `<button class="lnk" data-act="rAll">${V.rAll ? 'Mostra solo le prime 5' : `Mostra tutte le ${sp.length} categorie`}</button>` : ''}`
      : '<p class="help">Nessuna spesa in questo mese.</p>'}</section>
    <section class="rc"><h3>Entrate e uscite</h3><p class="lead">${ieText}</p>
      <div class="bars">${ie.map(([m, i, o]) => `<div class="col${m === M ? ' cur' : ''}"><div class="pair"><span class="b inc" style="height:${i / ieMax * 100}%"></span><span class="b out" style="height:${o / ieMax * 100}%"></span></div><small>${lab(m)}</small></div>`).join('')}</div>
      <div class="key"><span><span class="dot" style="background:var(--ok)"></span>Entrate ${eur(inc)}</span><span><span class="dot" style="background:var(--terra)"></span>Uscite ${eur(out)}</span></div></section>
    <section class="rc"><h3>Patrimonio netto</h3><b class="big-n ${assets + debts < 0 ? 'amt neg' : ''}">${eur(assets + debts)}</b>
      <dl class="kv flat"><dt>Attività</dt><dd>${eur(assets)}</dd><dt>Debiti</dt><dd class="amt neg">${eur(debts)}</dd></dl>
      <div class="bars">${nws.map(([m, v]) => `<div class="col${m === M ? ' cur' : ''}"><div class="pair"><span class="b ${v < 0 ? 'neg' : 'nw'}" style="height:${Math.abs(v) / nwMax * 100}%"></span></div><small>${lab(m)}</small></div>`).join('')}</div></section>
    <section class="rc"><h3>Età del denaro</h3><b class="big-n">${age == null ? '—' : age === 1 ? '1 giorno' : age + ' giorni'}</b>
      <p class="help">In media, i soldi che spendi sono entrati ${age == null ? '…' : age + ' giorni'} prima. Più cresce, più vivi con i soldi del mese prima invece che con lo stipendio appena arrivato: l'obiettivo è superare i 30 giorni.</p>
      <div class="bars sm">${ages.map(([m, v]) => `<div class="col${m === M ? ' cur' : ''}"><div class="pair"><span class="b age" style="height:${(v || 0) / aMax * 100}%"></span></div><small>${lab(m)}${v == null ? '' : '<br>' + v}</small></div>`).join('')}</div></section>`;
}

/* ---------- Altro e categorie ---------- */
function vMore() {
  return `<header class="hd"><button class="back" data-act="backBudget">‹ Budget</button></header><h1 class="ttl">Impostazioni</h1>
    <div class="env"><button class="li" data-act="manage"><span><span class="nm">Categorie</span><small>Crea, rinomina, riordina o nascondi</small></span><span class="chev">›</span></button></div>
    <section class="grp"><div class="gh"><span>Backup</span></div><div class="env">
      <button class="li" data-act="export"><span><span class="nm">Esporta backup</span><small>Un file con tutti i tuoi dati, da salvare su File o iCloud Drive</small></span><span class="chev">›</span></button>
      <label class="li" style="margin:0;font-size:16px;color:inherit;cursor:pointer"><span><span class="nm">Importa backup</span><small>Sostituisce i dati di questo dispositivo</small></span><span class="chev">›</span>
        <input type="file" id="imp" accept="application/json,.json" class="hide"></label></div></section>
    <section class="grp"><div class="gh"><span>Dati</span></div><div class="env">
      <button class="li" data-act="sample"><span><span class="nm">Carica dati di esempio</span><small>Per provare l'app; sostituisce i dati attuali</small></span><span class="chev">›</span></button>
      <button class="li" data-act="reset"><span><span class="nm amt neg">Cancella tutti i dati</span></span></button></div></section>
    <p class="foot">Quadra 0.5 · i tuoi dati restano su questo dispositivo</p>`;
}
function vManage() {
  const groups = byOrder(S.groups).map(g => {
    const cs = byOrder(S.categories.filter(c => c.groupId === g.id));
    return `<section class="grp"><div class="gh"><button class="lnk plain" data-act="editGroup" data-id="${g.id}">${esc(g.name)} ›</button>
      <button class="lnk" data-act="addCat" data-id="${g.id}">+ Categoria</button></div>
      <div class="env">${cs.map(c => `<button class="li" data-act="editCat" data-id="${c.id}"><span class="nm">${esc(c.name)}${c.hidden ? '<span class="tag">nascosta</span>' : ''}</span><span class="chev">›</span></button>`).join('')
        || '<p class="help" style="padding:10px 0">Nessuna categoria</p>'}</div></section>`;
  }).join('');
  return `<header class="hd"><button class="back" data-act="backMore">‹ Impostazioni</button><button class="mini" data-act="addGroup">Nuovo gruppo</button></header>
    <h1 class="ttl">Categorie</h1>${groups}`;
}
function move(list, item, dir) {
  const arr = byOrder(list), i = arr.indexOf(item), j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  arr.forEach((x, k) => x.order = k);
}
const catUsed = id => S.tx.some(t => t.cat === id) || Object.values(S.assigned).some(m => m[id]);
function catSheet(c, groupId) {
  const ed = !!c;
  sheet(`<h2>${ed ? 'Modifica categoria' : 'Nuova categoria'}</h2>
    <label for="k-name">Nome</label><input id="k-name" autocomplete="off" value="${esc(c?.name)}">
    <label for="k-grp">Gruppo</label><select id="k-grp">${byOrder(S.groups).map(g => `<option value="${g.id}" ${g.id === (c?.groupId || groupId) ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
    ${ed ? `<div class="row2"><button class="btn" id="k-up">Sposta su</button><button class="btn" id="k-dn">Sposta giù</button></div>
      <button class="btn wide" id="k-hide">${c.hidden ? 'Mostra nel budget' : 'Nascondi dal budget'}</button>` : ''}
    <p class="err" id="k-err"></p>
    <button class="btn pri wide" id="k-save">Salva</button>
    ${ed ? '<button class="btn danger wide" id="k-del">Elimina</button>' : ''}`, s => {
    const q = x => s.querySelector(x);
    q('#k-save').onclick = () => {
      const name = q('#k-name').value.trim(), g = q('#k-grp').value;
      if (!name) { q('#k-err').textContent = 'Dai un nome alla categoria'; return; }
      if (ed) {
        if (c.groupId !== g) { c.groupId = g; c.order = S.categories.filter(x => x.groupId === g).length; }
        c.name = name;
      } else S.categories.push({id: uid(), groupId: g, name, order: S.categories.filter(x => x.groupId === g).length, hidden: false});
      save(); closeSheet(); render();
    };
    if (!ed) { setTimeout(() => q('#k-name').focus(), 250); return; }
    const sibs = () => S.categories.filter(x => x.groupId === c.groupId);
    q('#k-up').onclick = () => { move(sibs(), c, -1); save(); render(); };
    q('#k-dn').onclick = () => { move(sibs(), c, 1); save(); render(); };
    q('#k-hide').onclick = () => { c.hidden = !c.hidden; save(); closeSheet(); render(); };
    q('#k-del').onclick = () => {
      if (catUsed(c.id)) { q('#k-err').textContent = 'Questa categoria ha transazioni o importi assegnati: puoi nasconderla.'; return; }
      S.categories = S.categories.filter(x => x.id !== c.id); save(); closeSheet(); render();
    };
  });
}
function groupSheet(g) {
  const ed = !!g;
  sheet(`<h2>${ed ? 'Modifica gruppo' : 'Nuovo gruppo'}</h2>
    <label for="g-name">Nome</label><input id="g-name" autocomplete="off" value="${esc(g?.name)}">
    ${ed ? '<div class="row2"><button class="btn" id="g-up">Sposta su</button><button class="btn" id="g-dn">Sposta giù</button></div>' : ''}
    <p class="err" id="g-err"></p>
    <button class="btn pri wide" id="g-save">Salva</button>
    ${ed ? '<button class="btn danger wide" id="g-del">Elimina gruppo</button>' : ''}`, s => {
    const q = x => s.querySelector(x);
    q('#g-save').onclick = () => {
      const name = q('#g-name').value.trim();
      if (!name) { q('#g-err').textContent = 'Dai un nome al gruppo'; return; }
      if (ed) g.name = name; else S.groups.push({id: uid(), name, order: S.groups.length});
      save(); closeSheet(); render();
    };
    if (!ed) { setTimeout(() => q('#g-name').focus(), 250); return; }
    q('#g-up').onclick = () => { move(S.groups, g, -1); save(); render(); };
    q('#g-dn').onclick = () => { move(S.groups, g, 1); save(); render(); };
    q('#g-del').onclick = () => {
      if (S.categories.some(c => c.groupId === g.id)) { q('#g-err').textContent = 'Prima sposta o elimina le categorie del gruppo.'; return; }
      S.groups = S.groups.filter(x => x.id !== g.id); save(); closeSheet(); render();
    };
  });
}

/* ---------- backup ---------- */
async function exportBackup() {
  const name = `quadra-backup-${today()}.json`;
  const file = new File([JSON.stringify(S)], name, {type: 'application/json'});
  try {
    if (navigator.canShare?.({files: [file]})) { await navigator.share({files: [file], title: 'Backup di Quadra'}); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Backup esportato');
}
async function importBackup(f) {
  let d;
  try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
  if (!valid(d)) { toast('Questo file non è un backup di Quadra'); return; }
  ask('Importare il backup?', `Contiene ${d.accounts.length} conti e ${d.tx.length} transazioni. I dati attuali di questo dispositivo verranno sostituiti.`, 'Importa', () => {
    const snap = snapshot(); S = migrate(d); processDue(); save(); go('budget'); toast('Backup importato', restore(snap));
  });
}

/* ---------- dati di esempio ---------- */
function sample() {
  const d = blank(), m = monthOf(today()), pm = addMonth(m, -1);
  const cat = n => d.categories.find(c => c.name === n).id;
  const cc = uid(), cash = uid();
  d.accounts.push({id: cc, name: 'Conto corrente', type: 'corrente', order: 0}, {id: cash, name: 'Contanti', type: 'contanti', order: 1});
  const mut = uid(), moto = uid();
  d.accounts.push({id: mut, name: 'Mutuo casa', type: 'prestito', order: 2}, {id: moto, name: 'Moto', type: 'bene', order: 3});
  const tx = (date, acc, payee, c, amount) => d.tx.push({id: uid(), date, acc, payee, cat: c, amount, memo: '', ts: Date.now() + d.tx.length});
  tx(pm + '-01', cc, 'Saldo iniziale', 'ready', 120000);
  tx(pm + '-01', cash, 'Saldo iniziale', 'ready', 15000);
  tx(pm + '-01', mut, 'Saldo iniziale', null, -8950477);
  tx(pm + '-01', moto, 'Saldo iniziale', null, 1100000);
  tx(pm + '-02', cc, 'Proprietario di casa', cat('Affitto o mutuo'), -65000);
  tx(pm + '-09', cc, 'Supermercato', cat('Spesa'), -18240);
  tx(pm + '-27', cc, 'Stipendio', 'ready', 215000);
  tx(m + '-01', cc, 'Proprietario di casa', cat('Affitto o mutuo'), -65000);
  tx(m + '-03', cc, 'Supermercato', cat('Spesa'), -8640);
  tx(m + '-04', cc, 'Fornitore gas', cat('Bollette'), -8430);
  tx(m + '-05', cash, 'Pizzeria', cat('Ristoranti'), -4600);
  tx(m + '-06', cc, 'Distributore', cat('Trasporti'), -13850);
  const A = (mm, n, v) => { d.assigned[mm] ??= {}; d.assigned[mm][cat(n)] = v; };
  A(pm, 'Affitto o mutuo', 65000); A(pm, 'Spesa', 40000); A(pm, 'Bollette', 12000); A(pm, 'Fondo emergenza', 25000);
  A(m, 'Affitto o mutuo', 65000); A(m, 'Spesa', 40000); A(m, 'Bollette', 12000); A(m, 'Internet e telefono', 2990);
  A(m, 'Trasporti', 12000); A(m, 'Ristoranti', 10000); A(m, 'Regali', 15000); A(m, 'Fondo emergenza', 20000);
  d.categories.find(c => c.name === 'Vacanze').target = {type: 'date', amount: 120000, by: addMonth(m, 7)};
  d.categories.find(c => c.name === 'Spesa').target = {type: 'month', amount: 40000};
  d.categories.find(c => c.name === 'Ristoranti').target = {type: 'month', amount: 12000};
  const t0 = today(), R = (payee, c, amount, freq, start, next, auto, acc = cc) => d.rec.push({id: uid(), payee, cat: c, amount, freq, start, next, auto, acc, end: '', memo: ''});
  R('Proprietario di casa', cat('Affitto o mutuo'), -65000, 'm1', pm + '-01', addMonth(m, 1) + '-01', true);
  R('Stipendio', 'ready', 215000, 'm1', pm + '-27', nextAfterStr(pm + '-27', 'm1', t0), false);
  R('Bolletta luce', cat('Bollette'), -9180, 'm2', fromDate((x => (x.setMonth(x.getMonth() - 2), x))(toDate(t0))), t0, false);
  R('Internet casa', cat('Internet e telefono'), -2990, 'm1', pm + '-15', nextAfterStr(pm + '-15', 'm1', addDay(t0, -1)), true);
  R('Abbonamento treno', cat('Trasporti'), -5900, 'm1', pm + '-20', nextAfterStr(pm + '-20', 'm1', addDay(t0, -1)), false);
  R('Streaming', cat('Abbonamenti'), -1299, 'm1', pm + '-10', nextAfterStr(pm + '-10', 'm1', t0), true);
  R('Assicurazione auto', cat('Assicurazioni'), -41200, 'y1', (+m.slice(0, 4) + 1) + '-03-14', (+m.slice(0, 4) + 1) + '-03-14', false);
  return d;
}
const addDay = (s, k) => { const x = toDate(s); x.setDate(x.getDate() + k); return fromDate(x); };
const nextAfterStr = (start, freq, d) => nextAfter({start, freq}, d);

/* ---------- azioni ---------- */
const ACT = {
  prevM: () => { V.month = addMonth(V.month, -1); render(); },
  nextM: () => { V.month = addMonth(V.month, 1); render(); },
  cat: id => {
    const d = compute(V.month).cats[id];
    d.avail < 0 ? coverSheet(V.month, id, -d.avail) : assignSheet(id);
  },
  fixRta: () => coverSheet(V.month, null, -compute(V.month).rta),
  more: () => { V.limit += 200; render(); },
  addRec: () => recSheet(),
  fold: id => { S.prefs.collapsed[id] = !S.prefs.collapsed[id]; save(); render(); },
  toggleView: () => { S.prefs.compact = !S.prefs.compact; save(); render(); },
  settings: () => { V.tab = 'altro'; V.manage = false; render(); main.scrollTop = 0; },
  backBudget: () => go('budget'),
  today: () => { V.month = monthOf(today()); render(); },
  revalue: id => revalueSheet(S.accounts.find(a => a.id === id)),
  rPrev: () => { V.rMonth = addMonth(V.rMonth, -1); render(); },
  rNext: () => { V.rMonth = addMonth(V.rMonth, 1); render(); },
  rAll: () => { V.rAll = !V.rAll; render(); },
  recOpen: id => recSheet(S.rec.find(r => r.id === id)),
  recOk: id => confirmRec(S.rec.find(r => r.id === id)),
  recEdit: id => editOccurrence(S.rec.find(r => r.id === id)),
  recSkip: id => skipRec(S.rec.find(r => r.id === id)),
  goRec: () => go('ricorrenti'),
  addAcc: () => accountSheet(),
  acc: id => { V.acc = id; render(); main.scrollTop = 0; },
  back: () => { V.acc = null; render(); },
  editAcc: id => accountSheet(S.accounts.find(a => a.id === id)),
  newTx: id => txSheet(null, id),
  tx: id => txSheet(S.tx.find(t => t.id === id)),
  manage: () => { V.manage = true; render(); main.scrollTop = 0; },
  backMore: () => { V.manage = false; render(); },
  addGroup: () => groupSheet(),
  editGroup: id => groupSheet(S.groups.find(g => g.id === id)),
  addCat: id => catSheet(null, id),
  editCat: id => catSheet(S.categories.find(c => c.id === id)),
  export: () => exportBackup(),
  sample: () => {
    const go2 = () => { const snap = snapshot(); S = sample(); processDue(); save(); V.month = monthOf(today()); go('budget'); toast('Dati di esempio caricati', restore(snap)); };
    S.accounts.length ? ask('Caricare i dati di esempio?', 'I dati attuali verranno sostituiti. Esporta prima un backup se vuoi tenerli.', 'Carica', go2) : go2();
  },
  reset: () => ask('Cancellare tutti i dati?', 'Conti, transazioni e budget di questo dispositivo spariranno.', 'Cancella tutto', () => {
    const snap = snapshot(); S = blank(); save(); go('budget'); toast('Dati cancellati', restore(snap));
  })
};
main.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) ACT[b.dataset.act]?.(b.dataset.id);
});
main.addEventListener('input', e => {
  if (e.target.id === 's-q') { V.q = e.target.value; V.limit = 200; $('#s-list').innerHTML = speseList(); }
});
main.addEventListener('change', e => {
  if (e.target.id === 's-acc') { V.qAcc = e.target.value; V.limit = 200; $('#s-list').innerHTML = speseList(); }
  if (e.target.id === 'imp' && e.target.files[0]) { importBackup(e.target.files[0]); e.target.value = ''; }
});
document.querySelectorAll('.tab [data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));

processDue();
render();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { processDue(); if (!document.querySelector('.ov')) render(); }
});
try { navigator.storage?.persist?.().catch(() => {}); } catch (e) {}
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // Una nuova versione è stata installata: propone di ricaricare (i dati restano sul dispositivo).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadSW) toast('Nuova versione di Quadra pronta', () => location.reload(), 'Aggiorna', 30000);
  });
}
}
