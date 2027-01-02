const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const STARTING_CREDITS = 100;
const TEAM_SIZE = 5;
const AUCTION_POOL_SIZE_DUEL = 24;
const AUCTION_POOL_SIZE_LEAGUE = 52;
const AUCTION_SECONDS = 10;
const PREPARATION_SECONDS = 60;
const SUDDEN_DEATH_SECONDS = 3;
const BATTLE_TURN_DELAY_MS = 900; // pausa mais longa para acompanhar a queda do HP a cada ação
const MARKET_DURATION_MS = 5 * 60 * 1000;
const MATCH_INTRO_MS = 2400; // anúncio dos participantes antes do início de cada confronto
const VICTORY_ANIMATION_MS = 2400; // comemoração visível ao fim de cada confronto
const BETWEEN_CONFRONTS_MS = VICTORY_ANIMATION_MS + 450; // a próxima luta começa após a comemoração
const HOST_HANDOFF_DELAY_MS = 8000; // janela para reconexão rápida antes de trocar o anfitrião
const PLAYER_IDLE_MS = 180000; // três minutos sem interação humana
const READY_GRACE_MS = 2200; // evita que um navegador lento segure toda a sala
const BATTLE_WATCHDOG_EXTRA_MS = 5000; // margem de segurança após a duração prevista
const MIN_BATTLE_WATCHDOG_MS = 10000;
const OFFLINE_GRACE_MS = 5 * 60 * 1000;
const MAX_CHAT_LENGTH = 240;
const BOT_NAMES = ["IA Vegeta", "IA Gohan", "IA Piccolo", "IA Trunks", "IA Freeza", "IA Broly", "IA Cell", "IA Kuririn", "IA Android 18", "IA Bills"];
const ROOM_MODES = {
  all: { label: "Universo Dragon Ball", shortLabel: "UNIVERSO COMPLETO", description: "Dragon Ball Z, filmes, GT e Super no mesmo catálogo." }
};
const CHARACTER_API = "https://dragonball-api.com/api";
const CATALOG_CACHE = path.join(__dirname, "data", "character-catalog.json");

let CHARACTERS = [];
let CATALOG_SOURCE = "fallback";
const rooms = new Map();

