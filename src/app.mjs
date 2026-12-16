import {get, findLeagues, loadLeague} from './api.mjs';
import {analyze, num} from './analysis.mjs';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(value,d=1)=>num(value)===null?'—':Number(value).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(value,d=1)=>num(value)===null?'—':(value>0?'+':'')+fmt(value,d);
const cls=v=>v>0.0001?'positive':v<-.0001?'negative':'muted';
const date=v=>v?new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'Unknown date';
const sum=(xs,fn)=>xs.reduce((a,x)=>a+fn(x),0);
const format=l=>['Redraft','Keeper','Dynasty'][l.settings?.type]||'Custom';
const scoring=l=>l.scoring_settings?.rec===1?'PPR':l.scoring_settings?.rec===.5?'Half-PPR':!l.scoring_settings?.rec?'Standard':'Custom PPR';
const qb=l=>(l.roster_positions||[]).includes('SUPER_FLEX')?'Superflex':(l.roster_positions||[]).filter(p=>p==='QB').length+'QB';
let currentUser=null, leagues=[], selected=null, model=null, tab='overview', teamFilter='all', sortMode='', request=0;
const q=new URLSearchParams(location.search);
const seasonSel=$('season');
const nowYear=new Date().getFullYear();
const defaultSeason=String(nowYear);
function years(current){seasonSel.innerHTML=Array.from({length:Math.max(1,current-2016)},(_,i)=>current-i).map(y=>'<option value="'+y+'">'+y+'</option>').join('');}
years(nowYear+1);seasonSel.value=q.get('season')||defaultSeason;
if(!seasonSel.value)seasonSel.value=defaultSeason;
get('/state/nfl').then(s=>{if(!q.has('season')&&!currentUser){years(Math.max(Number(s.season),nowYear));seasonSel.value=s.season;}}).catch(()=>{});
const myId=()=>model?.standings.find(t=>t.ownerId===String(currentUser?.user_id))?.id;
const teamName=id=>model?.team.get(String(id))?.name||'Team '+id;
const playerName=id=>model.player(id).name;
const selectedTeam=()=>model?.team.get(teamFilter==='all'?myId():teamFilter)||null;

