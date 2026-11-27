import {byId} from './cards.js';
import {
  COLS,createPosition,legalMoves,pass,play,ROWS,scoreBreakdown,TURN_DRAW_RULES_VERSION,
  type Game,type PositionTile,
} from './engine.js';
import type {CarnivalPuzzle} from './puzzle-catalog.js';
import type {PuzzleDefinition} from './puzzle-data.js';

const PUZZLE_CODE_PREFIX='QBP1-';
const PUZZLE_CODE_PATTERN=/^QBP1-([0-9A-V]+)-([0-9A-Z]{2})$/;
const BINARY_VERSION=1;
const CHECKSUM_MOD=36*36;
const BASE32_ALPHABET='0123456789ABCDEFGHIJKLMNOPQRSTUV';
const BASE32_VALUES:ReadonlyMap<string,number>=new Map(
  [...BASE32_ALPHABET].map((ch,idx)=>[ch,idx]),
);

const DEFAULT_CUSTOM_TITLE='Custom Puzzle';
const MAX_TITLE_CHARS=28;
const MIN_HAND_SIZE=1;
const MAX_HAND_SIZE=7;
const MAX_BOARD_TILES=ROWS*COLS;
const MAX_CARD_ID_UINT16=0xffff;

const textEncoder=new TextEncoder();
const textDecoder=new TextDecoder('utf-8',{fatal:true});

export interface CustomBoardTile {
  readonly row:number;
  readonly col:number;
  readonly owner:0|1;
  readonly pawns?:1|2|3;
  readonly cardId?:number;
}

export interface CustomPuzzleSpec {
  readonly title:string;
  readonly hand:readonly number[];
  readonly board:readonly CustomBoardTile[];
}

export type DecodePuzzleResult=
  | {readonly ok:true;readonly spec:CustomPuzzleSpec;readonly puzzle:CarnivalPuzzle}
  | {readonly ok:false;readonly reason:string};

export interface PuzzleWinningMove {
  readonly handIndex:number;
  readonly cardId:number;
  readonly row:number;
  readonly col:number;
}

export interface PuzzleSolvabilityResult {
  readonly solvable:boolean;
  readonly winningMoves?:readonly PuzzleWinningMove[];
  readonly finalScores?:[number,number];
  readonly exploredStates:number;
}

function puzzleCodeChecksum(body:string):string {
  let hash=2166136261;
  for(let i=0;i<body.length;i++){
    hash^=body.charCodeAt(i);
    hash=Math.imul(hash,16777619);
  }
  return ((hash>>>0)%CHECKSUM_MOD).toString(36).toUpperCase().padStart(2,'0');
}

function encodeBase32Hex(bytes:Uint8Array):string {
  let out='';
  let buffer=0;
  let bits=0;
  for(const byte of bytes){
    buffer=(buffer<<8)|byte;
    bits+=8;
    while(bits>=5){
      bits-=5;
      out+=BASE32_ALPHABET[(buffer>>>bits)&0x1f];
    }
  }
  if(bits>0){
    out+=BASE32_ALPHABET[(buffer<<(5-bits))&0x1f];
  }
  return out;
}

function decodeBase32Hex(encoded:string):Uint8Array|null {
  const rem=encoded.length%8;
  if(rem===1||rem===3||rem===6)return null;
  const bytes:number[]=[];
  let buffer=0;
  let bits=0;
  for(let i=0;i<encoded.length;i++){
    const value=BASE32_VALUES.get(encoded[i]);
    if(value===undefined)return null;
    buffer=(buffer<<5)|value;
    bits+=5;
    if(bits>=8){
      bits-=8;
      bytes.push((buffer>>>bits)&0xff);
      buffer&=(1<<bits)-1;
    }
  }
  // Any leftover padding bits must be zero.
  if(bits>0&&buffer!==0)return null;
  return Uint8Array.from(bytes);
}

