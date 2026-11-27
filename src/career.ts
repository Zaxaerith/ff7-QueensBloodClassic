import {SHADOWBLOOD_QUEEN_ID} from './boss-challengers.js';
import {byId,deckPresets,playableCards} from './cards.js';
import {challengers} from './challengers.js';
import {goldSaucerChallenges,type GoldSaucerChallengeId} from './gold-saucer-catalog.js';
import type {PlayerProgress} from './progress.js';
import {puzzleCatalog,type CarnivalPuzzleId} from './puzzle-catalog.js';

export interface CareerCollection {
  readonly ownedCopies:ReadonlyMap<number,number>;
  readonly unlockedUnique:number;
  readonly totalUnique:145;
  readonly unlockedCopies:number;
  readonly totalCopies:number;
}

export type CareerUnlockSourceKind='starter'|'challenger'|'boss'|'tournament'|'carnival'|'gold-saucer';

export interface CareerUnlockSource {
  readonly kind:CareerUnlockSourceKind;
  readonly targetId?:string;
}

export interface CareerLockedCard {
  readonly cardId:number;
  readonly needed:number;
  readonly owned:number;
}

export type CareerDeckValidation=
  | {readonly ok:true}
  | {readonly ok:false;readonly lockedCards:readonly CareerLockedCard[]};

const TOTAL_NUMBERED_CARDS=145 as const;

/** Six basic Rank-1/Rank-2 cards (#001..#015 subset) granted at 2 copies from Match 1 for deck tinkering. */
export const CAREER_STARTER_SIDEBOARD:readonly number[]=[2,3,5,6,10,15];

/** Curated 2-3 card Regional Booster Packs granted alongside each World Challenger's rewardCardId. */
const CHALLENGER_BOOSTER_PACKS:Readonly<Record<string,readonly number[]>>={
  // Kalm (Ch.2)
  nene:[4,9,16],
  ned:[14,18,19],
  zahira:[20,22,111],
  // Under Junon (Ch.4)
  zogan:[25,26,28],
  'devin-moore':[23,29,33],
  'darren-moore':[34,37,38],
  isabelle:[98,112,116],
  // Crow's Nest (Ch.4)
  michaela:[39,42,44],
  neil:[48,49,107],
  cameron:[97,128,129],
  // Shinra-8 (Ch.5)
  felix:[32,46,52],
  regina:[54,55,108],
  // Costa del Sol (Ch.6)
  maurya:[35,57,59],
  riana:[60,78,81],
  dokaccha:[62,65,79],
  maahir:[64,99,103],
  // Corel (Ch.7-8)
  rolf:[67,71,72],
  biff:[69,70,74],
  mary:[75,77,80],
  pietro:[82,83,84],
  dax:[85,119,125],
  navalan:[101,115],
  'wize-3':[100,124],
  lidrehl:[102,131],
  // Gongaga (Ch.9)
  zhijun:[126,127],
  oscar:[104,132],
  'regina-rematch':[105,133],
  // Cosmo Canyon (Ch.10)
  robin:[106,134],
  kadina:[109,110],
  bernard:[114,144],
  // Nibel (Ch.11)
  turner:[135,136],
  dale:[137,138],
  'vincent-gatekeeper':[139,143],
};

/** Endgame legendaries unlocked alongside #145 Shadowblood Queen upon defeating the Ch.12 Boss. */
const BOSS_REWARD_CARDS:readonly number[]=[145,144,143,105,106];

/** Shinra-8 Cruise Tournament championship rewards. */
export const TOURNAMENT_CHAMPIONSHIP_ID='shinra-8-championship' as const;
const TOURNAMENT_REWARD_CARDS:readonly number[]=[107,108,115,132,133,134];

/** Extra Gold Saucer attraction & showpiece cards paired with each Gold Saucer challenge's rewardCardId. */
const GOLD_SAUCER_BONUS_CARDS:Readonly<Record<GoldSaucerChallengeId,readonly number[]>>={
  'gs-high-ground':[135],
  'gs-outflanked':[136],
  'gs-mais-here':[137,138],
  'gs-luxury-real-estate':[139,140],
  'gs-behind-enemy-lines':[141],
  'gs-chadley-callous':[142],
};

/** Thematic cards granted for clearing Card Carnival skill-drill puzzles that have null originalRewardCardId. */
const CARNIVAL_DRILL_CARDS:Partial<Readonly<Record<CarnivalPuzzleId,readonly number[]>>>={
  'cc-power-down-practice':[20],
  'cc-chain-reactions':[48,50],
  'cc-major-power-outage':[61,62],
  'cc-back-to-replace-ics':[52,54],
  'cc-replacement-test':[59],
};

function maxCopiesForCard(cardId:number):number {
  const card=byId.get(cardId);
  if(!card||card.rarity==='token')return 0;
  return card.rarity==='legendary'?1:2;
}

const NUMBERED_CARD_IDS:readonly number[]=playableCards
  .filter(c=>c.id>=1&&c.id<=TOTAL_NUMBERED_CARDS)
  .map(c=>c.id)
  .sort((a,b)=>a-b);

const TOTAL_MAX_COPIES:number=NUMBERED_CARD_IDS.reduce((sum,id)=>sum+maxCopiesForCard(id),0);

function buildStarterCounts():ReadonlyMap<number,number> {
  const map=new Map<number,number>();
  for(const id of deckPresets[0].cards){
    const cap=maxCopiesForCard(id);
    if(cap<=0)continue;
    map.set(id,Math.min(cap,(map.get(id)??0)+1));
  }
  for(const id of CAREER_STARTER_SIDEBOARD){
    const cap=maxCopiesForCard(id);
    if(cap>0)map.set(id,cap);
  }
  return map;
}

