// render.js — everything the player sees and touches: the harbour table,
// card and unit rendering, mouse + keyboard input, Nyx's animated turn,
// little WebAudio chimes, and the ?shot= poses used for screenshots.

import { ELEMENTS, cardById, resonanceBonus } from './cards.js';
import { attack, drawCard, legalTargets, newGame, playCard, startTurn } from './engine.js';
import { planRivalTurn, rivalIntent } from './ai.js';

const $ = (id) => document.getElementById(id);
const LANE_NAMES = ['WEST PIER', 'THE CHANNEL', 'EAST PIER'];
let state = null;
let selectedCard = -1;   // hand index waiting for a lane
let selectedUnit = -1;   // player lane waiting for a target
let busy = false;        // true while Nyx is acting
let difficulty = 'storm';
let audioCtx = null;

function chime(freq, dur = 0.16, type = 'sine', gain = 0.08) {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, audioCtx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch { /* silence is fine */ }
}
const sfx = {
  play: () => { chime(660); setTimeout(() => chime(880), 70); },
  hit: () => chime(160, 0.2, 'square', 0.06),
  hurt: () => chime(220, 0.25, 'sawtooth', 0.05),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => chime(f, 0.3), i * 140)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => chime(f, 0.35), i * 170)),
};

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function floater(anchor, text, color) {
  const r = anchor.getBoundingClientRect();
  const f = el('div', 'floater', text);
  f.style.left = `${r.left + r.width / 2 - 20}px`;
  f.style.top = `${r.top - 6}px`;
  f.style.color = color;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1150);
}

function keeperHtml(side, who) {
  const oil = '🛢️'.repeat(Math.min(side.oil, 9)) || '—';
  // Nyx's hand is face-down on the table: you can count her options, not read them.
  const backs = who === 'rival'
    ? `<div style="font-size:30px;letter-spacing:-9px" title="Nyx's hand">${'🂠'.repeat(side.hand.length)}</div>`
    : '';
  return `<div class="portrait">${who === 'player' ? '🧑‍✈️' : '🧙‍♀️'}</div>
    <div><div class="who">${who === 'player' ? 'YOU · Keeper of the West Light' : 'KEEPER NYX · of the East Light'}</div>
    <div class="hpbar"><div class="hpfill" style="width:${Math.max(0, side.hp / side.maxHp * 100)}%"></div></div></div>
    <div class="hpnum">💛 ${Math.max(0, side.hp)} / ${side.maxHp}</div>
    <div><div class="oil" title="Oil">${oil} ${side.oil}</div>
    <div class="deckcount">🂠 deck ${side.deck.length} · hand ${side.hand.length}</div></div>
    ${backs}
    ${who === 'rival' ? `<div id="intent"></div>` : ''}`;
}

function unitNode(unit, who, lane) {
  const card = cardById(unit.cardId);
  const elem = ELEMENTS[card.element];
  const node = el('div', 'unit');
  node.style.setProperty('--hue', elem.hue);
  node.style.setProperty('--deep', elem.deep);
  if (who === 'player' && unit.ready && !busy && state.turn === 'player') node.classList.add('ready');
  if (who === 'player' && !unit.ready) node.classList.add('spent');
  if (who === 'player' && selectedUnit === lane) node.classList.add('selected');
  if (who === 'rival' && selectedUnit >= 0 && legalTargets(state, 'player').includes(lane)) node.classList.add('targetable');
  const resonating = resonanceBonus(state[who].lanes, lane) > 0;
  const kw = card.ability === 'guard' ? '🛡️ GUARD' : card.ability === 'swift' ? '💨 SWIFT' : resonating ? '✨ +1 RESONANCE' : '';
  node.innerHTML = `<span class="elem">${elem.glyph}</span>${kw ? `<span class="kw">${kw}</span>` : ''}
    <div class="art">${card.art}</div><div class="uname">${card.name}</div>
    <div class="stats"><span class="badge atk" title="Attack">⚔${unit.atk}</span>
    <span class="badge hp ${unit.hp < unit.maxHp ? 'hurt' : ''}" title="Health">💛${unit.hp}</span></div>`;
  node.title = `${card.name} — ${elem.name} ${elem.glyph} · ${card.text}`;
  node.addEventListener('click', () => onUnitClick(who, lane, node));
  return node;
}

