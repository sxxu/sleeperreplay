import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/analysis.mjs';
import {chooseLineup,makeReplay,injuryLuck} from '../src/replay.mjs';
function fixture(){
 const players={a:{full_name:'A',position:'RB',gsis_id:'aa'},b:{full_name:'B',position:'RB'},c:{full_name:'C',position:'RB'}};
 const row=(roster_id,player,points,bench=[])=>({roster_id,matchup_id:1,points,starters:[player],starters_points:[points],players:[player,...bench.map(x=>x[0])],players_points:{[player]:points,...Object.fromEntries(bench)}});
 return {league:{roster_positions:['RB','BN'],season:'2026',settings:{}},rosters:[{roster_id:1,owner_id:'u1'},{roster_id:2,owner_id:'u2'}],users:[],players,drafts:[],transactions:[{transaction_id:'t',status:'complete',type:'trade',leg:2,adds:{a:2,b:1},drops:{a:1,b:2},roster_ids:[1,2]}],weeks:[{week:1,rows:[row(1,'a',10,[['c',3]]),row(2,'b',4)]},{week:2,rows:[row(1,'b',3,[['c',1]]),row(2,'a',15)]},{week:3,rows:[row(1,'b',5,[['c',0]]),row(2,'a',0)]}]};
}
test('lineup uses flex slots without stealing a required player',()=>{const p={a:['RB'],b:['RB'],c:['WR']},v={a:9,b:8,c:7};assert.deepEqual(new Set(chooseLineup(['a','b','c'],['FLEX','WR','RB'],id=>p[id],id=>v[id])),new Set(['a','b','c']));});
test('replay reverses trades after trade week only, preserves schedule, finds actual win flips',()=>{const f=fixture(),m=analyze(f),r=makeReplay(f,m);const t=r.all.rows.find(x=>x.id==='1');assert.equal(t.delta,7);assert.equal(t.deltaWins,0);assert.deepEqual(t.flips.map(x=>x.week),[2,3]);assert.equal(m.trades[0].sides.find(x=>x.id==='1').replayPoints,-7);});
test('injury report requires designation and zero score; uses healthy observed sample and start frequency',()=>{const f=fixture(),m=analyze(f),d={coverage:'test',weeks:{1:{},2:{},3:{gsis:{aa:'Out'}}}};const i=injuryLuck(f,m,d),t=i.teams.find(x=>x.id==='2');assert.equal(t.missed,1);assert.equal(t.burden,12.5);assert.equal(i.players.length,1);});
