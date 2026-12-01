/* Interactive 90-Second Queen's Blood Academy (3 Guided Tabletop Lessons):
   Highlights target hand card & board square with pulsing Mako-gold rings,
   explains off-script clicks in a classic FF7 blue coach window, tracks completion in qbclassic.tutorial.v1,
   and syncs Graduation -> Trophy #31 (tutorial-graduate) & Cetra Card Back! */
import {byId} from './cards.js';
import {createCardView} from './card-view.js';
import {COLS, previewEffects, previewInfluence} from './engine.js';
import {displayName} from './i18n/card-names.js';
import {getLocale, t} from './i18n/index.js';
import {tutorialLessonText} from './i18n/tutorial-i18n.js';
import type {SfxCue} from './sfx.js';
import {
  TUTORIAL_LESSON_IDS, TutorialSession, markLessonCompleted, readTutorialStore, writeTutorialStore,
  type LessonId, type TutorialStore,
} from './tutorial.js';
import {boardPawns, placedCardView} from './ui-board.js';
import type {StoragePort} from './ui-data.js';
import {button, element, openDialog} from './ui-dom.js';
import type {CardVisual} from './visuals.js';
import '../site/daily-tutorial.css';

export interface TutorialHooks {
  storage: StoragePort | null;
  visual: (id: number) => CardVisual;
  showCard?: (id: number) => void;
  playSfx?: (cue: SfxCue, options?: {skipIfVictoryTrack?: boolean}) => void;
  onProgressChange?: (store: TutorialStore) => void;
}

const nameOf = (id: number) => displayName(id, byId.get(id)!.name);
const cellKey = (row: number, col: number) => `${row}-${col}`;