const FALLBACK_CHARACTERS = [
  { id: "goku", name: "Goku", form: "Forma base", image: "https://dragonball-api.com/characters/goku_normal.webp", ki: "60.000.000", maxKi: "90 Septillion" },
  { id: "vegeta", name: "Vegeta", form: "Forma base", image: "https://dragonball-api.com/characters/vegeta_normal.webp", ki: "54.000.000", maxKi: "19.84 Septillion" },
  { id: "gohan", name: "Gohan", form: "Forma base", image: "https://dragonball-api.com/characters/gohan.webp", ki: "45.000.000", maxKi: "40 Septillion" },
  { id: "piccolo", name: "Piccolo", form: "Forma base", image: "https://dragonball-api.com/characters/piccolo.webp", ki: "2.000.000", maxKi: "500.000.000" },
  { id: "freeza", name: "Freeza", form: "Forma base", image: "https://dragonball-api.com/characters/freezer.webp", ki: "530.000", maxKi: "120.000.000" },
  { id: "broly", name: "Broly", form: "Forma base", image: "", ki: "1 Billion", maxKi: "1 Trillion" },
  { id: "cell", name: "Cell", form: "Forma perfeita", image: "", ki: "900.000.000", maxKi: "1 Billion" },
  { id: "trunks", name: "Trunks", form: "Forma base", image: "", ki: "50.000.000", maxKi: "37.4 Septillion" },
  { id: "android18", name: "Androide 18", form: "Forma base", image: "", ki: "80.000.000", maxKi: "500.000.000" },
  { id: "majinbuu", name: "Majin Boo", form: "Forma base", image: "", ki: "90.000.000", maxKi: "1 Billion" },
  { id: "beerus", name: "Bills", form: "Deus da Destruição", image: "", ki: "1 Trillion", maxKi: "1 Septillion" },
  { id: "kuririn", name: "Kuririn", form: "Forma base", image: "", ki: "75.000", maxKi: "500.000" },
  { id: "goku-ssj4", name: "Goku", form: "Super Saiyan 4", image: "", ki: "1 Trillion" },
  { id: "vegeta-ssj4", name: "Vegeta", form: "Super Saiyan 4", image: "", ki: "1 Trillion" },
  { id: "gogeta-ssj4", name: "Gogeta", form: "Super Saiyan 4", image: "", ki: "2 Trillion" },
  { id: "baby-vegeta", name: "Baby Vegeta", form: "Forma final", image: "", ki: "1 Trillion" },
  { id: "omega-shenron", name: "Omega Shenron", form: "Forma final", image: "", ki: "2 Trillion" },
  { id: "super-17", name: "Super 17", form: "Forma final", image: "", ki: "1 Trillion" },
  { id: "pan-gt", name: "Pan", form: "Dragon Ball GT", image: "", ki: "500 Million" },
  { id: "uub-gt", name: "Uub", form: "Majuub", image: "", ki: "1 Trillion" },
  { id: "whis", name: "Whis", form: "Anjo", image: "", ki: "1 Septillion" },
  { id: "goku-ssg", name: "Goku", form: "Super Saiyan God", image: "", ki: "1 Septillion" },
  { id: "vegeta-blue", name: "Vegeta", form: "Super Saiyan Blue", image: "", ki: "1 Septillion" },
  { id: "goku-ui", name: "Goku", form: "Instinto Superior", image: "", ki: "1 Octillion" },
  { id: "jiren", name: "Jiren", form: "Poder total", image: "", ki: "1 Septillion" },
  { id: "hit", name: "Hit", form: "Assassino", image: "", ki: "1 Septillion" },
  { id: "goku-black", name: "Goku Black", form: "Super Saiyajin Rosé", image: "", ki: "1 Septillion" },
  { id: "zamasu", name: "Zamasu", form: "Fusão", image: "", ki: "1 Septillion" },
  { id: "broly-super", name: "Broly", form: "Super Saiyajin Full Power", image: "", ki: "1 Octillion" },
  { id: "kefla", name: "Kefla", form: "Super Saiyajin", image: "", ki: "1 Septillion" },
  { id: "caulifla", name: "Caulifla", form: "Super Saiyajin 2", image: "", ki: "1 Septillion" },
  { id: "kale", name: "Kale", form: "Super Saiyajin Lendária", image: "", ki: "1 Septillion" },
  { id: "toppo", name: "Toppo", form: "Deus da Destruição", image: "", ki: "1 Septillion" },
  { id: "bardock", name: "Bardock", form: "Forma base", image: "", ki: "10.000" },
  { id: "raditz", name: "Raditz", form: "Forma base", image: "", ki: "1.500" },
  { id: "nappa", name: "Nappa", form: "Forma base", image: "", ki: "4.000" },
  { id: "zarbon", name: "Zarbon", form: "Forma base", image: "", ki: "23.000" },
  { id: "dodoria", name: "Dodoria", form: "Forma base", image: "", ki: "22.000" },
  { id: "ginyu", name: "Capitão Ginyu", form: "Forma base", image: "", ki: "120.000" },
  { id: "recoome", name: "Recoome", form: "Forma base", image: "", ki: "40.000" },
  { id: "jeice", name: "Jeice", form: "Forma base", image: "", ki: "40.000" },
  { id: "burter", name: "Burter", form: "Forma base", image: "", ki: "40.000" },
  { id: "guldo", name: "Guldo", form: "Forma base", image: "", ki: "10.000" },
  { id: "android16", name: "Androide 16", form: "Forma base", image: "", ki: "400.000.000" },
  { id: "android17", name: "Androide 17", form: "Forma base", image: "", ki: "450.000.000" },
  { id: "android19", name: "Androide 19", form: "Forma base", image: "", ki: "100.000.000" },
  { id: "android20", name: "Dr. Gero", form: "Androide 20", image: "", ki: "100.000.000" },
  { id: "goten", name: "Goten", form: "Forma base", image: "", ki: "60.000.000" },
  { id: "gotenks", name: "Gotenks", form: "Super Saiyajin 3", image: "", ki: "1 Billion" },
  { id: "videl", name: "Videl", form: "Forma base", image: "", ki: "50" },
  { id: "chichi", name: "Chi-Chi", form: "Forma base", image: "", ki: "130" },
  { id: "dende", name: "Dende", form: "Namekuseijin", image: "", ki: "100" },
  { id: "mr-satan", name: "Mr. Satan", form: "Forma base", image: "", ki: "50" },
  { id: "nail", name: "Nail", form: "Forma base", image: "", ki: "42.000" },
  { id: "dabura", name: "Dabura", form: "Rei do Mundo das Trevas", image: "", ki: "4 Billion" },
  { id: "babidi", name: "Babidi", form: "Feiticeiro", image: "", ki: "1.000" },
  { id: "supreme-kai", name: "Supremo Senhor Kaioh", form: "Supremo Kai", image: "", ki: "1 Billion" },
  { id: "king-kai", name: "Senhor Kaioh", form: "Forma base", image: "", ki: "3.500" },
  { id: "yajirobe", name: "Yajirobe", form: "Forma base", image: "", ki: "970" },
  { id: "piccolo-orange", name: "Piccolo", form: "Orange Form", image: "", ki: "500 Billion", race: "Namekian" },
  { id: "gohan-beast", name: "Gohan", form: "Beast", image: "", ki: "1 Octillion", race: "Saiyan" },
  { id: "frieza-golden", name: "Freeza", form: "Golden Form", image: "", ki: "1 Septillion", race: "Frieza Race" },
  { id: "goku-ssj2", name: "Goku", form: "Super Saiyan 2", image: "", ki: "100 Billion", race: "Saiyan" },
  { id: "goku-ssj3", name: "Goku", form: "Super Saiyan 3", image: "", ki: "400 Billion", race: "Saiyan" },
  { id: "goku-blue", name: "Goku", form: "Super Saiyan Blue", image: "", ki: "1 Septillion", race: "Saiyan" },
  { id: "goku-ui-sign", name: "Goku", form: "Ultra Instinct Sign", image: "", ki: "1 Octillion", race: "Saiyan" },
  { id: "vegeta-ssg", name: "Vegeta", form: "Super Saiyan God", image: "", ki: "1 Septillion", race: "Saiyan" },
  { id: "gogeta-blue", name: "Gogeta", form: "Super Saiyan Blue", image: "", ki: "1 Octillion", race: "Saiyan" },
  { id: "vegetto-blue", name: "Vegetto", form: "Super Saiyan Blue", image: "", ki: "1 Octillion", race: "Saiyan" },
  { id: "gamma-1", name: "Gamma 1", form: "Forma base", image: "", ki: "700 Billion", race: "Android" },
  { id: "gamma-2", name: "Gamma 2", form: "Forma base", image: "", ki: "700 Billion", race: "Android" },
  { id: "cell-max", name: "Cell Max", form: "Forma máxima", image: "", ki: "1 Octillion", race: "Bio-Android" },
  { id: "cabba", name: "Cabba", form: "Super Saiyan 2", image: "", ki: "300 Billion", race: "Saiyan" },
  { id: "frost", name: "Frost", form: "Forma final", image: "", ki: "500 Billion", race: "Frieza Race" },
  { id: "syn-shenron", name: "Syn Shenron", form: "Forma base", image: "", ki: "1 Trillion" },
  { id: "nuova-shenron", name: "Nuova Shenron", form: "Forma base", image: "", ki: "900 Billion" },
  { id: "eis-shenron", name: "Eis Shenron", form: "Forma base", image: "", ki: "850 Billion" },
  { id: "rage-shenron", name: "Rage Shenron", form: "Forma base", image: "", ki: "650 Billion" },
  { id: "naturon-shenron", name: "Naturon Shenron", form: "Forma base", image: "", ki: "700 Billion" },
  { id: "oceanus-shenron", name: "Oceanus Shenron", form: "Forma base", image: "", ki: "700 Billion" },
  { id: "haze-shenron", name: "Haze Shenron", form: "Forma base", image: "", ki: "600 Billion" },
  { id: "wu-shenron", name: "Wu Shenron", form: "Forma base", image: "", ki: "650 Billion" },
  { id: "liu-shenron", name: "Liu Shenron", form: "Forma base", image: "", ki: "650 Billion" },
  // Reforço do elenco clássico: guerreiros, aliados e antagonistas dos arcos Z e filmes.
  { id: "yamcha", name: "Yamcha", form: "Forma base", image: "", ki: "50.000" },
  { id: "tien", name: "Tenshinhan", form: "Forma base", image: "", ki: "40.000" },
  { id: "chiaotzu", name: "Chiaotzu", form: "Forma base", image: "", ki: "1.500" },
  { id: "master-roshi", name: "Mestre Kame", form: "Forma base", image: "", ki: "139" },
  { id: "bulma", name: "Bulma", form: "Forma base", image: "", ki: "12" },
  { id: "king-cold", name: "Rei Cold", form: "Forma base", image: "", ki: "500 Million" },
  { id: "pikkon", name: "Pikkon", form: "Forma base", image: "", ki: "600 Million" },
  { id: "cooler", name: "Cooler", form: "Forma final", image: "", ki: "1 Billion" },
  { id: "janemba", name: "Janemba", form: "Super Janemba", image: "", ki: "1 Billion" },
  { id: "turles", name: "Turles", form: "Forma base", image: "", ki: "500 Million" },
  { id: "lord-slug", name: "Slug", form: "Forma final", image: "", ki: "400 Million" },
  { id: "garlic-jr", name: "Garlic Jr.", form: "Forma final", image: "", ki: "100 Million" },
  { id: "android-13", name: "Androide 13", form: "Forma base", image: "", ki: "700 Million" },
  { id: "android-14", name: "Androide 14", form: "Forma base", image: "", ki: "500 Million" },
  { id: "android-15", name: "Androide 15", form: "Forma base", image: "", ki: "500 Million" },
  { id: "bojack", name: "Bojack", form: "Forma base", image: "", ki: "800 Million" },
  { id: "tapion", name: "Tapion", form: "Forma base", image: "", ki: "650 Million" },
  { id: "hirudegarn", name: "Hirudegarn", form: "Forma final", image: "", ki: "1 Billion" },
  { id: "spopovich", name: "Spopovich", form: "Forma base", image: "", ki: "500" },
  { id: "yamu", name: "Yamu", form: "Forma base", image: "", ki: "400" },
  { id: "pui-pui", name: "Pui Pui", form: "Forma base", image: "", ki: "1.000" },
  { id: "yakon", name: "Yakon", form: "Forma base", image: "", ki: "2.000" },
  { id: "gohan-ssj2", name: "Gohan", form: "Super Saiyan 2", image: "", ki: "1 Billion" },
  { id: "gohan-ultimate", name: "Gohan", form: "Ultimate", image: "", ki: "1 Billion" },
  { id: "vegeta-ssj2", name: "Vegeta", form: "Super Saiyan 2", image: "", ki: "900 Million" },
  { id: "trunks-ssj", name: "Trunks", form: "Super Saiyan", image: "", ki: "800 Million" },
  { id: "broly-legendary", name: "Broly", form: "Legendary Super Saiyan", image: "", ki: "1 Billion" },
  // GT: aliados e antagonistas adicionais, separados das versões de Z e Super.
  { id: "giru", name: "Giru", form: "Forma base", image: "", ki: "100" },
  { id: "general-rildo", name: "General Rildo", form: "Forma base", image: "", ki: "800 Billion" },
  { id: "ledgic", name: "Ledgic", form: "Forma base", image: "", ki: "700 Billion" },
  { id: "dr-myuu", name: "Dr. Myuu", form: "Forma base", image: "", ki: "300 Billion" },
  { id: "luud", name: "Luud", form: "Forma final", image: "", ki: "500 Billion" },
  { id: "dolltaki", name: "Dolltaki", form: "Forma base", image: "", ki: "100" },
  { id: "baby-golden-great-ape", name: "Baby Vegeta", form: "Golden Great Ape", image: "", ki: "2 Trillion" },
  // Super: deuses, guerreiros dos universos e personagens de Super Hero.
  { id: "champa", name: "Champa", form: "Deus da Destruição", image: "", ki: "1 Septillion" },
  { id: "vados", name: "Vados", form: "Anjo", image: "", ki: "1 Septillion" },
  { id: "jaco", name: "Jaco", form: "Patrulheiro Galáctico", image: "", ki: "5.000" },
  { id: "gowasu", name: "Gowasu", form: "Supremo Kai", image: "", ki: "1 Billion" },
  { id: "zeno", name: "Zeno", form: "Rei de Tudo", image: "", ki: "1 Octillion" },
  { id: "grand-priest", name: "Grande Sacerdote", form: "Anjo", image: "", ki: "1 Octillion" },
  { id: "basil", name: "Basil", form: "Forma base", image: "", ki: "500 Billion" },
  { id: "lavender", name: "Lavender", form: "Forma base", image: "", ki: "500 Billion" },
  { id: "bergamo", name: "Bergamo", form: "Forma base", image: "", ki: "600 Billion" },
  { id: "magetta", name: "Magetta", form: "Forma base", image: "", ki: "550 Billion" },
  { id: "botamo", name: "Botamo", form: "Forma base", image: "", ki: "500 Billion" },
  { id: "anilaza", name: "Anilaza", form: "Forma base", image: "", ki: "900 Billion" },
  { id: "cheelai", name: "Cheelai", form: "Forma base", image: "", ki: "20.000" },
  { id: "lemo", name: "Lemo", form: "Forma base", image: "", ki: "15.000" },
  { id: "paragus", name: "Paragus", form: "Forma base", image: "", ki: "500 Million" },
  { id: "monaka", name: "Monaka", form: "Forma base", image: "", ki: "10" },
  { id: "sorbet", name: "Sorbet", form: "Forma base", image: "", ki: "1.000" },
  { id: "tagoma", name: "Tagoma", form: "Forma base", image: "", ki: "10 Million" },
  { id: "shisami", name: "Shisami", form: "Forma base", image: "", ki: "100 Million" }
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hashNumber(value) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededOffset(seed, label, range = 10) {
  const value = hashNumber(`${seed}:${label}`) % (range * 2 + 1);
  return value - range;
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Faixas internas de balanceamento. A Dragon Ball API fornece identificação,
// imagens e transformações; seus campos ki/maxKi não são tratados como uma
// escala oficial uniforme de poder entre todas as sagas.
const BASE_TIERS = [
  [/\b(grand priest|daishinkan|grande sacerdote)\b/, 98],
  [/\b(zeno|zen oh)\b/, 99],
  [/\b(whis|vados|marcarita)\b/, 95],
  [/\b(beerus|bills)\b/, 90],
  [/\b(champa|vermouth|vermod)\b/, 87],
  [/\b(jiren)\b/, 88],
  [/\b(gogeta|vegito|vegetto)\b/, 86],
  [/\b(goku black)\b/, 80],
  [/\b(zamasu)\b/, 80],
  [/\b(goku)\b/, 78],
  [/\b(vegeta)\b/, 77],
  [/\b(gohan)\b/, 77],
  [/\b(fr[eé]eza|freezer|frieza)\b/, 68],
  [/\b(broly)\b/, 74],
  [/\b(maj(in)? boo|buu)\b/, 76],
  [/\b(cell)\b/, 78],
  [/\b(piccolo)\b/, 72],
  [/\b(trunks)\b/, 71],
  [/\b(android 17|lazuli)\b/, 74],
  [/\b(android 18|numero 18)\b/, 73],
  [/\b(android 16)\b/, 72],
  [/\b(android 19|dr gero|gero)\b/, 73],
  [/\b(android 20)\b/, 73],
  [/\b(android 13)\b/, 75],
  [/\b(android 14|android 15)\b/, 73],
  [/\b(hit)\b/, 83],
  [/\b(dyspo|dispo)\b/, 79],
  [/\b(toppo)\b/, 81],
  [/\b(kefla)\b/, 83],
  [/\b(kale)\b/, 72],
  [/\b(caulifla)\b/, 67],
  [/\b(gotenks)\b/, 79],
  [/\b(goten)\b/, 66],
  [/\b(bardock)\b/, 63],
  [/\b(cooler)\b/, 77],
  [/\b(janemba)\b/, 81],
  [/\b(dabura)\b/, 71],
  [/\b(nail)\b/, 59],
  [/\b(dende|king kai|senhor kaioh|kaio)\b/, 40],
  [/\b(supreme kai|supremo senhor kaioh|kibito shin|kibitoshin|shin)\b/, 76],
  [/\b(babidi)\b/, 36],
  [/\b(uub|oob)\b/, 64],
  [/\b(tapion)\b/, 70],
  [/\b(ginyu)\b/, 59],
  [/\b(recoome)\b/, 60],
  [/\b(jeice)\b/, 57],
  [/\b(burter)\b/, 58],
  [/\b(guldo)\b/, 52],
  [/\b(zarbon)\b/, 58],
  [/\b(dodoria)\b/, 57],
  [/\b(nappa)\b/, 65],
  [/\b(raditz)\b/, 60],
  [/\b(krillin|kuririn)\b/, 63],
  [/\b(tien|tenshinhan)\b/, 64],
  [/\b(yajirobe)\b/, 48],
  [/\b(mr satan|hercule)\b/, 31],
  [/\b(pan)\b/, 64],
  [/\b(cabba)\b/, 67],
  [/\b(yamcha)\b/, 61],
  [/\b(master roshi|muten roshi|kame)\b/, 61],
  [/\b(launch|bulma|chi chi|videl)\b/, 35]
];

function parseKi(value) {
  if (value === null || value === undefined) return 0;
  const raw = String(value).trim().toLowerCase();
  if (!raw || raw === "unknown" || raw === "desconhecido") return 0;
  const match = raw.match(/[0-9]+(?:[.,][0-9]+)*/);
  if (!match) return 0;
  let amount = match[0];
  if (/^\d{1,3}(\.\d{3})+$/.test(amount)) amount = amount.replace(/\./g, "");
  else if (/^\d{1,3}(,\d{3})+$/.test(amount)) amount = amount.replace(/,/g, "");
  else amount = amount.replace(/,/g, ".");
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return 0;
  const units = [
    ["thousand", 1e3], ["million", 1e6], ["billion", 1e9], ["trillion", 1e12],
    ["quadrillion", 1e15], ["quintillion", 1e18], ["sextillion", 1e21],
    ["septillion", 1e24], ["octillion", 1e27], ["nonillion", 1e30],
    ["decillion", 1e33], ["googol", 1e100]
  ];
  const unit = units.find(([word]) => raw.includes(word));
  return numeric * (unit ? unit[1] : 1);
}

function baseTierFor(name, race, baseKi) {
  const normalized = normalizeText(name);
  const match = BASE_TIERS.find(([pattern]) => pattern.test(normalized));
  if (match) return match[1];
  const power = parseKi(baseKi);
  if (power > 0) {
    // KI base é uma pista secundária e comprimida, nunca uma escala linear.
    // O teto evita que um valor comunitário extremo transforme uma forma base em lendária.
    return clamp(39 + Math.log10(power + 1) * 4.2, 38, 82);
  }
  const species = normalizeText(race);
  if (species.includes("angel")) return 84;
  if (species.includes("god")) return 76;
  if (species.includes("frieza")) return 66;
  if (species.includes("saiyan")) return 65;
  if (species.includes("namek")) return 62;
  if (species.includes("android")) return 67;
  if (species.includes("majin")) return 65;
  if (species.includes("human")) return 54;
  return 59;
}

function formTierFor(form, baseTier) {
  const text = normalizeText(form);
  if (!text || text === "forma base" || text === "base") return baseTier;
  if (/black frieza|frieza black/.test(text)) return Math.max(baseTier + 22, 98);
  if (/god of destruction/.test(text)) return Math.max(baseTier + 12, 90);
  if (/mastered ultra instinct|perfected ultra instinct|ultra instinct sign|ultra instinct/.test(text)) return Math.max(baseTier + 19, 96);
  if (/ultra ego|beast|bestial/.test(text)) return Math.max(baseTier + 18, 94);
  if (/legendary super saiyan/.test(text)) return Math.max(baseTier + 18, 93);
  if (/super saiyan rose|saiyan rose|\brose\b/.test(text)) return Math.max(baseTier + 14, 91);
  if (/full power/.test(text)) return Math.max(baseTier + 15, 91);
  if (/orange piccolo|orange form/.test(text)) return Math.max(baseTier + 16, 91);
  if (/golden frieza|golden form|super saiyan blue|ssgss|super saiyan god super saiyan/.test(text)) return Math.max(baseTier + 14, 90);
  if (/super saiyan god|super saiyan 4|super saiyan four/.test(text)) return Math.max(baseTier + 12, 87);
  if (/super saiyan 3|super saiyan three/.test(text)) return Math.max(baseTier + 10, 85);
  if (/super saiyan 2|super saiyan two/.test(text)) return Math.max(baseTier + 7, 81);
  if (/super saiyan/.test(text)) return Math.max(baseTier + 4, 77);
  if (/final form|perfect cell|perfect form|forma perfeita|\bperfect\b|super buu|kid buu/.test(text)) return Math.max(baseTier + 9, 83);
  if (/great ape|ozaru/.test(text)) return Math.max(baseTier + 5, 70);
  if (/kaioken|kaio ken/.test(text)) return Math.min(97, baseTier + 5);
  if (/ultimate|potential unleashed/.test(text)) return Math.max(baseTier + 8, 84);
  return Math.min(96, baseTier + 3);
}

function makeStats(id, name, form, race, baseKi) {
  const normalizedName = normalizeText(name);
  const normalizedForm = normalizeText(form);
  const baseTier = baseTierFor(name, race, baseKi);
  const tier = clamp(formTierFor(form, baseTier), 30, 98);
  const bias = { forca: 0, velocidade: 0, tecnica: 0, defesa: 0, energia: 0 };

  if (/broly|jiren|nappa|cell/.test(normalizedName)) { bias.forca += 5; bias.defesa += 3; bias.velocidade -= 2; }
  if (/goku|vegeta|gohan|piccolo|hit|tien/.test(normalizedName)) { bias.tecnica += 5; bias.velocidade += 2; }
  if (/frieza|freezer|beerus|bills|zamasu|cell/.test(normalizedName)) { bias.energia += 5; bias.tecnica += 2; }
  if (/whis|vados|dyspo|burter/.test(normalizedName)) { bias.velocidade += 7; bias.tecnica += 3; }
  if (/piccolo|android 16|jiren|majin boo|buu/.test(normalizedName)) { bias.defesa += 5; }
  if (/ultra instinct/.test(normalizedForm)) { bias.velocidade += 7; bias.tecnica += 5; bias.defesa += 2; }
  if (/ultra ego/.test(normalizedForm)) { bias.forca += 8; bias.energia += 5; bias.defesa -= 3; }
  if (/legendary|full power/.test(normalizedForm)) { bias.forca += 7; bias.energia += 4; }
  if (/great ape|ozaru/.test(normalizedForm)) { bias.forca += 7; bias.velocidade -= 8; bias.tecnica -= 3; }
  if (/golden|blue|god|orange|beast/.test(normalizedForm)) { bias.energia += 6; }

  const stats = {
    forca: Math.round(clamp(tier + bias.forca + seededOffset(id, "forca", 3), 25, 99)),
    velocidade: Math.round(clamp(tier + bias.velocidade + seededOffset(id, "velocidade", 4), 25, 99)),
    tecnica: Math.round(clamp(tier + bias.tecnica + seededOffset(id, "tecnica", 4), 25, 99)),
    defesa: Math.round(clamp(tier + bias.defesa + seededOffset(id, "defesa", 4), 25, 99)),
    energia: Math.round(clamp(tier + bias.energia + seededOffset(id, "energia", 3), 25, 99))
  };
  stats.media = Math.round((stats.forca + stats.velocidade + stats.tecnica + stats.defesa + stats.energia) / 5);
  return stats;
}

function rarityFor(stats) {
  if (stats.media >= 91) return "Lendário";
  if (stats.media >= 83) return "Épico";
  if (stats.media >= 70) return "Raro";
  return "Comum";
}

const COLORS = ["#f59e0b", "#3b82f6", "#a855f7", "#22c55e", "#e879f9", "#16a34a", "#84cc16", "#60a5fa", "#f472b6", "#ec4899", "#c084fc", "#f97316"];


function createFallbackPortrait(character) {
  const name = String(character.name || "DB").trim();
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "DB";
  const rawColor = String(character.color || COLORS[hashNumber(character.id || name) % COLORS.length]);
  const color = /^#[0-9a-f]{6}$/i.test(rawColor) ? rawColor : "#e58b24";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#102b49"/><stop offset="1" stop-color="${color}"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="240" height="300" rx="28" fill="url(#bg)"/><circle cx="120" cy="105" r="105" fill="url(#glow)"/><path d="M41 270c5-57 31-91 79-91s74 34 79 91" fill="#0d1c2e" opacity=".9"/><circle cx="120" cy="112" r="48" fill="#182f48" stroke="#f4c46c" stroke-width="5"/><path d="M75 105l17-44 22 19 19-30 25 52-18-8-18 11-20-9z" fill="#17243a" stroke="#f4c46c" stroke-width="4" stroke-linejoin="round"/><path d="M20 27l8 18 18 8-18 8-8 18-8-18-18-8 18-8z" fill="#fff1b8" opacity=".9"/><path d="M212 37l6 13 13 6-13 6-6 13-6-13-13-6 13-6z" fill="#fff1b8" opacity=".75"/><rect x="17" y="235" width="206" height="48" rx="14" fill="#081a2d" fill-opacity=".78" stroke="#ffffff" stroke-opacity=".22"/><text x="120" y="268" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="30" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function resolveCharacterImages(characters) {
  const sourceByCharacterId = new Map();
  const sourceByName = new Map();
  for (const character of characters || []) {
    if (!/^https:\/\//i.test(String(character.image || ""))) continue;
    if (character.characterId !== null && character.characterId !== undefined) {
      const id = String(character.characterId);
      const current = sourceByCharacterId.get(id);
      const isBaseForm = normalizeText(canonicalFormLabel(character.form || "Forma base")) === "forma base";
      // A imagem da forma-base tem prioridade sobre a imagem de qualquer transformação.
      if (!current || isBaseForm) sourceByCharacterId.set(id, character);
    }
    const key = canonicalCharacterKey(character.name);
    const entries = sourceByName.get(key) || [];
    entries.push(character);
    sourceByName.set(key, entries);
  }

  return (characters || []).map(character => {
    const modes = new Set(character.modes || []);
    let source = null;
    if (!/^https:\/\//i.test(String(character.image || ""))) {
      if (character.characterId !== null && character.characterId !== undefined) {
        source = sourceByCharacterId.get(String(character.characterId)) || null;
      }
      if (!source) {
        const candidates = (sourceByName.get(canonicalCharacterKey(character.name)) || [])
          .filter(candidate => (candidate.modes || []).some(mode => modes.has(mode)))
          .sort((a, b) => Number(normalizeText(a.form) !== "forma base") - Number(normalizeText(b.form) !== "forma base"));
        source = candidates[0] || null;
      }
    }
    const fallbackImage = createFallbackPortrait(character);
    const image = /^https:\/\//i.test(String(character.image || "")) ? character.image : (source?.image || fallbackImage);
    return { ...character, image, fallbackImage, imageFallback: image === fallbackImage };
  });
}

function canonicalFormLabel(value) {
  let form = String(value || "Forma base").trim();
  const normalized = normalizeText(form);
  const aliases = [
    [/\bssj\s*4\b|\bsuper saiyan 4\b/, "Super Saiyan 4"],
    [/\bssj\s*3\b|\bsuper saiyan 3\b/, "Super Saiyan 3"],
    [/\bssj\s*2\b|\bsuper saiyan 2\b/, "Super Saiyan 2"],
    [/\bssj\s*blue\b|\bssjb\b|\bssgss\b|\bsuper saiyan blue\b|\bsuper saiyan god super saiyan\b/, "Super Saiyan Blue"],
    [/\bssj\s*god\b|\bssg\b|\bsuper saiyan god\b/, "Super Saiyan God"],
    [/\bsuper saiyan rose\b|\bssj rose\b|\bros[eé]\b/, "Super Saiyan Rosé"],
    [/\blegendary\b/, "Legendary Super Saiyan"],
    [/\bfull power\b/, "Full Power"],
    [/\bssj\b|\bsuper saiyan\b/, "Super Saiyan"],
    [/\bmui\b|\bmastered ultra instinct\b|\bperfected ultra instinct\b/, "Mastered Ultra Instinct"],
    [/\bui sign\b|\bultra instinct sign\b/, "Ultra Instinct Sign"],
    [/\bui\b|\bultra instinct\b/, "Ultra Instinct"],
    [/\bue\b|\bultra ego\b/, "Ultra Ego"],
    [/\bbeast\b|\bbeast form\b/, "Beast"],
    [/\bgolden\b|\bgold form\b/, "Golden Form"],
    [/\bblack frieza\b|\bfrieza black\b|^black(?: form)?$/, "Black Frieza"],
    [/\borange\b/, "Orange Form"],
    [/\bfinal form\b/, "Final Form"],
    [/\bperfect\b/, "Perfect Form"],
    [/\bultimate\b|\bpotential unleashed\b/, "Ultimate"],
    [/\bkaioken\b|\bkaio ken\b/, "Kaioken"]
  ];
  for (const [pattern, label] of aliases) if (pattern.test(normalized)) return label;
  return form;
}

function normalizeCharacter(raw, type, knownCharacters = []) {
  const explicitParent = raw.character?.name || raw.characterName || raw.owner?.name || raw.baseCharacter?.name || "";
  const rawName = String(raw.name || "Guerreiro desconhecido").trim();
  let parentName = String(explicitParent || "").trim();
  let formName = rawName;

  if (type === "transformation" && !parentName) {
    // O endpoint de lista de transformações usa nomes compostos, por exemplo "Goku SSJ".
    // Associa o prefixo mais longo ao personagem-base para não classificar SSJ como forma base.
    const candidates = [...knownCharacters].sort((a, b) => String(b.name || "").length - String(a.name || "").length);
    const normalizedRaw = normalizeText(rawName);
    const parent = candidates.find(character => {
      const normalizedParent = normalizeText(character.name);
      return normalizedRaw.startsWith(`${normalizedParent} `);
    });
    if (parent) {
      parentName = String(parent.name);
      formName = rawName.slice(String(parent.name).length).trim();
    }
  }

  const name = type === "transformation" && parentName ? parentName : rawName;
  const form = type === "transformation" ? canonicalFormLabel(formName) : "Forma base";
  const id = `${type}-${raw.id ?? hashNumber(`${name}:${form}`)}`;
  const race = raw.race || raw.character?.race || knownCharacters.find(character => normalizeText(character.name) === normalizeText(name))?.race || "";
  const stats = makeStats(id, name, form, race, raw.ki || raw.baseKi);
  const imageCandidates = [
    raw.image,
    raw.image?.url,
    raw.image?.secure_url,
    raw.imageUrl,
    raw.imageURL,
    raw.image_url,
    raw.character?.image,
    raw.character?.image?.url,
    raw.character?.imageUrl,
    raw.transformation?.image,
    raw.transformation?.image?.url
  ];
  const image = imageCandidates
    .map(value => typeof value === "string" ? value.trim() : "")
    .find(value => /^https:\/\//i.test(value)) || "";
  return {
    id,
    name,
    form,
    race: String(race || ""),
    affiliation: String(raw.affiliation || ""),
    characterId: raw.character?.id ?? raw.characterId ?? (type === "character" ? raw.id ?? null : null),
    rarity: rarityFor(stats),
    image,
    stats,
    openingBid: 1,
    color: COLORS[hashNumber(id) % COLORS.length]
  };
}

function canonicalCharacterKey(value) {
  let key = normalizeText(value)
    .replace(/^son /, "")
    .replace(/^android number /, "android ")
    .replace(/^android #/, "android ")
    .replace(/^freezer$/, "freeza")
    .replace(/^frieza$/, "freeza")
    .replace(/^kuririn$/, "krillin")
    .replace(/^tenshinhan$/, "tien")
    .replace(/^picolo$/, "piccolo")
    .replace(/^capitao ginyu$/, "captain ginyu")
    .replace(/^androide (\d+)$/, "android $1")
    .replace(/^mestre kame$/, "master roshi")
    .replace(/^senhor kaioh$/, "king kai")
    .replace(/^supremo senhor kaioh$/, "supreme kai")
    .replace(/^rei cold$/, "king cold")
    .replace(/^slug$/, "lord slug")
    .replace(/^majin boo$/, "majin buu")
    .replace(/^boo$/, "buu")
    .replace(/^grande sacerdote$/, "grand priest");

  // A Dragon Ball API identifica o Dr. Gero como Android 20. O catálogo
  // complementar usa "Dr. Gero"; sem este alias, a imagem oficial não era
  // associada e o jogador recebia apenas o avatar genérico com as iniciais.
  if (["dr gero", "android 20 dr gero", "dr gero android 20"].includes(key)) {
    key = "android 20";
  }
  // Outros nomes alternativos frequentes entre a API e o catálogo local.
  if (key === "bills") key = "beerus";
  if (key === "ginyu") key = "captain ginyu";
  if (key === "hercule" || key === "mister satan") key = "mr satan";
  if (key === "muten roshi" || key === "kame sennin") key = "master roshi";

  // Algumas listagens escrevem a forma antes ou depois do nome-base.
  if (["orange piccolo", "piccolo orange", "orange picolo", "picolo orange"].includes(key)) key = "piccolo";
  if (["beast gohan", "gohan beast", "bestial gohan", "gohan bestial"].includes(key)) key = "gohan";
  if (key === "super android 17" || key === "android super 17") key = "super 17";
  if (key === "general rilldo") key = "general rildo";
  if (key === "li shenron") key = "liu shenron";
  return key;
}

const CLASSIC_BASES = new Set([
  "goku", "vegeta", "gohan", "piccolo", "freeza", "trunks", "krillin", "yamcha", "tien", "chiaotzu",
  "raditz", "nappa", "bardock", "zarbon", "dodoria", "captain ginyu", "ginyu", "recoome", "jeice", "burter", "guldo", "king cold",
  "android 16", "android 17", "android 18", "android 19", "android 20", "dr gero", "cell", "majin buu", "buu", "goten", "gotenks",
  "dabura", "babidi", "supreme kai", "kibito", "kibito kai", "elder kai", "dende", "nail", "mr satan", "hercule", "videl", "chi chi", "bulma",
  "master roshi", "yajirobe", "king kai", "pikkon", "broly", "gogeta", "vegetto", "vegito", "cooler", "janemba", "tapion", "android 13", "android 14", "android 15", "bojack", "hirudegarn",
  "turles", "lord slug", "garlic jr", "spopovich", "yamu", "pui pui", "yakon"
]);
const GT_SHARED_BASES = new Set([
  "goku", "vegeta", "gohan", "piccolo", "freeza", "trunks", "krillin", "yamcha", "tien", "android 17", "android 18",
  "pan", "uub", "majin buu", "buu", "goten", "bulma", "master roshi", "dende", "chi chi", "videl", "mr satan", "hercule", "yajirobe"
]);
const SUPER_SHARED_BASES = new Set([
  "goku", "vegeta", "gohan", "piccolo", "freeza", "trunks", "krillin", "android 17", "android 18", "majin buu", "buu",
  "goten", "gotenks", "pan", "master roshi", "tien", "yamcha", "bulma", "dende", "chi chi", "videl", "king kai", "supreme kai",
  "kibito", "yajirobe", "mr satan", "hercule", "vegetto", "vegito", "gogeta"
]);
const SUPER_ONLY_BASES = new Set([
  "beerus", "bills", "whis", "champa", "vados", "jaco", "sorbet", "tagoma", "shisami", "sisami", "monaka",
  "goku black", "zamasu", "fused zamasu", "hit", "jiren", "dyspo", "toppo", "kefla", "caulifla", "kale", "cabba", "frost",
  "gowasu", "zeno", "grand priest", "daishinkan", "basil", "lavender", "bergamo", "magetta", "botamo", "anilaza", "ganos",
  "gamma 1", "gamma 2", "cell max", "cheelai", "lemo", "paragus", "broly super", "caway", "roasie", "kunshi", "prum", "obuni"
]);
const GT_ONLY_BASES = new Set([
  "baby", "baby vegeta", "super 17", "majuub", "giru", "general rildo", "rildo", "ledgic", "dr myuu", "luud", "dolltaki",
  "omega shenron", "syn shenron", "li shenron", "liu shenron", "wu shenron", "nuova shenron", "nuova", "eis shenron", "eis", "san shenron",
  "su shenron", "oceanus shenron", "naturon shenron", "rage shenron", "haze shenron", "four star dragon", "seven star dragon"
]);

function getCharacterModes(character) {
  const rawName = normalizeText(character.name);
  const name = canonicalCharacterKey(character.name);
  const form = normalizeText(character.form);
  const rawId = String(character.id || "").toLowerCase();
  const id = normalizeText(character.id);
  const text = `${rawName} ${name} ${form} ${id}`;
  const orangePiccoloVariant = name === "piccolo" && (/orange/.test(form) || /(?:orange .*piccolo|piccolo .*orange|picolo .*orange)/.test(rawName) || /(?:piccolo|picolo)[-_ ]orange|orange[-_ ]piccolo/.test(rawId));
  const beastGohanVariant = name === "gohan" && (/beast|bestial/.test(form) || /(?:beast .*gohan|gohan .*beast)/.test(rawName) || /gohan[-_ ]beast|beast[-_ ]gohan/.test(rawId));

  // Material de DAIMA e arcos exclusivos do mangá não pertence aos três elencos de anime.
  if (/\b(glorio|panzy|gomah|degesu|arinsu|hybis|neva|tamagami|marba|kadan|majin kuu|majin duu|kuu|duu)\b/.test(text) || /\bmini\b/.test(form)) return [];
  if (/\b(moro|merus|granolah|gas|elec|heeters|ultra ego)\b/.test(text)) return [];

  // Broly tem duas continuidades distintas. O catálogo da API vincula a forma
  // Legendary ao Broly clássico; a versão de Super exige identificação explícita
  // (ID complementar ou forma Full Power), para a versão Z não vazar para Super.
  if (name === "broly") {
    const parentCharacterId = Number(character.characterId);
    if (rawId === "broly-super" || /full power/.test(form) || /broly super/.test(rawName)) return ["super"];
    if (rawId === "broly" || rawId === "broly-legendary" || rawId === "character-68" || parentCharacterId === 68 || /legendary super saiyan/.test(form)) return ["dbz_classico"];
    return ["dbz_classico"];
  }

  // Algumas entradas do catálogo já representam uma versão contextual da personagem.
  if (name === "pan" && (rawId === "pan-gt" || /dragon ball gt/.test(form))) return ["gt"];

  // Formas exclusivas de GT têm prioridade sobre o personagem-base compartilhado.
  if (name === "android 17" && /super 17|hell fighter/.test(form)) return ["gt"];
  if (GT_ONLY_BASES.has(name) || /super saiyan 4|golden great ape|great ape baby|baby vegeta|majuub/.test(`${name} ${form}`)) return ["gt"];
  if (/\b(ssj4|super saiyan four)\b/.test(text)) return ["gt"];

  // Super: formas e personagens que não existiam na continuidade animada de Z/GT.
  const superForm = /super saiyan god|super saiyan blue|ssgss|ultra instinct|instinto superior|super saiyan rose|saiyan rose|golden form|black frieza|orange form|beast|bestial|rage form|super saiyan rage/.test(form);
  if (orangePiccoloVariant || beastGohanVariant || superForm || SUPER_ONLY_BASES.has(name)) return ["super"];
  if (name === "vegeta" && /majin/.test(form)) return ["dbz_classico"];

  const modes = [];
  if (CLASSIC_BASES.has(name)) modes.push("dbz_classico");
  if (GT_SHARED_BASES.has(name)) modes.push("gt");
  if (SUPER_SHARED_BASES.has(name) || SUPER_ONLY_BASES.has(name)) modes.push("super");

  // Formas clássicas de personagens que também existem em GT/Super continuam nos modos
  // em que a personagem aparece; formas divinas/Orange/Beast já foram barradas acima.
  if (modes.length && /super saiyan|kaioken|ultimate|potential unleashed|final form|perfect form|perfect cell|super buu|kid buu|majin/.test(form)) {
    if (name === "goku" || name === "vegeta" || name === "gohan" || name === "trunks" || name === "freeza" || name === "piccolo" || name === "goten" || name === "gotenks") return modes;
  }
  return [...new Set(modes)];
}

function charactersForMode(mode = "all") {
  const catalog = CHARACTERS.length
    ? CHARACTERS
    : FALLBACK_CHARACTERS.map(character => ({ ...character, modes: getCharacterModes(character) }));
  return catalog.filter(character => {
    const modes = Array.isArray(character.modes) ? character.modes : getCharacterModes(character);
    return modes.length > 0 && (mode === "all" || modes.includes(mode));
  });
}

// Remove registros repetidos por identidade, forma e continuidade. Entradas da API
// vêm primeiro, para preservar retratos e metadados melhores que os do catálogo local.
function deduplicateCharacters(characters) {
  const seen = new Set();
  const result = [];
  for (const character of characters || []) {
    const modes = [...new Set((Array.isArray(character.modes) ? character.modes : getCharacterModes(character)) || [])].sort();
    if (!modes.length) continue;
    const key = [
      canonicalCharacterKey(character.name),
      normalizeText(canonicalFormLabel(character.form || "Forma base")),
      modes.join(",")
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ ...character, modes });
  }
  return result;
}

const TEAM_CLASSES = [
  { key: "defesa", label: "Defesa", short: "DEF", score: s => s.defesa * 1.0 + s.forca * 0.08 },
  { key: "ataque", label: "Ataque", short: "ATQ", score: s => s.forca * 0.58 + s.tecnica * 0.30 + s.energia * 0.12 },
  { key: "movimentacao", label: "Movimentação", short: "MOV", score: s => s.velocidade * 0.72 + s.tecnica * 0.28 },
  { key: "energia", label: "Ataque de energia", short: "ENE", score: s => s.energia * 0.68 + s.tecnica * 0.32 },
  { key: "recuperacao", label: "Recuperação de Ki", short: "KI", score: s => s.energia * 0.38 + s.defesa * 0.24 + s.tecnica * 0.38 }
];

function assignTeamClasses(team) {
  if (!Array.isArray(team) || !team.length) return [];
  const validKeys = new Set(TEAM_CLASSES.map(role => role.key));
  const roleByKey = new Map(TEAM_CLASSES.map(role => [role.key, role]));

  // Quando o jogador troca posições na preparação, os papéis passam a ser fixos.
  // Assim, a otimização automática não desfaz a escolha manual ao atualizar a sala.
  const manualKeys = team.map(character => character.classKey);
  if (team.length === TEAM_SIZE && team.every(character => character.classManual && validKeys.has(character.classKey)) && new Set(manualKeys).size === TEAM_SIZE) {
    return team.map(character => {
      const role = roleByKey.get(character.classKey);
      return { ...character, classLabel: role.label, classShort: role.short };
    });
  }

  const roles = TEAM_CLASSES.slice(0, Math.min(TEAM_CLASSES.length, team.length));
  let bestScore = -Infinity;
  let bestAssignment = [];
  const search = (roleIndex, remaining, assignment, total) => {
    if (roleIndex >= roles.length) {
      if (total > bestScore) { bestScore = total; bestAssignment = [...assignment]; }
      return;
    }
    for (const characterIndex of remaining) {
      const stats = team[characterIndex].stats || {};
      const nextRemaining = remaining.filter(index => index !== characterIndex);
      search(roleIndex + 1, nextRemaining, [...assignment, characterIndex], total + roles[roleIndex].score(stats));
    }
  };
  search(0, team.map((_, index) => index), [], 0);
  const byCharacter = new Map();
  bestAssignment.forEach((characterIndex, roleIndex) => byCharacter.set(characterIndex, roles[roleIndex]));
  return team.map((character, index) => {
    const role = byCharacter.get(index);
    return { ...character, classKey: role?.key || "reserva", classLabel: role?.label || "Reserva", classShort: role?.short || "RES" };
  });
}

const STRATEGIES = {
  equilibrado: { label: "Equilibrado", description: "Distribui pressão, proteção e suporte sem sacrificar um setor." },
  ataque: { label: "Ofensiva", description: "Aumenta o dano e procura derrubar primeiro o adversário mais ferido." },
  defesa: { label: "Defensiva", description: "Reduz o dano recebido e prolonga a sobrevivência do esquadrão." },
  tudo_ou_nada: { label: "Tudo ou nada", description: "Amplifica golpes críticos, mas deixa a equipe mais vulnerável." }
};

async function fetchAllPages(resource) {
  const firstUrl = `${CHARACTER_API}/${resource}?page=1&limit=100`;
  const firstResponse = await fetch(firstUrl, { signal: AbortSignal.timeout(9000) });
  if (!firstResponse.ok) throw new Error(`${resource}: HTTP ${firstResponse.status}`);
  const firstData = await firstResponse.json();
  let items = Array.isArray(firstData) ? firstData : (firstData.items || []);
  const totalPages = Number(firstData.meta?.totalPages || 1);
  for (let page = 2; page <= totalPages; page++) {
    const response = await fetch(`${CHARACTER_API}/${resource}?page=${page}&limit=100`, { signal: AbortSignal.timeout(9000) });
    if (!response.ok) throw new Error(`${resource} página ${page}: HTTP ${response.status}`);
    const data = await response.json();
    items = items.concat(Array.isArray(data) ? data : (data.items || []));
  }
  return items;
}

async function loadCatalog() {
  const curatedFallback = () => FALLBACK_CHARACTERS.map(item => {
    const normalized = normalizeCharacter(item, "character");
    const stats = makeStats(item.id, item.name, item.form || "Forma base", item.race || "", item.ki);
    const character = { ...normalized, id: item.id, form: canonicalFormLabel(item.form || "Forma base"), stats, rarity: rarityFor(stats), image: item.image };
    return { ...character, modes: getCharacterModes(character) };
  });

  try {
    const [rawCharacters, rawTransformations] = await Promise.all([
      fetchAllPages("characters"),
      fetchAllPages("transformations")
    ]);
    const characters = rawCharacters.map(item => ({
      ...item,
      race: item.race || ""
    }));
    const normalized = [
      ...characters.map(item => normalizeCharacter(item, "character")),
      ...rawTransformations.map(item => normalizeCharacter(item, "transformation", characters))
    ];
    const apiCatalog = deduplicateCharacters(normalized.map(character => ({
      ...character,
      modes: getCharacterModes(character)
    })));
    if (apiCatalog.length >= 45) {
      // A API oferece retratos e dados; o catálogo curado completa personagens e formas
      // que podem estar ausentes nela. A deduplicação preserva versões de sagas diferentes.
      CHARACTERS = resolveCharacterImages(deduplicateCharacters([...apiCatalog, ...curatedFallback()]));
      CATALOG_SOURCE = "Dragon Ball API + catálogo complementar";
      fs.mkdirSync(path.dirname(CATALOG_CACHE), { recursive: true });
      fs.writeFileSync(CATALOG_CACHE, JSON.stringify(CHARACTERS, null, 2), "utf8");
      console.log(`Catálogo atualizado: ${CHARACTERS.length} personagens e transformações (${apiCatalog.length} registros da API).`);
      return;
    }
    throw new Error(`A API retornou apenas ${apiCatalog.length} opções válidas após a classificação.`);
  } catch (error) {
    try {
      const cached = JSON.parse(fs.readFileSync(CATALOG_CACHE, "utf8"));
      if (Array.isArray(cached) && cached.length >= 12) {
        const cachedCatalog = cached.map(character => ({ ...character, modes: getCharacterModes(character) }));
        CHARACTERS = resolveCharacterImages(deduplicateCharacters([...cachedCatalog, ...curatedFallback()]));
        CATALOG_SOURCE = "cache local + catálogo complementar";
        console.log(`Usando catálogo em cache: ${CHARACTERS.length} opções. (${error.message})`);
        return;
      }
    } catch (_) { /* ainda não existe cache */ }

    CHARACTERS = resolveCharacterImages(deduplicateCharacters(curatedFallback()));
    CATALOG_SOURCE = "catálogo curado de contingência";
    console.warn(`Não foi possível acessar a Dragon Ball API. Usando catálogo de contingência. (${error.message})`);
  }
}

function makeCode() {
  let code;
  do { code = crypto.randomBytes(3).toString("hex").toUpperCase(); }
  while (rooms.has(code));
  return code;
}

const TRAIT_INFO = {
  instinto: "Instinto: esquiva muito mais",
  anjo: "Anjo: esquiva mais e causa +4,5% de dano",
  saiyajin: "Saiyajin: transforma com pouco HP (+20% de dano)",
  android: "Androide: +4% de dano",
  potencial: "Potencial: +6% de dano",
  destruidor: "Destruidor: +12% de dano",
  fusao: "Fusão: +4,5% de dano",
  guardiao: "Guardião: defesa 18% maior",
  assassino: "Assassino: mais golpes críticos e mais fortes",
  curandeiro: "Curandeiro: cura os aliados",
  regeneracao: "Regeneração: recupera HP ao agir",
  namekuseijin: "Namekuseijin: recupera HP ao agir",
  adaptacao: "Adaptação: recupera HP ao agir",
  guerreiro: "Guerreiro: sem efeito especial"
};

// O que o jogador precisa saber antes de dar o lance.
function auctionPreview(character, players) {
  const labels = team => teamSynergyFor(team).label.split(" · ").filter(label => label !== "Sem sinergia especial");
  return {
    move: signatureMoveFor(character),
    trait: TRAIT_INFO[combatTraitFor(character)] || TRAIT_INFO.guerreiro,
    newSynergies: Object.fromEntries(players.map(player => {
      const current = labels(player.team);
      return [player.id, labels([...player.team, character]).filter(label => !current.includes(label))];
    }))
  };
}

function startBattle(room) {
  clearTimeout(room.prepTimer);
  if (room.marketTimer) clearTimeout(room.marketTimer);
  room.marketTimer = null;
  const battle = buildBattle(room);
  room.battle = {
    events: battle.events, results: battle.results, format: battle.format,
    leagueRounds: battle.leagueRounds || 0, liveStandings: battle.initialStandings || [],
    index: 0, completed: 0, currentEvent: null, currentStartedAt: null,
    activeMatches: new Map(), batchMatchNumbers: [], batchCompleted: 0, liveStandingsMatchNumber: 0,
    readyPlayers: new Set(), readyGraceTimer: null, roundFinished: false
  };
  room.result = null;
  room.phase = "battle";
  log(room, battle.format === "liga"
    ? `A liga começou! ${room.players.size} participantes, até ${battle.leagueRounds} rodadas classificatórias e uma final. Os confrontos de cada rodada acontecem simultaneamente.`
    : "O duelo 1×1 começou! Os esquadrões irão se enfrentar na arena.");
  broadcast(room);
  room.battleTimer = setTimeout(() => playBattle(room), 900);
}

// Tempo esgotado: completa o que faltou e começa a luta, mesmo com jogador ausente.
function finishPreparation(room) {
  if (rooms.get(room.code) !== room || room.phase !== "strategy" || room.players.size < 2) return;
  for (const player of room.players.values()) {
    player.strategy ||= "equilibrado";
    if (!player.team.some(character => String(character.id) === String(player.captainId))) {
      const strongest = [...player.team].sort((x, y) => Number(y.stats?.media || 0) - Number(x.stats?.media || 0))[0];
      player.captainId = strongest?.id || null;
    }
  }
  log(room, "Tempo de preparação esgotado: as escolhas que faltavam foram feitas automaticamente.");
  startBattle(room);
}

// Vende na hora quando os adversários desistem ou não podem cobrir.
function tryQuickSale(room) {
  const auction = room.auction;
  if (!auction?.highestBidder) return false;
  const rivals = [...room.players.values()].filter(p => canVoteToPass(p) && p.id !== auction.highestBidder
    && p.credits - (auction.currentBid + 1) >= Math.max(0, TEAM_SIZE - p.team.length - 1));
  const humans = rivals.filter(p => !p.isBot);
  const botsMayBid = rivals.length > humans.length && !room.players.get(auction.highestBidder)?.isBot;
  if (rivals.length && (!auction.passVotes.size || botsMayBid || !humans.every(p => auction.passVotes.has(p.id)))) return false;
  clearTimeout(room.timer);
  finishAuction(room);
  return true;
}

function publicRoom(room) {
  const marketProposals = (room.marketProposals || []).map(proposal => ({
    id: proposal.id,
    fromPlayerId: proposal.fromPlayerId,
    toPlayerId: proposal.toPlayerId,
    fromPlayerName: proposal.fromPlayerName,
    toPlayerName: proposal.toPlayerName,
    offeredCharacterId: proposal.offeredCharacterId,
    requestedCharacterId: proposal.requestedCharacterId,
    offeredCharacterName: proposal.offeredCharacterName,
    requestedCharacterName: proposal.requestedCharacterName,
    status: proposal.status,
    createdAt: proposal.createdAt
  }));
  const marketReadyCount = [...room.players.values()].filter(player => player.isBot || player.marketReady).length;
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    strategyMsLeft: room.phase === "strategy" ? Math.max(0, room.strategyEndsAt - Date.now()) : null,
    marketEndsAt: room.phase === "market" ? room.marketEndsAt : null,
    marketMsLeft: room.phase === "market" ? Math.max(0, room.marketEndsAt - Date.now()) : null,
    marketReadyCount,
    marketParticipantCount: room.players.size,
    marketProposals,
    mode: room.mode,
    modeLabel: ROOM_MODES.all.label,
    modeDescription: ROOM_MODES.all.description,
    catalogSize: charactersForMode(room.mode).length,
    catalogSource: CATALOG_SOURCE,
    players: [...room.players.values()].map(player => ({
      id: player.id,
      name: player.name,
      credits: player.credits,
      team: assignTeamClasses(player.team).map((character, teamIndex) => ({ ...character, teamIndex, isCaptain: String(player.captainId || "") === String(character.id) })),
      captainId: player.captainId || null,
      strategy: player.strategy || null,
      strategyLabel: player.strategy ? STRATEGIES[player.strategy]?.label : null,
      isHost: player.id === room.hostId,
      isBot: Boolean(player.isBot),
      isOnline: Boolean(player.isBot || player.online),
      isIdle: playerIsIdle(player),
      isMarketReady: Boolean(player.isBot || player.marketReady)
    })),
    auction: room.auction ? {
      character: room.auction.character,
      preview: auctionPreview(room.auction.character, [...room.players.values()]),
      currentBid: room.auction.currentBid,
      highestBidder: room.auction.highestBidder,
      lastBidder: room.auction.lastBidder || null,
      endsAt: room.auction.endsAt,
      passVotes: [...room.auction.passVotes],
      passVoteCount: room.auction.passVotes.size,
      passEligibleCount: [...room.players.values()].filter(canVoteToPass).length
    } : null,
    auctionIndex: room.auctionIndex,
    auctionTotal: room.auctionOrder.length,
    log: room.log.slice(-10),
    battleProgress: room.battle ? (() => {
      const nextEvent = room.battle.currentEvent || room.battle.events[room.battle.index] || room.battle.events[room.battle.index - 1] || null;
      return {
        completed: room.battle.completed,
        current: room.battle.index,
        total: room.battle.events.length,
        format: room.battle.format,
        stage: nextEvent?.stage || (room.phase === "finished" ? "finished" : "preparing"),
        roundNumber: nextEvent?.roundNumber || 1,
        totalRounds: nextEvent?.totalRounds || room.battle.leagueRounds || 1,
        matchInRound: nextEvent?.matchInRound || 1,
        matchesInRound: nextEvent?.matchesInRound || 1,
        byeName: nextEvent?.byeName || null,
        finalists: nextEvent?.stage === "final" ? (nextEvent.finalists || []) : []
      };
    })() : null,
    battleFormat: room.battle?.format || null,
    battleStandings: room.battle?.liveStandings || [],
    strategyChoices: STRATEGIES,
    battleLog: room.battle ? room.battle.events.slice(0, room.battle.completed).map(event => ({
      matchNumber: event.matchNumber,
      stage: event.stage,
      roundNumber: event.roundNumber,
      text: event.text,
      detail: event.detail,
      score: event.score,
      winnerId: event.winnerId,
      leftName: event.left?.name || "",
      rightName: event.right?.name || ""
    })) : [],
    result: room.result,
    chat: (room.chat || []).slice(-30)
  };
}

function publicRooms() {
  return [...rooms.values()]
    .filter(room => room.phase === "lobby" && room.isPublic !== false)
    .map(room => ({
      code: room.code,
      modeLabel: ROOM_MODES[room.mode]?.label || ROOM_MODES.all.label,
      playersCount: room.players.size,
      maxPlayers: 10,
      hostName: room.players.get(room.hostId)?.name || "Anfitrião",
      botsCount: [...room.players.values()].filter(player => player.isBot).length
    }))
    .sort((a, b) => b.playersCount - a.playersCount);
}

function broadcastPublicRooms() {
  io.emit("rooms:update", publicRooms());
}

function broadcast(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
  if (room.isPublic && (room.phase === "lobby" || room.lastPublicListPhase !== room.phase)) {
    room.lastPublicListPhase = room.phase;
    broadcastPublicRooms();
  }
}

function log(room, message) {
  room.log.push(message);
  room.log = room.log.slice(-30);
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function scheduleAuctionFinish(room) {
  if (room.timer) clearTimeout(room.timer);
  const delay = Math.max(0, room.auction.endsAt - Date.now());
  room.timer = setTimeout(() => finishAuction(room), delay);
}

function allTeamsComplete(room) {
  const players = [...room.players.values()];
  return players.length > 0 && players.every(player => player.team.length >= TEAM_SIZE);
}

function countOpenTeamSlots(room) {
  return [...room.players.values()].reduce((total, player) => total + Math.max(0, TEAM_SIZE - player.team.length), 0);
}

function extendAuctionQueue(room) {
  if (room.auctionIndex < room.auctionOrder.length) return true;
  if (room.auctionReserve?.length) {
    // Reabastece a fila apenas com personagens ainda não apresentados.
    // O tamanho extra evita encerrar o leilão quando um personagem fica sem comprador.
    const openSlots = countOpenTeamSlots(room);
    const batchSize = Math.min(room.auctionReserve.length, Math.max(5, openSlots + room.players.size));
    room.auctionOrder.push(...room.auctionReserve.splice(0, batchSize));
    log(room, `Novos personagens entraram na fila: ainda faltam ${openSlots} vagas para completar os esquadrões.`);
    return room.auctionIndex < room.auctionOrder.length;
  }
  if (room.auctionDiscarded?.length) {
    // Personagens sem lance ou pulados retornam em uma rodada extra; a fase tática
    // nunca abre com equipes incompletas.
    const openSlots = countOpenTeamSlots(room);
    const batchSize = Math.min(room.auctionDiscarded.length, Math.max(5, openSlots));
    room.auctionOrder.push(...shuffle(room.auctionDiscarded.splice(0, batchSize)));
    log(room, "Os personagens sem comprador voltaram ao leilão para completar os esquadrões.");
    return room.auctionIndex < room.auctionOrder.length;
  }
  return false;
}

function auctionPoolSizeFor(playerCount) {
  const count = Math.max(0, Math.floor(Number(playerCount) || 0));
  return count > 2 ? AUCTION_POOL_SIZE_LEAGUE : AUCTION_POOL_SIZE_DUEL;
}

function buildAuctionQueue(characters, playerCount) {
  const poolSize = auctionPoolSizeFor(playerCount);
  if (!Array.isArray(characters) || characters.length < poolSize) {
    throw new Error(`Catálogo insuficiente: o formato precisa de ${poolSize} personagens, mas há apenas ${Array.isArray(characters) ? characters.length : 0} disponíveis.`);
  }
  return shuffle(characters).slice(0, poolSize);
}

function completeTeamsRandomly(room) {
  const openSlots = countOpenTeamSlots(room);
  if (!openSlots) return true;
  const available = shuffle(room.auctionDiscarded || []);
  if (available.length < openSlots) {
    log(room, `Não há personagens suficientes para preencher as ${openSlots} vagas restantes.`);
    return false;
  }
  let assigned = 0;
  const recipients = shuffle([...room.players.values()].filter(player => player.team.length < TEAM_SIZE));
  for (const player of recipients) {
    while (player.team.length < TEAM_SIZE && available.length) {
      const character = available.pop();
      player.team.push({ ...character, paid: 0, acquiredBy: "sorteio" });
      assigned++;
    }
  }
  room.auctionDiscarded = available;
  log(room, `${assigned} personagem(ns) sem comprador ou pulado(s) foram distribuídos aleatoriamente para completar os esquadrões.`);
  return allTeamsComplete(room);
}

function startMarket(room) {
  if (!allTeamsComplete(room)) return false;
  if (room.timer) clearTimeout(room.timer);
  if (room.botTimer) clearTimeout(room.botTimer);
  if (room.prepTimer) clearTimeout(room.prepTimer);
  room.timer = null;
  room.botTimer = null;
  room.auction = null;
  room.phase = "market";
  room.marketEndsAt = Date.now() + MARKET_DURATION_MS;
  room.marketProposals = [];
  for (const player of room.players.values()) player.marketReady = Boolean(player.isBot);
  configureBotsForStrategy(room);
  room.marketTimer = setTimeout(() => finishMarket(room, "tempo esgotado"), MARKET_DURATION_MS);
  log(room, "MERCADO ABERTO! Você tem até 5 minutos para negociar personagens, escolher capitão e definir estratégia. Marque PRONTO quando não quiser mais negociar.");
  broadcast(room);
  return true;
}

function allMarketPlayersReady(room) {
  return Boolean(room && room.players.size > 0
    && [...room.players.values()].every(player => player.isBot || player.marketReady));
}

function cancelPendingMarketProposals(room, playerId, reason = "cancelled") {
  if (!room) return 0;
  let changed = 0;
  for (const proposal of room.marketProposals || []) {
    if (proposal.status !== "pending") continue;
    if (proposal.fromPlayerId !== playerId && proposal.toPlayerId !== playerId) continue;
    proposal.status = reason;
    proposal.updatedAt = Date.now();
    changed++;
  }
  return changed;
}

function marketCharacterIsLocked(room, characterId, exceptProposalId = null) {
  const key = String(characterId);
  return (room.marketProposals || []).some(proposal =>
    proposal.id !== exceptProposalId && proposal.status === "pending"
    && (String(proposal.offeredCharacterId) === key || String(proposal.requestedCharacterId) === key));
}

function createMarketProposal(room, fromPlayerId, toPlayerId, offeredCharacterId, requestedCharacterId) {
  if (!room || room.phase !== "market") return { ok: false, error: "O mercado não está aberto." };
  const from = room.players.get(String(fromPlayerId));
  const to = room.players.get(String(toPlayerId));
  if (!from || !to || from.id === to.id) return { ok: false, error: "Escolha outro participante da sala." };
  if (from.isBot || to.isBot) return { ok: false, error: "As negociações são feitas entre jogadores humanos." };
  if (from.marketReady) return { ok: false, error: "Você já confirmou que não quer mais negociar." };
  if (to.marketReady) return { ok: false, error: "Esse jogador já confirmou que não quer mais negociar." };
  if (!to.online) return { ok: false, error: "Esse jogador está desconectado." };
  const offered = from.team.find(character => String(character.id) === String(offeredCharacterId));
  const requested = to.team.find(character => String(character.id) === String(requestedCharacterId));
  if (!offered || !requested) return { ok: false, error: "Os dois personagens precisam pertencer às equipes indicadas." };
  if (String(offered.id) === String(requested.id)) return { ok: false, error: "Escolha dois personagens diferentes." };
  if (marketCharacterIsLocked(room, offered.id) || marketCharacterIsLocked(room, requested.id)) {
    return { ok: false, error: "Um desses personagens já está em outra proposta pendente." };
  }
  room.marketProposals ||= [];
  const proposal = {
    id: crypto.randomUUID(),
    fromPlayerId: from.id,
    toPlayerId: to.id,
    fromPlayerName: from.name,
    toPlayerName: to.name,
    offeredCharacterId: String(offered.id),
    requestedCharacterId: String(requested.id),
    offeredCharacterName: offered.name,
    requestedCharacterName: requested.name,
    status: "pending",
    createdAt: Date.now()
  };
  room.marketProposals.push(proposal);
  room.marketProposals = room.marketProposals.slice(-50);
  return { ok: true, proposal };
}

function resolveMarketProposal(room, playerId, proposalId, action) {
  if (!room || room.phase !== "market") return { ok: false, error: "O mercado não está aberto." };
  const proposal = (room.marketProposals || []).find(item => item.id === String(proposalId));
  if (!proposal || proposal.status !== "pending") return { ok: false, error: "Essa proposta não está mais pendente." };
  const isSender = proposal.fromPlayerId === String(playerId);
  const isRecipient = proposal.toPlayerId === String(playerId);
  if (action === "cancel") {
    if (!isSender) return { ok: false, error: "Somente quem enviou pode cancelar a proposta." };
    proposal.status = "cancelled";
  } else {
    if (!isRecipient) return { ok: false, error: "Somente o destinatário pode responder a essa proposta." };
    if (action === "decline") {
      proposal.status = "declined";
    } else if (action === "accept") {
      const from = room.players.get(proposal.fromPlayerId);
      const to = room.players.get(proposal.toPlayerId);
      if (!from || !to || from.marketReady || to.marketReady) return { ok: false, error: "Um dos participantes já encerrou suas negociações." };
      if (marketCharacterIsLocked(room, proposal.offeredCharacterId, proposal.id)
        || marketCharacterIsLocked(room, proposal.requestedCharacterId, proposal.id)) {
        return { ok: false, error: "Um dos personagens foi reservado por outra proposta." };
      }
      const offeredIndex = from.team.findIndex(character => String(character.id) === proposal.offeredCharacterId);
      const requestedIndex = to.team.findIndex(character => String(character.id) === proposal.requestedCharacterId);
      if (offeredIndex < 0 || requestedIndex < 0) return { ok: false, error: "Um dos personagens não está mais na equipe original." };
      const offered = from.team[offeredIndex];
      const requested = to.team[requestedIndex];
      from.team[offeredIndex] = requested;
      to.team[requestedIndex] = offered;
      from.captainId = from.team.some(character => String(character.id) === String(from.captainId)) ? from.captainId : null;
      to.captainId = to.team.some(character => String(character.id) === String(to.captainId)) ? to.captainId : null;
      proposal.status = "accepted";
    } else {
      return { ok: false, error: "Resposta de proposta inválida." };
    }
  }
  proposal.updatedAt = Date.now();
  return { ok: true, proposal };
}

function finishMarket(room, reason = "todos prontos") {
  if (!room || room.phase !== "market") return false;
  if (room.marketTimer) clearTimeout(room.marketTimer);
  room.marketTimer = null;
  for (const proposal of room.marketProposals || []) {
    if (proposal.status === "pending") {
      proposal.status = "expired";
      proposal.updatedAt = Date.now();
    }
  }
  for (const player of room.players.values()) {
    player.marketReady = true;
    player.strategy ||= "equilibrado";
    if (!player.team.some(character => String(character.id) === String(player.captainId))) {
      const strongest = [...player.team].sort((a, b) => Number(b.stats?.media || 0) - Number(a.stats?.media || 0))[0];
      player.captainId = strongest?.id || null;
    }
  }
  room.marketEndsAt = null;
  if (room.players.size < 2) {
    room.phase = "finished";
    room.result = [];
    log(room, "O mercado terminou, mas a sala ficou com menos de dois participantes. Não foi iniciada uma partida.");
    broadcast(room);
    return true;
  }
  log(room, reason === "tempo esgotado"
    ? "O tempo de 5 minutos do mercado acabou. As propostas pendentes expiraram e a batalha vai começar."
    : "Todos os jogadores confirmaram que não querem mais negociar. A batalha vai começar.");
  startBattle(room);
  return true;
}

function startNextAuction(room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;

  // A fila é um limite máximo de opções, não uma obrigação de leiloar tudo.
  // Assim que todas as equipes tiverem cinco personagens, o mercado começa.
  if (allTeamsComplete(room)) {
    const notPresented = Math.max(0, room.auctionOrder.length - room.auctionIndex);
    room.auctionOrder = room.auctionOrder.slice(0, room.auctionIndex);
    log(room, `Todos os esquadrões estão completos. Leilão encerrado; ${notPresented} personagem(ns) restantes não precisaram ser apresentados.`);
    startMarket(room);
    return;
  }

  if (room.auctionIndex >= room.auctionOrder.length) {
    if (!completeTeamsRandomly(room)) {
      room.phase = "auction";
      broadcast(room);
      return;
    }
    startMarket(room);
    return;
  }
  const character = room.auctionOrder[room.auctionIndex++];
  room.auction = {
    character,
    currentBid: 0,
    highestBidder: null,
    endsAt: Date.now() + AUCTION_SECONDS * 1000,
    passVotes: new Set(),
    lastBidder: null
  };
  room.phase = "auction";
  log(room, `Leilão aberto: ${character.name} — lance inicial de 1 crédito.`);
  broadcast(room);
  scheduleAuctionFinish(room);
  scheduleBotAuctionAction(room);
}

function scheduleBotAuctionAction(room) {
  if (!room || room.phase !== "auction" || !room.auction) return;
  if (room.botTimer) clearTimeout(room.botTimer);
  const eligibleBots = [...room.players.values()].filter(player => player.isBot && player.team.length < TEAM_SIZE);
  if (!eligibleBots.length) return;
  const bot = eligibleBots[Math.floor(Math.random() * eligibleBots.length)];
  room.botTimer = setTimeout(() => {
    if (room.phase !== "auction" || !room.auction) return;
    const auction = room.auction;
    if (auction.lastBidder === bot.id || bot.team.length >= TEAM_SIZE) return;
    const slotsToReserve = Math.max(0, TEAM_SIZE - bot.team.length - 1);
    const maxBid = Math.max(0, bot.credits - slotsToReserve);
    const minimum = auction.currentBid + 1;
    const shouldBid = minimum <= maxBid && Math.random() < (auction.highestBidder ? 0.56 : 0.48);
    if (shouldBid) {
      const possible = [1, 5, 10].filter(step => auction.currentBid + step <= maxBid);
      const step = possible.length ? possible[Math.floor(Math.random() * possible.length)] : 1;
      const nextBid = auction.currentBid + step;
      if (nextBid <= maxBid && auction.lastBidder !== bot.id) {
        auction.currentBid = nextBid;
        auction.highestBidder = bot.id;
        auction.lastBidder = bot.id;
        auction.passVotes.clear();
        if (auction.endsAt - Date.now() <= SUDDEN_DEATH_SECONDS * 1000) {
          auction.endsAt = Date.now() + SUDDEN_DEATH_SECONDS * 1000;
          scheduleAuctionFinish(room);
        }
        log(room, `${bot.name} deu um lance de ${nextBid} créditos por ${auction.character.name}.`);
        broadcast(room);
        return;
      }
    }
    // Bots podem concordar em passar um personagem, mas nunca bloqueiam uma compra humana.
    if (!auction.highestBidder && Math.random() < 0.08) {
      auction.passVotes.add(bot.id);
      const passed = tryPassCurrentCharacter(room);
      if (!passed) broadcast(room);
    }
  }, 1100 + Math.floor(Math.random() * 1300));
}

function configureBotsForStrategy(room) {
  for (const bot of room.players.values()) {
    if (!bot.isBot) continue;
    const ranked = bot.team.slice().sort((a, b) => Number(b.stats?.media || 0) - Number(a.stats?.media || 0));
    bot.captainId = ranked[0]?.id || bot.team[0]?.id || null;
    const avgAttack = bot.team.reduce((sum, character) => sum + Number(character.stats?.forca || 50), 0) / Math.max(1, bot.team.length);
    const avgDefense = bot.team.reduce((sum, character) => sum + Number(character.stats?.defesa || 50), 0) / Math.max(1, bot.team.length);
    bot.strategy = avgAttack > avgDefense + 8 ? "ataque" : avgDefense > avgAttack + 8 ? "defesa" : "equilibrado";
  }
}

function finishAuction(room) {
  if (!room.auction) return;
  if (room.botTimer) clearTimeout(room.botTimer);
  room.botTimer = null;
  const auction = room.auction;
  let awarded = false;
  if (auction.highestBidder) {
    const player = room.players.get(auction.highestBidder);
    if (player && player.team.length < TEAM_SIZE) {
      player.credits -= auction.currentBid;
      player.team.push({ ...auction.character, paid: auction.currentBid });
      log(room, `${player.name} arrematou ${auction.character.name} por ${auction.currentBid} créditos.`);
      awarded = true;
    }
  }
  if (!awarded) {
    room.auctionDiscarded ||= [];
    room.auctionDiscarded.push(auction.character);
    log(room, `${auction.character.name} não foi arrematado e ficará disponível para o sorteio final.`);
  }
  room.auction = null;
  room.phase = "intermission";
  broadcast(room);
  room.timer = setTimeout(() => startNextAuction(room), 1500);
}

function canVoteToPass(player) {
  return Boolean(player) && player.team.length < TEAM_SIZE && (player.isBot || player.online !== false);
}

function tryPassCurrentCharacter(room) {
  if (!room.auction || room.auction.highestBidder) return false;
  const eligiblePlayers = [...room.players.values()].filter(canVoteToPass);
  if (!eligiblePlayers.length) return false;
  if (!eligiblePlayers.every(player => room.auction.passVotes.has(player.id))) return false;

  const characterName = room.auction.character.name;
  room.auctionDiscarded ||= [];
  room.auctionDiscarded.push(room.auction.character);
  if (room.timer) clearTimeout(room.timer);
  if (room.botTimer) clearTimeout(room.botTimer);
  room.auction = null;
  room.phase = "intermission";
  log(room, `${characterName} foi pulado por votação unânime. Não há limite de passes durante o leilão.`);
  broadcast(room);
  room.timer = setTimeout(() => startNextAuction(room), 900);
  return true;
}

function adjustedStats(character, strategy) {
  const source = character.stats || {};
  const stats = {
    forca: Number(source.forca) || 50,
    velocidade: Number(source.velocidade) || 50,
    tecnica: Number(source.tecnica) || 50,
    defesa: Number(source.defesa) || 50,
    energia: Number(source.energia) || 50
  };
  switch (character.classKey) {
    case "defesa": stats.defesa += 10; break;
    case "ataque": stats.forca += 8; stats.tecnica += 4; break;
    case "movimentacao": stats.velocidade += 11; break;
    case "energia": stats.energia += 10; stats.tecnica += 3; break;
    case "recuperacao": stats.energia += 5; stats.defesa += 4; stats.tecnica += 4; break;
  }
  switch (strategy) {
    case "ataque":
      stats.forca *= 1.05; stats.energia *= 1.04; stats.defesa *= 0.96; stats.velocidade *= 1.01;
      break;
    case "defesa":
      stats.defesa *= 1.14; stats.velocidade *= 1.05; stats.forca *= 0.98; stats.energia *= 1.00;
      break;
    case "tudo_ou_nada":
      stats.forca *= 1.04; stats.energia *= 1.04; stats.tecnica *= 1.02; stats.defesa *= 0.82;
      break;
  }
  return stats;
}

function characterCombatRating(character, strategy) {
  const stats = adjustedStats(character, strategy);
  return stats.forca * 0.23 + stats.velocidade * 0.19 + stats.tecnica * 0.20 +
    stats.defesa * 0.17 + stats.energia * 0.21;
}

function teamCombatRating(team, strategy) {
  if (!team.length) return 0;
  const average = team.reduce((sum, character) => sum + characterCombatRating(character, strategy), 0) / team.length;
  const roleCoverage = new Set(team.map(character => character.classKey)).size;
  return average + team.length * 1.35 + roleCoverage * 0.8;
}

function normalizeCombatName(character) {
  return canonicalCharacterKey(`${character.name || ""} ${character.form || ""}`);
}

function signatureMoveFor(character) {
  const rawName = normalizeText(character.name);
  const name = canonicalCharacterKey(character.name);
  const form = normalizeText(character.form);
  if (name === "piccolo" && (/orange/.test(form) || /(?:orange .*piccolo|piccolo .*orange|picolo .*orange)/.test(rawName))) return "Canhão Explosivo Orange";
  if (name === "gohan" && (/beast|bestial/.test(form) || /(?:beast .*gohan|gohan .*beast)/.test(rawName))) return "Canhão Especial Beast";
  if (/ultra instinct|instinto superior/.test(form)) return "Kamehameha do Instinto Superior";
  if (name === "goku" && /super saiyan 4/.test(form)) return "Punho do Dragão";
  if (name === "goku" && /god|blue/.test(form)) return "Kamehameha Divino";
  if (name === "vegeta" && /blue|god/.test(form)) return "Final Flash Divino";
  if (name === "vegeta") return "Final Flash";
  if (name === "goku") return "Kamehameha";
  if (name === "gohan") return "Masenko";
  if (name === "piccolo") return "Makankosappo";
  if (name === "freeza") return /golden/.test(form) ? "Raio da Morte Dourado" : "Raio da Morte";
  if (name === "cell") return "Kamehameha Perfeito";
  if (name === "broly") return "Canhão de Energia";
  if (name === "trunks") return "Ataque Ardente";
  if (name === "android 17" || name === "android 18") return "Barreira de Energia";
  if (name === "majin buu" || name === "buu") return "Raio de Chocolate";
  if (name === "hit") return "Salto no Tempo";
  if (name === "jiren") return "Impacto de Poder";
  if (name === "beerus" || name === "bills") return "Hakai";
  if (name === "whis" || name === "vados") return "Movimento Temporal";
  if (name === "goku black") return "Kamehameha Negro";
  if (name.includes("zamasu")) return "Lâmina da Justiça Divina";
  if (name === "gogeta") return "Big Bang Kamehameha";
  if (name === "vegetto" || name === "vegito") return "Final Kamehameha";
  if (name === "omega shenron" || name === "syn shenron") return "Bola de Energia Negativa";
  if (name === "baby" || name === "baby vegeta") return "Bola da Morte Revenge";
  if (name === "super 17") return "Flash Bomber";
  if (name === "majuub" || /majuub/.test(form)) return "Raio de Energia Majin";
  if (name === "kefla") return "Gigantic Blast";
  if (name === "toppo") return "Esfera de Destruição";
  if (name === "dyspo") return "Justice Kick";
  if (name === "caulifla") return "Crush Cannon";
  if (name === "kale") return "Gigantic Impact";
  if (name === "cabba") return "Galick Cannon";
  if (name === "frost") return "Chaos Shot";
  if (name === "dende") return "Cura Namekuseijin";
  if (name === "master roshi") return "Kamehameha";
  if (name === "krillin") return "Kienzan";
  if (name === "tien") return "Kikoho";
  if (name === "yamcha") return "Sokidan";
  if (name === "raditz") return "Double Sunday";
  if (name === "nappa") return "Break Cannon";
  if (name === "captain ginyu" || name === "ginyu") return "Body Change";
  if (name === "dabura") return "Evil Impulse";
  if (name === "cell max") return "Sphere of Destruction";
  if (name === "gamma 1" || name === "gamma 2") return "Heroic Beam";
  if (name === "pan") return "Combo da Família Son";
  if (name === "uub") return "Raio de Energia";
  if (name === "chiaotzu") return "Dodonpa";
  if (name === "bulma") return "Suporte de Cápsulas";
  if (name === "king cold") return "Supernova";
  if (name === "pikkon") return "Thunder Flash";
  if (name === "cooler") return "Supernova";
  if (name === "janemba") return "Espada Dimensional";
  if (name === "turles") return "Kill Driver";
  if (name === "lord slug") return "Gigantificação";
  if (name === "garlic jr") return "Dead Zone";
  if (name === "android 13") return "S.S. Deadly Bomber";
  if (name === "android 14") return "Axe Bomber";
  if (name === "android 15") return "Super Energy Wave";
  if (name === "bojack") return "Galactic Buster";
  if (name === "tapion") return "Brave Sword Attack";
  if (name === "hirudegarn") return "Rugido Gigantesco";
  if (name === "spopovich") return "Golpe Furioso";
  if (name === "yamu") return "Absorção de Energia";
  if (name === "pui pui") return "Energy Blast";
  if (name === "yakon") return "Absorção de Luz";
  if (name === "giru") return "Míssil Giru";
  if (name === "general rildo") return "Metallic Super Power";
  if (name === "ledgic") return "Whip Attack";
  if (name === "dr myuu") return "Comando Bio-Android";
  if (name === "luud") return "Giga Life Energy";
  if (name === "dolltaki") return "Controle de Marionetes";
  if (name.includes("shenron")) return name.includes("omega") || name.includes("syn") || name.includes("liu") ? "Bola de Energia Negativa" : "Rajada do Dragão";
  if (name === "champa") return "Hakai";
  if (name === "jaco") return "Canhão da Patrulha Galáctica";
  if (name === "gowasu") return "Anel do Tempo";
  if (name === "zeno") return "Apagamento";
  if (name === "grand priest" || name === "daishinkan") return "Golpe Angelical";
  if (name === "basil") return "Basil Kick";
  if (name === "lavender") return "Veneno de Lavender";
  if (name === "bergamo") return "Crusher Bergamo";
  if (name === "magetta") return "Lava Shot";
  if (name === "botamo") return "Defesa Absorvente";
  if (name === "anilaza") return "Energy Zone";
  if (name === "cheelai") return "Suporte de Combate";
  if (name === "lemo") return "Suporte de Campo";
  if (name === "paragus") return "Comando Saiyajin";
  if (name === "monaka") return "Retirada Estratégica";
  if (name === "sorbet") return "Raio de Energia";
  if (name === "tagoma") return "Rajada de Combate";
  if (name === "shisami") return "Power Slam";
  if (name === "king kai") return "Kaio-ken";
  if (name === "supreme kai") return "Kai Kai";
  return "Rajada de Ki";
}

function combatTraitFor(character) {
  const rawName = normalizeText(character.name);
  const name = canonicalCharacterKey(character.name);
  const form = normalizeText(character.form);
  const race = normalizeText(character.race);
  if (/ultra instinct|instinto superior/.test(form)) return "instinto";
  if (name === "piccolo" && (/orange/.test(form) || /(?:orange .*piccolo|piccolo .*orange|picolo .*orange)/.test(rawName))) return "guardiao";
  if (/beast|bestial/.test(form) || (name === "gohan" && /(?:beast .*gohan|gohan .*beast)/.test(rawName))) return "potencial";
  if (name === "dende") return "curandeiro";
  if (name.includes("android") || race.includes("android")) return "android";
  if (name.includes("majin") || name === "buu" || name === "baby" || race.includes("majin")) return "regeneracao";
  if (race.includes("namek") || name === "piccolo" || name === "nail") return "namekuseijin";
  if (race.includes("saiyan") || ["goku", "vegeta", "gohan", "trunks", "goten", "bardock", "raditz", "nappa", "broly", "pan", "cabba", "caulifla", "kale"].includes(name)) return "saiyajin";
  if (name === "hit") return "assassino";
  if (name === "whis" || name === "vados" || name === "grand priest" || name === "daishinkan") return "anjo";
  if (name === "beerus" || name === "bills" || name === "champa" || (name === "toppo" && /destr/.test(form))) return "destruidor";
  if (name === "gogeta" || name === "vegetto" || name === "vegito" || name === "kefla") return "fusao";
  if (name === "cell") return "adaptacao";
  return "guerreiro";
}

function makeCombatant(character, strategy, isCaptain = false) {
  const combatStats = adjustedStats(character, strategy);
  const baseHp = Math.round(1500 + combatStats.defesa * 8 + combatStats.velocidade * 2 + combatStats.forca * 1.5 + combatStats.tecnica * 1.5 + combatStats.energia * 1.5);
  const maxHp = Math.round(baseHp * (isCaptain ? 1.08 : 1));
  return {
    ...character,
    combatStats,
    maxHp,
    hp: maxHp,
    startingHp: maxHp,
    signatureMove: signatureMoveFor(character),
    trait: combatTraitFor(character),
    isCaptain: Boolean(isCaptain)
  };
}

function totalHpPercent(team) {
  const maximum = team.reduce((sum, character) => sum + character.maxHp, 0);
  const current = team.reduce((sum, character) => sum + character.hp, 0);
  return maximum ? current / maximum : 0;
}

function teamSynergyFor(team) {
  const names = new Set(team.map(character => canonicalCharacterKey(character.name)));
  const races = team.map(character => normalizeText(character.race));
  let damageBonus = 0;
  let defenseBonus = 0;
  let ratingBonus = 0;
  const labels = [];
  const saiyanNames = ["goku", "vegeta", "gohan", "trunks", "goten", "bardock", "raditz", "nappa", "broly", "pan", "cabba", "caulifla", "kale"];
  const saiyans = Math.max(races.filter(race => race.includes("saiyan")).length, [...names].filter(name => saiyanNames.includes(name)).length);
  const androids = Math.max(races.filter(race => race.includes("android")).length, [...names].filter(name => /^android /.test(name) || /^gamma /.test(name)).length);
  const namekians = Math.max(races.filter(race => race.includes("namek")).length, [...names].filter(name => name === "piccolo" || name === "nail").length);
  if (saiyans >= 2) { damageBonus += 0.045; ratingBonus += 1.8; labels.push("Orgulho Saiyajin"); }
  if (androids >= 2) { damageBonus += 0.04; defenseBonus += 0.025; ratingBonus += 1.5; labels.push("Dupla/Esquadrão Androide"); }
  if (namekians >= 2) { defenseBonus += 0.055; ratingBonus += 1.3; labels.push("União Namekuseijin"); }
  if (names.has("goku") && names.has("vegeta")) { damageBonus += 0.035; labels.push("Rivalidade Saiyajin"); }
  if (names.has("gohan") && names.has("piccolo")) { defenseBonus += 0.045; labels.push("Mestre e Discípulo"); }
  if (names.has("android 17") && names.has("android 18")) { damageBonus += 0.04; labels.push("Irmãos Androides"); }
  if (names.has("goten") && names.has("trunks")) { damageBonus += 0.025; labels.push("Dupla Imbatível"); }
  return { damageBonus, defenseBonus, ratingBonus, label: labels.length ? labels.join(" · ") : "Sem sinergia especial" };
}

function chooseCombatTarget(team, strategy) {
  const living = team.filter(character => character.hp > 0);
  if (!living.length) return null;
  const aggressive = strategy === "ataque" || strategy === "tudo_ou_nada";
  const scored = living.map(character => {
    const hpRatio = character.hp / character.maxHp;
    const defensePenalty = character.classKey === "defesa" ? 0.08 : 0;
    // Estratégias agressivas focam proporcionalmente mais os adversários feridos.
    const woundedFocus = aggressive ? hpRatio * 0.4 : 0;
    return { character, score: hpRatio + defensePenalty - woundedFocus + Math.random() * 0.12 };
  }).sort((a, b) => a.score - b.score);
  return scored[0].character;
}

function chooseWoundedAlly(team, actor) {
  return team.filter(character => character.hp > 0 && character.hp < character.maxHp * 0.96)
    .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0] || (actor.hp < actor.maxHp * 0.9 ? actor : null);
}

function simulateTeamMatch(playerA, playerB) {
  const strategyA = playerA.strategy || "equilibrado";
  const strategyB = playerB.strategy || "equilibrado";
  const teamA = assignTeamClasses(playerA.team).map(character => makeCombatant(character, strategyA, String(playerA.captainId || "") === String(character.id)));
  const teamB = assignTeamClasses(playerB.team).map(character => makeCombatant(character, strategyB, String(playerB.captainId || "") === String(character.id)));
  // Créditos que sobraram: +0,5% de HP por crédito, até 10%.
  for (const [team, owner] of [[teamA, playerA], [teamB, playerB]]) {
    const boost = 1 + Math.min(20, Math.max(0, Number(owner.credits) || 0)) * 0.005;
    for (const fighter of team) fighter.maxHp = fighter.hp = fighter.startingHp = Math.round(fighter.maxHp * boost);
  }
  const synergyA = teamSynergyFor(teamA);
  const synergyB = teamSynergyFor(teamB);

  if (!teamA.length || !teamB.length) {
    const hasA = teamA.length > 0;
    const hasB = teamB.length > 0;
    const winnerId = hasA === hasB ? null : (hasA ? playerA.id : playerB.id);
    return {
      winnerId, scoreA: hasA && !hasB ? 1 : 0, scoreB: hasB && !hasA ? 1 : 0,
      probabilityA: hasA === hasB ? 0.5 : (hasA ? 0.96 : 0.04), turns: [], teamA, teamB,
      strategyA, strategyB, synergyA, synergyB, rounds: 0,
      headline: !hasA && !hasB ? `${playerA.name} e ${playerB.name} terminaram sem equipe.` : `${hasA ? playerA.name : playerB.name} venceu por ausência de equipe adversária.`
    };
  }

  const ratingA = teamCombatRating(teamA, strategyA) + synergyA.ratingBonus;
  const ratingB = teamCombatRating(teamB, strategyB) + synergyB.ratingBonus;
  const baseProbabilityA = clamp(0.5 + Math.tanh((ratingA - ratingB) / 27) * 0.24, 0.28, 0.72);
  const turns = [];
  const living = team => team.filter(character => character.hp > 0);
  const MAX_ROUNDS = 45; // luta só termina quando uma das equipes é eliminada
  let knockoutsA = 0;
  let knockoutsB = 0;
  let lastHighlight = "Os dois esquadrões entram na arena.";

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    if (!living(teamA).length || !living(teamB).length) break;
    const initiative = [
      ...living(teamA).map(character => ({ character, side: 0, speed: character.combatStats.velocidade + Math.random() * 8 })),
      ...living(teamB).map(character => ({ character, side: 1, speed: character.combatStats.velocidade + Math.random() * 8 }))
    ].sort((a, b) => b.speed - a.speed);

    for (const entry of initiative) {
      const actor = entry.character;
      if (actor.hp <= 0) continue;
      const allies = entry.side === 0 ? teamA : teamB;
      const enemies = entry.side === 0 ? teamB : teamA;
      if (!living(enemies).length) break;
      const ownStrategy = entry.side === 0 ? strategyA : strategyB;
      const enemySynergy = entry.side === 0 ? synergyB : synergyA;
      const ownSynergy = entry.side === 0 ? synergyA : synergyB;
      const ownCaptainAlive = living(allies).some(member => member.isCaptain);
      const enemyCaptainAlive = living(enemies).some(member => member.isCaptain);

      // O papel de recuperação presta suporte real. Se ninguém precisa de cura, ele ataca com menor força.
      if (actor.classKey === "recuperacao" || actor.trait === "curandeiro") {
        const ally = chooseWoundedAlly(allies, actor);
        if (ally) {
          const healingRate = actor.trait === "curandeiro" ? 0.18 : 0.105;
          const healAmount = Math.round(Math.min(ally.maxHp - ally.hp, ally.maxHp * (healingRate + actor.combatStats.energia / 2500) + ownSynergy.defenseBonus * ally.maxHp));
          ally.hp = Math.min(ally.maxHp, ally.hp + healAmount);
          lastHighlight = `${actor.name} apoiou ${ally.name} com ${actor.signatureMove}, recuperando ${healAmount} HP.`;
          turns.push({ round, actorSide: entry.side, actorId: actor.id, actorName: actor.name, actorImage: actor.image || "", targetSide: entry.side, targetId: ally.id, targetName: ally.name, actionType: "heal", ability: actor.signatureMove, damage: 0, healAmount, targetHp: ally.hp, targetMaxHp: ally.maxHp, knockedOut: false, critical: false, dodged: false, probabilityA: 0.5 + (totalHpPercent(teamA) - totalHpPercent(teamB)) * 0.34, note: lastHighlight });
          continue;
        }
      }

      const target = chooseCombatTarget(enemies, ownStrategy);
      if (!target) continue;
      const targetTeamSynergy = enemySynergy;
      const targetDodgeChance = clamp(0.075 + target.combatStats.velocidade / 800 + (target.classKey === "movimentacao" ? 0.085 : 0) + (target.trait === "instinto" ? 0.18 : 0) + (target.trait === "anjo" ? 0.07 : 0), 0.08, 0.48);
      if (Math.random() < targetDodgeChance) {
        lastHighlight = `${target.name} desviou de ${actor.signatureMove} com velocidade superior.`;
        turns.push({ round, actorSide: entry.side, actorId: actor.id, actorName: actor.name, actorImage: actor.image || "", targetSide: 1 - entry.side, targetId: target.id, targetName: target.name, actionType: "dodge", ability: actor.signatureMove, damage: 0, targetHp: target.hp, targetMaxHp: target.maxHp, knockedOut: false, critical: false, dodged: true, probabilityA: clamp(0.5 + (totalHpPercent(teamA) - totalHpPercent(teamB)) * 0.34 + (baseProbabilityA - 0.5) * 0.3, 0.04, 0.96), note: lastHighlight });
        continue;
      }

      const weakHealthBonus = actor.trait === "saiyajin" && actor.hp / actor.maxHp < 0.42 ? 1.2 : 1;
      const transformed = weakHealthBonus > 1 && !actor.transformed;
      if (transformed) actor.transformed = true;
      const traitBonus = actor.trait === "android" ? 1.04 : actor.trait === "potencial" ? 1.06 : actor.trait === "anjo" ? 1.045 : actor.trait === "destruidor" ? 1.12 : actor.trait === "fusao" ? 1.045 : 1;
      const roleBonus = actor.classKey === "ataque" ? 1.095 : actor.classKey === "energia" ? 1.07 : actor.classKey === "defesa" ? 0.96 : 1;
      const strategyBonus = ownStrategy === "ataque" ? 1.06 : ownStrategy === "defesa" ? 0.98 : ownStrategy === "tudo_ou_nada" ? 1.05 : 1;
      const rawDamage = 72 + actor.combatStats.forca * 2.55 + actor.combatStats.tecnica * 1.5 + actor.combatStats.energia * 1.0;
      const mitigation = target.combatStats.defesa * 0.92 * (target.classKey === "defesa" ? 1.15 : 1) * (target.trait === "guardiao" ? 1.18 : 1) * (1 + targetTeamSynergy.defenseBonus) * (enemyCaptainAlive ? 1.04 : 1);
      const criticalChance = clamp(0.07 + actor.combatStats.tecnica / 520 + (actor.classKey === "ataque" ? 0.07 : 0) + (actor.trait === "assassino" ? 0.13 : 0) + (ownStrategy === "tudo_ou_nada" ? 0.06 : 0), 0.08, 0.48);
      const critical = Math.random() < criticalChance;
      const criticalMultiplier = actor.trait === "assassino" ? 1.62 : 1.48;
      let damage = Math.max(70, Math.round((rawDamage - mitigation) * (0.88 + Math.random() * 0.24) * strategyBonus * roleBonus * traitBonus * weakHealthBonus * (1 + ownSynergy.damageBonus) * (ownCaptainAlive ? 1.04 : 1) * (critical ? criticalMultiplier : 1)));
      const previousHp = target.hp;
      target.hp = Math.max(0, target.hp - damage);
      const knockedOut = previousHp > 0 && target.hp <= 0;
      if (knockedOut) entry.side === 0 ? knockoutsA++ : knockoutsB++;

      let secondary = null;
      if (actor.classKey === "energia") {
        const secondTarget = living(enemies).filter(item => item.id !== target.id)[0];
        if (secondTarget) {
          const splashDamage = Math.max(25, Math.round(damage * 0.34));
          secondTarget.hp = Math.max(0, secondTarget.hp - splashDamage);
          const secondaryKO = secondTarget.hp <= 0;
          if (secondaryKO) entry.side === 0 ? knockoutsA++ : knockoutsB++;
          secondary = { id: secondTarget.id, name: secondTarget.name, hp: secondTarget.hp, maxHp: secondTarget.maxHp, damage: splashDamage, knockedOut: secondaryKO };
        }
      }

      // Regeneração natural de Majins/Namekuseijins e evolução adaptativa de Cell.
      let selfHeal = 0;
      if (actor.hp > 0 && ["regeneracao", "namekuseijin", "adaptacao"].includes(actor.trait)) {
        const rate = actor.trait === "adaptacao" ? 0.025 : 0.018;
        selfHeal = Math.round(Math.min(actor.maxHp - actor.hp, actor.maxHp * rate));
        actor.hp = Math.min(actor.maxHp, actor.hp + selfHeal);
      }

      const captainKO = knockedOut && target.isCaptain;
      const statusText = captainKO ? " — CAPITÃO NOCAUTEADO! A AURA DA EQUIPE FOI PERDIDA." : knockedOut ? " — NOCAUTE!" : critical ? " — GOLPE CRÍTICO!" : "";
      lastHighlight = `${actor.name} usou ${actor.signatureMove} em ${target.name}, causando ${damage} de dano${statusText}.`;
      const hpDifference = totalHpPercent(teamA) - totalHpPercent(teamB);
      const probabilityA = clamp(0.5 + hpDifference * 0.38 + (baseProbabilityA - 0.5) * 0.28, 0.04, 0.96);
      turns.push({
        round, actorSide: entry.side, actorId: actor.id, actorName: actor.name, actorImage: actor.image || "",
        targetSide: 1 - entry.side, targetId: target.id, targetName: target.name,
        actionType: "attack", ability: actor.signatureMove, damage, targetHp: target.hp, targetMaxHp: target.maxHp,
        knockedOut, critical, transformed, dodged: false, secondary, selfHeal, captainKnockedOut: captainKO, probabilityA, note: lastHighlight
      });
      if (!living(teamA).length || !living(teamB).length) break;
    }

    // A partir da oitava rodada, a pressão da arena desgasta todos os sobreviventes.
    // Isso evita combates intermináveis com equipes de regeneração e mantém a vitória
    // sempre vinculada à eliminação completa de uma das equipes.
    if (round >= 8 && living(teamA).length && living(teamB).length) {
      const fatigueRate = Math.min(0.62, 0.10 + (round - 8) * 0.035);
      const fatigueChanges = [];
      for (const [side, team] of [[0, teamA], [1, teamB]]) {
        for (const target of living(team)) {
          const damage = Math.max(1, Math.round(target.maxHp * fatigueRate));
          target.hp = Math.max(0, target.hp - damage);
          if (target.hp <= 0) {
            if (side === 0) knockoutsB++;
            else knockoutsA++;
          }
          fatigueChanges.push({
            round, actorSide: 1 - side, actorId: "arena", actorName: "Pressão da arena",
            targetSide: side, targetId: target.id, targetName: target.name,
            actionType: "fatigue", ability: "Desgaste da Arena", damage,
            targetHp: target.hp, targetMaxHp: target.maxHp,
            knockedOut: target.hp <= 0, captainKnockedOut: target.isCaptain && target.hp <= 0,
            probabilityA: clamp(0.5 + (totalHpPercent(teamA) - totalHpPercent(teamB)) * 0.38, 0.04, 0.96),
            note: `${target.name} sofreu ${damage} de dano pelo desgaste da arena.${target.hp <= 0 ? " NOCAUTE!" : ""}`
          });
        }
        // Processa os dois lados em sequência e para assim que uma equipe for
        // eliminada; evita que o desgaste derrube ambas no mesmo instante.
        if (!living(teamA).length || !living(teamB).length) break;
      }
      turns.push(...fatigueChanges);
      if (fatigueChanges.length) lastHighlight = fatigueChanges[fatigueChanges.length - 1].note;
    }
    if (!living(teamA).length || !living(teamB).length) break;
  }

  // Salvaguarda teórica: com o desgaste progressivo, partidas normais encerram
  // muito antes. Se uma combinação extrema de cura/esquiva atingir o limite, a
  // arena aplica um golpe decisivo na equipe com menor HP coletivo.
  if (living(teamA).length && living(teamB).length) {
    const losingSide = totalHpPercent(teamA) <= totalHpPercent(teamB) ? 0 : 1;
    const losingTeam = losingSide === 0 ? teamA : teamB;
    for (const target of living(losingTeam)) {
      const damage = target.hp;
      target.hp = 0;
      turns.push({ round: MAX_ROUNDS, actorSide: 1 - losingSide, actorId: "arena", actorName: "Golpe decisivo da arena", targetSide: losingSide, targetId: target.id, targetName: target.name, actionType: "fatigue", ability: "Colapso Final", damage, targetHp: 0, targetMaxHp: target.maxHp, knockedOut: true, captainKnockedOut: target.isCaptain, probabilityA: losingSide === 0 ? 0.04 : 0.96, note: `${target.name} foi eliminado pelo colapso final da arena.` });
    }
    lastHighlight = "A arena aplicou o golpe decisivo após um confronto excepcionalmente prolongado.";
  }

  const hpA = totalHpPercent(teamA);
  const hpB = totalHpPercent(teamB);
  const winnerId = !living(teamA).length && !living(teamB).length ? null : (!living(teamA).length ? playerB.id : playerA.id);
  const winnerName = winnerId === playerA.id ? playerA.name : winnerId === playerB.id ? playerB.name : "empate";
  const percentA = Math.round(hpA * 100);
  const percentB = Math.round(hpB * 100);
  const finalProbability = clamp(0.5 + (hpA - hpB) * 0.42, 0.04, 0.96);
  const score = `ELIMINAÇÕES ${knockoutsA} × ${knockoutsB} · HP ${percentA}% × ${percentB}%`;
  return {
    winnerId, scoreA: knockoutsA, scoreB: knockoutsB, probabilityA: finalProbability,
    turns, rounds: Math.max(0, ...turns.map(turn => turn.round)),
    teamA, teamB, strategyA, strategyB, synergyA, synergyB, score,
    headline: winnerId
      ? `${winnerName} eliminou toda a equipe adversária! ${winnerId === playerA.id ? playerB.name : playerA.name} terminou com 0 HP. ${lastHighlight}`
      : `As duas equipes foram eliminadas simultaneamente (${percentA}% × ${percentB}% de HP). ${lastHighlight}`
  };
}

function toArenaFighter(character) {
  return {
    id: character.id,
    name: character.name,
    image: character.image || "",
    fallbackImage: character.fallbackImage || "",
    color: character.color || "#f59e0b",
    isCaptain: Boolean(character.isCaptain),
    classKey: character.classKey || "reserva",
    classLabel: character.classLabel || "Reserva",
    form: character.form || "Forma base",
    signatureMove: character.signatureMove || signatureMoveFor(character),
    trait: character.trait || combatTraitFor(character),
    stats: character.combatStats || character.stats || {},
    hp: Number(character.startingHp ?? character.maxHp) || 1,
    maxHp: Number(character.maxHp ?? character.startingHp) || 1
  };
}

function buildLeagueSchedule(players, maxRounds = 5) {
  if (!Array.isArray(players) || players.length < 3) return [];
  const ring = [...players];
  if (ring.length % 2 === 1) ring.push(null);
  const possibleRounds = ring.length - 1;
  const rounds = [];
  let rotation = [...ring];

  for (let roundIndex = 0; roundIndex < Math.min(possibleRounds, maxRounds); roundIndex++) {
    const fixtures = [];
    let bye = null;
    for (let pairIndex = 0; pairIndex < rotation.length / 2; pairIndex++) {
      const playerA = rotation[pairIndex];
      const playerB = rotation[rotation.length - 1 - pairIndex];
      if (!playerA || !playerB) {
        bye = playerA || playerB || null;
        continue;
      }
      // Alternar a ordem de casa/fora reduz qualquer viés visual de lado.
      fixtures.push(roundIndex % 2 === 0
        ? { playerA, playerB }
        : { playerA: playerB, playerB: playerA });
    }
    rounds.push({ number: roundIndex + 1, fixtures, bye });
    rotation = [rotation[0], rotation[rotation.length - 1], ...rotation.slice(1, -1)];
  }
  return rounds;
}

function sortLeagueRows(rows) {
  return [...rows].sort((a, b) => {
    const pointsA = Number(a.points) || 0;
    const pointsB = Number(b.points) || 0;
    if (pointsB !== pointsA) return pointsB - pointsA;
    const ppgA = a.matches ? pointsA / a.matches : 0;
    const ppgB = b.matches ? pointsB / b.matches : 0;
    if (Math.abs(ppgB - ppgA) > 1e-9) return ppgB - ppgA;
    if ((b.wins || 0) !== (a.wins || 0)) return (b.wins || 0) - (a.wins || 0);
    if ((b.koDifference || 0) !== (a.koDifference || 0)) return (b.koDifference || 0) - (a.koDifference || 0);
    return (b.rating || 0) - (a.rating || 0) || String(a.name).localeCompare(String(b.name), 'pt-BR');
  });
}

function standingsSnapshot(standings) {
  return sortLeagueRows([...standings.values()]).map((row, index) => ({
    ...row,
    position: index + 1,
    pointsPerMatch: row.matches ? Number((row.points / row.matches).toFixed(2)) : 0,
    winRate: row.matches ? Math.round((row.wins / row.matches) * 100) : 0
  }));
}

function buildBattleEvent({ matchNumber, totalMatches, format, stage, roundNumber, totalRounds, matchInRound, matchesInRound, byeName, playerA, playerB, result, standingsAfter }) {
  return {
    matchNumber,
    totalMatches,
    format,
    stage,
    roundNumber,
    totalRounds,
    matchInRound,
    matchesInRound,
    byeName: byeName || null,
    text: result.headline,
    detail: `Estratégias: ${STRATEGIES[result.strategyA].label} × ${STRATEGIES[result.strategyB].label}. Sinergias: ${result.synergyA?.label || "—"} × ${result.synergyB?.label || "—"}.`,
    left: { id: playerA.id, name: playerA.name, strategy: result.strategyA, captainName: playerA.captainName, synergy: result.synergyA?.label || "Sem sinergia especial", team: (result.teamA || []).map(toArenaFighter) },
    right: { id: playerB.id, name: playerB.name, strategy: result.strategyB, captainName: playerB.captainName, synergy: result.synergyB?.label || "Sem sinergia especial", team: (result.teamB || []).map(toArenaFighter) },
    probabilityA: result.probabilityA,
    turns: result.turns || [],
    rounds: result.rounds || 0,
    finalTeamA: (result.teamA || []).map(character => ({ id: character.id, hp: character.hp, maxHp: character.maxHp })),
    finalTeamB: (result.teamB || []).map(character => ({ id: character.id, hp: character.hp, maxHp: character.maxHp })),
    score: result.score || `KO ${result.scoreA} × ${result.scoreB}`,
    scoreA: result.scoreA || 0,
    scoreB: result.scoreB || 0,
    winnerId: result.winnerId,
    standingsAfter
  };
}

function buildBattle(room) {
  const players = [...room.players.values()].map(player => ({
    ...player,
    team: assignTeamClasses([...player.team]),
    strategy: player.strategy || "equilibrado",
    captainId: player.captainId || null,
    captainName: player.team.find(character => String(character.id) === String(player.captainId))?.name || null
  }));
  const standings = new Map(players.map(player => [player.id, {
    id: player.id, name: player.name, wins: 0, draws: 0, losses: 0, matches: 0,
    points: 0, rating: Number(teamCombatRating(player.team, player.strategy).toFixed(1)),
    koFor: 0, koAgainst: 0, koDifference: 0,
    strategy: player.strategy, captainName: player.captainName
  }]));
  const events = [];
  const format = players.length > 2 ? "liga" : "duelo";
  const initialStandings = standingsSnapshot(standings);

  if (players.length === 2) {
    const [playerA, playerB] = players;
    const result = simulateTeamMatch(playerA, playerB);
    const rowA = standings.get(playerA.id);
    const rowB = standings.get(playerB.id);
    rowA.matches++; rowB.matches++;
    if (result.winnerId === playerA.id) { rowA.wins++; rowA.points = 3; rowB.losses++; }
    else if (result.winnerId === playerB.id) { rowB.wins++; rowB.points = 3; rowA.losses++; }
    else { rowA.draws++; rowB.draws++; rowA.points = 1; rowB.points = 1; }
    rowA.koFor += result.scoreA || 0; rowA.koAgainst += result.scoreB || 0;
    rowB.koFor += result.scoreB || 0; rowB.koAgainst += result.scoreA || 0;
    rowA.koDifference = rowA.koFor - rowA.koAgainst;
    rowB.koDifference = rowB.koFor - rowB.koAgainst;
    const standingsAfter = standingsSnapshot(standings);
    events.push(buildBattleEvent({
      matchNumber: 1, totalMatches: 1, format, stage: "duelo", roundNumber: 1, totalRounds: 1,
      matchInRound: 1, matchesInRound: 1, playerA, playerB, result, standingsAfter
    }));
    const results = standingsAfter.map(row => ({ ...row, leaguePosition: row.position, champion: result.winnerId === row.id }));
    if (result.winnerId) results.sort((a, b) => Number(b.champion) - Number(a.champion));
    results.forEach((row, index) => { row.position = index + 1; });
    return { events, results, format, leagueRounds: 0, initialStandings };
  }

  // Até cinco rodadas classificatórias. Para 3–6 participantes é turno único completo;
  // de 7–10, o calendário é limitado às cinco primeiras rodadas, sem repetir adversários.
  const schedule = buildLeagueSchedule(players, 5);
  const totalLeagueRounds = schedule.length;
  const totalLeagueMatches = schedule.reduce((sum, round) => sum + round.fixtures.length, 0);
  const totalMatches = totalLeagueMatches + 1; // uma final entre os dois melhores
  let matchNumber = 0;

  for (const round of schedule) {
    const byeName = round.bye?.name || null;
    round.fixtures.forEach((fixture, fixtureIndex) => {
      const { playerA, playerB } = fixture;
      const result = simulateTeamMatch(playerA, playerB);
      matchNumber++;
      const rowA = standings.get(playerA.id);
      const rowB = standings.get(playerB.id);
      rowA.matches++; rowB.matches++;
      if (result.winnerId === playerA.id) { rowA.wins++; rowA.points += 3; rowB.losses++; }
      else if (result.winnerId === playerB.id) { rowB.wins++; rowB.points += 3; rowA.losses++; }
      else { rowA.draws++; rowB.draws++; rowA.points++; rowB.points++; }
      rowA.koFor += result.scoreA || 0; rowA.koAgainst += result.scoreB || 0;
      rowB.koFor += result.scoreB || 0; rowB.koAgainst += result.scoreA || 0;
      rowA.koDifference = rowA.koFor - rowA.koAgainst;
      rowB.koDifference = rowB.koFor - rowB.koAgainst;

      events.push(buildBattleEvent({
        matchNumber, totalMatches, format, stage: "liga", roundNumber: round.number,
        totalRounds: totalLeagueRounds + 1, matchInRound: fixtureIndex + 1,
        matchesInRound: round.fixtures.length, byeName, playerA, playerB, result,
        standingsAfter: standingsSnapshot(standings)
      }));
    });
  }

  const leagueTable = standingsSnapshot(standings);
  const finalists = leagueTable.slice(0, 2);
  const playerById = new Map(players.map(player => [player.id, player]));
  const finalistA = playerById.get(finalists[0].id);
  const finalistB = playerById.get(finalists[1].id);
  const finalResult = simulateTeamMatch(finalistA, finalistB);
  matchNumber++;
  const championId = finalResult.winnerId || finalistA.id; // em empate, vale a melhor campanha da liga
  const championName = playerById.get(championId)?.name || finalistA.name;
  if (!finalResult.winnerId) {
    finalResult.headline = `A final terminou empatada. ${championName} conquistou o título por ter feito a melhor campanha na liga.`;
    finalResult.score = `${finalResult.score} · TÍTULO POR MELHOR CAMPANHA`;
  }
  const finalStandings = leagueTable.map(row => ({
    ...row,
    champion: row.id === championId,
    finalist: finalists.some(finalist => finalist.id === row.id)
  }));
  const finalOrder = [championId, finalists.find(row => row.id !== championId)?.id].filter(Boolean);
  const results = [
    ...finalOrder.map(id => finalStandings.find(row => row.id === id)),
    ...finalStandings.filter(row => !finalOrder.includes(row.id))
  ].filter(Boolean);
  results.forEach((row, index) => {
    row.leaguePosition = row.position;
    row.position = index + 1;
    row.finalist = finalOrder.includes(row.id);
  });

  events.push(buildBattleEvent({
    matchNumber, totalMatches, format, stage: "final", roundNumber: totalLeagueRounds + 1,
    totalRounds: totalLeagueRounds + 1, matchInRound: 1, matchesInRound: 1,
    byeName: null, playerA: finalistA, playerB: finalistB, result: finalResult,
    standingsAfter: results
  }));
  events[events.length - 1].winnerId = championId;
  events[events.length - 1].finalists = finalOrder.map(id => ({ id, name: playerById.get(id)?.name || "" }));

  return { events, results, format, leagueRounds: totalLeagueRounds, initialStandings };
}

function battleArenaPayload(event) {
  return {
    matchNumber: event.matchNumber,
    matchIntroMs: MATCH_INTRO_MS,
    totalMatches: event.totalMatches,
    durationMs: (event.turns || []).length * BATTLE_TURN_DELAY_MS,
    turnDelayMs: BATTLE_TURN_DELAY_MS,
    left: event.left,
    right: event.right,
    probabilityA: event.probabilityA,
    turns: event.turns || [],
    rounds: event.rounds || 0,
    format: event.format,
    stage: event.stage,
    roundNumber: event.roundNumber,
    totalRounds: event.totalRounds,
    matchInRound: event.matchInRound,
    matchesInRound: event.matchesInRound,
    byeName: event.byeName,
    finalists: event.finalists || [],
    detail: event.detail
  };
}

function battleBatchKey(event) {
  return `${event.stage}:${event.roundNumber}`;
}

function buildBattleBatches(events) {
  const batches = [];
  for (const event of events || []) {
    const key = battleBatchKey(event);
    let batch = batches[batches.length - 1];
    if (!batch || batch.key !== key) {
      batch = { key, stage: event.stage, roundNumber: event.roundNumber, events: [] };
      batches.push(batch);
    }
    batch.events.push(event);
  }
  return batches;
}

function emitToMatchPlayers(room, eventName, payload, event) {
  for (const playerId of [event.left.id, event.right.id]) {
    const player = room.players.get(playerId);
    if (player?.socketId && player.online !== false) io.to(player.socketId).emit(eventName, payload);
  }
}

function playBattle(room) {
  if (!room.battle || room.phase !== "battle") return;
  const battle = room.battle;
  if (battle.activeMatches?.size) return;
  if (battle.index >= battle.events.length) {
    room.result = battle.results;
    room.phase = "finished";
    log(room, `A arena chegou ao fim! ${room.result[0]?.name || "Ninguém"} conquistou o primeiro lugar.`);
    broadcast(room);
    return;
  }
  const firstEvent = battle.events[battle.index];
  const key = battleBatchKey(firstEvent);
  const batch = [];
  while (battle.index < battle.events.length && battleBatchKey(battle.events[battle.index]) === key) {
    batch.push(battle.events[battle.index++]);
  }
  battle.currentEvent = firstEvent;
  battle.currentStartedAt = Date.now();
  battle.activeMatches = new Map();
  battle.batchMatchNumbers = batch.map(event => event.matchNumber);
  battle.batchCompleted = 0;
  battle.roundFinished = false;
  for (const event of batch) {
    const readyPlayers = new Set([event.left.id, event.right.id].filter(id => {
      const player = room.players.get(id);
      return player?.isBot || !player || player.online === false;
    }));
    const match = { event, startedAt: Date.now(), readyPlayers, finished: false, watchdog: null, readyGraceTimer: null };
    battle.activeMatches.set(event.matchNumber, match);
    emitToMatchPlayers(room, "battle:arena:start", battleArenaPayload(event), event);
    const expectedDuration = MATCH_INTRO_MS + (event.turns || []).length * BATTLE_TURN_DELAY_MS;
    const watchdogMs = Math.min(180_000, Math.max(MIN_BATTLE_WATCHDOG_MS, expectedDuration + BATTLE_WATCHDOG_EXTRA_MS));
    match.watchdog = setTimeout(() => finishBattleMatch(room, event.matchNumber), watchdogMs);
  }
  log(room, batch.length > 1
    ? `Rodada ${firstEvent.roundNumber}: ${batch.length} confrontos começaram simultaneamente.`
    : firstEvent.stage === "final" ? "A GRANDE FINAL começou!" : "Um novo confronto começou.");
  broadcast(room);
}

function areMatchPlayersReady(room, match) {
  if (!room || room.phase !== "battle" || !match || match.finished) return false;
  const requiredIds = [match.event.left.id, match.event.right.id].filter(id => {
    const player = room.players.get(id);
    return player && !player.isBot && player.online !== false;
  });
  return requiredIds.every(id => match.readyPlayers.has(id));
}

function areAllBattlePlayersReady(room) {
  if (!room || room.phase !== "battle" || !room.battle?.currentEvent) return false;
  const requiredIds = [...room.players.entries()]
    .filter(([, player]) => player.isBot || player.online !== false)
    .map(([id, player]) => player.id || id);
  return requiredIds.length > 0 && requiredIds.every(id => room.battle.readyPlayers?.has(id));
}

function finishBattleMatch(room, matchNumber) {
  const battle = room?.battle;
  const match = battle?.activeMatches?.get(matchNumber);
  if (!battle || room.phase !== "battle" || !match || match.finished) return false;
  match.finished = true;
  clearTimeout(match.watchdog);
  clearTimeout(match.readyGraceTimer);
  const event = match.event;
  emitToMatchPlayers(room, "battle:arena:end", {
    winnerId: event.winnerId,
    left: { id: event.left.id, name: event.left.name },
    right: { id: event.right.id, name: event.right.name },
    finalTeamA: event.finalTeamA, finalTeamB: event.finalTeamB,
    score: event.score, text: event.text, stage: event.stage,
    roundNumber: event.roundNumber, finalists: event.finalists || []
  }, event);
  if (event.matchNumber >= (battle.liveStandingsMatchNumber || 0)) {
    battle.liveStandings = event.standingsAfter || battle.liveStandings || [];
    battle.liveStandingsMatchNumber = event.matchNumber;
  }
  if (event.stage === "final") {
    const champion = event.finalists?.find(finalist => finalist.id === event.winnerId);
    log(room, `FINAL CONCLUÍDA! ${champion?.name || "O campeão"} venceu a decisão.`);
  }
  log(room, event.text);
  battle.completed++;
  battle.batchCompleted++;
  if (battle.batchCompleted >= battle.batchMatchNumbers.length) {
    battle.activeMatches.clear();
    battle.currentEvent = null;
    battle.currentStartedAt = null;
    if (event.stage === "liga") log(room, `Rodada ${event.roundNumber}/${event.totalRounds - 1} concluída. Todos os confrontos terminaram e a classificação foi atualizada.`);
    broadcast(room);
    room.battleTimer = setTimeout(() => playBattle(room), BETWEEN_CONFRONTS_MS);
  } else {
    broadcast(room);
  }
  return true;
}

function normalizeSessionToken(value) {
  const token = String(value || "").trim().slice(0, 128);
  return token.length >= 24 ? token : crypto.randomBytes(32).toString("hex");
}

io.on("connection", socket => {
  socket.emit("rooms:update", publicRooms());

  socket.on("rooms:list", (_, cb) => cb?.({ ok: true, rooms: publicRooms() }));

  socket.on("room:create", ({ name, mode, sessionToken, isPublic = true }, cb) => {
    const selectedMode = "all";
    const token = normalizeSessionToken(sessionToken);
    const code = makeCode();
    const room = {
      code,
      mode: selectedMode,
      hostId: null,
      isPublic: isPublic !== false,
      phase: "lobby",
      players: new Map(),
      auction: null,
      auctionIndex: 0,
      auctionOrder: [],
      auctionReserve: [],
      auctionDiscarded: [],
      timer: null,
      botTimer: null,
      battleTimer: null,
      marketTimer: null,
      marketEndsAt: null,
      marketProposals: [],
      hostHandoffTimer: null,
      hostHandoff: null,
      battle: null,
      log: [],
      chat: [],
      result: null,
      createdAt: Date.now()
    };
    const player = createPlayer(name, token, socket);
    room.hostId = player.id;
    room.players.set(player.id, player);
    rooms.set(code, room);
    socket.data.playerId = player.id;
    socket.join(code);
    log(room, `${player.name} criou a sala.`);
    cb?.({ ok: true, code, playerId: player.id, sessionToken: token, state: publicRoom(room) });
    broadcast(room);
  });

  socket.on("room:join", ({ code, name, sessionToken }, cb) => {
    const room = rooms.get(String(code || "").trim().toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Sala não encontrada." });
    const returning = [...room.players.values()].some(p => p.reconnectToken === normalizeSessionToken(sessionToken));
    if (room.phase !== "lobby" && !returning) {
      socket.join(room.code);
      return cb?.({ ok: true, spectator: true, state: publicRoom(room) });
    }
    if (room.players.size >= 10) return cb?.({ ok: false, error: "Sala lotada (máximo de 10 jogadores)." });
    const token = normalizeSessionToken(sessionToken);
    const duplicate = [...room.players.values()].find(player => player.reconnectToken === token);
    if (duplicate) {
      if (duplicate.disconnectTimer) clearTimeout(duplicate.disconnectTimer);
      duplicate.disconnectTimer = null;
      duplicate.socketId = socket.id;
      duplicate.online = true;
      recordPlayerActivity(duplicate);
      duplicate.name = cleanName(name || duplicate.name);
      restoreHostAfterReconnect(room, duplicate);
      socket.data.playerId = duplicate.id;
      socket.join(room.code);
      cb?.({ ok: true, code: room.code, playerId: duplicate.id, sessionToken: token, state: publicRoom(room) });
      broadcast(room);
      return;
    }
    const playerName = cleanName(name);
    const player = createPlayer(playerName, token, socket);
    room.players.set(player.id, player);
    socket.data.playerId = player.id;
    socket.join(room.code);
    cb?.({ ok: true, code: room.code, playerId: player.id, sessionToken: token, state: publicRoom(room) });
    log(room, `${playerName} entrou na sala.`);
    broadcast(room);
  });

  socket.on("room:resume", ({ code, sessionToken }, cb) => {
    const room = rooms.get(String(code || "").trim().toUpperCase());
    if (!room) return cb?.({ ok: false, error: "A sala não existe mais. Talvez o servidor tenha sido reiniciado." });
    const token = String(sessionToken || "").slice(0, 128);
    if (token.length < 24) return cb?.({ ok: false, error: "Token de reconexão inválido." });
    const player = [...room.players.values()].find(candidate => candidate.reconnectToken === token);
    if (!player) return cb?.({ ok: false, error: "Não foi possível recuperar sua vaga nesta sala." });
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
    // Se a mesma sessão ainda estiver conectada em outra aba, a conexão nova assume a vaga.
    const previousSocketId = player.socketId;
    if (previousSocketId && previousSocketId !== socket.id) {
      const previousSocket = io.sockets.sockets.get(previousSocketId);
      previousSocket?.leave(room.code);
    }
    player.socketId = socket.id;
    player.online = true;
    recordPlayerActivity(player);
    restoreHostAfterReconnect(room, player);
    socket.data.playerId = player.id;
    socket.join(room.code);
    const activeMatch = [...(room.battle?.activeMatches?.values() || [])].find(match =>
      match.event.left.id === player.id || match.event.right.id === player.id);
    const currentEvent = activeMatch?.event || null;
    const elapsedMs = activeMatch ? Math.max(0, Date.now() - activeMatch.startedAt) : 0;
    cb?.({
      ok: true, code: room.code, playerId: player.id, sessionToken: token,
      state: publicRoom(room),
      battleEvent: currentEvent ? { ...battleArenaPayload(currentEvent), elapsedMs } : null
    });
    log(room, `${player.name} reconectou e recuperou sua vaga.`);
    broadcast(room);
  });

  socket.on("room:leave", (_, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || !player) return cb?.({ ok: false, error: "Você não está em uma sala." });
    if (room.phase !== "lobby" && room.phase !== "finished") {
      return cb?.({ ok: false, error: "Você só pode sair durante a organização da sala ou após o fim da partida." });
    }
    socket.leave(room.code);
    socket.data.playerId = null;
    removePlayer(room, player, "voltou ao menu");
    cb?.({ ok: true });
  });

  socket.on("room:bot:add", (_, cb) => {
    const room = findRoom(socket);
    const host = findPlayer(room, socket);
    if (!room || !host) return cb?.({ ok: false, error: "Entre em uma sala primeiro." });
    if (room.phase !== "lobby") return cb?.({ ok: false, error: "Só é possível adicionar IA durante a organização da sala." });
    if (room.hostId !== host.id) return cb?.({ ok: false, error: "Somente o anfitrião pode adicionar IA." });
    if (room.players.size >= 10) return cb?.({ ok: false, error: "A sala já atingiu o limite de 10 participantes." });
    const existingNames = new Set([...room.players.values()].map(player => player.name));
    const availableNames = BOT_NAMES.filter(botName => !existingNames.has(botName));
    const botName = availableNames[0] || `IA ${room.players.size}`;
    const bot = createPlayer(botName, null, null, { isBot: true });
    bot.online = true;
    room.players.set(bot.id, bot);
    log(room, `${bot.name} entrou na sala como adversário de treinamento.`);
    broadcast(room);
    cb?.({ ok: true, state: publicRoom(room) });
  });

  socket.on("room:host:transfer", ({ playerId }, cb) => {
    const room = findRoom(socket);
    const host = findPlayer(room, socket);
    if (!room || !host) return cb?.({ ok: false, error: "Entre em uma sala primeiro." });
    if (room.phase !== "lobby" || room.hostId !== host.id) return cb?.({ ok: false, error: "Somente o anfitrião pode transferir a liderança durante a organização." });
    const target = room.players.get(String(playerId || ""));
    if (!target || target.isBot || target.id === host.id) return cb?.({ ok: false, error: "Escolha outro jogador conectado para receber a liderança." });
    if (!target.online) return cb?.({ ok: false, error: "Esse jogador está desconectado." });
    if (room.hostHandoffTimer) clearTimeout(room.hostHandoffTimer);
    room.hostHandoffTimer = null;
    room.hostHandoff = null; // uma transferência manual substitui qualquer retorno automático
    recordPlayerActivity(host);
    room.hostId = target.id;
    log(room, `${host.name} transferiu a liderança para ${target.name}.`);
    broadcast(room);
    cb?.({ ok: true });
  });

  socket.on("room:kick", ({ playerId }, cb) => {
    const room = findRoom(socket);
    const host = findPlayer(room, socket);
    if (!room || !host) return cb?.({ ok: false, error: "Entre em uma sala primeiro." });
    if (room.phase !== "lobby" || room.hostId !== host.id) return cb?.({ ok: false, error: "Somente o anfitrião pode remover jogadores durante a organização." });
    const target = room.players.get(String(playerId || ""));
    if (!target || target.id === host.id) return cb?.({ ok: false, error: "Não é possível remover esse jogador." });
    const targetSocket = target.socketId ? io.sockets.sockets.get(target.socketId) : null;
    targetSocket?.leave(room.code);
    if (targetSocket) targetSocket.emit("room:removed", { message: "O anfitrião removeu você da sala." });
    removePlayer(room, target, "foi removido da sala");
    cb?.({ ok: true });
  });

  socket.on("room:chat", ({ text: rawText }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || !player) return cb?.({ ok: false, error: "Entre em uma sala para conversar." });
    const message = String(rawText || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, MAX_CHAT_LENGTH);
    if (!message) return cb?.({ ok: false, error: "Digite uma mensagem." });
    if (Date.now() - (player.lastChatAt || 0) < 650) return cb?.({ ok: false, error: "Aguarde um instante antes de enviar outra mensagem." });
    player.lastChatAt = Date.now();
    const chatMessage = { id: crypto.randomUUID(), playerId: player.id, name: player.name, text: message, timestamp: Date.now(), isHost: player.id === room.hostId };
    room.chat ||= [];
    room.chat.push(chatMessage);
    room.chat = room.chat.slice(-50);
    recordPlayerActivity(player);
    io.to(room.code).emit("room:chat", chatMessage);
    cb?.({ ok: true });
  });

  socket.on("presence:heartbeat", () => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (player) recordPresenceHeartbeat(player);
  });

  socket.on("presence:activity", () => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (player) recordPlayerActivity(player);
  });

  socket.on("auction:start", (_, cb) => {
    const room = findRoom(socket);
    const host = findPlayer(room, socket);
    if (!room || !host) return cb?.({ ok: false, error: "Entre em uma sala primeiro." });
    if (room.hostId !== host.id) return cb?.({ ok: false, error: "Somente o anfitrião pode iniciar." });
    if (room.phase !== "lobby") return cb?.({ ok: false, error: "O leilão já foi iniciado." });
    if (room.players.size < 2) return cb?.({ ok: false, error: "São necessários pelo menos 2 jogadores. Você também pode adicionar uma IA para treinar." });
    const disconnectedPlayer = [...room.players.values()].find(player => !player.isBot && !player.online);
    if (disconnectedPlayer) return cb?.({ ok: false, error: `Aguardando ${disconnectedPlayer.name} reconectar ou ser removido pelo anfitrião.` });
    const modeCatalog = charactersForMode("all");
    const auctionPoolSize = auctionPoolSizeFor(room.players.size);
    if (modeCatalog.length < auctionPoolSize) {
      return cb?.({ ok: false, error: `O catálogo combinado tem ${modeCatalog.length} personagens, mas este formato precisa de ${auctionPoolSize}.` });
    }
    try {
      room.auctionOrder = buildAuctionQueue(modeCatalog, room.players.size);
    } catch (error) {
      return cb?.({ ok: false, error: error.message });
    }
    room.auctionReserve = [];
    room.auctionDiscarded = [];
    room.auctionIndex = 0;
    room.marketProposals = [];
    room.marketEndsAt = null;
    for (const participant of room.players.values()) participant.marketReady = false;
    log(room, `Leilão do Universo Dragon Ball iniciado: ${auctionPoolSize} personagens disponíveis para ${room.players.size} participantes (5 por equipe). O catálogo completo tem ${modeCatalog.length} opções.`);
    startNextAuction(room);
    cb?.({ ok: true });
  });

  socket.on("auction:bid", ({ increment }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || room.phase !== "auction" || !room.auction) return cb?.({ ok: false, error: "Não há leilão ativo." });
    const step = Number(increment);
    if (![1, 5, 10].includes(step)) return cb?.({ ok: false, error: "Escolha um lance de 1, 5 ou 10 créditos." });
    if (!player) return cb?.({ ok: false, error: "Jogador não encontrado." });
    const nextBid = room.auction.currentBid + step;
    if (room.auction.lastBidder === player.id) return cb?.({ ok: false, error: "Aguarde outro jogador dar um lance antes de cobrir novamente." });
    if (player.team.length >= TEAM_SIZE) return cb?.({ ok: false, error: "Seu esquadrão já está completo." });
    if (player.credits < nextBid) return cb?.({ ok: false, error: "Créditos insuficientes para cobrir o próximo lance." });
    const creditsToReserve = Math.max(0, TEAM_SIZE - player.team.length - 1);
    if (player.credits - nextBid < creditsToReserve) return cb?.({ ok: false, error: "Reserve pelo menos 1 crédito para cada vaga restante do seu esquadrão." });
    const remainingBeforeBid = room.auction.endsAt - Date.now();
    if (room.auction.passVotes.size) {
      room.auction.passVotes.clear();
      log(room, "A votação para pular foi cancelada porque houve um lance.");
    }
    room.auction.currentBid = nextBid;
    room.auction.highestBidder = player.id;
    room.auction.lastBidder = player.id;
    if (remainingBeforeBid <= SUDDEN_DEATH_SECONDS * 1000) {
      room.auction.endsAt = Date.now() + SUDDEN_DEATH_SECONDS * 1000;
      scheduleAuctionFinish(room);
    }
    log(room, `${player.name} aumentou o lance em ${step} crédito(s), para ${nextBid}, por ${room.auction.character.name}.`);
    recordPlayerActivity(player);
    broadcast(room);
    if (!tryQuickSale(room)) scheduleBotAuctionAction(room);
    cb?.({ ok: true });
  });

  socket.on("room:rematch", (_, cb) => {
    const room = findRoom(socket);
    const host = findPlayer(room, socket);
    if (!host || room.hostId !== host.id || room.phase !== "finished") return cb?.({ ok: false, error: "Só o anfitrião pode pedir revanche ao fim da partida." });
    clearTimeout(room.battleTimer);
    if (room.marketTimer) clearTimeout(room.marketTimer);
    for (const player of room.players.values()) Object.assign(player, { team: [], credits: STARTING_CREDITS, captainId: null, strategy: null, marketReady: false });
    Object.assign(room, { phase: "lobby", auction: null, battle: null, result: null, auctionOrder: [], auctionReserve: [], auctionDiscarded: [], auctionIndex: 0, marketTimer: null, marketEndsAt: null, marketProposals: [] });
    log(room, "Revanche! A sala voltou para a espera.");
    broadcast(room);
    broadcastPublicRooms();
    cb?.({ ok: true });
  });

  socket.on("auction:pass", (_, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || room.phase !== "auction" || !room.auction) return cb?.({ ok: false, error: "Não há personagem em leilão." });
    if (player && room.auction.highestBidder) {
      if (player.id === room.auction.highestBidder || !canVoteToPass(player)) return cb?.({ ok: false, error: "Você não pode desistir deste lance." });
      room.auction.passVotes.add(player.id);
      if (!tryQuickSale(room)) broadcast(room);
      return cb?.({ ok: true, voted: true });
    }
    if (!player) return cb?.({ ok: false, error: "Jogador não encontrado." });
    if (!canVoteToPass(player)) return cb?.({ ok: false, error: "Sua equipe já está completa." });
    if (room.auction.passVotes.has(player.id)) {
      room.auction.passVotes.delete(player.id);
      log(room, `${player.name} retirou o voto para pular ${room.auction.character.name}.`);
      broadcast(room);
      return cb?.({ ok: true, voted: false });
    }
    room.auction.passVotes.add(player.id);
    log(room, `${player.name} votou para pular ${room.auction.character.name} (${room.auction.passVotes.size} votos).`);
    recordPlayerActivity(player);
    const passed = tryPassCurrentCharacter(room);
    if (!passed) broadcast(room);
    cb?.({ ok: true, voted: !passed, passed });
  });

  socket.on("market:propose", ({ toPlayerId, offeredCharacterId, requestedCharacterId }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || !player) return cb?.({ ok: false, error: "Entre em uma sala primeiro." });
    const result = createMarketProposal(room, player.id, toPlayerId, offeredCharacterId, requestedCharacterId);
    if (!result.ok) return cb?.(result);
    recordPlayerActivity(player);
    log(room, `${player.name} propôs trocar ${result.proposal.offeredCharacterName} por ${result.proposal.requestedCharacterName} de ${result.proposal.toPlayerName}.`);
    broadcast(room);
    cb?.({ ok: true, proposalId: result.proposal.id });
  });

  socket.on("market:respond", ({ proposalId, action }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || !player) return cb?.({ ok: false, error: "Entre em uma sala primeiro." });
    const result = resolveMarketProposal(room, player.id, proposalId, action);
    if (!result.ok) return cb?.(result);
    recordPlayerActivity(player);
    const proposal = result.proposal;
    if (action === "accept") {
      log(room, `${proposal.fromPlayerName} e ${proposal.toPlayerName} trocaram ${proposal.offeredCharacterName} por ${proposal.requestedCharacterName}.`);
    } else if (action === "decline") {
      log(room, `${player.name} recusou a proposta de ${proposal.fromPlayerName}.`);
    } else {
      log(room, `${player.name} cancelou a proposta enviada para ${proposal.toPlayerName}.`);
    }
    broadcast(room);
    cb?.({ ok: true, status: proposal.status });
  });

  socket.on("market:ready", (_, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || room.phase !== "market" || !player) return cb?.({ ok: false, error: "O mercado não está aberto." });
    if (player.marketReady) return cb?.({ ok: false, error: "Você já confirmou que não quer mais negociar." });
    const hasCaptain = player.team.some(character => String(character.id) === String(player.captainId));
    if (!player.strategy || !hasCaptain) {
      return cb?.({ ok: false, error: "Escolha uma estratégia e um capitão antes de marcar PRONTO." });
    }
    player.marketReady = true;
    const closed = cancelPendingMarketProposals(room, player.id, "cancelled-ready");
    log(room, `${player.name} marcou PRONTO e encerrou suas negociações${closed ? ` (${closed} proposta(s) encerrada(s))` : ""}.`);
    recordPlayerActivity(player);
    broadcast(room);
    if (allMarketPlayersReady(room)) finishMarket(room, "todos prontos");
    cb?.({ ok: true });
  });

  socket.on("team:swap", ({ fromIndex, toIndex }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || room.phase !== "market") return cb?.({ ok: false, error: "A formação só pode ser ajustada durante o mercado." });
    if (!player) return cb?.({ ok: false, error: "Jogador não encontrado." });
    if (player.marketReady) return cb?.({ ok: false, error: "Você já confirmou que não quer mais negociar." });
    const from = Number(fromIndex);
    const to = Number(toIndex);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= player.team.length || to >= player.team.length || from === to) {
      return cb?.({ ok: false, error: "Selecione dois personagens diferentes para trocar." });
    }
    if (player.team.length !== TEAM_SIZE) return cb?.({ ok: false, error: "Seu esquadrão ainda não está completo." });
    const assigned = assignTeamClasses(player.team).map(character => ({ ...character, classManual: true }));
    const roleFrom = assigned[from].classKey;
    assigned[from].classKey = assigned[to].classKey;
    assigned[to].classKey = roleFrom;
    player.team = assigned;
    log(room, `${player.name} trocou as posições de ${player.team[from].name} e ${player.team[to].name}.`);
    recordPlayerActivity(player);
    broadcast(room);
    cb?.({ ok: true });
  });

  socket.on("strategy:set", ({ strategy }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || room.phase !== "market") return cb?.({ ok: false, error: "A estratégia só pode ser escolhida durante o mercado." });
    if (!Object.prototype.hasOwnProperty.call(STRATEGIES, strategy)) return cb?.({ ok: false, error: "Estratégia inválida." });
    if (!player) return cb?.({ ok: false, error: "Jogador não encontrado." });
    if (player.marketReady) return cb?.({ ok: false, error: "Você já confirmou que não quer mais negociar." });
    player.strategy = strategy;
    recordPlayerActivity(player);
    log(room, `${player.name} escolheu a estratégia ${STRATEGIES[strategy].label}.`);
    broadcast(room);
    cb?.({ ok: true });
  });

  socket.on("captain:set", ({ characterId }, cb) => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || room.phase !== "market") return cb?.({ ok: false, error: "O capitão só pode ser escolhido durante o mercado." });
    if (!player) return cb?.({ ok: false, error: "Jogador não encontrado." });
    if (player.marketReady) return cb?.({ ok: false, error: "Você já confirmou que não quer mais negociar." });
    const selected = player.team.find(character => String(character.id) === String(characterId));
    if (!selected) return cb?.({ ok: false, error: "Escolha um personagem que pertença ao seu esquadrão." });
    player.captainId = selected.id;
    recordPlayerActivity(player);
    log(room, `${player.name} escolheu ${selected.name} como capitão do esquadrão.`);
    broadcast(room);
    cb?.({ ok: true });
  });

  socket.on("battle:arena:ready", () => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || !player || room.phase !== "battle" || !room.battle?.activeMatches) return;
    const match = [...room.battle.activeMatches.values()].find(candidate =>
      candidate.event.left.id === player.id || candidate.event.right.id === player.id);
    if (!match || match.finished) return;
    match.readyPlayers.add(player.id);
    if (areMatchPlayersReady(room, match)) {
      finishBattleMatch(room, match.event.matchNumber);
      return;
    }
    if (!match.readyGraceTimer) match.readyGraceTimer = setTimeout(() => finishBattleMatch(room, match.event.matchNumber), READY_GRACE_MS);
  });

  socket.on("battle:start", (_, cb) => {
    const room = findRoom(socket);
    const host = findPlayer(room, socket);
    if (!room || !host) return cb?.({ ok: false, error: "Sala não encontrada." });
    if (room.hostId !== host.id) return cb?.({ ok: false, error: "Somente o anfitrião pode iniciar a batalha." });
    if (room.phase !== "market") return cb?.({ ok: false, error: "A partida começa automaticamente quando o mercado termina." });
    if (room.players.size < 2) return cb?.({ ok: false, error: "São necessários pelo menos 2 jogadores." });
    const missingStrategy = [...room.players.values()].find(player => !player.strategy);
    if (missingStrategy) return cb?.({ ok: false, error: `Aguardando ${missingStrategy.name} escolher uma estratégia.` });
    const missingCaptain = [...room.players.values()].find(player => !player.captainId || !player.team.some(character => String(character.id) === String(player.captainId)));
    if (missingCaptain) return cb?.({ ok: false, error: `Aguardando ${missingCaptain.name} escolher o capitão do esquadrão.` });
    startBattle(room);
    cb?.({ ok: true });
  });

  socket.on("disconnect", () => {
    const room = findRoom(socket);
    const player = findPlayer(room, socket);
    if (!room || !player) return;
    player.online = false;
    player.socketId = null;
    player.lastDisconnectedAt = Date.now();
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = setTimeout(() => {
      const currentRoom = rooms.get(room.code);
      const currentPlayer = currentRoom?.players.get(player.id);
      if (currentPlayer && !currentPlayer.online) removePlayer(currentRoom, currentPlayer, "foi removido após o prazo de reconexão");
    }, OFFLINE_GRACE_MS);
    if (room.hostId === player.id) {
      if (room.hostHandoffTimer) clearTimeout(room.hostHandoffTimer);
      room.hostHandoffTimer = setTimeout(() => {
        const currentRoom = rooms.get(room.code);
        if (!currentRoom) return;
        currentRoom.hostHandoffTimer = null;
        const currentPlayer = currentRoom.players.get(player.id);
        if (currentPlayer && !currentPlayer.online && currentRoom.hostId === currentPlayer.id
          && handoffDisconnectedHost(currentRoom, currentPlayer)) {
          broadcast(currentRoom);
        }
      }, HOST_HANDOFF_DELAY_MS);
    }
    if (room.battle?.readyPlayers) room.battle.readyPlayers.delete(player.id);
    log(room, `${player.name} desconectou. A vaga ficará reservada por 5 minutos para reconexão.`);
    broadcast(room);
  });
});

