/* Blood Crawl (魔晄远征) — 3-Act FF7 Materia Roguelike UI:
   Hub / New Run Configurator, 3-Act Mako Star-Map & Run HUD, 5-Color Materia Orb Tray,
   Live Battle Stage (MatchPresentation, BotClient, Move Preview, Banter, Hand Focus, SFX),
   Card Swap Draft, Materia Relic Draft, Campfire, and Gold Saucer Mystery Events. */
import type {MatchTrophyContext} from './achievements.js';
import type {AudioController, MatchAudioSession} from './audio-controller.js';
import {SHADOWBLOOD_QUEEN_ID, shadowbloodQueen} from './boss-challengers.js';
import {botOptionsForMatch, decideBot, observeGame} from './bot.js';
import {BotClient} from './bot-client.js';
import {byId, type Card} from './cards.js';
import {createCardView} from './card-view.js';
import {getChallengerBanter} from './challenger-banter.js';
import {findChallenger} from './challengers.js';
import {
  COLS, ROWS, legalMoves, mulligan, outcome, pass, play, previewEffects, previewInfluence,
  type Game, type Move, type PlacedCard,
} from './engine.js';
import {displayName} from './i18n/card-names.js';
import {difficultyName, opponentName} from './i18n/game-labels.js';
import {getLocale, t} from './i18n/index.js';
import {archetypeText, crawlEventText, materiaText} from './i18n/roguelike-i18n.js';
import {legalTarget} from './input/match-cursor.js';
import {batchLegendaryVfx} from './match-effects.js';
import {startMatch} from './match-flow.js';
import {MatchPresentation, publicMatch} from './match-presentation.js';
import {simulateMovePreview} from './move-preview.js';
import {
  CRAWL_ARCHETYPES, MATERIA_MASTER_COST, applyCardDraftChoice, applyCrawlPostMulligan, applyRelicDraftChoice,
  buildCrawlMatchSettings, buyCampfireShopRelic, enterEndlessAbyss, masterMateriaAtCampfire, createCrawlRun, finalizeCrawlRunIntoLedger, findCrawlNode,
  findMateria, getAvailableNodes, readCrawlStore, recordCrawlStartInLedger,
  resolveCampfireChoice, resolveCrawlBattleResult, resolveEventChoice, selectCrawlNode,
  writeCrawlStore,
  type CrawlArchetypeId, type CrawlBattleResolution, type CrawlHeat, type CrawlLedger,
  type CrawlMatchSettings, type CrawlNode, type CrawlNodeKind, type CrawlRunState,
  type CrawlStore, type MateriaId,
} from './roguelike.js';
import type {SfxCue} from './sfx.js';
import {boardPawns, observeTable, placedCardView, tileBonusAriaSuffix, tileBonusBadge} from './ui-board.js';
import type {StoragePort} from './ui-data.js';
import {button, element, openDialog} from './ui-dom.js';
import {PassHold} from './ui-gamepad.js';
import {mountHandFocus} from './ui-hand-focus.js';
import {
  applyMovePreviewOverlay, createResultBanterBlock, isBanterEnabled,
  mountClassicBanter, mountMatchFeedback,
} from './ui-match-feedback.js';
import type {CardVisual} from './visuals.js';
import '../site/match-presentation.css';
import '../site/roguelike.css';

export interface RoguelikeHooks {
  visual: (id: number) => CardVisual;
  showCard: (id: number) => void;
  storage: StoragePort | null;
  audio?: {controller: AudioController; visible: () => boolean};
  onLedgerChange?: (ledger: CrawlLedger) => void;
  onMatchCompleted?: (game: Game, context: MatchTrophyContext) => void;
}

const nameOf = (id: number) => displayName(id, byId.get(id)!.name);
const cellKey = (row: number, col: number) => `${row}-${col}`;
const scorePair = ([you, opponent]: readonly [number, number]) => `${you} : ${opponent}`;

const NODE_ICON: Record<CrawlNodeKind, string> = {
  battle: '⚔',
  elite: '★',
  campfire: '🔥',
  event: '❖',
  boss: '♛',
};

function nodeKindLabel(kind: CrawlNodeKind): string {
  switch (kind) {
    case 'battle': return t('crawlNodeBattle');
    case 'elite': return t('crawlNodeElite');
    case 'campfire': return t('crawlNodeCampfire');
    case 'event': return t('crawlNodeEvent');
    case 'boss': return t('crawlNodeBoss');
  }
}

function actStageText(run: CrawlRunState): string {
  return run.act > 3 ? t('crawlActStageEndless', run.act, run.stage + 1) : t('crawlActStage', run.act, run.stage + 1);
}

function crawlOpponentLabel(opponentId?: string): string {
  if (!opponentId) return t('computer');
  if (opponentId === SHADOWBLOOD_QUEEN_ID) return opponentName(shadowbloodQueen.id, shadowbloodQueen.name);
  const npc = findChallenger(opponentId);
  return opponentName(opponentId, npc?.name ?? opponentId);
}

function canSwapCardAt(deck: readonly number[], offerId: number, slotIndex: number): boolean {
  const card = byId.get(offerId);
  if (!card || card.rarity === 'token') return false;
  const cap = card.rarity === 'legendary' ? 1 : 2;
  let count = 0;
  for (let i = 0; i < deck.length; i++) {
    if (i !== slotIndex && deck[i] === offerId) count++;
  }
  return count + 1 <= cap;
}

function laneTable(rows: readonly [number, number][], awards: readonly [number, number][]): HTMLTableElement {
  const table = element('table');
  const header = table.createTHead().insertRow();
  for (const key of ['lane', 'power', 'actualScore'] as const) {
    const col = element('th', '', t(key));
    col.scope = 'col';
    header.append(col);
  }
  const body = table.createTBody();
  for (const [i, row] of rows.entries()) {
    const tr = body.insertRow();
    const lane = element('th', '', t('laneNumber', i + 1));
    lane.scope = 'row';
    tr.append(lane, element('td', '', scorePair(row)), element('td', '', scorePair(awards[i])));
  }
  return table;
}

