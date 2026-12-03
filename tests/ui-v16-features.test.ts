import {afterEach, describe, expect, test, vi} from 'vitest';
import {createPosition, exportReplay, pass} from '../src/engine.js';
import {setLocale} from '../src/i18n/index.js';
import {ReplayTimeline} from '../src/match-archive.js';
import {
  MATERIA_MASTER_COST, createCrawlRun, readCrawlStore, selectCrawlNode, writeCrawlStore,
  type CrawlRunState,
} from '../src/roguelike.js';
import type {StoragePort} from '../src/ui-data.js';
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

const REPLAY_IDS = [
  'replayBoard', 'replayHand', 'replayFirst', 'replayPrev', 'replayNext', 'replayLast', 'replayProgress',
  'replayStep', 'replayTurn', 'replayScore0', 'replayScore1', 'replayPlayerCount', 'replayEnemyCount',
  'replayAction', 'replayHint', 'replayExit', 'replayAnalyze', 'replayScores0', 'replayScores1',
  'replayEvents', 'replayScoreDetails', 'replayExport', 'replayCoachBtn',
];

describe('Task G2: v1.6 Blood Crawl 2.0 UI', () => {
  test('Campfire Materia Shop purchase, Lv.2 Mastering forge, and Endless Abyss entry from Act 3 victory', async () => {
    setLocale('en');
    const {doc} = setupFakeDom();
    const root = doc.register('view-crawl', 'section');
    const {storage} = makeMemoryStorage();
    const playSfx = vi.fn();

    const base = createCrawlRun({seed: 77, heat: 0, archetype: 'balanced'});
    const campNode = base.map.find(n => n.act === 1 && n.kind === 'campfire')!;
    const atCamp: CrawlRunState = {
      ...selectCrawlNode({...base, stage: campNode.stage, currentNodeId: null}, campNode.id),
      gold: 400,
    };
    expect(atCamp.shopOffers!.length).toBe(2);
    writeCrawlStore(storage, {version: 1, activeRun: atCamp, ledger: readCrawlStore(storage).data.ledger});

    const {mountRoguelike} = await import('../src/ui-roguelike.js');
    const crawl = mountRoguelike(root as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
      storage,
      audio: {controller: {playSfx} as never, visible: () => false},
    });
    crawl.showHub();
    root.querySelector('#crawlResume')!.click();

    // Shop (2 offers) + Forge render beside Rest / Draft / Attune
    expect(root.querySelector('[data-campfire-choice="rest"]')).not.toBeNull();
    const shop = root.querySelector('#crawlMateriaShop')!;
    const shopCards = shop.querySelectorAll('[data-shop-materia]');
    expect(shopCards).toHaveLength(2);
    expect(root.querySelector('#crawlMasterForge')).not.toBeNull();

    // Buy one: GP drops, Materia joins tray, offer sold, campfire persists
    const buyId = shopCards[0].dataset.shopMateria!;
    const cost = atCamp.shopOffers!.find(o => o.materiaId === buyId)!.cost;
    shopCards[0].click();
    let saved = readCrawlStore(storage).data.activeRun!;
    expect(saved.phase).toBe('campfire');
    expect(saved.gold).toBe(400 - cost);
    expect(saved.relics).toContain(buyId);
    expect(root.querySelector(`[data-shop-materia="${buyId}"]`)).toBeNull();
    expect(root.querySelector('#crawlMateriaTray')!.querySelectorAll('.materia-orb')).toHaveLength(2);
    expect(playSfx).toHaveBeenCalledWith('confirm', undefined);

    // Master the starter Materia: ★ Lv.2 badge appears on its orb
    const starter = atCamp.relics[0];
    const masterBtn = root.querySelector(`[data-master-materia="${starter}"]`)!;
    expect(masterBtn.textContent).toContain(`Master (${MATERIA_MASTER_COST} GP)`);
    masterBtn.click();
    saved = readCrawlStore(storage).data.activeRun!;
    expect(saved.masteredRelics).toEqual([starter]);
    expect(saved.gold).toBe(400 - cost - MATERIA_MASTER_COST);
    const masteredOrb = root.querySelector('#crawlMateriaTray')!.querySelector('[data-mastered="true"]')!;
    expect(masteredOrb.dataset.materiaId).toBe(starter);
    expect(masteredOrb.textContent).toContain('★ Lv.2');
    expect(root.querySelector(`[data-master-materia="${starter}"]`)).toBeNull();

    // Act 3 victory -> Enter Endless Abyss (Act 4+)
    const victory: CrawlRunState = {...saved, act: 3, stage: 4, phase: 'victory', shopOffers: []};
    writeCrawlStore(storage, {version: 1, activeRun: victory, ledger: readCrawlStore(storage).data.ledger});
    const root2 = doc.register('view-crawl-2', 'section');
    const crawl2 = mountRoguelike(root2 as unknown as HTMLElement, {visual: getCardVisual, showCard: vi.fn(), storage});
    crawl2.showHub();
    root2.querySelector('#crawlResume')!.click();
    const enter = root2.querySelector('#crawlEnterEndless')!;
    expect(enter.textContent).toBe('Enter Endless Abyss (Act 4+)');
    enter.click();
    const endless = readCrawlStore(storage).data.activeRun!;
    expect(endless.act).toBe(4);
    expect(endless.endlessDepth).toBe(1);
    expect(endless.phase).toBe('map');
    expect(endless.masteredRelics).toEqual([starter]);
    expect(root2.querySelector('#crawlHud')!.textContent).toContain('Abyss Act 4');
    expect(root2.querySelector('#crawlHud')!.textContent).toContain('Endless Depth 1');
    expect(root2.querySelector('#crawlMap')).not.toBeNull();
    expect(readCrawlStore(storage).data.ledger.bestEndlessDepth).toBe(1);
    crawl2.showHub();
    expect(root2.querySelector('#crawlHallStats')!.textContent).toContain('Best Endless Depth 1');
    expect(root2.querySelector('#crawlHallStats')!.textContent).toContain('/30');
  });
});

