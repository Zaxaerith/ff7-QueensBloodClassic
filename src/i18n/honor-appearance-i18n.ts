import type {HonorAppearance} from '../honor-appearance.js';
import {getLocale} from './index.js';
import type {Locale} from './locales.js';

const columns = {
  collection: 0, 'card-back': 1, table: 2, frame: 3, emblem: 4, equip: 5,
  equipped: 6, defaults: 7, preview: 8, matchAppearance: 9, temporary: 10,
} as const;
type Labels = readonly [string, string, string, string, string, string, string, string, string, string, string];
const labels: Record<Locale, Labels> = {
  'zh-CN': ['外观收藏', '卡背', '牌桌', '边框', '徽章', '装备', '装备中', '恢复默认外观', '预览', '使用对局外观', '临时预览'],
  'zh-TW': ['外觀收藏', '卡背', '牌桌', '邊框', '徽章', '裝備', '裝備中', '恢復預設外觀', '預覽', '使用對局外觀', '臨時預覽'],
  en: ['Appearance collection', 'Card backs', 'Tables', 'Frames', 'Emblems', 'Equip', 'Equipped', 'Restore defaults', 'Preview', 'Use match appearance', 'Temporary preview'],
  ja: ['外観コレクション', 'カード裏面', '対戦台', 'フレーム', 'エンブレム', '装備', '装備中', '初期外観に戻す', 'プレビュー', '対戦の外観を使用', '一時プレビュー'],
  ko: ['외형 컬렉션', '카드 뒷면', '테이블', '테두리', '문장', '장착', '장착 중', '기본 외형 복원', '미리보기', '대전 외형 사용', '임시 미리보기'],
  fr: ['Collection d’apparences', 'Dos de cartes', 'Tables', 'Cadres', 'Emblèmes', 'Équiper', 'Équipé', 'Rétablir les valeurs par défaut', 'Aperçu', 'Utiliser l’apparence du match', 'Aperçu temporaire'],
  de: ['Designsammlung', 'Kartenrückseiten', 'Tische', 'Rahmen', 'Embleme', 'Ausrüsten', 'Ausgerüstet', 'Standard wiederherstellen', 'Vorschau', 'Partiedesign verwenden', 'Temporäre Vorschau'],
  it: ['Collezione aspetti', 'Dorsi delle carte', 'Tavoli', 'Cornici', 'Emblemi', 'Equipaggia', 'Equipaggiato', 'Ripristina predefiniti', 'Anteprima', 'Usa aspetto della partita', 'Anteprima temporanea'],
  'es-ES': ['Colección de apariencias', 'Reversos', 'Mesas', 'Marcos', 'Emblemas', 'Equipar', 'Equipado', 'Restaurar valores predeterminados', 'Vista previa', 'Usar apariencia de la partida', 'Vista previa temporal'],
  'es-419': ['Colección de apariencias', 'Reversos', 'Mesas', 'Marcos', 'Emblemas', 'Equipar', 'Equipado', 'Restaurar valores predeterminados', 'Vista previa', 'Usar apariencia de la partida', 'Vista previa temporal'],
  'pt-BR': ['Coleção de aparências', 'Versos das cartas', 'Mesas', 'Molduras', 'Emblemas', 'Equipar', 'Equipado', 'Restaurar padrões', 'Prévia', 'Usar aparência da partida', 'Prévia temporária'],
};

export function honorLabel(key: keyof typeof columns, locale = getLocale()): string {
  return labels[locale][columns[key]];
}

