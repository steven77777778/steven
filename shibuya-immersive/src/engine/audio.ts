import type { Engine } from './engine';

/** Local ambient layers. Audio starts only after a user gesture. */
export class Sound {
  muted = false;
  volume = 0.48;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private rain!: GainNode;
  private wind!: GainNode;
  private street!: GainNode;
  private car!: GainNode;
  private carPan!: PannerNode;
  private train!: GainNode;
  private trainPan!: PannerNode;
  private signal!: PannerNode;
  private chirpAt = 0;
  private tickAt = 0;
  private visibility = () => {
    const c=this.ctx;if(!c||c.state==='closed')return;
    void (document.hidden?c.suspend():c.resume()).catch(()=>{});
  };

  constructor(){document.addEventListener('visibilitychange',this.visibility);}

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const C = window.AudioContext || (window as any).webkitAudioContext;
    if (!C) return;
    let c: AudioContext;
    try { c=this.ctx=new C(); } catch { return; }
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume; this.master.connect(c.destination);
    this.noise = c.createBuffer(2,c.sampleRate*5,c.sampleRate);
    for(let ch=0;ch<2;ch++){const d=this.noise.getChannelData(ch);let a=0;for(let i=0;i<d.length;i++){a=(a+(Math.random()*2-1)*.055)/1.022;d[i]=a*3.1;}}
    const layer = (frequency: number,type: BiquadFilterType,gain: number,out: AudioNode=this.master) => {
      const s=c.createBufferSource();s.buffer=this.noise;s.loop=true;s.playbackRate.value=.93+Math.random()*.14;
      const f=c.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=.5;
      const g=c.createGain();g.gain.value=gain;s.connect(f);f.connect(g);g.connect(out);s.start();return g;
    };
    const panner=()=>{const p=c.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=4;p.maxDistance=140;p.rolloffFactor=1;p.connect(this.master);return p;};
    this.rain=layer(5000,'lowpass',0);this.wind=layer(420,'lowpass',.02);this.street=layer(1600,'bandpass',.06);
    this.carPan=panner();this.car=layer(260,'lowpass',0,this.carPan);
    this.trainPan=panner();this.train=layer(1500,'bandpass',0,this.trainPan);
    this.signal=panner();this.signal.refDistance=8;this.signal.positionX.value=0;this.signal.positionY.value=2.5;this.signal.positionZ.value=0;
    void c.resume();
  }

  setMuted(m: boolean){this.muted=m;if(this.ctx)this.master.gain.setTargetAtTime(m?0:this.volume,this.ctx.currentTime,.12);}
  setVolume(v: number){this.volume=Math.max(0,Math.min(1,v));this.setMuted(this.muted);}
  ui(){if(!this.ctx||this.muted)return;const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(880,t);o.frequency.exponentialRampToValueAtTime(660,t+.05);g.gain.setValueAtTime(.025,t);g.gain.exponentialRampToValueAtTime(.0001,t+.06);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.07);}

  step(hard: number,wet: number,snow: number){
    if(!this.ctx||this.muted)return;const c=this.ctx,t=c.currentTime;
    const s=c.createBufferSource();s.buffer=this.noise;s.playbackRate.value=.9+Math.random()*.35;
    const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=snow>.3?1700:wet>.5?3700:1050;
    const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.12*hard,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+(wet>.5?.14:.08));
    s.connect(f);f.connect(g);g.connect(this.master);s.start(t,Math.random()*3);s.stop(t+.18);
    const o=c.createOscillator(),p=c.createGain();o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(42,t+.07);p.gain.setValueAtTime(.05*hard,t);p.gain.exponentialRampToValueAtTime(.0001,t+.08);o.connect(p);p.connect(this.master);o.start();o.stop(t+.09);
  }

  update(e: Engine,dt: number){
    if(!this.ctx||this.ctx.state!=='running'||!e.ready)return;
    this.tickAt+=dt;if(this.tickAt<.07)return;this.tickAt=0;
    const c=this.ctx,t=c.currentTime,L=c.listener,p=e.cam.position;
    const yaw=e.player.yaw,pitch=e.player.pitch;
    L.positionX.setTargetAtTime(p.x,t,.04);L.positionY.setTargetAtTime(p.y,t,.04);L.positionZ.setTargetAtTime(p.z,t,.04);
    L.forwardX.setValueAtTime(-Math.sin(yaw)*Math.cos(pitch),t);L.forwardY.setValueAtTime(Math.sin(pitch),t);L.forwardZ.setValueAtTime(-Math.cos(yaw)*Math.cos(pitch),t);
    L.upX.value=0;L.upY.value=1;L.upZ.value=0;
    const w=e.env.w,under=e.nav.roof(p.x,p.z)>p.y+2;
    this.rain.gain.setTargetAtTime(w.rain*(under?.035:.22),t,.5);this.wind.gain.setTargetAtTime(w.wind*.055,t,.8);
    const d=Math.hypot(p.x,p.z);this.street.gain.setTargetAtTime(.035+(1-Math.min(d/220,1))*.055,t,.5);
    const C=e.traffic.nearest;this.carPan.positionX.setTargetAtTime(C.x,t,.08);this.carPan.positionY.value=.6;this.carPan.positionZ.setTargetAtTime(C.z,t,.08);this.car.gain.setTargetAtTime(e.traffic.cars.length?.32:0,t,.3);
    const T=e.traffic.trainPos;this.trainPan.positionX.setValueAtTime(T.x,t);this.trainPan.positionY.value=7;this.trainPan.positionZ.setValueAtTime(T.z,t);this.train.gain.setTargetAtTime(e.traffic.trainOn?.75:0,t,1.2);
    if(e.traffic.sig.walk&&t>this.chirpAt){
      this.chirpAt=t+1.55;
      for(let i=0;i<2;i++){const at=t+i*.2,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(i?2400:2850,at);o.frequency.exponentialRampToValueAtTime(i?1900:2200,at+.14);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.022,at+.025);g.gain.exponentialRampToValueAtTime(.0001,at+.15);o.connect(g);g.connect(this.signal);o.start(at);o.stop(at+.16);}
    }
  }

  dispose(){document.removeEventListener('visibilitychange',this.visibility);void this.ctx?.close();this.ctx=null;}
}
