/* Shared helpers for the proto2 council tool prototypes (D, E, F).
   Exposes window.CC. Pages call: const T = await CC.load(); then build their UI. */
(function () {
  const COL = {
    blue: '#147dd9', violet: '#503bd9', pink: '#d943c0', pinkInk: '#b8329f', cyan: '#0bd9d9',
    navy: '#071e3d', deep: '#0d4f9c', teal: '#18b8c9', ink2: '#47566f', ink3: '#626f87', rule: '#dfe4ee', wash: '#f3f6fb',
    // series colours for up to 3 compared councils, then region and UK
    series: ['#d943c0', '#147dd9', '#503bd9'], region: '#18b8c9', uk: '#071e3d',
    bands: ['#cfe5f8', '#7fb6ea', '#d943c0', '#071e3d'],
    fuel: { PHEV: '#d943c0', BEV: '#0bd9d9', ICE: '#071e3d' }, vans: '#d943c0', cars: '#0d4f9c',
  };
  const BAND_NAMES = ['Under 1.5 t', '1.5 to 2 t', '2 to 2.4 t', '2.4 t and over'];
  const FUEL_NAMES = { ICE: 'Petrol, diesel and hybrid', BEV: 'Electric', PHEV: 'Plug-in hybrid' };
  const BAY = { L: 4800, W: 2400 }; // standard UK parking bay, mm

  // ---------- formatting ----------
  const fmt = (n, d = 0) => (n == null || Number.isNaN(n) ? '–' : Number(n).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const pct = (n, d = 1) => (n == null ? '–' : `${fmt(n, d)}%`);
  const sgn = (n, d = 0) => (n == null ? '–' : `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n), d)}`);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const title = (g) => g.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\b(Bmw|Mg|Byd|Kgm|Vw|Ds|Gwm|Xc\d+|Rx|Nx|Gle|Glc|Gls|Eqc|Id\d|Ev\d|X\d|Q\d|Gv\d+)\b/g, (s) => s.toUpperCase());

  // Plain display name: DfT writes some councils as "Bristol, City of"; people say "City of Bristol".
  const dname = (p) => {
    if (!p) return '';
    if (p.type === 'uk') return 'United Kingdom';
    const m = /^(.*), (City|County) of$/.exec(p.name);
    return m ? (m[2] === 'City' ? `City of ${m[1]}` : m[1]) : p.name;
  };

  // ---------- data ----------
  async function load() {
    let D;
    const busy = document.createElement('p');
    busy.className = 'cc-loading'; busy.setAttribute('role', 'status');
    busy.textContent = 'Loading the figures for every council…';
    const top = document.querySelector('.cc-top');
    if (top) top.after(busy); else document.body.prepend(busy);
    try {
      const r = await fetch('../data/council.json');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      D = await r.json();
      busy.remove();
    } catch (e) {
      busy.className = 'cc-loading cc-error';
      busy.innerHTML = location.protocol === 'file:'
        ? 'Could not load the data. Open this page through the local server (http://localhost:4317/proto2/), not as a file.'
        : 'Could not load the data. Check your connection and <a href="">reload the page</a>.';
      throw e;
    }
    const L = D.snapshots.length - 1;
    const years = D.snapshots.map((s) => { const [y, q] = s.split(' Q'); return new Date(+y, q === '2' ? 5 : 11, 30); });
    const label = (i) => (D.snapshots[i].endsWith('Q2') ? `June ${D.snapshots[i].slice(0, 4)}` : `end of ${D.snapshots[i].slice(0, 4)}`);
    const yearShort = (i) => (D.snapshots[i].endsWith('Q2') ? `${D.snapshots[i].slice(0, 4)}*` : D.snapshots[i].slice(0, 4));
    const places = D.places.filter((p) => !/unknown/i.test(p.name));
    const UK = places.find((p) => p.type === 'uk');
    const byKey = new Map();
    for (const p of places) { byKey.set(p.name.toLowerCase(), p); byKey.set(String(p.id).toLowerCase(), p); }
    byKey.set('uk', UK);
    const find = (k) => byKey.get(String(k || '').toLowerCase().trim());
    const regionOf = (p) => (p.type === 'la' ? find(p.region) : null);
    // borders: councils that share a border (from the build; islands get the nearest ones), any region
    const byId = new Map(places.map((p) => [p.id, p]));
    const borders = (p) => (p.type === 'la' && p.nb ? p.nb.map((id) => byId.get(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)) : []);
    // neighbours: bordering councils first, then the rest of the region alphabetically
    const neighbours = (p) => {
      if (p.type !== 'la') return [];
      const b = borders(p);
      return [...b, ...places.filter((q) => q.type === 'la' && q.region === p.region && q !== p && !b.includes(q)).sort((x, y) => x.name.localeCompare(y.name))];
    };
    return { D, L, years, label, yearShort, places, UK, find, regionOf, neighbours, borders, snapshots: D.snapshots };
  }

  // ---------- derived figures for one place at snapshot i ----------
  function figures(p, i, T) {
    const UK = T.UK;
    const pu = (q, j) => Object.values(q.pu).reduce((a, [c, v]) => a + c[j] + v[j], 0);
    const puVans = (q, j) => Object.values(q.pu).reduce((a, [, v]) => a + v[j], 0);
    const heavy = (q, j) => (q.heavy2t ? q.heavy2t[j] : (q.bands[2][j] ?? 0) + (q.bands[3][j] ?? 0));
    const f = p.fuel || {};
    return {
      mass: p.mass[i], mass0: p.mass[0], massVsUK: UK.mass[i] ? ((p.mass[i] - UK.mass[i]) / UK.mass[i]) * 100 : null,
      heavy: heavy(p, i), heavy0: heavy(p, 0), heavyUK: heavy(UK, i),
      suv: p.suv[i], suv0: p.suv[0],
      L: p.dim.L[i], W: p.dim.W[i], H: p.dim.H[i], L0: p.dim.L[0], W0: p.dim.W[0], H0: p.dim.H[0], cover: p.dim.cover[i],
      pu: pu(p, i), pu0: pu(p, 0), puVans: puVans(p, i), puPer10k: (pu(p, i) / ((p.cars[i] + p.lgv[i]) || 1)) * 10000,
      puGrowth: pu(p, 0) ? ((pu(p, i) - pu(p, 0)) / pu(p, 0)) * 100 : null,
      phev: f.PHEV?.n[i] ?? 0, phev0: f.PHEV?.n[0] ?? 0, bev: f.BEV?.n[i] ?? 0, ice: f.ICE?.n[i] ?? 0,
      phevShare: p.cars[i] ? ((f.PHEV?.n[i] ?? 0) / p.cars[i]) * 100 : null,
      cars: p.cars[i], lgv: p.lgv[i],
      // latest-snapshot-only comparisons (DfT gives these for June 2026 only in our build)
      fuelLatest: ['PHEV', 'BEV', 'ICE'].map((k) => ({ key: k, name: FUEL_NAMES[k], mass: f[k]?.mass, suv: f[k]?.suv, H: f[k]?.H, co2: f[k]?.co2, n: f[k]?.n[T.L] })),
    };
  }

  // ---------- URL state: #hackney or #c=hackney,islington&m=weight&y=12 ----------
  // A mangled link ("%E0%A4%A") must not blank the page: fall back to the raw text.
  function safeHash() {
    const raw = location.hash.slice(1);
    try { return decodeURIComponent(raw); } catch { return raw; }
  }
  // Years are whole snapshot indexes; anything else (1.5, -3, 99, "x") is clamped, rounded or dropped.
  function yearFrom(v, L) {
    if (v == null || v === '' || !Number.isFinite(+v)) return L;
    return Math.max(0, Math.min(L, Math.round(+v)));
  }
  function readState(T) {
    const h = safeHash();
    if (!h) return { councils: [], m: null, y: T.L };
    const kv = Object.fromEntries(h.split('&').map((s) => { const i = s.indexOf('='); return i < 0 ? ['c', s] : [s.slice(0, i), s.slice(i + 1)]; }));
    // Names can contain commas ("Bristol, City of"), so try the longest run of comma-separated pieces first.
    const parts = (kv.c || '').split(','), found = [];
    for (let i = 0; i < parts.length;) {
      let hit = null, used = 1;
      for (let j = Math.min(3, parts.length - i); j >= 1 && !hit; j--) { hit = T.find(parts.slice(i, i + j).join(',').trim()); if (hit) used = j; }
      if (hit && !found.includes(hit)) found.push(hit);
      i += used;
    }
    const councils = found.slice(0, 3);
    const y = yearFrom(kv.y, T.L);
    return { councils, m: kv.m || null, y };
  }
  function writeState(st, T, replace = false) {
    const parts = [`c=${st.councils.map((p) => (p === T.UK ? 'uk' : p.name.includes(',') ? String(p.id).toLowerCase() : p.name.toLowerCase())).join(',')}`];
    if (st.m) parts.push(`m=${st.m}`);
    if (st.y != null && st.y !== T.L) parts.push(`y=${st.y}`);
    const h = '#' + encodeURIComponent(parts.join('&')).replace(/%3D/g, '=').replace(/%26/g, '&').replace(/%2C/g, ',');
    if (replace) history.replaceState(null, '', h); else history.pushState(null, '', h);
  }

  // ---------- search combobox (adapted from site/council.js) ----------
  // Forgiving match: ignores case, punctuation and "&"/"and"; knows a few everyday names; suggests close spellings.
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const ALIAS = {
    'western isles': 'Na h-Eileanan Siar', 'eilean siar': 'Na h-Eileanan Siar', 'comhairle nan eilean siar': 'Na h-Eileanan Siar', 'outer hebrides': 'Na h-Eileanan Siar',
    'hull': 'Kingston upon Hull, City of', 'bcp': 'Bournemouth, Christchurch and Poole', 'bournemouth': 'Bournemouth, Christchurch and Poole', 'poole': 'Bournemouth, Christchurch and Poole',
    'durham': 'County Durham', 'edinburgh': 'City of Edinburgh', 'glasgow': 'Glasgow City', 'aberdeen': 'Aberdeen City', 'dundee': 'Dundee City',
    'kensington': 'Kensington and Chelsea', 'chelsea': 'Kensington and Chelsea', 'hammersmith': 'Hammersmith and Fulham', 'fulham': 'Hammersmith and Fulham',
    'city of westminster': 'Westminster', 'the city': 'City of London', 'square mile': 'City of London', 'scilly': 'Isles of Scilly',
    'anglesey': 'Isle of Anglesey', 'ynys mon': 'Isle of Anglesey', 'londonderry': 'Derry City and Strabane', 'derry': 'Derry City and Strabane',
    'saint helens': 'St. Helens', 'st helens': 'St. Helens',
  };
  // Nations with no single total in the data: say so rather than suggest a look-alike ("England" → Fenland).
  const NO_TOTAL = { england: 'England' };
  // Damerau-free edit distance, capped (small inputs only)
  function dist(a, b, cap = 3) {
    if (Math.abs(a.length - b.length) > cap) return cap + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, row[j]); }
      if (best > cap) return cap + 1;
      prev = row;
    }
    return prev[b.length];
  }
  const noteLabel = (p) => (p?.flag ? 'Check before quoting' : p?.watch ? 'Worth a check' : p?.breaks?.length ? 'Read the change since 2014 with care' : '');
  // mount: an element; onPick(place). Returns { input, focus() }.
  let uid = 0;
  function search(mount, T, onPick, { placeholder = 'Search for a council', label = 'Search for a council', includeUK = true, exclude = () => false } = {}) {
    const id = `cc-s${++uid}`;
    mount.classList.add('cc-search');
    mount.innerHTML = `<label class="cc-vh" for="${id}">${esc(label)}</label>
      <input id="${id}" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}" role="combobox" aria-expanded="false" aria-controls="${id}-l" aria-autocomplete="list">
      <ul id="${id}-l" role="listbox" aria-label="Matching councils" hidden></ul><span class="cc-vh" role="status" aria-live="polite"></span>`;
    const q = mount.querySelector('input'), ul = mount.querySelector('ul'), live = mount.querySelector('[role="status"]');
    const list = T.places.filter((p) => includeUK || p.type !== 'uk')
      .map((p) => { const n = norm(p.name), d = norm(dname(p)); return { p, keys: [...new Set([n, d, p.type === 'uk' ? 'united kingdom' : null].filter(Boolean))] }; });
    let hits = [], cur = -1;
    function rank(t) {
      const out = [];
      for (const { p, keys } of list) {
        if (exclude(p)) continue;
        let s = 99;
        for (const k of keys) {
          if (k === t) s = Math.min(s, 0);
          else if (k.startsWith(t)) s = Math.min(s, 1);
          else if ((' ' + k).includes(' ' + t)) s = Math.min(s, 2);
          else if (k.includes(t)) s = Math.min(s, 3);
          else if (t.split(' ').every((w) => (' ' + k).includes(' ' + w))) s = Math.min(s, 2.5);
        }
        if (ALIAS[t] && ALIAS[t] === p.name) s = Math.min(s, 0.5);
        if (s < 99) out.push({ p, s });
      }
      return out.sort((a, b) => a.s - b.s || a.p.name.localeCompare(b.p.name)).map((d) => d.p);
    }
    function fuzzy(t) {
      if (t.length < 4) return [];
      const cap = t.length < 7 ? 1 : 2;
      const out = [];
      for (const { p, keys } of list) {
        if (exclude(p)) continue;
        let best = 9;
        for (const k of keys) {
          best = Math.min(best, dist(t, k, cap));
          const words = k.split(' '), n = t.split(' ').length;
          for (let i = 0; i + n <= words.length; i++) best = Math.min(best, dist(t, words.slice(i, i + n).join(' '), cap));
        }
        if (best <= cap) out.push({ p, s: best });
      }
      return out.sort((a, b) => a.s - b.s || a.p.name.localeCompare(b.p.name)).map((d) => d.p);
    }
    const sub = (p) => (p.type === 'uk' ? 'United Kingdom' : p.type === 'region' ? 'Region or nation' : esc(p.region)) + (noteLabel(p) ? ` · <span class="cc-note">${esc(noteLabel(p))}</span>` : '');
    function show() {
      const raw = q.value.trim(), t = /^[&\s]*$/.test(raw) ? '' : norm(raw);
      let guess = false;
      const nation = NO_TOTAL[t];
      hits = t && !nation ? rank(t) : [];
      if (t && !nation && !hits.length) { hits = fuzzy(t); guess = hits.length > 0; }
      hits = hits.slice(0, 10);
      cur = hits.length ? 0 : -1;
      ul.innerHTML = (nation ? `<li class="none" role="presentation">There is no single figure for ${esc(nation)} here. Pick one of its regions (e.g. “South West”), a council, or the whole UK.</li>`
        : raw && !hits.length ? `<li class="none" role="presentation">No council matches “${esc(raw)}”. Try part of the name, such as “Bristol” or “Durham”.</li>` : '')
        + (guess ? '<li class="none hint" role="presentation">No exact match. Did you mean:</li>' : '')
        + hits.map((p, i) => `<li role="option" id="${id}-o${i}" data-i="${i}" class="${i === cur ? 'on' : ''}" aria-selected="${i === cur}"><span>${esc(dname(p))}</span><small>${sub(p)}</small></li>`).join('');
      ul.hidden = !raw; q.setAttribute('aria-expanded', String(!!raw && hits.length > 0));
      if (cur >= 0) q.setAttribute('aria-activedescendant', `${id}-o${cur}`); else q.removeAttribute('aria-activedescendant');
      const n = hits.length, word = guess ? (n === 1 ? 'close match' : 'close matches') : (n === 1 ? 'council' : 'councils');
      live.textContent = !raw ? '' : n ? `${n} ${word}. Press Enter for the first, or use the arrow keys.` : 'No matching council.';
    }
    function choose(p) { q.value = ''; ul.hidden = true; q.setAttribute('aria-expanded', 'false'); live.textContent = ''; onPick(p); }
    q.addEventListener('input', show);
    q.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (!hits.length) return;
        cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
        ul.querySelectorAll('li[data-i]').forEach((li) => { const on = +li.dataset.i === cur; li.classList.toggle('on', on); li.setAttribute('aria-selected', String(on)); if (on) li.scrollIntoView({ block: 'nearest' }); });
        q.setAttribute('aria-activedescendant', `${id}-o${cur}`);
      } else if (e.key === 'Enter' && hits[cur]) { e.preventDefault(); choose(hits[cur]); }
      else if (e.key === 'Escape') { q.value = ''; ul.hidden = true; q.setAttribute('aria-expanded', 'false'); }
    });
    ul.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(hits[+li.dataset.i]); } });
    q.addEventListener('blur', () => setTimeout(() => { ul.hidden = true; }, 120));
    return { input: q, focus: () => q.focus() };
  }

  // ---------- CSV ----------
  function csv(rows) {
    return rows.map((r) => r.map((v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
  }
  function download(name, rows) {
    const blob = new Blob(['﻿' + csv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Long-format "all figures" table for a set of places, every snapshot.
  function allRows(places, T) {
    const head = ['Area', 'Area code', 'Snapshot', 'Cars licensed', 'Vans licensed', 'Average car weight (kg)',
      'Cars under 1.5 t (%)', 'Cars 1.5 to 2 t (%)', 'Cars 2 to 2.4 t (%)', 'Cars 2.4 t and over (%)', 'Cars 2 t and over (%)', 'Cars 1.6 t and over (%)', 'Cars 1.8 t and over (%)', 'Cars over Paris-style limits (%): 1.6 t, electric 2 t', 'SUVs (% of cars)',
      'Average length, model mix (mm)', 'Average width, model mix (mm)', 'Average height, model mix (mm)', 'Cars matched to a model size (%)',
      'Pick-ups licensed as cars', 'Pick-ups licensed as vans', 'Pick-ups total', 'Plug-in hybrid cars', 'Electric cars', 'Petrol, diesel and hybrid cars', 'Note'];
    const rows = [head];
    for (const p of places) {
      for (let i = 0; i <= T.L; i++) {
        let c = 0, v = 0; for (const [cc, vv] of Object.values(p.pu)) { c += cc[i]; v += vv[i]; }
        rows.push([dname(p), p.type === 'la' ? p.id : '', T.label(i), p.cars[i], p.lgv[i], p.mass[i],
          ...p.bands.map((b) => b[i]), (p.heavy2t ? p.heavy2t[i] : ''), p.over?.o16[i] ?? '', p.over?.o18[i] ?? '', p.over?.paris[i] ?? '', p.suv[i], p.dim.L[i], p.dim.W[i], p.dim.H[i], p.dim.cover[i], c, v, c + v,
          p.fuel?.PHEV?.n[i], p.fuel?.BEV?.n[i], p.fuel?.ICE?.n[i], noteText(p)]);
      }
    }
    return rows;
  }

  // ---------- small HTML pieces ----------
  // Collapsible "show the numbers" table from rows ([header, ...]).
  function table(rows, { caption = '' } = {}) {
    const [h, ...b] = rows;
    return `<table class="cc-table">${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead><tr>${h.map((x) => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead>
      <tbody>${b.map((r) => `<tr>${r.map((x, i) => (i === 0 ? `<th scope="row">${esc(x)}</th>` : `<td>${typeof x === 'number' ? fmt(x, Number.isInteger(x) ? 0 : 1) : esc(x)}</td>`)).join('')}</tr>`).join('')}</tbody></table>`;
  }
  const brkText = (p) => (p.breaks || []).map(([q, v]) => `${v > 0 ? 'up' : 'down'} ${Math.abs(v)}% in ${q.endsWith('Q4') ? q.slice(0, 4) : 'June ' + q.slice(0, 4)}`).join(', ');
  // flagged = likely distorted by fleet or lease registrations; watch = softer signs; breaks = sharp car-count jumps or drops at any time
  // One plain sentence per level; the bold label is the instruction, the rest says why.
  const fleetNote = (p) => {
    if (!p) return '';
    const n = esc(dname(p));
    if (p.flag) return `<p class="cc-flag"><b>Check before quoting</b> ${n}: ${esc(p.flag)}. Cars are counted where their keeper is registered, so ${n}'s figures may include cars driven elsewhere.</p>`;
    if (p.watch) return `<p class="cc-flag"><b>Worth a check</b> ${n}: ${esc(p.watch)}. Cars are counted where their keeper is registered, so treat ${n}'s figures with some care.</p>`;
    if (p.breaks && p.breaks.length) return `<p class="cc-flag"><b>Read the change since 2014 with care</b> The number of cars registered in ${n} jumped or fell sharply at times (${esc(brkText(p))}). That is usually a fleet or a registration change, so the change since 2014 may not reflect local driving.</p>`;
    return '';
  };
  // same, as plain text for CSV files
  const noteText = (p) => {
    if (!p) return '';
    if (p.flag) return `Check before quoting: ${p.flag}`;
    if (p.watch) return `Worth a check: ${p.watch}`;
    if (p.breaks && p.breaks.length) return `Read the change since 2014 with care: car numbers jumped or fell sharply (${brkText(p)})`;
    return '';
  };
  const methodHTML = (cover) => `<ul class="cc-notes">
    <li>DfT licensed vehicle stock (vehicles on the road, not new sales) by the council where the keeper is registered, end of 2014 to June 2026. Custom extract for Clean Cities.</li>
    <li>Weight is DfT's mass in service: the vehicle ready to drive, with a driver. A few records give impossible weights for a car (under 600 kg or 4 tonnes and over, mostly data-entry errors); they are left out of every weight figure, as if the weight were unknown.</li>
    <li>Length, width and height are not measured on the road. Each model gets one fixed size from published specifications, averaged over the cars licensed, so the change shows the switch to bigger models, not each model growing over its generations. ${cover == null ? 'Most cars are matched to a model size; the share is shown for each area.' : `About ${Math.round(cover)}% of UK cars are matched to a model size (June 2026); the share for each area is shown with its figures.`} The share matched has risen since 2014 (newer models are easier to match), so a change of a few millimetres can partly reflect coverage rather than cars. Length has barely changed overall, so height and width tell the size story better.</li>
    <li>Pick-ups are 11 named models (Ford Ranger, Toyota Hilux, Mitsubishi L200, Nissan Navara, Isuzu D-Max, VW Amarok, Mercedes X-Class, Fiat Fullback, KGM Musso, Maxus T90 and T60 Max), counted whether licensed as cars or as vans. Licensed vehicles in the DfT extract; not directly comparable with national totals published earlier.</li>
    <li>"Petrol, diesel and hybrid" includes non-plug-in hybrids. Fuel-type size, weight and SUV share are for June 2026. Range-extended electric cars are counted as plug-in hybrids.</li>
    <li>SUVs are classed by hand from model ranges, following industry segments (crossovers count).</li>
    <li>A council that hosts a lease or company fleet can show cars driven elsewhere. Those councils stay in, with a note: "Check before quoting" (strong signs of fleet or lease cars), "Worth a check" (some signs), or "Read the change since 2014 with care" (car numbers jumped or fell sharply at some point).</li>
  </ul>`;
  const METHOD = methodHTML(null);
  const method = (T) => methodHTML(T?.UK?.dim?.cover?.[T.L]);

  // ---------- car drawings (to scale; one unit = 1 mm) ----------
  // Side view path for a car of length L, height H, with a crude SUV-ish or hatch shape depending on H.
  function carSide(L, H, { x = 0, y = 0, fill = COL.pink, stroke = 'none', opacity = 1, dash = '' } = {}) {
    const g = 160, wr = 340, w1 = x + L * 0.18, w2 = x + L * 0.80, base = y; // y = ground
    const belt = base - H * 0.55, roof = base - H, hood = x + L * 0.30, rear = x + L * 0.93;
    const d = `M${x + 40},${base - g} L${x},${belt + 80} Q${x},${belt} ${x + 120},${belt} L${hood},${belt - H * 0.04}
      L${x + L * 0.44},${roof + 30} Q${x + L * 0.47},${roof} ${x + L * 0.52},${roof} L${rear - 60},${roof} Q${rear},${roof} ${rear + 10},${roof + 60}
      L${x + L},${belt + 30} L${x + L},${base - g} Z`;
    const wheel = (cx) => `<circle cx="${cx}" cy="${base - wr}" r="${wr}" fill="#071e3d"/><circle cx="${cx}" cy="${base - wr}" r="${wr * 0.45}" fill="#dfe4ee"/>`;
    return `<g opacity="${opacity}"><path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${stroke === 'none' ? 0 : 18}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>${fill === 'none' ? '' : wheel(w1) + wheel(w2)}</g>`;
  }
  // Top-down outline of a car L x W centred in a bay (cx, cy = centre).
  function carTop(L, W, { cx = 0, cy = 0, fill = COL.pink, stroke = 'none', opacity = 1, dash = '' } = {}) {
    const x = cx - L / 2, y = cy - W / 2, r = Math.min(W * 0.28, 420);
    return `<rect x="${x}" y="${y}" width="${L}" height="${W}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${stroke === 'none' ? 0 : 20}" opacity="${opacity}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>
      ${fill === 'none' ? '' : `<rect x="${x + L * 0.30}" y="${y + W * 0.12}" width="${L * 0.42}" height="${W * 0.76}" rx="${r * 0.6}" fill="#fff" opacity=".28"/>`}`;
  }

  window.CC = { COL, BAND_NAMES, FUEL_NAMES, BAY, fmt, pct, sgn, esc, title, load, figures, readState, writeState, safeHash, yearFrom, search, csv, download, slug, allRows, table, fleetNote, noteText, noteLabel, dname, norm, METHOD, method, carSide, carTop };
})();
