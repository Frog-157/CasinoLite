import { modes, challenge, progress, credit } from './modes.js';
// Amounts are in whole dollars or exact half-dollars. A six-deck shoe is
// shuffled at the cut card, never during a hand.
export const START = 1000, MIN = 5, MAX = 500;
export const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
export const SUITS = ['S','H','C','D'];
export function value(card) {
  return card.rank === 'A' ? 11 : Number(card.rank) || 10;
}
export function count(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    total += value(c);
    if (c.rank === 'A') aces++;
  }
  while (aces && total > 21) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}

// Fisher-Yates with rejection sampling. A card is removed from the shoe
// exactly once. The deck copy number never goes into a client response.
export function shuffle() {
  const cards = [];
  for (let copy = 0; copy < 6; copy++)
    for (const suit of SUITS)
      for (const rank of RANKS)
        cards.push({ rank, suit, copy });
  const entropy = new Uint32Array(cards.length);
  let offset = entropy.length;
  for (let i = cards.length - 1; i > 0; i--) {
    const range = i + 1;
    const bound = Math.floor(2 ** 32 / range) * range;
    let n;
    do {
      if (offset === entropy.length) {
        crypto.getRandomValues(entropy);
        offset = 0;
      }
      n = entropy[offset++];
    } while (n >= bound);
    const j = n % range;
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function dealToPlayer(g, hand) {
  // Public animation IDs count visible player cards in this round only.
  const id = 'p' + g.hands.reduce((n, h) => n + h.cards.length, 0);
  hand.cards.push({ ...g.shoe.pop(), id });
}

export function createGame(mode="classic") {
  if(!Object.hasOwn(modes,mode))throw new RangeError("Unknown table");
  return {
    mode, shoe: [], cash: modes[mode].initial, phase: 'ready', dealer: [], hands: [],
    active: 0, hidden: true, bet: 25, last: 25, history: [],
    stats: { rounds: 0, won: 0, lost: 0, pushed: 0, net: 0 }
  };
}
export function limit(g) {
  return Math.min(MAX, Math.floor(g.cash / MIN) * MIN);
}
export function can(g, action) {
  if (action === 'deal') return !challenge(g)?.done && g.phase !== 'turn' && g.bet >= MIN && g.bet % MIN === 0 && g.bet <= limit(g);
  if (g.phase !== 'turn') return false;
  const h = g.hands[g.active];
  if (!h || h.closed) return false;
  if (action === 'hit' || action === 'stand') return true;
  if (h.cards.length !== 2 || g.cash < h.stake) return false;
  if (action === 'double') return true;
  return action === 'split' && g.hands.length === 1 && value(h.cards[0]) === value(h.cards[1]);
}
// Use the same allowlist for every animation frame and resume. In particular,
// a hidden card has neither a face, a physical ID nor a contribution to a score.
const face = (card, id) => ({ id, rank:card.rank, suit:card.suit });
const visibleCards = list => list?.map(({rank,suit})=>({rank,suit}));
function publicResult(r) {
  const {dealer, dealerBJ, net, stake, round} = r;
  return {dealer, dealerBJ, net, stake, round,
    dealerCards:visibleCards(r.dealerCards),
    results: r.results.map(({total,profit,label,stake,cards,moves}) => ({
      total,profit,label,stake,cards:visibleCards(cards),moves:moves?.filter(m=>['hit','stand','split','double'].includes(m))
    }))};
}

export function view(g) {
  const dealer = g.dealer.map((card,i) => g.hidden && i > 0 ? {id:'d1'} : face(card,'d'+i));
  const hands = g.hands.map(h => ({
    cards:h.cards.map(c => face(c,c.id)), score:count(h.cards),
    stake:h.stake, closed:h.closed, profit:h.profit
  }));
  return {
    dealer, dealerScore:count(g.hidden ? dealer.slice(0,1) : dealer), hands,
    hidden:g.hidden, active:g.active, cash:g.cash, phase:g.phase,
    bet:g.bet, result:g.phase === 'settled' ? publicResult(g.history[0]) : null
  };
}

export function publicGame(g) {
  const {rounds,won,lost,pushed,net}=g.stats;
  return {
    ...view(g), mode:g.mode||'classic', tables:modes, challenge:challenge(g), club:progress(g),
    stats:{rounds,won,lost,pushed,net}, history:g.history.map(publicResult),
    moves:['hit','stand','split','double'].filter(move=>can(g,move)),
    maxBet:limit(g), minBet:MIN
  };
}

function settle(g, emit) {
  g.hidden = false;
  emit('flip');
  const natural = g.hands.length === 1 && g.hands[0].cards.length === 2 && count(g.hands[0].cards).total === 21;
  if (!natural && g.hands.some(h => count(h.cards).total <= 21)) {
    while (count(g.dealer).total < 17) {
      g.dealer.push(g.shoe.pop());
      emit('dealer');
    }
  }
  const d = count(g.dealer).total;
  const dealerBJ = d === 21 && g.dealer.length === 2;
  g.club=progress(g);
  const results = g.hands.map(h => {
    const total = count(h.cards).total;
    const factor = total > 21 ? -1 :
      dealerBJ ? (natural ? 0 : -1) :
      natural ? 1.5 : d > 21 || total > d ? 1 : total === d ? 0 : -1;
    const profit = factor * h.stake;
    const label = total > 21 ? 'Bust' : factor === 1.5 ? 'Blackjack' :
      factor === 1 ? 'Win' : factor === 0 ? 'Push' : 'Loss';
    g.cash += h.stake + profit;
    g.stats[factor > 0 ? 'won' : factor < 0 ? 'lost' : 'pushed']++;
    h.closed = true;
    h.profit = profit;
    return { total, profit, label, stake:h.stake, cards:visibleCards(h.cards), moves:h.moves||[] };
  });
  const net = results.reduce((sum, r) => sum + r.profit, 0);
  const stake = results.reduce((sum, r) => sum + r.stake, 0);
  credit(g,results);
  g.stats.rounds++;
  g.stats.net += net;
  g.history.unshift({dealer:d, dealerCards:visibleCards(g.dealer), dealerBJ, results, net, stake, round:g.stats.rounds});
  g.history.length = Math.min(g.history.length, 60);
  g.phase = 'settled';
  if(challenge(g)?.won)g.completed=(g.completed||0)+1;
  g.bet = Math.min(g.last, limit(g));
  emit('result');
}

function advance(g, emit) {
  while (g.active < g.hands.length) {
    const hand = g.hands[g.active];
    if (!hand.closed && count(hand.cards).total < 21) {
      emit('turn');
      return;
    }
    hand.closed = true;
    if (g.active === g.hands.length - 1) break;
    g.active++;
  }
  settle(g,emit);
}

// Produce independent snapshots so animation and save timing never alter a result.
export function play(g, action) {
  const events = [];
  if (!can(g,action)) return events;
  const emit = kind => events.push({ kind, state:view(g) });
  if (action === 'deal') {
    if (g.shoe.length < 60) g.shoe = shuffle();
    g.cash -= g.bet;
    g.last = g.bet;
    g.active = 0;
    g.dealer = [];
    g.hidden = true;
    g.phase = 'turn';
    g.hands = [{ stake:g.bet, cards:[], closed:false }];
    emit('clear');
    for (let i = 0; i < 2; i++) {
      dealToPlayer(g, g.hands[0]); emit('deal');
      g.dealer.push(g.shoe.pop()); emit('deal');
    }
    if (count(g.dealer).total === 21) settle(g,emit);
    else advance(g,emit);
  } else {
    const hand = g.hands[g.active];
    (hand.moves??=[]).push(action);
    if (action === 'split') {
      g.cash -= hand.stake;
      g.hands.push({ stake:hand.stake, cards:[hand.cards.pop()], moves:['split'], closed:false });
      emit('separate');
      for (const h of g.hands) {
        dealToPlayer(g, h);
        if (h.cards[0].rank === 'A') h.closed = true;
        emit('deal');
      }
    } else if (action === 'stand') {
      hand.closed = true;
    } else {
      if (action === 'double') {
        g.cash -= hand.stake;
        hand.stake *= 2;
        hand.closed = true;
      }
      dealToPlayer(g, hand); emit('hit');
    }
    advance(g,emit);
  }
  return events;
}
