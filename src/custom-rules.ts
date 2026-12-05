import {seededRng,type Game,type Player} from './engine.js';

export const CUSTOM_RULES=['rank2-frontline','center-crown','flank-power','mako-cross','cursed-midline','six-card-opener','swift-advance','chaos-tiles'] as const;
export type CustomRuleId=typeof CUSTOM_RULES[number];
export const CUSTOM_RULE_PRESET_IDS=['standard','turbo-blitz','mako-shrine','cursed-arena'] as const;
export type CustomRulePresetId=typeof CUSTOM_RULE_PRESET_IDS[number];
export const CUSTOM_RULE_PRESETS:Readonly<Record<CustomRulePresetId,readonly CustomRuleId[]>>={
  'standard':[],
  'turbo-blitz':['rank2-frontline','six-card-opener','swift-advance'],
  'mako-shrine':['center-crown','mako-cross'],
  'cursed-arena':['cursed-midline','flank-power','chaos-tiles'],
};
export interface CustomTileBonus {row:number;col:number;amount:number;}

export function isCustomRuleId(value:unknown):value is CustomRuleId {return typeof value==='string'&&(CUSTOM_RULES as readonly string[]).includes(value);}
/** Deduplicated, canonical catalog order; unknown ids are dropped. */
export function normalizeCustomRules(ids:readonly string[]):CustomRuleId[] {
  const set=new Set(ids);return CUSTOM_RULES.filter(id=>set.has(id));
}

function checkSeed(seed:number){if(!Number.isInteger(seed)||seed<0||seed>0xFFFFFFFF)throw Error('Invalid custom rules seed');}
/** Two mirrored pairs on the left/right halves: +3 pair and -2 pair, from the 6 non-center left cells. */
function chaosBonuses(seed:number):CustomTileBonus[] {
  const rng=seededRng((seed^0xC4A05)>>>0),cells:[number,number][]=[];
  for(let r=0;r<3;r++)for(let c=0;c<2;c++)cells.push([r,c]);
  for(let i=cells.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]];}
  const out:CustomTileBonus[]=[];
  for(const [[r,c],amount] of [[cells[0],3],[cells[1],-2]] as [[number,number],number][])out.push({row:r,col:c,amount},{row:r,col:4-c,amount});
  return out;
}
function ruleBonuses(id:CustomRuleId,seed:number):CustomTileBonus[] {
  switch(id){
    case 'center-crown':return [{row:1,col:2,amount:4}];
    case 'flank-power':return [{row:0,col:2,amount:2},{row:2,col:2,amount:2}];
    case 'mako-cross':return [[0,2],[1,1],[1,2],[1,3],[2,2]].map(([row,col])=>({row,col,amount:2}));
    case 'cursed-midline':return [0,1,2].map(row=>({row,col:2,amount:-2}));
    case 'chaos-tiles':return chaosBonuses(seed);
    default:return [];
  }
}
/** Tile bonuses combined per coordinate (zero totals dropped), sorted by row then col. */
export function customRuleTileBonuses(ruleIds:readonly CustomRuleId[],seed:number):CustomTileBonus[] {
  checkSeed(seed);
  const total=new Map<number,number>();
  for(const id of normalizeCustomRules(ruleIds))for(const b of ruleBonuses(id,seed))total.set(b.row*5+b.col,(total.get(b.row*5+b.col)??0)+b.amount);
  return [...total].filter(([,amount])=>amount!==0).sort((a,b)=>a[0]-b[0]).map(([key,amount])=>({row:Math.floor(key/5),col:key%5,amount}));
}

const applied=new WeakSet<Game>();
/** Layer mutators onto a game right after mulligan. Idempotent per Game object; engine rules are untouched. */
export function applyCustomRulesPostMulligan(game:Game,ruleIds:readonly CustomRuleId[],seed:number):void {
  checkSeed(seed);
  if(game.phase!=='playing'||applied.has(game))return;
  const rules=new Set(normalizeCustomRules(ruleIds));
  if(!rules.size)return;
  applied.add(game);
  for(const b of customRuleTileBonuses([...rules],seed)){
    const tile=game.board[b.row][b.col],next=Math.max(-99,Math.min(99,(tile.tileBonus??0)+b.amount));
    if(next===0)delete tile.tileBonus;else tile.tileBonus=next;
  }
  const claim=(row:number,col:number,owner:Player,pawns:number)=>{
    const tile=game.board[row][col];
    if(tile.card||(tile.owner!==null&&tile.owner!==owner))return;
    tile.owner=owner;tile.pawns=Math.max(tile.pawns,pawns);
  };
  if(rules.has('rank2-frontline'))for(let r=0;r<3;r++){claim(r,0,0,2);claim(r,4,1,2);}
  if(rules.has('swift-advance')){claim(1,1,0,1);claim(1,3,1,1);}
  if(rules.has('six-card-opener'))for(const p of [0,1] as const){const card=game.decks[p].shift();if(card!==undefined)game.hands[p].push(card);}
}
