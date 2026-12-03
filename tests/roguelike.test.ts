import {expect,test} from 'vitest';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {botOptionsForMatch,decideBot,observeGame} from '../src/bot.js';
import {legalMoves,mulligan,play} from '../src/engine.js';
import {locales} from '../src/i18n/locales.js';
import {
  archetypeText,crawlEventText,materiaText,
} from '../src/i18n/roguelike-i18n.js';
import {startMatch} from '../src/match-flow.js';
import {simulateMovePreview} from '../src/move-preview.js';
import {
  applyCardDraftChoice,applyCrawlPostMulligan,applyRelicDraftChoice,
  buildCrawlMatchSettings,buyCampfireShopRelic,CRAWL_ARCHETYPES,CRAWL_EVENT_IDS,
  CRAWL_RECOVERY_KEY,CRAWL_STORAGE_KEY,createCrawlRun,emptyCrawlLedger,
  emptyCrawlStore,enterEndlessAbyss,finalizeCrawlRunIntoLedger,findCrawlNode,
  getAvailableNodes,MATERIA_CATALOG,MATERIA_MASTER_COST,masterMateriaAtCampfire,
  readCrawlStore,recordCrawlStartInLedger,resolveCampfireChoice,
  resolveCrawlBattleResult,resolveEventChoice,selectCrawlNode,writeCrawlStore,
  type CrawlRunState,type MateriaColor,
} from '../src/roguelike.js';
import {validateDeck,type StoragePort} from '../src/ui-data.js';

class MemoryStore implements StoragePort {
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
}

test('deterministic run creation, 3 starter archetypes, and 3-act 15-stage map connectivity',()=>{
  const runA=createCrawlRun({seed:4242,heat:1,archetype:'balanced'});
  const runB=createCrawlRun({seed:4242,heat:1,archetype:'balanced'});
  expect(runA).toEqual(runB);
  expect(runA.lives).toBe(3);
  expect(runA.maxLives).toBe(3);
  expect(runA.gold).toBe(100);
  expect(runA.relics).toHaveLength(1);
  expect(runA.masteredRelics).toEqual([]);
  expect(runA.endlessDepth).toBe(0);
  expect(runA.act).toBe(1);
  expect(runA.stage).toBe(0);
  expect(runA.phase).toBe('map');

  for(const arch of CRAWL_ARCHETYPES){
    expect(validateDeck(arch.deck),arch.id).toBeNull();
    const r=createCrawlRun({seed:77,heat:0,archetype:arch.id});
    expect(r.deck).toEqual(arch.deck);
  }

  for(const act of [1,2,3] as const){
    const actNodes=runA.map.filter(n=>n.act===act);
    for(const stage of [0,1,2,3,4] as const){
      const stageNodes=actNodes.filter(n=>n.stage===stage);
      expect(stageNodes.length,`act ${act} stage ${stage}`).toBeGreaterThan(0);
      for(const node of stageNodes){
        if(stage<4){
          expect(node.nextNodeIds.length).toBeGreaterThan(0);
          for(const nextId of node.nextNodeIds){
            const target=findCrawlNode(runA,nextId);
            expect(target).toBeDefined();
            expect(target!.act).toBe(act);
            expect(target!.stage).toBe(stage+1);
          }
        } else {
          expect(node.kind).toBe('boss');
          expect(node.nextNodeIds).toEqual([]);
        }
      }
    }
    const boss=actNodes.find(n=>n.stage===4)!;
    if(act===1)expect(boss.opponentId).toBe('regina');
    if(act===2)expect(['wize-3','lidrehl']).toContain(boss.opponentId);
    if(act===3)expect(boss.opponentId).toBe(SHADOWBLOOD_QUEEN_ID);
  }
});

