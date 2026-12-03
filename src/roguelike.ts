import {SHADOWBLOOD_QUEEN_ID,shadowbloodQueen} from './boss-challengers.js';
import type {BotDifficulty} from './bot.js';
import {byId,deckPresets,playableCards} from './cards.js';
import {findChallenger} from './challengers.js';
import {
  COLS,ROWS,seededRng,
  type Game,
} from './engine.js';
import type {MatchSettings} from './match-flow.js';
import type {StoragePort} from './ui-data.js';

export const CRAWL_STORAGE_KEY='qbclassic.crawl.v1';
export const CRAWL_RECOVERY_KEY=`${CRAWL_STORAGE_KEY}.recovery`;
const MAX_CRAWL_BYTES=256_000;
const MAX_HISTORY_ENTRIES=20;
const STARTING_LIVES=3;
const MAX_LIVES=3;
const STARTING_GOLD=100;
const SKIP_DRAFT_GOLD=25;
const ATTUNE_COST=100;
export const MATERIA_MASTER_COST=90;
export const CAMPFIRE_SHOP_PRICES:Readonly<Record<MateriaSpec['rarity'],number>>={
  common:120,
  rare:160,
  summon:200,
};

export type CrawlHeat=0|1|2|3;
/** Campaign Acts are 1..3; Endless Abyss continues infinitely at Act 4, 5, 6... */
export type CrawlAct=number;
export type CrawlArchetypeId='balanced'|'enhance'|'destroy';
export type CrawlNodeKind='battle'|'elite'|'campfire'|'event'|'boss';
export type CrawlPhase=
  | 'map'
  | 'battle'
  | 'reward-card'
  | 'reward-relic'
  | 'campfire'
  | 'event'
  | 'victory'
  | 'defeat';

export type MateriaColor='green'|'yellow'|'blue'|'purple'|'red';

export type MateriaId=
  // Green (Magic — 6)
  | 'fire' | 'ice' | 'lightning' | 'restore' | 'barrier' | 'comet'
  // Yellow (Command — 6)
  | 'sense' | 'steal' | 'morph' | 'deathblow' | 'mime' | 'w-item'
  // Blue (Support — 6)
  | 'all' | 'elemental' | 'magnify' | 'hp-absorb' | 'mega-all' | 'added-effect'
  // Purple (Independent — 6)
  | 'first-strike' | 'speed-plus' | 'luck-plus' | 'counter' | 'pre-emptive' | 'exp-plus'
  // Red (Summon — 6)
  | 'ifrit' | 'shiva' | 'bahamut' | 'phoenix' | 'odin' | 'knights-of-round';

export interface MateriaSpec {
  readonly id:MateriaId;
  readonly color:MateriaColor;
  readonly rarity:'common'|'rare'|'summon';
}

export const MATERIA_CATALOG:readonly MateriaSpec[]=[
  // Green (Magic)
  {id:'fire',color:'green',rarity:'common'},
  {id:'ice',color:'green',rarity:'common'},
  {id:'lightning',color:'green',rarity:'common'},
  {id:'restore',color:'green',rarity:'common'},
  {id:'barrier',color:'green',rarity:'rare'},
  {id:'comet',color:'green',rarity:'rare'},
  // Yellow (Command)
  {id:'sense',color:'yellow',rarity:'common'},
  {id:'steal',color:'yellow',rarity:'rare'},
  {id:'morph',color:'yellow',rarity:'common'},
  {id:'deathblow',color:'yellow',rarity:'rare'},
  {id:'mime',color:'yellow',rarity:'rare'},
  {id:'w-item',color:'yellow',rarity:'rare'},
  // Blue (Support)
  {id:'all',color:'blue',rarity:'rare'},
  {id:'elemental',color:'blue',rarity:'common'},
  {id:'magnify',color:'blue',rarity:'rare'},
  {id:'hp-absorb',color:'blue',rarity:'rare'},
  {id:'mega-all',color:'blue',rarity:'rare'},
  {id:'added-effect',color:'blue',rarity:'common'},
  // Purple (Independent)
  {id:'first-strike',color:'purple',rarity:'common'},
  {id:'speed-plus',color:'purple',rarity:'rare'},
  {id:'luck-plus',color:'purple',rarity:'common'},
  {id:'counter',color:'purple',rarity:'rare'},
  {id:'pre-emptive',color:'purple',rarity:'rare'},
  {id:'exp-plus',color:'purple',rarity:'common'},
  // Red (Summon)
  {id:'ifrit',color:'red',rarity:'summon'},
  {id:'shiva',color:'red',rarity:'summon'},
  {id:'bahamut',color:'red',rarity:'summon'},
  {id:'phoenix',color:'red',rarity:'summon'},
  {id:'odin',color:'red',rarity:'summon'},
  {id:'knights-of-round',color:'red',rarity:'summon'},
];

const MATERIA_IDS=new Set<string>(MATERIA_CATALOG.map(m=>m.id));
export function isMateriaId(value:unknown):value is MateriaId {
  return typeof value==='string'&&MATERIA_IDS.has(value);
}

export function findMateria(id:MateriaId):MateriaSpec {
  const found=MATERIA_CATALOG.find(m=>m.id===id);
  if(!found)throw new Error(`Unknown Materia ID: ${id}`);
  return found;
}

export type CrawlEventId='gold-saucer-wheel'|'mako-spring'|'don-corneo-wager'|'materia-peddler';

export const CRAWL_EVENT_IDS:readonly CrawlEventId[]=[
  'gold-saucer-wheel',
  'mako-spring',
  'don-corneo-wager',
  'materia-peddler',
];

const CRAWL_EVENT_SET=new Set<string>(CRAWL_EVENT_IDS);
export function isCrawlEventId(value:unknown):value is CrawlEventId {
  return typeof value==='string'&&CRAWL_EVENT_SET.has(value);
}

export interface CrawlArchetypeSpec {
  readonly id:CrawlArchetypeId;
  readonly deck:readonly number[];
}

export const CRAWL_ARCHETYPES:readonly CrawlArchetypeSpec[]=[
  {id:'balanced',deck:[...deckPresets[0].cards]},
  {id:'enhance',deck:[1,1,7,7,8,8,9,9,12,12,13,13,24,31,48]},
  {id:'destroy',deck:[1,1,7,7,10,10,20,20,22,26,30,35,40,43,51]},
];

export interface CrawlNode {
  readonly id:string;
  readonly act:CrawlAct;
  readonly stage:0|1|2|3|4;
  readonly lane:number;
  readonly kind:CrawlNodeKind;
  readonly opponentId?:string;
  readonly eventId?:CrawlEventId;
  readonly nextNodeIds:readonly string[];
}

export interface CrawlTileBonus {
  readonly row:number;
  readonly col:number;
  readonly amount:number;
}

export interface CrawlShopOffer {
  readonly kind:'relic';
  readonly materiaId:MateriaId;
  readonly cost:number;
}

export interface CrawlMatchSettings extends MatchSettings {
  readonly tileBonuses:readonly CrawlTileBonus[];
  readonly playerBonusPower:number;
  readonly enemyHomeBonus:number;
}

export interface CrawlBattleResolution {
  readonly victory:boolean;
  readonly drawConverted:boolean;
  readonly lifeLost:boolean;
  readonly lifeRecovered:boolean;
  readonly phoenixTriggered:boolean;
  readonly goldEarned:number;
  readonly effectiveScores:[number,number];
  readonly nextPhase:CrawlPhase;
}

