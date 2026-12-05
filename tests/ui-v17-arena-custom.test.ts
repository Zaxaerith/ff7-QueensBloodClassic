import {afterEach, describe, expect, test, vi} from 'vitest';
import {
  ARENA_DECK_SIZE, ARENA_STORAGE_KEY, createArenaRun, emptyArenaLedger, finalizeArenaRun, pickArenaCard,
  readArenaStore, resolveArenaBattleResult, writeArenaStore,
} from '../src/arena-draft.js';
import {starterDeck} from '../src/cards.js';
import type {CustomRulePresetId} from '../src/custom-rules.js';
import {setLocale} from '../src/i18n/index.js';
import type {MatchSettings} from '../src/match-flow.js';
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
  vi.doUnmock('../src/input/match-input.js');
  vi.resetModules();
  setLocale('zh-CN');
});

describe('Task H2: v1.7 Arena Draft UI', () => {
  test('completes a 15-pick draft with live deck sidebar, enters the 7-win gauntlet and persists qbclassic.arena.v1', async () => {
    (await import('../src/i18n/index.js')).setLocale('en');
    const {doc} = setupFakeDom();
    const root = doc.register('view-arena', 'section');
    const {storage, map} = makeMemoryStorage();

    const {mountArena} = await import('../src/ui-arena.js');
    const arena = mountArena(root as unknown as HTMLElement, {visual: getCardVisual, showCard: vi.fn(), storage});
    arena.showHub();
    expect(root.querySelector('#arenaHallStats')!.textContent).toContain('7-Win Crowns 0');
    expect(root.querySelector('#arenaHistory')).not.toBeNull();

    root.querySelector('[data-difficulty="hard"]')!.click();
    const seed = root.querySelector('#arenaSeed')!;
    seed.value = '4242';
    seed.oninput?.();
    root.querySelector('#arenaStart')!.click();

    expect(map.has(ARENA_STORAGE_KEY)).toBe(true);
    expect(readArenaStore(storage).data.activeRun?.seed).toBe(4242);
    expect(readArenaStore(storage).data.activeRun?.difficulty).toBe('hard');

    for (let pick = 1; pick <= ARENA_DECK_SIZE; pick++) {
      expect(root.querySelector('#arenaPickTitle')!.textContent).toBe(`Pick ${pick} / 15`);
      const offers = root.querySelector('#arenaOffers')!.querySelectorAll('[data-offer-card]');
      expect(offers).toHaveLength(3);
      expect(root.querySelector('#arenaDeckSidebar')!.querySelectorAll('.arena-deck-chip')).toHaveLength(pick - 1);
      expect(root.querySelector('#arenaDeckCurve')).not.toBeNull();
      expect(root.querySelectorAll('.arena-offer-abilities')).toHaveLength(3);
      const chosen = Number(offers[0].dataset.offerCard);
      offers[0].click();
      const saved = readArenaStore(storage).data.activeRun!;
      expect(saved.deck).toHaveLength(pick);
      expect(saved.deck[pick - 1]).toBe(chosen);
    }

    // 7-Win / 3-Loss gauntlet lobby
    const run = readArenaStore(storage).data.activeRun!;
    expect(run.phase).toBe('gauntlet');
    expect(run.deck).toHaveLength(15);
    expect(root.querySelector('#arenaFight')).not.toBeNull();
    expect(root.querySelector('#arenaFight')!.textContent).toBe('Fight Round 1');
    expect(root.querySelector('#arenaPanel')!.querySelectorAll('[data-pip="win"]')).toHaveLength(7);
    expect(root.querySelector('#arenaPanel')!.querySelectorAll('[data-pip="loss"]')).toHaveLength(3);
    expect(root.querySelector('#arenaInspectDeck')).not.toBeNull();

    // Fight launches the live Battle Stage
    root.querySelector('#arenaFight')!.click();
    expect(root.querySelector('#arenaStage')!.hidden).toBe(false);
    expect(root.querySelector('#arenaConfirmMulligan')!.hidden).toBe(false);
    root.querySelector('#arenaConfirmMulligan')!.click();
    expect(root.querySelector('#arenaBoard')!.querySelectorAll('.tile')).toHaveLength(15);

    // Back to hub shows Resume
    root.querySelector('#arenaReturnHub')!.click();
    expect(root.querySelector('#arenaResume')).not.toBeNull();
  });

  test('finished runs show tier medal and Crown celebration, and fold into the Hall of Fame', async () => {
    (await import('../src/i18n/index.js')).setLocale('en');
    const {doc} = setupFakeDom();
    const root = doc.register('view-arena', 'section');
    const {storage} = makeMemoryStorage();
    let run = createArenaRun(7, 'normal');
    for (let i = 0; i < ARENA_DECK_SIZE; i++) run = pickArenaCard(run, run.currentOffer[0]);
    run = {...run, wins: 6};
    writeArenaStore(storage, {version: 1, activeRun: run, ledger: emptyArenaLedger()});

    const {mountArena} = await import('../src/ui-arena.js');
    const arena = mountArena(root as unknown as HTMLElement, {visual: getCardVisual, showCard: vi.fn(), storage});
    arena.showHub();
    root.querySelector('#arenaResume')!.click();
    expect(root.querySelector('#arenaPanel')!.querySelectorAll('.is-won')).toHaveLength(6);

    // Persist a finished 7-win run via the pure resolver, then view it
    const done = resolveArenaBattleResult(run, {winner: 0, scores: [20, 10]}).run;
    expect(done.phase).toBe('finished');
    const ledger = finalizeArenaRun(emptyArenaLedger(), done);
    writeArenaStore(storage, {version: 1, activeRun: null, ledger});
    const root2 = doc.register('view-arena-2', 'section');
    const arena2 = mountArena(root2 as unknown as HTMLElement, {visual: getCardVisual, showCard: vi.fn(), storage});
    arena2.showHub();
    expect(root2.querySelector('#arenaHallStats')!.textContent).toContain('7-Win Crowns 1');
    expect(root2.querySelector('#arenaHallStats')!.textContent).toContain('Best Wins 7');
    expect(root2.querySelector('#arenaHistory')!.querySelectorAll('.arena-history-row')).toHaveLength(1);
  });
});

