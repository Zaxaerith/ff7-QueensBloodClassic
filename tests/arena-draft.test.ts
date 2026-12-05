import {expect,test} from 'vitest';
import {
  ARENA_DECK_SIZE,ARENA_RECOVERY_KEY,ARENA_STORAGE_KEY,arenaTierForWins,
  buildArenaMatchSettings,createArenaRun,emptyArenaLedger,emptyArenaStore,
  finalizeArenaRun,pickArenaCard,readArenaStore,resolveArenaBattleResult,
  writeArenaStore,
} from '../src/arena-draft.js';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {byId} from '../src/cards.js';
import {createGame} from '../src/engine.js';
import {startMatch} from '../src/match-flow.js';
import {validateDeck,type StoragePort} from '../src/ui-data.js';

class MemoryStore implements StoragePort {
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
}

test('15-pick 3-choice Arena Draft is deterministic, enforces copy caps, guarantees Pick 15 Legendaries, and yields a legal 15-card deck',()=>{
  const runA=createArenaRun(20261204,'normal');
  const runB=createArenaRun(20261204,'normal');
  expect(runA).toEqual(runB);
  expect(runA.phase).toBe('draft');
  expect(runA.currentOffer).toHaveLength(3);

  // Reject picking a card not in the current 3-card offer.
  const invalidPick=Array.from({length:145},(_,i)=>i+1).find(id=>!runA.currentOffer.includes(id))!;
  expect(()=>pickArenaCard(runA,invalidPick)).toThrow(/not in the current/i);

  // Run 5 different seeds through all 15 picks and verify every offer + final deck!
  for(const seed of [101,777,2026,99999,424242]){
    let run=createArenaRun(seed,'normal');
    for(let i=0;i<ARENA_DECK_SIZE;i++){
      expect(run.phase).toBe('draft');
      expect(run.pickIndex).toBe(i);
      expect(run.currentOffer).toHaveLength(3);
      expect(new Set(run.currentOffer).size).toBe(3);

      // Every offered card respects copy caps against already-drafted cards.
      for(const id of run.currentOffer){
        const card=byId.get(id)!;
        expect(card.rarity).not.toBe('token');
        const cap=card.rarity==='legendary'?1:2;
        const owned=run.deck.filter(c=>c===id).length;
        expect(owned,`seed ${seed} pick ${i} card #${id}`).toBeLessThan(cap);
      }

      // Pick 15 (index 14) guarantees Legendary capstone choices!
      if(i===14){
        for(const id of run.currentOffer){
          expect(byId.get(id)!.rarity,`seed ${seed} pick 15 card #${id}`).toBe('legendary');
        }
      }

      run=pickArenaCard(run,run.currentOffer[i%3]);
    }

    expect(run.phase).toBe('gauntlet');
    expect(run.deck).toHaveLength(15);
    expect(run.currentOffer).toEqual([]);
    expect(run.currentOpponentId).toBeTruthy();
    expect(validateDeck(run.deck)).toBeNull();
    // Directly passes engine createGame deck validation!
    expect(()=>createGame([run.deck,run.deck],1)).not.toThrow();
  }
});

