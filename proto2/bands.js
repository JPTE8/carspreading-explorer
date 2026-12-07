/* Weight bands and goals (3 Dec 2026): shared logic for goal.html.
   Moved out of d-explorer.html ("Your bands"), same maths, checked against the raw DfT files:
   build-council.mjs checks massdist.json reproduces the 1.6 t / 1.8 t / Paris-style / 2 t+ shares exactly,
   and the data reviewer recomputed other cut-offs from the raw CSVs with 0 mismatches.
   A setting is { cuts: [kg, ...] ascending, ev: extra kg for electric cars, goal: { p: %, y: year } | null }.
   Needs common.js (window.CC) and d3. Exposes window.BANDS. */
(function () {
  const { fmt, sgn } = CC;

  // ---------- data: cars with a known mass in 50 kg bins, electric (b) and the rest (o), every snapshot ----------
  // Kept as counts at or above each bin, so any cut-off is one lookup.
  let MD = null, mdLoad = null;
  function load() {
    if (MD) return Promise.resolve(MD);
    if (!mdLoad) {
      mdLoad = fetch('../data/massdist.json').then((r) => { if (!r.ok) throw new Error(`massdist.json: ${r.status}`); return r.json(); }).then((j) => {
        const nb = j.bins;
        const atOrAbove = (row) => { const a = new Array(nb + 1).fill(0); if (row.length) row.slice(1).forEach((v, k) => { a[row[0] + k] = v; }); for (let k = nb - 1; k >= 0; k--) a[k] += a[k + 1]; return a; };
        MD = { kg: j.binKg, nb, by: new Map(Object.entries(j.places).map(([id, h]) => [id, { o: h.o.map(atOrAbove), b: h.b.map(atOrAbove) }])) };
        return MD;
      }).catch((e) => { mdLoad = null; throw e; });
    }
    return mdLoad;
  }

  // ---------- typing cut-offs ----------
  const MIN = 600, MAX = 3900; // outside this a cut-off catches every car or none
  function fmtT(kg) { return `${fmt(kg / 1000, kg % 1000 === 0 ? 0 : kg % 100 === 0 ? 1 : 2)} t`; }
  const cutsTxt = (cuts) => cuts.map((c) => fmt(c / 1000, c % 100 === 0 ? 1 : 2).replace(/\.0$/, '')).join(', ');
  // "1.6" and "1600" both mean 1,600 kg; values snap to the 50 kg bins
  function parseCuts(txt) {
    const out = [], notes = [];
    for (const raw of String(txt).split(/[,;\s/]+/).filter(Boolean)) {
      const s = raw.replace(/[^0-9.]/g, '');
      let v = parseFloat(s);
      if (!s || !Number.isFinite(v)) { notes.push(`"${raw}" is not a number`); continue; }
      if (v < 10) v *= 1000; // tonnes
      const snap = Math.round(v / 50) * 50;
      if (snap < MIN || snap > MAX) { notes.push(`${fmtT(snap)} is outside ${fmtT(MIN)} to ${fmtT(MAX)}`); continue; }
      if (snap !== Math.round(v)) notes.push(`${fmt(Math.round(v))} kg rounded to ${fmt(snap)} kg`);
      out.push(snap);
    }
    let cuts = [...new Set(out)].sort((a, b) => a - b);
    if (cuts.length > 4) { notes.push('only the first four are used'); cuts = cuts.slice(0, 4); }
    return { cuts, notes };
  }

  // ---------- bands ----------
  const COLS = { 2: ['#7fb6ea', '#d943c0'], 3: ['#cfe5f8', '#7fb6ea', '#d943c0'], 4: ['#cfe5f8', '#7fb6ea', '#d943c0', '#071e3d'], 5: ['#cfe5f8', '#7fb6ea', '#147dd9', '#d943c0', '#071e3d'] };
  function bands(cuts) {
    const n = cuts.length + 1, col = COLS[n];
    return Array.from({ length: n }, (_, k) => ({
      k, top: k === cuts.length, color: col[k], ink: ['#cfe5f8', '#7fb6ea'].includes(col[k]) ? '#071e3d' : '#fff',
      name: k === 0 ? `Under ${fmtT(cuts[0])}` : k === cuts.length ? `${fmtT(cuts[k - 1])} and over` : `${fmtT(cuts[k - 1])} to ${fmtT(cuts[k])}`,
    }));
  }
  const topName = (cfg) => `${fmtT(cfg.cuts.at(-1))} and over${cfg.ev ? ` (electric cars ${fmtT(cfg.cuts.at(-1) + cfg.ev)})` : ''}`;

  // { known, n: cars per band, s: % per band } for a place and snapshot; electric cars get the extra allowance
  function calc(p, i, cfg) {
    const h = MD?.by.get(String(p.id)); if (!h) return null;
    const known = h.o[i][0] + h.b[i][0]; if (!known) return null;
    const k = (x) => Math.min(MD.nb, Math.max(0, Math.round(x / MD.kg)));
    const over = cfg.cuts.map((c) => h.o[i][k(c)] + h.b[i][k(c + cfg.ev)]);
    const n = [known - over[0], ...over.map((v, j) => v - (j + 1 < over.length ? over[j + 1] : 0))];
    return { known, n, s: n.map((v) => (v / known) * 100) };
  }
  const top = (p, i, cfg) => { const r = calc(p, i, cfg); return r ? r.s.at(-1) : null; };

  // ---------- trend and goal ----------
  const yearFrac = (d) => d.getFullYear() + (d - new Date(d.getFullYear(), 0, 1)) / (365.25 * 864e5);
  const horizon = (cfg) => (cfg.goal ? cfg.goal.y : 2030);
  // straight line through the last four snapshots (end of 2023 to June 2026), carried to 31 Dec of the year
  function project(T, p, gy, cfg) {
    const L = T.L;
    const pts = [L - 3, L - 2, L - 1, L].filter((i) => i >= 0).map((i) => [yearFrac(T.years[i]), top(p, i, cfg)]).filter(([, v]) => v != null);
    if (pts.length < 3) return null;
    const mx = d3.mean(pts, (d) => d[0]), my = d3.mean(pts, (d) => d[1]);
    const b = d3.sum(pts, ([x, y]) => (x - mx) * (y - my)) / d3.sum(pts, ([x]) => (x - mx) ** 2);
    return { v: Math.min(100, Math.max(0, my + b * (gy + 1 - mx))), slope: b, date: new Date(gy, 11, 31) };
  }
  // where a place stands: now, on trend at the horizon, and against the goal if there is one
  function gap(T, p, cfg) {
    const L = T.L, now = calc(p, L, cfg); if (!now) return null;
    const cur = now.s.at(-1), pr = project(T, p, horizon(cfg), cfg);
    const out = { p, cur, n: now.n.at(-1), known: now.known, pr, s: now.s };
    const g = cfg.goal; if (!g) return out;
    const yearsLeft = g.y + 1 - yearFrac(T.years[L]);
    const overEnd = pr ? pr.v - g.p : cur - g.p; // > 0: over the goal at the end of the goal year, on trend
    return { ...out, need: (g.p - cur) / yearsLeft, overNow: cur - g.p,
      carsNow: Math.round(now.n.at(-1) - (g.p / 100) * now.known), // cars to swap for lighter ones today
      overEnd, carsEnd: Math.round((overEnd / 100) * now.known), // at today's number of cars
      onTrack: overEnd <= 0 };
  }
  // small paces keep two decimals, so +0.04 does not read as +0.0
  const ptsYr = (v) => `${sgn(v, v != null && Math.abs(v) < 0.1 && v !== 0 ? 2 : 1)} pts a year`;

  window.BANDS = { load, MIN, MAX, fmtT, cutsTxt, parseCuts, bands, topName, calc, top, yearFrac, horizon, project, gap, ptsYr };
})();
