const tau=Math.PI*2;

function ring(ctx,x,y,r) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,tau);
}

export class ArenaFeedback {
  constructor() { this.reset(); }

  reset() {
    this.rings=[];
    this.sparks=[];
    this.labels=[];
    this.glow=0;
  }

  burst(x,y,color,{count=9,radius=46,life=470,screen=false}={}) {
    this.rings.push({x,y,color,radius,life,remaining:life});
    for (let i=0;i<count;i++) {
      const angle=(i+Math.random()*.7)/count*tau;
      const speed=radius*(1.4+Math.random()*1.7);
      const duration=life*(.7+Math.random()*.38);
      this.sparks.push({x,y,color,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
        size:1.8+Math.random()*3,duration,remaining:duration});
    }
    if (this.sparks.length>235) this.sparks.splice(0,this.sparks.length-235);
    if (this.rings.length>30) this.rings.splice(0,this.rings.length-30);
    if (screen) this.glow=1;
  }

  label(x,y,text,color='#fff1b2',large=false) {
    this.labels.push({x,y,text,color,large,remaining:large?890:580});
    if (this.labels.length>32) this.labels.shift();
  }

  paint(ctx,dt,reduced) {
    ctx.save();
    for (const p of this.rings) {
      p.remaining-=dt;
      if (p.remaining<=0||reduced) continue;
      const alpha=p.remaining/p.life;
      ring(ctx,p.x,p.y,6+p.radius*(1-alpha));
      ctx.globalAlpha=alpha*.85;
      ctx.strokeStyle=p.color;
      ctx.lineWidth=1+alpha*6;
      ctx.stroke();
    }
    this.rings=this.rings.filter(p=>p.remaining>0);
    for (const p of this.sparks) {
      p.remaining-=dt;
      if (p.remaining<=0||reduced) continue;
      p.x+=p.vx*dt/1000;
      p.y+=p.vy*dt/1000;
      p.vy+=135*dt/1000;
      ctx.globalAlpha=p.remaining/p.duration;
      ctx.strokeStyle=p.color;
      ctx.lineWidth=p.size;
      ctx.beginPath();
      ctx.moveTo(p.x,p.y);
      ctx.lineTo(p.x-p.vx*.021,p.y-p.vy*.021);
      ctx.stroke();
    }
    this.sparks=this.sparks.filter(p=>p.remaining>0);
    for (const p of this.labels) {
      p.remaining-=dt;
      if (p.remaining<=0) continue;
      if (!reduced) p.y-=dt*.051;
      ctx.globalAlpha=Math.min(1,p.remaining/210);
      ctx.font=`950 ${p.large?32:22}px system-ui, sans-serif`;
      ctx.textAlign='center';
      ctx.strokeStyle='#101738';
      ctx.lineWidth=6;
      ctx.strokeText(p.text,p.x,p.y);
      ctx.fillStyle=p.color;
      ctx.fillText(p.text,p.x,p.y);
    }
    this.labels=this.labels.filter(p=>p.remaining>0);
    ctx.restore();
  }

  paintEdges(ctx,width,height,dt,reduced) {
    this.glow=Math.max(0,this.glow-dt/300);
    if (!this.glow||reduced) return;
    ctx.save();
    ctx.strokeStyle='#ffd15a';
    ctx.globalAlpha=this.glow*.45;
    ctx.lineWidth=10;
    ctx.strokeRect(5,5,width-10,height-10);
    ctx.restore();
  }
}