test('7-Win Crown Gauntlet handles draws without costing a loss, escalates to Shadowblood Queen at Round 7, and updates ledger',()=>{
  let run=createArenaRun(5555,'normal');
  for(let i=0;i<ARENA_DECK_SIZE;i++){
    run=pickArenaCard(run,run.currentOffer[0]);
  }

  // Draw replays the same opponent with a new seed without costing a loss!
  const beforeDrawSettings=buildArenaMatchSettings(run);
  const drawRes=resolveArenaBattleResult(run,{winner:null,scores:[14,14]});
  expect(drawRes.summary).toEqual({outcome:'draw',finished:false,tier:null,nextPhase:'gauntlet'});
  run=drawRes.run;
  expect(run.wins).toBe(0);
  expect(run.losses).toBe(0);
  expect(run.roundAttempt).toBe(1);
  const afterDrawSettings=buildArenaMatchSettings(run);
  expect(afterDrawSettings.opponent?.npcId).toBe(beforeDrawSettings.opponent?.npcId);
  expect(afterDrawSettings.seed).not.toBe(beforeDrawSettings.seed);

  // Win rounds 1..6 and verify Round 7 Apex is Shadowblood Queen!
  for(let w=0;w<6;w++){
    const settings=buildArenaMatchSettings(run);
    expect(()=>startMatch(settings)).not.toThrow();
    const res=resolveArenaBattleResult(run,{winner:0,scores:[24,10]});
    expect(res.summary.outcome).toBe('win');
    expect(res.summary.finished).toBe(false);
    run=res.run;
  }

  expect(run.wins).toBe(6);
  expect(run.currentOpponentId).toBe(SHADOWBLOOD_QUEEN_ID);
  const apexSettings=buildArenaMatchSettings(run);
  expect(apexSettings.difficulty).toBe('hard');
  expect(()=>startMatch(apexSettings)).not.toThrow();

  // Win Round 7 -> 7-Win Crown!
  const crownRes=resolveArenaBattleResult(run,{winner:0,scores:[32,18]});
  expect(crownRes.summary).toEqual({outcome:'win',finished:true,tier:'crown',nextPhase:'finished'});
  run=crownRes.run;
  expect(run.phase).toBe('finished');
  expect(run.tier).toBe('crown');

  const ledger=finalizeArenaRun(emptyArenaLedger(),run,'2026-12-04T19:30:00.000Z');
  expect(ledger.runsCompleted).toBe(1);
  expect(ledger.totalWins).toBe(7);
  expect(ledger.bestWins).toBe(7);
  expect(ledger.sevenWinCrowns).toBe(1);
  expect(ledger.history).toHaveLength(1);
  expect(ledger.history[0].tier).toBe('crown');
});

test('3-Loss Gauntlet finish awards accurate win tiers and storage recovers cleanly from corruption',()=>{
  expect(arenaTierForWins(0)).toBe('novice');
  expect(arenaTierForWins(2)).toBe('novice');
  expect(arenaTierForWins(3)).toBe('bronze');
  expect(arenaTierForWins(4)).toBe('bronze');
  expect(arenaTierForWins(5)).toBe('silver');
  expect(arenaTierForWins(6)).toBe('gold');
  expect(arenaTierForWins(7)).toBe('crown');

  let run=createArenaRun(8080,'hard');
  for(let i=0;i<ARENA_DECK_SIZE;i++){
    run=pickArenaCard(run,run.currentOffer[0]);
  }

  // 4 wins, then 3 losses -> 'bronze' tier!
  for(let i=0;i<4;i++)run=resolveArenaBattleResult(run,{winner:0,scores:[20,12]}).run;
  run=resolveArenaBattleResult(run,{winner:1,scores:[10,22]}).run;
  expect(run.phase).toBe('gauntlet');
  run=resolveArenaBattleResult(run,{winner:1,scores:[8,18]}).run;
  expect(run.phase).toBe('gauntlet');
  const endRes=resolveArenaBattleResult(run,{winner:1,scores:[12,16]});
  expect(endRes.summary).toEqual({outcome:'loss',finished:true,tier:'bronze',nextPhase:'finished'});
  run=endRes.run;

  const store=new MemoryStore();
  expect(readArenaStore(store)).toEqual({data:emptyArenaStore(),raw:null,corrupted:false,error:null});

  const ledger=finalizeArenaRun(emptyArenaLedger(),run,'2026-12-04T19:35:00.000Z');
  const payload={version:1 as const,activeRun:null,ledger};
  expect(writeArenaStore(store,payload)).toBeNull();
  const reloaded=readArenaStore(store);
  expect(reloaded.corrupted).toBe(false);
  expect(reloaded.data).toEqual(payload);

  // Corrupted JSON recovers safely and writes raw payload to recovery key.
  const broken='{corrupt-arena-json';
  store.setItem(ARENA_STORAGE_KEY,broken);
  const recovered=readArenaStore(store);
  expect(recovered.corrupted).toBe(true);
  expect(recovered.data).toEqual(emptyArenaStore());
  expect(store.getItem(ARENA_RECOVERY_KEY)).toBe(broken);
});
