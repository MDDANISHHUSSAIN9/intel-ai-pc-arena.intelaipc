(() => {
  'use strict';

  const { catalog, hardware } = window.ArenaCatalog;
  const byId = new Map(catalog.map((laptop) => [laptop.id, laptop]));
  const label = (laptop) => laptop.brand + ' ' + laptop.model;
  const tokenKey = (token) => 'arena-local-session:' + token;
  const round = (number) => Math.round(number * 100) / 100;
  const validToken = (token) => typeof token === 'string' && /^[a-f0-9-]{36}$/.test(token);
  const good = (data, status = 200) => Response.json({ success: true, data }, { status });
  const bad = (error, status = 400) => Response.json({ success: false, error }, { status });
  const emptySession = () => ({
    profile: null,
    budget_min: 30000,
    budget_max: 100000,
    priorities: ['ai', 'performance', 'battery', 'budget'],
    selected_laptops: [],
    arena_winner: null,
    total_score: 0,
    mission_scores: {},
  });

  function readSession(token) {
    if (!validToken(token)) return null;
    try { return JSON.parse(sessionStorage.getItem(tokenKey(token))); } catch { return null; }
  }

  function writeSession(session) {
    sessionStorage.setItem(tokenKey(session.token), JSON.stringify(session));
    return session;
  }

  function sessionRequest(method, token, updates) {
    if (!token && method === 'POST') {
      const prior = sessionStorage.getItem('arena_session_token');
      if (validToken(prior)) sessionStorage.removeItem(tokenKey(prior));
      const session = writeSession({ ...emptySession(), token: crypto.randomUUID() });
      return good(session, 201);
    }
    const current = readSession(token);
    if (!current) return bad('No active arena session.', 404);
    if (method === 'GET') return good(current);
    if (method === 'DELETE') {
      sessionStorage.removeItem(tokenKey(token));
      sessionStorage.removeItem('arena_selected_laptops');
      return good(null);
    }
    if (method !== 'PUT') return bad('Unsupported session operation.', 405);
    const keys = ['profile', 'budget_min', 'budget_max', 'priorities', 'selected_laptops', 'total_score'];
    for (const key of keys) {
      if (Object.hasOwn(updates, key)) current[key] = updates[key];
    }
    if (byId.has(updates.arena_winner)) current.arena_winner = updates.arena_winner;
    if (Object.hasOwn(updates, 'budget_max')) current.mission_scores.profile = 1;
    if (updates.total_score >= 100) current.mission_scores.arena = 100;
    return good(writeSession(current));
  }

  function laptopsRequest(id, params) {
    if (id) return byId.has(id) ? good(byId.get(id)) : bad('Laptop not found.', 404);
    const filters = {
      brand: params.get('brand'),
      hasNpu: params.get('has_npu'),
      min: Number(params.get('min_price') || 0),
      max: Number(params.get('max_price') || Infinity),
    };
    const available = catalog.filter((item) =>
      (!filters.brand || item.brand === filters.brand) &&
      (!filters.hasNpu || String(item.has_npu) === filters.hasNpu) &&
      item.price >= filters.min && item.price <= filters.max);
    const perPage = Math.max(1, Number(params.get('per_page')) || 50);
    const page = Math.max(1, Number(params.get('page')) || 1);
    return good({ items: available.slice((page - 1) * perPage, page * perPage), total: available.length, page, per_page: perPage, total_pages: Math.ceil(available.length / perPage) });
  }

  function compare(a, b) {
    const fields = ['processor', 'ram_gb', 'storage', 'display', 'graphics', 'battery_wh', 'has_npu', 'npu_tops', 'price'];
    const specs = Object.fromEntries(fields.map((field) => [field, { laptop_a: a[field], laptop_b: b[field] }]));
    const statsA = hardware[a.id];
    const statsB = hardware[b.id];
    const marks = [...new Set([...Object.keys(statsA.benchmarks), ...Object.keys(statsB.benchmarks)])].sort();
    const benchmarks = marks.map((benchmark_type) => {
      const left = statsA.benchmarks[benchmark_type] ?? null;
      const right = statsB.benchmarks[benchmark_type] ?? null;
      const winner = left === right ? 'tie' : label((left ?? -Infinity) > (right ?? -Infinity) ? a : b);
      return { benchmark_type, laptop_a_avg: left, laptop_b_avg: right, winner };
    });
    return good({ laptop_a: a, laptop_b: b, specs, benchmarks, battle: duel(statsA.fighter, statsB.fighter) });
  }

  function duel(a, b) {
    const fighters = [a, b];
    const events = [];
    const hp = [a.max_hp, b.max_hp];
    const hyper = [0, 0];
    const slots = ['a', 'b'];
    let elapsed = 1050;
    let turn = 0;
    while (hp.every((remaining) => remaining > 0) && events.length < 58) {
      const faster = a.speed / (a.speed + b.speed);
      const i = Math.random() < faster ? 0 : 1;
      const j = 1 - i;
      const [attacker, defender] = [fighters[i], fighters[j]];
      const special = hyper[i] >= 100;
      const move = special ? attacker.abilities.find((item) => item.slot === 'ultimate') : attacker.abilities[0];
      const dodged = !special && Math.random() < .1;
      const blocked = !special && !dodged && Math.random() < .14;
      const crit = !dodged && !blocked && Math.random() < .12;
      const strength = attacker.atk - defender.defense * .2 + (special ? attacker.special_power * .54 : 0);
      const damage = dodged ? 0 : Math.min(hp[j], Math.max(0, Math.round(strength * (.74 + Math.random() * .28) * (blocked ? .30 : crit ? 1.45 : 1))));
      hp[j] -= damage;
      hyper[i] = special ? 0 : Math.min(100, hyper[i] + Math.round(12 + attacker.energy_rate * 10));
      hyper[j] = Math.min(100, hyper[j] + (damage ? 13 : 0));
      const ko = hp[j] === 0;
      const action = special ? (ko ? 'ultimate_ko' : 'special_npu') : dodged ? 'dodge' : ['jab', 'kick', 'combo'][turn % 3];
      const act = move?.name || 'Compute Strike';
      const commentary = dodged ? 'EVADE! ' + label(defender) + ' avoids ' + act + '!'
        : label(attacker) + (special ? ' unleashes ' : ' strikes with ') + act + ' for ' + damage + ' DMG!';
      events.push({ step: ++turn, time_ms: elapsed, attacker: slots[i], defender: slots[j], action, ability_slot: move?.slot || 'strike', ability_name: act, damage, hp_a: hp[0], hp_b: hp[1], hyper_a: hyper[0], hyper_b: hyper[1], blocked, dodged, crit, ko, knockdown: !ko && (special || crit), commentary });
      elapsed += 690 + Math.round(Math.random() * 400);
    }
    const best = hp[0] === hp[1] ? Number(b.power_rating > a.power_rating) : Number(hp[1] > hp[0]);
    const winner = fighters[best];
    const loser = fighters[1 - best];
    const reasons = [];
    if (winner.atk > loser.atk) reasons.push('Higher compute & graphics firepower (' + winner.atk + ' ATK vs ' + loser.atk + ' ATK)');
    if (winner.battery_wh > loser.battery_wh) reasons.push('Larger stamina pool (' + winner.battery_wh.toFixed(1) + 'Wh vs ' + loser.battery_wh.toFixed(1) + 'Wh)');
    if (winner.npu_tops > loser.npu_tops) reasons.push('Dedicated AI acceleration (' + winner.npu_tops + ' TOPS NPU)');
    if (!reasons.length) reasons.push('Used its hardware strengths to finish with more HP.');
    return { fighter_a: a, fighter_b: b, events, duration_ms: elapsed + 400, winner_slot: slots[best], winner_id: winner.id, winner_name: label(winner), winner_hp_remaining: hp[best], win_reasons: reasons };
  }

  function battery(a, b, workload) {
    const samples = [hardware[a.id].battery, hardware[b.id].battery];
    const options = ['video_playback', 'web_browsing', 'ai_tasks', 'productivity'];
    const selected = options.includes(workload) ? workload : options[0];
    const [left, right] = samples;
    return good({
      laptop_a: left,
      laptop_b: right,
      winner: left.avg_remaining_pct === right.avg_remaining_pct ? null : (left.avg_remaining_pct > right.avg_remaining_pct ? left.id : right.id),
      comparison_basis: 'remaining_battery_pct',
      comparable_workloads: ['1080p video + ai notes'],
      workload_note: "No benchmark matched workload '" + selected + "' — showing all standard battery test results instead.",
    });
  }

  const priorities = ['ai', 'performance', 'battery', 'budget'];
  const personaWeights = {
    student: [1.05, .82, 1.22, 1.30],
    gamer: [.8, 1.6, .76, .95],
    creator: [1.38, 1.23, .85, .85],
    professional: [1.1, 1.1, 1.18, .92],
  };

  function recommend(token) {
    const session = readSession(token);
    if (!session) return bad('No active arena session.', 404);
    const order = Array.isArray(session.priorities) ? session.priorities : priorities;
    const persona = personaWeights[session.profile] || [1, 1, 1, 1];
    const factors = priorities.map((key, i) => persona[i] * (4 - Math.max(0, order.indexOf(key))));
    const factorTotal = factors.reduce((total, value) => total + value, 0);
    const budget = Number(session.budget_max) || 100000;
    const ranked = catalog.map((laptop) => {
      const { fighter, battery: endurance } = hardware[laptop.id];
      const base = { ai: (laptop.npu_tops || 0) / 47, performance: Math.min(1, fighter.power_rating / 128), battery: endurance.avg_remaining_pct / 100, budget: Math.min(1, budget / laptop.price) };
      const weighted = priorities.reduce((total, key, index) => total + factors[index] * base[key], 0) / factorTotal;
      const arenaBonus = laptop.id === session.arena_winner ? .03 : 0;
      const suitability = round(Math.min(100, (weighted + arenaBonus) * 100 * (laptop.price <= budget ? 1 : .75)));
      const priceFit = laptop.price <= budget ? 'Fits your budget' : 'Above your target budget';
      const strengths = [...priorities].sort((a, b) => base[b] - base[a]).slice(0, 2).map((key) => ({ ai: 'on-device AI', performance: 'hardware performance', battery: 'battery endurance', budget: 'value' })[key]);
      return { laptop, suitability_score: suitability, normalised: base, explanation: priceFit + ' with strong marks for ' + strengths.join(' and ') + '.' };
    }).sort((a, b) => b.suitability_score - a.suitability_score);
    const best = ranked[0];
    const canvas = document.createElement('canvas');
    window.drawArenaQr(canvas, best.laptop.product_url);
    best.qr_code = canvas.toDataURL('image/png');
    return good({ best_match: best, recommendations: ranked.slice(0, 5) });
  }

  window.ArenaLocalApi = async (endpoint, { method = 'GET', body } = {}) => {
    const request = new URL(endpoint, location.href);
    const [, api, resource, id] = request.pathname.split('/');
    if (api !== 'api' || request.origin !== location.origin) return bad('Unknown local request.', 404);
    const payload = body ? JSON.parse(body) : {};
    if (resource === 'session') return sessionRequest(method, id, payload);
    if (resource === 'laptops' && method === 'GET') return laptopsRequest(id, request.searchParams);
    if (resource === 'recommend' && method === 'POST') return recommend(payload.token);
    const a = byId.get(payload.laptop_id_a);
    const b = byId.get(payload.laptop_id_b);
    if (!a || !b || a.id === b.id) return bad('Select two different laptops from the catalog.');
    if (resource === 'compare' && method === 'POST') return compare(a, b);
    if (resource === 'battery' && id === 'compare' && method === 'POST') return battery(a, b, payload.workload);
    return bad('Unknown local request.', 404);
  };
})();
