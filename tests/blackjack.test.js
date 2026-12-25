import test from 'node:test';
import assert from 'node:assert/strict';
import { count,createGame,play,shuffle,can,limit,RANKS,SUITS,START,MIN,MAX } from '../server/blackjack.js';

const cards = (...ranks)=>ranks.map((rank,id)=>({rank:String(rank),suit:SUITS[id%4],id}));
function deal(...ranks) {
  const g=createGame();
  g.shoe=cards(...ranks,...Array(64).fill(10)).reverse();
  play(g,'deal');
  return g;
}
test('multiple aces can become hard without going bust',()=>{
  assert.deepEqual(count(cards('A','A',5)),{total:17,soft:true});
  assert.deepEqual(count(cards('A','A','A','K',8)),{total:21,soft:false});
  assert.equal(count(cards('Q','K','J')).total,30);
});
test('each shuffle contains six copies of every face and 312 distinct cards',()=>{
  const all=shuffle();
  assert.equal(all.length,312);
  assert.equal(new Set(all.map(c=>c.copy+c.rank+c.suit)).size,312);
  for(const rank of RANKS)for(const suit of SUITS)
    assert.equal(all.filter(c=>c.rank===rank&&c.suit===suit).length,6);
});
test('even the first hand uses the actual top four cards, without a scripted opener',()=>{
  const g=createGame();
  g.shoe=cards(5,2,5,7,...Array(64).fill(10)).reverse();
  const e=play(g,'deal');
  assert.equal(e.at(-1).state.hidden,true);assert.equal(g.cash,975);
  assert.deepEqual(g.hands[0].cards.map(c=>c.rank),['5','5']);
  assert.deepEqual(g.dealer.map(c=>c.rank),['2','7']);
  assert.equal(e.filter(e=>e.kind==='deal')[0].state.hands[0].cards.length,1);
});
test('opening blackjack pays 3 to 2 with half-dollar precision',()=>{
  const g=deal('A',7,10,4);
  assert.equal(g.cash,1037.5);assert.equal(g.dealer.length,2);
  assert.equal(g.history[0].results[0].label,'Blackjack');
});
test('dealer natural beats ordinary hands and pushes another natural',()=>{
  assert.equal(deal('K','A',10,'J').cash,975);
  assert.equal(deal('K','A','A','J').cash,1000);
});
test('soft 17 stands, soft 16 hits, and a tied hand pushes',()=>{
  const g=deal(10,'A',7,6,5);
  play(g,'stand'); assert.equal(g.cash,1000);assert.equal(g.dealer.length,2);
  const g2=deal(10,'A',7,5,'A');
  play(g2,'stand');assert.equal(g2.cash,1000);assert.equal(g2.dealer.length,3);
});
test('busting ends the hand immediately, without unnecessary dealer draws',()=>{
  const g=deal(10,6,6,8,'Q',10);play(g,'hit');
  assert.equal(g.cash,975);assert.equal(g.phase,'settled');assert.equal(g.dealer.length,2);
  assert.equal(g.hidden,false);assert.equal(g.history[0].results[0].label,'Bust');
});
test('a hit for 21 is an even-money win, not a natural',()=>{
  const g=deal(10,10,6,9,5);play(g,'hit');
  assert.equal(g.cash,1025);assert.equal(g.stats.won,1);
});
test('a double draws one card, pays both stakes, and keeps the original next bet',()=>{
  const g=deal(5,9,6,10,10);play(g,'double');
  assert.equal(g.hands[0].cards.length,3);assert.equal(g.cash,1050);
  assert.equal(g.bet,25);assert.equal(g.history[0].stake,50);
  assert.equal(play(g,'stand').length,0);
});
test('insufficient funds prevent both extra stakes and illegal deals',()=>{
  const g=deal(8,6,8,9);g.cash=20;
  assert.ok(!can(g,'double')&&!can(g,'split')&&!can(g,'deal'));
  assert.equal(play(g,'split').length,0);
  const q=createGame();
  for (const bet of [0,1,6,MAX+MIN]){q.bet=bet;assert.equal(can(q,'deal'),false);}
  q.cash=2.5;q.bet=5;assert.equal(limit(q),0);assert.equal(can(q,'deal'),false);
});
test('one split, independently double, stand and settle, respecting the active hand',()=>{
  const g=deal(8,10,8,8,3,9,10);
  play(g,'split');assert.equal(g.cash,950);assert.equal(g.active,0);
  assert.equal(can(g,'split'),false);play(g,'double');
  assert.equal(g.active,1);assert.equal(g.phase,'turn');assert.equal(g.cash,925);
  play(g,'stand');
  assert.equal(g.cash,1025);assert.deepEqual(g.history[0].results.map(r=>r.profit),[50,-25]);
  assert.equal(g.stats.won,1);assert.equal(g.stats.lost,1);
});
test('split aces stop after one card each, and either 21 pays even money',()=>{
  const g=deal('A',10,'A',9,'K','Q');play(g,'split');
  assert.equal(g.cash,1050);assert.equal(g.phase,'settled');
  assert.equal(g.hands.every(h=>h.cards.length===2),true);
});
test('a split 21 automatically passes control to the second hand',()=>{
  const g=deal('K',9,'Q',9,'A',7);play(g,'split');
  assert.equal(g.active,1);play(g,'stand');assert.equal(g.cash,1000);
});
test('double and split are unavailable after hitting or standing',()=>{
  const g=deal(3,6,3,9,2);play(g,'hit');assert.ok(!can(g,'double')&&!can(g,'split'));play(g,'stand');
  assert.ok(!can(g,'hit')&&!can(g,'stand'));
});
test('5,000 rounds stay solvent, score consistently, and preserve chip accounting through reloads',()=>{
  let g=createGame(),refills=0;
  for(let i=0;i<5000;i++) {
    if(g.cash<MIN){g.cash+=START;refills++;}
    g.bet=Math.min(limit(g),MIN*(1+i%19));
    const before=g.cash;
    play(g,'deal');
    let steps=0;
    while(g.phase==='turn'){
      assert.ok(g.cash>=0);assert.ok(++steps<48);
      if(i%13===0)g=JSON.parse(JSON.stringify(g));
      const current=g.hands[g.active],total=count(current.cards).total;
      assert.ok(total<21);
      const decision=can(g,'split')?'split':can(g,'double')&&i%4===0?'double':total<17?'hit':'stand';
      play(g,decision);
    }
    assert.equal(g.phase,'settled');assert.equal(g.stats.rounds,i+1);
    assert.equal(g.history[0].net,g.cash-before);
    assert.equal(g.cash,START*(1+refills)+g.stats.net);
    assert.equal(g.hidden,false);assert.ok(g.cash>=0);assert.ok(g.history.length<=60);
    for(const r of g.history[0].results){
      const d=g.history[0].dealer;
      if(r.total>21)assert.equal(r.profit,-r.stake);
      else if(d>21||r.total>d)assert.ok(r.profit>=r.stake);
      else if(r.total<d)assert.equal(r.profit,-r.stake);
      else if(d!==21)assert.equal(r.profit,0);
    }
  }
});
