const socket = io();
const SESSION_TOKEN_KEY = "battleAuctionSessionToken";
const ROOM_CODE_KEY = "battleAuctionRoomCode";
let sessionToken = getOrCreateSessionToken();
let myId = null;
let currentRoom = null;
let isHost = false;
let timerInterval = null;
let activeArena = null;
let arenaTimer = null;
let selectedTeamIndex = null;
let battleSpeed = 1;
let lastActivitySentAt = 0;

const $ = id => document.getElementById(id);
const entry = $("entry"), game = $("game");
const nameInput = $("playerName");
let hasSavedRoomAtStartup = false;
try { hasSavedRoomAtStartup = Boolean(localStorage.getItem(ROOM_CODE_KEY)); } catch { /* armazenamento indisponível */ }
if (hasSavedRoomAtStartup) {
  entry.classList.add("hidden");
  game.classList.add("hidden");
  $("restoreScreen")?.classList.remove("hidden");
}

function getOrCreateSessionToken() {
  try {
    let token = localStorage.getItem(SESSION_TOKEN_KEY);
    if (!token) {
      token = (window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

function refreshPublicRooms() {
  socket.emit("rooms:list", {}, response => {
    if (response?.ok) renderPublicRooms(response.rooms || []);
  });
}

function renderPublicRooms(rooms = []) {
  const container = $("publicRoomsList");
  if (!container) return;
  if (!rooms.length) {
    container.innerHTML = '<p class="muted">Nenhuma sala pública aberta no momento. Crie uma ou atualize a lista.</p>';
    return;
  }
  container.innerHTML = rooms.map(room => `
    <div class="public-room-item">
      <div class="public-room-copy"><strong>${escapeHtml(room.modeLabel || "Sala Dragon Ball")}</strong><small>${escapeHtml(room.hostName || "Anfitrião")} · ${room.playersCount}/${room.maxPlayers} jogadores${room.botsCount ? ` · ${room.botsCount} IA` : ""}</small><span>CÓDIGO ${escapeHtml(room.code)}</span></div>
      <button type="button" class="secondary public-room-join" data-join-room="${escapeAttribute(room.code)}" ${room.playersCount >= room.maxPlayers ? "disabled" : ""}>ENTRAR</button>
    </div>`).join("");
}

function setRestorePending(pending) {
  ["createBtn", "joinBtn", "refreshRoomsBtn", "roomCode"].forEach(id => {
    const control = $(id);
    if (control) control.disabled = Boolean(pending);
  });
}

function restoreRoomSession() {
  let savedCode = "";
  try { savedCode = localStorage.getItem(ROOM_CODE_KEY) || ""; } catch { /* armazenamento indisponível */ }
  if (!savedCode) {
    $("restoreNotice")?.classList.add("hidden");
    $("restoreScreen")?.classList.add("hidden");
    entry.classList.remove("hidden");
    setRestorePending(false);
    return refreshPublicRooms();
  }
  if (!currentRoom) {
    $("restoreNotice")?.classList.remove("hidden");
    setRestorePending(true);
  }
  socket.emit("room:resume", { code: savedCode, sessionToken }, response => {
    if (!response?.ok) {
      try { localStorage.removeItem(ROOM_CODE_KEY); } catch { /* armazenamento indisponível */ }
      leaveRoomUi();
      setRestorePending(false);
      showError("Sua sala anterior não pôde ser recuperada. " + (response?.error || "Crie ou entre em outra sala."));
      return;
    }
    enterRoom(response);
    if (response.battleEvent) startArenaAnimation(response.battleEvent);
  });
}

socket.on("connect", restoreRoomSession);
socket.on("rooms:update", renderPublicRooms);

function showError(message, target = "entryError") {
  $(target).textContent = message || "";
}

function enterRoom(data) {
  currentRoom = data.state;
  myId = data.playerId || myId;
  $("restoreScreen")?.classList.add("hidden");
  $("restoreNotice")?.classList.add("hidden");
  setRestorePending(false);
  try {
    if (data.sessionToken) sessionToken = data.sessionToken;
    localStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
    localStorage.setItem(ROOM_CODE_KEY, data.code);
    localStorage.setItem("battleAuctionPlayerName", nameInput.value || "Guerreiro");
  } catch { /* sessão continua funcionando nesta aba */ }
  $("roomCodeLabel").textContent = data.code;
  entry.classList.add("hidden");
  game.classList.remove("hidden");
  render(data.state);
}

try {
  const savedName = localStorage.getItem("battleAuctionPlayerName");
  if (savedName) nameInput.value = savedName;
} catch { /* armazenamento indisponível */ }

function createRoom() {
  showError("");
  socket.emit("room:create", { name: nameInput.value, sessionToken, isPublic: $("isPublicRoom").checked }, response => {
    if (!response?.ok) return showError(response?.error || "Não foi possível criar a sala.");
    enterRoom(response);
  });
}

function joinRoom() {
  showError("");
  socket.emit("room:join", { name: nameInput.value, code: $("roomCode").value, sessionToken }, response => {
    if (!response?.ok) return showError(response?.error || "Não foi possível entrar.");
    enterRoom(response);
  });
}

$("createBtn").addEventListener("click", createRoom);
$("joinBtn").addEventListener("click", joinRoom);
$("roomCode").addEventListener("keydown", event => { if (event.key === "Enter") joinRoom(); });
$("playerName").addEventListener("keydown", event => { if (event.key === "Enter") createRoom(); });
$("refreshRoomsBtn").addEventListener("click", refreshPublicRooms);
$("publicRoomsList").addEventListener("click", event => {
  const button = event.target.closest("[data-join-room]");
  if (!button || button.disabled) return;
  $("roomCode").value = button.dataset.joinRoom;
  joinRoom();
});
$("addBotBtn").addEventListener("click", () => {
  socket.emit("room:bot:add", {}, response => {
    if (!response?.ok) showError(response?.error || "Não foi possível adicionar uma IA.", "entryError");
  });
});
$("playerList").addEventListener("click", event => {
  const promote = event.target.closest("[data-promote-id]");
  const kick = event.target.closest("[data-kick-id]");
  if (promote) {
    socket.emit("room:host:transfer", { playerId: promote.dataset.promoteId }, response => {
      if (!response?.ok) showError(response?.error || "Não foi possível transferir a liderança.", "entryError");
    });
  } else if (kick) {
    const targetName = kick.dataset.playerName || "este jogador";
    if (!window.confirm(`Remover ${targetName} da sala?`)) return;
    socket.emit("room:kick", { playerId: kick.dataset.kickId }, response => {
      if (!response?.ok) showError(response?.error || "Não foi possível remover o jogador.", "entryError");
    });
  }
});

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();
  const message = $("chatInput").value.trim();
  if (!message) return;
  socket.emit("room:chat", { text: message }, response => {
    if (!response?.ok) showError(response?.error || "Não foi possível enviar a mensagem.", "entryError");
    else $("chatInput").value = "";
  });
});

$("marketTargets").addEventListener("click", event => {
  const button = event.target.closest("[data-market-propose]");
  if (!button || button.disabled) return;
  const card = button.closest("[data-market-target-card]");
  const offeredCharacterId = card?.querySelector("[data-market-offer]")?.value;
  const requestedCharacterId = card?.querySelector("[data-market-request]")?.value;
  if (!offeredCharacterId || !requestedCharacterId) {
    showError("Escolha os dois personagens da proposta.", "marketReadyStatus");
    return;
  }
  button.disabled = true;
  socket.emit("market:propose", {
    toPlayerId: button.dataset.marketPropose,
    offeredCharacterId,
    requestedCharacterId
  }, response => {
    button.disabled = false;
    if (!response?.ok) showError(response?.error || "Não foi possível enviar a proposta.", "marketReadyStatus");
  });
});

$("marketProposals").addEventListener("click", event => {
  const button = event.target.closest("[data-market-proposal-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.marketProposalAction;
  socket.emit("market:respond", { proposalId: button.dataset.proposalId, action }, response => {
    if (!response?.ok) showError(response?.error || "Não foi possível responder à proposta.", "marketReadyStatus");
  });
});

$("marketReadyBtn").addEventListener("click", () => {
  socket.emit("market:ready", {}, response => {
    if (!response?.ok) showError(response?.error || "Não foi possível confirmar sua prontidão.", "marketReadyStatus");
  });
});

function renderChat(messages = []) {
  const container = $("chatMessages");
  if (!container) return;
  if (!messages.length) {
    container.innerHTML = '<p class="muted">As mensagens da sala aparecerão aqui.</p>';
    return;
  }
  container.innerHTML = messages.slice(-30).map(message => `
    <div class="chat-message${message.playerId === myId ? " mine" : ""}"><div><strong>${escapeHtml(message.name || "Jogador")}</strong>${message.isHost ? '<span class="chat-host-tag">HOST</span>' : ""}<small>${new Date(message.timestamp || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></div><p>${escapeHtml(message.text || "")}</p></div>`).join("");
  container.scrollTop = container.scrollHeight;
}

socket.on("room:chat", message => {
  if (!currentRoom) return;
  currentRoom.chat ||= [];
  currentRoom.chat.push(message);
  currentRoom.chat = currentRoom.chat.slice(-30);
  renderChat(currentRoom.chat);
  $("chatMessages")?.lastElementChild?.classList.add("pop");
});

socket.on("room:removed", data => {
  leaveRoomUi();
  showError(data?.message || "Você foi removido da sala.");
});

setInterval(() => {
  if (currentRoom && socket.connected) socket.emit("presence:heartbeat");
}, 30000);

function reportHumanActivity() {
  if (!currentRoom || !socket.connected) return;
  const now = Date.now();
  if (now - lastActivitySentAt < 4000) return;
  lastActivitySentAt = now;
  socket.emit("presence:activity");
}

["pointerdown", "keydown", "touchstart", "input"].forEach(eventName => {
  document.addEventListener(eventName, reportHumanActivity, { passive: true });
});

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

function leaveRoomUi() {
  stopArenaAnimation();
  currentRoom = null;
  myId = null;
  selectedTeamIndex = null;
  setRestorePending(false);
  try { localStorage.removeItem(ROOM_CODE_KEY); } catch { /* armazenamento indisponível */ }
  game.classList.add("hidden");
  $("restoreScreen")?.classList.add("hidden");
  entry.classList.remove("hidden");
  showError("");
  showError("", "entryError");
  refreshPublicRooms();
  nameInput.focus();
}

function leaveRoomToMenu() {
  socket.emit("room:leave", {}, response => {
    if (!response?.ok) return showError(response?.error || "Não foi possível voltar ao menu.", "entryError");
    leaveRoomUi();
  });
}

$("backToMenuBtn").addEventListener("click", leaveRoomToMenu);
$("returnMenuBtn").addEventListener("click", leaveRoomToMenu);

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
  if (state.phase !== "market" && state.phase !== "strategy") selectedTeamIndex = null;

  const phases = {
    lobby: "SALA DE ESPERA",
    auction: "LEILÃO AO VIVO",
    intermission: "PRÓXIMO LEILÃO",
    market: "MERCADO DE TROCAS",
    strategy: "MERCADO DE TROCAS",
    battle: "LIGA EM ANDAMENTO",
    finished: "BATALHA FINALIZADA"
  };
  $("phaseLabel").textContent = state.phase === "battle" && state.battleFormat === "duelo"
    ? "DUELO EM ANDAMENTO"
    : (phases[state.phase] || state.phase.toUpperCase());

  $("playerList").innerHTML = state.players.map(player => `
    <div class="player-item">
      <div class="avatar ${player.isBot ? "bot-avatar" : ""}">${player.isBot ? "IA" : escapeHtml(player.name.slice(0, 1).toUpperCase())}</div>
      <div class="player-main"><strong>${escapeHtml(player.name)}</strong><small>${player.credits} créditos · ${player.team.length}/5 guerreiros · ${player.isBot ? "ADVERSÁRIO IA" : state.phase === "market" && player.isMarketReady ? "PRONTO PARA A BATALHA" : !player.isOnline ? "DESCONECTADO · VAGA RESERVADA" : player.isIdle ? "POSSIVELMENTE INATIVO" : "CONECTADO"}</small></div>
      ${player.isHost ? '<span class="host">HOST</span>' : ""}
      ${isHost && !player.isHost && !player.isBot && state.phase === "lobby" ? `<div class="player-admin-actions">${player.isOnline ? `<button type="button" class="mini-action" data-promote-id="${escapeAttribute(player.id)}">TORNAR HOST</button>` : ""}<button type="button" class="mini-action danger-action" data-kick-id="${escapeAttribute(player.id)}" data-player-name="${escapeAttribute(player.name)}">REMOVER</button></div>` : ""}
      ${isHost && player.isBot && state.phase === "lobby" ? `<button type="button" class="mini-action danger-action" data-kick-id="${escapeAttribute(player.id)}" data-player-name="${escapeAttribute(player.name)}">REMOVER IA</button>` : ""}
    </div>`).join("");

  $("sidePlayers").innerHTML = state.players.map(player => `
    <div class="side-player"><strong>${escapeHtml(player.name)}${player.isBot ? " · IA" : player.isOnline ? "" : " · OFFLINE"}</strong><span>${player.credits} CR · ${escapeHtml(player.strategyLabel || "SEM ESTRATÉGIA")}</span></div>`).join("");
  $("activityLog").innerHTML = state.log.slice().reverse().map(line => `<p>${escapeHtml(line)}</p>`).join("");
  renderChat(state.chat || []);

  ["lobbyPanel", "auctionPanel", "intermissionPanel", "marketPanel", "battlePanel", "resultPanel"].forEach(id => $(id).classList.add("hidden"));
  if (state.phase === "lobby") {
    $("lobbyPanel").classList.remove("hidden");
    $("startAuctionBtn").classList.toggle("hidden", !isHost);
    $("startAuctionBtn").disabled = state.players.length < 2;
    $("waitingHost").classList.toggle("hidden", isHost);
    $("backToMenuBtn").classList.remove("hidden");
    $("addBotBtn").classList.toggle("hidden", !isHost);
    $("addBotBtn").disabled = state.players.length >= 10;
    $("addBotBtn").textContent = state.players.length >= 10 ? "SALA LOTADA" : "+ ADICIONAR IA";
  } else if (state.phase === "auction") {
    $("auctionPanel").classList.remove("hidden");
    renderAuction(state);
  } else if (state.phase === "intermission") {
    $("intermissionPanel").classList.remove("hidden");
  } else if (state.phase === "market" || state.phase === "strategy") {
    $("marketPanel").classList.remove("hidden");
    renderMarket(state);
  } else if (state.phase === "battle") {
    $("battlePanel").classList.remove("hidden");
    renderBattle(state);
  } else if (state.phase === "finished") {
    $("resultPanel").classList.remove("hidden");
    renderResult(state);
  }

  if (state.phase !== "lobby") {
    $("backToMenuBtn").classList.add("hidden");
    $("addBotBtn").classList.add("hidden");
  }
  renderTeams(state);
}

function characterInitials(character) {
  return String(character?.name || "DB").split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "DB";
}

function fallbackPortraitDataUri(character) {
  const initials = characterInitials(character).replace(/[<>&"']/g, "") || "DB";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#12395f"/><stop offset="1" stop-color="#e28a2d"/></linearGradient></defs><rect width="240" height="300" rx="26" fill="url(#bg)"/><circle cx="120" cy="112" r="82" fill="#ffffff" opacity=".12"/><path d="M37 278c8-66 36-99 83-99s75 33 83 99" fill="#0b2038"/><circle cx="120" cy="116" r="49" fill="#203d5c" stroke="#f5d28a" stroke-width="5"/><path d="M70 105l25-47 28 25 20-37 28 55-29-12-18 11-24-9z" fill="#132238" stroke="#f5d28a" stroke-width="4"/><text x="120" y="270" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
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
  const emergencyPortrait = fallbackPortraitDataUri(character);
  const imageSources = [...new Set([character.image, character.fallbackImage, emergencyPortrait].filter(Boolean))];
  const imageKey = `${character.id || character.name}|${imageSources.join("|")}`;
  fallback.textContent = characterInitials(character);
  image.alt = `Imagem de ${character.name}`;
  // Atualizações de lance não devem reiniciar o download do mesmo retrato.
  // Só trocamos a imagem quando o personagem do leilão realmente muda.
  if (image.dataset.imageKey !== imageKey) {
    image.dataset.imageKey = imageKey;
    image.hidden = true;
    fallback.hidden = false;
    let sourceIndex = 0;
    image.onload = () => {
      image.hidden = false;
      fallback.hidden = true;
    };
    image.onerror = () => {
      sourceIndex += 1;
      if (sourceIndex < imageSources.length) {
        image.src = imageSources[sourceIndex];
        return;
      }
      image.hidden = true;
      fallback.hidden = false;
    };
    image.src = imageSources[0];
  }

  const stats = character.stats || {};
  $("auctionStats").innerHTML = [
    ["FOR", stats.forca], ["VEL", stats.velocidade], ["TEC", stats.tecnica],
    ["DEF", stats.defesa], ["ENE", stats.energia]
  ].map(([label, value]) => `<span><b>${label}</b>${Number(value) || "—"}</span>`).join("");

  const preview = auction.preview;
  const synergies = preview?.newSynergies?.[myId] || [];
  $("auctionAbility").replaceChildren(...(preview ? [
    ["Golpe", preview.move],
    ["Característica", preview.trait],
    ["Sinergia com seu time", synergies.join(", ") || "nenhuma nova"]
  ] : []).map(([label, text], index) => {
    const line = document.createElement("p");
    const title = document.createElement("b");
    title.textContent = `${label}: `;
    line.append(title, text);
    if (index === 2 && synergies.length) line.className = "has-synergy";
    return line;
  }));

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
  const canPass = Boolean(me && me.team.length < 5 && !auction.highestBidder);
  $("passBtn").disabled = !canPass;
  $("passBtn").textContent = hasVoted ? "RETIRAR MEU VOTO" : "PASSAR PERSONAGEM";
  if (auction.highestBidder) {
    $("passBtn").textContent = hasVoted ? "VOCÊ DESISTIU" : "DESISTIR DESTE LANCE";
    $("passBtn").disabled = hasVoted || !me || me.team.length >= 5 || auction.highestBidder === myId;
  }
  $("passStatus").textContent = auction.highestBidder
    ? "Votação encerrada: já existe um lance."
    : `Votos para pular: ${auction.passVoteCount || 0}/${auction.passEligibleCount || 0} · Passes ilimitados; é necessária unanimidade.`;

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

function renderMarket(state) {
  const me = state.players.find(player => player.id === myId);
  const choices = state.strategyChoices || {};
  const selected = me?.strategy || "";
  renderTeamPositionEditor(state);
  renderCaptainPicker(state);
  renderMarketTargets(state);
  renderMarketProposals(state);
  document.querySelectorAll(".strategy-option").forEach(button => {
    const key = button.dataset.strategy;
    const choice = choices[key];
    button.classList.toggle("selected", key === selected);
    button.disabled = !me || Boolean(me.isMarketReady);
    if (choice) {
      const description = button.querySelector("span");
      if (description) description.textContent = choice.description;
    }
  });

  const chosen = state.players.filter(player => player.strategy).length;
  const captainsChosen = state.players.filter(player => player.captainId && player.team.some(character => String(character.id) === String(player.captainId))).length;
  const myCaptain = me?.team?.find(character => String(character.id) === String(me?.captainId));
  const readyCount = Number(state.marketReadyCount) || 0;
  const total = Number(state.marketParticipantCount) || state.players.length;
  $("marketReadyProgress").textContent = `${readyCount}/${total} PRONTOS`;
  $("strategyStatus").textContent = `${selected ? `Estratégia: ${choices[selected]?.label || selected}.` : "Escolha sua estratégia."} ${myCaptain ? `Capitão: ${myCaptain.name}.` : "Escolha um capitão."} Estratégias ${chosen}/${total} · Capitães ${captainsChosen}/${total}.`;
  const hasCaptain = Boolean(myCaptain);
  const canReady = Boolean(me && !me.isMarketReady && selected && hasCaptain);
  $("marketReadyBtn").disabled = !canReady;
  $("marketReadyBtn").textContent = me?.isMarketReady ? "VOCÊ JÁ ESTÁ PRONTO" : "PRONTO — NÃO QUERO MAIS NEGOCIAR";
  $("marketReadyStatus").textContent = me?.isMarketReady
    ? "Suas negociações foram encerradas. A partida começa quando todos estiverem prontos ou o tempo terminar."
    : !selected || !hasCaptain
      ? "Escolha uma estratégia e um capitão antes de confirmar que está pronto."
      : `Você ainda pode negociar. ${readyCount}/${total} participantes já estão prontos.`;
}

function renderMarketTargets(state) {
  const container = $("marketTargets");
  const me = state.players.find(player => player.id === myId);
  if (!me) {
    container.innerHTML = '<p class="muted">Entre como jogador para enviar propostas de troca.</p>';
    return;
  }
  const locked = new Set();
  for (const proposal of state.marketProposals || []) {
    if (proposal.status !== "pending") continue;
    locked.add(String(proposal.offeredCharacterId));
    locked.add(String(proposal.requestedCharacterId));
  }
  const ownOptions = me.team.map(character => `<option value="${escapeAttribute(character.id)}" ${locked.has(String(character.id)) ? "disabled" : ""}>${escapeHtml(character.name)} · ${escapeHtml(character.form || "Forma base")}</option>`).join("");
  const targets = state.players.filter(player => player.id !== myId && !player.isBot);
  if (!targets.length) {
    container.innerHTML = '<p class="muted">Não há outro jogador humano para negociar nesta sala.</p>';
    return;
  }
  container.innerHTML = targets.map(target => {
    const canTrade = !me.isMarketReady && !target.isMarketReady && target.isOnline && target.team.length > 0;
    const targetOptions = target.team.map(character => `<option value="${escapeAttribute(character.id)}" ${locked.has(String(character.id)) ? "disabled" : ""}>${escapeHtml(character.name)} · ${escapeHtml(character.form || "Forma base")}</option>`).join("");
    const status = target.isMarketReady ? "JÁ ESTÁ PRONTO" : !target.isOnline ? "DESCONECTADO" : `${target.team.length}/5 PERSONAGENS`;
    return `
      <article class="market-target-card" data-market-target-card>
        <div class="market-target-heading"><strong>${escapeHtml(target.name)}</strong><small>${status}</small></div>
        <label>VOCÊ OFERECE<select data-market-offer ${canTrade ? "" : "disabled"}><option value="">Escolha um personagem seu</option>${ownOptions}</select></label>
        <label>VOCÊ QUER RECEBER<select data-market-request ${canTrade ? "" : "disabled"}><option value="">Escolha um personagem dele</option>${targetOptions}</select></label>
        <button type="button" class="secondary market-propose-btn" data-market-propose="${escapeAttribute(target.id)}" ${canTrade ? "" : "disabled"}>ENVIAR PROPOSTA</button>
      </article>`;
  }).join("");
}

function renderMarketProposals(state) {
  const container = $("marketProposals");
  const me = state.players.find(player => player.id === myId);
  const proposals = (state.marketProposals || []).slice().reverse().slice(0, 16);
  if (!proposals.length) {
    container.innerHTML = '<p class="muted">Nenhuma proposta enviada ou recebida ainda.</p>';
    return;
  }
  const statusLabels = {
    pending: "AGUARDANDO RESPOSTA",
    accepted: "TROCA CONCLUÍDA",
    declined: "RECUSADA",
    cancelled: "CANCELADA",
    "cancelled-ready": "ENCERRADA AO MARCAR PRONTO",
    expired: "EXPIRADA"
  };
  container.innerHTML = proposals.map(proposal => {
    const incoming = proposal.toPlayerId === myId;
    const outgoing = proposal.fromPlayerId === myId;
    const canRespond = proposal.status === "pending" && incoming && !me?.isMarketReady;
    const canCancel = proposal.status === "pending" && outgoing && !me?.isMarketReady;
    const actions = canRespond
      ? `<div class="market-proposal-actions"><button type="button" class="secondary" data-market-proposal-action="accept" data-proposal-id="${escapeAttribute(proposal.id)}">ACEITAR</button><button type="button" class="market-decline-btn" data-market-proposal-action="decline" data-proposal-id="${escapeAttribute(proposal.id)}">RECUSAR</button></div>`
      : canCancel
        ? `<div class="market-proposal-actions"><button type="button" class="secondary" data-market-proposal-action="cancel" data-proposal-id="${escapeAttribute(proposal.id)}">CANCELAR PROPOSTA</button></div>`
        : "";
    return `
      <article class="market-proposal-card ${proposal.status === "accepted" ? "is-accepted" : ""}">
        <div class="market-proposal-players"><strong>${escapeHtml(proposal.fromPlayerName)}</strong><span>↔</span><strong>${escapeHtml(proposal.toPlayerName)}</strong></div>
        <p><b>${escapeHtml(proposal.offeredCharacterName)}</b> por <b>${escapeHtml(proposal.requestedCharacterName)}</b></p>
        <small class="market-proposal-status status-${escapeAttribute(proposal.status)}">${statusLabels[proposal.status] || "PROPOSTA"}</small>
        ${actions}
      </article>`;
  }).join("");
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
    <button class="captain-card ${String(character.id) === selectedId ? "selected" : ""}" data-captain-id="${escapeAttribute(character.id)}" type="button" aria-pressed="${String(character.id) === selectedId}" ${me?.isMarketReady ? "disabled" : ""}>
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
    <button class="position-card ${selectedTeamIndex === character.teamIndex ? "selected" : ""}" data-team-index="${character.teamIndex}" type="button" aria-pressed="${selectedTeamIndex === character.teamIndex}" ${me?.isMarketReady ? "disabled" : ""}>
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

  // O botão de início foi substituído pela confirmação individual do mercado.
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
    const parallelLabel = Number(progress.parallelMatches) > 1
      ? `${progress.parallelMatches} CONFRONTOS SIMULTÂNEOS`
      : `PARTIDA ${progress.matchInRound}/${progress.matchesInRound}`;
    $("battleProgressText").textContent = `LIGA · RODADA ${progress.roundNumber}/${groupRounds} · ${parallelLabel} · CONFRONTOS ${progress.completed}/${progress.total}${bye}.`;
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

function showBattleMatchIntro(data) {
  const intro = $("battleMatchIntro");
  if (!intro) return;
  $("battleMatchStage").textContent = data.stage === "final"
    ? "GRANDE FINAL"
    : data.stage === "liga" ? `LIGA · RODADA ${data.roundNumber}` : "DUELO 1×1";
  $("battleMatchLeft").textContent = data.left.name.toUpperCase();
  $("battleMatchRight").textContent = data.right.name.toUpperCase();
  $("battleMatchDetail").textContent = data.parallel
    ? "SEU CONFRONTO ACONTECE SIMULTANEAMENTE COM OUTRA PARTIDA"
    : data.totalMatches > 1
      ? `CONFRONTO ${data.matchNumber} DE ${data.totalMatches} · AS EQUIPES VÃO ENTRAR NA ARENA`
      : "OS DOIS ESQUADRÕES VÃO ENTRAR NA ARENA";
  intro.classList.remove("hidden");
  intro.classList.remove("is-showing");
  void intro.offsetWidth;
  intro.classList.add("is-showing");
}

function initializeArenaAnimation(elapsedActiveMs = 0) {
  if (!activeArena) return;
  const data = activeArena.data;
  const intro = $("battleMatchIntro");
  intro?.classList.add("hidden");
  intro?.classList.remove("is-showing");
  activeArena.index = 0;
  activeArena.readySent = false;

  $("battleArenaLeftName").textContent = data.left.name;
  $("battleArenaRightName").textContent = data.right.name;
  $("battleTeamLeftTitle").textContent = `${data.left.name.toUpperCase()} · CAPITÃO: ${(data.left.captainName || "—").toUpperCase()}`;
  $("battleTeamRightTitle").textContent = `${data.right.name.toUpperCase()} · CAPITÃO: ${(data.right.captainName || "—").toUpperCase()}`;
  $("battleArenaStatus").textContent = `${data.format === "liga" ? "LIGA" : "DUELO"} · CONFRONTO ${data.matchNumber}`;
  $("battleArenaClock").textContent = "INÍCIO";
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

  const stepDelay = Number(data.turnDelayMs) || 900;
  const elapsedTurns = Math.min((data.turns || []).length, Math.floor(Math.max(0, elapsedActiveMs) / stepDelay));
  for (let index = 0; index < elapsedTurns; index += 1) {
    const turn = data.turns[index];
    activeArena.index = index + 1;
    applyBattleTurn(turn);
  }
  scheduleArenaStep();
}

function startArenaAnimation(data) {
  stopArenaAnimation();
  $("battleVictoryOverlay")?.classList.add("hidden");
  $("battleVictoryOverlay")?.classList.remove("is-showing");
  activeArena = { data, index: 0, readySent: false, introTimer: null };

  const introDuration = Math.max(0, Number(data.matchIntroMs) || 2400);
  const elapsedMs = Math.max(0, Number(data.elapsedMs) || 0);
  if (elapsedMs < introDuration) {
    showBattleMatchIntro(data);
    activeArena.introTimer = setTimeout(() => {
      if (!activeArena) return;
      activeArena.introTimer = null;
      initializeArenaAnimation(0);
    }, introDuration - elapsedMs);
  } else {
    $("battleMatchIntro")?.classList.add("hidden");
    initializeArenaAnimation(elapsedMs - introDuration);
  }
}

function stopArenaAnimation() {
  if (arenaTimer) clearTimeout(arenaTimer);
  arenaTimer = null;
  if (activeArena?.introTimer) clearTimeout(activeArena.introTimer);
  activeArena = null;
  $("battleMatchIntro")?.classList.add("hidden");
}

function finishArenaAnimation(event) {
  if (arenaTimer) clearTimeout(arenaTimer);
  arenaTimer = null;
  if (activeArena?.introTimer) clearTimeout(activeArena.introTimer);
  $("battleMatchIntro")?.classList.add("hidden");
  if (event.finalTeamA) event.finalTeamA.forEach(fighter => updateBattleFighterHp(0, fighter.id, fighter.hp, fighter.maxHp, fighter.hp <= 0 ? "NOCAUTE" : "FIM"));
  if (event.finalTeamB) event.finalTeamB.forEach(fighter => updateBattleFighterHp(1, fighter.id, fighter.hp, fighter.maxHp, fighter.hp <= 0 ? "NOCAUTE" : "FIM"));
  activeArena = null;
  const winnerName = event.winnerId === event.left.id ? event.left.name : (event.winnerId === event.right.id ? event.right.name : "Empate");
  const victoryOverlay = $("battleVictoryOverlay");
  if (victoryOverlay) {
    const winnerSide = event.winnerId === event.left.id ? "left" : event.winnerId === event.right.id ? "right" : "draw";
    victoryOverlay.dataset.winner = winnerSide;
    $("battleVictoryStage").textContent = event.stage === "final"
      ? "GRANDE FINAL"
      : event.stage === "liga" ? `RODADA ${event.roundNumber} · CONFRONTO` : "DUELO 1×1";
    $("battleVictoryLabel").textContent = winnerName === "Empate"
      ? "EMPATE"
      : event.stage === "final" ? "CAMPEÃO DA FINAL" : "VITÓRIA";
    $("battleVictoryName").textContent = winnerName === "Empate" ? "AMBAS AS EQUIPES" : winnerName.toUpperCase();
    $("battleVictoryScore").textContent = event.score || "CONFRONTO CONCLUÍDO";
    $("battleVictoryNext").textContent = event.stage === "final"
      ? "O campeonato será encerrado em instantes."
      : "PRÓXIMO CONFRONTO EM INSTANTES";
    victoryOverlay.classList.remove("hidden");
    victoryOverlay.classList.remove("is-showing");
    void victoryOverlay.offsetWidth;
    victoryOverlay.classList.add("is-showing");
  }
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

setInterval(() => {
  if (currentRoom?.phase !== "market" || !currentRoom.marketEndsAt) return;
  const seconds = Math.max(0, Math.ceil((currentRoom.marketEndsAt - Date.now()) / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, "0");
  const clock = $("marketCountdown");
  if (clock) clock.textContent = `${String(minutes).padStart(2, "0")}:${remainder}`;
}, 250);
