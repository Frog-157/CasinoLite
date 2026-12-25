import {Room} from './room.js';
import {Music} from './music.js';
import {preferences,saveSound} from './preferences.js';
import {request} from './connection.js';
import {Celebration} from './celebrate.js';
import {awardFor,sampleWin} from './win.js';
import {Table} from './table.js';
import {mixFor,change} from './chips.js';
import {Wagers} from './wagers.js';
import {advice,lesson,prompts,explain} from './guide.js';
import {awards,unlocked,outfit,showClub,showModes,showCoach,counts,drawRows} from './panels.js';
import {prepareArt,chipSurface,styleArt} from './art.js';
const $ = id => document.getElementById(id);
const prefs=preferences(),room=new Room(),music=new Music();
let revision, offline=false, started=false, coachOn=true, stage=-1, lessonBusy=false;
let mode='classic', guest=false, owner=false, quality='auto', club=null, home=false;
try{
  mode=sessionStorage.getItem('casinoLite.mode')||'classic';
  guest=sessionStorage.getItem('casinoLite.guest')==='1';
  quality=localStorage.getItem('casinoLite.quality')||'auto';
  coachOn=localStorage.getItem('casinoLite.tips')!=='off';
}catch{}
if(!['classic','practice','sprint','treble','perfect'].includes(mode))mode='classic';

function setQuality(next){
  quality=next;
  const lite=next==='lite'||next==='auto'&&(navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2);
  document.documentElement.classList.toggle('lite',lite);
  try{localStorage.setItem('casinoLite.quality',next)}catch{}
  table?.resize();wagers?.resize();
}

