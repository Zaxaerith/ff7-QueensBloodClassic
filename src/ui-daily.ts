/* Daily Challenge View (#view-daily):
   Deterministic daily seed & 2 mutators, Bronze/Silver/Gold medal targets, Streak tracking,
   Loaner vs Selected Deck toggle, full FrameUI v3 MatchPresentation Battle Stage,
   qbclassic.daily.v1 persistence, Trophy sync, and 1-click Copy Daily Result Card. */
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
  applyDailyPostMulligan, buildDailyMatchSettings, dailySummary, formatDailyShareCard,
  generateDailyChallenge, readDailyStore, recordDailyAttempt, toLocalDateKey, writeDailyStore,
  type DailyChallengeSpec, type DailyDeckMode, type DailyMatchSettings, type DailyMedal,
  type DailyStore, type DailySummary,
} from './daily-challenge.js';
import {
  COLS, legalMoves, mulligan, outcome, pass, play, previewEffects, previewInfluence,
  type Game, type Move, type PlacedCard,
} from './engine.js';
import {displayName} from './i18n/card-names.js';
import {dailyMutatorText} from './i18n/daily-i18n.js';
import {deckLabel, difficultyName, opponentName, presetName} from './i18n/game-labels.js';
import {getLocale, t} from './i18n/index.js';
import {legalTarget} from './input/match-cursor.js';
import {batchLegendaryVfx} from './match-effects.js';
import {startMatch} from './match-flow.js';
import {MatchPresentation, publicMatch} from './match-presentation.js';
import {simulateMovePreview} from './move-preview.js';
import type {SfxCue} from './sfx.js';
import {boardPawns, observeTable, placedCardView, tileBonusAriaSuffix, tileBonusBadge} from './ui-board.js';
import {validateDeck, type SavedDeck, type StoragePort} from './ui-data.js';
import {button, element, notice} from './ui-dom.js';
import {PassHold} from './ui-gamepad.js';
import {mountHandFocus} from './ui-hand-focus.js';
import {
  applyMovePreviewOverlay, createResultBanterBlock, isBanterEnabled,
  mountClassicBanter, mountMatchFeedback,
} from './ui-match-feedback.js';
import type {CardVisual} from './visuals.js';
import '../site/match-presentation.css';
import '../site/daily-tutorial.css';

export interface DailyHooks {
  visual: (id: number) => CardVisual;
  showCard: (id: number) => void;
  deck: () => SavedDeck;
  storage: StoragePort | null;
  dateKey?: () => string;
  audio?: {controller: AudioController; visible: () => boolean};
  onDailyChange?: (summary: DailySummary, store: DailyStore) => void;
  onMatchCompleted?: (game: Game, context: MatchTrophyContext) => void;
}

const nameOf = (id: number) => displayName(id, byId.get(id)!.name);
const cellKey = (row: number, col: number) => `${row}-${col}`;
const scorePair = ([you, opponent]: readonly [number, number]) => `${you} : ${opponent}`;

const MEDAL_ICON: Record<DailyMedal, string> = {
  bronze: '🥉',
  silver: '🥈',
  gold: '🥇',
};

function medalLabel(medal: DailyMedal): string {
  if (medal === 'gold') return t('medalGold');
  if (medal === 'silver') return t('medalSilver');
  return t('medalBronze');
}

