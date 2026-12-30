/* ============================================================
   PAINEL DO ADMINISTRADOR
   Campeonato (formato, grupos, desempate, sorteio de jogos) ·
   Clubes · Jogadores (CPF/RG) · Importar planilha · Jogos e resultados
   (não iniciado / em andamento / concluído) · Mata-mata ·
   Suspensões · Observações · Dados e banco
   ============================================================ */
(function () {
  const { esc, fmtDate, badge, toast, empty, statusPill, Cpf } = UI;
  const $ = (id) => document.getElementById(id);
  const D = () => Store.data;
  const T = () => Store.tournament();
  const team = (id) => Store.get("teams", id);
  const player = (id) => Store.get("players", id);
  const rules = CONFIG.rules;

  /* Só o painel do administrador enxerga o documento do atleta */
  Shared.showCpf = true;
  Store.keepCpf = true;

  const TABS = [
    ["campeonato", "Campeonato"], ["clubes", "Clubes"], ["jogadores", "Jogadores"], ["importar", "Adicionar jogador"],
    ["jogos", "Jogos e resultados"], ["matamata", "Mata-mata"], ["suspensoes", "Suspensões"], ["patrocinadores", "Patrocinadores"], ["obs", "Observações"], ["dados", "Dados e banco"]
  ];
  let current = "campeonato";
  let filterTeam = "", q = "", fStage = "todos", fStatus = "todos";
  let importRows = null;

  /* ---------- helpers ---------- */
  const int = (v) => { if (v === "" || v == null) return null; const n = parseInt(v, 10); return isNaN(n) ? null : n; };
  const normalizeDocument = (value) => String(value == null ? "" : value).trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
  const documentType = (value) => /^\d{11}$/.test(normalizeDocument(value)) ? "CPF" : "RG";
  const documentDisplay = (value) => documentType(value) === "CPF" ? Cpf.format(value) : String(value || "");
  const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const teamOptions = (sel, withAll) => (withAll ? `<option value="">Todos os clubes</option>` : `<option value="">Selecione…</option>`) +
    D().teams.map(t => `<option value="${t.id}" ${t.id === sel ? "selected" : ""}>${esc(t.name)}</option>`).join("");
  const sortedTeams = () => [...D().teams].sort((a, b) => a.name.localeCompare(b.name));
  const openDialog = (html) => { const d = $("dlg"); d.innerHTML = html; if (!d.open) d.showModal(); };
  const closeDialog = () => { const d = $("dlg"); if (d.open) d.close(); };

  function openTeamLogoEditor(teamId) {
    const t = team(teamId);
    if (!t) return;
    openDialog("<div class='logo-editor'><h2>" + (t.logo ? "Alterar escudo" : "Adicionar escudo") + " · " + esc(t.name) + "</h2>" +
      "<p class='muted small'>Escolha uma imagem. Arraste para posicionar e use o zoom até enquadrar como deseja.</p>" +
      "<label class='logo-file-label'>Escolher imagem<input id='team-logo-file' type='file' accept='image/*'></label>" +
      "<div class='logo-crop-stage'><canvas id='team-logo-canvas' width='320' height='320'></canvas></div>" +
      "<label class='logo-zoom-label'>Zoom <input id='team-logo-zoom' type='range' min='1' max='3' step='0.01' value='1' disabled></label>" +
      "<p class='muted small logo-hint'>A prévia circular representa como o escudo aparecerá no site.</p>" +
      "<div class='row-actions logo-actions'><button class='btn ghost' type='button' data-act='close'>Cancelar</button>" +
      (t.logo ? "<button class='btn danger' type='button' id='team-logo-remove'>Remover logo</button>" : "") +
      "<button class='btn' type='button' id='team-logo-save' disabled>Salvar escudo</button></div></div>");
    const canvas = $("team-logo-canvas"), ctx = canvas.getContext("2d");
    const file = $("team-logo-file"), zoomControl = $("team-logo-zoom"), save = $("team-logo-save"), size = canvas.width;
    let img = null, zoom = 1, offsetX = 0, offsetY = 0, dragging = false, lastX = 0, lastY = 0;
    const baseScale = () => Math.max(size / img.width, size / img.height);
    const dimensions = () => ({ w: img.width * baseScale() * zoom, h: img.height * baseScale() * zoom });
    const clamp = () => {
      const d = dimensions();
      offsetX = Math.max(-(d.w - size) / 2, Math.min((d.w - size) / 2, offsetX));
      offsetY = Math.max(-(d.h - size) / 2, Math.min((d.h - size) / 2, offsetY));
    };
    const draw = () => {
      ctx.clearRect(0, 0, size, size);
      if (!img) { ctx.fillStyle = "#17251d"; ctx.fillRect(0,0,size,size); ctx.fillStyle = "#9ca3af"; ctx.font = "15px system-ui"; ctx.textAlign = "center"; ctx.fillText("Escolha uma imagem",size/2,size/2); return; }
      clamp(); const d = dimensions();
      ctx.fillStyle = "#101a14"; ctx.fillRect(0,0,size,size);
      ctx.drawImage(img,(size-d.w)/2+offsetX,(size-d.h)/2+offsetY,d.w,d.h);
    };
    file.addEventListener("change", () => {
      const selected = file.files && file.files[0]; if (!selected) return;
      if (!selected.type.startsWith("image/")) { toast("Escolha um arquivo de imagem.",true); return; }
      if (selected.size > 12*1024*1024) { toast("A imagem deve ter no máximo 12 MB.",true); file.value=""; return; }
      const url=URL.createObjectURL(selected), next=new Image();
      next.onload=()=>{ if(img && img.src.startsWith("blob:")) URL.revokeObjectURL(img.src); img=next; zoom=1; offsetX=0; offsetY=0; zoomControl.value="1"; zoomControl.disabled=false; save.disabled=false; draw(); };
      next.onerror=()=>toast("Não foi possível abrir essa imagem.",true); next.src=url;
    });
    zoomControl.addEventListener("input",()=>{zoom=Number(zoomControl.value);draw();});
    canvas.addEventListener("pointerdown",e=>{if(!img)return;dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener("pointermove",e=>{if(!dragging)return;const factor=size/canvas.getBoundingClientRect().width;offsetX+=(e.clientX-lastX)*factor;offsetY+=(e.clientY-lastY)*factor;lastX=e.clientX;lastY=e.clientY;draw();});
    canvas.addEventListener("pointerup",()=>{dragging=false;});
    canvas.addEventListener("pointercancel",()=>{dragging=false;});
    draw();
    if (t.logo) {
      const existing = new Image();
      existing.onload = () => { img = existing; zoomControl.disabled = false; save.disabled = false; draw(); };
      existing.src = t.logo;
    }
    save.addEventListener("click",async()=>{
      if(!img){toast("Escolha uma imagem primeiro.",true);return;}
      const output=document.createElement("canvas");output.width=output.height=512;
      const out=output.getContext("2d"),d=dimensions(),ratio=512/size;
      out.drawImage(img,((size-d.w)/2+offsetX)*ratio,((size-d.h)/2+offsetY)*ratio,d.w*ratio,d.h*ratio);
      try{await Store.update("teams",teamId,{logo:output.toDataURL("image/webp",0.84)});closeDialog();render();toast("Escudo do clube salvo.");}
      catch(err){toast(err.message||"Não foi possível salvar o escudo.",true);}
    });
    const remove=$("team-logo-remove");
    if(remove)remove.addEventListener("click",async()=>{
      if(!confirm("Remover o escudo deste clube?"))return;
      try{await Store.update("teams",teamId,{logo:null});closeDialog();render();toast("Escudo removido.");}
      catch(err){toast(err.message||"Não foi possível remover o escudo.",true);}
    });
  }

  const sponsorWhatsappNumber = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    if (!digits) return "";
    return digits.startsWith("55") ? digits : "55" + digits;
  };
  const sponsorWhatsappInput = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.startsWith("55") && digits.length > 11 ? digits.slice(2) : digits;
  };
  const sponsorLogoField = (logo) => `<label class="sponsor-logo-field">Logotipo da empresa
    <input type="file" name="logo_file" accept="image/*" data-sponsor-logo-input>
    <input type="hidden" name="logo_url" value="${esc(logo || "")}" data-sponsor-logo-value>
    <span class="sponsor-upload-preview" data-sponsor-logo-preview>${logo ? `<img src="${esc(logo)}" alt="Prévia do logotipo">` : "Selecionar imagem"}</span>
    <div class="sponsor-crop-tools" data-sponsor-crop hidden>
      <p class="muted small">Ajuste o enquadramento quadrado 1500 × 1500 px. Arraste a imagem e ajuste o zoom.</p>
      <canvas data-sponsor-crop-canvas width="300" height="300"></canvas>
      <label>Zoom <input type="range" min="1" max="3" step=".01" value="1" data-sponsor-crop-zoom></label>
      <button type="button" class="btn ghost sm" data-sponsor-crop-cancel>Cancelar recorte</button>
    </div>
  </label>`;

  const download = (name, text, mime) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime || "text/plain;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  };

  /* Gera a relação de atletas no padrão do documento oficial enviado. */
  async function rosterLogoData() {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
          canvas.getContext("2d").drawImage(img, 0, 0);
          resolve(canvas.toDataURL("image/png"));
        } catch (_) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = "assets/Emblema%20Copa%20Santa%20Luzia%20em%20PNG%20transparente.png";
    });
  }

  async function downloadRosterPdf(teamId) {
    const t = team(teamId);
    if (!t) throw new Error("Clube não encontrado.");
    const athletes = D().players.filter(p => p.team_id === teamId)
      .sort((a, b) => (a.number == null ? 9999 : Number(a.number)) - (b.number == null ? 9999 : Number(b.number)) || a.name.localeCompare(b.name, "pt-BR"));
    if (!athletes.length) throw new Error("Este clube ainda não possui atletas cadastrados.");
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error("Não foi possível carregar o gerador de PDF. Verifique sua conexão e tente novamente.");

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = 210, pageH = 297, margin = 8, tableW = pageW - margin * 2;
    const cols = [12, 82, 57, 43];
    const logo = await rosterLogoData();
    const drawHeader = () => {
      if (logo) {
        doc.addImage(logo, "PNG", margin + 1, 5, 22, 22, undefined, "FAST");
        doc.addImage(logo, "PNG", pageW - margin - 23, 5, 22, 22, undefined, "FAST");
      }
      doc.setTextColor(15, 15, 15);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(15);
      doc.text("COPA SANTA LUZIA DE FUTEBOL", pageW / 2, 13, { align: "center" });
      doc.setFontSize(8.5);
      doc.text("Rua Manoel José Vitorino, Sítio Lagoa – Barbalha – Ceará", pageW / 2, 19, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text("CAMPEONATO DE FUTEBOL AMADOR MASCULINO 2026", pageW / 2, 27, { align: "center" });
      doc.setFontSize(14);
      doc.text("RELAÇÃO DE ATLETAS", pageW / 2, 39, { align: "center" });
      let metaY = 47;
      const meta = (label, value) => {
        const h = 7, labelW = 48;
        doc.setLineWidth(0.25);
        doc.rect(margin, metaY, labelW, h);
        doc.rect(margin + labelW, metaY, tableW - labelW, h);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(label, margin + 1.2, metaY + 4.8);
        if (value) doc.text(value, margin + labelW + (tableW - labelW) / 2, metaY + 4.8, { align: "center" });
        metaY += h;
      };
      meta("NOME DO CLUBE:", t.name.toLocaleUpperCase("pt-BR"));
      meta("DIRETOR:", "");
      const labels = ["N°", "NOME DO ATLETA", "DOC. IDENTIFICAÇÃO", "N° ATLETA"];
      let x = margin;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      labels.forEach((label, i) => {
        doc.rect(x, metaY, cols[i], 7);
        doc.text(label, x + cols[i] / 2, metaY + 4.8, { align: "center" });
        x += cols[i];
      });
      return metaY + 7;
    };
    let y = drawHeader();
    const availableH = pageH - 10 - y;
    const rowH = Math.min(9, availableH / athletes.length);
    const fontSize = Math.max(5.5, Math.min(8, rowH * 0.78));
    athletes.forEach((p, index) => {
      let x = margin;
      const values = [
        String(index + 1).padStart(2, "0"),
        String(p.name || "").toLocaleUpperCase("pt-BR"),
        p.cpf ? documentDisplay(p.cpf) : "",
        p.number == null ? "" : String(p.number)
      ];
      values.forEach((value, i) => {
        doc.rect(x, y, cols[i], rowH);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(fontSize);
        const cellText = i === 1 ? doc.splitTextToSize(value, cols[i] - 3)[0] : value;
        doc.text(cellText, i === 1 ? x + 2 : x + cols[i] / 2, y + rowH / 2 + fontSize * 0.12, i === 1 ? {} : { align: "center" });
        x += cols[i];
      });
      y += rowH;
    });
    const safeName = t.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
    doc.save("relacao-atletas-" + (safeName || "clube") + ".pdf");
  }

  const csvCell = (v) => { v = String(v == null ? "" : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const localDateTimeValue = (value) => {
    if (!value) return "";
    if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)) return value.slice(0, 16);
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const localDateTimeISO = (value) => value ? new Date(value).toISOString() : null;
  const stamp = (start, i) => {
    if (!start) return null;
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(start) ? start + "T00:00:00" : start);
    if (Number.isNaN(d.getTime())) return null;
    d.setHours(d.getHours() + i * 2);
    return Tournament.fmtLocal(d);
  };
  const koPhaseTitle = (m) => ({ 1: m.phase || "Repescagem", 2: "Oitavas de final", 3: "Quartas de final", 4: "Semifinais", 5: "Final" }[Number(m.phase_no || 1)] || m.phase || "Mata-mata");
  const cmpMatch = (a, b) => (Number(Stats.isKO(a)) - Number(Stats.isKO(b))) || ((a.phase_no || 0) - (b.phase_no || 0)) ||
    ((a.round || 0) - (b.round || 0)) || String(a.date).localeCompare(String(b.date));
  const roundConflict = (m, round) => !Stats.isKO(m) && D().matches.some(x => x.id !== m.id && !Stats.isKO(x) && x.round === round &&
    [x.home_id, x.away_id].some(id => id === m.home_id || id === m.away_id));

  /* ---------- formulários reutilizáveis ---------- */
  const teamForm = (t = {}) => `<form data-form="team"><input type="hidden" name="id" value="${esc(t.id || "")}">
    <div class="form-grid">
      <label>Nome do clube*<input name="name" required value="${esc(t.name || "")}" placeholder="Ex.: Tigres FC"></label>
      <label>Sigla<input name="short" maxlength="4" value="${esc(t.short || "")}" placeholder="TIG"></label>
      <label>Grupo<input name="grp" maxlength="2" value="${esc(t.grp || "")}" placeholder="A"></label>
      <button class="btn">${t.id ? "Salvar" : "Adicionar clube"}</button>
    </div></form>`;

  const playerForm = (p = {}) => `<form data-form="player"><input type="hidden" name="id" value="${esc(p.id || "")}">
    <div class="form-grid">
      <label>Clube*<select name="team_id" required>${teamOptions(p.team_id || filterTeam)}</select></label>
      <label>Nome do jogador*<input name="name" required value="${esc(p.name || "")}"></label>
      <label>Documento* (CPF ou RG)<input name="cpf" required inputmode="text" maxlength="20" placeholder="Digite CPF ou RG" value="${esc(p.cpf ? documentDisplay(p.cpf) : "")}"></label>
      <button class="btn">${p.id ? "Salvar" : "Adicionar jogador"}</button>
    </div></form>`;

  /* linha de partida (usada em Jogos e Mata-mata): rodada e data/hora editáveis na própria linha */
  const matchRow = (m) => {
    const ko = Stats.isKO(m);
    const pens = m.home_pen != null && m.away_pen != null ? ` <span class="muted small">(${esc(m.home_pen)}-${esc(m.away_pen)} pên.)</span>` : "";
    return `<tr>
      <td class="l">${ko ? `<span class="tag">${esc(koPhaseTitle(m))}</span>` :
        `${m.grp ? `<span class="tag">G${esc(m.grp)}</span> ` : ""}<input class="inl n" type="number" min="1" value="${esc(m.round ?? "")}" data-inline="round" data-id="${m.id}" title="Rodada">`}</td>
      <td class="l"><input class="inl" type="datetime-local" value="${esc(localDateTimeValue(m.date))}" data-inline="date" data-id="${m.id}"></td>
      <td class="l">${esc(team(m.home_id)?.name || "?")} x ${esc(team(m.away_id)?.name || "?")}</td>
      <td><strong>${Stats.started(m) ? esc(m.home_score ?? 0) + " x " + esc(m.away_score ?? 0) : "—"}</strong>${pens}</td>
      <td>${statusPill(m.status)}</td>
      <td><div class="row-actions"><button class="btn sm" data-act="edit-match" data-id="${m.id}">${m.status === "em_andamento" ? "Gerenciar jogo" : "Abrir"}</button>
        <button class="btn danger sm" data-act="del-match" data-id="${m.id}">Excluir</button></div></td></tr>`;
  };
  const matchTable = (list) => `<div class="table-wrap"><table><thead><tr><th class="l">Rodada</th><th class="l">Data e hora</th><th class="l">Jogo</th><th>Placar</th><th>Status</th><th></th></tr></thead>
    <tbody>${list.map(matchRow).join("")}</tbody></table></div>`;

  /* ---------- telas ---------- */
  const views = {
    /* ============ CAMPEONATO ============ */
    campeonato() {
      const t = T(), teams = sortedTeams(), n = teams.length, isG = t.format === "grupos";
      const autoAdvance = n === 20 ? 3 : n === 16 ? 2 : t.advance;
      const autoThree = n === 20, autoTwo = n === 16;
      const names = [...new Set(teams.map(x => x.grp).filter(Boolean))].sort();
      const letters = Array.from({ length: Math.max(Math.ceil(n / 4), names.length, 2) }, (_, i) => Tournament.groupName(i));
      const v = Tournament.validateGroups(D().teams, 4);
      const gm = D().matches.filter(m => !Stats.isKO(m));
      const phases = Stats.koPhases(D());
      const rounds = gm.length ? Math.max(...gm.map(m => m.round || 0)) : 0;
      const item = (ok, text) => `<li class="${ok ? "okline" : "todo"}">${ok ? "✔" : "○"} ${text}</li>`;

      const groupBoxes = isG ? [...names, ...(teams.some(x => !x.grp) ? [""] : [])].map(g => {
        const members = teams.filter(x => (x.grp || "") === g);
        const bad = g && members.length !== 4;
        return `<div class="gbox ${bad ? "bad" : ""}"><h3><span>${g ? "Grupo " + esc(g) : "Sem grupo"}</span><span class="tag">${members.length}${g ? "/4" : ""}</span></h3>
          ${members.map(x => `<div class="grow">${badge(x)}<span>${esc(x.name)}</span>
            <select data-teamgrp="${x.id}" title="Mudar de grupo"><option value="">—</option>${letters.map(L => `<option ${x.grp === L ? "selected" : ""}>${L}</option>`).join("")}</select></div>`).join("")}</div>`;
      }).join("") : "";

      return `<div class="card"><h2>Progresso</h2><ul class="checklist">
          ${item(!!D().tournament.length, "Formato do campeonato definido (" + (isG ? "fase de grupos + mata-mata" : "direto no mata-mata") + ")")}
          ${isG ? item(v.ok, v.ok ? `Grupos definidos (${v.names.length} grupo(s) de 4 clubes)` : "Grupos de 4 clubes: " + esc(v.msg)) : ""}
          ${isG ? item(gm.length > 0, gm.length ? `Jogos da fase de grupos sorteados (${gm.length} jogos em ${rounds} rodada(s))` : "Jogos da fase de grupos ainda não sorteados") : ""}
          ${item(phases.length > 0, phases.length ? "Mata-mata gerado: " + phases.map(p => esc(p.label)).join(" → ") : "Mata-mata ainda não gerado (aba Mata-mata)")}
        </ul></div>

        <div class="card"><h2>1. Formato do campeonato</h2>
          <form data-form="format">
            <div class="choice-grid">
              <label class="choice ${isG ? "sel" : ""}"><input type="radio" name="format" value="grupos" ${isG ? "checked" : ""}>
                <b>Fase de grupos + mata-mata</b><span class="muted small">Grupos de 4 clubes (todos contra todos). Os melhores de cada grupo avançam para a 2ª fase, o mata-mata.</span></label>
              <label class="choice ${!isG ? "sel" : ""}"><input type="radio" name="format" value="mata-mata" ${!isG ? "checked" : ""}>
                <b>Direto no mata-mata</b><span class="muted small">Todos os clubes entram na chave, com sorteio aleatório dos confrontos.</span></label>
            </div>
            <div class="form-grid only-groups" style="margin-top:12px" ${isG ? "" : "hidden"}>
              <label>Clubes por grupo<input value="4 (fixo)" disabled></label>
              <label>Classificam por grupo<select name="advance"><option value="3" ${(autoThree || t.advance === 3) ? "selected" : ""}>Os 3 melhores</option><option value="2" ${(autoTwo || (!autoThree && t.advance === 2)) ? "selected" : ""}>Os 2 melhores</option><option value="1" ${!autoThree && !autoTwo && t.advance === 1 ? "selected" : ""}>Só o 1º colocado</option></select></label>
              <label>Jogos da fase de grupos<select name="legs"><option value="ida" ${t.legs === "ida" ? "selected" : ""}>Só ida</option><option value="ida-volta" ${t.legs === "ida-volta" ? "selected" : ""}>Ida e volta</option></select></label>
            </div>
            <div style="margin-top:12px"><button class="btn">Salvar formato</button></div>
          </form></div>

        ${isG ? `<div class="card"><h2>Planejamento rápido</h2>
          <p class="muted small">Depois de salvar o formato e os critérios acima, organize os grupos e gere todas as partidas da fase de grupos em uma única operação. O mata-mata será montado com os classificados reais quando a fase terminar.</p>
          <div class="stats3" style="margin:10px 0">
            <div class="stat"><b>${Math.floor(n / 4)}</b><span>Grupos</span></div>
            <div class="stat"><b>${Math.floor(n / 4) * autoAdvance}</b><span>Classificados</span></div>
            <div class="stat"><b>${n === 20 ? "Repescagem + oitavas" : Math.floor(n / 4) * autoAdvance >= 2 ? (2 ** Math.ceil(Math.log2(Math.floor(n / 4) * autoAdvance)) > Math.floor(n / 4) * autoAdvance ? Tournament.phaseLabel((2 ** Math.ceil(Math.log2(Math.floor(n / 4) * autoAdvance))) / 2) + " + preliminar" : Tournament.phaseLabel(Math.floor(n / 4) * autoAdvance)) : "—"}</b><span>Chave final</span></div>
          </div>
          <p class="muted small">${n >= 4 && n % 4 === 0 ? (n === 20 ? "Com 20 clubes, os 3 primeiros de cada grupo avançam e os dois melhores quartos colocados disputam a repescagem pela 16ª vaga." : `Com ${n} clubes, serão ${Math.floor(n / 4)} grupos de 4. ${Math.floor(n / 4) * autoAdvance} clubes avançam; se não formar uma chave de potência de 2, os melhores recebem folga na etapa preliminar.`) : "Cadastre uma quantidade de clubes múltipla de 4 para liberar o planejamento."}</p>
          <form data-form="quick-plan"><div class="form-grid">
            <label>Primeiro domingo da programação<input type="date" name="start" required></label>
            <button class="btn" ${n >= 4 && n % 4 === 0 ? "" : "disabled"}>⚙️ Planejar campeonato completo</button>
          </div></form></div>` : ""}

        ${isG ? `<div class="card"><h2>2. Critérios de desempate</h2>
          <p class="muted small">Quando clubes empatam em pontos, a ordem abaixo decide. Use as setas para escolher qual é o 1º critério, o próximo e assim por diante.</p>
          <ol class="tb-list">${t.tiebreakers.map((k, i) => `<li class="tb-item"><span class="tb-n">${i + 1}</span>
            <div class="tb-text"><b>${esc(Stats.TB_INFO[k].label)}</b><small>${esc(Stats.TB_INFO[k].desc)}</small></div>
            <button class="btn ghost sm" data-act="tb-up" data-i="${i}" ${i === 0 ? "disabled" : ""} title="Subir">↑</button>
            <button class="btn ghost sm" data-act="tb-down" data-i="${i}" ${i === t.tiebreakers.length - 1 ? "disabled" : ""} title="Descer">↓</button></li>`).join("")}</ol>
          <div style="margin-top:10px"><button class="btn ghost sm" data-act="tb-reset">Restaurar ordem do futebol profissional</button></div></div>

        <div class="card"><h2>3. Grupos</h2>
          ${n < 4 ? `<div class="warn">Cadastre ao menos 4 clubes na aba Clubes para formar grupos.</div>` :
            n % 4 ? `<div class="warn">Você tem ${n} clubes. Para grupos de 4, o total precisa ser múltiplo de 4 (faltam ${4 - (n % 4)} ou sobram ${n % 4}).</div>` : ""}
          <div class="toolbar"><button class="btn" data-act="draw-groups" ${n < 4 || n % 4 ? "disabled" : ""}>🎲 Sortear grupos</button>
            <span class="muted small">${n} clubes → ${Math.ceil(n / 4)} grupo(s). Depois do sorteio você pode mover qualquer clube de grupo.</span></div>
          ${groupBoxes ? `<div class="groups-grid">${groupBoxes}</div>` : ""}</div>

`
        : `<div class="card"><h2>2. Chaveamento</h2><p class="muted">Neste formato os clubes entram direto na chave. Sorteie os confrontos na aba <strong>Mata-mata</strong>.</p>
          <button class="btn" data-goto="matamata">Ir para Mata-mata →</button></div>`}`;
    },

    /* ============ CLUBES ============ */
    clubes() {
      const ts = sortedTeams();
      return `<div class="card"><h2>${ts.length ? "Novo clube" : "Cadastre o primeiro clube"}</h2>${teamForm()}</div>
        ${ts.length ? `<div class="card"><div class="toolbar"><div><h2>Gerenciar clubes em massa</h2><p class="muted small">A exclusão em massa também remove jogadores, partidas, eventos e suspensões vinculados.</p></div><span class="spacer"></span><button class="btn danger" data-act="del-all-teams">Apagar todos os clubes (${ts.length})</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>#</th><th class="l">Clube</th><th>Sigla</th><th>Grupo</th><th>Jogadores</th><th></th></tr></thead><tbody>
        ${ts.map((t, i) => `<tr><td>${i + 1}</td><td class="l"><div class="team-cell">${badge(t)}<strong>${esc(t.name)}</strong></div></td>
          <td>${esc(t.short || "—")}</td><td>${esc(t.grp || "—")}</td>
          <td>${D().players.filter(p => p.team_id === t.id).length}</td>
          <td><div class="row-actions"><button class="btn sm" data-roster="${t.id}">Ver jogadores</button>
          ${D().players.some(p => p.team_id === t.id) ? `<button class="btn ghost sm" data-act="download-roster" data-id="${t.id}">Baixar súmula</button>` : ""}
          <button class="btn ghost sm" data-act="logo-team" data-id="${t.id}">${t.logo ? "Alterar logo" : "Adicionar logo"}</button>
          <button class="btn ghost sm" data-act="edit-team" data-id="${t.id}">Editar</button>
          <button class="btn danger sm" data-act="del-team" data-id="${t.id}">Excluir</button></div></td></tr>`).join("")}
        </tbody></table></div>` : ""}`;
    },

    /* ============ JOGADORES ============ */
    jogadores() {
      if (!D().teams.length) return empty("Cadastre ao menos um clube antes de adicionar jogadores.");
      const term = norm(q), termDigits = Cpf.clean(q);
      const ps = D().players.filter(p => (!filterTeam || p.team_id === filterTeam) &&
        (!term || norm(p.name).includes(term) || norm(p.cpf).includes(term) || (termDigits && (p.cpf || "").includes(termDigits))))
        .sort((a, b) => (team(a.team_id)?.name || "").localeCompare(team(b.team_id)?.name || "") || (a.number ?? 999) - (b.number ?? 999));
      return `<div class="toolbar"><select data-filter="team">${teamOptions(filterTeam, true)}</select>
          <input data-filter="q" placeholder="Buscar por nome ou documento" value="${esc(q)}">
          <span class="muted small">${ps.length} jogador(es)</span><span class="spacer"></span>
          <button class="btn ghost sm" data-act="export-players">Exportar CSV</button></div>
        ${ps.length ? `<div class="table-wrap"><table><thead><tr><th>Nº</th><th class="l">Jogador</th><th class="l">Documento</th><th class="l">Clube</th><th>⚽</th><th>🟨</th><th>🟥</th><th></th></tr></thead><tbody>
        ${ps.map((p, index) => { const s = Stats.playerSummary(D(), p.id); return `<tr><td>${String(index + 1).padStart(2, "0")}</td>
          <td class="l"><button class="linkbtn" data-player="${p.id}">${esc(p.name)}</button></td>
          <td class="l">${p.cpf ? esc(documentDisplay(p.cpf)) : '<span class="pill red">sem documento</span>'}</td>
          <td class="l"><div class="team-cell">${badge(team(p.team_id))}${esc(team(p.team_id)?.name || "")}</div></td>
          <td>${s.gols}</td><td>${s.amarelos}</td><td>${s.vermelhos}</td>
          <td><div class="row-actions"><button class="btn ghost sm" data-act="edit-player" data-id="${p.id}">Editar</button>
          <button class="btn danger sm" data-act="del-player" data-id="${p.id}">Excluir</button></div></td></tr>`; }).join("")}
        </tbody></table></div>` : empty("Nenhum jogador encontrado.")}`;
    },

    /* ============ IMPORTAR ============ */
    importar() {
      const prev = importRows;
      let preview = "";
      if (prev) {
        const ok = prev.filter(r => r.status === "ok" || r.status === "novo-clube");
        const dup = prev.filter(r => r.status === "duplicado").length, err = prev.filter(r => r.status === "erro").length;
        preview = `<div class="card"><h2>Pré-visualização</h2>
          <p><span class="pill green">${ok.length} serão importados</span>
          ${dup ? ` <span class="pill yellow">⚠ ${dup} duplicidade(s) identificada(s) — não serão importadas</span>` : ""}
          ${err ? ` <span class="pill red">${err} com erro (não serão importados)</span>` : ""}</p>
          <div class="table-wrap" style="max-height:360px;overflow:auto"><table><thead><tr><th>Linha</th><th class="l">Clube</th><th class="l">Documento</th><th class="l">Nome</th><th class="l">Situação</th></tr></thead><tbody>
          ${prev.map(r => `<tr><td>${r.line}</td><td class="l">${esc(r.team)}</td><td class="l">${esc(r.cpf ? documentDisplay(r.cpf) : "")}</td><td class="l">${esc(r.name)}</td>
            <td class="l" style="white-space:normal">${r.status === "erro" ? `<span class="pill red">${esc(r.msg)}</span>` : r.status === "duplicado" ? `<span class="pill yellow">⚠ Duplicidade: ${esc(r.msg)}</span>`
              : r.status === "novo-clube" ? '<span class="pill green">ok · cria o clube</span>' : '<span class="pill green">ok</span>'}</td></tr>`).join("")}
          </tbody></table></div>
          <div class="toolbar" style="margin:12px 0 0"><button class="btn" data-act="import-confirm" ${ok.length ? "" : "disabled"}>Importar ${ok.length} jogador(es)</button>
          <button class="btn ghost" data-act="import-clear">Cancelar</button></div></div>`;
      }
      return `<div class="card"><h2>Importar jogadores por planilha</h2>
        <p class="muted">Envie um arquivo <strong>.xlsx</strong>, <strong>.xls</strong> ou <strong>.csv</strong> com as colunas
        <code>Clube</code>, <code>Documento</code> (CPF ou RG) e <code>Nome</code> (a primeira linha é o cabeçalho).</p>
        <ul class="muted small" style="margin:0 0 12px;padding-left:18px">
          <li>O <strong>documento (CPF ou RG) é obrigatório e único</strong>. Se o jogador já estiver cadastrado, o sistema exibirá um aviso de duplicidade com o nome e o clube onde ele já está listado. Repetições dentro da própria planilha também serão identificadas pela linha e pelo clube.</li>
          <li>O CPF é validado pelos dígitos verificadores; o RG é aceito com números e letras.</li>
          <li>Clubes que ainda não existem são criados automaticamente.</li></ul>
        <div class="dz"><input type="file" id="import-file" accept=".xlsx,.xls,.csv,.txt"></div>
        <div class="toolbar" style="margin:12px 0 0"><button class="btn ghost sm" data-act="download-template">⬇ Baixar modelo de planilha (CSV)</button></div></div>
        <div class="card"><h2>Cadastrar jogador manualmente</h2>
          <p class="muted small">Informe clube, documento (CPF ou RG) e nome. O sistema identifica automaticamente o tipo e não permite documentos duplicados.</p>
          <form data-form="player">
            <div class="form-grid">
              <label>Clube*<select name="team_id" required>${teamOptions("", false)}</select></label>
              <label>Documento* (CPF ou RG)<input name="cpf" required inputmode="text" maxlength="20" placeholder="Digite CPF ou RG"></label>
              <label>Nome do jogador*<input name="name" required placeholder="Nome completo"></label>
              <button class="btn" ${D().teams.length ? "" : "disabled"}>Cadastrar jogador</button>
            </div>
          </form>
          ${D().teams.length ? "" : '<p class="muted small">Cadastre um clube primeiro na aba Clubes para poder vincular o jogador.</p>'}
        </div>${preview}`;
    },

    /* ============ JOGOS ============ */
    jogos() {
      const t = T();
      let ms = [...D().matches];
      if (fStage !== "todos") ms = ms.filter(m => (fStage === "mata-mata") === Stats.isKO(m));
      if (fStatus !== "todos") ms = ms.filter(m => m.status === fStatus);
      ms.sort(cmpMatch);
      const live = D().matches.filter(m => m.status === "em_andamento");
      const canCreate = t.format === "grupos" && D().teams.length >= 2;
      return `${live.length ? `<div class="card" style="border-color:#7f1d1d"><h2>🔴 Em andamento</h2><div class="livebar">${live.map(m =>
          `<button class="btn danger" data-act="edit-match" data-id="${m.id}">${esc(team(m.home_id)?.short || "?")} ${esc(m.home_score ?? 0)} x ${esc(m.away_score ?? 0)} ${esc(team(m.away_id)?.short || "?")} — gerenciar</button>`).join("")}</div></div>` : ""}
        ${canCreate ? `<div class="card"><h2>Definir confronto manualmente</h2>
          <p class="muted small">Escolha os clubes e <strong>em qual rodada</strong> eles se enfrentam. Os sorteios automáticos ficam na aba Campeonato.</p>
          <form data-form="match"><div class="form-grid">
            <label>Rodada*<input type="number" name="round" min="1" required value="${(D().matches.filter(m => !Stats.isKO(m)).sort(cmpMatch).at(-1)?.round) || 1}"></label>
            <label>Data e hora<input type="datetime-local" name="date"></label>
            <label>Mandante*<select name="home_id" required>${teamOptions("")}</select></label>
            <label>Visitante*<select name="away_id" required>${teamOptions("")}</select></label>
            <button class="btn">Criar jogo</button></div></form></div>` : ""}
        <div class="toolbar"><select data-filter="stage"><option value="todos">Todas as fases</option>
            <option value="grupos" ${fStage === "grupos" ? "selected" : ""}>Fase de grupos</option><option value="mata-mata" ${fStage === "mata-mata" ? "selected" : ""}>Mata-mata</option></select>
          <select data-filter="status"><option value="todos">Todos os status</option>
            ${Object.entries(UI.STATUS).map(([k, l]) => `<option value="${k}" ${fStatus === k ? "selected" : ""}>${l}</option>`).join("")}</select>
          <span class="muted small">${ms.length} jogo(s) · edite rodada e data/hora direto na tabela</span></div>
        ${ms.length ? matchTable(ms) : empty(D().matches.length ? "Nenhum jogo com esses filtros." : "Nenhum jogo criado ainda. Sorteie na aba Campeonato.")}`;
    },

    /* ============ MATA-MATA ============ */
    matamata() {
      const t = T(), koByes = Array.isArray(T()?.ko_byes) ? T().ko_byes : [];
      const phases = Stats.koPhases(D()), champ = Stats.champion(D(), koByes);
      let html = "";
      const startForm = (action, btn) => `<form data-form="${action}"><div class="form-grid">
        <label>Data e hora do 1º jogo (opcional)<input type="datetime-local" name="start"></label>
        <button class="btn">${btn}</button></div></form>`;

      const plannerForm = `<div class="card ko-planner"><h2>Planejamento das fases</h2><p class="muted small">Escolha como os classificados serão cruzados. Exemplo: 1º do Grupo A × 2º do Grupo B e 1º do Grupo B × 2º do Grupo A. O sistema evita confrontos entre clubes do mesmo grupo antes da final quando a chave permitir.</p><form data-form="ko-plan"><div class="form-grid"><label>Regra dos confrontos<select name="ko_rule"><option value="cross_groups" ${t.ko_rule !== "ranking" ? "selected" : ""}>Cruzamento entre grupos (1º × 2º)</option><option value="ranking" ${t.ko_rule === "ranking" ? "selected" : ""}>Ranking geral (melhor campanha × pior campanha)</option></select></label><label class="ko-plan-check"><input type="checkbox" name="avoid_same_group_until_final" value="true" ${t.avoid_same_group_until_final !== false ? "checked" : ""}> Evitar clubes do mesmo grupo antes da final</label><button class="btn">Salvar planejamento</button></div></form></div>`;
      if (!phases.length) {
        html += plannerForm;
        if (t.format === "grupos") {
          const gm = D().matches.filter(m => !Stats.isKO(m)), done = gm.length > 0 && gm.every(m => m.status === "concluido");
          const groupNames = [...new Set(D().teams.map(x => x.grp).filter(Boolean))];
          const isTwentyFormat = D().teams.length === 20 && groupNames.length === 5 &&
            groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
          const isFourFormat = D().teams.length === 16 && groupNames.length === 4 && groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
          const advanceCount = isTwentyFormat ? 3 : isFourFormat ? 2 : t.advance;
          const qs = Stats.qualifiers(D(), rules, t.tiebreakers, advanceCount);
          const twentyTeams = isTwentyFormat && qs.length === 15;
          const fourGroups = D().teams.length === 16 && groupNames.length === 4 &&
            groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4) && qs.length === 8;
          const rankMetric = { wins: r => r.v, goal_diff: r => r.sg, goals_for: r => r.gp, fair_play: r => -((Number(r.reds) || 0) * 100 + (Number(r.yellows) || 0)) };
          const rankCriteria = (Array.isArray(t.tiebreakers) ? t.tiebreakers : []).filter(k => rankMetric[k]);
          const compareOverall = (a, b) => {
            if (b.p !== a.p) return b.p - a.p;
            for (const key of rankCriteria) { const diff = rankMetric[key](b) - rankMetric[key](a); if (diff) return diff; }
            return a.team.name.localeCompare(b.team.name, "pt-BR");
          };
          const rankedQs = [...qs].sort(compareOverall);
          const fourths = twentyTeams ? Stats.standingsByGroup(D(), rules, t.tiebreakers)
            .map(g => ({ ...(g.rows.find(r => r.pos === 4) || {}), group: g.group }))
            .filter(r => r.team).sort(compareOverall).slice(0, 2) : [];
          html += `<div class="card"><h2>2ª fase: mata-mata</h2>
            <p class="muted">${twentyTeams ? "Os 15 melhores (1º, 2º e 3º de cada grupo) avançam. Os dois melhores 4º colocados disputam uma repescagem por uma vaga nas oitavas de final." : fourGroups ? "Os dois melhores de cada um dos quatro grupos avançam diretamente às quartas de final, em mata-mata padrão." : `Avançam os <strong>${advanceCount} melhores de cada grupo</strong>, conforme a classificação e os critérios de desempate. Se o total de classificados não for potência de 2, os melhores recebem folga e os demais disputam uma fase preliminar.`}</p>
            ${!gm.length ? `<div class="warn">Sorteie os jogos da fase de grupos antes (aba Campeonato).</div>` :
              !done ? `<div class="warn">A fase de grupos ainda não terminou (${gm.filter(m => m.status === "concluido").length}/${gm.length} jogos concluídos). Os classificados abaixo são os atuais.</div>` : ""}
            ${qs.length ? `<h3>${twentyTeams ? "Ranking geral — 15 classificados" : fourGroups ? "Classificados — 8 clubes" : "Classificados"}</h3><div class="table-wrap" style="margin-bottom:12px"><table><thead><tr>${twentyTeams ? "<th>Rank</th>" : ""}<th class="l">Grupo</th><th>Pos.</th><th class="l">Clube</th><th>P</th><th>SG</th>${twentyTeams ? "<th>Situação</th>" : ""}</tr></thead><tbody>
              ${(twentyTeams ? rankedQs : qs).map((x, i) => `<tr class="${twentyTeams ? "top" : ""}">${twentyTeams ? `<td>${i + 1}º</td>` : ""}<td class="l">${esc(x.group || "—")}</td><td>${x.pos}º</td><td class="l"><div class="team-cell">${badge(x.team)}${esc(x.team.name)}</div></td><td class="pts">${x.p}</td><td>${x.sg}</td>${twentyTeams ? `<td>Classificado direto</td>` : ""}</tr>`).join("")}</tbody></table></div>` : ""}
            ${twentyTeams ? `<h3>Repescagem — ranking dos 4º colocados</h3><p class="muted small">Os dois melhores quartos colocados disputam uma partida. O vencedor completa as 16 vagas das oitavas.</p><div class="table-wrap"><table><thead><tr><th>Rank</th><th class="l">Grupo</th><th class="l">Clube</th><th>P</th><th>SG</th></tr></thead><tbody>${fourths.map((x, i) => `<tr class="top"><td>${i + 1}º</td><td class="l">${esc(x.group)}</td><td class="l"><div class="team-cell">${badge(x.team)}${esc(x.team.name)}</div></td><td class="pts">${x.p}</td><td>${x.sg}</td></tr>`).join("") || `<tr><td colspan="5">A classificação dos grupos ainda não está disponível.</td></tr>`}</tbody></table></div>` : ""}
            ${gm.length ? startForm("ko-first", twentyTeams ? "Planejar jogos do mata-mata" : "Gerar 1ª fase do mata-mata") : ""}${twentyTeams ? `<div class="ko-waiting-slot"><strong>Vaga aguardando repescagem</strong><span>O vencedor da repescagem ocupará automaticamente a vaga restante das oitavas. Os 15 classificados diretos ficam aguardando a definição do adversário.</span></div>` : ""}</div>`;
        } else {
          html += `<div class="card"><h2>Mata-mata direto</h2>
            <p class="muted">Os ${D().teams.length} clubes cadastrados são sorteados de forma aleatória na chave. Se o número não for potência de 2, alguns clubes sorteados avançam direto (folga).</p>
            ${D().teams.length < 2 ? `<div class="warn">Cadastre ao menos 2 clubes.</div>` : startForm("ko-first", "🎲 Sortear chave")}</div>`;
        }
        return html;
      }

      if (champ) html += `<div class="card champion"><div class="trophy">🏆</div><h2 style="margin:4px 0">Campeão</h2>
        <div class="team-cell" style="justify-content:center">${badge(champ)}<strong style="font-size:1.3rem">${esc(champ.name)}</strong></div></div>`;

      const last = phases[phases.length - 1];
      html += `<div class="card ko-planner"><h2>Planejamento das fases</h2><p class="muted small">Defina o critério de cruzamento e mantenha clubes do mesmo grupo em lados opostos da chave até a final, sempre que a composição permitir.</p><form data-form="ko-plan"><div class="form-grid"><label>Regra dos confrontos<select name="ko_rule"><option value="cross_groups" ${t.ko_rule !== "ranking" ? "selected" : ""}>1º de um grupo × 2º de outro (cruzamento entre grupos)</option><option value="ranking" ${t.ko_rule === "ranking" ? "selected" : ""}>Ranking geral (melhor campanha × pior campanha)</option></select></label><label class="ko-plan-check"><input type="checkbox" name="avoid_same_group_until_final" value="true" ${t.avoid_same_group_until_final !== false ? "checked" : ""}> Evitar clubes do mesmo grupo antes da final</label><button class="btn">Salvar planejamento</button></div></form><p class="muted small">As fases ficam separadas abaixo como Fase 1, Fase 2 e seguintes.</p></div>`;
      const winners = last.matches.map(Stats.winnerOf);
      const resolved = winners.every(Boolean);
      const byes = last.no === 1 ? koByes : [];
      const parts = [...byes, ...winners.filter(Boolean)];
      if (!champ) {
        if (!resolved) html += `<div class="warn">Conclua todos os jogos da fase <strong>${esc(last.label)}</strong> para gerar a próxima. Em caso de empate, informe os pênaltis dentro do jogo.</div>`;
        else if (parts.length >= 2) html += `<div class="card"><h2>Próxima fase: ${esc(({ 2: "Oitavas de final", 3: "Quartas de final", 4: "Semifinais", 5: "Final" }[last.no + 1] || Tournament.phaseLabel(parts.length)))}</h2>
          <p class="muted small">Classificados: ${parts.map(id => esc(team(id)?.name || "?")).join(", ")}.</p>${startForm("ko-next", "Gerar próxima fase")}</div>`;
      }
      if (t.format === "grupos" && last.no === 1 && koByes.length) {
        html += `<p class="muted small">Avançam direto (folga na 1ª fase): ${koByes.map(id => esc(team(id)?.name || "?")).join(", ")}.</p>`;
      }
      const previewPhase = Stats.koPreviewNextPhase(D());
      const phaseMap = new Map(phases.filter(p => Number(p.no) >= 2).map(p => [Number(p.no), p]));
      if (previewPhase && !phaseMap.has(Number(previewPhase.no))) phaseMap.set(Number(previewPhase.no), previewPhase);
      const phaseSizes = { 2: 8, 3: 4, 4: 2 };
      const phaseLabels = { 2: "Oitavas de final", 3: "Quartas de final", 4: "Semifinais" };
      const availablePhaseNos = [...phaseMap.keys()].filter(no => no >= 2 && no <= 4);
      const firstPhaseNo = availablePhaseNos.length ? Math.min(...availablePhaseNos) : 2;
      const bracketPhases = [2, 3, 4].filter(no => no >= firstPhaseNo).map(no => {
        const source = phaseMap.get(no);
        const matches = source?.matches || [];
        const size = phaseSizes[no];
        return {
          no,
          label: phaseLabels[no],
          matches: [...matches.slice(0, size), ...Array(Math.max(0, size - matches.length)).fill(null)],
          preview: !source || source.preview
        };
      });
      const finalPhase = phaseMap.get(5) || (previewPhase && Number(previewPhase.no) === 5 ? previewPhase : null);
      const bracketMatch = (m, index, label, isRepescagemSlot = false) => {
        if (!m) {
          const bye = isRepescagemSlot ? team(koByes?.[0]) : null;
          const firstLabel = Array.isArray(label) ? label[0] : label;
          const first = bye ? `${badge(bye)}<span>${esc(bye.name)}</span>` : `<span>${esc(firstLabel || "Aguardando definição")}</span>`;
          const second = isRepescagemSlot ? "Vencedor da repescagem" : (Array.isArray(label) ? label[1] : "Aguardando definição");
          return `<article class="ko-bracket-match"><small>JOGO ${index + 1}</small><div class="ko-bracket-team ${bye ? "" : "is-pending"}">${first}<b>—</b></div><div class="ko-bracket-team is-pending"><span>${second}</span><b>—</b></div></article>`;
        }
        const home = m && team(m.home_id), away = m && team(m.away_id);
        const winner = m && Stats.winnerOf(m);
        const slot = (club, score, id, pending) => `<div class="ko-bracket-team ${winner && winner === id ? "is-winner" : ""} ${!club ? "is-pending" : ""}">${club ? `${badge(club)}<span>${esc(club.name)}</span>` : `<span>${pending || "Aguardando definição"}</span>`}<b>${score == null ? "—" : esc(score)}</b></div>`;
        const pendingLabels = Array.isArray(label) ? label : ["Aguardando definição", "Aguardando definição"];
        return `<article class="ko-bracket-match"><small>JOGO ${index + 1}</small>${slot(home, m?.home_score, m?.home_id, pendingLabels[0])}${slot(away, m?.away_score, m?.away_id, pendingLabels[1])}${m && m.home_pen != null && m.away_pen != null ? `<em>Pênaltis: ${esc(m.home_pen)} × ${esc(m.away_pen)}</em>` : ""}</article>`;
      };
      const bracketRound = (p, side, entries) => `<div class="ko-bracket-round ko-bracket-${side}"><h3>${esc(p.label)}</h3><div class="ko-bracket-round-matches">${entries.map(entry => {
        const i = entry.index, m = entry.match;
        const repSlot = p.no === 2 && i === 7 && !m;
        const label = repSlot ? "Vaga da repescagem" : [`Vencedor do jogo ${i * 2 + 1}`, `Vencedor do jogo ${i * 2 + 2}`];
        return bracketMatch(m, i, label, repSlot);
      }).join("")}</div></div>`;
      if (bracketPhases.length) {
        const allActive = bracketPhases;
        const leftRounds = allActive.map(p => ({ phase:p, matches:p.matches.slice(0, Math.ceil(p.matches.length / 2)).map((match, index) => ({ match, index })) }));
        const rightRounds = [...allActive].reverse().map(p => ({ phase:p, matches:p.matches.map((match, index) => ({ match, index })).slice(Math.ceil(p.matches.length / 2)).reverse() }));
        html += `<section class="card ko-bracket-wrap"><div class="ko-phase-heading"><span>CHAVEAMENTO</span><h2>Caminho até a final</h2><small>Modelo Copa do Mundo</small></div><p class="muted small">Acompanhe os clubes dos dois lados da chave e veja o caminho pelas oitavas, quartas, semifinais e decisão.</p><div class="ko-bracket-scroll"><div class="ko-bracket">
          <div class="ko-bracket-half ko-bracket-half-left">${leftRounds.map(x => bracketRound(x.phase, "left", x.matches)).join("")}</div>
          <div class="ko-bracket-final">${finalPhase ? bracketRound(finalPhase, "final", finalPhase.matches.map((match, index) => ({ match, index }))) : `<div class="ko-bracket-round"><h3>FINAL</h3><article class="ko-bracket-match ko-bracket-final-placeholder"><small>DECISÃO</small><div class="ko-bracket-team is-pending"><span>Vencedor do lado esquerdo</span><b>—</b></div><div class="ko-bracket-team is-pending"><span>Vencedor do lado direito</span><b>—</b></div></article></div>`}</div>
          <div class="ko-bracket-half ko-bracket-half-right">${rightRounds.map(x => bracketRound(x.phase, "right", x.matches)).join("")}</div>
        </div></div></section>`;
      } else if (last.no === 1 && koByes && koByes.length) {
        html += `<section class="card ko-bracket-wrap ko-bracket-awaiting"><div class="ko-phase-heading"><span>CHAVEAMENTO</span><h2>Oitavas de final</h2><small>16 clubes · 8 jogos</small></div><p class="muted small">A estrutura da chave está reservada. Os confrontos serão preenchidos automaticamente quando a repescagem terminar, sem alterar os clubes já classificados.</p><div class="ko-bracket-scroll"><div class="ko-bracket ko-bracket-pending"><div class="ko-bracket-half ko-bracket-half-left"><div class="ko-bracket-round"><h3>Lado esquerdo</h3><div class="ko-bracket-round-matches">${Array.from({length:4},(_,i)=>`<article class="ko-bracket-match"><small>OITAVAS · JOGO ${i+1}</small><div class="ko-bracket-team is-pending"><span>Clube classificado</span><b>—</b></div><div class="ko-bracket-team is-pending"><span>Aguardando definição</span><b>—</b></div></article>`).join("")}</div></div></div><div class="ko-bracket-final"><div class="ko-bracket-round"><h3>Final</h3><article class="ko-bracket-match ko-bracket-final-placeholder"><small>DECISÃO</small><div class="ko-bracket-team is-pending"><span>Vencedor do lado esquerdo</span><b>—</b></div><div class="ko-bracket-team is-pending"><span>Vencedor do lado direito</span><b>—</b></div></article></div></div><div class="ko-bracket-half ko-bracket-half-right"><div class="ko-bracket-round"><h3>Lado direito</h3><div class="ko-bracket-round-matches">${Array.from({length:4},(_,i)=>`<article class="ko-bracket-match"><small>OITAVAS · JOGO ${i+5}</small><div class="ko-bracket-team is-pending"><span>Clube classificado</span><b>—</b></div><div class="ko-bracket-team is-pending"><span>Aguardando definição</span><b>—</b></div></article>`).join("")}</div></div></div></div></div></section>`;
      }
      const standardPhases = [
        { no: 3, label: "Quartas de final", count: 4 },
        { no: 4, label: "Semifinais", count: 2 },
        { no: 5, label: "Final", count: 1 }
      ];
      const phaseSections = [...phases];
      standardPhases.forEach(def => {
        if (!phaseSections.some(p => Number(p.no) === def.no)) {
          phaseSections.push({ no: def.no, label: def.label, matches: Array(def.count).fill(null), placeholder: true });
        }
      });
      phaseSections.sort((a, b) => Number(a.no) - Number(b.no));
      html += phaseSections.map(p => {
        const name = standardPhases.find(x => x.no === Number(p.no))?.label || p.label;
        const rows = p.matches.map((m, i) => m ? matchTable([m]) : `<div class="ko-waiting-slot"><strong>Confronto ${i + 1} aguardando definição</strong><span>Os clubes serão preenchidos automaticamente assim que os vencedores da fase anterior forem confirmados.</span></div>`).join("");
        return `<section class="ko-phase-section"><div class="ko-phase-heading"><span>FASE ${p.no}</span><h2>${esc(name)}</h2><small>${p.placeholder ? "Confrontos previstos" : p.matches.length + " confronto(s)"}</small></div>${rows}</section>`;
      }).join("");
      if (last.no === 1 && koByes && koByes.length) html += `<section class="ko-phase-section ko-pending-phase"><div class="ko-phase-heading"><span>FASE 2</span><h2>Oitavas de final</h2><small>8 confrontos planejados</small></div><div class="ko-waiting-slot"><strong>1 vaga aguardando o vencedor da repescagem</strong><span>Os 15 clubes classificados diretamente já estão reservados na chave. Assim que a repescagem for concluída, o vencedor será encaixado e os 8 jogos das oitavas serão criados automaticamente.</span></div></section>`;
      html += `<div style="margin-top:18px"><button class="btn danger sm" data-act="reset-ko">Refazer mata-mata (apaga esta chave)</button></div>`;
      return html;
    },

    /* ============ SUSPENSÕES ============ */
    suspensoes() {
      if (!D().players.length) return empty("Cadastre jogadores antes de registrar suspensões.");
      const ps = [...D().players].sort((a, b) => a.name.localeCompare(b.name));
      const list = D().suspensions;
      return `<div class="card"><h2>Registrar suspensão manual</h2><p class="muted small">As suspensões por cartões são geradas automaticamente: 2 amarelos acumulados ou 1 vermelho. Também é possível registrar uma punição manualmente.</p><form data-form="suspension"><div class="form-grid">
          <label>Jogador*<select name="player_id" required><option value="">Selecione…</option>
            ${ps.map(p => `<option value="${p.id}">${esc(p.name)} — ${esc(team(p.team_id)?.name || "")}</option>`).join("")}</select></label>
          <label>Motivo<input name="reason" placeholder="Ex.: 3 cartões amarelos"></label>
          <label>Nº de jogos<input type="number" name="games" min="1" value="1"></label>
          <button class="btn">Adicionar</button></div></form></div>
        ${list.length ? `<div class="table-wrap"><table><thead><tr><th class="l">Jogador</th><th class="l">Clube</th><th class="l">Motivo</th><th>Jogos</th><th>Situação</th><th></th></tr></thead><tbody>
        ${list.map(s => `<tr><td class="l"><strong>${esc(player(s.player_id)?.name || "?")}</strong></td>
          <td class="l">${esc(team(player(s.player_id)?.team_id)?.name || "")}</td><td class="l" style="white-space:normal">${esc(s.reason || "—")}</td>
          <td>${esc(s.games || 1)}</td><td><span class="pill ${s.active ? "red" : "green"}">${s.active ? "Suspenso" : "Cumprida"}</span>${s.automatic ? '<div class="muted small">Automática</div>' : '<div class="muted small">Manual</div>'}</td>
          <td><div class="row-actions"><button class="btn ghost sm" data-act="toggle-susp" data-id="${s.id}">${s.active ? "Marcar cumprida" : "Reativar"}</button>
          <button class="btn danger sm" data-act="del-susp" data-id="${s.id}">Excluir</button></div></td></tr>`).join("")}
        </tbody></table></div>` : empty("Nenhuma suspensão registrada.")}
        <p class="muted small" style="margin-top:12px">💡 As punições automáticas são vinculadas aos cartões registrados nas partidas. Use “Marcar cumprida” após o atleta cumprir a suspensão.</p>`;
    },

    /* ============ OBSERVAÇÕES ============ */
    patrocinadores() {
      const list = [...D().sponsors].sort((a,b) => (a.sort_order ?? 99) - (b.sort_order ?? 99));
      return `<div class="card sponsor-admin-intro"><span class="sponsors-kicker">ÁREA COMERCIAL</span><h2>Parceiros que fazem a Copa acontecer</h2><p class="muted">Cadastre as marcas e escolha o nível de destaque na página pública.</p></div>
      <div class="card"><h2>Adicionar patrocinador</h2><form data-form="sponsor" style="display:grid;gap:12px"><div class="form-grid">
      <label>Nome da empresa<input name="name" required maxlength="100" placeholder="Ex.: Mercado Santa Luzia"></label>
      <label>Categoria<select name="tier"><option value="master">Patrocinador master</option><option value="oficial" selected>Patrocinador oficial</option><option value="apoio">Apoiador</option></select></label>
      ${sponsorLogoField("")}<label>Site<input name="website" type="url" placeholder="https://..."></label>
      <label>Instagram<input name="instagram" placeholder="https://instagram.com/empresa"></label><label>WhatsApp<input name="whatsapp" type="tel" inputmode="numeric" autocomplete="tel" placeholder="(88) 99999-9999"></label>
      <label>Ordem de exibição<input name="sort_order" type="number" min="1" value="10"></label><label>Descrição curta<input name="description" maxlength="150"></label></div>
      <label class="sponsor-active-field"><input type="checkbox" name="active" value="true" checked> Exibir no site público</label><button class="btn">Salvar patrocinador</button></form></div>
      ${list.length ? `<div class="sponsor-admin-list">${list.map(s => `<article class="card sponsor-admin-row"><div class="sponsor-admin-logo">${s.logo_url ? `<img src="${esc(s.logo_url)}" alt="">` : "★"}</div><div class="sponsor-admin-info"><strong>${esc(s.name)}</strong><span>${s.tier === "master" ? "Master" : s.tier === "apoio" ? "Apoiador" : "Oficial"} · Ordem ${esc(s.sort_order ?? 10)}</span><small>${s.active === false ? "Oculto no site" : "Publicado"}</small></div><div class="row-actions"><button class="btn ghost sm" data-act="edit-sponsor" data-id="${s.id}">Editar</button><button class="btn danger sm" data-act="del-sponsor" data-id="${s.id}">Excluir</button></div></article>`).join("")}</div>` : empty("Nenhum patrocinador cadastrado ainda.")}`;
    },
    obs() {
      const ns = [...D().notes].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return `<div class="card"><h2>Nova observação / aviso</h2><form data-form="note" style="display:grid;gap:10px">
          <label>Título<input name="title" placeholder="Ex.: Mudança de horário"></label>
          <label>Texto*<textarea name="text" rows="3" required></textarea></label>
          <div><button class="btn">Publicar</button></div></form>
          <p class="muted small" style="margin:10px 0 0">Observações específicas de um jogo são editadas dentro do próprio jogo, em <strong>Jogos e resultados</strong>.</p></div>
        ${ns.length ? ns.map(n => `<div class="card note"><div class="toolbar" style="margin:0"><h3 style="margin:0">${esc(n.title || "Aviso")}</h3><span class="spacer"></span>
          <button class="btn danger sm" data-act="del-note" data-id="${n.id}">Excluir</button></div>
          <p style="margin:6px 0 0;white-space:pre-wrap">${esc(n.text)}</p></div>`).join("") : empty("Nenhuma observação publicada.")}`;
    },

    /* ============ DADOS ============ */
    dados() {
      const api = CONFIG.dataMode === "api";
      return `<div class="card"><h2>Sincronização com o banco de dados</h2>
        <p>Modo atual: <span class="pill ${api ? "green" : "yellow"}">${api ? "API / banco de dados" : "Local (navegador)"}</span></p>
        ${api ? `<p class="muted small">Endereço da API: <code>${esc(CONFIG.apiBaseUrl)}</code></p>`
          : `<p class="muted small">No modo local os dados (inclusive os documentos dos atletas) ficam salvos apenas neste navegador. Quando o banco estiver definido, altere <code>dataMode</code> para <code>"api"</code> em <code>js/config.js</code> e siga o <code>README.md</code>.</p>`}
        <p class="muted small">E-mail vinculado ao administrador: <strong>${esc(CONFIG.adminEmail || "(não configurado)")}</strong></p></div>
        <div class="card"><h2>Backup</h2><div class="toolbar" style="margin:0">
          <button class="btn ghost" data-act="export-json">⬇ Exportar tudo (JSON)</button>
          <label style="display:inline-block"><span class="btn ghost" style="display:inline-block;cursor:pointer">⬆ Restaurar de JSON</span>
            <input type="file" id="json-file" accept=".json" hidden></label></div>
          <p class="muted small" style="margin:10px 0 0">O backup contém documentos dos atletas: guarde em local seguro.</p></div>
        ${api ? "" : `<div class="card"><h2>Ferramentas de teste</h2><div class="toolbar" style="margin:0">
          <button class="btn ghost" data-act="seed">Carregar dados de exemplo</button>
          <button class="btn danger" data-act="clear-all">Apagar todos os dados</button></div>
          <p class="muted small" style="margin:10px 0 0">“Carregar exemplo” substitui os dados atuais por 8 clubes (2 grupos de 4), jogos sorteados, uma partida em andamento e documentos fictícios.</p></div>`}`;
    }
  };

  /* ============ Janela da partida: status, placar, gols e cartões ============ */
  function matchDialog(id) {
    const m = Store.get("matches", id); if (!m) return;
    const h = team(m.home_id), a = team(m.away_id), st = Stats.started(m), ko = Stats.isKO(m);
    const evs = D().events.filter(e => e.match_id === id).sort((x, y) => (x.minute || 0) - (y.minute || 0));
    const sq = (tid) => D().players.filter(p => p.team_id === tid).sort((x, y) => (x.number ?? 999) - (y.number ?? 999));
    const opt = (tid) => `<optgroup label="${esc(team(tid)?.name || "")}">${sq(tid).map(p => `<option value="${p.id}">${esc(p.number != null ? p.number + " · " : "")}${esc(p.name)}</option>`).join("")}</optgroup>`;
    const seg = Object.entries(UI.STATUS).map(([k, l]) =>
      `<button type="button" class="${m.status === k ? "on " + k : ""}" data-act="set-status" data-id="${id}" data-status="${k}">${l}</button>`).join("");
    const side = (tm, key) => `<div><div class="muted small">${esc(tm?.name || "?")}</div><div class="big">${esc(m[key] ?? 0)}</div></div>`;
    openDialog(`<h2>${esc(h?.name)} x ${esc(a?.name)}</h2>
      <p class="muted small" style="margin:0">${ko ? esc(m.phase) : (m.grp ? "Grupo " + esc(m.grp) + " · " : "") + "Rodada " + esc(m.round ?? "-")} · ${fmtDate(m.date)}</p>
      <div class="seg">${seg}</div>
      ${st ? `<div class="score-ctl">${side(h, "home_score")}<div class="big muted">x</div>${side(a, "away_score")}</div>
        <p class="muted small" style="text-align:center;margin:0">O placar só é atualizado quando um gol é registrado com o jogador responsável selecionado.</p>`
        : `<p class="muted">Mude o status para <strong>Em andamento</strong> para lançar placar, gols e cartões.</p>`}
      <form data-form="matchinfo" style="margin-top:14px"><input type="hidden" name="id" value="${id}">
        <div class="form-grid">
          ${ko ? "" : `<label>Rodada<input type="number" name="round" min="1" value="${esc(m.round ?? "")}"></label>`}
          <label>Data e hora<input type="datetime-local" name="date" value="${esc(localDateTimeValue(m.date))}"></label>
          ${ko && st ? `<label>Pênaltis ${esc(h?.short || "mandante")}<input type="number" min="0" name="home_pen" value="${esc(m.home_pen ?? "")}"></label>
            <label>Pênaltis ${esc(a?.short || "visitante")}<input type="number" min="0" name="away_pen" value="${esc(m.away_pen ?? "")}"></label>` : ""}</div>
        <label style="margin-top:10px">Observações do jogo<textarea name="notes" rows="2">${esc(m.notes || "")}</textarea></label>
        <div style="margin-top:10px"><button class="btn">Salvar dados do jogo</button></div></form>
      ${st ? `<h3 style="margin-top:18px">Gols e cartões</h3>
        ${evs.length ? `<div class="table-wrap"><table><tbody>${evs.map(e => `<tr><td style="width:50px">${e.minute != null ? esc(e.minute) + "'" : ""}</td>
          <td class="l">${Shared.icon[e.type] || ""} ${esc(Shared.evLabel[e.type] || e.type)}</td>
          <td class="l">${esc(player(e.player_id)?.name || "?")} <span class="muted">(${esc(team(e.team_id)?.short || team(e.team_id)?.name || "")})</span></td>
          <td><button class="btn danger sm" data-act="del-event" data-id="${e.id}" data-match="${id}">✕</button></td></tr>`).join("")}</tbody></table></div>`
          : '<p class="muted small">Nenhum evento registrado.</p>'}
        <form data-form="event" style="margin-top:12px"><input type="hidden" name="match_id" value="${id}">
          <div class="form-grid">
            <label>Jogador<select name="player_id" required><option value="">Selecione…</option>${opt(m.home_id)}${opt(m.away_id)}</select></label>
            <label>Evento<select name="type">${Object.entries(Shared.evLabel).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
            <label>Minuto<input type="number" name="minute" min="0" max="130"></label>
            <button class="btn">Adicionar</button></div></form>` : ""}
      <div class="toolbar" style="margin:16px 0 0"><span class="spacer"></span><button class="btn ghost" data-act="close">Fechar</button></div>`);
  }

  /* ============ Importação de planilha ============ */
  function parseCSV(text) {
    text = text.replace(/^﻿/, "");
    const first = text.split(/\r?\n/)[0] || "";
    const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
    const rows = []; let row = [], cur = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += c; }
      else if (c === '"') inQ = true;
      else if (c === delim) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    const header = (rows[0] || []).map(h => h.trim());
    return rows.slice(1).filter(r => r.some(c => c.trim())).map(r => Object.fromEntries(header.map((h, i) => [h, (r[i] || "").trim()])));
  }

  async function readSpreadsheet(file) {
    const ext = file.name.split(".").pop().toLowerCase();
    if (ext === "csv" || ext === "txt") return parseCSV(await file.text());
    if (!window.XLSX) throw new Error("A biblioteca de planilhas não carregou (sem internet?). Salve a planilha como .csv e tente de novo.");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: false });
  }

  const ALIASES = {
    team: ["clube", "time", "equipe", "team", "club"],
    name: ["nome", "jogador", "atleta", "player", "name"],
    cpf: ["cpf", "documento", "cpf do atleta"],
    number: ["numero", "n", "n°", "nº", "camisa", "num", "#"],
    position: ["posicao", "pos", "position"]
  };
  const pick = (row, key) => {
    for (const [h, v] of Object.entries(row)) if (ALIASES[key].includes(norm(h))) return String(v).trim();
    return "";
  };

  /* Documento é a chave: valida CPF ou RG e bloqueia repetições na planilha e no cadastro. */
  function buildPreview(rawRows) {
    const teamByName = new Map(D().teams.map(t => [norm(t.name), t]));
    const byCpf = new Map();
    D().players.filter(p => p.cpf).forEach(p => {
      const key = normalizeDocument(p.cpf);
      const list = byCpf.get(key) || []; list.push(p); byCpf.set(key, list);
    });
    const seen = new Map();
    return rawRows.map((r, i) => {
      const row = { line: i + 2, team: pick(r, "team"), name: pick(r, "name"), cpf: normalizeDocument(pick(r, "cpf")), position: pick(r, "position"), status: "ok" };
      if (!row.team) return { ...row, status: "erro", msg: "Clube vazio" };
      if (!row.name) return { ...row, status: "erro", msg: "Nome vazio" };
      if (!row.cpf) return { ...row, status: "erro", msg: "Documento vazio" };
      if (documentType(row.cpf) === "CPF" && !Cpf.valid(row.cpf)) return { ...row, status: "erro", msg: "CPF inválido" };
      if (documentType(row.cpf) === "RG" && !/^[0-9A-Z]{5,14}$/.test(row.cpf)) return { ...row, status: "erro", msg: "RG inválido" };
      const existing = byCpf.get(row.cpf) || [];
      if (existing.length) {
        const locations = existing.map(p => { const listedTeam = team(p.team_id); return p.name + " — " + (listedTeam?.name || "clube não identificado"); });
        return { ...row, status: "duplicado", msg: "Já cadastrado: " + locations.join("; ") };
      }
      const prev = seen.get(row.cpf);
      if (prev) return { ...row, status: "duplicado", msg: "Também aparece na linha " + prev.line + " da planilha, como " + prev.name + " — clube: " + prev.team };
      seen.set(row.cpf, row);
      return teamByName.has(norm(row.team)) ? row : { ...row, status: "novo-clube" };
    });
  }

  async function confirmImport() {
    const ok = importRows.filter(r => r.status === "ok" || r.status === "novo-clube");
    const teamByName = new Map(D().teams.map(t => [norm(t.name), t]));
    for (const r of ok) {
      if (!teamByName.has(norm(r.team))) {
        const t = await Store.add("teams", { name: r.team, short: r.team.slice(0, 3).toUpperCase(), grp: "" });
        teamByName.set(norm(r.team), t);
      }
    }
    await Store.addMany("players", ok.map(r => ({ team_id: teamByName.get(norm(r.team)).id, name: r.name, cpf: r.cpf, position: r.position })));
    toast(ok.length + " jogador(es) importado(s)!"); importRows = null; current = "jogadores"; filterTeam = ""; q = ""; render();
  }

  /* ============ Formulários ============ */
  const deleteGroupMatches = async () => { for (const m of D().matches.filter(m => !Stats.isKO(m))) await Store.removeMatch(m.id); };

  async function syncAutomaticSuspensions(playerId) {
    const playerEvents = D().events
      .filter(e => e.player_id === playerId && (e.type === "amarelo" || e.type === "vermelho"))
      .sort((a, b) => {
        const ma = Store.get("matches", a.match_id), mb = Store.get("matches", b.match_id);
        return String(ma?.date || "").localeCompare(String(mb?.date || "")) ||
          (int(ma?.round) - int(mb?.round)) || (int(a.minute) - int(b.minute)) ||
          String(a.id).localeCompare(String(b.id));
      });
    const triggers = [];
    let yellows = 0;
    for (const ev of playerEvents) {
      if (ev.type === "vermelho") triggers.push({ event_id: ev.id, reason: "Cartão vermelho", games: 1 });
      if (ev.type === "amarelo") {
        yellows++;
        if (yellows % 2 === 0) triggers.push({ event_id: ev.id, reason: "2 cartões amarelos acumulados", games: 1 });
      }
    }
    const wanted = new Set(triggers.map(t => t.event_id));
    for (const s of D().suspensions.filter(s => s.automatic && s.player_id === playerId)) {
      if (!wanted.has(s.event_id)) await Store.remove("suspensions", s.id);
    }
    for (const t of triggers) {
      const exists = D().suspensions.some(s => s.automatic && s.event_id === t.event_id);
      if (!exists) await Store.add("suspensions", {
        player_id: playerId, reason: t.reason, games: t.games, active: true,
        automatic: true, event_id: t.event_id
      });
    }
  }

  /* Overlay moderno compartilhado pelas ações do painel. */
  const showLoading = async (title, message) => {
    document.getElementById("admin-loading-overlay")?.remove();
    if (!document.getElementById("admin-loading-style")) {
      const style = document.createElement("style");
      style.id = "admin-loading-style";
      style.textContent = `
        @keyframes adminLoadingSpin{to{transform:rotate(360deg)}}
        @keyframes adminLoadingPulse{0%,100%{opacity:.45;transform:scale(.86)}50%{opacity:1;transform:scale(1)}}
        @keyframes adminLoadingIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
        #admin-loading-overlay{font-family:inherit}
        #admin-loading-overlay .loading-card{animation:adminLoadingIn .24s ease-out}
        #admin-loading-overlay .loading-dot{animation:adminLoadingPulse 1s ease-in-out infinite}
        #admin-loading-overlay .loading-dot:nth-child(2){animation-delay:.15s}
        #admin-loading-overlay .loading-dot:nth-child(3){animation-delay:.3s}
        @media(prefers-reduced-motion:reduce){#admin-loading-overlay *{animation:none!important}}
      `;
      document.head.appendChild(style);
    }
    const overlay = document.createElement("div");
    overlay.id = "admin-loading-overlay";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:22px;background:rgba(3,12,8,.78);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);";
    overlay.innerHTML = `
      <div class="loading-card" style="width:min(390px,100%);padding:32px 28px 26px;border:1px solid rgba(74,222,128,.22);border-radius:24px;background:linear-gradient(145deg,#172b20 0%,#0e1b14 100%);color:#f4fff7;text-align:center;box-shadow:0 28px 90px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06)">
        <div style="position:relative;width:74px;height:74px;margin:0 auto 22px;display:grid;place-items:center">
          <div style="position:absolute;inset:0;border:3px solid rgba(74,222,128,.13);border-top-color:#22c55e;border-right-color:#86efac;border-radius:50%;animation:adminLoadingSpin .9s linear infinite"></div>
          <img src="assets/Emblema%20Copa%20Santa%20Luzia%20em%20PNG%20transparente.png" alt="Escudo da Copa Santa Luzia" style="width:48px;height:54px;object-fit:contain;filter:drop-shadow(0 5px 12px rgba(34,197,94,.3))" />
        </div>
        <div style="font-size:19px;font-weight:750;letter-spacing:-.02em;margin-bottom:9px">${title}</div>
        <div style="font-size:13px;line-height:1.6;color:#b8cabe;max-width:290px;margin:0 auto">${message}</div>
        <div style="display:flex;justify-content:center;gap:6px;margin:21px 0 13px">
          <span class="loading-dot" style="width:6px;height:6px;border-radius:50%;background:#4ade80"></span>
          <span class="loading-dot" style="width:6px;height:6px;border-radius:50%;background:#4ade80"></span>
          <span class="loading-dot" style="width:6px;height:6px;border-radius:50%;background:#4ade80"></span>
        </div>
        <div style="font-size:11px;color:#82a18d">Aguarde enquanto salvamos as alterações</div>
      </div>`;
    document.body.appendChild(overlay);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };
  const hideLoading = () => document.getElementById("admin-loading-overlay")?.remove();

  async function advanceKnockoutAfterResult(match) {
    if (!Stats.isKO(match) || match.status !== "concluido" || !Stats.winnerOf(match)) return false;
    const tournament = T();
    const phaseNo = Number(match.phase_no || 1);
    const phaseMatches = D().matches.filter(x => Stats.isKO(x) && Number(x.phase_no || 1) === phaseNo);
    if (!phaseMatches.length) return false;

    if (phaseNo === 1 && tournament.ko_byes?.length) {
      const winner = Stats.winnerOf(phaseMatches[0]);
      const byeId = tournament.ko_byes[0];
      const nextRound = D().matches.filter(x => Stats.isKO(x) && Number(x.phase_no) === 2)
        .sort((a, b) => Number(a.bracket_order ?? 999999) - Number(b.bracket_order ?? 999999));
      if (!winner || !byeId || winner === byeId) {
        throw new Error("Não foi possível identificar o vencedor da repescagem ou a vaga direta.");
      }
      const alreadyPlaced = nextRound.some(x =>
        (x.home_id === byeId && x.away_id === winner) || (x.home_id === winner && x.away_id === byeId)
      );
      if (!alreadyPlaced) {
        const occupiedIds = nextRound.flatMap(x => [x.home_id, x.away_id]).filter(Boolean);
        if (occupiedIds.includes(byeId) || occupiedIds.includes(winner)) {
          throw new Error("A vaga da repescagem ou o vencedor já está em outro confronto das oitavas. Revise a chave.");
        }
        const emptySlot = nextRound.find(x => !x.home_id || !x.away_id);
        if (emptySlot) {
          await Store.update("matches", emptySlot.id, { home_id: byeId, away_id: winner, phase: "Oitavas de final", bracket_order: emptySlot.bracket_order ?? 7 });
        } else if (nextRound.length === 7) {
          await Store.add("matches", Tournament.baseMatch({ stage: "mata-mata", grp: "", phase: "Oitavas de final", phase_no: 2, round: 2, bracket_order: 7, home_id: byeId, away_id: winner }));
        } else {
          throw new Error("Não foi encontrada uma vaga livre nas oitavas para receber o vencedor da repescagem.");
        }
      }
      await Store.saveTournament({ ko_byes: [] });
      toast("Repescagem concluída: vencedor avançou para as oitavas.");
      return true;
    }

    const nextPhaseNo = phaseNo + 1;
    // A ordem dos jogos define os encaixes da chave: vencedores dos jogos 1 e 2,
    // 3 e 4, etc. Completa somente os confrontos ausentes, sem duplicar os já gravados.
    const orderedMatches = [...phaseMatches].sort((a, b) =>
      Number(a.bracket_order ?? 999999) - Number(b.bracket_order ?? 999999) ||
      String(a.date || "").localeCompare(String(b.date || "")) || String(a.id).localeCompare(String(b.id))
    );
    for (let i = 0; i < orderedMatches.length; i++) {
      if (orderedMatches[i].bracket_order == null) {
        orderedMatches[i] = await Store.update("matches", orderedMatches[i].id, { bracket_order: i });
      }
    }
    const winners = orderedMatches.map(m => m.status === "concluido" ? Stats.winnerOf(m) : null);
    if (winners.filter(Boolean).length < 2) return false;
    const qualified = winners.filter(Boolean);
    if (new Set(qualified).size !== qualified.length) {
      throw new Error("Há clube repetido entre os vencedores desta fase. O próximo confronto não foi criado para evitar duplicações.");
    }
    const pairs = [];
    for (let i = 0; i < winners.length; i += 2) {
      if (winners[i] && winners[i + 1]) pairs.push([winners[i], winners[i + 1]]);
    }
    if (!pairs.length) return false;
    const phase = ({ 2: "Oitavas de final", 3: "Quartas de final", 4: "Semifinais", 5: "Final" }[nextPhaseNo] || Tournament.phaseLabel(winners.length));
    const nextMatches = D().matches.filter(x => Stats.isKO(x) && Number(x.phase_no) === nextPhaseNo);
    const missingPairs = pairs.filter(([home, away]) => !nextMatches.some(x =>
      (x.home_id === home && x.away_id === away) || (x.home_id === away && x.away_id === home)
    ));
    if (missingPairs.length) {
      const existingOrders = new Set(nextMatches.map(x => Number(x.bracket_order)).filter(Number.isFinite));
      const newMatches = missingPairs.map(([home_id, away_id], index) => ({
        ...Tournament.koMatches([[home_id, away_id]], { phase, phase_no: nextPhaseNo, round: nextPhaseNo })[0],
        bracket_order: pairs.findIndex(pair => pair[0] === home_id && pair[1] === away_id),
      }));
      await Store.addMany("matches", newMatches);
    }
    if (missingPairs.length) toast(`${phase}: confronto(s) dos classificados atualizado(s) na chave.`);
    return missingPairs.length > 0;
  }

  const handlers = {
    async format(f) {
      await Store.saveTournament({ format: f.format, advance: int(f.advance) || 2, legs: f.legs || "ida" });
      toast("Formato salvo.");
    },
    async "quick-plan"(f) {
      const t = T(), teams = D().teams;
      const validation = Tournament.validateGroups(teams, 4);
      if (!validation.ok) throw new Error(validation.msg);
      if (!f.start) throw new Error("Informe a data inicial da programação.");
      const existing = D().matches.length;
      if (existing && !confirm(`Já existem ${existing} partidas cadastradas. O novo planejamento substituirá as partidas e eventos associados. Clubes e jogadores serão preservados. Continuar?`)) return;
      await showLoading("Planejando campeonato", "Sorteando os grupos e organizando todos os jogos aos domingos.");
      try {
      const oldMatchIds = new Set(D().matches.map(m => m.id));
      const oldEventIds = new Set(D().events.filter(e => oldMatchIds.has(e.match_id)).map(e => e.id));
      for (const suspension of [...D().suspensions]) {
        if (suspension.automatic && oldEventIds.has(suspension.event_id)) await Store.remove("suspensions", suspension.id);
      }
      for (const m of [...D().matches]) await Store.removeMatch(m.id);
      const map = Tournament.drawGroups(teams.map(x => x.id), 4);
      for (const club of teams) await Store.update("teams", club.id, { grp: map[club.id] });
      const matches = Tournament.groupMatches(D().teams, { legs: t.legs, start: f.start, intervalDays: 7 });
      await Store.addMany("matches", matches);
      await Store.saveTournament({ ko_byes: [] });
      const groups = Math.ceil(teams.length / 4), qualified = groups * t.advance;
      const bracket = 2 ** Math.ceil(Math.log2(qualified)), byes = bracket - qualified;
      toast(`Planejamento concluído: ${groups} grupos, ${matches.length} jogos e ${qualified} classificados. ${byes ? byes + " clube(s) terão folga na etapa preliminar do mata-mata." : "Chaveamento sem folgas."}`);
      } finally { hideLoading(); }
    },
    async "gen-group-matches"(f) {
      const t = T(), v = Tournament.validateGroups(D().teams, 4);
      if (!v.ok) throw new Error(v.msg);
      if (!f.start) throw new Error("Informe a data inicial da programação.");
      const existing = D().matches.filter(m => !Stats.isKO(m));
      if (existing.length && !confirm(`Já existem ${existing.length} jogos da fase de grupos. Sortear de novo apaga esses jogos e seus gols/cartões. Continuar?`)) return;
      await showLoading("Sorteando jogos", "Montando a tabela e distribuindo as partidas com descanso entre domingos.");
      try {
      await deleteGroupMatches();
      const ms = Tournament.groupMatches(D().teams, { legs: t.legs, start: f.start, intervalDays: 7 });
      await Store.addMany("matches", ms);
      toast(`${ms.length} jogos sorteados em ${Math.max(...ms.map(m => m.round))} rodada(s).`);
      } finally { hideLoading(); }
    },
    async "ko-first"(f) {
      const t = T(); let q2, fromGroups = false;
      const groupNames = [...new Set(D().teams.map(x => x.grp).filter(Boolean))];
      const isTwentyFormat = D().teams.length === 20 && groupNames.length === 5 &&
        groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
      const isFourFormat = D().teams.length === 16 && groupNames.length === 4 && groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4);
      const advanceCount = isTwentyFormat ? 3 : isFourFormat ? 2 : t.advance;
      if (t.format === "grupos") {
        fromGroups = true;
        q2 = Stats.qualifiers(D(), rules, t.tiebreakers, advanceCount).map(x => ({ id: x.team.id, name: x.team.name, grp: x.group, rank: x.pos, p: x.p, v: x.v, sg: x.sg, gp: x.gp, reds: x.reds, yellows: x.yellows, criteria: t.tiebreakers }));
      } else q2 = D().teams.map(x => ({ id: x.id, grp: "", rank: 1, p: 0, sg: 0, gp: 0 }));
      if (q2.length < 2) throw new Error("São necessários ao menos 2 clubes classificados.");
      await showLoading("Criando chaveamento", "Calculando a classificação geral e montando os confrontos do mata-mata.");
      try {
      const isTwenty = fromGroups && D().teams.length === 20 && groupNames.length === 5 &&
        groupNames.every(g => D().teams.filter(x => x.grp === g).length === 4) && q2.length === 15;
      let r;
      if (isTwenty) {
        const compare = (a, b) => {
          if (b.p !== a.p) return b.p - a.p;
          const metrics = { wins: x => Number(x.v) || 0, goal_diff: x => Number(x.sg) || 0, goals_for: x => Number(x.gp) || 0, fair_play: x => -((Number(x.reds) || 0) * 100 + (Number(x.yellows) || 0)) };
          for (const key of (Array.isArray(t.tiebreakers) ? t.tiebreakers : [])) if (metrics[key]) { const diff = metrics[key](b) - metrics[key](a); if (diff) return diff; }
          return String(a.name || a.id).localeCompare(String(b.name || b.id), "pt-BR");
        };
        q2.sort(compare);
        const fourths = Stats.standingsByGroup(D(), rules, t.tiebreakers).map(g => {
          const row = g.rows.find(x => x.pos === 4);
          return row ? { id: row.team.id, name: row.team.name, grp: g.group, p: row.p, v: row.v, sg: row.sg, gp: row.gp, reds: row.reds, yellows: row.yellows } : null;
        }).filter(Boolean).sort(compare).slice(0, 2);
        if (fourths.length !== 2) throw new Error("Não foi possível identificar os dois melhores quartos colocados.");
        const groupById = Object.fromEntries(D().teams.map(club => [club.id, club.grp || ""]));
        const directIds = q2.map(x => x.id);
        const directPairs = Tournament.koNextRound(directIds, true, groupById, t.avoid_same_group_until_final !== false);
        const pairedIds = new Set(directPairs.flat());
        const waitingId = directIds.find(id => !pairedIds.has(id));
        if (!waitingId || directPairs.length !== 7) throw new Error("Não foi possível montar as sete partidas e a vaga pendente das oitavas.");
        r = { pairs: [[fourths[0].id, fourths[1].id]], byes: [waitingId], size: 16, directPairs };
      } else {
        r = Tournament.koFirstRound(q2, fromGroups, t.ko_rule || "cross_groups");
      }
      const firstLabel = isTwenty ? "Repescagem · disputa pela 16ª vaga" : r.byes.length ? `Fase preliminar · ${r.pairs.length} confrontos` : Tournament.phaseLabel(r.size);
      const ms = Tournament.koMatches(r.pairs, { phase: firstLabel, phase_no: 1, round: 1 })
        .map((m, i) => ({ ...m, date: stamp(f.start, i) }));
      await Store.addMany("matches", ms);
      if (isTwenty) {
        const roundMatches = Tournament.koMatches(r.directPairs, { phase: "Oitavas de final", phase_no: 2, round: 2 });
        await Store.addMany("matches", roundMatches);
      }
      await Store.saveTournament({ ko_byes: r.byes });
      toast(isTwenty ? "Chave das oitavas criada. Sete jogos estão definidos e uma vaga aguarda o vencedor da repescagem." : `${firstLabel} gerada. ${r.byes.length ? r.byes.length + " clube(s) avançam direto à " + Tournament.phaseLabel(r.size / 2).toLowerCase() + "." : ""}`);
      } finally { hideLoading(); }
    },
    async "ko-plan"(f) {
      await Store.saveTournament({ ko_rule: f.ko_rule === "ranking" ? "ranking" : "cross_groups", avoid_same_group_until_final: f.avoid_same_group_until_final === "true" });
      toast("Planejamento das fases salvo.");
    },
    async "ko-next"(f) {
      const t = T(), phases = Stats.koPhases(D()), last = phases[phases.length - 1];
      const ordered = [...last.matches].sort((a, b) =>
        Number(a.bracket_order ?? 999999) - Number(b.bracket_order ?? 999999) ||
        String(a.date || "").localeCompare(String(b.date || "")) || String(a.id).localeCompare(String(b.id))
      );
      const winners = ordered.map(Stats.winnerOf);
      if (!winners.every(Boolean)) throw new Error("Conclua todos os jogos da fase atual.");
      const byes = last.no === 1 ? t.ko_byes : [];
      const parts = [...byes, ...winners];
      if (parts.length < 2) throw new Error("Não há clubes suficientes para uma nova fase.");
      const pairs = [];
      for (let i = 0; i < parts.length; i += 2) if (parts[i + 1]) pairs.push([parts[i], parts[i + 1]]);
      const ms = Tournament.koMatches(pairs, { phase: Tournament.phaseLabel(parts.length), phase_no: last.no + 1, round: last.no + 1 })
        .map((m, i) => ({ ...m, date: stamp(f.start, i) }));
      await Store.addMany("matches", ms);
      if (byes.length) await Store.saveTournament({ ko_byes: [] });
      toast(`${Tournament.phaseLabel(parts.length)} gerada.`);
    },
    async team(f) {
      if (!f.name.trim()) throw new Error("Informe o nome do clube.");
      if (D().teams.some(t => norm(t.name) === norm(f.name) && t.id !== f.id)) throw new Error("Já existe um clube com esse nome.");
      const data = { name: f.name.trim(), short: (f.short || f.name.slice(0, 3)).toUpperCase(), grp: (f.grp || "").trim().toUpperCase() };
      f.id ? await Store.update("teams", f.id, data) : await Store.add("teams", data);
      toast("Clube salvo."); closeDialog();
    },
    async player(f) {
      const cpf = normalizeDocument(f.cpf);
      if (!f.team_id || !f.name.trim()) throw new Error("Informe clube e nome.");
      if (!cpf) throw new Error("Informe o CPF ou RG do jogador.");
      if (documentType(cpf) === "CPF" && !Cpf.valid(cpf)) throw new Error("CPF inválido. Confira os 11 dígitos.");
      if (documentType(cpf) === "RG" && !/^[0-9A-Z]{5,14}$/.test(cpf)) throw new Error("RG inválido. Informe de 5 a 14 caracteres alfanuméricos.");
      const dup = D().players.find(p => normalizeDocument(p.cpf) === cpf && p.id !== f.id);
      if (dup) throw new Error(`Este documento já está cadastrado para "${team(dup.team_id)?.name || "?"}" (${dup.name}). Não é permitido repetir o documento em outro cadastro.`);
      const data = { team_id: f.team_id, name: f.name.trim(), cpf };
      f.id ? await Store.update("players", f.id, data) : await Store.add("players", data);
      toast("Jogador salvo."); closeDialog();
    },
    async match(f) {
      const t = T(), round = int(f.round);
      if (!f.home_id || !f.away_id) throw new Error("Escolha os dois clubes.");
      if (f.home_id === f.away_id) throw new Error("Mandante e visitante devem ser diferentes.");
      if (!round || round < 1) throw new Error("Informe a rodada.");
      const h = team(f.home_id), a = team(f.away_id);
      if (h.grp && a.grp && h.grp !== a.grp) throw new Error(`Na fase de grupos os clubes precisam ser do mesmo grupo (${h.name}: ${h.grp}, ${a.name}: ${a.grp}).`);
      const same = D().matches.filter(m => !Stats.isKO(m) && [m.home_id, m.away_id].includes(f.home_id) && [m.home_id, m.away_id].includes(f.away_id));
      if (same.length >= (t.legs === "ida-volta" ? 2 : 1)) throw new Error(`${h.name} e ${a.name} já se enfrentam na rodada ${same[0].round}. ${t.legs === "ida" ? "O campeonato está em modo só ida." : "Já há ida e volta."}`);
      const draft = { id: "_", home_id: f.home_id, away_id: f.away_id, stage: "grupos" };
      if (roundConflict(draft, round)) throw new Error(`Um dos clubes já joga na rodada ${round}.`);
      await Store.add("matches", Tournament.baseMatch({ grp: h.grp && h.grp === a.grp ? h.grp : "", round, date: f.date || null, home_id: f.home_id, away_id: f.away_id }));
      toast("Jogo criado.");
    },
    async matchinfo(f) {
      const m = Store.get("matches", f.id), patch = { date: f.date || null, notes: (f.notes || "").trim() };
      if (!Stats.isKO(m) && f.round != null) {
        const r = int(f.round);
        if (!r || r < 1) throw new Error("Informe uma rodada válida.");
        if (roundConflict(m, r)) throw new Error(`Um dos clubes já joga na rodada ${r}.`);
        patch.round = r;
      }
      if (f.home_pen !== undefined) { patch.home_pen = int(f.home_pen); patch.away_pen = int(f.away_pen); }
      await Store.update("matches", f.id, patch);
      const updated = Store.get("matches", f.id);
      if (Stats.isKO(updated) && updated.status === "concluido" && Stats.winnerOf(updated)) {
        const advanced = await advanceKnockoutAfterResult(updated);
        if (advanced) { render(); return; }
      }
      toast("Dados do jogo salvos."); matchDialog(f.id);
    },
    async event(f) {
      const p = player(f.player_id); if (!p) throw new Error("Escolha o jogador.");
      const m = Store.get("matches", f.match_id);
      if (p.team_id !== m.home_id && p.team_id !== m.away_id) throw new Error("O jogador não pertence a nenhum dos clubes desta partida.");
      const ev = await Store.add("events", { match_id: f.match_id, player_id: p.id, team_id: p.team_id, type: f.type, minute: int(f.minute) });
      if (f.type === "amarelo" || f.type === "vermelho") await syncAutomaticSuspensions(p.id);
      const beneficiary = Stats.benefitTeam(m, ev);
      if (beneficiary) {
        const key = beneficiary === m.home_id ? "home_score" : "away_score";
        await Store.update("matches", m.id, { [key]: (m[key] ?? 0) + 1 });
      }
      toast(f.type === "gol" || f.type === "gol_contra" ? "Gol registrado — placar atualizado." : "Cartão registrado."); matchDialog(f.match_id);
    },
    async suspension(f) {
      if (!f.player_id) throw new Error("Escolha o jogador.");
      await Store.add("suspensions", { player_id: f.player_id, reason: f.reason.trim(), games: int(f.games) || 1, active: true });
      toast("Suspensão registrada.");
    },
    async note(f) {
      await Store.add("notes", { title: f.title.trim(), text: f.text.trim(), created_at: new Date().toISOString() });
      toast("Observação publicada.");
    },
    async sponsor(f) {
      if (!f.name || !f.name.trim()) throw new Error("Informe o nome do patrocinador.");
      const uploadedLogo = (f.logo_url || "").trim() || null;
      const data = { name:f.name.trim(), tier:f.tier || "oficial", logo_url:uploadedLogo, website:(f.website || "").trim() || null, instagram:(f.instagram || "").trim() || null, whatsapp:(() => { const phone=sponsorWhatsappNumber(f.whatsapp); return phone ? "https://wa.me/"+phone : null; })(), description:(f.description || "").trim() || null, sort_order:int(f.sort_order) || 10, active:f.active === "true" };
      await Store.add("sponsors", data); toast("Patrocinador cadastrado.");
    },
    async "sponsor-edit"(f) {
      const uploadedLogo = (f.logo_url || "").trim() || null;
      const data = { name:f.name.trim(), tier:f.tier || "oficial", logo_url:uploadedLogo, website:(f.website || "").trim() || null, instagram:(f.instagram || "").trim() || null, whatsapp:(f.whatsapp || "").trim() || null, description:(f.description || "").trim() || null, sort_order:int(f.sort_order) || 10, active:f.active === "true" };
      await Store.update("sponsors", f.id, data); closeDialog(); toast("Patrocinador atualizado.");
    }
  };

  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("form[data-form]"); if (!form) return;
    e.preventDefault();
    try { await handlers[form.dataset.form](Object.fromEntries(new FormData(form))); render(); }
    catch (err) { toast(err.message || "Erro ao salvar", true); }
  });

  /* ============ Ações de clique ============ */
  const actions = {
    close: () => closeDialog(),
    "edit-team": (b) => openDialog(`<h2>Editar clube</h2>${teamForm(team(b.dataset.id))}`),
    "download-roster": async (b) => downloadRosterPdf(b.dataset.id),
    "logo-team": (b) => openTeamLogoEditor(b.dataset.id),
    "del-team": async (b) => {
      const t = team(b.dataset.id);
      if (confirm(`Excluir "${t.name}" e TODOS os seus jogadores, jogos e eventos?`)) { await Store.removeTeam(t.id); toast("Clube excluído."); }
    },
    "del-all-teams": async () => {
      const teams = [...D().teams];
      if (!teams.length) return;
      const playerCount = D().players.length;
      const matchCount = D().matches.length;
      if (!confirm(`ATENÇÃO: apagar os ${teams.length} clubes e todos os ${playerCount} jogadores, ${matchCount} jogos e seus eventos/suspensões vinculados? Patrocinadores e observações serão preservados.`)) return;
      if (prompt("Para confirmar definitivamente, digite APAGAR CLUBES:") !== "APAGAR CLUBES") {
        toast("Exclusão cancelada.");
        return;
      }
      await showLoading("Apagando clubes", "Removendo clubes e todos os registros esportivos vinculados.");
      try {
        for (const t of teams) await Store.removeTeam(t.id);
        filterTeam = "";
        q = "";
        toast("Todos os clubes e seus dados vinculados foram excluídos.");
      } finally { hideLoading(); }
    },
    "edit-player": (b) => openDialog(`<h2>Editar jogador</h2>${playerForm(player(b.dataset.id))}`),
    "del-player": async (b) => { if (confirm("Excluir este jogador?")) { await Store.removePlayer(b.dataset.id); toast("Jogador excluído."); } },
    "edit-match": (b) => matchDialog(b.dataset.id),
    "edit-sponsor": (b) => { const s=Store.get("sponsors",b.dataset.id); openDialog(`<h2>Editar patrocinador</h2><form data-form="sponsor-edit" style="display:grid;gap:12px"><input type="hidden" name="id" value="${s.id}"><div class="form-grid"><label>Nome<input name="name" required value="${esc(s.name)}"></label><label>Categoria<select name="tier"><option value="master" ${s.tier==="master"?"selected":""}>Master</option><option value="oficial" ${s.tier==="oficial"?"selected":""}>Oficial</option><option value="apoio" ${s.tier==="apoio"?"selected":""}>Apoiador</option></select></label>${sponsorLogoField(s.logo_url)}<label>Site<input name="website" type="url" value="${esc(s.website||"")}"></label><label>Instagram<input name="instagram" value="${esc(s.instagram||"")}"></label><label>WhatsApp<input name="whatsapp" type="tel" inputmode="numeric" autocomplete="tel" value="${esc(sponsorWhatsappInput(s.whatsapp))}" placeholder="(88) 99999-9999"></label><label>Ordem<input name="sort_order" type="number" value="${esc(s.sort_order??10)}"></label><label>Descrição<input name="description" value="${esc(s.description||"")}"></label></div><label><input type="checkbox" name="active" value="true" ${s.active!==false?"checked":""}> Exibir no site público</label><div class="row-actions"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button class="btn">Salvar alterações</button></div></form>`); },
    "del-sponsor": async (b) => { const s=Store.get("sponsors",b.dataset.id); if(confirm(`Excluir o patrocinador "${s.name}"?`)){await Store.remove("sponsors",s.id);toast("Patrocinador excluído.");} },
    "del-match": async (b) => { if (confirm("Excluir este jogo e seus eventos?")) { await Store.removeMatch(b.dataset.id); toast("Jogo excluído."); } },
    "reset-ko": async () => {
      if (!confirm("Apagar todo o mata-mata (jogos, gols e cartões dessa fase)? A fase de grupos não é alterada.")) return;
      for (const m of D().matches.filter(Stats.isKO)) await Store.removeMatch(m.id);
      await Store.saveTournament({ ko_byes: [] }); toast("Mata-mata apagado.");
    },
    "set-status": async (b) => {
      const m = Store.get("matches", b.dataset.id), s = b.dataset.status;
      if (m.status === s) return;
      const patch = { status: s };
      if (s === "nao_iniciado") {
        if ((m.home_score != null || D().events.some(e => e.match_id === m.id)) && !confirm("Voltar para “Não iniciado” apaga o placar (os gols e cartões lançados são mantidos). Continuar?")) return;
        Object.assign(patch, { home_score: null, away_score: null, home_pen: null, away_pen: null });
      } else if (m.home_score == null || m.away_score == null) {
        const sc = Stats.scoreFromEvents(m, D().events); patch.home_score = sc.home; patch.away_score = sc.away;
      }
      if (s === "concluido" && Stats.isKO(m) && !Stats.winnerOf({ ...m, ...patch }))
        throw new Error("No mata-mata o jogo não pode terminar empatado: informe os pênaltis em “Salvar dados do jogo”.");
      await Store.update("matches", m.id, patch);
      // Atualiza a janela imediatamente após persistir o status, inclusive se o
      // processamento automático da chave precisar exibir algum aviso.
      matchDialog(m.id);
      if (s === "concluido" && Stats.isKO(m)) {
        const advanced = await advanceKnockoutAfterResult(Store.get("matches", m.id));
        if (advanced) { closeDialog(); render(); return; }
      }
      toast("Status: " + UI.STATUS[s] + ".");
    },
    score: async (b) => {
      const m = Store.get("matches", b.dataset.id), key = b.dataset.side;
      await Store.update("matches", m.id, { [key]: Math.max(0, (m[key] ?? 0) + int(b.dataset.d)) }); matchDialog(m.id);
    },
    "del-event": async (b) => {
      const ev = Store.get("events", b.dataset.id), m = Store.get("matches", b.dataset.match);
      const beneficiary = Stats.benefitTeam(m, ev);
      await Store.remove("events", ev.id);
      if (ev.type === "amarelo" || ev.type === "vermelho") await syncAutomaticSuspensions(ev.player_id);
      if (beneficiary) {
        const key = beneficiary === m.home_id ? "home_score" : "away_score";
        await Store.update("matches", m.id, { [key]: Math.max(0, (m[key] ?? 0) - 1) });
      }
      matchDialog(m.id);
    },
    "tb-up": async (b) => moveTB(int(b.dataset.i), -1),
    "tb-down": async (b) => moveTB(int(b.dataset.i), 1),
    "tb-reset": async () => { await Store.saveTournament({ tiebreakers: [...Stats.DEFAULT_TB] }); toast("Ordem padrão restaurada."); },
    "draw-groups": async () => {
      const n = D().teams.length;
      if (n < 4 || n % 4) throw new Error(`Para grupos de 4 clubes o total deve ser múltiplo de 4 (você tem ${n}).`);
      const hasGM = D().matches.some(m => !Stats.isKO(m));
      if (hasGM && !confirm("Já existem jogos da fase de grupos. Sortear novos grupos apaga esses jogos (e gols/cartões). Continuar?")) return;
      await showLoading("Sorteando grupos", "Distribuindo os clubes nos grupos e atualizando a configuração do campeonato.");
      try {
        if (hasGM) await deleteGroupMatches();
        const map = Tournament.drawGroups(D().teams.map(t => t.id), 4);
        for (const t of D().teams) await Store.update("teams", t.id, { grp: map[t.id] });
        toast("Grupos sorteados. Agora sorteie os jogos (passo 4).");
      } finally { hideLoading(); }
    },
    "toggle-susp": async (b) => { const s = Store.get("suspensions", b.dataset.id); await Store.update("suspensions", s.id, { active: !s.active }); },
    "del-susp": async (b) => { await Store.remove("suspensions", b.dataset.id); },
    "del-note": async (b) => { if (confirm("Excluir esta observação?")) await Store.remove("notes", b.dataset.id); },
    "import-confirm": () => confirmImport(),
    "import-clear": () => { importRows = null; },
    "download-template": () => download("modelo-jogadores-atualizado.csv",
      "﻿Clube;Documento;Nome\r\nTigres FC;" + Cpf.format(Cpf.make(111222333)) + ";Carlos Silva\r\nTigres FC;" + Cpf.format(Cpf.make(444555666)) + ";Diego Souza\r\nÁguias United;" + Cpf.format(Cpf.make(777888999)) + ";Rafael Lima\r\n", "text/csv;charset=utf-8"),
    "export-players": () => download("jogadores.csv", "﻿Clube;Documento;Nome\r\n" +
      D().players.map(p => [team(p.team_id)?.name, p.cpf ? documentDisplay(p.cpf) : "", p.name].map(csvCell).join(";")).join("\r\n"), "text/csv;charset=utf-8"),
    "export-json": () => download("campeonato-backup-" + new Date().toISOString().slice(0, 10) + ".json", Store.exportJSON(), "application/json"),
    seed: async () => { if (confirm("Isso substitui os dados atuais pelos dados de exemplo. Continuar?")) { await Store.seedDemo(); toast("Dados de exemplo carregados."); } },
    "clear-all": async () => { if (confirm("Apagar TODOS os dados? Essa ação não pode ser desfeita.")) { await Store.clearAll(); toast("Dados apagados."); } }
  };

  async function moveTB(i, dir) {
    const arr = [...T().tiebreakers], j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    await Store.saveTournament({ tiebreakers: arr });
  }

  document.addEventListener("click", async (e) => {
    const g = e.target.closest("[data-goto]");
    if (g) { current = g.dataset.goto; render(); window.scrollTo({ top: 0 }); return; }
    const b = e.target.closest("[data-act]"); if (!b || !actions[b.dataset.act]) return;
    const action = b.dataset.act;
    const loadingActions = {
      "tb-up": ["Salvando critérios", "Atualizando a prioridade dos critérios de desempate."],
      "tb-down": ["Salvando critérios", "Atualizando a prioridade dos critérios de desempate."],
      "tb-reset": ["Restaurando critérios", "Aplicando a ordem padrão dos critérios de desempate."]
    };
    try {
      if (loadingActions[action]) await showLoading(...loadingActions[action]);
      await actions[action](b);
      render();
    } catch (err) { toast(err.message || "Erro", true); }
    finally { if (loadingActions[action]) hideLoading(); }
  });

  /* ============ Campos que salvam ao mudar ============ */
  document.addEventListener("change", async (e) => {
    const el = e.target;
    if (el.matches("[data-sponsor-logo-input]")) {
      const file = el.files && el.files[0], field = el.closest(".sponsor-logo-field");
      if (!file || !field) return;
      if (!file.type.startsWith("image/")) { el.value = ""; toast("Escolha um arquivo de imagem.", true); return; }
      if (file.size > 12 * 1024 * 1024) { el.value = ""; toast("A imagem deve ter no máximo 12 MB.", true); return; }
      const crop = field.querySelector("[data-sponsor-crop]"), canvas = field.querySelector("[data-sponsor-crop-canvas]");
      const zoomControl = field.querySelector("[data-sponsor-crop-zoom]"), preview = field.querySelector("[data-sponsor-logo-preview]");
      const hidden = field.querySelector("[data-sponsor-logo-value]"), ctx = canvas.getContext("2d");
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        crop.hidden = false; let zoom = 1, ox = 0, oy = 0, dragging = false, px = 0, py = 0;
        const size = 300, scale = () => Math.max(size / img.naturalWidth, size / img.naturalHeight);
        const dims = () => ({w:img.naturalWidth*scale()*zoom,h:img.naturalHeight*scale()*zoom});
        const clamp = () => { const d=dims(); ox=Math.max(-(d.w-size)/2,Math.min((d.w-size)/2,ox)); oy=Math.max(-(d.h-size)/2,Math.min((d.h-size)/2,oy)); };
        const draw = () => { clamp(); const d=dims(); ctx.clearRect(0,0,size,size); ctx.fillStyle="#101a14"; ctx.fillRect(0,0,size,size); ctx.drawImage(img,(size-d.w)/2+ox,(size-d.h)/2+oy,d.w,d.h); };
        const saveCrop = () => {
          const out=document.createElement("canvas"); out.width=out.height=1500; const o=out.getContext("2d"),d=dims(),ratio=5;
          o.drawImage(img,((size-d.w)/2+ox)*ratio,((size-d.h)/2+oy)*ratio,d.w*ratio,d.h*ratio);
          const data=out.toDataURL("image/webp",.88); hidden.value=data; preview.innerHTML="<img src='"+data+"' alt='Prévia do logotipo'>";
        };
        zoomControl.value="1"; zoomControl.oninput=()=>{zoom=Number(zoomControl.value);draw();};
        canvas.onpointerdown=e=>{dragging=true;px=e.clientX;py=e.clientY;canvas.setPointerCapture(e.pointerId);};
        canvas.onpointermove=e=>{if(!dragging)return;const factor=size/canvas.getBoundingClientRect().width;ox+=(e.clientX-px)*factor;oy+=(e.clientY-py)*factor;px=e.clientX;py=e.clientY;draw();};
        canvas.onpointerup=canvas.onpointercancel=()=>{dragging=false;};
        field.querySelector("[data-sponsor-crop-cancel]").onclick=()=>{crop.hidden=true;el.value="";URL.revokeObjectURL(url);};
        const apply=()=>{saveCrop();crop.hidden=true;URL.revokeObjectURL(url);};
        let applyButton=field.querySelector("[data-sponsor-crop-apply]");
        if(!applyButton){applyButton=document.createElement("button");applyButton.type="button";applyButton.className="btn sm";applyButton.dataset.sponsorCropApply="";applyButton.textContent="Aplicar recorte";field.querySelector("[data-sponsor-crop-cancel]").before(applyButton);}
        applyButton.onclick=apply; draw();
      };
      img.onerror=()=>{URL.revokeObjectURL(url);toast("Não foi possível abrir essa imagem.",true);}; img.src=url;
      return;
    }
    try {
      if (el.matches("[data-filter=team]")) { filterTeam = el.value; render(); }
      else if (el.matches("[data-filter=stage]")) { fStage = el.value; render(); }
      else if (el.matches("[data-filter=status]")) { fStatus = el.value; render(); }
      else if (el.name === "format" && el.type === "radio") {
        const form = el.closest("form");
        form.querySelectorAll(".choice").forEach(c => c.classList.toggle("sel", c.querySelector("input").checked));
        form.querySelectorAll(".only-groups").forEach(x => (x.hidden = el.value !== "grupos"));
      }
      else if (el.dataset.teamgrp) { await Store.update("teams", el.dataset.teamgrp, { grp: el.value }); render(); }
      else if (el.dataset.inline) {
        const m = Store.get("matches", el.dataset.id);
        if (el.dataset.inline === "date") { await Store.update("matches", m.id, { date: localDateTimeISO(el.value) }); toast("Data e hora salvas."); }
        else {
          const r = int(el.value);
          if (!r || r < 1) { render(); throw new Error("Informe uma rodada válida."); }
          if (roundConflict(m, r)) { render(); throw new Error(`Um dos clubes já joga na rodada ${r}.`); }
          await Store.update("matches", m.id, { round: r }); toast("Rodada alterada.");
        }
        render();
      }
      else if (el.id === "import-file" && el.files[0]) {
        importRows = buildPreview(await readSpreadsheet(el.files[0]));
        if (!importRows.length) { importRows = null; throw new Error("A planilha está vazia."); }
        render();
      }
      else if (el.id === "json-file" && el.files[0]) {
        if (!confirm("Restaurar o backup substitui todos os dados atuais. Continuar?")) return;
        await Store.importJSON(await el.files[0].text()); toast("Backup restaurado."); render();
      }
    } catch (err) { toast(err.message || "Erro", true); }
  });

  document.addEventListener("input", (e) => {
    if (!e.target.matches("[data-filter=q]")) return;
    q = e.target.value; render();
    const n = $("view").querySelector("[data-filter=q]");
    if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  });

  /* ============ Navegação e início ============ */
  function render() {
    $("tabs").innerHTML = TABS.map(([k, l]) => `<button class="tab ${k === current ? "active" : ""}" data-tab="${k}">${l}</button>`).join("");
    try { $("view").innerHTML = views[current](); }
    catch (err) {
      console.error("Erro ao abrir a seção " + current, err);
      $("view").innerHTML = "<div class='card'><h2>Não foi possível abrir esta página</h2><p class='muted'>Ocorreu um erro ao carregar os dados. Atualize a página e tente novamente.</p><p class='small muted'>" + esc(err?.message || "Erro desconhecido") + "</p></div>";
    }
  }
  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    current = b.dataset.tab; render();
  });
  $("logout-btn").onclick = () => { Auth.logout(); location.reload(); };

  async function showApp() {
    const s = Auth.session();
    $("login-screen").hidden = true; $("app").hidden = false;
    $("who-name").textContent = s.email || s.name;
    try { await Store.load(); render(); }
    catch (err) { $("view").innerHTML = empty("Não foi possível carregar os dados: " + err.message); }
  }

  $("app-name").textContent = CONFIG.appName;
  $("admin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    $("login-err").textContent = "";
    try {
      if (await Auth.adminLogin(f.username.trim(), f.password)) showApp();
      else $("login-err").textContent = "Não foi possível entrar. Confira seu e-mail e sua senha e tente novamente.";
    } catch (err) {
      $("login-err").textContent = err.message || "Não foi possível concluir o acesso. Tente novamente em instantes.";
    }
  });

  if (Auth.isAdmin()) showApp(); else $("login-screen").hidden = false;
})();
