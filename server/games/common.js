import { randomInt } from 'node:crypto';
import { catalog } from '../../public/catalog.js';

export const int = (low, high) => randomInt(low, high + 1);
export const pick = list => list[int(0, list.length - 1)];
export function shuffle(list) {
  const output = [...list];
  for (let i = output.length - 1; i > 0; i--) {
    const j = int(0, i);
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}
export const range = length => Array.from({ length }, (_, i) => i);
export const choose = options => ({ type:'choice', options: options.map(o => typeof o === 'string' ? [o,o] : o) });
export const number = (min,max,label) => ({ type:'number',min,max,label });
export const answerText = (label,max=40,pattern) => ({ type:'text',label,max,pattern });
export const moves = [['up','↑ 上'],['left','← 左'],['stay','• 原地'],['right','→ 右'],['down','↓ 下']];
export function move(cell, direction, size) {
  const x = cell % size;
  const y = Math.floor(cell / size);
  return { up:y > 0 ? cell-size : cell, down:y < size-1 ? cell+size : cell, left:x > 0 ? cell-1 : cell, right:x < size-1 ? cell+1 : cell, stay:cell }[direction] ?? cell;
}
export const neighbors = (cell,size) => moves.filter(([direction]) => direction !== 'stay').map(([direction]) => move(cell,direction,size)).filter(v => v !== cell);
export const grid = (size,cells) => ({size,cells});
export const asRecords = (ids, make) => Object.fromEntries(ids.map(id => [id,make(id)]));
export const difficulty = ctx => ['easy','normal','hard'].indexOf(ctx.difficulty);
export const label = (ctx,id) => ctx.players.find(p=>p.id===id)?.name ?? '系統 AI';
export const count = (s,id,name,value=1) => {
  const stats = s.stats[id];
  if (stats) stats[name] = (stats[name] ?? 0) + value;
};

function base(ctx) {
  return { ids:ctx.players.map(p=>p.id), start:ctx.start, end:ctx.end, now:ctx.start, scores:Object.fromEntries(ctx.players.map(p=>[p.id,0])), stats:Object.fromEntries(ctx.players.map(p=>[p.id,{}])), active:new Set(), notes:[], done:false, stage:0 };
}
export function valid(control,value) {
  switch (control?.type) {
    case 'choice': case 'grid': case 'move':
      return control.options.some(([key])=>key===value);
    case 'number':
      return Number.isInteger(value) && value>=control.min && value<=control.max;
    case 'text':
      return typeof value==='string' && value.trim().length>0 && value.length<=control.max && (!control.pattern || new RegExp(control.pattern,'u').test(value));
    case 'floor':
      return value && moves.some(([key])=>key===value.direction) && control.targets.includes(value.target);
    default: return false;
  }
}

function basicBot(control) {
  switch (control?.type) {
    case 'choice': case 'grid': case 'move': return control.options.length ? pick(control.options)[0] : undefined;
    case 'number': return int(control.min,control.max);
    case 'floor': return {direction:pick(moves)[0],target:pick(control.targets)};
    default: return undefined;
  }
}

function module(id, rules, type) {
  return {
    ...catalog[id],
    type,
    init(ctx) {
      const s = base(ctx);
      Object.assign(s,rules.init?.(ctx,s));
      if (type==='staged') {
        s.answers = new Map();
        s.phaseEnd = s.start + Math.floor((s.end-s.start)/(rules.steps ?? 1));
        rules.open?.(s,ctx);
      }
      return s;
    },
    view(s,id,ctx) {
      const view = rules.view(s,id,ctx);
      return { stage:s.stage, deadline:type==='staged'?s.phaseEnd:s.end, ...(type==='staged'?{submitted:s.answers.size,required:rules.ids?.(s)?.length ?? s.ids.length,locked:s.answers.has(id)}:{}), ...view,
        control: !s.done && s.ids.includes(id) && !(type==='staged' && s.answers.has(id)) ? view.control : undefined };
    },
    input(s,id,value,ctx,adjusted,stage) {
      if (s.done || stage!==s.stage || !s.ids.includes(id)) return false;
      if (type==='staged' && (s.answers.has(id) || s.now>=s.phaseEnd)) return false;
      const view = rules.view(s,id,ctx);
      if (!valid(view.control,value)) return false;
      if (type==='staged') {
        s.answers.set(id,value);
      } else if (!rules.input(s,id,value,ctx,adjusted)) return false;
      s.active.add(id);
      return true;
    },
    tick(s,ctx,now) {
      s.now=now;
      if (s.done) return false;
      if (type==='live') {
        const changed=rules.tick?.(s,ctx,now);
        if (now>=s.end && !s.done) {
          rules.finish?.(s,ctx);
          s.done=true;
          return true;
        }
        return Boolean(changed);
      }
      const eligible=rules.ids?.(s) ?? s.ids;
      const ready=eligible.every(id=>s.answers.has(id));
      const opened=s.stage===0?s.start:s.start+Math.floor((s.end-s.start)*s.stage/(rules.steps ?? 1));
      if (now<s.phaseEnd && !(rules.early && ready && now>=opened+600)) return false;
      rules.resolve(s,ctx);
      s.stage++;
      if (s.stage>=(rules.steps ?? 1) || s.done) {
        s.done=true;
      } else {
        s.phaseEnd=s.start+Math.floor((s.end-s.start)*(s.stage+1)/(rules.steps ?? 1));
        s.answers.clear();
        rules.open?.(s,ctx);
      }
      return true;
    },
    bot(s,id,ctx) {
      return rules.bot ? rules.bot(s,id,ctx) : basicBot(rules.view(s,id,ctx).control);
    },
    result(s) { return { scores:s.scores, active:s.active, stats:s.stats, notes:s.notes, noPoints:s.noPoints }; },
    disconnect(s,id,ctx) { rules.disconnect?.(s,id,ctx); },
    cleanup(s) { s.answers?.clear(); rules.cleanup?.(s); }
  };
}
export const staged=(id,rules)=>module(id,rules,'staged');
export const live=(id,rules)=>module(id,rules,'live');
