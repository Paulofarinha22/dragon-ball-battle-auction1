const socket = io();
let myId = null;
let currentRoom = null;
let isHost = false;
let timerInterval = null;
let activeArena = null;
let arenaTimer = null;
let selectedTeamIndex = null;
let battleSpeed = 1;

const $ = id => document.getElementById(id);
const entry = $("entry"), game = $("game");
const nameInput = $("playerName");

socket.on("connect", () => { myId = socket.id; });

function showError(message, target = "entryError") {
  $(target).textContent = message || "";
}

function enterRoom(data) {
  currentRoom = data.state;
  $("roomCodeLabel").textContent = data.code;
  entry.classList.add("hidden");
  game.classList.remove("hidden");
  render(data.state);
}

function updateRoomModeDescription() {
  const descriptions = {
    dbz_classico: "Saiyajins, Freeza, Androides, Cell e Majin Boo.",
    gt: "Super Saiyajin 4, Baby, Super 17 e Dragões Malignos.",
    super: "Deuses, torneios universais, Zamasu, Broly e Super Hero."
  };
  $("roomModeDescription").textContent = descriptions[$("roomMode").value] || descriptions.dbz_classico;
}

$("roomMode").addEventListener("change", updateRoomModeDescription);
updateRoomModeDescription();

function createRoom() {
  showError("");
  socket.emit("room:create", { name: nameInput.value, mode: $("roomMode").value }, response => {
    if (!response?.ok) return showError(response?.error || "Não foi possível criar a sala.");
    enterRoom(response);
  });
}

function joinRoom() {
  showError("");
  socket.emit("room:join", { name: nameInput.value, code: $("roomCode").value }, response => {
    if (!response?.ok) return showError(response?.error || "Não foi possível entrar.");
    enterRoom(response);
  });
}

$("createBtn").addEventListener("click", createRoom);
$("joinBtn").addEventListener("click", joinRoom);
$("roomCode").addEventListener("keydown", event => { if (event.key === "Enter") joinRoom(); });
$("playerName").addEventListener("keydown", event => { if (event.key === "Enter") createRoom(); });

$("copyCodeBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("roomCodeLabel").textContent);
    $("copyCodeBtn").textContent = "COPIADO!";
    setTimeout(() => $("copyCodeBtn").textContent = "COPIAR CÓDIGO", 1400);
  } catch {
    $("copyCodeBtn").textContent = $("roomCodeLabel").textContent;
  }
});

$("startAuctionBtn").addEventListener("click", () => {
  socket.emit("auction:start", {}, response => {
    if (!response?.ok) showError(response?.error, "entryError");
  });
});

document.querySelectorAll("[data-increment]").forEach(button => {
  button.addEventListener("click", () => {
    showError("", "bidMessage");
    const increment = Number(button.dataset.increment);
    socket.emit("auction:bid", { increment }, response => {
      if (!response?.ok) showError(response?.error, "bidMessage");
    });
  });
});

$("passBtn").addEventListener("click", () => {
  showError("", "bidMessage");
  socket.emit("auction:pass", {}, response => {
    if (!response?.ok) showError(response?.error, "bidMessage");
  });
});

$("battleBtn").addEventListener("click", () => {
  socket.emit("battle:start", {}, response => {
    if (!response?.ok) showError(response?.error, "entryError");
  });
});
$("strategyOptions").addEventListener("click", event => {
  const button = event.target.closest("[data-strategy]");
  if (!button || button.disabled) return;
  socket.emit("strategy:set", { strategy: button.dataset.strategy }, response => {
    if (!response?.ok) showError(response?.error, "entryError");
  });
});
$("captainPicker").addEventListener("click", event => {
  const button = event.target.closest("[data-captain-id]");
  if (!button || button.disabled) return;
  socket.emit("captain:set", { characterId: button.dataset.captainId }, response => {
    if (!response?.ok) showError(response?.error, "entryError");
  });
});
$("teamPositionEditor").addEventListener("click", event => {
  const card = event.target.closest("[data-team-index]");
  if (!card || card.disabled) return;
  const index = Number(card.dataset.teamIndex);
  if (!Number.isInteger(index)) return;
  if (selectedTeamIndex === null) {
    selectedTeamIndex = index;
    renderTeamPositionEditor(currentRoom);
    return;
  }
  if (selectedTeamIndex === index) {
    selectedTeamIndex = null;
    renderTeamPositionEditor(currentRoom);
    return;
  }
  const fromIndex = selectedTeamIndex;
  selectedTeamIndex = null;
  $("teamPositionStatus").textContent = "Trocando os papéis do esquadrão...";
  socket.emit("team:swap", { fromIndex, toIndex: index }, response => {
    if (!response?.ok) {
      $("teamPositionStatus").textContent = response?.error || "Não foi possível trocar as posições.";
      return;
    }
    $("teamPositionStatus").textContent = "Posições atualizadas! Escolha outros dois personagens para trocar novamente.";
  });
});

