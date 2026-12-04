const boardRank = (players,index) => players.findIndex(p=>p.score===players[index].score)+1;
export function board(players) {
  return [...players].sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id)).map((p,i,list)=>({
    id:p.id,name:p.name,avatar:p.avatar,color:p.color,bot:p.bot,score:p.score,rank:boardRank(list,i),gap:i?list[i-1].score-p.score:0
  }));
}

export function rankRound(players,result,multiplier,round) {
  const ordered=[...players].filter(p=>result.active.has(p.id)).sort((a,b)=>result.scores[b.id]-result.scores[a.id]);
  const rows=[];
  for (let start=0;start<ordered.length;) {
    let end=start+1;
    const raw=result.scores[ordered[start].id];
    while (end<ordered.length && result.scores[ordered[end].id]===raw) end++;
    const rank=(start+1+end)/2;
    const base=result.noPoints?0:result.scoring==='raw'?raw:Math.round(20+80*(players.length-rank)/Math.max(1,players.length-1));
    for (const p of ordered.slice(start,end)) {
      const effects=p.effects.filter(effect=>effect.round===round).map(effect=>effect.id);
      let points=Math.round(base*multiplier*(effects.includes('double')?2:1)*(effects.includes('underdog')?1.5:1));
      if (base && effects.includes('insurance')) points=Math.max(points,50);
      if (base && start<3 && effects.includes('comeback')) points+=30;
      rows.push({id:p.id,rank,points,raw});
      p.score+=points;
      if (start===1 && !result.noPoints) p.stats.second=(p.stats.second??0)+1;
    }
    start=end;
  }
  for (const p of players) if (!result.active.has(p.id)) rows.push({id:p.id,rank:null,points:0,raw:null});
  return rows;
}

export function awards(players,ranking) {
  if (!ranking.length) return [];
  const wins=[];
  const add=(title,row,detail)=>wins.push({title,id:row.id,detail});
  for (const row of ranking.filter(p=>p.rank===1)) add('混亂之王',row,`${row.score} 分`);
  for (const row of ranking.filter(p=>p.rank!==1&&p.score===ranking.at(-1).score)) add('雖敗猶榮',row,`${row.score} 分`);
  const titles={
    betrayal:['背刺之王','成功單方面背叛最多'], math:['數學鬼才','數學遊戲表現最佳'], timer:['人體計時器','計時誤差最小'],
    bluff:['老千大師','成功騙到最多玩家'], luck:['純靠賽冠軍','運氣類遊戲累積成績最佳'], reaction:['反應怪物','反應力遊戲累積成績最佳'],
    rise:['逆風戰神','單輪排名進步最多'], fall:['高開低走','首輪至最終排名下降最多'], survival:['大難不死','生存類遊戲累積成績最佳'],
    disrupt:['友誼粉碎機','成功使用最多干擾道具'], negative:['冤種代表','遭遇最多負面效果'], second:['萬年第二','第二名次數最多']
  };
  for (const [key,[title,detail]] of Object.entries(titles)) {
    const max=Math.max(0,...players.map(p=>p.stats[key]??0));
    if (!max) continue;
    for (const p of players.filter(p=>p.stats[key]===max)) add(title,p,detail);
  }
  return wins;
}
