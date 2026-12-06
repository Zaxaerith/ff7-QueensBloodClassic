import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {emptyTrophyStore} from '../src/achievements.js';
import {emptyArenaLedger} from '../src/arena-draft.js';
import {starterDeck} from '../src/cards.js';
import {emptyDailyStore} from '../src/daily-challenge.js';
import {locales} from '../src/i18n/locales.js';
import {formatHunterProfileCard, type HunterAnalyticsInput} from '../src/player-analytics.js';
import {
  emptyProgress, recordCarnivalClear, recordChallengerResult, recordGoldSaucerWin,
} from '../src/progress.js';
import {emptyCrawlLedger} from '../src/roguelike.js';

class FakeElement extends EventTarget {
  readonly tagName: string;
  id = '';
  className = '';
  hidden = false;
  disabled = false;
  open = false;
  readOnly = false;
  rows = 0;
  value = '';
  title = '';
  private _text = '';
  parentElement: FakeElement | null = null;
  children: FakeElement[] = [];
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  style: Record<string, unknown> = {setProperty: vi.fn()};
  onclick: ((event?: unknown) => void) | null = null;
  private doc: FakeDocument;

  constructor(tag: string, doc: FakeDocument) {
    super();
    this.tagName = tag.toUpperCase();
    this.doc = doc;
  }

  get textContent(): string {
    return this.children.length ? this.children.map(c => c.textContent).join(' ') : this._text;
  }
  set textContent(val: string) {
    this._text = val;
    this.children = [];
  }

  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string) { this.attributes.delete(name); }

  append(...nodes: (FakeElement | string)[]) {
    for (const node of nodes) {
      if (node instanceof FakeElement) {
        node.parentElement = this;
        this.children.push(node);
      } else {
        this._text += node;
      }
    }
  }

  replaceChildren(...nodes: (FakeElement | string)[]) {
    for (const child of this.children) child.parentElement = null;
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }

  focus() { this.doc.activeElement = this; }
  select() {}
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent(new Event('close')); }
  click() {
    if (this.disabled || this.hidden) return;
    this.onclick?.();
  }

  matches(selector: string): boolean {
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
    const attr = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);
    if (attr) {
      const [, name, value] = attr;
      const actual = name.startsWith('data-')
        ? this.dataset[name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())]
        : this.getAttribute(name);
      return value === undefined ? actual !== undefined && actual !== null : actual === value;
    }
    return this.tagName === selector.toUpperCase();
  }

  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    for (const child of this.children) {
      if (child.matches(selector)) out.push(child);
      out.push(...child.querySelectorAll(selector));
    }
    return out;
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class FakeDocument {
  activeElement: FakeElement | null = null;
  documentElement = {dataset: {reduceMotion: 'true'}, lang: 'en'};
  readonly body: FakeElement;
  private byIdMap = new Map<string, FakeElement>();

  constructor() {
    this.body = new FakeElement('body', this);
  }

  createElement(tag: string) { return new FakeElement(tag, this); }

  register(id: string, tag = 'div'): FakeElement {
    const el = new FakeElement(tag, this);
    el.id = id;
    this.byIdMap.set(id, el);
    this.body.append(el);
    return el;
  }

  getElementById(id: string): FakeElement | null {
    return this.byIdMap.get(id) ?? this.body.querySelector(`#${id}`);
  }
}

function setupFakeDom(withClipboard = true) {
  const doc = new FakeDocument();
  const writeText = vi.fn(async () => {});
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', {matchMedia: () => ({matches: true})});
  vi.stubGlobal('navigator', withClipboard
    ? {clipboard: {writeText}, languages: ['en'], language: 'en'}
    : {languages: ['en'], language: 'en'});
  doc.register('appNotice', 'p');
  doc.register('infoDialog', 'dialog');
  doc.register('dialogTitle', 'h2');
  doc.register('dialogContent', 'div');
  doc.register('dialogClose', 'button');
  return {doc, writeText};
}

