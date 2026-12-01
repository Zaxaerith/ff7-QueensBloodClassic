import {afterEach, describe, expect, test, vi} from 'vitest';
import {starterDeck} from '../src/cards.js';
import {
  DAILY_STORAGE_KEY, dailySummary, emptyDailyStore, formatDailyShareCard,
  generateDailyChallenge, readDailyStore, recordDailyAttempt, writeDailyStore,
} from '../src/daily-challenge.js';
import {createHonorAppearanceStore} from '../src/honor-appearance.js';
import {emptyProgress} from '../src/progress.js';
import {TUTORIAL_STORAGE_KEY, readTutorialStore} from '../src/tutorial.js';
import type {SavedDeck, StoragePort} from '../src/ui-data.js';
import {getCardVisual} from '../src/visuals.js';

class FakeElement extends EventTarget {
  readonly tagName: string;
  id = '';
  className = '';
  hidden = false;
  disabled = false;
  checked = false;
  open = false;
  type = '';
  value = '';
  max = 0;
  placeholder = '';
  tabIndex = 0;
  lang = '';
  title = '';
  scope = '';
  private _text = '';
  parentElement: FakeElement | null = null;
  children: FakeElement[] = [];
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  style = {setProperty: vi.fn()};
  onclick: ((event?: unknown) => void) | null = null;
  onchange: ((event?: unknown) => void) | null = null;
  oninput: ((event?: unknown) => void) | null = null;
  onmouseenter: (() => void) | null = null;
  onmouseleave: (() => void) | null = null;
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

