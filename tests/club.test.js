import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,play,can,publicGame} from '../server/blackjack.js';
import {progress,challenge} from '../server/modes.js';

function round(g,faces,...actions) {
  g.shoe=[...faces,...Array(61).fill(10)].reverse().map(n=>({rank:String(n),suit:'S'}));
  for(const action of ['deal',...actions])play(g,action);
  assert.equal(g.phase,'settled');
}
test('classic counts each split hand, winning natural and both-hand win exactly once',()=>{
  const g=createGame();
  round(g,[8,10,8,7,'K','K'],'split','stand','stand');
  round(g,['A',9,'K',7]);
  round(g,['A',10,'K','A']);
  assert.deepEqual(progress(g),{hands:4,wins:3,naturals:1,sweeps:1});
  delete g.club;
  assert.deepEqual(publicGame(g).club,{hands:4,wins:3,naturals:1,sweeps:1});
  round(g,[10,10,7,9],'stand');
  assert.equal(progress(g).hands,5);
});
test('all three challenges lock on completion, including a normal 21 and three separate wins',()=>{
  for(const mode of ['sprint','perfect','treble']){
    const g=createGame(mode);
    if(mode==='sprint')round(g,[10,10,9,8],'stand');
    if(mode==='perfect')round(g,[4,10,7,9,10],'hit');
    if(mode==='treble')for(let i=0;i<3;i++)round(g,[10,10,9,8],'stand');
    assert.equal(challenge(g).won,true);
    assert.equal(challenge(g).completed,1);
    assert.equal(can(g,'deal'),false);
    assert.deepEqual(play(g,'deal'),[]);
  }
});
test('a limited run ends after the last push or after running out of chips',()=>{
  const g=createGame('sprint');
  for(let i=0;i<5;i++)round(g,[10,10,8,8],'stand');
  assert.equal(challenge(g).won,false);
  assert.equal(challenge(g).remaining,0);
  assert.equal(can(g,'deal'),false);
  const b=createGame('perfect');b.bet=100;
  round(b,[10,10,8,9],'stand');
  assert.equal(challenge(b).done,true);
  assert.equal(b.cash,0);
});

import {advice,explain,lesson} from '../public/play/guide.js';
import {awards,unlocked} from '../public/play/panels.js';
test('the demo retains the $25 stake and does not expose the facedown card',()=>{
  assert.equal(lesson(0).cash,1000);
  assert.equal(lesson(1).bet,25);
  assert.deepEqual(lesson(2).dealer[1],{id:'d1'});
  assert.equal(lesson(3).hands[0].score.total,19);
  assert.equal(lesson(4).dealerScore.total,16);
  assert.equal(lesson(5).dealerScore.total,24);
  assert.equal(lesson(6).cash,1025);
  assert.equal(lesson(6).result.net,25);
});
test('the coach only considers the open cards and available moves',()=>{
  const s=lesson(2);s.moves=['hit','stand','double'];
  assert.equal(advice(s).action,'Hit');
  s.dealer[1]={rank:'A',suit:'H'};
  assert.equal(advice(s).action,'Hit');
  s.hands[0].score.total=11;
  assert.equal(advice(s).action,'Double');
  s.moves.pop();assert.equal(advice(s).action,'Hit');
  s.hands[0].score.total=20;
  assert.equal(advice(s).action,'Stand');
  const r=lesson(6).result;
  assert.match(explain(r,r.results[0]),/over 21/);
});
test('all five cosmetic milestones unlock only at the required count',()=>{
  assert.deepEqual(awards.map(a=>a.goal),[25,50,10,5,500]);
  for(const a of awards){
    assert.equal(unlocked(a,{[a.field]:a.goal-1}),false);
    assert.equal(unlocked(a,{[a.field]:a.goal}),true);
  }
});
