import {SHADOWBLOOD_QUEEN_ID,shadowbloodQueen} from './boss-challengers.js';
import type {BotDifficulty} from './bot.js';
import {byId,deckPresets,playableCards,type Card} from './cards.js';
import {challengers,findChallenger} from './challengers.js';
import {seededRng} from './engine.js';
import type {MatchSettings} from './match-flow.js';
import type {StoragePort} from './ui-data.js';

export const ARENA_STORAGE_KEY='qbclassic.arena.v1';
export const ARENA_RECOVERY_KEY=`${ARENA_STORAGE_KEY}.recovery`;
const MAX_ARENA_BYTES=192_000;
const MAX_HISTORY_ENTRIES=20;
export const ARENA_DECK_SIZE=15;
export const ARENA_MAX_WINS=7;
export const ARENA_MAX_LOSSES=3;

export type ArenaPhase='draft'|'gauntlet'|'finished';
export type ArenaTier='novice'|'bronze'|'silver'|'gold'|'crown';

export interface ArenaMatchLog {
  readonly round:number;
  readonly opponentId:string;
  readonly winner:0|1|null;
  readonly scores:readonly [number,number];
}

export interface ArenaRunState {
  readonly id:string;
  readonly seed:number;
  readonly difficulty:BotDifficulty;
  readonly phase:ArenaPhase;
  readonly pickIndex:number;
  readonly deck:readonly number[];
  readonly currentOffer:readonly number[];
  readonly wins:number;
  readonly losses:number;
  readonly maxWins:7;
  readonly maxLosses:3;
  readonly roundAttempt:number;
  readonly currentOpponentId:string|null;
  readonly tier:ArenaTier|null;
  readonly matchHistory:readonly ArenaMatchLog[];
}

export interface ArenaHistoryEntry {
  readonly id:string;
  readonly seed:number;
  readonly difficulty:BotDifficulty;
  readonly wins:number;
  readonly losses:number;
  readonly tier:ArenaTier;
  readonly deck:readonly number[];
  readonly finishedAt:string;
}

export interface ArenaLedger {
  runsCompleted:number;
  totalWins:number;
  bestWins:number;
  sevenWinCrowns:number;
  history:ArenaHistoryEntry[];
}

export interface ArenaStore {
  version:1;
  activeRun:ArenaRunState|null;
  ledger:ArenaLedger;
}

export interface ArenaReadResult {
  data:ArenaStore;
  raw:string|null;
  corrupted:boolean;
  error:string|null;
}

export interface ArenaBattleResolution {
  readonly outcome:'win'|'loss'|'draw';
  readonly finished:boolean;
  readonly tier:ArenaTier|null;
  readonly nextPhase:ArenaPhase;
}

const NUMBERED_CARDS:readonly Card[]=playableCards.filter(c=>c.id>=1&&c.id<=145&&c.rarity!=='token');
const INTERMEDIATE_IDS:readonly string[]=challengers.filter(c=>c.tier==='intermediate').map(c=>c.id);
const ADVANCED_IDS:readonly string[]=challengers.filter(c=>c.tier==='advanced'&&!c.keeper).map(c=>c.id);
const KEEPER_IDS:readonly string[]=challengers.filter(c=>c.keeper).map(c=>c.id);

function mixSeed(base:number,salt:number):number {
  let h=(base^Math.imul(salt,0x9e3779b1))>>>0;
  h=Math.imul(h^(h>>>16),0x85ebca6b)>>>0;
  h=Math.imul(h^(h>>>13),0xc2b2ae35)>>>0;
  return (h^(h>>>16))>>>0;
}

function cardCopyCap(cardId:number):number {
  const card=byId.get(cardId);
  if(!card||card.rarity==='token')return 0;
  return card.rarity==='legendary'?1:2;
}

