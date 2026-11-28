import {expect,test} from 'vitest';
import {
  emptyTrophyStore,evaluateMatchTrophies,readTrophyStore,
  syncTrophiesFromState,TROPHIES_RECOVERY_KEY,TROPHIES_STORAGE_KEY,
  TROPHY_CATALOG,trophySummary,writeTrophyStore,
  type TrophyId,
} from '../src/achievements.js';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {starterDeck} from '../src/cards.js';
import {challengers} from '../src/challengers.js';
import {createPosition,TURN_DRAW_RULES_VERSION,type Game,type PositionTile} from '../src/engine.js';
import {goldSaucerChallenges} from '../src/gold-saucer-catalog.js';
import {trophyText} from '../src/i18n/achievements-i18n.js';
import {locales} from '../src/i18n/locales.js';
import {
  emptyProgress,recordCarnivalClear,recordChallengerResult,
  recordGoldSaucerWin,recordSurvivalRun,recordTournamentRun,
} from '../src/progress.js';
import {puzzleCatalog} from '../src/puzzle-catalog.js';
import {emptyCrawlLedger,type CrawlLedger} from '../src/roguelike.js';
import type {StoragePort} from '../src/ui-data.js';

class MemoryStore implements StoragePort {
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
}

function makeFinishedGame(board:PositionTile[],destroyedEvents=0):Game {
  const game=createPosition({
    phase:'finished',
    turn:0,
    passes:2,
    hands:[[],[]],
    decks:[[],[]],
    board,
  },TURN_DRAW_RULES_VERSION);
  for(let i=0;i<destroyedEvents;i++){
    game.events.push({seq:game.events.length+1,type:'CardDestroyed',player:1,cardId:1,row:0,col:4});
  }
  return game;
}

test('30-trophy catalog has unique IDs, valid tiers, and complete 11-locale titles and descriptions',()=>{
  expect(TROPHY_CATALOG).toHaveLength(30);
  const ids=new Set(TROPHY_CATALOG.map(t=>t.id));
  expect(ids.size).toBe(30);
  expect(TROPHY_CATALOG[29]).toEqual({id:'platinum-master',tier:'platinum',category:'campaign'});
  expect(TROPHY_CATALOG.filter(t=>t.tier==='platinum')).toHaveLength(1);

  for(const locale of locales){
    for(const spec of TROPHY_CATALOG){
      const txt=trophyText(spec.id,locale);
      expect(txt.title.trim(),`${locale}/${spec.id} title`).not.toBe('');
      expect(txt.description.trim(),`${locale}/${spec.id} desc`).not.toBe('');
    }
  }
});

test('retroactive syncTrophiesFromState unlocks campaign, mode, workshop, and Blood Crawl trophies cleanly',()=>{
  const now='2026-11-28T18:00:00.000Z';
  let store=emptyTrophyStore();
  let progress=emptyProgress();

  // First win unlocks only first-blood.
  progress=recordChallengerResult(progress,'nene','normal',18,10,0);
  let res=syncTrophiesFromState(store,{progress},now);
  expect(res.newlyUnlocked.map(t=>t.id)).toEqual(['first-blood']);
  store=res.store;

  // Idempotent re-sync yields zero newly unlocked trophies.
  expect(syncTrophiesFromState(store,{progress},now).newlyUnlocked).toEqual([]);

  // Defeat all 33 world challengers + Shadowblood Queen + Tournament + Exhibition + 22 Carnival + 6 Gold Saucer + Survival Gold + Nightmare.
  for(const npc of challengers){
    progress=recordChallengerResult(progress,npc.id,'normal',22,10,0);
  }
  progress=recordChallengerResult(progress,SHADOWBLOOD_QUEEN_ID,'hard',34,18,0);
  progress=recordTournamentRun(progress,{wins:6,championshipWon:true,exhibitionCleared:true});
  for(const puzzle of puzzleCatalog){
    progress=recordCarnivalClear(progress,puzzle.id,20,8);
  }
  for(const gs of goldSaucerChallenges){
    progress=recordGoldSaucerWin(progress,gs.id,24,10);
  }
  progress=recordSurvivalRun(progress,'survival-nightmare','cleared-gold',105,5);

  const crawlLedger:CrawlLedger={
    ...emptyCrawlLedger(),
    runsStarted:2,
    runsCleared:1,
    bestHeatCleared:1,
    bestActReached:3,
    relicsUnlocked:['fire','ice','all','steal','ifrit'],
  };

  res=syncTrophiesFromState(store,{
    progress,
    crawlLedger,
    customPuzzleVerified:true,
  },now);
  store=res.store;

  const expectedUnlocked:TrophyId[]=[
    'first-blood','kalm-sweep','junon-veteran','world-traveler','cruor-keepers',
    'world-conqueror','blood-grandmaster','queen-slayer','full-collection',
    'cruise-champion','overfang-challenger','carnival-apprentice','carnival-virtuoso',
    'gold-saucer-star','survival-bronze','survival-gold','nightmare-survivor',
    'workshop-architect','crawl-initiate','materia-collector','crawl-conqueror','crawl-inferno',
  ];
  for(const id of expectedUnlocked){
    expect(store.unlocked[id],id).toEqual({unlockedAt:now});
  }
  // Platinum MUST NOT unlock while tactical trophies are still missing.
  expect(store.unlocked['platinum-master']).toBeUndefined();
  expect(trophySummary(store)).toMatchObject({
    unlockedCount:22,
    totalCount:30,
    platinumUnlocked:false,
  });
});

