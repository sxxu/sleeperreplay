import test from 'node:test';
import assert from 'node:assert/strict';
import {compareNumbers,sortNumericRows,winRate,sideExtreme} from '../src/sort.mjs';

test('sorts signed numbers numerically, puts missing last both ways and keeps stable ties',()=>{
  const rows=[{id:1,v:10},{id:2,v:-5},{id:3,v:null},{id:4,v:100},{id:5,v:10},{id:6,v:NaN},{id:7,v:0}];
  assert.deepEqual(sortNumericRows(rows,r=>r.v,'desc').map(r=>r.id),[4,1,5,7,2,3,6]);
  assert.deepEqual(sortNumericRows(rows,r=>r.v,'asc').map(r=>r.id),[2,7,1,5,4,3,6]);
  assert.equal(compareNumbers(null,0,'asc'),1);
});
test('records use winning percentage with half credit for ties',()=>{
  assert.equal(winRate(3,2,1),3.5/6);
  assert.equal(winRate(0,0),null);
});
test('trade sorting uses extreme visible side with known values only',()=>{
  const sides=[{net:-25},{net:25},{net:null}];
  assert.equal(sideExtreme(sides,s=>s.net),25);
  assert.equal(sideExtreme(sides,s=>s.net,'asc'),-25);
  assert.equal(sideExtreme([{net:null}],s=>s.net),null);
});
