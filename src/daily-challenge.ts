import {SHADOWBLOOD_QUEEN_ID,shadowbloodQueen} from './boss-challengers.js';
import type {BotDifficulty} from './bot.js';
import {deckPresets} from './cards.js';
import {challengers,findChallenger} from './challengers.js';
import {COLS,ROWS,seededRng,type Game} from './engine.js';
import type {MatchSettings} from './match-flow.js';
import type {StoragePort} from './ui-data.js';

export const DAILY_STORAGE_KEY='qbclassic.daily.v1';
export const DAILY_RECOVERY_KEY=`${DAILY_STORAGE_KEY}.recovery`;
const MAX_DAILY_BYTES=128_000;
const DAILY_DATE_PATTERN=/^\d{4}-\d{2}-\d{2}$/;

export type DailyMedal='bronze'|'silver'|'gold';
export type DailyDeckMode='loaner'|'custom';

export type DailyMutatorId=
  | 'center-shrine'
  | 'flank-surge'
  | 'vanguard-rank2'
  | 'mako-storm'
  | 'cursed-front'
  | 'high-stakes'
  | 'twin-vanguard'
  | 'opening-surge';

export const DAILY_MUTATOR_IDS:readonly DailyMutatorId[]=[
  'center-shrine',
  'flank-surge',
  'vanguard-rank2',
  'mako-storm',
  'cursed-front',
  'high-stakes',
  'twin-vanguard',
  'opening-surge',
];

export interface DailyTileBonus {
  readonly row:number;
  readonly col:number;
  readonly amount:number;
}

export interface DailyMedalTargets {
  readonly silverMargin:number;
  readonly silverScore:number;
  readonly goldMargin:number;
  readonly goldScore:number;
}

export interface DailyChallengeSpec {
  readonly dateKey:string;
  readonly seed:number;
  readonly opponentId:string;
  readonly opponentDeck:readonly number[];
  readonly difficulty:BotDifficulty;
  readonly first:'player'|'computer';
  readonly loanerPresetIndex:number;
  readonly loanerDeck:readonly number[];
  readonly mutators:readonly [DailyMutatorId,DailyMutatorId];
  readonly tileBonuses:readonly DailyTileBonus[];
  readonly targets:DailyMedalTargets;
}

export interface DailyMatchSettings extends MatchSettings {
  readonly dateKey:string;
  readonly mode:DailyDeckMode;
  readonly mutators:readonly [DailyMutatorId,DailyMutatorId];
  readonly tileBonuses:readonly DailyTileBonus[];
}

export interface DailyHistoryEntry {
  bestScore:number;
  opponentScore:number;
  bestMargin:number;
  medal:DailyMedal;
  attempts:number;
  usedLoaner:boolean;
}

export interface DailyStore {
  version:1;
  currentStreak:number;
  bestStreak:number;
  lastClearedDate:string|null;
  totalCleared:number;
  goldCount:number;
  history:Record<string,DailyHistoryEntry>;
}

export interface DailySummary {
  readonly currentStreak:number;
  readonly bestStreak:number;
  readonly totalCleared:number;
  readonly goldCount:number;
}

export interface DailyReadResult {
  data:DailyStore;
  raw:string|null;
  corrupted:boolean;
  error:string|null;
}

const MEDAL_ORDER:readonly DailyMedal[]=['bronze','silver','gold'];
const MEDAL_EMOJI:Record<DailyMedal,string>={
  bronze:'🥉',
  silver:'🥈',
  gold:'🥇',
};

const OPPONENT_POOL:readonly string[]=[
  ...challengers.map(c=>c.id),
  SHADOWBLOOD_QUEEN_ID,
];

function fnv1a32(input:string):number {
  let hash=2166136261;
  for(let i=0;i<input.length;i++){
    hash^=input.charCodeAt(i);
    hash=Math.imul(hash,16777619);
  }
  return (hash>>>0)||1;
}