function validateAndNormalizeSpec(
  spec:CustomPuzzleSpec,
):{readonly ok:true;readonly normalized:CustomPuzzleSpec}|{readonly ok:false;readonly reason:string} {
  if(!spec||typeof spec!=='object'){
    return {ok:false,reason:'Puzzle specification must be an object'};
  }
  if(typeof spec.title!=='string'){
    return {ok:false,reason:'Puzzle title must be a string'};
  }
  const trimmed=spec.title.trim();
  const title=trimmed.length===0?DEFAULT_CUSTOM_TITLE:trimmed;
  if([...title].length>MAX_TITLE_CHARS){
    return {ok:false,reason:`Puzzle title exceeds ${MAX_TITLE_CHARS} characters`};
  }
  const titleBytes=textEncoder.encode(title);
  if(titleBytes.length>255){
    return {ok:false,reason:'Puzzle title UTF-8 length exceeds binary limit'};
  }

  if(!Array.isArray(spec.hand)||spec.hand.length<MIN_HAND_SIZE||spec.hand.length>MAX_HAND_SIZE){
    return {ok:false,reason:`Puzzle hand must contain ${MIN_HAND_SIZE}..${MAX_HAND_SIZE} cards`};
  }
  const hand:number[]=[];
  for(const id of spec.hand){
    if(!Number.isInteger(id)||id<1||id>MAX_CARD_ID_UINT16||!byId.has(id)){
      return {ok:false,reason:`Invalid hand card ID #${id}`};
    }
    hand.push(id);
  }

  if(!Array.isArray(spec.board)||spec.board.length>MAX_BOARD_TILES){
    return {ok:false,reason:`Puzzle board must contain 0..${MAX_BOARD_TILES} tiles`};
  }

  const seenCoords=new Set<number>();
  const board:CustomBoardTile[]=[];
  let cardTiles=0;
  let alliedCards=0;

  for(const tile of spec.board){
    if(!tile||typeof tile!=='object'){
      return {ok:false,reason:'Board tile must be an object'};
    }
    const {row,col,owner,pawns,cardId}=tile;
    if(!Number.isInteger(row)||row<0||row>=ROWS||!Number.isInteger(col)||col<0||col>=COLS){
      return {ok:false,reason:`Board coordinates out of bounds (${row},${col})`};
    }
    if(owner!==0&&owner!==1){
      return {ok:false,reason:`Invalid tile owner at (${row},${col})`};
    }
    const pos=row*COLS+col;
    if(seenCoords.has(pos)){
      return {ok:false,reason:`Duplicate board coordinate (${row},${col})`};
    }
    seenCoords.add(pos);

    const hasPawns=pawns!==undefined;
    const hasCard=cardId!==undefined;
    if(hasPawns===hasCard){
      return {ok:false,reason:`Tile (${row},${col}) must specify either pawns or cardId`};
    }
    if(hasPawns){
      if(pawns!==1&&pawns!==2&&pawns!==3){
        return {ok:false,reason:`Invalid pawn rank ${pawns} at (${row},${col})`};
      }
      board.push({row,col,owner,pawns});
    } else {
      if(!Number.isInteger(cardId)||cardId!<1||cardId!>MAX_CARD_ID_UINT16||!byId.has(cardId!)){
        return {ok:false,reason:`Invalid board card ID #${cardId} at (${row},${col})`};
      }
      cardTiles++;
      if(owner===0)alliedCards++;
      board.push({row,col,owner,cardId:cardId!});
    }
  }

  // Must leave at least one non-card cell or an allied replacement target.
  if(cardTiles>=MAX_BOARD_TILES&&alliedCards===0){
    return {ok:false,reason:'Board must have at least one empty cell or allied replace target'};
  }

  board.sort((a,b)=>(a.row*COLS+a.col)-(b.row*COLS+b.col));
  return {ok:true,normalized:{title,hand,board}};
}

/** Convert a validated CustomPuzzleSpec into a CarnivalPuzzle ready for PuzzleSession. */
export function specToCarnivalPuzzle(spec:CustomPuzzleSpec):CarnivalPuzzle<'cc-custom'> {
  const checked=validateAndNormalizeSpec(spec);
  if(!checked.ok)throw new Error(checked.reason);
  const {title,hand,board}=checked.normalized;
  const positionBoard:PositionTile[]=board.map(tile=>
    tile.cardId!==undefined
      ?{row:tile.row,col:tile.col,owner:tile.owner,cardId:tile.cardId}
      :{row:tile.row,col:tile.col,owner:tile.owner,pawns:tile.pawns!},
  );
  return {
    id:'cc-custom',
    englishTitle:title,
    originalRewardCardId:null,
    revision:1,
    chapter:12,
    category:'skill-drill',
    titleKey:'puzzle.cc-custom.title',
    rulesVersion:TURN_DRAW_RULES_VERSION,
    actionMode:'fixed-hand-solo',
    winCondition:'score-win',
    initial:{
      seed:1,
      hands:[[...hand],[]],
      board:positionBoard,
    },
    evidence:{
      initial:{
        status:'classic-candidate',
        sources:[],
        note:'User-authored custom Card Carnival puzzle.',
      },
    },
  };
}