export interface CrawlRunState {
  readonly id:string;
  readonly seed:number;
  readonly heat:CrawlHeat;
  readonly archetype:CrawlArchetypeId;
  readonly act:CrawlAct;
  readonly stage:0|1|2|3|4;
  readonly phase:CrawlPhase;
  readonly lives:number;
  readonly maxLives:number;
  readonly gold:number;
  readonly deck:readonly number[];
  readonly relics:readonly MateriaId[];
  readonly masteredRelics?:readonly MateriaId[];
  readonly shopOffers?:readonly CrawlShopOffer[];
  readonly endlessDepth?:number;
  readonly phoenixUsed:boolean;
  readonly map:readonly CrawlNode[];
  readonly currentNodeId:string|null;
  readonly visitedNodeIds:readonly string[];
  readonly battleIndex:number;
  readonly pendingCardDraft:readonly number[];
  readonly pendingRelicDraft:readonly MateriaId[];
  readonly pendingRelicAfterCard:boolean;
  readonly activeEventId:CrawlEventId|null;
}

export interface CrawlHistoryEntry {
  readonly id:string;
  readonly seed:number;
  readonly heat:CrawlHeat;
  readonly archetype:CrawlArchetypeId;
  readonly outcome:'victory'|'defeat';
  readonly actReached:CrawlAct;
  readonly stageReached:number;
  readonly endlessDepth?:number;
  readonly relics:readonly MateriaId[];
  readonly finishedAt:string;
}

export interface CrawlLedger {
  runsStarted:number;
  runsCleared:number;
  bestHeatCleared:number;
  bestActReached:number;
  bestEndlessDepth?:number;
  relicsUnlocked:MateriaId[];
  history:CrawlHistoryEntry[];
}

export interface CrawlStore {
  version:1;
  activeRun:CrawlRunState|null;
  ledger:CrawlLedger;
}

export interface CrawlReadResult {
  data:CrawlStore;
  raw:string|null;
  corrupted:boolean;
  error:string|null;
}

interface ActOpponentPool {
  readonly battles:readonly string[];
  readonly elites:readonly string[];
  readonly bosses:readonly string[];
}

const ACT_POOLS:Record<1|2|3,ActOpponentPool>={
  1:{
    battles:['nene','ned','zahira','felix','zogan','devin-moore','darren-moore'],
    elites:['cameron','isabelle'],
    bosses:['regina'],
  },
  2:{
    battles:['maurya','biff','rolf','mary','pietro','dax','oscar','riana'],
    elites:['navalan','bernard'],
    bosses:['wize-3','lidrehl'],
  },
  3:{
    battles:['zhijun','robin','kadina','dokaccha','maahir','turner','dale'],
    elites:['regina-rematch','vincent-gatekeeper'],
    bosses:[SHADOWBLOOD_QUEEN_ID],
  },
};

const ENDLESS_POOL:ActOpponentPool={
  battles:['zhijun','kadina','dokaccha','maahir','turner','dale','navalan','bernard'],
  elites:['regina-rematch','vincent-gatekeeper','wize-3','lidrehl'],
  bosses:['vincent-gatekeeper','regina-rematch',SHADOWBLOOD_QUEEN_ID],
};

function poolForAct(act:CrawlAct):ActOpponentPool {
  if(act===1||act===2||act===3)return ACT_POOLS[act];
  return ENDLESS_POOL;
}

const NUMBERED_CARDS=playableCards.filter(c=>c.id>=1&&c.id<=145);

function mixSeed(base:number,salt:number):number {
  let h=(base^Math.imul(salt,0x9e3779b1))>>>0;
  h=Math.imul(h^(h>>>16),0x85ebca6b)>>>0;
  h=Math.imul(h^(h>>>13),0xc2b2ae35)>>>0;
  return (h^(h>>>16))>>>0;
}

function pickOne<T>(items:readonly T[],rng:()=>number):T {
  return items[Math.floor(rng()*items.length)%items.length];
}

function pickDistinct<T>(items:readonly T[],count:number,rng:()=>number):T[] {
  const pool=[...items];
  const out:T[]=[];
  while(pool.length>0&&out.length<count){
    const idx=Math.floor(rng()*pool.length)%pool.length;
    out.push(pool.splice(idx,1)[0]);
  }
  return out;
}

function generateActMap(seed:number,act:CrawlAct):CrawlNode[] {
  const rng=seededRng(mixSeed(seed,act*1009+17));
  const pool=poolForAct(act);
  const bossId=act>=4
    ?pool.bosses[(act-4)%pool.bosses.length]
    :pickOne(pool.bosses,rng);

  const stageKinds:readonly (readonly CrawlNodeKind[])[]=[
    ['battle','battle'],
    act===1?['battle','event','battle']:['battle','event','elite'],
    ['elite','campfire','event'],
    ['campfire','battle'],
    ['boss'],
  ];

  const byStage:CrawlNode[][]=[];
  for(let s=0;s<5;s++){
    const kinds=stageKinds[s];
    const row:CrawlNode[]=[];
    const usedOpponents=new Set<string>();
    const usedEvents=new Set<CrawlEventId>();
    for(let lane=0;lane<kinds.length;lane++){
      const kind=kinds[lane];
      const id=`a${act}-s${s}-n${lane}`;
      if(kind==='battle'){
        const candidates=pool.battles.filter(o=>!usedOpponents.has(o));
        const opponentId=pickOne(candidates.length?candidates:pool.battles,rng);
        usedOpponents.add(opponentId);
        row.push({id,act,stage:s as 0|1|2|3|4,lane,kind,opponentId,nextNodeIds:[]});
      } else if(kind==='elite'){
        const candidates=pool.elites.filter(o=>!usedOpponents.has(o));
        const opponentId=pickOne(candidates.length?candidates:pool.elites,rng);
        usedOpponents.add(opponentId);
        row.push({id,act,stage:s as 0|1|2|3|4,lane,kind,opponentId,nextNodeIds:[]});
      } else if(kind==='boss'){
        row.push({id,act,stage:4,lane:0,kind:'boss',opponentId:bossId,nextNodeIds:[]});
      } else if(kind==='event'){
        const candidates=CRAWL_EVENT_IDS.filter(e=>!usedEvents.has(e));
        const eventId=pickOne(candidates.length?candidates:CRAWL_EVENT_IDS,rng);
        usedEvents.add(eventId);
        row.push({id,act,stage:s as 0|1|2|3|4,lane,kind,eventId,nextNodeIds:[]});
      } else {
        row.push({id,act,stage:s as 0|1|2|3|4,lane,kind:'campfire',nextNodeIds:[]});
      }
    }
    byStage.push(row);
  }

  const linked:CrawlNode[]=[];
  for(let s=0;s<5;s++){
    const curr=byStage[s];
    const next=byStage[s+1]??[];
    const edges=curr.map(()=>new Set<string>());
    if(next.length>0){
      for(let i=0;i<curr.length;i++){
        const primary=Math.min(next.length-1,Math.floor((i*next.length)/curr.length));
        edges[i].add(next[primary].id);
        if(next.length>1){
          const alt=(primary+1)%next.length;
          edges[i].add(next[alt].id);
        }
      }
      for(let j=0;j<next.length;j++){
        const hasIncoming=edges.some(set=>set.has(next[j].id));
        if(!hasIncoming){
          edges[Math.min(curr.length-1,j)].add(next[j].id);
        }
      }
    }
    for(let i=0;i<curr.length;i++){
      linked.push({...curr[i],nextNodeIds:[...edges[i]]});
    }
  }
  return linked;
}

function generateMapUpToAct(seed:number,maxAct:number):CrawlNode[] {
  const nodes:CrawlNode[]=[];
  const limit=Math.max(3,Math.trunc(maxAct));
  for(let act=1;act<=limit;act++){
    nodes.push(...generateActMap(seed,act));
  }
  return nodes;
}

function cardCopyCap(cardId:number):number {
  const card=byId.get(cardId);
  if(!card||card.rarity==='token')return 0;
  return card.rarity==='legendary'?1:2;
}

function isLegalDeck(cards:readonly number[]):boolean {
  if(cards.length!==15)return false;
  const counts=new Map<number,number>();
  for(const id of cards){
    const cap=cardCopyCap(id);
    if(cap===0)return false;
    const next=(counts.get(id)??0)+1;
    if(next>cap)return false;
    counts.set(id,next);
  }
  return true;
}

