import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {starterDeck} from '../src/cards.js';
import {computeCareerCollection} from '../src/career.js';
import {setLocale} from '../src/i18n/index.js';
import {emptyProgress, recordChallengerResult, type PlayerProgress} from '../src/progress.js';
import {decodePuzzleCode, encodePuzzleCode} from '../src/puzzle-code.js';
import {libraryEntries, type DeckStore, type SavedDeck} from '../src/ui-data.js';
import {getCardVisual} from '../src/visuals.js';

const catalog = JSON.parse(readFileSync(new URL('../data/card-catalog.json', import.meta.url), 'utf8'));

class FakeElement extends EventTarget {
  readonly tagName: string;
  id = '';
  className = '';
  hidden = false;
  disabled = false;
  checked = false;
  open = false;
  readOnly = false;
  autocomplete = '';
  spellcheck = false;
  type = '';
  value = '';
  placeholder = '';
  maxLength = 0;
  tabIndex = 0;
  scrollTop = 0;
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
  onkeydown: ((event?: unknown) => void) | null = null;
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

  get options(): FakeElement[] {
    return this.children.filter(c => c.tagName === 'OPTION');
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
        if (this.tagName === 'SELECT' && node.tagName === 'OPTION' && !this.value) {
          this.value = node.value;
        }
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
    if (this.tagName === 'SELECT') this.value = '';
    this.append(...nodes);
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

  select() {}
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
    const found = this.byIdMap.get(id) ?? this.body.querySelector(`#${id}`);
    if (found) return found;
    const tag = /Search|Name|File|Tokens|Input/.test(id) ? 'input'
      : /Select|Rank|Power|Rarity|Ability|Sort|Decks|Preset/.test(id) ? 'select'
      : /Add|Remove|Prev|Next|Reset|Save|Use|Delete|New|Duplicate|Export|Import|Share|Close|Start/.test(id) ? 'button'
      : 'div';
    return this.register(id, tag);
  }

  querySelector(selector: string): FakeElement | null {
    return this.body.querySelector(selector);
  }

  querySelectorAll(selector: string): FakeElement[] {
    return this.body.querySelectorAll(selector);
  }
}

