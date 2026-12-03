export const arenaModes={
  'arena-stars':{id:'arena-stars',arena:true,name:'搶星亂鬥',icon:'✦',category:'reflex',seconds:36,goal:'踩到星星就得分。用衝刺撞飛對手，搶走掉出的星星。',sub:'藍星 +1 · 金星 +3'},
  'arena-crown':{id:'arena-crown',arena:true,name:'皇冠追逐',icon:'♛',category:'survival',seconds:36,goal:'戴著皇冠每秒得分。看準持有者，用衝刺撞他就能搶走皇冠。',sub:'皇冠在場地中央開局'},
  'arena-zone':{id:'arena-zone',arena:true,name:'熱區爭奪',icon:'◎',category:'survival',seconds:36,goal:'站在發光的圈裡得分。用衝刺把對手推出去，獨佔熱區加倍。',sub:'圈會換位置，跟著地上的指示跑'}
};

export const arenaWorld={w:1320,h:820,radius:21};

const platforms=[
  {name:'磁暴廣場',floor:'#284779',grid:'#36598e',edge:'#8ec5ff',
    walls:[[345,240,118,50],[857,530,118,50],[345,530,118,50],[857,240,118,50],[630,260,60,58],[630,502,60,58]],
    points:[[660,410],[220,410],[1100,410],[660,140],[660,680]]},
  {name:'折線跑道',floor:'#37477f',grid:'#48598e',edge:'#baaaff',
    walls:[[310,285,76,250],[934,285,76,250],[515,220,290,40],[515,560,290,40]],
    points:[[660,410],[168,640],[1152,175],[1152,640],[168,175]]},
  {name:'霓虹樞紐',floor:'#245368',grid:'#34657d',edge:'#6cf0d7',
    walls:[[460,319,55,182],[805,319,55,182],[595,150,130,53],[595,617,130,53],[210,390,110,40],[1000,390,110,40]],
    points:[[660,410],[300,185],[1020,635],[1020,185],[300,635]]}
];

export const arenaLayouts=platforms;
export const spawnPoints=Array.from({length:16},(_,i)=>{
  const angle=(i/16)*Math.PI*2;
  return [Math.round(660+460*Math.cos(angle)),Math.round(410+280*Math.sin(angle))];
});