/** Encode a CustomPuzzleSpec into a compact, case-insensitive QBP1-...-XX share code. */
export function encodePuzzleCode(spec:CustomPuzzleSpec):string {
  const checked=validateAndNormalizeSpec(spec);
  if(!checked.ok)throw new Error(checked.reason);
  const {title,hand,board}=checked.normalized;
  const titleBytes=textEncoder.encode(title);

  const bytes:number[]=[BINARY_VERSION,titleBytes.length,...titleBytes,hand.length];
  for(const id of hand){
    bytes.push((id>>>8)&0xff,id&0xff);
  }
  bytes.push(board.length);
  for(const tile of board){
    const pos=tile.row*COLS+tile.col;
    const ownerBit=(tile.owner&1)<<4;
    if(tile.cardId!==undefined){
      bytes.push(pos|ownerBit|0x20,(tile.cardId>>>8)&0xff,tile.cardId&0xff);
    } else {
      bytes.push(pos|ownerBit|((tile.pawns!&0x03)<<6));
    }
  }

  const payload=encodeBase32Hex(Uint8Array.from(bytes));
  const body=`${PUZZLE_CODE_PREFIX}${payload}`;
  return `${body}-${puzzleCodeChecksum(body)}`;
}

/** Decode and strictly validate a QBP1 puzzle share code (case & whitespace tolerant). */
export function decodePuzzleCode(raw:string):DecodePuzzleResult {
  if(typeof raw!=='string')return {ok:false,reason:'Puzzle code must be a string'};
  const normalized=raw.trim().replace(/\s+/g,'').toUpperCase();
  if(!normalized)return {ok:false,reason:'Empty puzzle code'};
  if(!normalized.startsWith(PUZZLE_CODE_PREFIX)){
    return {ok:false,reason:'Invalid prefix: expected QBP1-'};
  }
  const match=PUZZLE_CODE_PATTERN.exec(normalized);
  if(!match)return {ok:false,reason:'Invalid puzzle code format'};

  const [,payload,checksum]=match;
  const expected=puzzleCodeChecksum(`${PUZZLE_CODE_PREFIX}${payload}`);
  if(checksum!==expected)return {ok:false,reason:'Puzzle code checksum mismatch'};

  const bytes=decodeBase32Hex(payload);
  if(!bytes||bytes.length<4)return {ok:false,reason:'Corrupted puzzle code payload'};

  let cursor=0;
  const version=bytes[cursor++];
  if(version!==BINARY_VERSION)return {ok:false,reason:`Unsupported puzzle code version ${version}`};

  const titleLen=bytes[cursor++];
  if(titleLen<1||cursor+titleLen>=bytes.length){
    return {ok:false,reason:'Truncated puzzle title payload'};
  }
  let title:string;
  try{
    title=textDecoder.decode(bytes.subarray(cursor,cursor+titleLen));
  }catch{
    return {ok:false,reason:'Invalid UTF-8 puzzle title'};
  }
  cursor+=titleLen;

  if(cursor>=bytes.length)return {ok:false,reason:'Truncated puzzle hand payload'};
  const handLen=bytes[cursor++];
  if(handLen<MIN_HAND_SIZE||handLen>MAX_HAND_SIZE||cursor+handLen*2>=bytes.length){
    return {ok:false,reason:'Invalid or truncated puzzle hand length'};
  }
  const hand:number[]=[];
  for(let i=0;i<handLen;i++){
    const id=(bytes[cursor]<<8)|bytes[cursor+1];
    cursor+=2;
    hand.push(id);
  }

  const boardLen=bytes[cursor++];
  if(boardLen>MAX_BOARD_TILES){
    return {ok:false,reason:`Board tile count ${boardLen} exceeds ${MAX_BOARD_TILES}`};
  }
  const board:CustomBoardTile[]=[];
  for(let i=0;i<boardLen;i++){
    if(cursor>=bytes.length)return {ok:false,reason:'Truncated board tile payload'};
    const meta=bytes[cursor++];
    const pos=meta&0x0f;
    const owner=((meta>>>4)&1) as 0|1;
    const isCard=((meta>>>5)&1)===1;
    const rank=(meta>>>6)&0x03;
    if(pos>=MAX_BOARD_TILES)return {ok:false,reason:`Invalid encoded tile position ${pos}`};
    const row=Math.floor(pos/COLS);
    const col=pos%COLS;
    if(isCard){
      if(rank!==0||cursor+2>bytes.length)return {ok:false,reason:'Truncated card tile payload'};
      const cardId=(bytes[cursor]<<8)|bytes[cursor+1];
      cursor+=2;
      board.push({row,col,owner,cardId});
    } else {
      if(rank<1||rank>3)return {ok:false,reason:`Invalid encoded pawn rank ${rank}`};
      board.push({row,col,owner,pawns:rank as 1|2|3});
    }
  }

  if(cursor!==bytes.length){
    return {ok:false,reason:'Unexpected trailing bytes in puzzle payload'};
  }

  const checked=validateAndNormalizeSpec({title,hand,board});
  if(!checked.ok)return checked;
  return {
    ok:true,
    spec:checked.normalized,
    puzzle:specToCarnivalPuzzle(checked.normalized),
  };
}