function applyStyle(styles){
  styleArt(styles);lastIcon=null;
  for(const chip of $('chips').children)printChip(chip.firstChild,Number(chip.dataset.value));
  wagers.layer.restyle();
  table.resize();wagers.resize();
}
function toast(text){
  clearTimeout(toast.timer);
  $('toast').textContent=text;$('toast').hidden=false;
  toast.timer=setTimeout(()=>$('toast').hidden=true,3600);
}
function backdrop(){
  // The opening crest is decorative. No cards are drawn until Deal is pressed.
  return home?{...game,phase:'ready',hands:[],dealer:[],result:null}:game;
}
function can(g, action) {
  if (!g || offline) return false;
  if (action==='deal') return !g.challenge?.done && g.phase!=='turn' && g.bet>=g.minBet && g.bet<=g.maxBet && g.bet%g.minBet===0;
  return g.moves.includes(action);
}
const money = n=>'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:n%1?2:0});
const delta = n=>n>0?'+'+money(n):n<0?'−'+money(n):'$0';
const pause = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const actions=['hit','stand','double','split'];
let game, busy=false, sound=prefs.sound, ctx, table, lastIcon, noticeTimer, preview=false;
const party=new Celebration({canvas:$('celebration'),region:$('table')});
let wagers, staged=false, exampleId=0, base=25, selection=[25];
// A cosmetic chip preference can survive refresh. It may never set a stake.
// Rebuild it from the server amount whenever the denominations don't match.
function rememberMix(){
  try{sessionStorage.setItem('casinoLite.denominations',JSON.stringify(selection))}catch{}
}
function restoreMix(stake){
  let saved;
  try{saved=JSON.parse(sessionStorage.getItem('casinoLite.denominations'))}catch{}
  return mixFor(stake,saved);
}
function clack(){
  tone(930,.055,.036,0,575);
  tone(2100,.041,.023,.022,1340);
  tone(590,.061,.035,.055,340);
}
function activateAudio(){
  room.sync(sound);
  if(sound){
    try{
      if(!ctx) ctx=new (window.AudioContext||window.webkitAudioContext)();
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
    }catch{}
  }
  music.sync(sound,ctx);
}
function tone(f,ms=.12,level=.046,delay=0,end=f) {
  if(!sound||!ctx)return;
  const t=ctx.currentTime+delay, osc=ctx.createOscillator(), gain=ctx.createGain();
  osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(end,t+ms);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(level,t+.008);
  gain.gain.exponentialRampToValueAtTime(.0001,t+ms);
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+ms+.01);
}
function tap(){ tone(1380,.054,.046,0,975);tone(1770,.073,.032,.033,1220); }
function slide(){
  if(!ctx||!sound)return;
  const duration=.155;
  const buf=ctx.createBuffer(1,Math.floor(ctx.sampleRate*duration),ctx.sampleRate);
  const src=ctx.createBufferSource(), f=ctx.createBiquadFilter(), out=buf.getChannelData(0);
  for(let i=0;i<out.length;i++){
    const t=i/out.length;
    out[i]=(Math.random()*2-1)*.09*Math.sin(t*Math.PI)*Math.pow(1-t,.9);
  }
  f.type='bandpass';f.frequency.value=2700; f.Q.value=.7;
  src.buffer=buf;src.connect(f).connect(ctx.destination);src.start();tone(315,.064,.06,.105,87);
}
function announceRound(r){
  if(r.net<0){tone(295,.22,.036);tone(220,.33,.034,.13)}
  else tone(440,.24,.044);
}
function icon(button,name,title){
  $(button).querySelector('use').setAttribute('href','#'+name);
  $(button).title=title;$(button).setAttribute('aria-label',title);
}
function showSound(){ icon('audioButton',sound?'volume':'mute',sound?'Mute sound':'Enable sound'); }
function notify(text){
  $('notice').textContent=text;$('notice').hidden=false;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{$('notice').hidden=true},1900);
}
function printChip(canvas,value){
  const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
  c.drawImage(chipSurface(value),0,0,canvas.width,canvas.height);
}
function betPicture(amount){
  const values=(preview||stage>=0)?[25]:amount===base?selection:change(amount);
  const key=values.join(',');
  if(lastIcon===key)return;
  lastIcon=key;
  const canvas=$('betIcon'),c=canvas.getContext('2d');
  const unique=[...new Set(values)];
  const d=unique.length===1?231:185;
  c.clearRect(0,0,canvas.width,canvas.height);
  for(const [i,val] of values.entries()){
    const x=unique.length===1?0:(unique.indexOf(val)/(unique.length-1)-.5)*120;
    const y=(.5-(i+.5)/values.length)*Math.min(256-d,values.length*16);
    c.drawImage(chipSurface(val),160-d/2+x,128-d/2+y,d,d);
  }
}
function ledger(cash,bet,next) {
  $('balanceLabel').textContent=preview||stage>=0?'Demo':guest?'Guest chips':'Play chips';
  $('balance').textContent=money(cash);
  $('stake').textContent=money(bet);
  $('betLabel').textContent=preview||stage>=0?'Demo bet':home?'Your bet':next?'Next bet':'Current bet';
  $('betIcon').style.visibility=bet?'visible':'hidden';
  if(bet)betPicture(bet);
}
function textResult(r) {
  if(r.results.length>1){
    const verdict=r.net>0?'You win':r.net<0?'Dealer wins':'Break even';
    return [verdict,r.results.map((x,i)=>(i+1)+' · '+x.label).join('   /   ')+'   '+delta(r.net)];
  }
  const {label}=r.results[0];
  if (label==='Blackjack') return ['Blackjack!',delta(r.net)+'  ·  Pays 3 to 2'];
  if (label==='Bust') return ['You bust',delta(r.net)];
  if (label==='Push') return ['Push','Bet returned'];
  if (r.dealerBJ) return ['Dealer blackjack',delta(r.net)];
  if (r.net>0) return ['You win!',(r.dealer>21?'Dealer busts  ·  ':'')+delta(r.net)];
  return ['Dealer wins',delta(r.net)];
}
function score(id,name,hand,points,x,y,status='') {
  const tag=$(id);
  tag.hidden=!hand.length;
  if(!hand.length)return;
  const {total,soft}=points;
  tag.style.left=x+'px';tag.style.top=y+'px';
  tag.querySelector('span').textContent=name;
  tag.querySelector('b').textContent=soft&&total<21&&hand.length>1?total-10+' / '+total:total;
  tag.className='score '+(total>21?'bust':status);
}
function labels(s,g){
  const {w,h}=g;
  $('welcome').hidden=s.phase!=='ready';
  $('table').style.setProperty('--h',h+'px');
  $('table').style.setProperty('--w',w+'px');
  const stagedBet=s.phase==='ready'&&stage===-1?game.bet:s.bet;
  $('betPrompt').querySelector('strong').textContent=stagedBet?'Ready to deal':'Place your bet';
  $('learnButton').hidden=stage>=0;
  $('betPrompt').querySelector('span').textContent=stage>=0?'Guided hand · Play chips only':
    'Play chips only · $5 – '+money(game?.maxBet||500);
  const split=s.hands.length>1;
  $('table').style.setProperty('--score',g.label+'px');
  const up=s.hidden?s.dealer.slice(0,1):s.dealer;
  score('house','Dealer',up,s.dealerScore,w/2,g.dealer.scoreY);
  $('you').hidden=!s.hands.length;
  $('other').hidden=!split;
  s.hands.forEach((hand,i)=>{
    const x=w/2+(split?(i?1:-1)*Math.min(w*.235,g.you.w*1.4):0);
    const cls=s.result?(hand.profit>0?'win':''):(split?(i===s.active?'active':'inactive'):'');
    const name=split?(g.w<360?'#':'Hand ')+(i+1):'You';
    score(i?'other':'you',name,hand.cards,hand.score,x,g.you.scoreY,cls);
  });
  const award=awardFor(s.result);
  $('table').classList.toggle('winner',!!award);
  $('verdict').hidden=!s.result;
  if(s.result){
    const [title,info]=award?[award.title,award.detail]:textResult(s.result);
    const font=award?Math.min(g.title*(title.length>9?1.06:1.20),g.w/(title.length>9?11.7:10.2)):
      Math.min(g.title*(title.length>11?.8:1.02),g.w/(title.length*.83));
    const v=$('verdict');
    v.style.top=(g.center+h*.008)+'px';
    v.style.setProperty('--verdict',font+'px');v.style.setProperty('--detail',g.detail+'px');
    v.querySelector('strong').textContent=title;v.querySelector('span').textContent=info;
    $('profit').textContent=award?delta(s.result.net):'';
    wagers?.fit();
  }
  ledger(s.cash,s.phase==='ready'?stagedBet:s.result?s.bet:s.hands.reduce((n,a)=>n+a.stake,0),!!s.result);
}
function accessibleState(){
  if(home){$('announcer').textContent='Place your bet. Six decks. Dealer stands on all 17s. Blackjack pays 3 to 2.';return;}
  const cards=(arr,points)=>arr.map(c=>c.rank+' of '+({S:'spades',C:'clubs',D:'diamonds',H:'hearts'})[c.suit]).join(', ')+'. Total '+points.total;
  const up=game.hidden?game.dealer.slice(0,1):game.dealer;
  const summary='Dealer shows '+cards(up,game.dealerScore)+'. '+game.hands.map((h,i)=>'Hand '+(i+1)+'. '+cards(h.cards,h.score)).join('. ');
  const matched='Dealer matches '+game.hands.map(h=>money(h.stake)).join(' and ')+'. ';
  $('announcer').textContent=summary+'. '+(game.phase==='turn'?matched+'Play hand '+(game.active+1):textResult(game.history[0]).join('. '));
}
function controls(){
  $('exampleActions').hidden=!preview;
  if(preview){
    for(const id of ['decisions','betting','refill'])$(id).hidden=true;
    $('replay').disabled=$('back').disabled=false;
    $('announcer').textContent='Blackjack preview. Example win of 37 dollars and 50 cents. Your game is paused.';
    return;
  }
  if(stage>=0){lessonControls();return}
  const next=game.phase!=='turn';
  const done=!!game.challenge?.done;
  $('again').hidden=!done;
  $('again').disabled=busy;
  $('again').textContent=game.challenge?.won?'Play again':'Try again';
  $('modesButton').querySelector('span').textContent=game.tables[game.mode].name;
  $('modesButton').classList.toggle('guest',guest);
  $('modesButton').title=(guest?'Guest · ':'')+game.tables[game.mode].name+' · Choose game mode';
  brief();
  $('decisions').hidden=next;
  $('betting').hidden=done || !next || game.cash<game.minBet;
  $('refill').hidden=done||!next||game.cash>=game.minBet;
  $('refill').disabled=busy;
  for (const a of actions) $(a).disabled=busy||!can(game,a);
  $('split').title=can(game,'split')?'Split (P)':'Split two equal-value cards with a matching bet';
  $('double').title=can(game,'double')?'Double down (D)':'Double with a matching bet on your first two cards';
  $('deal').disabled=busy||!can(game,'deal');
  $('clear').disabled=busy||!game.bet;
  for(const btn of $('chips').children) btn.disabled=busy||+btn.dataset.value+game.bet>game.maxBet;
  $('restart').disabled=busy;
  if(!busy) {
    ledger(game.cash,next?game.bet:game.hands.reduce((n,h)=>n+h.stake,0),next);
    accessibleState();
    if(home){
      $('betPrompt').querySelector('strong').textContent=game.bet?'Ready to deal':'Place your bet';
      $('betPrompt').querySelector('span').textContent='Play chips only · $5 – '+money(game.maxBet);
    }
  }
}
function lock(locked) {
  busy=locked;
  for(const b of document.querySelectorAll('footer button,#restart,#previewWin,#historyButton,#rulesButton,#modesButton,#clubButton,#takeLesson,#learnButton,#briefButton')) b.disabled=locked;
  $('retry').disabled=locked;
}
async function move(which){
  if(stage>=0){nextLesson(which);return;}
  if(preview||busy||offline||$('panel').open)return;
  if(which!=='reset' && which!=='refill' && !can(game,which))return;
  party.finish();
  if(wagers.collecting)wagers.finish();
  activateAudio();
  await update(which);
}
async function update(action='resume'){
  if(busy)return;
  lock(true);
  $('retry').hidden=true;
  $('connection').textContent=game?'Reconnecting…':'Setting the table…';
  let data;
  try {
    data=await request(action,revision,game?.bet,mode,guest);
    if(data.game.mode!=='classic'&&!club){
      const main=await request('resume',null,null,'classic',data.guest);
      club=main.game.club;
    }
  } catch (error) {
    // An interrupted move may already have committed. Reconnect reads the table
    // without repeating the last action or falling back to a local deck.
    offline=true;
    $('game').setAttribute('aria-busy','true');
    const login=error.message==='sign-in';
    $('connection').textContent=login?'Sign in again to resume your hand.':error.message==='slow'?'Please wait five seconds, then reconnect.':'Couldn’t reach the table. Reconnect to resume.';
    $('retry').textContent=login?'Sign in':'Reconnect';
    $('retry').onclick=login?()=>location.reload():()=>update();
    $('retry').hidden=false;
    $('retry').disabled=false;
    busy=false;
    return;
  }
  const reconnect=offline;
  offline=false;
  game=data.game;
  const previous=club;
  if(game.mode==='classic')club=game.club;
  guest=data.guest;owner=data.owner;
  const first=!started;
  started=true;
  home=game.phase==='ready'||(action==='resume'&&!reconnect&&game.phase==='settled'&&!game.challenge?.done&&game.maxBet>0);
  if(home)game.bet=0;
  if(first||!previous)applyStyle(outfit(club));
  try{sessionStorage.setItem('casinoLite.mode',game.mode);sessionStorage.setItem('casinoLite.guest',guest?'1':'0')}catch{}
  revision=data.revision;
  const fast=matchMedia('(prefers-reduced-motion: reduce)').matches;
  staged=false;
  if(!data.events.length){
    base=game.bet;
    selection=restoreMix(base);
  }else if(action==='deal'){
    // A loss can cap the next bet. Read the stake before settlement instead.
    base=data.events[0].state.bet;
    selection=mixFor(base,selection);
    rememberMix();
  }
  try{
    if(!data.events.length){
      wagers.clear(true);
      await table.step({kind:'turn',state:backdrop()},true);
      if(first&&home)table.entrance();
      $('game').setAttribute('aria-busy','false');
      if(game.phase==='turn'){
        await wagers.place(game.hands,base,selection,{instant:data.stale||reconnect});
      }
    }
    for(const event of data.events){
      if(!fast && ['flip','dealer','result'].includes(event.kind))await pause(event.kind==='result'?180:145);
      if(['flip','dealer','hit','deal'].includes(event.kind))slide();
      const invest=event.kind==='clear'||event.kind==='separate'||(event.kind==='hit'&&action==='double');
      const chips=invest?wagers.place(event.state.hands,base,selection):null;
      await Promise.all([table.step(event),chips]);
    }
  }finally{
    $('game').setAttribute('aria-busy','false');
    lock(false);
    controls();
  }
  if(data.stale){notify('Table updated in another tab. Check your hand.');return;}
  if(reconnect){notify('Reconnected to your table');return;}
  if(action==='refill'){tap();notify('$1,000 in play chips added');return;}
  if(action==='resume' && prefs.migrated)notify('New table. Previous results are in History.');
  if(game.phase==='settled' && data.events.length){
    const reward=awards.filter(a=>previous&&!unlocked(a,previous)&&unlocked(a,club));
    if(reward.length)toast('Unlocked in Club · '+reward.map(a=>a.name).join(' + '));
    if(game.challenge?.won)toast('Challenge complete · '+game.tables[game.mode].name);
    const result=game.history[0], award=awardFor(result);
    wagers.collect(result,game.cash,base,selection);
    base=game.bet;
    selection=mixFor(base,selection);
    if(award)party.play(award,sound?ctx:null);
    else announceRound(result);
  }
}
async function previewWin(){
  if(busy)return;
  const token=++exampleId;
  activateAudio();party.finish();wagers.clear(true);$('panel').close();
  preview=true;
  $('brief').hidden=true;
  $('again').hidden=true;
  const state=sampleWin();
  controls();
  await table.step({kind:'turn',state},true);
  $('balance').textContent=money(state.cash-state.result.stake-state.result.net);
  await wagers.place(state.hands,25,[25]);
  if(token!==exampleId)return;
  wagers.collect(state.result,state.cash,25,[25]);
  party.play(awardFor(state.result),sound?ctx:null);
}
function exitPreview(){
  if(!preview)return;
  exampleId++;
  party.finish();wagers.clear(true);
  preview=false;
  table.step({kind:'turn',state:backdrop()},true);
  if(game.phase==='turn'||staged)wagers.place(staged?[{stake:base}]:game.hands,base,selection,{instant:true});
  controls();
}
function wager(value,button){
  if(stage>=0){if(value===25)nextLesson('chip');return}
  if(preview||busy||offline||game.phase==='turn'||game.challenge?.done)return;
  party.finish();
  if(wagers.collecting)wagers.finish();
  activateAudio();tap();
  if(!value){
    base=game.bet=0;selection=[];staged=false;wagers.clear();
  }else{
    if(game.bet+value>game.maxBet)return;
    selection=mixFor(game.bet+value,[...mixFor(game.bet,selection),value]);
    game.bet+=value;
    base=game.bet;
    staged=true;
    wagers.place([{stake:base}],base,selection,{button});
  }
  controls();
  $('announcer').textContent=value?
    'Next bet '+money(base)+'. Dealer matches '+money(base)+'.':
    'Bet cleared. Tap chips to set your next bet.';
}
function showRecords(){
  counts(game);
  drawRows($('rounds'),game.history);
  $('archive').hidden=guest||mode!=='classic'||!prefs.archive;
  if(!$('archive').hidden){
    $('oldBalance').textContent='Previous balance '+money(prefs.archive.cash)+' · Saved on this device only';
    drawRows($('oldRounds'),prefs.archive.history,true);
  }
}
function toggleConfirm(show){$('confirm').hidden=!show;$('restart').hidden=show;}
function brief(){
  const practice=mode==='practice',run=game.challenge;
  $('brief').hidden=preview||!(run||practice);
  if($('brief').hidden)return;
  const c=$('briefButton');
  c.hidden=false;
  if(run){
    const spec=game.tables[mode];
    const progress=mode==='treble'?' · '+game.stats.won+'/3 won':'';
    $('briefText').textContent=(run.done?(run.won?'Challenge complete':'Run ended')+' · '+run.completed+' clears':
        (game.stats.rounds+1)+'/'+spec.limit+progress)+'   ·   '+spec.goal;
    c.textContent='Challenges';c.onclick=()=>panel('modes');
  }else{
    const tip=advice(game);
    const result=!home&&game.result;
    $('briefText').textContent=coachOn?
      tip?'Tip · '+tip.action+'   —   '+tip.why:result?result.results.map(h=>explain(result,h)).join(' '):
      'Practice uses separate chips. Deal to get tips.':'Practice tips are off.';
    c.textContent=coachOn?'Coach':'Show tips';c.onclick=()=>coachOn?panel('coach'):toggleCoach();
  }
}
function toggleCoach(){
  coachOn=!coachOn;
  try{localStorage.setItem('casinoLite.tips',coachOn?'on':'off')}catch{}
  $('panel').close();brief();
}
function changeMode(next,asGuest){
  if(busy)return;
  $('panel').close();
  if(next===mode&&guest===asGuest)return;
  if(guest!==asGuest)club=null;
  wagers.clear(true);party.finish();
  mode=next;guest=asGuest;
  $('game').setAttribute('aria-busy','true');
  $('connection').textContent='Setting the table…';
  update();
}
function panel(name) {
  if(busy||stage>=0||offline)return;
  exitPreview();party.finish();wagers.finish();
  $('previewWin').disabled=busy;
  const titles={records:'Hand history',guide:'Table rules',modes:'Choose a table',club:'Club rewards',coach:'Practice coach'};
  $('panelTitle').textContent=titles[name];
  for(const id of Object.keys(titles))$(id).hidden=name!==id;
  if(name==='records'){showRecords();toggleConfirm(false)}
  if(name==='club')showClub(club,applyStyle);
  if(name==='coach')showCoach(game,toggleCoach);
  if(name==='modes')showModes(game,guest,owner,changeMode,startLesson,quality,setQuality,{
    enabled:sound,
    music:music.level,
    ambience:room.level,
    setMusic:n=>{music.volume(n);activateAudio()},
    setAmbience:n=>room.volume(n,sound)
  });
  $('panel').showModal();document.querySelector('.scroll').scrollTop=0;
}

