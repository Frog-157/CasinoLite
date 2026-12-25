import {explain,advice} from './guide.js';
const $=id=>document.getElementById(id);
const money=n=>'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:n%1?2:0});
const delta=n=>(n<0?'−':n>0?'+':'')+money(n);
function el(tag,text='',cls=''){
  const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
}
function action(text,fn,cls='minor'){
  const b=el('button',text,cls);b.onclick=fn;return b;
}
function pair(title,copy){
  const d=el('div');d.append(el('strong',title),el('div',copy,'muted'));return d;
}
export const awards=[
  {id:'black',name:'Midnight Black',type:'felt',field:'hands',goal:25,need:'hands played'},
  {id:'gold',name:'Gilded backs',type:'backs',field:'wins',goal:50,need:'winning hands'},
  {id:'royal',name:'Royal Purple',type:'felt',field:'naturals',goal:10,need:'winning blackjacks'},
  {id:'diamond',name:'Diamond chips',type:'chips',field:'sweeps',goal:5,need:'rounds winning both split hands'},
  {id:'vip',name:'VIP lounge',type:'felt',field:'hands',goal:500,need:'hands played'}
];
export function unlocked(a,stats){return stats[a.field]>=a.goal}
export function outfit(stats){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem('casinoLite.styles'))||{}}catch{}
  const valid={};
  for(const a of awards)if(saved[a.type]===a.id&&unlocked(a,stats))valid[a.type]=a.id;
  return valid;
}

