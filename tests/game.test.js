const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

// Testa as regras puras sem instalar/abrir o servidor HTTP ou o Socket.IO.
const originalLoad = Module._load;
const fakeApp = { use() {} };
function fakeExpress() { return fakeApp; }
fakeExpress.static = () => () => {};
class FakeSocketServer {
  constructor() {
    this.handlers = {};
    this.sockets = { sockets: new Map() };
  }
  on(event, handler) { this.handlers[event] = handler; }
  emit() {}
  to() { return { emit() {} }; }
}
Module._load = function (request, parent, isMain) {
  if (request === 'express') return fakeExpress;
  if (request === 'socket.io') return { Server: FakeSocketServer };
  return originalLoad.call(this, request, parent, isMain);
};
const game = require('../server.js');
Module._load = originalLoad;

const modes = character => game.getCharacterModes(character);

test('Piccolo Orange e Gohan Beast ficam somente em Dragon Ball Super', () => {
  assert.deepEqual(modes({ id: 'piccolo-orange', name: 'Piccolo', form: 'Orange Form' }), ['super']);
  assert.deepEqual(modes({ id: 'x1', name: 'Orange Piccolo', form: 'Forma base' }), ['super']);
  assert.deepEqual(modes({ id: 'x2', name: 'Picolo Orange', form: 'Forma base' }), ['super']);
  assert.deepEqual(modes({ id: 'piccolo-orange', name: 'Piccolo', form: 'Forma base' }), ['super']);
  assert.deepEqual(modes({ id: 'gohan-beast', name: 'Gohan', form: 'Beast' }), ['super']);
  assert.deepEqual(modes({ id: 'x3', name: 'Beast Gohan', form: 'Forma base' }), ['super']);
  assert.deepEqual(modes({ id: 'gohan-beast', name: 'Gohan', form: 'Forma base' }), ['super']);
});

test('personagens-base compartilhados aparecem somente nos modos previstos', () => {
  assert.deepEqual(modes({ id: 'goku', name: 'Goku', form: 'Forma base' }), ['dbz_classico', 'gt', 'super']);
  assert.deepEqual(modes({ id: 'piccolo', name: 'Piccolo', form: 'Forma base' }), ['dbz_classico', 'gt', 'super']);
  assert.deepEqual(modes({ id: 'pan', name: 'Pan', form: 'Forma base' }), ['gt', 'super']);
  assert.deepEqual(modes({ id: 'gogeta-ssj4', name: 'Gogeta', form: 'Super Saiyan 4' }), ['gt']);
  assert.deepEqual(modes({ id: 'gogeta-blue', name: 'Gogeta', form: 'Super Saiyan Blue' }), ['super']);
  assert.deepEqual(modes({ id: 'pan-gt', name: 'Pan', form: 'Dragon Ball GT' }), ['gt']);
  assert.deepEqual(modes({ id: 'pan', name: 'Pan', form: 'Forma base' }), ['gt', 'super']);
});

test('formas e personagens exclusivos de GT ou Super não vazam para o Clássico', () => {
  assert.deepEqual(modes({ id: 'goku-ssj4', name: 'Goku', form: 'Super Saiyan 4' }), ['gt']);
  assert.deepEqual(modes({ id: 'goku-blue', name: 'Goku', form: 'Super Saiyan Blue' }), ['super']);
  assert.deepEqual(modes({ id: 'zamasu', name: 'Zamasu', form: 'Fusão' }), ['super']);
  assert.deepEqual(modes({ id: 'super-17', name: 'Super 17', form: 'Forma final' }), ['gt']);
  assert.deepEqual(modes({ id: 'android17-super', name: 'Android 17', form: 'Super 17' }), ['gt']);
  assert.deepEqual(modes({ id: 'baby-vegeta', name: 'Baby Vegeta', form: 'Forma final' }), ['gt']);
  assert.deepEqual(modes({ id: 'omega-shenron', name: 'Omega Shenron', form: 'Forma final' }), ['gt']);
  assert.deepEqual(modes({ id: 'goku-black', name: 'Goku Black', form: 'Super Saiyan Rosé' }), ['super']);
  assert.deepEqual(modes({ id: 'vegeta-majin', name: 'Vegeta', form: 'Majin Form' }), ['dbz_classico']);
  assert.deepEqual(modes({ id: 'majinbuu', name: 'Majin Boo', form: 'Forma base' }), ['dbz_classico', 'gt', 'super']);
  assert.deepEqual(modes({ id: 'grand-priest', name: 'Grande Sacerdote', form: 'Anjo' }), ['super']);
});

test('Broly clássico e Broly de Super permanecem separados', () => {
  assert.deepEqual(modes({ id: 'broly', name: 'Broly', form: 'Forma base' }), ['dbz_classico']);
  assert.deepEqual(modes({ id: 'broly-super', name: 'Broly', form: 'Super Saiyan Full Power' }), ['super']);
  assert.deepEqual(modes({ id: 'character-68', characterId: 68, name: 'Broly', form: 'Forma base' }), ['dbz_classico']);
  assert.deepEqual(modes({ id: 'transformation-43', characterId: 68, name: 'Broly', form: 'Legendary Super Saiyan' }), ['dbz_classico']);
  assert.deepEqual(modes({ id: 'transformation-778', name: 'Broly', form: 'Full Power' }), ['super']);
  assert.deepEqual(modes({ id: 'broly-legendary', name: 'Broly', form: 'Legendary Super Saiyan' }), ['dbz_classico']);
});

test('todo o elenco de contingência possui classificação intencional', () => {
  assert.equal(game.FALLBACK_CHARACTERS.length, 136);
  const ids = game.FALLBACK_CHARACTERS.map(character => character.id);
  assert.equal(new Set(ids).size, ids.length, 'os IDs do catálogo devem ser únicos');
  const variants = game.FALLBACK_CHARACTERS.map(character => `${character.name}::${character.form}`);
  assert.equal(new Set(variants).size, variants.length, 'o catálogo não deve repetir o mesmo personagem e forma');
  const counts = { dbz_classico: 0, gt: 0, super: 0 };
  for (const character of game.FALLBACK_CHARACTERS) for (const mode of modes(character)) counts[mode]++;
  assert.deepEqual(counts, { dbz_classico: 66, gt: 50, super: 75 });
  const unclassified = game.FALLBACK_CHARACTERS.filter(character => modes(character).length === 0);
  assert.deepEqual(unclassified.map(character => character.name), []);
  for (const character of game.FALLBACK_CHARACTERS) {
    const stats = game.makeStats(character.id, character.name, character.form, character.race, character.ki);
    for (const key of ['forca', 'velocidade', 'tecnica', 'defesa', 'energia']) {
      assert.ok(stats[key] >= 25 && stats[key] <= 99, `${character.name} precisa ter ${key} entre 25 e 99`);
    }
  }
  assert.ok(game.makeStats('grand-priest', 'Grande Sacerdote', 'Anjo', '', '1 Octillion').media >= 93);
});

