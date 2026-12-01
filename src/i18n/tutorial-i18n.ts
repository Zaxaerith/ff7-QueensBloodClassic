import type {LessonId} from '../tutorial.js';
import type {Locale} from './locales.js';

export interface LocalizedStepText {
  readonly prompt:string;
  readonly why:string;
}

export interface LocalizedLessonText {
  readonly title:string;
  readonly summary:string;
  readonly steps:readonly LocalizedStepText[];
  readonly takeaway:string;
}

export const TUTORIAL_TEXT:Record<Locale,Record<LessonId,LocalizedLessonText>>={
  'zh-CN':{
    'territory-ranks':{
      title:'第 1 课：占格与棋子升阶',
      summary:'用 1 阶牌向外辐射棋子，将友方阵地叠升至 2 阶后打出强力高阶牌。',
      steps:[
        {
          prompt:'将手牌中的「警备兵」落子到中行 B1。',
          why:'警备兵的十字占格会把上方 A1 的 1 级阵地叠升至 2 级！',
        },
        {
          prompt:'现在把 2 阶重牌「灌顶象怪」落子到刚升阶的 A1！',
          why:'灌顶象怪拥有 4 点力量，直接压制上行敌牌并拿下胜利。',
        },
      ],
      takeaway:'要点：优先用低阶牌叠高阵地等级，才能尽早释放 2～3 阶主力。',
    },
    'lane-scoring':{
      title:'第 2 课：单行赢家通吃计分',
      summary:'输掉的一行得 0 分！学会放弃敌方重兵行，集中兵力赢下另外两行。',
      steps:[
        {
          prompt:'别去硬碰上行（敌方 6 点），将「灌顶象怪」落子到中行 B1！',
          why:'中行以 4:3 反超，直接锁定 4 分归己方所有。',
        },
        {
          prompt:'将「凯泽尔科亚特尔」落子到下行 C1，以 3:2 拿下下行！',
          why:'中行 4 分 + 下行 3 分 = 7 分，反超敌方上行的 6 分获胜！',
        },
      ],
      takeaway:'要点：每行只有力量更高的一方得分，果断放弃劣势行往往是致胜关键。',
    },
    'combo-replace':{
      title:'第 3 课：削弱归零、光环与替换终结',
      summary:'串联削弱摧毁、持续强化光环与替换力量继承，一气呵成逆转绝杀。',
      steps:[
        {
          prompt:'将「圣柜龙」落子到中行 B2，直面敌方前排！',
          why:'圣柜龙入场削弱前方敌牌 -3，使 3 力的镇压兵归零并当场摧毁！',
        },
        {
          prompt:'将「响板蟹」落子到下行 C2，为正上方的圣柜龙叠光环！',
          why:'响板蟹的持续光环让 B2 的圣柜龙力量 +2，瞬间追平总分。',
        },
        {
          prompt:'用替换牌「狮鹫」覆盖下行 C1 的灌顶象怪，触发力量继承！',
          why:'狮鹫将被替换牌的 4 点力量转移给右上方 B2 的圣柜龙，以 11:10 绝杀！',
        },
      ],
      takeaway:'要点：卡牌力量降至 0 即被摧毁；替换牌能回收老牌战力并瞬间引爆关键行。',
    },
  },
  'zh-TW':{
    'territory-ranks':{
      title:'第 1 課：佔格與棋子升階',
      summary:'用 1 階牌向外輻射棋子，將友方陣地疊升至 2 階後打出強力高階牌。',
      steps:[
        {
          prompt:'將手牌中的「警備兵」落子到中列 B1。',
          why:'警備兵的十字佔格會把上方 A1 的 1 級陣地疊升至 2 級！',
        },
        {
          prompt:'現在把 2 階重牌「灌頂象怪」落子到剛升階的 A1！',
          why:'灌頂象怪擁有 4 點力量，直接壓制上列敵牌並拿下勝利。',
        },
      ],
      takeaway:'要點：優先用低階牌疊高陣地等級，才能儘早釋放 2～3 階主力。',
    },
    'lane-scoring':{
      title:'第 2 課：單列贏家通吃計分',
      summary:'輸掉的一列得 0 分！學會放棄敵方重兵列，集中兵力贏下另外兩列。',
      steps:[
        {
          prompt:'別去硬碰上列（敵方 6 點），將「灌頂象怪」落子到中列 B1！',
          why:'中列以 4:3 反超，直接鎖定 4 分歸己方所有。',
        },
        {
          prompt:'將「魁札爾科亞特爾」落子到下列 C1，以 3:2 拿下下列！',
          why:'中列 4 分 + 下列 3 分 = 7 分，反超敵方上列的 6 分獲勝！',
        },
      ],
      takeaway:'要點：每列只有力量更高的一方得分，果斷放棄劣勢列往往是致勝關鍵。',
    },
    'combo-replace':{
      title:'第 3 課：削弱歸零、光環與替換終結',
      summary:'串聯削弱消滅、持續強化光環與替換力量繼承，一氣呵成逆轉絕殺。',
      steps:[
        {
          prompt:'將「聖櫃龍」落子到中列 B2，直面敵方前排！',
          why:'聖櫃龍入場削弱前方敵牌 -3，使 3 力的鎮壓兵歸零並當場消滅！',
        },
        {
          prompt:'將「響板蟹」落子到下列 C2，為正上方的聖櫃龍疊光環！',
          why:'響板蟹的持續光環讓 B2 的聖櫃龍力量 +2，瞬間追平總分。',
        },
        {
          prompt:'用替換牌「獅鷲」覆蓋下列 C1 的灌頂象怪，觸發力量繼承！',
          why:'獅鷲將被替換牌的 4 點力量轉移給右上方 B2 的聖櫃龍，以 11:10 絕殺！',
        },
      ],
      takeaway:'要點：卡牌力量降至 0 即被消滅；替換牌能回收舊牌戰力並瞬間引爆關鍵列。',
    },
  },
  en:{
    'territory-ranks':{
      title:'Lesson 1: Territory & Pawn Ranks',
      summary:'Claim neutral tiles and stack pawns from Rank 1 to Rank 2 to deploy heavier cards.',
      steps:[
        {
          prompt:'Play Security Officer onto center tile B1.',
          why:'Its cross influence upgrades allied tile A1 above it from Rank 1 to Rank 2!',
        },
        {
          prompt:'Now play Rank-2 Elphadunk onto the newly upgraded A1!',
          why:'Elphadunk brings 4 power, overpowering the enemy top lane to win 4:0.',
        },
      ],
      takeaway:'Takeaway: Stack pawns early with low-rank cards to unlock Rank 2–3 finishers.',
    },
    'lane-scoring':{
      title:'Lesson 2: Winner-Takes-All Lanes',
      summary:'Losing a lane scores 0 points! Abandon an overcommitted enemy lane to sweep the other two.',
      steps:[
        {
          prompt:'Ignore the enemy’s 6-power top lane—play Elphadunk onto center B1!',
          why:'4 beats 3 in Row B, banking 4 points while shutting out the enemy there.',
        },
        {
          prompt:'Play Quetzalcoatl onto bottom C1 to take Row C 3:2!',
          why:'Row B (4) + Row C (3) = 7 total points, beating the enemy’s 6 in Row A!',
        },
      ],
      takeaway:'Takeaway: Only the winner of each row scores. Winning two lanes beats losing one big lane.',
    },
    'combo-replace':{
      title:'Lesson 3: Enfeeble, Aura & Replace Finisher',
      summary:'Chain enfeeble-to-zero destruction, an enhancement aura, and a replacement power transfer.',
      steps:[
        {
          prompt:'Play Archdragon onto B2 facing the enemy Riot Trooper.',
          why:'Archdragon deals -3 ahead, dropping Riot Trooper to 0 power and destroying it!',
        },
        {
          prompt:'Play Crystalline Crab onto C2 directly beneath Archdragon.',
          why:'Crab’s aura gives Archdragon +2 power, tying the overall score at 10:10.',
        },
        {
          prompt:'Play Griffon to replace Elphadunk on C1 and transfer its power!',
          why:'Griffon sends Elphadunk’s 4 power up-right to Archdragon on B2 for an 11:10 win!',
        },
      ],
      takeaway:'Takeaway: Cards at 0 power are destroyed, and Replacement cards recycle power into game-winning swings.',
    },
  },
  ja:{
    'territory-ranks':{
      title:'レッスン1：陣地拡大とランク上げ',
      summary:'ランク1のカードで味方陣地をランク2へ強化し、高ランクの切り札を展開しよう。',
      steps:[
        {
          prompt:'手札の「警備兵」を中央のB1に配置しよう。',
          why:'警備兵の十字陣地効果で、上のA1がランク1からランク2に昇格するぞ！',
        },
        {
          prompt:'ランク2になったA1へ「エレファダンク」を配置しよう！',
          why:'パワー4のエレファダンクで上列を制圧し、4対0で勝利だ！',
        },
      ],
      takeaway:'ポイント：低ランク札で陣地ランクを重ねることで、強力な高ランク札を出せる。',
    },
    'lane-scoring':{
      title:'レッスン2：レーン勝者総取りルール',
      summary:'負けたレーンは0点！敵が固めた列は捨て、残り2列を確実に制して逆転しよう。',
      steps:[
        {
          prompt:'敵が6点固めた上列は捨て、中列B1に「エレファダンク」を配置しよう！',
          why:'中列を4対3で制圧し、4点を確保したぞ！',
        },
        {
          prompt:'下列C1に「ケツァルコアトル」を配置し、3対2で下列も奪おう！',
          why:'中列4点＋下列3点＝合計7点で、敵の上列6点を上回り勝利だ！',
        },
      ],
      takeaway:'ポイント：各列で勝った側だけが総パワーを得点できる。2列を制すのが王道だ。',
    },
    'combo-replace':{
      title:'レッスン3：弱体化消滅・強化・上書きコンボ',
      summary:'弱体化による消滅、継続強化オーラ、上書き継承の3連コンボを決めよう。',
      steps:[
        {
          prompt:'中列B2に「アークドラゴン」を配置し、正面の敵を叩こう！',
          why:'正面の鎮圧兵をパワー-3で0にし、一撃で消滅させたぞ！',
        },
        {
          prompt:'下列C2に「カスタネッツ」を配置して、上のアークドラゴンを強化しよう！',
          why:'オーラ効果でアークドラゴンが+2され、合計スコアが10対10に並んだ！',
        },
        {
          prompt:'下列C1のエレファダンクを「グリフォン」で上書きしよう！',
          why:'エレファダンクのパワー4が右上のアークドラゴンへ継承され、11対10で逆転勝利！',
        },
      ],
      takeaway:'ポイント：パワー0でカードは消滅。上書きカードを使えば味方の力を一点に集約できる。',
    },
  },
  ko:{
    'territory-ranks':{
      title:'레슨 1: 진지 확장과 랭크 업',
      summary:'랭크 1 카드로 아군 칸을 랭크 2로 올려 강력한 고랭크 카드를 배치하세요.',
      steps:[
        {prompt:'경비병 카드를 중앙 B1 칸에 배치하세요.',why:'십자 영향력으로 위쪽 A1 칸이 랭크 2로 승급합니다!'},
        {prompt:'승급한 A1 칸에 랭크 2 엘레파덩크를 배치하세요!',why:'파워 4로 상단 행을 제압해 4:0으로 승리합니다.'},
      ],
      takeaway:'핵심: 저랭크 카드로 진지 등급을 쌓아 고랭크 주력을 빠르게 전개하세요.',
    },
    'lane-scoring':{
      title:'레슨 2: 행 승자 독식 점수 계산',
      summary:'진 행은 0점입니다! 적이 몰린 행을 포기하고 나머지 두 행을 잡으세요.',
      steps:[
        {prompt:'상단(적 6점)은 넘기고 중앙 B1에 엘레파덩크를 배치하세요!',why:'중앙 행을 4:3으로 승리해 4점을 확보합니다.'},
        {prompt:'하단 C1에 케찰코아틀을 배치해 3:2로 승리하세요!',why:'중앙 4점 + 하단 3점 = 7점으로 적의 6점을 꺾습니다!'},
      ],
      takeaway:'핵심: 각 행에서 파워가 더 높은 쪽만 점수를 얻습니다.',
    },
    'combo-replace':{
      title:'레슨 3: 약화 파괴·오라·교체 피니시',
      summary:'파워 0 파괴, 지속 강화 오라, 교체 파워 계승 3단 콤보를 체험하세요.',
      steps:[
        {prompt:'중앙 B2에 아크 드래곤을 배치해 정면 적을 약화하세요!',why:'적 진압병의 파워가 0이 되어 즉시 파괴됩니다!'},
        {prompt:'하단 C2에 카스타네츠를 배치해 위 아크 드래곤을 강화하세요!',why:'지속 오라 +2로 총점 10:10 동점을 만듭니다.'},
        {prompt:'하단 C1의 엘레파덩크를 그리폰으로 교체하세요!',why:'교체된 파워 4가 우상단 B2로 전달되어 11:10 역전승!'},
      ],
      takeaway:'핵심: 파워가 0이 되면 파괴되며, 교체 카드로 파워를 집중해 승부를 뒤집을 수 있습니다.',
    },
  },
  fr:{
    'territory-ranks':{
      title:'Leçon 1 : Territoire et rangs',
      summary:'Cumulez les pions du rang 1 au rang 2 pour jouer des cartes plus puissantes.',
      steps:[
        {prompt:'Jouez le Garde sur la case centrale B1.',why:'Son influence en croix fait passer la case A1 au rang 2 !'},
        {prompt:'Jouez maintenant l’Éléphadunk (rang 2) sur A1 !',why:'Ses 4 points dominent la ligne supérieure pour gagner 4 à 0.'},
      ],
      takeaway:'À retenir : empilez les pions tôt pour débloquer vos cartes de rang 2 et 3.',
    },
    'lane-scoring':{
      title:'Leçon 2 : Score ligne par ligne',
      summary:'Une ligne perdue rapporte 0 point ! Abandonnez une ligne forte ennemie pour gagner les deux autres.',
      steps:[
        {prompt:'Ignorez la ligne A (6 pts ennemis) et jouez Éléphadunk en B1 !',why:'4 bat 3 en ligne B : vous sécurisez 4 points.'},
        {prompt:'Jouez Quetzalcoatl en C1 pour remporter la ligne C 3 à 2 !',why:'4 + 3 = 7 points, dépassant les 6 points adverses de la ligne A !'},
      ],
      takeaway:'À retenir : seul le vainqueur de chaque ligne marque des points.',
    },
    'combo-replace':{
      title:'Leçon 3 : Affaiblissement, aura et remplacement',
      summary:'Enchaînez destruction à 0, aura de renforcement et transfert par remplacement.',
      steps:[
        {prompt:'Jouez l’Archidragoon en B2 face au Garde antiémeute.',why:'-3 de puissance réduit l’ennemi à 0 et le détruit !'},
        {prompt:'Jouez le Crabe cristallin en C2 sous l’Archidragoon.',why:'Son aura donne +2 en B2 et égalise à 10 partout.'},
        {prompt:'Jouez le Griffon en remplacement sur l’Éléphadunk en C1 !',why:'Griffon transfère 4 de puissance en B2 pour gagner 11 à 10 !'},
      ],
      takeaway:'À retenir : une carte à 0 est détruite, et le remplacement recycle sa puissance.',
    },
  },
  de:{
    'territory-ranks':{
      title:'Lektion 1: Gebiet & Ränge',
      summary:'Staple Figuren von Rang 1 auf Rang 2, um stärkere Karten auszuspielen.',
      steps:[
        {prompt:'Spiele den Sicherheitsbeamten auf das Mittelfeld B1.',why:'Sein Kreuzeinfluss wertet A1 darüber auf Rang 2 auf!'},
        {prompt:'Spiele nun den Rang-2-Elphadunk auf A1!',why:'Mit 4 Stärke gewinnst du die obere Reihe und das Match 4:0.'},
      ],
      takeaway:'Merke: Erhöhe früh deine Feldränge, um Rang-2/3-Karten freizuschalten.',
    },
    'lane-scoring':{
      title:'Lektion 2: Reihen-Wertung',
      summary:'Eine verlorene Reihe bringt 0 Punkte! Gib eine starke Gegnerreihe auf und gewinne die anderen zwei.',
      steps:[
        {prompt:'Ignoriere Reihe A (6 Gegnerpunkte) und spiele Elphadunk auf B1!',why:'4 schlägt 3 in Reihe B und sichert 4 Punkte.'},
        {prompt:'Spiele Quetzalcoatl auf C1, um Reihe C mit 3:2 zu gewinnen!',why:'4 + 3 = 7 Punkte schlagen die 6 Gegnerpunkte aus Reihe A!'},
      ],
      takeaway:'Merke: Nur der Sieger jeder Reihe erhält Punkte.',
    },
    'combo-replace':{
      title:'Lektion 3: Schwächung, Aura & Ersetzung',
      summary:'Verkette Zerstörung bei 0 Stärke, Aura-Stärkung und Ersetzungs-Transfer.',
      steps:[
        {prompt:'Spiele den Erzdrachen auf B2 vor dem gegnerischen Soldaten.',why:'-3 Stärke senkt den Gegner auf 0 und zerstört ihn sofort!'},
        {prompt:'Spiele die Kristallkrabbe auf C2 unter dem Erzdrachen.',why:'Ihre Aura gibt +2 auf B2 und gleicht zum 10:10 aus.'},
        {prompt:'Ersetze Elphadunk auf C1 durch den Greifen!',why:'Der Greif überträgt 4 Stärke nach B2 zum 11:10-Sieg!'},
      ],
      takeaway:'Merke: Karten bei 0 Stärke werden zerstört; Ersetzungen bündeln Stärke für den Sieg.',
    },
  },
  it:{
    'territory-ranks':{
      title:'Lezione 1: Territorio e gradi',
      summary:'Impila le pedine dal grado 1 al grado 2 per schierare carte più potenti.',
      steps:[
        {prompt:'Gioca l’Agente di sicurezza sulla casella centrale B1.',why:'La sua influenza a croce promuove A1 al grado 2!'},
        {prompt:'Ora gioca Elphadunk (grado 2) su A1!',why:'Con 4 di forza domina la fila superiore e vince 4 a 0.'},
      ],
      takeaway:'Ricorda: potenzia presto il grado delle caselle per giocare carte di grado 2–3.',
    },
    'lane-scoring':{
      title:'Lezione 2: Punteggio a fila singola',
      summary:'Perdere una fila dà 0 punti! Lascia una fila nemica forte per conquistare le altre due.',
      steps:[
        {prompt:'Ignora la fila A (6 punti nemici) e gioca Elphadunk su B1!',why:'4 batte 3 in fila B, assicurandoti 4 punti.'},
        {prompt:'Gioca Quetzalcoatl su C1 per vincere la fila C 3 a 2!',why:'4 + 3 = 7 punti, superando i 6 punti nemici della fila A!'},
      ],
      takeaway:'Ricorda: solo il vincitore di ogni fila ottiene punti.',
    },
    'combo-replace':{
      title:'Lezione 3: Indebolimento, aura e sostituzione',
      summary:'Concatena distruzione a 0, aura di potenziamento e trasferimento per sostituzione.',
      steps:[
        {prompt:'Gioca Arcidrago su B2 davanti al nemico.',why:'-3 di forza porta il nemico a 0 e lo distrugge!'},
        {prompt:'Gioca Granchio cristallino su C2 sotto Arcidrago.',why:'La sua aura conferisce +2 su B2 pareggiando 10 a 10.'},
        {prompt:'Gioca Grifone per sostituire Elphadunk su C1!',why:'Grifone trasferisce 4 di forza su B2 per vincere 11 a 10!'},
      ],
      takeaway:'Ricorda: a 0 forza una carta viene distrutta; le sostituzioni concentrano il potere.',
    },
  },
  'es-ES':{
    'territory-ranks':{
      title:'Lección 1: Territorio y rangos',
      summary:'Apila peones del rango 1 al rango 2 para desplegar cartas más fuertes.',
      steps:[
        {prompt:'Juega al Guardia en la casilla central B1.',why:'Su influencia en cruz sube la casilla A1 a rango 2.'},
        {prompt:'¡Ahora juega a Elphadunk (rango 2) en A1!',why:'Sus 4 de fuerza dominan la fila superior y ganan 4 a 0.'},
      ],
      takeaway:'Clave: sube el rango de tus casillas pronto para jugar cartas de rango 2 y 3.',
    },
    'lane-scoring':{
      title:'Lección 2: Puntuación por fila',
      summary:'Perder una fila da 0 puntos. Abandona la fila fuerte rival para ganar las otras dos.',
      steps:[
        {prompt:'Ignora la fila A (6 pts rivales) y juega Elphadunk en B1.',why:'4 supera a 3 en la fila B, asegurando 4 puntos.'},
        {prompt:'Juega Quetzalcóatl en C1 para ganar la fila C 3 a 2.',why:'4 + 3 = 7 puntos, superando los 6 puntos rivales de la fila A.'},
      ],
      takeaway:'Clave: solo puntúa quien gana cada fila.',
    },
    'combo-replace':{
      title:'Lección 3: Debilitamiento, aura y sustitución',
      summary:'Encadena destrucción a 0, aura de mejora y transferencia por sustitución.',
      steps:[
        {prompt:'Juega Archidragón en B2 frente al enemigo.',why:'-3 de fuerza reduce al rival a 0 y lo destruye.'},
        {prompt:'Juega Cangrejo cristalino en C2 debajo de Archidragón.',why:'Su aura da +2 en B2 e iguala el marcador a 10:10.'},
        {prompt:'Juega Grifo sustituyendo a Elphadunk en C1.',why:'Grifo transfiere 4 de fuerza a B2 para ganar 11:10.'},
      ],
      takeaway:'Clave: llegar a 0 destruye la carta y las sustituciones reciclan poder para remontar.',
    },
  },
  'es-419':{
    'territory-ranks':{
      title:'Lección 1: Territorio y rangos',
      summary:'Apila peones del rango 1 al rango 2 para jugar cartas más poderosas.',
      steps:[
        {prompt:'Juega al Guardia en la casilla central B1.',why:'Su influencia en cruz sube la casilla A1 a rango 2.'},
        {prompt:'¡Ahora juega a Elphadunk (rango 2) en A1!',why:'Sus 4 de fuerza dominan la fila superior y ganan 4 a 0.'},
      ],
      takeaway:'Clave: sube el rango de tus casillas temprano para jugar cartas de rango 2 y 3.',
    },
    'lane-scoring':{
      title:'Lección 2: Puntaje por fila',
      summary:'Perder una fila da 0 puntos. Cede la fila fuerte rival para ganar las otras dos.',
      steps:[
        {prompt:'Ignora la fila A (6 pts rivales) y juega Elphadunk en B1.',why:'4 supera a 3 en la fila B, asegurando 4 puntos.'},
        {prompt:'Juega Quetzalcóatl en C1 para ganar la fila C 3 a 2.',why:'4 + 3 = 7 puntos, superando los 6 puntos rivales de la fila A.'},
      ],
      takeaway:'Clave: solo suma puntos quien gana cada fila.',
    },
    'combo-replace':{
      title:'Lección 3: Debilitamiento, aura y reemplazo',
      summary:'Encadena destrucción a 0, aura de mejora y transferencia por reemplazo.',
      steps:[
        {prompt:'Juega Archidragón en B2 frente al enemigo.',why:'-3 de fuerza deja al rival en 0 y lo destruye.'},
        {prompt:'Juega Cangrejo cristalino en C2 debajo de Archidragón.',why:'Su aura da +2 en B2 y empata el marcador 10:10.'},
        {prompt:'Juega Grifo reemplazando a Elphadunk en C1.',why:'Grifo transfiere 4 de fuerza a B2 para ganar 11:10.'},
      ],
      takeaway:'Clave: llegar a 0 destruye la carta y los reemplazos reciclan poder para ganar.',
    },
  },
  'pt-BR':{
    'territory-ranks':{
      title:'Lição 1: Território e níveis',
      summary:'Empilhe peões do nível 1 para o nível 2 para jogar cartas mais fortes.',
      steps:[
        {prompt:'Jogue o Oficial de Segurança na casa central B1.',why:'Sua influência em cruz eleva a casa A1 para o nível 2!'},
        {prompt:'Agora jogue Elphadunk (nível 2) em A1!',why:'Com 4 de poder ele vence a fileira superior por 4 a 0.'},
      ],
      takeaway:'Dica: eleve cedo o nível das casas para liberar cartas de nível 2 e 3.',
    },
    'lane-scoring':{
      title:'Lição 2: Pontuação por fileira',
      summary:'Perder uma fileira dá 0 pontos! Abandone a fileira forte do rival para vencer as outras duas.',
      steps:[
        {prompt:'Ignore a fileira A (6 pts inimigos) e jogue Elphadunk em B1!',why:'4 vence 3 na fileira B, garantindo 4 pontos.'},
        {prompt:'Jogue Quetzalcoatl em C1 para vencer a fileira C por 3 a 2!',why:'4 + 3 = 7 pontos superam os 6 pontos inimigos da fileira A!'},
      ],
      takeaway:'Dica: apenas o vencedor de cada fileira pontua.',
    },
    'combo-replace':{
      title:'Lição 3: Enfraquecimento, aura e substituição',
      summary:'Encadeie destruição a 0, aura de fortalecimento e transferência por substituição.',
      steps:[
        {prompt:'Jogue Arquidragão em B2 diante do inimigo.',why:'-3 de poder zera o inimigo e o destrói na hora!'},
        {prompt:'Jogue Caranguejo Cristalino em C2 abaixo do Arquidragão.',why:'Sua aura dá +2 em B2 e empata o placar em 10 a 10.'},
        {prompt:'Jogue Grifo substituindo Elphadunk em C1!',why:'Grifo transfere 4 de poder para B2, virando para 11 a 10!'},
      ],
      takeaway:'Dica: poder 0 destrói a carta e substituições reciclam poder para virar o jogo.',
    },
  },
};

export function tutorialLessonText(id:LessonId,locale:Locale='en'):LocalizedLessonText {
  return (TUTORIAL_TEXT[locale]??TUTORIAL_TEXT.en)[id];
}
