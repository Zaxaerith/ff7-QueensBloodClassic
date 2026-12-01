import {expect,test} from 'vitest';
import {locales} from '../src/i18n/locales.js';
import {tutorialLessonText} from '../src/i18n/tutorial-i18n.js';
import {
  emptyTutorialStore,markLessonCompleted,readTutorialStore,
  TUTORIAL_LESSON_IDS,TUTORIAL_LESSONS,TUTORIAL_RECOVERY_KEY,
  TUTORIAL_STORAGE_KEY,TutorialSession,writeTutorialStore,
} from '../src/tutorial.js';
import type {StoragePort} from '../src/ui-data.js';

class MemoryStore implements StoragePort {
  values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null;}
  setItem(key:string,value:string){this.values.set(key,value);}
}

test('all 3 interactive tutorial lessons execute cleanly through real engine play/pass and win on final step',()=>{
  expect(TUTORIAL_LESSONS).toHaveLength(3);

  for(const lesson of TUTORIAL_LESSONS){
    const session=new TutorialSession(lesson.id);
    expect(session.snapshot().completed).toBe(false);
    expect(session.snapshot().totalSteps).toBe(lesson.steps.length);

    // Trying a wrong move is rejected gracefully without mutating step progress.
    const wrong=session.playMove(0,2,4);
    expect(wrong.ok).toBe(false);
    expect(wrong.reason).toBe('wrong-move');
    expect(session.snapshot().stepIndex).toBe(0);

    // Execute every guided expectedMove in order.
    for(const step of lesson.steps){
      const exp=session.expectedMove()!;
      expect(exp).toEqual(step.expectedMove);
      expect(session.legalMoves()).toContainEqual(exp);
      const outcome=session.playMove(exp.handIndex,exp.row,exp.col);
      expect(outcome.ok,`${lesson.id} step ${step.index}`).toBe(true);
    }

    const finalSnap=session.snapshot();
    expect(finalSnap.completed,lesson.id).toBe(true);
    expect(finalSnap.score.winner,lesson.id).toBe(0);
    expect(finalSnap.score.scores[0],lesson.id).toBeGreaterThan(finalSnap.score.scores[1]);
    expect(session.expectedMove()).toBeNull();

    // Playing after completion returns finished reason.
    expect(session.playMove(0,0,0)).toMatchObject({ok:false,reason:'finished'});

    // Retry resets cleanly back to step 0.
    const retried=session.retry();
    expect(retried.stepIndex).toBe(0);
    expect(retried.completed).toBe(false);
  }
});

test('tutorial progress tracks graduation across all 3 lessons, persists safely, and has 11-locale text',()=>{
  const storage=new MemoryStore();
  expect(readTutorialStore(storage)).toEqual({data:emptyTutorialStore(),raw:null,corrupted:false,error:null});

  let store=emptyTutorialStore();
  store=markLessonCompleted(store,'territory-ranks');
  expect(store.graduated).toBe(false);
  store=markLessonCompleted(store,'lane-scoring');
  expect(store.graduated).toBe(false);
  store=markLessonCompleted(store,'combo-replace');
  expect(store.graduated).toBe(true);
  expect(store.completedLessons).toEqual([...TUTORIAL_LESSON_IDS]);

  expect(writeTutorialStore(storage,store)).toBeNull();
  const reloaded=readTutorialStore(storage);
  expect(reloaded.corrupted).toBe(false);
  expect(reloaded.data).toEqual(store);

  const broken='{bad-tutorial';
  storage.setItem(TUTORIAL_STORAGE_KEY,broken);
  const recovered=readTutorialStore(storage);
  expect(recovered.corrupted).toBe(true);
  expect(recovered.data).toEqual(emptyTutorialStore());
  expect(storage.getItem(TUTORIAL_RECOVERY_KEY)).toBe(broken);

  for(const locale of locales){
    for(const lesson of TUTORIAL_LESSONS){
      const txt=tutorialLessonText(lesson.id,locale);
      expect(txt.title.trim(),`${locale}/${lesson.id} title`).not.toBe('');
      expect(txt.summary.trim(),`${locale}/${lesson.id} summary`).not.toBe('');
      expect(txt.takeaway.trim(),`${locale}/${lesson.id} takeaway`).not.toBe('');
      expect(txt.steps,`${locale}/${lesson.id} steps`).toHaveLength(lesson.steps.length);
      for(const step of txt.steps){
        expect(step.prompt.trim()).not.toBe('');
        expect(step.why.trim()).not.toBe('');
      }
    }
  }
});
