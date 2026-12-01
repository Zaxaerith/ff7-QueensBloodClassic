import {afterEach, describe, expect, test, vi} from 'vitest';
import {TROPHIES_STORAGE_KEY, readTrophyStore} from '../src/achievements.js';
import {starterDeck} from '../src/cards.js';
import {createPosition, pass} from '../src/engine.js';
import {createHonorAppearanceStore} from '../src/honor-appearance.js';
import {setLocale} from '../src/i18n/index.js';
import {emptyProgress, recordChallengerResult, type PlayerProgress} from '../src/progress.js';
import {
  CRAWL_STORAGE_KEY, createCrawlRun, readCrawlStore, selectCrawlNode, writeCrawlStore,
} from '../src/roguelike.js';
import {STORAGE, type StoragePort} from '../src/ui-data.js';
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
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('HTMLButtonElement', FakeElement);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  doc.register('app', 'div');
  doc.register('notice', 'div');
  doc.register('infoDialog', 'dialog');
  doc.register('dialogTitle', 'h2');
  doc.register('dialogContent', 'div');
  doc.register('dialogClose', 'button');
  return {doc, win};
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  setLocale('zh-CN');
});

describe('Task E2: Blood Crawl Roguelike UI & 30-Trophy Showcase', () => {
  test('starts a Blood Crawl run, renders 3-Act map & Materia orb tray, launches battle / resolves campfire node, and persists qbclassic.crawl.v1', async () => {
    setLocale('en');
    const {doc} = setupFakeDom();
    const root = doc.register('view-crawl', 'section');
    const {storage, map} = makeMemoryStorage();
    const onLedgerChange = vi.fn();

    const {mountRoguelike} = await import('../src/ui-roguelike.js');
    const crawl = mountRoguelike(root as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
      storage,
      onLedgerChange,
    });
    crawl.showHub();

    // Configure Archetype = enhance, Heat = 1, Seed = 42, and Start Run
    root.querySelector('[data-archetype="enhance"]')!.click();
    root.querySelector('[data-heat="1"]')!.click();
    const seedEl = root.querySelector('#crawlSeed')!;
    seedEl.value = '42';
    seedEl.oninput?.();
    root.querySelector('#crawlStart')!.click();

    expect(onLedgerChange).toHaveBeenCalled();
    expect(map.has(CRAWL_STORAGE_KEY)).toBe(true);
    const savedStart = readCrawlStore(storage).data;
    expect(savedStart.activeRun?.seed).toBe(42);
    expect(savedStart.activeRun?.heat).toBe(1);
    expect(savedStart.activeRun?.archetype).toBe('enhance');
    expect(savedStart.ledger.runsStarted).toBe(1);

    // HUD displays Act 1/3, Heat 1, 3/3 Lives, 100 GP, and 1 glowing starter Materia orb
    const hud = root.querySelector('#crawlHud')!;
    expect(hud.textContent).toContain('Act 1/3 · Stage 1/5');
    expect(hud.textContent).toContain('Heat 1');
    expect(hud.textContent).toContain('3/3');
    expect(hud.textContent).toContain('100 GP');

    const orbs = root.querySelector('#crawlMateriaTray')!.querySelectorAll('.materia-orb');
    expect(orbs).toHaveLength(1);
    expect(['green', 'yellow', 'blue', 'purple', 'red']).toContain(orbs[0].dataset.color);

    // Clicking the Materia orb opens its detail dialog; clicking Inspect Deck opens 15-card deck dialog
    orbs[0].click();
    expect(doc.getElementById('infoDialog')!.open).toBe(true);
    root.querySelector('#crawlInspectDeck')!.click();
    expect(doc.getElementById('dialogContent')!.querySelectorAll('.crawl-deck-card-btn')).toHaveLength(15);

    // 3-Act Star-Map shows 5 stages and selectable Stage 0 nodes
    const crawlMap = root.querySelector('#crawlMap')!;
    expect(crawlMap.querySelectorAll('.crawl-map-stage')).toHaveLength(5);
    const availableNodes = crawlMap.querySelectorAll('[data-state="available"]');
    expect(availableNodes.length).toBeGreaterThanOrEqual(2);

    // Clicking an available Stage 0 combat node enters live Battle Stage and commits Mulligan
    availableNodes[0].click();
    const stage = root.querySelector('#crawlStage')!;
    expect(stage.hidden).toBe(false);
    const mulliganBtn = root.querySelector('#crawlConfirmMulligan')!;
    expect(mulliganBtn.hidden).toBe(false);
    mulliganBtn.click();
    expect(root.querySelector('#crawlBoard')!.querySelectorAll('.tile')).toHaveLength(15);

    // Also verify resolving a Campfire node updates lives/stage and persists to qbclassic.crawl.v1
    const baseRun = createCrawlRun({seed: 77, heat: 0, archetype: 'balanced'});
    const campNode = baseRun.map.find(n => n.act === 1 && n.kind === 'campfire')!;
    const atCamp = selectCrawlNode({...baseRun, stage: campNode.stage, currentNodeId: null, lives: 2}, campNode.id);
    writeCrawlStore(storage, {version: 1, activeRun: atCamp, ledger: savedStart.ledger});

    const crawl2 = mountRoguelike(doc.register('view-crawl-2', 'section') as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
      storage,
    });
    crawl2.showHub();
    doc.getElementById('view-crawl-2')!.querySelector('#crawlResume')!.click();
    doc.getElementById('view-crawl-2')!.querySelector('[data-campfire-choice="rest"]')!.click();

    const afterRest = readCrawlStore(storage).data;
    expect(afterRest.activeRun?.lives).toBe(3);
    expect(afterRest.activeRun?.phase).toBe('map');
    expect(afterRest.activeRun?.stage).toBe(campNode.stage + 1);
  });

  test('syncs retroactive trophies from PlayerProgress, opens Trophy Hall across locales, and unlocks live workshop + tactical trophies with toast', async () => {
    const {setLocale: setActiveLocale} = await import('../src/i18n/index.js');
    setActiveLocale('en');
    const {doc} = setupFakeDom();
    const badge = doc.register('trophyBadge', 'button');
    const {storage, map} = makeMemoryStorage();
    const playSfx = vi.fn();

    let progress: PlayerProgress = emptyProgress();
    for (const id of ['nene', 'ned', 'zahira']) {
      progress = recordChallengerResult(progress, id, 'normal', 18, 6, 0);
    }

    const {mountTrophies} = await import('../src/ui-trophies.js');
    const trophies = mountTrophies({
      storage,
      badge: badge as unknown as HTMLElement,
      getProgress: () => progress,
      playSfx,
    });

    // Silent boot sync retroactively unlocks First Blood + Kalm Clean Sweep without toast spam
    const bootUnlocked = trophies.sync({silent: true});
    expect(bootUnlocked.map(x => x.id).sort()).toEqual(['first-blood', 'kalm-sweep']);
    expect(badge.textContent).toBe('🏆 2/40');
    expect(doc.getElementById('trophyToastStack')).toBeNull();
    expect(playSfx).not.toHaveBeenCalled();

    // Open Trophy Hall dialog in English -> 40 plaques, filterable by category
    badge.click();
    const hall = doc.getElementById('dialogContent')!.querySelector('#trophyHall')!;
    expect(hall.querySelectorAll('.trophy-plaque')).toHaveLength(40);
    expect(hall.querySelector('[data-trophy-id="kalm-sweep"]')!.dataset.unlocked).toBe('true');
    expect(hall.querySelector('[data-trophy-id="kalm-sweep"]')!.textContent).toContain('Kalm Clean Sweep');

    hall.querySelector('[data-trophy-filter="tactics"]')!.click();
    expect(hall.querySelectorAll('.trophy-plaque')).toHaveLength(10);

    // Switch locale to zh-CN and reopen Trophy Hall -> localized titles
    setActiveLocale('zh-CN');
    trophies.openHall();
    const hallZh = doc.getElementById('dialogContent')!.querySelector('#trophyHall')!;
    hallZh.querySelector('[data-trophy-filter="all"]')!.click();
    expect(hallZh.querySelector('[data-trophy-id="kalm-sweep"]')!.textContent).toContain('卡姆制霸');

    // Unlock Workshop Architect trophy live -> counter increments to 3/40 & floating toast pops
    const wsUnlocked = trophies.sync({customPuzzleVerified: true});
    expect(wsUnlocked.map(x => x.id)).toEqual(['workshop-architect']);
    expect(badge.textContent).toBe('🏆 3/40');
    expect(playSfx).toHaveBeenCalledWith('fanfareLite', {skipIfVictoryTrack: true});
    const toasts = doc.getElementById('trophyToastStack')!.querySelectorAll('.trophy-toast');
    expect(toasts.length).toBeGreaterThanOrEqual(1);
    expect(toasts[0].getAttribute('role')).toBe('status');

    // Unlock a live tactical trophy (Shutout: win with opponent score 0)
    const shutoutGame = createPosition({
      hands: [[], []],
      board: [{row: 0, col: 0, owner: 0, cardId: 7}],
      turn: 0,
    });
    pass(shutoutGame, 0);
    pass(shutoutGame, 1);

    const matchUnlocked = trophies.evaluateMatch(shutoutGame, {mode: 'standard', deck: starterDeck});
    expect(matchUnlocked.map(x => x.id).sort()).toEqual(['razor-thin', 'shutout']);
    expect(badge.textContent).toBe('🏆 5/40');

    // Persisted cleanly in qbclassic.trophies.v1
    expect(map.has(TROPHIES_STORAGE_KEY)).toBe(true);
    const persisted = readTrophyStore(storage).data;
    expect(Object.keys(persisted.unlocked).sort()).toEqual([
      'first-blood', 'kalm-sweep', 'razor-thin', 'shutout', 'workshop-architect',
    ]);

    trophies.dispose();
  });

  test('Trophy Hall previews locked appearances locally, equips earned appearances and restores its entry focus', async () => {
    const {setLocale: setActiveLocale} = await import('../src/i18n/index.js');
    const {honorLabel} = await import('../src/i18n/honor-appearance-i18n.js');
    const {trophyText} = await import('../src/i18n/achievements-i18n.js');
    setActiveLocale('en');
    const {doc} = setupFakeDom();
    const badge = doc.register('trophyBadge', 'button') as unknown as HTMLElement;
    const app = doc.getElementById('app')!;
    const content = doc.getElementById('dialogContent')!;
    const {storage, map} = makeMemoryStorage();
    map.set(TROPHIES_STORAGE_KEY, JSON.stringify({version: 1, unlocked: {
      'cruise-champion': {unlockedAt: '2026-11-30T00:00:00.000Z'},
    }}));
    const {mountTrophies} = await import('../src/ui-trophies.js');
    const {openHonorAppearance, paintHonorAppearance} = await import('../src/ui-honor-appearance.js');
    const progress = emptyProgress();
    const trophies = mountTrophies({storage, badge, getProgress: () => progress,
      openAppearance: back => openHonorAppearance(store, back)});
    const store = createHonorAppearanceStore(storage, () => ({progress, trophies: trophies.store()}));
    const paint = (loadout: ReturnType<typeof store.getEquipped>) => paintHonorAppearance(app as unknown as HTMLElement, store, loadout, false);
    paint(store.getEquipped());
    store.subscribe(paint);

    badge.click();
    content.querySelectorAll('button').find(node => node.textContent === honorLabel('collection'))!.click();
    content.querySelector('[data-honor-category="table"]')!.click();
    content.querySelector('[data-honor-choice="mako-table"]')!.click();
    expect(content.querySelector('.honor-preview')!.textContent).toContain(trophyText('crawl-conqueror', 'en').title);
    expect(content.querySelector('[data-honor-equip]')!.disabled).toBe(true);
    content.querySelector('[data-honor-equip]')!.click();
    expect(app.getAttribute('data-honor-table')).toBe('hybrid');
    expect(map.has(STORAGE.honorAppearance)).toBe(false);

    content.querySelector('[data-honor-category="card-back"]')!.click();
    content.querySelector('[data-honor-choice="shinra-inspired-card-back"]')!.click();
    content.querySelector('[data-honor-equip]')!.click();
    expect(app.getAttribute('data-honor-card-back')).toBe('shinra-inspired');
    expect(store.getEquipped()['card-back']).toBe('shinra-inspired-card-back');

    content.querySelectorAll('button').find(node => node.textContent === honorLabel('defaults'))!.click();
    expect(app.getAttribute('data-honor-card-back')).toBe('classic');
    const saved = map.get(STORAGE.honorAppearance);
    paintHonorAppearance(app as unknown as HTMLElement, store, store.getEquipped(), true);
    expect(app.getAttribute('data-honor-table')).toBe('mako');
    expect(map.get(STORAGE.honorAppearance)).toBe(saved);

    content.querySelector('[data-honor-back]')!.click();
    expect(content.querySelector('#trophyHall')).not.toBeNull();
    expect(doc.activeElement?.textContent).toBe(honorLabel('collection'));
  });
});
