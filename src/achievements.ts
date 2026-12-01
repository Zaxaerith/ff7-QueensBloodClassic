import {SHADOWBLOOD_QUEEN_ID} from './boss-challengers.js';
import {byId} from './cards.js';
import {computeCareerCollection} from './career.js';
import {challengers} from './challengers.js';
import {cardStatus,outcome,type Game} from './engine.js';
import type {DailySummary} from './daily-challenge.js';
import {goldSaucerChallenges} from './gold-saucer-catalog.js';
import {computeBloodRank,type PlayerProgress} from './progress.js';
import {puzzleCatalog} from './puzzle-catalog.js';
import type {CrawlLedger} from './roguelike.js';
import type {StoragePort} from './ui-data.js';

export const TROPHIES_STORAGE_KEY='qbclassic.trophies.v1';
export const TROPHIES_RECOVERY_KEY=`${TROPHIES_STORAGE_KEY}.recovery`;
const MAX_TROPHIES_BYTES=64_000;

export type TrophyTier='bronze'|'silver'|'gold'|'platinum';
export type TrophyCategory='campaign'|'modes'|'tactics'|'roguelike';

export type TrophyId=
  // Campaign (9)
  | 'first-blood'
  | 'kalm-sweep'
  | 'junon-veteran'
  | 'world-traveler'
  | 'cruor-keepers'
  | 'world-conqueror'
  | 'blood-grandmaster'
  | 'queen-slayer'
  | 'full-collection'
  // Modes (8)
  | 'cruise-champion'
  | 'overfang-challenger'
  | 'carnival-apprentice'
  | 'carnival-virtuoso'
  | 'gold-saucer-star'
  | 'survival-bronze'
  | 'survival-gold'
  | 'nightmare-survivor'
  // Tactics (7)
  | 'shutout'
  | 'landslide'
  | 'titan-lane'
  | 'demolitionist'
  | 'token-commander'
  | 'pauper-triumph'
  | 'razor-thin'
  // Roguelike & Workshop (5)
  | 'workshop-architect'
  | 'crawl-initiate'
  | 'materia-collector'
  | 'crawl-conqueror'
  | 'crawl-inferno'
  // v1.5 Expansion (10)
  | 'tutorial-graduate'
  | 'daily-initiate'
  | 'daily-gold'
  | 'daily-streak-3'
  | 'appearance-stylist'
  | 'appearance-collector'
  | 'aura-architect'
  | 'debuff-weaver'
  | 'replacement-specialist'
  | 'crawl-flawless'
  // Platinum (1)
  | 'platinum-master';

export interface TrophySpec {
  readonly id:TrophyId;
  readonly tier:TrophyTier;
  readonly category:TrophyCategory;
}

export const TROPHY_CATALOG:readonly TrophySpec[]=[
  // Campaign (9)
  {id:'first-blood',tier:'bronze',category:'campaign'},
  {id:'kalm-sweep',tier:'bronze',category:'campaign'},
  {id:'junon-veteran',tier:'bronze',category:'campaign'},
  {id:'world-traveler',tier:'silver',category:'campaign'},
  {id:'cruor-keepers',tier:'silver',category:'campaign'},
  {id:'world-conqueror',tier:'gold',category:'campaign'},
  {id:'blood-grandmaster',tier:'gold',category:'campaign'},
  {id:'queen-slayer',tier:'gold',category:'campaign'},
  {id:'full-collection',tier:'gold',category:'campaign'},
  // Modes (8)
  {id:'cruise-champion',tier:'silver',category:'modes'},
  {id:'overfang-challenger',tier:'silver',category:'modes'},
  {id:'carnival-apprentice',tier:'bronze',category:'modes'},
  {id:'carnival-virtuoso',tier:'gold',category:'modes'},
  {id:'gold-saucer-star',tier:'silver',category:'modes'},
  {id:'survival-bronze',tier:'bronze',category:'modes'},
  {id:'survival-gold',tier:'gold',category:'modes'},
  {id:'nightmare-survivor',tier:'gold',category:'modes'},
  // Tactics (7)
  {id:'shutout',tier:'silver',category:'tactics'},
  {id:'landslide',tier:'silver',category:'tactics'},
  {id:'titan-lane',tier:'bronze',category:'tactics'},
  {id:'demolitionist',tier:'bronze',category:'tactics'},
  {id:'token-commander',tier:'silver',category:'tactics'},
  {id:'pauper-triumph',tier:'gold',category:'tactics'},
  {id:'razor-thin',tier:'bronze',category:'tactics'},
  // Roguelike & Workshop (5)
  {id:'workshop-architect',tier:'bronze',category:'roguelike'},
  {id:'crawl-initiate',tier:'bronze',category:'roguelike'},
  {id:'materia-collector',tier:'silver',category:'roguelike'},
  {id:'crawl-conqueror',tier:'gold',category:'roguelike'},
  {id:'crawl-inferno',tier:'gold',category:'roguelike'},
  // v1.5 Expansion (10)
  {id:'tutorial-graduate',tier:'bronze',category:'modes'},
  {id:'daily-initiate',tier:'bronze',category:'modes'},
  {id:'daily-gold',tier:'silver',category:'modes'},
  {id:'daily-streak-3',tier:'gold',category:'modes'},
  {id:'appearance-stylist',tier:'bronze',category:'campaign'},
  {id:'appearance-collector',tier:'gold',category:'campaign'},
  {id:'aura-architect',tier:'silver',category:'tactics'},
  {id:'debuff-weaver',tier:'silver',category:'tactics'},
  {id:'replacement-specialist',tier:'bronze',category:'tactics'},
  {id:'crawl-flawless',tier:'gold',category:'roguelike'},
  // Platinum (1)
  {id:'platinum-master',tier:'platinum',category:'campaign'},
];

