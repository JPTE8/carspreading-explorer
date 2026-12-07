/* Phase 1 council page: search a council and everything on the page updates.
   Data: data/council.json, built by scripts/build-council.mjs. */
(async function () {
  const D = await (await fetch('data/council.json')).json();
  const C = { place: '#d943c0', region: '#18b8c9', uk: '#071e3d', cars: '#0d4f9c', vans: '#d943c0',
    bands: ['#cfe5f8', '#7fb6ea', '#d943c0', '#071e3d'] };
  const BAND_NAMES = ['Under 1.5 t', '1.5 to 2 t', '2 to 2.4 t', '2.4 t and over'];
  const years = D.snapshots.map((s) => { const [y, q] = s.split(' Q'); return new Date(+y, q === '2' ? 5 : 11, 30); });
  const short = (s) => (s.endsWith('Q2') ? `June ${s.slice(0, 4)}` : `end of ${s.slice(0, 4)}`);
  const FIRST = short(D.snapshots[0]), LAST = short(D.snapshots.at(-1));
  const L = D.snapshots.length - 1;
  const byName = new Map(D.places.map((p) => [p.name.toLowerCase(), p]));
  const UK = D.places.find((p) => p.type === 'uk');
  UK.name = 'the UK';
  const fmt = (n) => (n == null ? '–' : Math.round(n).toLocaleString('en-GB'));
  const pct = (n, d = 1) => (n == null ? '–' : `${n.toFixed(d)}%`);
  const sgn = (n, d = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
  const $ = (id) => document.getElementById(id);
  const puTot = (p, i) => Object.values(p.pu).reduce((a, [c, v]) => a + c[i] + v[i], 0);
  const oneIn = (share) => (share > 0 ? Math.max(1, Math.round(100 / share)) : null);

  // ---------- search ----------
  const list = D.places.filter((p) => p.type !== 'uk');
  const q = $('q'), ul = $('qList');
  let hits = [], cur = -1;
  function showList() {
    const t = q.value.trim().toLowerCase();
    hits = t ? list.filter((p) => p.name.toLowerCase().includes(t))
      .sort((a, b) => a.name.toLowerCase().indexOf(t) - b.name.toLowerCase().indexOf(t) || a.name.localeCompare(b.name)).slice(0, 12) : [];
    cur = hits.length ? 0 : -1;
    ul.innerHTML = t && !hits.length ? '<li class="none">No council with that name</li>'
      : hits.map((p, i) => `<li role="option" data-i="${i}" class="${i === cur ? 'on' : ''}">${p.name}<small>${p.type === 'region' ? 'Region or nation' : p.region}</small></li>`).join('');
    ul.hidden = !t; q.setAttribute('aria-expanded', String(!!t));
  }
  function choose(p) { q.value = ''; ul.hidden = true; q.blur(); location.hash = encodeURIComponent(p.name); }
  q.addEventListener('input', showList);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!hits.length) return;
      cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      [...ul.children].forEach((li, i) => li.classList.toggle('on', i === cur));
    } else if (e.key === 'Enter' && hits[cur]) choose(hits[cur]);
    else if (e.key === 'Escape') { q.value = ''; ul.hidden = true; }
  });
  ul.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(hits[+li.dataset.i]); } });
  q.addEventListener('blur', () => setTimeout(() => { ul.hidden = true; }, 120));

  // ---------- charts ----------
  const W = () => Math.min(420, Math.max(280, $('weight').clientWidth / 2 - 30));
  function lines(el, series, { y, fmtY, unit }) {
    const rows = series.flatMap((s) => s.v.map((v, i) => ({ who: s.name, date: years[i], v, snap: D.snapshots[i] })).filter((r) => r.v != null));
    const last = series.map((s) => ({ who: s.name, date: years[L], v: s.v[L] }));
    const chart = Plot.plot({
      width: W(), height: 250, marginLeft: 44, marginRight: 8, marginTop: 14, style: { fontFamily: 'Montserrat, sans-serif', fontSize: '11.5px', color: '#47566f' },
      x: { type: 'time', ticks: 5, tickFormat: '%Y', label: null },
      y: { grid: true, nice: true, label: null, tickFormat: fmtY, ...y },
      color: { domain: series.map((s) => s.name), range: series.map((s) => s.color) },
      marks: [
        ...series.map((s) => Plot.line(rows.filter((r) => r.who === s.name), { x: 'date', y: 'v', stroke: s.color, strokeWidth: s.main ? 3 : 2, strokeDasharray: s.dash ? '5,4' : null })),
        Plot.dot(last.filter((d, i) => series[i].main), { x: 'date', y: 'v', fill: C.place, r: 4 }),
        Plot.tip(rows, Plot.pointerX({ x: 'date', y: 'v', title: (d) => `${d.who}, ${short(d.snap)}\n${fmtY ? fmtY(d.v) : d.v}${unit || ''}` })),
      ],
    });
    el.replaceChildren(chart, legend(series));
  }
  function legend(series) {
    const div = document.createElement('div'); div.className = 'legend';
    div.innerHTML = series.map((s) => `<span><i class="${s.dash ? 'dash' : ''}" style="${s.dash ? '' : `background:${s.color}`}"></i>${s.name}</span>`).join('');
    return div;
  }
  function compare(p, key) {
    const out = [{ name: p.name, v: key(p), color: C.place, main: true }];
    const reg = p.type === 'la' && byName.get(p.region.toLowerCase());
    if (reg) out.push({ name: reg.name, v: key(reg), color: C.region });
    if (p !== UK) out.push({ name: 'UK', v: key(UK), color: C.uk, dash: true });
    return out;
  }
  function bands(el, p) {
    const who = p === UK ? [p] : [p, UK];
    const rows = who.flatMap((w) => [0, L].flatMap((i) => p.bands.map((_, b) => ({
      row: `${w === UK ? 'UK' : w.name} ${D.snapshots[i].slice(0, 4)}`, band: BAND_NAMES[b], v: w.bands[b][i] || 0, b }))));
    const chart = Plot.plot({
      width: W(), height: 46 * who.length * 2 + 30, marginLeft: 104, marginRight: 70, style: { fontFamily: 'Montserrat, sans-serif', fontSize: '11.5px', color: '#47566f' },
      x: { domain: [0, 100], label: null, tickFormat: (d) => `${d}%`, ticks: 5 },
      y: { label: null, domain: [...new Set(rows.map((r) => r.row))], padding: 0.28 },
      color: { domain: BAND_NAMES, range: C.bands },
      marks: [
        Plot.barX(rows, Plot.stackX({ x: 'v', y: 'row', fill: 'band', order: BAND_NAMES })),
        Plot.text(who.flatMap((w) => [0, L].map((i) => ({ row: `${w === UK ? 'UK' : w.name} ${D.snapshots[i].slice(0, 4)}`, v: w.bands[2][i] + w.bands[3][i] }))),
          { x: 100, y: 'row', text: (d) => `${d.v.toFixed(1)}% 2 t+`, textAnchor: 'start', dx: 6, fill: '#d943c0', fontWeight: 700 }),
        Plot.tip(rows, Plot.pointer(Plot.stackX({ x: 'v', y: 'row', fill: 'band', order: BAND_NAMES, title: (d) => `${d.row}\n${d.band}: ${d.v.toFixed(1)}% of cars` }))),
      ],
    });
    const lg = document.createElement('div'); lg.className = 'legend';
    lg.innerHTML = BAND_NAMES.map((n, i) => `<span><i class="sq" style="background:${C.bands[i]}"></i>${n}</span>`).join('');
    el.replaceChildren(chart, lg);
  }
  function pickupBars(el, p) {
    const rows = D.snapshots.flatMap((s, i) => {
      let c = 0, v = 0; for (const [cc, vv] of Object.values(p.pu)) { c += cc[i]; v += vv[i]; }
      return [{ yr: s.endsWith('Q2') ? `${s.slice(2, 4)}*` : s.slice(2, 4), kind: 'Licensed as vans', n: v, s }, { yr: s.endsWith('Q2') ? `${s.slice(2, 4)}*` : s.slice(2, 4), kind: 'Licensed as cars', n: c, s }];
    });
    const chart = Plot.plot({
      width: W(), height: 250, marginLeft: 44, marginTop: 14, style: { fontFamily: 'Montserrat, sans-serif', fontSize: '11.5px', color: '#47566f' },
      x: { type: 'band', label: null, padding: 0.18, tickFormat: (d) => `’${d}` },
      y: { grid: true, label: null, tickFormat: (d) => d.toLocaleString('en-GB') },
      color: { domain: ['Licensed as vans', 'Licensed as cars'], range: [C.vans, C.cars] },
      marks: [
        Plot.barY(rows, { x: 'yr', y: 'n', fill: 'kind' }),
        Plot.tip(rows, Plot.pointerX(Plot.stackY({ x: 'yr', y: 'n', fill: 'kind', title: (d) => `${short(d.s)}\n${d.kind}: ${fmt(d.n)}` }))),
      ],
    });
    const lg = document.createElement('div'); lg.className = 'legend';
    lg.innerHTML = `<span><i class="sq" style="background:${C.vans}"></i>Licensed as vans</span><span><i class="sq" style="background:${C.cars}"></i>Licensed as cars</span><span>* June 2026</span>`;
    el.replaceChildren(chart, lg);
  }

  // ---------- render ----------
  function render(p) {
    document.title = `${p === UK ? 'UK' : p.name}: your council's cars | Clean Cities`;
    const isUK = p === UK, nm = isUK ? 'the UK' : p.name;
    $('placeName').textContent = isUK ? 'The UK' : p.name;
    const m0 = p.mass[0], m1 = p.mass[L], mUK = UK.mass[L];
    const vsUK = ((m1 - mUK) / mUK) * 100;
    const h0 = p.bands[2][0] + p.bands[3][0], h1 = p.bands[2][L] + p.bands[3][L], hUK = UK.bands[2][L] + UK.bands[3][L];
    const pu0 = puTot(p, 0), pu1 = puTot(p, L), puG = pu0 ? ((pu1 - pu0) / pu0) * 100 : null;
    const sz = (k) => p.dim[k][L] - p.dim[k][0];

    $('heroSub').textContent = `${fmt(p.cars[L])} cars and ${fmt(p.lgv[L])} vans were licensed here in ${LAST}. ` +
      (isUK ? 'Search your council to see its figures.' : `Figures for ${nm} are compared with the UK${p.type === 'la' ? ` and ${p.region}` : ''}.`);
    $('stats').innerHTML = [
      [`${fmt(m1)}<small>kg</small>`, 'Average car weight', isUK ? `${fmt(m0)} kg at the ${FIRST}` : `${sgn(vsUK, 1)}% vs the UK average`],
      [`${pct(p.suv[L], 0)}`, 'of cars are SUVs', `${pct(p.suv[0], 0)} at the ${FIRST}`],
      [`${pct(h1)}`, 'of cars weigh 2 tonnes or more', `${pct(h0)} at the ${FIRST}`],
      [`${fmt(pu1)}`, 'pick-ups', puG == null ? 'none at the end of 2014' : `${sgn(puG)}% since 2014`],
    ].map(([v, k, d]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div><div class="d">${d}</div></div>`).join('');
    const brk = (p.breaks || []).map(([q, c]) => `${c > 0 ? 'up' : 'down'} ${Math.abs(c)}% in ${q.endsWith('Q4') ? q.slice(0, 4) : 'June ' + q.slice(0, 4)}`).join(', ');
    $('flagNote').hidden = !p.flag && !p.watch && !brk;
    if (!p.flag && p.watch) $('flagNote').innerHTML = `<b>Worth a check</b>Cars are counted where the keeper is registered, and in ${p.name} ${p.watch}. Treat its figures with some care.`;
    if (!p.flag && !p.watch && brk) $('flagNote').innerHTML = `<b>Read the change since 2014 with care</b>The number of cars registered in ${p.name} moved sharply between snapshots (${brk}). That can be a fleet or a registration change, so the long-run trend may not reflect local driving.`;
    if (p.flag) $('flagNote').innerHTML = `<b>Check before quoting</b>Cars are counted where the keeper is registered, and in ${p.name} ${p.flag}. Its figures may include cars driven elsewhere.`;

    // weight
    $('wAns').innerHTML = isUK
      ? `The average car on UK roads weighs <b>${fmt(m1)} kg</b>, up ${fmt(m1 - m0)} kg since the ${FIRST}.`
      : `Cars in ${nm} weigh <b>${fmt(m1)} kg</b> on average, <b>${Math.abs(vsUK).toFixed(0) === '0' ? 'about the same as' : `${Math.abs(vsUK).toFixed(0)}% ${vsUK > 0 ? 'heavier' : 'lighter'} than`}</b> the UK average of ${fmt(mUK)} kg. At the ${FIRST} they weighed ${fmt(m0)} kg.`;
    lines($('wChart'), compare(p, (x) => x.mass), { fmtY: (d) => d.toLocaleString('en-GB'), unit: ' kg', y: { zero: false } });
    bands($('bChart'), p);
    $('bAns').innerHTML = `Cars weighing 2 tonnes or more were rare ten years ago. In ${nm} they were ${pct(h0)} of cars at the ${FIRST} and are <b>${pct(h1)}</b> now` +
      (isUK ? '.' : ` (UK: ${pct(hUK)}).`);

    // SUVs
    const n1 = oneIn(p.suv[L]), n0 = oneIn(p.suv[0]);
    $('sAns').innerHTML = `<b>1 in ${n1}</b> cars in ${nm} is an SUV, up from 1 in ${n0} at the ${FIRST}.` + (isUK ? '' : ` Across the UK it is 1 in ${oneIn(UK.suv[L])}.`);
    lines($('sChart'), compare(p, (x) => x.suv), { fmtY: (d) => `${d}%`, y: { zero: true } });
    $('heavyList').innerHTML = p.heavy.length
      ? `<table class="tbl"><thead><tr><th>Model</th><th>Cars</th></tr></thead><tbody>${p.heavy.map(([g, n]) =>
        `<tr><td>${title(g)}</td><td><span class="bar" style="width:${Math.round((n / p.heavy[0][1]) * 90)}px"></span>${fmt(n)}</td></tr>`).join('')}</tbody></table>
        <p class="lede small">Counts are of variants weighing 2 tonnes or more.</p>`
      : '<p class="empty">No cars over 2 tonnes recorded.</p>';

    // pick-ups
    const vans1 = Object.values(p.pu).reduce((a, [, v]) => a + v[L], 0);
    $('pAns').innerHTML = pu1
      ? `There are <b>${fmt(pu1)} pick-ups</b> in ${nm}${puG == null ? '' : `, ${puG >= 0 ? 'up' : 'down'} <b>${Math.abs(puG).toFixed(0)}%</b> since the ${FIRST}`}. ${Math.round((vans1 / pu1) * 100)}% are licensed as vans, so they don't show up in car figures.`
      : `No pick-ups from the national list are licensed in ${nm}.`;
    pickupBars($('pChart'), p);
    const pm = Object.entries(p.pu).map(([n, [c, v]]) => ({ n, a: c[0] + v[0], b: c[L] + v[L], vans: v[L] })).filter((r) => r.a || r.b).sort((x, y) => y.b - x.b);
    $('pTable').innerHTML = pm.length ? `<table class="tbl"><thead><tr><th>Model</th><th>2014</th><th>2026</th><th>As vans</th></tr></thead><tbody>
      ${pm.map((r) => `<tr><td>${r.n}</td><td class="muted">${fmt(r.a)}</td><td>${fmt(r.b)}</td><td class="muted">${r.b ? `${Math.round((r.vans / r.b) * 100)}%` : '–'}</td></tr>`).join('')}
      <tr class="tot"><td>All</td><td>${fmt(pu0)}</td><td>${fmt(pu1)}</td><td>${pu1 ? `${Math.round((vans1 / pu1) * 100)}%` : '–'}</td></tr></tbody></table>` : '<p class="empty">None.</p>';

    // size
    const rows = [['Height', 'H', 'mm'], ['Width', 'W', 'mm'], ['Length', 'L', 'mm']];
    $('dAns').innerHTML = `Because people in ${nm} now own taller models, the average car is <b>${sgn(sz('H'))} mm taller</b> and ${sgn(sz('W'))} mm wider than at the ${FIRST}` +
      `, and ${weightWord(m1 - m0)}.`;
    $('dTable').innerHTML = `<table class="tbl wide"><thead><tr><th></th><th>${nm === 'the UK' ? 'UK' : p.name}, ${D.snapshots[0].slice(0, 4)}</th><th>${D.snapshots[L].slice(0, 4)}</th><th>Change</th>${isUK ? '' : '<th>UK, 2026</th><th>vs UK</th>'}</tr></thead><tbody>
      ${rows.map(([lab, k]) => `<tr><td>${lab}</td><td class="muted">${fmt(p.dim[k][0])} mm</td><td>${fmt(p.dim[k][L])} mm</td><td class="${sz(k) >= 10 ? 'up' : ''}">${sgn(sz(k))} mm</td>${isUK ? '' : `<td class="muted">${fmt(UK.dim[k][L])} mm</td><td>${sgn(p.dim[k][L] - UK.dim[k][L])} mm</td>`}</tr>`).join('')}
      <tr><td>Weight</td><td class="muted">${fmt(m0)} kg</td><td>${fmt(m1)} kg</td><td class="up">${sgn(m1 - m0)} kg</td>${isUK ? '' : `<td class="muted">${fmt(mUK)} kg</td><td>${sgn(m1 - mUK)} kg</td>`}</tr></tbody></table>`;
    $('dNote').textContent = `Length, width and height use one size per model, so they show the switch to bigger models, not each model getting bigger over its generations (which adds more on top). ` +
      `${pct(p.dim.cover[L], 0)} of cars here are matched to a model size so far. Weight is the actual DfT figure for every car.`;
  }
  const weightWord = (d) => (d > 0 ? `<b>${fmt(d)} kg heavier</b>` : `${fmt(-d)} kg lighter`);
  const title = (g) => g.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\b(Bmw|Mg|Byd|Kgm|Vw|Ds|Gwm|Xc\d+|Rx|Nx|Gle|Glc|Gls|Eqc|Id\d|Ev\d|X\d|Q\d|Gv\d+)\b/g, (s) => s.toUpperCase());

  function route() {
    const want = decodeURIComponent(location.hash.slice(1)).toLowerCase();
    const p = want === 'uk' ? UK : byName.get(want) || byName.get('hackney');
    render(p);
  }
  window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(route, 200); });
  route();
})();
