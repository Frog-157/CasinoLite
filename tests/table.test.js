import test from 'node:test';
import assert from 'node:assert/strict';
import { openTableDatabase } from '../server/sqlite.js';
import { createGame, play, publicGame, count } from '../server/blackjack.js';
import { visitorTable } from '../server/visitor.js';
import { tableRequest } from '../server/table.js';
import { preferences } from '../public/play/preferences.js';
import { request as browserRequest } from '../public/play/connection.js';

function database(t) {
  const db = openTableDatabase();
  t.after(() => db.conn.close());
  return db;
}

function seed(db, ranks=[5,10,5,8,2,4,3,7], phase='turn', who='alice') {
  const g=createGame(), revision=crypto.randomUUID();
  g.shoe=[...ranks,...Array(65).fill('Q')].reverse().map((n,i)=>({
    rank:String(n),suit:'C',copy:i%6,internal:'private-'+i
  }));
  if(phase!=='ready')play(g,'deal');
  if(phase==='settled' && g.phase==='turn')play(g,'stand');
  db.conn.prepare('INSERT INTO blackjack_tables VALUES (?,?,?)').run(who,revision,JSON.stringify(g));
  return revision;
}
function record(db,who='alice') {
  return JSON.parse(db.conn.prepare('SELECT state FROM blackjack_tables WHERE player = ?').get(who).state);
}
async function send(db,body={action:'resume'},player='alice',opts={}) {
  const req=new Request('https://table.invalid/api/table',{
    method:'POST',headers:{'content-type':'application/json','sec-fetch-site':'same-origin'},
    body:JSON.stringify(body),...opts});
  const res=await tableRequest(req,db,player);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const text=await res.text();
  assert.doesNotMatch(text,/private-|"(shoe|internal|copy|seed|player|last)"\s*:/);
  const data=JSON.parse(text);
  if(data.game) {
    for(const state of [data.game,...data.events.map(e=>e.state)]) {
      if(state.hidden) {
        if(state.dealer.length>1)assert.deepEqual(state.dealer[1],{id:'d1'});
        assert.deepEqual(state.dealerScore,count(state.dealer.slice(0,1)));
        assert.equal(state.result,null);
      }
      if(data.game.phase==='turn') assert.equal(state.hidden,true);
    }
  }
  return {status:res.status,...data};
}
test('the face-down card and all remaining cards are absent from every open-hand response',async t=>{
  const db=database(t), revision=seed(db);
  const resume=await send(db);
  assert.equal(resume.revision,revision);
  assert.equal(resume.game.dealerScore.total,10);
  assert.equal(resume.game.hands[0].cards.length,2);
  // Two physical copies of the five of clubs have different UI slots.
  assert.deepEqual(resume.game.hands[0].cards,[{id:'p0',rank:'5',suit:'C'},{id:'p1',rank:'5',suit:'C'}]);
  const hit=await send(db,{action:'hit',revision});
  assert.equal(hit.game.phase,'turn');
  assert.equal(hit.game.hands[0].score.total,12);
  assert.deepEqual((await send(db)).game,hit.game);
  assert.equal(record(db).dealer[1].rank,'8');
  const end=await send(db,{action:'stand',revision:hit.revision});
  assert.equal(end.game.phase,'settled');
  assert.equal(end.game.dealer[1].rank,'8');
  assert.equal(end.game.dealer[1].id,'d1');
  assert.equal(end.game.dealerScore.total,18);
  assert.deepEqual(end.events.map(e=>e.kind),['flip','result']);
});
test('two different hidden cards and shoes produce identical public views',()=>{
  const a=createGame();
  a.shoe=[3,8,6,10,...Array(61).fill(2)].reverse().map(n=>({rank:String(n),suit:'H'}));
  play(a,'deal');
  const b=structuredClone(a);
  b.shoe=[{rank:'K',suit:'C'}];
  b.dealer[1]={rank:'7',suit:'S',id:'7S'};
  assert.deepEqual(publicGame(a),publicGame(b));
});
test('dealing and playing through both halves of a split reveals nothing early',async t=>{
  const db=database(t), revision=seed(db,undefined,'ready');
  const deal=await send(db,{action:'deal',revision,bet:50});
  assert.equal(deal.events.filter(e=>e.kind==='deal').length,4);
  const split=await send(db,{action:'split',revision:deal.revision});
  assert.equal(split.game.hands.length,2);
  assert.equal(split.game.cash,900);
  const next=await send(db,{action:'double',revision:split.revision});
  assert.equal(next.game.active,1);
  assert.equal(next.game.hidden,true);
  const finish=await send(db,{action:'stand',revision:next.revision});
  assert.equal(finish.game.hidden,false);
  assert.equal(finish.game.history[0].stake,150);
});
test('an immediate natural reveals the hole card only starting at the flip frame',async t=>{
  const db=database(t), revision=seed(db,['A',10,'Q',8],'ready');
  const result=await send(db,{action:'deal',revision,bet:25});
  assert.equal(result.game.cash,1037.5);
  const flip=result.events.findIndex(e=>e.kind==='flip');
  assert.ok(flip>0);
  assert.ok(result.events.slice(0,flip).every(e=>e.state.hidden));
  assert.equal(result.events[flip].state.dealer[1].rank,'8');
  assert.equal(result.game.moves.length,0);
});
test('a rejected simultaneous stand cannot leak the dealer while a hit is still playable',async t=>{
  const db=database(t),revision=seed(db);
  // Let the stand read this revision and calculate a reveal, then win the
  // write with a hit. The losing response must never carry the stand frames.
  let startHit,release;
  const atWrite=new Promise(resolve=>startHit=resolve);
  const writeAllowed=new Promise(resolve=>release=resolve);
  const slow={prepare(query){
    const stmt=db.prepare(query);
    if(!query.startsWith('UPDATE'))return stmt;
    return {bind(...args){return {async run(){
      startHit();await writeAllowed;return stmt.bind(...args).run();
    }}}};
  }};
  const stand=send(slow,{action:'stand',revision});
  await atWrite;
  const hit=await send(db,{action:'hit',revision});
  release();
  const loser=await stand;
  assert.equal(hit.status,200);
  assert.equal(loser.status,409);
  assert.deepEqual(loser.events,[]);
  assert.deepEqual(loser.game,hit.game);
  assert.equal(loser.game.hidden,true);
  const replay=await send(db,{action:'hit',revision});
  assert.equal(replay.status,409);
  assert.deepEqual(replay.game,hit.game);
  assert.equal(record(db).hands[0].cards.length,3);
});
test('a new account created concurrently gets a single persisted shoe and independent history',async t=>{
  const db=database(t);
  const [a,b]=await Promise.all([send(db),send(db)]);
  assert.deepEqual(a,b);
  assert.equal(a.status,200);
  const c=await send(db,undefined,'bob');
  assert.notEqual(c.revision,a.revision);
  const wrong=await send(db,{action:'stand',revision:a.revision},'bob');
  assert.equal(wrong.status,409);
  assert.deepEqual(wrong.game,c.game);
  assert.deepEqual(await send(db),a);
  assert.equal(db.conn.prepare('SELECT COUNT(*) AS n FROM blackjack_tables').get().n,2);
});
test('a player cannot submit chips, cards, identity, decisions out of turn or custom payouts',async t=>{
  const db=database(t),revision=seed(db), before=record(db);
  for(const body of [
    {action:'hit',cash:999999,revision},{action:'hit',shoe:[],revision},
    {action:'stand',profit:300,revision},{action:'resume',player:'bob'},
    {action:'flip',revision},{action:'hit',bet:150,revision},
    {action:'refill',revision},{action:'deal',bet:5,revision},{action:'deal',bet:'25',revision}
  ]) {
    const answer=await send(db,body);
    assert.ok([400,422].includes(answer.status));
    assert.equal(answer.game,undefined);
  }
  assert.equal((await send(db,undefined,null)).status,401);
  assert.equal((await send(db,undefined,'alice',{headers:{'sec-fetch-site':'cross-site','content-type':'application/json'}})).status,403);
  assert.equal((await send(db,undefined,'alice',{headers:{'content-type':'text/plain'}})).status,415);
  assert.deepEqual(record(db),before);
});
test('invalid stakes and late hits leave the settled ledger unchanged',async t=>{
  const db=database(t),revision=seed(db,undefined,'settled');
  const before=record(db);
  for(const bet of [-100,0,6,5.5,505,1e20]) {
    const r=await send(db,{action:'deal',revision,bet});
    assert.ok([400,422].includes(r.status));
  }
  assert.equal((await send(db,{action:'hit',revision})).status,422);
  assert.deepEqual(record(db),before);
  const next=await send(db,{action:'deal',revision,bet:100});
  assert.equal(next.status,200);
  assert.equal(next.game.hands[0].stake,100);
});
test('a reset replaces the previous shoe and invalidates all old revisions',async t=>{
  const db=database(t),revision=seed(db);
  const reset=await send(db,{action:'reset',revision});
  assert.equal(reset.status,200);
  assert.equal(record(db).shoe.length,0);
  assert.equal(reset.game.phase,'ready');
  assert.equal(reset.game.cash,1000);
  assert.equal(reset.game.bet,0);
  assert.deepEqual(reset.game.hands,[]);
  const deal=await send(db,{action:'deal',revision:reset.revision,bet:10});
  assert.equal(deal.game.hands[0].stake,10);
  assert.equal(record(db).shoe.length,308);
  assert.notEqual(reset.revision,revision);
  assert.equal((await send(db,{action:'stand',revision})).status,409);
});
test('a failed database write never returns a calculated but uncommitted reveal',async t=>{
  const db=database(t),revision=seed(db);
  const broken={prepare(query){if(query.startsWith('UPDATE'))throw new Error('private-8C');return db.prepare(query);}};
  const reply=await send(broken,{action:'stand',revision});
  assert.deepEqual(reply,{status:503,error:'table_unavailable'});
  assert.equal((await send(db)).game.hidden,true);
});
test('only sound and a read-only summary survive local save migration',async t=>{
  const db=database(t);
  seed(db,undefined,'settled');
  const store=new Map([['casinoLite.blackjack.v1',JSON.stringify({game:record(db),sound:false})]]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>store.get(key)??null, setItem:(key,val)=>store.set(key,val), removeItem:key=>store.delete(key)
  }});
  t.after(()=>delete globalThis.localStorage);
  const first=preferences();
  assert.equal(first.sound,false);assert.equal(first.migrated,true);
  assert.equal(first.archive.history.length,1);
  assert.equal(store.has('casinoLite.blackjack.v1'),false);
  assert.doesNotMatch(JSON.stringify([...store]),/shoe|private-|suit|rank|revision/);
  assert.deepEqual(preferences().archive,first.archive);
});
test('browser requests contain only a move, revision and optional deal amount',async t=>{
  const recorded=[];
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    assert.equal(path,'/api/table');assert.equal(options.cache,'no-store');
    recorded.push(JSON.parse(options.body));
    return Response.json({game:{},revision:'updated'});
  });
  await browserRequest('resume','ignore',100);
  await browserRequest('hit','v1',100);
  await browserRequest('deal','v2',25);
  assert.deepEqual(recorded,[{action:'resume'},{action:'hit',revision:'v1'},{action:'deal',revision:'v2',bet:25}]);
});

