const finite=x=>typeof x==='number'&&Number.isFinite(x);
const fmt=(x,d=1)=>finite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
const signed=x=>finite(x)?(x>0?'+':'')+fmt(x):'—';
const rank=(xs,f,asc=false)=>xs.filter(x=>finite(f(x))).slice().sort((a,b)=>(asc?1:-1)*(f(a)-f(b)));
export const storyTitles={overview:'Schedule luck',injury:'Injury burden',draft:'Draft returns',trades:'Trade outcomes',replay:'No-trade replay',waivers:'Waiver returns'};
export function storyData(m,key,id){
 const teams=m.standings, t=teams.find(x=>x.id===id);
 const row=(label,value,detail='',tone='')=>({label,value,detail,tone});
 const section=(title,rows)=>({title,rows:rows.slice(0,3)});
 const mean=(xs,f)=>{const a=xs.map(f).filter(finite);return a.length?a.reduce((s,x)=>s+x,0)/a.length:null;};
 const total=(xs,f)=>xs.reduce((s,x)=>s+(finite(f(x))?f(x):0),0);
 const tone=x=>x>0?'good':x<0?'bad':'';
 const record=x=>x.wins+'–'+x.losses+(x.ties?'–'+x.ties:'');
 const comparison=(xs,f,unit,asc=false)=>{const a=rank(xs,f,asc),me=a.find(x=>x.id===id),best=a[0],worst=a.at(-1);const labels={'luck index':['Luckiest','Unluckiest'],'estimated injury burden':['Lowest injury burden','Highest injury burden'],'draft starter points':['Most draft points','Fewest draft points'],'estimated trade lineup points':['Highest lineup impact','Lowest lineup impact'],'estimated wins from trades':['Highest estimated win impact','Lowest estimated win impact'],'waiver starter points':['Most waiver points','Fewest waiver points']};const [hi,lo]=labels[unit]||['Highest','Lowest'];const suffix=unit==='luck index'||unit==='estimated wins from trades'?' W':' pts';const extreme=(x,label)=>row(x.id===id?'You · '+x.name:x.name,fmt(f(x))+suffix,label);return section('League comparison',me?[row('Your league rank','#'+(1+a.filter(x=>asc?f(x)<f(me):f(x)>f(me)).length)+' / '+a.length,'Ranked by '+unit),extreme(best,hi),extreme(worst,lo)]:[]);};
 const extremes=(xs,f,make)=>{const a=rank(xs,f);return a.length?[make(a[0],'Best'),...(a.length>1?[make(a.at(-1),'Worst')]:[])]:[];};
 if(!t)return {subtitle:'No team matched this username',sections:[],note:'Choose a team in the dashboard to export its story.'};
 const out=(subtitle,personal,compare,highlights,note)=>({subtitle,sections:[section('Your season',personal),compare,section('Your highlights',highlights)].filter(x=>x.rows.length),note});
 if(key==='overview')return out('How much did your schedule matter?',[
 row('Your luck index',signed(t.luck)+' W','Actual minus expected wins',tone(t.luck)),row('Actual record',record(t),fmt(t.h2hExpected)+' expected H2H wins')],comparison(teams,x=>x.luck,'luck index'),[row('Close games',t.closeWins+'–'+t.closeLosses,'Wins and losses by 5 points or less')],'Expected wins compare weekly scores against all other teams.');
 if(key==='injury'){
 const a=m.injury?.teams||[], me=a.find(x=>x.id===id),players=rank((m.injury?.players||[]).filter(x=>x.tid===id),x=>x.points);
 return out('How much did injuries cost you?',me?[row('Estimated points at risk',fmt(me.burden,0)+' pts',me.missed+' reported unavailable player-weeks','bad')]:[],comparison(a,x=>x.burden,'estimated injury burden',true),players.slice(0,2).map(p=>row(m.player(p.id).name,fmt(p.points,0)+' pts',p.weeks.length+' unavailable weeks','bad')),'Estimated points at risk, not actual points lost. Injury coverage may be incomplete.');}
 if(key==='draft')return out('How did your draft pay off?',[
 row('Draft starter points',fmt(t.draftPts,0)+' pts','Credited to your original draft'),row('Actual team points',fmt(t.points,0)+' pts','H2H placement #'+t.rank)],comparison(teams,x=>x.draftPts,'draft starter points'),extremes(m.drafts.filter(x=>x.rosterId===id),x=>x.valueScore,(p,label)=>row(p.label.name,signed(p.valueScore),label+' value · '+(p.price!=null?'$'+p.price:'Pick '+p.pick),tone(p.valueScore))),'Draft value compares same-position capital and observed production. Placement excludes playoffs.');
 if(key==='trades'){
 const mine=m.trades.flatMap(x=>x.sides).filter(x=>x.id===id),a=m.replay?.all?.rows||[],me=a.find(x=>x.id===id);
 return out('Did your deals improve your lineup?',me?[row('Estimated lineup points gained',signed(-me.delta)+' pts',mine.length+' completed trade participations',tone(-me.delta)),row('Estimated wins gained',signed(-me.deltaWins)+' W','Actual #'+me.actualRank+' vs no trades #'+me.rank,tone(-me.deltaWins))]:[],comparison(a,x=>-x.delta,'estimated trade lineup points'),extremes(mine,x=>x.replayPoints,(x,label)=>row(x.received.map(p=>m.player(p.playerId).name).join(', ')||'No players received',signed(x.replayPoints)+' pts',label+' modeled deal · '+signed(x.replayWins)+' W',tone(x.replayPoints))),'Position-aware replay with legal replacement starters. Individual trade effects are not additive; picks are not valued.');}
 if(key==='replay'){
 const a=m.replay?.all?.rows||[],me=a.find(x=>x.id===id);
 return out('What if you never traded?',me?[row('Actual finish','#'+me.actualRank,record(t)+' actual record'),row('Without any league trades','#'+me.rank,record(me)+' replay record'),row('Estimated wins from trades',signed(-me.deltaWins)+' W',signed(-me.delta)+' modeled points',tone(-me.deltaWins))]:[],comparison(a,x=>-x.deltaWins,'estimated wins from trades'),[],'Deterministic league-wide no-trade scenario. Same schedule and non-trade moves; alternate manager decisions are not modeled.');}
 return out('How well did you work the wire?',[
 row('Waiver starter points',fmt(t.waiverPts,0)+' pts',t.waiverCount+' successful acquisitions'),row('FAAB spent','$'+fmt(t.faab,0),t.waiverCount?fmt(t.waiverPts/t.waiverCount)+' points per acquisition':'No acquisitions')],comparison(teams,x=>x.waiverPts,'waiver starter points'),rank(m.waivers.filter(x=>x.teamId===id).flatMap(x=>x.adds),x=>x.pts).slice(0,2).map(x=>row(m.player(x.playerId).name,fmt(x.pts,0)+' pts',x.starts+' credited starts')),'Actual credited starter production, not replacement-adjusted value.');
}
export function storyCanvas(m,key,id){
 const c=document.createElement('canvas');c.width=1080;c.height=1920;const g=c.getContext('2d'),d=storyData(m,key,id);
 const bg=g.createLinearGradient(0,0,1080,1920);bg.addColorStop(0,'#12263a');bg.addColorStop(1,'#071b26');g.fillStyle=bg;g.fillRect(0,0,1080,1920);
 function text(s,x,y,size,color='#f4faf9',weight=600,max=940,align='left'){
  g.font=weight+' '+size+'px system-ui, sans-serif';g.fillStyle=color;g.textAlign=align;let v=String(s??'');if(g.measureText(v).width>max){while(v.length&&g.measureText(v+'…').width>max)v=v.slice(0,-1);v+='…';}g.fillText(v,x,y);
 }
 const box=(x,y,w,h)=>{g.fillStyle='#183448';g.beginPath();g.roundRect(x,y,w,h,22);g.fill();};
 text('SLEEPER REPLAY  /  '+m.league.season,70,210,30,'#68e0c4',800);
 text((m.team.get(id)?.name||'No team selected')+' · '+m.league.name,70,264,36,'#b8d0db',600);
 text(storyTitles[key],70,350,68,'#ffffff',800);
 text(d.subtitle,70,405,32,'#b8d0db',500);
 let y=450;
 if(!m.completedWeeks.length){text('No completed regular-season weeks yet.',70,y+60,34);}
 else for(const sec of d.sections){
  text(sec.title.toUpperCase(),70,y+24,25,'#68e0c4',800);y+=38;
  if(!sec.rows.length){text('No available data',90,y+45,30,'#b8d0db');y+=85;}
  for(const r of sec.rows){box(70,y,940,88);text(r.label,92,y+34,31,'#ffffff',700,570);text(r.value,988,y+39,34,r.tone==='good'?'#68e0c4':r.tone==='bad'?'#ff9c9c':'#ffffff',800,290,'right');text(r.detail,92,y+66,24,'#b8d0db',500,890);y+=96;}
  y+=15;
 }
 const words=d.note.split(' ');let line='',ny=1570;g.font='500 26px system-ui, sans-serif';for(const w of words){if(g.measureText(line+' '+w).width>940){text(line,70,ny,26,'#b8d0db',500);ny+=34;line=w;}else line+=(line?' ':'')+w;}if(line)text(line,70,ny,26,'#b8d0db',500);
 text('sleeperreplay.vercel.app',70,1740,29,'#68e0c4',700);text('REGULAR SEASON'+(m.completedWeeks.length?' · W'+m.completedWeeks[0]+'–'+m.completedWeeks.at(-1):''),1010,1740,24,'#b8d0db',600,460,'right');
 return c;
}
export function openStoryExport(m,initial,id){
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
 function render(){const v=++version;blob=null;save.disabled=true;share.hidden=true;canvas=storyCanvas(m,select.value,id);canvas.style.cssText='display:block;width:auto;max-width:100%;max-height:55dvh;margin:auto;border-radius:10px;';preview.replaceChildren(canvas);canvas.toBlob(b=>{if(v!==version)return;blob=b;save.disabled=!b;share.hidden=!(b&&navigator.canShare?.({files:[new File([b],filename(),{type:'image/png'})]}));},'image/png');}
 select.onchange=render;dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();render();
}
