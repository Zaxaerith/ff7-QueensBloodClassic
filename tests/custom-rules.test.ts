import {expect,test} from 'vitest';
import {botOptionsForMatch,decideBot,observeGame} from '../src/bot.js';
import {starterDeck} from '../src/cards.js';
import {legalMoves,mulligan,play,type Game} from '../src/engine.js';
import {startMatch,type MatchSettings} from '../src/match-flow.js';
import {simulateMovePreview} from '../src/move-preview.js';
import {locales} from '../src/i18n/locales.js';
import {ARENA_REWARD_TIERS,CUSTOM_RULES_TEXT} from '../src/i18n/custom-rules-i18n.js';
import {
  CUSTOM_RULES,CUSTOM_RULE_PRESETS,applyCustomRulesPostMulligan,customRuleTileBonuses,normalizeCustomRules,type CustomRuleId
} from '../src/custom-rules.js';

const settings=(seed=2026):MatchSettings=>({deck:starterDeck,seed,difficulty:'normal',first:'player'});
const ready=():{game:Game;settings:MatchSettings}=>{
  const s=settings(),game=startMatch(s);mulligan(game,0,[]);mulligan(game,1,[]);return {game,settings:s};
};
const bonusAt=(game:Game,r:number,c:number)=>game.board[r][c].tileBonus??0;

test('normalize dedupes, drops unknown ids and keeps catalog order',()=>{
  expect(normalizeCustomRules(['chaos-tiles','nope','rank2-frontline','chaos-tiles'])).toEqual(['rank2-frontline','chaos-tiles']);
  expect(CUSTOM_RULES).toHaveLength(8);
  expect(CUSTOM_RULE_PRESETS.standard).toEqual([]);
});

test('tile bonus mutators are deterministic and combine per coordinate',()=>{
  expect(customRuleTileBonuses(['center-crown'],1)).toEqual([{row:1,col:2,amount:4}]);
  expect(customRuleTileBonuses(['flank-power'],1)).toEqual([{row:0,col:2,amount:2},{row:2,col:2,amount:2}]);
  expect(customRuleTileBonuses(['mako-cross'],1)).toHaveLength(5);
  expect(customRuleTileBonuses(['cursed-midline'],1)).toEqual([0,1,2].map(row=>({row,col:2,amount:-2})));
  expect(customRuleTileBonuses(['rank2-frontline','six-card-opener','swift-advance'],1)).toEqual([]);
  // mako-cross + center-crown at (1,2): 2+4; cross + flank at (0,2): 2+2; cursed cancels cross at (0,2) when combined.
  const combo=customRuleTileBonuses(['center-crown','mako-cross','flank-power'],1);
  expect(combo.find(b=>b.row===1&&b.col===2)!.amount).toBe(6);expect(combo.find(b=>b.row===0&&b.col===2)!.amount).toBe(4);
  expect(customRuleTileBonuses(['mako-cross','cursed-midline'],1).some(b=>b.row===0&&b.col===2)).toBe(false);
  for(const seed of [0,1,77,0xFFFFFFFF]){
    const a=customRuleTileBonuses(['chaos-tiles'],seed);
    expect(a).toEqual(customRuleTileBonuses(['chaos-tiles'],seed));
    expect(a).toHaveLength(4);expect(a.map(b=>b.amount).sort()).toEqual([-2,-2,3,3]);
    for(const b of a)expect(a.find(o=>o.row===b.row&&o.col===4-b.col&&o.amount===b.amount)).toBeTruthy();
  }
  expect(()=>customRuleTileBonuses(['chaos-tiles'],-1)).toThrow();
});

test('each mutator applies fairly after mulligan, once',()=>{
  for(const id of CUSTOM_RULES){
    const {game}=ready(),hand=[game.hands[0].length,game.hands[1].length],deck=[game.decks[0].length,game.decks[1].length];
    const before=game.board.map(row=>row.map(t=>({owner:t.owner,pawns:t.pawns})));
    applyCustomRulesPostMulligan(game,[id],2026);
    for(const b of customRuleTileBonuses([id],2026))expect(bonusAt(game,b.row,b.col)).toBe(b.amount);
    const total=game.board.flat().reduce((s,t)=>s+(t.tileBonus??0),0);
    expect(total).toBe(customRuleTileBonuses([id],2026).reduce((s,b)=>s+b.amount,0));
    if(id==='six-card-opener'){
      expect(game.hands.map(h=>h.length)).toEqual([hand[0]+1,hand[1]+1]);expect(game.decks.map(d=>d.length)).toEqual([deck[0]-1,deck[1]-1]);
    }else expect(game.hands.map(h=>h.length)).toEqual(hand);
    if(id==='rank2-frontline')for(let r=0;r<3;r++){
      expect(game.board[r][0]).toMatchObject({owner:0,pawns:2});expect(game.board[r][4]).toMatchObject({owner:1,pawns:2});
    }
    if(id==='swift-advance'){
      expect(game.board[1][1]).toMatchObject({owner:0,pawns:Math.max(1,before[1][1].pawns)});
      expect(game.board[1][3]).toMatchObject({owner:1,pawns:Math.max(1,before[1][3].pawns)});
    }
    const snapshot=JSON.stringify(game.board);applyCustomRulesPostMulligan(game,[id],2026);expect(JSON.stringify(game.board)).toBe(snapshot);
  }
});

test('does nothing before mulligan finishes',()=>{
  const game=startMatch(settings());applyCustomRulesPostMulligan(game,['center-crown'],2026);
  expect(game.board.flat().every(t=>!t.tileBonus)).toBe(true);
});

test('all presets stay legal for decideBot, simulateMovePreview and play',()=>{
  for(const [name,rules] of Object.entries(CUSTOM_RULE_PRESETS)){
    const {game,settings:s}=ready();
    applyCustomRulesPostMulligan(game,rules as readonly CustomRuleId[],s.seed);
    for(let i=0;i<4&&game.phase==='playing';i++){
      const player=game.turn,moves=legalMoves(game,player);
      if(!moves.length)break;
      const view=observeGame(game,player),decision=decideBot(view,botOptionsForMatch(view,s));
      expect(decision.action.player).toBe(player);
      if(decision.action.type==='play'){
        const a=decision.action;
        expect(moves.some(m=>m.handIndex===a.handIndex&&m.row===a.row&&m.col===a.col),name).toBe(true);
        expect(()=>simulateMovePreview(game,player,a.handIndex,a.row,a.col)).not.toThrow();
        play(game,player,a.handIndex,a.row,a.col);
      }else break;
    }
  }
  const six=ready();applyCustomRulesPostMulligan(six.game,CUSTOM_RULE_PRESETS['turbo-blitz'],1);
  expect(six.game.hands[0].length).toBe(six.game.hands[1].length);
});

test('all 11 locales label every mutator, preset and arena tier',()=>{
  expect(locales).toHaveLength(11);
  for(const locale of locales){
    const text=CUSTOM_RULES_TEXT[locale];
    expect(Object.keys(text.rules).sort()).toEqual([...CUSTOM_RULES].sort());
    expect(Object.keys(text.presets).sort()).toEqual(Object.keys(CUSTOM_RULE_PRESETS).sort());
    expect(Object.keys(text.tiers).sort()).toEqual([...ARENA_REWARD_TIERS].sort());
    for(const item of [...Object.values(text.rules),...Object.values(text.presets),...Object.values(text.tiers)]){
      expect(item.name.trim().length).toBeGreaterThan(0);expect(item.description.trim().length).toBeGreaterThan(0);
    }
  }
});