function dailyOpponentInfo(opponentId: string): {name: string; rewardCardId: number} {
  if (opponentId === SHADOWBLOOD_QUEEN_ID) {
    return {
      name: opponentName(shadowbloodQueen.id, shadowbloodQueen.name),
      rewardCardId: shadowbloodQueen.rewardCardId,
    };
  }
  const npc = findChallenger(opponentId);
  return {
    name: opponentName(opponentId, npc?.name ?? opponentId),
    rewardCardId: npc?.rewardCardId ?? 1,
  };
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

export function mountDaily(root: HTMLElement, hooks: DailyHooks) {
  const initialRead = readDailyStore(hooks.storage);
  let store: DailyStore = initialRead.data;
  let recoveryRaw: string | null = initialRead.corrupted ? initialRead.raw : null;

  let deckMode: DailyDeckMode = 'loaner';
  let screen: 'lobby' | 'stage' = 'lobby';
  let activeSpec: DailyChallengeSpec | null = null;
  let activeSettings: DailyMatchSettings | null = null;
  let activeGame: Game | null = null;
  let postMulliganApplied = false;
  let battleSettled = false;
  let lastBattleMedal: DailyMedal | null = null;
  let lastShareText = '';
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

  const lobby = element('section', 'window daily-lobby');
  lobby.id = 'dailyLobby';

  const stage = element('section', 'battle-window frame-battle daily-stage');
  stage.id = 'dailyStage';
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
  stageTitle.id = 'dailyWho';
  stageTitle.tabIndex = -1;

  const rivalSide = element('div', 'frame-side frame-side--rival');
  const score1 = element('b', '', '0');
  const rivalMeta = element('div');
  const enemyName = element('strong');
  const enemyCount = element('span');
  rivalMeta.append(enemyName, enemyCount);
  rivalSide.append(score1, rivalMeta);
  matchTop.append(playerSide, stageTitle, rivalSide);

  const mutatorHud = element('div', 'daily-hud-strip');
  mutatorHud.id = 'dailyHudStrip';

  const table = element('div', 'board-layout frame-table daily-table');
  const scores = [element('div', 'lane-scores'), element('div', 'lane-scores')] as const;
  const board = element('div', 'board');
  board.id = 'dailyBoard';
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
  peek.id = 'dailyBoardPeek';
  peek.setAttribute('role', 'tooltip');
  peek.hidden = true;

  const feedbackBar = element('div', 'battle-feedback daily-feedback');
  const statusLine = element('p');
  statusLine.setAttribute('role', 'status');
  const feedbackLine = element('p');
  feedbackLine.setAttribute('aria-live', 'polite');
  feedbackBar.append(statusLine, feedbackLine);

  const handArea = element('div', 'hand-area daily-hand-area');
  const handHeading = element('div', 'hand-heading');
  const handHeadingTitle = element('strong', '', t('hand'));
  const handHelp = element('span');
  handHeading.append(handHeadingTitle, handHelp);
  const hand = element('div', 'battle-hand daily-hand');
  hand.id = 'dailyHand';
  hand.setAttribute('role', 'group');
  handArea.append(handHeading, hand);
  const handFocus = mountHandFocus(handArea, hooks.showCard, 'dailyHandFocus');

  const commands = element('div', 'battle-actions daily-actions');
  const confirmMulliganBtn = button('', commitMulligan, 'primary');
  confirmMulliganBtn.id = 'dailyConfirmMulligan';
  confirmMulliganBtn.hidden = true;
  const confirmPlayBtn = button('', confirmPlay, 'primary');
  confirmPlayBtn.id = 'dailyConfirmPlay';
  confirmPlayBtn.hidden = true;
  const passBtn = button('', () => passTurn());
  passBtn.id = 'dailyPass';
  const retryBtn = button('', () => { playSfx('confirm'); startDailyBattle(); }, 'primary');
  retryBtn.id = 'dailyRetry';
  retryBtn.hidden = true;
  const skipAnimBtn = button('', () => presentation.skip());
  skipAnimBtn.id = 'dailySkipAnim';
  skipAnimBtn.hidden = true;
  const detailsBtn = button('', () => {
    const id = activeCardId();
    if (id !== undefined) hooks.showCard(id);
  });
  detailsBtn.id = 'dailyDetails';
  const backBtn = button('', () => { playSfx('cancel'); showLobby(); });
  backBtn.id = 'dailyBack';
  const speedLabel = element('label', 'presentation-tools daily-fast-toggle');
  const fastCheck = element('input') as HTMLInputElement;
  fastCheck.type = 'checkbox';
  fastCheck.id = 'dailyFast';
  fastCheck.onchange = () => presentation.setFast(fastCheck.checked);
  const fastText = element('span', '', t('fastAnimationsThisSession'));
  speedLabel.append(fastCheck, fastText);
  commands.append(
    confirmMulliganBtn, confirmPlayBtn, passBtn, retryBtn,
    skipAnimBtn, detailsBtn, backBtn, speedLabel,
  );

  const resultBox = element('div', 'match-result daily-result');
  resultBox.id = 'dailyResult';
  resultBox.setAttribute('aria-live', 'polite');

  stage.append(matchTop, mutatorHud, table, peek, feedbackBar, handArea, commands, resultBox);
  root.append(lobby, stage);
  observeTable(table);

  const effects = mountMatchFeedback(table, board, {feedback: feedbackBar, hand});
  const banter = mountClassicBanter(table);
  const botClient = new BotClient();
  const passHold = new PassHold();
  let passPointerId: number | null = null;
  let passFrame: number | null = null;

  function todayDateKey(): string {
    return hooks.dateKey?.() ?? toLocalDateKey();
  }

  function currentSpec(): DailyChallengeSpec {
    return generateDailyChallenge(todayDateKey());
  }

  function playSfx(cue: SfxCue, options?: {skipIfVictoryTrack?: boolean}) {
    try { hooks.audio?.controller.playSfx?.(cue, options); }
    catch { /* Audio is optional. */ }
  }

  function persistStore() {
    const err = writeDailyStore(hooks.storage, store, recoveryRaw);
    if (!err) recoveryRaw = null;
    hooks.onDailyChange?.(dailySummary(store), store);
  }

  function copyShareCard(text: string) {
    lastShareText = text;
    try { void navigator?.clipboard?.writeText?.(text); } catch { /* Clipboard optional. */ }
    playSfx('confirm');
    notice(t('dailyCardCopied'));
  }

  function resumeAudio() {
    if (!activeGame || !activeSpec || !hooks.audio?.visible()) return;
    const trackHint = activeSpec.opponentId === SHADOWBLOOD_QUEEN_ID ? 'bossLoop' : 'challengeLoop';
    try {
      audioSession = hooks.audio.controller.startOrResumeMatch(
        `daily-${activeSpec.dateKey}-${activeSettings?.mode ?? 'loaner'}`,
        activeGame.phase,
        'live',
        trackHint,
      );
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
    if (!activeGame || !activeSpec || !activeSettings || activeGame.phase !== 'finished') return;
    if (battleSettled) return;
    battleSettled = true;

    const res = outcome(activeGame);
    const recorded = recordDailyAttempt(store, activeSpec, {
      winner: res.winner,
      scores: res.scores,
      usedLoaner: activeSettings.mode === 'loaner',
    });
    store = recorded.store;
    lastBattleMedal = recorded.medal;
    const entry = store.history[activeSpec.dateKey];
    lastShareText = entry ? formatDailyShareCard(activeSpec.dateKey, entry, store.currentStreak) : '';
    persistStore();

    const npc = findChallenger(activeSpec.opponentId);
    const tier = npc?.tier;
    hooks.onMatchCompleted?.(activeGame, {
      mode: 'daily',
      deck: activeSettings.deck,
      ...(tier ? {opponentTier: tier} : {}),
      isBoss: activeSpec.opponentId === SHADOWBLOOD_QUEEN_ID,
    });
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
      renderStage();
    },
    result: () => {
      settleBattleIfNeeded();
      renderStage();
      (resultBox.querySelector<HTMLElement>('#dailyCopyResult') ?? retryBtn).focus({preventScroll: true});
    },
    paused: () => pauseAudio(),
    matchEnded: (sequence, winner) => {
      if (audioSession && hooks.audio?.visible()) hooks.audio.controller.enterScoring(audioSession, sequence, winner);
    },
    totalsRevealed: sequence => {
      if (audioSession && hooks.audio?.visible()) hooks.audio.controller.revealResult(audioSession, sequence);
      if (lastBattleMedal) playSfx('fanfareLite', {skipIfVictoryTrack: true});
    },
  }, () => document.documentElement?.dataset?.reduceMotion === 'true'
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches));

  // Hold-to-PASS pointer mechanics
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
    const p = passHold.progress(-5, now, presentation.canPlay);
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
    passHold.begin(-5, typeof performance !== 'undefined' ? performance.now() : Date.now());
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

  function applyDailySetupOnce() {
    if (!activeGame || !activeSpec || postMulliganApplied) return;
    if (activeGame.phase !== 'playing') return;
    postMulliganApplied = true;
    applyDailyPostMulligan(activeGame, activeSpec);
  }

  function commitMulligan() {
    if (!activeGame || !presentation.canMulligan) return;
    const indices = [...selectedMulligan].sort((a, b) => a - b);
    const g = activeGame;
    if (presentation.commitPlayer(() => {
      mulligan(g, 0, indices);
      mulligan(g, 1, []);
      applyDailySetupOnce();
    }, true)) {
      selectedMulligan.clear();
      clearSelection();
      playSfx('confirm');
      renderStage();
    }
  }

  function confirmPlay() {
    if (!activeGame || !pending || !presentation.canPlay) return;
    const move = pending;
    const g = activeGame;
    if (presentation.commitPlayer(() => { play(g, 0, move.handIndex, move.row, move.col); })) {
      clearSelection();
      playSfx('cardPlace');
      renderStage();
    }
  }

  function passTurn() {
    if (!activeGame || !presentation.canPlay) return;
    const g = activeGame;
    if (presentation.commitPlayer(() => { pass(g, 0); })) {
      clearSelection();
      playSfx('cancel');
      renderStage();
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
    postMulliganApplied = false;
    battleSettled = false;
    lastBattleMedal = null;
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

  function startDailyBattle() {
    const spec = currentSpec();
    const custom = hooks.deck();
    if (deckMode === 'custom' && validateDeck(custom.cards)) return;

    tearDownBattle();
    activeSpec = spec;
    activeSettings = buildDailyMatchSettings(spec, deckMode, custom.cards);
    activeGame = startMatch(activeSettings);
    postMulliganApplied = false;
    battleSettled = false;
    lastBattleMedal = null;
    applyDailySetupOnce();

    screen = 'stage';
    lobby.hidden = true;
    stage.hidden = false;
    resumeAudio();
    presentation.resume();
    renderStage();

    const opp = dailyOpponentInfo(spec.opponentId);
    const intro = getChallengerBanter(spec.opponentId, getLocale());
    if (intro) banter.show(opp.name, intro.intro);
    else banter.hide();
    (hand.querySelector<HTMLElement>('button:not(:disabled)') ?? stageTitle).focus({preventScroll: true});
  }

  function renderLobby() {
    const locale = getLocale();
    const spec = currentSpec();
    const opp = dailyOpponentInfo(spec.opponentId);
    const sum = dailySummary(store);
    const todayEntry = store.history[spec.dateKey];
    const customDeck = hooks.deck();
    const customError = validateDeck(customDeck.cards);

    const heading = element('h2', 'view-title', `${t('dailyTab')} · ${spec.dateKey}`);
    heading.id = 'dailyDate';
    heading.tabIndex = -1;

    const header = element('div', 'frame-library-heading daily-lobby-head');
    const statsPill = element(
      'p',
      'honor-badge daily-stats-pill',
      t('dailyStats', sum.currentStreak, sum.bestStreak, sum.totalCleared, sum.goldCount),
    );
    statsPill.id = 'dailyStats';
    header.append(heading, element('p', 'muted', t('dailyIntro')), statsPill);

    const blocks: HTMLElement[] = [header];

    // Today cleared banner + quick share card
    if (todayEntry) {
      const shareText = formatDailyShareCard(spec.dateKey, todayEntry, store.currentStreak);
      const clearedBar = element('div', 'daily-cleared-banner');
      clearedBar.id = 'dailyClearedBanner';
      clearedBar.append(
        element('strong', '', `${MEDAL_ICON[todayEntry.medal]} ${t('dailyClearedToday')} · ${medalLabel(todayEntry.medal)} · ${todayEntry.bestScore}:${todayEntry.opponentScore} (+${todayEntry.bestMargin})`),
      );
      const copyBtn = button(t('dailyCopyCard'), () => copyShareCard(shareText));
      copyBtn.id = 'dailyLobbyCopyCard';
      clearedBar.append(copyBtn);
      blocks.push(clearedBar);
    }

    // Challenge Banner: Opponent Card + Mutators + Medal Targets
    const banner = element('div', 'daily-banner');
    const oppCardWrap = element('div', 'daily-opponent-card');
    const card = byId.get(opp.rewardCardId);
    if (card) oppCardWrap.append(createCardView(card, hooks.visual(card.id), {variant: 'hand', lazy: true}));
    const oppInfo = element('div', 'daily-opponent-meta');
    oppInfo.append(
      element('strong', 'daily-opponent-name', opp.name),
      element('p', 'muted', `${difficultyName(spec.difficulty)} · ${t(spec.first === 'player' ? 'youStart' : 'computerStarts')}`),
      element('p', 'daily-targets', t(
        'dailyTargets',
        spec.targets.silverScore,
        spec.targets.silverMargin,
        spec.targets.goldScore,
        spec.targets.goldMargin,
      )),
    );
    oppCardWrap.append(oppInfo);

    const mutatorGrid = element('div', 'daily-mutators');
    mutatorGrid.id = 'dailyMutators';
    for (const mutId of spec.mutators) {
      const mText = dailyMutatorText(mutId, locale);
      const badge = element('article', 'daily-mutator-card');
      badge.dataset.mutator = mutId;
      badge.append(
        element('strong', 'daily-mutator-name', `✦ ${mText.name}`),
        element('p', 'daily-mutator-desc', mText.description),
      );
      mutatorGrid.append(badge);
    }
    banner.append(oppCardWrap, mutatorGrid);
    blocks.push(banner);

    // Deck Mode Toggle (Loaner vs My Selected Deck) + Start CTA
    const controls = element('div', 'daily-controls');
    const modeRow = element('div', 'button-row daily-deck-modes');
    modeRow.id = 'dailyDeckMode';
    const loanerBtn = button(`${t('dailyLoanerDeck')} (${presetName(spec.loanerPresetIndex)})`, () => {
      deckMode = 'loaner';
      playSfx('cursor');
      renderLobby();
    }, 'daily-mode-btn' + (deckMode === 'loaner' ? ' primary is-active' : ''));
    loanerBtn.dataset.dailyMode = 'loaner';
    loanerBtn.setAttribute('aria-pressed', String(deckMode === 'loaner'));

    const customBtn = button(`${t('dailyCustomDeck')} (${deckLabel(customDeck)})`, () => {
      deckMode = 'custom';
      playSfx('cursor');
      renderLobby();
    }, 'daily-mode-btn' + (deckMode === 'custom' ? ' primary is-active' : ''));
    customBtn.dataset.dailyMode = 'custom';
    customBtn.setAttribute('aria-pressed', String(deckMode === 'custom'));
    modeRow.append(loanerBtn, customBtn);

    const startBtn = button(t('dailyStart'), () => {
      playSfx('confirm');
      startDailyBattle();
    }, 'primary');
    startBtn.id = 'dailyStart';
    startBtn.disabled = deckMode === 'custom' && Boolean(customError);

    controls.append(modeRow, startBtn);
    if (deckMode === 'custom' && customError) {
      controls.append(element('p', 'warning', customError));
    }
    blocks.push(controls);

    lobby.replaceChildren(...blocks);
  }

  function renderStage(nextFocus?: string) {
    if (!activeGame || !activeSpec || !activeSettings) return;
    const locale = getLocale();
    const opp = dailyOpponentInfo(activeSpec.opponentId);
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
    const focus = nextFocus ?? (root.contains(active) ? active?.dataset.dailyFocus : undefined);
    const available = new Map(moves.filter(m => m.handIndex === selected).map(m => [cellKey(m.row, m.col), m]));
    const picked = selected === null ? undefined : byId.get(view.hand[selected]);
    const previewPos = pending ?? (picked && aimed !== null ? {row: Math.floor(aimed / COLS), col: aimed % COLS} : null);
    const previewIndex = previewPos ? previewPos.row * COLS + previewPos.col : null;
    const pawn = new Set(picked && previewPos ? previewInfluence(picked, previewPos.row, previewPos.col, 0).map(([r, c]) => cellKey(r, c)) : []);
    const effect = new Set(picked && previewPos ? previewEffects(picked, previewPos.row, previewPos.col, 0).map(([r, c]) => cellKey(r, c)) : []);
    const blockedAim = Boolean(picked && aimed !== null && !pending);

    stage.dataset.presentationPhase = presentation.phase;
    stage.dataset.turn = String(presentation.effect?.actor ?? view.turn);
    stage.dataset.dailyPhase = finished ? 'finished' : opening ? 'mulligan' : 'playing';

    const phaseLabels: Record<string, string> = {
      Suspended: t('paused'), Mulligan: t('mulligan'), PlayerSelect: t('yourTurn'), Preview: t('placementPreview'),
      PlayerCommit: t('confirmPlay'), PlayerResolve: t('resolvingYourMove'), OpponentTurn: t('computersTurn'),
      OpponentCommit: t('computerIsPlaying'), OpponentResolve: t('resolvingComputersMove'),
      MatchEnd: t('finalScoring'), Result: t('matchOver'),
    };
    stageTitle.textContent = phaseLabels[presentation.phase] ?? t('dailyTab');
    playerLabel.textContent = t('player');
    playerCount.textContent = t('handAndDeckCounts', view.hand.length, view.deckCounts[0]);
    enemyName.textContent = opp.name;
    enemyCount.textContent = `${difficultyName(activeSettings.difficulty)} · ${t('handAndDeckCounts', view.enemyHandCount, view.deckCounts[1])}`;
    score0.textContent = String(visibleScores[0]);
    score1.textContent = String(visibleScores[1]);

    mutatorHud.replaceChildren(
      element('strong', '', `${t('dailyTab')} · ${activeSpec.dateKey}`),
      ...activeSpec.mutators.map(m => element('span', 'daily-hud-chip', `✦ ${dailyMutatorText(m, locale).name}`)),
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
        if (move) { playSfx('cursor'); pending = move; renderStage('cell-' + key); }
        else if (tile.card) { playSfx('confirm'); hooks.showCard(tile.card.id); }
        else if (selected !== null) { playSfx('cancel'); pending = null; renderStage('cell-' + key); }
      }, cls);
      node.disabled = locked;
      node.tabIndex = index === activeCell ? 0 : -1;
      node.dataset.cell = key;
      node.dataset.index = String(index);
      node.dataset.dailyFocus = 'cell-' + key;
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
          renderStage('hand-' + i);
          return;
        }
        selected = selected === i ? null : i;
        pending = null;
        aimed = null;
        playSfx('cursor');
        renderStage('hand-' + i);
      }, `hand-card${isSelected ? ' selected' : ''}`);
      btn.disabled = locked;
      btn.dataset.handIndex = String(i);
      btn.dataset.dailyFocus = 'hand-' + i;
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

    retryBtn.textContent = t('restartSameSettings');
    retryBtn.hidden = !finished;

    skipAnimBtn.textContent = t('skipAnimation');
    skipAnimBtn.hidden = !presentation.busy;

    detailsBtn.textContent = t('cardDetails2');
    detailsBtn.hidden = inspectedId === undefined;

    backBtn.textContent = t('back');

    if (finished) {
      const outcomeKey = view.result.winner === 0 ? 'victory' : view.result.winner === 1 ? 'defeat' : 'draw';
      const heading = element('h3', '', `${t(outcomeKey)} · ${scorePair(view.result.scores)}`);
      const nodes: HTMLElement[] = [heading];
      if (lastBattleMedal) {
        nodes.push(element(
          'p',
          'daily-medal-banner',
          `${MEDAL_ICON[lastBattleMedal]} ${medalLabel(lastBattleMedal)} · 🔥 ${store.currentStreak}`,
        ));
      }
      if (lastShareText) {
        const shareBox = element('div', 'daily-share-box');
        const shareReadout = element('code', 'daily-share-text', lastShareText);
        shareReadout.id = 'dailyShareText';
        const copyBtn = button(t('dailyCopyCard'), () => copyShareCard(lastShareText), 'primary');
        copyBtn.id = 'dailyCopyResult';
        shareBox.append(shareReadout, copyBtn);
        nodes.push(shareBox);
      }
      if (isBanterEnabled() && view.result.winner !== null) {
        const b = getChallengerBanter(activeSpec.opponentId, locale);
        if (b) {
          nodes.push(createResultBanterBlock(
            opp.name,
            view.result.winner === 0 ? b.playerWin : b.playerLoss,
          ));
        }
      }
      nodes.push(laneTable(view.result.rows, view.result.awards));
      resultBox.replaceChildren(...nodes);
    } else {
      resultBox.replaceChildren();
    }

    if (focus) {
      root.querySelector<HTMLElement>(`[data-daily-focus="${focus}"]:not(:disabled)`)?.focus({preventScroll: true});
    }
  }

  function showLobby() {
    tearDownBattle();
    screen = 'lobby';
    stage.hidden = true;
    lobby.hidden = false;
    renderLobby();
    (lobby.querySelector<HTMLElement>('#dailyStart') ?? lobby.querySelector<HTMLElement>('h2'))?.focus({preventScroll: true});
  }

  function leave() {
    tearDownBattle();
  }

  function localize() {
    if (screen === 'lobby') renderLobby();
    else renderStage();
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
    showLobby,
    leave,
    localize,
    store: () => store,
    summary: () => dailySummary(store),
    activeGame: () => activeGame,
  };
}
