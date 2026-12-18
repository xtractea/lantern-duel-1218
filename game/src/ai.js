// ai.js — Keeper Nyx, the rival. Her plan is readable on purpose: she lights
// the biggest lantern she can afford, trades into guards and counter-element
// targets, and races your keeper when she is ahead. Counter her element and
// she has to pay full price for every trade.

import { cardById, counterBonus, resonanceBonus } from './cards.js';
import { legalTargets, sideOf } from './engine.js';

// Score one possible attack from Nyx's seat; higher is better for her.
function scoreAttack(state, lane, target) {
  const unit = state.rival.lanes[lane];
  const card = cardById(unit.cardId);
  const strike = unit.atk + resonanceBonus(state.rival.lanes, lane);
  if (target === 'keeper') {
    // Lethal is everything; otherwise face damage, more when you are low.
    if (strike >= state.player.hp) return 1000;
    // Nyx races when she is ahead on board or you are low: sitting back and
    // trading forever loses to a keeper who simply goes face.
    const ahead = state.rival.hp >= state.player.hp;
    return 42 + strike * 5 + (state.player.hp <= 12 ? 30 : 0) + (ahead ? 14 : 0);
  }
  const defender = state.player.lanes[target];
  const defCard = cardById(defender.cardId);
  const dealt = strike + counterBonus(card.element, defCard.element);
  const taken = defender.atk + counterBonus(defCard.element, card.element);
  let score = 10 + dealt * 3;
  if (dealt >= defender.hp) score += 40 + defender.atk * 6;      // clean snuff
  if (taken >= unit.hp) score -= 25 + unit.atk * 4;              // losing her unit
  if (defCard.ability === 'guard') score += 12;                   // open the road
  if (counterBonus(card.element, defCard.element)) score += 10;  // element edge
  return score;
}

// The ordered list of moves Nyx will make this turn. render.js plays them
// back one at a time so the player can watch and learn her habits.
export function planRivalTurn(state) {
  const moves = [];
  const sim = structuredClone({ ...state, rng: undefined });
  const rival = sim.rival;

  // 1) Spells and creatures: spend oil on the most valuable plays first.
  let guard = 0;
  while (guard++ < 8) {
    const options = rival.hand
      .map((id, index) => ({ card: cardById(id), index }))
      .filter(({ card }) => card.cost <= rival.oil)
      .filter(({ card }) => card.kind === 'spell' || rival.lanes.some((u) => !u))
      .sort((a, b) => valueOf(b.card, sim) - valueOf(a.card, sim));
    if (!options.length) break;
    const pick = options[0];
    if (pick.card.kind === 'spell' && pick.card.ability === 'flare' && sim.player.hp > 3 && rival.hand.length > 2 && sim.round < 4) break;
    const lane = pick.card.kind === 'creature' ? rival.lanes.findIndex((u) => !u) : -1;
    moves.push({ type: 'play', index: pick.index, lane });
    // Mirror the play in the simulation so later choices see the new board.
    rival.oil -= pick.card.cost;
    rival.hand.splice(pick.index, 1);
    if (pick.card.kind === 'creature') {
      rival.lanes[lane] = {
        uid: -moves.length, cardId: pick.card.id, owner: 'rival',
        atk: pick.card.atk, hp: pick.card.hp, maxHp: pick.card.hp,
        ready: pick.card.ability === 'swift', justPlayed: true,
      };
    } else if (pick.card.ability === 'surge') rival.oil += 2;
    else if (pick.card.ability === 'flare') sim.player.hp -= 3;
    else if (pick.card.ability === 'mend') rival.hp = Math.min(rival.maxHp, rival.hp + 5);
  }

  // 2) Attacks: best-scoring strike first, re-scored after each trade.
  guard = 0;
  while (guard++ < 6) {
    let best = null;
    rival.lanes.forEach((unit, lane) => {
      if (!unit || !unit.ready) return;
      for (const target of legalTargets(sim, 'rival')) {
        const score = scoreAttack(sim, lane, target);
        if (!best || score > best.score) best = { lane, target, score };
      }
    });
    if (!best || best.score < 8) break;
    moves.push({ type: 'attack', lane: best.lane, target: best.target });
    applySimAttack(sim, best.lane, best.target);
    if (sim.player.hp <= 0) break;
  }
  return moves;
}

function valueOf(card, sim) {
  if (card.kind === 'creature') return card.atk * 2 + card.hp + (card.ability === 'guard' ? 3 : 0) + (card.ability === 'swift' ? 2 : 0);
  if (card.ability === 'flare') return sim.player.hp <= 3 ? 99 : 7;
  if (card.ability === 'mend') return sim.rival.hp <= 12 ? 9 : 3;
  if (card.ability === 'dawn') return 6;
  return 5; // oil surge
}

function applySimAttack(sim, lane, target) {
  const unit = sim.rival.lanes[lane];
  unit.ready = false;
  const strike = unit.atk + resonanceBonus(sim.rival.lanes, lane);
  if (target === 'keeper') { sim.player.hp -= strike; return; }
  const defender = sim.player.lanes[target];
  const dealt = strike + counterBonus(cardById(unit.cardId).element, cardById(defender.cardId).element);
  const taken = defender.atk + counterBonus(cardById(defender.cardId).element, cardById(unit.cardId).element);
  defender.hp -= dealt;
  unit.hp -= taken;
  if (defender.hp <= 0) sim.player.lanes[target] = null;
  if (unit.hp <= 0) sim.rival.lanes[lane] = null;
}

// A one-line read of Nyx's intent, shown on the table so her next turn is
// something you can plan around rather than a surprise.
export function rivalIntent(state) {
  const ready = state.rival.lanes.filter((u) => u && u.ready).length;
  const power = state.rival.lanes.reduce((s, u) => s + (u ? u.atk : 0), 0);
  if (power >= state.player.hp && ready) return 'Nyx smells a finish — guard up!';
  if (state.rival.hp <= 8) return 'Nyx is guttering. Press the attack.';
  if (ready >= 2) return `Nyx will strike with ${ready} lanterns next turn.`;
  if (state.rival.hand.length >= 5) return 'Nyx is hoarding cards for a big lighting.';
  return 'Nyx watches the tide, patient as ever.';
}
