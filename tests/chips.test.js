import test from 'node:test';
import assert from 'node:assert/strict';
import { change,mixFor,stakePlan,total,spots,regions } from '../public/play/chips.js';
import { sampleWin } from '../public/play/win.js';
import { createGame, play, can } from '../server/blackjack.js';

function collected(piles,who){
  return total(piles.flatMap(p=>p.chips).filter(c=>c.destination===who).map(c=>c.value));
}
const values=p=>p.chips.map(c=>c.value);

test('both betting spots preserve the denominations clicked, even with repeats',()=>{
  for(const mix of [[25,10],[10,10,5],[5,5,5,5,5],[100,5,10,25],[25,25,25,25]]){
    const stake=total(mix);
    const piles=stakePlan([{stake}],stake,mix);
    assert.deepEqual(values(piles[0]),[...mix].sort((a,b)=>b-a));
    assert.deepEqual(values(piles[0]),values(piles[1]));
    assert.equal(piles[0].amount,stake);
    assert.equal(piles[1].amount,stake);
  }
});
test('every permitted stake, double and natural pays out exactly to the half dollar',()=>{
  for(let base=5;base<=500;base+=5){
    for(const factor of [1,2]){
      const stake=factor*base;
      const active=stakePlan([{stake}],base);
      assert.deepEqual(active.map(p=>p.amount),[stake,stake]);
      for(const pay of [-1,0,1,1.5]){
        if(factor===2&&pay===1.5)continue;
        const profit=stake*pay;
        const end=stakePlan([{stake,profit}],base,change(base),true);
        assert.equal(collected(end,'player'),stake+profit);
        assert.equal(collected(end,'dealer'),stake*Math.max(0,1-pay));
        assert.equal(end[0].amount,Math.max(stake,profit));
        assert.equal(end[1].amount,stake);
        assert.ok(end.flatMap(values).every(n=>[100,25,10,5,2.5].includes(n)));
      }
    }
  }
});
test('the demo adds $10 and $2.50 in dealer chips to pay a $25 blackjack',()=>{
  const r=sampleWin().result;
  const end=stakePlan(r.results,r.stake,[25],true);
  assert.deepEqual(values(end[0]),[25,10,2.5]);
  assert.deepEqual(values(end[1]),[25]);
  assert.equal(collected(end,'player'),62.5);
});
test('a push returns each original pile rather than crossing the table',()=>{
  const piles=stakePlan([{stake:45,profit:0}],45,[25,10,10],true);
  for(const p of piles)assert.ok(p.chips.every(c=>c.side===c.destination));
});
test('split hands send independent stakes to different winners, including a double',()=>{
  const end=stakePlan([{stake:70,profit:70},{stake:35,profit:-35}],35,[25,10],true);
  assert.deepEqual(end.map(p=>p.amount),[70,70,35,35]);
  assert.deepEqual(end.map(p=>p.destination),['player','player','dealer','dealer']);
  assert.equal(collected(end,'player'),140);
  assert.equal(collected(end,'dealer'),70);
  assert.deepEqual(values(end[0]),[25,25,10,10]);
});
test('cosmetic choices cannot change the confirmed stake and large stacks make exact change',()=>{
  for(const mix of [[500],[100],[50,-25],null,[2.5,22.5],['25'],Array(100).fill(5)]){
    assert.deepEqual(mixFor(25,mix),[25]);
  }
  assert.equal(total(mixFor(500,Array(100).fill(5))),500);
  assert.deepEqual(change(0),[]);
  assert.throws(()=>change(13));
});
test('phone, desktop and ultrawide layouts keep every chip inside the matching betting spot',()=>{
  for(const [w,h] of [[320,386],[393,650],[768,825],[844,283],[1363,733],[3840,1140]]){
    const a=regions(w,h);
    for(const hand of [[{stake:140}],[{stake:280},{stake:140}],[{stake:1000},{stake:500}],[{stake:495,profit:742.5}]]){
      const piles=stakePlan(hand,hand.at(-1).stake,[],true);
      const frame=spots(piles,a);
      assert.equal(frame.size,piles.flatMap(p=>p.chips).length);
      for(const p of frame.values()){
        assert.ok(p.x-p.size/2>=0 && p.x+p.size/2<=w);
        assert.ok(Math.abs(p.x-a[p.side])+p.size/2<1.35*a.diameter);
        assert.ok(p.y-p.size/2>0 && p.y+p.size/2<h);
        assert.ok(p.side==='dealer'?p.x<w/2:p.x>w/2);
      }
    }
  }
});
test('animated payouts agree with 1,000 hands of actual game results',()=>{
  let g=createGame();
  for(let i=0;i<1000;i++){
    if(g.cash<500)g.cash+=1000;
    const base=g.bet=5*(i%100+1);
    const before=g.cash;
    play(g,'deal');
    while(g.phase==='turn'){
      const move=can(g,'split')?'split':can(g,'double')&&i%2?'double':i%3?'stand':'hit';
      play(g,move);
    }
    const r=g.history[0], payout=stakePlan(r.results,base,[],true);
    assert.equal(before-r.stake+collected(payout,'player'),g.cash);
    assert.equal(collected(payout,'dealer')+collected(payout,'player'),total(payout.map(p=>p.amount)));
  }
});
