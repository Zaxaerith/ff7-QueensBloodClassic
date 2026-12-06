/* Blood Hunter Analytics Dashboard (#recordsAnalyticsHost) & 1-Click Copy Hunter Profile Card.
   Pure FrameUI v3 visualization using computeHunterAnalytics + formatHunterProfileCard. */
import {byId} from './cards.js';
import {displayName} from './i18n/card-names.js';
import {bloodRankTitle} from './i18n/game-labels.js';
import {getLocale, t} from './i18n/index.js';
import {
  computeHunterAnalytics, formatHunterProfileCard,
  type HunterAnalytics, type HunterAnalyticsInput,
} from './player-analytics.js';
import type {BloodRankKey} from './progress.js';
import type {SfxCue} from './sfx.js';
import {button, closeDialog, element, notice, openDialog} from './ui-dom.js';
import '../site/analytics.css';

export interface AnalyticsHooks {
  input: () => HunterAnalyticsInput;
  showCard: (cardId: number) => void;
  playSfx?: (cue: SfxCue) => void;
}

const OUTCOME_GLYPH = {win: 'W', loss: 'L', draw: 'D'} as const;

function openManualCopyDialog(cardText: string, returnTo?: HTMLElement, playSfx?: (cue: SfxCue) => void) {
  const content = element('div', 'analytics-copy-dialog');
  const hint = element('p', 'muted analytics-copy-hint', t('analyticsManualCopy'));
  const textarea = element('textarea', 'analytics-copy-textarea') as HTMLTextAreaElement;
  textarea.id = 'hunterCardOutput';
  textarea.readOnly = true;
  textarea.rows = 6;
  textarea.value = cardText;
  textarea.setAttribute('aria-label', t('analyticsCopyCard'));
  textarea.onclick = () => textarea.select?.();

  const retryCopy = () => {
    textarea.focus?.();
    textarea.select?.();
    try {
      const p = navigator?.clipboard?.writeText?.(cardText);
      if (p && typeof p.then === 'function') {
        void p.then(() => {
          hint.textContent = t('analyticsCardCopied');
          notice(t('analyticsCardCopied'));
          playSfx?.('confirm');
        }).catch(() => {
          hint.textContent = t('analyticsManualCopy');
        });
      }
    } catch {
      hint.textContent = t('analyticsManualCopy');
    }
  };

  const actions = element('div', 'button-row analytics-copy-actions');
  actions.append(button(t('analyticsCopyCard'), retryCopy, 'primary'), button(t('close'), closeDialog));
  content.append(hint, textarea, actions);
  openDialog(t('analyticsCopyCard'), content, returnTo ? {initial: textarea, returnTo} : undefined);
  textarea.select?.();
}

/** Format and copy the multi-line Blood Hunter Profile Card, falling back to a classic copy dialog if clipboard is unavailable. */
export function copyHunterProfileCard(
  stats: HunterAnalytics,
  options?: {returnTo?: HTMLElement; playSfx?: (cue: SfxCue) => void},
): string {
  const cardText = formatHunterProfileCard(stats, getLocale());
  const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  if (clip && typeof clip.writeText === 'function') {
    try {
      const pending = clip.writeText(cardText);
      if (pending && typeof pending.then === 'function') {
        void pending.then(() => {
          options?.playSfx?.('confirm');
          notice(t('analyticsCardCopied'));
        }).catch(() => {
          openManualCopyDialog(cardText, options?.returnTo, options?.playSfx);
        });
      } else {
        options?.playSfx?.('confirm');
        notice(t('analyticsCardCopied'));
      }
      return cardText;
    } catch {
      openManualCopyDialog(cardText, options?.returnTo, options?.playSfx);
      return cardText;
    }
  }
  openManualCopyDialog(cardText, options?.returnTo, options?.playSfx);
  return cardText;
}

function ratioBar(value: number, max: number, tone: 'mako' | 'gold' | 'cobalt' = 'mako'): HTMLElement {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  const track = element('div', 'analytics-bar-track');
  track.setAttribute('aria-hidden', 'true');
  const fill = element('div', `analytics-bar-fill analytics-bar-fill--${tone}`);
  fill.style?.setProperty?.('--bar-pct', `${pct}%`);
  if (fill.style) (fill.style as unknown as Record<string, string>).width = `${pct}%`;
  track.append(fill);
  return track;
}

function localizedRankTitle(key: string, fallback: string): string {
  try {
    return bloodRankTitle(key as BloodRankKey);
  } catch {
    return fallback;
  }
}

