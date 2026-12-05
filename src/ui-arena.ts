/* Arena Draft (竞技场选牌) — 15-pick draft + 7-win / 3-loss gauntlet UI, plus the
   Custom Match Mutators drawer used by #view-prepare.
   Hub / Hall of Fame, 15-Pick Draft with live Deck Curve sidebar, Gauntlet lobby with
   win pips & strike markers, live Battle Stage (MatchPresentation, BotClient, Move Preview,
   Banter, VFX, SFX), Tier medal & Crown celebration. */
import type {MatchTrophyContext} from './achievements.js';
import {
  ARENA_DECK_SIZE, ARENA_MAX_LOSSES, ARENA_MAX_WINS, arenaTierForWins, buildArenaMatchSettings,
  createArenaRun, finalizeArenaRun, pickArenaCard, readArenaStore, resolveArenaBattleResult,
  writeArenaStore,
  type ArenaBattleResolution, type ArenaRunState, type ArenaStore,
} from './arena-draft.js';
import type {AudioController, MatchAudioSession} from './audio-controller.js';
import {SHADOWBLOOD_QUEEN_ID, shadowbloodQueen} from './boss-challengers.js';
import {botOptionsForMatch, decideBot, observeGame, type BotDifficulty} from './bot.js';
import {BotClient} from './bot-client.js';
import {byId, type Card} from './cards.js';
import {createCardView} from './card-view.js';
import {getChallengerBanter} from './challenger-banter.js';
import {findChallenger} from './challengers.js';
import {
  CUSTOM_RULES, CUSTOM_RULE_PRESETS, CUSTOM_RULE_PRESET_IDS, normalizeCustomRules,
  type CustomRuleId,
} from './custom-rules.js';
import {
  COLS, legalMoves, mulligan, outcome, pass, play, previewEffects, previewInfluence,
  type Game, type Move, type PlacedCard,
} from './engine.js';
import {describeAbilities} from './i18n/abilities.js';
import {displayName} from './i18n/card-names.js';
import {arenaTierText, customPresetText, customRuleText} from './i18n/custom-rules-i18n.js';
import {difficultyName, opponentName} from './i18n/game-labels.js';
import {getLocale, t} from './i18n/index.js';
import {legalTarget} from './input/match-cursor.js';
import {batchLegendaryVfx} from './match-effects.js';
import {startMatch, type MatchSettings} from './match-flow.js';
import {MatchPresentation, publicMatch} from './match-presentation.js';
import {simulateMovePreview} from './move-preview.js';
import type {SfxCue} from './sfx.js';
import {boardPawns, observeTable, placedCardView, tileBonusAriaSuffix, tileBonusBadge} from './ui-board.js';
import type {StoragePort} from './ui-data.js';
import {renderDeckCurve} from './ui-deck-view.js';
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
import '../site/arena.css';

export interface ArenaHooks {
  visual: (id: number) => CardVisual;
  showCard: (id: number) => void;
  storage: StoragePort | null;
  audio?: {controller: AudioController; visible: () => boolean};
  onMatchCompleted?: (game: Game, context: MatchTrophyContext) => void;
}

const nameOf = (id: number) => displayName(id, byId.get(id)!.name);
const cellKey = (row: number, col: number) => `${row}-${col}`;
const scorePair = ([you, opponent]: readonly [number, number]) => `${you} : ${opponent}`;

