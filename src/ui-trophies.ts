/* 40-Trophy Achievement Showcase (FF7 Classic Trophy Hall Dialog) & Non-Blocking Live Unlock Toast. */
import {
  TROPHY_CATALOG, evaluateMatchTrophies, readTrophyStore, syncTrophiesFromState,
  trophySummary, writeTrophyStore,
  type MatchTrophyContext, type TrophyCategory, type TrophySpec, type TrophyStore, type TrophyTier,
} from './achievements.js';
import type {DailySummary} from './daily-challenge.js';
import type {Game} from './engine.js';
import {trophyText} from './i18n/achievements-i18n.js';
import {honorLabel} from './i18n/honor-appearance-i18n.js';
import {getLocale, t} from './i18n/index.js';
import type {PlayerProgress} from './progress.js';
import type {CrawlLedger} from './roguelike.js';
import type {SfxCue} from './sfx.js';
import type {StoragePort} from './ui-data.js';
import {button, element, openDialog} from './ui-dom.js';
import '../site/trophies.css';

export interface TrophyHooks {
  storage: StoragePort | null;
  badge: HTMLElement;
  getProgress: () => PlayerProgress;
  getCrawlLedger?: () => CrawlLedger;
  getTutorialGraduated?: () => boolean;
  getDailySummary?: () => DailySummary;
  getUnlockedAppearancesCount?: () => number;
  getEquippedEmblem?: () => string;
  playSfx?: (cue: SfxCue, options?: {skipIfVictoryTrack?: boolean}) => void;
  openAppearance?: (back: () => void) => void;
}

type TrophyFilter = 'all' | TrophyCategory;

const TIER_GLYPH: Record<TrophyTier, string> = {
  bronze: '🥉',
  silver: '🥈',
  gold: '🥇',
  platinum: '✦',
};

function tierLabel(tier: TrophyTier): string {
  if (tier === 'bronze') return t('medalBronze');
  if (tier === 'silver') return t('medalSilver');
  if (tier === 'gold') return t('medalGold');
  return t('trophyPlatinum');
}

function categoryLabel(filter: TrophyFilter): string {
  switch (filter) {
    case 'all': return t('challengeFilterAll');
    case 'campaign': return t('trophyCatCampaign');
    case 'modes': return t('trophyCatModes');
    case 'tactics': return t('trophyCatTactics');
    case 'roguelike': return t('crawlTab');
  }
}

function formatUnlockDate(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
    return dt.toLocaleDateString(getLocale());
  } catch {
    return iso.slice(0, 10);
  }
}

