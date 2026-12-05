import type {CustomRuleId,CustomRulePresetId} from '../custom-rules.js';
import {CUSTOM_RULES,CUSTOM_RULE_PRESET_IDS} from '../custom-rules.js';
import type {Locale} from './locales.js';

export const ARENA_REWARD_TIERS=['novice','bronze','silver','gold','crown'] as const;
export type ArenaRewardTierId=typeof ARENA_REWARD_TIERS[number];
export interface CustomRuleText {readonly name:string;readonly description:string;}
export interface CustomRulesLocaleText {
  readonly rules:Readonly<Record<CustomRuleId,CustomRuleText>>;
  readonly presets:Readonly<Record<CustomRulePresetId,CustomRuleText>>;
  readonly tiers:Readonly<Record<ArenaRewardTierId,CustomRuleText>>;
}
type Pair=readonly [string,string];
type Raw={rules:readonly Pair[];presets:readonly Pair[];tiers:readonly string[];tierDesc:(name:string)=>string;};

const build=(raw:Raw):CustomRulesLocaleText=>{
  const pick=<K extends string>(ids:readonly K[],pairs:readonly Pair[])=>Object.fromEntries(ids.map((id,i)=>[id,{name:pairs[i][0],description:pairs[i][1]}])) as Record<K,CustomRuleText>;
  return {
    rules:pick(CUSTOM_RULES,raw.rules),presets:pick(CUSTOM_RULE_PRESET_IDS,raw.presets),
    tiers:pick(ARENA_REWARD_TIERS,raw.tiers.map(n=>[n,raw.tierDesc(n)] as Pair)),
  };
};