test('deduplicação remove cópias sem misturar versões de continuidades diferentes', () => {
  const apiImage = 'https://example.test/goku.webp';
  const catalog = game.deduplicateCharacters([
    { id: 'character-1', name: 'Goku', form: 'Forma base', image: apiImage, modes: ['dbz_classico', 'gt', 'super'] },
    { id: 'goku-local', name: 'Goku', form: 'Forma base', image: '', modes: ['dbz_classico', 'gt', 'super'] },
    { id: 'broly-z', name: 'Broly', form: 'Legendary Super Saiyan', modes: ['dbz_classico'] },
    { id: 'broly-super', name: 'Broly', form: 'Legendary Super Saiyan', modes: ['super'] }
  ]);
  assert.equal(catalog.length, 3);
  assert.equal(catalog[0].image, apiImage, 'deve preservar a entrada da API com imagem');
  assert.deepEqual(catalog.filter(character => character.name === 'Broly').map(character => character.modes), [['dbz_classico'], ['super']]);
});

test('conteúdo fora dos três animes é excluído e nomes desconhecidos não caem no Clássico', () => {
  assert.deepEqual(modes({ id: 'moro', name: 'Moro', form: 'Forma base' }), []);
  assert.deepEqual(modes({ id: 'ultra-ego', name: 'Vegeta', form: 'Ultra Ego' }), []);
  assert.deepEqual(modes({ id: 'unknown-1', name: 'Guerreiro sem origem', form: 'Forma base' }), []);
});

test('formas especiais possuem técnica e característica de combate próprias', () => {
  const piccolo = { name: 'Piccolo', form: 'Orange Form' };
  const gohan = { name: 'Gohan', form: 'Beast' };
  assert.equal(game.signatureMoveFor(piccolo), 'Canhão Explosivo Orange');
  assert.equal(game.combatTraitFor(piccolo), 'guardiao');
  assert.equal(game.signatureMoveFor(gohan), 'Canhão Especial Beast');
  assert.equal(game.combatTraitFor(gohan), 'potencial');
  assert.equal(game.combatTraitFor({ name: 'Dende', race: 'Namekian' }), 'curandeiro');
  assert.equal(game.combatTraitFor({ name: 'Hit' }), 'assassino');
  assert.equal(game.combatTraitFor({ name: 'Whis' }), 'anjo');
  assert.equal(game.combatTraitFor({ name: 'Bills' }), 'destruidor');
  assert.equal(game.combatTraitFor({ name: 'Gogeta' }), 'fusao');
  assert.equal(game.combatTraitFor({ name: 'Grande Sacerdote' }), 'anjo');
});

function fighter(id, name, role, race = '') {
  return {
    id, name, form: 'Forma base', race,
    classKey: role, classManual: true,
    stats: { forca: 78, velocidade: 76, tecnica: 77, defesa: 74, energia: 79, media: 77 },
    image: ''
  };
}

test('auto-batalha 5 contra 5 gera turnos válidos, HP e resultado coerente', () => {
  const playerA = {
    id: 'A', name: 'Equipe Azul', strategy: 'equilibrado', captainId: 'a1',
    team: [
      fighter('a1', 'Goku', 'ataque', 'Saiyan'),
      fighter('a2', 'Vegeta', 'defesa', 'Saiyan'),
      fighter('a3', 'Piccolo', 'movimentacao', 'Namekian'),
      fighter('a4', 'Androide 17', 'energia', 'Android'),
      fighter('a5', 'Dende', 'recuperacao', 'Namekian')
    ]
  };
  const playerB = {
    id: 'B', name: 'Equipe Vermelha', strategy: 'defesa', captainId: 'b1',
    team: [
      fighter('b1', 'Freeza', 'ataque', 'Frieza Race'),
      fighter('b2', 'Cell', 'defesa', 'Bio-Android'),
      fighter('b3', 'Broly', 'movimentacao', 'Saiyan'),
      fighter('b4', 'Androide 18', 'energia', 'Android'),
      fighter('b5', 'Gohan', 'recuperacao', 'Saiyan')
    ]
  };
  const result = game.simulateTeamMatch(playerA, playerB);
  assert.ok(result.turns.length > 0, 'deve haver pelo menos uma ação');
  assert.ok(result.turns.length > 10, 'a batalha deve continuar além da antiga duração de cinco rodadas');
  assert.ok(result.rounds >= 5, 'a luta deve ter duração suficiente para acompanhar os HP');
  assert.ok(result.turns.some(turn => turn.actionType === 'attack' && turn.damage > 70), 'ataques devem causar dano real, não ficar presos ao piso mínimo');
  assert.ok(['A', 'B'].includes(result.winnerId), 'uma equipe precisa ser completamente eliminada');
  const defeatedTeam = result.winnerId === 'A' ? result.teamB : result.teamA;
  const survivingTeam = result.winnerId === 'A' ? result.teamA : result.teamB;
  assert.ok(defeatedTeam.every(member => member.hp === 0), 'todos os integrantes da equipe derrotada devem terminar com 0 HP');
  assert.ok(survivingTeam.some(member => member.hp > 0), 'a equipe vencedora deve ter ao menos um sobrevivente');
  assert.ok(result.teamA.find(member => member.id === 'a1').isCaptain, 'o capitão escolhido deve ser marcado no combate');
  assert.ok(result.teamA.find(member => member.id === 'a1').maxHp > result.teamA.find(member => member.id === 'a2').maxHp, 'o capitão deve receber HP adicional');
  assert.ok(result.teamA.every(member => member.maxHp > 0 && member.hp >= 0 && member.hp <= member.maxHp));
  assert.ok(result.teamB.every(member => member.maxHp > 0 && member.hp >= 0 && member.hp <= member.maxHp));
  for (const turn of result.turns) {
    assert.ok(['attack', 'heal', 'dodge', 'fatigue'].includes(turn.actionType));
    assert.ok(turn.actorId && turn.actorName);
    assert.ok(Number.isFinite(turn.probabilityA));
    assert.ok(turn.probabilityA >= 0 && turn.probabilityA <= 1);
  }
  assert.match(result.score, /ELIMINAÇÕES/);
  assert.ok(result.synergyA.label.length > 0);
  assert.ok(result.synergyA.damageBonus > 0, 'a composição Saiyajin deve ativar bônus de sinergia');
  assert.match(result.synergyA.label, /Orgulho Saiyajin/);
});

