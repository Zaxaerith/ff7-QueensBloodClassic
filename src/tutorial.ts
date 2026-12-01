import {
  createPosition,legalMoves,pass,play,scoreBreakdown,TURN_DRAW_RULES_VERSION,
  type Game,type PositionTile,type Tile,
} from './engine.js';
import type {StoragePort} from './ui-data.js';

export const TUTORIAL_STORAGE_KEY='qbclassic.tutorial.v1';
export const TUTORIAL_RECOVERY_KEY=`${TUTORIAL_STORAGE_KEY}.recovery`;
const MAX_TUTORIAL_BYTES=16_000;

export type LessonId='territory-ranks'|'lane-scoring'|'combo-replace';

export const TUTORIAL_LESSON_IDS:readonly LessonId[]=[
  'territory-ranks',
  'lane-scoring',
  'combo-replace',
];

export interface TutorialExpectedMove {
  readonly handIndex:number;
  readonly row:number;
  readonly col:number;
}

export interface TutorialStep {
  readonly index:number;
  readonly expectedMove:TutorialExpectedMove;
}

export interface TutorialLesson {
  readonly id:LessonId;
  readonly initialHand:readonly number[];
  readonly initialBoard:readonly PositionTile[];
  readonly steps:readonly TutorialStep[];
}

export interface TutorialSnapshot {
  readonly lessonId:LessonId;
  readonly stepIndex:number;
  readonly totalSteps:number;
  readonly currentStep:TutorialStep|null;
  readonly completed:boolean;
  readonly board:Tile[][];
  readonly hand:number[];
  readonly score:ReturnType<typeof scoreBreakdown>;
}

export interface TutorialMoveOutcome {
  readonly ok:boolean;
  readonly reason?:'wrong-move'|'finished';
  readonly snapshot:TutorialSnapshot;
}

export interface TutorialStore {
  version:1;
  completedLessons:LessonId[];
  graduated:boolean;
}

export interface TutorialReadResult {
  data:TutorialStore;
  raw:string|null;
  corrupted:boolean;
  error:string|null;
}

export const TUTORIAL_LESSONS:readonly TutorialLesson[]=[
  // Lesson 1: Claiming neutral tiles & stacking Rank 1 -> Rank 2 to deploy a Rank-2 card.
  {
    id:'territory-ranks',
    initialHand:[1,11],
    initialBoard:[
      {row:0,col:0,owner:0,pawns:1},
      {row:1,col:0,owner:0,pawns:1},
      {row:0,col:4,owner:1,cardId:7},
      {row:1,col:4,owner:1,cardId:1},
    ],
    steps:[
      {index:0,expectedMove:{handIndex:0,row:1,col:0}},
      {index:1,expectedMove:{handIndex:0,row:0,col:0}},
    ],
  },
  // Lesson 2: Winner-Takes-All Lane Scoring — concede enemy's heavy Row A (6) to sweep Rows B & C (4 + 3 = 7).
  {
    id:'lane-scoring',
    initialHand:[11,14],
    initialBoard:[
      {row:0,col:0,owner:0,pawns:2},
      {row:1,col:0,owner:0,pawns:2},
      {row:2,col:0,owner:0,pawns:2},
      {row:0,col:3,owner:1,cardId:1},
      {row:0,col:4,owner:1,cardId:21},
      {row:1,col:4,owner:1,cardId:2},
      {row:2,col:4,owner:1,cardId:7},
    ],
    steps:[
      {index:0,expectedMove:{handIndex:0,row:1,col:0}},
      {index:1,expectedMove:{handIndex:0,row:2,col:0}},
    ],
  },
  // Lesson 3: Enfeeble-to-Zero Destruction (#20 Archdragon) + Enhance Aura (#13 Crab) + Replacement Finisher (#59 Griffon) -> 11:10 win!
  {
    id:'combo-replace',
    initialHand:[20,13,59],
    initialBoard:[
      {row:1,col:1,owner:0,pawns:1},
      {row:2,col:0,owner:0,cardId:11},
      {row:2,col:1,owner:0,pawns:1},
      {row:0,col:3,owner:1,cardId:21},
      {row:0,col:4,owner:1,cardId:21},
      {row:1,col:2,owner:1,cardId:2},
      {row:1,col:4,owner:1,cardId:11},
    ],
    steps:[
      {index:0,expectedMove:{handIndex:0,row:1,col:1}},
      {index:1,expectedMove:{handIndex:0,row:2,col:1}},
      {index:2,expectedMove:{handIndex:0,row:2,col:0}},
    ],
  },
];

export function findTutorialLesson(id:LessonId):TutorialLesson {
  const found=TUTORIAL_LESSONS.find(l=>l.id===id);
  if(!found)throw new Error(`Unknown tutorial lesson: ${id}`);
  return found;
}

export function isLessonId(value:unknown):value is LessonId {
  return value==='territory-ranks'||value==='lane-scoring'||value==='combo-replace';
}

export class TutorialSession {
  readonly #lesson:TutorialLesson;
  readonly #initial:Game;
  #game:Game;
  #stepIndex=0;