function isPuzzleDefinition(value:CustomPuzzleSpec|PuzzleDefinition):value is PuzzleDefinition {
  return 'initial' in value&&'actionMode' in value;
}

function cloneSearchGame(game:Game):Game {
  const cloned=structuredClone(game);
  // Strip append-only logs during search to keep state cloning fast and compact.
  cloned.events=[];
  cloned.history=[];
  cloned.replay.commands=[];
  return cloned;
}

function stateKey(game:Game):string {
  const handKey=[...game.hands[0]].sort((a,b)=>a-b).join(',');
  let boardKey='';
  for(let r=0;r<ROWS;r++){
    for(let c=0;c<COLS;c++){
      const tile=game.board[r][c];
      const bonus=tile.tileBonus?`b${tile.tileBonus}`:'';
      if(tile.card){
        const k=tile.card;
        const th=k.thresholds?.length?`t${k.thresholds.join('.')}`:'';
        boardKey+=`|C${k.owner}:${k.id}:${k.permanentDelta}:${k.power}:${k.enhancedOnce?1:0}${k.enfeebledOnce?1:0}${th}${bonus}`;
      } else if(tile.owner!==null&&tile.pawns>0){
        boardKey+=`|P${tile.owner}:${tile.pawns}${bonus}`;
      } else if(bonus){
        boardKey+=`|E${bonus}`;
      } else {
        boardKey+='|.';
      }
    }
  }
  return `${handKey}#${boardKey}`;
}

/** Bounded memoized DFS solver for fixed-hand-solo Card Carnival puzzles. */
export function verifyPuzzleSolvable(
  specOrPuzzle:CustomPuzzleSpec|PuzzleDefinition,
  maxStates=4000,
):PuzzleSolvabilityResult {
  const definition=isPuzzleDefinition(specOrPuzzle)
    ?specOrPuzzle
    :specToCarnivalPuzzle(specOrPuzzle);
  const budget=Number.isFinite(maxStates)?Math.max(0,Math.trunc(maxStates)):4000;
  if(budget===0)return {solvable:false,exploredStates:0};

  const root=cloneSearchGame(createPosition(definition.initial,definition.rulesVersion));
  const visited=new Set<string>();
  const path:PuzzleWinningMove[]=[];
  let exploredStates=0;
  let winningMoves:PuzzleWinningMove[]|undefined;
  let finalScores:[number,number]|undefined;

  const dfs=(game:Game):boolean=>{
    if(exploredStates>=budget)return false;
    const key=stateKey(game);
    if(visited.has(key))return false;
    visited.add(key);
    exploredStates++;

    const currentScore=scoreBreakdown(game);
    if(currentScore.winner===0){
      winningMoves=[...path];
      finalScores=[currentScore.scores[0],currentScore.scores[1]];
      return true;
    }

    if(game.phase==='finished'||game.hands[0].length===0)return false;

    const rawMoves=legalMoves(game,0);
    if(rawMoves.length===0)return false;

    // Deduplicate identical cardId -> (row, col) branches when hand holds multiple copies.
    const seenMove=new Set<string>();
    const candidates:Array<{
      move:PuzzleWinningMove;
      next:Game;
      win:boolean;
      heuristic:number;
    }>=[];

    for(const m of rawMoves){
      const cardId=game.hands[0][m.handIndex];
      const sig=`${cardId}@${m.row},${m.col}`;
      if(seenMove.has(sig))continue;
      seenMove.add(sig);

      const next=cloneSearchGame(game);
      try{
        play(next,0,m.handIndex,m.row,m.col);
        if(next.phase!=='finished')pass(next,1);
      }catch{
        continue;
      }

      const nextScore=scoreBreakdown(next);
      const win=nextScore.winner===0;
      const move:PuzzleWinningMove={handIndex:m.handIndex,cardId,row:m.row,col:m.col};
      if(win){
        if(exploredStates<budget){
          exploredStates++;
          winningMoves=[...path,move];
          finalScores=[nextScore.scores[0],nextScore.scores[1]];
          return true;
        }
        return false;
      }

      const margin=nextScore.scores[0]-nextScore.scores[1];
      const handBonus=next.hands[0].length*1.5;
      candidates.push({move,next,win,heuristic:margin+handBonus});
    }

    candidates.sort((a,b)=>b.heuristic-a.heuristic);

    for(const item of candidates){
      if(exploredStates>=budget)break;
      path.push(item.move);
      const found=dfs(item.next);
      path.pop();
      if(found)return true;
    }
    return false;
  };

  const solvable=dfs(root);
  if(solvable&&winningMoves&&finalScores){
    return {solvable:true,winningMoves,finalScores,exploredStates};
  }
  return {solvable:false,exploredStates};
}