function draftCardChoices(run:CrawlRunState,highRarity:boolean,salt:number):number[] {
  const rng=seededRng(mixSeed(run.seed,salt+run.battleIndex*97+run.act*313+run.stage*29));
  const deckCounts=new Map<number,number>();
  for(const id of run.deck){
    deckCounts.set(id,(deckCounts.get(id)??0)+1);
  }
  const hasLuck=run.relics.includes('luck-plus');
  const eligible=NUMBERED_CARDS.filter(card=>{
    const cap=card.rarity==='legendary'?1:2;
    return (deckCounts.get(card.id)??0)<cap;
  });

  const preferRare=highRarity||hasLuck||run.act>=2;
  const rarePool=eligible.filter(c=>c.rarity==='legendary'||c.cost>=2||c.placement==='replace');
  const standardPool=eligible.filter(c=>c.rarity==='standard');

  const chosen:number[]=[];
  const used=new Set<number>();
  const tryPick=(pool:typeof eligible)=>{
    const filtered=pool.filter(c=>!used.has(c.id));
    if(filtered.length===0)return;
    const picked=pickOne(filtered,rng);
    used.add(picked.id);
    chosen.push(picked.id);
  };

  if(preferRare){
    tryPick(rarePool.length?rarePool:eligible);
    if(highRarity||hasLuck)tryPick(rarePool.length?rarePool:eligible);
  }
  while(chosen.length<3&&used.size<eligible.length){
    tryPick(standardPool.length>chosen.length?standardPool:eligible);
    if(chosen.length<3&&used.size<eligible.length)tryPick(eligible);
  }
  return chosen;
}

function draftRelicChoices(run:CrawlRunState,count:number,salt:number):MateriaId[] {
  const rng=seededRng(mixSeed(run.seed,salt+run.battleIndex*131+run.act*521+run.relics.length*43));
  const owned=new Set<MateriaId>(run.relics);
  const available=MATERIA_CATALOG.map(m=>m.id).filter(id=>!owned.has(id));
  return pickDistinct(available,count,rng);
}

function buildCampfireShopOffers(run:CrawlRunState,node:CrawlNode):CrawlShopOffer[] {
  const picks=draftRelicChoices(run,2,0x777+node.act*173+node.stage*31+node.lane*11);
  return picks.map(materiaId=>({
    kind:'relic',
    materiaId,
    cost:CAMPFIRE_SHOP_PRICES[findMateria(materiaId).rarity],
  }));
}

/** Create a brand-new deterministic Blood Crawl run (3 Acts × 5 Stages, 3 Lives, 100 GP, 1 starter Materia). */
export function createCrawlRun(options:{
  seed:number;
  heat?:CrawlHeat;
  archetype?:CrawlArchetypeId;
}):CrawlRunState {
  const seed=Number.isInteger(options.seed)?(options.seed>>>0):1;
  const heat:CrawlHeat=options.heat===1||options.heat===2||options.heat===3?options.heat:0;
  const archetypeSpec=CRAWL_ARCHETYPES.find(a=>a.id===options.archetype)??CRAWL_ARCHETYPES[0];
  const rng=seededRng(mixSeed(seed,0x5a17+heat*31));
  const starterPool=MATERIA_CATALOG.filter(m=>m.rarity==='common').map(m=>m.id);
  const starterRelic=pickOne(starterPool,rng);
  const map=generateMapUpToAct(seed,3);

  return {
    id:`crawl-${seed.toString(36)}-h${heat}-${archetypeSpec.id}`,
    seed,
    heat,
    archetype:archetypeSpec.id,
    act:1,
    stage:0,
    phase:'map',
    lives:STARTING_LIVES,
    maxLives:MAX_LIVES,
    gold:STARTING_GOLD,
    deck:[...archetypeSpec.deck],
    relics:[starterRelic],
    masteredRelics:[],
    shopOffers:[],
    endlessDepth:0,
    phoenixUsed:false,
    map,
    currentNodeId:null,
    visitedNodeIds:[],
    battleIndex:0,
    pendingCardDraft:[],
    pendingRelicDraft:[],
    pendingRelicAfterCard:false,
    activeEventId:null,
  };
}

export function findCrawlNode(run:CrawlRunState,nodeId:string|null):CrawlNode|undefined {
  if(!nodeId)return undefined;
  return run.map.find(n=>n.id===nodeId);
}

/** Return the selectable nodes for the current map step. */
export function getAvailableNodes(run:CrawlRunState):readonly CrawlNode[] {
  if(run.phase!=='map')return [];
  if(run.stage===0){
    return run.map.filter(n=>n.act===run.act&&n.stage===0);
  }
  const current=findCrawlNode(run,run.currentNodeId);
  if(!current||current.act!==run.act){
    return run.map.filter(n=>n.act===run.act&&n.stage===run.stage);
  }
  const nextSet=new Set(current.nextNodeIds);
  return run.map.filter(n=>nextSet.has(n.id));
}

/** Move to an available map node and transition into battle, campfire, or event phase. */
export function selectCrawlNode(run:CrawlRunState,nodeId:string):CrawlRunState {
  if(run.phase!=='map')throw new Error(`Cannot select node in phase "${run.phase}"`);
  const available=getAvailableNodes(run);
  const node=available.find(n=>n.id===nodeId);
  if(!node)throw new Error(`Node "${nodeId}" is not reachable from current crawl position`);

  const visited=run.visitedNodeIds.includes(node.id)
    ?run.visitedNodeIds
    :[...run.visitedNodeIds,node.id];

  if(node.kind==='campfire'){
    return {
      ...run,
      act:node.act,
      stage:node.stage,
      phase:'campfire',
      currentNodeId:node.id,
      visitedNodeIds:visited,
      shopOffers:buildCampfireShopOffers(run,node),
      activeEventId:null,
    };
  }
  if(node.kind==='event'){
    return {
      ...run,
      act:node.act,
      stage:node.stage,
      phase:'event',
      currentNodeId:node.id,
      visitedNodeIds:visited,
      shopOffers:[],
      activeEventId:node.eventId??'gold-saucer-wheel',
    };
  }
  return {
    ...run,
    act:node.act,
    stage:node.stage,
    phase:'battle',
    currentNodeId:node.id,
    visitedNodeIds:visited,
    shopOffers:[],
    activeEventId:null,
  };
}

function difficultyForNode(act:CrawlAct,kind:CrawlNodeKind,heat:CrawlHeat):BotDifficulty {
  if(act>=4||kind==='boss'||heat>=2)return 'hard';
  if(act===1&&kind==='battle'&&heat===0)return 'easy';
  if(act===3||(act===2&&kind==='elite')||(heat===1&&kind==='elite'))return 'hard';
  return 'normal';
}