test('all 30 five-color Materia Relics integrate cleanly with MatchSettings, post-mulligan, BotClient, and MovePreview',()=>{
  expect(MATERIA_CATALOG).toHaveLength(30);
  const byColor=new Map<MateriaColor,number>();
  for(const m of MATERIA_CATALOG){
    byColor.set(m.color,(byColor.get(m.color)??0)+1);
  }
  expect(byColor).toEqual(new Map([
    ['green',6],['yellow',6],['blue',6],['purple',6],['red',6],
  ]));

  const baseRun=createCrawlRun({seed:9001,heat:2,archetype:'balanced'});
  const battleNode=getAvailableNodes(baseRun)[0];

  for(const materia of MATERIA_CATALOG){
    const relicRun:CrawlRunState={...baseRun,relics:[materia.id],masteredRelics:[]};
    const settings=buildCrawlMatchSettings(relicRun,battleNode);
    expect(settings.enemyHomeBonus).toBe(1);
    if(materia.id==='first-strike'||materia.id==='pre-emptive'){
      expect(settings.first).toBe('player');
    }

    const game=startMatch(settings);
    mulligan(game,0,[]);
    mulligan(game,1,[]);
    applyCrawlPostMulligan(game,relicRun,battleNode);

    // Spot-check signature post-mulligan effects across both original 20 and new 10 Materia.
    if(materia.id==='all'){
      expect(game.board[0][0].pawns).toBe(2);
      expect(game.board[1][0].pawns).toBe(2);
      expect(game.board[2][0].pawns).toBe(2);
    }
    if(materia.id==='mega-all'){
      expect(game.board[0][0].pawns).toBe(2);
      expect(game.board[1][0].pawns).toBe(2);
      expect(game.board[2][0].pawns).toBe(2);
      expect(game.board[1][1].owner).toBe(0);
      expect(game.board[1][1].pawns).toBe(2);
    }
    if(materia.id==='pre-emptive'){
      expect(game.board[0][1].owner).toBe(0);
      expect(game.board[1][1].owner).toBe(0);
      expect(game.board[2][1].owner).toBe(0);
    }
    if(materia.id==='barrier'){
      expect(game.board[1][0].tileBonus).toBe(2);
      expect(game.board[1][1].tileBonus).toBe(2);
    }
    if(materia.id==='comet'){
      expect(game.board[0][2].tileBonus).toBe(-2);
      expect(game.board[1][2].tileBonus).toBe(-2);
      expect(game.board[2][2].tileBonus).toBe(-2);
    }
    if(materia.id==='added-effect'){
      expect(game.board[0][3].tileBonus).toBe(-2);
      expect(game.board[2][3].tileBonus).toBe(-2);
    }
    if(materia.id==='mime'){
      // Balanced deck highest-power standard card is #11 Elphadunk (power 4).
      expect(game.hands[0]).toHaveLength(6);
      expect(game.hands[0][5]).toBe(11);
    }
    if(materia.id==='odin'){
      expect(game.board[0][0].pawns).toBe(3);
      expect(game.hands[0]).toContain(100);
    }
    if(materia.id==='knights-of-round'){
      expect(game.board[0][0].pawns).toBe(3);
      expect(game.board[1][0].pawns).toBe(3);
      expect(game.board[2][0].pawns).toBe(3);
      expect(game.hands[0]).toContain(105);
    }

    if(game.turn===0){
      const moves=legalMoves(game,0);
      expect(moves.length,materia.id).toBeGreaterThan(0);
      const preview=simulateMovePreview(game,0,moves[0].handIndex,moves[0].row,moves[0].col);
      expect(preview).not.toBeNull();
      play(game,0,moves[0].handIndex,moves[0].row,moves[0].col);
    }
    if(game.turn===1&&game.phase==='playing'){
      const view=observeGame(game,1);
      const botDecision=decideBot(view,botOptionsForMatch(view,settings));
      expect(['play','pass']).toContain(botDecision.action.type);
    }
  }
});

test('Materia Mastering (Lv.1 -> Lv.2 ★) and Campfire GP Materia Shop work deterministically',()=>{
  const base=createCrawlRun({seed:5150,heat:0,archetype:'balanced'});
  const campNode=base.map.find(n=>n.act===1&&n.kind==='campfire')!;
  const atCamp=selectCrawlNode(
    {...base,stage:campNode.stage,currentNodeId:null,gold:400,relics:['barrier','w-item']},
    campNode.id,
  );
  expect(atCamp.phase).toBe('campfire');
  expect(atCamp.shopOffers).toHaveLength(2);

  // Master 'barrier' at campfire: deducts 90 GP, stays in campfire phase, amplifies barrier (+2 -> +3)!
  const mastered=masterMateriaAtCampfire(atCamp,'barrier');
  expect(mastered.phase).toBe('campfire');
  expect(mastered.gold).toBe(400-MATERIA_MASTER_COST);
  expect(mastered.masteredRelics).toContain('barrier');
  expect(()=>masterMateriaAtCampfire(mastered,'barrier')).toThrow(/already mastered/i);

  const battleNode=base.map.find(n=>n.act===1&&n.kind==='battle')!;
  const baseSettings=buildCrawlMatchSettings(atCamp,battleNode);
  const masteredSettings=buildCrawlMatchSettings(mastered,battleNode);
  const baseB1=baseSettings.tileBonuses.find(t=>t.row===1&&t.col===0)!.amount;
  const masteredB1=masteredSettings.tileBonuses.find(t=>t.row===1&&t.col===0)!.amount;
  expect(masteredB1).toBe(baseB1+1);

  // Buy a shop relic: deducts exact rarity cost, adds to relics, removes from shopOffers, stays in campfire phase!
  const firstOffer=mastered.shopOffers![0];
  const bought=buyCampfireShopRelic(mastered,firstOffer.materiaId);
  expect(bought.phase).toBe('campfire');
  expect(bought.gold).toBe(mastered.gold-firstOffer.cost);
  expect(bought.relics).toContain(firstOffer.materiaId);
  expect(bought.shopOffers).toHaveLength(1);

  // Insufficient GP throws cleanly.
  const broke:CrawlRunState={...bought,gold:10};
  expect(()=>buyCampfireShopRelic(broke,bought.shopOffers![0].materiaId)).toThrow(/insufficient/i);
  expect(()=>masterMateriaAtCampfire(broke,'w-item')).toThrow(/insufficient/i);

  // Campfire rest still works after mastering & shopping!
  const rested=resolveCampfireChoice({...bought,lives:2},'rest');
  expect(rested.phase).toBe('map');
  expect(rested.lives).toBe(3);
});