test('liga de três jogadores gera todos os confrontos sem repetição', () => {
  const players = ['A', 'B', 'C'].map((id, index) => ({
    id, name: `Equipe ${id}`, strategy: ['equilibrado', 'ataque', 'defesa'][index], captainId: `${id}0`,
    team: Array.from({ length: 5 }, (_, i) => fighter(`${id}${i}`, `Lutador ${id}${i}`, ['defesa', 'ataque', 'movimentacao', 'energia', 'recuperacao'][i]))
  }));
  const battle = game.buildBattle({ players: new Map(players.map(player => [player.id, player])) });
  assert.equal(battle.format, 'liga');
  assert.equal(battle.leagueRounds, 3);
  assert.equal(battle.events.length, 4, 'três jogos da liga e uma final entre os dois primeiros');
  assert.deepEqual(battle.events.map(event => event.matchNumber), [1, 2, 3, 4]);
  assert.ok(battle.events.slice(0, 3).every(event => event.stage === 'liga'));
  assert.equal(battle.events[3].stage, 'final');
  assert.equal(battle.events[3].roundNumber, 4);
  assert.equal(battle.events[3].totalRounds, 4);
  assert.ok(battle.events.every(event => event.left.team.length === 5 && event.right.team.length === 5));
  assert.ok(battle.events.every(event => event.left.captainName && event.right.captainName));
  assert.ok(battle.events.every(event => event.left.team.filter(member => member.isCaptain).length === 1 && event.right.team.filter(member => member.isCaptain).length === 1));
  assert.ok(battle.results.every(result => result.matches === 2));
  assert.equal(battle.results.reduce((total, result) => total + result.points, 0), 9, 'a final não altera os pontos da fase de liga');
  assert.equal(battle.results[0].champion, true, 'quem vence a final é o campeão');
  assert.equal(battle.results[1].finalist, true, 'o outro finalista fica em segundo');
  const qualifiedIds = battle.results.filter(result => result.leaguePosition <= 2).map(result => result.id).sort();
  assert.deepEqual(battle.events[3].finalists.map(player => player.id).sort(), qualifiedIds, 'a final deve ter exatamente os dois melhores da liga');
});

test('barreira de sincronização só avança quando todos os jogadores ativos confirmam', () => {
  const room = {
    phase: 'battle', players: new Map([['A', {}], ['B', {}]]),
    battle: { currentEvent: {}, readyPlayers: new Set(['A']) }
  };
  assert.equal(game.areAllBattlePlayersReady(room), false);
  room.battle.readyPlayers.add('B');
  assert.equal(game.areAllBattlePlayersReady(room), true);
  room.players.delete('B');
  room.battle.readyPlayers.delete('B');
  assert.equal(game.areAllBattlePlayersReady(room), true, 'a desconexão não deve prender a partida');
  room.battle.currentEvent = null;
  assert.equal(game.areAllBattlePlayersReady(room), false);
});

test('simulação trata corretamente uma equipe vazia sem lançar erro', () => {
  const result = game.simulateTeamMatch(
    { id: 'A', name: 'A', team: [] },
    { id: 'B', name: 'B', team: [fighter('b1', 'Goku', 'ataque')] }
  );
  assert.equal(result.winnerId, 'B');
  assert.equal(result.turns.length, 0);
});


test('normalizador reconhece variações comuns do campo de imagem da API', () => {
  const image = 'https://images.example/character.webp';
  const base = game.normalizeCharacter({ id: 1, name: 'Goku', image }, 'character');
  assert.equal(base.image, image);
  assert.equal(base.characterId, 1, 'a personagem-base também precisa expor seu próprio ID para herança de imagem');
  assert.equal(game.normalizeCharacter({ id: 2, name: 'Vegeta', imageUrl: image }, 'character').image, image);
  assert.equal(game.normalizeCharacter({ id: 3, name: 'Piccolo', image_url: image }, 'character').image, image);
  assert.equal(game.normalizeCharacter({ id: 4, name: 'Gohan', image: { url: image } }, 'character').image, image);
  assert.equal(game.normalizeCharacter({ id: 5, name: 'Trunks' }, 'character').image, '');
});

test('Dr. Gero herda o retrato da entrada Android 20 da Dragon Ball API', () => {
  const officialImage = 'https://dragonball-api.com/characters/android20.webp';
  const apiAndroid20 = game.normalizeCharacter({
    id: 25,
    name: 'Android 20 (Dr. Gero)',
    image: officialImage,
    race: 'Android'
  }, 'character');
  apiAndroid20.modes = modes(apiAndroid20);

  const curatedGero = game.FALLBACK_CHARACTERS.find(character => character.id === 'android20');
  assert.ok(curatedGero, 'o Dr. Gero precisa existir no catálogo complementar');
  const localGero = {
    ...curatedGero,
    modes: modes(curatedGero),
    image: ''
  };

  const resolved = game.resolveCharacterImages([apiAndroid20, localGero]);
  const gero = resolved.find(character => character.id === 'android20');
  assert.ok(gero, 'o Dr. Gero complementar precisa continuar disponível');
  assert.equal(gero.image, officialImage, 'Dr. Gero deve usar o retrato do Android 20, não o avatar genérico DG');
  assert.equal(gero.imageFallback, false);
});

test('aliases de personagens permitem reutilizar retratos da API sem misturar modos', () => {
  const beerusImage = 'https://dragonball-api.com/characters/beerus.webp';
  const resolved = game.resolveCharacterImages([
    { id: 'api-beerus', name: 'Beerus', form: 'Forma base', image: beerusImage, modes: ['super'] },
    { id: 'bills', name: 'Bills', form: 'Deus da Destruição', image: '', modes: ['super'] },
    { id: 'api-android20', name: 'Android 20', form: 'Forma base', image: 'https://images.example/android20.webp', modes: ['dbz_classico'] },
    { id: 'dr-gero', name: 'Dr. Gero', form: 'Androide 20', image: '', modes: ['dbz_classico'] }
  ]);
  assert.equal(resolved.find(character => character.id === 'bills').image, beerusImage);
  assert.equal(resolved.find(character => character.id === 'dr-gero').image, 'https://images.example/android20.webp');
});

test('preparação mostra a escolha obrigatória do capitão antes das outras etapas', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const captainPosition = html.indexOf('id="captainPicker"');
  const strategyPosition = html.indexOf('id="strategyOptions"');
  const formationPosition = html.indexOf('id="teamPositionEditor"');
  assert.ok(captainPosition >= 0 && strategyPosition >= 0 && formationPosition >= 0);
  assert.ok(captainPosition < strategyPosition && strategyPosition < formationPosition, 'a escolha do capitão deve aparecer antes da estratégia e da formação');
  assert.match(html, /ESCOLHA O CAPITÃO[\s\S]{0,220}OBRIGATÓRIO/);
});