async function visit(db,body,query='',cookie='',user='alice'){
  const res=await visitorTable(new Request('https://game.example/api/table'+query,{
    method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)
  }),db,user);
  return {status:res.status,cookie:res.headers.get('set-cookie'),body:await res.json()};
}
test('guest saves survive refresh, stay separate from Classic, and start without a wager',async t=>{
  const db=database(t);
  const signed=seed(db);
  const a=await visit(db,{action:'resume'},'?guest=1');
  assert.equal(a.body.game.phase,'ready');
  assert.match(a.cookie,/HttpOnly; Secure/);
  assert.equal(a.body.game.bet,0);
  const cookie=a.cookie.split(';')[0];
  const b=await visit(db,{action:'deal',bet:75,revision:a.body.revision},'?guest=1',cookie);
  assert.equal(b.body.game.hands[0].stake,75);
  const resumed=await visit(db,{action:'resume'},'',cookie,null);
  assert.deepEqual(resumed.body.game,b.body.game);
  assert.equal((await visit(db,{action:'resume'},'',cookie)).body.revision,signed);
  assert.notEqual((await visit(db,{action:'resume'},'','',null)).body.revision,b.body.revision);
});
test('practice and challenge games persist independently and reject cross-mode actions',async t=>{
  const db=database(t);
  const revision=seed(db);
  const p=await visit(db,{action:'resume'},'?mode=practice');
  const s=await visit(db,{action:'resume'},'?mode=sprint');
  assert.equal(s.body.game.cash,100);
  assert.equal(s.body.game.challenge.remaining,5);
  assert.equal(p.body.game.cash,1000);
  assert.equal((await visit(db,{action:'deal',revision:p.body.revision,bet:10},'?mode=sprint')).status,409);
  assert.equal((await visit(db,{action:'resume'},'?mode=constructor')).status,400);
  assert.equal((await send(db)).revision,revision);
});
test('the completed hand provides only face data and the actual decisions',async t=>{
  const db=database(t),revision=seed(db);
  const hit=await send(db,{action:'hit',revision});
  const stand=await send(db,{action:'stand',revision:hit.revision});
  const result=stand.game.history[0];
  assert.deepEqual(result.results[0].moves,['hit','stand']);
  assert.deepEqual(result.results[0].cards.map(c=>c.rank),['5','5','2']);
  assert.deepEqual(result.dealerCards,[{rank:'10',suit:'C'},{rank:'8',suit:'C'}]);
  assert.deepEqual((await send(db)).game.history[0],result);
});
test('a burst of resets is capped without consuming a new revision',async t=>{
  const db=database(t);
  let revision=seed(db);
  for(let i=0;i<24;i++)revision=(await send(db,{action:'reset',revision})).revision;
  assert.equal((await send(db,{action:'reset',revision})).status,429);
  assert.equal((await send(db)).revision,revision);
});

