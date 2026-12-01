import type {DailyMutatorId} from '../daily-challenge.js';
import type {Locale} from './locales.js';

export interface LocalizedMutatorText {
  readonly name:string;
  readonly description:string;
}

export const DAILY_MUTATOR_TEXT:Record<Locale,Record<DailyMutatorId,LocalizedMutatorText>>={
  'zh-CN':{
    'center-shrine':{name:'中央圣坛',description:'棋盘正中央（B3）获得巨额地形力量 +4。'},
    'flank-surge':{name:'两翼涌动',description:'上下中列格（A3、C3）各自获得地形力量 +2。'},
    'vanguard-rank2':{name:'中锋二阶',description:'开局后双方中行起始格（B1、B5）空棋子直接升至 2 级。'},
    'mako-storm':{name:'魔晄风暴',description:'中央十字五格（A3、B2、B3、B4、C3）全员获得地形力量 +2。'},
    'cursed-front':{name:'诅咒前线',description:'中列全部三格（A3、B3、C3）附加地形力量 -1。'},
    'high-stakes':{name:'高额赌注',description:'双方起始列全格 +1，且银牌与金牌总分门槛提高 +4。'},
    'twin-vanguard':{name:'双翼先遣',description:'开局后双方自动占领各自上下前排两翼（A2/C2 与 A4/C4）1 级格。'},
    'opening-surge':{name:'疾风起手',description:'换牌结束后双方各自额外抽取 1 张手牌。'},
  },
  'zh-TW':{
    'center-shrine':{name:'中央聖壇',description:'棋盤正中央（B3）獲得巨額地形力量 +4。'},
    'flank-surge':{name:'兩翼湧動',description:'上下中列格（A3、C3）各自獲得地形力量 +2。'},
    'vanguard-rank2':{name:'中鋒二階',description:'開局後雙方中列起始格（B1、B5）空棋子直接升至 2 級。'},
    'mako-storm':{name:'魔晄風暴',description:'中央十字五格（A3、B2、B3、B4、C3）全員獲得地形力量 +2。'},
    'cursed-front':{name:'詛咒前線',description:'中列全部三格（A3、B3、C3）附加地形力量 -1。'},
    'high-stakes':{name:'高額賭注',description:'雙方起始列全格 +1，且銀牌與金牌總分門檻提高 +4。'},
    'twin-vanguard':{name:'雙翼先遣',description:'開局後雙方自動佔領各自上下前排兩翼（A2/C2 與 A4/C4）1 級格。'},
    'opening-surge':{name:'疾風起手',description:'換牌結束後雙方各自額外抽取 1 張手牌。'},
  },
  en:{
    'center-shrine':{name:'Center Shrine',description:'Center square B3 grants a massive +4 tile power bonus.'},
    'flank-surge':{name:'Flank Surge',description:'Top and bottom center tiles (A3, C3) each grant +2 tile power.'},
    'vanguard-rank2':{name:'Rank-2 Vanguard',description:'Both center home tiles (B1, B5) start upgraded to Rank 2 pawns.'},
    'mako-storm':{name:'Mako Storm',description:'Five central cross tiles (A3, B2, B3, B4, C3) grant +2 tile power.'},
    'cursed-front':{name:'Cursed Front',description:'All three center-column tiles (A3, B3, C3) suffer -1 tile power.'},
    'high-stakes':{name:'High Stakes',description:'Both home columns gain +1 power, and Silver/Gold score targets rise by +4.'},
    'twin-vanguard':{name:'Twin Vanguard',description:'Both sides start with Rank-1 flank footholds at A2/C2 and A4/C4.'},
    'opening-surge':{name:'Opening Surge',description:'Both players draw 1 extra card immediately after mulligan.'},
  },
  ja:{
    'center-shrine':{name:'中央の祭壇',description:'盤面中央（B3）に強力な地形パワー+4を付与する。'},
    'flank-surge':{name:'両翼高揚',description:'上下中央マス（A3・C3）にそれぞれ地形パワー+2を付与する。'},
    'vanguard-rank2':{name:'中堅ランク2',description:'開始時に両陣営の中央初期マス（B1・B5）がランク2へ昇格する。'},
    'mako-storm':{name:'魔晄ストーム',description:'中央十字の5マス（A3・B2・B3・B4・C3）に地形パワー+2を付与。'},
    'cursed-front':{name:'呪われた前線',description:'中央列の3マス（A3・B3・C3）に地形パワー-1を付与する。'},
    'high-stakes':{name:'ハイステークス',description:'両者の初期列が+1され、銀・金メダルの目標スコアが+4上昇。'},
    'twin-vanguard':{name:'双翼先行',description:'開始時に両陣営が上下両翼（A2/C2・A4/C4）をランク1で先行占拠。'},
    'opening-surge':{name:'疾風ドロー',description:'マリガン完了後、両プレイヤーが追加で1枚ドローする。'},
  },
  ko:{
    'center-shrine':{name:'중앙 성소',description:'보드 정중앙(B3)에 지형 파워 +4를 부여합니다.'},
    'flank-surge':{name:'양익 급등',description:'상하 중앙 칸(A3, C3)에 각각 지형 파워 +2를 부여합니다.'},
    'vanguard-rank2':{name:'선봉 랭크 2',description:'시작 시 양측 중앙 시작 칸(B1, B5)이 랭크 2로 승급합니다.'},
    'mako-storm':{name:'마황 폭풍',description:'중앙 십자 5칸(A3, B2, B3, B4, C3)에 지형 파워 +2를 부여합니다.'},
    'cursed-front':{name:'저주받은 전선',description:'중앙 열 3칸(A3, B3, C3)에 지형 파워 -1을 부여합니다.'},
    'high-stakes':{name:'하이 스테이크',description:'양측 시작 열이 +1 되며 은·금메달 목표 점수가 +4 상승합니다.'},
    'twin-vanguard':{name:'쌍익 전진',description:'시작 시 양측이 A2/C2 및 A4/C4 칸을 랭크 1로 점령합니다.'},
    'opening-surge':{name:'오프닝 서지',description:'멀리건 후 양 플레이어가 카드를 1장씩 추가 드로우합니다.'},
  },
  fr:{
    'center-shrine':{name:'Sanctuaire central',description:'La case centrale B3 confère un bonus de terrain massif de +4.'},
    'flank-surge':{name:'Poussée des flancs',description:'Les cases A3 et C3 confèrent chacune +2 de puissance de terrain.'},
    'vanguard-rank2':{name:'Avant-garde rang 2',description:'Les cases centrales de départ (B1, B5) passent au rang 2.'},
    'mako-storm':{name:'Tempête de mako',description:'Les cinq cases en croix centrale (A3, B2, B3, B4, C3) donnent +2.'},
    'cursed-front':{name:'Front maudit',description:'Toute la colonne centrale (A3, B3, C3) subit -1 de puissance.'},
    'high-stakes':{name:'Enjeux élevés',description:'Les deux colonnes de départ gagnent +1 ; seuils Argent/Or +4.'},
    'twin-vanguard':{name:'Double avant-garde',description:'Les deux camps occupent déjà les flancs A2/C2 et A4/C4 au rang 1.'},
    'opening-surge':{name:'Élan initial',description:'Les deux joueurs piochent 1 carte supplémentaire après le mulligan.'},
  },
  de:{
    'center-shrine':{name:'Zentrumsschrein',description:'Das Mittelfeld B3 gewährt einen massiven +4-Geländebonus.'},
    'flank-surge':{name:'Flankenstoß',description:'Die Felder A3 und C3 verleihen jeweils +2 Geländestärke.'},
    'vanguard-rank2':{name:'Vorhut Rang 2',description:'Beide mittleren Startfelder (B1, B5) starten auf Rang 2.'},
    'mako-storm':{name:'Mako-Sturm',description:'Fünf zentrale Kreuzfelder (A3, B2, B3, B4, C3) erhalten +2.'},
    'cursed-front':{name:'Verfluchte Front',description:'Alle drei Felder der Mittelspalte (A3, B3, C3) erhalten -1.'},
    'high-stakes':{name:'Hoher Einsatz',description:'Beide Startspalten +1; Silber- und Gold-Zielpunkte steigen um +4.'},
    'twin-vanguard':{name:'Doppelvorhut',description:'Beide Seiten starten mit Rang-1-Flanken auf A2/C2 bzw. A4/C4.'},
    'opening-surge':{name:'Eröffnungsschub',description:'Beide Spieler ziehen nach dem Mulligan 1 Extrakarte.'},
  },
  it:{
    'center-shrine':{name:'Santuario centrale',description:'La casella centrale B3 conferisce un enorme bonus terreno +4.'},
    'flank-surge':{name:'Spinta sui fianchi',description:'Le caselle A3 e C3 conferiscono +2 di potenza terreno ciascuna.'},
    'vanguard-rank2':{name:'Avanguardia grado 2',description:'Le caselle centrali iniziali (B1, B5) iniziano al grado 2.'},
    'mako-storm':{name:'Tempesta Mako',description:'Le cinque caselle a croce centrale (A3, B2, B3, B4, C3) danno +2.'},
    'cursed-front':{name:'Fronte maledetto',description:'Tutte e tre le caselle centrali (A3, B3, C3) subiscono -1.'},
    'high-stakes':{name:'Posta alta',description:'Entrambe le colonne iniziali +1; soglie Argento/Oro +4.'},
    'twin-vanguard':{name:'Doppia avanguardia',description:'Entrambi i lati partono con i fianchi A2/C2 e A4/C4 al grado 1.'},
    'opening-surge':{name:'Slancio iniziale',description:'Entrambi i giocatori pescano 1 carta extra dopo il mulligan.'},
  },
  'es-ES':{
    'center-shrine':{name:'Santuario central',description:'La casilla central B3 otorga un enorme bono de terreno +4.'},
    'flank-surge':{name:'Oleada lateral',description:'Las casillas A3 y C3 otorgan +2 de poder de terreno cada una.'},
    'vanguard-rank2':{name:'Vanguardia rango 2',description:'Las casillas centrales iniciales (B1, B5) empiezan en rango 2.'},
    'mako-storm':{name:'Tormenta de mako',description:'Las cinco casillas en cruz central (A3, B2, B3, B4, C3) dan +2.'},
    'cursed-front':{name:'Frente maldito',description:'Las tres casillas de la columna central (A3, B3, C3) sufren -1.'},
    'high-stakes':{name:'Apuesta alta',description:'Ambas columnas iniciales +1; objetivos de Plata y Oro +4.'},
    'twin-vanguard':{name:'Doble vanguardia',description:'Ambos bandos empiezan con flancos A2/C2 y A4/C4 en rango 1.'},
    'opening-surge':{name:'Impulso inicial',description:'Ambos jugadores roban 1 carta adicional tras el mulligan.'},
  },
  'es-419':{
    'center-shrine':{name:'Santuario central',description:'La casilla central B3 otorga un gran bono de terreno +4.'},
    'flank-surge':{name:'Oleada lateral',description:'Las casillas A3 y C3 otorgan +2 de poder de terreno cada una.'},
    'vanguard-rank2':{name:'Vanguardia rango 2',description:'Las casillas centrales iniciales (B1, B5) comienzan en rango 2.'},
    'mako-storm':{name:'Tormenta de mako',description:'Las cinco casillas en cruz central (A3, B2, B3, B4, C3) dan +2.'},
    'cursed-front':{name:'Frente maldito',description:'Las tres casillas de la columna central (A3, B3, C3) sufren -1.'},
    'high-stakes':{name:'Apuesta alta',description:'Ambas columnas iniciales +1; metas de Plata y Oro +4.'},
    'twin-vanguard':{name:'Doble vanguardia',description:'Ambos bandos comienzan con flancos A2/C2 y A4/C4 en rango 1.'},
    'opening-surge':{name:'Impulso inicial',description:'Ambos jugadores roban 1 carta extra tras el mulligan.'},
  },
  'pt-BR':{
    'center-shrine':{name:'Santuário central',description:'A casa central B3 concede um enorme bônus de terreno +4.'},
    'flank-surge':{name:'Surto nos flancos',description:'As casas A3 e C3 concedem +2 de poder de terreno cada.'},
    'vanguard-rank2':{name:'Vanguarda nível 2',description:'As casas centrais iniciais (B1, B5) começam no nível 2.'},
    'mako-storm':{name:'Tempestade de Mako',description:'As cinco casas da cruz central (A3, B2, B3, B4, C3) dão +2.'},
    'cursed-front':{name:'Frente amaldiçoada',description:'Todas as três casas da coluna central (A3, B3, C3) sofrem -1.'},
    'high-stakes':{name:'Apostas altas',description:'Ambas as colunas iniciais +1; metas de Prata e Ouro sobem +4.'},
    'twin-vanguard':{name:'Vanguarda dupla',description:'Ambos os lados começam com flancos A2/C2 e A4/C4 no nível 1.'},
    'opening-surge':{name:'Arrancada inicial',description:'Ambos os jogadores compram 1 carta extra após o mulligan.'},
  },
};

export function dailyMutatorText(id:DailyMutatorId,locale:Locale='en'):LocalizedMutatorText {
  return (DAILY_MUTATOR_TEXT[locale]??DAILY_MUTATOR_TEXT.en)[id];
}