function computeTileBonuses(run:CrawlRunState):{
  readonly tileBonuses:CrawlTileBonus[];
  readonly playerBonusPower:number;
  readonly enemyHomeBonus:number;
} {
  const bonusMap=new Map<string,{row:number;col:number;amount:number}>();
  const add=(row:number,col:number,amount:number)=>{
    const key=`${row},${col}`;
    const prev=bonusMap.get(key);
    bonusMap.set(key,{row,col,amount:(prev?.amount??0)+amount});
  };

  const has=(id:MateriaId)=>run.relics.includes(id);
  const mastered=(id:MateriaId)=>Boolean(run.masteredRelics?.includes(id));
  const endlessDepth=Math.max(0,run.endlessDepth??0);

  // Enemy home column scaling: Heat 2 -> +1, Heat 3 -> +2; Endless Abyss scales up to +4!
  const enemyHomeBonus=endlessDepth>0
    ?Math.min(4,run.heat+endlessDepth)
    :run.heat>=3?2:run.heat>=2?1:0;
  if(enemyHomeBonus>0){
    add(0,COLS-1,enemyHomeBonus);
    add(1,COLS-1,enemyHomeBonus);
    add(2,COLS-1,enemyHomeBonus);
  }

  // Green Magic
  if(has('fire')){
    const amt=mastered('fire')?2:1;
    add(1,0,amt);
    add(1,1,amt);
  }
  if(has('ice')){
    const amt=mastered('ice')?-2:-1;
    add(1,3,amt);
    add(0,4,amt);
    add(2,4,amt);
  }
  if(has('lightning')){
    const amt=mastered('lightning')?2:1;
    add(0,1,amt);
    add(2,1,amt);
  }
  if(has('restore')){
    const amt=mastered('restore')?2:1;
    add(0,0,amt);
    add(1,0,amt);
    add(2,0,amt);
  }
  if(has('barrier')){
    const amt=mastered('barrier')?3:2;
    add(1,0,amt);
    add(1,1,amt);
  }
  if(has('comet')){
    const amt=mastered('comet')?-3:-2;
    add(0,2,amt);
    add(1,2,amt);
    add(2,2,amt);
  }

  // Yellow Command
  if(has('deathblow')){
    add(1,2,mastered('deathblow')?3:2);
  }
  if(has('w-item')){
    const amt=mastered('w-item')?2:1;
    add(0,0,amt);
    add(2,0,amt);
  }
  if(has('mime')&&mastered('mime')){
    add(0,0,1);
    add(2,0,1);
  }

  // Blue Support
  if(has('added-effect')){
    const amt=mastered('added-effect')?-3:-2;
    add(0,3,amt);
    add(2,3,amt);
  }

  // Purple Independent
  if(has('counter')){
    add(1,1,mastered('counter')?2:1);
  }
  if(has('first-strike')&&mastered('first-strike')){
    add(1,0,1);
  }

  // Red Summon terrain / mastered auras
  if(has('phoenix')){
    add(1,0,mastered('phoenix')?2:1);
  }
  if(has('ifrit')&&mastered('ifrit'))add(1,0,1);
  if(has('shiva')&&mastered('shiva'))add(1,0,1);
  if(has('bahamut')&&mastered('bahamut'))add(1,0,1);
  if(has('odin')&&mastered('odin'))add(0,0,1);
  if(has('knights-of-round')&&mastered('knights-of-round')){
    add(0,0,1);
    add(1,0,1);
    add(2,0,1);
  }

  // Elemental amplifies positive allied-side tile bonuses (+1, or +2 when Mastered)
  if(has('elemental')){
    const boost=mastered('elemental')?2:1;
    let amplified=false;
    for(const entry of [...bonusMap.values()]){
      if(entry.col<=2&&entry.amount>0){
        add(entry.row,entry.col,boost);
        amplified=true;
      }
    }
    if(!amplified){
      add(0,0,boost);
      add(2,0,boost);
    }
  }

  const tileBonuses=[...bonusMap.values()]
    .filter(t=>t.amount!==0)
    .sort((a,b)=>(a.row*COLS+a.col)-(b.row*COLS+b.col));

  const playerBonusPower=tileBonuses
    .filter(t=>t.col<=2&&t.amount>0)
    .reduce((sum,t)=>sum+t.amount,0);

  return {tileBonuses,playerBonusPower,enemyHomeBonus};
}

/** Build MatchSettings (compatible with startMatch) plus Crawl terrain/bonus metadata for a battle node. */
export function buildCrawlMatchSettings(run:CrawlRunState,node:CrawlNode):CrawlMatchSettings {
  if(node.kind!=='battle'&&node.kind!=='elite'&&node.kind!=='boss'){
    throw new Error(`Node "${node.id}" (${node.kind}) is not a combat node`);
  }
  const opponentId=node.opponentId??'nene';
  const opponentDeck=opponentId===SHADOWBLOOD_QUEEN_ID
    ?shadowbloodQueen.deck
    :(findChallenger(opponentId)?.deck??deckPresets[0].cards);

  const matchSeed=mixSeed(run.seed,run.act*10_000+run.stage*100+node.lane*13+run.battleIndex*7+1);
  const difficulty=difficultyForNode(node.act,node.kind,run.heat);
  const hasInitiative=run.relics.includes('first-strike')||run.relics.includes('pre-emptive');
  const first:MatchSettings['first']=hasInitiative
    ?'player'
    :(run.heat>=3||run.act>=4)&&node.kind==='boss'
      ?'computer'
      :'seeded';
  const {tileBonuses,playerBonusPower,enemyHomeBonus}=computeTileBonuses(run);

  return {
    deck:[...run.deck],
    seed:matchSeed,
    difficulty,
    first,
    opponent:{npcId:opponentId,deck:[...opponentDeck]},
    tileBonuses,
    playerBonusPower,
    enemyHomeBonus,
  };
}

function highestPowerStandardInDeck(deck:readonly number[]):number|null {
  let bestId:number|null=null;
  let bestPower=-Infinity;
  for(const id of deck){
    const card=byId.get(id);
    if(!card||card.rarity!=='standard')continue;
    if(card.power>bestPower||(card.power===bestPower&&(bestId===null||id<bestId))){
      bestPower=card.power;
      bestId=id;
    }
  }
  return bestId;
}

/** Apply deterministic Blood Crawl Materia & Heat setup effects immediately after mulligan (game.phase === 'playing').
 * Never mutates src/engine.ts rules; keeps BotClient and simulateMovePreview 100% compatible. */
