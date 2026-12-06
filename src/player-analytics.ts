import {trophySummary,type TrophyStore} from './achievements.js';
import {ARENA_MAX_WINS,type ArenaLedger} from './arena-draft.js';
import {SHADOWBLOOD_QUEEN_ID} from './boss-challengers.js';
import type {BotDifficulty} from './bot.js';
import {byId} from './cards.js';
import {computeCareerCollection} from './career.js';
import {challengers} from './challengers.js';
import {dailySummary,type DailyStore} from './daily-challenge.js';
import {goldSaucerChallenges} from './gold-saucer-catalog.js';
import type {Locale} from './i18n/locales.js';
import {computeBloodRank,emptyProgress,type PlayerProgress} from './progress.js';
import {puzzleCatalog} from './puzzle-catalog.js';
import {MATERIA_CATALOG,type CrawlLedger} from './roguelike.js';

export interface AnalyticsMatchRecord {
  readonly id:string;
  readonly date?:string;
  readonly deckName:string;
  readonly difficulty?:BotDifficulty;
  readonly seed?:number;
  readonly scores:readonly [number,number];
  readonly deck?:readonly number[];
}

export interface HunterAnalyticsInput {
  readonly records:readonly AnalyticsMatchRecord[];
  readonly deckLookup?:(recordId:string)=>readonly number[]|undefined;
  readonly progress:PlayerProgress;
  readonly trophies:TrophyStore;
  readonly crawlLedger:CrawlLedger;
  readonly arenaLedger:ArenaLedger;
  readonly dailyStore:DailyStore;
  readonly unlockedAppearances:number;
  readonly totalAppearances:number;
}

export type MatchOutcomeLabel='win'|'loss'|'draw';

export interface CombatTotals {
  readonly totalMatches:number;
  readonly wins:number;
  readonly losses:number;
  readonly draws:number;
  readonly winRatePercent:number;
  readonly avgPlayerScore:number;
  readonly bestScore:number;
  readonly bestMargin:number;
  readonly bestWinStreak:number;
  readonly currentWinStreak:number;
}

export interface RecentFormEntry {
  readonly outcome:MatchOutcomeLabel;
  readonly playerScore:number;
  readonly opponentScore:number;
  readonly margin:number;
  readonly deckName:string;
}

export interface DeckStatEntry {
  readonly deckName:string;
  readonly games:number;
  readonly wins:number;
  readonly losses:number;
  readonly draws:number;
  readonly winRatePercent:number;
  readonly avgScore:number;
}

export interface SignatureCardStat {
  readonly cardId:number;
  readonly appearances:number;
  readonly winRatePercent:number;
}

export interface MasterySnapshot {
  readonly bloodRank:{
    readonly rank:number;
    readonly maxRank:number;
    readonly key:string;
    readonly title:string;
    readonly points:number;
  };
  readonly worldChallengers:{readonly defeated:number;readonly total:number};
  readonly shadowbloodQueenDefeated:boolean;
  readonly cruiseChampionships:number;
  readonly cruiseExhibitionCleared:boolean;
  readonly carnival:{readonly cleared:number;readonly total:number};
  readonly goldSaucer:{readonly cleared:number;readonly total:number};
  readonly survivalGoldMedals:number;
  readonly crawl:{
    readonly runsCleared:number;
    readonly bestHeat:number;
    readonly bestEndlessDepth:number;
    readonly relicsDiscovered:number;
    readonly totalRelics:number;
  };
  readonly arena:{
    readonly runsCompleted:number;
    readonly bestWins:number;
    readonly maxWins:number;
    readonly sevenWinCrowns:number;
  };
  readonly daily:{
    readonly totalCleared:number;
    readonly goldCount:number;
    readonly bestStreak:number;
    readonly currentStreak:number;
  };
  readonly trophies:{
    readonly unlocked:number;
    readonly total:number;
    readonly platinumUnlocked:boolean;
  };
  readonly career:{readonly unlocked:number;readonly total:number};
  readonly appearances:{readonly unlocked:number;readonly total:number};
  readonly overallCompletionPercent:number;
}

