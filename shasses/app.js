// dataKex Shasses — appli téléphone (shasses et listes de souhaits, synchro Google Drive)
const CLIENT_ID = '1016441356356-kt88c1miei006n36kb78rika564jtdpp.apps.googleusercontent.com';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtN = x => Math.round(x).toLocaleString('fr');
const pct = x => (x * 100).toLocaleString('fr', { maximumFractionDigits: x < 0.1 ? 2 : 1 }) + ' %';
const unitN = (n, u) => n < 2 ? u.replace(/s$/, '') : u;

// ---------------------------------------------------------------- état local
const SK = 'dk-shasses';
let st = { hunts: [], del: {}, profs: {}, wish: [], wp: {}, last: 0, tok: '', exp: 0, was: false };
try { st = { ...st, ...JSON.parse(localStorage.getItem(SK) || '{}') }; } catch (e) { }
const persist = () => { try { localStorage.setItem(SK, JSON.stringify(st)); } catch (e) { } };
const touch = h => { h.mt = Date.now(); persist(); queueSync(); };

// ---------------------------------------------------------------- données de jeu
let D = null, GM = {}, PK = {}, BL = {};
const VG_GEN = { 3: 2, 4: 2, 5: 3, 6: 3, 7: 3, 8: 4, 9: 4, 10: 4, 11: 5, 12: 3, 13: 3, 14: 5, 15: 6, 16: 6, 17: 7, 18: 7, 19: 7, 20: 8, 21: 8, 22: 8, 23: 9, 24: 9, 25: 9 };
const HUNT_VGS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
const BREED_VGS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 20, 21, 23];
const huntBase = vg => (VG_GEN[vg] || 9) <= 5 ? 8192 : 4096;
const hasCharm = vg => vg >= 14 && vg <= 24;
const charmRolls = vg => vg === 22 || vg === 24 ? 3 : 2;
const num = (k, l, max) => ({ k, l, type: 'num', max }), sel = (k, l, opts) => ({ k, l, type: 'sel', opts });
const thr = (x, T) => T.reduce((a, [v, r]) => x >= v ? r : a, 0);
const M = {
  wild: { n: 'Rencontres sauvages', u: 'rencontres', vgs: HUNT_VGS, charm: 1, rolls: () => 1 },
  sr: { n: 'Soft reset (rencontre fixe)', u: 'resets', vgs: HUNT_VGS.filter(v => v <= 21), charm: 1, rolls: () => 1 },
  gift: { n: 'Soft reset (cadeau, Pokémon de départ)', u: 'resets', vgs: HUNT_VGS.filter(v => v <= 21), rolls: () => 1 },
  eggs: { n: 'Œufs (reproduction classique)', u: 'œufs', vgs: BREED_VGS, charm: 1, rolls: () => 1 },
  breed2: { n: 'Reproduction avec un parent chromatique', u: 'œufs', vgs: [3, 4], p: () => 1 / 64, note: 'Le bébé doit être du sexe opposé au parent chromatique.' },
  masuda: { n: 'Méthode Masuda', u: 'œufs', vgs: BREED_VGS.filter(v => v >= 8), charm: 1, rolls: (h, vg) => vg <= 10 ? 5 : 6 },
  radar: { n: 'Poké Radar', u: 'rencontres', vgs: [8, 9, 15, 21], params: [num('chain', 'Chaîne', 40)],
    p: (h, vg) => { const c = Math.min(40, +h.chain || 0); return vg <= 9 ? Math.ceil(65535 / (8200 - c * 200)) / 65536 : Math.ceil(65535 / (4100 - c * 100)) / 65536; }, note: 'Probabilité pour chaque herbe qui brille.' },
  safari: { n: 'Safari des Amis', u: 'rencontres', vgs: [15], charm: 1, rolls: () => 5 },
  fishing: { n: 'Pêche à la chaîne', u: 'pêches', vgs: [15, 16], charm: 1, params: [num('chain', 'Prises consécutives', 999)], rolls: h => 1 + 2 * Math.min(20, +h.chain || 0) },
  dexnav: { n: 'Navi-Dex', u: 'rencontres', vgs: [16], charm: 1, rolls: () => 1, note: 'Le niveau de recherche ajoute des chances supplémentaires impossibles à calculer exactement : la probabilité affichée est le minimum garanti.' },
  sos: { n: 'Appels à l’aide (chaîne SOS)', u: 'rencontres', vgs: [17, 18], charm: 1, params: [num('chain', 'Chaîne', 255)], rolls: h => 1 + thr(+h.chain || 0, [[11, 4], [21, 8], [31, 12]]) },
  combo: { n: 'Combo de captures', u: 'rencontres', vgs: [19], charm: 1, params: [num('chain', 'Combo', 999), sel('lure', 'Parfum', [[0, 'Non'], [1, 'Oui']])],
    rolls: h => 1 + thr(+h.chain || 0, [[11, 3], [21, 7], [31, 11]]) + (+h.lure ? 1 : 0) },
  battled: { n: 'Pokémon vaincus (compteur du Pokédex)', u: 'rencontres', vgs: [20], charm: 1, params: [num('chain', 'Vaincus', 9999)],
    rolls: h => 1 + thr(+h.chain || 0, [[50, 1], [100, 2], [200, 3], [300, 4], [500, 5]]), note: 'Estimation : le jeu ajoute aussi des Pokémon « brillants » au hasard.' },
  dynamax: { n: 'Aventures Dynamax', u: 'aventures', vgs: [20], p: h => +h.charm ? 1 / 100 : 1 / 300, charmFlat: 1 },
  pla: { n: 'Rencontres sauvages et apparitions massives', u: 'rencontres', vgs: [22], charm: 1,
    params: [sel('lvl', 'Recherches du Pokédex', [[0, 'Inachevées'], [1, 'Niveau 10'], [3, 'Parfaites']]), sel('out', 'Apparition', [[0, 'Aucune'], [25, 'Apparition massive'], [12, 'Apparition massive variée']])],
    rolls: h => 1 + (+h.lvl || 0) + (+h.out || 0) },
  sv: { n: 'Rencontres sauvages et apparitions massives', u: 'rencontres', vgs: [23], charm: 1,
    params: [sel('out', 'Apparition massive vaincue', [[0, 'Aucune / moins de 30'], [1, '30 – 59'], [2, '60 +']]), sel('sp', 'Rencontre Brillante', [[0, 'Aucune'], [1, 'Niveau 1'], [2, 'Niveau 2'], [3, 'Niveau 3']])],
    rolls: h => 1 + (+h.out || 0) + (+h.sp || 0) },
  tera: { n: 'Raids Téracristal', u: 'raids', vgs: [23], rolls: () => 1 },
  za: { n: 'Rencontres sauvages', u: 'rencontres', vgs: [24], charm: 1,
    params: [sel('sp', 'Rencontre Brillante (Distorsion)', [[0, 'Aucune'], [1, 'Niveau 1'], [2, 'Niveau 2'], [3, 'Niveau 3']])], rolls: h => 1 + (+h.sp || 0) },
};
const methodsOf = vg => Object.entries(M).filter(([k, m]) => m.vgs.includes(vg) && !(k === 'wild' && (vg === 22 || vg === 23 || vg === 24)));
function huntP(h) {
  const vg = GM[h.game]?.vg, m = M[h.method]; if (!m || !vg) return 0;
  if (m.p) return m.p(h, vg);
  const rolls = m.rolls(h, vg) + (m.charm && +h.charm && hasCharm(vg) ? charmRolls(vg) : 0);
  return 1 - Math.pow(1 - 1 / huntBase(vg), rolls);
}
const inVg = (pk, vg) => !!(pk.b & (1 << D.hv.indexOf(vg)));
const ballsOf = vg => D.balls.filter(b => b[2] & (1 << (VG_GEN[vg] || 9)));
const huntTitle = h => PK[h.pid]?.n || (h.n || '?').split(' — ')[0];
const profName = u => { const p = st.profs[u]; return p ? (typeof p === 'string' ? p : p.n) : 'profil inconnu'; };
const profGame = u => { const p = st.profs[u]; return p && typeof p === 'object' ? +p.g || 0 : 0; };

