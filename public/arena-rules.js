export const arenaModes={
  'arena-stars':{id:'arena-stars',arena:true,name:'搶星亂鬥',icon:'✦',category:'reflex',seconds:36,goal:'踩到星星就得分。用衝刺撞飛對手，搶走掉出的星星。',sub:'藍星 +1 · 金星 +3'},
  'arena-crown':{id:'arena-crown',arena:true,name:'皇冠追逐',icon:'♛',category:'survival',seconds:36,goal:'戴著皇冠每秒得分。看準持有者，用衝刺撞他就能搶走皇冠。',sub:'皇冠在場地中央開局'},
  'arena-zone':{id:'arena-zone',arena:true,name:'熱區爭奪',icon:'◎',category:'survival',seconds:36,goal:'站在發光的圈裡得分。用衝刺把對手推出去，獨佔熱區加倍。',sub:'圈會換位置，跟著地上的指示跑'},
  'arena-bomb':{id:'arena-bomb',arena:true,name:'爆彈接力',icon:'💣',category:'survival',seconds:34,goal:'炸彈在你身上？衝刺撞人把它傳走。爆炸時安全的玩家得分。',sub:'傳得越快越有利，倒數會跟著炸彈'},
  'arena-ball':{id:'arena-ball',arena:true,name:'狂撞彈珠',icon:'◉',category:'reflex',seconds:38,goal:'用衝刺把彈珠撞進金色球門。最後撞球的人拿分。',sub:'利用牆面反彈，球門進球後會換位'}
};

export const arenaPowers={
  shield:{name:'護盾',icon:'◇',color:'#a7f6e0',hint:'擋下下一次撞擊'},
  shock:{name:'衝擊波',icon:'✷',color:'#ff9cc5',hint:'把附近對手擊飛'},
  blink:{name:'瞬移',icon:'ϟ',color:'#b1bdff',hint:'往面向的方向跳躍一段'},
  magnet:{name:'磁鐵',icon:'⊂',color:'#ffdf84',hint:'擴大拾取星星和道具的範圍'},
  mine:{name:'彈跳地雷',icon:'▲',color:'#ffa885',hint:'在腳下放一顆擊飛對手的地雷'}
};

export const arenaWorld={w:1320,h:820,radius:21};
export const arenaCorePoints=10;

const starRounds=[
  {name:'搶星開局',seconds:28,events:[[.33,'gold'],[.65,'gold']]},
  {name:'金星空投',seconds:30,events:[[.26,'vault'],[.62,'vault']]},
  {name:'衝刺搶星',seconds:30,events:[[.25,'rush'],[.49,'vault'],[.71,'rush']]},
  {name:'雙區空投',seconds:30,events:[[.24,'twins'],[.62,'twins']]},
  {name:'雙倍搶星',seconds:31,events:[[.24,'vault'],[.47,'double'],[.70,'gold']]},
  {name:'金星滿場',seconds:31,events:[[.23,'gold'],[.46,'twins'],[.71,'double']]}
];
const starFinal={name:'決勝搶星',seconds:33,events:[[.20,'twins'],[.47,'gold'],[.68,'finale']]};

export function starRoundFor(round,total) {
  if (round===total&&total>1) return starFinal;
  return starRounds[(round-1)%starRounds.length];
}

const platforms=[
  {name:'磁暴廣場',floor:'#284779',grid:'#36598e',edge:'#8ec5ff',
    walls:[[345,240,118,50],[857,530,118,50],[345,530,118,50],[857,240,118,50],[630,260,60,58],[630,502,60,58]],
    points:[[660,410],[220,410],[1100,410],[660,140],[660,680]]},
  {name:'折線跑道',floor:'#37477f',grid:'#48598e',edge:'#baaaff',
    walls:[[310,285,76,250],[934,285,76,250],[515,220,290,40],[515,560,290,40]],
    points:[[660,410],[168,640],[1152,175],[1152,640],[168,175]]},
  {name:'霓虹樞紐',floor:'#245368',grid:'#34657d',edge:'#6cf0d7',
    walls:[[460,319,55,182],[805,319,55,182],[595,150,130,53],[595,617,130,53],[210,390,110,40],[1000,390,110,40]],
    points:[[660,410],[300,185],[1020,635],[1020,185],[300,635]]},
  {name:'脈衝港',floor:'#304c74',grid:'#405c87',edge:'#ffcb82',
    walls:[[370,182,170,48],[780,590,170,48],[370,590,170,48],[780,182,170,48],[275,360,62,100],[983,360,62,100]],
    points:[[660,410],[185,410],[1135,410],[655,158],[655,662]]},
  {name:'電光迴廊',floor:'#254f73',grid:'#3a668c',edge:'#b3e5ff',
    walls:[[430,388,92,52],[798,380,92,52],[565,194,48,107],[707,519,48,107],[230,202,82,54],[1008,564,82,54]],
    points:[[660,410],[225,410],[1095,410],[675,133],[675,685]]}
];

export const starArenaLayout=platforms.length;
export const arenaLayouts=[...platforms,
  {name:'星爆競技場',floor:'#1d3478',grid:'#4165a4',edge:'#80f4ff',walls:[],
    points:[[660,410],[300,230],[1020,590],[1020,230],[300,590]]}
];
export const spawnPoints=Array.from({length:16},(_,i)=>{
  const angle=(i/16)*Math.PI*2;
  return [Math.round(660+460*Math.cos(angle)),Math.round(410+280*Math.sin(angle))];
});