test('resuming a dropped response reuses the single committed move',async t=>{
  const db=database(t),revision=seed(db);
  const move=await send(db,{action:'double',revision});
  assert.equal(move.status,200);
  const resume=await send(db);
  assert.deepEqual(resume.game,move.game);
  assert.equal(resume.events.length,0);
  const attempt=await send(db,{action:'double',revision});
  assert.equal(attempt.status,409);
  assert.equal(attempt.game.history.length,1);
  assert.equal(attempt.game.cash,move.game.cash);
});
test('local load simulation keeps 100 table histories isolated over 1,000 concurrent-batch requests',async t=>{
  const db=database(t);
  let requests=0;
  await Promise.all(Array.from({length:100}, async(_,i)=>{
    const id='visitor-'+i;
    let result=await send(db,undefined,id);requests++;
    for(let j=0;j<9;j++){
      const action=result.game.phase==='turn'?'stand':'deal';
      const body={action,revision:result.revision};
      if(action==='deal')body.bet=5*(1+i%10);
      result=await send(db,body,id);requests++;
      assert.equal(result.status,200);
      assert.equal(result.game.hands[0].stake,5*(1+i%10));
      assert.equal(result.revision,db.conn.prepare('SELECT revision FROM blackjack_tables WHERE player=?').get(id).revision);
      assert.equal(record(db,id).cash,result.game.cash);
    }
  }));
  assert.equal(requests,1000);
  assert.equal(db.conn.prepare('SELECT COUNT(*) AS n FROM blackjack_tables').get().n,100);
});