// historique, identique à dataKex PC
const HUNT_GAP = 30 * 60 * 1000;
const huntLog = (h, e) => (h.hist ||= []).push({ t: Date.now(), ...e });
function huntSet(h, v, kind) {
  const old = Math.max(0, +h.count || 0); v = Math.max(0, Math.round(+v || 0)); if (v === old) return false; const now = Date.now(); h.hist ||= [];
  if (kind === 'click' && v === old + 1) { const L = h.hist[h.hist.length - 1];
    if (L && L.k === 's' && L.b === old && now - (L.t2 || L.t) < HUNT_GAP) { L.b = v; L.t2 = now; } else h.hist.push({ k: 's', t: now, t2: now, a: old, b: v }); }
  else h.hist.push({ k: 'm', t: now, a: old, b: v, big: Math.abs(v - old) > 50 ? 1 : 0 });
  h.count = v; return true;
}

// ---------------------------------------------------------------- interface
let cur = null, screen = 'list', tab = 'hunts';
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2200); }
function dlg(title, body, okTxt, read) {
  return new Promise(res => {
    const el = document.createElement('div'); el.className = 'dlg';
    el.innerHTML = `<div><h2>${esc(title)}</h2>${body}<div class="row"><button class="btn ghost" data-x="0">Annuler</button><button class="btn pri" data-x="1">${esc(okTxt)}</button></div></div>`;
    document.body.appendChild(el);
    el.onclick = e => { const b = e.target.closest('[data-x]'); if (e.target === el || b) { const v = b && b.dataset.x === '1' ? (read ? read(el) : true) : null; el.remove(); res(v); } };
  });
}
const confirmDlg = (title, text, ok) => dlg(title, `<p>${esc(text)}</p>`, ok);
function go(s, id) { screen = s; cur = id ?? cur; if (s !== 'hunt') releaseWake(); render(); window.scrollTo(0, 0); }
window.onpopstate = () => { const home = tab === 'lists' ? 'lists' : 'list'; if (screen !== home) { screen = home; render(); } };
function setTop(t, back) { $('#title').textContent = t; $('#back').hidden = !back; $('#tabs').hidden = !!back; $$('#tabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tab)); }
$$('#tabs [data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; go(tab === 'lists' ? 'lists' : 'list'); });
$('#back').onclick = () => history.back();
function pushNav() { history.pushState({}, ''); }

function render() {
  if (!D) return;
  if (screen === 'hunt' && st.hunts.find(h => h.id === cur)) return renderHunt();
  if (screen === 'new') return renderNew();
  if (screen === 'wl' && st.wish.find(w => w.id === cur)) return renderWish();
  if (screen === 'lists' || (screen === 'wl' && tab === 'lists')) { screen = 'lists'; return renderLists(); }
  screen = 'list'; renderList();
}
function renderList() {
  setTop('Shasses', false);
  const L = [...st.hunts].sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.mt || b.t0 || 0) - (a.mt || a.t0 || 0));
  const item = h => { const m = M[h.method]; return `<div class="item ${h.done ? 'done' : ''}" data-h="${h.id}"><div class="t"><b>${h.done ? '✓ ' : ''}${esc(huntTitle(h))}</b><small>${esc(GM[h.game]?.n || '')} · ${esc(profName(h.prof))}</small></div><div class="n">${fmtN(+h.count || 0)}<small> ${esc(unitN(+h.count || 0, m?.u || ''))}</small></div></div>`; };
  const on = L.filter(h => !h.done), off = L.filter(h => h.done);
  $('#view').innerHTML = (L.length ? (on.length ? `<div class="sec">En cours</div>${on.map(item).join('')}` : '') + (off.length ? `<div class="sec">Terminées</div>${off.map(item).join('')}` : '')
    : `<div class="empty">${st.was ? 'Aucune shasse.' : 'Connecte-toi à Google Drive pour récupérer les shasses de dataKex.'}</div>`) + `<button class="fab" id="add" aria-label="Nouvelle shasse">+</button>`;
  $$('[data-h]').forEach(x => x.onclick = () => { pushNav(); go('hunt', x.dataset.h); });
  $('#add').onclick = () => { if (!Object.keys(st.profs).length) { toast('Synchronise d’abord avec dataKex sur PC'); return; } pushNav(); go('new'); };
}
function renderHunt() {
  const h = st.hunts.find(x => x.id === cur), g = GM[h.game], vg = g?.vg, m = M[h.method] || M.wild;
  const prob = huntP(h), n = Math.max(0, +h.count || 0), cum = 1 - Math.pow(1 - prob, n);
  const need = q => prob > 0 ? Math.ceil(Math.log(1 - q) / Math.log(1 - prob)) : 0;
  const charmTxt = (m.charm || m.charmFlat) && hasCharm(vg) ? (+h.charm ? 'avec Charme Chroma' : 'sans Charme Chroma') : '';
  const ball = h.ball && D.balls.find(b => b[0] === h.ball);
  const lock = h.done;
  const pars = (m.params || []).map(q => q.type === 'num' ? `<label class="f">${esc(q.l)}<input type="number" inputmode="numeric" min="0" max="${q.max}" data-p="${q.k}" value="${+h[q.k] || 0}" ${lock ? 'disabled' : ''}></label>`
    : `<label class="f">${esc(q.l)}<select data-p="${q.k}" ${lock ? 'disabled' : ''}>${q.opts.map(([v, l]) => `<option value="${v}" ${+(h[q.k] || 0) === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`).join('');
  setTop(huntTitle(h), true);
  $('#view').innerHTML = `<div class="info">${esc(g?.n || '')} · ${esc(m.n)}${charmTxt ? ' · ' + charmTxt : ''}<br>${esc(profName(h.prof))}${ball ? ' · ' + esc(ball[1]) : ''}</div>
    ${lock ? `<div class="done-l">✓ Capturé le ${new Date(h.t1).toLocaleDateString('fr')} après ${fmtN(n)} ${esc(unitN(n, m.u))}${h.balls ? ` · ${fmtN(h.balls)} ${h.balls < 2 ? 'Ball lancée' : 'Balls lancées'}` : ''}</div>`
      : `<button class="plus" id="plus">+1</button>`}
    <div class="cnt"><input type="number" inputmode="numeric" min="0" id="cnt" value="${n}" ${lock ? 'disabled' : ''}>${lock ? '' : '<button class="btn" id="minus">−1</button>'}</div>
    <div class="unit">${esc(m.u)}</div>
    ${pars ? `<div class="pars">${pars}</div>` : ''}
    <div class="odds"><div><b>${prob > 0 ? '1/' + fmtN(1 / prob) : '—'}</b><span>chance par ${esc(m.u.replace(/s$/, ''))}</span></div>
      <div><b>${pct(cum)}</b><span>probabilité d’avoir trouvé le shiny</span></div>
      <div><b>${fmtN(need(.5))} / ${fmtN(need(.9))}</b><span>pour 50 % / 90 % de chances</span></div></div>
    ${m.note ? `<div class="note">${esc(m.note)}</div>` : ''}
    <div class="row">${lock ? '<button class="btn ghost" id="reopen">Rouvrir</button>' : '<button class="btn ok" id="caught">✓ Capturé</button>'}<button class="btn danger" id="del">Supprimer</button></div>
    <div class="small">Début : ${new Date(h.t0).toLocaleDateString('fr')}</div>`;
  const upd = () => { touch(h); renderHunt(); };
  if (!lock) {
    $('#plus').onclick = () => { huntSet(h, n + 1, 'click'); navigator.vibrate?.(15); upd(); };
    $('#minus').onclick = () => { if (huntSet(h, n - 1, 'typed')) upd(); };
    $('#cnt').onchange = e => { if (huntSet(h, e.target.value, 'typed')) upd(); };
    $$('[data-p]').forEach(i => i.onchange = () => { h[i.dataset.p] = Math.max(0, Math.round(+i.value || 0)); const lab = i.closest('label').firstChild.textContent.trim();
      huntLog(h, { k: 'p', x: `${lab} = ${i.tagName === 'SELECT' ? i.selectedOptions[0].textContent : i.value}` }); upd(); });
    $('#caught').onclick = async () => {
      const bs = vg ? ballsOf(vg) : [];
      const r = await dlg('Shiny capturé !', `<p>Terminer la shasse de ${esc(huntTitle(h))} ? Le compteur sera figé.</p>
        <label class="f">Capturé avec<select id="cb"><option value="0">—</option>${bs.map(b => `<option value="${b[0]}" ${b[0] === h.ball ? 'selected' : ''}>${esc(b[1])}</option>`).join('')}</select></label>
        <label class="f">Nombre de Balls lancées<input type="number" inputmode="numeric" min="1" id="cbn" value="1"></label>`, 'Capturé',
        el => ({ ball: +$('#cb', el).value, balls: Math.max(1, Math.round(+$('#cbn', el).value || 1)) }));
      if (!r) return; h.ball = r.ball; h.balls = r.balls; h.done = true; h.t1 = Date.now(); huntLog(h, { k: 'c', b: n }); upd(); toast('Félicitations !');
    };
    wake();
  } else $('#reopen').onclick = async () => { if (!await confirmDlg('Rouvrir la shasse', 'Le compteur pourra de nouveau être modifié.', 'Rouvrir')) return; h.done = false; delete h.t1; huntLog(h, { k: 'o' }); upd(); };
  $('#del').onclick = async () => {
    if (!await confirmDlg('Supprimer la shasse', `Supprimer la shasse de ${huntTitle(h)} ? Sur le PC, elle restera récupérable dans Réglages › Éléments enregistrés.`, 'Supprimer')) return;
    st.hunts = st.hunts.filter(x => x !== h); st.del[h.id] = Date.now(); persist(); queueSync(); history.back();
  };
}
// ---------------------------------------------------------------- listes de souhaits (créées sur le PC ; ici on coche seulement)
const KIND = { p: 'Pokémon', i: 'Objet', m: 'Attaque', a: 'Talent', t: 'Texte' };
const wiKeys = w => { const c = {}; return w.items.map(e => { const b = e.k + ':' + e.id; c[b] = (c[b] || 0) + 1; return b + '#' + c[b]; }); };
const wiVal = (w, k) => (st.wp[w.id] || {})[k] || [0, 0, 0];
const wiGot = (e, v) => e.q > 1 ? v[1] >= e.q : !!v[0];
function renderLists() {
  setTop('Listes de souhaits', false);
  const item = w => { const ks = wiKeys(w), done = w.items.filter((e, i) => wiGot(e, wiVal(w, ks[i]))).length;
    return `<div class="item ${w.items.length && done === w.items.length ? 'done' : ''}" data-w="${w.id}"><div class="t"><b>${esc(w.name)}</b><small>${esc([GM[w.game]?.n, profName(w.prof)].filter(Boolean).join(' · '))}</small></div><div class="n">${done}<small> / ${w.items.length}</small></div></div>`; };
  $('#view').innerHTML = st.wish.length ? st.wish.map(item).join('') + '<div class="small">Les listes se créent et se modifient dans dataKex sur PC.</div>'
    : `<div class="empty">${st.was ? 'Aucune liste de souhaits. Crée-les dans dataKex sur PC.' : 'Connecte-toi à Google Drive pour récupérer les listes de souhaits de dataKex.'}</div>`;
  $$('[data-w]').forEach(x => x.onclick = () => { pushNav(); go('wl', x.dataset.w); });
}
function renderWish() {
  const w = st.wish.find(x => x.id === cur), ks = wiKeys(w);
  setTop(w.name, true);
  const rows = w.items.map((e, i) => { const v = wiVal(w, ks[i]), got = wiGot(e, v);
    const name = e.k === 'm' ? `<span class="wmv" style="--c:${esc(e.c || '#888')}">${esc(e.n)}</span>` : `<b>${esc(e.n)}</b>`;
    const ctl = e.q > 1 ? `<div class="wq"><button class="btn" data-dec="${i}" ${v[1] <= 0 ? 'disabled' : ''}>−</button><span>${v[1]} / ${e.q}</span><button class="btn" data-inc="${i}" ${v[1] >= e.q ? 'disabled' : ''}>+</button></div>`
      : `<input type="checkbox" class="wck" data-ck="${i}" ${got ? 'checked' : ''}>`;
    return `<div class="witem ${got ? 'got' : ''} ${e.s ? 'sub' : ''}"><div class="t">${name}<small>${esc(KIND[e.k] || '')}</small></div>${e.l ? `<span class="wl">${esc(e.l)}</span>` : ''}${ctl}</div>`; }).join('');
  $('#view').innerHTML = `<div class="info">${esc([GM[w.game]?.n, profName(w.prof)].filter(Boolean).join(' · '))}</div>${rows || '<div class="empty">Liste vide.</div>'}
    <div class="small">Ici, tu peux seulement cocher les éléments obtenus ou indiquer la quantité obtenue. Le reste se modifie dans dataKex sur PC.</div>`;
  const set = (i, g, n) => { (st.wp[w.id] ||= {})[ks[i]] = [g ? 1 : 0, n, Date.now()]; persist(); queueSync(); renderWish(); };
  $$('[data-ck]').forEach(c => c.onchange = () => { const i = +c.dataset.ck; set(i, c.checked, c.checked ? 1 : 0); });
  $$('[data-inc]').forEach(b => b.onclick = () => { const i = +b.dataset.inc, e = w.items[i], n = Math.min(e.q, wiVal(w, ks[i])[1] + 1); set(i, n >= e.q, n); });
  $$('[data-dec]').forEach(b => b.onclick = () => { const i = +b.dataset.dec, e = w.items[i], n = Math.max(0, wiVal(w, ks[i])[1] - 1); set(i, n >= e.q, n); });
}
function renderNew() {
  setTop('Nouvelle shasse', true);
  const profs = Object.keys(st.profs);
  const s = renderNew.s ||= { prof: profs[0], game: D.games.find(g => g[0] && g[2] === 23)?.[0] || D.games[0][0], pid: 0, method: '', charm: 0, ball: 0, q: '' };
  if (!st.profs[s.prof]) s.prof = profs[0];
  const pg = profGame(s.prof); if (pg && GM[pg]) s.game = pg;
  const vg = GM[s.game].vg, ms = methodsOf(vg); if (!ms.some(([k]) => k === s.method)) s.method = ms[0][0];
  const m = M[s.method], ch = (m.charm || m.charmFlat) && hasCharm(vg);
  const pk = PK[s.pid]; if (pk && !inVg(pk, vg)) s.pid = 0;
  const bs = ballsOf(vg); if (!bs.some(b => b[0] === s.ball)) s.ball = 0;
  $('#view').innerHTML = `<label class="f">Profil<select id="nP">${profs.map(u => `<option value="${esc(u)}" ${u === s.prof ? 'selected' : ''}>${esc(profName(u))}</option>`).join('')}</select></label>
    <label class="f">Jeu${pg ? `<input disabled value="${esc(GM[pg].n)}">` : `<select id="nG">${D.games.map(g => `<option value="${g[0]}" ${g[0] === s.game ? 'selected' : ''}>${esc(g[1])}</option>`).join('')}</select>`}</label>
    <label class="f">Pokémon<input id="nQ" type="search" placeholder="Rechercher…" value="${esc(s.pid ? PK[s.pid].n : s.q)}" autocomplete="off"><div class="list" id="nL"></div></label>
    <label class="f">Méthode<select id="nM">${ms.map(([k, x]) => `<option value="${k}" ${k === s.method ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label>
    ${ch ? `<div class="sw"><span>Charme Chroma</span><input type="checkbox" id="nC" ${s.charm ? 'checked' : ''}></div>` : ''}
    <label class="f">Poké Ball<select id="nB"><option value="0">—</option>${bs.map(b => `<option value="${b[0]}" ${b[0] === s.ball ? 'selected' : ''}>${esc(b[1])}</option>`).join('')}</select></label>
    <div class="row"><button class="btn pri" id="nOk" ${s.pid ? '' : 'disabled'}>Créer la shasse</button></div>`;
  const norm = x => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = () => { const q = norm(s.q.trim()); const L = q ? D.pk.filter(p => inVg(p, vg) && norm(p.n).includes(q)).slice(0, 60) : [];
    $('#nL').innerHTML = L.map(p => `<div data-p="${p.id}" class="${p.id === s.pid ? 'on' : ''}">${esc(p.n)}</div>`).join(''); $('#nL').style.display = L.length ? '' : 'none';
    $$('#nL [data-p]').forEach(x => x.onclick = () => { s.pid = +x.dataset.p; s.q = ''; renderNew(); }); };
  list();
  $('#nQ').oninput = e => { s.q = e.target.value; s.pid = 0; $('#nOk').disabled = true; list(); };
  $('#nP').onchange = e => { s.prof = e.target.value; renderNew(); };
  $('#nG') && ($('#nG').onchange = e => { s.game = +e.target.value; renderNew(); });
  $('#nM').onchange = e => { s.method = e.target.value; renderNew(); };
  $('#nC') && ($('#nC').onchange = e => { s.charm = e.target.checked ? 1 : 0; });
  $('#nB').onchange = e => { s.ball = +e.target.value; };
  $('#nOk').onclick = () => {
    const p = PK[s.pid]; if (!p) return;
    const h = { id: uid(), prof: s.prof, n: `${p.n} — ${GM[s.game].n}`, game: s.game, pid: s.pid, method: s.method, charm: ch ? s.charm : 0, ball: s.ball, count: 0, t0: Date.now(), hist: [] };
    st.hunts.push(h); renderNew.s = null; touch(h); cur = h.id; screen = 'hunt'; history.replaceState({}, ''); render();
  };
}

// écran allumé pendant une shasse
let wl = null;
async function wake() { try { if (!wl && 'wakeLock' in navigator) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) { } }
function releaseWake() { try { wl?.release(); } catch (e) { } wl = null; }

// ---------------------------------------------------------------- connexion Google et synchro
let tc = null, syncing = false, again = false, qT = null;
const tokOk = () => st.tok && Date.now() < st.exp;
function bar() {
  const b = $('#bar');
  if (!tokOk()) { b.hidden = false; b.innerHTML = `<span>${st.was ? 'Synchro en pause : reconnecte-toi.' : 'Synchro Google Drive non connectée.'}</span><button class="btn pri" id="login">${st.was ? 'Reconnecter' : 'Se connecter'}</button>`; $('#login').onclick = login; }
  else b.hidden = true;
  $('#syncBtn').classList.toggle('err', !tokOk());
}
window.gisReady = () => { if (!window.google?.accounts) return;
  tc = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: KSync.SCOPE, callback: r => {
    if (r && r.access_token) { st.tok = r.access_token; st.exp = Date.now() + (r.expires_in - 120) * 1000; st.was = true; persist(); bar(); syncNow(); }
  }, error_callback: () => toast('Connexion annulée') });
};
function login() { if (!tc) { toast('Pas de connexion internet'); return; } tc.requestAccessToken({ prompt: st.was ? '' : 'consent' }); }
function queueSync() { clearTimeout(qT); qT = setTimeout(syncNow, 1500); }
async function syncNow() {
  if (!tokOk()) { bar(); return; }
  if (syncing) { again = true; return; }
  syncing = true; $('#syncBtn').classList.add('spin');
  try {
    const before = JSON.stringify([st.hunts, st.wish, st.wp]);
    const sentWp = JSON.stringify(st.wp);
    const out = await KSync.sync(st.tok, { hunts: st.hunts, del: st.del, wp: st.wp });
    // ne pas écraser une modification faite pendant la synchro
    const local = Object.fromEntries(st.hunts.map(h => [h.id, h]));
    st.hunts = out.hunts.map(h => local[h.id] && (local[h.id].mt || 0) > (h.mt || 0) ? local[h.id] : h);
    st.del = out.del; st.profs = out.profs || st.profs; st.wish = out.wish || [];
    // progression des listes : garder une case modifiée ici pendant la synchro
    const wp = out.wp || {}; if (JSON.stringify(st.wp) !== sentWp) for (const [l, m] of Object.entries(st.wp)) for (const [k, v] of Object.entries(m)) { const o = (wp[l] ||= {}); if (!o[k] || v[2] > o[k][2]) o[k] = v; }
    st.wp = wp; st.last = Date.now(); persist();
    if (JSON.stringify([st.hunts, st.wish, st.wp]) !== before && !$('.dlg') && !(document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName))) render();
  } catch (e) {
    if (e.auth) { st.tok = ''; st.exp = 0; persist(); }
    else if (navigator.onLine) toast('Synchro impossible pour le moment');
  } finally { syncing = false; $('#syncBtn').classList.remove('spin'); bar(); if (again) { again = false; queueSync(); } }
}
$('#syncBtn').onclick = () => tokOk() ? syncNow().then(() => toast('Synchronisé')) : login();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { syncNow(); if (screen === 'hunt') wake(); } });
window.addEventListener('online', syncNow);
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 30000);

// ---------------------------------------------------------------- démarrage
(async () => {
  try {
    D = await fetch('data.json').then(r => r.json());
    D.games.forEach(g => GM[g[0]] = { id: g[0], n: g[1], vg: g[2] });
    D.pk = D.pk.map(p => ({ id: p[0], n: p[1], b: p[2] })); D.pk.forEach(p => PK[p.id] = p);
  } catch (e) { $('#view').innerHTML = '<div class="empty">Impossible de charger l’appli.</div>'; return; }
  render(); bar(); syncNow();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