test('catálogo garante retrato para personagens sem imagem e herda imagem da forma-base', () => {
  const resolved = game.resolveCharacterImages([
    { id: 'piccolo', name: 'Piccolo', form: 'Forma base', image: 'https://images.example/piccolo.webp', modes: ['dbz_classico', 'super'] },
    { id: 'piccolo-orange', name: 'Piccolo', form: 'Orange Form', image: '', modes: ['super'] },
    { id: 'dragon-gt', name: 'Dragão de Quatro Estrelas', form: 'Forma base', image: '', modes: ['gt'] }
  ]);
  assert.equal(resolved[1].image, 'https://images.example/piccolo.webp', 'a forma especial deve herdar o retrato da personagem-base no mesmo modo');
  const apiBase = game.normalizeCharacter({ id: 17, name: 'Goku', image: 'https://images.example/goku.webp' }, 'character');
  const apiForm = game.normalizeCharacter({ id: 29, name: 'Super Saiyan', character: { id: 17, name: 'Goku' } }, 'transformation');
  const apiResolved = game.resolveCharacterImages([
    { ...apiBase, modes: ['dbz_classico', 'gt', 'super'] },
    { ...apiForm, modes: ['dbz_classico', 'gt', 'super'] }
  ]);
  assert.equal(apiResolved[1].image, 'https://images.example/goku.webp', 'o retrato da base deve ser herdado pela transformação vinculada pelo ID da API');
  assert.ok(resolved[2].image.startsWith('data:image/svg+xml'), 'personagem sem imagem deve receber retrato visual de contingência');
  assert.ok(resolved.every(character => character.fallbackImage.startsWith('data:image/svg+xml')));
});

test('simulação prolongada termina por eliminação total e nunca por comparação de HP', () => {
  for (let match = 0; match < 40; match++) {
    const makePlayer = (id, strategy, captainPrefix) => ({
      id, name: `Equipe ${id}`, strategy, captainId: `${captainPrefix}1`,
      team: Array.from({ length: 5 }, (_, index) => fighter(`${captainPrefix}${index + 1}`, `${id} Lutador ${index + 1}`, ['defesa', 'ataque', 'movimentacao', 'energia', 'recuperacao'][index], index === 0 ? 'Saiyan' : ''))
    });
    const result = game.simulateTeamMatch(makePlayer('A', 'equilibrado', 'a'), makePlayer('B', 'defesa', 'b'));
    assert.ok(['A', 'B'].includes(result.winnerId));
    const loser = result.winnerId === 'A' ? result.teamB : result.teamA;
    assert.ok(loser.every(character => character.hp === 0));
  }
});

test('calendário de liga limita o campeonato a cinco rodadas classificatórias', () => {
  for (const count of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const players = Array.from({ length: count }, (_, index) => ({ id: `P${index + 1}`, name: `Jogador ${index + 1}` }));
    const rounds = game.buildLeagueSchedule(players, 5);
    assert.ok(rounds.length <= 5, `${count} jogadores não podem ultrapassar cinco rodadas de liga`);
    const pairKeys = rounds.flatMap(round => round.fixtures.map(({ playerA, playerB }) => [playerA.id, playerB.id].sort().join(':')));
    assert.equal(new Set(pairKeys).size, pairKeys.length, `${count} jogadores não devem repetir adversários`);
    assert.ok(rounds.every(round => round.fixtures.length === Math.floor(count / 2)));
  }
});

test('liga de dez jogadores termina em cinco rodadas mais a final', () => {
  const players = Array.from({ length: 10 }, (_, index) => ({ id: `P${index + 1}`, name: `Jogador ${index + 1}` }));
  const rounds = game.buildLeagueSchedule(players, 5);
  assert.equal(rounds.length, 5);
  const matchCounts = new Map(players.map(player => [player.id, 0]));
  for (const round of rounds) for (const fixture of round.fixtures) {
    matchCounts.set(fixture.playerA.id, matchCounts.get(fixture.playerA.id) + 1);
    matchCounts.set(fixture.playerB.id, matchCounts.get(fixture.playerB.id) + 1);
  }
  assert.ok([...matchCounts.values()].every(matches => matches === 5), 'cada jogador deve disputar cinco jogos classificatórios');
  assert.equal(rounds.reduce((sum, round) => sum + round.fixtures.length, 0), 25);
  assert.ok(rounds.every(round => round.bye === null));
});

test('folga de liga é rotativa e não concede pontos automáticos', () => {
  const players = Array.from({ length: 7 }, (_, index) => ({ id: `P${index + 1}`, name: `Jogador ${index + 1}` }));
  const rounds = game.buildLeagueSchedule(players, 5);
  const byes = rounds.map(round => round.bye?.id).filter(Boolean);
  assert.equal(byes.length, 5, 'cada uma das cinco rodadas ímpares deve ter uma folga');
  assert.equal(new Set(byes).size, 5, 'a folga deve rodar entre participantes, sem repetir enquanto houver opções');
  assert.ok(rounds.every(round => round.fixtures.length === 3));
});

test('campeonato completo de dez jogadores respeita o teto de seis rodadas', () => {
  const strategies = ['equilibrado', 'ataque', 'defesa', 'tudo_ou_nada'];
  const players = Array.from({ length: 10 }, (_, playerIndex) => {
    const id = `T${playerIndex + 1}`;
    return {
      id,
      name: `Time ${playerIndex + 1}`,
      strategy: strategies[playerIndex % strategies.length],
      captainId: `${id}-1`,
      team: Array.from({ length: 5 }, (_, characterIndex) => fighter(
        `${id}-${characterIndex + 1}`,
        `Guerreiro ${playerIndex + 1}-${characterIndex + 1}`,
        ['defesa', 'ataque', 'movimentacao', 'energia', 'recuperacao'][characterIndex],
        characterIndex === 0 ? 'Saiyan' : ''
      ))
    };
  });
  const battle = game.buildBattle({ players: new Map(players.map(player => [player.id, player])) });
  assert.equal(battle.format, 'liga');
  assert.equal(battle.leagueRounds, 5);
  assert.equal(battle.events.length, 26, '25 partidas classificatórias mais uma final');
  assert.ok(battle.events.slice(0, 25).every(event => event.stage === 'liga'));
  assert.equal(battle.events[25].stage, 'final');
  assert.equal(battle.events[25].roundNumber, 6);
  assert.equal(battle.events[25].totalRounds, 6);
  assert.deepEqual(battle.events[25].finalists.map(player => player.id).sort(), battle.results.filter(row => row.leaguePosition <= 2).map(row => row.id).sort());
  assert.equal(battle.results[0].champion, true);
  assert.equal(battle.results[1].finalist, true);
  assert.ok(battle.results.every(row => row.matches === 5), 'cada time disputa cinco partidas na fase de liga');
});

test('passes ilimitados continuam disponíveis até completar o esquadrão', () => {
  assert.equal(game.canVoteToPass({ team: [], skipsUsed: 999, online: true }), true);
  assert.equal(game.canVoteToPass({ team: [1, 2, 3, 4, 5], skipsUsed: 0, online: true }), false);
  assert.equal(game.canVoteToPass({ team: [], skipsUsed: 0, online: false }), false, 'jogador desconectado não bloqueia a votação unânime');
  assert.equal(game.canVoteToPass({ team: [], isBot: true }), true, 'bots ativos podem participar da votação');
});