function findRoom(socket) {
  const playerId = socket.data?.playerId;
  if (!playerId) return null;
  for (const room of rooms.values()) {
    const player = room.players.get(playerId);
    if (player && player.socketId === socket.id) return room;
  }
  return null;
}

function findPlayer(room, socket) {
  if (!room || !socket.data?.playerId) return null;
  const player = room.players.get(socket.data.playerId);
  return player && player.socketId === socket.id ? player : null;
}

function playerIsIdle(player, now = Date.now()) {
  return Boolean(player && !player.isBot && player.online
    && now - Number(player.lastActivityAt || 0) > PLAYER_IDLE_MS);
}

function recordPresenceHeartbeat(player, now = Date.now()) {
  if (!player || player.isBot) return false;
  player.lastHeartbeatAt = now;
  return true;
}

function recordPlayerActivity(player, now = Date.now()) {
  if (!player || player.isBot) return false;
  player.lastActivityAt = now;
  player.lastHeartbeatAt = now;
  return true;
}

function handoffDisconnectedHost(room, disconnectedPlayer) {
  if (!room || !disconnectedPlayer || room.hostId !== disconnectedPlayer.id || disconnectedPlayer.online) return false;
  const successor = [...room.players.values()].find(player =>
    player.id !== disconnectedPlayer.id && !player.isBot && player.online);
  if (!successor) return false;

  const originalHostId = room.hostHandoff?.originalHostId || disconnectedPlayer.id;
  room.hostId = successor.id;
  room.hostHandoff = { originalHostId, actingHostId: successor.id };
  log(room, `${successor.name} assumiu temporariamente a liderança enquanto ${disconnectedPlayer.name} está desconectado.`);
  return true;
}

