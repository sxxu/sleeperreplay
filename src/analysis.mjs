export const num = v => Number.isFinite(Number(v)) && v != null && v !== '' ? Number(v) : null;
const n = v => num(v) ?? 0;
const key = (r, p) => String(r) + ':' + String(p);
const timeOf = t => n(t.status_updated || t.created);
const gameScore = m => num(m.custom_points) ?? num(m.points);
const ordered = (a,b) => b.points - a.points || a.id.localeCompare(b.id);
const unique = xs => [...new Set(xs)];

function averageRanks(rows, score) {
  const sorted = rows.filter(r => num(score(r)) !== null).slice().sort((a,b) => score(b)-score(a));
  const rank = new Map();
  for (let i=0; i<sorted.length;) {
    let j=i+1;
    while (j<sorted.length && score(sorted[j])===score(sorted[i])) j++;
    for (let k=i;k<j;k++) rank.set(sorted[k], (i+1+j)/2);
    i=j;
  }
  return rank;
}

export function analyze(data) {
  const {league, rosters, users, weeks, transactions, drafts, players} = data;
  const owner = new Map(users.map(u => [String(u.user_id),u]));
  const team = new Map(rosters.map(r => {
    const u=owner.get(String(r.owner_id)) || {};
    const id=String(r.roster_id);
    return [id, {id, ownerId:String(r.owner_id), name:u.metadata?.team_name || u.display_name || 'Team '+id,
      manager:u.display_name || 'Unknown manager', avatar:u.avatar || null, roster:r,
      wins:0, losses:0, ties:0, expected:0, h2hExpected:0, medianWins:0, medianLosses:0,
      allPlayWins:0, allPlayGames:0, points:0, against:0, games:0, weeks:0,
      draftPts:0, tradePts:0, waiverPts:0, inheritedPts:0, unattributedPts:0, starts:0,
      draftPicks:0, tradeCount:0, waiverCount:0, faab:0, history:[]}];
  }));
  const metadata = new Map();
  for (const d of drafts) for (const p of d.picks) if(p.player_id) metadata.set(String(p.player_id), p.metadata || {});
  const player = id => {
    const p=players[id] || {}, m=metadata.get(String(id)) || {};
    return {id:String(id),name:p.full_name || [p.first_name,p.last_name].filter(Boolean).join(' ') ||
      [m.first_name,m.last_name].filter(Boolean).join(' ') || (p.position==='DEF' ? p.team : '') || String(id),
      pos:p.position || m.position || (/^[A-Z]{2,3}$/.test(String(id))?'DEF':'?'),
      team:p.team || m.team || ''};
  };

  // Acquisition events are assigned to the latest qualifying inbound event for the observed roster.
  // Matchup starter/owner snapshots are the authority; we never credit unstarted bench points.
  const events = new Map(), draftRows=[], allTrades=[], waivers=[];
  function addEvent(e) {
    const k=key(e.rosterId,e.playerId);
    if (!events.has(k)) events.set(k,[]);
    events.get(k).push(e);
    return e;
  }
  const draftStart = data.state?.season === league.season ? Date.parse(data.state?.season_start_date || '') : NaN;
  for (const d of drafts.slice().sort((a,b)=>n(a.start_time)-n(b.start_time))) {
    const draftWeek = Number.isFinite(draftStart) ? Math.max(1, 1+Math.floor((n(d.start_time)-draftStart)/604800000)):1;
    for (const p of d.picks) {
      if (!p.player_id || !p.roster_id) continue;
      const rosterId=String(p.roster_id), t=team.get(rosterId);
      if (!t) continue;
      const price=num(p.metadata?.amount);
      const event=addEvent({kind:'draft',playerId:String(p.player_id),rosterId,week:draftWeek,time:n(d.last_picked||d.start_time),pts:0,starts:0});
      const row={...event, event, draftId:d.draft_id, draftType:d.type, pick:n(p.pick_no), round:n(p.round), price, label:player(p.player_id), observedPoints:null, observedWeeks:0, rankGain:null};
      draftRows.push(row);t.draftPicks++;
    }
  }
  const txs = [...new Map(transactions.filter(t=>t.status==='complete').map(t=>[String(t.transaction_id),t])).values()].sort((a,b)=>timeOf(a)-timeOf(b));
  for (const tx of txs) {
    const week=Math.max(1,n(tx.leg ?? tx.sourceWeek));
    const adds=Object.entries(tx.adds||{}), drops=Object.entries(tx.drops||{});
    const kind=tx.type==='trade'?'trade':tx.type==='waiver'||tx.type==='free_agent'?'waiver':'other';
    const incoming=adds.map(([p,r])=>addEvent({kind,playerId:String(p),rosterId:String(r),week,time:timeOf(tx),txId:tx.transaction_id,pts:0,starts:0}));
    const participants=unique([...adds.map(a=>String(a[1])),...drops.map(a=>String(a[1])),...(tx.roster_ids||[]).map(String)]);
    if(kind==='trade') {
      const sides=participants.map(id=>{
        const received=incoming.filter(e=>e.rosterId===id);
        const sent=drops.filter(a=>String(a[1])===id).map(a=>String(a[0]));
        // Pair sent player only with the inbound event at this same transaction.
        const outgoing=incoming.filter(e=>sent.includes(e.playerId)&&e.rosterId!==id);
        return {id,received,sent,outgoing,draftPicks:(tx.draft_picks||[]).filter(p=>String(p.owner_id)===id || String(p.previous_owner_id)===id)};
      });
      for (const s of sides) if(team.has(s.id)) team.get(s.id).tradeCount++;
      allTrades.push({id:tx.transaction_id,time:timeOf(tx),week,sides,picks:tx.draft_picks||[],budget:tx.waiver_budget||[]});
    } else if(kind==='waiver'&&adds.length) {
      for (const id of unique(adds.map(a=>String(a[1])))) {
        const bid=tx.type==='waiver'?n(tx.settings?.waiver_bid):0;
        const t=team.get(id);
        if(t){t.waiverCount++;t.faab+=bid;}
        waivers.push({id:tx.transaction_id+':'+id,teamId:id,time:timeOf(tx),week,type:tx.type,bid,
          adds:incoming.filter(e=>e.rosterId===id), drops:drops.filter(a=>String(a[1])===id).map(a=>String(a[0]))});
      }
    }
  }
  for(const es of events.values()) es.sort((a,b)=>a.week-b.week||a.time-b.time);
  const observed = new Map(), playerWeeks = new Map();
  const completedWeeks=[];
  for (const {week, rows} of weeks.slice().sort((a,b)=>a.week-b.week)) {
    const games=rows.filter(m=>team.has(String(m.roster_id))&&gameScore(m)!==null).map(m=>({...m,id:String(m.roster_id),score:gameScore(m)}));
    if (!games.length) continue;
    completedWeeks.push(week);
    const groups=new Map(), scores=games.map(g=>g.score).sort((a,b)=>a-b);
    const median=(scores[Math.floor((scores.length-1)/2)]+scores[Math.ceil((scores.length-1)/2)])/2;
    for(const m of games) {
      if(m.matchup_id!=null){if(!groups.has(m.matchup_id))groups.set(m.matchup_id,[]);groups.get(m.matchup_id).push(m);}
    }
    const weekPlayers=new Map();
    for(const m of games) {
      const t=team.get(m.id), points=m.score;
      t.points+=points;t.weeks++;
      const others=games.filter(g=>g.id!==m.id);
      const aw=others.reduce((sum,g)=>sum+(points>g.score?1:points===g.score ? .5 : 0),0);
      const xp=others.length ? aw/others.length : 0;
      t.allPlayWins+=aw;t.allPlayGames+=others.length;t.expected+=xp;
      const pair=groups.get(m.matchup_id);
      const opp=pair?.length===2?pair.find(x=>x.id!==m.id):null;
      let result=null;
      if(opp){
        t.games++;t.against+=opp.score;t.h2hExpected+=xp;
        if(points>opp.score){t.wins++;result=1;}
        else if(points<opp.score){t.losses++;result=0;}
        else{t.ties++;result=.5;}
      }
      if(league.settings?.league_average_match){if(points>median)t.medianWins++;else if(points<median)t.medianLosses++;}
      t.history.push({week,points,opponent:opp?.score??null,opponentId:opp?.id??null,expected:xp,result,rank:1+others.filter(g=>g.score>points).length});
      for(const [id,val] of Object.entries(m.players_points||{})) if(id!=='0'&&num(val)!==null&&!weekPlayers.has(id))weekPlayers.set(id,n(val));
      const seen=new Set();
      (m.starters||[]).forEach((raw,i)=>{
        const id=String(raw);
        if(id==='0'||seen.has(id))return;
        seen.add(id);
        const value=num(m.starters_points?.[i])??num(m.players_points?.[id]);
        if(value===null)return;
        weekPlayers.set(id,value);
        t.starts++;
        const es=events.get(key(t.id,id))||[];
        const e=es.filter(x=>x.week<=week).at(-1);
        if(e){e.pts+=value;e.starts++; if(e.kind==='draft')t.draftPts+=value;else if(e.kind==='trade')t.tradePts+=value;else if(e.kind==='waiver')t.waiverPts+=value;else t.unattributedPts+=value;}
        else t.inheritedPts+=value;
      });
    }
    for(const [id,pts] of weekPlayers){observed.set(id,(observed.get(id)||0)+pts);playerWeeks.set(id,(playerWeeks.get(id)||0)+1);}
  }
  for(const row of draftRows){
    row.pts=row.event.pts;row.starts=row.event.starts;
    row.observedPoints=observed.has(row.playerId)?observed.get(row.playerId):null;
    row.observedWeeks=playerWeeks.get(row.playerId)||0;
  }
  for(const d of drafts){
    const subset=draftRows.filter(r=>r.draftId===d.draft_id&&r.observedPoints!==null);
    const cost = averageRanks(subset,r=>d.type==='auction'?r.price:(r.pick>0?-r.pick:null));
    const value=averageRanks(subset,r=>r.observedPoints);
    for(const r of subset)if(cost.has(r)&&value.has(r)){r.capitalRank=cost.get(r);r.productionRank=value.get(r);r.rankGain=r.capitalRank-r.productionRank;}
    for(const pos of unique(subset.map(r=>r.label.pos))){
      const group=subset.filter(r=>r.label.pos===pos&&r.observedWeeks>=Math.min(4,completedWeeks.length));
      if(group.length<3)continue;
      const cr=averageRanks(group,r=>d.type==='auction'?r.price:(r.pick>0?-r.pick:null)),pr=averageRanks(group,r=>r.observedPoints);
      for(const r of group)if(cr.has(r)&&pr.has(r))r.valueScore=(cr.get(r)-pr.get(r))/(group.length-1)*100;
    }
  }
  for(const tx of allTrades) for(const s of tx.sides){
    s.pts=s.received.reduce((p,e)=>p+e.pts,0);
    s.sentPts=s.outgoing.reduce((p,e)=>p+e.pts,0);
    s.net=s.pts-s.sentPts;
    s.starts=s.received.reduce((p,e)=>p+e.starts,0);
  }
  for(const claim of waivers){
    claim.pts=claim.adds.reduce((p,e)=>p+e.pts,0);
    claim.starts=claim.adds.reduce((p,e)=>p+e.starts,0);
  }
  const standings=[...team.values()];
  for(const t of standings){
    t.actual=t.wins+.5*t.ties;
    t.luck=t.actual-t.h2hExpected;
    t.closeWins=t.history.filter(w=>w.result===1&&w.points-w.opponent<=5).length;
    t.closeLosses=t.history.filter(w=>w.result===0&&w.opponent-w.points<=5).length;
    t.hardLosses=t.history.filter(w=>w.result===0&&w.expected>=.5).length;
    t.softWins=t.history.filter(w=>w.result===1&&w.expected<.5).length;
    t.winPct=t.games?t.actual/t.games:0;
    t.allPlayPct=t.allPlayGames?t.allPlayWins/t.allPlayGames:0;
  }
  standings.sort((a,b)=>b.winPct-a.winPct||ordered(a,b));
  const neutral=standings.slice().sort((a,b)=>b.allPlayPct-a.allPlayPct||ordered(a,b));
  standings.forEach((t,i)=>{t.rank=i+1;t.neutralRank=neutral.findIndex(v=>v.id===t.id)+1;});
  return {league, standings, neutral, team, player, drafts:draftRows, trades:allTrades, waivers, completedWeeks, catalogAvailable:data.catalogAvailable};
}