function laneRow(who) {
  const row = $(who === 'player' ? 'playerLanes' : 'rivalLanes');
  row.innerHTML = '';
  state[who].lanes.forEach((unit, lane) => {
    const slot = el('div', 'slot', `<span class="lane-name">${LANE_NAMES[lane]}</span>`);
    if (who === 'player' && selectedCard >= 0 && !unit) {
      slot.classList.add('drop-ok');
      slot.addEventListener('click', () => playSelected(lane));
    }
    if (unit) slot.appendChild(unitNode(unit, who, lane));
    row.appendChild(slot);
  });
}

function handRow() {
  const hand = $('hand');
  hand.innerHTML = '';
  state.player.hand.forEach((cardId, index) => {
    const card = cardById(cardId);
    const elem = ELEMENTS[card.element];
    const node = el('div', 'card');
    node.style.setProperty('--hue', elem.hue);
    node.style.setProperty('--deep', elem.deep);
    node.style.animationDelay = `${index * 60}ms`;
    if (index === selectedCard) node.classList.add('selected');
    if (card.cost > state.player.oil) node.classList.add('unaffordable');
    const stats = card.kind === 'creature'
      ? `<span class="badge atk">⚔${card.atk}</span><span class="badge hp">💛${card.hp}</span>`
      : `<span style="font-size:15px;color:#ffe2a0">✨ SPELL</span>`;
    node.innerHTML = `<div class="cost">${card.cost}</div>
      <div class="cname">${card.name}</div><div class="art">${card.art}</div>
      <div class="elemline">${elem.glyph} ${elem.name.toUpperCase()}</div>
      <div class="ctext">${card.text}</div>
      <div class="stats">${stats}</div><div class="key">[${index + 1}]</div>`;
    node.addEventListener('click', () => onCardClick(index, node));
    hand.appendChild(node);
  });
}

export function render() {
  $('roundBadge').textContent = `🌙 Round ${Math.max(1, state.round)} · ${state.turn === 'player' ? 'Your turn' : "Nyx's turn"}`;
  $('rivalKeeper').innerHTML = keeperHtml(state.rival, 'rival');
  $('playerKeeper').innerHTML = keeperHtml(state.player, 'player');
  const intent = $('intent');
  if (intent) intent.textContent = `“${rivalIntent(state)}”`;
  const rivalKeeper = $('rivalKeeper');
  const keeperTargetable = selectedUnit >= 0 && legalTargets(state, 'player').includes('keeper');
  rivalKeeper.classList.toggle('targetable', keeperTargetable);
  rivalKeeper.onclick = keeperTargetable ? () => strikeTarget('keeper', rivalKeeper) : null;
  laneRow('rival');
  laneRow('player');
  handRow();
  $('banner').textContent = state.lastEvent ?? 'Light your lanterns. Snuff hers.';
  $('log').innerHTML = state.log.slice(1, 4).map((l) => `· ${l}`).join('<br>');
  $('endTurnBtn').disabled = busy || state.turn !== 'player' || state.phase !== 'play';
}

