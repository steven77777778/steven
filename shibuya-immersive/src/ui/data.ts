import type { Season } from '../engine/environment';
import crossing from '../assets/scene-crossing.webp';
import center from '../assets/scene-center.webp';
import hachiko from '../assets/scene-hachiko.webp';
import s109 from '../assets/scene-109.webp';

export const SCENES = [
  { id:'scramble',name:'澀谷十字路口',en:'SCRAMBLE CROSSING',jp:'スクランブル交差点',image:crossing,tag:'城市的心跳',description:'在萬人交錯的瞬間，成為澀谷的一部分。' },
  { id:'hachiko',name:'忠犬八公廣場',en:'HACHIKŌ SQUARE',jp:'ハチ公前広場',image:hachiko,tag:'在這裡相遇',description:'樹蔭下的老朋友，與川流不息的約定。' },
  { id:'s109',name:'SHIBUYA 109',en:'DŌGENZAKA',jp:'道玄坂・渋谷109',image:s109,tag:'潮流的原點',description:'沿著街角，走向那座熟悉的銀色圓塔。' },
  { id:'center',name:'中心街',en:'CENTER-GAI',jp:'渋谷センター街',image:center,tag:'霓虹的另一面',description:'鑽進招牌與小店之間，讓街道帶路。' },
];

export const SEASONS: {id:Season;name:string;en:string;description:string;icon:string;temp:string;color:string}[] = [
  {id:'sunny',name:'晴日東京',en:'CLEAR SKY',description:'清澈日光，城市的日常',icon:'sun',temp:'28°',color:'#e1c788'},
  {id:'sakura',name:'櫻花微風',en:'SPRING BREEZE',description:'春櫻盛開，花瓣隨風',icon:'blossom',temp:'18°',color:'#dfb4c1'},
  {id:'rain',name:'梅雨夜色',en:'RAINY SEASON',description:'細雨、積水與霓虹倒影',icon:'rain',temp:'23°',color:'#9bbbc7'},
  {id:'maple',name:'秋楓漫步',en:'AUTUMN LEAVES',description:'暖陽斜照，紅葉飄落',icon:'leaf',temp:'16°',color:'#cd9270'},
  {id:'snow',name:'冬季微雪',en:'WINTER SNOW',description:'雪落無聲，銀白街角',icon:'snow',temp:'2°',color:'#c8d7e3'},
];

export const TOOLS = [
  {id:'scene',icon:'map',label:'地點',key:'M',en:'DESTINATIONS'},
  {id:'weather',icon:'rain',label:'天氣',key:'F',en:'SEASONS & WEATHER'},
  {id:'time',icon:'clock',label:'時間',key:'T',en:'TIME OF DAY'},
  {id:'view',icon:'view',label:'視角',key:'C',en:'PERSPECTIVE'},
  {id:'quality',icon:'graphics',label:'畫質',key:'G',en:'GRAPHICS'},
] as const;
export type Panel = typeof TOOLS[number]['id'] | 'settings' | 'help' | 'about' | null;

export function clock(hour:number){const m=Math.round(hour*60)%1440;return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;}
function solarTimes(s:Season){const dec={sunny:19,sakura:6,rain:23,maple:-15,snow:-22}[s]*Math.PI/180;const halfDay=Math.acos(-Math.tan(.6224)*Math.tan(dec))*12/Math.PI;return {rise:11.69-halfDay,set:11.69+halfDay};}
export function moments(s:Season):[string,number][]{const t=solarTimes(s);return [['日出',+(t.rise+.24).toFixed(2)],['日間',13],['黃昏',+(t.set-.45).toFixed(2)],['藍調',+(t.set+.35).toFixed(2)],['夜景',20.3]];}
export function timeLabel(h:number,s:Season='rain'){const t=solarTimes(s);return h<t.rise-.4?'深夜時分':h<t.rise+.8?'日出時分':h<9.5?'晨光初現':h<t.set-1.35?'日間漫步':h<t.set+.05?'黃昏餘暉':h<t.set+.75?'藍調時刻':'繁華夜景';}