const appearances: Record<string, readonly [string, string, string]> = {
  'honorAppearance.classic-card-back.name': ['Classic Card Back', '经典卡背', '經典卡背'],
  'honorAppearance.classic-card-back.description': ['The original blue and silver card back.', '经典的银蓝卡背。', '經典的銀藍卡背。'],
  'honorAppearance.classic-table.name': ['Classic Table', '经典牌桌', '經典牌桌'],
  'honorAppearance.classic-table.description': ['The standard blue tabletop.', '默认的蓝色牌桌。', '預設的藍色牌桌。'],
  'honorAppearance.classic-frame.name': ['Classic Frame', '经典边框', '經典邊框'],
  'honorAppearance.classic-frame.description': ['The silver rim around the tabletop.', '环绕牌桌的银色镶边。', '環繞牌桌的銀色鑲邊。'],
  'honorAppearance.classic-emblem.name': ['Classic Emblem', '经典徽章', '經典徽章'],
  'honorAppearance.classic-emblem.description': ['The familiar Trophy Hall badge.', '荣誉殿堂的经典奖杯徽章。', '榮譽殿堂的經典獎盃徽章。'],
  'honorAppearance.shinra-inspired-card-back.name': ['Shinra-inspired Card Back', '神罗风卡背', '神羅風卡背'],
  'honorAppearance.shinra-inspired-card-back.description': ['A red geometric seal set into dark steel.', '深色钢板上的红色几何印记。', '深色鋼板上的紅色幾何印記。'],
  'honorAppearance.mako-table.name': ['Mako Table', '魔晄牌桌', '魔晄牌桌'],
  'honorAppearance.mako-table.description': ['Deep green slate with cool mineral inlays.', '带冷色矿物镶嵌的深绿石板。', '帶冷色礦物鑲嵌的深綠石板。'],
  'honorAppearance.shadowblood-frame.name': ['Shadowblood Frame', '黑红边框', '黑紅邊框'],
  'honorAppearance.shadowblood-frame.description': ['A blackened tabletop rim with a muted red edge.', '带暗红镶线的黑色牌桌边框。', '帶暗紅鑲線的黑色牌桌邊框。'],
  'honorAppearance.midgar-card-back.name': ['Midgar Card Back', '米德加卡背', '米德加卡背'],
  'honorAppearance.midgar-card-back.description': ['A salute to the city above the slums.', '以高悬于贫民窟之上的城市为主题。', '以高懸於貧民窟之上的城市為主題。'],
  'honorAppearance.junon-card-back.name': ['Junon Card Back', '朱农卡背', '朱農卡背'],
  'honorAppearance.junon-card-back.description': ['An appearance inspired by the coastal fortress.', '以海岸要塞为灵感的外观。', '以海岸要塞為靈感的外觀。'],
  'honorAppearance.gold-saucer-card-back.name': ['Gold Saucer Card Back', '金碟卡背', '金碟卡背'],
  'honorAppearance.gold-saucer-card-back.description': ['The spirit of the Gold Saucer for a Carnival apprentice.', '以金碟的节庆气氛纪念嘉年华初成。', '以金碟的節慶氣氛紀念嘉年華初成。'],
  'honorAppearance.gold-saucer-table.name': ['Gold Saucer Table', '金碟牌桌', '金碟牌桌'],
  'honorAppearance.gold-saucer-table.description': ['A tabletop for a star of the Gold Saucer challenges.', '献给金碟挑战明星的牌桌。', '獻給金碟挑戰明星的牌桌。'],
  'honorAppearance.cosmo-canyon-table.name': ['Cosmo Canyon Table', '星陨峡谷牌桌', '星隕峽谷牌桌'],
  'honorAppearance.cosmo-canyon-table.description': ['A tabletop inspired by the canyon and its stargazers.', '从峡谷与观星者汲取灵感的牌桌。', '從峽谷與觀星者汲取靈感的牌桌。'],
  'honorAppearance.northern-crater-frame.name': ['Northern Crater Frame', '北方大空洞边框', '北方大空洞邊框'],
  'honorAppearance.northern-crater-frame.description': ['A tribute to an expedition into the depths.', '纪念深入地底的远征。', '紀念深入地底的遠征。'],
  'honorAppearance.platinum-frame.name': ['Platinum Honor Frame', '白金荣誉边框', '白金榮譽邊框'],
  'honorAppearance.platinum-frame.description': ['A tabletop frame marking a complete trophy collection.', '纪念集齐全套奖杯的牌桌边框。', '紀念集齊全套獎盃的牌桌邊框。'],
  'honorAppearance.shinra-champion-emblem.name': ['Shinra Champion Emblem', '神罗冠军徽章', '神羅冠軍徽章'],
  'honorAppearance.shinra-champion-emblem.description': ['An emblem commemorating the Shinra-8 tournament title.', '纪念神罗丸锦标赛夺冠的徽章。', '紀念神羅丸錦標賽奪冠的徽章。'],
  'honorAppearance.shadowblood-emblem.name': ['Shadowblood Queen Emblem', '黑红女王徽章', '黑紅女王徽章'],
  'honorAppearance.shadowblood-emblem.description': ['A memento of facing the Queen at the end of Nightmare Survival.', '纪念在梦魇生存终轮战胜女王。', '紀念在夢魘生存終輪戰勝女王。'],
  'honorAppearance.platinum-emblem.name': ['Platinum Honor Emblem', '白金荣誉徽章', '白金榮譽徽章'],
  'honorAppearance.platinum-emblem.description': ['An emblem marking a complete trophy collection.', '纪念集齐全套奖杯的徽章。', '紀念集齊全套獎盃的徽章。'],
};

export function honorAppearanceText(item: HonorAppearance, locale = getLocale()) {
  const column = locale === 'zh-CN' ? 1 : locale === 'zh-TW' ? 2 : 0;
  return {name: appearances[item.nameKey][column], description: appearances[item.descriptionKey][column]};
}