test('payload de confronto mantém informações para retomar a animação após atualizar a aba', () => {
  const event = {
    matchNumber: 2, totalMatches: 4, left: { id: 'A', name: 'Time A' }, right: { id: 'B', name: 'Time B' },
    turns: [{ actorName: 'Goku', damage: 120 }], probabilityA: 0.6, format: 'liga', stage: 'liga',
    roundNumber: 1, totalRounds: 3, matchInRound: 2, matchesInRound: 2, detail: 'Teste'
  };
  const payload = game.battleArenaPayload(event);
  assert.equal(payload.matchNumber, 2);
  assert.equal(payload.turns.length, 1);
  assert.equal(payload.left.id, 'A');
  assert.equal(payload.turnDelayMs, 900);
  assert.equal(payload.matchIntroMs, 2400);
});


test('sessão recupera a mesma vaga após desconectar e reconectar o navegador', () => {
  const makeSocket = id => {
    const handlers = {};
    return {
      id,
      data: {},
      on(event, handler) { handlers[event] = handler; },
      join() {},
      leave() {},
      emit() {},
      trigger(event, payload, callback) { return handlers[event]?.(payload, callback); }
    };
  };
  const first = makeSocket('test-socket-1');
  game.io.sockets.sockets.set(first.id, first);
  game.io.handlers.connection(first);
  let created;
  first.trigger('room:create', { name: 'Teste', mode: 'dbz_classico', sessionToken: 'token-de-teste-v11-com-24-caracteres', isPublic: true }, response => { created = response; });
  assert.equal(created.ok, true);
  const originalPlayerId = created.playerId;
  assert.equal(game.publicRooms().some(room => room.code === created.code), true);

  first.trigger('disconnect');
  const second = makeSocket('test-socket-2');
  game.io.sockets.sockets.set(second.id, second);
  game.io.handlers.connection(second);
  let resumed;
  second.trigger('room:resume', { code: created.code, sessionToken: 'token-de-teste-v11-com-24-caracteres' }, response => { resumed = response; });
  assert.equal(resumed.ok, true);
  assert.equal(resumed.playerId, originalPlayerId, 'o jogador mantém o mesmo ID ao atualizar a aba');
  assert.equal(resumed.state.players[0].isOnline, true);

  let botAdded;
  second.trigger('room:bot:add', {}, response => { botAdded = response; });
  assert.equal(botAdded.ok, true);
  assert.equal(botAdded.state.players.length, 2);
  assert.equal(botAdded.state.players.some(player => player.isBot), true);

  let left;
  second.trigger('room:leave', {}, response => { left = response; });
  assert.equal(left.ok, true);
  assert.equal(game.publicRooms().some(room => room.code === created.code), false);
});

test('V11 expõe salas públicas, permite sala privada e oferece controles de anfitrião e chat', () => {
  const makeSocket = id => {
    const handlers = {};
    return {
      id,
      data: {},
      on(event, handler) { handlers[event] = handler; },
      join() {},
      leave() {},
      emit() {},
      trigger(event, payload, callback) { return handlers[event]?.(payload, callback); }
    };
  };
  const connect = socket => {
    game.io.sockets.sockets.set(socket.id, socket);
    game.io.handlers.connection(socket);
  };
  const host = makeSocket('v11-host');
  const guest = makeSocket('v11-guest');
  const privateHost = makeSocket('v11-private-host');
  connect(host); connect(guest); connect(privateHost);

  let created;
  host.trigger('room:create', { name: 'Anfitrião', mode: 'dbz_classico', sessionToken: 'token-v11-host-1234567890abcdef', isPublic: true }, response => { created = response; });
  assert.equal(created.ok, true);
  let joined;
  guest.trigger('room:join', { code: created.code, name: 'Convidado', sessionToken: 'token-v11-guest-1234567890abcdef' }, response => { joined = response; });
  assert.equal(joined.ok, true);
  assert.equal(game.publicRooms().some(room => room.code === created.code), true);

  let botAdded;
  host.trigger('room:bot:add', {}, response => { botAdded = response; });
  assert.equal(botAdded.ok, true);
  const bot = botAdded.state.players.find(player => player.isBot);
  assert.ok(bot);

  let chatResponse;
  host.trigger('room:chat', { text: 'Olá <script>alert(1)</script>' }, response => { chatResponse = response; });
  assert.equal(chatResponse.ok, true);
  const chatRoom = game.rooms.get(created.code);
  assert.ok(chatRoom, 'a sala criada continua disponível no servidor');
  assert.equal(chatRoom.chat.length, 1);
  assert.equal(chatRoom.chat[0].text, 'Olá <script>alert(1)</script>', 'o servidor armazena texto puro, não HTML executável');
  const clientSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'client.js'), 'utf8');
  assert.match(clientSource, /escapeHtml\(message\.text/, 'a interface deve escapar o conteúdo antes de renderizar');

  let transfer;
  host.trigger('room:host:transfer', { playerId: joined.playerId }, response => { transfer = response; });
  assert.equal(transfer.ok, true);
  let kicked;
  guest.trigger('room:kick', { playerId: bot.id }, response => { kicked = response; });
  assert.equal(kicked.ok, true);

  let privateCreated;
  privateHost.trigger('room:create', { name: 'Privado', mode: 'gt', sessionToken: 'token-v11-private-1234567890ab', isPublic: false }, response => { privateCreated = response; });
  assert.equal(privateCreated.ok, true);
  assert.equal(game.publicRooms().some(room => room.code === privateCreated.code), false, 'salas privadas não aparecem na lista pública');

  let leaveGuest;
  guest.trigger('room:leave', {}, response => { leaveGuest = response; });
  assert.equal(leaveGuest.ok, true);
  let leaveHost;
  host.trigger('room:leave', {}, response => { leaveHost = response; });
  assert.equal(leaveHost.ok, true);
  let leavePrivate;
  privateHost.trigger('room:leave', {}, response => { leavePrivate = response; });
  assert.equal(leavePrivate.ok, true);
});

test('V11 apresenta reconexão, saída do lobby e retrato de contingência no navegador', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const client = fs.readFileSync(path.join(__dirname, '..', 'public', 'client.js'), 'utf8');
  assert.match(html, /id="restoreNotice"/);
  assert.match(html, /id="restoreScreen"/);
  assert.match(html, /id="backToMenuBtn"[^>]*>← VOLTAR AO MENU/);
  assert.match(html, /id="publicRoomsList"/);
  assert.match(html, /id="chatForm"/);
  assert.match(client, /localStorage\.setItem\(ROOM_CODE_KEY, data\.code\)/);
  assert.match(client, /socket\.on\("connect", restoreRoomSession\)/);
  assert.match(client, /socket\.emit\("room:resume"/);
  assert.match(client, /hasSavedRoomAtStartup/);
  assert.match(client, /restoreScreen/);
  assert.match(client, /fallbackPortraitDataUri\(character\)/);
  assert.match(client, /image\.dataset\.imageKey !== imageKey/);
  assert.match(client, /addEventListener\("click", leaveRoomToMenu\)/);
});