function sampleInput(): HunterAnalyticsInput {
  let progress = emptyProgress();
  progress = recordChallengerResult(progress, 'nene', 'normal', 22, 8, 0);
  progress = recordChallengerResult(progress, 'ned', 'normal', 19, 10, 0);
  progress = recordCarnivalClear(progress, 'cc-three-card-stud', 11, 5);
  progress = recordGoldSaucerWin(progress, 'gs-high-ground', 20, 11);

  const trophies = {
    ...emptyTrophyStore(),
    unlocked: {
      'first-blood': {unlockedAt: '2026-12-01T00:00:00Z'},
      'daily-initiate': {unlockedAt: '2026-12-02T00:00:00Z'},
    },
  };

  return {
    records: [
      {id: 'm1', deckName: 'Mako Rush', scores: [28, 12], deck: [...starterDeck]},
      {id: 'm2', deckName: 'Mako Rush', scores: [18, 21], deck: [...starterDeck]},
      {id: 'm3', deckName: 'Midgar Guard', scores: [15, 15], deck: [7, 7, 8, 8, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]},
    ],
    progress,
    trophies,
    crawlLedger: {
      ...emptyCrawlLedger(),
      runsStarted: 2,
      runsCleared: 1,
      bestHeatCleared: 1,
      bestEndlessDepth: 6,
      relicsUnlocked: ['fire', 'ice', 'all'],
    },
    arenaLedger: {
      ...emptyArenaLedger(),
      runsCompleted: 3,
      bestWins: 7,
      sevenWinCrowns: 1,
    },
    dailyStore: {
      ...emptyDailyStore(),
      currentStreak: 4,
      bestStreak: 4,
      totalCleared: 5,
      goldCount: 2,
    },
    unlockedAppearances: 7,
    totalAppearances: 20,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Task I2: Blood Hunter Analytics Dashboard UI', () => {
  test('renders KPI strip, 12-match form sparkline, deck win-rate bars, signature aces, and all-mode mastery grid', async () => {
    const {setLocale} = await import('../src/i18n/index.js');
    setLocale('en');
    const {doc, writeText} = setupFakeDom(true);
    const host = doc.register('recordsAnalyticsHost', 'div');
    const showCard = vi.fn();
    const playSfx = vi.fn();

    const {renderAnalyticsDashboard} = await import('../src/ui-analytics.js');
    const stats = renderAnalyticsDashboard(host as unknown as HTMLElement, {
      input: sampleInput,
      showCard,
      playSfx,
    });

    // Overview KPI strip
    const kpis = host.querySelector('#analyticsKpis')!;
    expect(kpis.querySelectorAll('.analytics-kpi-card')).toHaveLength(4);
    expect(kpis.textContent).toContain(`${stats.mastery.overallCompletionPercent}%`);
    expect(kpis.textContent).toContain('2/40');
    expect(kpis.textContent).toContain('28');

    // Recent Form sparkline (W, L, D pips)
    const pips = host.querySelector('#analyticsRecentForm')!.querySelectorAll('.analytics-pip');
    expect(pips.map(p => p.dataset.outcome)).toEqual(['win', 'loss', 'draw']);

    // Deck win-rate leaderboard
    const deckRows = host.querySelector('#analyticsDeckStats')!.querySelectorAll('.analytics-deck-row');
    expect(deckRows).toHaveLength(2);
    expect(deckRows[0].dataset.deckName).toBe('Mako Rush');

    // Signature Aces: clicking a chip opens showCard(cardId)
    const aceChips = host.querySelector('#analyticsTopCards')!.querySelectorAll('.analytics-ace-chip');
    expect(aceChips.length).toBeGreaterThan(0);
    const firstCardId = Number(aceChips[0].dataset.cardId);
    aceChips[0].click();
    expect(showCard).toHaveBeenCalledWith(firstCardId);
    expect(playSfx).toHaveBeenCalledWith('confirm');

    // All-Mode Mastery grid has all 8 mode tiles
    const masteryTiles = host.querySelector('#analyticsMasteryGrid')!.querySelectorAll('.analytics-mastery-tile');
    expect(masteryTiles).toHaveLength(8);
    expect(host.querySelector('#analyticsMasteryGrid')!.textContent).toContain('2/33');
    expect(host.querySelector('#analyticsMasteryGrid')!.textContent).toContain('1/22');
    expect(host.querySelector('#analyticsMasteryGrid')!.textContent).toContain('7/20');

    // 1-Click Copy Hunter Profile Card uses clipboard and updates confirmation notice
    host.querySelector('#copyHunterCard')!.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith(formatHunterProfileCard(stats, 'en'));
    expect(doc.getElementById('appNotice')!.textContent).toContain('copied');
  });

  test('falls back to classic copy dialog when clipboard API is unavailable', async () => {
    const {setLocale} = await import('../src/i18n/index.js');
    setLocale('zh-CN');
    const {doc} = setupFakeDom(false);
    const host = doc.register('recordsAnalyticsHost', 'div');

    const {renderAnalyticsDashboard} = await import('../src/ui-analytics.js');
    const stats = renderAnalyticsDashboard(host as unknown as HTMLElement, {
      input: sampleInput,
      showCard: vi.fn(),
    });

    host.querySelector('#copyHunterCard')!.click();
    expect(doc.getElementById('infoDialog')!.open).toBe(true);
    const output = doc.getElementById('dialogContent')!.querySelector('#hunterCardOutput')!;
    expect(output.value).toBe(formatHunterProfileCard(stats, 'zh-CN'));
  });

  test('renders cleanly across all 11 locales and analytics.css contains zero inline data:image/ URIs', async () => {
    const {setLocale} = await import('../src/i18n/index.js');
    const {doc} = setupFakeDom(true);
    const host = doc.register('recordsAnalyticsHost', 'div');
    const {renderAnalyticsDashboard} = await import('../src/ui-analytics.js');

    for (const locale of locales) {
      setLocale(locale);
      renderAnalyticsDashboard(host as unknown as HTMLElement, {
        input: sampleInput,
        showCard: vi.fn(),
      });
      const text = host.textContent;
      expect(text.trim().length).toBeGreaterThan(40);
      expect(text).not.toContain('⟦');
      expect(host.querySelector('#copyHunterCard')!.textContent.trim()).not.toBe('');
    }

    const css = readFileSync(new URL('../site/analytics.css', import.meta.url), 'utf8');
    expect(css).not.toContain('data:image/');
  });
});