export function renderAnalyticsDashboard(host: HTMLElement, hooks: AnalyticsHooks): HunterAnalytics {
  const stats = computeHunterAnalytics(hooks.input());
  const {combat, recentForm, deckStats, topCards, mastery} = stats;

  const panel = element('section', 'window analytics-dashboard');
  panel.id = 'hunterAnalyticsDashboard';
  panel.setAttribute('aria-label', t('analyticsTitle'));

  // 1. Header bar with Rank crest & 1-click Copy Hunter Profile Card CTA
  const header = element('div', 'analytics-head');
  const titleWrap = element('div', 'analytics-title-wrap');
  const rankName = localizedRankTitle(mastery.bloodRank.key, mastery.bloodRank.title);
  const rankPill = element('span', 'honor-badge analytics-rank-pill', t('bloodRankLabel', mastery.bloodRank.rank, rankName));
  rankPill.dataset.rank = String(mastery.bloodRank.rank);
  titleWrap.append(element('h3', 'analytics-title', t('analyticsTitle')), rankPill);

  const copyBtn = button(t('analyticsCopyCard'), () => {
    copyHunterProfileCard(stats, {
      returnTo: copyBtn,
      ...(hooks.playSfx ? {playSfx: hooks.playSfx} : {}),
    });
  }, 'primary analytics-copy-btn');
  copyBtn.id = 'copyHunterCard';
  header.append(titleWrap, copyBtn);

  // 2. Overview KPI Strip
  const kpiGrid = element('div', 'analytics-kpi-grid');
  kpiGrid.id = 'analyticsKpis';

  const makeKpi = (id: string, label: string, primary: string, sub: string, bar?: HTMLElement) => {
    const card = element('article', 'analytics-kpi-card');
    card.dataset.kpi = id;
    card.append(
      element('span', 'analytics-kpi-label', label),
      element('strong', 'analytics-kpi-value', primary),
      element('span', 'analytics-kpi-sub', sub),
    );
    if (bar) card.append(bar);
    return card;
  };

  kpiGrid.append(
    makeKpi(
      'completion',
      t('analyticsCompletion'),
      `${mastery.overallCompletionPercent}%`,
      `${mastery.bloodRank.points} pts`,
      ratioBar(mastery.overallCompletionPercent, 100, 'mako'),
    ),
    makeKpi(
      'combat',
      t('analyticsWinRate'),
      `${combat.winRatePercent}%`,
      `${combat.wins}W–${combat.losses}L–${combat.draws}D (${combat.totalMatches})`,
      ratioBar(combat.winRatePercent, 100, 'cobalt'),
    ),
    makeKpi(
      'streak',
      t('analyticsBestStreak'),
      String(combat.bestScore),
      t('analyticsStreakVal', combat.bestScore, combat.bestWinStreak),
    ),
    makeKpi(
      'trophies',
      t('trophyHallTitle'),
      `${mastery.trophies.unlocked}/${mastery.trophies.total}${mastery.trophies.platinumUnlocked ? ' ✦' : ''}`,
      `${Math.round((mastery.trophies.unlocked / Math.max(1, mastery.trophies.total)) * 100)}%`,
      ratioBar(mastery.trophies.unlocked, mastery.trophies.total, 'gold'),
    ),
  );

  // 3. Recent 12-Match Form Sparkline
  const formSection = element('div', 'analytics-section analytics-section--form');
  formSection.append(element('h4', 'analytics-section-title', t('analyticsRecentForm')));
  if (!recentForm.length) {
    formSection.append(element('p', 'muted analytics-empty', t('analyticsNoMatches')));
  } else {
    const sparkline = element('div', 'analytics-sparkline');
    sparkline.id = 'analyticsRecentForm';
    sparkline.setAttribute('role', 'list');
    const maxScore = Math.max(15, ...recentForm.map(entry => entry.playerScore));
    for (const entry of recentForm) {
      const pip = element('span', 'analytics-pip', OUTCOME_GLYPH[entry.outcome]);
      pip.setAttribute('role', 'listitem');
      pip.dataset.outcome = entry.outcome;
      const marginPrefix = entry.margin >= 0 ? '+' : '';
      const tip = `${entry.deckName} · ${entry.playerScore}:${entry.opponentScore} (${marginPrefix}${entry.margin})`;
      pip.title = tip;
      pip.setAttribute('aria-label', `${OUTCOME_GLYPH[entry.outcome]} · ${tip}`);
      const scalePct = Math.max(35, Math.min(100, Math.round((entry.playerScore / maxScore) * 100)));
      pip.style?.setProperty?.('--pip-height', `${scalePct}%`);
      sparkline.append(pip);
    }
    formSection.append(sparkline);
  }

  // 4. Deck Win-Rate Bars & Signature Aces
  const columns = element('div', 'analytics-columns');

  const deckSection = element('div', 'analytics-section');
  deckSection.append(element('h4', 'analytics-section-title', t('analyticsDeckStats')));
  if (!deckStats.length) {
    deckSection.append(element('p', 'muted analytics-empty', t('analyticsNoMatches')));
  } else {
    const deckList = element('ul', 'analytics-deck-list');
    deckList.id = 'analyticsDeckStats';
    for (const d of deckStats) {
      const li = element('li', 'analytics-deck-row');
      li.dataset.deckName = d.deckName;
      const top = element('div', 'analytics-deck-meta');
      top.append(
        element('strong', 'analytics-deck-name', d.deckName),
        element('span', 'analytics-deck-wr', `${d.wins}W–${d.losses}L${d.draws ? `–${d.draws}D` : ''} · ${d.winRatePercent}%`),
      );
      li.append(top, ratioBar(d.winRatePercent, 100, d.winRatePercent >= 60 ? 'mako' : 'cobalt'));
      deckList.append(li);
    }
    deckSection.append(deckList);
  }

  const aceSection = element('div', 'analytics-section');
  aceSection.append(element('h4', 'analytics-section-title', t('analyticsTopCards')));
  if (!topCards.length) {
    aceSection.append(element('p', 'muted analytics-empty', t('analyticsNoCardData')));
  } else {
    const aceGrid = element('div', 'analytics-ace-grid');
    aceGrid.id = 'analyticsTopCards';
    for (const ace of topCards) {
      const card = byId.get(ace.cardId);
      const cardName = card ? displayName(card.id, card.name) : `#${ace.cardId}`;
      const code = `#${String(ace.cardId).padStart(3, '0')}`;
      const chip = button('', () => {
        hooks.playSfx?.('confirm');
        hooks.showCard(ace.cardId);
      }, 'analytics-ace-chip');
      chip.dataset.cardId = String(ace.cardId);
      chip.setAttribute('aria-label', `${code} ${cardName} · ${t('analyticsCardMeta', ace.appearances, ace.winRatePercent)}`);
      chip.append(
        element('span', 'analytics-ace-code', code),
        element('strong', 'analytics-ace-name', cardName),
        element('span', 'analytics-ace-meta', t('analyticsCardMeta', ace.appearances, ace.winRatePercent)),
      );
      aceGrid.append(chip);
    }
    aceSection.append(aceGrid);
  }

  columns.append(deckSection, aceSection);

  // 5. All-Mode Mastery Grid (8 Pillars)
  const masterySection = element('div', 'analytics-section');
  masterySection.append(element('h4', 'analytics-section-title', t('analyticsAllModes')));
  const masteryGrid = element('div', 'analytics-mastery-grid');
  masteryGrid.id = 'analyticsMasteryGrid';

  const makeMasteryTile = (key: string, label: string, value: string, progress?: [number, number]) => {
    const tile = element('div', 'analytics-mastery-tile');
    tile.dataset.mode = key;
    tile.append(
      element('span', 'analytics-mastery-label', label),
      element('strong', 'analytics-mastery-value', value),
    );
    if (progress) tile.append(ratioBar(progress[0], progress[1], progress[0] >= progress[1] && progress[1] > 0 ? 'gold' : 'mako'));
    return tile;
  };

  masteryGrid.append(
    makeMasteryTile('world', t('dossierWorldTour'), `${mastery.worldChallengers.defeated}/${mastery.worldChallengers.total}`, [mastery.worldChallengers.defeated, mastery.worldChallengers.total]),
    makeMasteryTile('carnival', t('dossierCarnival'), `${mastery.carnival.cleared}/${mastery.carnival.total}`, [mastery.carnival.cleared, mastery.carnival.total]),
    makeMasteryTile('gold-saucer', t('dossierGoldSaucer'), `${mastery.goldSaucer.cleared}/${mastery.goldSaucer.total}`, [mastery.goldSaucer.cleared, mastery.goldSaucer.total]),
    makeMasteryTile('crawl', t('crawlTab'), t('analyticsEndlessBest', mastery.crawl.bestEndlessDepth), [mastery.crawl.relicsDiscovered, mastery.crawl.totalRelics]),
    makeMasteryTile('arena', t('arenaTab'), t('analyticsArenaCrowns', mastery.arena.sevenWinCrowns, mastery.arena.bestWins), [mastery.arena.bestWins, mastery.arena.maxWins]),
    makeMasteryTile('daily', t('dailyTab'), t('analyticsDailyBest', mastery.daily.bestStreak, mastery.daily.goldCount)),
    makeMasteryTile('career', t('analyticsCareer'), `${mastery.career.unlocked}/${mastery.career.total}`, [mastery.career.unlocked, mastery.career.total]),
    makeMasteryTile('appearances', t('analyticsAppearances'), `${mastery.appearances.unlocked}/${mastery.appearances.total}`, [mastery.appearances.unlocked, mastery.appearances.total]),
  );
  masterySection.append(masteryGrid);

  panel.append(header, kpiGrid, formSection, columns, masterySection);
  host.replaceChildren(panel);
  return stats;
}
