// dataKex — synchronisation des shasses par Google Drive (dossier caché appDataFolder)
// Fichier partagé entre dataKex PC et dataKex Shasses (téléphone).
// Format du fichier Drive : { v:1, t, profs:{uid:{n,g}}, hunts:[{...shasse, mt}], del:{id:t} }
// Fusion : pour chaque shasse, la version modifiée le plus récemment (mt) gagne ; une suppression gagne toujours,
// sauf si la shasse a été restaurée depuis la corbeille du PC après la suppression (rv).
const KSync = (() => {
  const FILE = 'hunts.json', API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  async function req(tok, url, opt = {}) {
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + tok, ...(opt.headers || {}) } });
    if (r.status === 401 || r.status === 403) { const e = new Error('auth ' + r.status); e.auth = true; throw e; }
    if (!r.ok) throw new Error('drive ' + r.status);
    return r;
  }
  async function find(tok) {
    const r = await req(tok, API + '/files?spaces=appDataFolder&fields=files(id,modifiedTime)&orderBy=modifiedTime%20desc&q=' + encodeURIComponent(`name='${FILE}'`));
    const j = await r.json(); return j.files && j.files[0] ? j.files[0].id : null;
  }
  async function pull(tok) {
    const id = await find(tok); if (!id) return { id: null, data: null };
    const r = await req(tok, API + '/files/' + id + '?alt=media'); let data = null; try { data = await r.json(); } catch (e) { }
    return { id, data };
  }
  async function push(tok, id, data) {
    const body = JSON.stringify(data);
    if (id) { await req(tok, UP + '/files/' + id + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }); return id; }
    const b = 'dk' + Date.now().toString(36);
    const mp = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
    const r = await req(tok, UP + '/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: mp });
    return (await r.json()).id;
  }
  function merge(a, b) {
    const del = { ...(a.del || {}) };
    for (const [k, t] of Object.entries(b.del || {})) if (!(del[k] >= t)) del[k] = t;
    const m = {};
    for (const h of [...(a.hunts || []), ...(b.hunts || [])]) { if (!h || !h.id) continue; const o = m[h.id]; if (!o || (h.mt || 0) > (o.mt || 0)) m[h.id] = h; }
    // 5.5.1: a deletion always wins over edits; only a hunt restored from the PC trash afterwards (rv) comes back
    const hunts = Object.values(m).filter(h => !(del[h.id] >= (h.rv || 0)));
    for (const h of hunts) delete del[h.id];
    const lim = Date.now() - 180 * 864e5; for (const k in del) if (del[k] < lim) delete del[k];
    return { hunts, del };
  }
  // listes de souhaits (5.10.2) : la structure (wish) vient seulement du PC ; la progression (wp) est fusionnée case par case,
  // { idListe: { clé d'élément: [obtenu 0/1, quantité obtenue, t] } }, la modification la plus récente (t) gagne
  function mergeWp(a, b, wish) {
    const out = {};
    for (const src of [a || {}, b || {}]) for (const [l, m] of Object.entries(src)) { const o = out[l] ||= {};
      for (const [k, v] of Object.entries(m || {})) if (Array.isArray(v) && (!o[k] || (v[2] || 0) > (o[k][2] || 0))) o[k] = v; }
    if (wish) for (const l of Object.keys(out)) if (!wish.some(w => w.id === l)) delete out[l];
    return out;
  }
  const key = d => JSON.stringify([[...(d.hunts || [])].sort((x, y) => x.id < y.id ? -1 : 1), Object.entries(d.del || {}).sort(), d.profs || {}, d.wish || [], d.wp || {}]);
  // local : { hunts, del, profs?, wish?, wp? } (profs et wish fournis seulement par le PC). Renvoie le contenu fusionné.
  async function sync(tok, local) {
    const { id, data } = await pull(tok);
    const r = merge(local, data || {});
    const wish = local.wish || (data && data.wish) || [];
    const out = { v: 1, t: Date.now(), profs: local.profs || (data && data.profs) || {}, hunts: r.hunts, del: r.del, wish, wp: mergeWp(local.wp, data && data.wp, wish) };
    if (!data || key(out) !== key(data)) await push(tok, id, out);
    return out;
  }
  return { SCOPE, sync, merge };
})();
