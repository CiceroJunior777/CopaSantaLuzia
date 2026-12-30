/* ============================================================
   SORTEIOS E CHAVEAMENTO
   Grupos de 4 · jogos da fase de grupos (todos contra todos) ·
   mata-mata (primeira fase e fases seguintes).
   Funções puras: devolvem dados; quem grava é o painel do admin.
   ============================================================ */
(function () {
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const groupName = (i) => String.fromCharCode(65 + i);
  const pad = (n) => String(n).padStart(2, "0");
  const fmtLocal = (d) => d.toISOString();
  const pow2ceil = (n) => { let p = 1; while (p < n) p *= 2; return p; };

  /* ---- Grupos ---- */
  function drawGroups(teamIds, size = 4) {
    const map = {};
    shuffle(teamIds).forEach((id, i) => (map[id] = groupName(Math.floor(i / size))));
    return map;
  }

  function validateGroups(teams, size = 4) {
    const groups = {}; let missing = 0;
    teams.forEach(t => { if (!t.grp) missing++; else (groups[t.grp] = groups[t.grp] || []).push(t.id); });
    const names = Object.keys(groups).sort();
    const bad = names.filter(n => groups[n].length !== size);
    let msg = "";
    if (teams.length < size) msg = `Cadastre ao menos ${size} clubes.`;
    else if (missing) msg = `${missing} clube(s) sem grupo. Use "Sortear grupos" na aba Campeonato.`;
    else if (bad.length) msg = `Cada grupo precisa ter exatamente ${size} clubes (ajuste: ${bad.join(", ")}).`;
    return { ok: !msg, msg, groups, names };
  }

  /* ---- Todos contra todos (método do círculo) ---- */
  function roundRobin(ids) {
    const t = [...ids]; if (t.length % 2) t.push(null);
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) {
        const a = t[i], b = t[n - 1 - i];
        if (a && b) pairs.push(Math.random() < 0.5 ? [a, b] : [b, a]);
      }
      rounds.push(pairs);
      t.splice(1, 0, t.pop());
    }
    return rounds;
  }

  const baseMatch = (o) => ({
    stage: "grupos", grp: "", phase: "Fase de grupos", phase_no: 0, round: 1, date: null,
    home_id: null, away_id: null, home_score: null, away_score: null, home_pen: null, away_pen: null,
    status: "nao_iniciado", notes: "", ...o
  });

  /* Agenda os grupos aos domingos: 4 jogos por domingo e descanso
     de pelo menos um domingo entre partidas de cada equipe.
     Com 5 grupos, a fase de ida fecha com 2 jogos no último domingo. */
  function groupMatches(teams, { legs = "ida", start = null } = {}) {
    const groups = {};
    teams.forEach(t => { if (t.grp) (groups[t.grp] = groups[t.grp] || []).push(t.id); });
    const names = Object.keys(groups).sort();
    const per = {};
    names.forEach(g => {
      let rounds = roundRobin(shuffle(groups[g]));
      if (legs === "ida-volta") rounds = rounds.concat(rounds.map(r => r.map(([a, b]) => [b, a])));
      per[g] = rounds;
    });

    const firstDay = start ? new Date(start.length === 10 ? start + "T00:00:00" : start) : null;
    if (firstDay && Number.isNaN(firstDay.getTime())) throw new Error("Data inicial inválida.");
    if (firstDay && firstDay.getDay() !== 0) throw new Error("A data inicial precisa ser um domingo.");

    const out = [];
    const times = ["08:00", "10:00", "14:00", "16:00"];
    if (names.length === 5 && ["A", "B", "C", "D", "E"].every(g => names.includes(g))) {
      const idaPattern = [["A", "B"], ["C", "D"], ["E", "A"], ["B", "C"], ["D", "E"], ["A", "B"], ["C", "D"], ["E"]];
      const returnPattern = [
        ["A", "B"], ["C", "D"], ["E", "A"], ["B", "C"], ["D", "E"],
        ["A", "B"], ["C", "D"], ["E", "A"], ["B", "C"], ["D", "E"],
        ["A", "B"], ["C", "D"], ["E", "A"], ["B", "C"], ["D", "E"]
      ];
      const pattern = legs === "ida-volta" ? returnPattern : idaPattern;
      const nextRound = new Map(names.map(g => [g, 0]));
      pattern.forEach((dayGroups, dayIndex) => {
        const dayGames = [];
        dayGroups.forEach(g => {
          const roundIndex = nextRound.get(g);
          const games = per[g][roundIndex];
          if (!games) throw new Error("Não foi possível montar o calendário dos grupos.");
          games.forEach(([h, a]) => dayGames.push({ grp: g, round: roundIndex + 1, h, a }));
          nextRound.set(g, roundIndex + 1);
        });
        dayGames.forEach((game, slot) => {
          let date = null;
          if (firstDay) {
            const d = new Date(firstDay);
            d.setDate(d.getDate() + dayIndex * 7);
            const [hh, mm] = times[slot].split(":").map(Number);
            d.setHours(hh, mm, 0, 0);
            date = fmtLocal(d);
          }
          out.push(baseMatch({ grp: game.grp, round: game.round, date, home_id: game.h, away_id: game.a }));
        });
      });
      return out;
    }

    /* Para formatos diferentes de 5 grupos, mantém a geração anterior,
       mas em datas semanais a partir do domingo informado. */
    const pending = [];
    const roundTotals = new Map();
    names.forEach(g => per[g].forEach((games, i) => {
      roundTotals.set(g + "|" + (i + 1), games.length);
      games.forEach(([h, a]) => pending.push({ grp: g, h, a, round: i + 1 }));
    }));
    const nextRound = new Map(names.map(g => [g, 1]));
    const roundScheduled = new Map();
    const nextRoundDay = new Map(names.map(g => [g, 0]));
    const lastPlayed = new Map();
    let dayOffset = 0;
    while (pending.length) {
      const playedToday = new Set();
      let slot = 0;
      while (slot < times.length) {
        const idx = pending.findIndex(game =>
          game.round === nextRound.get(game.grp) &&
          dayOffset >= nextRoundDay.get(game.grp) &&
          !playedToday.has(game.h) && !playedToday.has(game.a) &&
          lastPlayed.get(game.h) !== dayOffset - 1 &&
          lastPlayed.get(game.a) !== dayOffset - 1
        );
        if (idx < 0) break;
        const [game] = pending.splice(idx, 1);
        let date = null;
        if (firstDay) {
          const d = new Date(firstDay);
          d.setDate(d.getDate() + dayOffset * 7);
          const [hh, mm] = times[slot].split(":").map(Number);
          d.setHours(hh, mm, 0, 0);
          date = fmtLocal(d);
        }
        out.push(baseMatch({ grp: game.grp, round: game.round, date, home_id: game.h, away_id: game.a }));
        playedToday.add(game.h); playedToday.add(game.a);
        lastPlayed.set(game.h, dayOffset); lastPlayed.set(game.a, dayOffset);
        const key = game.grp + "|" + game.round;
        const count = (roundScheduled.get(key) || 0) + 1;
        roundScheduled.set(key, count);
        if (count === roundTotals.get(key)) {
          nextRound.set(game.grp, game.round + 1);
          nextRoundDay.set(game.grp, dayOffset + 2);
        }
        slot++;
      }
      if (pending.length) dayOffset++;
    }
    return out;
  }

  /* ---- Mata-mata ---- */
  function phaseLabel(slots) {
    return { 2: "Final", 4: "Semifinal", 8: "Quartas de final", 16: "Oitavas de final", 32: "16-avos de final" }[slots] || `Fase de ${slots}`;
  }

  /* Primeira fase. q = [{id, grp, rank, p, sg, gp}]. fromGroups: usa o desempenho na fase de grupos;
     senão, sorteio puro. Se o nº de clubes não for potência de 2, os melhores recebem "bye". */
  function koFirstRound(q, fromGroups, rule = "cross_groups") {
    const n = q.length, size = pow2ceil(n), byeCount = size - n;
    const groups = [...new Set(q.map(x => x.grp))].sort();
    const performance = (a, b) => {
      const metric = {
        wins: x => Number(x.v) || 0,
        goal_diff: x => Number(x.sg) || 0,
        goals_for: x => Number(x.gp) || 0,
        fair_play: x => -((Number(x.reds) || 0) * 100 + (Number(x.yellows) || 0))
      };
      const keys = ["p", ...((Array.isArray(a.criteria) ? a.criteria : []).filter(k => metric[k]))];
      for (const key of keys) {
        const av = key === "p" ? Number(a.p) || 0 : metric[key](a);
        const bv = key === "p" ? Number(b.p) || 0 : metric[key](b);
        if (bv !== av) return bv - av;
      }
      return String(a.name || a.id).localeCompare(String(b.name || b.id), "pt-BR");
    };
    const specialFiveGroups = fromGroups && groups.length === 5 && n === 10 &&
      groups.every(g => q.filter(x => x.grp === g).length === 2) && q.every(x => x.rank <= 2);
    const seeds = fromGroups
      ? [...q].sort(specialFiveGroups ? performance : (a, b) => a.rank - b.rank || performance(a, b))
      : shuffle(q);
    const byes = seeds.slice(0, byeCount).map(x => x.id);
    const playing = seeds.slice(byeCount);
    const cross = rule !== "ranking" && fromGroups && byeCount === 0 && groups.length >= 2 && groups.length % 2 === 0 &&
      q.length === groups.length * 2 && q.every(x => x.rank <= 2);
    const pairs = [];
    if (specialFiveGroups) {
      pairs.push([playing[0].id, playing[3].id], [playing[1].id, playing[2].id]);
    } else if (cross) {
      const get = (g, r) => q.find(x => x.grp === g && x.rank === r).id;
      for (let i = 0; i < groups.length; i += 2) {
        const A = groups[i], B = groups[i + 1];
        pairs.push([get(A, 1), get(B, 2)], [get(B, 1), get(A, 2)]);
      }
    } else {
      for (let i = 0; i < playing.length / 2; i++) pairs.push([playing[i].id, playing[playing.length - 1 - i].id]);
      if (fromGroups) {
        const gOf = (id) => (q.find(x => x.id === id) || {}).grp;
        pairs.forEach((p, i) => {
          if (gOf(p[0]) !== gOf(p[1])) return;
          for (let j = 0; j < pairs.length; j++) {
            if (j === i) continue;
            if (gOf(p[0]) !== gOf(pairs[j][1]) && gOf(pairs[j][0]) !== gOf(p[1])) { [p[1], pairs[j][1]] = [pairs[j][1], p[1]]; break; }
          }
        });
      }
    }
    return { pairs, byes, size, seeds };
  }

  /* Fases seguintes: vencedores (e clubes que folgaram). */
  function koNextRound(teamIds, hasByes, groupById = {}, avoidSameGroup = true) {
    const ids = [...teamIds], pairs = [];
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error("A lista de classificados contém clube repetido ou inválido. Confira os resultados antes de gerar a próxima fase.");
    if (hasByes) {
      while (ids.length >= 2) {
        const a = ids.shift();
        let index = ids.findIndex(id => !avoidSameGroup || !groupById[a] || !groupById[id] || groupById[a] !== groupById[id]);
        if (index < 0) index = 0;
        pairs.push([a, ids.splice(index, 1)[0]]);
      }
      return pairs;
    }
    // Busca um emparelhamento sem clubes do mesmo grupo sempre que isso for possível.
    function solve(rest) {
      if (!rest.length) return [];
      const a = rest[0];
      const candidates = rest.slice(1).sort((x, y) => {
        const ax = groupById[a] && groupById[a] === groupById[x] ? 1 : 0;
        const ay = groupById[a] && groupById[a] === groupById[y] ? 1 : 0;
        return ax - ay;
      });
      for (const b of candidates) {
        const same = groupById[a] && groupById[a] === groupById[b];
        if (avoidSameGroup && same && rest.length > 2) continue;
        const result = solve(rest.filter(id => id !== a && id !== b));
        if (result) return [[a, b], ...result];
      }
      return null;
    }
    return solve(ids) || ids.reduce((out, id, i) => { if (i % 2 === 0 && ids[i + 1]) out.push([id, ids[i + 1]]); return out; }, []);
  }

  const koMatches = (pairs, { phase, phase_no, round }) =>
    pairs.map(([h, a], bracket_order) => baseMatch({ stage: "mata-mata", grp: "", phase, phase_no, round, bracket_order, home_id: h, away_id: a }));

  window.Tournament = { shuffle, drawGroups, validateGroups, roundRobin, groupMatches, phaseLabel, koFirstRound, koNextRound, koMatches, baseMatch, fmtLocal, groupName };
})();