test('Full 3-Act victory -> enterEndlessAbyss Act 4 -> Act 5 progression scales Heat/Bosses and updates bestEndlessDepth',()=>{
  let run=createCrawlRun({seed:2026,heat:2,archetype:'destroy'});
  let ledger=recordCrawlStartInLedger(emptyCrawlLedger(),run);

  const stepUntil=(predicate:(r:CrawlRunState)=>boolean,maxSteps=80)=>{
    let steps=0;
    while(!predicate(run)&&steps++<maxSteps){
      if(run.phase==='map'){
        const choices=getAvailableNodes(run);
        expect(choices.length).toBeGreaterThan(0);
        const chosen=choices.find(n=>n.kind==='campfire')
          ??choices.find(n=>n.kind==='event')
          ??choices.find(n=>n.kind==='elite')
          ??choices[0];
        run=selectCrawlNode(run,chosen.id);
      } else if(run.phase==='battle'){
        const node=findCrawlNode(run,run.currentNodeId)!;
        const settings=buildCrawlMatchSettings(run,node);
        expect(validateDeck(settings.deck)).toBeNull();
        const res=resolveCrawlBattleResult(run,{winner:0,scores:[28,12]});
        expect(res.summary.victory).toBe(true);
        run=res.run;
      } else if(run.phase==='reward-card'){
        run=run.pendingCardDraft.length>0
          ?applyCardDraftChoice(run,run.pendingCardDraft[0],0)
          :applyCardDraftChoice(run,null);
        expect(validateDeck(run.deck)).toBeNull();
      } else if(run.phase==='reward-relic'){
        run=applyRelicDraftChoice(run,run.pendingRelicDraft[0]??null);
      } else if(run.phase==='campfire'){
        run=resolveCampfireChoice(run,run.gold>=100?'attune':'upgrade-pack');
      } else if(run.phase==='event'){
        run=resolveEventChoice(run,0);
      }
    }
  };

  // Clear Acts 1–3 -> Victory!
  stepUntil(r=>r.phase==='victory');
  expect(run.phase).toBe('victory');
  expect(run.act).toBe(3);
  expect(run.endlessDepth).toBe(0);
  ledger=finalizeCrawlRunIntoLedger(ledger,run,'2026-12-03T12:00:00.000Z');
  expect(ledger.runsCleared).toBe(1);
  expect(ledger.bestEndlessDepth).toBe(0);

  // Enter Endless Abyss -> Act 4 (Depth 1), lives restored to maxLives, Hard AI, enemyHomeBonus = min(4, 2 + 1) = 3!
  const damagedVictory:CrawlRunState={...run,lives:1,phoenixUsed:true};
  run=enterEndlessAbyss(damagedVictory);
  expect(run.act).toBe(4);
  expect(run.endlessDepth).toBe(1);
  expect(run.stage).toBe(0);
  expect(run.phase).toBe('map');
  expect(run.lives).toBe(run.maxLives);
  expect(run.phoenixUsed).toBe(false);

  const act4Battle=getAvailableNodes(run)[0];
  const act4Settings=buildCrawlMatchSettings(run,act4Battle);
  expect(act4Settings.difficulty).toBe('hard');
  expect(act4Settings.enemyHomeBonus).toBe(3);

  const act4Boss=run.map.find(n=>n.act===4&&n.stage===4)!;
  expect(['vincent-gatekeeper','regina-rematch',SHADOWBLOOD_QUEEN_ID]).toContain(act4Boss.opponentId);

  // Clear Act 4 -> automatically advances to Act 5 (Depth 2) with enemyHomeBonus = min(4, 2 + 2) = 4!
  stepUntil(r=>r.act===5&&r.phase==='map');
  expect(run.act).toBe(5);
  expect(run.endlessDepth).toBe(2);
  const act5Settings=buildCrawlMatchSettings(run,getAvailableNodes(run)[0]);
  expect(act5Settings.enemyHomeBonus).toBe(4);

  // Finalize after defeat in Act 5 -> ledger records bestActReached === 5 and bestEndlessDepth === 2!
  const act5Defeat:CrawlRunState={...run,lives:0,phase:'defeat'};
  ledger=finalizeCrawlRunIntoLedger(ledger,act5Defeat,'2026-12-03T12:30:00.000Z');
  expect(ledger.bestActReached).toBe(5);
  expect(ledger.bestEndlessDepth).toBe(2);
});

