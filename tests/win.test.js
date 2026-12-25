import test from 'node:test';
import assert from 'node:assert/strict';
import { count,createGame,play } from '../server/blackjack.js';
import { awardFor,sampleWin,countUp } from '../public/play/win.js';

function round(values,actions) {
  const game=createGame();
  game.shoe=[...values,...Array(65).fill('Q')].reverse().map((v,id)=>({id,rank:String(v),suit:'S'}));
  for(const action of ['deal',...actions]) play(game,action);
  assert.equal(game.phase,'settled');
  return game.history[0];
}
test('losing hands, dealer blackjack and ties have no win presentation',()=>{
  assert.equal(awardFor(null),null);
  assert.equal(awardFor(round([9,10,8,9],['stand'])),null);
  assert.equal(awardFor(round([9,'A',8,10],[])),null);
  assert.equal(awardFor(round([10,10,8,8],['stand'])),null);
});
test('a split with a winning hand but no net gain stays neutral',()=>{
  const tie=round([8,10,8,8,'K','K'],['split','stand','stand']);
  assert.equal(awardFor(tie),null);
  const offset=round([8,10,8,8,3,'A',3],['split','double','stand']);
  assert.equal(offset.net,-25);assert.equal(awardFor(offset),null);
  const even=round([8,10,8,8,8,'A'],['split','stand','stand']);
  assert.equal(even.net,0);assert.equal(awardFor(even),null);
});
test('a winning hand, two winning split hands and a natural have distinct outcomes',()=>{
  const natural=round(['A',10,'Q',9],[]);
  const win=round([10,10,9,8],['stand']);
  const both=round([8,10,8,7,'K','K'],['split','stand','stand']);
  assert.equal(awardFor(natural).title,'Blackjack!');
  assert.equal(awardFor(win).special,false);
  assert.equal(awardFor(both).title,'Both win!');
  assert.equal(awardFor(round([6,10,5,8,'J'],['hit'])).detail,'21');
});
test('count-up is monotonic in half-dollar units and ends at the exact balance',()=>{
  for(const net of [5,7.5,25,37.5,75,1500,2000]){
    const final=875.5+net;
    assert.equal(countUp(final,net,-1),875.5);
    let last=0;
    for(let i=0;i<101;i++){
      const amt=countUp(final,net,i/100);
      assert.ok(amt>=last&&amt<=final&&Number.isInteger(amt*2));
      last=amt;
    }
    assert.equal(last,final);
    assert.equal(countUp(final,net,2),final);
  }
});
test('blackjack demo is a fresh sample with the correct totals and payout',()=>{
  const v=sampleWin(),other=sampleWin();
  assert.equal(count(v.hands[0].cards).total,21);
  assert.equal(count(v.dealer).total,v.result.dealer);
  assert.equal(v.result.net,v.result.stake*1.5);
  assert.equal(v.cash,1000+v.result.net);
  v.hands[0].cards.pop();assert.equal(other.hands[0].cards.length,2);
});
