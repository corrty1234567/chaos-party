import { staged,answerText,choose,pick,shuffle,count,int } from './common.js';
const bank = [
  ['太陽系中哪顆行星自轉一圈比公轉一圈更久？','金星',['水星','海王星','火星'],'https://science.nasa.gov/venus/venus-facts/'],
  ['太陽系最大的衛星是哪一顆？','木衛三',['木衛二','土衛六','海衛一'],'https://science.nasa.gov/jupiter/moons/ganymede/facts/'],
  ['哪顆行星與太陽距離最遠？','海王星',['天王星','土星','木星'],'https://science.nasa.gov/resource/solar-system-sizes/'],
  ['水星繞太陽公轉一圈大約是幾個地球日？','88 天',['77 天','110 天','116 天'],'https://spaceplace.nasa.gov/years-on-other-planets/en/'],
  ['太陽系直徑最大的行星是哪一顆？','木星',['土星','海王星','天王星'],'https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system/'],
  ['火星有幾顆天然衛星？','2 顆',['1 顆','3 顆','4 顆'],'https://nssdc.gsfc.nasa.gov/planetary/factsheet/'],
  ['臺灣最高峰玉山主峰的海拔約幾公尺？','3,952 公尺',['3,886 公尺','4,018 公尺','3,748 公尺'],'https://www.ysnp.gov.tw/StaticPage/Mountain'],
  ['現存最大的動物是哪一種？','藍鯨',['抹香鯨','鯨鯊','巨型烏賊'],'https://www.fisheries.noaa.gov/species/blue-whale'],
  ['莫氏硬度為 10 的天然礦物是什麼？','鑽石',['剛玉','黃玉','石英'],'https://pubs.usgs.gov/gip/gemstones/mineral.html']
];
const normalize = v => v.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
function canonical(v) {
  const normalized=normalize(v);
  const aliases={'venus':'金星','ganymede':'木衛三','甘尼米德':'木衛三','neptune':'海王星','88':'88天','jupiter':'木星','2':'2顆','兩顆':'2顆','兩':'2顆','二':'2顆','3952':'3952公尺','3952m':'3952公尺','3952米':'3952公尺','bluewhale':'藍鯨','diamond':'鑽石','金剛石':'鑽石'};
  return Object.hasOwn(aliases,normalized)?aliases[normalized]:normalized;
}
export default staged('trivia',{
  steps:2,
  init(ctx) {
    const question=pick(bank.filter(q=>q[0]!==ctx.lastTrivia));
    ctx.rememberTrivia?.(question[0]);
    return { question, options:[] };
  },
  view(s,id) {
    return {prompt:s.question[0],hint:s.stage===0?'編造一個看似正確的答案。':'找出正確答案。你無法選自己的答案。',control:s.stage===0?answerText('輸入你的假答案',35):choose(s.options.filter(o=>!o.authors.includes(id)).map(o=>[o.key,o.text]))};
  },
  bot(s,id) {
    if (!s.stage) return pick(s.question[2]);
    const options=s.options.filter(o=>!o.authors.includes(id));
    return int(0,2)===0 ? options.find(o=>o.correct).key : pick(options).key;
  },
  resolve(s,ctx) {
    if (!s.stage) {
      const correct=canonical(s.question[1]);
      const options=new Map([[correct,{text:s.question[1],authors:[],correct:true}]]);
      for (const [id,input] of s.answers) {
        const key=canonical(input);
        if (!key || key===correct) { s.active.delete(id); continue; }
        if (!options.has(key)) options.set(key,{text:input.trim(),authors:[],correct:false});
        options.get(key).authors.push(id);
      }
      for (const text of s.question[2]) {
        if (options.size>=4) break;
        const key=canonical(text);
        if (!options.has(key)) options.set(key,{text,authors:[],correct:false});
      }
      s.options=shuffle([...options.values()]).map((o,key)=>({...o,key}));
      return;
    }
    for (const [id,key] of s.answers) {
      const option=s.options.find(o=>o.key===key);
      if (option.correct) s.scores[id]+=60;
      else for (const author of option.authors) { s.scores[author]+=Math.round(35/option.authors.length); if (!ctx.players.find(p=>p.id===id)?.bot) count(s,author,'bluff'); }
    }
    s.notes.push(`正確答案：${s.question[1]}。`,{source:s.question[3]});
  }
});