describe('Task H2: v1.7 Custom Match Mutators', () => {
  async function playThroughMulligan(presetId: CustomRulePresetId | null) {
    (await import('../src/i18n/index.js')).setLocale('en');
    const {doc} = setupFakeDom();

    // Custom Rules drawer in #view-prepare
    const box = doc.register('customRulesBox', 'details');
    const {mountCustomRulesBox} = await import('../src/ui-arena.js');
    const rules = mountCustomRulesBox(box as unknown as HTMLElement);
    expect(rules.get()).toEqual([]);
    expect(box.querySelectorAll('[data-preset]')).toHaveLength(4);
    expect(box.querySelectorAll('[data-rule]')).toHaveLength(8);
    if (presetId) box.querySelector(`[data-preset="${presetId}"]`)!.click();

    // #view-game scaffolding for mountMatch
    const view = doc.register('view-game', 'section');
    const stageEl = doc.createElement('div');
    stageEl.className = 'battle-window frame-battle';
    const tableEl = doc.createElement('div');
    const handArea = doc.createElement('div');
    handArea.className = 'hand-area';
    const actions = doc.createElement('div');
    actions.className = 'battle-actions';
    const feedbackBar = doc.createElement('div');
    const moreDiv = doc.createElement('div');
    view.append(stageEl);
    stageEl.append(tableEl, handArea, actions, moreDiv);
    for (const id of ['board', 'leftScores', 'rightScores']) tableEl.append(doc.register(id));
    for (const id of ['hand', 'score0', 'score1', 'who', 'playerCount', 'enemyName', 'enemyCount', 'confirmMulligan',
      'confirmPlay', 'passBtn', 'matchRestart', 'resultsBtn', 'cardDetails', 'replayBtn', 'battleLogBtn',
      'matchContinue', 'status', 'feedback', 'handHelp']) handArea.append(doc.register(id, id.startsWith('confirm') || id.endsWith('Btn') || id === 'passBtn' ? 'button' : 'div'));
    doc.register('battleBackground', 'select');
    const selectors = new Map<string, FakeElement>([
      ['#view-game .hand-area', handArea], ['#view-game .battle-feedback', feedbackBar], ['.battle-actions', actions], ['.action-more>div', moreDiv],
    ]);
    const baseQuery = doc.querySelector.bind(doc);
    (doc as unknown as {addEventListener: () => void}).addEventListener = () => {};
    doc.querySelector = (selector: string) => selectors.get(selector) ?? baseQuery(selector);
    vi.stubGlobal('Option', class { text: string; value: string; constructor(text: string, value: string) { this.text = text; this.value = value; } });

    vi.doMock('../src/input/match-input.js', () => ({
      mountMatchInput: (view: {control: (c: string) => void}) => ({
        modality: 'pointer',
        dispatch: (action: {type: string; control?: string}) => { if (action.type === 'control') view.control(action.control!); },
      }),
    }));
    const {mountMatch} = await import('../src/ui-match.js');
    const match = mountMatch({
      visual: getCardVisual, showCard: vi.fn(), menu: vi.fn(),
      hasCheckpoint: () => false, checkpoint: () => null, completed: () => null,
    });

    const settings: MatchSettings = {deck: [...starterDeck], seed: 99, difficulty: 'normal', first: 'player'};
    if (rules.get().length) settings.customRules = [...rules.get()];
    expect(match.start(settings, 'Test')).toBeNull();
    const handBefore = doc.getElementById('hand')!.querySelectorAll('.hand-card').length;
    doc.getElementById('confirmMulligan')!.click();
    return {doc, rules, handBefore, handAfter: () => doc.getElementById('hand')!.querySelectorAll('.hand-card').length};
  }

  test('Standard (default []) leaves the opening position untouched', async () => {
    const {doc, rules, handBefore, handAfter} = await playThroughMulligan(null);
    expect(rules.get()).toEqual([]);
    expect(doc.getElementById('customRulesBadges')!.hidden).toBe(true);
    expect(handAfter()).toBe(handBefore);
    const tiles = doc.getElementById('board')!.querySelectorAll('.tile');
    expect(tiles).toHaveLength(15);
    expect(tiles.some(tile => tile.dataset.tileBonus !== undefined)).toBe(false);
    expect(tiles.filter(tile => tile.className.includes('pawn-1'))).toHaveLength(3);
  });

  test('Turbo Blitz preset applies rank2-frontline + six-card-opener and shows mutator badges', async () => {
    const {doc, rules, handBefore, handAfter} = await playThroughMulligan('turbo-blitz');
    expect(rules.get()).toEqual(['rank2-frontline', 'six-card-opener', 'swift-advance']);
    const badges = doc.getElementById('customRulesBadges')!;
    expect(badges.hidden).toBe(false);
    expect(badges.querySelectorAll('.custom-rule-pill')).toHaveLength(3);
    expect(badges.textContent).toContain('Rank-2 Frontline');
    await vi.waitFor(() => expect(handAfter()).toBe(handBefore + 1), {timeout: 3000});
    const cell = (key: string) => doc.getElementById('board')!.querySelector(`[data-cell="${key}"]`)!;
    expect(cell('0-0').className).toContain('pawn-0');
    expect(cell('2-4').className).toContain('pawn-1');
    expect(cell('1-1').className).toContain('pawn-0');
    expect(cell('1-3').className).toContain('pawn-1');
  });

  test('Mako Shrine preset applies the center-crown tile bonus', async () => {
    const {doc, rules} = await playThroughMulligan('mako-shrine');
    expect(rules.get()).toEqual(['center-crown', 'mako-cross']);
    const centerCell = () => doc.getElementById('board')!.querySelector('[data-cell="1-2"]')!;
    await vi.waitFor(() => expect(centerCell().dataset.tileBonus).toBe('6'), {timeout: 3000});
    expect(centerCell().className).toContain('has-tile-bonus');
  });

  test('checkboxes toggle individual mutators and localize', async () => {
    (await import('../src/i18n/index.js')).setLocale('en');
    const {doc} = setupFakeDom();
    const box = doc.register('customRulesBox', 'details');
    const {mountCustomRulesBox} = await import('../src/ui-arena.js');
    const onChange = vi.fn();
    const rules = mountCustomRulesBox(box as unknown as HTMLElement, onChange);
    const check = box.querySelector('[data-rule="center-crown"]')!;
    check.checked = true;
    check.onchange?.();
    expect(rules.get()).toEqual(['center-crown']);
    expect(onChange).toHaveBeenLastCalledWith(['center-crown']);
    box.querySelector('[data-preset="standard"]')!.click();
    expect(rules.get()).toEqual([]);
    expect(box.querySelector('#customRulesSummary')!.textContent).toBe('Custom Match Mutators');
  });
});