  get classList() {
    const tokens = () => this.className.split(/\s+/).filter(Boolean);
    return {
      contains: (name: string) => tokens().includes(name),
      add: (...names: string[]) => {
        const cur = tokens();
        for (const name of names) if (!cur.includes(name)) cur.push(name);
        this.className = cur.join(' ');
      },
      remove: (...names: string[]) => {
        this.className = tokens().filter(tok => !names.includes(tok)).join(' ');
      },
      toggle: (name: string, force?: boolean) => {
        const has = tokens().includes(name);
        const next = force ?? !has;
        if (next && !has) this.className = [...tokens(), name].join(' ');
        if (!next && has) this.className = tokens().filter(tok => tok !== name).join(' ');
        return next;
      },
    };
  }

  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string) { this.attributes.delete(name); }
  toggleAttribute(name: string, force?: boolean) {
    const next = force ?? !this.attributes.has(name);
    if (next) this.attributes.set(name, '');
    else this.attributes.delete(name);
    return next;
  }

  set innerHTML(markup: string) {
    this._text = markup;
    const child = new FakeElement('article', this.doc);
    const label = markup.match(/aria-label="([^"]*)"/)?.[1];
    if (label) child.setAttribute('aria-label', label);
    const dd = new FakeElement('dd', this.doc);
    child.append(dd);
    this.children = [child];
    child.parentElement = this;
  }

  get firstElementChild(): FakeElement | null { return this.children[0] ?? null; }
  get firstChild(): FakeElement | null { return this.children[0] ?? null; }
  get content() { return {firstElementChild: this.firstElementChild}; }

  append(...nodes: (FakeElement | string | {textContent?: string})[]) {
    for (const node of nodes) {
      if (node instanceof FakeElement) {
        node.parentElement = this;
        this.children.push(node);
      } else if (typeof node === 'string') {
        this._text += node;
      } else if (node?.textContent) {
        this._text += node.textContent;
      }
    }
  }

  prepend(...nodes: (FakeElement | {textContent?: string})[]) {
    for (const node of [...nodes].reverse()) {
      if (node instanceof FakeElement) {
        node.parentElement = this;
        this.children.unshift(node);
      }
    }
  }

  replaceChildren(...nodes: (FakeElement | string | {textContent?: string})[]) {
    for (const child of this.children) child.parentElement = null;
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }

  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter(c => c !== this);
    this.parentElement = null;
  }

  contains(node: unknown): boolean {
    if (node === this) return true;
    return this.children.some(child => child.contains(node));
  }

  focus() {
    if (this.disabled || this.hidden) return;
    this.doc.activeElement = this;
    this.dispatchEvent(new Event('focusin', {bubbles: true}));
  }

  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent(new Event('close')); }

  click() {
    if (this.disabled || this.hidden) return;
    this.onclick?.();
  }

  scrollIntoView() {}

  createTHead() {
    const thead = new FakeElement('thead', this.doc);
    this.append(thead);
    return thead;
  }
  createTBody() {
    const tbody = new FakeElement('tbody', this.doc);
    this.append(tbody);
    return tbody;
  }
  insertRow() {
    const tr = new FakeElement('tr', this.doc);
    this.append(tr);
    return tr;
  }

  matches(selector: string): boolean {
    if (selector.includes(',')) return selector.split(',').some(part => this.matches(part.trim()));
    if (selector.endsWith(':not(:disabled)')) return !this.disabled && this.matches(selector.slice(0, -15));
    const compound = /^([a-zA-Z0-9_-]+)?((?:\.[a-zA-Z0-9_-]+)*)((?:\[[^\]]+\])*)$/.exec(selector);
    if (compound && (compound[1] || compound[2] || compound[3])) {
      const [, tag, classes, attrs] = compound;
      if (tag && this.tagName !== tag.toUpperCase()) return false;
      if (classes) {
        for (const cls of classes.split('.').filter(Boolean)) {
          if (!this.classList.contains(cls)) return false;
        }
      }
      if (attrs) {
        const re = /\[([^=\]]+)(?:=(?:"([^"]*)"|([^\]]*)))?\]/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(attrs)) !== null) {
          const [, name, quoted, bare] = m;
          const value = quoted ?? bare;
          const actual = name === 'value'
            ? this.value
            : name.startsWith('data-')
              ? this.dataset[name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())]
              : this.getAttribute(name);
          if (value === undefined) {
            if (actual === undefined || actual === null) return false;
          } else if (actual !== value) {
            return false;
          }
        }
      }
      return true;
    }
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    return false;
  }

  closest(selector: string): FakeElement | null {
    let cur: FakeElement | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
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

  createElement(tag: string) {
    return new FakeElement(tag, this);
  }

  createTextNode(text: string) {
    return {textContent: text};
  }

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

  querySelector(selector: string): FakeElement | null {
    return this.body.querySelector(selector);
  }

  querySelectorAll(selector: string): FakeElement[] {
    return this.body.querySelectorAll(selector);
  }
}

function makeMemoryStorage(): {storage: StoragePort; map: Map<string, string>} {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: key => map.get(key) ?? null,
      setItem: (key, value) => { map.set(key, value); },
    },
  };
}

