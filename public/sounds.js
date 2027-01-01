// Sons gerados no navegador (Web Audio): não há arquivos de áudio para carregar.
(() => {
  const KEY = "dbz-muted";
  const last = {};
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === "1"; } catch { /* sem armazenamento */ }

  // O navegador só libera áudio depois de um toque ou tecla.
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ctx ||= new Context();
    if (ctx.state === "suspended") ctx.resume();
  }
  addEventListener("pointerdown", unlock);
  addEventListener("keydown", unlock);

  function fade(node, volume, start, time) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + time);
    node.connect(gain);
    gain.connect(ctx.destination);
    node.start(start);
    node.stop(start + time);
  }
  function tone(from, to, time, type = "square", volume = 0.1, delay = 0) {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + time);
    fade(osc, volume, start, time);
  }
  function noise(time, cutoff, volume = 0.2) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * time), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    source.connect(filter);
    const start = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + time);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(start);
  }
  const melody = (notes, step, type) => notes.forEach((note, i) => tone(note, note, step * 1.6, type, 0.1, i * step));

  const sounds = {
    bid: () => melody([880, 1320], 0.06, "square"),
    tick: () => tone(1000, 900, 0.07),
    enter: () => tone(200, 900, 0.3, "sawtooth", 0.07),
    sold: () => { noise(0.12, 900); melody([523, 784], 0.1, "triangle"); },
    chat: () => tone(600, 900, 0.08, "sine"),
    charge: () => { tone(80, 600, 0.8, "sawtooth"); noise(0.8, 700, 0.1); },
    hit: () => { tone(500, 90, 0.18, "sawtooth"); noise(0.14, 1800); },
    critical: () => { tone(900, 60, 0.4, "sawtooth", 0.16); noise(0.35, 3000, 0.3); },
    dodge: () => tone(1200, 300, 0.12, "sine"),
    heal: () => melody([523, 659, 880], 0.07, "sine"),
    ko: () => { tone(160, 35, 0.6, "square", 0.16); noise(0.5, 500, 0.35); },
    win: () => melody([523, 659, 784, 1047], 0.13, "square")
  };
  function play(name) {
    const now = Date.now();
    if (muted || ctx?.state !== "running" || now - (last[name] || 0) < 120) return;
    last[name] = now;
    sounds[name]();
  }

  const button = document.getElementById("soundBtn");
  const label = () => { button.textContent = muted ? "🔇 Sem som" : "🔊 Som"; };
  button.addEventListener("click", () => {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch { /* sem armazenamento */ }
    label();
    unlock();
  });
  label();

  let previous = null;
  socket.on("room:update", state => {
    const before = previous;
    previous = state;
    if (!before || before.code !== state.code) return;
    const old = before.auction;
    const auction = state.auction;
    if (auction && old?.character.id !== auction.character.id) play("enter");
    else if (auction && auction.currentBid > old.currentBid) play("bid");
    else if (!auction && old?.highestBidder) play("sold");
    if (state.phase === "finished" && before.phase !== "finished") play("win");
  });
  socket.on("room:chat", message => { if (message.playerId !== myId) play("chat"); });
  socket.on("battle:arena:start", () => play("charge"));

  const showTurn = window.applyBattleTurn;
  window.applyBattleTurn = turn => {
    showTurn(turn);
    play(turn.knockedOut ? "ko" : turn.actionType === "heal" ? "heal" : turn.dodged ? "dodge" : turn.critical ? "critical" : "hit");
  };

  // Bipes nos segundos finais do leilão e da preparação.
  function countdown(timerId, panelId, from) {
    const timer = document.getElementById(timerId);
    let shown = 0;
    new MutationObserver(() => {
      const second = Number(timer.textContent.match(/\d+/)?.[0]);
      const visible = !document.getElementById(panelId).classList.contains("hidden");
      if (visible && second !== shown && second > 0 && second <= from) play("tick");
      shown = second;
    }).observe(timer, { childList: true, characterData: true, subtree: true });
  }
  countdown("timer", "auctionPanel", 3);
  countdown("prepTimer", "strategyPanel", 5);
})();
