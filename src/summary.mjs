import {num} from './analysis.mjs';

const number = (v, decimals) => v.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
const signed = (v, decimals) => (v > 0 ? '+' : '') + number(Math.abs(v) < 1e-8 ? 0 : v, decimals);

// Preserve genuine ties instead of assigning an arbitrary award to the first roster.
function leader(rows, value) {
  const scores=rows.map(row=>({row,score:num(value(row))})).filter(x=>x.score!==null);
  if(!scores.length)return null;
  const top=Math.max(...scores.map(x=>x.score));
  return {score:top,rows:scores.filter(x=>Math.abs(x.score-top)<1e-8).map(x=>x.row).sort((a,b)=>String(a.name).localeCompare(String(b.name)))};
}

function award(key,label,result,format,detail,empty) {
  if(!result)return {key,label,teams:[],value:'—',detail:empty};
  return {key,label,teams:result.rows.map(t=>t.name),value:format(result.score),detail:detail(result.rows,result.score)};
}

/** League-wide, regular-season highlights; independent of the dashboard's team filter. */
export function executiveSummary(model) {
  const standings=model.standings||[],weeks=model.completedWeeks||[];
  const schedule=leader(standings.filter(t=>t.games>0),t=>t.luck);
  // Do not treat lack of a healthy-player baseline as an injury estimate.
  const injury=leader((model.injury?.teams||[]).filter(t=>t.estimatedWeeks>0),t=>t.burden);
  // Net realized production, not the modeled counterfactual points from adding
  // individual trade effects (which are not necessarily additive).
  const tradeTotals=new Map(standings.map(t=>[String(t.id),{name:t.name,net:0,received:0,sent:0,active:false}]));
  for(const trade of model.trades||[])for(const side of trade.sides||[]){
    const t=tradeTotals.get(String(side.id));
    if(!t)continue;
    const received=num(side.pts),sent=num(side.sentPts);
    if(received===null||sent===null)continue;
    t.received+=received;t.sent+=sent;
    t.net+=received-sent;
    if((side.starts||0)>0 || received!==0 || sent!==0)t.active=true;
  }
  const trades=weeks.length?leader([...tradeTotals.values()].filter(t=>t.active),t=>t.net):null;
  const waiverStarters=new Set((model.waivers||[]).filter(r=>r.starts>0).map(r=>String(r.teamId)));
  const waivers=weeks.length?leader(standings.filter(t=>waiverStarters.has(String(t.id))||t.waiverPts!==0&&num(t.waiverPts)!==null),t=>t.waiverPts):null;
  const tiles=[
    award('schedule','Luckiest matchup schedule',schedule,v=>signed(v,2)+' wins',()=> 'vs. expected wins from weekly scoring','No completed head-to-head matchups'),
    award('injury','Worst injury luck',injury,v=>number(v,1)+' pts',()=> 'Estimated points at risk from injuries',model.injury?'No injury-point estimates yet':'Injury data unavailable'),
    award('trades','Most net points from trades',trades,v=>signed(v,1)+' pts',()=> 'Starter points received minus sent','No realized player-trade returns'),
    award('waivers','Best waiver performance',waivers,v=>number(v,1)+' pts',()=> 'Starter points from waiver / free-agent adds','No completed waiver pickups with weekly results')
  ];
  return {league:String(model.league?.name||'League').trim(),season:String(model.league?.season||''),period:weeks.length?'Weeks '+weeks[0]+'–'+weeks.at(-1):'Preseason',tiles};
}

export function summaryText(summary) {
  return [
    summary.league+' · '+[summary.season,summary.period].filter(Boolean).join(' · '),
    'Executive summary',
    '',
    ...summary.tiles.map(t=>t.label+': '+(t.teams.length?t.teams.join(' / ')+' — '+t.value+' ('+t.detail+')':t.detail)),
    '',
    'SleeperReplay · Regular season'
  ].join('\n');
}
