import test from 'node:test';
import assert from 'node:assert/strict';

const tick = () => new Promise(resolve => setImmediate(resolve));

test('prefilled username, manual season changes, and late NFL state response', async () => {
  class Element {
    constructor(){this.value='';this.hidden=true;this.innerHTML='';this.listeners={};this.classList={add(){},toggle(){}};}
    addEventListener(name,fn){this.listeners[name]=fn;}
    querySelectorAll(){return [];}
    change(value){this.value=value;this.listeners.change();}
  }
  const elements=new Map();
  const element=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  let url='?username=season_test';
  let resolveState,resolveOld;
  const state=new Promise(resolve=>{resolveState=resolve;});
  const older=new Promise(resolve=>{resolveOld=resolve;});
  const responses=[];
  const reply=data=>({ok:true,json:async()=>data});
  const leagues=season=>['A','B'].map((name,i)=>({name:season+' '+name,league_id:String(i+1),settings:{type:0}}));
  const originals={document:globalThis.document,location:globalThis.location,history:globalThis.history,fetch:globalThis.fetch};
  try {
    globalThis.document={getElementById:element};
    globalThis.location={search:url};
    globalThis.history={replaceState(_a,_b,next){url=next;}};
    globalThis.fetch=async input=>{
      const path=new URL(input).pathname;
      responses.push(path);
      if(path.endsWith('/state/nfl'))return reply(await state);
      if(path.endsWith('/user/season_test'))return reply({username:'season_test',user_id:'season_test_id'});
      const season=path.match(/\/leagues\/nfl\/(\d{4})$/)?.[1];
      if(season==='2023')return reply(await older);
      if(season)return reply(leagues(season));
      throw new Error('Unexpected test request '+path);
    };
    await import('../src/app.mjs');
    assert.equal(element('username').value,'season_test');
    assert.match(element('season').innerHTML,/value="2024"/);
    // Manual selection before the NFL-state request returns must win.
    element('season').change('2024');
    await tick();
    assert.match(url,/season=2024/);
    assert.match(element('leagues').innerHTML,/2024 A/);
    resolveState({season:'2025'});
    await tick();
    assert.equal(element('season').value,'2024');
    // A later selection must also win over a slow previous league search.
    element('season').change('2023');
    await tick();
    element('season').change('2022');
    await tick();
    assert.match(url,/season=2022/);
    assert.match(element('leagues').innerHTML,/2022 A/);
    resolveOld(leagues('2023'));
    await tick();
    assert.match(url,/season=2022/);
    assert.doesNotMatch(element('leagues').innerHTML,/2023 A/);
    assert.ok(responses.some(path=>path.endsWith('/leagues/nfl/2024')));
  } finally {
    for(const [key,value] of Object.entries(originals)){
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
    resolveState?.({season:'2025'});resolveOld?.(leagues('2023'));
  }
});