function restoreHostAfterReconnect(room, player) {
  if (!room || !player) return false;
  if (room.hostId === player.id && room.hostHandoffTimer) {
    clearTimeout(room.hostHandoffTimer);
    room.hostHandoffTimer = null;
    return true;
  }

  const handoff = room.hostHandoff;
  if (!handoff || handoff.originalHostId !== player.id || room.hostId !== handoff.actingHostId) return false;
  if (room.hostHandoffTimer) clearTimeout(room.hostHandoffTimer);
  room.hostHandoffTimer = null;
  room.hostId = player.id;
  room.hostHandoff = null;
  log(room, `${player.name} reconectou e recuperou a liderança original da sala.`);
  return true;
}

function transferHost(room, excludingId = null) {
  const candidates = [...room.players.values()].filter(player => player.id !== excludingId && !player.isBot);
  const next = candidates.find(player => player.online) || candidates[0] || null;
  room.hostId = next?.id || null;
  if (next) log(room, `${next.name} agora é o anfitrião da sala.`);
}

function removePlayer(room, player, reason = "saiu da sala") {
  if (!room || !player) return;
  if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
  if (room.hostHandoffTimer && room.hostId === player.id) {
    clearTimeout(room.hostHandoffTimer);
    room.hostHandoffTimer = null;
  }
  if (room.hostHandoff && [room.hostHandoff.originalHostId, room.hostHandoff.actingHostId].includes(player.id)) {
    room.hostHandoff = null;
  }
  if (room.phase === "auction" || room.phase === "intermission") {
    room.auctionDiscarded ||= [];
    room.auctionDiscarded.push(...(player.team || []));
  }
  cancelPendingMarketProposals(room, player.id, "cancelled-player-left");
  room.players.delete(player.id);
  if (room.auction?.passVotes) room.auction.passVotes.delete(player.id);
  if (room.battle?.readyPlayers) room.battle.readyPlayers.delete(player.id);
  if (room.hostId === player.id) transferHost(room, player.id);
  log(room, `${player.name} ${reason}.`);
  if (!room.hostId && [...room.players.values()].every(candidate => candidate.isBot)) {
    for (const bot of [...room.players.values()]) room.players.delete(bot.id);
  }
  if (room.players.size === 0) {
    if (room.timer) clearTimeout(room.timer);
    if (room.battleTimer) clearTimeout(room.battleTimer);
    if (room.botTimer) clearTimeout(room.botTimer);
    if (room.battle?.readyGraceTimer) clearTimeout(room.battle.readyGraceTimer);
    for (const match of room.battle?.activeMatches?.values() || []) {
      clearTimeout(match.watchdog);
      clearTimeout(match.readyGraceTimer);
    }
    if (room.hostHandoffTimer) clearTimeout(room.hostHandoffTimer);
    if (room.marketTimer) clearTimeout(room.marketTimer);
    rooms.delete(room.code);
  } else if (room.phase === "market" && room.players.size < 2) {
    finishMarket(room, "participantes insuficientes");
  } else {
    broadcast(room);
    if (room.phase === "market" && allMarketPlayersReady(room)) finishMarket(room, "todos prontos");
  }
  broadcastPublicRooms();
}

