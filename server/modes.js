// Only the server awards milestones and completes a limited run.
export const modes = {
  classic: {name:'Classic', initial:1000, goal:'Six decks, standard payouts and collectible table styles.'},
  practice: {name:'Practice', initial:1000, goal:'Get live tips and explanations with a separate balance.'},
  sprint: {name:'The climb', initial:100, limit:5, goal:'Reach $125 in 5 rounds.'},
  perfect: {name:'Perfect 21', initial:100, limit:6, goal:'Win with 21 in 6 rounds.'},
  treble: {name:'Three wins', initial:75, limit:5, goal:'Win 3 hands in 5 rounds.'}
};

export function challenge(g) {
  const spec=modes[g.mode];
  if(!spec?.limit)return null;
  const won=g.mode==='sprint'?g.cash>=125:
    g.mode==='perfect'?g.history.some(round=>round.results.some(h=>h.total===21&&h.profit>0)):
    g.stats.won>=3;
  const done=g.phase==='settled'&&(won||g.stats.rounds>=spec.limit||g.cash<5);
  return {done,won:done&&won,completed:g.completed||0,remaining:spec.limit-g.stats.rounds};
}

export function progress(g) {
  if(g.club)return g.club;
  // Older tables contain lifetime hands/wins and up to 60 rounds of details.
  return {
    hands:g.stats.won+g.stats.lost+g.stats.pushed, wins:g.stats.won,
    naturals:g.history.filter(r=>r.results[0].label==='Blackjack').length,
    sweeps:g.history.filter(r=>r.results.length===2&&r.results.every(h=>h.profit>0)).length
  };
}
export function credit(g,results) {
  const tally=g.club=progress(g);
  tally.hands+=results.length;
  tally.wins+=results.filter(r=>r.profit>0).length;
  if(results[0].label==='Blackjack')tally.naturals++;
  if(results.length===2&&results.every(r=>r.profit>0))tally.sweeps++;
}
