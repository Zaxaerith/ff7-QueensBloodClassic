import {expect,test} from 'vitest';
import {botOptionsForMatch,decideBot,observeGame} from '../src/bot.js';
import {starterDeck} from '../src/cards.js';
import {
  applyDailyPostMulligan,buildDailyMatchSettings,DAILY_MUTATOR_IDS,
  DAILY_RECOVERY_KEY,DAILY_STORAGE_KEY,dailySummary,emptyDailyStore,
  evaluateDailyMedal,formatDailyShareCard,generateDailyChallenge,
  isValidDateKey,prevDateKey,readDailyStore,recordDailyAttempt,
  toLocalDateKey,writeDailyStore,
} from '../src/daily-challenge.js';
import {legalMoves,mulligan,play} from '../src/engine.js';
import {dailyMutatorText} from '../src/i18n/daily-i18n.js';
import {locales} from '../src/i18n/locales.js';
import {startMatch} from '../src/match-flow.js';
import {simulateMovePreview} from '../src/move-preview.js';
import {validateDeck,type StoragePort} from '../src/ui-data.js';

class MemoryStore implements StoragePort {
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
}

test('generateDailyChallenge is deterministic per dateKey, validates calendar dates, and integrates with engine/bot',()=>{
  expect(isValidDateKey('2026-12-01')).toBe(true);
  expect(isValidDateKey('2024-02-29')).toBe(true);
  expect(isValidDateKey('2026-02-29')).toBe(false);
  expect(isValidDateKey('2026-13-01')).toBe(false);
  expect(prevDateKey('2026-03-01')).toBe('2026-02-28');
  expect(prevDateKey('2024-03-01')).toBe('2024-02-29');
  expect(prevDateKey('2026-01-01')).toBe('2025-12-31');
  expect(isValidDateKey(toLocalDateKey(new Date(2026,11,1)))).toBe(true);

  const dayA=generateDailyChallenge('2026-12-01');
  const dayB=generateDailyChallenge('2026-12-01');
  const nextDay=generateDailyChallenge('2026-12-02');
  expect(dayA).toEqual(dayB);
  expect(dayA.seed).not.toBe(nextDay.seed);
  expect(dayA.mutators).toHaveLength(2);
  expect(dayA.mutators[0]).not.toBe(dayA.mutators[1]);
  expect(validateDeck(dayA.loanerDeck)).toBeNull();
  expect(validateDeck(dayA.opponentDeck)).toBeNull();

  // Verify all 8 mutators can be applied post-mulligan without breaking MovePreview or BotClient.
  for(let i=0;i<DAILY_MUTATOR_IDS.length;i+=2){
    const spec={
      ...dayA,
      mutators:[DAILY_MUTATOR_IDS[i],DAILY_MUTATOR_IDS[i+1]] as const,
    };
    const settings=buildDailyMatchSettings(spec,'loaner');
    const game=startMatch(settings);
    mulligan(game,0,[]);
    mulligan(game,1,[]);
    applyDailyPostMulligan(game,spec);

    if(game.turn===0){
      const moves=legalMoves(game,0);
      expect(moves.length).toBeGreaterThan(0);
      expect(simulateMovePreview(game,0,moves[0].handIndex,moves[0].row,moves[0].col)).not.toBeNull();
      play(game,0,moves[0].handIndex,moves[0].row,moves[0].col);
    }
    if(game.turn===1&&game.phase==='playing'){
      const view=observeGame(game,1);
      const decision=decideBot(view,botOptionsForMatch(view,settings));
      expect(['play','pass']).toContain(decision.action.type);
    }
  }

  // Custom deck mode uses customDeck cleanly.
  const customSettings=buildDailyMatchSettings(dayA,'custom',starterDeck);
  expect(customSettings.mode).toBe('custom');
  expect(customSettings.deck).toEqual(starterDeck);
});