const TROPHY_BY_ID:ReadonlyMap<TrophyId,TrophySpec>=new Map(TROPHY_CATALOG.map(t=>[t.id,t]));
const NON_PLATINUM_IDS:readonly TrophyId[]=TROPHY_CATALOG
  .filter(t=>t.id!=='platinum-master')
  .map(t=>t.id);

const KALM_IDS=challengers.filter(c=>c.regionId==='kalm').map(c=>c.id);
const JUNON_CROWS_IDS=challengers
  .filter(c=>c.regionId==='under-junon'||c.regionId==='crows-nest')
  .map(c=>c.id);
const KEEPER_IDS=challengers.filter(c=>c.keeper).map(c=>c.id);
const WORLD_IDS=challengers.map(c=>c.id);

export interface TrophyUnlockRecord {
  readonly unlockedAt:string;
}

export interface TrophyStore {
  version:1;
  unlocked:Partial<Record<TrophyId,TrophyUnlockRecord>>;
}

export interface TrophyReadResult {
  data:TrophyStore;
  raw:string|null;
  corrupted:boolean;
  error:string|null;
}

export interface TrophySyncInput {
  readonly progress:PlayerProgress;
  readonly careerUnlockedUnique?:number;
  readonly crawlLedger?:CrawlLedger;
  readonly customPuzzleVerified?:boolean;
  readonly tutorialGraduated?:boolean;
  readonly dailySummary?:DailySummary;
  readonly unlockedAppearancesCount?:number;
  readonly crawlFlawless?:boolean;
}

export interface MatchTrophyContext {
  readonly mode:string;
  readonly deck:readonly number[];
  readonly opponentTier?:string;
  readonly isBoss?:boolean;
}

export interface TrophyEvaluationResult {
  readonly store:TrophyStore;
  readonly newlyUnlocked:readonly TrophySpec[];
}

export interface TrophySummary {
  readonly unlockedCount:number;
  readonly totalCount:40;
  readonly byTier:{
    readonly bronze:number;
    readonly silver:number;
    readonly gold:number;
    readonly platinum:number;
  };
  readonly platinumUnlocked:boolean;
}

export function emptyTrophyStore():TrophyStore {
  return {version:1,unlocked:{}};
}

export function isTrophyId(value:unknown):value is TrophyId {
  return typeof value==='string'&&TROPHY_BY_ID.has(value as TrophyId);
}

function awardTrophies(
  store:TrophyStore,
  candidateIds:readonly TrophyId[],
  nowIso:string,
):TrophyEvaluationResult {
  const nextUnlocked:Partial<Record<TrophyId,TrophyUnlockRecord>>={...store.unlocked};
  const newlyUnlocked:TrophySpec[]=[];

  const grant=(id:TrophyId)=>{
    if(nextUnlocked[id])return;
    nextUnlocked[id]={unlockedAt:nowIso};
    const spec=TROPHY_BY_ID.get(id);
    if(spec)newlyUnlocked.push(spec);
  };

  for(const id of candidateIds){
    if(id!=='platinum-master')grant(id);
  }

  // Automatically unlock Trophy #30 Platinum once all other 29 trophies are unlocked!
  if(!nextUnlocked['platinum-master']&&NON_PLATINUM_IDS.every(id=>Boolean(nextUnlocked[id]))){
    grant('platinum-master');
  }

  return {
    store:{version:1,unlocked:nextUnlocked},
    newlyUnlocked,
  };
}