describe('Task G2: v1.6 AI Replay Coach UI', () => {
  test('scans turning points, renders the report, and Jump to Step seeks the timeline', async () => {
    (await import('../src/i18n/index.js')).setLocale('en');
    const {doc} = setupFakeDom();
    const view = doc.register('view-replay', 'section');
    const more = doc.createElement('details');
    more.className = 'action-more';
    view.append(more);
    const tabletop = doc.createElement('div');
    for (const id of REPLAY_IDS) {
      const node = doc.register(id, id === 'replayProgress' ? 'progress' : id === 'replayExit' ? 'button' : 'div');
      if (id === 'replayBoard' || id === 'replayHand') { tabletop.append(node); }
    }
    doc.register('replayCoachPanel', 'section').hidden = true;
    doc.body.append(tabletop);

    const exit = vi.fn();
    const {mountReplay} = await import('../src/ui-replay.js');
    const replayUi = mountReplay({visual: getCardVisual, showCard: vi.fn(), exit});

    const game = createPosition({turn: 0, hands: [[20, 7], []], board: [
      {owner: 0, row: 0, col: 0, pawns: 1}, {owner: 1, row: 0, col: 1, cardId: 7},
    ]});
    pass(game, 0); pass(game, 1);
    replayUi.open(exportReplay(game));
    expect(doc.getElementById('replayStep')!.textContent).toBe('0 / 2');
    expect(doc.getElementById('replayCoachPanel')!.hidden).toBe(true);

    doc.getElementById('replayCoachBtn')!.click();
    const panel = doc.getElementById('replayCoachPanel')!;
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector('#replayCoachAccuracy')!.textContent).toMatch(/^\d{1,3}%$/);
    expect(panel.textContent).toContain('1 moves scanned');
    const cards = panel.querySelectorAll('.replay-coach-card');
    expect(cards.length).toBeGreaterThanOrEqual(1);
    expect(cards.length).toBeLessThanOrEqual(3);
    expect(cards[0].textContent).toMatch(/Blunder|Inaccuracy|Turning Point/);
    expect(cards[0].textContent).toMatch(/\+\d+\.\d/);
    expect(cards[0].textContent).toContain('Played:');
    expect(cards[0].textContent).toContain('Best:');

    // Jump to Step seeks that exact turn immediately
    const jump = panel.querySelector('.replay-coach-jump')!;
    const target = Number(jump.dataset.coachJump);
    expect(target).toBe(1);
    jump.click();
    expect(doc.getElementById('replayStep')!.textContent).toBe(`${target} / 2`);
    expect(doc.getElementById('replayProgress')!.value).toBe(target);
    expect(doc.getElementById('replayCoachPanel')!.hidden).toBe(false);

    // Exit clears the panel; reopening clears stale reports
    doc.getElementById('replayExit')!.click();
    expect(exit).toHaveBeenCalled();
    expect(panel.hidden).toBe(true);
    expect(panel.querySelectorAll('.replay-coach-card')).toHaveLength(0);
    doc.getElementById('replayCoachBtn')!.click();
    expect(panel.hidden).toBe(false);
    replayUi.open(exportReplay(game));
    expect(panel.hidden).toBe(true);
  });
});