/** Format a local Date object into YYYY-MM-DD. */
export function toLocalDateKey(date:Date=new Date()):string {
  const year=String(date.getFullYear()).padStart(4,'0');
  const month=String(date.getMonth()+1).padStart(2,'0');
  const day=String(date.getDate()).padStart(2,'0');
  return `${year}-${month}-${day}`;
}

/** Validate a strict calendar YYYY-MM-DD date key (rejects e.g. 2026-02-30). */
export function isValidDateKey(dateKey:unknown):dateKey is string {
  if(typeof dateKey!=='string'||!DAILY_DATE_PATTERN.test(dateKey))return false;
  const [y,m,d]=dateKey.split('-').map(Number);
  if(m<1||m>12||d<1||d>31)return false;
  const dt=new Date(Date.UTC(y,m-1,d));
  return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}

/** Return the exact previous calendar day in YYYY-MM-DD format (DST-safe). */
export function prevDateKey(dateKey:string):string {
  if(!isValidDateKey(dateKey))throw new Error(`Invalid daily dateKey: ${dateKey}`);
  const [y,m,d]=dateKey.split('-').map(Number);
  const dt=new Date(Date.UTC(y,m-1,d-1));
  return `${String(dt.getUTCFullYear()).padStart(4,'0')}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`;
}

function computeMutatorTileBonuses(mutators:readonly DailyMutatorId[]):DailyTileBonus[] {
  const map=new Map<string,{row:number;col:number;amount:number}>();
  const add=(row:number,col:number,amount:number)=>{
    const key=`${row},${col}`;
    const prev=map.get(key);
    map.set(key,{row,col,amount:(prev?.amount??0)+amount});
  };

  for(const m of mutators){
    if(m==='center-shrine'){
      add(1,2,4);
    } else if(m==='flank-surge'){
      add(0,2,2);
      add(2,2,2);
    } else if(m==='mako-storm'){
      add(0,2,2);
      add(1,1,2);
      add(1,2,2);
      add(1,3,2);
      add(2,2,2);
    } else if(m==='cursed-front'){
      add(0,2,-1);
      add(1,2,-1);
      add(2,2,-1);
    } else if(m==='high-stakes'){
      for(let r=0;r<ROWS;r++){
        add(r,0,1);
        add(r,COLS-1,1);
      }
    }
  }

  return [...map.values()]
    .filter(t=>t.amount!==0)
    .sort((a,b)=>(a.row*COLS+a.col)-(b.row*COLS+b.col));
}

/** Deterministically generate the Daily Challenge specification for any YYYY-MM-DD dateKey. */
export function generateDailyChallenge(dateKey:string):DailyChallengeSpec {
  if(!isValidDateKey(dateKey))throw new Error(`Invalid daily dateKey: ${dateKey}`);
  const seed=fnv1a32(`qbclassic:daily:v1:${dateKey}`)&0x7fffffff;
  const rng=seededRng(seed||1);

  const opponentId=OPPONENT_POOL[Math.floor(rng()*OPPONENT_POOL.length)%OPPONENT_POOL.length];
  const challenger=findChallenger(opponentId);
  const opponentDeck=opponentId===SHADOWBLOOD_QUEEN_ID
    ?shadowbloodQueen.deck
    :(challenger?.deck??deckPresets[0].cards);

  const difficulty:BotDifficulty=opponentId===SHADOWBLOOD_QUEEN_ID||challenger?.tier==='advanced'
    ?'hard'
    :'normal';
  const first:'player'|'computer'=rng()<0.6?'player':'computer';
  const loanerPresetIndex=Math.floor(rng()*deckPresets.length)%deckPresets.length;
  const loanerDeck=deckPresets[loanerPresetIndex].cards;

  const pool=[...DAILY_MUTATOR_IDS];
  const idxA=Math.floor(rng()*pool.length)%pool.length;
  const firstMutator=pool.splice(idxA,1)[0];
  const idxB=Math.floor(rng()*pool.length)%pool.length;
  const secondMutator=pool.splice(idxB,1)[0];
  const mutators:readonly [DailyMutatorId,DailyMutatorId]=[firstMutator,secondMutator];

  const tileBonuses=computeMutatorTileBonuses(mutators);
  const highStakes=mutators.includes('high-stakes');
  const targets:DailyMedalTargets={
    silverMargin:10,
    silverScore:highStakes?26:22,
    goldMargin:18,
    goldScore:highStakes?34:30,
  };

  return {
    dateKey,
    seed:seed||1,
    opponentId,
    opponentDeck:[...opponentDeck],
    difficulty,
    first,
    loanerPresetIndex,
    loanerDeck:[...loanerDeck],
    mutators,
    tileBonuses,
    targets,
  };
}

