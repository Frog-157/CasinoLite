// Build only the public-domain portraits, without a React dependency in the game.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const input = readFileSync('node_modules/@letele/playing-cards/dist/index.esm.js','utf8');
const src = input.slice(input.indexOf('const SvgB1'),input.indexOf('export {'));
function el(tag,props,...kids) {
  if (tag === 'svg') return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="516" height="804" viewBox="-86 -134 172 268" fill="#151a24">'+kids.join('')+'</svg>';
  if (tag === 'rect' && props.width === 239 || tag === 'use' && props.x < -105) return '';
  const attr = Object.entries(props||{}).map(([name,val]) => {
    name = name.replace('xlinkHref','xlink:href').replace(/^(stroke|fill)([A-Z].*)$/,(_,a,b)=>a+'-'+b.toLowerCase());
    val = ({'#000':'#101622','#44F':'#255290','#FC4':'#edb632','red':'#c82334'})[val]??val;
    return name+'="'+val+'"';
  }).join(' ');
  return '<'+tag+' '+attr+'>'+kids.join('')+'</'+tag+'>';
}
mkdirSync('../public/play/court',{recursive:true});
for (const suit of 'SHDC') for (const rank of 'KQJ') {
  const key=suit+rank;
  const svg = runInNewContext(src+'\nSvg'+key+'({})',{React:{createElement:el},_extends:Object.assign},{timeout:1000});
  writeFileSync('../public/play/court/'+key+'.svg',svg);
}