export function mountTutorial(hooks: TutorialHooks) {
  const initialRead = readTutorialStore(hooks.storage);
  let store: TutorialStore = initialRead.data;
  let recoveryRaw: string | null = initialRead.corrupted ? initialRead.raw : null;
  let calloutDismissed = false;
  let calloutHost: HTMLElement | null = null;

  function playSfx(cue: SfxCue, options?: {skipIfVictoryTrack?: boolean}) {
    try { hooks.playSfx?.(cue, options); } catch { /* Audio is optional. */ }
  }

  function persist(next: TutorialStore) {
    store = next;
    const err = writeTutorialStore(hooks.storage, store, recoveryRaw);
    if (!err) recoveryRaw = null;
    if (calloutHost) renderHomeCallout(calloutHost);
    hooks.onProgressChange?.(store);
  }

  function openAcademy(initialLesson?: LessonId, returnTo?: HTMLElement) {
    playSfx('confirm');
    const firstPending = TUTORIAL_LESSON_IDS.find(id => !store.completedLessons.includes(id)) ?? TUTORIAL_LESSON_IDS[0];
    let lessonId: LessonId = initialLesson ?? firstPending;
    let session = new TutorialSession(lessonId);
    let selectedHand: number | null = null;
    let coachFeedback = '';
    let coachFeedbackKind: 'info' | 'warn' | 'clear' = 'info';

    const root = element('div', 'tutorial-stage');
    root.id = 'tutorialStage';

    const render = () => {
      const locale = getLocale();
      const lessonText = tutorialLessonText(lessonId, locale);
      const snap = session.snapshot();
      const expected = snap.currentStep?.expectedMove ?? null;
      const stepText = snap.currentStep ? lessonText.steps[snap.currentStep.index] : null;
      const picked = selectedHand !== null ? byId.get(snap.hand[selectedHand]) : undefined;
      const previewPawn = new Set(
        picked && expected && selectedHand === expected.handIndex
          ? previewInfluence(picked, expected.row, expected.col, 0).map(([r, c]) => cellKey(r, c))
          : [],
      );
      const previewEff = new Set(
        picked && expected && selectedHand === expected.handIndex
          ? previewEffects(picked, expected.row, expected.col, 0).map(([r, c]) => cellKey(r, c))
          : [],
      );

      // Lesson switcher tabs
      const tabs = element('div', 'button-row tutorial-tabs');
      tabs.id = 'tutorialTabs';
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', t('tutorialAcademyTitle'));
      for (const [idx, id] of TUTORIAL_LESSON_IDS.entries()) {
        const done = store.completedLessons.includes(id);
        const active = id === lessonId;
        const tabLabel = `${done ? '★ ' : ''}${idx + 1}. ${tutorialLessonText(id, locale).title}`;
        const tabBtn = button(tabLabel, () => {
          if (id === lessonId) return;
          lessonId = id;
          session = new TutorialSession(id);
          selectedHand = null;
          coachFeedback = '';
          coachFeedbackKind = 'info';
          playSfx('cursor');
          render();
        }, 'tutorial-tab' + (active ? ' primary is-active' : ''));
        tabBtn.dataset.lessonId = id;
        tabBtn.dataset.completed = String(done);
        tabBtn.setAttribute('aria-pressed', String(active));
        tabs.append(tabBtn);
      }

      // FF7 Classic Blue Coach Window
      const coach = element('div', `tutorial-coach tutorial-coach--${coachFeedbackKind}`);
      coach.id = 'tutorialCoach';
      coach.setAttribute('aria-live', 'polite');
      const coachHead = element('div', 'tutorial-coach-head');
      coachHead.append(
        element('strong', 'tutorial-coach-title', lessonText.title),
        element('span', 'tutorial-step-pill', t('tutorialStepProgress', Math.min(snap.stepIndex + (snap.completed ? 0 : 1), snap.totalSteps), snap.totalSteps)),
      );
      const coachMain = element(
        'p',
        'tutorial-coach-prompt',
        snap.completed ? `${t('tutorialLessonClear')} ${lessonText.takeaway}` : (stepText?.prompt ?? lessonText.summary),
      );
      coach.append(coachHead, coachMain);
      if (coachFeedback) {
        const fb = element('p', 'tutorial-coach-why', coachFeedback);
        fb.id = 'tutorialCoachWhy';
        coach.append(fb);
      }
      if (snap.completed && store.graduated) {
        coach.append(element('p', 'tutorial-graduated-banner', t('tutorialGraduatedBanner')));
      }

      // Guided 3x5 Tabletop + Lane Scores
      const tableWrap = element('div', 'tutorial-table');
      const leftScores = element('div', 'lane-scores');
      const rightScores = element('div', 'lane-scores');
      for (const [r, row] of snap.score.rows.entries()) {
        const lNode = element('div', 'lane-score' + (row[0] > row[1] ? ' winning' : ''));
        lNode.append(document.createTextNode(String(row[0])));
        lNode.setAttribute('aria-label', t('replayLanePower', r + 1, 1, row[0]));
        const rNode = element('div', 'lane-score' + (row[1] > row[0] ? ' winning' : ''));
        rNode.append(document.createTextNode(String(row[1])));
        rNode.setAttribute('aria-label', t('replayLanePower', r + 1, 2, row[1]));
        leftScores.append(lNode);
        rightScores.append(rNode);
      }

      const boardEl = element('div', 'board tutorial-board');
      boardEl.id = 'tutorialBoard';
      boardEl.setAttribute('role', 'group');
      boardEl.setAttribute('aria-label', t('boardWith3RowsAnd5ColumnsUse'));

      for (let r = 0; r < snap.board.length; r++) {
        for (let c = 0; c < COLS; c++) {
          const tile = snap.board[r][c];
          const key = cellKey(r, c);
          const isTarget = Boolean(expected && expected.row === r && expected.col === c);
          const occupation = tile.card ? `occupied owner-${tile.card.owner}` : tile.owner === null ? '' : `pawn-${tile.owner}`;
          const cls = [
            'tile', 'tutorial-tile', occupation,
            isTarget ? 'legal tutorial-target' : '',
            previewPawn.has(key) ? 'preview-pawn' : '',
            previewEff.has(key) ? 'preview-effect' : '',
          ].filter(Boolean).join(' ');

          const cellBtn = button('', () => {
            if (snap.completed || !expected || !stepText) return;
            const hi = selectedHand;
            if (hi === null) {
              playSfx('cancel');
              coachFeedbackKind = 'warn';
              coachFeedback = t('tutorialOffScriptHint', stepText.why);
              render();
              return;
            }
            const outcome = session.playMove(hi, r, c);
            if (!outcome.ok) {
              playSfx('cancel');
              coachFeedbackKind = 'warn';
              coachFeedback = t('tutorialOffScriptHint', stepText.why);
              render();
              return;
            }
            selectedHand = null;
            playSfx('cardPlace');
            coachFeedback = stepText.why;
            if (outcome.snapshot.completed) {
              coachFeedbackKind = 'clear';
              playSfx('fanfareLite', {skipIfVictoryTrack: true});
              persist(markLessonCompleted(store, lessonId));
            } else {
              coachFeedbackKind = 'info';
            }
            render();
          }, cls);

          cellBtn.dataset.cell = key;
          cellBtn.dataset.index = String(r * COLS + c);
          if (isTarget) cellBtn.dataset.tutorialTarget = 'true';
          if (tile.card) {
            cellBtn.append(placedCardView(tile.card, hooks.visual(tile.card.id)));
          } else {
            cellBtn.append(boardPawns(tile.owner, tile.pawns));
          }
          cellBtn.setAttribute('aria-label', `${'ABC'[r]}${c + 1}`);
          boardEl.append(cellBtn);
        }
      }
      tableWrap.append(leftScores, boardEl, rightScores);

      // Score summary strip
      const scoreStrip = element('div', 'tutorial-score-strip');
      scoreStrip.append(
        element('strong', '', `${t('you')} ${snap.score.scores[0]} : ${snap.score.scores[1]} ${t('opponent')}`),
      );

      // Player Hand with highlighted target card
      const handEl = element('div', 'battle-hand tutorial-hand');
      handEl.id = 'tutorialHand';
      handEl.setAttribute('role', 'group');
      handEl.setAttribute('aria-label', t('hand'));
      snap.hand.forEach((cardId, i) => {
        const card = byId.get(cardId);
        if (!card) return;
        const isTarget = Boolean(expected && expected.handIndex === i);
        const isSelected = selectedHand === i;
        const btn = button('', () => {
          if (snap.completed || !expected || !stepText) return;
          if (i !== expected.handIndex) {
            playSfx('cancel');
            coachFeedbackKind = 'warn';
            coachFeedback = t('tutorialOffScriptHint', stepText.why);
            render();
            return;
          }
          selectedHand = isSelected ? null : i;
          coachFeedback = stepText.why;
          coachFeedbackKind = 'info';
          playSfx('cursor');
          render();
        }, `hand-card tutorial-hand-card${isSelected ? ' selected' : ''}${isTarget ? ' tutorial-target' : ''}`);
        btn.dataset.handIndex = String(i);
        btn.dataset.cardId = String(cardId);
        if (isTarget) btn.dataset.tutorialTarget = 'true';
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.setAttribute('aria-label', nameOf(cardId));
        btn.append(createCardView(card, hooks.visual(cardId), {variant: 'hand'}));
        handEl.append(btn);
      });

      // Footer Controls (Retry / Next Lesson)
      const footer = element('div', 'button-row tutorial-actions');
      const retryBtn = button(t('restartSameSettings'), () => {
        session.retry();
        selectedHand = null;
        coachFeedback = '';
        coachFeedbackKind = 'info';
        playSfx('cancel');
        render();
      });
      retryBtn.id = 'tutorialRetry';
      footer.append(retryBtn);

      const currentIdx = TUTORIAL_LESSON_IDS.indexOf(lessonId);
      const nextLesson = TUTORIAL_LESSON_IDS[currentIdx + 1];
      if (snap.completed && nextLesson) {
        const nextBtn = button(t('tutorialNextLesson'), () => {
          lessonId = nextLesson;
          session = new TutorialSession(nextLesson);
          selectedHand = null;
          coachFeedback = '';
          coachFeedbackKind = 'info';
          playSfx('confirm');
          render();
        }, 'primary');
        nextBtn.id = 'tutorialNextLesson';
        footer.append(nextBtn);
      }

      root.replaceChildren(tabs, coach, scoreStrip, tableWrap, handEl, footer);
    };

    render();
    openDialog(t('tutorialAcademyTitle'), root, {
      initial: root.querySelector<HTMLElement>('[data-tutorial-target="true"]') ?? root,
      returnTo: returnTo ?? root,
    });
  }

  function renderHomeCallout(container: HTMLElement) {
    calloutHost = container;
    if (calloutDismissed && store.graduated) {
      container.hidden = true;
      container.replaceChildren();
      return;
    }
    container.hidden = calloutDismissed;
    container.dataset.graduated = String(store.graduated);
    const done = store.completedLessons.length;
    const total = TUTORIAL_LESSON_IDS.length;

    const info = element('div', 'tutorial-callout-info');
    info.append(
      element('strong', 'tutorial-callout-title', `${store.graduated ? '★ ' : '🎓 '}${t('tutorialAcademyTitle')} (${done}/${total})`),
      element('p', 'muted tutorial-callout-desc', store.graduated ? t('tutorialGraduatedBanner') : t('tutorialCalloutDesc')),
    );

    const actions = element('div', 'button-row tutorial-callout-actions');
    const launchBtn = button(t('tutorialLaunch'), () => openAcademy(undefined, launchBtn), store.graduated ? '' : 'primary');
    launchBtn.id = 'tutorialCalloutLaunch';
    const hideBtn = button(t('tutorialDismiss'), () => {
      calloutDismissed = true;
      container.hidden = true;
      playSfx('cancel');
    });
    hideBtn.id = 'tutorialCalloutHide';
    actions.append(launchBtn, hideBtn);

    container.replaceChildren(info, actions);
  }

  function renderGuideLauncher(): HTMLElement {
    const box = element('div', 'tutorial-guide-launcher');
    const done = store.completedLessons.length;
    const total = TUTORIAL_LESSON_IDS.length;
    box.append(
      element('strong', '', `${store.graduated ? '★ ' : '🎓 '}${t('tutorialAcademyTitle')} (${done}/${total})`),
      element('p', 'muted', store.graduated ? t('tutorialGraduatedBanner') : t('tutorialCalloutDesc')),
    );
    const row = element('div', 'button-row');
    for (const [idx, id] of TUTORIAL_LESSON_IDS.entries()) {
      const cleared = store.completedLessons.includes(id);
      const btn = button(`${cleared ? '★ ' : ''}${idx + 1}. ${tutorialLessonText(id, getLocale()).title}`, () => {
        openAcademy(id);
      }, idx === 0 && !cleared ? 'primary' : '');
      btn.dataset.launchLesson = id;
      row.append(btn);
    }
    box.append(row);
    return box;
  }

  return {
    store: () => store,
    isGraduated: () => store.graduated,
    openAcademy,
    renderHomeCallout,
    renderGuideLauncher,
  };
}