function updateURL(){
  const p=new URLSearchParams();
  if(currentUser)p.set('username',currentUser.username||$('username').value.trim().replace(/^@/,''));
  p.set('season',seasonSel.value);if(selected)p.set('league',selected.league_id);
  history.replaceState(null,'','?'+p.toString());
}
function showStatus(message,error=false){$('search-status').textContent=message;$('search-status').classList.toggle('error',error);}
function renderLeagues(){
  $('leagues').hidden=false;
  const display=currentUser.display_name||currentUser.username||'Sleeper user';
  $('leagues').innerHTML='<div class="section-heading"><h2>'+esc(display)+'’s leagues</h2><span class="subtle">'+esc(seasonSel.value)+' · '+leagues.length+' league'+(leagues.length===1?'':'s')+'</span></div>'+
    (!leagues.length?'<div class="empty">No NFL leagues found for this season. Try another season.</div>':
      '<div class="league-grid">'+leagues.map(l=>'<button class="league-card '+(selected?.league_id===l.league_id?'active':'')+'" data-league="'+esc(l.league_id)+'" aria-pressed="'+(selected?.league_id===l.league_id)+'"><div class="league-title"><span class="league-icon">'+(l.avatar&&/^[a-zA-Z0-9]+$/.test(l.avatar)?'<img alt="" src="https://sleepercdn.com/avatars/thumbs/'+esc(l.avatar)+'" loading="lazy">':esc(l.name.trim().slice(0,2).toUpperCase()))+'</span><span>'+esc(l.name.trim())+'</span><span class="arrow">›</span></div><div class="league-meta">'+esc((l.total_rosters||l.settings?.num_teams||'?')+' teams · '+format(l)+' · '+qb(l)+' · '+scoring(l))+'</div></button>').join('')+'</div>');
  for(const b of $('leagues').querySelectorAll('[data-league]'))b.addEventListener('click',()=>selectLeague(b.dataset.league));
}
async function search(username, season, autoLeague=null){
  const id=++request;
  selected=null;model=null;currentUser=null;leagues=[];$('dashboard').hidden=true;$('leagues').hidden=true;$('load-status').innerHTML='';
  $('search-button').disabled=true;showStatus('Finding leagues…');
  try{
    const result=await findLeagues(username,season);
    if(id!==request)return;
    currentUser=result.user;leagues=result.leagues.sort((a,b)=>a.name.localeCompare(b.name));
    $('lookup').classList.add('compact');showStatus('');renderLeagues();updateURL();
    if(autoLeague&&leagues.some(l=>l.league_id===autoLeague))selectLeague(autoLeague);
    else if(leagues.length===1)selectLeague(leagues[0].league_id);
  }catch(e){if(id===request)showStatus(e.message||'Unable to reach Sleeper. Try again.',true);}
  finally{if(id===request||currentUser)$('search-button').disabled=false;}
}
$('search-form').addEventListener('submit',e=>{e.preventDefault();search($('username').value,seasonSel.value);});
async function selectLeague(id){
  const target=leagues.find(l=>l.league_id===id);if(!target)return;
  const token=++request;
  selected=target;model=null;teamFilter='all';tab='overview';sortMode='';renderLeagues();updateURL();$('dashboard').hidden=true;
  $('load-status').innerHTML='<div class="loading-card"><strong>Loading '+esc(target.name.trim())+'…</strong><div class="subtle">Retrieving completed regular-season weeks</div><div class="progress"><span style="width:5%"></span></div></div>';
  try{
    const raw=await loadLeague(id,p=>{
      if(token!==request)return;
      $('load-status').innerHTML='<div class="loading-card"><strong>'+esc(p.label)+'</strong><div class="subtle">'+p.done+' of '+p.total+' requests</div><div class="progress"><span style="width:'+Math.max(3,p.total?p.done/p.total*100:100)+'%"></span></div></div>';
    });
    if(token!==request)return;
    model=analyze(raw);$('load-status').innerHTML='';renderDashboard();
  }catch(e){
    if(token!==request)return;
    $('load-status').innerHTML='<div class="loading-card"><h3>Couldn’t load this league</h3><p class="error">'+esc(e.message||'Sleeper is unavailable')+'</p><button class="small-button" id="retry">Try again</button></div>';
    $('retry').onclick=()=>selectLeague(id);
  }
}
function kpi(label,value,sub='',color=''){return '<div class="kpi"><div class="kpi-label">'+esc(label)+'</div><div class="kpi-value '+color+'">'+esc(value)+'</div><div class="kpi-sub">'+esc(sub)+'</div></div>';}
function panel(title,subtitle,content,extra=''){return '<section class="panel"><div class="panel-header"><div><h3>'+esc(title)+'</h3>'+(subtitle?'<p class="subtle">'+esc(subtitle)+'</p>':'')+'</div>'+extra+'</div>'+content+'</section>';}
function table(headers,rows){
  return '<div class="table-scroll"><table class="data-table"><thead><tr>'+headers.map((h,i)=>'<th scope="col" class="'+(i?'':'')+'">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.join(''):'<tr><td colspan="'+headers.length+'" class="muted">No results for this selection.</td></tr>')+'</tbody></table></div>';
}
function sortControl(options,label='Sort by'){
  return '<label class="subtle">'+esc(label)+' <select class="sort-select" id="sort-select">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(sortMode===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
}
function renderDashboard(){
  if(!model)return;
  const l=model.league;
  const ws=model.completedWeeks;
  const tabs=[['overview','Overview'],['draft','Draft'],['trades','Trades'],['waivers','Waivers']];
  $('dashboard').hidden=false;
  $('dashboard').innerHTML='<div class="dashboard-head"><div><h2>'+esc(l.name.trim())+'</h2><div class="subtle">'+esc(l.season+' · '+format(l)+' · '+qb(l)+' · '+scoring(l)+(ws.length?' · Regular season: W'+ws[0]+'–'+ws.at(-1):' · No completed weeks'))+'</div></div><div class="dash-actions"><div class="field team-select"><label for="team-select">View team</label><select id="team-select"><option value="all">All teams</option>'+model.standings.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===teamFilter?'selected':'')+'>'+esc(t.name)+(t.id===myId()?' (you)':'')+'</option>').join('')+'</select></div><button class="small-button" id="share-button">Copy link</button></div></div><div class="tabs" role="tablist" aria-label="Analysis sections">'+tabs.map(([k,v])=>'<button class="tab '+(tab===k?'active':'')+'" role="tab" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+v+'</button>').join('')+'</div><div id="tab-content" role="tabpanel"></div>';
  if(!model.catalogAvailable)$('tab-content').insertAdjacentHTML('beforebegin','<div class="warn">Player directory unavailable. Some players may appear as IDs; scores are unchanged.</div>');
  $('team-select').value=teamFilter;
  $('team-select').onchange=e=>{teamFilter=e.target.value;renderTab();};
  $('share-button').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('share-button').textContent='Copied!';}catch{$('share-button').textContent='Copy URL from address bar';}setTimeout(()=>{if($('share-button'))$('share-button').textContent='Copy link';},1500);};
  for(const b of $('dashboard').querySelectorAll('[data-tab]'))b.onclick=()=>{tab=b.dataset.tab;sortMode='';renderDashboard();};
  renderTab();
}
function trend(t){
  if(!t?.history?.length)return '<div class="panel-inner muted">No weekly data yet.</div>';
  const hist=t.history, W=600,H=166,left=33,right=14,top=14,bottom=28;
  const scores=hist.flatMap(x=>[x.points,x.opponent]).filter(x=>x!==null);
  const max=Math.max(50,Math.ceil(Math.max(...scores)/25)*25),low=Math.min(0,Math.floor(Math.min(...scores)/25)*25);
  const x=i=>left+(W-left-right)*(hist.length===1?.5:i/(hist.length-1));
  const y=v=>top+(H-top-bottom)*(1-(v-low)/(max-low));
  const poly=which=>hist.map((h,i)=>h[which]===null?'':x(i)+','+y(h[which])).filter(Boolean).join(' ');
  return '<div class="panel-inner trend-scroll"><svg class="trend-chart" viewBox="0 0 '+W+' '+H+'" aria-label="Weekly points for and against">'+[low,(max+low)/2,max].map(v=>'<line x1="'+left+'" x2="'+(W-right)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#dfe7e4"/><text x="'+(left-7)+'" y="'+(y(v)+3)+'" text-anchor="end" font-size="10" fill="#73817e">'+Math.round(v)+'</text>').join('')+'<polyline fill="none" stroke="#a8b4be" stroke-width="2" points="'+poly('opponent')+'"/><polyline fill="none" stroke="#137868" stroke-width="2.8" points="'+poly('points')+'"/>'+hist.map((h,i)=>'<circle cx="'+x(i)+'" cy="'+y(h.points)+'" r="3.3" fill="#137868"><title>Week '+h.week+': '+fmt(h.points)+' scored'+(h.opponent===null?'':' vs '+fmt(h.opponent))+'</title></circle><text x="'+x(i)+'" y="'+(H-9)+'" text-anchor="middle" font-size="10" fill="#73817e">'+h.week+'</text>').join('')+'</svg><div class="legend"><span><i class="dot" style="background:#137868"></i>Points for</span><span><i class="dot" style="background:#a8b4be"></i>Opponent</span></div></div>';
}
function overview(){
  const t=selectedTeam()||model.standings[0], ss=model.standings;
  if(!model.completedWeeks.length)return '<div class="empty"><h3>No completed regular-season matchups yet</h3><p>Draft and transaction tabs are available if Sleeper has published their records.</p></div>';
  const max=Math.max(1,...ss.map(s=>Math.abs(s.luck)));
  const header='<div class="kpis">'+kpi((t?.name||'Team')+' · record',t.wins+'–'+t.losses+(t.ties?'–'+t.ties:''),'Head-to-head rank #'+t.rank)+kpi('Points scored',fmt(t.points),'Rank '+(1+ss.filter(s=>s.points>t.points).length)+' of '+ss.length)+kpi('All-play expected wins',fmt(t.h2hExpected,2),'Random opponent each paired week')+kpi('Schedule luck',signed(t.luck,2),'Actual wins minus expected',cls(t.luck))+'</div>';
  let rows=ss.slice();
  if(sortMode==='luck')rows.sort((a,b)=>b.luck-a.luck);
  else if(sortMode==='neutral')rows.sort((a,b)=>a.neutralRank-b.neutralRank);
  else if(sortMode==='points')rows.sort((a,b)=>b.points-a.points);
  const standings=panel('Schedule luck & standings','All-play ranking shows how each team performed against everyone, not just its actual opponent.',table(['H2H rank','Team','Record','PF','PA','Expected W','Luck (wins)','All-play rank'],rows.map(s=>'<tr class="'+(s.id===t.id?'my-row':'')+'"><td>'+s.rank+'</td><td><span class="team-name">'+esc(s.name)+'</span><span class="muted">'+esc(s.manager)+(s.id===myId()?' · you':'')+'</span></td><td>'+s.wins+'–'+s.losses+(s.ties?'–'+s.ties:'')+'</td><td>'+fmt(s.points)+'</td><td>'+fmt(s.against)+'</td><td>'+fmt(s.h2hExpected,2)+'</td><td class="bar-cell"><span class="'+cls(s.luck)+'">'+signed(s.luck,2)+'</span><div class="diverging"><div class="bar-half left-half"><i style="width:'+Math.max(0,-s.luck/max*100)+'%"></i></div><div class="bar-half"><i style="width:'+Math.max(0,s.luck/max*100)+'%"></i></div></div></td><td>#'+s.neutralRank+' <span class="muted">('+fmt(s.allPlayPct*100,0)+'%)</span></td></tr>')),sortControl([['','Head-to-head rank'],['luck','Luck'],['neutral','All-play rank'],['points','Points for']]));
  const parts=[['Draft',t.draftPts,'#337d72'],['Trades',t.tradePts,'#7da9b7'],['Waivers',t.waiverPts,'#e2a75b'],['Inherited / unknown',t.inheritedPts+t.unattributedPts,'#a7aeb5']];
  const total=sum(parts,x=>Math.max(0,x[1]));
  const breakdown=panel(t.name+' · scoring sources','Starter points classified by most recent acquisition; includes prior-season players as inherited.','<div class="panel-inner"><div class="stacked">'+parts.map(([label,v,color])=>'<span title="'+esc(label+': '+fmt(v))+'" style="width:'+(total?Math.max(0,v)/total*100:0)+'%;background:'+color+'"></span>').join('')+'</div><div class="insight-list">'+parts.map(([label,v,color])=>'<div class="insight"><span><i class="dot" style="background:'+color+'"></i> '+esc(label)+'</span><strong>'+fmt(v)+' pts</strong></div>').join('')+'</div></div>');
  return header+standings+'<div class="split-grid">'+panel(t.name+' · weekly scores','Completed regular-season weeks',trend(t))+breakdown+'</div>';
}
function draftTab(){
  let rows=model.drafts.filter(r=>teamFilter==='all'||r.rosterId===teamFilter);
  const count=rows.length, spend=sum(rows,r=>r.price||0), teamRows=[...model.team.values()].filter(t=>teamFilter==='all'||t.id===teamFilter);
  if(!count)return '<div class="empty"><h3>No draft picks found</h3><p>This season may have no completed draft or the selected manager did not draft any players.</p></div>';
  const auction=rows.some(r=>r.draftType==='auction');
  const sort=sortMode||'gain';
  rows.sort((a,b)=>sort==='points'?b.pts-a.pts:sort==='capital'?(auction?(b.price??-1)-(a.price??-1):a.pick-b.pick):sort==='production'?(b.observedPoints??-Infinity)-(a.observedPoints??-Infinity):(b.rankGain??-Infinity)-(a.rankGain??-Infinity));
  const stats='<div class="kpis">'+kpi('Drafted players',String(count),'Completed drafts')+kpi('Starter points',fmt(sum(rows,r=>r.pts)),'Credited to drafting team')+kpi(auction?'Auction spend':'Teams drafting',auction?'$'+fmt(spend,0):String(teamRows.filter(t=>t.draftPicks).length),'Recorded draft capital')+kpi('Observed player weeks',fmt(sum(rows,r=>r.observedWeeks),0),'League-wide on-roster data')+'</div>';
  const teamTable=panel('Draft returns by manager','Realized starter points from this season’s draft selections.',table(['Team','Picks',auction?'Spend':'Draft','Starter pts','Avg rank gain'],teamRows.map(t=>{
    const picks=model.drafts.filter(r=>r.rosterId===t.id);const gains=picks.filter(r=>r.rankGain!==null);
    return '<tr class="'+(t.id===myId()?'my-row':'')+'"><td>'+esc(t.name)+'</td><td>'+picks.length+'</td><td>'+(auction?'$'+fmt(sum(picks,r=>r.price||0),0):'—')+'</td><td>'+fmt(t.draftPts)+'</td><td class="'+cls(gains.length?sum(gains,r=>r.rankGain)/gains.length:0)+'">'+(gains.length?signed(sum(gains,r=>r.rankGain)/gains.length,1):'—')+'</td></tr>';
  })));
  return stats+teamTable+panel('Draft pick value','Rank gain = capital rank minus observed production rank within each draft. Positive is a bargain; unrostered weeks are not imputed.',table(['Player','Drafting team','Capital','Starter pts','Observed pts','Weeks observed','Rank gain'],rows.map(r=>'<tr class="'+(r.rosterId===myId()?'my-row':'')+'"><td><span class="team-name">'+esc(r.label.name)+'</span><span class="muted">'+esc(r.label.pos)+'</span></td><td>'+esc(teamName(r.rosterId))+'</td><td>'+(r.price!==null?'$'+fmt(r.price,0):'Pick '+r.pick)+'</td><td>'+fmt(r.pts)+'</td><td>'+fmt(r.observedPoints)+'</td><td>'+r.observedWeeks+' / '+model.completedWeeks.length+'</td><td class="'+cls(r.rankGain)+'">'+signed(r.rankGain,1)+'</td></tr>')),sortControl([['','Rank gain'],['points','Starter points'],['production','Observed production'],['capital','Draft capital']]));
}
function tradesTab(){
  const trades=model.trades.filter(t=>teamFilter==='all'||t.sides.some(s=>s.id===teamFilter));
  const visible=t=>teamFilter==='all'?t.sides:t.sides.filter(s=>s.id===teamFilter);
  const best=t=>Math.max(...visible(t).map(s=>s.net));
  const worst=t=>Math.min(...visible(t).map(s=>s.net));
  trades.sort((a,b)=>sortMode==='best'?best(b)-best(a):sortMode==='worst'?worst(a)-worst(b):b.time-a.time);
  const sides=trades.flatMap(visible);
  const totals='<div class="kpis">'+kpi('Completed trades',String(trades.length),'Player and pick trades')+kpi('Received starter points',fmt(sum(sides,s=>s.pts)),'During received stints')+kpi('Sent starter points',fmt(sum(sides,s=>s.sentPts)),'At receiving manager')+kpi('Trades with picks',String(trades.filter(t=>t.picks.length).length),'Picks not included in point totals')+'</div>';
  const header='<div class="section-heading"><div><h3>Trade outcomes</h3><div class="subtle">Actual starter points received minus sent, not incremental wins or market value.</div></div>'+sortControl([['','Most recent'],['best','Best realized differential'],['worst','Worst realized differential']])+'</div>';
  if(!trades.length)return totals+header+'<div class="empty">No completed trades found for this selection.</div>';
  return totals+header+'<div class="trade-list">'+trades.map(t=>'<article class="panel trade"><div class="trade-top"><span>'+esc(date(t.time))+' · transaction week '+t.week+'</span><span class="chip">Completed'+(t.picks.length?' · includes picks':'')+'</span></div><div class="trade-sides">'+t.sides.map(s=>'<div class="trade-side"><h3>'+esc(teamName(s.id))+(s.id===myId()?' <span class="chip green">You</span>':'')+'</h3><div class="metric"><span class="subtle">Realized point differential</span><strong class="'+cls(s.net)+'">'+signed(s.net)+' pts</strong></div><div class="metric"><span class="subtle">Received starter points</span><strong>'+fmt(s.pts)+'</strong></div>'+(!s.received.length?'<div class="muted">No players received</div>':s.received.map(e=>'<div class="asset"><span><span class="asset-name">'+esc(playerName(e.playerId))+'</span><span class="muted"> · '+esc(model.player(e.playerId).pos)+'</span></span><span class="asset-points">'+fmt(e.pts)+'<br><span class="muted">'+e.starts+' starts</span></span></div>').join(''))+'<div class="trade-out">Sent: '+(s.sent.length?s.sent.map(id=>esc(playerName(id))).join(', '):'No players')+' · '+fmt(s.sentPts)+' starter pts elsewhere</div></div>').join('')+'</div>'+(t.picks.length||t.budget.length?'<div class="transaction-extra">'+t.picks.map(p=>esc(p.season+' round '+p.round+' (original '+teamName(p.roster_id)+') → '+teamName(p.owner_id))).join(' · ')+(t.budget.length?' · Includes FAAB transfers':'')+' · Non-player assets are not valued.</div>':'')+'</article>').join('')+'</div>';
}
function waiversTab(){
  const rows=model.waivers.filter(r=>teamFilter==='all'||r.teamId===teamFilter);
  const teams=model.standings.filter(t=>teamFilter==='all'||t.id===teamFilter).slice().sort((a,b)=>b.waiverPts-a.waiverPts);
  rows.sort((a,b)=>sortMode==='recent'?b.time-a.time:sortMode==='bid'?b.bid-a.bid:b.pts-a.pts);
  const totals='<div class="kpis">'+kpi('Successful acquisitions',String(rows.length),'Waiver claims + free agents')+kpi('Starter points',fmt(sum(rows,r=>r.pts)),'While held after acquisition')+kpi('FAAB spent','$'+fmt(sum(rows,r=>r.bid),0),'Completed claims')+kpi('Starter appearances',String(sum(rows,r=>r.starts)),'Credited to the acquiring manager')+'</div>';
  return totals+panel('Waiver performance by manager','Starter production and FAAB spent; no hypothetical replacement-point credit.',table(['Team','Acquisitions','FAAB','Starter pts','Pts per claim'],teams.map(t=>'<tr class="'+(t.id===myId()?'my-row':'')+'"><td>'+esc(t.name)+'</td><td>'+t.waiverCount+'</td><td>$'+fmt(t.faab,0)+'</td><td>'+fmt(t.waiverPts)+'</td><td>'+fmt(t.waiverCount?t.waiverPts/t.waiverCount:null)+'</td></tr>')))+panel('Successful waiver claims & free agents','Only completed acquisitions; production stops being credited when a player is acquired through a later transaction.',table(['Date','Manager','Added','Dropped','FAAB','Starts','Starter pts'],rows.map(r=>'<tr class="'+(r.teamId===myId()?'my-row':'')+'"><td>'+esc(date(r.time))+'</td><td>'+esc(teamName(r.teamId))+'</td><td>'+r.adds.map(e=>'<span class="asset-name">'+esc(playerName(e.playerId))+'</span>').join('<br>')+'</td><td>'+r.drops.map(p=>esc(playerName(p))).join('<br>')+'</td><td>$'+fmt(r.bid,0)+'</td><td>'+r.starts+'</td><td>'+fmt(r.pts)+'</td></tr>')),sortControl([['','Starter points'],['recent','Most recent'],['bid','FAAB spent']]));
}
function renderTab(){
  if(!model)return;
  $('tab-content').innerHTML=({overview,draft:draftTab,trades:tradesTab,waivers:waiversTab}[tab]||overview)();
  const s=$('sort-select');if(s)s.onchange=e=>{sortMode=e.target.value;renderTab();};
}
$('methodology').innerHTML='<h2>How the numbers work</h2><details open><summary>Schedule luck</summary><p>For each completed head-to-head week, expected wins are the fraction of other league teams that the manager would have beaten, with half credit for ties. Actual wins minus expected wins measures schedule luck. All-play rank is based on all-play winning percentage. H2H ranks use winning percentage then points for; league-specific divisions, median games, commissioner seeding and playoff outcomes are not simulated.</p></details><details><summary>Draft returns</summary><p>Starter points are credited to the team that drafted a player during weeks when Sleeper records that player as a starter and the draft is their most recent acquisition on that roster. Draft rank gain compares draft capital (auction price or snake pick) to league-observed weekly fantasy production for the same draft class. Players with no observed scores are excluded from rank gain. Missing unrostered weeks, positional scarcity and injury context are not imputed.</p></details><details><summary>Trade outcomes</summary><p>Received points are actual starter points recorded after the acquisition; sent points are the same points credited to the destination manager. A later trade or reacquisition creates a new stint. This is descriptive realized production, not causal lineup lift, ROS projections, dynasty market value or estimated wins. Pick and FAAB transfers are shown but not scored.</p></details><details><summary>Waivers and attribution</summary><p>Completed waiver and free-agent additions count toward acquisitions; failed claims do not. Sleeper’s transaction leg and timestamp order, plus actual weekly starter snapshots, determine acquisition attribution. Midweek moves, historical commissioner changes, co-owned teams, missing transactions and old dynasty carryovers can be ambiguous. Unattributed starts fall into inherited/unknown or other. Points overrides may differ from individual starter totals.</p></details><details><summary>Data and coverage</summary><p>All analysis is computed in your browser from Sleeper’s public read-only API. League-specific scoring is already reflected in recorded weekly points. Only completed regular-season weeks are included. No login, external player valuation or injury feed is required. We do not upload your results. This is an unofficial, non-commercial MVP.</p></details>';
$('methodology').hidden=false;
$('method-link').onclick=()=>{$('methodology').scrollIntoView({behavior:'smooth'});};
if(q.get('username')){$('username').value=q.get('username');search(q.get('username'),seasonSel.value,q.get('league'));}