function setupFakeDom() {
  const doc = new FakeDocument();
  const clipboardWrite = vi.fn(async () => {});
  const win = {
    matchMedia: () => ({matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn()}),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    scrollBy: vi.fn(),
    requestAnimationFrame: (cb: () => void) => { cb(); return 1; },
    cancelAnimationFrame: vi.fn(),
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', {clipboard: {writeText: clipboardWrite}, languages: ['en'], language: 'en'});
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('HTMLButtonElement', FakeElement);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  doc.register('app', 'div');
  doc.register('appNotice', 'p');
  doc.register('infoDialog', 'dialog');
  doc.register('dialogTitle', 'h2');
  doc.register('dialogContent', 'div');
  doc.register('dialogClose', 'button');
  return {doc, win, clipboardWrite};
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Task V15-2B: Interactive Tutorial, Daily Challenge, Emblems & 40-Trophy Hall', () => {
  test('completing all 3 Interactive Tutorial lessons graduates, unlocks tutorial-graduate trophy and Cetra Card Back', async () => {
    const {setLocale} = await import('../src/i18n/index.js');
    setLocale('en');
    const {doc} = setupFakeDom();
    const {storage, map} = makeMemoryStorage();
    const badge = doc.register('trophyBadge', 'button');
    const callout = doc.register('tutorialCallout', 'div');
    const playSfx = vi.fn();

    const progress = emptyProgress();
    const {mountTrophies} = await import('../src/ui-trophies.js');
    const {mountTutorial} = await import('../src/ui-tutorial.js');

    let graduated = false;
    const trophies = mountTrophies({
      storage,
      badge: badge as unknown as HTMLElement,
      getProgress: () => progress,
      getTutorialGraduated: () => graduated,
      playSfx,
    });
    const honor = createHonorAppearanceStore(storage, () => ({
      progress,
      trophies: trophies.store(),
      tutorialGraduated: graduated,
    }));
    expect(honor.isUnlocked('cetra-card-back')).toBe(false);

    const tutorial = mountTutorial({
      storage,
      visual: getCardVisual,
      playSfx,
      onProgressChange: next => {
        graduated = next.graduated;
        trophies.sync({tutorialGraduated: next.graduated});
      },
    });

    // Home Academy Callout is highlighted when not yet graduated
    tutorial.renderHomeCallout(callout as unknown as HTMLElement);
    expect(callout.dataset.graduated).toBe('false');
    callout.querySelector('#tutorialCalloutLaunch')!.click();

    const stage = doc.getElementById('dialogContent')!.querySelector('#tutorialStage')!;
    // Clicking an off-script hand card (index 1 instead of target index 0) shows coach hint without breaking step
    stage.querySelector('#tutorialHand')!.querySelector('[data-hand-index="1"]')!.click();
    expect(stage.querySelector('#tutorialCoachWhy')).not.toBeNull();

    // Complete all 3 lessons by clicking each pulsing [data-tutorial-target="true"] hand card & board cell
    for (let lessonIdx = 0; lessonIdx < 3; lessonIdx++) {
      let targetCard = stage.querySelector('#tutorialHand')!.querySelector('[data-tutorial-target="true"]');
      let guard = 0;
      while (targetCard && guard++ < 6) {
        targetCard.click();
        const targetTile = stage.querySelector('#tutorialBoard')!.querySelector('[data-tutorial-target="true"]')!;
        targetTile.click();
        targetCard = stage.querySelector('#tutorialHand')!.querySelector('[data-tutorial-target="true"]');
      }
      const nextBtn = stage.querySelector('#tutorialNextLesson');
      if (nextBtn) nextBtn.click();
    }

    expect(map.has(TUTORIAL_STORAGE_KEY)).toBe(true);
    expect(readTutorialStore(storage).data.graduated).toBe(true);
    expect(tutorial.isGraduated()).toBe(true);
    expect(trophies.store().unlocked['tutorial-graduate']).toBeDefined();
    expect(badge.textContent).toBe('🏆 1/40');
    expect(honor.isUnlocked('cetra-card-back')).toBe(true);
    expect(honor.equip('cetra-card-back').ok).toBe(true);
    trophies.dispose();
  });

  test('Daily Challenge renders deterministic mutators, applies post-mulligan setup, records streak + share card, and unlocks Daily appearances', async () => {
    const {setLocale} = await import('../src/i18n/index.js');
    setLocale('en');
    const {doc, clipboardWrite} = setupFakeDom();
    const {storage, map} = makeMemoryStorage();
    const root = doc.register('view-daily', 'section');
    const deck: SavedDeck = {id: 'deck:starter', name: 'Starter', cards: [...starterDeck]};

    const dateKey = '2026-12-01';
    const spec = generateDailyChallenge(dateKey);

    const {mountDaily} = await import('../src/ui-daily.js');
    const daily = mountDaily(root as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
      deck: () => deck,
      storage,
      dateKey: () => dateKey,
    });
    daily.showLobby();

    expect(root.querySelector('#dailyDate')!.textContent).toContain(dateKey);
    const mutatorNodes = root.querySelector('#dailyMutators')!.querySelectorAll('.daily-mutator-card');
    expect(mutatorNodes).toHaveLength(2);
    expect(mutatorNodes.map(n => n.dataset.mutator)).toEqual([...spec.mutators]);

    // Launch Daily Trial and commit mulligan -> post-mulligan mutators applied on live game
    root.querySelector('#dailyStart')!.click();
    expect(root.querySelector('#dailyStage')!.hidden).toBe(false);
    root.querySelector('#dailyConfirmMulligan')!.click();
    const liveGame = daily.activeGame()!;
    expect(liveGame.phase).toBe('playing');
    for (const bonus of spec.tileBonuses) {
      expect(liveGame.board[bonus.row][bonus.col].tileBonus).toBe(bonus.amount);
    }

    // Record a 3-day Gold streak across 2026-11-29 -> 2026-12-01 and verify lobby cleared banner + copy card + honor unlocks
    let store = emptyDailyStore();
    for (const d of ['2026-11-29', '2026-11-30', '2026-12-01']) {
      const s = generateDailyChallenge(d);
      store = recordDailyAttempt(store, s, {winner: 0, scores: [42, 10], usedLoaner: true}).store;
    }
    writeDailyStore(storage, store);
    expect(map.has(DAILY_STORAGE_KEY)).toBe(true);
    const persisted = readDailyStore(storage).data;
    expect(persisted.currentStreak).toBe(3);
    expect(persisted.goldCount).toBe(3);

    const daily2 = mountDaily(doc.register('view-daily-2', 'section') as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
      deck: () => deck,
      storage,
      dateKey: () => dateKey,
    });
    daily2.showLobby();
    const root2 = doc.getElementById('view-daily-2')!;
    expect(root2.querySelector('#dailyClearedBanner')).not.toBeNull();
    root2.querySelector('#dailyLobbyCopyCard')!.click();
    expect(clipboardWrite).toHaveBeenCalledWith(
      formatDailyShareCard(dateKey, persisted.history[dateKey], persisted.currentStreak),
    );

    const honor = createHonorAppearanceStore(storage, () => ({
      progress: emptyProgress(),
      trophies: {version: 1, unlocked: {}},
      dailySummary: dailySummary(persisted),
    }));
    expect(honor.isUnlocked('daily-champion-card-back')).toBe(true);
    expect(honor.isUnlocked('lifestream-table')).toBe(true);
  });

  test('equips Honor Emblem visibly on #trophyBadge and renders all 40 Trophy Hall plaques across locales', async () => {
    const {setLocale} = await import('../src/i18n/index.js');
    setLocale('en');
    const {doc} = setupFakeDom();
    const {storage} = makeMemoryStorage();
    const badge = doc.register('trophyBadge', 'button');

    const {mountTrophies} = await import('../src/ui-trophies.js');
    const trophies = mountTrophies({
      storage,
      badge: badge as unknown as HTMLElement,
      getProgress: () => emptyProgress(),
    });

    // Equip Shinra Champion emblem visibly on #trophyBadge
    trophies.setEmblem('shinra-champion');
    expect(badge.dataset.honorEmblem).toBe('shinra-champion');
    expect(badge.textContent).toBe('★ 0/40');

    // Open 40-Trophy Hall in English
    badge.click();
    const hallEn = doc.getElementById('dialogContent')!.querySelector('#trophyHall')!;
    expect(hallEn.querySelectorAll('.trophy-plaque')).toHaveLength(40);
    expect(hallEn.querySelector('[data-trophy-id="tutorial-graduate"]')).not.toBeNull();
    expect(hallEn.querySelector('[data-trophy-id="daily-streak-3"]')).not.toBeNull();

    // Switch to zh-CN and reopen Trophy Hall -> all 40 plaques localized
    setLocale('zh-CN');
    trophies.openHall();
    const hallZh = doc.getElementById('dialogContent')!.querySelector('#trophyHall')!;
    expect(hallZh.querySelectorAll('.trophy-plaque')).toHaveLength(40);
    expect(hallZh.querySelector('[data-trophy-id="platinum-master"]')!.textContent).toContain('白金');

    trophies.dispose();
  });
});
