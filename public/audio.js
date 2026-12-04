let context;
let master;
let score;
let effects;
let drum;
let scheduler;
let scene='home';
let prefs={volume:55,music:true,sfx:true,mute:false};
let beat=0;
let nextBeat=0;

const tracks={
  home:{bpm:111,lead:'sine',bass:48,notes:[72,76,79,0,74,0,76,81,79,0,76,72,74,71,0,67]},
  lobby:{bpm:96,lead:'triangle',bass:45,notes:[69,0,72,76,0,74,0,72,67,0,71,74,0,76,72,0]},
  tutorial:{bpm:83,lead:'sine',bass:53,notes:[77,0,0,81,0,84,81,0,76,0,0,79,0,81,79,0]},
  pick:{bpm:117,lead:'triangle',bass:50,notes:[74,77,0,81,0,77,79,0,81,84,0,79,77,0,74,0]},
  mind:{bpm:91,lead:'triangle',bass:43,notes:[67,0,70,0,74,72,0,70,65,0,69,0,72,70,0,66]},
  reflex:{bpm:146,lead:'square',bass:45,notes:[76,0,76,79,81,0,79,76,74,0,74,77,79,77,76,0]},
  survival:{bpm:124,lead:'sawtooth',bass:41,notes:[65,0,68,0,72,68,0,70,63,0,67,0,70,67,0,68]},
  puzzle:{bpm:104,lead:'sine',bass:55,notes:[79,83,86,0,0,86,83,0,81,84,88,0,0,86,84,0]},
  luck:{bpm:132,lead:'triangle',bass:50,notes:[74,78,81,86,0,83,81,78,73,76,79,85,0,81,78,76]},
  'arena-stars':{bpm:156,lead:'square',bass:48,notes:[72,79,84,0,79,81,86,0,74,81,86,89,0,84,81,79]},
  'arena-crown':{bpm:145,lead:'triangle',bass:45,notes:[69,0,76,72,0,79,76,67,0,74,71,0,74,79,76,0]},
  'arena-zone':{bpm:150,lead:'sawtooth',bass:46,notes:[70,77,0,75,79,0,82,77,70,0,74,77,0,84,81,77]},
  'arena-bomb':{bpm:166,lead:'square',bass:41,notes:[66,66,0,78,63,0,66,75,65,65,0,77,64,67,79,0]},
  'arena-ball':{bpm:151,lead:'triangle',bass:49,notes:[73,77,80,0,85,0,80,77,75,79,82,0,87,82,79,0]},
  result:{bpm:105,lead:'sine',bass:48,notes:[76,0,79,81,84,0,81,0,74,0,77,79,84,0,79,0]},
  final:{bpm:120,lead:'triangle',bass:53,notes:[77,81,84,89,0,89,84,81,79,82,86,91,0,89,86,82]}
};

const cues={
  tap:{notes:[72],voice:'sine',size:.045},
  press:{notes:[79,84],voice:'sine',size:.064,gap:.031},
  ready:{notes:[72,76,84],voice:'triangle',size:.09},
  join:{notes:[67,72,79],voice:'triangle',size:.09},
  reaction:{notes:[84,79,88],voice:'sine',size:.075,gap:.029},
  chat:{notes:[76,81],voice:'sine',size:.07},
  received:{notes:[76,80],voice:'sine',size:.07},
  correct:{notes:[74,81,86],voice:'triangle',size:.083,gap:.038},
  wrong:{notes:[58,51],voice:'square',size:.063},
  combo:{notes:[72,79,84,88,91],voice:'triangle',size:.085,gap:.038},
  roll:{notes:[52,55,60,64,67,72,76,79],voice:'triangle',size:.1,gap:.12},
  reveal:{notes:[71,76,83],voice:'triangle',size:.11},
  count:{notes:[57],voice:'triangle',size:.089},
  urgent:{notes:[69],voice:'square',size:.045},
  go:{notes:[67,72,79,84],voice:'triangle',size:.093,gap:.041},
  switch:{notes:[74],voice:'sine',size:.045},
  result:{notes:[64,67,72,76],voice:'triangle',size:.10,gap:.085},
  event:{notes:[60,63,71,75],voice:'triangle',size:.095},
  item:{notes:[65,70,77,82],voice:'sine',size:.083},
  final:{notes:[60,64,67,72,0,74,76,79,84],voice:'triangle',size:.14,gap:.086},
  arenaDash:{notes:[52,67,79],voice:'triangle',size:.10,gap:.022},
  arenaHit:{notes:[51,48,42],voice:'square',size:.08,gap:.032},
  arenaStar:{notes:[81,86,93],voice:'sine',size:.09,gap:.027},
  arenaBump:{notes:[60,77],voice:'triangle',size:.115,gap:.03},
  arenaCrown:{notes:[62,66,74,86],voice:'triangle',size:.11,gap:.055},
  arenaEvent:{notes:[53,58,65,58],voice:'square',size:.06,gap:.065},
  arenaPickup:{notes:[74,82,88],voice:'sine',size:.095,gap:.048},
  arenaPower:{notes:[57,64,69,78],voice:'triangle',size:.108,gap:.033},
  arenaBoom:{notes:[54,49,41,37],voice:'sawtooth',size:.11,gap:.035},
  arenaPass:{notes:[63,75,73],voice:'square',size:.058,gap:.024},
  arenaGoal:{notes:[67,72,76,79,84,91],voice:'triangle',size:.131,gap:.048},
  arenaCore:{notes:[48,60,72,76,84,88,96],voice:'triangle',size:.15,gap:.045},
  error:{notes:[61,54],voice:'triangle',size:.069}
};