function createPlayer(name, sessionToken, socket, options = {}) {
  const playerId = options.id || crypto.randomUUID();
  return {
    id: playerId,
    name: cleanName(name),
    credits: STARTING_CREDITS,
    team: [],
    strategy: null,
    captainId: null,
    reconnectToken: sessionToken || crypto.randomBytes(24).toString("hex"),
    socketId: socket?.id || null,
    online: Boolean(socket),
    isBot: Boolean(options.isBot),
    lastActivityAt: Date.now(),
    lastHeartbeatAt: Date.now(),
    marketReady: false,
    disconnectTimer: null
  };
}

function cleanName(name) {
  return String(name || "Guerreiro").trim().slice(0, 16) || "Guerreiro";
}

async function startServer() {
  await loadCatalog();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Battle Auction rodando em http://localhost:${PORT}`);
    console.log(`Catálogo: ${CHARACTERS.length} opções (${CATALOG_SOURCE}).`);
  });
}

if (require.main === module) {
  startServer().catch(error => {
    console.error("Falha ao iniciar o Battle Auction:", error);
    process.exit(1);
  });
}

module.exports = {
  getCharacterModes,
  charactersForMode,
  deduplicateCharacters,
  normalizeCharacter,
  simulateTeamMatch,
  buildBattle,
  buildLeagueSchedule,
  areAllBattlePlayersReady,
  teamSynergyFor,
  auctionPreview,
  finishPreparation,
  rooms,
  signatureMoveFor,
  combatTraitFor,
  makeStats,
  FALLBACK_CHARACTERS,
  resolveCharacterImages,
  createFallbackPortrait,
  publicRooms,
  battleArenaPayload,
  buildBattleBatches,
  areMatchPlayersReady,
  finishBattleMatch,
  canVoteToPass,
  normalizeSessionToken,
  playerIsIdle,
  recordPresenceHeartbeat,
  recordPlayerActivity,
  handoffDisconnectedHost,
  restoreHostAfterReconnect,
  VICTORY_ANIMATION_MS,
  BETWEEN_CONFRONTS_MS,
  MARKET_DURATION_MS,
  MATCH_INTRO_MS,
  HOST_HANDOFF_DELAY_MS,
  buildAuctionQueue,
  startNextAuction,
  auctionPoolSizeFor,
  AUCTION_POOL_SIZE_DUEL,
  AUCTION_POOL_SIZE_LEAGUE,
  completeTeamsRandomly,
  startMarket,
  allMarketPlayersReady,
  finishMarket,
  createMarketProposal,
  resolveMarketProposal,
  cancelPendingMarketProposals,
  io,
  ROOM_MODES
};