export function applyCrawlPostMulligan(game:Game,run:CrawlRunState,_node?:CrawlNode):void {
  if(game.phase!=='playing')return;
  const has=(id:MateriaId)=>run.relics.includes(id);
  const mastered=(id:MateriaId)=>Boolean(run.masteredRelics?.includes(id));

  const upgradeAlliedPawn=(row:number,col:number,minRank:number)=>{
    const tile=game.board[row][col];
    if(tile.card)return;
    if(tile.owner===null){
      tile.owner=0;
      tile.pawns=Math.min(3,Math.max(1,minRank));
    } else if(tile.owner===0){
      tile.pawns=Math.min(3,Math.max(tile.pawns,minRank));
    }
  };

  // 1. Apply deterministic terrain tile bonuses to unoccupied tiles so pre-placed cards never desync from recompute().
  const {tileBonuses}=computeTileBonuses(run);
  for(const bonus of tileBonuses){
    if(bonus.row<0||bonus.row>=ROWS||bonus.col<0||bonus.col>=COLS)continue;
    const tile=game.board[bonus.row][bonus.col];
    if(tile.card)continue;
    const nextBonus=(tile.tileBonus??0)+bonus.amount;
    if(nextBonus===0){
      delete tile.tileBonus;
    } else {
      tile.tileBonus=nextBonus;
    }
  }

  // 2. Blue Support: `all` upgrades empty allied home column (0..2, 0) to Rank 2 (Rank 3 at B1 when Mastered).
  if(has('all')){
    for(let r=0;r<ROWS;r++){
      const tile=game.board[r][0];
      if(!tile.card&&tile.owner===0){
        tile.pawns=Math.max(tile.pawns,mastered('all')&&r===1?3:2);
      }
    }
  }

  // 3. Blue Support: `mega-all` upgrades (0,0), (1,0), (2,0) AND (1,1) to Rank-2 allied pawns (B1 Rank 3 when Mastered).
  if(has('mega-all')){
    upgradeAlliedPawn(0,0,2);
    upgradeAlliedPawn(1,0,mastered('mega-all')?3:2);
    upgradeAlliedPawn(2,0,2);
    upgradeAlliedPawn(1,1,2);
  }

  // 4. Blue Support: `magnify` claims center-front (1, 1) Rank 1 (Rank 2 when Mastered) and boosts (1, 0) to Rank 2.
  if(has('magnify')){
    upgradeAlliedPawn(1,0,2);
    upgradeAlliedPawn(1,1,mastered('magnify')?2:1);
  }

  // 5. Purple Independent: `speed-plus` claims top/bottom flanks (0, 1) & (2, 1) Rank 1 (Rank 2 when Mastered).
  if(has('speed-plus')){
    const rank=mastered('speed-plus')?2:1;
    upgradeAlliedPawn(0,1,rank);
    upgradeAlliedPawn(2,1,rank);
  }

  // 6. Purple Independent: `pre-emptive` claims (0,1), (1,1), (2,1) as Rank-1 allied pawns (B2 Rank 2 when Mastered).
  if(has('pre-emptive')){
    upgradeAlliedPawn(0,1,1);
    upgradeAlliedPawn(1,1,mastered('pre-emptive')?2:1);
    upgradeAlliedPawn(2,1,1);
  }

  // 7. Yellow Command: `steal` draws 1 extra card (2 if Mastered and deck has cards).
  if(has('steal')){
    const draws=mastered('steal')?2:1;
    for(let i=0;i<draws&&game.decks[0].length>0;i++){
      game.hands[0].push(game.decks[0].shift()!);
    }
  }

  // 8. Yellow Command: `morph` adds a versatile Moogle token (#1092) into hand (2 if Mastered).
  if(has('morph')&&byId.has(1092)){
    game.hands[0].push(1092);
    if(mastered('morph'))game.hands[0].push(1092);
  }

  // 9. Yellow Command: `mime` adds a copy of the highest-power standard card in your deck into your opening hand!
  if(has('mime')){
    const mimed=highestPowerStandardInDeck(run.deck);
    if(mimed!==null)game.hands[0].push(mimed);
  }

  // 10. Red Summon Materia: conjure signature FF7 Summons straight into the opening hand.
  if(has('ifrit')&&byId.has(95)){
    game.hands[0].push(95);
  }
  if(has('shiva')&&byId.has(96)){
    game.hands[0].push(96);
  }
  if(has('bahamut')){
    const summonId=(has('magnify')||has('all')||has('mega-all')||mastered('bahamut'))&&byId.has(105)?105:104;
    if(byId.has(summonId))game.hands[0].push(summonId);
  }
  if(has('odin')){
    upgradeAlliedPawn(0,0,3);
    if(byId.has(100))game.hands[0].push(100);
  }
  if(has('knights-of-round')){
    upgradeAlliedPawn(0,0,3);
    upgradeAlliedPawn(1,0,3);
    upgradeAlliedPawn(2,0,3);
    if(byId.has(105))game.hands[0].push(105);
  }
}

function advanceAfterStageCleared(run:CrawlRunState):CrawlRunState {
  if(run.stage<4){
    return {
      ...run,
      stage:(run.stage+1) as 0|1|2|3|4,
      phase:'map',
      shopOffers:[],
      pendingCardDraft:[],
      pendingRelicDraft:[],
      pendingRelicAfterCard:false,
      activeEventId:null,
    };
  }
  if(run.act<3){
    return {
      ...run,
      act:run.act+1,
      stage:0,
      phase:'map',
      currentNodeId:null,
      shopOffers:[],
      pendingCardDraft:[],
      pendingRelicDraft:[],
      pendingRelicAfterCard:false,
      activeEventId:null,
    };
  }
  if(run.act>=4){
    // Endless Abyss: clearing an Endless Act Boss seamlessly loops into the next deeper Act!
    const nextAct=run.act+1;
    const nextDepth=(run.endlessDepth??1)+1;
    const hasNextMap=run.map.some(n=>n.act===nextAct);
    const nextMap=hasNextMap?run.map:[...run.map,...generateActMap(run.seed,nextAct)];
    return {
      ...run,
      act:nextAct,
      endlessDepth:nextDepth,
      stage:0,
      phase:'map',
      currentNodeId:null,
      shopOffers:[],
      map:nextMap,
      pendingCardDraft:[],
      pendingRelicDraft:[],
      pendingRelicAfterCard:false,
      activeEventId:null,
    };
  }
  return {
    ...run,
    phase:'victory',
    shopOffers:[],
    pendingCardDraft:[],
    pendingRelicDraft:[],
    pendingRelicAfterCard:false,
    activeEventId:null,
  };
}

/** Continue a victorious Act 3 Blood Crawl run into Endless Abyss Mode (Act 4+, Depth 1+), preserving deck, relics, mastery, and GP while restoring full lives. */
export function enterEndlessAbyss(run:CrawlRunState):CrawlRunState {
  if(run.phase!=='victory'){
    throw new Error(`Can only enter Endless Abyss from victory phase (current: "${run.phase}")`);
  }
  const nextAct=Math.max(4,run.act+1);
  const nextDepth=(run.endlessDepth??0)+1;
  const hasNextMap=run.map.some(n=>n.act===nextAct);
  const nextMap=hasNextMap?run.map:[...run.map,...generateActMap(run.seed,nextAct)];

  return {
    ...run,
    act:nextAct,
    endlessDepth:nextDepth,
    stage:0,
    phase:'map',
    lives:run.maxLives,
    phoenixUsed:false,
    currentNodeId:null,
    shopOffers:[],
    map:nextMap,
    pendingCardDraft:[],
    pendingRelicDraft:[],
    pendingRelicAfterCard:false,
    activeEventId:null,
  };
}