function setupFakeDom() {
  const doc = new FakeDocument();
  const win = {
    matchMedia: () => ({matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn()}),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    scrollBy: vi.fn(),
    requestAnimationFrame: (cb: () => void) => { cb(); return 1; },
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('HTMLButtonElement', FakeElement);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  // Shared dialog and notice nodes required by ui-dom.ts
  doc.register('notice', 'div');
  doc.register('infoDialog', 'dialog');
  doc.register('dialogTitle', 'h2');
  doc.register('dialogContent', 'div');
  doc.register('dialogClose', 'button');
  return {doc, win};
}

function registerLibraryDom(doc: FakeDocument) {
  const ids: Array<[string, string]> = [
    ['view-decks', 'section'],
    ['deckCareerProgress', 'span'],
    ['collectionCareerProgress', 'span'],
    ['deckSelect', 'select'],
    ['deckPresetSelect', 'select'],
    ['deckName', 'input'],
    ['newDeck', 'button'],
    ['duplicateDeck', 'button'],
    ['deleteDeck', 'button'],
    ['saveDeck', 'button'],
    ['useDeck', 'button'],
    ['exportDeck', 'button'],
    ['importDeck', 'button'],
    ['shareDeckCode', 'button'],
    ['importDeckCode', 'button'],
    ['deckCount', 'span'],
    ['deckValidation', 'p'],
    ['deckCurve', 'div'],
    ['deckList', 'div'],
    ['deckInfo', 'aside'],
    ['homeDeckInfo', 'aside'],
    ['deckSearch', 'div'],
    ['deckRank', 'select'],
    ['deckPower', 'select'],
    ['deckRarity', 'select'],
    ['deckAbility', 'select'],
    ['deckSort', 'select'],
    ['deckFilterReset', 'button'],
    ['deckLibrary', 'div'],
    ['deckLibraryStatus', 'p'],
    ['deckLibraryPrev', 'button'],
    ['deckLibraryNext', 'button'],
    ['deckLibraryPage', 'span'],
    ['collectionSearch', 'input'],
    ['collectionRank', 'select'],
    ['collectionPower', 'select'],
    ['collectionRarity', 'select'],
    ['collectionAbility', 'select'],
    ['collectionSort', 'select'],
    ['collectionFilterReset', 'button'],
    ['collectionGrid', 'div'],
    ['collectionSummary', 'p'],
    ['collectionPage', 'span'],
    ['collectionPrev', 'button'],
    ['collectionNext', 'button'],
    ['collectionShowTokens', 'input'],
    ['homeDeckSummary', 'p'],
    ['homeDeckCurve', 'div'],
    ['homeDeckList', 'div'],
    ['homeDeckInspector', 'aside'],
    ['startGame', 'button'],
    ['matchRules', 'div'],
  ];
  for (const [id, tag] of ids) doc.register(id, tag);
  for (const kindId of ['deckKind', 'collectionKind']) {
    const sel = doc.register(kindId, 'select');
    const optNum = doc.createElement('option');
    optNum.value = 'numbered';
    const optTok = doc.createElement('option');
    optTok.value = 'tokens';
    sel.append(optNum, optTok);
    sel.value = 'numbered';
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  setLocale('zh-CN');
});

describe('Task C2: Career Collection Mode & Card Carnival Puzzle Workshop', () => {
  test('Career Mode restricts unowned cards, shows unlock hints, and unlocks dynamically after defeating a challenger', async () => {
    setLocale('en');
    const {doc} = setupFakeDom();
    registerLibraryDom(doc);

    let progress: PlayerProgress = emptyProgress();
    const entries = libraryEntries(catalog);
    const saved: SavedDeck = {id: 'deck:starter', name: 'Starter', cards: [...starterDeck]};
    let store: DeckStore = {version: 1, selectedId: saved.id, decks: [saved]};

    const {mountLibrary} = await import('../src/ui-library.js');
    const library = mountLibrary({
      entries: () => entries,
      visual: getCardVisual,
      decks: () => store,
      save: next => { store = next; return true; },
      choose: vi.fn(),
      career: () => computeCareerCollection(progress),
    });
    library.localize();

    const initialCareer = computeCareerCollection(progress);
    // Card #16 (Nene's Kalm booster card) is NOT unlocked in the starter collection.
    expect(initialCareer.ownedCopies.get(16) ?? 0).toBe(0);
    expect(initialCareer.unlockedUnique).toBeLessThan(145);

    const deckPill = doc.getElementById('deckCareerProgress')!;
    const colPill = doc.getElementById('collectionCareerProgress')!;
    expect(deckPill.hidden).toBe(false);
    expect(deckPill.textContent).toContain(`${initialCareer.unlockedUnique} / 145`);
    expect(colPill.textContent).toContain(`${initialCareer.unlockedUnique} / 145`);

    // Filter deck library to card #16, focus it, and inspect career lock + unlock hint
    const search = doc.getElementById('deckSearch')!.querySelector('input') ?? doc.getElementById('deckSearch')!;
    search.value = '#016';
    search.oninput?.();

    const card16Row = doc.getElementById('deckCards')!.querySelector('[data-card-id="16"]');
    expect(card16Row).not.toBeNull();
    expect(card16Row!.dataset.careerLocked).toBe('true');
    expect(card16Row!.dataset.careerOwned).toBe('0/2');
    expect(card16Row!.textContent).toContain('0/2');
    card16Row!.querySelector('button')!.click();

    expect(doc.getElementById('deckAdd')!.disabled).toBe(true);
    const inspectorHint = doc.getElementById('deckInfo')!.querySelector('.career-unlock-hint');
    expect(inspectorHint).not.toBeNull();
    expect(inspectorHint!.textContent).toContain('Nene');

    // Card detail modal also displays the localized unlock hint box
    library.showCard(16);
    const unlockBox = doc.getElementById('dialogContent')!.querySelector('.career-unlock-box');
    expect(unlockBox).not.toBeNull();
    expect(unlockBox!.textContent).toContain('Nene');

    // Match Prepare disables #startGame if selected deck contains unowned card #16
    const lockedDeck: SavedDeck = {id: 'deck:locked', name: 'Locked', cards: [...starterDeck.slice(0, 14), 16]};
    library.showHomeDeck(lockedDeck);
    const startBtn = doc.getElementById('startGame')!;
    expect(startBtn.disabled).toBe(true);
    expect(startBtn.title).toContain('Career');

    // Defeat Nene -> unlocks card #16 to 2 copies; refresh updates progress, lock state, and #startGame
    progress = recordChallengerResult(progress, 'nene', 'normal', 12, 4, 0);
    const unlockedCareer = computeCareerCollection(progress);
    expect(unlockedCareer.ownedCopies.get(16)).toBe(2);
    expect(unlockedCareer.unlockedUnique).toBeGreaterThan(initialCareer.unlockedUnique);

    library.refresh();
    library.showHomeDeck(lockedDeck);

    expect(deckPill.textContent).toContain(`${unlockedCareer.unlockedUnique} / 145`);
    const refreshedRow = doc.getElementById('deckCards')!.querySelector('[data-card-id="16"]');
    expect(refreshedRow).not.toBeNull();
    expect(refreshedRow!.dataset.careerLocked).toBe('false');
    expect(refreshedRow!.dataset.careerOwned).toBe('2/2');
    expect(startBtn.disabled).toBe(false);
  });

  test('Card Carnival imports a QBP1- code, validates invalid input, and plays/clears without polluting official progress', async () => {
    setLocale('en');
    const {doc} = setupFakeDom();
    const root = doc.register('view-carnival', 'section');
    const recordClear = vi.fn();

    const code = encodePuzzleCode({
      title: 'Import Win',
      hand: [7],
      board: [
        {row: 1, col: 0, owner: 0, pawns: 1},
        {row: 1, col: 4, owner: 1, cardId: 1},
      ],
    });

    const {mountCarnival} = await import('../src/ui-carnival.js');
    const carnival = mountCarnival(root as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
      progress: {get: () => emptyProgress(), recordClear},
    });
    carnival.showList();

    const importBtn = root.querySelector('#carnivalImportCode');
    expect(importBtn).not.toBeNull();
    importBtn!.click();

    const dialogContent = doc.getElementById('dialogContent')!;
    const codeInput = dialogContent.querySelector('#carnivalCodeInput')!;
    const codeError = dialogContent.querySelector('#carnivalCodeError')!;
    const applyBtn = dialogContent.querySelector('#carnivalCodeApply')!;

    // Invalid code shows error and does not open the stage
    codeInput.value = 'BAD-CODE-123';
    applyBtn.click();
    expect(codeError.hidden).toBe(false);
    expect(root.querySelector('#carnivalStage')!.hidden).toBe(true);

    // Valid QBP1- code opens the custom puzzle stage
    codeInput.value = code;
    applyBtn.click();
    const stage = root.querySelector('#carnivalStage')!;
    expect(stage.hidden).toBe(false);
    expect(stage.textContent).toContain('Import Win');

    // Play hand card #7 at (1, 0) (cell index 5) and finish
    const handBtn = root.querySelector('#carnivalHand')!.querySelector('[data-hand-index="0"]')!;
    handBtn.click();
    const cellBtn = root.querySelector('#carnivalBoard')!.querySelector('[data-index="5"]')!;
    cellBtn.click();
    root.querySelector('#carnivalConfirm')!.click();
    root.querySelector('#carnivalFinish')!.click();

    expect(root.dataset.result).toBe('passed');
    expect(recordClear).not.toHaveBeenCalled();
  });

  test('Card Carnival Workshop builds a puzzle, verifies solvability, test-plays with Back to Workshop, and exports QBP1-', async () => {
    setLocale('en');
    const {doc} = setupFakeDom();
    const root = doc.register('view-carnival', 'section');

    const {mountCarnival} = await import('../src/ui-carnival.js');
    const carnival = mountCarnival(root as unknown as HTMLElement, {
      visual: getCardVisual,
      showCard: vi.fn(),
    });
    carnival.showList();

    root.querySelector('#carnivalOpenWorkshop')!.click();
    const workshop = root.querySelector('#carnivalWorkshop')!;
    expect(workshop.hidden).toBe(false);

    // Set title & clear starter board
    const titleInput = workshop.querySelector('#wsTitle')!;
    titleInput.value = 'My Custom Trial';
    titleInput.oninput?.();
    workshop.querySelector('#wsClearBoard')!.click();

    // Paint Ally Pawn 1 at (0, 0)
    workshop.querySelector('[data-brush="pawn-0-1"]')!.click();
    workshop.querySelector('[data-ws-cell="0-0"]')!.click();

    // Paint Enemy Card #1 at (0, 4)
    workshop.querySelector('[data-brush="card-1"]')!.click();
    const select = workshop.querySelector('#wsCardSelect')!;
    select.value = '1';
    select.onchange?.();
    workshop.querySelector('[data-ws-cell="0-4"]')!.click();

    // Remove default hand cards, then add Card #7 to hand
    let removeBtn = workshop.querySelector('#wsHand')!.querySelector('.ws-hand-chip');
    while (removeBtn) {
      removeBtn.click();
      removeBtn = workshop.querySelector('#wsHand')!.querySelector('.ws-hand-chip');
    }
    const selectForHand = workshop.querySelector('#wsCardSelect')!;
    selectForHand.value = '7';
    selectForHand.onchange?.();
    workshop.querySelector('#wsAddHand')!.click();
    expect(workshop.querySelector('#wsHand')!.querySelectorAll('.ws-hand-chip')).toHaveLength(1);

    // Verify Solvable succeeds
    workshop.querySelector('#wsVerify')!.click();
    const status = workshop.querySelector('#wsVerifyStatus')!;
    expect(status.dataset.solvable).toBe('true');
    expect(status.textContent.length).toBeGreaterThan(0);

    // Test Play launches stage and Back returns directly to Workshop
    workshop.querySelector('#wsTestPlay')!.click();
    const stage = root.querySelector('#carnivalStage')!;
    expect(stage.hidden).toBe(false);
    expect(workshop.hidden).toBe(true);
    root.querySelector('#carnivalBack')!.click();
    expect(stage.hidden).toBe(true);
    expect(workshop.hidden).toBe(false);

    // Export QBP1- code round-trips cleanly through decodePuzzleCode
    workshop.querySelector('#wsExportCode')!.click();
    const exportOut = workshop.querySelector('#wsExportOutput')!;
    expect(exportOut.value.startsWith('QBP1-')).toBe(true);
    const decoded = decodePuzzleCode(exportOut.value);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.spec.title).toBe('My Custom Trial');
      expect(decoded.spec.hand).toEqual([7]);
      expect(decoded.spec.board).toEqual([
        {row: 0, col: 0, owner: 0, pawns: 1},
        {row: 0, col: 4, owner: 1, cardId: 1},
      ]);
    }
  });
});