function arenaOpponentLabel(opponentId?: string | null): string {
  if (!opponentId) return t('computer');
  if (opponentId === SHADOWBLOOD_QUEEN_ID) return opponentName(shadowbloodQueen.id, shadowbloodQueen.name);
  const npc = findChallenger(opponentId);
  return opponentName(opponentId, npc?.name ?? opponentId);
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

function sameRules(a: readonly CustomRuleId[], b: readonly CustomRuleId[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** Custom Match Mutators drawer: 4 presets + 8 mutator checkboxes. Defaults to [] (Standard). */
export function mountCustomRulesBox(box: HTMLElement, onChange?: (rules: readonly CustomRuleId[]) => void) {
  let selected: CustomRuleId[] = [];

  function apply(next: readonly CustomRuleId[]) {
    selected = normalizeCustomRules(next);
    render();
    onChange?.(selected);
  }

  function render() {
    const locale = getLocale();
    const summary = element('summary', '', `${t('customRulesTitle')}${selected.length ? ` · ${t('customRulesActive', selected.length)}` : ''}`);
    summary.id = 'customRulesSummary';

    const presetRow = element('div', 'button-row custom-rules-presets');
    presetRow.id = 'customRulesPresets';
    presetRow.setAttribute('role', 'group');
    presetRow.setAttribute('aria-label', t('customRulesPresets'));
    for (const id of CUSTOM_RULE_PRESET_IDS) {
      const active = sameRules(selected, normalizeCustomRules(CUSTOM_RULE_PRESETS[id]));
      const btn = button(customPresetText(locale, id).name, () => apply(CUSTOM_RULE_PRESETS[id]), 'custom-rules-preset' + (active ? ' primary is-active' : ''));
      btn.dataset.preset = id;
      btn.title = customPresetText(locale, id).description;
      btn.setAttribute('aria-pressed', String(active));
      presetRow.append(btn);
    }

    const list = element('div', 'custom-rules-list');
    list.id = 'customRulesList';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', t('customRulesMutators'));
    for (const id of CUSTOM_RULES) {
      const text = customRuleText(locale, id);
      const label = element('label', 'custom-rule-option');
      const input = element('input') as HTMLInputElement;
      input.type = 'checkbox';
      input.checked = selected.includes(id);
      input.dataset.rule = id;
      input.onchange = () => apply(input.checked ? [...selected, id] : selected.filter(x => x !== id));
      const copy = element('span', 'custom-rule-copy');
      copy.append(element('strong', '', text.name), element('small', 'muted', text.description));
      label.append(input, copy);
      list.append(label);
    }
    box.replaceChildren(summary, presetRow, list);
  }

  render();
  return {
    get: (): readonly CustomRuleId[] => selected,
    set: (rules: readonly CustomRuleId[]) => apply(rules),
    localize: render,
  };
}

export function mountArena(root: HTMLElement, hooks: ArenaHooks) {
  const initialRead = readArenaStore(hooks.storage);
  let store: ArenaStore = initialRead.data;
  let recoveryRaw: string | null = initialRead.corrupted ? initialRead.raw : null;

  // Hub configuration state
  let pickedDifficulty: BotDifficulty = 'normal';
  let seedInputValue = '';

  // Run view state
  let screen: 'hub' | 'run' = 'hub';
  let finishedRunView: ArenaRunState | null = null;

  // Active battle state
  let activeGame: Game | null = null;
  let activeSettings: MatchSettings | null = null;
  let activeOpponentId: string | null = null;
  let activeRound = 0;
  let battleResolvedSummary: ArenaBattleResolution | null = null;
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
  hub.id = 'arenaHub';

  const runShell = element('div', 'crawl-run-shell');
  runShell.id = 'arenaRunShell';
  runShell.hidden = true;

  const hud = element('header', 'window crawl-hud');
  hud.id = 'arenaHud';

  const bodyPanel = element('section', 'window crawl-panel');
  bodyPanel.id = 'arenaPanel';

  // Live Battle Stage (reuses FrameUI v3 tabletop classes)
  const stage = element('section', 'battle-window frame-battle crawl-stage');
  stage.id = 'arenaStage';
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
  stageTitle.id = 'arenaWho';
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
  battleMetaBar.id = 'arenaBattleBar';

  const table = element('div', 'board-layout frame-table crawl-table');
  const scores = [element('div', 'lane-scores'), element('div', 'lane-scores')] as const;
  const board = element('div', 'board');
  board.id = 'arenaBoard';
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
  peek.id = 'arenaBoardPeek';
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
  hand.id = 'arenaHand';
  hand.setAttribute('role', 'group');
  handArea.append(handHeading, hand);
  const handFocus = mountHandFocus(handArea, hooks.showCard, 'arenaHandFocus');

  const commands = element('div', 'battle-actions crawl-actions');
  const confirmMulliganBtn = button('', commitMulligan, 'primary');
  confirmMulliganBtn.id = 'arenaConfirmMulligan';
  confirmMulliganBtn.hidden = true;
  const confirmPlayBtn = button('', confirmPlay, 'primary');
  confirmPlayBtn.id = 'arenaConfirmPlay';
  confirmPlayBtn.hidden = true;
  const passBtn = button('', () => passTurn());
  passBtn.id = 'arenaPass';
  const continueAfterBattleBtn = button('', proceedAfterBattle, 'primary');
  continueAfterBattleBtn.id = 'arenaContinueAfterBattle';
  continueAfterBattleBtn.hidden = true;
  const skipAnimBtn = button('', () => presentation.skip());
  skipAnimBtn.id = 'arenaSkipAnim';
  skipAnimBtn.hidden = true;
  const detailsBtn = button('', () => {
    const id = activeCardId();
    if (id !== undefined) hooks.showCard(id);
  });
  detailsBtn.id = 'arenaDetails';
  const speedLabel = element('label', 'presentation-tools crawl-fast-toggle');
  const fastCheck = element('input') as HTMLInputElement;
  fastCheck.type = 'checkbox';
  fastCheck.id = 'arenaFast';
  fastCheck.onchange = () => presentation.setFast(fastCheck.checked);
  const fastText = element('span', '', t('fastAnimationsThisSession'));
  speedLabel.append(fastCheck, fastText);
  commands.append(
    confirmMulliganBtn, confirmPlayBtn, passBtn,
    continueAfterBattleBtn, skipAnimBtn, detailsBtn, speedLabel,
  );

  const resultBox = element('div', 'match-result crawl-result');
  resultBox.id = 'arenaResult';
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
      if (battleResolvedSummary?.outcome === 'win') playSfx('fanfareLite', {skipIfVictoryTrack: true});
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


  function commitMulligan() {
    if (!activeGame || !presentation.canMulligan) return;
    const indices = [...selectedMulligan].sort((a, b) => a - b);
    const g = activeGame;
    if (presentation.commitPlayer(() => {
      mulligan(g, 0, indices);
      mulligan(g, 1, []);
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
    activeOpponentId = null;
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


  function renderBattleStage(nextFocus?: string) {
    if (!activeGame || !activeSettings) return;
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
    stageTitle.textContent = phaseLabels[presentation.phase] ?? t('arenaRound', activeRound);
    playerLabel.textContent = t('player');
    playerCount.textContent = t('handAndDeckCounts', view.hand.length, view.deckCounts[0]);
    enemyName.textContent = arenaOpponentLabel(activeOpponentId);
    enemyCount.textContent = `${difficultyName(activeSettings.difficulty)} · ${t('handAndDeckCounts', view.enemyHandCount, view.deckCounts[1])}`;
    score0.textContent = String(visibleScores[0]);
    score1.textContent = String(visibleScores[1]);

    battleMetaBar.replaceChildren(
      element('strong', '', `⚔ ${t('arenaRound', activeRound)} · ${arenaOpponentLabel(activeOpponentId)}`),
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
      continueAfterBattleBtn.textContent = s.finished ? t('matchResult2') : t('continueGame');

      const heading = element('h3', '', `${t(s.outcome === 'win' ? 'victory' : s.outcome === 'loss' ? 'defeat' : 'draw')} · ${scorePair(view.result.scores)}`);
      const nodes: HTMLElement[] = [heading];
      if (isBanterEnabled() && activeOpponentId && s.outcome !== 'draw') {
        const b = getChallengerBanter(activeOpponentId, getLocale());
        if (b) {
          nodes.push(createResultBanterBlock(
            arenaOpponentLabel(activeOpponentId),
            s.outcome === 'win' ? b.playerWin : b.playerLoss,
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


  function persistStore() {
    const err = writeArenaStore(hooks.storage, store, recoveryRaw);
    if (!err) recoveryRaw = null;
  }

  function updateRun(nextRun: ArenaRunState) {
    if (nextRun.phase === 'finished') {
      const nextLedger = finalizeArenaRun(store.ledger, nextRun);
      store = {version: 1, activeRun: null, ledger: nextLedger};
      finishedRunView = nextRun;
      persistStore();
      return;
    }
    store = {...store, activeRun: nextRun};
    persistStore();
  }

  function currentDisplayedRun(): ArenaRunState | null {
    return store.activeRun ?? finishedRunView;
  }

  function resumeAudio() {
    if (!activeGame || !hooks.audio?.visible()) return;
    const trackHint = activeOpponentId === SHADOWBLOOD_QUEEN_ID ? 'bossLoop' : 'challengeLoop';
    try {
      const id = `arena-${store.activeRun?.id ?? 'run'}-r${activeRound}-a${store.activeRun?.roundAttempt ?? 0}`;
      audioSession = hooks.audio.controller.startOrResumeMatch(id, activeGame.phase, 'live', trackHint);
    } catch { /* Audio is optional. */ }
  }

  function settleBattleIfNeeded() {
    if (!activeGame || !store.activeRun || store.activeRun.phase !== 'gauntlet') return;
    if (activeGame.phase !== 'finished') return;
    if (battleResolvedSummary) return;

    const res = outcome(activeGame);
    if (!battleEvaluatedTrophies) {
      battleEvaluatedTrophies = true;
      const npc = activeOpponentId ? findChallenger(activeOpponentId) : undefined;
      hooks.onMatchCompleted?.(activeGame, {
        mode: 'standard',
        deck: store.activeRun.deck,
        ...(npc?.tier ? {opponentTier: npc.tier} : {}),
        isBoss: activeOpponentId === SHADOWBLOOD_QUEEN_ID,
      });
    }

    const resolved = resolveArenaBattleResult(store.activeRun, {winner: res.winner, scores: res.scores});
    battleResolvedSummary = resolved.summary;
    updateRun(resolved.run);
  }

  function launchBattleForActiveRun() {
    const run = store.activeRun;
    if (!run || run.phase !== 'gauntlet') return;
    tearDownBattle();
    activeSettings = buildArenaMatchSettings(run);
    activeOpponentId = activeSettings.opponent?.npcId ?? null;
    activeRound = run.wins + run.losses + 1;
    activeGame = startMatch(activeSettings);
    battleResolvedSummary = null;
    battleEvaluatedTrophies = false;

    bodyPanel.hidden = true;
    stage.hidden = false;
    stage.dataset.crawlTier = activeOpponentId === SHADOWBLOOD_QUEEN_ID ? 'boss' : 'standard';
    resumeAudio();
    presentation.resume();
    renderHud();
    renderBattleStage();

    const introBanter = activeOpponentId ? getChallengerBanter(activeOpponentId, getLocale()) : null;
    if (introBanter) banter.show(arenaOpponentLabel(activeOpponentId), introBanter.intro);
    else banter.hide();
    (hand.querySelector<HTMLElement>('button:not(:disabled)') ?? stageTitle).focus({preventScroll: true});
  }

  function proceedAfterBattle() {
    playSfx('confirm');
    tearDownBattle();
    if (!currentDisplayedRun()) {
      showHub();
      return;
    }
    renderRunView();
  }

  function openDeckDialog(run: ArenaRunState, returnTo?: HTMLElement) {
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
    const curve = element('div', 'arena-deck-curve');
    renderDeckCurve(curve, run.deck);
    content.append(curve, grid);
    openDialog(t('crawlInspectDeck'), content, returnTo ? {initial: grid.querySelector<HTMLElement>('button') ?? content, returnTo} : undefined);
  }

  function pips(run: ArenaRunState): HTMLElement {
    const wrap = element('div', 'arena-pips');
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', t('arenaRecord', run.wins, run.losses));
    const wins = element('span', 'arena-pip-row arena-pip-row--wins');
    for (let i = 0; i < ARENA_MAX_WINS; i++) {
      const pip = element('span', 'arena-pip' + (i < run.wins ? ' is-won' : ''));
      pip.dataset.pip = 'win';
      wins.append(pip);
    }
    const strikes = element('span', 'arena-pip-row arena-pip-row--strikes');
    for (let i = 0; i < ARENA_MAX_LOSSES; i++) {
      const strike = element('span', 'arena-strike' + (i < run.losses ? ' is-struck' : ''), '✕');
      strike.dataset.pip = 'loss';
      strikes.append(strike);
    }
    wrap.append(wins, strikes);
    return wrap;
  }

  function renderHud() {
    const run = currentDisplayedRun();
    if (!run) {
      hud.replaceChildren();
      return;
    }
    const left = element('div', 'crawl-hud-meta');
    left.append(
      element('strong', 'crawl-hud-act', run.phase === 'draft'
        ? t('arenaPickLabel', Math.min(run.pickIndex + 1, ARENA_DECK_SIZE), ARENA_DECK_SIZE)
        : run.phase === 'gauntlet'
          ? t('arenaRound', run.wins + run.losses + 1)
          : t('arenaFinished')),
      element('span', 'crawl-hud-pill', difficultyName(run.difficulty)),
    );
    if (run.phase !== 'draft') left.append(pips(run), element('span', 'crawl-hud-pill', t('arenaRecord', run.wins, run.losses)));

    const actions = element('div', 'button-row crawl-hud-actions');
    const deckBtn = button(t('crawlInspectDeck'), () => openDeckDialog(run, deckBtn));
    deckBtn.id = 'arenaInspectDeck';
    deckBtn.hidden = run.deck.length === 0;
    const hubBtn = button(t('back'), () => {
      playSfx('cancel');
      showHub();
    });
    hubBtn.id = 'arenaReturnHub';
    actions.append(deckBtn, hubBtn);
    hud.replaceChildren(left, actions);
  }

  function renderHub() {
    const ledger = store.ledger;
    const locale = getLocale();
    const heading = element('h2', 'view-title', t('arenaTab'));
    heading.tabIndex = -1;
    const header = element('div', 'frame-library-heading crawl-hub-head');
    const statsPill = element('p', 'honor-badge crawl-hall-stats arena-hall-stats',
      t('arenaHallStats', ledger.sevenWinCrowns, ledger.bestWins, ledger.runsCompleted));
    statsPill.id = 'arenaHallStats';
    header.append(heading, element('p', 'muted', t('arenaIntro')), statsPill);

    const blocks: HTMLElement[] = [header];

    if (store.activeRun) {
      const active = store.activeRun;
      const resumeBox = element('div', 'crawl-resume arena-resume');
      const info = element('div');
      const phaseText = active.phase === 'draft'
        ? t('arenaPickLabel', Math.min(active.pickIndex + 1, ARENA_DECK_SIZE), ARENA_DECK_SIZE)
        : `${t('arenaRound', active.wins + active.losses + 1)} · ${t('arenaRecord', active.wins, active.losses)}`;
      info.append(
        element('strong', '', `${t('arenaResumeRun')} · ${phaseText}`),
        element('p', 'muted', `${difficultyName(active.difficulty)} · ${active.deck.length}/${ARENA_DECK_SIZE}`),
      );
      const btns = element('div', 'button-row');
      const resumeBtn = button(t('arenaResumeRun'), () => {
        playSfx('confirm');
        finishedRunView = null;
        screen = 'run';
        renderRunView();
      }, 'primary');
      resumeBtn.id = 'arenaResume';
      const abandonBtn = button(t('arenaAbandonRun'), () => {
        playSfx('cancel');
        store = {...store, activeRun: null};
        finishedRunView = null;
        persistStore();
        renderHub();
      }, 'danger');
      abandonBtn.id = 'arenaAbandon';
      btns.append(resumeBtn, abandonBtn);
      resumeBox.append(info, btns);
      blocks.push(resumeBox);
    }

    const setupBar = element('div', 'crawl-setup-bar arena-setup-bar');
    const diffRow = element('div', 'button-row crawl-heat-row');
    diffRow.id = 'arenaDifficulty';
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const active = pickedDifficulty === d;
      const btn = button(difficultyName(d), () => {
        pickedDifficulty = d;
        playSfx('cursor');
        renderHub();
      }, 'crawl-heat-btn' + (active ? ' primary is-active' : ''));
      btn.dataset.difficulty = d;
      btn.setAttribute('aria-pressed', String(active));
      diffRow.append(btn);
    }
    const seedField = element('label', 'field crawl-seed-field');
    seedField.append(element('span', '', t('seedLeaveBlankForARandomSeed')));
    const seedInput = element('input') as HTMLInputElement;
    seedInput.id = 'arenaSeed';
    seedInput.type = 'number';
    seedInput.placeholder = t('random');
    seedInput.value = seedInputValue;
    seedInput.oninput = () => { seedInputValue = seedInput.value; };
    seedField.append(seedInput);
    const startBtn = button(t('arenaStartDraft'), () => {
      playSfx('confirm');
      const parsed = seedInputValue.trim() ? Number(seedInputValue) : (Date.now() >>> 0);
      const safeSeed = Number.isInteger(parsed) && parsed >= 0 ? (parsed >>> 0) : (Date.now() >>> 0);
      store = {...store, activeRun: createArenaRun(safeSeed, pickedDifficulty)};
      finishedRunView = null;
      persistStore();
      screen = 'run';
      renderRunView();
    }, 'primary');
    startBtn.id = 'arenaStart';
    setupBar.append(diffRow, seedField, startBtn);
    blocks.push(setupBar);

    const history = element('section', 'window arena-history');
    history.id = 'arenaHistory';
    history.append(element('h3', 'crawl-panel-title', t('arenaHistoryTitle')));
    if (!ledger.history.length) history.append(element('p', 'muted', t('arenaHistoryEmpty')));
    else {
      const list = element('ul', 'arena-history-list');
      for (const entry of ledger.history.slice(0, 5)) {
        const row = element('li', 'arena-history-row');
        row.dataset.tier = entry.tier;
        row.append(
          element('span', 'arena-medal arena-medal--sm', arenaTierText(locale, entry.tier).name),
          element('span', '', t('arenaHistoryRow', difficultyName(entry.difficulty), entry.wins, entry.losses)),
        );
        list.append(row);
      }
      history.append(list);
    }
    blocks.push(history);
    hub.replaceChildren(...blocks);
  }

  function renderDraftPanel(run: ArenaRunState) {
    const pickNo = Math.min(run.pickIndex + 1, ARENA_DECK_SIZE);
    const title = element('h3', 'crawl-panel-title', t('arenaPickLabel', pickNo, ARENA_DECK_SIZE));
    title.id = 'arenaPickTitle';
    const offers = element('div', 'crawl-draft-offers arena-offers');
    offers.id = 'arenaOffers';
    const locale = getLocale();
    for (const cardId of run.currentOffer) {
      const card = byId.get(cardId);
      if (!card) continue;
      const wrap = element('div', 'crawl-draft-card arena-offer');
      const pickBtn = button('', () => {
        if (!store.activeRun) return;
        playSfx('confirm');
        updateRun(pickArenaCard(store.activeRun, cardId));
        renderRunView();
      }, 'crawl-offer-btn');
      pickBtn.dataset.offerCard = String(cardId);
      pickBtn.setAttribute('aria-label', nameOf(cardId));
      pickBtn.append(createCardView(card, hooks.visual(cardId), {variant: 'hand'}));
      const abilities = describeAbilities(card, locale);
      const summary = element('p', 'arena-offer-abilities muted', abilities.length ? abilities.join(' · ') : '—');
      const detailBtn = button(t('cardDetails2'), () => hooks.showCard(cardId));
      wrap.append(pickBtn, summary, detailBtn);
      offers.append(wrap);
    }

    const sidebar = element('aside', 'window arena-deck-sidebar');
    sidebar.id = 'arenaDeckSidebar';
    sidebar.append(element('h4', 'crawl-camp-heading', t('arenaDraftedDeck', run.deck.length, ARENA_DECK_SIZE)));
    const curve = element('div', 'arena-deck-curve');
    curve.id = 'arenaDeckCurve';
    renderDeckCurve(curve, run.deck);
    const chips = element('ol', 'arena-deck-list');
    for (const id of run.deck) {
      const chip = element('li', 'arena-deck-chip', nameOf(id));
      chip.dataset.cardId = String(id);
      chips.append(chip);
    }
    sidebar.append(curve, chips);

    const layout = element('div', 'arena-draft-layout');
    const main = element('div', 'arena-draft-main');
    main.append(title, offers);
    layout.append(main, sidebar);
    bodyPanel.replaceChildren(layout);
  }

  function renderGauntletPanel(run: ArenaRunState) {
    const round = run.wins + run.losses + 1;
    const title = element('h3', 'crawl-panel-title', `${t('arenaRound', round)} · ${t('arenaRecord', run.wins, run.losses)}`);
    const next = element('p', 'arena-next-opponent', t('arenaNextOpponent', arenaOpponentLabel(run.currentOpponentId)));
    next.id = 'arenaNextOpponent';
    const fightBtn = button(t('arenaFightRound', round), () => {
      playSfx('confirm');
      launchBattleForActiveRun();
    }, 'primary arena-fight-btn');
    fightBtn.id = 'arenaFight';
    const actions = element('div', 'button-row');
    const inspectBtn = button(t('crawlInspectDeck'), () => openDeckDialog(run, inspectBtn));
    inspectBtn.id = 'arenaLobbyInspectDeck';
    actions.append(fightBtn, inspectBtn);
    const blocks: HTMLElement[] = [title, pips(run), next, actions];
    if (run.matchHistory.length) {
      const log = element('ol', 'arena-match-log');
      log.id = 'arenaMatchLog';
      for (const entry of run.matchHistory) {
        const outcomeKey = entry.winner === 0 ? 'victory' : entry.winner === 1 ? 'defeat' : 'draw';
        log.append(element('li', `arena-log-row arena-log-row--${outcomeKey}`,
          `${t('arenaRound', entry.round)} · ${arenaOpponentLabel(entry.opponentId)} · ${t(outcomeKey)} ${scorePair(entry.scores as [number, number])}`));
      }
      blocks.push(element('h4', 'crawl-camp-heading', t('arenaMatchLog')), log);
    }
    bodyPanel.replaceChildren(...blocks);
  }

  function renderEndPanel(run: ArenaRunState) {
    const tier = run.tier ?? arenaTierForWins(run.wins);
    const crown = tier === 'crown';
    const box = element('div', `crawl-end arena-end arena-end--${crown ? 'crown' : 'normal'}`);
    box.id = 'arenaEndSummary';
    box.dataset.tier = tier;
    const medal = element('div', 'arena-medal arena-medal--lg', arenaTierText(getLocale(), tier).name);
    medal.id = 'arenaTierMedal';
    medal.dataset.tier = tier;
    box.append(
      element('h3', 'crawl-panel-title', `${crown ? '★ ' : ''}${t('arenaFinished')}`),
      medal,
      pips(run),
      element('p', '', `${t('arenaRecord', run.wins, run.losses)} · ${difficultyName(run.difficulty)}`),
    );
    if (crown) {
      const banner = element('p', 'arena-crown-banner', t('arenaCrownBanner'));
      banner.id = 'arenaCrownBanner';
      box.append(banner);
    }
    const backBtn = button(t('back'), () => {
      playSfx('confirm');
      finishedRunView = null;
      showHub();
    }, 'primary');
    backBtn.id = 'arenaFinishToHub';
    box.append(backBtn);
    bodyPanel.replaceChildren(box);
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

    if (run.phase === 'gauntlet' && activeGame) {
      renderBattleStage();
      return;
    }

    tearDownBattle();
    bodyPanel.hidden = false;
    if (run.phase === 'draft') renderDraftPanel(run);
    else if (run.phase === 'gauntlet') renderGauntletPanel(run);
    else renderEndPanel(run);
  }

  function showHub() {
    tearDownBattle();
    screen = 'hub';
    runShell.hidden = true;
    hub.hidden = false;
    renderHub();
    (hub.querySelector<HTMLElement>('#arenaResume, #arenaStart') ?? hub.querySelector<HTMLElement>('h2'))?.focus({preventScroll: true});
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
