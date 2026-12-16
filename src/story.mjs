const finite=x=>typeof x==='number'&&Number.isFinite(x);
const fmt=(x,d=1)=>finite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
const signed=x=>finite(x)?(x>0?'+':'')+fmt(x):'—';
const rank=(xs,f,asc=false)=>xs.filter(x=>finite(f(x))).slice().sort((a,b)=>(asc?1:-1)*(f(a)-f(b)));
export const storyTitles={overview:'Schedule luck',injury:'Injury burden',draft:'Draft returns',trades:'Trade outcomes',replay:'No-trade replay',waivers:'Waiver returns'};
export function storyData(m,key){
 const teams=m.standings, name=id=>m.team.get(String(id))?.name||'Team '+id;
 const row=(label,value,detail='',tone='')=>({label,value,detail,tone});
 const section=(title,rows)=>({title,rows:rows.slice(0,5)});
 const extremes=(xs,f,make)=>{const sorted=rank(xs,f);return sorted.length?[make(sorted[0]),...(sorted.length>1?[make(sorted.at(-1))]:[])]:[];};
 if(key==='overview')return {subtitle:'Did the schedule help or hurt?',sections:[
 section('Luckiest / unluckiest',extremes(teams,t=>t.luck,t=>row(t.name,signed(t.luck)+' W',t.wins+'–'+t.losses+' · '+fmt(t.h2hExpected)+' expected wins',t.luck>=0?'good':'bad'))),
 section('Luck index leaderboard',rank(teams,t=>t.luck).map(t=>row(t.name,signed(t.luck)+' W','Actual minus expected wins',t.luck>=0?'good':'bad')))],note:'Expected wins use weekly scores against every other team.'};
 if(key==='injury')return {subtitle:'Who lost the most availability?',sections:[
 section('Estimated points at risk',rank(m.injury?.teams||[],t=>t.burden).map(t=>row(t.name,fmt(t.burden,0)+' pts',t.missed+' unavailable player-weeks','bad'))),
 section('Costliest player injuries',rank(m.injury?.players||[],p=>p.points).slice(0,3).map(p=>row(m.player(p.id).name,fmt(p.points,0)+' pts',name(p.tid)+' · '+p.weeks.length+' weeks','bad')))],note:'Estimated points at risk, not actual points lost. Injury coverage may be incomplete.'};
 if(key==='draft')return {subtitle:'From draft day to the standings',sections:[
 section('Best / worst draft value',extremes(m.drafts,p=>p.valueScore,p=>row(p.label.name,signed(p.valueScore),name(p.rosterId)+' · '+(p.price!=null?'$'+p.price:'Pick '+p.pick),p.valueScore>=0?'good':'bad'))),
 section('Draft starter points',rank(teams,t=>t.draftPts).map(t=>row(t.name,fmt(t.draftPts,0)+' pts',fmt(t.points,0)+' actual pts · H2H #'+t.rank)))],note:'Value score compares same-position capital and observed production. H2H placement excludes playoffs.'};
 if(key==='trades'){
 const sides=m.trades.flatMap(t=>t.sides.map(s=>({...s,trade:t})));
 const make=s=>row(name(s.id),signed(s.replayPoints)+' pts',(s.received.map(p=>m.player(p.playerId).name).join(', ')||'No players received')+' · '+signed(s.replayWins)+' W',s.replayPoints>=0?'good':'bad');
 return {subtitle:'Which deals moved the needle?',sections:[section('Best / worst modeled trades',extremes(sides,s=>s.replayPoints,make)),section('Top realized trade returns',rank(sides,s=>s.net).map(s=>row(name(s.id),signed(s.net)+' pts',(s.received.map(p=>m.player(p.playerId).name).join(', ')||'No players received'),s.net>=0?'good':'bad')))],note:'Modeled trade effects are not additive. Realized returns are received minus sent starter points; picks excluded.'};}
 if(key==='replay')return {subtitle:'What if nobody traded?',sections:[
 section('Biggest changes without trades',extremes(m.replay?.all?.rows||[],t=>t.deltaWins,t=>row(t.name,signed(t.deltaWins)+' W','Actual #'+t.actualRank+' → replay #'+t.rank,t.deltaWins>=0?'good':'bad'))),
 section('Replay standings',rank(m.replay?.all?.rows||[],t=>t.rank,true).map(t=>row('#'+t.rank+' '+t.name,t.wins+'–'+t.losses+(t.ties?'–'+t.ties:''),'Actual #'+t.actualRank+' · '+signed(t.delta)+' pts')))],note:'Deterministic estimate: same schedule and non-trade moves; alternate manager decisions are not modeled.'};
 return {subtitle:'Finding value after draft day',sections:[
 section('Waiver starter points',rank(teams,t=>t.waiverPts).map(t=>row(t.name,fmt(t.waiverPts,0)+' pts',t.waiverCount+' acquisitions · $'+fmt(t.faab,0)+' FAAB'))),
 section('Points per acquisition',rank(teams,t=>t.waiverCount?t.waiverPts/t.waiverCount:null).slice(0,3).map(t=>row(t.name,fmt(t.waiverPts/t.waiverCount)+' pts',t.waiverCount+' acquisitions')))],note:'Actual credited starter production, not replacement-adjusted value.'};
}
export function storyCanvas(m,key){
 const c=document.createElement('canvas');c.width=1080;c.height=1920;const g=c.getContext('2d'),d=storyData(m,key);
 const bg=g.createLinearGradient(0,0,1080,1920);bg.addColorStop(0,'#12263a');bg.addColorStop(1,'#071b26');g.fillStyle=bg;g.fillRect(0,0,1080,1920);
 function text(s,x,y,size,color='#f4faf9',weight=600,max=940,align='left'){
  g.font=weight+' '+size+'px system-ui, sans-serif';g.fillStyle=color;g.textAlign=align;let v=String(s??'');if(g.measureText(v).width>max){while(v.length&&g.measureText(v+'…').width>max)v=v.slice(0,-1);v+='…';}g.fillText(v,x,y);
 }
 const box=(x,y,w,h)=>{g.fillStyle='#183448';g.beginPath();g.roundRect(x,y,w,h,22);g.fill();};
 text('SLEEPER REPLAY  /  '+m.league.season,70,210,30,'#68e0c4',800);
 text(m.league.name,70,264,36,'#b8d0db',600);
 text(storyTitles[key],70,350,68,'#ffffff',800);
 text(d.subtitle,70,405,32,'#b8d0db',500);
 let y=465;
 if(!m.completedWeeks.length){text('No completed regular-season weeks yet.',70,y+60,34);}
 else for(const sec of d.sections){
  text(sec.title.toUpperCase(),70,y+28,27,'#68e0c4',800);y+=48;
  if(!sec.rows.length){text('No available data',90,y+45,30,'#b8d0db');y+=85;}
  for(const r of sec.rows){box(70,y,940,105);text(r.label,92,y+39,34,'#ffffff',700,570);text(r.value,988,y+39,34,r.tone==='good'?'#68e0c4':r.tone==='bad'?'#ff9c9c':'#ffffff',800,290,'right');text(r.detail,92,y+78,26,'#b8d0db',500,890);y+=115;}
  y+=24;
 }
 const words=d.note.split(' ');let line='',ny=1590;g.font='500 26px system-ui, sans-serif';for(const w of words){if(g.measureText(line+' '+w).width>940){text(line,70,ny,26,'#b8d0db',500);ny+=34;line=w;}else line+=(line?' ':'')+w;}if(line)text(line,70,ny,26,'#b8d0db',500);
 text('sleeperreplay.vercel.app',70,1740,29,'#68e0c4',700);text('REGULAR SEASON'+(m.completedWeeks.length?' · W'+m.completedWeeks[0]+'–'+m.completedWeeks.at(-1):''),1010,1740,24,'#b8d0db',600,460,'right');
 return c;
}
export function openStoryExport(m,initial){
 const dialog=document.createElement('dialog');dialog.style.cssText='width:min(94vw,460px);max-height:92dvh;border:0;border-radius:16px;padding:16px;overflow:auto;color:#12263a;background:white;';
 const heading=document.createElement('h2');heading.textContent='Share a story';dialog.append(heading);
 const select=document.createElement('select');select.setAttribute('aria-label','Story category');select.style.cssText='width:100%;padding:10px;margin:8px 0;';for(const [k,v] of Object.entries(storyTitles))select.add(new Option(v,k));select.value=initial;dialog.append(select);
 const preview=document.createElement('div');dialog.append(preview);
 const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;';dialog.append(actions);
 const button=(label,fn)=>{const b=document.createElement('button');b.className='small-button';b.textContent=label;b.onclick=fn;actions.append(b);return b;};
 let canvas,blob=null,version=0;const status=document.createElement('p');status.setAttribute('role','status');
 const filename=()=> 'sleeperreplay-'+m.league.season+'-'+select.value+'.png';
 const save=button('Save PNG',()=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename();a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);});
 const share=button('Share image',async()=>{if(!blob)return;try{await navigator.share({files:[new File([blob],filename(),{type:'image/png'})]});}catch(e){if(e.name!=='AbortError')status.textContent='Sharing unavailable. Save the PNG instead.';}});
 button('Close',()=>dialog.close());dialog.append(status);
 function render(){const v=++version;blob=null;save.disabled=true;share.hidden=true;canvas=storyCanvas(m,select.value);canvas.style.cssText='display:block;width:auto;max-width:100%;max-height:55dvh;margin:auto;border-radius:10px;';preview.replaceChildren(canvas);canvas.toBlob(b=>{if(v!==version)return;blob=b;save.disabled=!b;share.hidden=!(b&&navigator.canShare?.({files:[new File([b],filename(),{type:'image/png'})]}));},'image/png');}
 select.onchange=render;dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();render();
}