export interface HunterAnalytics {
  readonly combat:CombatTotals;
  readonly recentForm:readonly RecentFormEntry[];
  readonly deckStats:readonly DeckStatEntry[];
  readonly topCards:readonly SignatureCardStat[];
  readonly mastery:MasterySnapshot;
}

const RECENT_FORM_LIMIT=12;
const LEADERBOARD_LIMIT=6;
const TOP_CARDS_LIMIT=6;
const STARTER_CAREER_UNIQUE=computeCareerCollection(emptyProgress()).unlockedUnique;

function round1(value:number):number {
  if(!Number.isFinite(value))return 0;
  return Math.round(value*10)/10;
}

function clamp01(value:number):number {
  if(!Number.isFinite(value))return 0;
  return Math.max(0,Math.min(1,value));
}

function outcomeOf(scores:readonly [number,number]):MatchOutcomeLabel {
  if(scores[0]>scores[1])return 'win';
  if(scores[0]<scores[1])return 'loss';
  return 'draw';
}

/** Pure, zero-side-effect Blood Hunter Analytics aggregator across all game modes. */
export function computeHunterAnalytics(input:HunterAnalyticsInput):HunterAnalytics {
  const {
    records,deckLookup,progress,trophies,crawlLedger,arenaLedger,dailyStore,
  }=input;

  let wins=0;
  let losses=0;
  let draws=0;
  let scoreSum=0;
  let bestScore=0;
  let bestMargin=0;
  let bestWinStreak=0;
  let runningStreak=0;
  let currentWinStreak=0;
  let currentStreakBroken=false;

  const recentForm:RecentFormEntry[]=[];
  const deckMap=new Map<string,{games:number;wins:number;losses:number;draws:number;scoreSum:number}>();
  const cardMap=new Map<number,{appearances:number;wins:number}>();

  for(let i=0;i<records.length;i++){
    const rec=records[i];
    const p0=Math.max(0,Number.isFinite(rec.scores[0])?Math.trunc(rec.scores[0]):0);
    const p1=Math.max(0,Number.isFinite(rec.scores[1])?Math.trunc(rec.scores[1]):0);
    const result=outcomeOf([p0,p1]);
    const margin=p0-p1;
    const deckName=rec.deckName.trim()||'Classic';

    scoreSum+=p0;
    if(p0>bestScore)bestScore=p0;
    if(result==='win'){
      wins++;
      if(margin>bestMargin)bestMargin=margin;
      runningStreak++;
      if(runningStreak>bestWinStreak)bestWinStreak=runningStreak;
      if(!currentStreakBroken)currentWinStreak++;
    } else {
      if(result==='loss')losses++;
      else draws++;
      runningStreak=0;
      currentStreakBroken=true;
    }

    if(recentForm.length<RECENT_FORM_LIMIT){
      recentForm.push({
        outcome:result,
        playerScore:p0,
        opponentScore:p1,
        margin,
        deckName,
      });
    }

    const dEntry=deckMap.get(deckName)??{games:0,wins:0,losses:0,draws:0,scoreSum:0};
    dEntry.games++;
    dEntry.scoreSum+=p0;
    if(result==='win')dEntry.wins++;
    else if(result==='loss')dEntry.losses++;
    else dEntry.draws++;
    deckMap.set(deckName,dEntry);

    const deckCards=rec.deck??deckLookup?.(rec.id);
    if(Array.isArray(deckCards)&&deckCards.length>0){
      const uniqueIds=new Set<number>();
      for(const id of deckCards){
        if(!Number.isInteger(id)||id<1||id>145)continue;
        if(byId.get(id)?.rarity==='token')continue;
        uniqueIds.add(id);
      }
      for(const cardId of uniqueIds){
        const cEntry=cardMap.get(cardId)??{appearances:0,wins:0};
        cEntry.appearances++;
        if(result==='win')cEntry.wins++;
        cardMap.set(cardId,cEntry);
      }
    }
  }

  const totalMatches=records.length;
  const combat:CombatTotals={
    totalMatches,
    wins,
    losses,
    draws,
    winRatePercent:totalMatches>0?round1((wins/totalMatches)*100):0,
    avgPlayerScore:totalMatches>0?round1(scoreSum/totalMatches):0,
    bestScore,
    bestMargin,
    bestWinStreak,
    currentWinStreak,
  };

  const deckStats:DeckStatEntry[]=[...deckMap.entries()]
    .map(([deckName,d])=>({
      deckName,
      games:d.games,
      wins:d.wins,
      losses:d.losses,
      draws:d.draws,
      winRatePercent:d.games>0?round1((d.wins/d.games)*100):0,
      avgScore:d.games>0?round1(d.scoreSum/d.games):0,
    }))
    .sort((a,b)=>
      b.games-a.games
      ||b.winRatePercent-a.winRatePercent
      ||b.avgScore-a.avgScore
      ||a.deckName.localeCompare(b.deckName),
    )
    .slice(0,LEADERBOARD_LIMIT);

  const topCards:SignatureCardStat[]=[...cardMap.entries()]
    .map(([cardId,c])=>({
      cardId,
      appearances:c.appearances,
      winRatePercent:c.appearances>0?round1((c.wins/c.appearances)*100):0,
    }))
    .sort((a,b)=>
      b.appearances-a.appearances
      ||b.winRatePercent-a.winRatePercent
      ||a.cardId-b.cardId,
    )
    .slice(0,TOP_CARDS_LIMIT);

  // All-Mode Mastery Snapshot
  const blood=computeBloodRank(progress);
  const worldDefeated=challengers.filter(c=>(progress.challengers[c.id]?.wins??0)>0).length;
  const shadowbloodQueenDefeated=(progress.challengers[SHADOWBLOOD_QUEEN_ID]?.wins??0)>0;
  const cruiseChampionships=progress.tournament?.championships??0;
  const cruiseExhibitionCleared=Boolean(progress.tournament?.exhibitionCleared);
  const carnivalCleared=puzzleCatalog.filter(p=>progress.carnival[p.id]?.cleared===true).length;
  const goldSaucerCleared=goldSaucerChallenges.filter(g=>(progress.goldSaucer[g.id]?.wins??0)>0).length;
  const survivalGoldMedals=Object.values(progress.survival)
    .filter(row=>row?.bestRank==='gold')
    .length;

  const tSum=trophySummary(trophies);
  const career=computeCareerCollection(progress);
  const daily=dailySummary(dailyStore);

  const totalAppearances=Math.max(0,Math.trunc(input.totalAppearances));
  const unlockedAppearances=totalAppearances>0
    ?Math.max(0,Math.min(totalAppearances,Math.trunc(input.unlockedAppearances)))
    :0;

  const careerEarnable=Math.max(1,career.totalUnique-STARTER_CAREER_UNIQUE);
  const careerRatio=clamp01((career.unlockedUnique-STARTER_CAREER_UNIQUE)/careerEarnable);

  const completionPillars:number[]=[
    clamp01(worldDefeated/challengers.length),
    shadowbloodQueenDefeated?1:0,
    cruiseChampionships>0?1:0,
    clamp01(carnivalCleared/puzzleCatalog.length),
    clamp01(goldSaucerCleared/goldSaucerChallenges.length),
    clamp01(tSum.unlockedCount/tSum.totalCount),
    careerRatio,
    crawlLedger.runsCleared>0?1:0,
    clamp01(crawlLedger.relicsUnlocked.length/MATERIA_CATALOG.length),
    clamp01(arenaLedger.bestWins/ARENA_MAX_WINS),
  ];
  if(totalAppearances>0){
    completionPillars.push(clamp01(unlockedAppearances/totalAppearances));
  }
  const overallCompletionPercent=round1(
    (completionPillars.reduce((sum,v)=>sum+v,0)/completionPillars.length)*100,
  );

  const mastery:MasterySnapshot={
    bloodRank:{
      rank:blood.rank,
      maxRank:blood.maxRank,
      key:blood.key,
      title:blood.title,
      points:blood.points,
    },
    worldChallengers:{defeated:worldDefeated,total:challengers.length},
    shadowbloodQueenDefeated,
    cruiseChampionships,
    cruiseExhibitionCleared,
    carnival:{cleared:carnivalCleared,total:puzzleCatalog.length},
    goldSaucer:{cleared:goldSaucerCleared,total:goldSaucerChallenges.length},
    survivalGoldMedals,
    crawl:{
      runsCleared:crawlLedger.runsCleared,
      bestHeat:crawlLedger.bestHeatCleared,
      bestEndlessDepth:crawlLedger.bestEndlessDepth??0,
      relicsDiscovered:crawlLedger.relicsUnlocked.length,
      totalRelics:MATERIA_CATALOG.length,
    },
    arena:{
      runsCompleted:arenaLedger.runsCompleted,
      bestWins:arenaLedger.bestWins,
      maxWins:ARENA_MAX_WINS,
      sevenWinCrowns:arenaLedger.sevenWinCrowns,
    },
    daily:{
      totalCleared:daily.totalCleared,
      goldCount:daily.goldCount,
      bestStreak:daily.bestStreak,
      currentStreak:daily.currentStreak,
    },
    trophies:{
      unlocked:tSum.unlockedCount,
      total:tSum.totalCount,
      platinumUnlocked:tSum.platinumUnlocked,
    },
    career:{unlocked:career.unlockedUnique,total:career.totalUnique},
    appearances:{unlocked:unlockedAppearances,total:totalAppearances},
    overallCompletionPercent,
  };

  return {combat,recentForm,deckStats,topCards,mastery};
}

