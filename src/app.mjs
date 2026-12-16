import {openStoryExport} from './story.mjs';
import {get, findLeagues, loadLeague} from './api.mjs';
import {analyze, num} from './analysis.mjs';
import {makeReplay, loadInjuryData, injuryLuck} from './replay.mjs';
import {executiveSummary, summaryText} from './summary.mjs';
import {compareNumbers, sortNumericRows, winRate, sideExtreme} from './sort.mjs';


const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(value,d=1)=>num(value)===null?'—':Number(value).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(value,d=1)=>num(value)===null?'—':(Math.abs(value)<.5*10**-d?fmt(0,d):(value>0?'+':'')+fmt(value,d));
const cls=v=>v>0.0001?'positive':v<-.0001?'negative':'muted';
const date=v=>v?new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'Unknown date';
const sum=(xs,fn)=>xs.reduce((a,x)=>a+fn(x),0);
const format=l=>['Redraft','Keeper','Dynasty'][l.settings?.type]||'Custom';
const scoring=l=>l.scoring_settings?.rec===1?'PPR':l.scoring_settings?.rec===.5?'Half-PPR':!l.scoring_settings?.rec?'Standard':'Custom PPR';
const qb=l=>(l.roster_positions||[]).includes('SUPER_FLEX')?'Superflex':(l.roster_positions||[]).filter(p=>p==='QB').length+'QB';
let currentUser=null, leagues=[], selected=null, model=null, tab='overview', teamFilter='all', sortMode='', request=0;
const tableSorts=new Map();
const q=new URLSearchParams(location.search);
const seasonSel=$('season');
const nowYear=new Date().getFullYear();
const defaultSeason=String(nowYear);
let seasonTouched=false;
function years(current){seasonSel.innerHTML=Array.from({length:Math.max(1,current-2016)},(_,i)=>current-i).map(y=>'<option value="'+y+'">'+y+'</option>').join('');}
years(nowYear+1);seasonSel.value=q.get('season')||defaultSeason;
if(!seasonSel.value)seasonSel.value=defaultSeason;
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
seasonSel.addEventListener('change',()=>{
  seasonTouched=true;
  const username=$('username').value.trim();
  if(username)search(username,seasonSel.value);
});
async function selectLeague(id){
  const target=leagues.find(l=>l.league_id===id);if(!target)return;
  const token=++request;
  selected=target;model=null;teamFilter='all';tab='overview';sortMode='';tableSorts.clear();renderLeagues();updateURL();$('dashboard').hidden=true;
  $('load-status').innerHTML='<div class="loading-card"><strong>Loading '+esc(target.name.trim())+'…</strong><div class="subtle">Retrieving completed regular-season weeks</div><div class="progress"><span style="width:5%"></span></div></div>';
  try{
    const raw=await loadLeague(id,p=>{
      if(token!==request)return;
      $('load-status').innerHTML='<div class="loading-card"><strong>'+esc(p.label)+'</strong><div class="subtle">'+p.done+' of '+p.total+' requests</div><div class="progress"><span style="width:'+Math.max(3,p.total?p.done/p.total*100:100)+'%"></span></div></div>';
    });
    if(token!==request)return;
    model=analyze(raw);model.replay=makeReplay(raw,model);const injuries=await loadInjuryData(raw.league.season);if(token!==request)return;model.injury=injuryLuck(raw,model,injuries);$('load-status').innerHTML='';renderDashboard();
  }catch(e){
    if(token!==request)return;
    $('load-status').innerHTML='<div class="loading-card"><h3>Couldn’t load this league</h3><p class="error">'+esc(e.message||'Sleeper is unavailable')+'</p><button class="small-button" id="retry">Try again</button></div>';
    $('retry').onclick=()=>selectLeague(id);
  }
}
function kpi(label,value,sub='',color=''){return '<div class="kpi"><div class="kpi-label">'+esc(label)+'</div><div class="kpi-value '+color+'">'+esc(value)+'</div><div class="kpi-sub">'+esc(sub)+'</div></div>';}
function panel(title,subtitle,content,extra=''){return '<section class="panel"><div class="panel-header"><div><h3>'+esc(title)+'</h3>'+(subtitle?'<p class="subtle">'+esc(subtitle)+'</p>':'')+'</div>'+extra+'</div>'+content+'</section>';}
// A numeric column is either a raw-value accessor, or [accessor, preferred direction, hint].
function table(id,headers,records,renderRow,columns,initial){
  const spec=i=>typeof columns[i]==='function'?[columns[i],'desc','']:columns[i];
  const [active,direction]=tableSorts.get(id)||initial||[];
  const rows=records.map((record,index)=>({index,html:renderRow(record),values:headers.map((_,i)=>spec(i)?num(spec(i)[0](record)):null)}));
  const ordered=active==null?rows:sortNumericRows(rows,r=>r.values[active],direction);
  const header=headers.map((h,i)=>{
    const column=spec(i);
    if(!column)return '<th scope="col">'+esc(h)+'</th>';
    const selected=active===i,sort=selected?(direction==='asc'?'ascending':'descending'):'none';
    return '<th scope="col" class="sortable-header"'+(selected?' aria-sort="'+sort+'"':'')+'><button type="button" class="column-sort" data-column="'+i+'" data-preferred="'+(column[1]||'desc')+'" title="'+esc('Sort by '+h+(column[2]?' ('+column[2]+')':''))+'">'+esc(h)+'<span class="sort-indicator" aria-hidden="true">'+(selected?direction==='asc'?'▲':'▼':'↕')+'</span></button></th>';
  }).join('');
  return '<div class="table-scroll"><table class="data-table" data-sort-table="'+esc(id)+'"><thead><tr>'+header+'</tr></thead><tbody>'+(ordered.length?ordered.map(r=>r.html.replace('<tr','<tr data-original-index="'+r.index+'" data-sort-values="'+esc(JSON.stringify(r.values))+'"')).join(''):'<tr><td colspan="'+headers.length+'" class="muted">No results for this selection.</td></tr>')+'</tbody></table></div>';
}
function bindTableSorting(root){
  for(const table of root.querySelectorAll('[data-sort-table]')){
    for(const button of table.querySelectorAll('.column-sort'))button.onclick=()=>{
      const column=Number(button.dataset.column),head=button.closest('th');
      const direction=head.getAttribute('aria-sort')==='ascending'?'desc':head.getAttribute('aria-sort')==='descending'?'asc':button.dataset.preferred;
      tableSorts.set(table.dataset.sortTable,[column,direction]);
      const body=table.tBodies[0];
      const rows=[...body.querySelectorAll('tr[data-sort-values]')].map(row=>({row,value:JSON.parse(row.dataset.sortValues)[column],index:Number(row.dataset.originalIndex)}));
      rows.sort((a,b)=>compareNumbers(a.value,b.value,direction)||a.index-b.index);
      for(const {row} of rows)body.append(row);
      for(const other of table.querySelectorAll('.column-sort')){
        other.closest('th').removeAttribute('aria-sort');
        other.querySelector('.sort-indicator').textContent='↕';
      }
      head.setAttribute('aria-sort',direction==='asc'?'ascending':'descending');
      button.querySelector('.sort-indicator').textContent=direction==='asc'?'▲':'▼';
    };
  }
}
function sortControl(options,label='Sort by'){
  return '<label class="subtle">'+esc(label)+' <select class="sort-select" id="sort-select">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(sortMode===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
}
function renderExecutiveSummary(summary){
  return '<section class="executive-summary" id="executive-summary" aria-labelledby="summary-title"><div class="summary-heading"><div><h3 id="summary-title">Summary</h3><p>'+esc(summary.league+' · '+summary.season+' · '+summary.period)+'</p></div><button class="summary-copy" id="copy-summary" type="button" aria-label="Copy summary">Copy summary</button></div><div class="summary-grid">'+summary.tiles.map(t=>'<article class="summary-tile '+esc(t.key)+'"><div class="summary-label">'+esc(t.label)+'</div><div class="summary-team">'+(t.teams.length?t.teams.map(esc).join('<span class="summary-tie"> / </span>'):'Not available')+'</div><div class="summary-value">'+esc(t.value)+'</div><div class="summary-detail">'+esc(t.detail)+'</div></article>').join('')+'</div><div class="summary-foot"><span>SleeperReplay</span><span>Regular-season results · injury impact is estimated</span></div><div id="summary-copy-status" class="sr-only" role="status"></div><div id="summary-copy-fallback" hidden></div></section>';
}
async function copyExecutiveSummary(summary){
  const button=$('copy-summary'),status=$('summary-copy-status'),fallback=$('summary-copy-fallback');
  try{
    await navigator.clipboard.writeText(summaryText(summary));
    button.textContent='Copied!';
    status.textContent='Summary copied.';
    fallback.hidden=true;
    setTimeout(()=>{if(button.isConnected)button.textContent='Copy summary';},1800);
  }catch{
    // The text remains selectable even when a browser blocks clipboard access.
    fallback.hidden=false;
    fallback.innerHTML='<label for="summary-copy-text">Select and copy the summary below:</label><textarea id="summary-copy-text" readonly></textarea>';
    const field=$('summary-copy-text');field.value=summaryText(summary);field.focus();field.select();
    status.textContent='Clipboard unavailable. Summary text selected for manual copying.';
  }
}
function renderDashboard(){
  if(!model)return;
  const l=model.league;
  const ws=model.completedWeeks;
  const summary=executiveSummary(model);
  const tabs=[['overview','Luck & season'],['injury','Injuries'],['draft','Draft'],['trades','Trades'],['replay','No-trade replay'],['waivers','Waivers']];
  $('dashboard').hidden=false;
  $('dashboard').innerHTML='<div class="dashboard-head"><div><h2>'+esc(l.name.trim())+'</h2><div class="subtle">'+esc(l.season+' · '+format(l)+' · '+qb(l)+' · '+scoring(l)+(ws.length?' · Regular season: W'+ws[0]+'–'+ws.at(-1):' · No completed weeks'))+'</div></div><div class="dash-actions"><div class="field team-select"><label for="team-select">View team</label><select id="team-select"><option value="all">All teams</option>'+model.standings.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===teamFilter?'selected':'')+'>'+esc(t.name)+(t.id===myId()?' (you)':'')+'</option>').join('')+'</select></div><button class="small-button" id="story-button">Export story</button><button class="small-button" id="share-button">Copy link</button></div></div>'+renderExecutiveSummary(summary)+'<div class="tabs" role="tablist" aria-label="Analysis sections">'+tabs.map(([k,v])=>'<button class="tab '+(tab===k?'active':'')+'" role="tab" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+v+'</button>').join('')+'</div><div id="tab-content" role="tabpanel"></div>';
  if(!model.catalogAvailable)$('tab-content').insertAdjacentHTML('beforebegin','<div class="warn">Player directory unavailable. Some players may appear as IDs; scores are unchanged.</div>');
  $('story-button').onclick=()=>openStoryExport(model,tab,teamFilter==='all'?myId():teamFilter);
  $('copy-summary').onclick=()=>copyExecutiveSummary(summary);
  $('team-select').value=teamFilter;
  $('team-select').onchange=e=>{teamFilter=e.target.value;renderTab();};
  $('share-button').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('share-button').textContent='Copied!';}catch{$('share-button').textContent='Copy URL from address bar';}setTimeout(()=>{if($('share-button'))$('share-button').textContent='Copy link';},1500);};
  for(const b of $('dashboard').querySelectorAll('[data-tab]'))b.onclick=()=>{tab=b.dataset.tab;renderDashboard();};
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
function award(label,headline,detail,kind=''){return '<article class="award '+kind+'"><div class="award-label">'+esc(label)+'</div><strong>'+esc(headline)+'</strong><p>'+esc(detail)+'</p></article>';}
function rec(t){return t.wins+'–'+t.losses+(t.ties?'–'+t.ties:'');}
function overview(){
  const t=selectedTeam()||model.standings[0],ss=model.standings;
  if(!model.completedWeeks.length)return '<div class="empty"><h3>No completed regular-season matchups yet</h3><p>Draft and transaction tabs are available if Sleeper has published their records.</p></div>';
  const ranked=ss.slice().sort((a,b)=>b.luck-a.luck),max=Math.max(1,...ss.map(s=>Math.abs(s.luck))),lucky=ranked[0],unlucky=ranked.at(-1),inj=model.injury?.teams.find(x=>x.id===t.id),replay=model.replay?.all.rows.find(x=>x.id===t.id);
  const header='<div class="kpis">'+kpi(t.name+' · luck index',signed(t.luck,2)+' wins',t.luck>0?'More wins than your scoring deserved':t.luck<0?'Fewer wins than your scoring deserved':'Right on expectation',cls(t.luck))+kpi('Actual record',rec(t),'Expected wins: '+fmt(t.h2hExpected,2))+kpi('Injury burden',inj?fmt(inj.burden,0)+' pts':'—',inj?inj.missed+' reported unavailable player-weeks':'No injury report data')+kpi('Record without trades',replay?rec(replay):'—',replay?signed(replay.deltaWins,1)+' wins vs actual · estimated':'Replay unavailable',replay?cls(replay.deltaWins):'')+'</div>';
  const rows=ranked.slice();
  const awards='<div class="award-grid">'+award('Luckiest schedule',lucky.name,signed(lucky.luck,2)+' wins above expectation · '+lucky.softWins+' wins despite below-median scoring','good')+award('Most cursed schedule',unlucky.name,signed(unlucky.luck,2)+' wins vs expectation · '+unlucky.hardLosses+' losses despite above-median scoring','bad')+'</div>';
  const standings=panel('Luck index leaderboard','How many extra wins (or lost wins) each team got from its particular opponents. Zero means a perfectly fair schedule.',table('luck',['Team','Record','Expected wins','Luck index','Close W–L','Hard losses','Soft wins'],rows,s=>'<tr class="'+(s.id===t.id?'my-row':'')+'"><td><span class="team-name">'+esc(s.name)+'</span><span class="muted">'+esc(s.manager)+(s.id===myId()?' · you':'')+'</span></td><td>'+rec(s)+'</td><td>'+fmt(s.h2hExpected,2)+'</td><td class="bar-cell"><strong class="'+cls(s.luck)+'">'+signed(s.luck,2)+'</strong><div class="diverging"><div class="bar-half left-half"><i style="width:'+Math.max(0,-s.luck/max*100)+'%"></i></div><div class="bar-half"><i style="width:'+Math.max(0,s.luck/max*100)+'%"></i></div></div></td><td>'+s.closeWins+'–'+s.closeLosses+'</td><td>'+s.hardLosses+'</td><td>'+s.softWins+'</td></tr>',{1:[s=>winRate(s.wins,s.losses,s.ties),'desc','winning percentage'],2:s=>s.h2hExpected,3:s=>s.luck,4:[s=>winRate(s.closeWins,s.closeLosses),'desc','close-game winning percentage'],5:s=>s.hardLosses,6:s=>s.softWins},[3,'desc']));
  const explanation='<div class="note explain"><strong>Reading the index:</strong> If you beat 8 of the other 11 teams in a week, you had a '+fmt(8/11*100,0)+'% chance of winning against a random opponent. Sum those chances across the season and subtract from your actual wins. Close games are within 5 points; hard losses and soft wins are based on scoring above or below the weekly midpoint.</div>';
  return header+awards+standings+explanation+panel(t.name+' · weekly scores','Your actual score vs your opponent',trend(t));
}
function injuryTab(){
  const data=model.injury;
  if(!data)return '<div class="empty"><h3>Historical injury data unavailable for this season</h3><p>We won’t guess injuries from zero-point games. Schedule luck and trade replays are still available.</p></div>';
  const teams=data.teams.filter(t=>teamFilter==='all'||t.id===teamFilter),rows=data.players.filter(r=>teamFilter==='all'||r.tid===teamFilter),worst=teams[0],best=teams.at(-1),least=teams.slice().sort((a,b)=>a.missed-b.missed||a.burden-b.burden)[0],big=rows[0];
  return '<div class="note explain">Source: <a href="https://github.com/nflverse/nflverse-data" target="_blank" rel="noopener">nflverse</a> · '+esc(data.coverage)+' · data through week '+data.sourceWeek+'. Counts only rostered players with zero or missing fantasy points and a recorded Out/reserve designation. Points at risk are descriptive estimates, not actual points lost.</div>'+
    '<div class="award-grid">'+(worst?award('Biggest injury burden',worst.name,fmt(worst.burden,0)+' estimated points at risk · '+worst.missed+' unavailable player-weeks','bad'):'')+(best?award('Lowest injury burden',best.name,fmt(best.burden,0)+' estimated points at risk · '+best.missed+' unavailable player-weeks','good'):'')+(least?award('Fewest reported injury absences',least.name,least.missed+' unavailable player-weeks','good'):'')+(big?award('Costliest individual injury',playerName(big.id),teamName(big.tid)+' · '+big.weeks.length+' unavailable weeks · '+fmt(big.points,0)+' est. points at risk','bad'):'')+'</div>'+
    panel('Injury burden by manager','Estimated points at risk = healthy average weekly fantasy points × healthy starter rate × reported unavailable weeks (minimum 2 healthy observations).',table('injury-teams',['Manager','Unavailable player-weeks','Affected players','Estimated pts at risk','Weeks with estimate'],teams,t=>'<tr class="'+(t.id===myId()?'my-row':'')+'"><td>'+esc(t.name)+'</td><td>'+t.missed+'</td><td>'+t.players+'</td><td>'+fmt(t.burden,1)+'</td><td>'+t.estimatedWeeks+' / '+t.missed+'</td></tr>',{1:t=>t.missed,2:t=>t.players,3:t=>t.burden,4:[t=>t.estimatedWeeks,'desc','number of estimated weeks']},[3,'desc']))+
    panel('Injury casualties','The most expensive injuries, not simply the most players injured. Players without enough healthy observations have no point estimate.',table('injury-players',['Player','Manager','Weeks unavailable','Designation','Healthy avg','Est. pts at risk'],rows,r=>'<tr><td><strong>'+esc(playerName(r.id))+'</strong></td><td>'+esc(teamName(r.tid))+'</td><td>'+r.weeks.join(', ')+'</td><td>'+esc(r.reasons.join('; '))+'</td><td>'+fmt(r.healthyAvg)+'</td><td>'+fmt(r.points)+'</td></tr>',{2:[r=>r.weeks.length,'desc','number of weeks unavailable'],4:r=>r.healthyAvg,5:r=>r.points},[5,'desc']));
}
function replayTab(){
  const replay=model.replay;
  if(!replay)return '<div class="empty">No completed weekly matchups or supported lineup slots.</div>';
  if(!model.trades.length)return '<div class="empty">No trades to reverse. Actual and no-trade records are identical.</div>';
  const rows=replay.all.rows,t=rows.find(x=>x.id===(teamFilter==='all'?myId():teamFilter))||rows[0],benefit=rows.slice().sort((a,b)=>a.deltaWins-b.deltaWins||a.delta-b.delta)[0],hurt=rows.slice().sort((a,b)=>b.deltaWins-a.deltaWins||b.delta-a.delta)[0];
  const actual=t.actualRecord[0]+'–'+t.actualRecord[1]+(t.actualRecord[2]?'–'+t.actualRecord[2]:'');
  return '<div class="kpis">'+kpi('Your actual record',actual,'Actual finish #'+t.actualRank)+kpi('Without trades',rec(t),'Replay finish #'+t.rank)+kpi('Estimated win impact',signed(-t.deltaWins,1),'Wins gained from making trades',cls(-t.deltaWins))+kpi('Matchups changed',String(replay.all.flips),'Entire league')+'</div>'+
    '<div class="award-grid">'+award('Best trading season',benefit.name,signed(-benefit.deltaWins,1)+' estimated wins from trades · '+signed(-benefit.delta,1)+' pts','good')+award('Worst trading season',hurt.name,signed(-hurt.deltaWins,1)+' estimated wins from trades · '+signed(-hurt.delta,1)+' pts','bad')+'</div>'+
    panel('What if no trades happened?','Estimated head-to-head standings with the same schedule. Positive change means a team would have won more without trading.',table('replay-standings',['Replay finish','Team','Actual finish','Actual record','Without trades','Win change','Points change'],rows,r=>'<tr class="'+(r.id===t.id?'my-row':'')+'"><td>#'+r.rank+'</td><td>'+esc(r.name)+'</td><td>#'+r.actualRank+'</td><td>'+r.actualRecord[0]+'–'+r.actualRecord[1]+(r.actualRecord[2]?'–'+r.actualRecord[2]:'')+'</td><td><strong>'+rec(r)+'</strong></td><td class="'+cls(r.deltaWins)+'">'+signed(r.deltaWins,1)+'</td><td class="'+cls(r.delta)+'">'+signed(r.delta,1)+'</td></tr>',{0:[r=>r.rank,'asc'],2:[r=>r.actualRank,'asc'],3:[r=>winRate(...r.actualRecord),'desc','winning percentage'],4:[r=>winRate(r.wins,r.losses,r.ties),'desc','winning percentage'],5:r=>r.deltaWins,6:r=>r.delta},[0,'asc']))+
    panel(t.name+' · matchups that flip','Only matchups where the estimated result changes.',table('replay-flips',['Week','Opponent','Actual result','Replay result','Your replay score','Opponent replay score'],t.flips,f=>'<tr><td>W'+f.week+'</td><td>'+esc(teamName(f.opponent))+'</td><td>'+(['Loss','Win'][f.from]||'Tie')+'</td><td>'+(['Loss','Win'][f.to]||'Tie')+'</td><td>'+fmt(f.replay)+'</td><td>'+fmt(f.opponentReplay)+'</td></tr>',{0:[f=>f.week,'asc'],4:f=>f.replay,5:f=>f.opponentReplay},[0,'asc']))+
    '<div class="note explain"><strong>What this means:</strong> We reverse trades in each actual weekly roster, most recent first, only where the player still belongs to the trade recipient. Waivers/drops remain as recorded; later decisions are not reimagined. We select legal lineups in both real and reversed rosters by prior four observed weeks of production (position median for players with no prior data; actual starters break ties), score them with observed weekly points, and add only the estimated difference to actual scores. Missing scores are excluded ('+replay.all.unknown+' reversed player-weeks had no recorded score). This is a constrained estimate, not an exact parallel season. Non-player assets, median games, divisions and playoffs are not modeled.</div>';
}
function draftTab(){
  let rows=model.drafts.filter(r=>teamFilter==='all'||r.rosterId===teamFilter);
  const count=rows.length, spend=sum(rows,r=>r.price||0), teamRows=[...model.team.values()].filter(t=>teamFilter==='all'||t.id===teamFilter);
  if(!count)return '<div class="empty"><h3>No draft picks found</h3><p>This season may have no completed draft or the selected manager did not draft any players.</p></div>';
  const auction=rows.some(r=>r.draftType==='auction');
  const eligibleRows=rows.filter(r=>Number.isFinite(r.valueScore)),bargain=eligibleRows.slice().sort((a,b)=>b.valueScore-a.valueScore)[0],bust=eligibleRows.slice().sort((a,b)=>a.valueScore-b.valueScore)[0];
  const richBust=auction?eligibleRows.filter(r=>r.price>=10).sort((a,b)=>a.valueScore-b.valueScore||b.price-a.price)[0]:bust;
  const fortune=auction?rows.filter(r=>r.price>0&&r.starts>=Math.min(4,model.completedWeeks.length)).sort((a,b)=>b.pts/b.price-a.pts/a.price)[0]:null;
  const priceLabel=r=>r.price!==null?'$'+fmt(r.price,0):'Pick '+r.pick;
  const draftCasualty=model.injury?.players.filter(i=>rows.some(r=>r.playerId===i.id&&r.rosterId===i.tid)&&i.points!=null).slice().sort((a,b)=>b.points-a.points)[0];const casualtyPick=draftCasualty&&rows.find(r=>r.playerId===draftCasualty.id&&r.rosterId===draftCasualty.tid);
  const awards='<div class="award-grid">'+(bargain?award('Biggest draft bargain',bargain.label.name,teamName(bargain.rosterId)+' · '+priceLabel(bargain)+' · '+fmt(bargain.observedPoints)+' observed pts','good'):'')+(richBust?award(auction?'Biggest auction tragedy':'Biggest draft disappointment',richBust.label.name,teamName(richBust.rosterId)+' · '+priceLabel(richBust)+' · '+fmt(richBust.observedPoints)+' observed pts','bad'):'')+(fortune?award('Best points per dollar',fortune.label.name,teamName(fortune.rosterId)+' · '+priceLabel(fortune)+' · '+fmt(fortune.pts/fortune.price,1)+' starter pts/$','good'):'')+(casualtyPick?award('Unluckiest injury pick',casualtyPick.label.name,teamName(casualtyPick.rosterId)+' · '+priceLabel(casualtyPick)+' · '+draftCasualty.weeks.length+' reported unavailable weeks · '+fmt(draftCasualty.points,0)+' est. pts at risk','bad'):'')+'</div>';
  const stats='<div class="kpis">'+kpi('Drafted players',String(count),'Completed drafts')+kpi('Starter points',fmt(sum(rows,r=>r.pts)),'Credited to drafting team')+kpi(auction?'Auction spend':'Teams drafting',auction?'$'+fmt(spend,0):String(teamRows.filter(t=>t.draftPicks).length),'Recorded draft capital')+kpi('Observed player weeks',fmt(sum(rows,r=>r.observedWeeks),0),'League-wide on-roster data')+'</div>';
  const picksFor=t=>model.drafts.filter(r=>r.rosterId===t.id);
  const avgValue=t=>{const gains=picksFor(t).filter(r=>Number.isFinite(r.valueScore));return gains.length?sum(gains,r=>r.valueScore)/gains.length:null;};
  const pointsRank=t=>model.completedWeeks.length?1+model.standings.filter(x=>x.points>t.points).length:null;
  const actualRank=t=>model.completedWeeks.length?t.rank:null;
  const teamTable=panel('Draft returns by manager','Draft-attributed starter points vs actual team scoring and head-to-head placement through completed regular-season weeks. Placement uses win percentage then points; playoffs, divisions and median games are excluded.',table('draft-teams',['Team','Picks',auction?'Spend':'Draft','Starter pts','Avg value score','Actual points','Points rank','Actual placement'],teamRows,t=>{
    const picks=model.drafts.filter(r=>r.rosterId===t.id);const gains=picks.filter(r=>Number.isFinite(r.valueScore));
    return '<tr class="'+(t.id===myId()?'my-row':'')+'"><td>'+esc(t.name)+'</td><td>'+picks.length+'</td><td>'+(auction?'$'+fmt(sum(picks,r=>r.price||0),0):'—')+'</td><td>'+fmt(t.draftPts)+'</td><td class="'+cls(gains.length?sum(gains,r=>r.valueScore)/gains.length:0)+'">'+(gains.length?signed(sum(gains,r=>r.valueScore)/gains.length,1):'—')+'</td><td>'+fmt(model.completedWeeks.length?t.points:null)+'</td><td>'+(pointsRank(t)===null?'—':'#'+pointsRank(t))+'</td><td>'+(actualRank(t)===null?'—':'#'+actualRank(t))+'</td></tr>';
  },{1:t=>picksFor(t).length,...(auction?{2:t=>sum(picksFor(t),r=>r.price||0)}:{}),3:t=>t.draftPts,4:avgValue,5:t=>model.completedWeeks.length?t.points:null,6:[pointsRank,'asc'],7:[actualRank,'asc']}));
  return awards+stats+teamTable+panel('Draft pick value','Value score compares spending or pick-order percentile to observed production percentile at the same position. Positive is a bargain; unrostered weeks are not imputed. Minimum 3 comparable players and 4 observed weeks (or all completed weeks).',table('draft-picks',['Player','Drafting team','Capital','Starter pts','Observed pts','Weeks observed','Value score'],rows,r=>'<tr class="'+(r.rosterId===myId()?'my-row':'')+'"><td><span class="team-name">'+esc(r.label.name)+'</span><span class="muted">'+esc(r.label.pos)+'</span></td><td>'+esc(teamName(r.rosterId))+'</td><td>'+(r.price!==null?'$'+fmt(r.price,0):'Pick '+r.pick)+'</td><td>'+fmt(r.pts)+'</td><td>'+fmt(r.observedPoints)+'</td><td>'+r.observedWeeks+' / '+model.completedWeeks.length+'</td><td class="'+cls(r.valueScore)+'">'+signed(r.valueScore,1)+'</td></tr>',{2:[r=>auction?r.price:r.pick,auction?'desc':'asc',auction?'auction price':'pick number'],3:r=>r.pts,4:r=>r.observedPoints,5:r=>r.observedWeeks,6:r=>r.valueScore},[6,'desc']));
}
function tradesTab(){
  let trades=model.trades.filter(t=>teamFilter==='all'||t.sides.some(s=>s.id===teamFilter));
  const visible=t=>teamFilter==='all'?t.sides:t.sides.filter(s=>s.id===teamFilter);
  const value=s=>s.replayPoints;
  const tradeMetrics={best:s=>s.replayPoints,worst:s=>s.replayPoints,wins:s=>s.replayWins,losses:s=>s.replayWins,
    netHigh:s=>s.net,netLow:s=>s.net,receivedHigh:s=>s.pts,receivedLow:s=>s.pts,
    sentHigh:s=>s.sentPts,sentLow:s=>s.sentPts,startsHigh:s=>s.starts,startsLow:s=>s.starts};
  const direction=['worst','losses','netLow','receivedLow','sentLow','startsLow','oldest'].includes(sortMode)?'asc':'desc';
  const metric=tradeMetrics[sortMode];
  trades=sortNumericRows(trades,t=>metric?sideExtreme(visible(t),metric,direction):t.time,direction);
  const sides=trades.flatMap(visible);
  const ranked=trades.flatMap(t=>visible(t).map(s=>({t,s}))).filter(x=>x.s.replayPoints!=null).sort((a,b)=>value(b.s)-value(a.s));
  const top=ranked[0],bottom=ranked.at(-1),byWins=ranked.filter(x=>x.s.replayWins!=null).slice().sort((a,b)=>b.s.replayWins-a.s.replayWins||value(b.s)-value(a.s)),topWins=byWins[0],bottomWins=byWins.at(-1);
  const assets=s=>s.received.map(e=>playerName(e.playerId)).join(', ')||'No players';
  const awards='<div class="award-grid">'+(top?award('Biggest trade win · points',teamName(top.s.id),assets(top.s)+' · '+signed(value(top.s),1)+' '+(top.s.replayPoints==null?'realized pts':'estimated lineup pts')+(top.s.replayWins==null?'':' · '+signed(top.s.replayWins,1)+' wins'),'good'):'')+(bottom?award('Biggest trade loss · points',teamName(bottom.s.id),assets(bottom.s)+' · '+signed(value(bottom.s),1)+' '+(bottom.s.replayPoints==null?'realized pts':'estimated lineup pts')+(bottom.s.replayWins==null?'':' · '+signed(bottom.s.replayWins,1)+' wins'),'bad'):'')+(topWins?award('Most wins created',teamName(topWins.s.id),assets(topWins.s)+' · '+signed(topWins.s.replayWins,1)+' estimated wins','good'):'')+(bottomWins?award('Most wins lost',teamName(bottomWins.s.id),assets(bottomWins.s)+' · '+signed(bottomWins.s.replayWins,1)+' estimated wins','bad'):'')+'</div>';
  const impact=model.replay?.all?.rows||[], selectedImpact=impact.find(t=>t.id===(teamFilter==='all'?myId():teamFilter));
  const totals='<div class="kpis">'+kpi('Completed trades',String(trades.length),'Player and pick trades')+kpi('Estimated lineup points gained',signed(selectedImpact?-selectedImpact.delta:null),'Vs no league trades · '+(selectedImpact?.name||'No team selected'))+kpi('Estimated wins gained',signed(selectedImpact?-selectedImpact.deltaWins:null),'Joint replay, not summed trades')+kpi('Trades with picks',String(trades.filter(t=>t.picks.length).length),'Picks not valued')+'</div>';
  const leaderboard=panel('Replacement-adjusted trade impact by manager','Joint no-trade replay with position-eligible replacement starters. Positive means trading improved the modeled outcome.',table('trade-impact',['Team','Estimated points gained','Estimated wins gained','Actual finish','No-trade finish'],impact.slice().sort((a,b)=>a.delta-b.delta),t=>'<tr class="'+(t.id===myId()?'my-row':'')+'"><td>'+esc(t.name)+'</td><td class="'+cls(-t.delta)+'">'+signed(-t.delta)+'</td><td class="'+cls(-t.deltaWins)+'">'+signed(-t.deltaWins)+'</td><td>#'+t.actualRank+'</td><td>#'+t.rank+'</td></tr>',{1:t=>-t.delta,2:t=>-t.deltaWins,3:[t=>t.actualRank,'asc'],4:[t=>t.rank,'asc']},[1,'desc']));
  const header='<div class="section-heading"><div><h3>Trade outcomes</h3><div class="subtle">Estimated value: replay the season without this trade alone, then compare lineup points and record. Actual starter returns are shown separately; picks are not valued. Sort by the highest or lowest visible manager value per trade.</div></div>'+sortControl([['','Most recent'],['best','Best estimated points'],['worst','Worst estimated points'],['wins','Most wins created'],['losses','Most wins lost'],['receivedHigh','Most received starter points'],['receivedLow','Fewest received starter points'],['sentHigh','Most sent starter points'],['sentLow','Fewest sent starter points'],['startsHigh','Most received starter appearances'],['startsLow','Fewest received starter appearances'],['oldest','Oldest first']])+'</div>';
  if(!trades.length)return totals+header+'<div class="empty">No completed trades found for this selection.</div>';
  return awards+totals+leaderboard+header+'<div class="trade-list">'+trades.map(t=>'<article class="panel trade"><div class="trade-top"><span>'+esc(date(t.time))+' · transaction week '+t.week+'</span><span class="chip">Completed'+(t.picks.length?' · includes picks':'')+'</span></div><div class="trade-sides">'+t.sides.map(s=>'<div class="trade-side"><h3>'+esc(teamName(s.id))+(s.id===myId()?' <span class="chip green">You</span>':'')+'</h3>'+(s.replayPoints!=null?'<div class="metric"><span class="subtle">Estimated lineup & record impact</span><strong class="'+cls(s.replayPoints)+'">'+signed(s.replayPoints)+' pts · '+signed(s.replayWins,1)+' wins</strong></div>':'')+'<div class="metric"><span class="subtle">Received starter points (descriptive)</span><strong>'+fmt(s.pts)+'</strong></div>'+(!s.received.length?'<div class="muted">No players received</div>':s.received.map(e=>'<div class="asset"><span><span class="asset-name">'+esc(playerName(e.playerId))+'</span><span class="muted"> · '+esc(model.player(e.playerId).pos)+'</span></span><span class="asset-points">'+fmt(e.pts)+'<br><span class="muted">'+e.starts+' starts</span></span></div>').join(''))+'<div class="trade-out">Sent: '+(s.sent.length?s.sent.map(id=>esc(playerName(id))).join(', '):'No players')+' · '+fmt(s.sentPts)+' starter pts elsewhere</div></div>').join('')+'</div>'+(t.picks.length||t.budget.length?'<div class="transaction-extra">'+t.picks.map(p=>esc(p.season+' round '+p.round+' (original '+teamName(p.roster_id)+') → '+teamName(p.owner_id))).join(' · ')+(t.budget.length?' · Includes FAAB transfers':'')+' · Non-player assets are not valued.</div>':'')+'</article>').join('')+'</div>';
}
function waiversTab(){
  const rows=model.waivers.filter(r=>teamFilter==='all'||r.teamId===teamFilter);
  const teams=model.standings.filter(t=>teamFilter==='all'||t.id===teamFilter).slice().sort((a,b)=>b.waiverPts-a.waiverPts);
  const totals='<div class="kpis">'+kpi('Successful acquisitions',String(rows.length),'Waiver claims + free agents')+kpi('Starter points',fmt(sum(rows,r=>r.pts)),'While held after acquisition')+kpi('FAAB spent','$'+fmt(sum(rows,r=>r.bid),0),'Completed claims')+kpi('Starter appearances',String(sum(rows,r=>r.starts)),'Credited to the acquiring manager')+'</div>';
  return totals+panel('Waiver performance by manager','Starter production and FAAB spent; no hypothetical replacement-point credit.',table('waiver-teams',['Team','Acquisitions','FAAB','Starter pts','Pts per claim'],teams,t=>'<tr class="'+(t.id===myId()?'my-row':'')+'"><td>'+esc(t.name)+'</td><td>'+t.waiverCount+'</td><td>$'+fmt(t.faab,0)+'</td><td>'+fmt(t.waiverPts)+'</td><td>'+fmt(t.waiverCount?t.waiverPts/t.waiverCount:null)+'</td></tr>',{1:t=>t.waiverCount,2:t=>t.faab,3:t=>t.waiverPts,4:t=>t.waiverCount?t.waiverPts/t.waiverCount:null},[3,'desc']))+panel('Successful waiver claims & free agents','Only completed acquisitions; production stops being credited when a player is acquired through a later transaction.',table('waiver-claims',['Date','Manager','Added','Dropped','FAAB','Starts','Starter pts'],rows,r=>'<tr class="'+(r.teamId===myId()?'my-row':'')+'"><td>'+esc(date(r.time))+'</td><td>'+esc(teamName(r.teamId))+'</td><td>'+r.adds.map(e=>'<span class="asset-name">'+esc(playerName(e.playerId))+'</span>').join('<br>')+'</td><td>'+r.drops.map(p=>esc(playerName(p))).join('<br>')+'</td><td>$'+fmt(r.bid,0)+'</td><td>'+r.starts+'</td><td>'+fmt(r.pts)+'</td></tr>',{0:r=>r.time,4:r=>r.bid,5:r=>r.starts,6:r=>r.pts},[6,'desc']));
}
function renderTab(){
  if(!model)return;
  $('tab-content').innerHTML=({overview,injury:injuryTab,draft:draftTab,trades:tradesTab,replay:replayTab,waivers:waiversTab}[tab]||overview)();
  bindTableSorting($('tab-content'));
  const s=$('sort-select');if(s)s.onchange=e=>{sortMode=e.target.value;renderTab();};
}
$('methodology').innerHTML='<h2>How the numbers work</h2><details open><summary>Schedule luck</summary><p>For each completed head-to-head week, expected wins are the fraction of other league teams that the manager would have beaten, with half credit for ties. Actual wins minus expected wins measures schedule luck. All-play rank is based on all-play winning percentage. H2H ranks use winning percentage then points for; league-specific divisions, median games, commissioner seeding and playoff outcomes are not simulated.</p></details><details><summary>Draft returns</summary><p>Starter points are credited to the team that drafted a player during weeks when Sleeper records that player as a starter and the draft is their most recent acquisition on that roster. Actual team points include all recorded lineup contributions and scoring overrides; points rank and head-to-head placement are league-wide across completed regular-season weeks. Draft rank gain compares draft capital (auction price or snake pick) to league-observed weekly fantasy production for the same draft class. Players with no observed scores are excluded from rank gain. Missing unrostered weeks, positional scarcity and injury context are not imputed.</p></details><details><summary>Trade outcomes</summary><p>Trade rankings use position-aware lineup replay, including eligible replacement starters and FLEX slots. Individual deals are evaluated by reversing that deal alone; manager-level impact reverses all league trades jointly, because individual effects are not additive. Received and sent starter points are descriptive only, not trade value. Picks and FAAB are not valued.</p></details><details><summary>Injury burden & counterfactuals</summary><p>Injury reports are not a complete game participation record. Estimated points at risk use observed healthy points and starter rate, not points actually lost; unknown healthy history is excluded. Sources: <a href="https://github.com/nflverse/nflverse-data">nflverse</a> (CC BY 4.0), weekly reports and recent roster reserve snapshots. Trade replay uses a prior-week lineup rule on actual and reversed weekly rosters, then applies modeled score differences to actual matchup results. This holds the schedule, waivers and drops fixed; later dependent decisions are not reimagined. It excludes future dynasty pick value and is not an exact alternative universe.</p></details><details><summary>Waivers and attribution</summary><p>Completed waiver and free-agent additions count toward acquisitions; failed claims do not. Sleeper’s transaction leg and timestamp order, plus actual weekly starter snapshots, determine acquisition attribution. Midweek moves, historical commissioner changes, co-owned teams, missing transactions and old dynasty carryovers can be ambiguous. Unattributed starts fall into inherited/unknown or other. Points overrides may differ from individual starter totals.</p></details><details><summary>Data and coverage</summary><p>All analysis is computed in your browser from Sleeper’s public read-only API. League-specific scoring is already reflected in recorded weekly points. Only completed regular-season weeks are included. No login or external valuation is required. Optional public injury snapshots are bundled from nflverse (CC BY 4.0); the injury view explains coverage and source. We do not upload your results. This is an unofficial, non-commercial MVP.</p></details>';
$('methodology').hidden=false;
$('method-link').onclick=()=>{$('methodology').scrollIntoView({behavior:'smooth'});};
if(q.get('username'))$('username').value=q.get('username');
async function initializeSeason(){
  // Prefer Sleeper’s active NFL season when no season is specified. Never let a
  // delayed state response overwrite a user's selection or an in-flight search.
  if(!q.has('season')){
    const state=await Promise.race([get('/state/nfl').catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),1500))]);
    if(request!==0||seasonTouched)return;
    const active=Number(state?.season);
    if(Number.isInteger(active)&&active>=2017&&active<=nowYear+1){years(Math.max(nowYear+1,active));seasonSel.value=String(active);}
  }
  if(request===0&&!seasonTouched&&q.get('username'))search($('username').value,seasonSel.value,q.get('league'));
}
initializeSeason();
