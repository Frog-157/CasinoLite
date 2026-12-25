// Presentation is driven by settled net profit, independently of the shoe.
export function awardFor(result){
  if(!result || result.net<=0)return null;
  const [first,second]=result.results;
  if(second){
    if(first.profit>0 && second.profit>0)return {title:'Both win!',detail:'Split hands',special:true,effect:'pair'};
    return {title:'You win!',detail:first.label+' / '+second.label,special:false};
  }
  if(first.label==='Blackjack')return {title:'Blackjack!',detail:'Pays 3 to 2',special:true,effect:'natural'};
  if(first.total===21)return {title:'You win!',detail:'21',special:true};
  return {title:'You win!',detail:result.dealer>21?'Dealer busts':'',special:false};
}

// The preview has its own cards and balance and never enters hand history.
export function sampleWin(){
  return {
    phase:'settled',preview:true,hidden:false,active:0,cash:1037.5,bet:25,
    dealerScore:{total:19,soft:false},dealer:[{id:'demo-d1',rank:'10',suit:'C'},{id:'demo-d2',rank:'9',suit:'D'}],
    hands:[{cards:[{id:'demo-p1',rank:'A',suit:'S'},{id:'demo-p2',rank:'K',suit:'H'}],
      score:{total:21,soft:true},closed:true,stake:25,profit:37.5}],
    result:{dealer:19,dealerBJ:false,stake:25,net:37.5,
      results:[{total:21,profit:37.5,label:'Blackjack',stake:25}]}
  };
}
export function countUp(finalBalance,profit,progress){
  const t=Math.max(0,Math.min(1,progress));
  return finalBalance-profit+Math.floor(profit*2*t)/2;
}