test('medals, consecutive streaks, skip-day reset, same-day upgrades, and share card formatting work accurately',()=>{
  const d1=generateDailyChallenge('2026-12-01');
  const d2=generateDailyChallenge('2026-12-02');
  const d3=generateDailyChallenge('2026-12-03');
  const d5=generateDailyChallenge('2026-12-05'); // Skips 2026-12-04!

  expect(evaluateDailyMedal(d1,12,18,1)).toBeNull();
  expect(evaluateDailyMedal(d1,15,15,null)).toBeNull();
  expect(evaluateDailyMedal(d1,16,12,0)).toBe('bronze');
  expect(evaluateDailyMedal(d1,20,8,0)).toBe('silver');
  expect(evaluateDailyMedal(d1,36,10,0)).toBe('gold');

  let store=emptyDailyStore();

  // Day 1: Bronze clear -> streak 1, totalCleared 1, goldCount 0.
  let res=recordDailyAttempt(store,d1,{winner:0,scores:[16,12],usedLoaner:true});
  expect(res.medal).toBe('bronze');
  expect(res.newlyCleared).toBe(true);
  store=res.store;
  expect(dailySummary(store)).toEqual({currentStreak:1,bestStreak:1,totalCleared:1,goldCount:0});

  // Same-day replay improves Day 1 to Gold without double-counting streak or totalCleared!
  res=recordDailyAttempt(store,d1,{winner:0,scores:[32,10],usedLoaner:false});
  expect(res.medal).toBe('gold');
  expect(res.newlyCleared).toBe(false);
  store=res.store;
  expect(dailySummary(store)).toEqual({currentStreak:1,bestStreak:1,totalCleared:1,goldCount:1});
  expect(store.history['2026-12-01']).toEqual({
    bestScore:32,
    opponentScore:10,
    bestMargin:22,
    medal:'gold',
    attempts:2,
    usedLoaner:true,
  });

  // Day 2 & Day 3 consecutive clears -> streak 3!
  store=recordDailyAttempt(store,d2,{winner:0,scores:[24,10],usedLoaner:true}).store;
  store=recordDailyAttempt(store,d3,{winner:0,scores:[35,12],usedLoaner:true}).store;
  expect(dailySummary(store)).toEqual({currentStreak:3,bestStreak:3,totalCleared:3,goldCount:2});

  // Share card formatting
  const card=formatDailyShareCard('2026-12-01',store.history['2026-12-01'],store.currentStreak);
  expect(card).toBe("Queen's Blood Classic · Daily 2026-12-01 🥇 32:10 (+22) · 🔥 Streak 3");

  // Skipping Day 4 and clearing Day 5 resets currentStreak to 1 while preserving bestStreak 3!
  store=recordDailyAttempt(store,d5,{winner:0,scores:[18,14],usedLoaner:true}).store;
  expect(dailySummary(store)).toEqual({currentStreak:1,bestStreak:3,totalCleared:4,goldCount:2});
});

test('Daily storage persists safely, recovers corrupted payloads, and all 8 mutators have 11-locale text',()=>{
  const storage=new MemoryStore();
  expect(readDailyStore(storage)).toEqual({data:emptyDailyStore(),raw:null,corrupted:false,error:null});

  const d1=generateDailyChallenge('2026-12-01');
  const saved=recordDailyAttempt(emptyDailyStore(),d1,{winner:0,scores:[30,10],usedLoaner:true}).store;
  expect(writeDailyStore(storage,saved)).toBeNull();
  const reloaded=readDailyStore(storage);
  expect(reloaded.corrupted).toBe(false);
  expect(reloaded.data).toEqual(saved);

  const broken='{bad-daily-json';
  storage.setItem(DAILY_STORAGE_KEY,broken);
  const recovered=readDailyStore(storage);
  expect(recovered.corrupted).toBe(true);
  expect(recovered.data).toEqual(emptyDailyStore());
  expect(storage.getItem(DAILY_RECOVERY_KEY)).toBe(broken);

  for(const locale of locales){
    for(const id of DAILY_MUTATOR_IDS){
      const txt=dailyMutatorText(id,locale);
      expect(txt.name.trim(),`${locale}/${id} name`).not.toBe('');
      expect(txt.description.trim(),`${locale}/${id} desc`).not.toBe('');
    }
  }
});