test('evaluateMatchTrophies detects all 7 tactical feats and automatically awards Platinum #30 at 29/29',()=>{
  const now='2026-11-28T18:05:00.000Z';
  // Start with the 22 non-tactical trophies already unlocked.
  let progress=emptyProgress();
  for(const npc of challengers)progress=recordChallengerResult(progress,npc.id,'normal',22,10,0);
  progress=recordChallengerResult(progress,SHADOWBLOOD_QUEEN_ID,'hard',34,18,0);
  progress=recordTournamentRun(progress,{wins:6,championshipWon:true,exhibitionCleared:true});
  for(const puzzle of puzzleCatalog)progress=recordCarnivalClear(progress,puzzle.id,20,8);
  for(const gs of goldSaucerChallenges)progress=recordGoldSaucerWin(progress,gs.id,24,10);
  progress=recordSurvivalRun(progress,'survival-nightmare','cleared-gold',105,5);
  const crawlLedger:CrawlLedger={
    ...emptyCrawlLedger(),
    runsStarted:1,runsCleared:1,bestHeatCleared:2,bestActReached:3,
    relicsUnlocked:['fire','ice','lightning','restore','ifrit'],
  };
  let store=syncTrophiesFromState(emptyTrophyStore(),{progress,crawlLedger,customPuzzleVerified:true},now).store;

  // Losing match unlocks zero tactical trophies even with huge power.
  const lossGame=makeFinishedGame([
    {row:0,col:0,owner:0,cardId:1},
    {row:0,col:4,owner:1,cardId:114},
  ],5);
  expect(evaluateMatchTrophies(store,lossGame,{mode:'classic',deck:starterDeck,opponentTier:'advanced'},now).newlyUnlocked).toEqual([]);

  // Match 1: shutout + landslide (>= 40) + titan-lane (>= 25 in row 0) + demolitionist (4 destroys) + token-commander (4 tokens) + pauper-triumph (0 legendaries vs advanced)
  // Row 0: 4 allied #1963 (Diamond Dust 6, token id >= 1000, power 6 each = 24) + #011 Elphadunk (power 4) -> 28 in Row 0!
  // Row 1: #021 Ogre (5) + #021 Ogre (5) + #011 Elphadunk (4) -> 14 in Row 1! Total = 42 : 0!
  const megaWin=makeFinishedGame([
    {row:0,col:0,owner:0,cardId:1963},
    {row:0,col:1,owner:0,cardId:1963},
    {row:0,col:2,owner:0,cardId:1963},
    {row:0,col:3,owner:0,cardId:1963},
    {row:0,col:4,owner:0,cardId:11},
    {row:1,col:0,owner:0,cardId:21},
    {row:1,col:1,owner:0,cardId:21},
    {row:1,col:2,owner:0,cardId:11},
  ],4);
  const megaRes=evaluateMatchTrophies(store,megaWin,{
    mode:'classic',
    deck:starterDeck, // zero legendaries!
    opponentTier:'advanced',
  },now);
  expect(megaRes.newlyUnlocked.map(t=>t.id)).toEqual([
    'shutout','landslide','titan-lane','demolitionist','token-commander','pauper-triumph',
  ]);
  store=megaRes.store;
  // 28/29 unlocked — Platinum still locked until razor-thin!
  expect(trophySummary(store).unlockedCount).toBe(28);
  expect(store.unlocked['platinum-master']).toBeUndefined();

  // Match 2: razor-thin win (Row 0: 5 vs 0, Row 1: 0 vs 4 -> 5 : 4, margin === 1) -> triggers razor-thin AND auto-awards Platinum #30!
  const thinWin=makeFinishedGame([
    {row:0,col:0,owner:0,cardId:21}, // power 5
    {row:1,col:4,owner:1,cardId:11}, // power 4
  ]);
  const thinRes=evaluateMatchTrophies(store,thinWin,{mode:'classic',deck:starterDeck},now);
  expect(thinRes.newlyUnlocked.map(t=>t.id)).toEqual(['razor-thin','platinum-master']);
  store=thinRes.store;

  const summary=trophySummary(store);
  expect(summary.unlockedCount).toBe(30);
  expect(summary.totalCount).toBe(30);
  expect(summary.platinumUnlocked).toBe(true);
  expect(summary.byTier.platinum).toBe(1);
});

test('Trophy storage persists cleanly and backs up corrupted payloads without throwing',()=>{
  const storage=new MemoryStore();
  expect(readTrophyStore(storage)).toEqual({data:emptyTrophyStore(),raw:null,corrupted:false,error:null});

  const saved={
    version:1 as const,
    unlocked:{'first-blood':{unlockedAt:'2026-11-28T18:10:00.000Z'}},
  };
  expect(writeTrophyStore(storage,saved)).toBeNull();
  const reloaded=readTrophyStore(storage);
  expect(reloaded.corrupted).toBe(false);
  expect(reloaded.data).toEqual(saved);

  const broken='{corrupt-trophies';
  storage.setItem(TROPHIES_STORAGE_KEY,broken);
  const recovered=readTrophyStore(storage);
  expect(recovered.corrupted).toBe(true);
  expect(recovered.data).toEqual(emptyTrophyStore());
  expect(storage.getItem(TROPHIES_RECOVERY_KEY)).toBe(broken);
});
