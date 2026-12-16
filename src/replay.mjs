import {num} from './analysis.mjs';
const sum=(xs,fn=x=>x)=>xs.reduce((s,x)=>s+fn(x),0);
const median=xs=>{const a=xs.slice().sort((x,y)=>x-y);return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:0;};
const score=m=>num(m.custom_points)??num(m.points);
const bench=new Set(['BN','IR','TAXI']);
const allow={FLEX:['RB','WR','TE'],SUPER_FLEX:['QB','RB','WR','TE'],REC_FLEX:['WR','TE'],WRRB_FLEX:['WR','RB'],IDP_FLEX:['DL','DE','DT','LB','DB','CB','S'],DL:['DL','DE','DT'],DB:['DB','CB','S']};
export const eligible=(slot,positions)=>positions.some(p=>(allow[slot]||[slot]).includes(p));

// Greedy weighted matching: each player has a single projected score; augmenting
// paths assign the highest projected eligible group without wasting a FLEX slot.
export function chooseLineup(ids,slots,positions,project,preferred=new Set()) {
  const sorted=[...new Set(ids)].sort((a,b)=>project(b)-project(a)||Number(preferred.has(b))-Number(preferred.has(a))||a.localeCompare(b));
  const assigned=Array(slots.length).fill(null);
  const place=(id,seen)=>{
    for(let i=0;i<slots.length;i++) {
      if(seen.has(i)||!eligible(slots[i],positions(id)))continue;
      seen.add(i);
      if(assigned[i]===null||place(assigned[i],seen)){assigned[i]=id;return true;}
    }
    return false;
  };
  for(const id of sorted)if(project(id)>=0)place(id,new Set());
  return assigned.filter(Boolean);
}
function weekScores(rows){
  const map=new Map();
  for(const m of rows){
    for(const [id,v] of Object.entries(m.players_points||{}))if(id!=='0'&&num(v)!==null)map.set(id,Number(v));
    (m.starters||[]).forEach((p,i)=>{if(p!=='0'&&num(m.starters_points?.[i])!==null)map.set(String(p),Number(m.starters_points[i]));});
  }
  return map;
}
function snapshots(rows){
  const own=new Map();
  for(const m of rows)for(const p of [...(m.players||[]),...(m.starters||[]),...Object.keys(m.players_points||{})])if(String(p)!=='0')own.set(String(p),String(m.roster_id));
  return own;
}
function playerPositions(data,model,id){
  const p=data.players[id]||{};
  return [...new Set([...(p.fantasy_positions||[]),model.player(id).pos].filter(Boolean))];
}
export function makeReplay(data,model){
  const ts=model.trades.slice().sort((a,b)=>b.week-a.week||b.time-a.time);
  const slots=(data.league.roster_positions||[]).filter(s=>!bench.has(s));
  if(!slots.length||!model.completedWeeks.length)return null;
  const positions=id=>playerPositions(data,model,id);
  const frames=[],hist=new Map();
  for(const {week,rows} of data.weeks.slice().sort((a,b)=>a.week-b.week)){
    const games=rows.filter(m=>score(m)!==null&&model.team.has(String(m.roster_id)));
    if(!games.length)continue;
    const points=weekScores(games),owners=snapshots(games);
    const past=new Map([...hist].map(([id,x])=>[id,sum(x.slice(-4))/Math.min(4,x.length)]));
    const posAvg=new Map();for(const [id,v] of past)for(const p of positions(id)){if(!posAvg.has(p))posAvg.set(p,[]);posAvg.get(p).push(v);}
    const project=id=>past.get(id)??median((positions(id).flatMap(p=>posAvg.get(p)||[])));
    const byOwner=o=>{const m=new Map();for(const [id,t] of o){if(!m.has(t))m.set(t,[]);m.get(t).push(id);}return m;};
    const actual=byOwner(owners);
    const lineup=(id,arr,starter)=>chooseLineup((arr||[]).filter(p=>points.has(p)),slots,positions,project,new Set((starter||[]).map(String)));
    const base=new Map(games.map(m=>[String(m.roster_id),sum(lineup(String(m.roster_id),actual.get(String(m.roster_id)),m.starters),p=>points.get(p))]));
    frames.push({week,games,points,owners,actual,byOwner,lineup,base});
    for(const [id,v] of points){if(!hist.has(id))hist.set(id,[]);hist.get(id).push(v);}
  }
  const run=removed=>{
    const teams=new Map(model.standings.map(t=>[t.id,{id:t.id,name:t.name,actualWins:t.actual,actualRecord:[t.wins,t.losses,t.ties],wins:0,losses:0,ties:0,points:0,delta:0,changedWeeks:0,flips:[]} ]));
    let reversed=0,unknown=0;
    for(const f of frames){
      const own=new Map(f.owners);
      for(const t of ts){
        if(!removed.has(t.id)||t.week>f.week)continue;
        for(const side of t.sides)for(const id of side.sent){
          const destination=t.sides.find(other=>other.received.some(e=>e.playerId===id));
          if(destination&&own.get(id)===destination.id){own.set(id,side.id);reversed++;if(!f.points.has(id))unknown++;}
        }
      }
      const now=f.byOwner(own),adjusted=new Map(),groups=new Map();
      for(const m of f.games){
        const id=String(m.roster_id),t=teams.get(id);const a=f.actual.get(id)||[],b=now.get(id)||[];
        const changed=a.length!==b.length||a.some(p=>own.get(p)!==id);
        let delta=0;
        if(changed){t.changedWeeks++;delta=sum(f.lineup(id,b,m.starters),p=>f.points.get(p))-f.base.get(id);}
        adjusted.set(id,score(m)+delta);t.points+=score(m)+delta;t.delta+=delta;
        if(m.matchup_id!=null){if(!groups.has(m.matchup_id))groups.set(m.matchup_id,[]);groups.get(m.matchup_id).push(m);}
      }
      for(const pair of groups.values())if(pair.length===2){
        for(const m of pair){const id=String(m.roster_id),opp=pair.find(x=>x!==m),other=String(opp.roster_id),t=teams.get(id);
          const d=adjusted.get(id)-adjusted.get(other),ad=score(m)-score(opp),res=d>1e-8?1:d<-1e-8?0:.5,ar=ad>0?1:ad<0?0:.5;
          if(res===1)t.wins++;else if(res===0)t.losses++;else t.ties++;
          if(res!==ar)t.flips.push({week:f.week,from:ar,to:res,opponent:other,actual:score(m),replay:adjusted.get(id),opponentReplay:adjusted.get(other)});
        }
      }
    }
    const rows=[...teams.values()];for(const t of rows){t.deltaWins=t.wins+t.ties*.5-t.actualWins;t.actualRank=model.team.get(t.id).rank;}
    rows.sort((a,b)=>((b.wins+.5*b.ties)/(b.wins+b.losses+b.ties||1))-((a.wins+.5*a.ties)/(a.wins+a.losses+a.ties||1))||b.points-a.points||a.id.localeCompare(b.id));
    rows.forEach((t,i)=>t.rank=i+1);
    return {rows,unknown,reversed,flips:sum(rows,t=>t.flips.length)/2};
  };
  const all=run(new Set(ts.map(t=>t.id))),individual=new Map();
  for(const t of ts){const r=run(new Set([t.id]));individual.set(t.id,r);for(const s of t.sides){const row=r.rows.find(x=>x.id===s.id);s.replayPoints=row?-row.delta:null;s.replayWins=row?-row.deltaWins:null;s.replayWeeks=row?.changedWeeks||0;}}
  return {all,individual};
}
function normalize(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');}
export async function loadInjuryData(season){
  if(!/^20\d\d$/.test(String(season)))return null;
  try{const res=await fetch(new URL('../data/injuries-'+season+'.json.gz',import.meta.url),{signal:AbortSignal.timeout(10000)});if(!res.ok)return null;const bytes=new Uint8Array(await res.arrayBuffer());const raw=bytes[0]===31&&bytes[1]===139?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json():JSON.parse(new TextDecoder().decode(bytes));return raw?.weeks?raw:null;}catch{return null;}
}
export function injuryLuck(data,model,injuries){
  if(!injuries)return null;
  const hits=new Map(),healthy=new Map(),asset=new Map();
  const lookup=(id,w)=>{
    const p=data.players[id]||{},records=injuries.weeks[String(w)]||{};
    return records.sleeper?.[id]||records.gsis?.[p.gsis_id]||records.names?.[normalize(model.player(id).name)+'|'+model.player(id).pos]||null;
  };
  const injuryRows=[];
  for(const {week,rows} of data.weeks){if(!injuries.weeks[String(week)])continue;
    const owned=snapshots(rows),pts=weekScores(rows),started=new Set(rows.flatMap(r=>(r.starters||[]).map(String)));
    for(const [id,tid] of owned){
      const injury=lookup(id,week),v=pts.get(id);
      const d=asset.get(tid+':'+id)||{id,tid,weeks:[],reasons:new Set(),points:0,estimatedWeeks:0};
      if(injury&&(!(v>0))){d.weeks.push(week);d.reasons.add(injury);asset.set(tid+':'+id,d);}
      else if(v!==undefined){const z=healthy.get(id)||{scores:[],starts:0};z.scores.push(v);if(started.has(id))z.starts++;healthy.set(id,z);}
    }
  }
  for(const r of asset.values()){
    const h=healthy.get(r.id);const valuable=h?.scores.length>=2;
    r.healthyAvg=valuable?sum(h.scores)/h.scores.length:null;r.startShare=valuable?h.starts/h.scores.length:null;
    r.points=valuable?Math.max(0,r.healthyAvg)*r.startShare*r.weeks.length:null;r.estimatedWeeks=valuable?r.weeks.length:0;
    r.reasons=[...r.reasons];injuryRows.push(r);
  }
  const teams=model.standings.map(t=>{const rows=injuryRows.filter(r=>r.tid===t.id);return {id:t.id,name:t.name,missed:sum(rows,r=>r.weeks.length),burden:sum(rows,r=>r.points??0),estimatedWeeks:sum(rows,r=>r.estimatedWeeks),players:rows.length};});
  injuryRows.sort((a,b)=>(b.points??-1)-(a.points??-1)||b.weeks.length-a.weeks.length);
  teams.sort((a,b)=>b.burden-a.burden||b.missed-a.missed);
  return {teams,players:injuryRows,coverage:injuries.coverage,sourceWeek:injuries.sourceWeek,generated:injuries.generated};
}