type ProfileLocale='zh-CN'|'zh-TW'|'ja'|'en';

function resolveProfileLocale(locale:Locale|string):ProfileLocale {
  if(locale==='zh-CN'||locale==='zh-TW'||locale==='ja'||locale==='en')return locale;
  return 'en';
}

/** Format a compact, multi-line copyable Blood Hunter Profile Card for sharing. */
export function formatHunterProfileCard(
  stats:HunterAnalytics,
  locale:Locale|string='en',
):string {
  const loc=resolveProfileLocale(locale);
  const {combat,mastery}=stats;
  const platBadge=mastery.trophies.platinumUnlocked?' 💎':'';
  const recordText=`${combat.wins}W-${combat.losses}L-${combat.draws}D (${combat.winRatePercent}%)`;

  if(loc==='zh-CN'){
    return [
      `=== 女王之血 Classic · 血之猎手档案 ===`,
      `段位：Rank ${mastery.bloodRank.rank}/${mastery.bloodRank.maxRank} · ${mastery.bloodRank.title}`,
      `战绩：${recordText} ｜ 最高分 ${combat.bestScore} ｜ 最高连胜 ${combat.bestWinStreak}`,
      `奖杯：${mastery.trophies.unlocked}/${mastery.trophies.total}${platBadge} ｜ 世界巡礼 ${mastery.worldChallengers.defeated}/${mastery.worldChallengers.total} ｜ 嘉年华 ${mastery.carnival.cleared}/${mastery.carnival.total}`,
      `魔晄远征：通关 ${mastery.crawl.runsCleared} 次（无尽最深 ${mastery.crawl.bestEndlessDepth} 层）｜ 竞技场皇冠 ${mastery.arena.sevenWinCrowns}（最佳 ${mastery.arena.bestWins}/${mastery.arena.maxWins} 胜）`,
      `每日试炼：最长连胜 ${mastery.daily.bestStreak} 天（金牌 ${mastery.daily.goldCount}）｜ 综合完成度 ${mastery.overallCompletionPercent}%`,
    ].join('\n');
  }

  if(loc==='zh-TW'){
    return [
      `=== 女王之血 Classic · 血之獵手檔案 ===`,
      `段位：Rank ${mastery.bloodRank.rank}/${mastery.bloodRank.maxRank} · ${mastery.bloodRank.title}`,
      `戰績：${recordText} ｜ 最高分 ${combat.bestScore} ｜ 最高連勝 ${combat.bestWinStreak}`,
      `獎盃：${mastery.trophies.unlocked}/${mastery.trophies.total}${platBadge} ｜ 世界巡禮 ${mastery.worldChallengers.defeated}/${mastery.worldChallengers.total} ｜ 嘉年華 ${mastery.carnival.cleared}/${mastery.carnival.total}`,
      `魔晄遠征：通關 ${mastery.crawl.runsCleared} 次（無盡最深 ${mastery.crawl.bestEndlessDepth} 層）｜ 競技場皇冠 ${mastery.arena.sevenWinCrowns}（最佳 ${mastery.arena.bestWins}/${mastery.arena.maxWins} 勝）`,
      `每日試煉：最長連勝 ${mastery.daily.bestStreak} 天（金牌 ${mastery.daily.goldCount}）｜ 綜合完成度 ${mastery.overallCompletionPercent}%`,
    ].join('\n');
  }

  if(loc==='ja'){
    return [
      `=== クイーンズ・ブラッド Classic · バトラー戦績カード ===`,
      `ランク：Rank ${mastery.bloodRank.rank}/${mastery.bloodRank.maxRank} · ${mastery.bloodRank.title}`,
      `戦績：${recordText} ｜ 最高点 ${combat.bestScore} ｜ 最大連勝 ${combat.bestWinStreak}`,
      `トロフィー：${mastery.trophies.unlocked}/${mastery.trophies.total}${platBadge} ｜ ワールド ${mastery.worldChallengers.defeated}/${mastery.worldChallengers.total} ｜ カーニバル ${mastery.carnival.cleared}/${mastery.carnival.total}`,
      `魔晄遠征：踏破 ${mastery.crawl.runsCleared} 回（エンドレス深度 ${mastery.crawl.bestEndlessDepth}）｜ アリーナ王冠 ${mastery.arena.sevenWinCrowns}（最高 ${mastery.arena.bestWins}/${mastery.arena.maxWins} 勝）`,
      `デイリー：最長連勝 ${mastery.daily.bestStreak} 日（金 ${mastery.daily.goldCount}）｜ 総合達成率 ${mastery.overallCompletionPercent}%`,
    ].join('\n');
  }

  return [
    `=== Queen's Blood Classic · Blood Hunter Profile ===`,
    `Rank: ${mastery.bloodRank.rank}/${mastery.bloodRank.maxRank} · ${mastery.bloodRank.title}`,
    `Record: ${recordText} | Best Score ${combat.bestScore} | Best Streak ${combat.bestWinStreak}`,
    `Trophies: ${mastery.trophies.unlocked}/${mastery.trophies.total}${platBadge} | World ${mastery.worldChallengers.defeated}/${mastery.worldChallengers.total} | Carnival ${mastery.carnival.cleared}/${mastery.carnival.total}`,
    `Blood Crawl: ${mastery.crawl.runsCleared} Clears (Endless Depth ${mastery.crawl.bestEndlessDepth}) | Arena Crowns ${mastery.arena.sevenWinCrowns} (Best ${mastery.arena.bestWins}/${mastery.arena.maxWins})`,
    `Daily Trial: Best Streak ${mastery.daily.bestStreak} (Gold ${mastery.daily.goldCount}) | Overall Completion ${mastery.overallCompletionPercent}%`,
  ].join('\n');
}