/** Resolve the finished battle outcome for the active combat node, applying Materia combat/sustain/mastery hooks. */
export function resolveCrawlBattleResult(
  run:CrawlRunState,
  battleOutcome:{readonly winner:0|1|null;readonly scores:readonly [number,number]},
):{readonly run:CrawlRunState;readonly summary:CrawlBattleResolution} {
  if(run.phase!=='battle')throw new Error(`Cannot resolve battle in phase "${run.phase}"`);
  const node=findCrawlNode(run,run.currentNodeId);
  if(!node)throw new Error('Active crawl node missing');

  const has=(id:MateriaId)=>run.relics.includes(id);
  const mastered=(id:MateriaId)=>Boolean(run.masteredRelics?.includes(id));

  const rawP0=Math.max(0,Math.trunc(battleOutcome.scores[0]));
  const rawP1=Math.max(0,Math.trunc(battleOutcome.scores[1]));

  let scoreBonus=0;
  if(has('sense'))scoreBonus+=mastered('sense')?3:2;
  if(has('exp-plus'))scoreBonus+=mastered('exp-plus')?2:1;

  const effectiveP0=rawP0+scoreBonus;
  const effectiveScores:[number,number]=[effectiveP0,rawP1];

  let victory=battleOutcome.winner===0||effectiveP0>rawP1;
  let drawConverted=false;
  if(!victory&&effectiveP0===rawP1&&has('counter')){
    victory=true;
    drawConverted=true;
  }

  const nextBattleIndex=run.battleIndex+1;

  if(!victory){
    if(run.lives<=1&&has('phoenix')&&!run.phoenixUsed){
      const survived:CrawlRunState={
        ...run,
        lives:1,
        phoenixUsed:true,
        battleIndex:nextBattleIndex,
        phase:'battle',
      };
      return {
        run:survived,
        summary:{
          victory:false,
          drawConverted:false,
          lifeLost:false,
          lifeRecovered:false,
          phoenixTriggered:true,
          goldEarned:0,
          effectiveScores,
          nextPhase:'battle',
        },
      };
    }

    const nextLives=Math.max(0,run.lives-1);
    const nextPhase:CrawlPhase=nextLives===0?'defeat':'battle';
    const nextRun:CrawlRunState={
      ...run,
      lives:nextLives,
      battleIndex:nextBattleIndex,
      phase:nextPhase,
    };
    return {
      run:nextRun,
      summary:{
        victory:false,
        drawConverted:false,
        lifeLost:true,
        lifeRecovered:false,
        phoenixTriggered:false,
        goldEarned:0,
        effectiveScores,
        nextPhase,
      },
    };
  }

  // Victory! Compute GP reward (including Mastered bonuses), HP-Absorb sustain, and draft offers.
  let goldEarned=node.kind==='boss'?90:node.kind==='elite'?65:40;
  if(run.act>=4)goldEarned+=25;
  if(has('sense'))goldEarned+=mastered('sense')?35:15;
  if(has('steal'))goldEarned+=mastered('steal')?40:20;
  if(has('luck-plus'))goldEarned+=mastered('luck-plus')?55:35;
  if(has('w-item'))goldEarned+=mastered('w-item')?60:40;
  if(has('exp-plus'))goldEarned+=mastered('exp-plus')?55:35;

  const margin=Math.max(0,effectiveP0-rawP1);
  const absorbThreshold=mastered('hp-absorb')?6:10;
  const canAbsorb=has('hp-absorb')&&(margin>=absorbThreshold||node.kind==='boss')&&run.lives<run.maxLives;
  const nextLives=canAbsorb?Math.min(run.maxLives,run.lives+1):run.lives;

  // Clearing Act 3 Stage 4 Boss (Shadowblood Queen) finishes the main 3-Act campaign in victory!
  if(node.act===3&&node.stage===4&&node.kind==='boss'){
    const wonRun:CrawlRunState={
      ...run,
      lives:nextLives,
      gold:run.gold+goldEarned,
      battleIndex:nextBattleIndex,
      phase:'victory',
      pendingCardDraft:[],
      pendingRelicDraft:[],
      pendingRelicAfterCard:false,
    };
    return {
      run:wonRun,
      summary:{
        victory:true,
        drawConverted,
        lifeLost:false,
        lifeRecovered:canAbsorb,
        phoenixTriggered:false,
        goldEarned,
        effectiveScores,
        nextPhase:'victory',
      },
    };
  }

  const progressed:CrawlRunState={
    ...run,
    lives:nextLives,
    gold:run.gold+goldEarned,
    battleIndex:nextBattleIndex,
  };
  const cardDraft=draftCardChoices(progressed,node.kind!=='battle',0x11a);
  const grantsRelic=node.kind==='elite'||node.kind==='boss';
  const relicDraft=grantsRelic?draftRelicChoices(progressed,3,0x22b):[];

  const nextRun:CrawlRunState={
    ...progressed,
    phase:'reward-card',
    pendingCardDraft:cardDraft,
    pendingRelicDraft:relicDraft,
    pendingRelicAfterCard:relicDraft.length>0,
  };

  return {
    run:nextRun,
    summary:{
      victory:true,
      drawConverted,
      lifeLost:false,
      lifeRecovered:canAbsorb,
      phoenixTriggered:false,
      goldEarned,
      effectiveScores,
      nextPhase:'reward-card',
    },
  };
}

/** Apply a Card Swap Draft decision (replace 1 card at replaceIndex to maintain a legal 15-card deck, or null to skip for +25 GP). */
export function applyCardDraftChoice(
  run:CrawlRunState,
  pickCardId:number|null,
  replaceIndex?:number,
):CrawlRunState {
  if(run.phase!=='reward-card')throw new Error(`Not in reward-card phase (current: "${run.phase}")`);

  let nextDeck=run.deck;
  let nextGold=run.gold;

  if(pickCardId===null){
    nextGold+=SKIP_DRAFT_GOLD;
  } else {
    if(!run.pendingCardDraft.includes(pickCardId)){
      throw new Error(`Card #${pickCardId} is not in the current draft offer`);
    }
    if(replaceIndex===undefined||!Number.isInteger(replaceIndex)||replaceIndex<0||replaceIndex>=run.deck.length){
      throw new Error('replaceIndex must be an integer 0..14 when drafting a card');
    }
    const candidate=[...run.deck];
    candidate[replaceIndex]=pickCardId;
    if(!isLegalDeck(candidate)){
      throw new Error(`Swapping card #${pickCardId} into slot ${replaceIndex} violates deck copy limits`);
    }
    nextDeck=candidate;
  }

  const updated:CrawlRunState={
    ...run,
    deck:nextDeck,
    gold:nextGold,
    pendingCardDraft:[],
  };

  if(updated.pendingRelicAfterCard&&updated.pendingRelicDraft.length>0){
    return {
      ...updated,
      phase:'reward-relic',
      pendingRelicAfterCard:false,
    };
  }
  return advanceAfterStageCleared(updated);
}

/** Apply a Materia Relic Draft decision (pick 1 offered Materia or null to skip for +25 GP). */
export function applyRelicDraftChoice(
  run:CrawlRunState,
  materiaId:MateriaId|null,
):CrawlRunState {
  if(run.phase!=='reward-relic')throw new Error(`Not in reward-relic phase (current: "${run.phase}")`);

  let nextRelics=run.relics;
  let nextGold=run.gold;

  if(materiaId===null){
    nextGold+=SKIP_DRAFT_GOLD;
  } else {
    if(!run.pendingRelicDraft.includes(materiaId)){
      throw new Error(`Materia "${materiaId}" is not in the current relic offer`);
    }
    if(!nextRelics.includes(materiaId)){
      nextRelics=[...nextRelics,materiaId];
    }
  }

  return advanceAfterStageCleared({
    ...run,
    relics:nextRelics,
    gold:nextGold,
    pendingRelicDraft:[],
    pendingRelicAfterCard:false,
  });
}

/** Master an owned Lv.1 Materia to Lv.2 ★ at a Campfire for 90 GP without consuming the campfire's rest/draft action. */
export function masterMateriaAtCampfire(run:CrawlRunState,materiaId:MateriaId):CrawlRunState {
  if(run.phase!=='campfire')throw new Error(`Cannot master Materia outside campfire phase (current: "${run.phase}")`);
  if(!run.relics.includes(materiaId))throw new Error(`Materia "${materiaId}" is not owned`);
  const mastered=run.masteredRelics??[];
  if(mastered.includes(materiaId))throw new Error(`Materia "${materiaId}" is already mastered`);
  if(run.gold<MATERIA_MASTER_COST){
    throw new Error(`Insufficient GP to master Materia (need ${MATERIA_MASTER_COST}, have ${run.gold})`);
  }
  return {
    ...run,
    gold:run.gold-MATERIA_MASTER_COST,
    masteredRelics:[...mastered,materiaId],
  };
}

/** Purchase one of the deterministic GP-priced Materia Relics offered at a Campfire shop without leaving campfire phase. */
export function buyCampfireShopRelic(run:CrawlRunState,materiaId:MateriaId):CrawlRunState {
  if(run.phase!=='campfire')throw new Error(`Cannot buy shop Materia outside campfire phase (current: "${run.phase}")`);
  const offers=run.shopOffers??[];
  const offer=offers.find(o=>o.materiaId===materiaId);
  if(!offer)throw new Error(`Materia "${materiaId}" is not offered in this campfire shop`);
  if(run.relics.includes(materiaId))throw new Error(`Materia "${materiaId}" is already owned`);
  if(run.gold<offer.cost){
    throw new Error(`Insufficient GP to buy "${materiaId}" (need ${offer.cost}, have ${run.gold})`);
  }
  return {
    ...run,
    gold:run.gold-offer.cost,
    relics:[...run.relics,materiaId],
    shopOffers:offers.filter(o=>o.materiaId!==materiaId),
  };
}

