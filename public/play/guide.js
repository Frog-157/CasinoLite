// Practice reads only the active player's cards and the dealer's visible card.
function value(c){return c.rank==='A'?11:Number(c.rank)||10}
export function advice(state){
  if(state.phase!=='turn'||!state.moves?.length)return null;
  const hand=state.hands[state.active],{total:n,soft}=hand.score;
  const up=value(state.dealer[0]),pair=value(hand.cards[0]);
  const can=move=>state.moves.includes(move);
  const hint=(action,why)=>({action,why});
  const double=(reason,otherwise='Hit')=>can('double')?hint('Double',reason):
    hint(otherwise,'Doubling needs two cards and a matching stake. '+otherwise+' with this hand instead.');
  if(can('split')&&(
    pair===11||pair===8||pair===9&&up!==7&&up<=9||
    pair===7&&up<=7||pair===6&&up<=6||pair===4&&[5,6].includes(up)||pair<=3&&up<=7
  ))return hint('Split',pair===11?'Each ace gets a fresh card and a chance to make 21.':
    pair===8?'Two eights start two hands from 8 instead of a hard 16.':
    'This pair plays well as two hands against the dealer’s '+up+'. Each gets its own bet.');
  if(soft){
    if(n>=19)return hint('Stand','A soft '+n+' is already strong against this upcard.');
    if(n===18&&up>=9)return hint('Hit','Against a strong upcard, try to improve 18. Your ace can drop to 1.');
    if(up<=6&&up>=(n>=17?3:n>=15?4:5))return double('Your ace protects you on the final draw against a low upcard.',n===18?'Stand':'Hit');
    if(n===18)return hint('Stand','Your 18 is strong here. Another card could weaken it.');
    return hint('Hit','You can draw safely. The ace can switch from 11 to 1.');
  }
  if(n>=17)return hint('Stand','You have a hard '+n+'. Most card values would take you over 21.');
  if((n===11&&up<=10)||(n===10&&up<=9)||(n===9&&up>=3&&up<=6))
    return double('A strong starting total against this upcard. Match your bet for one final card.');
  if((n>=13&&up<=6)||(n===12&&up>=4&&up<=6))return hint('Stand','The dealer must draw below 17. Let the dealer risk a bust against this upcard.');
  return hint('Hit',n<=11?'Your next card cannot take you over 21.':'The dealer’s upcard makes standing risky. Try to improve your '+n+'.');
}

export function explain(result,hand){
  const d=result.dealer;
  if(hand.total>21)return 'You went over 21. A bust loses immediately.';
  if(result.dealerBJ)return hand.label==='Push'?'Both opening hands were blackjack. Your bet came back.':'The dealer opened with blackjack.';
  if(hand.label==='Blackjack')return 'Your first two cards made 21. Blackjack pays 3 to 2.';
  if(d>21)return 'The dealer went over 21. Your hand stayed in play.';
  if(d===hand.total)return 'Both hands finished on '+d+'. A push returns your stake.';
  return 'The dealer stands on '+d+'. Your '+hand.total+' is '+(hand.total>d?'higher. You win.':'lower. The dealer wins.');
}

const card=(id,rank,suit)=>({id,rank,suit});
// Public sample cards. The tutorial has no request path to the live table.
export function lesson(step){
  const inPlay=step>=2,hit=step>=3,reveal=step>=4,draw=step>=5,done=step>=6;
  const cards=[card('t0','7','H'),card('t1','5','C')];
  if(hit)cards.push(card('t2','7','D'));
  const dealer=[card('d0','K','C'),reveal?card('d1','6','H'):{id:'d1'}];
  if(draw)dealer.push(card('d2','8','S'));
  return {
    phase:done?'settled':inPlay?'turn':'ready',hidden:!reveal,active:0,cash:done?1025:inPlay?975:1000,
    dealer:inPlay?dealer:[],dealerScore:{total:draw?24:reveal?16:10,soft:false},
    hands:inPlay?[{cards,score:{total:hit?19:12,soft:false},stake:25,closed:reveal,profit:done?25:0}]:[],
    bet:step?25:0,result:done?{dealer:24,dealerBJ:false,stake:25,net:25,results:[{total:19,label:'Win',stake:25,profit:25}]}:null
  };
}
export const prompts=[
  '1 / 4   ·   Tap the $25 chip to place a practice bet.',
  '2 / 4   ·   The dealer matched your chips. Tap Deal.',
  '3 / 4   ·   You have 12 against a king. Tap Hit for one more card.',
  '4 / 4   ·   You have 19. Tap Stand to end your turn.',
  'The dealer has 16 and must draw below 17.',
  '24 is a bust. The dealer pays you an extra $25.',
  'You won $25. Your own chips and the dealer’s chips came back to you.'
];
