import {findGoldSaucerChallenge} from './gold-saucer-catalog.js';
import {HONOR_APPEARANCE_CATEGORIES, type createHonorAppearanceStore, type HonorAppearance, type HonorAppearanceCategory, type HonorLoadout, type HonorUnlockCondition} from './honor-appearance.js';
import {trophyText} from './i18n/achievements-i18n.js';
import {localizedName} from './i18n/card-names.js';
import {bloodRankTitle} from './i18n/game-labels.js';
import {honorAppearanceText, honorLabel} from './i18n/honor-appearance-i18n.js';
import {getLocale, t} from './i18n/index.js';
import {puzzleCatalog} from './puzzle-catalog.js';
import {$, button, element, openDialog} from './ui-dom.js';
import '../site/honor-appearance.css';

type AppearanceStore = ReturnType<typeof createHonorAppearanceStore>;
type ListedAppearance = ReturnType<AppearanceStore['list']>[number];

export function paintHonorAppearance(host: HTMLElement, store: AppearanceStore, loadout: HonorLoadout, demo: boolean) {
  const catalog = store.list().map(row => row.appearance);
  for (const category of HONOR_APPEARANCE_CATEGORIES) {
    const trial = demo ? catalog.find(item => item.category === category && !item.isDefault) : undefined;
    const appearance = trial ?? catalog.find(item => item.id === loadout[category])!;
    host.setAttribute('data-honor-' + category, appearance.visualId);
  }
  if (demo) host.dataset.honorPreview = honorLabel('temporary');
}

function unlockNotes(condition: HonorUnlockCondition): readonly string[] {
  switch (condition.type) {
    case 'default': return [];
    case 'trophy': {
      const trophy = trophyText(condition.trophyId, getLocale());
      return [trophy.title, trophy.description];
    }
    case 'blood-rank': return [bloodRankTitle(condition.rankKey)];
    case 'challenge': {
      if (condition.mode === 'gold-saucer') return [findGoldSaucerChallenge(condition.id)!.name];
      const puzzle = puzzleCatalog.find(item => item.id === condition.id)!;
      return [localizedName(puzzle.titleKey, puzzle.englishTitle)];
    }
  }
}

function sample(item: HonorAppearance) {
  const back = item.category === 'card-back';
  const preview = element('div', back ? 'honor-swatch frame-card-back' : 'honor-swatch');
  preview.dataset.honorSample = item.category;
  preview.setAttribute('data-honor-' + item.category, item.visualId);
  preview.setAttribute('aria-hidden', 'true');
  if (item.category === 'table' || item.category === 'frame') {
    for (let cell = 0; cell < 15; cell++) preview.append(element('i'));
  } else if (item.category === 'emblem') preview.textContent = '🏆';
  return preview;
}

export function openHonorAppearance(store: AppearanceStore, back: () => void) {
  const root = element('section', 'honor-collection');
  root.dataset.honorAppearance = '';
  const categories = element('div', 'honor-categories');
  categories.setAttribute('role', 'group');
  categories.setAttribute('aria-label', honorLabel('collection'));
  const catalog = element('div', 'honor-catalog');
  const preview = element('section', 'honor-preview');
  preview.setAttribute('aria-label', honorLabel('preview'));
  const previewBody = element('div', 'honor-preview-body');
  const footer = element('div', 'honor-actions');
  const status = element('p', 'honor-save-status');
  status.setAttribute('role', 'status');
  let category: HonorAppearanceCategory = HONOR_APPEARANCE_CATEGORIES[0];
  let selected: ListedAppearance;
  let equipped: HonorLoadout;

  function save(operation: () => ReturnType<AppearanceStore['equip']>) {
    const result = operation();
    status.textContent = result.ok ? t('settingsSaved') : t(result.reason === 'storage' ? 'settingsStorageError' : 'dossierNotYet');
    if (result.ok) render(selected.appearance.id).focus();
  }
  const equip = button(honorLabel('equip'), () => save(() => store.equip(selected.appearance.id)), 'primary');
  equip.dataset.honorEquip = '';
  const defaults = button(honorLabel('defaults'), () => save(() => store.restoreDefaults()));
  const returnButton = button(t('back'), back);
  returnButton.dataset.honorBack = '';
  footer.append(equip, defaults, returnButton);
  preview.append(element('h3', '', honorLabel('preview')), previewBody);
  root.append(categories, catalog, preview, footer, status);

  function selection(row: ListedAppearance) {
    selected = row;
    const item = row.appearance;
    const text = honorAppearanceText(item);
    const current = equipped[category] === item.id;
    const detail = element('div', 'honor-preview-text');
    detail.append(element('strong', '', text.name), element('p', 'muted', text.description));
    const notes = unlockNotes(item.unlock);
    if (notes.length) {
      const requirement = element('div', 'honor-requirement');
      requirement.append(...notes.map(note => element('p', '', note)));
      detail.append(requirement);
    }
    previewBody.replaceChildren(sample(item), detail);
    catalog.querySelectorAll<HTMLButtonElement>('[data-honor-choice]').forEach(choice => {
      choice.setAttribute('aria-pressed', String(choice.dataset.honorChoice === item.id));
    });
    equip.disabled = current || !row.unlocked;
  }

  function render(preferred?: string): HTMLButtonElement {
    equipped = store.getEquipped();
    const rows = store.list(category);
    const initial = rows.find(row => row.appearance.id === (preferred ?? equipped[category]))!;
    const controls = rows.map(row => {
      const choice = button('', () => selection(row), 'honor-choice');
      choice.addEventListener('focus', () => selection(row));
      const current = row.appearance.id === equipped[category];
      choice.dataset.honorChoice = row.appearance.id;
      choice.dataset.equipped = String(current);
      choice.append(sample(row.appearance), element('strong', '', honorAppearanceText(row.appearance).name),
        element('span', 'honor-choice-status', current ? honorLabel('equipped') : t(row.unlocked ? 'dossierUnlocked' : 'dossierNotYet')));
      return choice;
    });
    catalog.replaceChildren(...controls);
    selection(initial);
    return controls[rows.indexOf(initial)];
  }

  for (const key of HONOR_APPEARANCE_CATEGORIES) {
    const tab = button(honorLabel(key), () => {
      category = key;
      categories.querySelectorAll<HTMLButtonElement>('[data-honor-category]').forEach(node => {
        node.setAttribute('aria-pressed', String(node === tab));
      });
      status.textContent = '';
      render().focus();
    });
    tab.dataset.honorCategory = key;
    tab.setAttribute('aria-pressed', String(category === key));
    categories.append(tab);
  }

  const initial = render();
  openDialog(honorLabel('collection'), root, {initial, returnTo: $('trophyBadge')});
}
