import {expect,test} from 'vitest';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {byId,playableCards,starterDeck} from '../src/cards.js';
import {
  CAREER_STARTER_SIDEBOARD,computeCareerCollection,getCardUnlockSources,
  TOURNAMENT_CHAMPIONSHIP_ID,validateCareerDeck,
} from '../src/career.js';
import {challengers} from '../src/challengers.js';
import {goldSaucerChallenges} from '../src/gold-saucer-catalog.js';
import {
  emptyProgress,recordCarnivalClear,recordChallengerResult,
  recordGoldSaucerWin,recordTournamentRun,
} from '../src/progress.js';
import {puzzleCatalog} from '../src/puzzle-catalog.js';
import {validateDeck} from '../src/ui-data.js';

test('starter Career collection makes starterDeck legal and provides sideboard room from Match 1',()=>{
  expect(validateDeck(starterDeck)).toBeNull();
  const starter=computeCareerCollection(emptyProgress());
  expect(starter.totalUnique).toBe(145);
  expect(starter.ownedCopies.size).toBe(145);
  expect(validateCareerDeck(starterDeck,starter)).toEqual({ok:true});

  // Sideboard cards (#001..#015 subset) are unlocked at full 2 copies immediately.
  expect(CAREER_STARTER_SIDEBOARD).toHaveLength(6);
  for(const id of CAREER_STARTER_SIDEBOARD){
    expect(id).toBeGreaterThanOrEqual(1);
    expect(id).toBeLessThanOrEqual(15);
    expect(starter.ownedCopies.get(id)).toBe(2);
  }

  // Endgame legendary like #145 Shadowblood Queen is locked at 0 wins.
  expect(starter.ownedCopies.get(145)).toBe(0);
  const lockedDeck=[...starterDeck.slice(0,14),145];
  expect(validateCareerDeck(lockedDeck,starter)).toEqual({
    ok:false,
    lockedCards:[{cardId:145,needed:1,owned:0}],
  });

  // Asking for 2 copies of a card that only starts with 1 copy (#012 Cactuar) reports needed: 2, owned: 1.
  const twoCactuar=[...starterDeck.slice(0,14),12];
  const check=validateCareerDeck(twoCactuar,starter);
  expect(check).toEqual({
    ok:false,
    lockedCards:[{cardId:12,needed:2,owned:1}],
  });
});

test('unlocking challengers, boss, tournament, carnival, and gold saucer grows collection monotonically to 145/145 full copies',()=>{
  let p=emptyProgress();
  let prev=computeCareerCollection(p);

  const assertMonotonic=(next:ReturnType<typeof computeCareerCollection>)=>{
    expect(next.unlockedUnique).toBeGreaterThanOrEqual(prev.unlockedUnique);
    expect(next.unlockedCopies).toBeGreaterThanOrEqual(prev.unlockedCopies);
    for(const [id,prevCopies] of prev.ownedCopies){
      expect(next.ownedCopies.get(id)!).toBeGreaterThanOrEqual(prevCopies);
    }
    prev=next;
  };

  // Defeating Nene tops up #012 Cactuar to 2 copies and unlocks her Kalm booster pack.
  p=recordChallengerResult(p,'nene','normal',20,10,0);
  const afterNene=computeCareerCollection(p);
  expect(afterNene.ownedCopies.get(12)).toBe(2);
  expect(afterNene.ownedCopies.get(16)).toBe(2);
  assertMonotonic(afterNene);

  // Defeat all 33 World Challengers.
  for(const npc of challengers){
    p=recordChallengerResult(p,npc.id,'normal',22,12,0);
  }
  const afterWorld=computeCareerCollection(p);
  for(const npc of challengers){
    const cap=byId.get(npc.rewardCardId)!.rarity==='legendary'?1:2;
    expect(afterWorld.ownedCopies.get(npc.rewardCardId),npc.id).toBe(cap);
  }
  assertMonotonic(afterWorld);

  // Defeat Shadowblood Queen Boss -> unlocks #145 Shadowblood Queen.
  p=recordChallengerResult(p,SHADOWBLOOD_QUEEN_ID,'hard',35,20,0);
  const afterBoss=computeCareerCollection(p);
  expect(afterBoss.ownedCopies.get(145)).toBe(1);
  assertMonotonic(afterBoss);

  // Win Shinra-8 Championship.
  p=recordTournamentRun(p,{wins:5,championshipWon:true});
  assertMonotonic(computeCareerCollection(p));

  // Clear all 22 Card Carnival puzzles.
  for(const puzzle of puzzleCatalog){
    p=recordCarnivalClear(p,puzzle.id,20,10);
  }
  assertMonotonic(computeCareerCollection(p));

  // Clear all 6 Gold Saucer single-match challenges.
  for(const gs of goldSaucerChallenges){
    p=recordGoldSaucerWin(p,gs.id,24,14);
  }
  const complete=computeCareerCollection(p);
  assertMonotonic(complete);

  // 100% completion: every single numbered card 1..145 is owned at full legal copy cap!
  expect(complete.unlockedUnique).toBe(145);
  expect(complete.totalUnique).toBe(145);
  expect(complete.unlockedCopies).toBe(complete.totalCopies);

  for(let id=1;id<=145;id++){
    const card=byId.get(id)!;
    const expectedCap=card.rarity==='legendary'?1:2;
    expect(complete.ownedCopies.get(id),`card #${id} (${card.name})`).toBe(expectedCap);
  }
});

test('every numbered card 1..145 has at least one deterministic unlock source and unknown IDs return empty',()=>{
  const challengerIds=new Set(challengers.map(c=>c.id));
  const puzzleIds=new Set(puzzleCatalog.map(p=>p.id));
  const gsIds=new Set(goldSaucerChallenges.map(g=>g.id));

  expect(playableCards).toHaveLength(145);
  for(let id=1;id<=145;id++){
    const sources=getCardUnlockSources(id);
    expect(sources.length,`card #${id} unlock sources`).toBeGreaterThan(0);
    for(const src of sources){
      if(src.kind==='challenger')expect(challengerIds.has(src.targetId!)).toBe(true);
      if(src.kind==='boss')expect(src.targetId).toBe(SHADOWBLOOD_QUEEN_ID);
      if(src.kind==='tournament')expect(src.targetId).toBe(TOURNAMENT_CHAMPIONSHIP_ID);
      if(src.kind==='carnival')expect(puzzleIds.has(src.targetId as never)).toBe(true);
      if(src.kind==='gold-saucer')expect(gsIds.has(src.targetId as never)).toBe(true);
    }
  }

  // Spot check key thematic sources.
  expect(getCardUnlockSources(145)).toContainEqual({kind:'boss',targetId:SHADOWBLOOD_QUEEN_ID});
  expect(getCardUnlockSources(86)).toContainEqual({kind:'carnival',targetId:'cc-collectors-cloud'});
  expect(getCardUnlockSources(121)).toContainEqual({kind:'gold-saucer',targetId:'gs-high-ground'});
  expect(getCardUnlockSources(1)).toContainEqual({kind:'starter'});

  // Unknown / token IDs return empty list.
  expect(getCardUnlockSources(0)).toEqual([]);
  expect(getCardUnlockSources(999)).toEqual([]);
  expect(getCardUnlockSources(1010)).toEqual([]);
});