/** Build MatchSettings for a Daily Challenge in either official 'loaner' mode or 'custom' deck mode. */
export function buildDailyMatchSettings(
  spec:DailyChallengeSpec,
  mode:DailyDeckMode='loaner',
  customDeck?:readonly number[],
):DailyMatchSettings {
  const deck=mode==='custom'&&customDeck&&customDeck.length>0?customDeck:spec.loanerDeck;
  return {
    deck:[...deck],
    seed:spec.seed,
    difficulty:spec.difficulty,
    first:spec.first,
    opponent:{npcId:spec.opponentId,deck:[...spec.opponentDeck]},
    dateKey:spec.dateKey,
    mode,
    mutators:spec.mutators,
    tileBonuses:spec.tileBonuses,
  };
}

/** Apply Daily Challenge mutators immediately after mulligan (game.phase === 'playing') without mutating engine rules. */
export function applyDailyPostMulligan(game:Game,spec:DailyChallengeSpec):void {
  if(game.phase!=='playing')return;

  for(const bonus of spec.tileBonuses){
    if(bonus.row<0||bonus.row>=ROWS||bonus.col<0||bonus.col>=COLS)continue;
    const tile=game.board[bonus.row][bonus.col];
    if(tile.card)continue;
    const next=(tile.tileBonus??0)+bonus.amount;
    if(next===0)delete tile.tileBonus;
    else tile.tileBonus=next;
  }

  for(const mutator of spec.mutators){
    if(mutator==='vanguard-rank2'){
      const p0=game.board[1][0];
      if(!p0.card&&p0.owner===0)p0.pawns=Math.max(p0.pawns,2);
      const p1=game.board[1][COLS-1];
      if(!p1.card&&p1.owner===1)p1.pawns=Math.max(p1.pawns,2);
    } else if(mutator==='twin-vanguard'){
      for(const r of [0,2]){
        const left=game.board[r][1];
        if(!left.card&&left.owner===null){left.owner=0;left.pawns=1;}
        const right=game.board[r][COLS-2];
        if(!right.card&&right.owner===null){right.owner=1;right.pawns=1;}
      }
    } else if(mutator==='opening-surge'){
      if(game.decks[0].length>0)game.hands[0].push(game.decks[0].shift()!);
      if(game.decks[1].length>0)game.hands[1].push(game.decks[1].shift()!);
    }
  }
}

/** Evaluate Bronze / Silver / Gold medal earned on a finished Daily Challenge match. Returns null on loss/draw. */
export function evaluateDailyMedal(
  spec:DailyChallengeSpec,
  playerScore:number,
  opponentScore:number,
  winner:0|1|null,
):DailyMedal|null {
  if(winner!==0)return null;
  const p0=Math.max(0,Math.trunc(playerScore));
  const p1=Math.max(0,Math.trunc(opponentScore));
  const margin=p0-p1;
  if(margin>=spec.targets.goldMargin||p0>=spec.targets.goldScore)return 'gold';
  if(margin>=spec.targets.silverMargin||p0>=spec.targets.silverScore)return 'silver';
  return 'bronze';
}

function higherMedal(a:DailyMedal,b:DailyMedal):DailyMedal {
  return MEDAL_ORDER.indexOf(a)>=MEDAL_ORDER.indexOf(b)?a:b;
}

