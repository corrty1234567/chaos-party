let context;
let settings;
let music;
let step=0;
const phrase=[110,0,164.81,130.81,110,0,196,164.81,98,0,146.83,123.47,98,0,146.83,196];

function tone(hz,offset,seconds,type='triangle',volume=.12) {
  if (!context || context.state!=='running' || !settings || settings.mute || !settings.volume || !hz) return;
  const oscillator=context.createOscillator();
  const amp=context.createGain();
  const now=context.currentTime+offset;
  oscillator.type=type;
  oscillator.frequency.value=hz;
  amp.gain.setValueAtTime(.001,now);
  amp.gain.exponentialRampToValueAtTime(Math.max(.002,volume*settings.volume/100),now+.025);
  amp.gain.exponentialRampToValueAtTime(.001,now+seconds);
  oscillator.connect(amp).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now+seconds+.03);
}
export function audioPrefs(prefs) {
  settings=prefs;
  if (!context || !prefs.music || prefs.mute || !prefs.volume) {
    clearInterval(music);
    music=undefined;
  } else if (!music) {
    music=setInterval(()=>{
      if (document.hidden) return;
      const note=phrase[step++%phrase.length];
      tone(note,0,.26,'sine',.065);
      if (step%4===1) tone(note*3,0,.36,'triangle',.026);
    },325);
  }
}
export function unlockAudio() {
  const Audio=window.AudioContext||window.webkitAudioContext;
  if (!Audio) return;
  try {
    context??=new Audio();
    if (context.state!=='running') context.resume().catch(()=>{});
    if (settings) audioPrefs(settings);
  } catch { /* audio output is optional */ }
}
export function sound(kind) {
  const melody={press:[470],count:[360],go:[440,659],result:[480,600,720],final:[392,494,587,784,988]};
  (melody[kind]??melody.press).forEach((note,i)=>tone(note,i*.075,kind==='final'?.35:.13,'triangle',kind==='press'?.055:.15));
}
