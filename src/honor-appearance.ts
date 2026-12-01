import {syncTrophiesFromState,type TrophyId,type TrophyStore,type TrophySyncInput} from './achievements.js';
import type {GoldSaucerChallengeId} from './gold-saucer-catalog.js';
import {BLOOD_RANKS,computeBloodRank,type BloodRankKey,type PlayerProgress} from './progress.js';
import type {CarnivalPuzzleId} from './puzzle-catalog.js';
import {safeRead,safeWrite,STORAGE,type StoragePort} from './ui-data.js';

export const HONOR_APPEARANCE_CATEGORIES=['card-back','table','frame','emblem'] as const;
export type HonorAppearanceCategory=typeof HONOR_APPEARANCE_CATEGORIES[number];
export type HonorUnlockCondition=
  | {readonly type:'default'}
  | {readonly type:'trophy';readonly trophyId:TrophyId}
  | {readonly type:'blood-rank';readonly rankKey:BloodRankKey}
  | {readonly type:'challenge';readonly mode:'carnival';readonly id:CarnivalPuzzleId}
  | {readonly type:'challenge';readonly mode:'gold-saucer';readonly id:GoldSaucerChallengeId};

export interface HonorAppearance {
  readonly id:string;
  readonly category:HonorAppearanceCategory;
  readonly nameKey:`honorAppearance.${string}.name`;
  readonly descriptionKey:`honorAppearance.${string}.description`;
  readonly visualId:string;
  readonly unlock:HonorUnlockCondition;
  readonly isDefault:boolean;
}

export type HonorLoadout=Readonly<Record<HonorAppearanceCategory,string>>;
export interface HonorAppearanceProgress extends TrophySyncInput {
  readonly trophies:TrophyStore;
}

type UnlockState={readonly progress:PlayerProgress;readonly trophies:TrophyStore};
export type HonorEquipResult=
  | {readonly ok:true;readonly equipped:HonorLoadout}
  | {readonly ok:false;readonly reason:'unknown-appearance'|'locked'|'storage'};

const defaultLoadout={
  'card-back':'classic-card-back',table:'classic-table',frame:'classic-frame',emblem:'classic-emblem',
} as const satisfies HonorLoadout;

function appearance(id:string,category:HonorAppearanceCategory,visualId:string,unlock:HonorUnlockCondition):HonorAppearance {
  return {id,category,visualId,unlock,isDefault:id===defaultLoadout[category],
    nameKey:`honorAppearance.${id}.name`,descriptionKey:`honorAppearance.${id}.description`};
}

const catalog:readonly HonorAppearance[]=[
  appearance(defaultLoadout['card-back'],'card-back','classic',{type:'default'}),
  appearance(defaultLoadout.table,'table','hybrid',{type:'default'}),
  appearance(defaultLoadout.frame,'frame','classic',{type:'default'}),
  appearance(defaultLoadout.emblem,'emblem','classic',{type:'default'}),
  appearance('shinra-inspired-card-back','card-back','shinra-inspired',{type:'trophy',trophyId:'cruise-champion'}),
  appearance('mako-table','table','mako',{type:'trophy',trophyId:'crawl-conqueror'}),
  appearance('shadowblood-frame','frame','shadowblood',{type:'trophy',trophyId:'queen-slayer'}),
  appearance('midgar-card-back','card-back','midgar',{type:'trophy',trophyId:'first-blood'}),
  appearance('junon-card-back','card-back','junon',{type:'trophy',trophyId:'junon-veteran'}),
  appearance('gold-saucer-card-back','card-back','gold-saucer',{type:'trophy',trophyId:'carnival-apprentice'}),
  appearance('gold-saucer-table','table','gold-saucer',{type:'trophy',trophyId:'gold-saucer-star'}),
  appearance('cosmo-canyon-table','table','cosmo-canyon',{type:'blood-rank',rankKey:'bloodSovereign'}),
  appearance('northern-crater-frame','frame','northern-crater',{type:'trophy',trophyId:'crawl-inferno'}),
  appearance('platinum-frame','frame','platinum',{type:'trophy',trophyId:'platinum-master'}),
  appearance('shinra-champion-emblem','emblem','shinra-champion',{type:'trophy',trophyId:'cruise-champion'}),
  appearance('shadowblood-emblem','emblem','shadowblood',{type:'trophy',trophyId:'nightmare-survivor'}),
  appearance('platinum-emblem','emblem','platinum',{type:'trophy',trophyId:'platinum-master'}),
  appearance('cetra-card-back','card-back','cetra',{type:'trophy',trophyId:'tutorial-graduate'}),
  appearance('daily-champion-card-back','card-back','daily-champion',{type:'trophy',trophyId:'daily-gold'}),
  appearance('lifestream-table','table','lifestream',{type:'trophy',trophyId:'daily-streak-3'}),
];
const byId=new Map(catalog.map(item=>[item.id,item]));

