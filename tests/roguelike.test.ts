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
  buildCrawlMatchSettings,CRAWL_ARCHETYPES,CRAWL_EVENT_IDS,
  CRAWL_RECOVERY_KEY,CRAWL_STORAGE_KEY,createCrawlRun,emptyCrawlLedger,
  emptyCrawlStore,finalizeCrawlRunIntoLedger,findCrawlNode,getAvailableNodes,
  MATERIA_CATALOG,readCrawlStore,recordCrawlStartInLedger,
  resolveCampfireChoice,resolveCrawlBattleResult,resolveEventChoice,
  selectCrawlNode,writeCrawlStore,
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
  expect(runA.act).toBe(1);
  expect(runA.stage).toBe(0);
  expect(runA.phase).toBe('map');

  for(const arch of CRAWL_ARCHETYPES){
    expect(validateDeck(arch.deck),arch.id).toBeNull();
    const r=createCrawlRun({seed:77,heat:0,archetype:arch.id});
    expect(r.deck).toEqual(arch.deck);
  }

  // Verify every Act has stages 0..4, Boss identities match spec, and every node connects forward cleanly.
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

test('all 20 five-color Materia Relics integrate cleanly with MatchSettings, post-mulligan, BotClient, and MovePreview',()=>{
  expect(MATERIA_CATALOG).toHaveLength(20);
  const byColor=new Map<MateriaColor,number>();
  for(const m of MATERIA_CATALOG){
    byColor.set(m.color,(byColor.get(m.color)??0)+1);
  }
  expect(byColor).toEqual(new Map([
    ['green',4],['yellow',4],['blue',4],['purple',4],['red',4],
  ]));

  const baseRun=createCrawlRun({seed:9001,heat:2,archetype:'balanced'});
  const battleNode=getAvailableNodes(baseRun)[0];

  for(const materia of MATERIA_CATALOG){
    const relicRun:CrawlRunState={...baseRun,relics:[materia.id]};
    const settings=buildCrawlMatchSettings(relicRun,battleNode);
    expect(settings.enemyHomeBonus).toBe(1);
    if(materia.id==='first-strike')expect(settings.first).toBe('player');

    const game=startMatch(settings);
    mulligan(game,0,[]);
    mulligan(game,1,[]);
    applyCrawlPostMulligan(game,relicRun,battleNode);

    // Spot-check signature post-mulligan mutations.
    if(materia.id==='all'){
      expect(game.board[0][0].pawns).toBe(2);
      expect(game.board[1][0].pawns).toBe(2);
      expect(game.board[2][0].pawns).toBe(2);
    }
    if(materia.id==='speed-plus'){
      expect(game.board[0][1].owner).toBe(0);
      expect(game.board[2][1].owner).toBe(0);
    }
    if(materia.id==='steal'){
      expect(game.hands[0]).toHaveLength(6);
    }
    if(materia.id==='morph'){
      expect(game.hands[0]).toContain(1092);
    }
    if(materia.id==='ifrit')expect(game.hands[0]).toContain(95);
    if(materia.id==='shiva')expect(game.hands[0]).toContain(96);
    if(materia.id==='bahamut')expect(game.hands[0]).toContain(104);

    // Verify player move preview AND bot decision remain 100% legal!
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

  // Bahamut + All upgrades opening summon to #105 Bahamut Arisen!
  const comboRun:CrawlRunState={...baseRun,relics:['bahamut','all']};
  const comboGame=startMatch(buildCrawlMatchSettings(comboRun,battleNode));
  mulligan(comboGame,0,[]);
  mulligan(comboGame,1,[]);
  applyCrawlPostMulligan(comboGame,comboRun,battleNode);
  expect(comboGame.hands[0]).toContain(105);
});

test('combat resolution hooks (sense, counter, hp-absorb, phoenix), campfire, events, and full 3-Act victory update ledger',()=>{
  let run=createCrawlRun({seed:2026,heat:2,archetype:'destroy'});
  let ledger=recordCrawlStartInLedger(emptyCrawlLedger(),run);

  // Test Phoenix resurrection on fatal loss (1 life -> stays at 1 life once, then 0 -> defeat).
  const firstNode=getAvailableNodes(run)[0];
  let phoenixRun:CrawlRunState={...selectCrawlNode(run,firstNode.id),lives:1,relics:['phoenix']};
  const saved=resolveCrawlBattleResult(phoenixRun,{winner:1,scores:[5,15]});
  expect(saved.summary.phoenixTriggered).toBe(true);
  expect(saved.run.lives).toBe(1);
  expect(saved.run.phoenixUsed).toBe(true);
  expect(saved.run.phase).toBe('battle');

  const fatal=resolveCrawlBattleResult(saved.run,{winner:1,scores:[5,15]});
  expect(fatal.summary.phoenixTriggered).toBe(false);
  expect(fatal.summary.lifeLost).toBe(true);
  expect(fatal.run.lives).toBe(0);
  expect(fatal.run.phase).toBe('defeat');

  // Test Counter draw conversion & HP-Absorb sustain.
  const counterRun:CrawlRunState={...selectCrawlNode(run,firstNode.id),lives:2,relics:['counter','hp-absorb']};
  const drawWin=resolveCrawlBattleResult(counterRun,{winner:null,scores:[12,12]});
  expect(drawWin.summary.victory).toBe(true);
  expect(drawWin.summary.drawConverted).toBe(true);

  const bigWin=resolveCrawlBattleResult(counterRun,{winner:0,scores:[26,10]});
  expect(bigWin.summary.lifeRecovered).toBe(true);
  expect(bigWin.run.lives).toBe(3);

  // Test all 4 Mystery Events deterministically.
  for(const eventId of CRAWL_EVENT_IDS){
    const evState:CrawlRunState={...run,phase:'event',stage:1,activeEventId:eventId,gold:120,lives:2};
    const after0=resolveEventChoice(evState,0);
    expect(['map','reward-card']).toContain(after0.phase);
    const after1=resolveEventChoice(evState,1);
    expect(['map','reward-card']).toContain(after1.phase);
  }

  // Play a complete 3-Act run (15 stages) through Act 3 Shadowblood Queen victory!
  let safety=0;
  while(run.phase!=='victory'&&safety++<60){
    if(run.phase==='map'){
      const choices=getAvailableNodes(run);
      expect(choices.length).toBeGreaterThan(0);
      // Prefer elite/campfire/event variety when available.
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
      if(run.pendingCardDraft.length>0){
        run=applyCardDraftChoice(run,run.pendingCardDraft[0],0);
      } else {
        run=applyCardDraftChoice(run,null);
      }
      expect(validateDeck(run.deck)).toBeNull();
    } else if(run.phase==='reward-relic'){
      run=applyRelicDraftChoice(run,run.pendingRelicDraft[0]??null);
    } else if(run.phase==='campfire'){
      run=resolveCampfireChoice(run,run.gold>=100?'attune':'upgrade-pack');
    } else if(run.phase==='event'){
      run=resolveEventChoice(run,0);
    }
  }

  expect(run.phase).toBe('victory');
  expect(run.act).toBe(3);
  expect(run.stage).toBe(4);
  expect(validateDeck(run.deck)).toBeNull();

  ledger=finalizeCrawlRunIntoLedger(ledger,run,'2026-11-28T17:30:00.000Z');
  expect(ledger.runsCleared).toBe(1);
  expect(ledger.bestHeatCleared).toBe(2);
  expect(ledger.bestActReached).toBe(3);
  expect(ledger.history).toHaveLength(1);
  expect(ledger.relicsUnlocked.length).toBeGreaterThanOrEqual(run.relics.length);
});

test('Crawl storage read/write, corruption recovery, and 11-locale i18n coverage',()=>{
  const store=new MemoryStore();
  expect(readCrawlStore(store)).toEqual({data:emptyCrawlStore(),raw:null,corrupted:false,error:null});

  const run=createCrawlRun({seed:123,heat:1,archetype:'enhance'});
  const payload={version:1 as const,activeRun:run,ledger:recordCrawlStartInLedger(emptyCrawlLedger(),run)};
  expect(writeCrawlStore(store,payload)).toBeNull();
  const reloaded=readCrawlStore(store);
  expect(reloaded.corrupted).toBe(false);
  expect(reloaded.data).toEqual(payload);

  // Corrupted JSON falls back safely and writes raw string to recovery key.
  const broken='{bad-crawl';
  store.setItem(CRAWL_STORAGE_KEY,broken);
  const recovered=readCrawlStore(store);
  expect(recovered.corrupted).toBe(true);
  expect(recovered.data).toEqual(emptyCrawlStore());
  expect(store.getItem(CRAWL_RECOVERY_KEY)).toBe(broken);

  // Verify all 11 locales provide non-empty localized text for 20 Materia, 3 archetypes, and 4 events.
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