export function emptyDailyStore():DailyStore {
  return {
    version:1,
    currentStreak:0,
    bestStreak:0,
    lastClearedDate:null,
    totalCleared:0,
    goldCount:0,
    history:{},
  };
}

/** Record a Daily Challenge attempt. Consecutive YYYY-MM-DD clears increment streak; same-day replays improve bests without double-counting streak. */
export function recordDailyAttempt(
  store:DailyStore,
  spec:DailyChallengeSpec,
  result:{readonly winner:0|1|null;readonly scores:readonly [number,number];readonly usedLoaner:boolean},
):{readonly store:DailyStore;readonly medal:DailyMedal|null;readonly newlyCleared:boolean} {
  const next:DailyStore=structuredClone(store);
  const p0=Math.max(0,Math.trunc(result.scores[0]));
  const p1=Math.max(0,Math.trunc(result.scores[1]));
  const margin=Math.max(0,p0-p1);
  const medal=evaluateDailyMedal(spec,p0,p1,result.winner);
  const prev=next.history[spec.dateKey];

  if(!medal){
    if(prev){
      prev.attempts+=1;
    }
    return {store:next,medal:null,newlyCleared:false};
  }

  if(prev){
    const prevMedal=prev.medal;
    const upgradedMedal=higherMedal(prevMedal,medal);
    const betterScore=p0>prev.bestScore||(p0===prev.bestScore&&margin>prev.bestMargin);
    next.history[spec.dateKey]={
      bestScore:betterScore?p0:prev.bestScore,
      opponentScore:betterScore?p1:prev.opponentScore,
      bestMargin:Math.max(prev.bestMargin,margin),
      medal:upgradedMedal,
      attempts:prev.attempts+1,
      usedLoaner:prev.usedLoaner||result.usedLoaner,
    };
    if(prevMedal!=='gold'&&upgradedMedal==='gold'){
      next.goldCount+=1;
    }
    return {store:next,medal,newlyCleared:false};
  }

  next.history[spec.dateKey]={
    bestScore:p0,
    opponentScore:p1,
    bestMargin:margin,
    medal,
    attempts:1,
    usedLoaner:result.usedLoaner,
  };
  next.totalCleared+=1;
  if(medal==='gold')next.goldCount+=1;

  const expectedPrev=prevDateKey(spec.dateKey);
  if(next.lastClearedDate===expectedPrev){
    next.currentStreak+=1;
  } else if(next.lastClearedDate===null||spec.dateKey>next.lastClearedDate){
    next.currentStreak=1;
  }
  next.bestStreak=Math.max(next.bestStreak,next.currentStreak);
  if(next.lastClearedDate===null||spec.dateKey>next.lastClearedDate){
    next.lastClearedDate=spec.dateKey;
  }

  return {store:next,medal,newlyCleared:true};
}

export function dailySummary(store:DailyStore):DailySummary {
  return {
    currentStreak:store.currentStreak,
    bestStreak:store.bestStreak,
    totalCleared:store.totalCleared,
    goldCount:store.goldCount,
  };
}

/** Format a compact copyable Daily Challenge share card string. */
export function formatDailyShareCard(
  dateKey:string,
  entry:Pick<DailyHistoryEntry,'bestScore'|'opponentScore'|'bestMargin'|'medal'>,
  streak:number,
):string {
  const icon=MEDAL_EMOJI[entry.medal];
  const marginText=`+${Math.max(0,entry.bestMargin)}`;
  return `Queen's Blood Classic · Daily ${dateKey} ${icon} ${entry.bestScore}:${entry.opponentScore} (${marginText}) · 🔥 Streak ${Math.max(0,streak)}`;
}

// --- Safe Local Storage Persistence ---

const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isMedal=(v:unknown):v is DailyMedal=>v==='bronze'||v==='silver'||v==='gold';
const parseNonNeg=(v:unknown):number|null=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;

