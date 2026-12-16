import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/analysis.mjs';
import {regularSeasonEnd,mapLimit} from '../src/api.mjs';

const fixture=()=>{
  const ids=['1','2','3','4'];
  const mk=(id,points,matchup_id,starters,starterPts,other={})=>({roster_id:Number(id),points,matchup_id,starters,starters_points:starterPts,players_points:{...Object.fromEntries(starters.map((p,i)=>[p,starterPts[i]])),...other}});
  return {
    league:{season:'2026',settings:{}},state:{season:'2026',season_start_date:'2026-09-09'},
    rosters:ids.map(id=>({roster_id:Number(id),owner_id:'u'+id})),
    users:ids.map(id=>({user_id:'u'+id,display_name:'Manager '+id,metadata:{team_name:'Team '+id}})),players:{},
    drafts:[{draft_id:'draft',type:'auction',start_time:Date.parse('2026-08-01'),picks:[
      {roster_id:1,player_id:'a',pick_no:1,metadata:{amount:'40',first_name:'Player',last_name:'A'}},
      {roster_id:2,player_id:'b',pick_no:2,metadata:{amount:'10'}},
      {roster_id:3,player_id:'c',pick_no:3,metadata:{amount:'20'}}
    ]}],
    transactions:[
      {transaction_id:'trade1',status:'complete',type:'trade',leg:2,status_updated:Date.parse('2026-09-16'),adds:{a:2,b:1},drops:{a:1,b:2},roster_ids:[1,2]},
      {transaction_id:'waiver1',status:'complete',type:'waiver',leg:2,status_updated:Date.parse('2026-09-17'),adds:{d:1},settings:{waiver_bid:7},roster_ids:[1]},
      {transaction_id:'waiver2',status:'failed',type:'waiver',leg:2,adds:{x:4},settings:{waiver_bid:40}}
    ],
    weeks:[
      {week:1,rows:[mk(1,100,1,['a'],[100]),mk(2,98,1,['b'],[98]),mk(3,90,2,['c'],[90]),mk(4,105,2,['z'],[105])]},
      {week:2,rows:[mk(1,70,2,['b','d'],[40,30]),mk(2,95,1,['a'],[95]),mk(3,70,1,['c'],[70]),mk(4,90,2,['z'],[90])]}
    ]
  };
};

test('schedule luck uses all other teams, ties and real pairings',()=>{
  const a=analyze(fixture()), t=a.team.get('1');
  assert.equal(t.wins,1);assert.equal(t.losses,1);assert.equal(t.points,170);
  assert.ok(Math.abs(t.h2hExpected-(2/3+0.5/3))<1e-9);
  assert.ok(Math.abs(t.luck-(1-2.5/3))<1e-9);
  assert.equal(a.completedWeeks.length,2);
});
test('draft credits original manager only, trade credits destination, failed claims ignored',()=>{
  const a=analyze(fixture()), t=a.team.get('1');
  assert.equal(t.draftPts,100);assert.equal(t.tradePts,40);assert.equal(t.waiverPts,30);
  assert.equal(t.faab,7);assert.equal(a.waivers.length,1);
  const trade=a.trades[0].sides.find(s=>s.id==='1');assert.equal(trade.pts,40);assert.equal(trade.sentPts,95);assert.equal(trade.net,-55);
  const pick=a.drafts.find(p=>p.playerId==='a');assert.equal(pick.observedPoints,195);assert.equal(pick.pts,100);assert.equal(pick.price,40);
});
test('reacquisition creates a distinct stint and no duplicate starter attribution',()=>{
  const f=fixture();
  f.transactions.push({transaction_id:'trade2',status:'complete',type:'trade',leg:3,status_updated:Date.parse('2026-09-23'),adds:{a:1,b:2},drops:{a:2,b:1},roster_ids:[1,2]});
  f.weeks.push({week:3,rows:[{roster_id:1,points:22,matchup_id:1,starters:['a'],starters_points:[22],players_points:{a:22}},{roster_id:2,points:5,matchup_id:1,starters:['b'],starters_points:[5],players_points:{b:5}}]});
  const a=analyze(f);
  assert.equal(a.team.get('1').draftPts,100);assert.equal(a.team.get('1').tradePts,62);
  assert.equal(a.trades[0].sides.find(s=>s.id==='2').pts,95);assert.equal(a.trades[1].sides.find(s=>s.id==='1').pts,22);
});
test('commissioner override and empty lineup slot handled without inventing scores',()=>{
  const f=fixture();f.weeks[0].rows[0].custom_points=80;f.weeks[0].rows[0].starters.push('0');f.weeks[0].rows[0].starters_points.push(0);
  const t=analyze(f).team.get('1');assert.equal(t.points,150);assert.equal(t.wins,0);assert.equal(t.starts,3);
});
test('regular season bounded by playoffs and last scored leg',()=>{
  assert.equal(regularSeasonEnd({season:'2026',status:'post_season',settings:{playoff_week_start:15,last_scored_leg:16}},{season:'2026',week:16}),14);
  assert.equal(regularSeasonEnd({season:'2026',status:'in_season',settings:{playoff_week_start:15,last_scored_leg:8}},{season:'2026',week:10}),8);
  assert.equal(regularSeasonEnd({season:'2027',status:'pre_draft',settings:{}},{season:'2026',week:15}),0);
});
test('bounded mapping preserves ordering',async()=>{
  let active=0,peak=0;
  const out=await mapLimit([3,2,1,0],2,async n=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,n*2));active--;return n*n;});
  assert.deepEqual(out,[9,4,1,0]);assert.equal(peak,2);
});