function isLegalPartialDeck(cards:readonly number[]):boolean {
  if(cards.length>ARENA_DECK_SIZE)return false;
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

function pickDistinctCards(pool:readonly Card[],count:number,rng:()=>number,exclude:Set<number>):Card[] {
  const available=pool.filter(c=>!exclude.has(c.id));
  const out:Card[]=[];
  while(available.length>0&&out.length<count){
    const idx=Math.floor(rng()*available.length)%available.length;
    const picked=available.splice(idx,1)[0];
    exclude.add(picked.id);
    out.push(picked);
  }
  return out;
}

function generateDraftOffer(seed:number,pickIndex:number,currentDeck:readonly number[]):number[] {
  const rng=seededRng(mixSeed(seed,0xA11CE+pickIndex*7919+currentDeck.length*131));
  const counts=new Map<number,number>();
  for(const id of currentDeck){
    counts.set(id,(counts.get(id)??0)+1);
  }
  const eligible=NUMBERED_CARDS.filter(card=>{
    const cap=card.rarity==='legendary'?1:2;
    return (counts.get(card.id)??0)<cap;
  });

  const chosenIds=new Set<number>();
  const picked:Card[]=[];
  const addFrom=(pool:readonly Card[],want:number)=>{
    if(picked.length>=3||want<=0)return;
    const need=Math.min(want,3-picked.length);
    picked.push(...pickDistinctCards(pool,need,rng,chosenIds));
  };

  if(pickIndex<=4){
    // Picks 1–5: Rank-1 / Rank-2 foundation & territory expanders so the deck never bricks.
    const rank1Foundation=eligible.filter(c=>c.rarity==='standard'&&c.placement!=='replace'&&c.cost===1);
    const rank12Foundation=eligible.filter(c=>c.rarity==='standard'&&c.placement!=='replace'&&c.cost<=2);
    if(pickIndex<=2){
      addFrom(rank1Foundation,2);
      addFrom(rank12Foundation,1);
    } else {
      addFrom(rank12Foundation,3);
    }
  } else if(pickIndex<=11){
    // Picks 6–12: synergy, tech, and replacement cards.
    const techPool=eligible.filter(c=>c.rarity==='standard'&&(c.abilities.length>0||c.placement==='replace'));
    const midPool=eligible.filter(c=>c.rarity==='standard'&&c.cost>=2);
    addFrom(techPool,2);
    addFrom(midPool,1);
  } else if(pickIndex<=13){
    // Picks 13–14: high-impact finishers & occasional legendaries.
    const finishers=eligible.filter(c=>c.rarity==='legendary'||c.cost>=2||c.placement==='replace');
    const legends=eligible.filter(c=>c.rarity==='legendary');
    addFrom(legends,1);
    addFrom(finishers,2);
  } else {
    // Pick 15 (final pick): guaranteed Legendary capstone choice!
    const legends=eligible.filter(c=>c.rarity==='legendary');
    addFrom(legends,3);
  }

  // Fallback fill from any eligible numbered card if a bucket is exhausted.
  addFrom(eligible,3-picked.length);
  return picked.map(c=>c.id);
}

function selectGauntletOpponent(seed:number,wins:number,losses:number):string {
  if(wins>=6)return SHADOWBLOOD_QUEEN_ID;
  const rng=seededRng(mixSeed(seed,0xB055+wins*997+losses*251));
  const pool=wins<=1
    ?INTERMEDIATE_IDS
    :wins<=3
      ?ADVANCED_IDS
      :KEEPER_IDS;
  const fallback=pool.length>0?pool:challengers.map(c=>c.id);
  return fallback[Math.floor(rng()*fallback.length)%fallback.length];
}

/** Map Arena Gauntlet win count (0..7) to its final award tier. */
export function arenaTierForWins(wins:number):ArenaTier {
  if(wins>=7)return 'crown';
  if(wins>=6)return 'gold';
  if(wins>=5)return 'silver';
  if(wins>=3)return 'bronze';
  return 'novice';
}

/** Create a deterministic 15-pick 3-choice Arena Draft run. */
export function createArenaRun(seed:number,difficulty:BotDifficulty='normal'):ArenaRunState {
  const safeSeed=Number.isInteger(seed)?(seed>>>0):1;
  const safeDifficulty:BotDifficulty=difficulty==='easy'||difficulty==='hard'?difficulty:'normal';
  const offer=generateDraftOffer(safeSeed,0,[]);

  return {
    id:`arena-${safeSeed.toString(36)}-${safeDifficulty}`,
    seed:safeSeed,
    difficulty:safeDifficulty,
    phase:'draft',
    pickIndex:0,
    deck:[],
    currentOffer:offer,
    wins:0,
    losses:0,
    maxWins:ARENA_MAX_WINS,
    maxLosses:ARENA_MAX_LOSSES,
    roundAttempt:0,
    currentOpponentId:null,
    tier:null,
    matchHistory:[],
  };
}

/** Draft one of the 3 offered cards; transitions from 'draft' -> 'gauntlet' upon picking the 15th card. */
export function pickArenaCard(run:ArenaRunState,cardId:number):ArenaRunState {
  if(run.phase!=='draft')throw new Error(`Cannot draft card in phase "${run.phase}"`);
  if(!run.currentOffer.includes(cardId)){
    throw new Error(`Card #${cardId} is not in the current 3-card Arena offer`);
  }
  const nextDeck=[...run.deck,cardId];
  if(!isLegalPartialDeck(nextDeck)){
    throw new Error(`Drafting card #${cardId} violates Queen's Blood copy limits`);
  }
  const nextPickIndex=run.pickIndex+1;
  if(nextDeck.length>=ARENA_DECK_SIZE){
    return {
      ...run,
      phase:'gauntlet',
      pickIndex:ARENA_DECK_SIZE,
      deck:nextDeck,
      currentOffer:[],
      currentOpponentId:selectGauntletOpponent(run.seed,0,0),
    };
  }
  return {
    ...run,
    pickIndex:nextPickIndex,
    deck:nextDeck,
    currentOffer:generateDraftOffer(run.seed,nextPickIndex,nextDeck),
  };
}

/** Build deterministic MatchSettings for the active Arena Gauntlet round. */
export function buildArenaMatchSettings(run:ArenaRunState):MatchSettings {
  if(run.phase!=='gauntlet')throw new Error(`Cannot build Arena match in phase "${run.phase}"`);
  if(run.deck.length!==ARENA_DECK_SIZE){
    throw new Error(`Arena deck must have ${ARENA_DECK_SIZE} cards before gauntlet play`);
  }
  const opponentId=run.currentOpponentId??selectGauntletOpponent(run.seed,run.wins,run.losses);
  const opponentDeck=opponentId===SHADOWBLOOD_QUEEN_ID
    ?shadowbloodQueen.deck
    :(findChallenger(opponentId)?.deck??deckPresets[0].cards);

  const matchSeed=mixSeed(
    run.seed,
    0xC0DE+run.wins*4099+run.losses*577+run.roundAttempt*97,
  );
  // Escalate default 'normal' gauntlet to 'hard' for Keepers & Round 7 Apex; honor explicit 'easy' / 'hard'.
  const effectiveDifficulty:BotDifficulty=run.difficulty==='normal'&&run.wins>=4
    ?'hard'
    :run.difficulty;

  return {
    deck:[...run.deck],
    seed:matchSeed,
    difficulty:effectiveDifficulty,
    first:'seeded',
    opponent:{npcId:opponentId,deck:[...opponentDeck]},
  };
}

/** Resolve an Arena Gauntlet match outcome (Win -> advance up to 7 Crown; Loss -> up to 3 Finish; Draw -> replay without loss). */
export function resolveArenaBattleResult(
  run:ArenaRunState,
  result:{readonly winner:0|1|null;readonly scores:readonly [number,number]},
):{readonly run:ArenaRunState;readonly summary:ArenaBattleResolution} {
  if(run.phase!=='gauntlet')throw new Error(`Cannot resolve Arena battle in phase "${run.phase}"`);
  const opponentId=run.currentOpponentId??selectGauntletOpponent(run.seed,run.wins,run.losses);
  const scores:[number,number]=[
    Math.max(0,Math.trunc(result.scores[0])),
    Math.max(0,Math.trunc(result.scores[1])),
  ];
  const logEntry:ArenaMatchLog={
    round:run.wins+run.losses+1,
    opponentId,
    winner:result.winner,
    scores,
  };

  // Draw: replay the same round with incremented attempt seed without costing a loss!
  if(result.winner===null){
    const nextRun:ArenaRunState={
      ...run,
      roundAttempt:run.roundAttempt+1,
      matchHistory:[...run.matchHistory,logEntry],
    };
    return {
      run:nextRun,
      summary:{
        outcome:'draw',
        finished:false,
        tier:null,
        nextPhase:'gauntlet',
      },
    };
  }

  if(result.winner===0){
    const nextWins=run.wins+1;
    if(nextWins>=run.maxWins){
      const tier=arenaTierForWins(nextWins);
      const nextRun:ArenaRunState={
        ...run,
        wins:nextWins,
        roundAttempt:0,
        phase:'finished',
        currentOpponentId:null,
        tier,
        matchHistory:[...run.matchHistory,logEntry],
      };
      return {
        run:nextRun,
        summary:{outcome:'win',finished:true,tier,nextPhase:'finished'},
      };
    }
    const nextRun:ArenaRunState={
      ...run,
      wins:nextWins,
      roundAttempt:0,
      currentOpponentId:selectGauntletOpponent(run.seed,nextWins,run.losses),
      matchHistory:[...run.matchHistory,logEntry],
    };
    return {
      run:nextRun,
      summary:{outcome:'win',finished:false,tier:null,nextPhase:'gauntlet'},
    };
  }

  // Loss
  const nextLosses=run.losses+1;
  if(nextLosses>=run.maxLosses){
    const tier=arenaTierForWins(run.wins);
    const nextRun:ArenaRunState={
      ...run,
      losses:nextLosses,
      roundAttempt:0,
      phase:'finished',
      currentOpponentId:null,
      tier,
      matchHistory:[...run.matchHistory,logEntry],
    };
    return {
      run:nextRun,
      summary:{outcome:'loss',finished:true,tier,nextPhase:'finished'},
    };
  }
  const nextRun:ArenaRunState={
    ...run,
    losses:nextLosses,
    roundAttempt:0,
    currentOpponentId:selectGauntletOpponent(run.seed,run.wins,nextLosses),
    matchHistory:[...run.matchHistory,logEntry],
  };
  return {
    run:nextRun,
    summary:{outcome:'loss',finished:false,tier:null,nextPhase:'gauntlet'},
  };
}

export function emptyArenaLedger():ArenaLedger {
  return {
    runsCompleted:0,
    totalWins:0,
    bestWins:0,
    sevenWinCrowns:0,
    history:[],
  };
}

export function emptyArenaStore():ArenaStore {
  return {
    version:1,
    activeRun:null,
    ledger:emptyArenaLedger(),
  };
}

/** Record a completed Arena Gauntlet run into the persistent ArenaLedger (history capped at 20). */
export function finalizeArenaRun(
  ledger:ArenaLedger,
  run:ArenaRunState,
  finishedAt=new Date().toISOString(),
):ArenaLedger {
  if(run.phase!=='finished'){
    throw new Error(`Cannot finalize Arena run in phase "${run.phase}"`);
  }
  const tier=run.tier??arenaTierForWins(run.wins);
  const entry:ArenaHistoryEntry={
    id:run.id,
    seed:run.seed,
    difficulty:run.difficulty,
    wins:run.wins,
    losses:run.losses,
    tier,
    deck:[...run.deck],
    finishedAt,
  };
  return {
    runsCompleted:ledger.runsCompleted+1,
    totalWins:ledger.totalWins+run.wins,
    bestWins:Math.max(ledger.bestWins,run.wins),
    sevenWinCrowns:ledger.sevenWinCrowns+(run.wins>=ARENA_MAX_WINS?1:0),
    history:[entry,...ledger.history].slice(0,MAX_HISTORY_ENTRIES),
  };
}

// --- Safe Local Storage Persistence ---

const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isDifficulty=(v:unknown):v is BotDifficulty=>v==='easy'||v==='normal'||v==='hard';
const isPhase=(v:unknown):v is ArenaPhase=>v==='draft'||v==='gauntlet'||v==='finished';
const isTier=(v:unknown):v is ArenaTier=>
  v==='novice'||v==='bronze'||v==='silver'||v==='gold'||v==='crown';
const parseIntRange=(v:unknown,min:number,max:number):number|null=>
  typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;

function sanitizeArenaRun(raw:unknown):ArenaRunState|null {
  if(!isObject(raw))return null;
  if(typeof raw.id!=='string'||raw.id.length===0||raw.id.length>64)return null;
  const seed=parseIntRange(raw.seed,0,0xffffffff);
  const pickIndex=parseIntRange(raw.pickIndex,0,ARENA_DECK_SIZE);
  const wins=parseIntRange(raw.wins,0,ARENA_MAX_WINS);
  const losses=parseIntRange(raw.losses,0,ARENA_MAX_LOSSES);
  const roundAttempt=parseIntRange(raw.roundAttempt,0,999);
  if(
    seed===null||!isDifficulty(raw.difficulty)||!isPhase(raw.phase)
    ||pickIndex===null||wins===null||losses===null||roundAttempt===null
  )return null;

  if(!Array.isArray(raw.deck)||!raw.deck.every(n=>typeof n==='number'&&Number.isInteger(n)))return null;
  const deck=raw.deck as number[];
  if(!isLegalPartialDeck(deck)||deck.length!==pickIndex)return null;
  if(raw.phase!=='draft'&&deck.length!==ARENA_DECK_SIZE)return null;

  const currentOffer=raw.phase==='draft'
    ?(Array.isArray(raw.currentOffer)&&raw.currentOffer.length===3
      &&raw.currentOffer.every(n=>typeof n==='number'&&Number.isInteger(n)&&cardCopyCap(n)>0)
      ?(raw.currentOffer as number[])
      :generateDraftOffer(seed,pickIndex,deck))
    :[];

  const currentOpponentId=raw.phase==='gauntlet'
    ?(typeof raw.currentOpponentId==='string'&&raw.currentOpponentId.length>0
      ?raw.currentOpponentId
      :selectGauntletOpponent(seed,wins,losses))
    :null;

  const tier=raw.phase==='finished'
    ?(isTier(raw.tier)?raw.tier:arenaTierForWins(wins))
    :null;

  const matchHistory:ArenaMatchLog[]=[];
  if(Array.isArray(raw.matchHistory)){
    for(const item of raw.matchHistory){
      if(!isObject(item))continue;
      const round=parseIntRange(item.round,1,99);
      const winner=item.winner===0||item.winner===1||item.winner===null?item.winner:undefined;
      if(
        round===null||typeof item.opponentId!=='string'||winner===undefined
        ||!Array.isArray(item.scores)||item.scores.length!==2
      )continue;
      const s0=parseIntRange(item.scores[0],0,9999);
      const s1=parseIntRange(item.scores[1],0,9999);
      if(s0===null||s1===null)continue;
      matchHistory.push({round,opponentId:item.opponentId,winner,scores:[s0,s1]});
    }
  }

  return {
    id:raw.id,
    seed,
    difficulty:raw.difficulty,
    phase:raw.phase,
    pickIndex,
    deck:[...deck],
    currentOffer:[...currentOffer],
    wins,
    losses,
    maxWins:ARENA_MAX_WINS,
    maxLosses:ARENA_MAX_LOSSES,
    roundAttempt,
    currentOpponentId,
    tier,
    matchHistory,
  };
}

function sanitizeArenaLedger(raw:unknown):ArenaLedger {
  const base=emptyArenaLedger();
  if(!isObject(raw))return base;
  const runsCompleted=parseIntRange(raw.runsCompleted,0,999_999)??0;
  const totalWins=parseIntRange(raw.totalWins,0,999_999)??0;
  const bestWins=parseIntRange(raw.bestWins,0,ARENA_MAX_WINS)??0;
  const sevenWinCrowns=parseIntRange(raw.sevenWinCrowns,0,999_999)??0;
  const history:ArenaHistoryEntry[]=[];
  if(Array.isArray(raw.history)){
    for(const item of raw.history.slice(0,MAX_HISTORY_ENTRIES)){
      if(!isObject(item))continue;
      const seed=parseIntRange(item.seed,0,0xffffffff);
      const wins=parseIntRange(item.wins,0,ARENA_MAX_WINS);
      const losses=parseIntRange(item.losses,0,ARENA_MAX_LOSSES);
      if(
        typeof item.id!=='string'||seed===null||!isDifficulty(item.difficulty)
        ||wins===null||losses===null||!isTier(item.tier)
        ||!Array.isArray(item.deck)||!item.deck.every(n=>typeof n==='number'&&Number.isInteger(n))
        ||!isLegalPartialDeck(item.deck as number[])||(item.deck as number[]).length!==ARENA_DECK_SIZE
        ||typeof item.finishedAt!=='string'
      )continue;
      history.push({
        id:item.id,
        seed,
        difficulty:item.difficulty,
        wins,
        losses,
        tier:item.tier,
        deck:[...(item.deck as number[])],
        finishedAt:item.finishedAt,
      });
    }
  }
  return {runsCompleted,totalWins,bestWins,sevenWinCrowns,history};
}

function sanitizeArenaStore(parsed:unknown):ArenaStore|null {
  if(!isObject(parsed)||parsed.version!==1)return null;
  const activeRun=parsed.activeRun===null||parsed.activeRun===undefined
    ?null
    :sanitizeArenaRun(parsed.activeRun);
  if(parsed.activeRun!==null&&parsed.activeRun!==undefined&&activeRun===null)return null;
  return {
    version:1,
    activeRun,
    ledger:sanitizeArenaLedger(parsed.ledger),
  };
}

function tryBackupCorrupted(storage:StoragePort,raw:string):void {
  try{storage.setItem(ARENA_RECOVERY_KEY,raw);}catch{/* Never throw during recovery backup. */}
}

/** Read Arena Draft state safely with `.recovery` backup on corrupted or unknown-version payloads. */
export function readArenaStore(storage:StoragePort|null):ArenaReadResult {
  if(!storage)return {data:emptyArenaStore(),raw:null,corrupted:false,error:'Arena storage unavailable'};
  let raw:string|null=null;
  try{
    raw=storage.getItem(ARENA_STORAGE_KEY);
  }catch{
    return {data:emptyArenaStore(),raw:null,corrupted:false,error:'Arena storage read failed'};
  }
  if(raw===null||raw==='')return {data:emptyArenaStore(),raw:null,corrupted:false,error:null};
  if(raw.length>MAX_ARENA_BYTES){
    tryBackupCorrupted(storage,raw);
    return {data:emptyArenaStore(),raw,corrupted:true,error:'Arena payload exceeds size limit'};
  }
  try{
    const parsed:unknown=JSON.parse(raw);
    const sanitized=sanitizeArenaStore(parsed);
    if(!sanitized){
      tryBackupCorrupted(storage,raw);
      return {data:emptyArenaStore(),raw,corrupted:true,error:'Invalid arena storage version or format'};
    }
    return {data:sanitized,raw,corrupted:false,error:null};
  }catch{
    tryBackupCorrupted(storage,raw);
    return {data:emptyArenaStore(),raw,corrupted:true,error:'Corrupted arena JSON'};
  }
}

/** Persist Arena Draft store safely without throwing. */
export function writeArenaStore(
  storage:StoragePort|null,
  next:ArenaStore,
  backupRaw?:string|null,
):string|null {
  if(!storage)return 'Arena storage unavailable';
  try{
    const sanitized=sanitizeArenaStore(next);
    if(!sanitized)return 'Invalid arena payload';
    const serialized=JSON.stringify(sanitized);
    if(serialized.length>MAX_ARENA_BYTES)return 'Arena payload exceeds size limit';
    if(backupRaw)storage.setItem(ARENA_RECOVERY_KEY,backupRaw);
    storage.setItem(ARENA_STORAGE_KEY,serialized);
    return null;
  }catch{
    return 'Arena storage write failed';
  }
}