const STARTER_COUNTS=buildStarterCounts();

interface UnlockGrant {
  readonly source:CareerUnlockSource;
  readonly cards:readonly number[];
  readonly isUnlocked:(progress:PlayerProgress)=>boolean;
}

function uniqueCardIds(ids:readonly number[]):number[] {
  const out:number[]=[];
  const seen=new Set<number>();
  for(const id of ids){
    if(id<1||id>TOTAL_NUMBERED_CARDS||seen.has(id)||maxCopiesForCard(id)===0)continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function buildUnlockGrants():readonly UnlockGrant[] {
  const grants:UnlockGrant[]=[];

  for(const npc of challengers){
    const booster=CHALLENGER_BOOSTER_PACKS[npc.id]??[];
    grants.push({
      source:{kind:'challenger',targetId:npc.id},
      cards:uniqueCardIds([npc.rewardCardId,...booster]),
      isUnlocked:progress=>(progress.challengers[npc.id]?.wins??0)>0,
    });
  }

  grants.push({
    source:{kind:'boss',targetId:SHADOWBLOOD_QUEEN_ID},
    cards:uniqueCardIds(BOSS_REWARD_CARDS),
    isUnlocked:progress=>(progress.challengers[SHADOWBLOOD_QUEEN_ID]?.wins??0)>0,
  });

  grants.push({
    source:{kind:'tournament',targetId:TOURNAMENT_CHAMPIONSHIP_ID},
    cards:uniqueCardIds(TOURNAMENT_REWARD_CARDS),
    isUnlocked:progress=>(progress.tournament?.championships??0)>0,
  });

  for(const puzzle of puzzleCatalog){
    const cards:number[]=[];
    if(puzzle.originalRewardCardId!==null)cards.push(puzzle.originalRewardCardId);
    const drillBonus=CARNIVAL_DRILL_CARDS[puzzle.id];
    if(drillBonus)cards.push(...drillBonus);
    const resolved=uniqueCardIds(cards);
    if(resolved.length===0)continue;
    grants.push({
      source:{kind:'carnival',targetId:puzzle.id},
      cards:resolved,
      isUnlocked:progress=>progress.carnival[puzzle.id]?.cleared===true,
    });
  }

  for(const gs of goldSaucerChallenges){
    const bonus=GOLD_SAUCER_BONUS_CARDS[gs.id]??[];
    grants.push({
      source:{kind:'gold-saucer',targetId:gs.id},
      cards:uniqueCardIds([gs.rewardCardId,...bonus]),
      isUnlocked:progress=>(progress.goldSaucer[gs.id]?.wins??0)>0,
    });
  }

  return grants;
}

const UNLOCK_GRANTS=buildUnlockGrants();

function buildUnlockSourceIndex():ReadonlyMap<number,readonly CareerUnlockSource[]> {
  const index=new Map<number,CareerUnlockSource[]>();
  for(const id of NUMBERED_CARD_IDS){
    const list:CareerUnlockSource[]=[];
    if((STARTER_COUNTS.get(id)??0)>0){
      list.push({kind:'starter'});
    }
    index.set(id,list);
  }
  for(const grant of UNLOCK_GRANTS){
    for(const cardId of grant.cards){
      const list=index.get(cardId);
      if(list)list.push(grant.source);
    }
  }
  const frozen=new Map<number,readonly CareerUnlockSource[]>();
  for(const [id,list] of index){
    frozen.set(id,Object.freeze(list));
  }
  return frozen;
}

const UNLOCK_SOURCE_INDEX=buildUnlockSourceIndex();

/** Purely derive a player's Career Mode card collection (cards #001..#145 -> owned copies 0|1|2) from PlayerProgress. */
export function computeCareerCollection(progress:PlayerProgress):CareerCollection {
  const owned=new Map<number,number>();
  for(const id of NUMBERED_CARD_IDS){
    owned.set(id,STARTER_COUNTS.get(id)??0);
  }

  for(const grant of UNLOCK_GRANTS){
    if(!grant.isUnlocked(progress))continue;
    for(const cardId of grant.cards){
      const cap=maxCopiesForCard(cardId);
      if(cap>0)owned.set(cardId,cap);
    }
  }

  let unlockedUnique=0;
  let unlockedCopies=0;
  for(const count of owned.values()){
    if(count>0)unlockedUnique++;
    unlockedCopies+=count;
  }

  return {
    ownedCopies:owned,
    unlockedUnique,
    totalUnique:TOTAL_NUMBERED_CARDS,
    unlockedCopies,
    totalCopies:TOTAL_MAX_COPIES,
  };
}

/** Return every deterministic unlock source for a numbered card (#001..#145). Unknown IDs return an empty array. */
export function getCardUnlockSources(cardId:number):readonly CareerUnlockSource[] {
  return UNLOCK_SOURCE_INDEX.get(cardId)??[];
}

/** Check whether every card copy in a deck is owned in the player's Career collection. */
export function validateCareerDeck(
  cards:readonly number[],
  collection:CareerCollection,
):CareerDeckValidation {
  const neededByCard=new Map<number,number>();
  for(const cardId of cards){
    neededByCard.set(cardId,(neededByCard.get(cardId)??0)+1);
  }

  const lockedCards:CareerLockedCard[]=[];
  for(const [cardId,needed] of [...neededByCard.entries()].sort((a,b)=>a[0]-b[0])){
    const owned=collection.ownedCopies.get(cardId)??0;
    if(needed>owned){
      lockedCards.push({cardId,needed,owned});
    }
  }

  if(lockedCards.length>0){
    return {ok:false,lockedCards};
  }
  return {ok:true};
}