socket.on("room:update", state => {
  if (!currentRoom) return;
  currentRoom = state;
  render(state);
});

$("returnMenuBtn").addEventListener("click", () => {
  const resetToMenu = () => {
    stopArenaAnimation();
    currentRoom = null;
    selectedTeamIndex = null;
    game.classList.add("hidden");
    entry.classList.remove("hidden");
    showError("");
    showError("", "entryError");
    nameInput.focus();
  };
  socket.emit("room:leave", {}, response => {
    if (!response?.ok) return showError(response?.error || "Não foi possível voltar ao menu.", "entryError");
    resetToMenu();
  });
});

socket.on("battle:arena:start", data => startArenaAnimation(data));
socket.on("battle:arena:end", event => finishArenaAnimation(event));

document.querySelectorAll("[data-battle-speed]").forEach(button => {
  button.addEventListener("click", () => {
    battleSpeed = Number(button.dataset.battleSpeed) === 2 ? 2 : 1;
    document.querySelectorAll("[data-battle-speed]").forEach(item => item.classList.toggle("selected", item === button));
    if (activeArena) {
      if (arenaTimer) clearTimeout(arenaTimer);
      scheduleArenaStep();
    }
  });
});

function render(state) {
  if (state.phase !== "auction" && timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  isHost = state.hostId === myId;
  $("roomCodeLabel").textContent = state.code;
  $("playerCount").textContent = `${state.players.length}/10`;
  $("catalogLabel").textContent = `${state.catalogSize || "—"} PERSONAGENS · ${state.catalogSource || "CATÁLOGO"}`;
  $("roomModeTitle").textContent = (state.modeLabel || "Dragon Ball Z Clássico").toUpperCase();
  $("roomModeInfo").textContent = state.modeDescription || "Elenco selecionado conforme a saga.";
  if (state.phase !== "strategy") selectedTeamIndex = null;

  const phases = {
    lobby: "SALA DE ESPERA",
    auction: "LEILÃO AO VIVO",
    intermission: "PRÓXIMO LEILÃO",
    strategy: "ESTRATÉGIA DA EQUIPE",
    battle: "LIGA EM ANDAMENTO",
    finished: "BATALHA FINALIZADA"
  };
  $("phaseLabel").textContent = state.phase === "battle" && state.battleFormat === "duelo"
    ? "DUELO EM ANDAMENTO"
    : (phases[state.phase] || state.phase.toUpperCase());

  $("playerList").innerHTML = state.players.map(player => `
    <div class="player-item">
      <div class="avatar">${escapeHtml(player.name.slice(0, 1).toUpperCase())}</div>
      <div><strong>${escapeHtml(player.name)}</strong><small>${player.credits} créditos · ${player.team.length}/5 guerreiros · ${player.skipsRemaining} passes</small></div>
      ${player.isHost ? '<span class="host">HOST</span>' : ""}
    </div>`).join("");

  $("sidePlayers").innerHTML = state.players.map(player => `
    <div class="side-player"><strong>${escapeHtml(player.name)}</strong><span>${player.credits} CR · ${escapeHtml(player.strategyLabel || "SEM ESTRATÉGIA")}</span></div>`).join("");
  $("activityLog").innerHTML = state.log.slice().reverse().map(line => `<p>${escapeHtml(line)}</p>`).join("");

  ["lobbyPanel", "auctionPanel", "intermissionPanel", "strategyPanel", "battlePanel", "resultPanel"].forEach(id => $(id).classList.add("hidden"));
  if (state.phase === "lobby") {
    $("lobbyPanel").classList.remove("hidden");
    $("startAuctionBtn").classList.toggle("hidden", !isHost);
    $("startAuctionBtn").disabled = state.players.length < 2;
    $("waitingHost").classList.toggle("hidden", isHost);
  } else if (state.phase === "auction") {
    $("auctionPanel").classList.remove("hidden");
    renderAuction(state);
  } else if (state.phase === "intermission") {
    $("intermissionPanel").classList.remove("hidden");
  } else if (state.phase === "strategy") {
    $("strategyPanel").classList.remove("hidden");
    renderStrategy(state);
  } else if (state.phase === "battle") {
    $("battlePanel").classList.remove("hidden");
    renderBattle(state);
  } else if (state.phase === "finished") {
    $("resultPanel").classList.remove("hidden");
    renderResult(state);
  }

  renderTeams(state);
}

function characterInitials(character) {
  return String(character?.name || "DB").split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "DB";
}

function characterPortraitMarkup(character, className, alt = "") {
  const src = character?.image || character?.fallbackImage || "";
  const fallback = character?.fallbackImage || "";
  const initials = characterInitials(character);
  if (!src) return `<span class="${className}-fallback">${escapeHtml(initials)}</span>`;
  return `<img class="${className}" src="${escapeAttribute(src)}" data-fallback-src="${escapeAttribute(fallback)}" alt="${escapeAttribute(alt)}" loading="lazy" decoding="async" onerror="if(!this.dataset.fallbackAttempted && this.dataset.fallbackSrc){this.dataset.fallbackAttempted='1';this.src=this.dataset.fallbackSrc;}else{this.hidden=true;this.nextElementSibling.hidden=false;}"><span class="${className}-fallback" hidden>${escapeHtml(initials)}</span>`;
}

function renderAuction(state) {
  const auction = state.auction;
  if (!auction) return;
  const character = auction.character;
  $("auctionProgress").textContent = `GUERREIRO ${state.auctionIndex}/${state.auctionTotal}`;
  $("characterName").textContent = character.name.toUpperCase();
  $("characterForm").textContent = character.form || "Guerreiro Z";
  $("characterRarity").textContent = (character.rarity || "GUERREIRO").toUpperCase();
  $("currentBid").textContent = auction.highestBidder ? auction.currentBid : "—";
  $("currentBidLabel").textContent = auction.highestBidder ? "LANCE ATUAL" : "AGUARDANDO PRIMEIRO LANCE";

  const image = $("auctionImage");
  const fallback = $("auctionImageFallback");
  fallback.hidden = Boolean(character.image || character.fallbackImage);
  image.hidden = !(character.image || character.fallbackImage);
  image.onerror = () => {
    if (!image.dataset.fallbackAttempted && character.fallbackImage && image.src !== character.fallbackImage) {
      image.dataset.fallbackAttempted = "1";
      image.src = character.fallbackImage;
      return;
    }
    image.hidden = true;
    fallback.hidden = false;
  };
  image.dataset.fallbackAttempted = "";
  if (character.image || character.fallbackImage) image.src = character.image || character.fallbackImage;
  else image.removeAttribute("src");
  image.alt = `Imagem de ${character.name}`;

  const stats = character.stats || {};
  $("auctionStats").innerHTML = [
    ["FOR", stats.forca], ["VEL", stats.velocidade], ["TEC", stats.tecnica],
    ["DEF", stats.defesa], ["ENE", stats.energia]
  ].map(([label, value]) => `<span><b>${label}</b>${Number(value) || "—"}</span>`).join("");

  const bidder = state.players.find(player => player.id === auction.highestBidder);
  $("highestBidder").textContent = auction.lastBidder === myId ? "Seu lance foi registrado. Aguarde outro jogador." : (bidder ? `Líder: ${bidder.name}` : "Nenhum lance ainda");
  const me = state.players.find(player => player.id === myId);
  const creditsToReserve = Math.max(0, 5 - (me?.team.length || 0) - 1);
  [1, 5, 10].forEach(increment => {
    const button = $(`bid${increment}Btn`);
    const nextBid = auction.currentBid + increment;
    button.disabled = !me || me.team.length >= 5 || me.credits < nextBid || (me.credits - nextBid < creditsToReserve) || auction.lastBidder === myId;
    button.innerHTML = `DAR LANCE <span>${auction.highestBidder ? `+${increment}` : increment} CR</span>`;
    button.title = auction.lastBidder === myId ? "Aguarde outro jogador dar um lance" : "Dar lance";
  });

  const votes = auction.passVotes || [];
  const hasVoted = votes.includes(myId);
  const canPass = Boolean(me && me.skipsRemaining > 0 && me.team.length < 5 && !auction.highestBidder);
  $("passBtn").disabled = !canPass;
  $("passBtn").textContent = hasVoted ? "RETIRAR MEU VOTO" : "PASSAR PERSONAGEM";
  $("passStatus").textContent = auction.highestBidder
    ? "Votação encerrada: já existe um lance."
    : `Votos para pular: ${auction.passVoteCount || 0}/${auction.passEligibleCount || 0} · Você tem ${me?.skipsRemaining ?? 0} passes.`;

  if (timerInterval) clearInterval(timerInterval);
  const updateTimer = () => {
    const seconds = Math.max(0, Math.ceil((auction.endsAt - Date.now()) / 1000));
    $("timer").textContent = seconds;
    $("timer").style.color = seconds <= 3 ? "#fb7185" : "#fff";
    $("timerHint").textContent = seconds <= 3 ? "Lance renova para 3 segundos!" : "Lance nos últimos 3s renova para 3s";
    if (seconds <= 0) [1, 5, 10].forEach(increment => { $(`bid${increment}Btn`).disabled = true; });
  };
  updateTimer();
  timerInterval = setInterval(updateTimer, 200);
}

function renderStrategy(state) {
  const me = state.players.find(player => player.id === myId);
  const choices = state.strategyChoices || {};
  const selected = me?.strategy || "";
  renderTeamPositionEditor(state);
  renderCaptainPicker(state);
  document.querySelectorAll(".strategy-option").forEach(button => {
    const key = button.dataset.strategy;
    const choice = choices[key];
    button.classList.toggle("selected", key === selected);
    button.disabled = !me;
    if (choice) {
      const description = button.querySelector("span");
      if (description) description.textContent = choice.description;
    }
  });
  const chosen = state.players.filter(player => player.strategy).length;
  const captainsChosen = state.players.filter(player => player.captainId && player.team.some(character => String(character.id) === String(player.captainId))).length;
  const allChosen = chosen === state.players.length && captainsChosen === state.players.length;
  const myCaptain = me?.team?.find(character => String(character.id) === String(me?.captainId));
  $("strategyStatus").textContent = `${selected ? `Estratégia: ${choices[selected]?.label || selected}.` : "Escolha sua estratégia."} ${myCaptain ? `Capitão: ${myCaptain.name}.` : "Escolha um capitão."} Estratégias ${chosen}/${state.players.length} · Capitães ${captainsChosen}/${state.players.length}.`;
  const canStartBattle = state.phase === "strategy" && isHost && allChosen;
  $("battleBtn").classList.toggle("hidden", !canStartBattle);
  $("battleBtn").disabled = !allChosen;
  $("waitingBattle").classList.toggle("hidden", state.phase !== "strategy" || canStartBattle);
  if (state.phase === "strategy" && !canStartBattle) {
    $("waitingBattle").textContent = isHost
      ? `Aguardando preparação: estratégia ${chosen}/${state.players.length} · capitão ${captainsChosen}/${state.players.length}.`
      : `Aguardando o anfitrião iniciar. Estratégias ${chosen}/${state.players.length} · capitães ${captainsChosen}/${state.players.length}.`;
  }
}

function renderCaptainPicker(state) {
  const me = state?.players?.find(player => player.id === myId);
  const team = me?.team || [];
  const selectedId = me?.captainId ? String(me.captainId) : "";
  if (!team.length) {
    $("captainPicker").innerHTML = '<p class="empty-team-label">Complete seu esquadrão para escolher o capitão.</p>';
    $("captainStatus").textContent = "O capitão recebe 8% de HP adicional e concede bônus enquanto permanecer em pé.";
    return;
  }
  $("captainPicker").innerHTML = team.map(character => `
    <button class="captain-card ${String(character.id) === selectedId ? "selected" : ""}" data-captain-id="${escapeAttribute(character.id)}" type="button" aria-pressed="${String(character.id) === selectedId}">
      <span class="captain-portrait">${characterPortraitMarkup(character, "captain-portrait-image", character.name)}</span>
      <span class="captain-copy"><strong>${escapeHtml(character.name)}</strong><small>${escapeHtml(character.form || "Forma base")}</small><em>${String(character.id) === selectedId ? "CAPITÃO ESCOLHIDO" : "ESCOLHER CAPITÃO"}</em></span>
      ${String(character.id) === selectedId ? '<span class="captain-check">✓</span>' : ""}
    </button>`).join("");
  const captain = team.find(character => String(character.id) === selectedId);
  $("captainStatus").textContent = captain
    ? `${captain.name} é o capitão. Recebe +8% de HP e concede +4% de ataque e defesa à equipe enquanto estiver vivo.`
    : "Escolha um dos cinco personagens para liderar seu esquadrão. O capitão recebe +8% de HP e concede +4% de ataque e defesa à equipe enquanto estiver vivo.";
}

function renderTeamPositionEditor(state) {
  const me = state?.players?.find(player => player.id === myId);
  const team = me?.team || [];
  if (!team.length) {
    $("teamPositionEditor").innerHTML = '<p class="empty-team-label">Seu esquadrão ainda não possui personagens.</p>';
    return;
  }
  if (selectedTeamIndex !== null && selectedTeamIndex >= team.length) selectedTeamIndex = null;
  const roleOrder = { defesa: 0, ataque: 1, movimentacao: 2, energia: 3, recuperacao: 4 };
  const lineup = team.map((character, index) => ({ ...character, teamIndex: Number.isInteger(character.teamIndex) ? character.teamIndex : index }))
    .sort((a, b) => (roleOrder[a.classKey] ?? 9) - (roleOrder[b.classKey] ?? 9));
  $("teamPositionEditor").innerHTML = lineup.map(character => `
    <button class="position-card ${selectedTeamIndex === character.teamIndex ? "selected" : ""}" data-team-index="${character.teamIndex}" type="button" aria-pressed="${selectedTeamIndex === character.teamIndex}">
      <span class="position-role">${escapeHtml(character.classLabel || "Reserva")}</span>
      <span class="position-portrait">${characterPortraitMarkup(character, "position-portrait-image", character.name)}</span>
      <strong>${escapeHtml(character.name)} ${String(state?.players?.find(player => player.id === myId)?.captainId || "") === String(character.id) ? '<b class="captain-inline-tag">CAPITÃO</b>' : ""}</strong>
      <small>${escapeHtml(character.form || "Forma base")}</small>
      <em>${selectedTeamIndex === character.teamIndex ? "SELECIONADO" : "TOCAR PARA SELECIONAR"}</em>
    </button>`).join("");
  if (selectedTeamIndex === null) {
    $("teamPositionStatus").textContent = "Toque em um personagem e depois em outro para trocar os papéis/posições.";
  }
}

function renderTeams(state) {
  $("teamPanelCount").textContent = `${state.players.length} ${state.players.length === 1 ? "EQUIPE" : "EQUIPES"}`;
  $("teamOverview").innerHTML = state.players.map(player => {
    const team = player.team || [];
    const portraits = team.map(character => `
      <div class="team-character ${String(player.captainId || "") === String(character.id) ? "is-captain" : ""}" title="${escapeHtml(character.name)} · ${escapeHtml(character.form || "")} · ${escapeHtml(character.classLabel || "Reserva")}${String(player.captainId || "") === String(character.id) ? " · CAPITÃO" : ""}" aria-label="${escapeAttribute(character.name)}">
        ${characterPortraitMarkup(character, "team-character-image", character.name)}
        ${String(player.captainId || "") === String(character.id) ? '<b class="mini-captain-mark">C</b>' : ""}
      </div>`).join("");
    const emptySlots = Array.from({ length: Math.max(0, 5 - team.length) }, () => '<div class="team-character empty-slot">+</div>').join("");
    return `
      <article class="team-card">
        <div class="team-card-head">
          <strong>${escapeHtml(player.name)} ${player.isHost ? '<em>HOST</em>' : ""}</strong>
          <span>${team.length}/5</span>
        </div>
        <div class="team-portraits">${portraits}${emptySlots}</div>
        <div class="team-card-foot"><span>ESTRATÉGIA <b>${escapeHtml(player.strategyLabel || "—")}</b></span><span>${player.credits} CR</span></div>
        ${player.captainId ? `<div class="team-captain-line">CAPITÃO · ${escapeHtml(team.find(character => String(character.id) === String(player.captainId))?.name || "—")}</div>` : ""}
        ${team.length ? `<div class="team-name-list">${team.map(character => `<span><b>${escapeHtml(character.classLabel || "Reserva")}</b> · ${escapeHtml(character.name)}</span>`).join("")}</div>` : '<div class="empty-team-label">Aguardando personagens no leilão</div>'}
      </article>`;
  }).join("");

  if (state.phase !== "strategy") {
    $("battleBtn").classList.add("hidden");
    $("waitingBattle").classList.add("hidden");
  }
  if (state.phase === "battle" || state.phase === "finished") $("waitingBattle").classList.add("hidden");
}

function renderBattle(state) {
  const progress = state.battleProgress || { completed: 0, current: 0, total: 0, format: state.battleFormat };
  const percent = progress.total ? (progress.completed / progress.total) * 100 : 0;
  $("battleProgressBar").style.width = `${percent}%`;
  const isLeague = progress.format === "liga";
  const groupRounds = Math.max(1, (progress.totalRounds || 2) - 1);
  if (!isLeague) {
    $("battleProgressText").textContent = `DUELO 1×1 · CONFRONTO ${progress.completed}/${progress.total} · AUTO-BATALHA 5 × 5.`;
  } else if (progress.stage === "final") {
    $("battleProgressText").textContent = `FINAL · RODADA ${progress.roundNumber}/${progress.totalRounds} · DECISÃO ENTRE OS DOIS MELHORES DA LIGA.`;
  } else {
    const bye = progress.byeName ? ` · FOLGA: ${progress.byeName}` : "";
    $("battleProgressText").textContent = `LIGA · RODADA ${progress.roundNumber}/${groupRounds} · PARTIDA ${progress.matchInRound}/${progress.matchesInRound} · CONFRONTO ${progress.completed}/${progress.total}${bye}.`;
  }

  $("leagueStandingsPanel").classList.toggle("hidden", !isLeague);
  if (isLeague) {
    const rows = state.battleStandings || [];
    $("leagueStandingsBody").innerHTML = rows.length ? rows.map(player => `
      <tr class="${player.position <= 2 ? "is-qualified" : ""}">
        <td>${player.position}º</td>
        <td><strong>${escapeHtml(player.name)}</strong>${player.position <= 2 ? '<small class="qualified-tag">NA ZONA DA FINAL</small>' : ""}</td>
        <td>${player.matches}</td><td>${player.wins}</td><td>${player.draws}</td><td>${player.losses}</td><td><b>${player.points}</b></td>
      </tr>`).join("") : '<tr><td colspan="7">Aguardando a primeira rodada...</td></tr>';
    $("leagueStandingsNote").textContent = progress.stage === "final"
      ? "Final em andamento: os dois primeiros colocados disputam o título."
      : "Os dois primeiros colocados avançam para a final. Desempates: pontos por jogo, vitórias, saldo de eliminações e força do elenco.";
  }

  const events = state.battleLog || [];
  $("battleFeed").innerHTML = events.length ? events.slice().reverse().map(event => `
    <article class="battle-event">
      <span>${event.stage === "final" ? "GRANDE FINAL" : event.stage === "liga" ? `LIGA · RODADA ${event.roundNumber}` : "DUELO"} · CONFRONTO ${event.matchNumber}</span>
      <strong>${escapeHtml(event.text)}</strong>
      <small>${escapeHtml(event.detail || "")}</small>
      <b class="battle-event-score">${escapeHtml(event.score || "")}</b>
    </article>`).join("") : '<div class="battle-placeholder">⚡ A arena está se preparando. Os esquadrões entram em campo com técnicas e funções próprias.</div>';
}

function renderResult(state) {
  const results = state.result || [];
  const winner = results[0];
  const isLeague = state.battleFormat === "liga";
  $("winnerName").textContent = winner ? winner.name.toUpperCase() : "SEM VENCEDOR";
  $("winnerSummary").textContent = winner
    ? (isLeague ? `CAMPEÃO · ${winner.points} PONTOS NA LIGA · ${winner.wins} VITÓRIAS` : `${winner.wins} VITÓRIAS · ${winner.points} PONTOS`)
    : "SEM RESULTADO";
  $("resultList").innerHTML = results.map(player => `
    <div class="result-row ${player.champion ? "is-champion" : player.finalist ? "is-finalist" : ""}">
      <span><b>${player.position}º</b> ${escapeHtml(player.name)}<small class="result-status">${player.champion ? "CAMPEÃO" : player.finalist ? "FINALISTA" : isLeague ? `LIGA: ${player.leaguePosition}º` : "PARTICIPANTE"}</small></span>
      <strong>${player.wins}V · ${player.draws || 0}E · ${player.losses}D</strong>
      <small>${player.points} pts · ${player.matches || 0} jogos</small>
    </div>`).join("");
}

function combatTraitLabel(trait) {
  const labels = {
    instinto: "Instinto Superior", guardiao: "Guardião", potencial: "Potencial",
    android: "Energia Infinita", regeneracao: "Regeneração Majin", namekuseijin: "Regeneração Namekuseijin",
    saiyajin: "Adaptação Saiyajin", assassino: "Assassino Temporal", anjo: "Técnica Angelical",
    destruidor: "Poder de Destruição", fusao: "Guerreiro Fundido", adaptacao: "Adaptação",
    curandeiro: "Curandeiro", guerreiro: "Combatente"
  };
  return labels[trait] || "Combatente";
}

function renderBattleFighter(fighter, side, index) {
  const hp = Math.max(0, Number(fighter.hp) || Number(fighter.maxHp) || 1);
  const maxHp = Math.max(1, Number(fighter.maxHp) || hp);
  const percent = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  return `
    <article class="battle-fighter-card" data-side="${side}" data-fighter-id="${escapeAttribute(fighter.id)}">
      <div class="battle-fighter-portrait ${fighter.isCaptain ? "is-captain" : ""}">
        ${characterPortraitMarkup(fighter, "battle-fighter-image", fighter.name)}
        ${fighter.isCaptain ? '<b class="battle-captain-mark">CAPITÃO</b>' : ""}
      </div>
      <div class="battle-fighter-info">
        <div class="battle-fighter-heading"><strong>${escapeHtml(fighter.name)}</strong><span class="battle-fighter-state">PRONTO</span></div>
        <small>${escapeHtml(fighter.form || "Forma base")} · ${escapeHtml(fighter.classLabel || "Guerreiro")} · ${escapeHtml(combatTraitLabel(fighter.trait))}</small>
        <div class="battle-hp-line"><span>HP</span><b data-hp-value>${Math.round(hp).toLocaleString("pt-BR")} / ${Math.round(maxHp).toLocaleString("pt-BR")}</b></div>
        <div class="battle-hp-track"><i data-hp-bar style="width:${percent}%"></i></div>
        <div class="battle-fighter-skill">TÉCNICA <b>${escapeHtml(fighter.signatureMove || "Rajada de Ki")}</b></div>
      </div>
    </article>`;
}

function renderBattleSide(elementId, side, sideIndex) {
  $(elementId).innerHTML = (side.team || []).map((fighter, index) => renderBattleFighter(fighter, sideIndex, index)).join("") || '<p class="battle-empty-side">Sem combatentes.</p>';
}

function updateBattleFighterHp(side, id, hp, maxHp, stateLabel = "") {
  const card = [...document.querySelectorAll(".battle-fighter-card")].find(item => Number(item.dataset.side) === Number(side) && item.dataset.fighterId === String(id));
  if (!card) return;
  const value = card.querySelector("[data-hp-value]");
  const bar = card.querySelector("[data-hp-bar]");
  const state = card.querySelector(".battle-fighter-state");
  const oldParts = (value?.textContent || "").split("/").map(part => Number(part.replace(/[^\d]/g, "")));
  const maximum = Math.max(1, Number(maxHp) || oldParts[1] || 1);
  const current = hp === undefined ? (oldParts[0] || 0) : Math.max(0, Number(hp) || 0);
  const percent = Math.max(0, Math.min(100, (current / maximum) * 100));
  if (value) value.textContent = `${Math.round(current).toLocaleString("pt-BR")} / ${Math.round(maximum).toLocaleString("pt-BR")}`;
  if (bar) bar.style.width = `${percent}%`;
  if (stateLabel && state) state.textContent = stateLabel;
  card.classList.toggle("is-ko", current <= 0);
  card.classList.toggle("is-active", stateLabel === "ATACANDO" || stateLabel === "APOIANDO");
}

function actionDescription(turn) {
  if (turn.actionType === "fatigue") return `${turn.targetName} sofreu ${Number(turn.damage || 0).toLocaleString("pt-BR")} de dano pelo ${turn.ability || "desgaste da arena"}.${turn.knockedOut ? " NOCAUTE!" : ""}${turn.captainKnockedOut ? " A equipe perdeu a aura do capitão." : ""}`;
  if (turn.actionType === "heal") return `${turn.actorName} usou ${turn.ability} e recuperou ${Number(turn.healAmount || 0).toLocaleString("pt-BR")} HP de ${turn.targetName}.`;
  if (turn.dodged) return `${turn.targetName} desviou de ${turn.ability} de ${turn.actorName}!`;
  const critical = turn.critical ? " GOLPE CRÍTICO!" : "";
  const knockout = turn.knockedOut ? " NOCAUTE!" : "";
  const splash = turn.secondary ? ` A energia também atingiu ${turn.secondary.name}.` : "";
  const recovery = turn.selfHeal ? ` ${turn.actorName} recuperou ${turn.selfHeal} HP.` : "";
  return `${turn.actorName} acertou ${turn.targetName} com ${turn.ability}, causando ${Number(turn.damage || 0).toLocaleString("pt-BR")} de dano.${critical}${knockout}${splash}${recovery}`;
}

function applyBattleTurn(turn) {
  if (turn.actionType === "fatigue") {
    updateBattleFighterHp(turn.targetSide, turn.targetId, turn.targetHp, turn.targetMaxHp, turn.knockedOut ? "NOCAUTE" : "DESGASTE");
  } else if (turn.actionType === "heal") {
    updateBattleFighterHp(turn.targetSide, turn.targetId, turn.targetHp, turn.targetMaxHp, "RECUPERADO");
    updateBattleFighterHp(turn.actorSide, turn.actorId, undefined, undefined, "APOIANDO");
  } else if (turn.dodged) {
    updateBattleFighterHp(turn.targetSide, turn.targetId, turn.targetHp, turn.targetMaxHp, "ESQUIVA");
    updateBattleFighterHp(turn.actorSide, turn.actorId, undefined, undefined, "ATAQUE DESVIADO");
  } else {
    updateBattleFighterHp(turn.targetSide, turn.targetId, turn.targetHp, turn.targetMaxHp, turn.knockedOut ? "NOCAUTE" : "ATINGIDO");
    updateBattleFighterHp(turn.actorSide, turn.actorId, undefined, undefined, "ATACANDO");
    if (turn.secondary) updateBattleFighterHp(turn.targetSide, turn.secondary.id, turn.secondary.hp, turn.secondary.maxHp, turn.secondary.knockedOut ? "NOCAUTE" : "ATINGIDO");
    if (turn.selfHeal) {
      const card = [...document.querySelectorAll(".battle-fighter-card")].find(item => Number(item.dataset.side) === Number(turn.actorSide) && item.dataset.fighterId === String(turn.actorId));
      const value = card?.querySelector("[data-hp-value]");
      const parts = (value?.textContent || "").split("/").map(part => Number(part.replace(/[^\d]/g, "")));
      if (parts.length === 2 && parts.every(Number.isFinite)) updateBattleFighterHp(turn.actorSide, turn.actorId, Math.min(parts[1], parts[0] + turn.selfHeal), parts[1], "REGENERANDO");
    }
  }
  const probability = Math.max(0.04, Math.min(0.96, Number(turn.probabilityA ?? 0.5)));
  $("battleArenaProbability").style.width = `${probability * 100}%`;
  $("battleArenaProbabilityLabel").textContent = `${activeArena.data.left.name} ${Math.round(probability * 100)}% · ${activeArena.data.right.name} ${100 - Math.round(probability * 100)}%`;
  $("battleArenaClock").textContent = `RODADA ${turn.round || 1}/${activeArena.data.rounds || 1}`;
  $("battleArenaStatus").textContent = turn.actionType === "fatigue" ? "DESGASTE DA ARENA" : turn.actionType === "heal" ? `${turn.actorName.toUpperCase()} · SUPORTE` : turn.dodged ? `${turn.targetName.toUpperCase()} · ESQUIVA` : `${turn.actorName.toUpperCase()} · ${turn.ability.toUpperCase()}`;
  $("battleArenaOutcome").textContent = actionDescription(turn);
  $("battleArenaDetail").textContent = `Estratégias: ${activeArena.data.left.strategy || "Equilibrado"} × ${activeArena.data.right.strategy || "Equilibrado"}.`;
  const entry = `<div class="battle-action-entry ${turn.knockedOut ? "is-ko" : turn.critical ? "is-critical" : turn.actionType === "heal" ? "is-heal" : turn.dodged ? "is-dodge" : turn.actionType === "fatigue" ? "is-fatigue" : ""}"><span>R${turn.round || 1}</span><p>${escapeHtml(actionDescription(turn))}</p></div>`;
  const log = $("battleCombatLog");
  log.insertAdjacentHTML("afterbegin", entry);
  while (log.children.length > 5) log.lastElementChild.remove();
}

function notifyArenaReady() {
  if (!activeArena || activeArena.readySent) return;
  activeArena.readySent = true;
  socket.emit("battle:arena:ready");
}

function scheduleArenaStep() {
  if (!activeArena) return;
  const turns = activeArena.data.turns || [];
  if (activeArena.index >= turns.length) {
    notifyArenaReady();
    return;
  }
  const baseDelay = Number(activeArena.data.turnDelayMs) || (turns.length ? (Number(activeArena.data.durationMs) || 700 * turns.length) / turns.length : 700);
  const delay = Math.max(300, Math.round(baseDelay / battleSpeed));
  arenaTimer = setTimeout(() => {
    if (!activeArena) return;
    const turn = turns[activeArena.index++];
    applyBattleTurn(turn);
    scheduleArenaStep();
  }, delay);
}

function startArenaAnimation(data) {
  stopArenaAnimation();
  activeArena = { data, index: 0 };
  $("battleArenaLeftName").textContent = data.left.name;
  $("battleArenaRightName").textContent = data.right.name;
  $("battleTeamLeftTitle").textContent = `${data.left.name.toUpperCase()} · CAPITÃO: ${(data.left.captainName || "—").toUpperCase()}`;
  $("battleTeamRightTitle").textContent = `${data.right.name.toUpperCase()} · CAPITÃO: ${(data.right.captainName || "—").toUpperCase()}`;
  $("battleArenaStatus").textContent = `${data.format === "liga" ? "LIGA" : "DUELO"} · CONFRONTO ${data.matchNumber}`;
  $("battleArenaClock").textContent = "PREPARAÇÃO";
  const openingChance = Math.max(0.04, Math.min(0.96, Number(data.probabilityA ?? 0.5)));
  $("battleArenaProbability").style.width = `${openingChance * 100}%`;
  $("battleArenaProbabilityLabel").textContent = `${data.left.name} ${Math.round(openingChance * 100)}% · ${data.right.name} ${100 - Math.round(openingChance * 100)}%`;
  $("battleArenaDetail").textContent = data.detail || "Sinergias, papéis e atributos definem as decisões automáticas.";
  $("battleArenaOutcome").textContent = `Estratégias: ${data.left.strategy || "Equilibrado"} × ${data.right.strategy || "Equilibrado"}. Os esquadrões agirão por iniciativa e habilidades próprias.`;
  $("battleCombatLog").innerHTML = '<div class="battle-action-entry"><span>INÍCIO</span><p>Os dois esquadrões assumem suas posições. A velocidade define a iniciativa.</p></div>';
  renderBattleSide("battleTeamLeft", data.left, 0);
  renderBattleSide("battleTeamRight", data.right, 1);
  $("battleArena").classList.add("arena-active");
  document.querySelectorAll("[data-battle-speed]").forEach(button => button.classList.toggle("selected", Number(button.dataset.battleSpeed) === battleSpeed));
  scheduleArenaStep();
}

function stopArenaAnimation() {
  if (arenaTimer) clearTimeout(arenaTimer);
  arenaTimer = null;
  activeArena = null;
}

function finishArenaAnimation(event) {
  if (arenaTimer) clearTimeout(arenaTimer);
  arenaTimer = null;
  if (event.finalTeamA) event.finalTeamA.forEach(fighter => updateBattleFighterHp(0, fighter.id, fighter.hp, fighter.maxHp, fighter.hp <= 0 ? "NOCAUTE" : "FIM"));
  if (event.finalTeamB) event.finalTeamB.forEach(fighter => updateBattleFighterHp(1, fighter.id, fighter.hp, fighter.maxHp, fighter.hp <= 0 ? "NOCAUTE" : "FIM"));
  activeArena = null;
  const winnerName = event.winnerId === event.left.id ? event.left.name : (event.winnerId === event.right.id ? event.right.name : "Empate");
  $("battleArena").classList.remove("arena-active");
  $("battleArenaClock").textContent = "FINAL";
  $("battleArenaStatus").textContent = winnerName === "Empate" ? "CONFRONTO EMPATADO" : `VITÓRIA DE ${winnerName.toUpperCase()}`;
  $("battleArenaOutcome").textContent = `${event.score || "Combate encerrado"} · ${winnerName === "Empate" ? "Ninguém venceu" : `${winnerName} venceu!`}`;
  $("battleArenaDetail").textContent = event.text || "Confronto concluído.";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}