/** Retroactively synchronize campaign, mode, collection, workshop, and roguelike trophies from persisted progress. */
export function syncTrophiesFromState(
  store:TrophyStore,
  input:TrophySyncInput,
  nowIso=new Date().toISOString(),
):TrophyEvaluationResult {
  const {progress,crawlLedger,customPuzzleVerified}=input;
  const earned:TrophyId[]=[];
  const wonChallenger=(id:string)=>(progress.challengers[id]?.wins??0)>0;

  const worldWins=WORLD_IDS.filter(wonChallenger).length;
  if(worldWins>=1)earned.push('first-blood');
  if(KALM_IDS.length>0&&KALM_IDS.every(wonChallenger))earned.push('kalm-sweep');
  if(JUNON_CROWS_IDS.length>0&&JUNON_CROWS_IDS.every(wonChallenger))earned.push('junon-veteran');
  if(worldWins>=15)earned.push('world-traveler');
  if(KEEPER_IDS.length>0&&KEEPER_IDS.every(wonChallenger))earned.push('cruor-keepers');
  if(WORLD_IDS.length>0&&worldWins===WORLD_IDS.length)earned.push('world-conqueror');
  if(computeBloodRank(progress).rank>=12)earned.push('blood-grandmaster');
  if(wonChallenger(SHADOWBLOOD_QUEEN_ID))earned.push('queen-slayer');

  const uniqueCards=input.careerUnlockedUnique??computeCareerCollection(progress).unlockedUnique;
  if(uniqueCards>=145)earned.push('full-collection');

  // Modes
  if((progress.tournament?.championships??0)>0)earned.push('cruise-champion');
  if(progress.tournament?.exhibitionCleared)earned.push('overfang-challenger');

  const carnivalCleared=puzzleCatalog.filter(p=>progress.carnival[p.id]?.cleared===true).length;
  if(carnivalCleared>=7)earned.push('carnival-apprentice');
  if(carnivalCleared===puzzleCatalog.length)earned.push('carnival-virtuoso');

  const gsCleared=goldSaucerChallenges.filter(g=>(progress.goldSaucer[g.id]?.wins??0)>0).length;
  if(gsCleared===goldSaucerChallenges.length)earned.push('gold-saucer-star');

  const survivalRows=Object.values(progress.survival).filter(Boolean);
  if(survivalRows.some(r=>(r!.clears>0||r!.bestRank!==null)))earned.push('survival-bronze');
  if(survivalRows.some(r=>r!.bestRank==='gold'))earned.push('survival-gold');
  const nightmare=progress.survival['survival-nightmare'];
  if(nightmare&&(nightmare.clears>0||nightmare.bestRank!==null))earned.push('nightmare-survivor');

  // Workshop, Tutorial, Daily, Honor Appearances & Roguelike
  if(customPuzzleVerified)earned.push('workshop-architect');
  if(input.tutorialGraduated)earned.push('tutorial-graduate');
  if(input.dailySummary){
    if(input.dailySummary.totalCleared>=1)earned.push('daily-initiate');
    if(input.dailySummary.goldCount>=1)earned.push('daily-gold');
    if(input.dailySummary.bestStreak>=3)earned.push('daily-streak-3');
  }
  if((input.unlockedAppearancesCount??0)>=6)earned.push('appearance-stylist');
  if((input.unlockedAppearancesCount??0)>=12)earned.push('appearance-collector');
  if(crawlLedger){
    if(crawlLedger.bestActReached>=2||crawlLedger.runsCleared>0)earned.push('crawl-initiate');
    if(crawlLedger.relicsUnlocked.length>=5)earned.push('materia-collector');
    if(crawlLedger.runsCleared>0)earned.push('crawl-conqueror');
    if(crawlLedger.bestHeatCleared>=1)earned.push('crawl-inferno');
  }
  const ledgerFlawless=(crawlLedger as {flawlessClears?:number}|undefined)?.flawlessClears??0;
  if(input.crawlFlawless||ledgerFlawless>=1)earned.push('crawl-flawless');

  return awardTrophies(store,earned,nowIso);
}

/** Evaluate live tactical match feats on a completed match where the player won (outcome(game).winner === 0). */
export function evaluateMatchTrophies(
  store:TrophyStore,
  game:Game,
  context:MatchTrophyContext,
  nowIso=new Date().toISOString(),
):TrophyEvaluationResult {
  const result=outcome(game);
  if(result.winner!==0){
    return {store,newlyUnlocked:[]};
  }

  const earned:TrophyId[]=[];
  const [p0,p1]=result.scores;
  const margin=p0-p1;

  if(p1===0&&p0>0)earned.push('shutout');
  if(p0>=40)earned.push('landslide');
  if(result.rows.some(([rowPower])=>rowPower>=25))earned.push('titan-lane');

  const destroyedCount=game.events.filter(e=>e.type==='CardDestroyed').length;
  if(destroyedCount>=4)earned.push('demolitionist');

  let alliedTokens=0;
  let enhancedAllies=0;
  let enfeebledEnemies=0;
  for(const row of game.board){
    for(const tile of row){
      if(!tile.card)continue;
      if(tile.card.owner===0){
        if(tile.card.id>=1000)alliedTokens++;
        if(cardStatus(tile.card)==='enhanced')enhancedAllies++;
      } else if(cardStatus(tile.card)==='enfeebled'){
        enfeebledEnemies++;
      }
    }
  }
  if(alliedTokens>=4)earned.push('token-commander');

  const isToughOpponent=context.opponentTier==='advanced'||Boolean(context.isBoss);
  const hasLegendary=context.deck.some(id=>byId.get(id)?.rarity==='legendary');
  if(isToughOpponent&&context.deck.length>0&&!hasLegendary){
    earned.push('pauper-triumph');
  }

  if(margin===1||margin===2)earned.push('razor-thin');
  if(enhancedAllies>=5)earned.push('aura-architect');
  if(enfeebledEnemies>=3)earned.push('debuff-weaver');

  const playerReplaced=game.events.filter(e=>e.type==='CardReplaced'&&e.player===0).length;
  if(playerReplaced>=2)earned.push('replacement-specialist');

  return awardTrophies(store,earned,nowIso);
}