export function showClub(stats,apply){
  const section=$('club');
  const styles=outfit(stats);
  const active=awards.filter(a=>unlocked(a,stats)).length;
  section.replaceChildren(el('div','Classic   /   '+active+' of 5 styles earned','eyebrow'),el('p','Every Classic hand counts. Switch styles here once you earn them. Your odds stay the same.','muted'));
  for(const a of awards){
    const have=unlocked(a,stats),using=styles[a.type]===a.id;
    const item=el('div','','unlock');
    const swatch=el('div','','swatch '+a.id);
    swatch.setAttribute('aria-hidden','true');
    swatch.append(el('i',a.type==='chips'?'◆':a.id==='vip'?'♛':'♠'));
    const detail=pair(a.name,stats[a.field].toLocaleString()+' / '+a.goal+' '+a.need);
    const meter=el('progress');meter.max=a.goal;meter.value=Math.min(a.goal,stats[a.field]);
    meter.setAttribute('aria-label',a.name);detail.append(meter);
    const select=action(using?'Remove':have?'Equip':'Locked',()=>{
      if(using)delete styles[a.type];else styles[a.type]=a.id;
      try{localStorage.setItem('casinoLite.styles',JSON.stringify(styles))}catch{}
      apply(styles);showClub(stats,apply);
    });
    select.disabled=!have;select.setAttribute('aria-label',select.textContent+' '+a.name);
    item.append(swatch,detail,select);section.append(item);
  }
}
export function showModes(game,guest,owner,select,lesson,quality,changeQuality,audio){
  const section=$('modes');
  section.replaceChildren(el('p','Each table keeps its own chips and cards. You can return to a hand at any time.','muted'));
  for(const [id,t] of Object.entries(game.tables)){
    if(id==='sprint')section.append(el('div','Challenges','eyebrow'));
    const b=action('',()=>select(id,guest),'modeRow');
    const selected=id===game.mode;
    b.setAttribute('aria-pressed',String(selected));
    b.append(el('b',({classic:'♠',practice:'♣',sprint:'I',perfect:'II',treble:'III'})[id],'seal'),pair(t.name,t.goal),
      el('span',selected?'Here':money(t.initial),'modeValue'));
    section.append(b);
  }
  section.append(action('Play the guided hand',lesson,'minor tour'));
  const settings=el('div','','setting');
  settings.append(pair(guest?'Guest table':'Saved table',guest?'This browser only. Clearing cookies loses access.':'Guest play uses a separate save on this device.'));
  if(owner)settings.append(action(guest?'Use saved table':'Play as guest',()=>select('classic',!guest)));
  section.append(settings);
  function slider(title,subtitle,volume,adjust){
    const row=el('label','','setting ambience');
    const level=el('input');
    level.type='range';level.min=0;level.max=100;level.step=5;
    level.value=volume;level.setAttribute('aria-label',title+' volume');
    const reading=el('output',volume+'%');
    const refresh=()=>{
      reading.value=level.value+'%';
      level.setAttribute('aria-valuetext',reading.value);
    };
    refresh();
    level.oninput=()=>{refresh();adjust(level.valueAsNumber)};
    row.append(pair(title,audio.enabled?subtitle:'Master sound is muted'),level,reading);
    return row;
  }
  section.append(slider('Music','Velvet Ace',audio.music,audio.setMusic),
    slider('Casino ambience','Background volume',audio.ambience,audio.setAmbience));
  const render=el('div','','setting');
  const pick=el('select');
  pick.setAttribute('aria-label','Graphics quality');
  for(const [key,title] of [['auto','Auto'],['lite','Lite'],['full','Full']]){
    const option=el('option',title);option.value=key;pick.append(option);
  }
  pick.value=quality;pick.onchange=()=>changeQuality(pick.value);
  render.append(pair('Graphics','Lite reduces effects and resolution.'),pick);section.append(render);
}
export function showCoach(game,toggle){
  const box=$('coach'),tip=advice(game);
  box.replaceChildren();
  if(tip)box.append(el('div','Practice tip','eyebrow'),el('h3',tip.action),el('p',tip.why));
  else if(game.result) {
    for(const [i,h] of game.result.results.entries())box.append(pair((game.hands.length>1?'Hand '+(i+1)+' · ':'')+h.label,explain(game.result,h)));
  }else box.append(el('h3','Learn by playing'),el('p','Pick a bet and deal. A suggestion will appear for your active hand. You always choose the move.'));
  box.append(el('p','Tips use your cards, available moves and the dealer’s upcard. They can’t see the face-down card or the next draw.','muted'),
    action('Hide practice tips',toggle));
}
function cards(list){
  const strip=el('div','','handStrip');
  for(const c of list||[]){
    const node=el('span',c.rank+({S:'♠',H:'♥',D:'♦',C:'♣'})[c.suit],'miniCard');
    if('HD'.includes(c.suit))node.classList.add('red');
    strip.append(node);
  }
  return strip;
}
export function drawRows(rows,history,archived=false){
  rows.replaceChildren();
  if(!history.length){rows.append(el('div',archived?'No completed hands.':'Your first result will appear here after the hand.','empty'));return;}
  for(const r of history){
    const item=el('details','','historyItem');
    const header=el('summary','','round');
    const caption='You '+r.results.map(a=>a.total).join(' / ')+'   ·   Dealer '+r.dealer+'   ·   Bet '+money(r.stake);
    header.append(pair('#'+r.round+'   ·   '+(r.results.length>1?'Split':r.results[0].label),caption),el('b',delta(r.net),r.net>0?'up':r.net<0?'down':''),el('i','+'));
    const body=el('div','','recap');
    item.append(header,body);
    item.ontoggle=()=>{
      if(!item.open||body.childElementCount)return;
      if(!r.dealerCards)body.append(el('p','Older hand · Only totals were saved.','muted'));
      else{
        body.append(el('strong','Dealer · '+r.dealer),cards(r.dealerCards));
        const outcome=r.dealerBJ?'Opening blackjack.':r.results.every(h=>h.total>21)?'All player hands busted.':r.results[0].label==='Blackjack'?'Play ended at your blackjack.':
          (r.dealerCards.length>2?'Drew '+(r.dealerCards.length-2)+' more. ':'')+(r.dealer>21?'Busted.':'Stood on '+r.dealer+'.');
        body.append(el('p',outcome,'muted'));
      }
      for(const [i,h] of r.results.entries()){
        body.append(el('strong',(r.results.length>1?'Hand '+(i+1):'You')+' · '+h.label+' · '+delta(h.profit)));
        if(h.cards)body.append(cards(h.cards));
        if(h.moves?.length)body.append(el('div',h.moves.map(m=>m[0].toUpperCase()+m.slice(1)).join(' · '),'trail'));
        body.append(el('p',explain(r,h),'muted'));
      }
    };
    rows.append(item);
  }
}
export function counts(game){
  const s=game.stats,played=s.won+s.lost+s.pushed;
  $('counts').replaceChildren();
  const stats=[['Won',s.won],['Lost',s.lost],['Pushed',s.pushed],['Hands',played],['Win rate',played?Math.round(s.won/played*100)+'%':'—'],['Net chips',delta(s.net)]];
  for(const [name,num] of stats){
    const field=el('span',name);field.prepend(el('strong',String(num)));$('counts').append(field);
  }
}