function sanitizeDailyStore(parsed:unknown):DailyStore|null {
  if(!isObject(parsed)||parsed.version!==1||!isObject(parsed.history))return null;
  const currentStreak=parseNonNeg(parsed.currentStreak);
  const bestStreak=parseNonNeg(parsed.bestStreak);
  const lastClearedDate=parsed.lastClearedDate===null?null
    :isValidDateKey(parsed.lastClearedDate)?parsed.lastClearedDate:undefined;
  if(currentStreak===null||bestStreak===null||lastClearedDate===undefined)return null;

  const history:Record<string,DailyHistoryEntry>={};
  let totalCleared=0;
  let goldCount=0;
  for(const [dateKey,row] of Object.entries(parsed.history)){
    if(!isValidDateKey(dateKey)||!isObject(row))continue;
    const bestScore=parseNonNeg(row.bestScore);
    const opponentScore=parseNonNeg(row.opponentScore);
    const bestMargin=parseNonNeg(row.bestMargin);
    const attempts=parseNonNeg(row.attempts);
    if(
      bestScore===null||opponentScore===null||bestMargin===null
      ||attempts===null||attempts<1||!isMedal(row.medal)||typeof row.usedLoaner!=='boolean'
    )continue;
    history[dateKey]={
      bestScore,
      opponentScore,
      bestMargin,
      medal:row.medal,
      attempts,
      usedLoaner:row.usedLoaner,
    };
    totalCleared++;
    if(row.medal==='gold')goldCount++;
  }

  return {
    version:1,
    currentStreak,
    bestStreak:Math.max(bestStreak,currentStreak),
    lastClearedDate,
    totalCleared,
    goldCount,
    history,
  };
}

function tryBackupCorrupted(storage:StoragePort,raw:string):void {
  try{storage.setItem(DAILY_RECOVERY_KEY,raw);}catch{/* Never throw during recovery backup. */}
}

/** Read Daily Challenge progress safely with `.recovery` backup on corruption. */
export function readDailyStore(storage:StoragePort|null):DailyReadResult {
  if(!storage)return {data:emptyDailyStore(),raw:null,corrupted:false,error:'Daily storage unavailable'};
  let raw:string|null=null;
  try{
    raw=storage.getItem(DAILY_STORAGE_KEY);
  }catch{
    return {data:emptyDailyStore(),raw:null,corrupted:false,error:'Daily storage read failed'};
  }
  if(raw===null||raw==='')return {data:emptyDailyStore(),raw:null,corrupted:false,error:null};
  if(raw.length>MAX_DAILY_BYTES){
    tryBackupCorrupted(storage,raw);
    return {data:emptyDailyStore(),raw,corrupted:true,error:'Daily payload exceeds size limit'};
  }
  try{
    const parsed:unknown=JSON.parse(raw);
    const sanitized=sanitizeDailyStore(parsed);
    if(!sanitized){
      tryBackupCorrupted(storage,raw);
      return {data:emptyDailyStore(),raw,corrupted:true,error:'Invalid daily storage version or format'};
    }
    return {data:sanitized,raw,corrupted:false,error:null};
  }catch{
    tryBackupCorrupted(storage,raw);
    return {data:emptyDailyStore(),raw,corrupted:true,error:'Corrupted daily JSON'};
  }
}

/** Persist Daily Challenge store safely without throwing. */
export function writeDailyStore(
  storage:StoragePort|null,
  next:DailyStore,
  backupRaw?:string|null,
):string|null {
  if(!storage)return 'Daily storage unavailable';
  try{
    const sanitized=sanitizeDailyStore(next);
    if(!sanitized)return 'Invalid daily payload';
    const serialized=JSON.stringify(sanitized);
    if(serialized.length>MAX_DAILY_BYTES)return 'Daily payload exceeds size limit';
    if(backupRaw)storage.setItem(DAILY_RECOVERY_KEY,backupRaw);
    storage.setItem(DAILY_STORAGE_KEY,serialized);
    return null;
  }catch{
    return 'Daily storage write failed';
  }
}