require("node:test")("o leilão mostra só a sinergia nova para cada jogador", () => {
  const { auctionPreview } = require("../server");
  const fighter = name => ({ name, race: "Saiyan", form: "" });
  const preview = auctionPreview(fighter("Vegeta"), [{ id: "a", team: [fighter("Goku")] }, { id: "b", team: [] }]);
  require("node:assert").ok(preview.newSynergies.a.includes("Rivalidade Saiyajin"));
  require("node:assert").deepStrictEqual(preview.newSynergies.b, []);
});

require("node:test")("preparação esgotada completa as escolhas e inicia a batalha", () => {
  const { finishPreparation, rooms, makeStats } = require("../server");
  const team = prefix => [1, 2, 3, 4, 5].map(n => ({ id: prefix + n, name: prefix + n, form: "", stats: makeStats(prefix + n, prefix + n, "", "", "1000") }));
  const players = new Map(["a", "b"].map(id => [id, { id, name: id, team: team(id), credits: 0 }]));
  const room = { code: "TESTE1", mode: "dbz_classico", phase: "strategy", strategyEndsAt: Date.now(), players, log: [], auctionOrder: [] };
  rooms.set(room.code, room);
  finishPreparation(room);
  clearTimeout(room.battleTimer);
  rooms.delete(room.code);
  require("node:assert").strictEqual(room.phase, "battle");
  require("node:assert").ok([...players.values()].every(p => p.strategy && p.captainId));
});


test('heartbeat não renova a atividade humana e o AFK respeita interação real', () => {
  const player = { id: 'idle-1', isBot: false, online: true, lastActivityAt: 1000, lastHeartbeatAt: 1000 };
  assert.equal(game.recordPresenceHeartbeat(player, 181001), true);
  assert.equal(player.lastActivityAt, 1000, 'heartbeat de rede não deve renovar atividade humana');
  assert.equal(player.lastHeartbeatAt, 181001);
  assert.equal(game.playerIsIdle(player, 181001), true, 'jogador sem interação por mais de três minutos deve ser sinalizado');
  assert.equal(game.recordPlayerActivity(player, 182000), true);
  assert.equal(game.playerIsIdle(player, 182001), false, 'interação humana recente remove o sinal AFK');
  assert.equal(game.playerIsIdle({ ...player, online: false }, 999999), false);
  assert.equal(game.playerIsIdle({ ...player, isBot: true }, 999999), false);
});

test('anfitrião desconectado cede liderança temporariamente e pode recuperá-la', () => {
  const originalHost = { id: 'host-a', name: 'Host A', isBot: false, online: false };
  const actingHost = { id: 'host-b', name: 'Host B', isBot: false, online: true };
  const other = { id: 'host-c', name: 'Host C', isBot: false, online: true };
  const room = {
    hostId: originalHost.id,
    players: new Map([[originalHost.id, originalHost], [actingHost.id, actingHost], [other.id, other]]),
    log: []
  };
  assert.equal(game.handoffDisconnectedHost(room, originalHost), true);
  assert.equal(room.hostId, actingHost.id);
  assert.deepEqual(room.hostHandoff, { originalHostId: originalHost.id, actingHostId: actingHost.id });
  originalHost.online = true;
  assert.equal(game.restoreHostAfterReconnect(room, originalHost), true);
  assert.equal(room.hostId, originalHost.id);
  assert.equal(room.hostHandoff, null);
});

test('liderança temporária muda de mãos se o anfitrião substituto também desconectar', () => {
  const originalHost = { id: 'host-a', name: 'Host A', isBot: false, online: false };
  const actingHost = { id: 'host-b', name: 'Host B', isBot: false, online: false };
  const nextHost = { id: 'host-c', name: 'Host C', isBot: false, online: true };
  const room = {
    hostId: actingHost.id,
    hostHandoff: { originalHostId: originalHost.id, actingHostId: actingHost.id },
    players: new Map([[originalHost.id, originalHost], [actingHost.id, actingHost], [nextHost.id, nextHost]]),
    log: []
  };
  assert.equal(game.handoffDisconnectedHost(room, actingHost), true);
  assert.equal(room.hostId, nextHost.id);
  assert.deepEqual(room.hostHandoff, { originalHostId: originalHost.id, actingHostId: nextHost.id });
});

test('transferência manual impede que o antigo anfitrião retome a liderança automaticamente', () => {
  const originalHost = { id: 'host-a', name: 'Host A', isBot: false, online: true };
  const room = { hostId: 'host-c', hostHandoff: null, log: [] };
  assert.equal(game.restoreHostAfterReconnect(room, originalHost), false);
  assert.equal(room.hostId, 'host-c');
});

test('animação de vitória mostra o resultado antes do próximo confronto', () => {
  assert.equal(game.VICTORY_ANIMATION_MS, 2400);
  assert.equal(game.BETWEEN_CONFRONTS_MS, game.VICTORY_ANIMATION_MS + 450);
  assert.equal(game.HOST_HANDOFF_DELAY_MS, 8000);
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const client = fs.readFileSync(path.join(__dirname, '..', 'public', 'client.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
  assert.match(html, /id="battleVictoryOverlay"/);
  assert.match(client, /battleVictoryOverlay/);
  assert.match(client, /classList\.add\("is-showing"\)/);
  assert.match(css, /@keyframes victoryOverlayIn/);
});


test('V14 mantém um catálogo fixo de 24 personagens no 1×1 e 52 na liga', () => {
  const catalog = game.charactersForMode('all');
  assert.ok(catalog.length >= game.AUCTION_POOL_SIZE_LEAGUE);
  assert.equal(Object.keys(game.ROOM_MODES).length, 1);
  assert.equal(game.auctionPoolSizeFor(2), 24);
  assert.equal(game.auctionPoolSizeFor(3), 52);
  assert.equal(game.auctionPoolSizeFor(10), 52);
  for (const [playerCount, expectedPool] of [[2, 24], [3, 52], [6, 52], [10, 52]]) {
    const queue = game.buildAuctionQueue(catalog, playerCount);
    assert.equal(queue.length, expectedPool);
    assert.equal(new Set(queue.map(character => character.id)).size, expectedPool);
  }
  assert.throws(() => game.buildAuctionQueue(catalog.slice(0, 23), 2), /precisa de 24 personagens/);
  assert.throws(() => game.buildAuctionQueue(catalog.slice(0, 51), 3), /precisa de 52 personagens/);
  assert.equal(game.MARKET_DURATION_MS, 300000);
  assert.equal(game.MATCH_INTRO_MS, 2400);
});


test('V12 distribui personagens restantes para completar equipes', () => {
  const players = new Map([
    ['a', { id: 'a', name: 'A', team: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] }],
    ['b', { id: 'b', name: 'B', team: [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }] }]
  ]);
  const room = {
    players,
    auctionDiscarded: [1, 2, 3, 4].map(n => ({ id: `extra-${n}`, name: `Extra ${n}` })),
    log: []
  };
  assert.equal(game.completeTeamsRandomly(room), true);
  assert.deepEqual([...players.values()].map(player => player.team.length), [5, 5]);
  const allIds = [...players.values()].flatMap(player => player.team.map(character => character.id));
  assert.equal(new Set(allIds).size, 10);
  assert.equal(allIds.filter(id => String(id).startsWith('extra-')).length, 4);
});


