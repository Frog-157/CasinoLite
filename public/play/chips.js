// All table math here is presentational. Only public, committed stakes and
// results can produce payouts. The dealer matches each hand separately.
const units=[100,25,10,5,2.5];
export const total=chips=>chips.reduce((sum,n)=>sum+n,0);

export function change(amount){
  const result=[];
  if(!Number.isFinite(amount)||amount<0||amount>2000||amount%2.5)
    throw new RangeError('Invalid chip amount');
  for(const denomination of units){
    while(amount>=denomination){
      result.push(denomination);
      amount-=denomination;
    }
  }
  return result;
}

// Preserve the exact chips tapped. Change very tall columns into larger chips
// of equal value, so the top doesn't obscure a card or a label.
export function mixFor(stake,mix=[]){
  if(!Array.isArray(mix)||mix.length>10||!mix.every(v=>units.includes(v)&&v>=5)||total(mix)!==stake)
    return change(stake);
  return [...mix].sort((a,b)=>b-a);
}

export function stakePlan(hands,base,selection=[],settle=false){
  const mix=mixFor(base,selection);
  const piles=[];
  hands.forEach(({stake,profit=0},hand)=>{
    const chips=mixFor(stake,stake===base*2 ? [...mix,...mix] : mix);
    for(const side of ['dealer','player']){
      const destination=!settle||profit===0 ? side : profit>0?'player':'dealer';
      const bonus=settle&&side==='dealer'&&profit>stake?change(profit-stake):[];
      const values=[...chips,...bonus].sort((a,b)=>b-a);
      const counts=new Map();
      piles.push({
        side,hand,destination,amount:total(values),
        chips:values.map(value=>{
          const n=counts.get(value)||0;
          counts.set(value,n+1);
          return {id:[side,hand,value,n].join('-'),value,side,hand,destination};
        })
      });
    }
  });
  return piles;
}

export function regions(w,h){
  const diameter=Math.min(w*.111,h*(h<480?.083:.091),100);
  const shift=Math.min(w*.341,h*.691);
  return {
    diameter,shift,
    dealer:w/2-shift,player:w/2+shift,
    y:h*(w<h?.47:.484),
    tight:h<350,
    centerSpace:2*shift-diameter*2.64,
  };
}

// Mixed denominations fan horizontally. In a split, the left and right
// columns track the corresponding hands even when only one is doubled.
export function spots(piles,area,top=0){
  const d=area.diameter;
  const result=new Map(),split=piles.length===4;
  for(const {chips,hand,side} of piles){
    const values=[...new Set(chips.map(c=>c.value))];
    const n=values.length;
    const scale=split?[1,.94,.68,.59,.57][n]:[1,1,1,.92,.77,.66][n];
    const width=d*scale;
    const step=split?.55*d:
      Math.min(.81*d,(2.46*d-width)/Math.max(1,n-1));
    const offset=split?(hand?1:-1)*d*.62:0;
    const columns=values.map(v=>chips.filter(c=>c.value===v));
    for(const [slot,column] of columns.entries()){
      const depth=width*.055;
      const row=split&&n>2?(slot<2?-.245:.245):0;
      const base=area.y+top+row*d+depth*(column.length-1)/2;
      const spread=split?(n===1||n===3&&slot===2?0:slot%2-.5):slot-(n-1)*.5;
      for(const [level,chip] of column.entries()){
        result.set(chip.id,{
          ...chip, x:area[side]+offset+spread*step+Math.sin(4*level)*width*.008,
          y:base-level*depth+Math.abs(spread)*width*.048,
          z:slot*120+level*width*.095,
          size:width, tilt:.57, roll:Math.sin(3*level+chip.value)*.055+spread*.075,
          height:0, level
        });
      }
    }
  }
  return result;
}