/** Resolve a Campfire node choice: 'rest' (+1 Life), 'upgrade-pack' (high-rarity Card Swap Draft), or 'attune' (100 GP -> random Materia, else +50 GP). */
export function resolveCampfireChoice(
  run:CrawlRunState,
  choice:'rest'|'upgrade-pack'|'attune',
):CrawlRunState {
  if(run.phase!=='campfire')throw new Error(`Not in campfire phase (current: "${run.phase}")`);

  if(choice==='rest'){
    return advanceAfterStageCleared({
      ...run,
      lives:Math.min(run.maxLives,run.lives+1),
    });
  }
  if(choice==='upgrade-pack'){
    const draft=draftCardChoices(run,true,0x33c);
    return {
      ...run,
      phase:'reward-card',
      shopOffers:[],
      pendingCardDraft:draft,
      pendingRelicDraft:[],
      pendingRelicAfterCard:false,
    };
  }
  const available=draftRelicChoices(run,1,0x44d);
  if(run.gold>=ATTUNE_COST&&available.length>0){
    return advanceAfterStageCleared({
      ...run,
      gold:run.gold-ATTUNE_COST,
      relics:[...run.relics,available[0]],
    });
  }
  return advanceAfterStageCleared({
    ...run,
    gold:run.gold+50,
  });
}

/** Resolve one of the 4 FF7 Gold Saucer / Midgar Mystery Events (choice 0 or 1). */
export function resolveEventChoice(run:CrawlRunState,choiceIndex:0|1):CrawlRunState {
  if(run.phase!=='event'||!run.activeEventId){
    throw new Error(`Not in event phase (current: "${run.phase}")`);
  }
  const eventId=run.activeEventId;
  const grantRandomRelic=(state:CrawlRunState,salt:number):CrawlRunState=>{
    const pick=draftRelicChoices(state,1,salt);
    if(pick.length===0)return {...state,gold:state.gold+50};
    return {...state,relics:[...state.relics,pick[0]]};
  };

  if(eventId==='gold-saucer-wheel'){
    if(choiceIndex===0){
      const cost=run.gold>=40?40:0;
      return advanceAfterStageCleared(grantRandomRelic({...run,gold:run.gold-cost},0x551));
    }
    return advanceAfterStageCleared({...run,gold:run.gold+45});
  }

  if(eventId==='mako-spring'){
    if(choiceIndex===0){
      const healed:CrawlRunState={...run,lives:Math.min(run.maxLives,run.lives+1)};
      return {
        ...healed,
        phase:'reward-card',
        pendingCardDraft:draftCardChoices(healed,true,0x552),
        pendingRelicDraft:[],
        pendingRelicAfterCard:false,
        activeEventId:null,
      };
    }
    return advanceAfterStageCleared({...run,gold:run.gold+60});
  }

  if(eventId==='don-corneo-wager'){
    if(choiceIndex===0){
      const risked:CrawlRunState=run.lives>1
        ?{...run,lives:run.lives-1,gold:run.gold+50}
        :{...run,gold:Math.max(0,run.gold-50)+50};
      return advanceAfterStageCleared(grantRandomRelic(risked,0x553));
    }
    if(run.lives<run.maxLives){
      return advanceAfterStageCleared({...run,lives:run.lives+1});
    }
    return advanceAfterStageCleared({...run,gold:run.gold+30});
  }

  // 'materia-peddler'
  if(choiceIndex===0){
    if(run.gold>=60){
      return advanceAfterStageCleared(grantRandomRelic({...run,gold:run.gold-60},0x554));
    }
    return advanceAfterStageCleared({...run,gold:run.gold+35});
  }
  return {
    ...run,
    phase:'reward-card',
    pendingCardDraft:draftCardChoices(run,true,0x555),
    pendingRelicDraft:[],
    pendingRelicAfterCard:false,
    activeEventId:null,
  };
}

export function emptyCrawlLedger():CrawlLedger {
  return {
    runsStarted:0,
    runsCleared:0,
    bestHeatCleared:-1,
    bestActReached:0,
    bestEndlessDepth:0,
    relicsUnlocked:[],
    history:[],
  };
}

export function emptyCrawlStore():CrawlStore {
  return {
    version:1,
    activeRun:null,
    ledger:emptyCrawlLedger(),
  };
}

/** Record a newly started run in the persistent CrawlLedger (increments runsStarted and merges starter relics). */
export function recordCrawlStartInLedger(ledger:CrawlLedger,run:CrawlRunState):CrawlLedger {
  const relics=new Set<MateriaId>([...ledger.relicsUnlocked,...run.relics]);
  return {
    ...ledger,
    runsStarted:ledger.runsStarted+1,
    bestActReached:Math.max(ledger.bestActReached,run.act),
    bestEndlessDepth:Math.max(ledger.bestEndlessDepth??0,run.endlessDepth??0),
    relicsUnlocked:[...relics],
  };
}

/** Merge a completed (victory or defeat) run into the persistent CrawlLedger, capping history at 20 entries. */
export function finalizeCrawlRunIntoLedger(
  ledger:CrawlLedger,
  run:CrawlRunState,
  finishedAt=new Date().toISOString(),
):CrawlLedger {
  if(run.phase!=='victory'&&run.phase!=='defeat'){
    throw new Error(`Cannot finalize crawl run in phase "${run.phase}"`);
  }
  const victory=run.phase==='victory';
  const depth=Math.max(0,run.endlessDepth??0);
  const relics=new Set<MateriaId>([...ledger.relicsUnlocked,...run.relics]);
  const entry:CrawlHistoryEntry={
    id:run.id,
    seed:run.seed,
    heat:run.heat,
    archetype:run.archetype,
    outcome:victory?'victory':'defeat',
    actReached:run.act,
    stageReached:run.stage,
    endlessDepth:depth,
    relics:[...run.relics],
    finishedAt,
  };
  return {
    runsStarted:Math.max(ledger.runsStarted,ledger.history.length+1),
    runsCleared:ledger.runsCleared+(victory?1:0),
    bestHeatCleared:victory?Math.max(ledger.bestHeatCleared,run.heat):ledger.bestHeatCleared,
    bestActReached:Math.max(ledger.bestActReached,run.act),
    bestEndlessDepth:Math.max(ledger.bestEndlessDepth??0,depth),
    relicsUnlocked:[...relics],
    history:[entry,...ledger.history].slice(0,MAX_HISTORY_ENTRIES),
  };
}

// --- Safe Local Storage Persistence (100% Backward Compatible with v1 saves) ---

const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isHeat=(v:unknown):v is CrawlHeat=>v===0||v===1||v===2||v===3;
const isAct=(v:unknown):v is CrawlAct=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=999;
const isStage=(v:unknown):v is 0|1|2|3|4=>v===0||v===1||v===2||v===3||v===4;
const isArchetype=(v:unknown):v is CrawlArchetypeId=>v==='balanced'||v==='enhance'||v==='destroy';
const isPhase=(v:unknown):v is CrawlPhase=>
  v==='map'||v==='battle'||v==='reward-card'||v==='reward-relic'||v==='campfire'||v==='event'||v==='victory'||v==='defeat';

function parseIntRange(v:unknown,min:number,max:number):number|null {
  return typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;
}