function lessonControls(){
  $('brief').hidden=false;
  $('briefText').textContent=prompts[stage];
  $('briefButton').hidden=false;
  $('briefButton').textContent=stage===6?'Finish':'Exit';
  $('briefButton').disabled=lessonBusy;
  $('briefButton').onclick=exitLesson;
  $('decisions').hidden=stage<2||stage>=6;
  $('betting').hidden=stage>=2;
  $('again').hidden=$('refill').hidden=$('exampleActions').hidden=true;
  for(const btn of document.querySelectorAll('footer button,#modesButton,#clubButton,#rulesButton,#historyButton')){
    btn.disabled=true;btn.classList.remove('guideTarget');
  }
  const target=[$('chips').querySelector('[data-value="25"]'),$('deal'),$('hit'),$('stand')][stage];
  if(target&&!lessonBusy){
    target.disabled=false;target.classList.add('guideTarget');
  }
  if(stage===6){
    $('exampleActions').hidden=false;
    $('back').disabled=$('replay').disabled=false;
  }
  $('announcer').textContent=prompts[stage];
}
async function startLesson(){
  if(busy||lessonBusy)return;
  $('panel').close();
  activateAudio();party.finish();wagers.clear(true);
  stage=0;lessonControls();
  await table.step({kind:'turn',state:lesson(0)},true);
}
async function nextLesson(which){
  if(lessonBusy||which!==['chip','deal','hit','stand'][stage])return;
  lessonBusy=true;
  stage++;
  const step=async (n,kind,fast=false)=>{
    stage=n;lessonControls();
    await table.step({kind,state:lesson(n)},fast);
  };
  try{
    if(stage===1){
      await step(1,'turn',true);
      await wagers.place([{stake:25}],25,[25],{button:$('chips').querySelector('[data-value="25"]')});
    }else if(stage===2){
      lessonControls();
      $('briefText').textContent='Dealing two cards to each side. The dealer keeps one face down.';
      const sample=lesson(2),hand=sample.hands[0];
      const blank={...sample,hands:[{...hand,cards:[]}],dealer:[]};
      await table.step({kind:'clear',state:blank});
      for(let i=1;i<=4;i++){
        const cards=hand.cards.slice(0,Math.ceil(i/2));
        const frame={...sample,dealer:sample.dealer.slice(0,Math.floor(i/2)),
          hands:[{...hand,cards,score:{total:i>2?12:7,soft:false}}]};
        slide();await table.step({kind:'deal',state:frame});
      }
    }else if(stage===3){slide();await step(3,'hit')}
    else{
      slide();await step(4,'flip');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await pause(600);
      slide();await step(5,'dealer');
      await step(6,'result',true);
      const sample=lesson(6);
      wagers.collect(sample.result,sample.cash,25,[25]);
      party.play(awardFor(sample.result),sound?ctx:null);
    }
  }finally{lessonBusy=false;lessonControls()}
}
function exitLesson(){
  if(stage<0||lessonBusy)return;
  party.finish();wagers.clear(true);stage=-1;
  for(const b of document.querySelectorAll('.guideTarget'))b.classList.remove('guideTarget');
  lock(false);controls();
  table.step({kind:'turn',state:backdrop()},true);
  if(game.phase==='turn'||staged)wagers.place(staged?[{stake:base}]:game.hands,base,selection,{instant:true});
}
function bindControls(){
  $('previewWin').onclick=previewWin;
  $('replay').onclick=()=>stage>=0?startLesson():previewWin();
  $('back').onclick=()=>stage>=0?exitLesson():exitPreview();
  $('learnButton').onclick=$('takeLesson').onclick=startLesson;
  $('modesButton').onclick=()=>{activateAudio();panel('modes')};
  $('clubButton').onclick=()=>panel('club');
  $('again').onclick=()=>move('reset');
  for (const a of [...actions,'deal'])$(a).onclick=()=>move(a);
  for(const n of [5,10,25,100]){
    const b=document.createElement('button'), canvas=document.createElement('canvas');
    b.className='chip';b.dataset.value=n;b.title='Add '+money(n)+' to your bet';b.setAttribute('aria-label',b.title);
    canvas.width=canvas.height=256;printChip(canvas,n);b.append(canvas);$('chips').append(b);
    b.onclick=()=>wager(n,b);
  }
  $('clear').onclick=()=>wager(0);
  $('refill').onclick=()=>move('refill');
  $('rulesButton').onclick=()=>panel('guide');
  $('historyButton').onclick=()=>panel('records');
  $('closePanel').onclick=()=>$('panel').close();
  $('panel').onclick=e=>{
    const r=$('panel').getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('panel').close();
  };
  $('restart').onclick=()=>{toggleConfirm(true);$('confirm').scrollIntoView({block:'nearest'});$('cancel').focus();};
  $('cancel').onclick=()=>toggleConfirm(false);
  $('yes').onclick=async()=>{
    if(busy)return;
    $('panel').close();await move('reset');
  };
  $('audioButton').onclick=()=>{sound=!sound;if(!sound)party.mute();activateAudio();tap();showSound();saveSound(sound);};
  if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)$('fullButton').hidden=true;
  $('fullButton').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{notify('Fullscreen is unavailable in this view')}
  };
  document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement;
    icon('fullButton',full?'exit':'full',full?'Exit fullscreen':'Enter fullscreen');
  });
  document.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||$('panel').open||busy||offline||!game)return;
    if(stage>=0){if(e.key==='Escape')exitLesson();return}
    if(preview){
      if(e.key==='Escape'){e.preventDefault();exitPreview()}
      return;
    }
    const shortcut={h:'hit',s:'stand',d:'double',p:'split',' ':'deal'}[e.key.toLowerCase()];
    if(e.key===' ' && document.activeElement?.matches('button:focus-visible'))return;
    if(shortcut&&can(game,shortcut)){e.preventDefault();move(shortcut)}
  });
}
async function start(){
  showSound();setQuality(quality);
  await prepareArt();
  table=new Table($('table'),labels);
  wagers=new Wagers(table,money,clack);
  bindControls();
  window.addEventListener('online',()=>{if(offline&&!busy)update()});
  await update();
}
start();
