import {expect,test} from 'vitest';
import {puzzleCatalog} from '../src/puzzle-catalog.js';
import {
  decodePuzzleCode,encodePuzzleCode,specToCarnivalPuzzle,verifyPuzzleSolvable,
  type CustomPuzzleSpec,
} from '../src/puzzle-code.js';
import {PuzzleSession} from '../src/puzzle-session.js';

const sampleSpec:CustomPuzzleSpec={
  title:'一击必杀残局',
  hand:[20,14,1010],
  board:[
    {row:1,col:1,owner:0,pawns:1},
    {row:2,col:0,owner:0,pawns:2},
    {row:1,col:2,owner:1,cardId:1},
    {row:0,col:4,owner:1,cardId:7},
  ],
};

test('QBP1 puzzle code round-trips Unicode/CJK titles, tokens, and board state with case & whitespace tolerance',()=>{
  const code=encodePuzzleCode(sampleSpec);
  expect(code).toMatch(/^QBP1-[0-9A-V]+-[0-9A-Z]{2}$/);

  const decoded=decodePuzzleCode(code);
  expect(decoded.ok).toBe(true);
  if(!decoded.ok)return;

  // Board is canonically sorted by row*5 + col.
  const expectedBoard=[...sampleSpec.board].sort((a,b)=>(a.row*5+a.col)-(b.row*5+b.col));
  expect(decoded.spec).toEqual({
    title:'一击必杀残局',
    hand:[20,14,1010],
    board:expectedBoard,
  });
  expect(decoded.puzzle.id).toBe('cc-custom');
  expect(decoded.puzzle.englishTitle).toBe('一击必杀残局');

  // Lowercase + spaces/newlines decode identically.
  const messy=`  ${code.slice(0,10).toLowerCase()} \n ${code.slice(10).toLowerCase()}  `;
  const decodedMessy=decodePuzzleCode(messy);
  expect(decodedMessy).toEqual(decoded);

  // Decoded puzzle mounts directly into PuzzleSession.
  const session=new PuzzleSession(decoded.puzzle);
  expect(session.snapshot().hand).toEqual([20,14,1010]);
  expect(session.moves().length).toBeGreaterThan(0);
});

test('blank title defaults to Custom Puzzle and invalid specs or tampered codes are rejected cleanly',()=>{
  const defaultCode=encodePuzzleCode({
    title:'   ',
    hand:[1],
    board:[{row:0,col:0,owner:0,pawns:1}],
  });
  const decodedDefault=decodePuzzleCode(defaultCode);
  expect(decodedDefault.ok).toBe(true);
  if(decodedDefault.ok)expect(decodedDefault.spec.title).toBe('Custom Puzzle');

  // Checksum tamper detection (flip a character in payload).
  const validCode=encodePuzzleCode(sampleSpec);
  const idx=6;
  const tamperedChar=validCode[idx]==='A'?'B':'A';
  const tampered=validCode.slice(0,idx)+tamperedChar+validCode.slice(idx+1);
  const tamperedRes=decodePuzzleCode(tampered);
  expect(tamperedRes.ok).toBe(false);
  if(!tamperedRes.ok)expect(tamperedRes.reason).toMatch(/checksum/i);

  // Prefix / format / empty checks.
  expect(decodePuzzleCode('').ok).toBe(false);
  expect(decodePuzzleCode('QBC1-010101010101010101010101010101-AA').ok).toBe(false);
  expect(decodePuzzleCode('QBP1-ZZZZ-00').ok).toBe(false);

  // Encode validation rejections: out-of-bounds coords, duplicate coords, unknown card, title > 28 chars, full enemy board.
  expect(()=>encodePuzzleCode({...sampleSpec,title:'a'.repeat(29)})).toThrow();
  expect(()=>encodePuzzleCode({...sampleSpec,hand:[]})).toThrow();
  expect(()=>encodePuzzleCode({...sampleSpec,hand:[1,1,1,1,1,1,1,1]})).toThrow();
  expect(()=>encodePuzzleCode({...sampleSpec,hand:[9999]})).toThrow();
  expect(()=>encodePuzzleCode({
    title:'Bad Coords',
    hand:[1],
    board:[{row:3,col:0,owner:0,pawns:1}],
  })).toThrow();
  expect(()=>encodePuzzleCode({
    title:'Duplicate Coords',
    hand:[1],
    board:[
      {row:0,col:0,owner:0,pawns:1},
      {row:0,col:0,owner:1,cardId:1},
    ],
  })).toThrow();
  expect(()=>encodePuzzleCode({
    title:'Both Pawns And Card',
    hand:[1],
    board:[{row:0,col:0,owner:0,pawns:1,cardId:1}],
  })).toThrow();
  expect(()=>encodePuzzleCode({
    title:'All Enemy Full',
    hand:[51],
    board:Array.from({length:15},(_,i)=>({
      row:Math.floor(i/5),col:i%5,owner:1 as const,cardId:1,
    })),
  })).toThrow();
});

test('verifyPuzzleSolvable finds verifiable winning lines on custom puzzles and rejects impossible boards',()=>{
  // Custom 1-move Archdragon destroy win: #020 Archdragon @ B2 destroys enemy #001 @ B3 and wins 3:2.
  const solvableRes=verifyPuzzleSolvable(sampleSpec);
  expect(solvableRes.solvable).toBe(true);
  expect(solvableRes.exploredStates).toBeGreaterThan(0);
  expect(solvableRes.winningMoves).toBeDefined();
  expect(solvableRes.finalScores![0]).toBeGreaterThan(solvableRes.finalScores![1]);

  // Replay the returned winningMoves in PuzzleSession to verify 100% engine truth!
  const session=new PuzzleSession(specToCarnivalPuzzle(sampleSpec));
  for(const move of solvableRes.winningMoves!){
    session.play(move);
  }
  const finished=session.finish();
  expect(finished.result?.status).toBe('passed');
  expect(finished.result?.scores).toEqual(solvableRes.finalScores);

  // Impossible board: player has only #001 (power 1) on A1 vs enemy #114 Mythril Golem (power 8) on A5.
  const impossible:CustomPuzzleSpec={
    title:'Impossible Wall',
    hand:[1],
    board:[
      {row:0,col:0,owner:0,pawns:1},
      {row:0,col:4,owner:1,cardId:114},
    ],
  };
  const impossibleRes=verifyPuzzleSolvable(impossible);
  expect(impossibleRes.solvable).toBe(false);
  expect(impossibleRes.winningMoves).toBeUndefined();
  expect(impossibleRes.exploredStates).toBeGreaterThan(0);
});

test('verifyPuzzleSolvable solves existing Card Carnival catalog puzzles and returns valid PuzzleSession lines',()=>{
  const targets=[
    'cc-three-card-stud',
    'cc-go-for-choco-broke',
    'cc-power-down-practice',
    'cc-collectors-cloud',
  ];
  for(const id of targets){
    const puzzle=puzzleCatalog.find(p=>p.id===id)!;
    const res=verifyPuzzleSolvable(puzzle,4000);
    expect(res.solvable,id).toBe(true);
    expect(res.winningMoves!.length,id).toBeGreaterThan(0);

    const session=new PuzzleSession(puzzle);
    for(const move of res.winningMoves!){
      session.play(move);
    }
    const finalState=session.finish();
    expect(finalState.result?.status,id).toBe('passed');
    expect(finalState.result?.scores,id).toEqual(res.finalScores);
  }
});