export const CUSTOM_RULES_TEXT:Record<Locale,CustomRulesLocaleText>={
  'zh-CN':build({
    rules:[['二阶前线','双方左右两列（A1–C1 与 A5–C5）开局即为二阶兵力。'],['中央王冠','中央格（B3）获得 +4 魔晄王冠地形力量。'],['侧翼之力','上下中列格（A3、C3）各获得 +2 地形力量。'],['魔晄十字','五个十字格（A3、B2、B3、B4、C3）各获得 +2 地形力量。'],['诅咒中线','中间一列（A3、B3、C3）开局带有 −2 危险地形。'],['六牌开局','换牌后双方各额外从牌库抽 1 张，起手 6 张。'],['迅捷推进','换牌后双方在 B2（玩家）与 B4（对手）额外获得一格一阶兵力。'],['混沌地块','依据种子在棋盘上对称放置两对 +3 / −2 地形修正。']],
    presets:[['标准','不启用任何自定义规则。'],['极速闪击','二阶前线 + 六牌开局 + 迅捷推进。'],['魔晄圣殿','中央王冠 + 魔晄十字。'],['诅咒竞技场','诅咒中线 + 侧翼之力 + 混沌地块。']],
    tiers:['新手','青铜','白银','黄金','王冠'],tierDesc:n=>`竞技场选牌奖励等级：${n}。`}),
  'zh-TW':build({
    rules:[['二階前線','雙方左右兩列（A1–C1 與 A5–C5）開局即為二階兵力。'],['中央王冠','中央格（B3）獲得 +4 魔晄王冠地形力量。'],['側翼之力','上下中列格（A3、C3）各獲得 +2 地形力量。'],['魔晄十字','五個十字格（A3、B2、B3、B4、C3）各獲得 +2 地形力量。'],['詛咒中線','中間一列（A3、B3、C3）開局帶有 −2 危險地形。'],['六牌開局','換牌後雙方各額外從牌庫抽 1 張，起手 6 張。'],['迅捷推進','換牌後雙方在 B2（玩家）與 B4（對手）額外獲得一格一階兵力。'],['混沌地塊','依據種子在棋盤上對稱放置兩對 +3 / −2 地形修正。']],
    presets:[['標準','不啟用任何自訂規則。'],['極速閃擊','二階前線 + 六牌開局 + 迅捷推進。'],['魔晄聖殿','中央王冠 + 魔晄十字。'],['詛咒競技場','詛咒中線 + 側翼之力 + 混沌地塊。']],
    tiers:['新手','青銅','白銀','黃金','王冠'],tierDesc:n=>`競技場選牌獎勵等級：${n}。`}),
  en:build({
    rules:[['Rank-2 Frontline','Both home columns (A1–C1 and A5–C5) start with Rank 2 pawns.'],['Center Crown','The center tile (B3) gains a +4 Mako Crown bonus.'],['Flank Power','The top and bottom mid-tiles (A3, C3) each gain +2.'],['Mako Cross','The five cross tiles (A3, B2, B3, B4, C3) each gain +2.'],['Cursed Midline','The middle column (A3, B3, C3) starts with −2 hazard penalties.'],['Six-Card Opener','After mulligan both players draw 1 extra card, opening with 6.'],['Swift Advance','After mulligan both players gain an extra Rank 1 pawn tile at B2 (you) and B4 (opponent).'],['Chaos Tiles','The seed places two symmetric pairs of +3 / −2 tile modifiers.']],
    presets:[['Standard','No custom rules.'],['Turbo Blitz','Rank-2 Frontline + Six-Card Opener + Swift Advance.'],['Mako Shrine','Center Crown + Mako Cross.'],['Cursed Arena','Cursed Midline + Flank Power + Chaos Tiles.']],
    tiers:['Novice','Bronze','Silver','Gold','Crown'],tierDesc:n=>`Arena Draft reward tier: ${n}.`}),
  ja:build({
    rules:[['ランク2前線','両者の左右の列（A1–C1、A5–C5）がランク2のポーンで始まります。'],['中央の王冠','中央マス（B3）に+4の魔晄王冠ボーナスが付きます。'],['側面の力','上下の中列マス（A3、C3）に各+2のボーナスが付きます。'],['魔晄クロス','十字の5マス（A3、B2、B3、B4、C3）に各+2のボーナスが付きます。'],['呪われた中央線','中央の列（A3、B3、C3）が−2の危険地形で始まります。'],['6枚オープナー','マリガン後、両者がデッキから1枚追加でドローし、6枚で開始します。'],['迅速な前進','マリガン後、B2（自分）とB4（相手）にランク1のポーンマスが追加されます。'],['カオスタイル','シードに基づき、+3／−2の地形補正を2組対称に配置します。']],
    presets:[['スタンダード','カスタムルールなし。'],['ターボブリッツ','ランク2前線＋6枚オープナー＋迅速な前進。'],['魔晄の神殿','中央の王冠＋魔晄クロス。'],['呪われたアリーナ','呪われた中央線＋側面の力＋カオスタイル。']],
    tiers:['ノービス','ブロンズ','シルバー','ゴールド','クラウン'],tierDesc:n=>`アリーナドラフト報酬ティア：${n}。`}),
  ko:build({
    rules:[['2랭크 전선','양 플레이어의 좌우 열(A1–C1, A5–C5)이 2랭크 폰으로 시작합니다.'],['중앙 왕관','중앙 칸(B3)에 +4 마코 왕관 보너스가 붙습니다.'],['측면의 힘','위·아래 중앙 칸(A3, C3)에 각각 +2가 붙습니다.'],['마코 십자','십자 칸 5개(A3, B2, B3, B4, C3)에 각각 +2가 붙습니다.'],['저주받은 중앙선','가운데 열(A3, B3, C3)이 −2 위험 지형으로 시작합니다.'],['6장 오프닝','멀리건 후 양쪽 모두 덱에서 1장을 더 뽑아 6장으로 시작합니다.'],['신속한 전진','멀리건 후 B2(플레이어)와 B4(상대)에 1랭크 폰 칸이 추가됩니다.'],['혼돈 타일','시드에 따라 +3 / −2 타일 보정을 대칭으로 두 쌍 배치합니다.']],
    presets:[['표준','사용자 규칙 없음.'],['터보 블리츠','2랭크 전선 + 6장 오프닝 + 신속한 전진.'],['마코 성소','중앙 왕관 + 마코 십자.'],['저주받은 아레나','저주받은 중앙선 + 측면의 힘 + 혼돈 타일.']],
    tiers:['초보','브론즈','실버','골드','크라운'],tierDesc:n=>`아레나 드래프트 보상 등급: ${n}.`}),
  fr:build({
    rules:[['Front de rang 2','Les deux colonnes de départ (A1–C1 et A5–C5) commencent avec des pions de rang 2.'],['Couronne centrale','La case centrale (B3) gagne un bonus de +4 Couronne Mako.'],['Puissance des flancs','Les cases médianes haute et basse (A3, C3) gagnent chacune +2.'],['Croix Mako','Les cinq cases en croix (A3, B2, B3, B4, C3) gagnent chacune +2.'],['Ligne médiane maudite','La colonne centrale (A3, B3, C3) commence avec des pénalités de −2.'],['Main de six cartes','Après le mulligan, les deux joueurs piochent 1 carte de plus et débutent à 6.'],['Avancée rapide','Après le mulligan, les deux joueurs gagnent une case de pion de rang 1 en B2 (vous) et B4 (adversaire).'],['Cases du chaos','La graine place deux paires symétriques de modificateurs +3 / −2.']],
    presets:[['Standard','Aucune règle personnalisée.'],['Blitz turbo','Front de rang 2 + Main de six cartes + Avancée rapide.'],['Sanctuaire Mako','Couronne centrale + Croix Mako.'],['Arène maudite','Ligne médiane maudite + Puissance des flancs + Cases du chaos.']],
    tiers:['Novice','Bronze','Argent','Or','Couronne'],tierDesc:n=>`Palier de récompense du Draft d'arène : ${n}.`}),
  de:build({
    rules:[['Rang-2-Frontlinie','Beide Heimspalten (A1–C1 und A5–C5) beginnen mit Rang-2-Bauern.'],['Zentralkrone','Das Mittelfeld (B3) erhält einen +4-Mako-Kronenbonus.'],['Flankenkraft','Die oberen und unteren Mittelfelder (A3, C3) erhalten je +2.'],['Mako-Kreuz','Die fünf Kreuzfelder (A3, B2, B3, B4, C3) erhalten je +2.'],['Verfluchte Mittellinie','Die mittlere Spalte (A3, B3, C3) beginnt mit −2-Gefahrenmalus.'],['Sechs-Karten-Start','Nach dem Mulligan ziehen beide Spieler 1 Extrakarte und starten mit 6.'],['Schneller Vorstoß','Nach dem Mulligan erhalten beide ein zusätzliches Rang-1-Bauernfeld auf B2 (du) und B4 (Gegner).'],['Chaosfelder','Der Seed platziert zwei symmetrische Paare von +3 / −2-Feldmodifikatoren.']],
    presets:[['Standard','Keine eigenen Regeln.'],['Turbo-Blitz','Rang-2-Frontlinie + Sechs-Karten-Start + Schneller Vorstoß.'],['Mako-Schrein','Zentralkrone + Mako-Kreuz.'],['Verfluchte Arena','Verfluchte Mittellinie + Flankenkraft + Chaosfelder.']],
    tiers:['Neuling','Bronze','Silber','Gold','Krone'],tierDesc:n=>`Belohnungsstufe im Arena-Draft: ${n}.`}),
  it:build({
    rules:[['Fronte di rango 2','Entrambe le colonne di partenza (A1–C1 e A5–C5) iniziano con pedine di rango 2.'],['Corona centrale','La casella centrale (B3) ottiene un bonus di +4 Corona Mako.'],['Potere dei fianchi','Le caselle centrali alta e bassa (A3, C3) ottengono +2 ciascuna.'],['Croce Mako','Le cinque caselle a croce (A3, B2, B3, B4, C3) ottengono +2 ciascuna.'],['Linea centrale maledetta','La colonna centrale (A3, B3, C3) inizia con penalità di −2.'],['Apertura a sei carte','Dopo il mulligan entrambi i giocatori pescano 1 carta extra e iniziano con 6.'],['Avanzata rapida','Dopo il mulligan entrambi ottengono una casella con pedina di rango 1 in B2 (tu) e B4 (avversario).'],['Caselle del caos','Il seed piazza due coppie simmetriche di modificatori +3 / −2.']],
    presets:[['Standard','Nessuna regola personalizzata.'],['Blitz turbo','Fronte di rango 2 + Apertura a sei carte + Avanzata rapida.'],['Santuario Mako','Corona centrale + Croce Mako.'],['Arena maledetta','Linea centrale maledetta + Potere dei fianchi + Caselle del caos.']],
    tiers:['Novizio','Bronzo','Argento','Oro','Corona'],tierDesc:n=>`Livello di ricompensa dell'Arena Draft: ${n}.`}),
  'es-ES':build({
    rules:[['Frente de rango 2','Las dos columnas de origen (A1–C1 y A5–C5) empiezan con peones de rango 2.'],['Corona central','La casilla central (B3) gana un bono de +4 Corona Mako.'],['Poder de flanco','Las casillas medias superior e inferior (A3, C3) ganan +2 cada una.'],['Cruz Mako','Las cinco casillas de la cruz (A3, B2, B3, B4, C3) ganan +2 cada una.'],['Línea media maldita','La columna central (A3, B3, C3) empieza con penalizaciones de −2.'],['Apertura de seis cartas','Tras el mulligan ambos jugadores roban 1 carta extra y empiezan con 6.'],['Avance veloz','Tras el mulligan ambos ganan una casilla de peón de rango 1 en B2 (tú) y B4 (rival).'],['Casillas del caos','La semilla coloca dos pares simétricos de modificadores +3 / −2.']],
    presets:[['Estándar','Sin reglas personalizadas.'],['Blitz turbo','Frente de rango 2 + Apertura de seis cartas + Avance veloz.'],['Santuario Mako','Corona central + Cruz Mako.'],['Arena maldita','Línea media maldita + Poder de flanco + Casillas del caos.']],
    tiers:['Novato','Bronce','Plata','Oro','Corona'],tierDesc:n=>`Nivel de recompensa del Draft de Arena: ${n}.`}),
  'es-419':build({
    rules:[['Frente de rango 2','Las dos columnas de inicio (A1–C1 y A5–C5) comienzan con peones de rango 2.'],['Corona central','La casilla central (B3) obtiene un bono de +4 Corona Mako.'],['Poder de flanco','Las casillas medias superior e inferior (A3, C3) obtienen +2 cada una.'],['Cruz Mako','Las cinco casillas de la cruz (A3, B2, B3, B4, C3) obtienen +2 cada una.'],['Línea media maldita','La columna central (A3, B3, C3) comienza con penalizaciones de −2.'],['Apertura de seis cartas','Después del mulligan ambos jugadores sacan 1 carta extra y comienzan con 6.'],['Avance veloz','Después del mulligan ambos obtienen una casilla de peón de rango 1 en B2 (tú) y B4 (oponente).'],['Casillas del caos','La semilla coloca dos pares simétricos de modificadores +3 / −2.']],
    presets:[['Estándar','Sin reglas personalizadas.'],['Blitz turbo','Frente de rango 2 + Apertura de seis cartas + Avance veloz.'],['Santuario Mako','Corona central + Cruz Mako.'],['Arena maldita','Línea media maldita + Poder de flanco + Casillas del caos.']],
    tiers:['Novato','Bronce','Plata','Oro','Corona'],tierDesc:n=>`Nivel de recompensa del Draft de Arena: ${n}.`}),
  'pt-BR':build({
    rules:[['Frente de rank 2','As duas colunas iniciais (A1–C1 e A5–C5) começam com peões de rank 2.'],['Coroa central','A casa central (B3) recebe um bônus de +4 Coroa Mako.'],['Poder dos flancos','As casas médias superior e inferior (A3, C3) recebem +2 cada.'],['Cruz Mako','As cinco casas da cruz (A3, B2, B3, B4, C3) recebem +2 cada.'],['Linha central amaldiçoada','A coluna do meio (A3, B3, C3) começa com penalidades de −2.'],['Abertura de seis cartas','Após o mulligan, ambos os jogadores compram 1 carta extra e começam com 6.'],['Avanço veloz','Após o mulligan, ambos ganham uma casa de peão de rank 1 em B2 (você) e B4 (oponente).'],['Casas do caos','A semente posiciona dois pares simétricos de modificadores +3 / −2.']],
    presets:[['Padrão','Sem regras personalizadas.'],['Blitz turbo','Frente de rank 2 + Abertura de seis cartas + Avanço veloz.'],['Santuário Mako','Coroa central + Cruz Mako.'],['Arena amaldiçoada','Linha central amaldiçoada + Poder dos flancos + Casas do caos.']],
    tiers:['Novato','Bronze','Prata','Ouro','Coroa'],tierDesc:n=>`Nível de recompensa do Draft da Arena: ${n}.`}),
};

export function customRuleText(locale:Locale,id:CustomRuleId):CustomRuleText {return CUSTOM_RULES_TEXT[locale].rules[id];}
export function customPresetText(locale:Locale,id:CustomRulePresetId):CustomRuleText {return CUSTOM_RULES_TEXT[locale].presets[id];}
export function arenaTierText(locale:Locale,id:ArenaRewardTierId):CustomRuleText {return CUSTOM_RULES_TEXT[locale].tiers[id];}
