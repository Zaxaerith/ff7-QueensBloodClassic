import {expect,test,vi} from 'vitest';
import {emptyTrophyStore,readTrophyStore,TROPHY_CATALOG,TROPHIES_STORAGE_KEY,type TrophyStore} from '../src/achievements.js';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {challengers} from '../src/challengers.js';
import {goldSaucerChallenges} from '../src/gold-saucer-catalog.js';
import {createHonorAppearanceStore,meetsHonorUnlock,type HonorAppearanceProgress} from '../src/honor-appearance.js';
import {honorAppearanceText} from '../src/i18n/honor-appearance-i18n.js';
import {locales} from '../src/i18n/locales.js';
import {emptyProgress,readProgress,recordCarnivalClear,recordChallengerResult,recordGoldSaucerWin,recordSurvivalRun,recordTournamentRun,PROGRESS_STORAGE_KEY} from '../src/progress.js';
import {puzzleCatalog} from '../src/puzzle-catalog.js';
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

test('catalog exposes 20 localized IDs with category-scoped visuals and the same four defaults',()=>{
  const {store,storage}=fixture();
  const rows=store.list();
  expect(rows).toHaveLength(20);
  expect(new Set(rows.map(row=>row.appearance.id)).size).toBe(20);
  expect(new Set(rows.map(({appearance})=>`${appearance.category}:${appearance.visualId}`)).size).toBe(20);
  expect(rows.filter(row=>row.unlocked).map(row=>row.appearance.id)).toEqual(Object.values(defaults));
  expect(rows.filter(row=>row.appearance.isDefault).map(row=>row.appearance.id)).toEqual(Object.values(defaults));
  expect(store.getEquipped()).toEqual(defaults);
  expect(store.list('table').map(row=>row.appearance.visualId)).toEqual(['hybrid','mako','gold-saucer','cosmo-canyon','lifestream']);
  expect(store.list('emblem')[0].appearance).toMatchObject({
    nameKey:'honorAppearance.classic-emblem.name',descriptionKey:'honorAppearance.classic-emblem.description',
  });
  for(const {appearance} of rows)for(const locale of locales){
    const {name,description}=honorAppearanceText(appearance,locale);
    expect(name.trim()).not.toBe('');
    expect(description.trim()).not.toBe('');
  }
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('historical trophy and progress saves unlock existing equipment and new rewards without backfilling either save',()=>{
  const {data,storage}=fixture();
  let progress=recordTournamentRun(recordChallengerResult(emptyProgress(),SHADOWBLOOD_QUEEN_ID,'normal',12,3,0),{
    wins:5,championshipWon:true,exhibitionCleared:false,
  });
  for(const npc of challengers.filter(npc=>npc.regionId==='under-junon'||npc.regionId==='crows-nest')){
    progress=recordChallengerResult(progress,npc.id,'normal',12,3,0);
  }
  for(const puzzle of puzzleCatalog.slice(0,7))progress=recordCarnivalClear(progress,puzzle.id,12,3);
  for(const challenge of goldSaucerChallenges)progress=recordGoldSaucerWin(progress,challenge.id,12,3);
  progress=recordSurvivalRun(progress,'survival-nightmare','cleared-gold',105,5);
  const trophyRaw=JSON.stringify({version:1,unlocked:{'crawl-conqueror':{unlockedAt}}});
  const progressRaw=JSON.stringify(progress);
  const existing={...defaults,'card-back':'shinra-inspired-card-back',table:'mako-table',frame:'shadowblood-frame'};
  data.set(PROGRESS_STORAGE_KEY,progressRaw);
  data.set(TROPHIES_STORAGE_KEY,trophyRaw);
  data.set(STORAGE.honorAppearance,JSON.stringify({version:1,equipped:existing}));
  const store=createHonorAppearanceStore(storage,()=>({
    progress:readProgress(storage).data,trophies:readTrophyStore(storage).data,
  }));
  expect(store.getEquipped()).toEqual(existing);
  expect(store.list().filter(row=>!row.unlocked).map(row=>row.appearance.id)).toEqual([
    'cosmo-canyon-table','northern-crater-frame','platinum-frame','platinum-emblem',
    'cetra-card-back','daily-champion-card-back','lifestream-table',
  ]);
  expect(data.get(PROGRESS_STORAGE_KEY)).toBe(progressRaw);
  expect(data.get(TROPHIES_STORAGE_KEY)).toBe(trophyRaw);
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('Cosmo Canyon and Northern Crater unlock at Blood Rank 8 and a Heat clear respectively',()=>{
  let state:HonorAppearanceProgress={progress:emptyProgress(),trophies:emptyTrophyStore()};
  const store=createHonorAppearanceStore(null,()=>state);
  for(const npc of challengers.slice(0,18))state={...state,progress:recordChallengerResult(state.progress,npc.id,'normal',12,3,0)};
  expect(store.isUnlocked('cosmo-canyon-table')).toBe(false);
  state={...state,
    progress:recordChallengerResult(state.progress,challengers[18].id,'normal',12,3,0),
    crawlLedger:{...emptyCrawlLedger(),runsCleared:1},
  };
  expect(store.isUnlocked('cosmo-canyon-table')).toBe(true);
  expect(store.isUnlocked('mako-table')).toBe(true);
  expect(store.isUnlocked('northern-crater-frame')).toBe(false);
  state={...state,crawlLedger:{...emptyCrawlLedger(),runsCleared:1,bestHeatCleared:1}};
  expect(store.isUnlocked('northern-crater-frame')).toBe(true);
});

test('both Platinum visuals require the existing platinum-master trophy and equip independently',()=>{
  const {store,progress}=fixture({version:1,unlocked:Object.fromEntries(TROPHY_CATALOG
    .filter(({id})=>id!=='platinum-master'&&id!=='razor-thin').map(({id})=>[id,{unlockedAt}]))});
  expect(store.equip('platinum-frame')).toEqual({ok:false,reason:'locked'});
  expect(store.equip('platinum-emblem')).toEqual({ok:false,reason:'locked'});
  progress.trophies.unlocked['razor-thin']={unlockedAt};
  expect(store.equip('platinum-frame').ok).toBe(true);
  expect(store.equip('platinum-emblem')).toEqual({ok:true,equipped:{...defaults,frame:'platinum-frame',emblem:'platinum-emblem'}});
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
