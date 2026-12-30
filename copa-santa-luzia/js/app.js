/* ============================================================
   PÁGINA PÚBLICA (somente leitura)
   Abre diretamente como visitante, sem tela ou etapa de login.
   O painel administrativo permanece separado em admin.html.
   ============================================================ */
(function () {
  const { esc, fmtDate, badge, empty, statusPill } = UI;
  const rules = CONFIG.rules;
  const $ = (id) => document.getElementById(id);
  const D = () => Store.data;
  const T = () => Store.tournament();
  const team = (id) => Store.get("teams", id);
  const player = (id) => Store.get("players", id);
  let current = "classificacao", jf = "todos", jr = "todas", jstage = "grupos";

  function tabList() {
    const t = T();
    const hasGroups = t.format === "grupos" || D().matches.some(m => !Stats.isKO(m));
    const list = [];
    if (hasGroups) list.push(["classificacao", "Rank dos grupos"], ["ranking", "Ranking geral"]);
    list.push(["jogos", "Jogos"], ["matamata", "Mata-mata"], ["artilharia", "Artilharia"], ["cartoes", "Cartões"],
      ["suspensos", "Suspensos"], ["clubes", "Clubes"], ["patrocinadores", "Patrocinadores"], ["avisos", "Avisos"]);
    return list;
  }

  function matchCard(m) {
    const h = team(m.home_id), a = team(m.away_id), st = Stats.started(m);
    const evs = D().events.filter(e => e.match_id === m.id).sort((x, y) => (x.minute || 0) - (y.minute || 0));
    const where = Stats.isKO(m) ? esc(m.phase || "Mata-mata") : (m.grp ? "Grupo " + esc(m.grp) + " · " : "") + "Rodada " + esc(m.round ?? "-");
    const pen = m.home_pen != null && m.away_pen != null ? `<div class="muted small" style="text-align:center">Pênaltis: ${esc(m.home_pen)} x ${esc(m.away_pen)}</div>` : "";
    return `<div class="card match ${m.status === "em_andamento" ? "live" : ""}">
      <div class="match-head"><span>${where} · ${fmtDate(m.date)}</span>${statusPill(m.status)}</div>
      <div class="match-body">
        <div class="mteam">${badge(h)}<span>${esc(h?.name || "?")}</span></div>
        <div class="score ${st ? "" : "pending"}">${st ? `${esc(m.home_score ?? 0)} x ${esc(m.away_score ?? 0)}` : "vs"}</div>
        <div class="mteam away"><span>${esc(a?.name || "?")}</span>${badge(a)}</div>
      </div>${pen}
      ${st && evs.length ? `<div class="events">${evs.map(e => `<div class="ev"><span class="min">${e.minute != null ? esc(e.minute) + "'" : ""}</span>
        ${Shared.icon[e.type] || ""}<span>${esc(player(e.player_id)?.name || "?")}</span><span class="muted">(${esc(team(e.team_id)?.short || team(e.team_id)?.name || "")})</span></div>`).join("")}</div>` : ""}
      ${m.notes ? `<div class="match-notes">📝 ${esc(m.notes)}</div>` : ""}
    </div>`;
  }

  function kMatch(m) {
    const h = team(m.home_id), a = team(m.away_id), st = Stats.started(m), w = Stats.winnerOf(m);
    const line = (tm, sc, pen, id) => `<div class="kline ${w && w === id ? "win" : ""}">${badge(tm)}<span class="nm">${esc(tm?.name || "A definir")}</span>
      <span class="sc">${st ? esc(sc ?? 0) : ""}${pen != null ? ` <small class="muted">(${esc(pen)})</small>` : ""}</span></div>`;
    return `<div class="kmatch ${m.status === "em_andamento" ? "live" : ""}">
      ${line(h, m.home_score, m.home_pen, m.home_id)}${line(a, m.away_score, m.away_pen, m.away_id)}
      <div class="kmeta"><span>${fmtDate(m.date)}</span>${statusPill(m.status)}</div></div>`;
  }

  const views = {
    classificacao() {
      const t = T();
      if (!D().teams.length) return empty("Nenhum clube cadastrado ainda.");
      const groupNames = [...new Set(D().teams.map(x => x.grp).filter(Boolean))];
      const isTwentyFormat = D().teams.length === 20 && groupNames.length === 5 && groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
      const isFourFormat = D().teams.length === 16 && groupNames.length === 4 && groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
      const adv = t.format === "grupos" ? (isTwentyFormat ? 3 : isFourFormat ? 2 : t.advance) : 0;
      const groups = Stats.standingsByGroup(D(), rules, t.tiebreakers);
      const tables = groups.map(g => `<h2 style="margin:16px 0 8px">${g.group ? "Grupo " + esc(g.group) : "Classificação geral"}</h2>
        <div class="table-wrap standings-wrap"><table class="standings-table">
        <thead><tr><th class="pos-col">#</th><th class="l team-col">Clube</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th></tr></thead>
        <tbody>${g.rows.map((r, i) => `<tr class="${i < adv ? "top" : ""}">
          <td>${i + 1}</td><td class="l team-col"><div class="team-cell standings-team">${badge(r.team)}<button class="linkbtn standings-team-name" data-team="${r.team.id}">${esc(r.team.name)}</button></div></td>
          <td class="pts">${r.p}</td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td>
          <td>${r.gp}</td><td>${r.gc}</td><td>${r.sg > 0 ? "+" : ""}${r.sg}</td></tr>`).join("")}</tbody></table></div>`).join("");
      const crit = t.tiebreakers.map((k, i) => `${i + 1}º ${esc(Stats.TB_INFO[k].label)}`).join(" · ");
      return (adv ? `<p class="muted small" style="margin-top:0">🟢 Os ${adv} melhor(es) de cada grupo avançam para o mata-mata.</p>` : "") + tables +
        `<div class="card" style="margin-top:16px"><h3>Critérios de desempate</h3><p class="muted small" style="margin:0">Em caso de empate em pontos: ${crit}.</p></div>
        <p class="muted small">P = pontos · J = jogos · V/E/D = vitórias/empates/derrotas · GP/GC = gols pró/contra · SG = saldo de gols</p>`;
    },
    ranking() {
      const t = T();
      if (t.format !== "grupos" || !t.advance) return empty("O ranking geral fica disponível quando o campeonato estiver no formato de grupos e houver vagas de classificação definidas.");
      const groupNames = [...new Set(D().teams.map(x => x.grp).filter(Boolean))];
      const isTwentyFormat = D().teams.length === 20 && groupNames.length === 5 && groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
      const isFourFormat = D().teams.length === 16 && groupNames.length === 4 && groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
      const advanceCount = isTwentyFormat ? 3 : isFourFormat ? 2 : t.advance;
      const qualified = Stats.qualifiers(D(), rules, t.tiebreakers, advanceCount);
      if (!qualified.length) return empty("Ainda não há clubes classificados para compor o ranking.");
      const metric = {
        wins: r => r.v,
        goal_diff: r => r.sg,
        goals_for: r => r.gp,
        fair_play: r => -(r.reds * 100 + r.yellows)
      };
      const criteria = (Array.isArray(t.tiebreakers) ? t.tiebreakers : []).filter(k => metric[k]);
      qualified.sort((a, b) => {
        if (b.p !== a.p) return b.p - a.p;
        for (const key of criteria) {
          const diff = metric[key](b) - metric[key](a);
          if (diff) return diff;
        }
        return a.team.name.localeCompare(b.team.name);
      });
      const fourths = isTwentyFormat ? Stats.standingsByGroup(D(), rules, t.tiebreakers).map(g => {
        const row = g.rows.find(r => r.pos === 4);
        return row ? { ...row, group: g.group } : null;
      }).filter(Boolean).sort((a, b) => {
        if (b.p !== a.p) return b.p - a.p;
        for (const key of criteria) { const diff = metric[key](b) - metric[key](a); if (diff) return diff; }
        return a.team.name.localeCompare(b.team.name, "pt-BR");
      }).slice(0, 5) : [];
      const rows = qualified.map((r, i) => `<tr class="${isTwentyFormat || isFourFormat ? "top" : ""}">
        <td>${i + 1}</td>
        <td class="l team-col"><div class="team-cell standings-team">${badge(r.team)}<button class="linkbtn standings-team-name" data-team="${r.team.id}">${esc(r.team.name)}</button></div></td>
        <td>${esc(r.group || "—")}</td><td>${r.pos}º</td><td class="pts">${r.p}</td><td>${r.j}</td>
        <td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp}</td><td>${r.gc}</td><td>${r.sg > 0 ? "+" : ""}${r.sg}</td>
      </tr>`).join("");
      const crit = ["Pontos", ...criteria.map(k => Stats.TB_INFO[k]?.label).filter(Boolean)].join(" · ");
      const fourthRows = fourths.map((r, i) => `<tr class="${i < 2 ? "repechage-top" : ""}"><td>${i + 1}</td><td class="l team-col"><div class="team-cell standings-team">${badge(r.team)}<button class="linkbtn standings-team-name" data-team="${r.team.id}">${esc(r.team.name)}</button></div></td><td>${esc(r.group || "—")}</td><td>4º</td><td class="pts">${r.p}</td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp}</td><td>${r.gc}</td><td>${r.sg > 0 ? "+" : ""}${r.sg}</td></tr>`).join("");
      const intro = isTwentyFormat
        ? "Ranking dos 15 classificados: os 1º, 2º e 3º colocados de cada grupo avançam diretamente. Abaixo, os dois melhores 4º colocados disputam a repescagem pela 16ª vaga nas oitavas."
        : isFourFormat
          ? "Ranking dos 8 classificados: os dois melhores de cada grupo avançam às quartas de final."
          : `Ranking atualizado automaticamente com os ${qualified.length} clube(s) que ocupam posições de classificação nos grupos.`;
      return `<p class="muted small" style="margin-top:0">${intro}</p>
        <div class="table-wrap standings-wrap"><table class="standings-table">
          <thead><tr><th>#</th><th class="l team-col">Clube</th><th>Grupo</th><th>Pos. grupo</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th></tr></thead>
          <tbody>${rows}</tbody></table></div>
        ${isTwentyFormat ? `<div class="card" style="margin-top:16px"><h3>Repescagem — melhores 4º colocados</h3><p class="muted small">Os cinco clubes que terminarem em 4º lugar (um de cada grupo) são classificados pelos critérios de desempate. Os dois primeiros, destacados em laranja, avançam para a repescagem e disputam entre si a última vaga nas oitavas de final. Os outros três ficam fora desta disputa.</p><div class="table-wrap standings-wrap"><table class="standings-table"><thead><tr><th>#</th><th class="l team-col">Clube</th><th>Grupo</th><th>Pos. grupo</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th></tr></thead><tbody>${fourthRows || ""}</tbody></table></div></div>` : ""}
        <div class="card" style="margin-top:16px"><h3>Critérios do ranking geral</h3><p class="muted small" style="margin:0">${esc(crit)}. O confronto direto não é aplicado entre clubes de grupos diferentes.</p></div>`;
    },
    jogos() {
      const F = { todos: () => true, ao_vivo: m => m.status === "em_andamento", proximos: m => m.status === "nao_iniciado", encerrados: m => m.status === "concluido" };
      const hasGroups = D().matches.some(m => !Stats.isKO(m));
      const hasKnockout = D().matches.some(m => Stats.isKO(m));
      if ((jstage === "grupos" && !hasGroups && hasKnockout) || (jstage === "mata-mata" && !hasKnockout && hasGroups)) {
        jstage = hasGroups ? "grupos" : "mata-mata";
      }
      const stageMatches = D().matches.filter(m => (jstage === "mata-mata") === Stats.isKO(m));
      const allMatches = stageMatches.filter(F[jf]);
      const groupMatches = allMatches.filter(m => !Stats.isKO(m));
      const rounds = [...new Set(D().matches.filter(m => !Stats.isKO(m)).map(m => Number(m.round) || 0))].filter(Boolean).sort((a,b) => a-b);
      if (!rounds.some(r => String(r) === String(jr))) jr = "todas";
      const stageSelector = `<div class="toolbar" style="margin:10px 0 14px;gap:10px;align-items:center">
        <select id="stage-filter" aria-label="Tipo de fase">
          ${hasGroups ? `<option value="grupos" ${jstage === "grupos" ? "selected" : ""}>Fase de grupos</option>` : ""}
          ${hasKnockout ? `<option value="mata-mata" ${jstage === "mata-mata" ? "selected" : ""}>Mata-mata</option>` : ""}
        </select>
        ${jstage === "grupos" ? `<select id="round-filter" class="input" aria-label="Rodada" style="max-width:220px" ${rounds.length ? "" : "disabled"}>
          ${rounds.length
            ? `<option value="todas" ${jr === "todas" ? "selected" : ""}>Todas as rodadas</option>
              ${rounds.map(r => `<option value="${r}" ${String(jr) === String(r) ? "selected" : ""}>Rodada ${r}</option>`).join("")}`
            : '<option value="todas">Nenhuma rodada cadastrada</option>'}
        </select>` : ""}
      </div>`;
      const chips = `<div class="chips">${[["todos", "Todos"], ["ao_vivo", "🔴 Ao vivo"], ["proximos", "Não iniciados"], ["encerrados", "Concluídos"]]
        .map(([k, l]) => `<button class="chip ${jf === k ? "active" : ""}" data-jf="${k}">${l}</button>`).join("")}</div>`;
      const ms = allMatches;
      if (!ms.length) return chips + stageSelector + empty(D().matches.length ? "Nenhum jogo nesta categoria." : "Nenhum jogo cadastrado ainda.");
      const cmp = (a, b) => (a.round || 0) - (b.round || 0) || String(a.date).localeCompare(String(b.date));
      const live = ms.filter(m => m.status === "em_andamento");
      const rest = jf === "todos" ? ms.filter(m => m.status !== "em_andamento") : ms;
      const filteredGroups = rest.filter(m => !Stats.isKO(m) && (jr === "todas" || String(m.round || 0) === String(jr))).sort(cmp);
      const km = rest.filter(Stats.isKO);
      let html = chips + stageSelector;
      if (jf === "todos" && live.length) {
        const liveVisible = live.filter(m => Stats.isKO(m) || jr === "todas" || String(m.round || 0) === String(jr));
        if (liveVisible.length) html += `<h2>🔴 Ao vivo agora</h2>` + liveVisible.map(matchCard).join("");
      }
      if (filteredGroups.length) {
        const byRound = [...new Set(filteredGroups.map(m => m.round || 0))];
        byRound.forEach(r => {
          const games = filteredGroups.filter(m => (m.round || 0) === r);
          html += `<h2 style="margin-top:14px">${r ? "Rodada " + r : "Jogos"}</h2>` + games.map(matchCard).join("");
        });
      } else if (groupMatches.length && !km.length) {
        html += empty(jr === "todas" ? "Nenhum jogo da fase de grupos nesta categoria." : `Nenhum jogo da Rodada ${jr} nesta categoria.`);
      }
      if (km.length) {
        const phases = [...new Set(km.map(m => Number(m.phase_no || 1)))].sort((a, b) => a - b);
        phases.forEach(n => {
          const list = km.filter(m => Number(m.phase_no || 1) === n)
            .sort((a, b) => Number(a.bracket_order ?? 999999) - Number(b.bracket_order ?? 999999) ||
              String(a.date || "").localeCompare(String(b.date || "")));
          const phaseTitle = list.find(m => m.phase)?.phase || "Mata-mata";
          const nextDefined = list.find(m => m.status === "nao_iniciado" && m.home_id && m.away_id);
          html += `<section class="games-phase-block">
            <div class="games-phase-heading"><h2>${esc(phaseTitle)}</h2>${nextDefined ? '<span class="tag games-next-tag">Próximo confronto definido</span>' : ""}</div>
            ${list.map(matchCard).join("")}
          </section>`;
        });
      }
      return html;
    },
    matamata() {
      const t = T(), phases = Stats.koPhases(D()), champ = Stats.champion(D(), t.ko_byes);
      let html = "";
      if (champ) html += `<div class="card champion"><div class="trophy">🏆</div><h2 style="margin:4px 0">Campeão</h2>
        <div class="team-cell" style="justify-content:center">${badge(champ)}<strong style="font-size:1.3rem">${esc(champ.name)}</strong></div></div>`;
      if (!phases.length) {
        html += empty("O mata-mata será definido após a conclusão da fase de grupos.");
        if (t.format === "grupos" && D().matches.some(m => !Stats.isKO(m))) {
          const names = [...new Set(D().teams.map(x => x.grp).filter(Boolean))];
          const isTwenty = D().teams.length === 20 && names.length === 5 && names.every(g => D().teams.filter(x => x.grp === g).length === 4);
          const isFour = D().teams.length === 16 && names.length === 4 && names.every(g => D().teams.filter(x => x.grp === g).length === 4);
          const advanceCount = isTwenty ? 3 : isFour ? 2 : t.advance;
          const q = Stats.qualifiers(D(), rules, t.tiebreakers, advanceCount);
          const groupCount = names.length;
          const total = groupCount * advanceCount;
          const bracket = total > 1 ? 2 ** Math.ceil(Math.log2(total)) : 0;
          const byes = bracket ? bracket - total : 0;
          const prelimGames = byes ? (total - byes) / 2 : 0;
          html += `<div class="card" style="margin-top:14px"><h3>Estrutura prevista do mata-mata</h3>
            <p class="muted small">${isTwenty ? "15 classificados diretos · 2 melhores quartos colocados disputam a repescagem pela 16ª vaga · oitavas de final." : isFour ? "8 classificados (2 por grupo) · quartas de final padrão." : `${total} classificados · ${byes} vaga(s) com folga · ${prelimGames} confronto(s) preliminar(es). A chave será confirmada com a classificação final.`}</p>
            ${D().matches.some(m => Stats.finished(m)) ? `<h3>Classificados no momento</h3><p class="muted small">Os ${advanceCount} melhor(es) de cada grupo, de acordo com a tabela atual.</p>
              ${q.map(x => `<div class="team-cell" style="margin:6px 0">${badge(x.team)}<strong>${esc(x.team.name)}</strong>
                <span class="tag">${x.group ? "Grupo " + esc(x.group) + " · " : ""}${x.pos}º</span></div>`).join("")}` : ""}
          </div>`;
        }
        return html;
      }
      const previewPhase = Stats.koPreviewNextPhase(D());
      const bracketPhases = [...phases.filter(p => p.no >= 2), ...(previewPhase ? [previewPhase] : [])]
        .map(p => p.no === 2 && p.matches.length === 7 ? { ...p, matches: [...p.matches, null] } : p);
      const phaseName = count => count === 8 ? "Oitavas de final" : count === 4 ? "Quartas de final" : count === 2 ? "Semifinais" : "Final";
      const bracketMatch = (m, i, pendingText = "Aguardando confronto", isRepescagemSlot = false) => {
        if (!m) {
          const bye = isRepescagemSlot ? team(T().ko_byes?.[0]) : null;
          const first = bye ? `${badge(bye)}<span>${esc(bye.name)}</span>` : `<span>${esc(pendingText || "Aguardando definição")}</span>`;
          const second = isRepescagemSlot ? "Vencedor da repescagem" : "Aguardando definição";
          return `<article class="ko-bracket-match"><small>JOGO ${i + 1}</small><div class="ko-bracket-team ${bye ? "" : "is-pending"}">${first}<b>—</b></div><div class="ko-bracket-team is-pending"><span>${second}</span><b>—</b></div></article>`;
        }
        const h = team(m.home_id), a = team(m.away_id), w = Stats.winnerOf(m);
        const line = (club, score, pen, id) => `<div class="ko-bracket-team ${w && w === id ? "is-winner" : ""} ${!club ? "is-pending" : ""}">${club ? badge(club) : `<span class="ko-pending-mark">CL</span>`}<span>${esc(club?.name || "Vaga da repescagem")}</span><b class="ko-bracket-score">${score == null ? "—" : esc(score)}${pen != null ? ` <small>(${esc(pen)} pen.)</small>` : ""}</b></div>`;
        return `<article class="ko-bracket-match"><small>JOGO ${i + 1}</small>${line(h,m.home_score,m.home_pen,m.home_id)}${line(a,m.away_score,m.away_pen,m.away_id)}</article>`;
      };
      if (bracketPhases.length) {
        const active = bracketPhases.filter(p => p.matches.length > 1);
        const firstCount = active[0]?.matches.length || 0;
        const future = [];
        let count = Math.floor(firstCount / 2);
        while (count >= 2) {
          if (!active.some(p => p.matches.length === count)) future.push({ label: phaseName(count), matches: Array(count).fill(null) });
          count = Math.floor(count / 2);
        }
        const all = [...active, ...future];
        const finalPhase = bracketPhases.find(p => p.matches.length === 1);
        const half = (p, side, entries) => `<div class="ko-bracket-round ko-bracket-${side}"><h3>${esc(p.label)}</h3><div class="ko-bracket-round-matches">${entries.map(entry => {
          const i = entry.index, m = entry.match;
          const repSlot = p.no === 2 && i === 7 && !m;
          const label = repSlot ? "Vaga da repescagem" : `Aguardando vencedor dos jogos ${i * 2 + 1} e ${i * 2 + 2}`;
          return bracketMatch(m, i, label, repSlot);
        }).join("")}</div></div>`;
        const left = all.map(p=>({p,g:p.matches.slice(0,Math.ceil(p.matches.length/2)).map((match,index)=>({match,index}))}));
        const right = [...all].reverse().map(p=>({p,g:p.matches.map((match,index)=>({match,index})).slice(Math.ceil(p.matches.length/2)).reverse()}));
        html += `<section class="card ko-bracket-wrap"><div class="ko-phase-heading"><span>CHAVEAMENTO</span><h2>Caminho até a final</h2><small>Modelo Copa do Mundo</small></div><p class="muted small">Acompanhe os clubes dos dois lados da chave pelas oitavas, quartas, semifinais e decisão.</p><div class="ko-bracket-scroll"><div class="ko-bracket">
          <div class="ko-bracket-half ko-bracket-half-left">${left.map(x=>half(x.p,"left",x.g)).join("")}</div>
          <div class="ko-bracket-final">${finalPhase ? half(finalPhase,"final",finalPhase.matches.map((match,index)=>({match,index}))) : `<div class="ko-bracket-round"><h3>FINAL</h3><article class="ko-bracket-match ko-bracket-final-placeholder"><small>DECISÃO</small><div class="ko-bracket-team is-pending"><span>Vencedor do lado esquerdo</span><b>—</b></div><div class="ko-bracket-team is-pending"><span>Vencedor do lado direito</span><b>—</b></div></article></div>`}</div>
          <div class="ko-bracket-half ko-bracket-half-right">${right.map(x=>half(x.p,"right",x.g)).join("")}</div>
        </div></div></section>`;
      } else {
        html += `<section class="card ko-bracket-wrap"><div class="ko-phase-heading"><span>CHAVEAMENTO</span><h2>Caminho até a final</h2><small>Quartas · Semifinais · Final</small></div><p class="muted small">A chave será preenchida assim que os classificados forem definidos.</p></section>`;
      }
      // Relação das fases no mesmo padrão informativo do painel administrativo,
      // sem controles de edição. Completa os espaços mesmo quando a fase já começou.
      const phaseDefinitions = [
        { no: 1, label: "Repescagem", count: 1 },
        { no: 2, label: "Oitavas de final", count: 8 },
        { no: 3, label: "Quartas de final", count: 4 },
        { no: 4, label: "Semifinais", count: 2 },
        { no: 5, label: "Final", count: 1 }
      ];
      const phaseSections = phaseDefinitions.map(def => {
        const actual = phases.find(p => Number(p.no) === def.no);
        if (actual) {
          const ordered = [...actual.matches].sort((a, b) =>
            Number(a.bracket_order ?? 999999) - Number(b.bracket_order ?? 999999) ||
            String(a.date || "").localeCompare(String(b.date || ""))
          );
          const slots = Math.max(def.count, ordered.length);
          return { ...def, matches: Array.from({ length: slots }, (_, i) => ordered[i] || null), exists: true };
        }
        // Não exibe repescagem/oitavas artificiais quando o formato não as utiliza.
        if (def.no === 1 && !D().matches.some(m => Stats.isKO(m) && Number(m.phase_no || 1) === 1)) return null;
        if (def.no === 2 && !phases.some(p => Number(p.no) === 2) && !D().matches.some(m => Stats.isKO(m) && Number(m.phase_no || 1) === 1)) return null;
        return { ...def, matches: Array(def.count).fill(null), exists: false };
      }).filter(Boolean);
      html += phaseSections.map(p => {
        const rows = p.matches.map((m, i) => m
          ? matchCard(m)
          : `<div class="ko-waiting-slot"><strong>Confronto ${i + 1} aguardando definição</strong><span>Os clubes serão preenchidos automaticamente assim que os vencedores da fase anterior forem confirmados.</span></div>`
        ).join("");
        return `<section class="ko-phase-section"><div class="ko-phase-heading"><span>FASE ${p.no}</span><h2>${esc(p.label)}</h2><small>${p.exists ? p.matches.filter(Boolean).length + " confronto(s) cadastrado(s)" : "Confrontos previstos"}</small></div>${rows}</section>`;
      }).join("");
      return html;
    },
    artilharia() {
      const rows = Stats.scorers(D());
      if (!rows.length) return empty("Ainda não há gols registrados.");
      return `<div class="table-wrap"><table>
        <thead><tr><th>#</th><th class="l">Jogador</th><th class="l">Clube</th><th>Gols</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td>
          <td class="l"><button class="linkbtn" data-player="${r.player.id}">${esc(r.player.name)}</button></td>
          <td class="l"><div class="team-cell">${badge(r.team)}${esc(r.team ? r.team.name : "")}</div></td>
          <td class="pts">${r.gols}</td></tr>`).join("")}</tbody></table></div>`;
    },
    cartoes() {
      const rows = Stats.cards(D());
      const hang = Stats.hanging(D(), rules.yellowsForSuspension);
      const hangHtml = hang.length ? `<div class="card"><h2>⚠️ Pendurados</h2>
        <p class="muted small">A um cartão amarelo de suspensão (limite: ${rules.yellowsForSuspension}).</p>
        ${hang.map(h => `<div class="team-cell" style="margin:6px 0">${badge(h.team)}<strong>${esc(h.player.name)}</strong>
          <span class="muted">${esc(h.team ? h.team.name : "")}</span><span class="pill yellow">${h.amarelos} 🟨</span></div>`).join("")}</div>` : "";
      if (!rows.length) return empty("Ainda não há cartões registrados.");
      return hangHtml + `<div class="table-wrap"><table>
        <thead><tr><th class="l">Jogador</th><th class="l">Clube</th><th>🟨</th><th>🟥</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td class="l"><button class="linkbtn" data-player="${r.player.id}">${esc(r.player.name)}</button></td>
          <td class="l"><div class="team-cell">${badge(r.team)}${esc(r.team ? r.team.name : "")}</div></td>
          <td>${r.amarelos}</td><td>${r.vermelhos}</td></tr>`).join("")}</tbody></table></div>`;
    },
    suspensos() {
      const rows = Stats.suspended(D());
      if (!rows.length) return empty("Nenhum jogador suspenso no momento. 🎉");
      return `<div class="table-wrap"><table>
        <thead><tr><th class="l">Jogador</th><th class="l">Clube</th><th class="l">Motivo</th><th>Jogos</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td class="l"><button class="linkbtn" data-player="${r.player.id}">${esc(r.player.name)}</button></td>
          <td class="l"><div class="team-cell">${badge(r.team)}${esc(r.team ? r.team.name : "")}</div></td>
          <td class="l" style="white-space:normal">${esc(r.reason || "—")}</td>
          <td><span class="pill red">${esc(r.games || 1)}</span></td></tr>`).join("")}</tbody></table></div>`;
    },
    clubes() {
      const ts = [...D().teams].sort((a, b) => (a.grp || "").localeCompare(b.grp || "") || a.name.localeCompare(b.name));
      if (!ts.length) return empty("Nenhum clube cadastrado ainda.");
      return `<div class="grid two">${ts.map(t => {
        const n = D().players.filter(p => p.team_id === t.id).length;
        return `<div class="card"><div class="team-cell" style="margin-bottom:8px">${badge(t)}<h2 style="margin:0">${esc(t.name)}</h2>
          ${t.grp ? `<span class="tag">Grupo ${esc(t.grp)}</span>` : ""}
          </div>
          <p class="muted small" style="margin:0 0 10px">${n} jogador(es)</p>
          <button class="btn ghost sm" data-roster="${t.id}">Ver jogadores</button></div>`;
      }).join("")}</div>`;
    },
    patrocinadores() {
      const all = D().sponsors.filter(s => s.active !== false).sort((a,b) => (a.sort_order ?? 99) - (b.sort_order ?? 99));
      const card = (s, featured) => `<a class="sponsor-card ${featured ? "featured" : ""}" ${sponsorLinkAttrs(s)}><span class="sponsor-logo-frame"><span class="sponsor-logo-wrap">${s.logo_url ? `<img src="${esc(s.logo_url)}" alt="Logo ${esc(s.name)}" loading="lazy">` : `<span class="sponsor-monogram">${esc(String(s.name).slice(0,2).toUpperCase())}</span>`}</span></span><strong>${esc(s.name)}</strong>${s.description ? `<small>${esc(s.description)}</small>` : ""}<span class="sponsor-visit">Conhecer parceiro ↗</span></a>`;
      const master = all.filter(s => s.tier === "master"), official = all.filter(s => s.tier === "oficial"), supporters = all.filter(s => s.tier === "apoio");
      const section = (label, title, items, featured) => items.length ? `<section class="sponsor-section"><div class="sponsor-section-head"><span>${label}</span><h2>${title}</h2></div><div class="${featured ? "sponsor-feature-grid" : "sponsor-grid"}">${items.map(s => card(s, featured)).join("")}</div></section>` : "";
      return `<section class="sponsors-hero"><span class="sponsors-kicker">COPA SANTA LUZIA · PARCEIROS</span><h1>Quem acredita no esporte,<br><em>faz parte da nossa história.</em></h1><p>Nosso agradecimento às marcas que fortalecem o futebol e a comunidade.</p><div class="sponsors-count"><span>parceiros que fazem acontecer</span></div></section>${section("01 / DESTAQUE","Patrocinador master",master,true)}${section("02 / PARCERIA","Patrocinadores oficiais",official,false)}${section("03 / APOIO","Apoiadores",supporters,false)}<section class="sponsor-thanks"><span>JUNTOS PELO FUTEBOL</span><h2>O próximo parceiro da nossa história pode ser você.</h2><p>Entre em contato com a organização e conheça as oportunidades de patrocínio.</p><a href="https://www.instagram.com/copasanta.luzia/" target="_blank" rel="noopener noreferrer">Fale com a organização ↗</a></section>`;
    },
    avisos() {
      const sorted = [...D().notes].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      const matchNotes = D().matches.filter(m => m.notes).map(m =>
        `<div class="card note"><h3>${esc(team(m.home_id)?.name)} x ${esc(team(m.away_id)?.name)}</h3>
         <div class="muted small">${Stats.isKO(m) ? esc(m.phase) : "Rodada " + esc(m.round || "-")}</div><p style="margin:6px 0 0">${esc(m.notes)}</p></div>`).join("");
      if (!sorted.length && !matchNotes) return empty("Sem observações por enquanto.");
      return sorted.map(n => `<div class="card note"><h3>${esc(n.title || "Aviso")}</h3>
        <p style="margin:0;white-space:pre-wrap">${esc(n.text)}</p></div>`).join("") +
        (matchNotes ? `<h2 style="margin-top:18px">Observações dos jogos</h2>` + matchNotes : "");
    }
  };

  function teamDialog(teamId) {
    const t = team(teamId); if (!t) return;
    const row = Stats.standingsByGroup(D(), rules, T().tiebreakers).flatMap(g => g.rows).find(r => r.team.id === teamId);
    const s = row || { p:0,j:0,v:0,e:0,d:0,gp:0,gc:0,sg:0,pos:'—' };
    const players = D().players.filter(p => p.team_id === teamId).sort((a,b) => a.name.localeCompare(b.name));
    const matches = D().matches.filter(m => m.home_id === teamId || m.away_id === teamId).sort((a,b) => String(b.date || '').localeCompare(String(a.date || '')));
    const scorers = Stats.scorers(D()).filter(r => r.team && r.team.id === teamId);
    const playerRows = players.map(p => { const ps = Stats.playerSummary(D(),p.id); return `<tr><td class='l'><button class='linkbtn' data-player='${p.id}'>${esc(p.name)}</button></td><td>${ps.gols}</td></tr>`; }).join('');
    const scorerRows = scorers.map(r => `<tr><td class='l'><button class='linkbtn' data-player='${r.player.id}'>${esc(r.player.name)}</button></td><td class='pts'>${r.gols}</td></tr>`).join('');
    const matchRows = matches.map(m => { const h=team(m.home_id), a=team(m.away_id), score=Stats.started(m) ? `${m.home_score ?? 0} x ${m.away_score ?? 0}` : 'vs'; const phase=Stats.isKO(m) ? (m.phase || 'Mata-mata') : `Grupo ${m.grp || t.grp || '—'} · Rodada ${m.round || '—'}`; return `<div class='team-match-row'><div><strong>${esc(h?.name || '?')} x ${esc(a?.name || '?')}</strong><div class='muted small'>${esc(phase)} · ${fmtDate(m.date)}</div></div><strong>${score}</strong><div>${statusPill(m.status)}</div></div>`; }).join('');
    const d=$('dlg');
    d.innerHTML = `<div class='team-detail-head'>${badge(t)}<div><h2>${esc(t.name)}</h2><p class='muted small'>${t.grp ? 'Grupo '+esc(t.grp)+' · ' : ''}${s.pos}º lugar na classificação</p></div></div>
      <h3>Desempenho na competição</h3><div class='stats3 team-stats'>
      <div class='stat'><b>${s.p}</b><span>Pontos</span></div><div class='stat'><b>${s.j}</b><span>Jogos</span></div><div class='stat'><b>${s.v}</b><span>Vitórias</span></div>
      <div class='stat'><b>${s.e}</b><span>Empates</span></div><div class='stat'><b>${s.d}</b><span>Derrotas</span></div><div class='stat'><b>${s.sg > 0 ? '+' : ''}${s.sg}</b><span>Saldo de gols</span></div></div>
      <p class='muted small'>Gols pró: <strong>${s.gp}</strong> · Gols contra: <strong>${s.gc}</strong></p>
      <h3 style='margin-top:18px'>Jogadores (${players.length})</h3>${players.length ? `<div class='table-wrap'><table><thead><tr><th class='l'>Jogador</th><th>Gols</th></tr></thead><tbody>${playerRows}</tbody></table></div>` : empty('Nenhum jogador cadastrado neste clube.')}
      <h3 style='margin-top:18px'>Artilheiros do clube</h3>${scorers.length ? `<div class='table-wrap'><table><thead><tr><th class='l'>Jogador</th><th>Gols</th></tr></thead><tbody>${scorerRows}</tbody></table></div>` : `<p class='muted small'>Ainda não há gols registrados.</p>`}
      <h3 style='margin-top:18px'>Partidas (${matches.length})</h3>${matches.length ? matchRows : `<p class='muted small'>Nenhuma partida cadastrada.</p>`}
      <div class='toolbar' style='margin:18px 0 0'><span class='spacer'></span><button class='btn ghost' data-dlgclose>Fechar</button></div>`;
    if (!d.open) d.showModal();
  }
  function sponsorLinks(s) {
    const links = [];
    const clean = (v) => String(v || "").trim();
    const waRaw = clean(s.whatsapp);
    if (waRaw) {
      const digits = waRaw.replace(/\D/g, "");
      const phone = digits ? (digits.startsWith("55") ? digits : "55" + digits) : "";
      const url = phone ? "https://wa.me/" + phone : (/^https?:\/\//i.test(waRaw) ? waRaw : "");
      if (url) links.push({ label: "WhatsApp", url });
    }
    const site = clean(s.website);
    if (site) links.push({ label: "Site", url: /^https?:\/\//i.test(site) ? site : "https://" + site });
    const insta = clean(s.instagram);
    if (insta) {
      const url = /^https?:\/\//i.test(insta) ? insta : "https://www.instagram.com/" + insta.replace(/^@/, "");
      links.push({ label: "Instagram", url });
    }
    return links.filter((x,i,a)=>a.findIndex(y=>y.url===x.url)===i);
  }
  function sponsorLinkAttrs(s) {
    const links = sponsorLinks(s);
    if (links.length === 1) return `href="${esc(links[0].url)}" target="_blank" rel="noopener noreferrer"`;
    if (links.length > 1) return `href="#" data-sponsor-options="${encodeURIComponent(JSON.stringify(links))}" title="${esc(s.name)}"`;
    return `href="#" aria-disabled="true"`;
  }

  function render() {
    const tabs = tabList();
    if (!tabs.some(([k]) => k === current)) current = tabs[0][0];
    $("tabs").innerHTML = tabs.map(([k, label]) => `<button class="tab ${k === current ? "active" : ""}" data-tab="${k}">${label}</button>`).join("");
    const strip = current === "patrocinadores" ? "" : (() => {
      const sponsors = D().sponsors.filter(x => x.active !== false).sort((a,b) => (a.sort_order ?? 99) - (b.sort_order ?? 99));
      if (!sponsors.length) return "";
      return `<section class="sponsor-strip"><div><span class="sponsors-kicker">QUEM APOIA A COPA</span><strong>Parceiros oficiais</strong></div><div class="sponsor-strip-track">${sponsors.map(x => `<a ${sponsorLinkAttrs(x)}>${x.logo_url ? `<img src="${esc(x.logo_url)}" alt="${esc(x.name)}" loading="lazy">` : `<b>${esc(x.name)}</b>`}</a>`).join("")}</div><button class="sponsor-strip-link" data-tab="patrocinadores">Ver todos ↗</button></section>`;
    })();
    $("view").innerHTML = views[current]() + strip;
  }

  async function showApp() {
    $("app-name").textContent = CONFIG.appName;
    const who = $("who-name"); if (who) who.textContent = "";
    /* Exibe a navegação e um estado de carregamento imediatamente, sem esperar o banco. */
    const tabs = tabList();
    $("tabs").innerHTML = tabs.map(([k, label]) => `<button class="tab ${k === current ? "active" : ""}" data-tab="${k}">${label}</button>`).join("");
    $("view").innerHTML = '<div class="empty" role="status" aria-live="polite">Carregando as informações da competição...</div>';
    try { await Store.load(); render(); }
    catch (e) { $("view").innerHTML = empty("Não foi possível carregar os dados. Verifique sua conexão e tente novamente."); }
  }

  document.title = CONFIG.appName + " — Tabela, jogos e artilharia";
  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    current = b.dataset.tab; render(); window.scrollTo({ top: 0 });
  });
  $("view").addEventListener("click", (e) => {
    const sponsor = e.target.closest("[data-sponsor-options]");
    if (sponsor) {
      e.preventDefault();
      let links = [];
      try { links = JSON.parse(decodeURIComponent(sponsor.dataset.sponsorOptions)); } catch (_) {}
      if (!links.length) return;
      const dlg = $("dlg");
      dlg.innerHTML = `<div class="dialog-head"><h2>Onde deseja acessar?</h2><button class="icon-btn" data-dlgclose aria-label="Fechar">×</button></div><p class="muted small">${esc(sponsor.title || sponsor.querySelector("strong")?.textContent || "Patrocinador")}</p><div class="sponsor-link-choices">${links.map(x => `<a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label)} ↗</a>`).join("")}</div>`;
      if (!dlg.open) dlg.showModal();
      return;
    }
    const tab = e.target.closest("[data-tab]");
    if (tab) { current = tab.dataset.tab; render(); window.scrollTo({ top: 0 }); return; }
    const club = e.target.closest("[data-team]");
    if (club) { teamDialog(club.dataset.team); return; }
    const b = e.target.closest("[data-jf]");
    if (b) { jf = b.dataset.jf; render(); return; }
  });

  $("view").addEventListener("change", (e) => {
    if (e.target.id === "round-filter") { jr = e.target.value; render(); }
    if (e.target.id === "stage-filter") { jstage = e.target.value; jr = "todas"; render(); }
  });

  setInterval(async () => {
    if ($("dlg").open || document.visibilityState !== "visible") return;
    try { await Store.load(); render(); } catch (e) { /* tenta novamente no próximo ciclo */ }
  }, 30000);

  showApp();
})();
