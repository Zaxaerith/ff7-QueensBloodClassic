import {expect,test} from 'vitest';
import {
  emptyTrophyStore,TROPHY_CATALOG,
  type TrophyStore,
} from '../src/achievements.js';
import {emptyArenaLedger,type ArenaLedger} from '../src/arena-draft.js';
import {SHADOWBLOOD_QUEEN_ID} from '../src/boss-challengers.js';
import {chainDeck,starterDeck,summonDeck} from '../src/cards.js';
import {challengers} from '../src/challengers.js';
import {
  emptyDailyStore,generateDailyChallenge,recordDailyAttempt,
} from '../src/daily-challenge.js';
import {goldSaucerChallenges} from '../src/gold-saucer-catalog.js';
import {
  computeHunterAnalytics,formatHunterProfileCard,
  type AnalyticsMatchRecord,
} from '../src/player-analytics.js';
import {
  emptyProgress,recordCarnivalClear,recordChallengerResult,
  recordGoldSaucerWin,recordSurvivalRun,recordTournamentRun,
} from '../src/progress.js';
import {puzzleCatalog} from '../src/puzzle-catalog.js';
import {emptyCrawlLedger,MATERIA_CATALOG,type CrawlLedger} from '../src/roguelike.js';

test('empty fresh player profile computes cleanly with zero NaN or divide-by-zero values',()=>{
  const stats=computeHunterAnalytics({
    records:[],
    progress:emptyProgress(),
    trophies:emptyTrophyStore(),
    crawlLedger:emptyCrawlLedger(),
    arenaLedger:emptyArenaLedger(),
    dailyStore:emptyDailyStore(),
    unlockedAppearances:0,
    totalAppearances:16,
  });

  expect(stats.combat).toEqual({
    totalMatches:0,
    wins:0,
    losses:0,
    draws:0,
    winRatePercent:0,
    avgPlayerScore:0,
    bestScore:0,
    bestMargin:0,
    bestWinStreak:0,
    currentWinStreak:0,
  });
  expect(stats.recentForm).toEqual([]);
  expect(stats.deckStats).toEqual([]);
  expect(stats.topCards).toEqual([]);
  expect(stats.mastery.overallCompletionPercent).toBe(0);
  expect(stats.mastery.worldChallengers).toEqual({defeated:0,total:33});
  expect(stats.mastery.carnival).toEqual({cleared:0,total:22});
  expect(stats.mastery.trophies).toEqual({unlocked:0,total:40,platinumUnlocked:false});
  expect(stats.mastery.crawl.totalRelics).toBe(30);
  expect(stats.mastery.arena.maxWins).toBe(7);
});