test('Legacy v1 crawl JSON migrates cleanly, corruption recovers safely, and all 30 Materia have 11-locale text',()=>{
  const store=new MemoryStore();
  expect(readCrawlStore(store)).toEqual({data:emptyCrawlStore(),raw:null,corrupted:false,error:null});

  // Simulate a pre-v1.6 qbclassic.crawl.v1 payload missing masteredRelics, shopOffers, endlessDepth, bestEndlessDepth!
  const run=createCrawlRun({seed:123,heat:1,archetype:'enhance'});
  const legacyPayload=JSON.stringify({
    version:1,
    activeRun:{
      id:run.id,
      seed:run.seed,
      heat:run.heat,
      archetype:run.archetype,
      act:run.act,
      stage:run.stage,
      phase:run.phase,
      lives:run.lives,
      maxLives:run.maxLives,
      gold:run.gold,
      deck:run.deck,
      relics:run.relics,
      phoenixUsed:run.phoenixUsed,
      map:run.map,
      currentNodeId:run.currentNodeId,
      visitedNodeIds:run.visitedNodeIds,
      battleIndex:run.battleIndex,
      pendingCardDraft:run.pendingCardDraft,
      pendingRelicDraft:run.pendingRelicDraft,
      pendingRelicAfterCard:run.pendingRelicAfterCard,
      activeEventId:run.activeEventId,
    },
    ledger:{
      runsStarted:1,
      runsCleared:0,
      bestHeatCleared:-1,
      bestActReached:1,
      relicsUnlocked:[...run.relics],
      history:[],
    },
  });
  store.setItem(CRAWL_STORAGE_KEY,legacyPayload);
  const migrated=readCrawlStore(store);
  expect(migrated.corrupted).toBe(false);
  expect(migrated.data.activeRun?.masteredRelics).toEqual([]);
  expect(migrated.data.activeRun?.shopOffers).toEqual([]);
  expect(migrated.data.activeRun?.endlessDepth).toBe(0);
  expect(migrated.data.ledger.bestEndlessDepth).toBe(0);

  // Round-trip write with new fields.
  expect(writeCrawlStore(store,migrated.data)).toBeNull();
  expect(readCrawlStore(store).data).toEqual(migrated.data);

  // Corrupted JSON falls back safely and writes raw string to recovery key.
  const broken='{bad-crawl';
  store.setItem(CRAWL_STORAGE_KEY,broken);
  const recovered=readCrawlStore(store);
  expect(recovered.corrupted).toBe(true);
  expect(recovered.data).toEqual(emptyCrawlStore());
  expect(store.getItem(CRAWL_RECOVERY_KEY)).toBe(broken);

  // All 11 locales provide non-empty localized text for all 30 Materia, 3 archetypes, and 4 events.
  for(const locale of locales){
    for(const m of MATERIA_CATALOG){
      const txt=materiaText(m.id,locale);
      expect(txt.name.trim(),`${locale}/${m.id}`).not.toBe('');
      expect(txt.description.trim(),`${locale}/${m.id}`).not.toBe('');
    }
    for(const a of CRAWL_ARCHETYPES){
      const txt=archetypeText(a.id,locale);
      expect(txt.name.trim(),`${locale}/${a.id}`).not.toBe('');
      expect(txt.description.trim(),`${locale}/${a.id}`).not.toBe('');
    }
    for(const ev of CRAWL_EVENT_IDS){
      const txt=crawlEventText(ev,locale);
      expect(txt.title.trim(),`${locale}/${ev}`).not.toBe('');
      expect(txt.choices[0].trim(),`${locale}/${ev}[0]`).not.toBe('');
      expect(txt.choices[1].trim(),`${locale}/${ev}[1]`).not.toBe('');
    }
  }
});