function sanitizeRun(raw:unknown):CrawlRunState|null {
  if(!isObject(raw))return null;
  if(typeof raw.id!=='string'||raw.id.length===0||raw.id.length>64)return null;
  const seed=parseIntRange(raw.seed,0,0xffffffff);
  if(seed===null||!isHeat(raw.heat)||!isArchetype(raw.archetype)||!isAct(raw.act)||!isStage(raw.stage)||!isPhase(raw.phase))return null;
  const maxLives=parseIntRange(raw.maxLives,1,5);
  const lives=maxLives===null?null:parseIntRange(raw.lives,0,maxLives);
  const gold=parseIntRange(raw.gold,0,999_999);
  const battleIndex=parseIntRange(raw.battleIndex,0,9999);
  if(maxLives===null||lives===null||gold===null||battleIndex===null||typeof raw.phoenixUsed!=='boolean')return null;

  if(!Array.isArray(raw.deck)||!raw.deck.every(n=>typeof n==='number'&&Number.isInteger(n)))return null;
  if(!isLegalDeck(raw.deck as number[]))return null;

  if(!Array.isArray(raw.relics))return null;
  const relics:MateriaId[]=[];
  for(const item of raw.relics){
    if(isMateriaId(item)&&!relics.includes(item))relics.push(item);
  }

  // Backward-compatible optional v1.6 fields: masteredRelics, shopOffers, endlessDepth.
  const masteredRelics:MateriaId[]=[];
  if(Array.isArray(raw.masteredRelics)){
    for(const item of raw.masteredRelics){
      if(isMateriaId(item)&&relics.includes(item)&&!masteredRelics.includes(item)){
        masteredRelics.push(item);
      }
    }
  }

  const shopOffers:CrawlShopOffer[]=[];
  if(Array.isArray(raw.shopOffers)){
    for(const item of raw.shopOffers){
      if(!isObject(item)||item.kind!=='relic'||!isMateriaId(item.materiaId))continue;
      const cost=parseIntRange(item.cost,0,9999);
      if(cost===null)continue;
      shopOffers.push({kind:'relic',materiaId:item.materiaId,cost});
    }
  }

  const defaultDepth=raw.act>=4?raw.act-3:0;
  const endlessDepth=raw.endlessDepth===undefined
    ?defaultDepth
    :(parseIntRange(raw.endlessDepth,0,999)??defaultDepth);

  const map=generateMapUpToAct(seed,Math.max(3,raw.act));
  const validNodeIds=new Set(map.map(n=>n.id));
  const currentNodeId=raw.currentNodeId===null?null
    :typeof raw.currentNodeId==='string'&&validNodeIds.has(raw.currentNodeId)?raw.currentNodeId:null;
  const visitedNodeIds=Array.isArray(raw.visitedNodeIds)
    ?raw.visitedNodeIds.filter((id):id is string=>typeof id==='string'&&validNodeIds.has(id))
    :[];
  const pendingCardDraft=Array.isArray(raw.pendingCardDraft)
    ?raw.pendingCardDraft.filter((id):id is number=>typeof id==='number'&&Number.isInteger(id)&&cardCopyCap(id)>0)
    :[];
  const pendingRelicDraft=Array.isArray(raw.pendingRelicDraft)
    ?raw.pendingRelicDraft.filter(isMateriaId)
    :[];
  const activeEventId=raw.activeEventId===null?null:isCrawlEventId(raw.activeEventId)?raw.activeEventId:null;

  return {
    id:raw.id,
    seed,
    heat:raw.heat,
    archetype:raw.archetype,
    act:raw.act,
    stage:raw.stage,
    phase:raw.phase,
    lives,
    maxLives,
    gold,
    deck:[...(raw.deck as number[])],
    relics,
    masteredRelics,
    shopOffers,
    endlessDepth,
    phoenixUsed:raw.phoenixUsed,
    map,
    currentNodeId,
    visitedNodeIds,
    battleIndex,
    pendingCardDraft,
    pendingRelicDraft,
    pendingRelicAfterCard:Boolean(raw.pendingRelicAfterCard),
    activeEventId,
  };
}

function sanitizeLedger(raw:unknown):CrawlLedger {
  const base=emptyCrawlLedger();
  if(!isObject(raw))return base;
  const runsStarted=parseIntRange(raw.runsStarted,0,999_999)??0;
  const runsCleared=parseIntRange(raw.runsCleared,0,999_999)??0;
  const bestHeatCleared=parseIntRange(raw.bestHeatCleared,-1,3)??-1;
  const bestActReached=parseIntRange(raw.bestActReached,0,999)??0;
  const bestEndlessDepth=parseIntRange(raw.bestEndlessDepth,0,999)??0;
  const relicsUnlocked:MateriaId[]=[];
  if(Array.isArray(raw.relicsUnlocked)){
    for(const r of raw.relicsUnlocked){
      if(isMateriaId(r)&&!relicsUnlocked.includes(r))relicsUnlocked.push(r);
    }
  }
  const history:CrawlHistoryEntry[]=[];
  if(Array.isArray(raw.history)){
    for(const item of raw.history.slice(0,MAX_HISTORY_ENTRIES)){
      if(!isObject(item))continue;
      const seed=parseIntRange(item.seed,0,0xffffffff);
      const stageReached=parseIntRange(item.stageReached,0,4);
      if(
        typeof item.id!=='string'||seed===null||!isHeat(item.heat)||!isArchetype(item.archetype)
        ||(item.outcome!=='victory'&&item.outcome!=='defeat')||!isAct(item.actReached)
        ||stageReached===null||typeof item.finishedAt!=='string'
      )continue;
      const relics=Array.isArray(item.relics)?item.relics.filter(isMateriaId):[];
      const entryDepth=parseIntRange(item.endlessDepth,0,999)??(item.actReached>=4?item.actReached-3:0);
      history.push({
        id:item.id,
        seed,
        heat:item.heat,
        archetype:item.archetype,
        outcome:item.outcome,
        actReached:item.actReached,
        stageReached,
        endlessDepth:entryDepth,
        relics,
        finishedAt:item.finishedAt,
      });
    }
  }
  return {runsStarted,runsCleared,bestHeatCleared,bestActReached,bestEndlessDepth,relicsUnlocked,history};
}

function sanitizeCrawlStore(parsed:unknown):CrawlStore|null {
  if(!isObject(parsed)||parsed.version!==1)return null;
  const activeRun=parsed.activeRun===null||parsed.activeRun===undefined?null:sanitizeRun(parsed.activeRun);
  if(parsed.activeRun!==null&&parsed.activeRun!==undefined&&activeRun===null)return null;
  return {
    version:1,
    activeRun,
    ledger:sanitizeLedger(parsed.ledger),
  };
}

function tryBackupCorrupted(storage:StoragePort,raw:string):void {
  try{storage.setItem(CRAWL_RECOVERY_KEY,raw);}catch{/* Never throw during recovery backup. */}
}

/** Read persisted Blood Crawl state safely with `.recovery` backup on corrupted or unknown-version payloads. */
export function readCrawlStore(storage:StoragePort|null):CrawlReadResult {
  if(!storage)return {data:emptyCrawlStore(),raw:null,corrupted:false,error:'Crawl storage unavailable'};
  let raw:string|null=null;
  try{
    raw=storage.getItem(CRAWL_STORAGE_KEY);
  }catch{
    return {data:emptyCrawlStore(),raw:null,corrupted:false,error:'Crawl storage read failed'};
  }
  if(raw===null||raw==='')return {data:emptyCrawlStore(),raw:null,corrupted:false,error:null};
  if(raw.length>MAX_CRAWL_BYTES){
    tryBackupCorrupted(storage,raw);
    return {data:emptyCrawlStore(),raw,corrupted:true,error:'Crawl payload exceeds size limit'};
  }
  try{
    const parsed:unknown=JSON.parse(raw);
    const sanitized=sanitizeCrawlStore(parsed);
    if(!sanitized){
      tryBackupCorrupted(storage,raw);
      return {data:emptyCrawlStore(),raw,corrupted:true,error:'Invalid crawl storage version or format'};
    }
    return {data:sanitized,raw,corrupted:false,error:null};
  }catch{
    tryBackupCorrupted(storage,raw);
    return {data:emptyCrawlStore(),raw,corrupted:true,error:'Corrupted crawl JSON'};
  }
}

/** Persist Blood Crawl store safely without mutating qbclassic.progress.v1. */
export function writeCrawlStore(
  storage:StoragePort|null,
  next:CrawlStore,
  backupRaw?:string|null,
):string|null {
  if(!storage)return 'Crawl storage unavailable';
  try{
    const sanitized=sanitizeCrawlStore(next);
    if(!sanitized)return 'Invalid crawl payload';
    const serialized=JSON.stringify(sanitized);
    if(serialized.length>MAX_CRAWL_BYTES)return 'Crawl payload exceeds size limit';
    if(backupRaw)storage.setItem(CRAWL_RECOVERY_KEY,backupRaw);
    storage.setItem(CRAWL_STORAGE_KEY,serialized);
    return null;
  }catch{
    return 'Crawl storage write failed';
  }
}