export function meetsHonorUnlock(condition:HonorUnlockCondition,{progress,trophies}:UnlockState):boolean {
  switch(condition.type){
    case 'default': return true;
    case 'trophy': return Object.hasOwn(trophies.unlocked,condition.trophyId);
    case 'blood-rank': return computeBloodRank(progress).rank>=BLOOD_RANKS.find(rank=>rank.key===condition.rankKey)!.rank;
    case 'challenge': return condition.mode==='carnival'
      ? progress.carnival[condition.id]?.cleared===true
      : (progress.goldSaucer[condition.id]?.wins??0)>0;
  }
}

const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);

function readLoadout(raw:string|null):Record<string,unknown> {
  if(raw===null)return {};
  try{
    const value:unknown=JSON.parse(raw);
    return isRecord(value)&&value.version===1&&isRecord(value.equipped)?value.equipped:{};
  }catch{
    return {};
  }
}

/** Supply current progress and trophy state on demand. Refresh the collection after progress updates.
 * Equipment listeners run after a successful save. Visual IDs are scoped to their category. */
export function createHonorAppearanceStore(storage:StoragePort|null,getProgress:()=>HonorAppearanceProgress) {
  let saved=readLoadout(safeRead(storage,STORAGE.honorAppearance).raw);
  const listeners=new Set<(equipped:HonorLoadout)=>void>();

  function unlockState():UnlockState {
    const input=getProgress();
    return {progress:input.progress,trophies:syncTrophiesFromState(input.trophies,input).store};
  }

  function resolveEquipped(state:UnlockState):HonorLoadout {
    const equipped:Record<HonorAppearanceCategory,string>={...defaultLoadout};
    for(const category of HONOR_APPEARANCE_CATEGORIES){
      const id=saved[category];
      const item=typeof id==='string'?byId.get(id):undefined;
      if(item?.category===category&&meetsHonorUnlock(item.unlock,state))equipped[category]=item.id;
    }
    return equipped;
  }

  function persist(equipped:HonorLoadout):HonorEquipResult {
    if(safeWrite(storage,STORAGE.honorAppearance,{version:1,equipped}))return {ok:false,reason:'storage'};
    saved={...equipped};
    for(const listener of listeners)listener(equipped);
    return {ok:true,equipped};
  }

  return {
    list(category?:HonorAppearanceCategory){
      const state=unlockState();
      return catalog.filter(item=>category===undefined||item.category===category)
        .map(item=>({appearance:item,unlocked:meetsHonorUnlock(item.unlock,state)}));
    },
    isUnlocked(id:string){
      const item=byId.get(id);
      return item!==undefined&&meetsHonorUnlock(item.unlock,unlockState());
    },
    getEquipped:()=>resolveEquipped(unlockState()),
    equip(id:string):HonorEquipResult {
      const item=byId.get(id);
      if(!item)return {ok:false,reason:'unknown-appearance'};
      const state=unlockState();
      if(!meetsHonorUnlock(item.unlock,state))return {ok:false,reason:'locked'};
      return persist({...resolveEquipped(state),[item.category]:item.id});
    },
    restoreDefaults(category?:HonorAppearanceCategory):HonorEquipResult {
      return persist(category===undefined?{...defaultLoadout}:{...resolveEquipped(unlockState()),[category]:defaultLoadout[category]});
    },
    subscribe(listener:(equipped:HonorLoadout)=>void){
      listeners.add(listener);
      return ()=>{listeners.delete(listener);};
    },
  };
}