  constructor(lessonId:LessonId) {
    this.#lesson=findTutorialLesson(lessonId);
    this.#initial=createPosition({
      seed:1,
      phase:'playing',
      turn:0,
      passes:0,
      hands:[[...this.#lesson.initialHand],[]],
      decks:[[],[]],
      board:structuredClone([...this.#lesson.initialBoard]),
    },TURN_DRAW_RULES_VERSION);
    this.#game=structuredClone(this.#initial);
  }

  expectedMove():TutorialExpectedMove|null {
    return this.#lesson.steps[this.#stepIndex]?.expectedMove??null;
  }

  legalMoves():ReturnType<typeof legalMoves> {
    return legalMoves(this.#game,0);
  }

  snapshot():TutorialSnapshot {
    const score=scoreBreakdown(this.#game);
    const completed=this.#stepIndex>=this.#lesson.steps.length&&score.winner===0;
    return structuredClone({
      lessonId:this.#lesson.id,
      stepIndex:this.#stepIndex,
      totalSteps:this.#lesson.steps.length,
      currentStep:this.#lesson.steps[this.#stepIndex]??null,
      completed,
      board:this.#game.board,
      hand:this.#game.hands[0],
      score,
    });
  }

  playMove(handIndex:number,row:number,col:number):TutorialMoveOutcome {
    const step=this.#lesson.steps[this.#stepIndex];
    if(!step||this.#game.phase==='finished'){
      return {ok:false,reason:'finished',snapshot:this.snapshot()};
    }
    const exp=step.expectedMove;
    if(handIndex!==exp.handIndex||row!==exp.row||col!==exp.col){
      return {ok:false,reason:'wrong-move',snapshot:this.snapshot()};
    }

    const next=structuredClone(this.#game);
    play(next,0,handIndex,row,col);
    pass(next,1);
    this.#stepIndex+=1;
    if(this.#stepIndex>=this.#lesson.steps.length&&next.phase!=='finished'){
      pass(next,0);
      if((next.phase as Game['phase'])!=='finished')pass(next,1);
    }
    this.#game=next;
    return {ok:true,snapshot:this.snapshot()};
  }

  retry():TutorialSnapshot {
    this.#game=structuredClone(this.#initial);
    this.#stepIndex=0;
    return this.snapshot();
  }
}

export function emptyTutorialStore():TutorialStore {
  return {version:1,completedLessons:[],graduated:false};
}

export function markLessonCompleted(store:TutorialStore,lessonId:LessonId):TutorialStore {
  const set=new Set<LessonId>(store.completedLessons);
  set.add(lessonId);
  const completedLessons=TUTORIAL_LESSON_IDS.filter(id=>set.has(id));
  return {
    version:1,
    completedLessons,
    graduated:completedLessons.length===TUTORIAL_LESSON_IDS.length,
  };
}

// --- Safe Local Storage Persistence ---

const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);

function sanitizeTutorialStore(parsed:unknown):TutorialStore|null {
  if(!isObject(parsed)||parsed.version!==1||!Array.isArray(parsed.completedLessons))return null;
  const set=new Set<LessonId>(parsed.completedLessons.filter(isLessonId));
  const completedLessons=TUTORIAL_LESSON_IDS.filter(id=>set.has(id));
  return {
    version:1,
    completedLessons,
    graduated:completedLessons.length===TUTORIAL_LESSON_IDS.length,
  };
}

function tryBackupCorrupted(storage:StoragePort,raw:string):void {
  try{storage.setItem(TUTORIAL_RECOVERY_KEY,raw);}catch{/* Never throw during recovery backup. */}
}

export function readTutorialStore(storage:StoragePort|null):TutorialReadResult {
  if(!storage)return {data:emptyTutorialStore(),raw:null,corrupted:false,error:'Tutorial storage unavailable'};
  let raw:string|null=null;
  try{
    raw=storage.getItem(TUTORIAL_STORAGE_KEY);
  }catch{
    return {data:emptyTutorialStore(),raw:null,corrupted:false,error:'Tutorial storage read failed'};
  }
  if(raw===null||raw==='')return {data:emptyTutorialStore(),raw:null,corrupted:false,error:null};
  if(raw.length>MAX_TUTORIAL_BYTES){
    tryBackupCorrupted(storage,raw);
    return {data:emptyTutorialStore(),raw,corrupted:true,error:'Tutorial payload exceeds size limit'};
  }
  try{
    const parsed:unknown=JSON.parse(raw);
    const sanitized=sanitizeTutorialStore(parsed);
    if(!sanitized){
      tryBackupCorrupted(storage,raw);
      return {data:emptyTutorialStore(),raw,corrupted:true,error:'Invalid tutorial storage version or format'};
    }
    return {data:sanitized,raw,corrupted:false,error:null};
  }catch{
    tryBackupCorrupted(storage,raw);
    return {data:emptyTutorialStore(),raw,corrupted:true,error:'Corrupted tutorial JSON'};
  }
}

export function writeTutorialStore(
  storage:StoragePort|null,
  next:TutorialStore,
  backupRaw?:string|null,
):string|null {
  if(!storage)return 'Tutorial storage unavailable';
  try{
    const sanitized=sanitizeTutorialStore(next);
    if(!sanitized)return 'Invalid tutorial payload';
    const serialized=JSON.stringify(sanitized);
    if(serialized.length>MAX_TUTORIAL_BYTES)return 'Tutorial payload exceeds size limit';
    if(backupRaw)storage.setItem(TUTORIAL_RECOVERY_KEY,backupRaw);
    storage.setItem(TUTORIAL_STORAGE_KEY,serialized);
    return null;
  }catch{
    return 'Tutorial storage write failed';
  }
}
