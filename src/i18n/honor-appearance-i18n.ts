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

const appearances: Record<string, Record<Locale, string>> = {
  'honorAppearance.classic-card-back.name': {
    'zh-CN': '经典卡背', 'zh-TW': '經典卡背', en: 'Classic Card Back', ja: 'クラシック裏面', ko: '클래식 카드 뒷면',
    fr: 'Dos classique', de: 'Klassische Kartenrückseite', it: 'Dorso classico',
    'es-ES': 'Reverso clásico', 'es-419': 'Reverso clásico', 'pt-BR': 'Verso clássico',
  },
  'honorAppearance.classic-card-back.description': {
    'zh-CN': '经典的银蓝卡背。', 'zh-TW': '經典的銀藍卡背。', en: 'The original blue and silver card back.',
    ja: '青と銀のクラシックなカード裏面。', ko: '푸른빛과 은빛의 기본 카드 뒷면입니다.',
    fr: 'Le dos de carte bleu et argent d’origine.', de: 'Die klassische blau-silberne Kartenrückseite.',
    it: 'Il classico dorso blu e argento.', 'es-ES': 'El reverso clásico azul y plata.',
    'es-419': 'El reverso clásico azul y plata.', 'pt-BR': 'O verso clássico azul e prata.',
  },
  'honorAppearance.classic-table.name': {
    'zh-CN': '经典牌桌', 'zh-TW': '經典牌桌', en: 'Classic Table', ja: 'クラシック対戦台', ko: '클래식 테이블',
    fr: 'Table classique', de: 'Klassischer Tisch', it: 'Tavolo classico',
    'es-ES': 'Mesa clásica', 'es-419': 'Mesa clásica', 'pt-BR': 'Mesa clássica',
  },
  'honorAppearance.classic-table.description': {
    'zh-CN': '默认的蓝色牌桌。', 'zh-TW': '預設的藍色牌桌。', en: 'The standard blue tabletop.',
    ja: '標準の青い対戦台。', ko: '기본 푸른색 대전 테이블입니다.',
    fr: 'Le plateau de jeu bleu standard.', de: 'Der klassische blaue Spieltisch.',
    it: 'Il tavolo blu predefinito.', 'es-ES': 'La mesa azul estándar.',
    'es-419': 'La mesa azul estándar.', 'pt-BR': 'A mesa azul padrão.',
  },
  'honorAppearance.classic-frame.name': {
    'zh-CN': '经典边框', 'zh-TW': '經典邊框', en: 'Classic Frame', ja: 'クラシックフレーム', ko: '클래식 테두리',
    fr: 'Cadre classique', de: 'Klassischer Rahmen', it: 'Cornice classica',
    'es-ES': 'Marco clásico', 'es-419': 'Marco clásico', 'pt-BR': 'Moldura clássica',
  },
  'honorAppearance.classic-frame.description': {
    'zh-CN': '环绕牌桌的银色镶边。', 'zh-TW': '環繞牌桌的銀色鑲邊。', en: 'The silver rim around the tabletop.',
    ja: '対戦台を囲む銀色の縁取り。', ko: '테이블을 두르는 은빛 테두리입니다.',
    fr: 'La bordure argentée autour du plateau.', de: 'Der silberne Rand um den Spieltisch.',
    it: 'Il bordo argentato attorno al tavolo.', 'es-ES': 'El borde plateado alrededor de la mesa.',
    'es-419': 'El borde plateado alrededor de la mesa.', 'pt-BR': 'A borda prateada ao redor da mesa.',
  },
  'honorAppearance.classic-emblem.name': {
    'zh-CN': '经典徽章', 'zh-TW': '經典徽章', en: 'Classic Emblem', ja: 'クラシックエンブレム', ko: '클래식 문장',
    fr: 'Emblème classique', de: 'Klassisches Emblem', it: 'Emblema classico',
    'es-ES': 'Emblema clásico', 'es-419': 'Emblema clásico', 'pt-BR': 'Emblema clássico',
  },
  'honorAppearance.classic-emblem.description': {
    'zh-CN': '荣誉殿堂的经典奖杯徽章。', 'zh-TW': '榮譽殿堂的經典獎盃徽章。', en: 'The familiar Trophy Hall badge.',
    ja: 'トロフィーホールの定番エンブレム。', ko: '트로피 전당의 기본 배지입니다.',
    fr: 'L’insigne familier du Hall des trophées.', de: 'Das vertraute Abzeichen der Trophäenhalle.',
    it: 'Il classico stemma della Sala dei trofei.', 'es-ES': 'La insignia clásica de la Sala de trofeos.',
    'es-419': 'La insignia clásica de la Sala de trofeos.', 'pt-BR': 'O distintivo clássico do Salão de Troféus.',
  },
  'honorAppearance.shinra-inspired-card-back.name': {
    'zh-CN': '神罗风卡背', 'zh-TW': '神羅風卡背', en: 'Shinra-inspired Card Back', ja: '神羅風裏面', ko: '신라풍 카드 뒷면',
    fr: 'Dos style Shinra', de: 'Kartenrückseite im Shinra-Stil', it: 'Dorso stile Shinra',
    'es-ES': 'Reverso estilo Shinra', 'es-419': 'Reverso estilo Shinra', 'pt-BR': 'Verso estilo Shinra',
  },
  'honorAppearance.shinra-inspired-card-back.description': {
    'zh-CN': '深色钢板上的红色几何印记。', 'zh-TW': '深色鋼板上的紅色幾何印記。', en: 'A red geometric seal set into dark steel.',
    ja: '暗い鋼板に刻まれた赤い幾何学模様の印。', ko: '어두운 강철판 위에 새겨진 붉은 기하학 문양입니다.',
    fr: 'Un sceau géométrique rouge serti dans l’acier sombre.', de: 'Ein rotes geometrisches Siegel auf dunklem Stahl.',
    it: 'Un sigillo geometrico rosso inciso su acciaio scuro.', 'es-ES': 'Un sello geométrico rojo grabado en acero oscuro.',
    'es-419': 'Un sello geométrico rojo grabado en acero oscuro.', 'pt-BR': 'Um selo geométrico vermelho gravado em aço escuro.',
  },
  'honorAppearance.mako-table.name': {
    'zh-CN': '魔晄牌桌', 'zh-TW': '魔晄牌桌', en: 'Mako Table', ja: '魔晄対戦台', ko: '마황 테이블',
    fr: 'Table Mako', de: 'Mako-Tisch', it: 'Tavolo Mako',
    'es-ES': 'Mesa de Mako', 'es-419': 'Mesa de Mako', 'pt-BR': 'Mesa de Mako',
  },
  'honorAppearance.mako-table.description': {
    'zh-CN': '带冷色矿物镶嵌的深绿石板。', 'zh-TW': '帶冷色礦物鑲嵌的深綠石板。', en: 'Deep green slate with cool mineral inlays.',
    ja: '冷たい鉱石をはめ込んだ深緑の石板。', ko: '차가운 광물이 박힌 짙은 녹색 석판입니다.',
    fr: 'Ardoise vert profond aux incrustations minérales froides.', de: 'Tiefgrüner Schiefer mit kühlen Mineraleinlagen.',
    it: 'Ardesia verde intenso con intarsi minerali freddi.', 'es-ES': 'Pizarra verde intensa con incrustaciones minerales frías.',
    'es-419': 'Pizarra verde intensa con incrustaciones minerales frías.', 'pt-BR': 'Ardósia verde-escura com incrustações minerais frias.',
  },
  'honorAppearance.shadowblood-frame.name': {
    'zh-CN': '黑红边框', 'zh-TW': '黑紅邊框', en: 'Shadowblood Frame', ja: '黒紅フレーム', ko: '섀도블러드 테두리',
    fr: 'Cadre Sang-d’ombre', de: 'Schattenblut-Rahmen', it: 'Cornice Sangue Oscuro',
    'es-ES': 'Marco Sangre Sombría', 'es-419': 'Marco Sangre Sombría', 'pt-BR': 'Moldura Sangue Sombrio',
  },
  'honorAppearance.shadowblood-frame.description': {
    'zh-CN': '带暗红镶线的黑色牌桌边框。', 'zh-TW': '帶暗紅鑲線的黑色牌桌邊框。', en: 'A blackened tabletop rim with a muted red edge.',
    ja: 'くすんだ赤の縁線を持つ黒塗りの枠。', ko: '검게 그을린 바탕에 은은한 붉은 선을 두른 테두리입니다.',
    fr: 'Une bordure noircie soulignée d’un liseré rouge sombre.', de: 'Ein geschwärzter Tischrahmen mit gedecktem rotem Rand.',
    it: 'Una cornice annerita con un bordo rosso cupo.', 'es-ES': 'Un marco ennegrecido con un filo rojo apagado.',
    'es-419': 'Un marco ennegrecido con un filo rojo apagado.', 'pt-BR': 'Uma moldura escurecida com filete vermelho fosco.',
  },
  'honorAppearance.midgar-card-back.name': {
    'zh-CN': '米德加卡背', 'zh-TW': '米德加卡背', en: 'Midgar Card Back', ja: 'ミッドガル裏面', ko: '미드가르 카드 뒷면',
    fr: 'Dos Midgar', de: 'Midgar-Kartenrückseite', it: 'Dorso Midgar',
    'es-ES': 'Reverso de Midgar', 'es-419': 'Reverso de Midgar', 'pt-BR': 'Verso de Midgar',
  },
  'honorAppearance.midgar-card-back.description': {
    'zh-CN': '以高悬于贫民窟之上的城市为主题。', 'zh-TW': '以高懸於貧民窟之上的城市為主題。', en: 'A salute to the city above the slums.',
    ja: 'スラムの上にそびえる都市を讃えるデザイン。', ko: '슬럼 위에 우뚝 솟은 도시를 기리는 디자인입니다.',
    fr: 'Un hommage à la cité suspendue au-dessus des taudis.', de: 'Eine Hommage an die Stadt über den Slums.',
    it: 'Un omaggio alla città sospesa sopra i bassifondi.', 'es-ES': 'Un homenaje a la ciudad sobre los suburbios.',
    'es-419': 'Un homenaje a la ciudad sobre los suburbios.', 'pt-BR': 'Uma homenagem à cidade acima das favelas.',
  },
  'honorAppearance.junon-card-back.name': {
    'zh-CN': '朱农卡背', 'zh-TW': '朱農卡背', en: 'Junon Card Back', ja: 'ジュノン裏面', ko: '주논 카드 뒷면',
    fr: 'Dos Junon', de: 'Junon-Kartenrückseite', it: 'Dorso Junon',
    'es-ES': 'Reverso de Junon', 'es-419': 'Reverso de Junon', 'pt-BR': 'Verso de Junon',
  },
  'honorAppearance.junon-card-back.description': {
    'zh-CN': '以海岸要塞为灵感的外观。', 'zh-TW': '以海岸要塞為靈感的外觀。', en: 'An appearance inspired by the coastal fortress.',
    ja: '海岸の要塞都市から着想を得た外観。', ko: '해안 요새에서 영감을 받은 외형입니다.',
    fr: 'Une apparence inspirée de la forteresse côtière.', de: 'Ein Design, inspiriert von der Küstenfestung.',
    it: 'Un aspetto ispirato alla fortezza costiera.', 'es-ES': 'Una apariencia inspirada en la fortaleza costera.',
    'es-419': 'Una apariencia inspirada en la fortaleza costera.', 'pt-BR': 'Uma aparência inspirada na fortaleza costeira.',
  },
  'honorAppearance.gold-saucer-card-back.name': {
    'zh-CN': '金碟卡背', 'zh-TW': '金碟卡背', en: 'Gold Saucer Card Back', ja: 'ゴールドソーサー裏面', ko: '골드 소서 카드 뒷면',
    fr: 'Dos Gold Saucer', de: 'Gold-Saucer-Kartenrückseite', it: 'Dorso Gold Saucer',
    'es-ES': 'Reverso Gold Saucer', 'es-419': 'Reverso Gold Saucer', 'pt-BR': 'Verso Gold Saucer',
  },
  'honorAppearance.gold-saucer-card-back.description': {
    'zh-CN': '以金碟的节庆气氛纪念嘉年华初成。', 'zh-TW': '以金碟的節慶氣氛紀念嘉年華初成。', en: 'The spirit of the Gold Saucer for a Carnival apprentice.',
    ja: 'カーニバル入門を祝うゴールドソーサーの祝祭デザイン。', ko: '카니발 입문을 기념하는 골드 소서의 축제 분위기입니다.',
    fr: 'L’esprit festif du Gold Saucer pour un apprenti du Carnaval.', de: 'Die Feststimmung des Gold Saucer für Karneval-Neulinge.',
    it: 'Lo spirito del Gold Saucer per un apprendista del Carnevale.', 'es-ES': 'El espíritu festivo de Gold Saucer para aprendices del Carnaval.',
    'es-419': 'El espíritu festivo de Gold Saucer para aprendices del Carnaval.', 'pt-BR': 'O espírito do Gold Saucer para um aprendiz do Carnaval.',
  },
  'honorAppearance.gold-saucer-table.name': {
    'zh-CN': '金碟牌桌', 'zh-TW': '金碟牌桌', en: 'Gold Saucer Table', ja: 'ゴールドソーサー対戦台', ko: '골드 소서 테이블',
    fr: 'Table Gold Saucer', de: 'Gold-Saucer-Tisch', it: 'Tavolo Gold Saucer',
    'es-ES': 'Mesa Gold Saucer', 'es-419': 'Mesa Gold Saucer', 'pt-BR': 'Mesa Gold Saucer',
  },
  'honorAppearance.gold-saucer-table.description': {
    'zh-CN': '献给金碟挑战明星的牌桌。', 'zh-TW': '獻給金碟挑戰明星的牌桌。', en: 'A tabletop for a star of the Gold Saucer challenges.',
    ja: 'ゴールドソーサーの挑戦を制したスターのための対戦台。', ko: '골드 소서 도전의 스타를 위한 대전 테이블입니다.',
    fr: 'Un plateau digne d’une vedette des défis du Gold Saucer.', de: 'Ein Spieltisch für einen Star der Gold-Saucer-Herausforderungen.',
    it: 'Un tavolo per una stella delle sfide del Gold Saucer.', 'es-ES': 'Una mesa digna de una estrella de los desafíos de Gold Saucer.',
    'es-419': 'Una mesa digna de una estrella de los desafíos de Gold Saucer.', 'pt-BR': 'Uma mesa feita para uma estrela dos desafios do Gold Saucer.',
  },
  'honorAppearance.cosmo-canyon-table.name': {
    'zh-CN': '星陨峡谷牌桌', 'zh-TW': '星隕峽谷牌桌', en: 'Cosmo Canyon Table', ja: 'コスモキャニオン対戦台', ko: '코스모 캐니언 테이블',
    fr: 'Table Canyon Cosmo', de: 'Cosmo-Canyon-Tisch', it: 'Tavolo Cosmo Canyon',
    'es-ES': 'Mesa Cañón Cosmo', 'es-419': 'Mesa Cañón Cosmo', 'pt-BR': 'Mesa Cosmo Canyon',
  },
  'honorAppearance.cosmo-canyon-table.description': {
    'zh-CN': '从峡谷与观星者汲取灵感的牌桌。', 'zh-TW': '從峽谷與觀星者汲取靈感的牌桌。', en: 'A tabletop inspired by the canyon and its stargazers.',
    ja: '峡谷と星を見つめる人々から着想を得た対戦台。', ko: '협곡과 별을 관측하는 이들에게서 영감을 받은 테이블입니다.',
    fr: 'Un plateau inspiré du canyon et de ses astronomes.', de: 'Ein Spieltisch, inspiriert vom Canyon und seinen Sterndeutern.',
    it: 'Un tavolo ispirato al canyon e ai suoi astronomi.', 'es-ES': 'Una mesa inspirada en el cañón y sus astrónomos.',
    'es-419': 'Una mesa inspirada en el cañón y sus astrónomos.', 'pt-BR': 'Uma mesa inspirada no cânion e em seus astrônomos.',
  },
  'honorAppearance.northern-crater-frame.name': {
    'zh-CN': '北方大空洞边框', 'zh-TW': '北方大空洞邊框', en: 'Northern Crater Frame', ja: '北の大空洞フレーム', ko: '북쪽 대공동 테두리',
    fr: 'Cadre Cratère nord', de: 'Nordkrater-Rahmen', it: 'Cornice Cratere del Nord',
    'es-ES': 'Marco del Cráter del Norte', 'es-419': 'Marco del Cráter del Norte', 'pt-BR': 'Moldura Cratera do Norte',
  },
  'honorAppearance.northern-crater-frame.description': {
    'zh-CN': '纪念深入地底的远征。', 'zh-TW': '紀念深入地底的遠征。', en: 'A tribute to an expedition into the depths.',
    ja: '地中深くへの遠征を称える記念フレーム。', ko: '깊은 땅속으로 향한 원정을 기리는 테두리입니다.',
    fr: 'Un hommage à une expédition dans les profondeurs.', de: 'Eine Ehrung für eine Expedition in die Tiefen.',
    it: 'Un tributo a una spedizione nelle profondità.', 'es-ES': 'Un tributo a una expedición hacia las profundidades.',
    'es-419': 'Un tributo a una expedición hacia las profundidades.', 'pt-BR': 'Um tributo a uma expedição às profundezas.',
  },
  'honorAppearance.platinum-frame.name': {
    'zh-CN': '白金荣誉边框', 'zh-TW': '白金榮譽邊框', en: 'Platinum Honor Frame', ja: 'プラチナ栄誉フレーム', ko: '플래티넘 명예 테두리',
    fr: 'Cadre d’honneur platine', de: 'Platin-Ehrenrahmen', it: 'Cornice d’onore platino',
    'es-ES': 'Marco de honor platino', 'es-419': 'Marco de honor platino', 'pt-BR': 'Moldura de honra platina',
  },
  'honorAppearance.platinum-frame.description': {
    'zh-CN': '纪念集齐全套奖杯的牌桌边框。', 'zh-TW': '紀念集齊全套獎盃的牌桌邊框。', en: 'A tabletop frame marking a complete trophy collection.',
    ja: '全トロフィー達成を称える白銀の対戦台フレーム。', ko: '모든 트로피 수집을 기념하는 테이블 테두리입니다.',
    fr: 'Un cadre célébrant l’obtention de tous les trophées.', de: 'Ein Rahmen zur Krönung einer vollständigen Trophäensammlung.',
    it: 'Una cornice che celebra la collezione completa di trofei.', 'es-ES': 'Un marco que conmemora la colección completa de trofeos.',
    'es-419': 'Un marco que conmemora la colección completa de trofeos.', 'pt-BR': 'Uma moldura que marca a coleção completa de troféus.',
  },
  'honorAppearance.shinra-champion-emblem.name': {
    'zh-CN': '神罗冠军徽章', 'zh-TW': '神羅冠軍徽章', en: 'Shinra Champion Emblem', ja: '神羅王者エンブレム', ko: '신라 챔피언 문장',
    fr: 'Emblème Champion Shinra', de: 'Shinra-Champion-Emblem', it: 'Emblema Campione Shinra',
    'es-ES': 'Emblema Campeón Shinra', 'es-419': 'Emblema Campeón Shinra', 'pt-BR': 'Emblema Campeão Shinra',
  },
  'honorAppearance.shinra-champion-emblem.description': {
    'zh-CN': '纪念神罗丸锦标赛夺冠的徽章。', 'zh-TW': '紀念神羅丸錦標賽奪冠的徽章。', en: 'An emblem commemorating the Shinra-8 tournament title.',
    ja: '第八神羅丸トーナメント優勝を記念するエンブレム。', ko: '제8신라호 토너먼트 우승을 기념하는 문장입니다.',
    fr: 'Un emblème commémorant le titre du tournoi du Shinra-8.', de: 'Ein Emblem zum Sieg beim Shinra-8-Turnier.',
    it: 'Un emblema che celebra la vittoria al torneo della Shinra-8.', 'es-ES': 'Un emblema que conmemora el título del torneo del Shinra-8.',
    'es-419': 'Un emblema que conmemora el título del torneo del Shinra-8.', 'pt-BR': 'Um emblema comemorando o título do torneio do Shinra-8.',
  },
  'honorAppearance.shadowblood-emblem.name': {
    'zh-CN': '黑红女王徽章', 'zh-TW': '黑紅女王徽章', en: 'Shadowblood Queen Emblem', ja: '黒紅の女王エンブレム', ko: '섀도블러드 퀸 문장',
    fr: 'Emblème Reine Sang-d’ombre', de: 'Schattenblut-Königin-Emblem', it: 'Emblema Regina Sangue Oscuro',
    'es-ES': 'Emblema Reina Sangre Sombría', 'es-419': 'Emblema Reina Sangre Sombría', 'pt-BR': 'Emblema Rainha Sangue Sombrio',
  },
  'honorAppearance.shadowblood-emblem.description': {
    'zh-CN': '纪念在梦魇生存终轮战胜女王。', 'zh-TW': '紀念在夢魘生存終輪戰勝女王。', en: 'A memento of facing the Queen at the end of Nightmare Survival.',
    ja: 'ナイトメアサバイバル最終戦で女王に挑んだ証。', ko: '나이트메어 서바이벌 최종 라운드에서 여왕을 상대한 증표입니다.',
    fr: 'Un souvenir de l’affrontement final contre la Reine en Survie cauchemar.', de: 'Ein Andenken an das Duell gegen die Königin am Ende des Albtraum-Überlebens.',
    it: 'Un ricordo della sfida finale contro la Regina in Sopravvivenza Incubo.', 'es-ES': 'Un recuerdo de enfrentar a la Reina al final de Supervivencia Pesadilla.',
    'es-419': 'Un recuerdo de enfrentar a la Reina al final de Supervivencia Pesadilla.', 'pt-BR': 'Uma lembrança de enfrentar a Rainha no final da Sobrevivência Pesadelo.',
  },
  'honorAppearance.platinum-emblem.name': {
    'zh-CN': '白金荣誉徽章', 'zh-TW': '白金榮譽徽章', en: 'Platinum Honor Emblem', ja: 'プラチナ栄誉エンブレム', ko: '플래티넘 명예 문장',
    fr: 'Emblème d’honneur platine', de: 'Platin-Ehrenemblem', it: 'Emblema d’onore platino',
    'es-ES': 'Emblema de honor platino', 'es-419': 'Emblema de honor platino', 'pt-BR': 'Emblema de honra platina',
  },
  'honorAppearance.platinum-emblem.description': {
    'zh-CN': '纪念集齐全套奖杯的徽章。', 'zh-TW': '紀念集齊全套獎盃的徽章。', en: 'An emblem marking a complete trophy collection.',
    ja: '全トロフィー達成を称える白銀のエンブレム。', ko: '모든 트로피 수집을 기념하는 문장입니다.',
    fr: 'Un emblème célébrant l’obtention de tous les trophées.', de: 'Ein Emblem zur Krönung einer vollständigen Trophäensammlung.',
    it: 'Uno stemma che celebra la collezione completa di trofei.', 'es-ES': 'Un emblema que conmemora la colección completa de trofeos.',
    'es-419': 'Un emblema que conmemora la colección completa de trofeos.', 'pt-BR': 'Um emblema que marca a coleção completa de troféus.',
  },
  'honorAppearance.cetra-card-back.name': {
    'zh-CN': '古代种卡背', 'zh-TW': '古代種卡背', en: 'Cetra Card Back', ja: 'セトラ裏面', ko: '세트라 카드 뒷면',
    fr: 'Dos Cetra', de: 'Cetra-Kartenrückseite', it: 'Dorso Cetra',
    'es-ES': 'Reverso Cetra', 'es-419': 'Reverso Cetra', 'pt-BR': 'Verso Cetra',
  },
  'honorAppearance.cetra-card-back.description': {
    'zh-CN': '翡翠魔晄与古代纹章交织的毕业礼装卡背。', 'zh-TW': '翡翠魔晄與古代紋章交織的畢業禮裝卡背。',
    en: 'An emerald crystal weave awarded to Academy graduates.',
    ja: '翡翠の結晶模様が輝くアカデミー卒業記念の裏面。', ko: '아카데미 졸업생에게 수여되는 에메랄드 결정 무늬 뒷면입니다.',
    fr: 'Un motif cristallin émeraude remis aux diplômés de l’académie.', de: 'Ein smaragdgrünes Kristallmuster für Akademie-Absolventen.',
    it: 'Una trama cristallina smeraldo per i diplomati dell’accademia.', 'es-ES': 'Un tejido cristalino esmeralda para graduados de la academia.',
    'es-419': 'Un tejido cristalino esmeralda para graduados de la academia.', 'pt-BR': 'Uma trama cristalina esmeralda concedida aos formados da academia.',
  },
  'honorAppearance.daily-champion-card-back.name': {
    'zh-CN': '每日试炼金冠卡背', 'zh-TW': '每日試煉金冠卡背', en: 'Daily Champion Card Back', ja: 'デイリー覇者裏面', ko: '일일 시련 챔피언 뒷면',
    fr: 'Dos Champion quotidien', de: 'Tageschampion-Kartenrückseite', it: 'Dorso Campione giornaliero',
    'es-ES': 'Reverso Campeón diario', 'es-419': 'Reverso Campeón diario', 'pt-BR': 'Verso Campeão diário',
  },
  'honorAppearance.daily-champion-card-back.description': {
    'zh-CN': '在每日试炼中斩获金牌评价的鎏金星芒卡背。', 'zh-TW': '在每日試煉中斬獲金牌評價的鎏金星芒卡背。',
    en: 'A gilded sunburst card back earned by claiming Daily Trial Gold.',
    ja: 'デイリー試練でゴールド評価を達成した証の黄金星芒デザイン。', ko: '일일 시련에서 금메달을 획득한 증표인 황금빛 카드 뒷면입니다.',
    fr: 'Un dos doré rayonnant gagné en décrochant l’Or à l’épreuve quotidienne.', de: 'Eine vergoldete Rückseite für Gold in der Tagesprüfung.',
    it: 'Un dorso dorato a raggiera vinto ottenendo l’Oro nella prova giornaliera.', 'es-ES': 'Un reverso dorado ganado al lograr el Oro en el desafío diario.',
    'es-419': 'Un reverso dorado ganado al lograr el Oro en el desafío diario.', 'pt-BR': 'Um verso dourado conquistado ao obter Ouro no desafio diário.',
  },
  'honorAppearance.lifestream-table.name': {
    'zh-CN': '生命之流牌桌', 'zh-TW': '生命之流牌桌', en: 'Lifestream Table', ja: 'ライフストリーム対戦台', ko: '라이프스트림 테이블',
    fr: 'Table Rivière de la vie', de: 'Lebensstrom-Tisch', it: 'Tavolo Lifestream',
    'es-ES': 'Mesa Corriente Vital', 'es-419': 'Mesa Corriente Vital', 'pt-BR': 'Mesa Lifestream',
  },
  'honorAppearance.lifestream-table.description': {
    'zh-CN': '纪念每日试炼三连胜的碧绿星河牌桌。', 'zh-TW': '紀念每日試煉三連勝的碧綠星河牌桌。',
    en: 'A luminous emerald-and-cyan tabletop honoring a 3-day Daily streak.',
    ja: 'デイリー試練3日連続クリアを称える蒼緑の光流対戦台。', ko: '일일 시련 3일 연속 클리어를 기념하는 빛나는 에메랄드 테이블입니다.',
    fr: 'Un plateau émeraude lumineux célébrant une série de 3 jours.', de: 'Ein leuchtender smaragdgrüner Tisch für eine 3-Tage-Serie.',
    it: 'Un tavolo smeraldo luminoso per una serie giornaliera di 3 giorni.', 'es-ES': 'Una mesa esmeralda luminosa por lograr una racha de 3 días.',
    'es-419': 'Una mesa esmeralda luminosa por lograr una racha de 3 días.', 'pt-BR': 'Uma mesa esmeralda luminosa celebrando uma sequência de 3 dias.',
  },
};

export function honorAppearanceText(item: HonorAppearance, locale = getLocale()) {
  return {name: appearances[item.nameKey][locale], description: appearances[item.descriptionKey][locale]};
}
