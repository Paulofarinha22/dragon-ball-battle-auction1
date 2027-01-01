// Revanche, convite por link, espectador e animações de luta.
$("rematchBtn").addEventListener("click", () => socket.emit("room:rematch", {}, r => { if (!r?.ok) alert(r?.error); }));

const invite = new URLSearchParams(location.search).get("sala");
if (invite) $("roomCode").value = invite.toUpperCase();
const copyButton = $("copyCodeBtn");
copyButton.textContent = "COPIAR CONVITE";
copyButton.addEventListener("click", event => {
  event.stopImmediatePropagation();
  const link = `${location.origin}/?sala=${$("roomCodeLabel").textContent.trim()}`;
  navigator.clipboard.writeText(link).then(() => { copyButton.textContent = "LINK COPIADO!"; }, () => prompt("Copie o convite:", link));
  setTimeout(() => { copyButton.textContent = "COPIAR CONVITE"; }, 1600);
}, true);

const baseEnter = window.enterRoom;
window.enterRoom = data => {
  if (data.spectator) myId = null;
  baseEnter(data);
  if (data.spectator) {
    try { localStorage.removeItem(ROOM_CODE_KEY); } catch { /* sem armazenamento */ }
    document.body.classList.add("spectator");
  }
};
// Espectador sai recarregando a página: ele não ocupa vaga na sala.
for (const id of ["backToMenuBtn", "returnMenuBtn"]) {
  $(id).addEventListener("click", event => {
    if (!document.body.classList.contains("spectator")) return;
    event.stopImmediatePropagation();
    location.assign("/");
  }, true);
}

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const card = (side, id) => [...document.querySelectorAll(".battle-fighter-card")].find(c => Number(c.dataset.side) === Number(side) && c.dataset.fighterId === String(id));
function floatText(target, text, kind) {
  if (!target) return;
  target.style.position = "relative";
  const tag = document.createElement("span");
  tag.className = `fx-float ${kind}`;
  tag.textContent = text;
  target.append(tag);
  setTimeout(() => tag.remove(), 800);
}
const baseTurn = window.applyBattleTurn;
window.applyBattleTurn = turn => {
  baseTurn(turn);
  if (calm) return;
  const actor = card(turn.actorSide, turn.actorId);
  const target = card(turn.targetSide, turn.targetId);
  if (turn.actionType === "heal") return floatText(target, `+${turn.healAmount}`, "heal");
  actor?.animate([{ transform: "none" }, { transform: `translateX(${Number(turn.actorSide) ? -22 : 22}px) scale(1.06)` }, { transform: "none" }], 320);
  if (turn.transformed) {
    floatText(actor, "TRANSFORMAÇÃO!", "power");
    actor?.animate([{ boxShadow: "0 0 0 0 #ffd000" }, { boxShadow: "0 0 30px 12px #ffd000" }, { boxShadow: "0 0 0 0 #ffd000" }], 800);
  }
  if (turn.dodged) return floatText(target, "ESQUIVA", "heal");
  target?.animate([0, -7, 7, -5, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 300);
  floatText(target, `-${Math.round(turn.damage)}`, turn.critical ? "power" : "hit");
  if (turn.critical) floatText(actor, `${turn.ability}!`, "power");
};