test('proposta aceita troca somente depois da confirmação do destinatário', () => {
  const makeTeam = (prefix, names) => names.map((name, index) => ({ id: `${prefix}-${index}`, name }));
  const from = { id: 'from', name: 'Jogador A', isBot: false, online: true, marketReady: false, team: makeTeam('a', ['Freeza', 'Goku', 'Piccolo', 'Cell', 'Gohan']) };
  const to = { id: 'to', name: 'Jogador B', isBot: false, online: true, marketReady: false, team: makeTeam('b', ['Vegeta', 'Trunks', 'Broly', 'Kuririn', 'Android 18']) };
  const room = { phase: 'market', players: new Map([[from.id, from], [to.id, to]]), marketProposals: [] };
  const proposal = game.createMarketProposal(room, from.id, to.id, 'a-0', 'b-0');
  assert.equal(proposal.ok, true);
  assert.equal(proposal.proposal.offeredCharacterName, 'Freeza');
  assert.equal(proposal.proposal.requestedCharacterName, 'Vegeta');
  const duplicateUse = game.createMarketProposal(room, from.id, to.id, 'a-0', 'b-1');
  assert.equal(duplicateUse.ok, false);
  const wrongResponder = game.resolveMarketProposal(room, from.id, proposal.proposal.id, 'accept');
  assert.equal(wrongResponder.ok, false);
  const accepted = game.resolveMarketProposal(room, to.id, proposal.proposal.id, 'accept');
  assert.equal(accepted.ok, true);
  assert.equal(from.team[0].name, 'Vegeta');
  assert.equal(to.team[0].name, 'Freeza');
});


test('proposta pode ser recusada ou cancelada e a prontidão encerra pendências', () => {
  const makeTeam = prefix => [1, 2, 3, 4, 5].map(n => ({ id: `${prefix}-${n}`, name: `${prefix} ${n}` }));
  const a = { id: 'a', name: 'A', isBot: false, online: true, marketReady: false, team: makeTeam('A') };
  const b = { id: 'b', name: 'B', isBot: false, online: true, marketReady: false, team: makeTeam('B') };
  const room = { phase: 'market', players: new Map([['a', a], ['b', b]]), marketProposals: [] };
  const first = game.createMarketProposal(room, 'a', 'b', 'A-1', 'B-1');
  assert.equal(game.resolveMarketProposal(room, 'b', first.proposal.id, 'decline').proposal.status, 'declined');
  const second = game.createMarketProposal(room, 'a', 'b', 'A-1', 'B-1');
  assert.equal(game.resolveMarketProposal(room, 'b', second.proposal.id, 'cancel').ok, false);
  assert.equal(game.resolveMarketProposal(room, 'a', second.proposal.id, 'cancel').proposal.status, 'cancelled');
  const third = game.createMarketProposal(room, 'a', 'b', 'A-2', 'B-2');
  assert.equal(game.cancelPendingMarketProposals(room, 'b', 'cancelled-ready'), 1);
  assert.equal(third.proposal.status, 'cancelled-ready');
});

test('mercado reconhece os participantes prontos e espera os demais', () => {
  const players = new Map([
    ['a', { id: 'a', isBot: false, marketReady: false }],
    ['b', { id: 'b', isBot: false, marketReady: false }],
    ['bot', { id: 'bot', isBot: true, marketReady: true }]
  ]);
  const room = { players };
  assert.equal(game.allMarketPlayersReady(room), false);
  players.get('a').marketReady = true;
  assert.equal(game.allMarketPlayersReady(room), false);
  players.get('b').marketReady = true;
  assert.equal(game.allMarketPlayersReady(room), true);
});