function refuse(node, reason) {
  $('banner').textContent = `⚠️ ${reason}`;
  if (node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
  chime(140, 0.15, 'square', 0.05);
}

function onCardClick(index, node) {
  if (busy || state.turn !== 'player' || state.phase !== 'play') return;
  const card = cardById(state.player.hand[index]);
  if (card.cost > state.player.oil) return refuse(node, `${card.name} needs ${card.cost} oil — you have ${state.player.oil}.`);
  selectedUnit = -1;
  if (card.kind === 'spell') {
    const before = state.rival.hp;
    playCard(state, 'player', index);
    selectedCard = -1;
    sfx.play();
    render();
    if (state.rival.hp < before) floater($('rivalKeeper'), `-${before - state.rival.hp}`, '#fca5a5');
    checkEnd();
    return;
  }
  selectedCard = selectedCard === index ? -1 : index;
  if (selectedCard >= 0 && !state.player.lanes.some((u) => !u)) {
    selectedCard = -1;
    return refuse(node, 'All three lanes are lit already.');
  }
  chime(520, 0.08);
  render();
}

function playSelected(lane) {
  const result = playCard(state, 'player', selectedCard, lane);
  selectedCard = -1;
  if (!result.ok) return refuse(null, result.reason);
  sfx.play();
  render();
  checkEnd();
}

function onUnitClick(who, lane, node) {
  if (busy || state.turn !== 'player' || state.phase !== 'play') return;
  if (who === 'player') {
    const unit = state.player.lanes[lane];
    if (!unit.ready) return refuse(node, unit.justPlayed ? 'Just lit — it wakes next round (Swift strikes at once).' : 'Already struck this round.');
    selectedCard = -1;
    selectedUnit = selectedUnit === lane ? -1 : lane;
    chime(580, 0.08);
    render();
  } else if (selectedUnit >= 0) {
    strikeTarget(lane, node);
  }
}

function strikeTarget(target, node) {
  const result = attack(state, 'player', selectedUnit, target);
  selectedUnit = -1;
  if (!result.ok) { render(); return refuse(node, result.reason); }
  sfx.hit();
  render();
  floater(node, `-${result.damage}`, '#fca5a5');
  checkEnd();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function endTurn() {
  if (busy || state.turn !== 'player' || state.phase !== 'play') return;
  selectedCard = -1; selectedUnit = -1;
  busy = true;
  startTurn(state, 'rival');
  render();
  await sleep(650);
  // Calm nights: Nyx forgets to attack with one lantern, and never races face
  // unless it finishes you. Storm nights she plays the full plan.
  let moves = planRivalTurn(state);
  if (difficulty === 'calm') {
    let skipped = false;
    moves = moves.filter((m) => {
      if (m.type === 'attack' && m.target === 'keeper' && state.player.hp > 6) return false;
      if (m.type === 'attack' && !skipped) { skipped = true; return false; }
      return true;
    });
  }
  for (const move of moves) {
    if (state.winner) break;
    const hpBefore = state.player.hp;
    if (move.type === 'play') {
      // Hand indices shift as cards leave; re-find a playable copy by cost fit.
      const idx = state.rival.hand.findIndex((id, i) => i >= 0 && cardById(id).cost <= state.rival.oil
        && (cardById(id).kind === 'spell' || state.rival.lanes.some((u) => !u)));
      if (idx >= 0) {
        const card = cardById(state.rival.hand[idx]);
        const lane = card.kind === 'creature' ? state.rival.lanes.findIndex((u) => !u) : -1;
        playCard(state, 'rival', idx, lane);
        sfx.play();
      }
    } else {
      const unit = state.rival.lanes[move.lane];
      if (unit && unit.ready && legalTargets(state, 'rival').includes(move.target)) {
        attack(state, 'rival', move.lane, move.target);
        sfx.hit();
      }
    }
    render();
    if (state.player.hp < hpBefore) { floater($('playerKeeper'), `-${hpBefore - state.player.hp}`, '#fca5a5'); sfx.hurt(); }
    await sleep(720);
  }
  busy = false;
  if (!checkEnd()) {
    startTurn(state, 'player');
    render();
  }
}

function checkEnd() {
  if (!state.winner) return false;
  const won = state.winner === 'player';
  $('endArt').textContent = won ? '🎆🏮🎆' : '🌑🕯️🌑';
  $('endTitle').innerHTML = won ? 'DAWN IS <span class="tide">YOURS</span>' : 'THE LIGHT GOES OUT';
  $('endText').textContent = won
    ? 'Nyx bows across the water. Every lantern in the harbour answers yours.'
    : 'Nyx trims her wick and smiles. The tide will bring another night.';
  $('endStats').textContent = `Rounds ${state.round} · Your light 💛 ${Math.max(0, state.player.hp)} · Nyx 💛 ${Math.max(0, state.rival.hp)} · ${difficulty === 'storm' ? '⛈️ Storm Night' : '🌙 Calm Night'}`;
  $('endScreen').classList.remove('hidden');
  (won ? sfx.win : sfx.lose)();
  render();
  return true;
}

function startGame(seed) {
  state = newGame(seed ?? (Date.now() % 2147483647), difficulty);
  state.phase = 'play';
  // Nyx moves second, so the storm lends her a deeper heart and a head start
  // of oil; on a calm night she plays the plain 24 like you.
  if (difficulty === 'storm') { state.rival.hp = 28; state.rival.maxHp = 28; state.rival.maxOil = 1; }
  selectedCard = -1; selectedUnit = -1; busy = false;
  $('titleScreen').classList.add('hidden');
  $('endScreen').classList.add('hidden');
  startTurn(state, 'player');
  state.lastEvent = 'Your move, Keeper. Spend your oil, light a lane.';
  render();
}

// Screenshot poses (?shot=battle|title|win|loss&seed=7): real game states,
// arranged through the same engine calls a player would make.
function poseBattle(seed) {
  startGame(seed);
  state.round = 5;
  state.player.hp = 17; state.rival.hp = 14;
  state.player.maxOil = 5; state.player.oil = 3;
  state.rival.maxOil = 5; state.rival.oil = 1;
  const put = (who, lane, id, hp, ready) => {
    const card = cardById(id);
    state[who].lanes[lane] = { uid: 900 + lane, cardId: id, owner: who, atk: card.atk, hp: hp ?? card.hp, maxHp: card.hp, ready, justPlayed: false };
  };
  put('rival', 0, 'reef-golem', 4, false);
  put('rival', 1, 'storm-owl', 4, true);
  put('rival', 2, 'ember-imp', 2, true);
  put('player', 0, 'lantern-fox', 3, true);
  put('player', 1, 'quay-badger', 3, true);
  state.player.hand = ['flare-drake', 'tide-heron', 'lantern-flare', 'gust-finches', 'oil-surge'];
  state.rival.hand = ['cyclone-mare', 'moon-jelly', 'festival-dawn'];
  selectedUnit = 0; // gold ring + pulsing targets, mid-decision
  state.lastEvent = 'Lantern Fox is ready — the Reef Golem guards Nyx. Counter it or trade?';
  state.log = [state.lastEvent, 'Nyx lights Storm Owl.', 'You light Quay Badger.'];
  render();
}

function poseEnd(seed, won) {
  poseBattle(seed);
  selectedUnit = -1;
  if (won) { state.rival.hp = 0; state.player.hp = 9; state.winner = 'player'; }
  else { state.player.hp = 0; state.rival.hp = 11; state.winner = 'rival'; }
  state.phase = 'over';
  render();
  checkEnd();
}

export function boot() {
  for (let i = 0; i < 22; i++) {
    const dot = el('div', 'lantern-dot');
    const size = 14 + Math.random() * 34;
    dot.style.cssText = `left:${Math.random() * 96}vw;top:${8 + Math.random() * 62}vh;width:${size}px;height:${size}px;animation-delay:${Math.random() * 4}s;opacity:${0.18 + Math.random() * 0.3}`;
    document.body.appendChild(dot);
  }
  // Screenshot poses render still: no half-finished deal or pulse animations.
  if (new URLSearchParams(location.search).has('shot')) document.body.classList.add('still');
  state = newGame(7, difficulty);
  render();

  $('diffCalm').addEventListener('click', () => setDifficulty('calm'));
  $('diffStorm').addEventListener('click', () => setDifficulty('storm'));
  $('startBtn').addEventListener('click', () => startGame());
  $('againBtn').addEventListener('click', () => startGame());
  $('endTurnBtn').addEventListener('click', endTurn);
  document.addEventListener('keydown', (e) => {
    if (e.key >= '1' && e.key <= '7') {
      const i = Number(e.key) - 1;
      if (state.phase === 'play' && state.player.hand[i]) onCardClick(i, $('hand').children[i]);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!$('titleScreen').classList.contains('hidden')) startGame();
      else if (!$('endScreen').classList.contains('hidden')) startGame();
      else endTurn();
    } else if (e.key === 'r' || e.key === 'R') startGame();
    else if (e.key === 'Escape') { selectedCard = -1; selectedUnit = -1; render(); }
  });

  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') ?? 7);
  if (shot === 'battle') poseBattle(seed);
  else if (shot === 'win') poseEnd(seed, true);
  else if (shot === 'loss') poseEnd(seed, false);
  // shot=title (or none): the title screen over a fresh table.
}

function setDifficulty(d) {
  difficulty = d;
  $('diffCalm').setAttribute('aria-pressed', String(d === 'calm'));
  $('diffStorm').setAttribute('aria-pressed', String(d === 'storm'));
  chime(d === 'storm' ? 440 : 660, 0.12);
}
