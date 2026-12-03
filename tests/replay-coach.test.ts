import {test,expect} from 'vitest';
import {createPosition,pass,exportReplay,legalMoves,type Player} from '../src/engine.js';
import {ReplayTimeline} from '../src/match-archive.js';
import {historicalDecision} from '../src/replay-analysis.js';
import {scanReplayCoach} from '../src/replay-coach.js';

const fixture=()=>createPosition({turn:0,hands:[[20,7],[]],board:[{owner:0,row:0,col:0,pawns:1},{owner:1,row:0,col:1,cardId:7}]});

test('early PASS is detected as a top turning point with a legal better move',()=>{
  const game=fixture();pass(game,0);pass(game,1);
  const timeline=new ReplayTimeline(exportReplay(game));
  const report=scanReplayCoach(timeline,{difficulty:'normal'});
  expect(report.scannedMoves).toBe(1);
  expect(report.moments.length).toBeGreaterThanOrEqual(1);
  const m=report.moments[0];
  expect(m.swingDelta).toBeGreaterThan(0);expect(m.swingDelta).toBeGreaterThanOrEqual(1.5);
  expect(m.step).toBe(1);expect(m.actualAction.type).toBe('pass');
  const {view,actual}=historicalDecision(timeline,m.step);
  expect(m.actualAction).toEqual(actual);
  expect(m.bestAction).not.toEqual(m.actualAction);
  const legal=legalMoves(createPosition({turn:0,hands:[[20,7],[]],board:[{owner:0,row:0,col:0,pawns:1},{owner:1,row:0,col:1,cardId:7}]}),0 as Player);
  expect(m.bestAction.type).toBe('play');
  if(m.bestAction.type==='play'){
    const b=m.bestAction;
    expect(legal.some(a=>a.handIndex===b.handIndex&&a.row===b.row&&a.col===b.col)).toBe(true);
    expect(m.bestCardId).toBe(view.hand[b.handIndex]);
  }
  expect(m.bestScore-m.actualScore).toBeCloseTo(m.swingDelta,1);
  expect(m.lostLaneCount).toBeGreaterThanOrEqual(0);
  expect(report.accuracyPercent).toBeLessThan(100);
});

test('short match scan is bounded, in range and fast',()=>{
  const game=fixture();pass(game,0);pass(game,1);
  const timeline=new ReplayTimeline(exportReplay(game));
  const t0=performance.now();
  const report=scanReplayCoach(timeline,{player:1,difficulty:'hard'});
  const both=scanReplayCoach(timeline);
  expect(performance.now()-t0).toBeLessThan(500);
  for(const r of [report,both]){
    expect(r.moments.length).toBeLessThanOrEqual(3);
    expect(r.accuracyPercent).toBeGreaterThanOrEqual(0);expect(r.accuracyPercent).toBeLessThanOrEqual(100);
  }
  expect(scanReplayCoach(timeline)).toEqual(both);
});