test('rich multi-mode profile aggregates streaks, deck leaderboard, signature aces, and 100% completion accurately',()=>{
  // Build 14 archived matches (newest-first): leading streak = 2, best streak = 3!
  const records:AnalyticsMatchRecord[]=[
    {id:'m14',deckName:'Summon Blitz',scores:[36,12],deck:summonDeck}, // win (streak 1)
    {id:'m13',deckName:'Summon Blitz',scores:[28,16],deck:summonDeck}, // win (streak 2)
    {id:'m12',deckName:'Classic',scores:[14,14],deck:starterDeck},     // draw (breaks current streak)
    {id:'m11',deckName:'Chain Control',scores:[24,10],deck:chainDeck}, // win (run 1)
    {id:'m10',deckName:'Chain Control',scores:[22,12],deck:chainDeck}, // win (run 2)
    {id:'m9',deckName:'Chain Control',scores:[30,18],deck:chainDeck},  // win (run 3 -> bestStreak 3!)
    {id:'m8',deckName:'Classic',scores:[10,20],deck:starterDeck},      // loss
    {id:'m7',deckName:'Summon Blitz',scores:[26,14],deck:summonDeck},  // win
    {id:'m6',deckName:'Classic',scores:[20,10],deck:starterDeck},      // win
    {id:'m5',deckName:'Classic',scores:[12,18],deck:starterDeck},      // loss
    {id:'m4',deckName:'Deck D',scores:[20,10],deck:starterDeck},       // win
    {id:'m3',deckName:'Deck E',scores:[20,10],deck:starterDeck},       // win
    {id:'m2',deckName:'Deck F',scores:[20,10],deck:starterDeck},       // win
    {id:'m1',deckName:'Deck G',scores:[10,20],deck:starterDeck},       // loss
  ];

  // Max out all campaign & mode progress -> 100% overall completion!
  let progress=emptyProgress();
  for(const npc of challengers)progress=recordChallengerResult(progress,npc.id,'hard',26,10,0);
  progress=recordChallengerResult(progress,SHADOWBLOOD_QUEEN_ID,'hard',35,18,0);
  progress=recordTournamentRun(progress,{wins:6,championshipWon:true,exhibitionCleared:true});
  for(const p of puzzleCatalog)progress=recordCarnivalClear(progress,p.id,20,8);
  for(const g of goldSaucerChallenges)progress=recordGoldSaucerWin(progress,g.id,24,10);
  progress=recordSurvivalRun(progress,'survival-nightmare','cleared-gold',110,5);

  const trophies:TrophyStore={
    version:1,
    unlocked:Object.fromEntries(TROPHY_CATALOG.map(t=>[t.id,{unlockedAt:'2026-12-06T00:00:00.000Z'}])),
  };

  const crawlLedger:CrawlLedger={
    runsStarted:3,
    runsCleared:2,
    bestHeatCleared:3,
    bestActReached:6,
    bestEndlessDepth:3,
    relicsUnlocked:MATERIA_CATALOG.map(m=>m.id),
    history:[],
  };

  const arenaLedger:ArenaLedger={
    runsCompleted:4,
    totalWins:22,
    bestWins:7,
    sevenWinCrowns:2,
    history:[],
  };

  let dailyStore=emptyDailyStore();
  dailyStore=recordDailyAttempt(dailyStore,generateDailyChallenge('2026-12-04'),{winner:0,scores:[34,10],usedLoaner:true}).store;
  dailyStore=recordDailyAttempt(dailyStore,generateDailyChallenge('2026-12-05'),{winner:0,scores:[32,12],usedLoaner:true}).store;
  dailyStore=recordDailyAttempt(dailyStore,generateDailyChallenge('2026-12-06'),{winner:0,scores:[30,10],usedLoaner:true}).store;

  const stats=computeHunterAnalytics({
    records,
    progress,
    trophies,
    crawlLedger,
    arenaLedger,
    dailyStore,
    unlockedAppearances:16,
    totalAppearances:16,
  });

  // Combat totals
  expect(stats.combat.totalMatches).toBe(14);
  expect(stats.combat.wins).toBe(10);
  expect(stats.combat.losses).toBe(3);
  expect(stats.combat.draws).toBe(1);
  expect(stats.combat.winRatePercent).toBe(71.4);
  expect(stats.combat.bestScore).toBe(36);
  expect(stats.combat.bestMargin).toBe(24);
  expect(stats.combat.currentWinStreak).toBe(2);
  expect(stats.combat.bestWinStreak).toBe(3);

  // Recent form capped at 12
  expect(stats.recentForm).toHaveLength(12);
  expect(stats.recentForm[0]).toEqual({
    outcome:'win',playerScore:36,opponentScore:12,margin:24,deckName:'Summon Blitz',
  });

  // Deck leaderboard capped at 6, sorted by games desc then winRate desc
  expect(stats.deckStats).toHaveLength(6);
  expect(stats.deckStats[0].deckName).toBe('Classic');
  expect(stats.deckStats[0].games).toBe(4);
  expect(stats.deckStats[1].deckName).toBe('Summon Blitz');
  expect(stats.deckStats[1].winRatePercent).toBe(100);
  expect(stats.deckStats[2].deckName).toBe('Chain Control');
  expect(stats.deckStats[2].winRatePercent).toBe(100);

  // Signature aces: #1 Security Officer and #8 Grasslands Wolf appear in all 14 matches!
  expect(stats.topCards).toHaveLength(6);
  expect(stats.topCards[0].appearances).toBe(14);
  expect([1,8,13]).toContain(stats.topCards[0].cardId);

  // Mastery & 100% overall completion
  expect(stats.mastery.overallCompletionPercent).toBe(100);
  expect(stats.mastery.bloodRank.rank).toBe(12);
  expect(stats.mastery.shadowbloodQueenDefeated).toBe(true);
  expect(stats.mastery.survivalGoldMedals).toBe(1);
  expect(stats.mastery.crawl.bestEndlessDepth).toBe(3);
  expect(stats.mastery.arena.sevenWinCrowns).toBe(2);
  expect(stats.mastery.daily.bestStreak).toBe(3);
  expect(stats.mastery.trophies.platinumUnlocked).toBe(true);
  expect(stats.mastery.career).toEqual({unlocked:145,total:145});

  // Shareable Hunter Profile Card across zh-CN, zh-TW, ja, en, and fallback locale (fr -> en)
  const cardEn=formatHunterProfileCard(stats,'en');
  const cardZh=formatHunterProfileCard(stats,'zh-CN');
  const cardTw=formatHunterProfileCard(stats,'zh-TW');
  const cardJa=formatHunterProfileCard(stats,'ja');
  const cardFr=formatHunterProfileCard(stats,'fr');

  expect(cardEn).toContain('Rank: 12/12 · Blood Grandmaster');
  expect(cardEn).toContain('40/40 💎');
  expect(cardEn).toContain('33/33');
  expect(cardEn).toContain('22/22');
  expect(cardEn).toContain('Endless Depth 3');
  expect(cardEn).toContain('Arena Crowns 2');
  expect(cardEn).toContain('Overall Completion 100%');
  expect(cardFr).toBe(cardEn);

  expect(cardZh).toContain('血之猎手档案');
  expect(cardZh).toContain('40/40 💎');
  expect(cardTw).toContain('血之獵手檔案');
  expect(cardJa).toContain('バトラー戦績カード');
});
