import type {BotAction} from './bot.js';
import type {ReplayTimeline} from './match-archive.js';
import {actionKey,analyzeDecision,historicalDecision,type ActionStudy} from './replay-analysis.js';

export type CoachMomentGrade='blunder'|'inaccuracy'|'turning-point';
export interface CoachTurningPoint {
  step:number;turnNumber:number;grade:CoachMomentGrade;
  actualAction:BotAction;actualCardId:number|null;actualScore:number;
  bestAction:BotAction;bestCardId:number|null;bestScore:number;
  swingDelta:number;lostLaneCount:number;hints:readonly string[];
}
export interface ReplayCoachReport {
  scannedMoves:number;completeMoves:number;accuracyPercent:number;
  moments:readonly CoachTurningPoint[];truncated:boolean;
}
export interface ReplayCoachOptions {player?:0|1;difficulty?:'normal'|'hard';maxNodesPerMove?:number;maxMoments?:number;}

const MIN_SWING=1.5,BLUNDER_SWING=6,INACCURACY_SWING=3;
const round1=(n:number)=>Math.round(n*10)/10;
const grade=(swing:number):CoachMomentGrade=>swing>=BLUNDER_SWING?'blunder':swing>=INACCURACY_SWING?'inaccuracy':'turning-point';
const lanes=(s:ActionStudy,player:0|1)=>{
  const rows=s.preview?.result.rows??[];
  return rows.map(r=>r[player]>r[1-player]);
};

/** Pure bounded scan of every move by one player. Only BotView-bounded
 * historicalDecision/analyzeDecision are used: no hidden hand or future draw. */
export function scanReplayCoach(timeline:ReplayTimeline,options:ReplayCoachOptions={}):ReplayCoachReport {
  const player=options.player??0,difficulty=options.difficulty??'normal';
  const maxNodes=Math.min(512,Math.max(1,Math.floor(options.maxNodesPerMove??96)));
  const maxMoments=Math.min(3,Math.max(1,Math.floor(options.maxMoments??3)));
  let scanned=0,complete=0,quality=0,truncated=false;
  const found:CoachTurningPoint[]=[];
  for(let step=1;step<=timeline.length;step++){
    const command=timeline.replay.commands[step-1];
    if(command.player!==player||(command.type!=='play'&&command.type!=='pass'))continue;
    scanned++;
    let analysis;
    try{
      const {view,actual}=historicalDecision(timeline,step);
      analysis=analyzeDecision(view,actual,{difficulty,maxNodes});
      const best=analysis.recommended,actualStudy=analysis.actual;
      if(analysis.status!=='complete'||!best||actualStudy.score===null||best.score===null){truncated=true;continue;}
      complete++;
      const same=actionKey(best.action,view)===actionKey(actual,view);
      const swing=same?0:Math.max(0,round1(best.score-actualStudy.score));
      quality+=Math.max(0,100-swing*8);
      if(same||swing<MIN_SWING)continue;
      const a=lanes(actualStudy,player),b=lanes(best,player);
      found.push({
        step,turnNumber:scanned,grade:grade(swing),
        actualAction:structuredClone(actual),actualCardId:actualStudy.cardId,actualScore:actualStudy.score,
        bestAction:structuredClone(best.action),bestCardId:best.cardId,bestScore:best.score,
        swingDelta:swing,lostLaneCount:b.filter((won,i)=>won&&!a[i]).length,hints:[...analysis.hints]
      });
    }catch{truncated=true;}
  }
  found.sort((x,y)=>y.swingDelta-x.swingDelta||x.step-y.step);
  const accuracyPercent=complete?Math.min(100,Math.max(0,round1(quality/complete))):100;
  return {scannedMoves:scanned,completeMoves:complete,accuracyPercent,moments:found.slice(0,maxMoments),truncated};
}
