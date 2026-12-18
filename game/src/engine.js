// engine.js — Lantern Tide Duel rules: state, turns, oil, lanes, combat.
// No DOM here; render.js draws whatever this module decides.

import { buildDeck, cardById, counterBonus, resonanceBonus } from './cards.js';

export const LANES = 3;
export const KEEPER_HP = 24;
export const MAX_OIL = 7;
export const HAND_LIMIT = 7;

// Small deterministic RNG so ?seed= screenshots and tests are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffled(ids, rng) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let uidCounter = 0;
function makeUnit(cardId, owner) {
  const card = cardById(cardId);
  return {
    uid: ++uidCounter, cardId, owner,
    atk: card.atk, hp: card.hp, maxHp: card.hp,
    ready: card.ability === 'swift', // swift creatures may strike at once
    justPlayed: true,
  };
}

function makeSide(name, rng) {
  return {
    name, hp: KEEPER_HP, maxHp: KEEPER_HP,
    deck: shuffled(buildDeck(), rng), hand: [],
    lanes: Array(LANES).fill(null),
    oil: 0, maxOil: 0, fatigue: 0,
  };
}

export function newGame(seed = Date.now() % 2147483647, difficulty = 'storm') {
  const rng = makeRng(seed);
  const state = {
    rng, difficulty, round: 0, turn: 'player', phase: 'title',
    player: makeSide('You', rng), rival: makeSide('Keeper Nyx', rng),
    log: [], winner: null, lastEvent: null,
  };
  for (let i = 0; i < 4; i++) { drawCard(state, 'player'); drawCard(state, 'rival'); }
  return state;
}

export function sideOf(state, who) { return who === 'player' ? state.player : state.rival; }
export function foeOf(who) { return who === 'player' ? 'rival' : 'player'; }

export function drawCard(state, who) {
  const side = sideOf(state, who);
  if (side.deck.length === 0) {
    side.fatigue += 1;
    damageKeeper(state, who, side.fatigue, 'The tide runs dry');
    return null;
  }
  const id = side.deck.pop();
  if (side.hand.length < HAND_LIMIT) side.hand.push(id);
  return id;
}

export function startTurn(state, who) {
  const side = sideOf(state, who);
  state.turn = who;
  if (who === 'player') state.round += 1;
  side.maxOil = Math.min(MAX_OIL, side.maxOil + 1);
  side.oil = side.maxOil;
  for (const unit of side.lanes) if (unit) { unit.ready = true; unit.justPlayed = false; }
  if (state.round > 1 || who === 'rival') drawCard(state, who);
  pushLog(state, `${side.name} — round ${state.round}, ${side.oil} oil.`);
}

export function pushLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 6) state.log.pop();
  state.lastEvent = text;
}

export function damageKeeper(state, who, amount, why = '') {
  const side = sideOf(state, who);
  side.hp -= amount;
  if (why) pushLog(state, `${why}: ${side.name} takes ${amount}.`);
  if (side.hp <= 0 && !state.winner) {
    state.winner = foeOf(who);
    state.phase = 'over';
  }
}

export function healKeeper(state, who, amount) {
  const side = sideOf(state, who);
  side.hp = Math.min(side.maxHp, side.hp + amount);
}

// Play hand[index] for `who`. Creatures need a free lane; spells resolve now.
// Returns {ok} or {ok:false, reason} — the UI shakes the card on a refusal.
export function playCard(state, who, index, lane = -1) {
  const side = sideOf(state, who);
  const cardId = side.hand[index];
  if (!cardId) return { ok: false, reason: 'No such card.' };
  const card = cardById(cardId);
  if (card.cost > side.oil) return { ok: false, reason: `Needs ${card.cost} oil.` };
  if (card.kind === 'creature') {
    if (lane < 0 || lane >= LANES) return { ok: false, reason: 'Pick a lane.' };
    if (side.lanes[lane]) return { ok: false, reason: 'That lane is taken.' };
  }
  side.oil -= card.cost;
  side.hand.splice(index, 1);
  if (card.kind === 'creature') {
    side.lanes[lane] = makeUnit(cardId, who);
    pushLog(state, `${side.name} lights ${card.name}.`);
  } else {
    pushLog(state, `${side.name} casts ${card.name}.`);
    resolveSpell(state, who, card);
  }
  applyOnPlay(state, who, card);
  return { ok: true, card };
}

function resolveSpell(state, who, card) {
  if (card.ability === 'flare') damageKeeper(state, foeOf(who), 3, 'Lantern Flare');
  else if (card.ability === 'mend') { healKeeper(state, who, 5); drawCard(state, who); }
  else if (card.ability === 'surge') sideOf(state, who).oil += 2;
  else if (card.ability === 'dawn') { drawCard(state, who); drawCard(state, who); }
}

function applyOnPlay(state, who, card) {
  if (card.kind !== 'creature') return;
  if (card.ability === 'spark') damageKeeper(state, foeOf(who), 1, `${card.name} sparks`);
  else if (card.ability === 'mend') healKeeper(state, who, 3);
  else if (card.ability === 'draw') drawCard(state, who);
}

// Legal targets for an attacker: guard creatures must be struck first;
// otherwise any enemy creature, or the keeper ('keeper').
export function legalTargets(state, who) {
  const foe = sideOf(state, foeOf(who));
  const guards = foe.lanes.map((u, i) => (u && cardById(u.cardId).ability === 'guard' ? i : -1)).filter((i) => i >= 0);
  if (guards.length) return guards;
  const lanes = foe.lanes.map((u, i) => (u ? i : -1)).filter((i) => i >= 0);
  return [...lanes, 'keeper'];
}

// Attack from `lane` at targetLane (number) or 'keeper'. Element counter
// adds +2; the defender strikes back with its own attack.
export function attack(state, who, lane, target) {
  const side = sideOf(state, who);
  const foe = sideOf(state, foeOf(who));
  const unit = side.lanes[lane];
  if (!unit || !unit.ready) return { ok: false, reason: 'Not ready to strike.' };
  if (!legalTargets(state, who).includes(target)) return { ok: false, reason: 'A guard blocks the way.' };
  unit.ready = false;
  const card = cardById(unit.cardId);
  const resonance = resonanceBonus(side.lanes, lane);
  if (target === 'keeper') {
    const damage = unit.atk + resonance;
    pushLog(state, `${card.name} strikes ${foe.name} for ${damage}${resonance ? ' (resonance +1)' : ''}!`);
    damageKeeper(state, foeOf(who), damage);
    return { ok: true, damage };
  }
  const defender = foe.lanes[target];
  const defCard = cardById(defender.cardId);
  const dealt = unit.atk + resonance + counterBonus(card.element, defCard.element);
  const taken = defender.atk + counterBonus(defCard.element, card.element);
  defender.hp -= dealt;
  unit.hp -= taken;
  pushLog(state, `${card.name} hits ${defCard.name} for ${dealt}, takes ${taken} back.`);
  if (defender.hp <= 0) { foe.lanes[target] = null; pushLog(state, `${defCard.name} is snuffed out.`); }
  if (unit.hp <= 0) { side.lanes[lane] = null; pushLog(state, `${card.name} is snuffed out.`); }
  return { ok: true, damage: dealt, taken };
}

export function boardPower(side) {
  return side.lanes.reduce((sum, u) => sum + (u ? u.atk + u.hp : 0), 0);
}