export function mountTrophies(hooks: TrophyHooks) {
  const initialRead = readTrophyStore(hooks.storage);
  let store: TrophyStore = initialRead.data;
  let recoveryRaw: string | null = initialRead.corrupted ? initialRead.raw : null;
  let badgeHidden = false;
  let equippedEmblem = hooks.getEquippedEmblem?.() ?? 'classic';
  let activeFilter: TrophyFilter = 'all';
  let toastStack: HTMLElement | null = null;
  const activeTimers = new Set<ReturnType<typeof setTimeout>>();

  function persist() {
    const err = writeTrophyStore(hooks.storage, store, recoveryRaw);
    if (!err) recoveryRaw = null;
  }

  function badgeCrest(emblem: string): string {
    if (emblem === 'shinra-champion') return '★';
    if (emblem === 'shadowblood') return '♛';
    if (emblem === 'platinum') return '✦';
    return '🏆';
  }

  function updateBadge(hidden?: boolean) {
    if (hidden !== undefined) badgeHidden = hidden;
    const emblem = hooks.getEquippedEmblem?.() ?? equippedEmblem;
    equippedEmblem = emblem;
    const sum = trophySummary(store);
    const label = `${badgeCrest(emblem)} ${sum.unlockedCount}/${sum.totalCount}`;
    hooks.badge.textContent = label;
    hooks.badge.dataset.unlocked = String(sum.unlockedCount);
    hooks.badge.dataset.total = String(sum.totalCount);
    hooks.badge.dataset.platinum = String(sum.platinumUnlocked);
    hooks.badge.dataset.honorEmblem = emblem;
    hooks.badge.setAttribute('aria-label', `${t('trophyHallTitle')} · ${sum.unlockedCount}/${sum.totalCount}`);
    hooks.badge.hidden = badgeHidden;
  }

  function setEmblem(visualId: string) {
    equippedEmblem = visualId || 'classic';
    updateBadge();
  }

  function ensureToastStack(): HTMLElement | null {
    if (toastStack) return toastStack;
    const host = (typeof document !== 'undefined' && (document.body ?? document.getElementById('app'))) || null;
    if (!host) return null;
    const stack = element('div', 'trophy-toast-stack');
    stack.id = 'trophyToastStack';
    stack.setAttribute('aria-live', 'polite');
    host.append(stack);
    toastStack = stack;
    return stack;
  }

  function showToast(spec: TrophySpec) {
    const stack = ensureToastStack();
    if (!stack) return;
    const text = trophyText(spec.id, getLocale());
    const toast = element('button', 'trophy-toast') as HTMLButtonElement;
    toast.type = 'button';
    toast.dataset.trophyId = spec.id;
    toast.dataset.tier = spec.tier;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-label', `${t('trophyUnlockedToast')} ${text.title}`);

    const emblem = element('span', 'trophy-emblem trophy-emblem--sm', TIER_GLYPH[spec.tier]);
    emblem.dataset.tier = spec.tier;
    emblem.setAttribute('aria-hidden', 'true');

    const body = element('span', 'trophy-toast-body');
    body.append(
      element('span', 'trophy-toast-kicker', `${t('trophyUnlockedToast')} · ${tierLabel(spec.tier)}`),
      element('strong', 'trophy-toast-title', text.title),
      element('span', 'trophy-toast-desc', text.description),
    );
    toast.append(emblem, body);

    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      toast.remove?.();
    };
    toast.onclick = dismiss;
    stack.append(toast);

    // Cap visible toasts to 3 so rapid multi-unlocks never clutter the viewport.
    while (stack.children.length > 3) {
      const oldest = stack.children[0] as HTMLElement | undefined;
      oldest?.remove?.();
      if (oldest === stack.children[0]) break;
    }

    const timer = setTimeout(() => {
      activeTimers.delete(timer);
      dismiss();
    }, 3800);
    activeTimers.add(timer);
  }

  function announce(newlyUnlocked: readonly TrophySpec[], silent = false) {
    if (!newlyUnlocked.length) return;
    persist();
    updateBadge();
    if (silent) return;
    try { hooks.playSfx?.('fanfareLite', {skipIfVictoryTrack: true}); } catch { /* Audio is optional. */ }
    for (const spec of newlyUnlocked) showToast(spec);
  }

  function sync(options?: {
    silent?: boolean;
    customPuzzleVerified?: boolean;
    crawlLedger?: CrawlLedger;
    tutorialGraduated?: boolean;
    dailySummary?: DailySummary;
    unlockedAppearancesCount?: number;
    crawlFlawless?: boolean;
  }): readonly TrophySpec[] {
    const ledger = options?.crawlLedger ?? hooks.getCrawlLedger?.();
    const tutorialGraduated = options?.tutorialGraduated ?? hooks.getTutorialGraduated?.();
    const daily = options?.dailySummary ?? hooks.getDailySummary?.();
    const appearancesCount = options?.unlockedAppearancesCount ?? hooks.getUnlockedAppearancesCount?.();
    const result = syncTrophiesFromState(store, {
      progress: hooks.getProgress(),
      ...(ledger ? {crawlLedger: ledger} : {}),
      ...(options?.customPuzzleVerified !== undefined ? {customPuzzleVerified: options.customPuzzleVerified} : {}),
      ...(tutorialGraduated !== undefined ? {tutorialGraduated} : {}),
      ...(daily ? {dailySummary: daily} : {}),
      ...(appearancesCount !== undefined ? {unlockedAppearancesCount: appearancesCount} : {}),
      ...(options?.crawlFlawless !== undefined ? {crawlFlawless: options.crawlFlawless} : {}),
    });
    if (result.newlyUnlocked.length > 0) {
      store = result.store;
      announce(result.newlyUnlocked, Boolean(options?.silent));
    } else {
      updateBadge();
    }
    return result.newlyUnlocked;
  }

  function evaluateMatch(game: Game, context: MatchTrophyContext): readonly TrophySpec[] {
    const result = evaluateMatchTrophies(store, game, context);
    if (result.newlyUnlocked.length > 0) {
      store = result.store;
      announce(result.newlyUnlocked, false);
    }
    return result.newlyUnlocked;
  }

  function openHall(returning = false) {
    try { hooks.playSfx?.('confirm'); } catch { /* Audio is optional. */ }
    const container = element('div', 'trophy-hall');
    container.id = 'trophyHall';
    const openAppearance = hooks.openAppearance;
    const appearanceButton = openAppearance && button(honorLabel('collection'), () => openAppearance(() => openHall(true)));

    const renderHall = () => {
      const locale = getLocale();
      const sum = trophySummary(store);

      const header = element('div', 'trophy-summary');
      const topRow = element('div', 'trophy-summary-row');
      const ratio = element('strong', 'trophy-ratio', t('dossierProgressRatio', sum.unlockedCount, sum.totalCount));
      const tierCounts = element('div', 'trophy-tier-counts');
      const tiers: TrophyTier[] = ['platinum', 'gold', 'silver', 'bronze'];
      for (const tier of tiers) {
        const pill = element('span', 'trophy-tier-pill', `${TIER_GLYPH[tier]} ${tierLabel(tier)} ${sum.byTier[tier]}`);
        pill.dataset.tier = tier;
        tierCounts.append(pill);
      }
      topRow.append(ratio, tierCounts);
      if (appearanceButton) topRow.append(appearanceButton);

      const meter = element('progress', 'trophy-meter');
      meter.max = sum.totalCount;
      meter.value = sum.unlockedCount;
      header.append(topRow, meter);

      const filterBar = element('div', 'button-row trophy-filters');
      filterBar.id = 'trophyFilters';
      filterBar.setAttribute('role', 'group');
      filterBar.setAttribute('aria-label', t('trophyHallTitle'));
      const filters: TrophyFilter[] = ['all', 'campaign', 'modes', 'tactics', 'roguelike'];
      for (const f of filters) {
        const list = f === 'all' ? TROPHY_CATALOG : TROPHY_CATALOG.filter(item => item.category === f);
        const unlockedInCat = list.filter(item => Boolean(store.unlocked[item.id])).length;
        const active = activeFilter === f;
        const btn = button(`${categoryLabel(f)} (${unlockedInCat}/${list.length})`, () => {
          activeFilter = f;
          try { hooks.playSfx?.('cursor'); } catch { /* Audio is optional. */ }
          renderHall();
        }, 'trophy-filter-btn' + (active ? ' primary is-active' : ''));
        btn.dataset.trophyFilter = f;
        btn.setAttribute('aria-pressed', String(active));
        filterBar.append(btn);
      }

      const grid = element('div', 'trophy-grid');
      grid.id = 'trophyGrid';
      const visible = activeFilter === 'all'
        ? TROPHY_CATALOG
        : TROPHY_CATALOG.filter(item => item.category === activeFilter);

      for (const spec of visible) {
        const record = store.unlocked[spec.id];
        const unlocked = Boolean(record);
        const text = trophyText(spec.id, locale);
        const plaque = element('article', 'trophy-plaque');
        plaque.dataset.trophyId = spec.id;
        plaque.dataset.tier = spec.tier;
        plaque.dataset.category = spec.category;
        plaque.dataset.unlocked = String(unlocked);

        const emblem = element('div', 'trophy-emblem', TIER_GLYPH[spec.tier]);
        emblem.dataset.tier = spec.tier;
        emblem.setAttribute('aria-hidden', 'true');

        const info = element('div', 'trophy-plaque-info');
        const head = element('div', 'trophy-plaque-head');
        head.append(
          element('strong', 'trophy-plaque-title', text.title),
          element('span', 'trophy-tier-tag', tierLabel(spec.tier)),
        );
        const desc = element('p', 'trophy-plaque-desc', text.description);
        const status = element(
          'p',
          unlocked ? 'trophy-plaque-status trophy-plaque-status--unlocked' : 'trophy-plaque-status muted',
          unlocked && record
            ? `★ ${t('dossierUnlocked')} · ${formatUnlockDate(record.unlockedAt)}`
            : t('dossierNotYet'),
        );
        info.append(head, desc, status);
        plaque.append(emblem, info);
        grid.append(plaque);
      }

      container.replaceChildren(header, filterBar, grid);
    };

    renderHall();
    openDialog(t('trophyHallTitle'), container, {
      initial: (returning && appearanceButton) || container.querySelector<HTMLElement>('.trophy-filter-btn') || container,
      returnTo: hooks.badge,
    });
  }

  hooks.badge.onclick = () => openHall();
  updateBadge();

  return {
    store: () => store,
    summary: () => trophySummary(store),
    updateBadge,
    setEmblem,
    sync,
    evaluateMatch,
    openHall,
    dispose() {
      for (const timer of activeTimers) clearTimeout(timer);
      activeTimers.clear();
      toastStack?.remove?.();
      toastStack = null;
    },
  };
}
