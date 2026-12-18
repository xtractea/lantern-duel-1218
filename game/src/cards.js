// cards.js — the Lantern Tide card pool: four elements, their counter cycle,
// and every creature and spell either duelist can draw. Pure data, no state.

// Element cycle: each element strikes the next for +2 attack.
// Ember melts Gale, Gale erodes Stone, Stone dams Tide, Tide douses Ember.
export const ELEMENTS = {
  ember: { name: 'Ember', glyph: '▲', hue: '#ff6b4a', deep: '#7a1f12', beats: 'gale' },
  gale:  { name: 'Gale',  glyph: '◆', hue: '#4ade80', deep: '#14532d', beats: 'stone' },
  stone: { name: 'Stone', glyph: '■', hue: '#fbbf24', deep: '#713f12', beats: 'tide' },
  tide:  { name: 'Tide',  glyph: '●', hue: '#38bdf8', deep: '#0c3a5c', beats: 'ember' },
};

export function counterBonus(attackerElement, defenderElement) {
  return ELEMENTS[attackerElement]?.beats === defenderElement ? 2 : 0;
}

// Resonance: a creature strikes for +1 while another friendly lantern of the
// same element burns beside it. Pairing elements is the deck-building puzzle:
// mono-element lanes hit harder, rainbow lanes always have a counter ready.
export function resonanceBonus(lanes, lane) {
  const unit = lanes[lane];
  if (!unit) return 0;
  const element = cardById(unit.cardId).element;
  const ally = lanes.some((u, i) => i !== lane && u && cardById(u.cardId).element === element);
  return ally ? 1 : 0;
}

// kind: 'creature' (atk/hp, sits in a lane) or 'spell' (resolves at once).
// ability: swift = may attack the turn it is lit; guard = enemies must strike
// it first; spark = 1 damage to the rival keeper when played; mend = heal your
// keeper 3; draw = draw a card; surge = +2 oil this turn.
export const CARD_POOL = [
  { id: 'cinder-moth',   name: 'Cinder Moth',   element: 'ember', kind: 'creature', cost: 1, atk: 2, hp: 1, art: '🦋', ability: 'swift', text: 'Swift. A spark with wings.' },
  { id: 'ember-imp',     name: 'Ember Imp',     element: 'ember', kind: 'creature', cost: 2, atk: 3, hp: 2, art: '👺', ability: 'spark', text: 'On play: singe rival keeper for 1.' },
  { id: 'lantern-fox',   name: 'Lantern Fox',   element: 'ember', kind: 'creature', cost: 3, atk: 4, hp: 3, art: '🦊', ability: null,    text: 'It carries its own light home.' },
  { id: 'pyre-tortoise', name: 'Pyre Tortoise', element: 'ember', kind: 'creature', cost: 4, atk: 3, hp: 6, art: '🐢', ability: 'guard', text: 'Guard. Slow fire, long memory.' },
  { id: 'flare-drake',   name: 'Flare Drake',   element: 'ember', kind: 'creature', cost: 6, atk: 7, hp: 6, art: '🐲', ability: 'spark', text: 'On play: singe rival keeper for 1.' },

  { id: 'foam-sprite',   name: 'Foam Sprite',   element: 'tide', kind: 'creature', cost: 1, atk: 1, hp: 2, art: '🫧', ability: 'draw',  text: 'On play: draw a card.' },
  { id: 'tide-heron',    name: 'Tide Heron',    element: 'tide', kind: 'creature', cost: 2, atk: 2, hp: 3, art: '🦩', ability: null,    text: 'Patient as the turning water.' },
  { id: 'reef-golem',    name: 'Reef Golem',    element: 'tide', kind: 'creature', cost: 3, atk: 2, hp: 5, art: '🪸', ability: 'guard', text: 'Guard. The harbour wall that walks.' },
  { id: 'moon-jelly',    name: 'Moon Jelly',    element: 'tide', kind: 'creature', cost: 4, atk: 4, hp: 5, art: '🪼', ability: 'mend',  text: 'On play: heal your keeper 3.' },
  { id: 'harbour-levi',  name: 'Harbour Leviathan', element: 'tide', kind: 'creature', cost: 6, atk: 6, hp: 8, art: '🐋', ability: 'guard', text: 'Guard. The tide itself, arriving.' },

  { id: 'gust-finches',  name: 'Gust Finches',  element: 'gale', kind: 'creature', cost: 1, atk: 2, hp: 1, art: '🐦', ability: 'swift', text: 'Swift. Three tempers, one gust.' },
  { id: 'kite-runner',   name: 'Kite Runner',   element: 'gale', kind: 'creature', cost: 2, atk: 3, hp: 2, art: '🪁', ability: null,    text: 'Never lands where you aim.' },
  { id: 'storm-owl',     name: 'Storm Owl',     element: 'gale', kind: 'creature', cost: 3, atk: 3, hp: 4, art: '🦉', ability: 'draw',  text: 'On play: draw a card.' },
  { id: 'cyclone-mare',  name: 'Cyclone Mare',  element: 'gale', kind: 'creature', cost: 5, atk: 6, hp: 4, art: '🐎', ability: 'swift', text: 'Swift. Hooves first, thunder after.' },

  { id: 'pebble-pup',    name: 'Pebble Pup',    element: 'stone', kind: 'creature', cost: 1, atk: 1, hp: 3, art: '🐶', ability: null,    text: 'Loyal. Mostly gravel.' },
  { id: 'quay-badger',   name: 'Quay Badger',   element: 'stone', kind: 'creature', cost: 2, atk: 2, hp: 4, art: '🦡', ability: 'guard', text: 'Guard. This pier is taken.' },
  { id: 'granite-ram',   name: 'Granite Ram',   element: 'stone', kind: 'creature', cost: 4, atk: 5, hp: 5, art: '🐏', ability: null,    text: 'It headbutts the lighthouse. Weekly.' },
  { id: 'obsidian-bear', name: 'Obsidian Bear', element: 'stone', kind: 'creature', cost: 5, atk: 5, hp: 7, art: '🐻', ability: 'guard', text: 'Guard. A cliff that growls.' },

  { id: 'lantern-flare', name: 'Lantern Flare', element: 'ember', kind: 'spell', cost: 2, art: '🏮', ability: 'flare', text: 'Deal 3 damage to the rival keeper.' },
  { id: 'tide-mend',     name: 'Tide Mend',     element: 'tide',  kind: 'spell', cost: 2, art: '🌊', ability: 'mend',  text: 'Heal your keeper 5 and draw a card.' },
  { id: 'oil-surge',     name: 'Oil Surge',     element: 'stone', kind: 'spell', cost: 0, art: '🛢️', ability: 'surge', text: 'Gain 2 oil this turn.' },
  { id: 'festival-dawn', name: 'Festival Dawn', element: 'gale',  kind: 'spell', cost: 3, art: '🎆', ability: 'dawn',  text: 'Draw 2 cards. Every lantern wakes.' },
];

const BY_ID = new Map(CARD_POOL.map((c) => [c.id, c]));
export function cardById(id) { return BY_ID.get(id); }

// A 26-card deck: two copies of the cheap and mid cards, one of each finisher.
export function buildDeck() {
  const deck = [];
  for (const card of CARD_POOL) {
    deck.push(card.id);
    if (card.cost <= 4) deck.push(card.id);
  }
  return deck;
}
