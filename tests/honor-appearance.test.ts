import {expect,test,vi} from 'vitest';
import {emptyTrophyStore,readTrophyStore,TROPHIES_STORAGE_KEY,type TrophyStore} from '../src/achievements.js';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {createHonorAppearanceStore,meetsHonorUnlock,type HonorAppearanceProgress} from '../src/honor-appearance.js';
import {emptyProgress,readProgress,recordCarnivalClear,recordChallengerResult,recordGoldSaucerWin,recordTournamentRun,PROGRESS_STORAGE_KEY} from '../src/progress.js';
import {emptyCrawlLedger} from '../src/roguelike.js';
import {STORAGE} from '../src/ui-data.js';

const defaults={'card-back':'classic-card-back',table:'classic-table',frame:'classic-frame',emblem:'classic-emblem'};
const unlockedAt='2026-11-30T00:00:00.000Z';

function fixture(trophies:TrophyStore=emptyTrophyStore()) {
  const data=new Map<string,string>();
  const storage={getItem:(key:string)=>data.get(key)??null,setItem:vi.fn((key:string,value:string)=>{data.set(key,value);})};
  const progress={progress:emptyProgress(),trophies};
  return {data,storage,progress,store:createHonorAppearanceStore(storage,()=>progress)};
}

test('catalog exposes seven IDs, four independent defaults and the existing hybrid table visual',()=>{
  const {store,storage}=fixture();
  const rows=store.list();
  expect(rows).toHaveLength(7);
  expect(new Set(rows.map(row=>row.appearance.id)).size).toBe(7);
  expect(rows.filter(row=>row.unlocked).map(row=>row.appearance.id)).toEqual(Object.values(defaults));
  expect(rows.filter(row=>row.appearance.isDefault).map(row=>row.appearance.id)).toEqual(Object.values(defaults));
  expect(store.getEquipped()).toEqual(defaults);
  expect(store.list('table').map(row=>row.appearance.visualId)).toEqual(['hybrid','mako']);
  expect(store.list('emblem')[0].appearance).toMatchObject({
    nameKey:'honorAppearance.classic-emblem.name',descriptionKey:'honorAppearance.classic-emblem.description',
  });
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('historical trophy and progress saves unlock appearances without backfilling either save',()=>{
  const {data,storage}=fixture();
  const progress=recordTournamentRun(recordChallengerResult(emptyProgress(),SHADOWBLOOD_QUEEN_ID,'normal',12,3,0),{
    wins:5,championshipWon:true,exhibitionCleared:false,
  });
  const trophyRaw=JSON.stringify({version:1,unlocked:{'crawl-conqueror':{unlockedAt}}});
  data.set(PROGRESS_STORAGE_KEY,JSON.stringify(progress));
  data.set(TROPHIES_STORAGE_KEY,trophyRaw);
  const store=createHonorAppearanceStore(storage,()=>({
    progress:readProgress(storage).data,trophies:readTrophyStore(storage).data,
  }));
  expect(store.list().every(row=>row.unlocked)).toBe(true);
  expect(store.getEquipped()).toEqual(defaults);
  expect(data.get(TROPHIES_STORAGE_KEY)).toBe(trophyRaw);
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('rank and challenge conditions use recorded progress and the live crawl ledger can unlock Mako',()=>{
  let state:HonorAppearanceProgress={progress:emptyProgress(),trophies:emptyTrophyStore()};
  const store=createHonorAppearanceStore(null,()=>state);
  const rank={type:'blood-rank',rankKey:'bloodletter'} as const;
  const puzzle={type:'challenge',mode:'carnival',id:'cc-three-card-stud'} as const;
  const challenge={type:'challenge',mode:'gold-saucer',id:'gs-high-ground'} as const;
  expect([rank,puzzle,challenge].map(condition=>meetsHonorUnlock(condition,state))).toEqual([false,false,false]);
  expect(store.isUnlocked('mako-table')).toBe(false);
  const firstWin=recordChallengerResult(state.progress,'nene','normal',12,3,0);
  expect(meetsHonorUnlock(rank,{...state,progress:firstWin})).toBe(false);
  state={...state,
    progress:recordGoldSaucerWin(recordCarnivalClear(recordChallengerResult(firstWin,'ned','normal',12,3,0),puzzle.id,5,4),challenge.id,9,2),
    crawlLedger:{...emptyCrawlLedger(),runsCleared:1},
  };
  expect([rank,puzzle,challenge].map(condition=>meetsHonorUnlock(condition,state))).toEqual([true,true,true]);
  expect(store.isUnlocked('mako-table')).toBe(true);
});

test('unknown and locked IDs are rejected without writing or notifying',()=>{
  const {store,storage}=fixture();
  const listener=vi.fn();
  store.subscribe(listener);
  expect(store.equip('removed-table')).toEqual({ok:false,reason:'unknown-appearance'});
  expect(store.equip('mako-table')).toEqual({ok:false,reason:'locked'});
  expect(store.getEquipped()).toEqual(defaults);
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(listener).not.toHaveBeenCalled();
});

test('equipment persists by category and reset can target one slot or the whole loadout',()=>{
  const {store,storage,progress,data}=fixture({version:1,unlocked:{
    'cruise-champion':{unlockedAt},'crawl-conqueror':{unlockedAt},'queen-slayer':{unlockedAt},
  }});
  const configRaw='{"version":1,"density":"compact","textSize":"large","reduceMotion":true}';
  data.set(STORAGE.config,configRaw);
  const listener=vi.fn(()=>expect(data.has(STORAGE.honorAppearance)).toBe(true));
  const unsubscribe=store.subscribe(listener);
  expect(store.equip('shinra-inspired-card-back').ok).toBe(true);
  expect(store.equip('mako-table').ok).toBe(true);
  const equipped={...defaults,'card-back':'shinra-inspired-card-back',table:'mako-table',frame:'shadowblood-frame'};
  expect(store.equip('shadowblood-frame')).toEqual({ok:true,equipped});
  expect(listener).toHaveBeenLastCalledWith(equipped);
  expect(JSON.parse(data.get(STORAGE.honorAppearance)!)).toEqual({version:1,equipped});
  unsubscribe();
  const reloaded=createHonorAppearanceStore(storage,()=>progress);
  expect(reloaded.getEquipped()).toEqual(equipped);
  expect(store.restoreDefaults('table')).toEqual({ok:true,equipped:{...equipped,table:defaults.table}});
  expect(store.restoreDefaults()).toEqual({ok:true,equipped:defaults});
  expect(createHonorAppearanceStore(storage,()=>progress).getEquipped()).toEqual(defaults);
  expect(data.get(STORAGE.config)).toBe(configRaw);
  expect(listener).toHaveBeenCalledTimes(3);
});

test('partial loadouts keep valid equipment and fall back by slot for removed, mismatched and locked IDs',()=>{
  const {data,storage,progress}=fixture({version:1,unlocked:{'crawl-conqueror':{unlockedAt}}});
  data.set(STORAGE.honorAppearance,JSON.stringify({version:1,equipped:{
    'card-back':'old-card-back',table:'mako-table',frame:'shadowblood-frame',emblem:'classic-frame',
  }}));
  expect(createHonorAppearanceStore(storage,()=>progress).getEquipped()).toEqual({...defaults,table:'mako-table'});
  for(const raw of ['{','{"version":2,"equipped":{}}','{"version":1,"equipped":[]}']){
    data.set(STORAGE.honorAppearance,raw);
    expect(createHonorAppearanceStore(storage,()=>progress).getEquipped()).toEqual(defaults);
  }
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('failed writes leave the equipped state and subscribers unchanged',()=>{
  const {store,storage,data}=fixture({version:1,unlocked:{'crawl-conqueror':{unlockedAt}}});
  store.equip('mako-table');
  const saved=data.get(STORAGE.honorAppearance);
  const listener=vi.fn();
  store.subscribe(listener);
  storage.setItem.mockImplementationOnce(()=>{throw new Error('quota exceeded');});
  expect(store.restoreDefaults()).toEqual({ok:false,reason:'storage'});
  expect(store.getEquipped()).toEqual({...defaults,table:'mako-table'});
  expect(data.get(STORAGE.honorAppearance)).toBe(saved);
  expect(listener).not.toHaveBeenCalled();
});