export function mountRoguelike(root: HTMLElement, hooks: RoguelikeHooks) {
  const initialRead = readCrawlStore(hooks.storage);
  let store: CrawlStore = initialRead.data;
  let recoveryRaw: string | null = initialRead.corrupted ? initialRead.raw : null;

  // Hub configuration state
  let pickedArchetype: CrawlArchetypeId = 'balanced';
  let pickedHeat: CrawlHeat = 0;
  let seedInputValue = '';

  // Run view state
  let screen: 'hub' | 'run' = 'hub';
  let finishedRunView: CrawlRunState | null = null;
  let selectedOfferCardId: number | null = null;

  // Active battle state
  let activeGame: Game | null = null;
  let activeSettings: CrawlMatchSettings | null = null;
  let activeBattleNode: CrawlNode | null = null;
  let postMulliganApplied = false;
  let battleResolvedSummary: CrawlBattleResolution | null = null;
  let battleEvaluatedTrophies = false;
  let audioSession: MatchAudioSession | undefined;
  let lastSfxEffect: unknown = null;
  let vfxTimer: ReturnType<typeof setTimeout> | null = null;
  const selectedMulligan = new Set<number>();
  let selected: number | null = null;
  let pending: Move | null = null;
  let aimed: number | null = null;
  let lastBoard: number | null = null;
  let focusedHand = 0;
  let ghostCard: Card | undefined;
  let ghostLocale = getLocale();

  // Root containers
  const hub = element('section', 'window crawl-hub');
  hub.id = 'crawlHub';

  const runShell = element('div', 'crawl-run-shell');
  runShell.id = 'crawlRunShell';
  runShell.hidden = true;

  const hud = element('header', 'window crawl-hud');
  hud.id = 'crawlHud';

  const bodyPanel = element('section', 'window crawl-panel');
  bodyPanel.id = 'crawlPanel';

  // Live Battle Stage (reuses FrameUI v3 tabletop classes)
  const stage = element('section', 'battle-window frame-battle crawl-stage');
  stage.id = 'crawlStage';
  stage.dataset.background = 'hybrid';
  stage.hidden = true;

  const matchTop = element('div', 'match-top');
  const playerSide = element('div', 'frame-side frame-side--player');
  const playerMeta = element('div');
  const playerLabel = element('strong', 'player-label', t('player'));
  const playerCount = element('span');
  playerMeta.append(playerLabel, playerCount);
  const score0 = element('b', '', '0');
  playerSide.append(playerMeta, score0);

  const stageTitle = element('h2', 'view-title');
  stageTitle.id = 'crawlWho';
  stageTitle.tabIndex = -1;

  const rivalSide = element('div', 'frame-side frame-side--rival');
  const score1 = element('b', '', '0');
  const rivalMeta = element('div');
  const enemyName = element('strong');
  const enemyCount = element('span');
  rivalMeta.append(enemyName, enemyCount);
  rivalSide.append(score1, rivalMeta);
  matchTop.append(playerSide, stageTitle, rivalSide);

  const battleMetaBar = element('div', 'crawl-battle-bar');
  battleMetaBar.id = 'crawlBattleBar';

  const table = element('div', 'board-layout frame-table crawl-table');
  const scores = [element('div', 'lane-scores'), element('div', 'lane-scores')] as const;
  const board = element('div', 'board');
  board.id = 'crawlBoard';
  board.setAttribute('role', 'group');
  const mulliganPrompt = element('p', 'frame-mulligan-prompt', t('selectCardsToReplaceThenConfirm'));
  table.append(scores[0], board, scores[1], mulliganPrompt);

  const aimLayer = element('div', 'match-aim-layer');
  const ghost = element('div', 'match-player-preview');
  aimLayer.setAttribute('aria-hidden', 'true');
  aimLayer.append(ghost);
  table.append(aimLayer);
  ghost.hidden = true;

  const peek = element('aside', 'board-peek');
  peek.id = 'crawlBoardPeek';
  peek.setAttribute('role', 'tooltip');
  peek.hidden = true;

  const feedbackBar = element('div', 'battle-feedback crawl-feedback');
  const statusLine = element('p');
  statusLine.setAttribute('role', 'status');
  const feedbackLine = element('p');
  feedbackLine.setAttribute('aria-live', 'polite');
  feedbackBar.append(statusLine, feedbackLine);

  const handArea = element('div', 'hand-area crawl-hand-area');
  const handHeading = element('div', 'hand-heading');
  const handHeadingTitle = element('strong', '', t('hand'));
  const handHelp = element('span');
  handHeading.append(handHeadingTitle, handHelp);
  const hand = element('div', 'battle-hand crawl-hand');
  hand.id = 'crawlHand';
  hand.setAttribute('role', 'group');
  handArea.append(handHeading, hand);
  const handFocus = mountHandFocus(handArea, hooks.showCard, 'crawlHandFocus');

  const commands = element('div', 'battle-actions crawl-actions');
  const confirmMulliganBtn = button('', commitMulligan, 'primary');
  confirmMulliganBtn.id = 'crawlConfirmMulligan';
  confirmMulliganBtn.hidden = true;
  const confirmPlayBtn = button('', confirmPlay, 'primary');
  confirmPlayBtn.id = 'crawlConfirmPlay';
  confirmPlayBtn.hidden = true;
  const passBtn = button('', () => passTurn());
  passBtn.id = 'crawlPass';
  const continueAfterBattleBtn = button('', proceedAfterBattle, 'primary');
  continueAfterBattleBtn.id = 'crawlContinueAfterBattle';
  continueAfterBattleBtn.hidden = true;
  const skipAnimBtn = button('', () => presentation.skip());
  skipAnimBtn.id = 'crawlSkipAnim';
  skipAnimBtn.hidden = true;
  const detailsBtn = button('', () => {
    const id = activeCardId();
    if (id !== undefined) hooks.showCard(id);
  });
  detailsBtn.id = 'crawlDetails';
  const speedLabel = element('label', 'presentation-tools crawl-fast-toggle');
  const fastCheck = element('input') as HTMLInputElement;
  fastCheck.type = 'checkbox';
  fastCheck.id = 'crawlFast';
  fastCheck.onchange = () => presentation.setFast(fastCheck.checked);
  const fastText = element('span', '', t('fastAnimationsThisSession'));
  speedLabel.append(fastCheck, fastText);
  commands.append(
    confirmMulliganBtn, confirmPlayBtn, passBtn,
    continueAfterBattleBtn, skipAnimBtn, detailsBtn, speedLabel,
  );

  const resultBox = element('div', 'match-result crawl-result');
  resultBox.id = 'crawlResult';
  resultBox.setAttribute('aria-live', 'polite');

  stage.append(matchTop, battleMetaBar, table, peek, feedbackBar, handArea, commands, resultBox);
  runShell.append(hud, bodyPanel, stage);
  root.append(hub, runShell);
  observeTable(table);

  const effects = mountMatchFeedback(table, board, {feedback: feedbackBar, hand});
  const banter = mountClassicBanter(table);
  const botClient = new BotClient();
  const passHold = new PassHold();
  let passPointerId: number | null = null;
  let passFrame: number | null = null;

  function playSfx(cue: SfxCue, options?: {skipIfVictoryTrack?: boolean}) {
    try { hooks.audio?.controller.playSfx?.(cue, options); }
    catch { /* Audio is optional. */ }
  }

  function persistStore(notifyLedger = false) {
    const err = writeCrawlStore(hooks.storage, store, recoveryRaw);
    if (!err) recoveryRaw = null;
    if (notifyLedger) hooks.onLedgerChange?.(store.ledger);
  }

  function syncMidRunLedger(run: CrawlRunState): boolean {
    let changed = false;
    const unlockedSet = new Set<MateriaId>(store.ledger.relicsUnlocked);
    for (const id of run.relics) {
      if (!unlockedSet.has(id)) {
        unlockedSet.add(id);
        changed = true;
      }
    }
    const nextBestAct = Math.max(store.ledger.bestActReached, run.act) as 0 | 1 | 2 | 3;
    if (nextBestAct !== store.ledger.bestActReached) changed = true;
    const nextDepth = Math.max(store.ledger.bestEndlessDepth ?? 0, run.endlessDepth ?? 0);
    if (nextDepth !== (store.ledger.bestEndlessDepth ?? 0)) changed = true;
    if (changed) {
      store = {
        ...store,
        ledger: {
          ...store.ledger,
          bestActReached: nextBestAct,
          bestEndlessDepth: nextDepth,
          relicsUnlocked: [...unlockedSet],
        },
      };
    }
    return changed;
  }

  function updateRun(nextRun: CrawlRunState) {
    if (nextRun.phase === 'victory' || nextRun.phase === 'defeat') {
      const nextLedger = finalizeCrawlRunIntoLedger(store.ledger, nextRun);
      store = {version: 1, activeRun: null, ledger: nextLedger};
      finishedRunView = nextRun;
      persistStore(true);
      return;
    }
    store = {...store, activeRun: nextRun};
    const ledgerChanged = syncMidRunLedger(nextRun);
    persistStore(ledgerChanged);
  }

  function currentDisplayedRun(): CrawlRunState | null {
    return store.activeRun ?? finishedRunView;
  }

  function resumeAudio() {
    if (!activeGame || !activeBattleNode || !hooks.audio?.visible()) return;
    const trackHint = activeBattleNode.kind === 'boss' ? 'bossLoop' : 'challengeLoop';
    try {
      const id = `crawl-${store.activeRun?.id ?? 'run'}-${activeBattleNode.id}-b${store.activeRun?.battleIndex ?? 0}`;
      audioSession = hooks.audio.controller.startOrResumeMatch(id, activeGame.phase, 'live', trackHint);
    } catch { /* Audio is optional. */ }
  }

  function pauseAudio(immediate = false) {
    const active = audioSession;
    audioSession = undefined;
    if (!hooks.audio || (!active && !immediate)) return;
    try { hooks.audio.controller.pauseOrExitMatch(active, immediate); }
    catch { /* Audio is optional. */ }
  }

  function triggerLegendaryVfx(kind: 'mako' | 'abyss' | 'chain', row?: number, col?: number) {
    const reduced = document.documentElement?.dataset?.reduceMotion === 'true'
      || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (reduced) return;
    if (vfxTimer !== null) clearTimeout(vfxTimer);
    table.dataset.vfx = kind;
    board.querySelectorAll('.vfx-legendary-burst').forEach(node => node.classList.remove('vfx-legendary-burst'));
    if (row !== undefined && col !== undefined) {
      const tile = board.querySelector<HTMLElement>(`[data-cell="${row}-${col}"]`);
      if (tile) {
        tile.dataset.vfxKind = kind;
        tile.classList.add('vfx-legendary-burst');
      }
    }
    vfxTimer = setTimeout(() => {
      vfxTimer = null;
      delete table.dataset.vfx;
      board.querySelectorAll('.vfx-legendary-burst').forEach(node => node.classList.remove('vfx-legendary-burst'));
    }, 280);
  }

  function settleBattleIfNeeded() {
    if (!activeGame || !activeBattleNode || !store.activeRun || store.activeRun.phase !== 'battle') return;
    if (activeGame.phase !== 'finished') return;
    if (battleResolvedSummary) return;

    const res = outcome(activeGame);
    if (!battleEvaluatedTrophies) {
      battleEvaluatedTrophies = true;
      const npc = activeBattleNode.opponentId ? findChallenger(activeBattleNode.opponentId) : undefined;
      const tier = activeBattleNode.kind === 'elite' ? 'advanced' : npc?.tier;
      hooks.onMatchCompleted?.(activeGame, {
        mode: 'blood-crawl',
        deck: store.activeRun.deck,
        ...(tier ? {opponentTier: tier} : {}),
        isBoss: activeBattleNode.kind === 'boss',
      });
    }

    const resolved = resolveCrawlBattleResult(store.activeRun, {
      winner: res.winner,
      scores: res.scores,
    });
    battleResolvedSummary = resolved.summary;
    updateRun(resolved.run);
  }

  const presentation = new MatchPresentation({
    game: () => activeGame,
    choose: () => {
      if (!activeGame || !activeSettings) return Promise.resolve(null);
      const view = observeGame(activeGame, 1);
      const opts = botOptionsForMatch(view, activeSettings);
      if (typeof Worker === 'function') return botClient.choose(view, opts);
      return Promise.resolve(decideBot(view, opts));
    },
    cancelBot: () => botClient.cancel(),
    passPlayer: g => { pass(g, 0); },
    playOpponent: (g, hi, r, c) => { play(g, 1, hi, r, c); },
    passOpponent: g => { pass(g, 1); },
    checkpoint: () => null,
    completed: () => { settleBattleIfNeeded(); return null; },
    changed: () => {
      const eff = presentation.effect;
      if (eff && eff !== lastSfxEffect) {
        lastSfxEffect = eff;
        if (eff.stage === 'commit' && eff.actor === 1 && eff.action === 'play') playSfx('cardPlace');
        else if (eff.stage === 'events' && eff.events.length) {
          try { hooks.audio?.controller.playSfxForEvents?.(eff.events); } catch { /* Audio is optional. */ }
          const vfx = batchLegendaryVfx(eff.events, eff.placement);
          if (vfx) triggerLegendaryVfx(vfx.kind, vfx.row, vfx.col);
        } else if (eff.stage === 'scoring' && eff.scoring && !eff.scoring.totals) playSfx('scoreTick');
      } else if (!eff) {
        lastSfxEffect = null;
      }
      renderBattleStage();
    },
    result: () => {
      settleBattleIfNeeded();
      renderHud();
      renderBattleStage();
      continueAfterBattleBtn.focus({preventScroll: true});
    },
    paused: () => pauseAudio(),
    matchEnded: (sequence, winner) => {
      if (audioSession && hooks.audio?.visible()) hooks.audio.controller.enterScoring(audioSession, sequence, winner);
    },
    totalsRevealed: sequence => {
      if (audioSession && hooks.audio?.visible()) hooks.audio.controller.revealResult(audioSession, sequence);
      if (battleResolvedSummary?.victory) playSfx('fanfareLite', {skipIfVictoryTrack: true});
    },
  }, () => document.documentElement?.dataset?.reduceMotion === 'true'
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches));

  // Hold-to-PASS mechanics
  function clearPassHold() {
    passPointerId = null;
    passHold.cancel();
    passBtn.style?.setProperty?.('--pass-progress', '0');
    if (passFrame !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(passFrame);
      passFrame = null;
    }
  }
  function tickPassHold() {
    if (passPointerId === null || !presentation.canPlay) { clearPassHold(); return; }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const p = passHold.progress(-4, now, presentation.canPlay);
    passBtn.style?.setProperty?.('--pass-progress', String(p === 1 ? 0 : p));
    if (p === 1) {
      clearPassHold();
      passTurn();
      return;
    }
    if (typeof requestAnimationFrame === 'function') passFrame = requestAnimationFrame(tickPassHold);
  }
  passBtn.addEventListener?.('pointerdown', (ev: Event) => {
    const e = ev as PointerEvent;
    if (!e.isPrimary || e.button !== 0 || passBtn.disabled || !presentation.canPlay) return;
    e.preventDefault();
    passPointerId = e.pointerId;
    try { passBtn.setPointerCapture?.(e.pointerId); } catch {}
    passHold.begin(-4, typeof performance !== 'undefined' ? performance.now() : Date.now());
    tickPassHold();
  });
  for (const evName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    passBtn.addEventListener?.(evName, (ev: Event) => {
      const e = ev as PointerEvent;
      if (passPointerId !== e.pointerId) return;
      clearPassHold();
    });
  }
  passBtn.addEventListener?.('click', (ev: Event) => {
    const me = ev as MouseEvent;
    if (me.detail > 0) ev.stopImmediatePropagation();
  }, {capture: true});

  function clearSelection() {
    selected = null;
    pending = null;
    aimed = null;
  }

  function playerMoves(): Move[] {
    if (!activeGame || !presentation.canPlay) return [];
    return legalMoves(activeGame, 0);
  }

  function activeCardId(): number | undefined {
    if (!activeGame) return undefined;
    const view = presentation.frame ?? publicMatch(activeGame);
    if (selected !== null && view.hand[selected] !== undefined) return view.hand[selected];
    if (aimed !== null) {
      const tile = view.board[Math.floor(aimed / COLS)]?.[aimed % COLS];
      if (tile?.card) return tile.card.id;
    }
    return view.hand[focusedHand];
  }

  function updatePeek(placed: PlacedCard | null) {
    peek.hidden = !placed;
    if (placed) {
      const card = byId.get(placed.id)!;
      peek.replaceChildren(
        element('p', 'peek-power', t('currentAndBasePower', placed.power, card.power)),
        createCardView(card, hooks.visual(placed.id)),
      );
    }
  }

  function updateGhostPreview(card: Card | undefined, index: number | null, valid: boolean) {
    ghost.hidden = !card || index === null;
    if (!card || index === null) {
      ghost.replaceChildren();
      ghostCard = undefined;
      return;
    }
    if (card !== ghostCard || ghostLocale !== getLocale()) {
      ghost.replaceChildren(createCardView(card, hooks.visual(card.id), {variant: 'board'}));
      ghostCard = card;
      ghostLocale = getLocale();
    }
    ghost.style.setProperty('--effect-row', String(Math.floor(index / COLS)));
    ghost.style.setProperty('--effect-col', String(index % COLS));
    ghost.toggleAttribute('data-invalid', !valid);
  }

  function applyLivePreview(move: Move | null) {
    const preview = move && activeGame && presentation.canPlay
      ? simulateMovePreview(activeGame, 0, move.handIndex, move.row, move.col)
      : null;
    applyMovePreviewOverlay({
      board,
      leftScores: scores[0],
      rightScores: scores[1],
      playerSide,
      rivalSide,
      preview,
    });
  }

  function applyCrawlSetupOnce() {
    if (!activeGame || !store.activeRun || postMulliganApplied) return;
    if (activeGame.phase !== 'playing') return;
    postMulliganApplied = true;
    applyCrawlPostMulligan(activeGame, store.activeRun, activeBattleNode ?? undefined);
  }

  function commitMulligan() {
    if (!activeGame || !presentation.canMulligan) return;
    const indices = [...selectedMulligan].sort((a, b) => a - b);
    const g = activeGame;
    if (presentation.commitPlayer(() => {
      mulligan(g, 0, indices);
      mulligan(g, 1, []);
      applyCrawlSetupOnce();
    }, true)) {
      selectedMulligan.clear();
      clearSelection();
      playSfx('confirm');
      renderBattleStage();
    }
  }

  function confirmPlay() {
    if (!activeGame || !pending || !presentation.canPlay) return;
    const move = pending;
    const g = activeGame;
    if (presentation.commitPlayer(() => { play(g, 0, move.handIndex, move.row, move.col); })) {
      clearSelection();
      playSfx('cardPlace');
      renderBattleStage();
    }
  }

  function passTurn() {
    if (!activeGame || !presentation.canPlay) return;
    const g = activeGame;
    if (presentation.commitPlayer(() => { pass(g, 0); })) {
      clearSelection();
      playSfx('cancel');
      renderBattleStage();
    }
  }

  function tearDownBattle() {
    clearPassHold();
    banter.hide();
    applyLivePreview(null);
    if (vfxTimer !== null) { clearTimeout(vfxTimer); vfxTimer = null; }
    delete table.dataset.vfx;
    presentation.pause();
    presentation.reset();
    pauseAudio();
    activeGame = null;
    activeSettings = null;
    activeBattleNode = null;
    postMulliganApplied = false;
    battleResolvedSummary = null;
    battleEvaluatedTrophies = false;
    selectedMulligan.clear();
    clearSelection();
    lastBoard = null;
    focusedHand = 0;
    stage.hidden = true;
    peek.hidden = true;
    ghost.hidden = true;
    board.replaceChildren();
    hand.replaceChildren();
    resultBox.replaceChildren();
  }

  function launchBattleForActiveRun() {
    const run = store.activeRun;
    if (!run || run.phase !== 'battle') return;
    const node = findCrawlNode(run, run.currentNodeId);
    if (!node) return;
    tearDownBattle();
    activeBattleNode = node;
    activeSettings = buildCrawlMatchSettings(run, node);
    activeGame = startMatch(activeSettings);
    postMulliganApplied = false;
    battleResolvedSummary = null;
    battleEvaluatedTrophies = false;
    applyCrawlSetupOnce();

    bodyPanel.hidden = true;
    stage.hidden = false;
    stage.dataset.crawlTier = node.kind === 'boss' ? 'boss' : node.kind === 'elite' ? 'elite' : 'standard';
    resumeAudio();
    presentation.resume();
    renderHud();
    renderBattleStage();

    const oppId = node.opponentId ?? '';
    const introBanter = getChallengerBanter(oppId, getLocale());
    if (introBanter) {
      banter.show(crawlOpponentLabel(oppId), introBanter.intro);
    } else {
      banter.hide();
    }
    (hand.querySelector<HTMLElement>('button:not(:disabled)') ?? stageTitle).focus({preventScroll: true});
  }

  function proceedAfterBattle() {
    playSfx('confirm');
    const run = currentDisplayedRun();
    tearDownBattle();
    if (!run) {
      showHub();
      return;
    }
    if (run.phase === 'battle') {
      // Survived defeat (lives remaining or Phoenix triggered) -> rematch node!
      launchBattleForActiveRun();
      return;
    }
    renderRunView();
  }

  function inspectMateriaDialog(id: MateriaId, returnTo?: HTMLElement) {
    playSfx('confirm');
    const spec = findMateria(id);
    const txt = materiaText(id, getLocale());
    const content = element('div', 'crawl-materia-dialog');
    const orb = element('span', 'materia-orb materia-orb--lg');
    orb.dataset.color = spec.color;
    orb.setAttribute('aria-hidden', 'true');
    const meta = element('div', 'crawl-materia-dialog-meta');
    meta.append(
      element('strong', '', txt.name),
      element('p', 'muted', `${spec.color.toUpperCase()} · ${spec.rarity.toUpperCase()}`),
      element('p', '', txt.description),
    );
    content.append(orb, meta);
    openDialog(txt.name, content, returnTo ? {initial: content, returnTo} : undefined);
  }

  function openDeckDialog(run: CrawlRunState, returnTo?: HTMLElement) {
    playSfx('confirm');
    const content = element('div', 'crawl-deck-dialog');
    const grid = element('div', 'crawl-deck-grid');
    for (const id of run.deck) {
      const card = byId.get(id);
      if (!card) continue;
      const btn = button('', () => hooks.showCard(id), 'crawl-deck-card-btn');
      btn.setAttribute('aria-label', `#${String(id).padStart(3, '0')} ${nameOf(id)}`);
      btn.append(createCardView(card, hooks.visual(id), {variant: 'hand', lazy: true}));
      grid.append(btn);
    }
    content.append(grid);
    openDialog(t('crawlInspectDeck'), content, returnTo ? {initial: grid.querySelector<HTMLElement>('button') ?? content, returnTo} : undefined);
  }

  function renderHud() {
    const run = currentDisplayedRun();
    if (!run) {
      hud.replaceChildren();
      return;
    }
    const locale = getLocale();
    const left = element('div', 'crawl-hud-meta');
    left.append(
      element('strong', 'crawl-hud-act', actStageText(run)),
      element('span', 'crawl-hud-pill crawl-hud-heat', t('crawlHeatLabel', run.heat)),
      element('span', 'crawl-hud-pill crawl-hud-lives', `♥ ${run.lives}/${run.maxLives}`),
      element('span', 'crawl-hud-pill crawl-hud-gold', `◆ ${run.gold} GP`),
    );
    if ((run.endlessDepth ?? 0) > 0) {
      left.append(element('span', 'crawl-hud-pill crawl-hud-endless', t('crawlEndlessDepth', run.endlessDepth)));
    }

    const tray = element('div', 'crawl-materia-tray');
    tray.id = 'crawlMateriaTray';
    tray.setAttribute('role', 'group');
    tray.setAttribute('aria-label', 'Materia');
    const mastered = new Set<MateriaId>(run.masteredRelics ?? []);
    for (const id of run.relics) {
      const spec = findMateria(id);
      const txt = materiaText(id, locale);
      const orbBtn = button('', () => inspectMateriaDialog(id, orbBtn), 'materia-orb');
      orbBtn.dataset.color = spec.color;
      orbBtn.dataset.materiaId = id;
      const star = mastered.has(id) ? ` ${t('crawlMasteredBadge')}` : '';
      if (star) {
        orbBtn.classList.add('is-mastered');
        orbBtn.dataset.mastered = 'true';
        orbBtn.append(element('span', 'materia-orb-star', t('crawlMasteredBadge')));
      }
      orbBtn.title = `${txt.name}${star}: ${txt.description}`;
      orbBtn.setAttribute('aria-label', `${txt.name}${star}: ${txt.description}`);
      tray.append(orbBtn);
    }

    const actions = element('div', 'button-row crawl-hud-actions');
    const deckBtn = button(t('crawlInspectDeck'), () => openDeckDialog(run, deckBtn));
    deckBtn.id = 'crawlInspectDeck';
    const hubBtn = button(t('back'), () => {
      playSfx('cancel');
      showHub();
    });
    hubBtn.id = 'crawlReturnHub';
    actions.append(deckBtn, hubBtn);

    hud.replaceChildren(left, tray, actions);
  }

  function renderHub() {
    const locale = getLocale();
    const ledger = store.ledger;
    const heading = element('h2', 'view-title', t('crawlTab'));
    heading.tabIndex = -1;
    const header = element('div', 'frame-library-heading crawl-hub-head');
    const bestHeatLabel = ledger.bestHeatCleared >= 0 ? String(ledger.bestHeatCleared) : '—';
    const statsPill = element(
      'p',
      'honor-badge crawl-hall-stats',
      t('crawlHallStatsV16', ledger.runsCleared, bestHeatLabel, ledger.relicsUnlocked.length, ledger.bestEndlessDepth ?? 0),
    );
    statsPill.id = 'crawlHallStats';
    header.append(heading, element('p', 'muted', t('crawlIntro')), statsPill);

    const blocks: HTMLElement[] = [header];

    // Resume active run banner
    if (store.activeRun) {
      const active = store.activeRun;
      const resumeBox = element('div', 'crawl-resume');
      const info = element('div');
      info.append(
        element('strong', '', `${t('crawlResumeRun')} · ${actStageText(active)} · ${t('crawlHeatLabel', active.heat)}`),
        element('p', 'muted', `♥ ${active.lives}/${active.maxLives} · ◆ ${active.gold} GP · ${archetypeText(active.archetype, locale).name} · ${active.relics.length} Materia`),
      );
      const btns = element('div', 'button-row');
      const resumeBtn = button(t('crawlResumeRun'), () => {
        playSfx('confirm');
        finishedRunView = null;
        screen = 'run';
        renderRunView();
      }, 'primary');
      resumeBtn.id = 'crawlResume';
      const abandonBtn = button(t('crawlAbandonRun'), () => {
        playSfx('cancel');
        store = {...store, activeRun: null};
        finishedRunView = null;
        persistStore(false);
        renderHub();
      }, 'danger');
      abandonBtn.id = 'crawlAbandon';
      btns.append(resumeBtn, abandonBtn);
      resumeBox.append(info, btns);
      blocks.push(resumeBox);
    }

    // Starter Archetypes (3 choices)
    const archGrid = element('div', 'crawl-archetypes');
    archGrid.id = 'crawlArchetypes';
    for (const spec of CRAWL_ARCHETYPES) {
      const txt = archetypeText(spec.id, locale);
      const isSelected = pickedArchetype === spec.id;
      const cardBtn = button('', () => {
        pickedArchetype = spec.id;
        playSfx('cursor');
        renderHub();
      }, 'crawl-archetype-card' + (isSelected ? ' is-selected' : ''));
      cardBtn.dataset.archetype = spec.id;
      cardBtn.setAttribute('aria-pressed', String(isSelected));
      cardBtn.append(
        element('strong', 'crawl-archetype-name', txt.name),
        element('p', 'crawl-archetype-desc', txt.description),
      );
      archGrid.append(cardBtn);
    }

    // Heat selector (0..3) & Optional Seed
    const setupBar = element('div', 'crawl-setup-bar');
    const heatRow = element('div', 'button-row crawl-heat-row');
    heatRow.id = 'crawlHeat';
    for (const h of [0, 1, 2, 3] as const) {
      const active = pickedHeat === h;
      const btn = button(t('crawlHeatLabel', h), () => {
        pickedHeat = h;
        playSfx('cursor');
        renderHub();
      }, 'crawl-heat-btn' + (active ? ' primary is-active' : ''));
      btn.dataset.heat = String(h);
      btn.setAttribute('aria-pressed', String(active));
      heatRow.append(btn);
    }

    const seedField = element('label', 'field crawl-seed-field');
    seedField.append(element('span', '', t('seedLeaveBlankForARandomSeed')));
    const seedInput = element('input') as HTMLInputElement;
    seedInput.id = 'crawlSeed';
    seedInput.type = 'number';
    seedInput.placeholder = t('random');
    seedInput.value = seedInputValue;
    seedInput.oninput = () => { seedInputValue = seedInput.value; };
    seedField.append(seedInput);

    const startBtn = button(t('crawlStartRun'), () => {
      playSfx('confirm');
      const parsedSeed = seedInputValue.trim() ? Number(seedInputValue) : (Date.now() >>> 0);
      const safeSeed = Number.isInteger(parsedSeed) && parsedSeed >= 0 ? (parsedSeed >>> 0) : (Date.now() >>> 0);
      const fresh = createCrawlRun({seed: safeSeed, heat: pickedHeat, archetype: pickedArchetype});
      const nextLedger = recordCrawlStartInLedger(store.ledger, fresh);
      store = {version: 1, activeRun: fresh, ledger: nextLedger};
      finishedRunView = null;
      selectedOfferCardId = null;
      persistStore(true);
      screen = 'run';
      renderRunView();
    }, 'primary');
    startBtn.id = 'crawlStart';

    setupBar.append(heatRow, seedField, startBtn);
    blocks.push(archGrid, setupBar);
    hub.replaceChildren(...blocks);
  }

  function renderMapPanel(run: CrawlRunState) {
    const locale = getLocale();
    const availableIds = new Set(getAvailableNodes(run).map(n => n.id));
    const visitedIds = new Set(run.visitedNodeIds);
    const actNodes = run.map.filter(n => n.act === run.act);

    const title = element('h3', 'crawl-panel-title', actStageText(run));
    const starMap = element('div', 'crawl-star-map');
    starMap.id = 'crawlMap';

    for (let s = 0; s < 5; s++) {
      const col = element('div', 'crawl-map-stage');
      col.dataset.stage = String(s);
      col.append(element('span', 'crawl-stage-label', `S${s + 1}`));
      const stageNodes = actNodes.filter(n => n.stage === s).sort((a, b) => a.lane - b.lane);
      for (const node of stageNodes) {
        const isAvailable = availableIds.has(node.id);
        const isVisited = visitedIds.has(node.id);
        const state = isAvailable ? 'available' : isVisited ? 'visited' : 'locked';
        const btn = button('', () => {
          if (!isAvailable || !store.activeRun) return;
          playSfx('confirm');
          const next = selectCrawlNode(store.activeRun, node.id);
          selectedOfferCardId = null;
          updateRun(next);
          renderRunView();
        }, `crawl-node crawl-node--${node.kind}`);
        btn.disabled = !isAvailable;
        btn.dataset.nodeId = node.id;
        btn.dataset.kind = node.kind;
        btn.dataset.state = state;
        const subtitle = node.opponentId
          ? crawlOpponentLabel(node.opponentId)
          : node.eventId
            ? crawlEventText(node.eventId, locale).title
            : nodeKindLabel(node.kind);
        btn.append(
          element('span', 'crawl-node-icon', NODE_ICON[node.kind]),
          element('span', 'crawl-node-kind', nodeKindLabel(node.kind)),
          element('strong', 'crawl-node-sub', subtitle),
        );
        col.append(btn);
      }
      starMap.append(col);
    }

    bodyPanel.replaceChildren(title, starMap);
  }

  function renderCardDraftPanel(run: CrawlRunState) {
    const title = element('h3', 'crawl-panel-title', t('crawlDraftCardTitle'));
    const offers = element('div', 'crawl-draft-offers');
    offers.id = 'crawlCardOffers';

    for (const cardId of run.pendingCardDraft) {
      const card = byId.get(cardId);
      if (!card) continue;
      const isPicked = selectedOfferCardId === cardId;
      const wrap = element('div', 'crawl-draft-card' + (isPicked ? ' is-selected' : ''));
      const pickBtn = button('', () => {
        selectedOfferCardId = cardId;
        playSfx('cursor');
        renderCardDraftPanel(run);
      }, 'crawl-offer-btn');
      pickBtn.dataset.offerCard = String(cardId);
      pickBtn.setAttribute('aria-pressed', String(isPicked));
      pickBtn.append(createCardView(card, hooks.visual(cardId), {variant: 'hand'}));
      const detailBtn = button(t('cardDetails2'), () => hooks.showCard(cardId));
      wrap.append(pickBtn, detailBtn);
      offers.append(wrap);
    }

    const blocks: HTMLElement[] = [title, offers];

    if (selectedOfferCardId !== null) {
      const swapTitle = element('p', 'crawl-swap-prompt', t('crawlSwapPrompt', nameOf(selectedOfferCardId)));
      const swapGrid = element('div', 'crawl-swap-grid');
      swapGrid.id = 'crawlSwapGrid';
      run.deck.forEach((deckCardId, index) => {
        const card = byId.get(deckCardId);
        if (!card) return;
        const legal = canSwapCardAt(run.deck, selectedOfferCardId!, index);
        const slotBtn = button('', () => {
          if (!store.activeRun || selectedOfferCardId === null) return;
          playSfx('confirm');
          const next = applyCardDraftChoice(store.activeRun, selectedOfferCardId, index);
          selectedOfferCardId = null;
          updateRun(next);
          renderRunView();
        }, 'crawl-swap-slot');
        slotBtn.disabled = !legal;
        slotBtn.dataset.deckIndex = String(index);
        slotBtn.dataset.cardId = String(deckCardId);
        slotBtn.append(createCardView(card, hooks.visual(deckCardId), {variant: 'hand', lazy: true}));
        swapGrid.append(slotBtn);
      });
      blocks.push(swapTitle, swapGrid);
    }

    const skipBtn = button(t('crawlSkipDraft'), () => {
      if (!store.activeRun) return;
      playSfx('cancel');
      selectedOfferCardId = null;
      const next = applyCardDraftChoice(store.activeRun, null);
      updateRun(next);
      renderRunView();
    });
    skipBtn.id = 'crawlSkipDraft';
    blocks.push(element('div', 'button-row crawl-draft-actions'));
    blocks[blocks.length - 1].append(skipBtn);

    bodyPanel.replaceChildren(...blocks);
  }

  function renderRelicDraftPanel(run: CrawlRunState) {
    const locale = getLocale();
    const title = element('h3', 'crawl-panel-title', t('crawlDraftRelicTitle'));
    const offers = element('div', 'crawl-relic-offers');
    offers.id = 'crawlRelicOffers';

    for (const id of run.pendingRelicDraft) {
      const spec = findMateria(id);
      const txt = materiaText(id, locale);
      const cardBtn = button('', () => {
        if (!store.activeRun) return;
        playSfx('confirm');
        const next = applyRelicDraftChoice(store.activeRun, id);
        updateRun(next);
        renderRunView();
      }, 'crawl-relic-card');
      cardBtn.dataset.offerRelic = id;
      cardBtn.dataset.color = spec.color;
      const orb = element('span', 'materia-orb materia-orb--lg');
      orb.dataset.color = spec.color;
      orb.setAttribute('aria-hidden', 'true');
      cardBtn.append(orb, element('strong', '', txt.name), element('p', '', txt.description));
      offers.append(cardBtn);
    }

    const skipBtn = button(t('crawlSkipDraft'), () => {
      if (!store.activeRun) return;
      playSfx('cancel');
      const next = applyRelicDraftChoice(store.activeRun, null);
      updateRun(next);
      renderRunView();
    });
    skipBtn.id = 'crawlSkipDraft';
    const actions = element('div', 'button-row crawl-draft-actions');
    actions.append(skipBtn);

    bodyPanel.replaceChildren(title, offers, actions);
  }

  function renderCampfirePanel(run: CrawlRunState) {
    const title = element('h3', 'crawl-panel-title', `${NODE_ICON.campfire} ${t('crawlNodeCampfire')}`);
    const grid = element('div', 'crawl-choice-grid');
    grid.id = 'crawlCampfireChoices';
    const defs: Array<{id: 'rest' | 'upgrade-pack' | 'attune'; label: string; desc: string}> = [
      {id: 'rest', label: t('crawlCampRest'), desc: `♥ ${run.lives}/${run.maxLives} → ${Math.min(run.maxLives, run.lives + 1)}/${run.maxLives}`},
      {id: 'upgrade-pack', label: t('crawlCampDraft'), desc: t('crawlDraftCardTitle')},
      {id: 'attune', label: t('crawlCampAttune'), desc: run.gold >= 100 ? `◆ ${run.gold} GP → -100 GP` : `◆ ${run.gold} GP → +50 GP`},
    ];
    for (const def of defs) {
      const btn = button('', () => {
        if (!store.activeRun) return;
        playSfx('confirm');
        const next = resolveCampfireChoice(store.activeRun, def.id);
        selectedOfferCardId = null;
        updateRun(next);
        renderRunView();
      }, 'crawl-choice-card');
      btn.dataset.campfireChoice = def.id;
      btn.append(element('strong', '', def.label), element('p', 'muted', def.desc));
      grid.append(btn);
    }
    const blocks: HTMLElement[] = [title, grid];

    // Materia Shop: deterministic GP-priced Materia offers
    const locale = getLocale();
    const shop = element('section', 'crawl-camp-section crawl-materia-shop');
    shop.id = 'crawlMateriaShop';
    shop.append(element('h4', 'crawl-camp-heading', t('crawlMateriaShopTitle')));
    const shopRow = element('div', 'crawl-camp-row');
    const owned = new Set<MateriaId>(run.relics);
    const offers = run.shopOffers ?? [];
    for (const offer of offers) {
      const spec = findMateria(offer.materiaId);
      const txt = materiaText(offer.materiaId, locale);
      const isOwned = owned.has(offer.materiaId);
      const btn = button('', () => {
        if (!store.activeRun) return;
        playSfx('confirm');
        updateRun(buyCampfireShopRelic(store.activeRun, offer.materiaId));
        renderRunView();
      }, 'crawl-relic-card crawl-shop-card');
      btn.dataset.shopMateria = offer.materiaId;
      btn.dataset.color = spec.color;
      btn.disabled = isOwned || run.gold < offer.cost;
      const orb = element('span', 'materia-orb');
      orb.dataset.color = spec.color;
      orb.setAttribute('aria-hidden', 'true');
      btn.append(
        orb,
        element('strong', '', txt.name),
        element('p', 'muted', txt.description),
        element('span', 'crawl-price', isOwned ? t('crawlMateriaOwned') : t('crawlMateriaBuy', offer.cost)),
      );
      shopRow.append(btn);
    }
    if (!offers.length) shopRow.append(element('p', 'muted', t('crawlShopEmpty')));
    shop.append(shopRow);

    // Master Materia Forge: Lv.1 -> ★ Lv.2
    const forge = element('section', 'crawl-camp-section crawl-master-forge');
    forge.id = 'crawlMasterForge';
    forge.append(element('h4', 'crawl-camp-heading', t('crawlMasterForgeTitle')));
    const forgeList = element('div', 'crawl-camp-row');
    const mastered = new Set<MateriaId>(run.masteredRelics ?? []);
    for (const id of run.relics) {
      if (mastered.has(id)) continue;
      const spec = findMateria(id);
      const txt = materiaText(id, locale);
      const row = element('div', 'crawl-forge-row');
      const orb = element('span', 'materia-orb');
      orb.dataset.color = spec.color;
      orb.setAttribute('aria-hidden', 'true');
      const masterBtn = button(t('crawlMasterBtn', MATERIA_MASTER_COST), () => {
        if (!store.activeRun) return;
        playSfx('confirm');
        updateRun(masterMateriaAtCampfire(store.activeRun, id));
        renderRunView();
      }, 'crawl-master-btn');
      masterBtn.dataset.masterMateria = id;
      masterBtn.disabled = run.gold < MATERIA_MASTER_COST;
      row.append(orb, element('strong', '', txt.name), masterBtn);
      forgeList.append(row);
    }
    if (!forgeList.children.length) forgeList.append(element('p', 'muted', t('crawlMasterNone')));
    forge.append(forgeList);

    blocks.push(shop, forge);
    bodyPanel.replaceChildren(...blocks);
  }

  function renderEventPanel(run: CrawlRunState) {
    const eventId = run.activeEventId ?? 'gold-saucer-wheel';
    const txt = crawlEventText(eventId, getLocale());
    const title = element('h3', 'crawl-panel-title', `${NODE_ICON.event} ${txt.title}`);
    const desc = element('p', 'crawl-event-desc', txt.description);
    const grid = element('div', 'crawl-choice-grid');
    grid.id = 'crawlEventChoices';

    ([0, 1] as const).forEach(choiceIdx => {
      const btn = button('', () => {
        if (!store.activeRun) return;
        playSfx('confirm');
        const next = resolveEventChoice(store.activeRun, choiceIdx);
        selectedOfferCardId = null;
        updateRun(next);
        renderRunView();
      }, 'crawl-choice-card');
      btn.dataset.eventChoice = String(choiceIdx);
      btn.append(element('strong', '', txt.choices[choiceIdx]));
      grid.append(btn);
    });

    bodyPanel.replaceChildren(title, desc, grid);
  }

  function renderEndPanel(run: CrawlRunState) {
    const won = run.phase === 'victory';
    const box = element('div', `crawl-end crawl-end--${won ? 'victory' : 'defeat'}`);
    box.id = 'crawlEndSummary';
    box.append(
      element('h3', 'crawl-panel-title', `${won ? '★ ' : ''}${t(won ? 'victory' : 'defeat')} · ${t('crawlTab')}`),
      element('p', '', `${actStageText(run)} · ${t('crawlHeatLabel', run.heat)} · ◆ ${run.gold} GP`),
    );
    const backBtn = button(t('back'), () => {
      playSfx('confirm');
      finishedRunView = null;
      showHub();
    }, 'primary');
    backBtn.id = 'crawlFinishToHub';
    if (won) {
      const endlessBtn = button(t('crawlEnterEndless'), () => {
        playSfx('confirm');
        const next = enterEndlessAbyss(run);
        store = {...store, activeRun: next};
        finishedRunView = null;
        selectedOfferCardId = null;
        const ledgerChanged = syncMidRunLedger(next);
        persistStore(ledgerChanged);
        renderRunView();
      }, 'primary crawl-endless-btn');
      endlessBtn.id = 'crawlEnterEndless';
      box.append(endlessBtn);
    }
    box.append(backBtn);
    bodyPanel.replaceChildren(box);
  }

  function renderBattleStage(nextFocus?: string) {
    if (!activeGame || !activeBattleNode || !activeSettings) return;
    const view = presentation.frame ?? publicMatch(activeGame);
    const opening = presentation.canMulligan;
    const locked = !presentation.canPlay && !opening;
    if (!presentation.canPlay) {
      selected = null;
      pending = null;
      aimed = null;
    }
    const scoring = presentation.effect?.scoring;
    const visibleScores = scoring && !scoring.totals
      ? scoring.result.awards.slice(0, scoring.revealed).reduce<[number, number]>(([a, b], [x, y]) => [a + x, b + y], [0, 0])
      : view.result.scores;
    const finished = presentation.phase === 'Result';
    const moves = playerMoves();
    const active = document.activeElement as HTMLElement | null;
    const focus = nextFocus ?? (root.contains(active) ? active?.dataset.crawlFocus : undefined);
    const available = new Map(moves.filter(m => m.handIndex === selected).map(m => [cellKey(m.row, m.col), m]));
    const picked = selected === null ? undefined : byId.get(view.hand[selected]);
    const previewPos = pending ?? (picked && aimed !== null ? {row: Math.floor(aimed / COLS), col: aimed % COLS} : null);
    const previewIndex = previewPos ? previewPos.row * COLS + previewPos.col : null;
    const pawn = new Set(picked && previewPos ? previewInfluence(picked, previewPos.row, previewPos.col, 0).map(([r, c]) => cellKey(r, c)) : []);
    const effect = new Set(picked && previewPos ? previewEffects(picked, previewPos.row, previewPos.col, 0).map(([r, c]) => cellKey(r, c)) : []);
    const blockedAim = Boolean(picked && aimed !== null && !pending);

    stage.dataset.presentationPhase = presentation.phase;
    stage.dataset.turn = String(presentation.effect?.actor ?? view.turn);
    stage.dataset.crawlPhase = finished ? 'finished' : opening ? 'mulligan' : 'playing';

    const phaseLabels: Record<string, string> = {
      Suspended: t('paused'), Mulligan: t('mulligan'), PlayerSelect: t('yourTurn'), Preview: t('placementPreview'),
      PlayerCommit: t('confirmPlay'), PlayerResolve: t('resolvingYourMove'), OpponentTurn: t('computersTurn'),
      OpponentCommit: t('computerIsPlaying'), OpponentResolve: t('resolvingComputersMove'),
      MatchEnd: t('finalScoring'), Result: t('matchOver'),
    };
    stageTitle.textContent = phaseLabels[presentation.phase] ?? nodeKindLabel(activeBattleNode.kind);
    playerLabel.textContent = t('player');
    playerCount.textContent = t('handAndDeckCounts', view.hand.length, view.deckCounts[0]);
    enemyName.textContent = crawlOpponentLabel(activeBattleNode.opponentId);
    enemyCount.textContent = `${difficultyName(activeSettings.difficulty)} · ${t('handAndDeckCounts', view.enemyHandCount, view.deckCounts[1])}`;
    score0.textContent = String(visibleScores[0]);
    score1.textContent = String(visibleScores[1]);

    battleMetaBar.replaceChildren(
      element('strong', '', `${NODE_ICON[activeBattleNode.kind]} ${nodeKindLabel(activeBattleNode.kind)} · ${crawlOpponentLabel(activeBattleNode.opponentId)}`),
      element('span', 'muted', difficultyName(activeSettings.difficulty)),
    );

    mulliganPrompt.textContent = t('selectCardsToReplaceThenConfirm');
    handHeadingTitle.textContent = t('hand');
    handHelp.textContent = opening
      ? t('selectCardsToReplaceThenConfirm')
      : presentation.busy
        ? t('resolvingTheMove2')
        : picked
          ? t('legalPlacementCount', displayName(picked.id, picked.name), available.size)
          : t('selectCardSelectTileConfirm');

    statusLine.textContent = presentation.busy
      ? t('presentationLocked', phaseLabels[presentation.phase] ?? '')
      : opening
        ? t('mulliganHint')
        : finished
          ? t('matchOver')
          : !moves.length
            ? t('noLegalPlaysYouCanPass')
            : pending
              ? t('pendingPlacement', displayName(view.hand[pending.handIndex], byId.get(view.hand[pending.handIndex])!.name), pending.row + 1, pending.col + 1)
              : t('selectCardSelectTileConfirm');

    board.setAttribute('aria-label', t('boardWith3RowsAnd5ColumnsUse'));
    hand.setAttribute('aria-label', t('hand'));

    for (const side of [0, 1] as const) {
      scores[side].replaceChildren(...view.result.rows.map((row, r) => {
        const revealed = !scoring || r < scoring.revealed;
        const awarded = scoring ? scoring.result.awards[r] : view.result.awards[r];
        const cls = ['lane-score', row[side] > row[1 - side] ? 'winning' : '',
          scoring && r === scoring.revealed - 1 ? 'scoring-now' : '',
          scoring && revealed && awarded[side] > 0 ? 'scoring-won' : '',
          scoring && revealed && awarded[side] === 0 && awarded[1 - side] > 0 ? 'scoring-lost' : ''].filter(Boolean).join(' ');
        const node = element('div', cls);
        node.append(document.createTextNode(String(row[side])));
        node.setAttribute('aria-label', t('replayLanePower', r + 1, side + 1, row[side]));
        return node;
      }));
    }

    const activeCell = aimed ?? lastBoard ?? 0;
    board.replaceChildren(...view.board.flatMap((line, row) => line.map((tile, col) => {
      const index = row * COLS + col;
      const key = cellKey(row, col);
      const move = available.get(key);
      const isTarget = pending?.row === row && pending.col === col;
      const isAimed = aimed === index;
      const blocked = isAimed && selected !== null && !move;
      const occupation = tile.card ? `occupied owner-${tile.card.owner}` : tile.owner === null ? '' : `pawn-${tile.owner}`;
      const cls = ['tile', occupation, move ? 'legal' : '', isTarget ? 'pending' : '',
        blocked ? 'blocked-target' : '',
        pawn.has(key) ? 'preview-pawn' : '', effect.has(key) ? 'preview-effect' : ''].filter(Boolean).join(' ');
      const node = button('', () => {
        if (locked) return;
        aimed = index;
        lastBoard = index;
        if (move) { playSfx('cursor'); pending = move; renderBattleStage('cell-' + key); }
        else if (tile.card) { playSfx('confirm'); hooks.showCard(tile.card.id); }
        else if (selected !== null) { playSfx('cancel'); pending = null; renderBattleStage('cell-' + key); }
      }, cls);
      node.disabled = locked;
      node.tabIndex = index === activeCell ? 0 : -1;
      node.dataset.cell = key;
      node.dataset.index = String(index);
      node.dataset.crawlFocus = 'cell-' + key;
      node.dataset.legal = String(Boolean(move));
      node.onmouseenter = () => { if (tile.card) updatePeek(tile.card); };
      node.onmouseleave = () => updatePeek(null);
      if (tile.card) {
        node.append(placedCardView(tile.card, hooks.visual(tile.card.id)));
      } else {
        node.append(boardPawns(tile.owner, tile.pawns));
      }
      const bonusBadge = tileBonusBadge(tile.tileBonus);
      if (bonusBadge) node.append(bonusBadge);
      const tileLabel = tile.card
        ? `${nameOf(tile.card.id)} · ${t('power')} ${tile.card.power}`
        : tile.owner === null ? t('empty2') : t('replayPawnCount', tile.owner + 1, tile.pawns);
      node.setAttribute('aria-label', `${row + 1}-${col + 1} · ${tileLabel}${tileBonusAriaSuffix(tile.tileBonus)}`);
      return node;
    })));

    hand.replaceChildren(...view.hand.map((cardId, i) => {
      const card = byId.get(cardId)!;
      const isSelected = opening ? selectedMulligan.has(i) : selected === i;
      const btn = button('', () => {
        if (locked) return;
        focusedHand = i;
        if (opening) {
          if (selectedMulligan.has(i)) selectedMulligan.delete(i);
          else selectedMulligan.add(i);
          playSfx('cursor');
          renderBattleStage('hand-' + i);
          return;
        }
        selected = selected === i ? null : i;
        pending = null;
        aimed = null;
        playSfx('cursor');
        renderBattleStage('hand-' + i);
      }, `hand-card${isSelected ? ' selected' : ''}`);
      btn.disabled = locked;
      btn.dataset.handIndex = String(i);
      btn.dataset.crawlFocus = 'hand-' + i;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.setAttribute('aria-label', nameOf(cardId));
      btn.append(createCardView(card, hooks.visual(cardId), {variant: 'hand'}));
      return btn;
    }));

    updateGhostPreview(picked, previewIndex, Boolean(pending));
    applyLivePreview(pending);
    effects.update(presentation.effect);
    const rivalFlight = table.querySelector<HTMLElement>('.match-rival-flight:not(:has(.qb-card))');
    const revealed = byId.get(presentation.effect?.placement?.cardId ?? -1);
    if (rivalFlight && revealed) rivalFlight.append(createCardView(revealed, hooks.visual(revealed.id), {variant: 'board'}));
    const inspectedId = activeCardId();
    const browsingCard = view.hand[focusedHand] !== undefined ? byId.get(view.hand[focusedHand]) : picked;
    handFocus.update(browsingCard, picked, locked);

    confirmMulliganBtn.textContent = t('confirmMulligan');
    confirmMulliganBtn.hidden = !opening;
    confirmMulliganBtn.disabled = !opening;

    confirmPlayBtn.textContent = t('confirmPlay');
    confirmPlayBtn.hidden = opening || finished || !pending;
    confirmPlayBtn.disabled = !pending || !presentation.canPlay;

    passBtn.textContent = t('gamepadHoldPass');
    passBtn.hidden = opening || finished;
    passBtn.disabled = !presentation.canPlay;

    skipAnimBtn.textContent = t('skipAnimation');
    skipAnimBtn.hidden = !presentation.busy;

    detailsBtn.textContent = t('cardDetails2');
    detailsBtn.hidden = inspectedId === undefined;

    continueAfterBattleBtn.hidden = !finished;
    if (finished && battleResolvedSummary) {
      const s = battleResolvedSummary;
      continueAfterBattleBtn.textContent = s.nextPhase === 'battle'
        ? t('continueGame')
        : s.nextPhase === 'victory' || s.nextPhase === 'defeat'
          ? t('matchResult2')
          : t('continueGame');

      const heading = element('h3', '', `${t(s.victory ? 'victory' : 'defeat')} · ${scorePair(s.effectiveScores)}`);
      const summaryLine = element('p', 'crawl-result-meta',
        [
          s.goldEarned > 0 ? `+${s.goldEarned} GP` : '',
          s.drawConverted ? 'Counter!' : '',
          s.lifeRecovered ? '+1 ♥' : '',
          s.phoenixTriggered ? 'Phoenix ♥1' : '',
        ].filter(Boolean).join(' · '));
      const nodes: HTMLElement[] = [heading];
      if (summaryLine.textContent) nodes.push(summaryLine);
      if (isBanterEnabled() && activeBattleNode.opponentId) {
        const b = getChallengerBanter(activeBattleNode.opponentId, getLocale());
        if (b) {
          nodes.push(createResultBanterBlock(
            crawlOpponentLabel(activeBattleNode.opponentId),
            s.victory ? b.playerWin : b.playerLoss,
          ));
        }
      }
      nodes.push(laneTable(view.result.rows, view.result.awards));
      resultBox.replaceChildren(...nodes);
    } else {
      resultBox.replaceChildren();
    }

    if (focus) {
      root.querySelector<HTMLElement>(`[data-crawl-focus="${focus}"]:not(:disabled)`)?.focus({preventScroll: true});
    }
  }

  function renderRunView() {
    const run = currentDisplayedRun();
    if (!run) {
      showHub();
      return;
    }
    hub.hidden = true;
    runShell.hidden = false;
    renderHud();

    if (run.phase === 'battle') {
      if (!activeGame) launchBattleForActiveRun();
      else renderBattleStage();
      return;
    }

    tearDownBattle();
    bodyPanel.hidden = false;
    switch (run.phase) {
      case 'map': renderMapPanel(run); break;
      case 'reward-card': renderCardDraftPanel(run); break;
      case 'reward-relic': renderRelicDraftPanel(run); break;
      case 'campfire': renderCampfirePanel(run); break;
      case 'event': renderEventPanel(run); break;
      case 'victory':
      case 'defeat': renderEndPanel(run); break;
    }
  }

  function showHub() {
    tearDownBattle();
    screen = 'hub';
    runShell.hidden = true;
    hub.hidden = false;
    renderHub();
    (hub.querySelector<HTMLElement>('#crawlResume, #crawlStart') ?? hub.querySelector<HTMLElement>('h2'))?.focus({preventScroll: true});
  }

  function leave() {
    tearDownBattle();
  }

  function localize() {
    if (screen === 'hub') renderHub();
    else renderRunView();
  }

  board.addEventListener('pointerover', event => {
    if (!activeGame || selected === null || !presentation.canPlay) return;
    const node = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-index]');
    if (!node?.dataset.index) return;
    const idx = Number(node.dataset.index);
    const legal = legalMoves(activeGame, 0).filter(m => m.handIndex === selected);
    applyLivePreview(legalTarget(legal, idx));
  });
  board.addEventListener('pointerleave', () => applyLivePreview(pending));

  return {
    showHub,
    leave,
    localize,
    ledger: () => store.ledger,
    activeRun: () => store.activeRun,
  };
}