test('interface V12 remove modos e apresenta mercado e chamada central', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const client = fs.readFileSync(path.join(__dirname, '..', 'public', 'client.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
  assert.match(html, /id="marketPanel"/);
  assert.match(html, /id="marketCountdown"/);
  assert.match(html, /id="marketTargets"/);
  assert.match(html, /id="marketProposals"/);
  assert.match(html, /id="marketReadyBtn"/);
  assert.doesNotMatch(html, /id="roomMode"/);
  assert.match(html, /id="battleMatchIntro"/);
  assert.match(client, /socket\.emit\("market:respond"/);
  assert.match(client, /function renderMarketTargets/);
  assert.match(client, /function showBattleMatchIntro/);
  assert.doesNotMatch(client, /\$\("battleBtn"\)\.addEventListener/);
  assert.match(css, /\.battle-match-intro/);
  assert.match(css, /backdrop-filter:blur\(10px\)/);
});


test('mercado abre com cinco minutos e termina automaticamente quando todos estão prontos', () => {
  const makePlayer = id => {
    const team = [1, 2, 3, 4, 5].map(n => ({
      id: `${id}-${n}`,
      name: `${id.toUpperCase()} ${n}`,
      form: 'Forma base',
      stats: game.makeStats(`${id}-${n}`, `${id}-${n}`, '', '', '1000')
    }));
    return {
      id, name: id.toUpperCase(), isBot: false, online: true, marketReady: false,
      team, credits: 0, captainId: null, strategy: null,
      lastActivityAt: Date.now(), lastHeartbeatAt: Date.now()
    };
  };
  const players = new Map([['a', makePlayer('a')], ['b', makePlayer('b')]]);
  const room = {
    code: 'MKT001', mode: 'all', isPublic: false, hostId: 'a',
    phase: 'intermission', players, marketProposals: [], marketTimer: null,
    timer: null, botTimer: null, battleTimer: null, prepTimer: null,
    auction: null, auctionIndex: 0, auctionOrder: [], auctionReserve: [],
    auctionDiscarded: [], log: [], chat: [], result: null
  };

  try {
    assert.equal(game.startMarket(room), true);
    assert.equal(room.phase, 'market');
    assert.ok(room.marketEndsAt - Date.now() <= game.MARKET_DURATION_MS);
    assert.equal(players.get('a').marketReady, false);
    assert.equal(game.allMarketPlayersReady(room), false);

    players.get('a').marketReady = true;
    players.get('b').marketReady = true;
    assert.equal(game.allMarketPlayersReady(room), true);
    assert.equal(game.finishMarket(room, 'todos prontos'), true);
    assert.equal(room.phase, 'battle');
    assert.ok(room.battle.events.length >= 1);
    for (const player of players.values()) {
      assert.equal(player.strategy, 'equilibrado');
      assert.ok(player.team.some(character => String(character.id) === String(player.captainId)));
    }
  } finally {
    clearTimeout(room.battleTimer);
    clearTimeout(room.marketTimer);
    clearTimeout(room.battle?.readyGraceTimer);
  }
});


test('V13 agrupa os confrontos da mesma rodada para execução simultânea', () => {
  const events = [
    { matchNumber: 1, stage: 'liga', roundNumber: 1 },
    { matchNumber: 2, stage: 'liga', roundNumber: 1 },
    { matchNumber: 3, stage: 'liga', roundNumber: 2 },
    { matchNumber: 4, stage: 'final', roundNumber: 3 }
  ];
  const batches = game.buildBattleBatches(events);
  assert.deepEqual(batches.map(batch => batch.events.map(event => event.matchNumber)), [[1, 2], [3], [4]]);
});

test('V13 só considera pronta a dupla do confronto correspondente', () => {
  const match = { event: { left: { id: 'a' }, right: { id: 'b' } }, finished: false, readyPlayers: new Set(['a']) };
  const room = { phase: 'battle', players: new Map([
    ['a', { id: 'a', isBot: false, online: true }], ['b', { id: 'b', isBot: false, online: true }],
    ['c', { id: 'c', isBot: false, online: true }], ['d', { id: 'd', isBot: false, online: true }]
  ]) };
  assert.equal(game.areMatchPlayersReady(room, match), false);
  match.readyPlayers.add('b');
  assert.equal(game.areMatchPlayersReady(room, match), true);
  assert.equal(game.areMatchPlayersReady(room, { ...match, readyPlayers: new Set(['c', 'd']) }), false);
});

test('V13 mantém a velocidade padrão do combate em 2x', () => {
  const client = fs.readFileSync(path.join(__dirname, '..', 'public', 'client.js'), 'utf8');
  assert.match(client, /let battleSpeed = 2;/);
});


test('V13 cada confronto termina de forma independente, mas a rodada só avança quando todos terminam', () => {
  const makeEvent = (matchNumber, left, right) => ({
    matchNumber, stage: 'liga', roundNumber: 1, totalRounds: 3,
    left: { id: left, name: left }, right: { id: right, name: right },
    winnerId: left, finalTeamA: [], finalTeamB: [], score: '5 × 2',
    text: `${left} venceu ${right}`, standingsAfter: [{ id: left }, { id: right }]
  });
  const first = makeEvent(1, 'a', 'b');
  const second = makeEvent(2, 'c', 'd');
  const makeMatch = event => ({ event, finished: false, readyPlayers: new Set(), watchdog: null, readyGraceTimer: null });
  const room = {
    code: 'PARALELO', mode: 'all', isPublic: false, phase: 'battle', log: [], chat: [],
    auctionIndex: 0, auctionOrder: [], marketProposals: [],
    players: new Map(['a', 'b', 'c', 'd'].map(id => [id, { id, name: id, isBot: true, online: true, team: [], credits: 0 }])),
    battle: {
      events: [first, second], results: [], format: 'liga', index: 2, completed: 0,
      activeMatches: new Map([[1, makeMatch(first)], [2, makeMatch(second)]]),
      batchMatchNumbers: [1, 2], batchCompleted: 0, liveStandings: [], liveStandingsMatchNumber: 0
    }
  };
  assert.equal(game.finishBattleMatch(room, 1), true);
  assert.equal(room.battle.activeMatches.size, 2, 'o outro combate continua em andamento');
  assert.equal(room.battle.completed, 1);
  assert.equal(room.battleTimer, undefined, 'a próxima rodada ainda não foi agendada');
  assert.equal(game.finishBattleMatch(room, 2), true);
  assert.equal(room.battle.activeMatches.size, 0);
  assert.equal(room.battle.completed, 2);
  assert.equal(room.battle.liveStandingsMatchNumber, 2);
  clearTimeout(room.battleTimer);
});


test('V15 encerra o leilão assim que todas as equipes têm cinco personagens', () => {
  const makePlayer = id => ({
    id, name: id.toUpperCase(), isBot: false, online: true,
    team: [1, 2, 3, 4, 5].map(n => ({
      id: `${id}-${n}`,
      name: `${id.toUpperCase()} ${n}`,
      form: 'Forma base',
      stats: game.makeStats(`${id}-${n}`, `${id}-${n}`, '', '', '1000')
    })),
    credits: 0, captainId: null, strategy: null,
    lastActivityAt: Date.now(), lastHeartbeatAt: Date.now(), marketReady: false
  });
  const players = new Map([['a', makePlayer('a')], ['b', makePlayer('b')]]);
  const room = {
    code: 'FULL01', mode: 'all', isPublic: false, hostId: 'a',
    phase: 'intermission', players, marketProposals: [],
    marketTimer: null, timer: null, botTimer: null, prepTimer: null,
    auction: null, auctionIndex: 10,
    auctionOrder: Array.from({ length: 24 }, (_, n) => ({ id: `character-${n}`, name: `Personagem ${n}` })),
    auctionReserve: [], auctionDiscarded: [], log: [], chat: [], result: null
  };

  try {
    game.startNextAuction(room);
    assert.equal(room.phase, 'market', 'o mercado deve abrir sem iniciar outro leilão');
    assert.equal(room.auction, null);
    assert.equal(room.auctionIndex, 10);
    assert.equal(room.auctionOrder.length, 10, 'as opções não apresentadas são removidas da fila');
    assert.ok(room.log.some(message => message.includes('Todos os esquadrões estão completos')));
    assert.ok(room.marketEndsAt > Date.now());
  } finally {
    clearTimeout(room.marketTimer);
    clearTimeout(room.timer);
  }
});

test('V15 mantém o sorteio final quando ainda existe equipe incompleta', () => {
  const player = id => ({
    id, name: id, isBot: false, online: true,
    team: Array.from({ length: id === 'a' ? 5 : 4 }, (_, n) => ({ id: `${id}-${n}` })),
    credits: 0, marketReady: false
  });
  const players = new Map([['a', player('a')], ['b', player('b')]]);
  const room = {
    code: 'OPEN01', mode: 'all', isPublic: false, hostId: 'a',
    phase: 'intermission', players, marketProposals: [],
    marketTimer: null, timer: null, botTimer: null, prepTimer: null,
    auction: null, auctionIndex: 2,
    auctionOrder: [{ id: 'next', name: 'Próximo personagem' }],
    auctionReserve: [], auctionDiscarded: [], log: [], chat: [], result: null
  };
  game.startNextAuction(room);
  assert.equal(room.phase, 'auction', 'o leilão deve continuar enquanto faltar vaga');
  assert.equal(room.auction.character.id, 'next');
  clearTimeout(room.timer);
});
