import test from 'node:test';
import assert from 'node:assert/strict';
import {executiveSummary,summaryText} from '../src/summary.mjs';

const fixture = ()=>({
  league:{name:'Example league',season:'2026'},completedWeeks:[1,2,3],
  standings:[
    {id:'1',name:'Team A',games:3,luck:1.1,waiverCount:2,waiverPts:22},
    {id:'2',name:'Team B',games:3,luck:-1.1,waiverCount:3,waiverPts:30},
    {id:'3',name:'Team C',games:3,luck:0,waiverCount:1,waiverPts:1}
  ],
  injury:{teams:[{name:'Team A',estimatedWeeks:4,burden:20},{name:'Team B',estimatedWeeks:1,burden:8},{name:'Team C',estimatedWeeks:5,burden:40}]},
  trades:[
    {sides:[{id:'1',pts:12,sentPts:5,starts:1},{id:'2',pts:5,sentPts:12,starts:1}]},
    {sides:[{id:'3',pts:20,sentPts:2,starts:1},{id:'2',pts:2,sentPts:20,starts:1}]}
  ],
  waivers:[{teamId:'1',starts:1},{teamId:'2',starts:2},{teamId:'3',starts:1}],
  replay:{all:{rows:[{id:'1',delta:-100},{id:'3',delta:50}]}},
});
test('summary selects four league-wide leaders using realized net trade points',()=>{
  const summary=executiveSummary(fixture());
  assert.deepEqual(summary.tiles.map(t=>[t.teams[0],t.value]),[['Team A','+1.10 wins'],['Team C','40.0 pts'],['Team C','+18.0 pts'],['Team B','30.0 pts']]);
  assert.equal(summaryText(summary),[
    'Luckiest matchup schedule: Team A — +1.10 wins (vs. expected wins from weekly scoring)',
    'Worst injury luck: Team C — 40.0 pts (Estimated points at risk from injuries)',
    'Most net points from trades: Team C — +18.0 pts (Starter points received minus sent)',
    'Best waiver performance: Team B — 30.0 pts (Starter points from waiver / free-agent adds)'
  ].join('\n'));
});
test('ties are shared rather than broken by standings',()=>{
  const f=fixture();f.standings[1].luck=1.1;
  const s=executiveSummary(f);
  assert.deepEqual(s.tiles[0].teams,['Team A','Team B']);
  assert.match(summaryText(s),/Team A \/ Team B/);
});
test('preseason and absent data never award a fake zero-point winner',()=>{
  const s=executiveSummary({league:{name:'Blank',season:'2026'},completedWeeks:[],standings:[{id:'1',name:'Team A',games:0,luck:0,waiverCount:0,waiverPts:0}],injury:null,trades:[],waivers:[]});
  assert.equal(s.period,'Preseason');
  assert.ok(s.tiles.every(t=>t.teams.length===0&&t.value==='—'));
});
test('only injuries with a point estimate qualify, and unused waiver adds do not win',()=>{
  const f=fixture();f.injury.teams.forEach(t=>t.estimatedWeeks=0);f.standings.forEach(t=>t.waiverPts=0);f.waivers.forEach(r=>r.starts=0);
  const s=executiveSummary(f);assert.equal(s.tiles[1].teams.length,0);assert.equal(s.tiles[3].teams.length,0);
});
test('trade-only picks without observed starter points are not assigned a winner',()=>{
  const f=fixture();f.trades=[{sides:[{id:'1',pts:0,sentPts:0,starts:0},{id:'2',pts:0,sentPts:0,starts:0}]}];
  assert.equal(executiveSummary(f).tiles[2].teams.length,0);
});
