/* Carspreading data — internal Clean Cities UK dashboard.
   Question-led: an Overview, six question pages that share one layout, a Place report and About.
   Static page: reads JSON built by scripts/build-data.mjs. No framework. */
(() => {
  'use strict';

  // ---------- colours (Clean Cities) ----------
  const PINK = '#d943c0', NAVY = '#071e3d', DEEP = '#0d4f9c', TEAL = '#18b8c9';
  const MINE = [PINK, DEEP, TEAL];                       // "My places", in order; checked for colour-blind separation
  const RAMP = d3.piecewise(d3.interpolateLab, ['#fbe6f6', PINK, '#4f1046']);
  const THEN = '2014', NOW = '2026', MAX_MINE = 3;
  const SOURCE = 'Source: Clean Cities analysis of DfT licensed vehicle data, June 2026.';
  const SUGGEST = ['W06000015', 'E08000003', 'E08000025', 'E06000023', 'S12000036', 'S12000049', 'E08000012', 'E08000019', 'E09000022', 'E09000020'];

  // ---------- formatting ----------
  const int = d3.format(',');
  const ok = (v) => v != null && isFinite(v);
  const pc = (v) => (!ok(v) ? '–' : Math.abs(v) < 0.1 ? d3.format('.1%')(v) : d3.format('.0%')(v));
  const pc1 = (v) => (!ok(v) ? '–' : d3.format('.1%')(v));
  const kg = (v) => (!ok(v) ? '–' : `${int(Math.round(v))}kg`);
  const sign = (v) => (v >= 0 ? '+' : '−');
  const chg = (v) => (!ok(v) ? '–' : `${sign(v)}${int(Math.round(Math.abs(v) * 100))}%`);
  const pts = (v) => (!ok(v) ? '–' : `${sign(v)}${Math.abs(v * 100).toFixed(1)} pts`);
  const dkg = (v) => (!ok(v) ? '–' : `${sign(v)}${int(Math.abs(Math.round(v)))}kg`);
  const one = (v) => (!ok(v) ? '–' : v.toFixed(1));
  const big = (n) => {
    if (!ok(n)) return '–';
    const a = Math.abs(n);
    if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)} million`;
    if (a >= 1e5) return int(Math.round(n / 1e3) * 1e3);
    if (a >= 1e4) return int(Math.round(n / 100) * 100);
    if (a >= 1e3) return int(Math.round(n / 10) * 10);
    return int(Math.round(n));
  };
  const short = (n) => { const a = Math.abs(n); return a >= 1e6 ? `${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}m` : a >= 1e4 ? `${Math.round(n / 1e3)}k` : int(Math.round(n)); };
  const times = (x) => (!ok(x) ? '–' : x >= 10 ? `${Math.round(x)} times` : `${x.toFixed(1)} times`);
  const axisN = (v) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}${+(a / 1e6).toFixed(1)}m` : a >= 1e3 ? `${s}${+(a / 1e3).toFixed(a < 1e4 ? 1 : 0)}k` : `${s}${a}`; };
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const strip = (html) => html.replace(/<[^>]+>/g, '');
  const model = (s) => s.replace(/^LAND ROVER (RANGE ROVER)/, '$1').toLowerCase()
    .replace(/(^|[\s\-(/])([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/[A-Za-z0-9+]+/g, (w) => (/\d/.test(w) || (w.length <= 3 && !/[aeiouy]/i.test(w)) ? w.toUpperCase() : w))
    .replace(/\b(Gl|Eq|Cl|Sl)([a-z])\b/g, (m, a, b) => (a + b).toUpperCase())
    .replace(/\b(Mg|Byd|Bmw|Gwm|Kgm|Ds|Amg|Suv|Ev|Vw|Gle|Gls|Gla|Glb|Glc)\b/g, (m) => m.toUpperCase())
    .replace(/\bSsangyong\b/, 'SsangYong').replace(/ Class\b/, '-Class');
  const place = (name) => name.replace(/^(.*), (City|County) of$/, '$1').replace(/^City of (?!London)/, '').replace(/^(Glasgow|Dundee|Aberdeen) City$/, '$1');
  const list3 = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

  // ---------- data access ----------
  const D = {};
  const A = (id) => D.byId.get(id);
  const nameOf = (a) => (a.type === 'uk' ? 'UK' : place(a.name));
  const inPlace = (a) => (a.type === 'uk' ? 'the UK' : a.type === 'region' && !/London/.test(a.name) ? `the ${place(a.name)}` : place(a.name));
  const isHub = (a) => !!a.flag?.hub;
  const suvN = (a, i) => a.m.suv[i] + a.m.lsuv[i];
  const known = (a, i) => a.m.cars[i] - a.m.m0[i];
  const F = {
    pick: (a, i) => a.m.pickup[i],
    pickRate: (a, i) => (a.m.pickup[i] / a.m.cars[i]) * 1000,
    mass: (a, i) => a.m.massSum[i] / a.m.massN[i],
    suvHeavy: (a, i) => a.m.suvHeavy[i] / known(a, i),
    lsuv: (a, i) => a.m.lsuv[i] / a.m.cars[i],
    heavy: (a, i) => (a.m.m3[i] + a.m.m4[i]) / known(a, i),
    suv: (a, i) => suvN(a, i) / a.m.cars[i],
    bevSuv: (a, i) => (a.m.bev[i] >= 300 ? a.m.bevSuv[i] / a.m.bev[i] : NaN),
    phevSuv: (a, i) => (a.m.phev[i] >= 300 ? a.m.phevSuv[i] / a.m.phev[i] : NaN),
    bevMass: (a, i) => (a.m.bev[i] >= 300 ? a.m.bevMassSum[i] / a.m.bevMassN[i] : NaN),
    petMass: (a, i) => a.m.petMassSum[i] / a.m.petMassN[i],
    bev: (a, i) => a.m.bev[i] / a.m.cars[i],
    phev: (a, i) => a.m.phev[i] / a.m.cars[i],
    diesel: (a, i) => a.m.lgvDiesel[i],
    vanEv: (a, i) => a.m.lgvBev[i] / a.m.lgv[i],
  };
  const now = (f) => (a) => f(a, D.L);
  const growth = (f) => (a) => f(a, D.L) / f(a, 0) - 1;
  const diff = (f) => (a) => f(a, D.L) - f(a, 0);
  const index = (f) => (a, i) => (f(a, i) / f(a, 0)) * 100;
  const from = (snap, f) => (a, i) => (i < D.snaps.indexOf(snap) ? NaN : f(a, i));

  // A measure: how councils are ranked (val), how it's written (fmt), and what the trend chart draws.
  // since2014 = the ranking compares with 2014, so councils with a fleet-registration break are left out.
  const M = {
    pickGrowth: { label: 'Growth since 2014', head: 'Among councils, the fastest growth is in', val: growth(F.pick), fmt: chg, since2014: true, okFor: (a) => a.m.pickup[0] >= 100,
      trend: index(F.pick), tfmt: (v) => Math.round(v), tlabel: 'Pick-ups on the road, 2014 = 100', zero: false },
    pickN: { label: 'Number today', head: 'The most pick-ups are in', val: now(F.pick), fmt: int, trend: index(F.pick), tfmt: (v) => Math.round(v), tlabel: 'Pick-ups on the road, 2014 = 100', zero: false },
    pickRate: { label: 'Per 1,000 cars', head: 'Pick-ups are most common, for every 1,000 cars, in', val: now(F.pickRate), fmt: one, trend: F.pickRate, tfmt: one, tlabel: 'Pick-ups per 1,000 cars' },
    massChg: { label: 'Change since 2014', head: 'The biggest rise is in', val: diff(F.mass), fmt: dkg, since2014: true, trend: F.mass, tfmt: (v) => int(v), ttip: kg, tlabel: 'Average weight of a car, kg', zero: false },
    massNow: { label: 'Weight today', head: 'Cars are heaviest in', val: now(F.mass), fmt: kg, trend: F.mass, tfmt: (v) => int(v), ttip: kg, tlabel: 'Average weight of a car, kg', zero: false },
    suvHeavy: { label: 'SUVs over 2 tonnes', noun: 'SUVs weighing 2 tonnes or more', val: now(F.suvHeavy), fmt: pc1, trend: F.suvHeavy, tfmt: pc1, tlabel: 'SUVs weighing 2 tonnes or more, share of cars' },
    lsuv: { label: 'Large SUVs', noun: 'large SUVs (Range Rover, X5, Q7 class)', val: now(F.lsuv), fmt: pc1, trend: F.lsuv, tfmt: pc1, tlabel: 'Large SUVs, share of cars' },
    heavy: { label: 'All cars over 2 tonnes', noun: 'cars of any kind weighing 2 tonnes or more', val: now(F.heavy), fmt: pc1, trend: F.heavy, tfmt: pc1, tlabel: 'Cars weighing 2 tonnes or more, share of cars' },
    suvRise: { label: 'Rise since 2014', head: 'The SUV share has risen fastest in', val: diff(F.suv), fmt: pts, since2014: true, trend: F.suv, tfmt: pc, ttip: pc1, tlabel: 'SUVs, share of cars' },
    suvShare: { label: 'Share today', head: 'The SUV share is highest in', val: now(F.suv), fmt: pc1, trend: F.suv, tfmt: pc, ttip: pc1, tlabel: 'SUVs, share of cars' },
    bevSuv: { label: 'Electric cars that are SUVs', head: 'The share of electric cars that are SUVs is highest in', val: now(F.bevSuv), fmt: pc, trend: from('2019 Q4', F.bevSuv), tfmt: pc, ttip: pc1, tlabel: 'Battery electric cars that are SUVs' },
    bevMass: { label: 'Electric car weight', head: 'Electric cars are heaviest in', val: now(F.bevMass), fmt: kg, trend: from('2019 Q4', F.bevMass), tfmt: (v) => int(v), ttip: kg, tlabel: 'Average weight of a battery electric car, kg', zero: false },
    bevShare: { label: 'Electric share of cars', head: 'Electric cars are the largest share of cars in', val: now(F.bev), fmt: pc1, trend: F.bev, tfmt: pc1, tlabel: 'Battery electric cars, share of cars' },
    phevShare: { label: 'Plug-in hybrid share', head: 'Plug-in hybrids are the largest share of cars in', val: now(F.phev), fmt: pc1, trend: F.phev, tfmt: pc1, tlabel: 'Plug-in hybrids, share of cars' },
    dieselGrowth: { label: 'Diesel van growth', head: 'Diesel vans have grown fastest in', val: growth(F.diesel), fmt: chg, since2014: true, trend: index(F.diesel), tfmt: (v) => Math.round(v), tlabel: 'Diesel vans on the road, 2014 = 100', zero: false },
    vanEv: { label: 'Electric share of vans', head: 'Electric vans are the largest share of vans in', val: now(F.vanEv), fmt: pc1, trend: F.vanEv, tfmt: pc1, tlabel: 'Electric vans, share of vans' },
    dieselN: { label: 'Diesel vans today', head: 'The most diesel vans are in', val: now(F.diesel), fmt: int, trend: index(F.diesel), tfmt: (v) => Math.round(v), tlabel: 'Diesel vans on the road, 2014 = 100', zero: false },
  };
  for (const [k, m] of Object.entries(M)) {
    m.key = k;
    if (['dieselGrowth', 'vanEv', 'dieselN'].includes(k)) m.vans = true;
    if (['pickN', 'dieselN'].includes(k)) m.count = true;                                   // a council count can't be compared with the UK total
    if (/2014 = 100/.test(m.tlabel)) m.ttip = (v) => `${chg(v / 100 - 1)} since ${THEN}`;   // indexed lines read as growth
  }

  // Vans move between fleet depots even more than cars: flag a council whose van count jumps or drops 10%+ between two dates.
  const vanFlags = new Map();
  function vanFlag(a) {
    if (!vanFlags.has(a.id)) {
      const j = [];
      for (let i = 1; i <= D.L; i++) { const ch = a.m.lgv[i] / a.m.lgv[i - 1] - 1; if (Math.abs(ch) >= 0.10) j.push(ch); }
      vanFlags.set(a.id, { brk: j.length > 0, hub: j.length > 0 && j.at(-1) > 0 });
    }
    return vanFlags.get(a.id);
  }
  const unreliable = (a, m) => a.type === 'la' && m.since2014 && (!!a.flag || (m.vans && vanFlag(a).brk));
  // Fleet-distorted councils stay in every ranking and map, marked "fleet". Headline sentences use clean() so they stay quotable.
  const fleet = (a, m) => a.type === 'la' && (isHub(a) || unreliable(a, m) || (m.vans && vanFlag(a).hub));
  const left = (a, m) => m.okFor && !m.okFor(a);
  const rankCache = new Map();
  function ranked(m) {
    if (!rankCache.has(m.key)) rankCache.set(m.key, D.las.filter((a) => !left(a, m)).map((a) => ({ a, v: m.val(a), f: fleet(a, m) })).filter((r) => ok(r.v)).sort((x, y) => y.v - x.v));
    return rankCache.get(m.key);
  }
  const clean = (m) => ranked(m).filter((r) => !r.f);
  const names = (rows) => rows.map((r) => `${nameOf(r.a)}`);
  const leaders = (m) => { const l = clean(m); return m.noun
    ? `<b>${m.fmt(l[0].v)}</b> of cars in ${nameOf(l[0].a)} are ${m.noun}, against <b>${m.fmt(m.val(A('UK')))}</b> across the UK. ${list3(names(l.slice(1, 3)))} follow.`
    : `${m.head} ${nameOf(l[0].a)} (${m.fmt(l[0].v)}), then ${list3(names(l.slice(1, 3)))}.`; };

  // ---------- the six questions ----------
  const Q = [
    { id: 'pickups', short: 'Pick-ups', color: 'b', title: 'How fast are pick-ups growing, and where?', measures: ['pickGrowth', 'pickN', 'pickRate'], report: ['pickN', 'pickGrowth'],
      tile: (uk) => [chg(growth(F.pick)(uk)), 'more pick-ups on the road than in 2014'],
      stats: (uk) => { const t = clean(M.pickGrowth)[0]; return [[chg(growth(F.pick)(uk)), `more pick-ups than in ${THEN}`], [short(F.pick(uk, D.L)), 'on the road in June 2026'], [chg(t.v), `fastest-growing council: ${nameOf(t.a)}`]]; },
      lead: (uk) => `Pick-ups on the road are up <b>${Math.round(growth(F.pick)(uk) * 100)}%</b> since ${THEN}, from ${big(F.pick(uk, 0))} to <b>${big(F.pick(uk, D.L))}</b>.`,
      note: 'This count uses 19 pick-up models registered as vans and is not directly comparable with the January 2026 release (590,587 UK-wide, up 92%, top 10 models). Rural councils have the most pick-ups per car because of farm and trade use; growth in cities is the campaign angle.' },
    { id: 'weight', short: 'Car weight', color: 'n', title: 'How much heavier have cars got in each council?', measures: ['massChg', 'massNow'], report: ['massNow', 'massChg'],
      tile: (uk) => [dkg(diff(F.mass)(uk)), `heavier: the average car, compared with ${THEN}`],
      stats: (uk) => { const l = clean(M.massChg), up = l.filter((r) => r.v > 0).length; return [[dkg(diff(F.mass)(uk)), `on the average car since ${THEN}`], [kg(F.mass(uk, D.L)), 'the average car today'], [`${up} of ${l.length}`, 'councils where cars got heavier']]; },
      lead: (uk) => { const l = clean(M.massChg), up = l.filter((r) => r.v > 0).length; return `The average car now weighs <b>${kg(F.mass(uk, D.L))}</b>, <b>${Math.round(diff(F.mass)(uk))}kg</b> more than in ${THEN}. Cars got heavier in ${up === l.length ? `every one of the ${l.length}` : `${up} of the ${l.length}`} councils with a reliable trend.`; } },
    { id: 'heavy-suvs', short: 'Heavy SUVs', color: 'p', title: 'Which councils are worst for big heavy SUVs?', measures: ['suvHeavy', 'lsuv', 'heavy'], report: ['suvHeavy', 'lsuv'], space: true,
      tile: () => { const t = clean(M.suvHeavy)[0]; return [pc(t.v), `of cars in ${nameOf(t.a)} are SUVs over 2 tonnes, the highest of any council`]; },
      stats: (uk) => { const t = clean(M.suvHeavy)[0]; return [[pc1(F.suvHeavy(uk, D.L)), 'of UK cars are SUVs over 2 tonnes'], [pc1(t.v), `in ${nameOf(t.a)}, the highest council`], [times(uk.m.suvHeavy[D.L] / uk.m.suvHeavy[0]), `as many as in ${THEN}`]]; },
      lead: () => '' },
    { id: 'suv-growth', short: 'SUV growth', color: 'p', title: 'Where are SUVs growing fastest?', measures: ['suvRise', 'suvShare'], report: ['suvShare', 'suvRise'], space: true, movers: true,
      tile: (uk) => [pc(F.suv(uk, D.L)), `of cars are SUVs, up from ${pc(F.suv(uk, 0))} in ${THEN}`],
      stats: (uk) => [[pc(F.suv(uk, D.L)), 'of cars are SUVs'], [pc(F.suv(uk, 0)), `in ${THEN}`], [`+${short(suvN(uk, D.L) - suvN(uk, 0))}`, `SUVs, while other cars fell by ${short(Math.abs((uk.m.cars[D.L] - suvN(uk, D.L)) - (uk.m.cars[0] - suvN(uk, 0))))}`]],
      lead: (uk) => `<b>${pc(F.suv(uk, D.L))}</b> of cars are SUVs, up from ${pc(F.suv(uk, 0))} in ${THEN}: <b>${big(suvN(uk, D.L) - suvN(uk, 0))}</b> more SUVs and ${big(Math.abs((uk.m.cars[D.L] - suvN(uk, D.L)) - (uk.m.cars[0] - suvN(uk, 0))))} fewer other cars.`,
      tail: () => { const low = clean(M.suvShare).at(-1); return `The share is lowest in ${nameOf(low.a)} (${pc(low.v)}).`; } },
    { id: 'electric', short: 'Electric', color: 'b', title: 'Are electric and plug-in cars getting bigger?', measures: ['bevSuv', 'bevMass', 'bevShare', 'phevShare'], report: ['bevShare', 'bevSuv'], plug: true,
      tile: (uk) => [pc(uk.m.bevSuv[D.L] / uk.m.bev[D.L]), 'of battery electric cars are SUVs'],
      stats: (uk) => [[pc(uk.m.bevSuv[D.L] / uk.m.bev[D.L]), 'of battery electric cars are SUVs'], [pc(uk.m.phevSuv[D.L] / uk.m.phev[D.L]), 'of plug-in hybrids are SUVs'], [kg(F.bevMass(uk, D.L)), `average electric car; petrol is ${kg(F.petMass(uk, D.L))}`]],
      lead: (uk) => `<b>${pc(uk.m.bevSuv[D.L] / uk.m.bev[D.L])}</b> of battery electric cars and <b>${pc(uk.m.phevSuv[D.L] / uk.m.phev[D.L])}</b> of plug-in hybrids are SUVs, against ${pc(F.suv(uk, D.L))} of all cars. The average electric car weighs <b>${kg(F.bevMass(uk, D.L))}</b>, ${int(Math.round(F.bevMass(uk, D.L) - F.petMass(uk, D.L)))}kg more than the average petrol car.` },
    { id: 'vans', short: 'Vans', color: 'n', title: "What's happening with diesel and electric vans?", measures: ['dieselGrowth', 'vanEv', 'dieselN'], report: ['vanEv', 'dieselGrowth'],
      tile: (uk) => [pc1(F.vanEv(uk, D.L)), `of vans are electric; diesel vans are up ${Math.round(growth(F.diesel)(uk) * 100)}% since ${THEN}`],
      stats: (uk) => [[short(F.diesel(uk, D.L)), 'diesel vans on the road'], [chg(growth(F.diesel)(uk)), `diesel vans since ${THEN}`], [pc1(F.vanEv(uk, D.L)), 'of vans are electric']],
      lead: (uk) => `There are <b>${big(F.diesel(uk, D.L))}</b> diesel vans on the road, <b>${Math.round(growth(F.diesel)(uk) * 100)}%</b> more than in ${THEN}. Only <b>${pc1(F.vanEv(uk, D.L))}</b> of vans are electric.`,
      note: 'Vans are even more affected than cars by where fleets register their vehicles, so treat council van figures as a guide.' },
  ];
  Q.forEach((q, i) => { q.n = i + 1; q.measures = q.measures.map((k) => M[k]); q.report = q.report.map((k) => M[k]); });
  const qById = (id) => Q.find((q) => q.id === id);

  // ---------- state & routing ----------
  const state = { p: 'home', m: null, v: 'top', z: 'UK', my: [], place: null, sp: 'UK', fl: 'show' };
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1)), prev = state.p;
    if (h.has('p')) state.p = h.get('p');
    if (state.p !== prev) { state.m = null; state.v = 'top'; }
    for (const k of ['m', 'v', 'z', 'place', 'sp', 'fl']) if (h.has(k)) state[k] = h.get(k);
    if (h.has('my')) state.my = h.get('my').split(',').filter((id) => A(id)).slice(0, MAX_MINE);
    if (!(state.p === 'home' || state.p === 'place' || state.p === 'about' || qById(state.p))) state.p = 'home';
    if (!A(state.z)) state.z = 'UK';
    if (state.place && !A(state.place)) state.place = null;
  }
  function writeHash() {
    const h = new URLSearchParams({ p: state.p });
    if (qById(state.p)) { if (state.m) h.set('m', state.m); if (state.v !== 'top') h.set('v', state.v); if (state.z !== 'UK') h.set('z', state.z); if (state.fl === 'hide') h.set('fl', 'hide'); }
    if (state.p === 'place' && state.place) h.set('place', state.place);
    if (state.my.length) h.set('my', state.my.join(','));
    history.replaceState(null, '', '#' + h.toString().replace(/%2C/g, ',').replace(/%3A/g, ':'));
  }
  const go = (patch) => { const prev = state.p; Object.assign(state, patch); if (state.p !== prev && !('m' in patch)) { state.m = null; state.v = 'top'; } render(prev !== state.p); };

  // ---------- small UI helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const main = $('#main'), tipEl = $('#tip');
  function tip(html, ev) {
    tipEl.innerHTML = html; tipEl.hidden = false;
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tipEl.style.left = Math.max(8, x) + 'px'; tipEl.style.top = Math.max(8, y) + 'px';
  }
  const untip = () => { tipEl.hidden = true; };
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 1800); }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { window.prompt('Copy this text:', text); } }
  function save(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  const saveCsv = (name, rows) => save(name, new Blob(['﻿' + rows.map((r) => r.map((v) => { const s = v == null || (typeof v === 'number' && !isFinite(v)) ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n')], { type: 'text/csv' }));
  function savePng(svg, name) {
    if (!svg) return;
    const { width, height } = svg.getBoundingClientRect(), clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', width); clone.setAttribute('height', height);
    const img = new Image();
    img.onload = () => { const cv = document.createElement('canvas'); cv.width = width * 2; cv.height = height * 2; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.scale(2, 2); c.drawImage(img, 0, 0, width, height); cv.toBlob((b) => save(name, b), 'image/png'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  }
  let handlers = {};                                      // data-do="name" buttons on the current page
  main.addEventListener('click', (ev) => { const b = ev.target.closest('[data-do]'); if (b && handlers[b.dataset.do]) handlers[b.dataset.do](b); });
  const sw = (key, opts, cur) => `<span class="sw" role="group">${opts.map(([v, l]) => `<button data-do="${key}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</span>`;

  // ---------- line chart with labels at the line ends ----------
  const snapDate = (s) => { const [y, q] = s.split(' Q'); return new Date(Date.UTC(+y, +q * 3, 0)); };
  const snapLabel = (s) => (s.endsWith('Q4') ? `End of ${s.slice(0, 4)}` : `June ${s.slice(0, 4)}`);
  function lines(el, series, { fmt, tipFmt = fmt, zero = true, height = 320 } = {}) {
    const rows = [];
    series.forEach((s) => s.values.forEach((v, i) => { if (ok(v)) rows.push({ name: s.name, date: snapDate(D.snaps[i]), snap: D.snaps[i], v }); }));
    const w = Math.max(280, el.clientWidth), narrow = w < 520;
    const years = D.snaps.filter((s) => +s.slice(0, 4) % (narrow ? 4 : 2) === 0).map(snapDate);
    const cut = (n) => (n.length > 24 ? n.slice(0, 23).trimEnd() + '…' : n);
    const ends = series.map((s) => ({ s, r: rows.filter((r) => r.name === s.name).at(-1) })).filter((x) => x.r).map((x) => ({ ...x, label: `${cut(x.s.name)}  ${tipFmt(x.r.v)}` }));
    const right = narrow ? 12 : Math.min(250, 26 + 7.3 * Math.max(...ends.map((x) => x.label.length), 6));
    const plot = Plot.plot({
      width: w, height: narrow ? 260 : height, marginLeft: 48, marginRight: right, marginTop: 12, marginBottom: 28,
      style: { fontSize: '12px', fontFamily: 'Montserrat, system-ui, sans-serif', color: '#74819a', background: 'transparent' },
      x: { type: 'utc', label: null, ticks: years, tickFormat: (d) => String(d.getUTCFullYear()), tickSize: 0, tickPadding: 8 },
      y: { label: null, tickFormat: fmt, zero, nice: true, ticks: 5, tickSize: 0, grid: true },
      marks: [
        zero ? Plot.ruleY([0], { stroke: '#a9b3c6' }) : null,
        ...series.map((s) => Plot.line(rows.filter((r) => r.name === s.name), { x: 'date', y: 'v', stroke: s.color, strokeWidth: s.dash ? 2 : 3, strokeDasharray: s.dash ? '5 4' : null, curve: 'monotone-x' })),
        Plot.dot(ends.map((x) => x.r), { x: 'date', y: 'v', fill: (d) => series.find((s) => s.name === d.name).color, r: 4, stroke: '#fff', strokeWidth: 2 }),
        narrow ? null : Plot.text(ends, { x: (d) => d.r.date, y: (d) => d.r.v, text: 'label', fill: (d) => d.s.color, dx: 10, textAnchor: 'start', fontWeight: 600, fontSize: 12 }),
        Plot.tip(rows, Plot.pointerX({ x: 'date', y: 'v', title: (d) => `${d.name}\n${snapLabel(d.snap)}: ${tipFmt(d.v)}`, fill: NAVY, stroke: 'none', textPadding: 8, fontSize: 12 })),
      ],
    });
    el.replaceChildren(plot);
    if (narrow) el.insertAdjacentHTML('afterbegin', `<div class="ctl" style="margin:0 0 6px">${series.map((s) => `<span style="font-weight:600;color:${s.color}">${esc(s.name)}</span>`).join('')}</div>`);
    // keep end labels from overlapping
    const ts = $$('g[aria-label=text] text', el).map((t) => ({ t, m: /translate\(([-\d.]+),([-\d.]+)\)/.exec(t.getAttribute('transform') || '') })).filter((x) => x.m)
      .map((x) => ({ t: x.t, x: +x.m[1], y: +x.m[2] })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ts.length; i++) if (ts[i].y - ts[i - 1].y < 15) ts[i].y = ts[i - 1].y + 15;
    ts.forEach((p) => p.t.setAttribute('transform', `translate(${p.x},${p.y})`));
  }

  // ---------- map ----------
  function drawMap(el, m, zoomId) {
    const list = ranked(m), vals = new Map(list.map((r) => [r.a.id, r.v])), rank = new Map(list.map((r, i) => [r.a.id, i + 1]));
    const flagged = new Set(list.filter((r) => r.f).map((r) => r.a.id));
    const zoom = zoomId !== 'UK' ? A(zoomId) : null, inZoom = (a) => !zoom || a.region === zoom.name || a.nation === zoom.name;
    const sorted = clean(m).map((r) => r.v).sort(d3.ascending), lo = d3.quantile(sorted, 0.03), hi = d3.quantile(sorted, 0.97);
    const scale = d3.scaleSequential([lo, hi], RAMP).clamp(true);
    const w = Math.max(300, el.clientWidth), h = Math.round(w * (zoom ? 0.8 : 1.15));
    const focus = zoom ? { type: 'FeatureCollection', features: D.geo.features.filter((f) => { const x = A(f.properties.LAD24CD); return x && inZoom(x); }) } : D.geo;
    const path = d3.geoPath(d3.geoAlbers().center([0, 55.4]).rotate([4.4, 0]).parallels([50, 60]).fitExtent([[6, 6], [w - 6, h - 6]], focus));
    const svg = d3.create('svg').attr('viewBox', `0 0 ${w} ${h}`).attr('width', w).attr('height', h).attr('role', 'img').attr('aria-label', `Map: ${m.label}`).style('overflow', 'hidden');
    svg.append('g').selectAll('path').data(D.geo.features).join('path').attr('d', path)
      .attr('class', (d) => `la${vals.has(d.properties.LAD24CD) ? '' : ' none'}${flagged.has(d.properties.LAD24CD) ? ' fleet' : ''}${state.my.includes(d.properties.LAD24CD) ? ' mine' : ''}`)
      .attr('fill', (d) => (vals.has(d.properties.LAD24CD) ? scale(vals.get(d.properties.LAD24CD)) : null))
      .attr('opacity', (d) => { const x = A(d.properties.LAD24CD); return zoom && x && !inZoom(x) ? 0.3 : 1; })
      .on('mousemove', (ev, d) => {
        const x = A(d.properties.LAD24CD);
        if (!x) return tip(`<b>${esc(d.properties.LAD24NM)}</b><br>No data`, ev);
        if (!vals.has(x.id)) return tip(`<b>${esc(nameOf(x))}</b><br>Too few vehicles to rank`, ev);
        tip(`<b>${esc(nameOf(x))}</b><br>${esc(m.label)}: <b>${m.fmt(vals.get(x.id))}</b><br>${ordinal(rank.get(x.id))} of ${list.length} councils${flagged.has(x.id) ? '<br>Fleet flag: company or lease-car registrations distort this figure' : ''}`, ev);
      })
      .on('mouseleave', untip)
      .on('click', (ev, d) => { untip(); if (A(d.properties.LAD24CD)) go({ p: 'place', place: d.properties.LAD24CD }); });
    svg.selectAll('path.fleet').raise();
    svg.selectAll('path.mine').raise();
    el.replaceChildren(svg.node());
    return { lo, hi };
  }

  // ---------- the space it takes up ----------
  function spaceOf(a) {
    const S = D.meta.space, L = D.L;
    const len = (i) => a.m.suv[i] * S.SUV.length + a.m.lsuv[i] * S['Large SUV'].length;
    const allLen = (i) => len(i) + (a.m.cars[i] - suvN(a, i)) * S['Other car'].length;
    const km = len(L) / 1000;
    const creep = ((allLen(L) / a.m.cars[L]) - (allLen(0) / a.m.cars[0])) * a.m.cars[L] / 1000;   // extra kerb from the switch to SUVs, same number of cars
    return { km, creep, trend: !(a.type === 'la' && a.flag) };
  }
  function spaceBand() {
    const ids = ['UK', ...state.my.filter((id) => id !== 'UK'), ...(state.p === 'place' && state.place && !state.my.includes(state.place) ? [state.place] : [])];
    const id = state.p === 'place' && state.place ? state.place : ids.includes(state.sp) ? state.sp : 'UK';
    const a = A(id), s = spaceOf(a), S = D.meta.space, where = inPlace(a);
    const kmTxt = s.km >= 100 ? int(Math.round(s.km)) : s.km.toFixed(1);
    const creepTxt = s.creep >= 100 ? int(Math.round(s.creep)) : s.creep.toFixed(1);
    const sentence = `Parked nose to tail, the ${big(suvN(a, D.L))} SUVs in ${where} would stretch ${kmTxt}km.${s.trend && s.creep > 0 ? ` The switch to SUVs since ${THEN} means its cars need ${creepTxt}km more kerb than the same number of cars did then.` : ''}`;
    handlers.copySpace = () => copy(`${sentence} Assumes a typical SUV is ${S.SUV.length}m long and a large SUV ${S['Large SUV'].length}m. ${SOURCE}`);
    handlers.sp = (b) => { state.sp = b.dataset.v; $('#spaceBand').outerHTML = spaceBand(); };
    return `<section class="space" id="spaceBand"><div class="col">
      <h2>The space it takes up</h2>
      <p class="who">SUVs in ${esc(where)}, June ${NOW}.${state.p !== 'place' && ids.length > 1 ? ` &nbsp; ${sw('sp', ids.map((x) => [x, esc(nameOf(A(x)))]), id)}` : ''}</p>
      <div class="space-grid">
        <div><div class="v num">${kmTxt}km</div><div class="k">of kerb if the ${big(suvN(a, D.L))} SUVs were parked nose to tail</div></div>
        <div><div class="v num">${s.creep > 0 ? `+${creepTxt}km` : '–'}</div><div class="k">more kerb than the same number of cars needed in ${THEN}, because SUVs replaced shorter cars${s.trend ? '' : '. <b>Fleet flag:</b> fleet registrations distort the change here'}</div></div>
      </div>
      <p class="note">Assumptions, because DfT gives no dimensions: a typical SUV is ${S.SUV.length}m long, a large SUV ${S['Large SUV'].length}m and other cars ${S['Other car'].length}m.</p>
      <div class="acts"><button class="txt" data-do="copySpace">Copy as a sentence</button></div>
    </div></section>`;
  }

  // ---------- pages ----------
  const myColor = (id) => MINE[state.my.indexOf(id)] ?? PINK;
  function caution(a) {
    if (a.type === 'la' && a.flag) {
      const j = [...a.flag.jumps].sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
      const why = a.flag.manual ?? [a.flag.bevHigh ? `${pc(F.bev(a, D.L))} of its cars are electric, against a typical 4%` : null, j ? `its car count ${j[1] > 0 ? 'jumped' : 'dropped'} ${Math.round(Math.abs(j[1]) * 100)}% in ${j[0].slice(0, 4)}` : null].filter(Boolean).join(', and ');
      return `<div class="caution">${a.flag.hub
        ? `<b>Fleet flag: treat ${esc(nameOf(a))} with care.</b> Company or lease cars registered here distort its figures: ${why}. It is still shown and ranked everywhere, marked "Fleet".`
        : `<b>Fleet flag: don't compare ${esc(nameOf(a))} with ${THEN}.</b> A fleet operator moved its registrations: ${why}. Today's figures look reliable; changes since ${THEN} are not, and are marked "Fleet" in rankings.`}</div>`;
    }
    if (a.type === 'region' || a.type === 'nation') {
      const hubs = D.las.filter((x) => isHub(x) && (x.region === a.name || x.nation === a.name)).map(nameOf);
      if (hubs.length) return `<div class="caution">${esc(place(a.name))} totals include councils inflated by company or lease-car registrations: <b>${esc(hubs.join(', '))}</b>. This nudges its electric and SUV shares up.</div>`;
    }
    return '';
  }

  function pageHome() {
    const uk = A('UK');
    main.innerHTML = `<section class="band"><div class="col">
        <div class="kicker">DfT licensed vehicles · ${THEN} to June ${NOW} · all 12 UK regions</div>
        <h1>Carspreading: what the data shows</h1>
        <p class="sub">Six questions, each answered for the UK and ranked for ${D.las.length} councils.</p></div></section>
      <div class="tiles">${Q.map((q) => { const [v, ctx] = q.tile(uk); return `<a class="tile ${q.color}" href="#p=${q.id}"><span class="q">Question ${q.n}</span><span class="v num">${v}</span><span class="name">${esc(q.short)}</span><span class="ctx">${esc(ctx)}</span><span class="go">See the councils</span></a>`; }).join('')}</div>
      ${spaceBand()}`;
  }

  function pageQuestion(q) {
    const uk = A('UK'), m = q.measures.find((x) => x.key === state.m) ?? q.measures[0], list = ranked(m);
    const answer = `${q.lead(uk)} ${leaders(m)} ${q.tail ? q.tail(uk) : ''}`.trim();
    const top = Math.max(...clean(m).map((r) => Math.abs(r.v)), 1e-9);   // bars scaled to unflagged councils; flagged ones cap at full width
    const rank = new Map(list.map((r, i) => [r.a.id, i + 1]));
    const flagTag = '<span class="fl" title="Fleet flag: company or lease-car registrations distort this council\'s figures">Fleet</span>';
    const row = (r, i, extra = '') => `<div class="row" data-do="open" data-v="${r.a.id}" ${extra}><span class="i">${i ?? ''}</span><span class="n">${esc(nameOf(r.a))}${r.f ? flagTag : r.a.type === 'la' ? `<small>${esc(place(r.a.region))}</small>` : ''}</span><span class="t"><i style="width:${ok(r.v) ? Math.min(100, Math.max(1, (Math.abs(r.v) / top) * 100)) : 0}%"></i></span><span class="x">${r.note ?? m.fmt(r.v)}</span></div>`;
    const pool = state.fl === 'hide' ? list.filter((r) => !r.f) : list;
    const shown = state.v === 'all' ? pool : state.v === 'bottom' ? pool.slice(-10) : pool.slice(0, 10);
    const mine = [...state.my.map(A), ...(state.my.includes('UK') ? [] : [uk])].map((a) => ({ a, v: m.val(a), i: rank.get(a.id) ?? '', f: fleet(a, m), c: a.type === 'uk' ? NAVY : myColor(a.id),
      note: a.type === 'la' && !rank.has(a.id) ? 'too few' : undefined }));
    const fleetN = list.filter((r) => r.f).length, fewN = D.las.length - list.length;
    const picks = state.my.length ? state.my.map(A) : clean(m).slice(0, 3).map((r) => r.a);
    const series = [...picks.map((a, k) => ({ name: nameOf(a), color: MINE[k], values: D.snaps.map((_, i) => m.trend(a, i)) })),
      ...(picks.includes(uk) ? [] : [{ name: 'UK', color: NAVY, dash: true, values: D.snaps.map((_, i) => m.trend(uk, i)) }])];
    const zooms = [['UK', 'Whole UK'], ...D.list.filter((a) => a.type === 'nation' || a.type === 'region').map((a) => [a.id, place(a.name)])];

    main.innerHTML = `<section class="band"><div class="col">
        <div class="kicker">Question ${q.n} of ${Q.length}</div><h1>${esc(q.title)}</h1>
        <div class="stats">${q.stats(uk).map(([v, k]) => `<div class="stat"><div class="v num">${v}</div><div class="k">${esc(k)}</div></div>`).join('')}</div></div></section>
      <div class="col">
        <p class="answer">${answer}</p>
        <div class="acts"><button class="txt" data-do="copy">Copy this finding</button></div>
        ${q.note ? `<p class="note">${esc(q.note)}</p>` : ''}

        <section class="sec"><h2>The trend</h2>
          <p class="lede">${esc(m.tlabel)}. ${state.my.length ? 'Your places and the UK.' : `The top three councils and the UK. Pick your own with "My places".`}</p>
          <div class="chart" id="trend"></div>
          <div class="acts"><button class="txt" data-do="png">Download chart</button><button class="txt" data-do="csvTrend">Download data</button></div></section>

        <section class="sec"><h2>The councils</h2>
          <div class="ctl"><span><span class="lbl">Rank by</span>${sw('m', q.measures.map((x) => [x.key, x.label]), m.key)}</span>
            <span><span class="lbl">Show</span>${sw('v', [['top', 'Top 10'], ['bottom', 'Bottom 10'], ['all', `All ${pool.length}`]], state.v)}</span>
            ${fleetN ? `<span><span class="lbl">Fleet-flagged</span>${sw('fl', [['show', 'Show'], ['hide', 'Hide']], state.fl)}</span>` : ''}</div>
          <div class="rows${state.v === 'all' ? ' scroll' : ''}">${shown.map((r) => row(r, rank.get(r.a.id))).join('')}</div>
          <div class="rowhead">${state.my.length ? 'Your places and the UK' : 'The UK'}</div>
          <div class="rows mine">${mine.map((r) => row(r, r.i, `style="--c:${r.c}"`)).join('')}</div>
          <p class="note">${list.length} councils ranked.${fleetN ? ` <b>${fleetN} are marked ${flagTag}</b> because company or lease-car registrations distort ${m.since2014 ? `their figures or their change since ${THEN}` : 'their figures'}; the headline sentence above skips them.` : ''}${fewN ? ` ${fewN} have too few vehicles to rank.` : ''} Click a council for its report.</p>
          <div class="acts"><button class="txt" data-do="csv">Download all councils</button></div></section>

        <section class="sec"><h2>The map</h2>
          <div class="ctl"><span><span class="lbl">Zoom to</span><select id="zoomSel">${zooms.map(([id, n]) => `<option value="${id}" ${id === state.z ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></span></div>
          <div class="ramp" id="ramp"></div>
          <div class="map chart" id="map"></div></section>

        ${q.movers ? moversBlock(uk) : ''}${q.plug ? plugBlock(uk) : ''}
      </div>
      ${q.space ? spaceBand() : ''}`;

    lines($('#trend'), series, { fmt: m.tfmt, tipFmt: m.ttip ?? m.tfmt, zero: m.zero !== false });
    const { lo, hi } = drawMap($('#map'), m, state.z);
    $('#ramp').innerHTML = `<span>${m.fmt(lo)}</span><span class="g" style="background:linear-gradient(90deg, ${[0, .25, .5, .75, 1].map(RAMP).join(',')})"></span><span>${m.fmt(hi)}</span><span class="key"><i class="dash"></i>Fleet flag</span>${fewN ? '<span class="key"><i></i>Too few vehicles</span>' : ''}`;
    $('#zoomSel').onchange = (e) => go({ z: e.target.value });
    Object.assign(handlers, {
      copy: () => copy(`${strip(answer)} ${SOURCE}`),
      m: (b) => go({ m: b.dataset.v }), v: (b) => go({ v: b.dataset.v }), fl: (b) => go({ fl: b.dataset.v }),
      open: (b) => { if (b.dataset.v !== 'UK') go({ p: 'place', place: b.dataset.v }); },
      png: () => savePng($('#trend svg'), `${q.id}-trend.png`),
      csvTrend: () => saveCsv(`${q.id}-trend.csv`, [['date', ...series.map((s) => s.name)], ...D.snaps.map((s, i) => [s, ...series.map((x) => x.values[i])])]),
      csv: () => saveCsv(`${q.id}-${m.key}.csv`, [['rank', 'code', 'council', 'region', m.label], ...list.map((r, i) => [i + 1, r.a.id, nameOf(r.a), r.a.region, r.v])]),
    });
  }

  const mini = (rows, fmt = int) => rows.map(([gen, cls, v]) => `<div class="mini"><span class="n"><i class="${cls === 's' ? 's' : cls === 'l' ? 'l' : ''}"></i>${esc(model(gen))}</span><span class="x">${fmt(v)}</span></div>`).join('');
  const miniKey = '<p class="note"><b style="color:#d943c0">■</b> SUV &nbsp; <b style="color:#071e3d">■</b> Large SUV &nbsp; <b style="color:#dfe4ee">■</b> Other car</p>';
  function moversBlock(a) {
    const P = D.places[a.id];
    return `<section class="sec"><h2>What's arriving, what's disappearing</h2><p class="lede">Change in cars on the road since ${THEN}, by model, in ${esc(inPlace(a))}.</p>
      <div class="twocol" style="margin-top:14px"><div><h3>Biggest increase</h3>${mini(P.up, (v) => '+' + int(v))}</div><div><h3>Biggest decrease</h3>${mini(P.down, (v) => '−' + int(Math.abs(v)))}</div></div>${miniKey}</section>`;
  }
  function plugBlock(a) {
    const P = D.places[a.id], L = D.L;
    const brands = ['JAECOO', 'OMODA', 'CHERY', 'BYD', 'LEAPMOTOR', 'XPENG', 'TESLA', 'MG'].map((mk) => D.brands.makes.find((x) => x.make === mk)).filter(Boolean);
    return `<section class="sec"><h2>The most common plug-in cars</h2><p class="lede">Cars on the road in ${esc(inPlace(a))}, June ${NOW}.</p>
      <div class="twocol" style="margin-top:14px"><div><h3>Battery electric</h3>${mini(P.bev)}</div><div><h3>Plug-in hybrid</h3>${mini(P.phev)}</div></div>${miniKey}</section>
      <section class="sec"><h2>New brands</h2><p class="lede">Jaecoo, Omoda and Chery were not on UK roads before 2024. Cars on the road, UK.</p>
      <div class="tbl" style="max-height:none"><table><thead><tr><th>Brand</th><th class="r">End of 2024</th><th class="r">June ${NOW}</th><th class="r">Battery electric</th><th class="r">Plug-in hybrid</th></tr></thead><tbody>
      ${brands.map((b) => `<tr><td><b>${esc(model(b.make))}</b></td><td class="r">${int(b.total[D.snaps.indexOf('2024 Q4')])}</td><td class="r">${int(b.total[L])}</td><td class="r">${pc(b.bev / b.total[L])}</td><td class="r">${pc(b.phev / b.total[L])}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Tesla and MG shown for scale.</p></section>`;
  }

  function finder(el, onPick) {
    const input = $('input', el), ul = $('ul', el);
    const draw = () => {
      const s = input.value.trim().toLowerCase();
      if (!s) { ul.innerHTML = ''; ul.hidden = true; return; }
      const hits = D.list.filter((a) => nameOf(a).toLowerCase().includes(s) || a.name.toLowerCase().includes(s))
        .sort((x, y) => nameOf(x).toLowerCase().indexOf(s) - nameOf(y).toLowerCase().indexOf(s) || nameOf(x).localeCompare(nameOf(y))).slice(0, 30);
      ul.hidden = false;
      ul.innerHTML = hits.length ? hits.map((a, i) => `<li role="option" class="${i ? '' : 'on'}" data-id="${a.id}"><span>${esc(nameOf(a))}</span><small>${a.type === 'la' ? esc(place(a.region)) : a.type === 'uk' ? 'all regions' : a.type}</small></li>`).join('')
        : '<li class="none">No match.</li>';
    };
    input.oninput = draw;
    input.onkeydown = (e) => { if (e.key === 'Enter') { const f = $('li[data-id]', ul); if (f) onPick(f.dataset.id); } if (e.key === 'Escape') { input.value = ''; draw(); } };
    ul.onclick = (e) => { const li = e.target.closest('li[data-id]'); if (li) onPick(li.dataset.id); };
    draw();
  }

  function pagePlace() {
    const a = state.place ? A(state.place) : state.my.length ? A(state.my[0]) : null, uk = A('UK');
    if (a) state.place = a.id;
    const head = `<section class="band"><div class="col">
        <div class="kicker">Place report</div><h1>${a ? esc(nameOf(a)) : 'Pick a council'}</h1>
        ${a ? `<p class="sub">${a.type === 'la' ? `${esc(place(a.region))} · ` : ''}${big(a.m.cars[D.L])} cars and ${big(a.m.lgv[D.L])} vans, June ${NOW}</p>` : '<p class="sub">Its answer to each of the six questions, with its rank among councils.</p>'}
        <div class="finder" id="finder"><input type="search" placeholder="Find a council, region or nation" autocomplete="off" aria-label="Find a place"><ul hidden></ul></div>
        <p class="sub" style="font-size:13px">${[...state.my, ...SUGGEST.filter((id) => !state.my.includes(id))].filter(A).slice(0, 8).map((id) => `<a href="#p=place&place=${id}" style="margin:0 6px;white-space:nowrap">${esc(nameOf(A(id)))}</a>`).join(' ')}</p>
      </div></section>`;
    if (!a) { main.innerHTML = head; finder($('#finder'), (id) => go({ place: id })); return; }
    const facts = [];
    const body = Q.map((q) => `<tr class="q"><td colspan="5"><a href="#p=${q.id}"><b>${q.n}</b>${esc(q.short)}</a></td></tr>` + q.report.map((m) => {
      const list = ranked(m), i = list.findIndex((r) => r.a.id === a.id), v = m.val(a), u = m.count && a.type !== 'uk' ? NaN : m.val(uk);
      const fl = fleet(a, m), cl = clean(m), lo = cl.at(-1).v, hi = cl[0].v, posn = (x) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100));
      const rk = a.type !== 'la' ? '–' : i < 0 ? 'too few' : `${ordinal(i + 1)} of ${list.length}${fl ? ' <span class="fl">Fleet</span>' : ''}`;
      if (ok(v)) facts.push(`${m.label === 'Share today' || m.label === 'Rise since 2014' ? `SUV ${m.label.toLowerCase()}` : m.label}: ${m.fmt(v)}${i >= 0 && a.type === 'la' ? ` (${ordinal(i + 1)} of ${list.length} councils${ok(u) ? `; UK ${m.fmt(u)}` : ''})` : a.type !== 'uk' && ok(u) ? ` (UK ${m.fmt(u)})` : ''}${fl ? ' [fleet flag: distorted by company or lease-car registrations]' : ''}`);
      return `<tr><td>${esc(m.label)}</td><td class="r"><span class="big">${ok(v) ? m.fmt(v) : '–'}</span></td><td class="r">${rk}</td><td class="r hide">${ok(u) ? m.fmt(u) : '–'}</td>
        <td class="pcol"><div class="pos">${ok(u) ? `<u style="left:${posn(u)}%"></u>` : ''}${ok(v) ? `<i style="left:${posn(v)}%"></i>` : ''}</div></td></tr>`;
    }).join('')).join('');
    const mineAlready = state.my.includes(a.id);
    main.innerHTML = `${head}<div class="col">${caution(a)}
        <section class="sec"><h2>${esc(nameOf(a))} on the six questions</h2>
          <table class="rep"><thead><tr><th>Measure</th><th class="r">${esc(nameOf(a))}</th><th class="r">Rank</th><th class="r hide">UK</th><th class="pcol">Lowest to highest council</th></tr></thead><tbody>${body}</tbody></table>
          <p class="note">The bar runs from the lowest council to the highest. <b style="color:#d943c0">Pink</b> is ${esc(nameOf(a))}; the navy tick is the UK. Rank 1 is the highest value.</p>
          <div class="acts"><button class="txt" data-do="facts">Copy key facts</button>${a.type !== 'uk' ? `<button class="txt" data-do="pin">${mineAlready ? 'Remove from My places' : 'Add to My places'}</button>` : ''}</div></section>
        ${moversBlock(a)}
        <section class="sec"><h2>The most common 2-tonne cars</h2><p class="lede">Cars weighing 2,000kg or more in ${esc(inPlace(a))}, by model.</p><div style="margin-top:12px;max-width:440px">${mini(D.places[a.id].heavy)}</div>${miniKey}</section>
        ${plugBlock(a).split('<section class="sec"><h2>New brands')[0]}
      </div>${spaceBand()}`;
    finder($('#finder'), (id) => go({ place: id }));
    Object.assign(handlers, {
      facts: () => copy(`${nameOf(a)}: key facts on cars and vans\n${facts.map((f) => `• ${f}`).join('\n')}\n${SOURCE}`),
      pin: () => { if (mineAlready) state.my = state.my.filter((x) => x !== a.id); else if (state.my.length < MAX_MINE) state.my.push(a.id); else return toast(`My places holds ${MAX_MINE}. Remove one first.`); syncMy(); render(); },
    });
  }

  function pageAbout() {
    const L = D.L, FI = Object.fromEntries(D.models.fuels.map((f, k) => [f, k]));
    const CL = { SUV: 'SUV', 'Large SUV': 'Large SUV', 'Not SUV': 'Other car', 'Pick-up': 'Pick-up', Unclassified: 'Unclassified' };
    const rows = D.models.models.map((m) => { const t = m.fuel.reduce((s, x) => s + x, 0) || 1; return { make: model(m.make), gen: model(m.gen), cls: CL[m.cls], n: m.n, d: m.n - m.n0, n0: m.n0, mass: m.mass, bev: m.fuel[FI.BEV] / t, phev: m.fuel[FI.PHEV] / t }; });
    const hubs = D.las.filter(isHub).map(nameOf).sort(), brks = D.las.filter((a) => a.flag && !a.flag.hub).map(nameOf).sort();
    main.innerHTML = `<section class="band navy"><div class="col"><div class="kicker">About the data</div><h1>Read before you quote</h1>
        <p class="sub">What the numbers can and can't support, how SUVs are identified, and the full tables.</p></div></section>
      <div class="col">
        <section class="sec"><h2>Caveats</h2>
          <details open><summary>Cars on the road, not sales</summary><p>Each point counts vehicles licensed at the end of the year (end of June for ${NOW}). It shows what is on the road, so it moves more slowly than sales figures.</p></details>
          <details><summary>Fleet and lease cars distort ${hubs.length + brks.length} councils</summary><p>A car is counted where its keeper is registered. Company and lease cars are registered at the fleet operator's address, so a council that hosts one shows thousands of new cars driven elsewhere. A council is flagged when its car count jumps or drops by 7% or more between two dates, or when 10% or more of its cars are electric (the typical council is under 4%). A few councils whose fleet built up steadily are flagged by hand: ${esc(D.las.filter((x) => x.flag?.manual).map(nameOf).join(' and ') || 'none')}.</p>
            <ul><li><b>Distorted now, marked "Fleet" in every ranking (${hubs.length}):</b> ${esc(hubs.join(', '))}.</li><li><b>Reliable today, marked "Fleet" in "since ${THEN}" rankings (${brks.length}):</b> ${esc(brks.join(', '))}.</li></ul>
            <p>Flagged councils stay in every list, map and report, so no data is hidden. Headline sentences and the default trend chart name only unflagged councils, so they are safe to quote.</p>
            <p>Regional and UK totals still include these cars, which nudges electric and SUV shares up slightly.</p></details>
          <details><summary>How SUVs are identified</summary><p>DfT doesn't flag SUVs and there is no legal definition. ${D.meta.classRanges.SUV + D.meta.classRanges['Large SUV']} model ranges are classed as SUVs by hand, following industry segments, so crossovers such as the Juke, Puma and Aygo X count. Large SUV means Range Rover, Discovery, Defender, X5, Q7, XC90, GLE, Cayenne and similar. The list covers ${D.meta.coverage.latest}% of cars; the rest are left unclassified, never counted as non-SUVs. Check any model in the finder below, and tell the data team about anything that looks wrong.</p></details>
          <details><summary>Weight</summary><p>Weight is DfT's mass figure for each model variant, most likely the car's own weight ready to drive. It is lower than the "revenue weight" some parking schemes use. About 5% of cars have no weight recorded and are left out of weight shares.</p></details>
          <details><summary>Pick-ups and vans</summary><p>Nearly all pick-ups are registered as light goods vehicles, so they are counted with vans and are not in the car or SUV shares. The pick-up list (19 models) does not yet match the January 2026 release.</p></details>
          <details><summary>The space it takes up</summary><p>DfT gives no car dimensions. Space figures use one typical length per class (SUV ${D.meta.space.SUV.length}m, large SUV ${D.meta.space['Large SUV'].length}m, other cars ${D.meta.space['Other car'].length}m), held in <code>data/lookups/space_assumptions.csv</code>. They are illustrations, not measurements, until a dimensions-by-model lookup replaces them.</p></details></section>
        <section class="sec"><h2>Model finder</h2><p class="lede">Every model range with 50 or more cars, UK. Click a column to sort.</p>
          <div class="ctl"><input type="search" class="in" id="mq" placeholder="Search make or model"><select id="mc"><option value="">All classes</option>${['SUV', 'Large SUV', 'Other car', 'Pick-up', 'Unclassified'].map((c) => `<option>${c}</option>`).join('')}</select><span id="mn" style="color:var(--ink-3)"></span></div>
          <div id="mt"></div></section>
        <section class="sec"><h2>Downloads</h2><div class="acts"><button class="txt" data-do="dlC">All councils, every measure (CSV)</button><button class="txt" data-do="dlM">All model ranges (CSV)</button></div>
          <p class="note">Data built ${esc(D.generated)}. ${D.meta.laMatched} councils matched to ONS boundaries (December 2024).</p></section>
      </div>`;
    const cols = [['make', 'Make'], ['gen', 'Model'], ['cls', 'Class'], ['n', `Cars ${NOW}`, 1], ['d', `Change since ${THEN}`, 1], ['mass', 'Avg weight', 1], ['bev', 'Electric', 1], ['phev', 'Plug-in hybrid', 1]];
    let sk = 'n', dir = -1;
    const draw = () => {
      const s = $('#mq').value.trim().toLowerCase(), c = $('#mc').value;
      const f = rows.filter((r) => (!c || r.cls === c) && (!s || `${r.make} ${r.gen}`.toLowerCase().includes(s))).sort((x, y) => (x[sk] == null ? 1 : y[sk] == null ? -1 : (x[sk] > y[sk] ? 1 : x[sk] < y[sk] ? -1 : 0) * dir));
      $('#mn').textContent = `${int(f.length)} model ranges`;
      $('#mt').innerHTML = `<div class="tbl"><table><thead><tr>${cols.map(([k, l, n]) => `<th data-k="${k}" class="${n ? 'r' : ''}">${l}${k === sk ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>
        ${f.slice(0, 200).map((r) => `<tr><td>${esc(r.make)}</td><td><b>${esc(r.gen)}</b></td><td>${r.cls}</td><td class="r">${int(r.n)}</td><td class="r">${sign(r.d)}${int(Math.abs(r.d))}</td><td class="r">${kg(r.mass)}</td><td class="r">${pc(r.bev)}</td><td class="r">${pc(r.phev)}</td></tr>`).join('')}</tbody></table></div>${f.length > 200 ? '<p class="note">Showing the first 200. Search to narrow, or download the CSV.</p>' : ''}`;
      $$('#mt th').forEach((th) => th.onclick = () => { const k = th.dataset.k; if (k === sk) dir = -dir; else { sk = k; dir = ['make', 'gen', 'cls'].includes(k) ? 1 : -1; } draw(); });
    };
    $('#mq').oninput = draw; $('#mc').onchange = draw; draw();
    Object.assign(handlers, {
      dlC: () => saveCsv('councils.csv', [['code', 'council', 'region', 'fleet_flag', 'cars', ...Object.values(M).map((m) => m.key)], ...D.las.map((a) => [a.id, nameOf(a), a.region, isHub(a) ? 'distorted now' : a.flag ? 'trend break' : '', a.m.cars[L], ...Object.values(M).map((m) => m.val(a))])]),
      dlM: () => saveCsv('models.csv', [['make', 'model', 'class', `cars_${NOW}`, `cars_${THEN}`, 'avg_weight_kg', 'battery_electric_share', 'plug_in_hybrid_share'], ...rows.map((r) => [r.make, r.gen, r.cls, r.n, r.n0, r.mass, r.bev, r.phev])]),
    });
  }

  // ---------- shell ----------
  function render(top = false) {
    handlers = {}; untip();
    const q = qById(state.p);
    $('#nav').innerHTML = `<a href="#p=home" ${state.p === 'home' ? 'aria-current="page"' : ''}>Overview</a>${Q.map((x) => `<a href="#p=${x.id}" ${state.p === x.id ? 'aria-current="page"' : ''}><b>${x.n}</b>${esc(x.short)}</a>`).join('')}
      <a class="gap" href="#p=place" ${state.p === 'place' ? 'aria-current="page"' : ''}>Place report</a><a href="#p=about" ${state.p === 'about' ? 'aria-current="page"' : ''}>About the data</a>`;
    if (q) pageQuestion(q); else if (state.p === 'place') pagePlace(); else if (state.p === 'about') pageAbout(); else pageHome();
    writeHash();
    if (top) window.scrollTo({ top: 0 });
    const cur = $('#nav a[aria-current]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function syncMy() {
    $('#myCount').textContent = state.my.length ? `· ${state.my.length}` : '';
    $('#myList').innerHTML = state.my.length ? state.my.map((id, k) => `<div class="my-item"><i style="background:${MINE[k]}"></i>${esc(nameOf(A(id)))}<button data-rm="${id}">Remove</button></div>`).join('') : '';
  }
  function initMy() {
    const pop = $('#myPop'), btn = $('#myBtn'), input = $('#mySearch'), ul = $('#myResults');
    const draw = () => {
      const s = input.value.trim().toLowerCase();
      const pool = s ? D.list.filter((a) => nameOf(a).toLowerCase().includes(s) || a.name.toLowerCase().includes(s)) : SUGGEST.map(A).filter(Boolean);
      const hits = pool.filter((a) => a.type !== 'uk' && !state.my.includes(a.id)).sort((x, y) => (s ? nameOf(x).toLowerCase().indexOf(s) - nameOf(y).toLowerCase().indexOf(s) : 0)).slice(0, 30);
      ul.innerHTML = state.my.length >= MAX_MINE ? `<li class="none">You have ${MAX_MINE} places. Remove one to add another.</li>`
        : hits.length ? hits.map((a) => `<li role="option" data-id="${a.id}"><span>${esc(nameOf(a))}</span><small>${a.type === 'la' ? esc(place(a.region)) : a.type}</small></li>`).join('') : '<li class="none">No match.</li>';
    };
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.onclick = () => { pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); if (!pop.hidden) { input.value = ''; draw(); input.focus(); } };
    input.oninput = draw;
    input.onkeydown = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter') { const f = $('li[data-id]', ul); if (f) f.click(); } };
    ul.onclick = (e) => { const li = e.target.closest('li[data-id]'); if (!li || state.my.length >= MAX_MINE) return; state.my.push(li.dataset.id); input.value = ''; syncMy(); draw(); render(); };
    $('#myList').onclick = (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; state.my = state.my.filter((x) => x !== b.dataset.rm); syncMy(); draw(); render(); };
    document.addEventListener('click', (e) => { if (!e.target.closest('#my')) close(); });
  }

  async function init() {
    const get = (f) => fetch(`data/${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });
    const [areas, places, models, brands, meta, topo] = await Promise.all(['areas.json', 'places.json', 'models.json', 'brands.json', 'meta.json', 'lad.topo.json'].map(get));
    D.snaps = areas.snapshots; D.L = D.snaps.length - 1; D.generated = areas.generated; D.files = areas.files;
    D.list = areas.areas.map((a) => ({ ...a, m: Object.fromEntries(areas.metrics.map((k, j) => [k, a.v[j]])) }));
    D.byId = new Map(D.list.map((a) => [a.id, a]));
    D.las = D.list.filter((a) => a.type === 'la');
    D.places = places; D.models = models; D.brands = brands; D.meta = meta;
    D.geo = topojson.feature(topo, topo.objects.lad);
    readHash(); initMy(); syncMy();
    addEventListener('hashchange', () => { const prev = state.p; readHash(); syncMy(); render(prev !== state.p); });
    let rt, lastW = innerWidth;
    addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rt); rt = setTimeout(() => render(), 200); });
    render();
  }
  init().catch((e) => { main.innerHTML = `<div class="col"><div class="caution">Could not load the data: ${esc(e.message)}</div></div>`; console.error(e); });
})();