const frequency=midi=>440*2**((midi-69)/12);
function note(midi,when,seconds,voice,amplitude,destination) {
  if (!midi || !context) return;
  const oscillator=context.createOscillator();
  const gain=context.createGain();
  oscillator.type=voice;
  oscillator.frequency.value=frequency(midi);
  gain.gain.setValueAtTime(.0001,when);
  gain.gain.linearRampToValueAtTime(amplitude,when+Math.min(.012,seconds/3));
  gain.gain.exponentialRampToValueAtTime(.0001,when+seconds);
  oscillator.connect(gain).connect(destination);
  oscillator.start(when);
  oscillator.stop(when+seconds+.015);
}

function percussion(when,kind) {
  if (kind==='kick') {
    const oscillator=context.createOscillator();
    const gain=context.createGain();
    oscillator.frequency.setValueAtTime(125,when);
    oscillator.frequency.exponentialRampToValueAtTime(47,when+.105);
    gain.gain.setValueAtTime(.085,when);
    gain.gain.exponentialRampToValueAtTime(.0001,when+.14);
    oscillator.connect(gain).connect(score);
    oscillator.start(when);
    oscillator.stop(when+.15);
    return;
  }
  const source=context.createBufferSource();
  const high=context.createBiquadFilter();
  const gain=context.createGain();
  const loud=kind==='clap';
  source.buffer=drum;
  high.type='highpass';
  high.frequency.value=loud?1400:7000;
  gain.gain.setValueAtTime(loud?.048:.027,when);
  gain.gain.exponentialRampToValueAtTime(.0001,when+(loud?.09:.033));
  source.connect(high).connect(gain).connect(score);
  source.start(when);
  source.stop(when+.105);
}

function runMusic() {
  const track=tracks[scene];
  if (!track || !prefs.music || prefs.mute || !context || context.state!=='running' || document.hidden) return;
  const time=context.currentTime;
  const step=30/track.bpm;
  if (nextBeat<time) nextBeat=time+.04;
  while (nextBeat<time+.13) {
    const i=beat%16;
    const lead=track.notes[i];
    const brightness=['square','sawtooth'].includes(track.lead)?.032:.067;
    const bass=track.bass+([0,0,5,7][Math.floor(beat/16)%4]);
    note(lead,nextBeat,step*.78,track.lead,brightness,score);
    if (i%4===0) note(bass+(i===8?7:0),nextBeat,step*1.45,'triangle',.09,score);
    if (track.bpm>=110 && i%4===0) percussion(nextBeat,'kick');
    if (track.bpm>=110 && i%4===2) percussion(nextBeat,'clap');
    if (track.bpm>=120 && i%2===1) percussion(nextBeat,'hat');
    if (track.bpm<105 && i%8===0) note(bass+24,nextBeat,step*2.4,'sine',.027,score);
    beat++;
    nextBeat+=step;
  }
}

function volume() {
  if (!context) return;
  const time=context.currentTime;
  master.gain.setTargetAtTime(prefs.mute?0:prefs.volume/100,time,.04);
  score.gain.setTargetAtTime(prefs.music?.68:0,time,.04);
  effects.gain.setTargetAtTime(prefs.sfx?.85:0,time,.022);
}

export function audioPrefs(next) {
  prefs=next;
  volume();
}
export function setSoundScene(next) {
  if (scene===next) return;
  scene=next;
  beat=0;
  if (context) {
    nextBeat=context.currentTime+.17;
    score.gain.cancelScheduledValues(context.currentTime);
    score.gain.setTargetAtTime(0,context.currentTime,.035);
    score.gain.setTargetAtTime(prefs.music?.68:0,context.currentTime+.12,.05);
  }
}

export function unlockAudio() {
  const Audio=window.AudioContext||window.webkitAudioContext;
  if (!Audio) return;
  try {
    if (!context) {
      context=new Audio();
      master=context.createGain();
      score=context.createGain();
      effects=context.createGain();
      score.connect(master);
      effects.connect(master);
      master.connect(context.destination);
      drum=context.createBuffer(1,Math.ceil(context.sampleRate*.12),context.sampleRate);
      const samples=drum.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
      scheduler=setInterval(runMusic,65);
      window.addEventListener('pagehide',event=>{if (!event.persisted) clearInterval(scheduler);});
      volume();
    }
    if (context.state!=='running') context.resume().catch(()=>{});
  } catch { /* audio output is optional */ }
}
const last=new Map();
export function sound(kind) {
  if (!context || context.state!=='running' || !prefs.sfx || prefs.mute || document.hidden) return;
  const cue=cues[kind];
  if (!cue) return;
  const time=context.currentTime;
  if (time-(last.get(kind)??-1)<.10) return;
  last.set(kind,time);
  cue.notes.forEach((midi,i)=>note(midi,time+.008+i*(cue.gap??.075),.18,cue.voice,cue.size,effects));
}