/** Summarize unlocked trophy counts by tier and Platinum status. */
export function trophySummary(store:TrophyStore):TrophySummary {
  let bronze=0,silver=0,gold=0,platinum=0;
  for(const spec of TROPHY_CATALOG){
    if(!store.unlocked[spec.id])continue;
    if(spec.tier==='bronze')bronze++;
    else if(spec.tier==='silver')silver++;
    else if(spec.tier==='gold')gold++;
    else platinum++;
  }
  const unlockedCount=bronze+silver+gold+platinum;
  return {
    unlockedCount,
    totalCount:40,
    byTier:{bronze,silver,gold,platinum},
    platinumUnlocked:Boolean(store.unlocked['platinum-master']),
  };
}

// --- Safe Local Storage Persistence ---

const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);

function sanitizeTrophyStore(parsed:unknown):TrophyStore|null {
  if(!isObject(parsed)||parsed.version!==1||!isObject(parsed.unlocked))return null;
  const unlocked:Partial<Record<TrophyId,TrophyUnlockRecord>>={};
  for(const [id,row] of Object.entries(parsed.unlocked)){
    if(!isTrophyId(id)||!isObject(row)||typeof row.unlockedAt!=='string'||row.unlockedAt.length===0)continue;
    unlocked[id]={unlockedAt:row.unlockedAt};
  }
  return {version:1,unlocked};
}

function tryBackupCorrupted(storage:StoragePort,raw:string):void {
  try{storage.setItem(TROPHIES_RECOVERY_KEY,raw);}catch{/* Never throw during recovery backup. */}
}

/** Read local Trophy Showcase storage safely with `.recovery` backup on corruption. */
export function readTrophyStore(storage:StoragePort|null):TrophyReadResult {
  if(!storage)return {data:emptyTrophyStore(),raw:null,corrupted:false,error:'Trophy storage unavailable'};
  let raw:string|null=null;
  try{
    raw=storage.getItem(TROPHIES_STORAGE_KEY);
  }catch{
    return {data:emptyTrophyStore(),raw:null,corrupted:false,error:'Trophy storage read failed'};
  }
  if(raw===null||raw==='')return {data:emptyTrophyStore(),raw:null,corrupted:false,error:null};
  if(raw.length>MAX_TROPHIES_BYTES){
    tryBackupCorrupted(storage,raw);
    return {data:emptyTrophyStore(),raw,corrupted:true,error:'Trophy payload exceeds size limit'};
  }
  try{
    const parsed:unknown=JSON.parse(raw);
    const sanitized=sanitizeTrophyStore(parsed);
    if(!sanitized){
      tryBackupCorrupted(storage,raw);
      return {data:emptyTrophyStore(),raw,corrupted:true,error:'Invalid trophy storage version or format'};
    }
    return {data:sanitized,raw,corrupted:false,error:null};
  }catch{
    tryBackupCorrupted(storage,raw);
    return {data:emptyTrophyStore(),raw,corrupted:true,error:'Corrupted trophy JSON'};
  }
}

/** Persist Trophy Showcase store safely without throwing. */
export function writeTrophyStore(
  storage:StoragePort|null,
  next:TrophyStore,
  backupRaw?:string|null,
):string|null {
  if(!storage)return 'Trophy storage unavailable';
  try{
    const sanitized=sanitizeTrophyStore(next);
    if(!sanitized)return 'Invalid trophy payload';
    const serialized=JSON.stringify(sanitized);
    if(serialized.length>MAX_TROPHIES_BYTES)return 'Trophy payload exceeds size limit';
    if(backupRaw)storage.setItem(TROPHIES_RECOVERY_KEY,backupRaw);
    storage.setItem(TROPHIES_STORAGE_KEY,serialized);
    return null;
  }catch{
    return 'Trophy storage write failed';
  }
}
