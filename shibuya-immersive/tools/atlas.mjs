// Renders the signage atlas + LED creative atlas + foliage cards with real Japanese display type (OFL fonts).
// usage: node tools/atlas.mjs <fontsDir> <outDir>   (needs playwright available via PW env path)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(process.env.PW + '/package.json');
const { chromium } = require('playwright');
const [, , FONTS, OUT] = process.argv;
fs.mkdirSync(OUT, { recursive: true });

const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/fonts/') ? path.join(FONTS, u.slice(7)) : u.startsWith('/art/') ? path.join('art', u.slice(5)) : null;
  if (!f) { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end('<!doctype html><meta charset=utf-8><body>'); }
  r.end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch();
const p = await b.newPage();
p.on('console', (m) => console.log('[page]', m.text()));
await p.goto(`http://127.0.0.1:${port}/`);

const fonts = { dela: 'DelaGothicOne-Regular', rock: 'RocknRollOne-Regular', reggae: 'ReggaeOne-Regular', mochi: 'MochiyPopOne-Regular', potta: 'PottaOne-Regular', yusei: 'YuseiMagic-Regular', minch: 'ShipporiMincho-ExtraBold', kaisei: 'KaiseiDecol-Bold', zenb: 'ZenKakuGothicNew-Black', zen: 'ZenKakuGothicNew-Medium', stick: 'Stick-Regular', train: 'TrainOne-Regular', ramp: 'RampartOne-Regular', dot: 'DotGothic16-Regular', round: 'MPLUSRounded1c-Black', boku: 'YujiBoku-Regular', bebas: 'BebasNeue-Regular', mono: 'Monoton-Regular', paci: 'Pacifico-Regular', arch: 'ArchivoBlack-Regular', mich: 'Michroma-Regular' };

const V = [
  // [text, font, bg1, bg2, fg, sub, style]
  ['カラオケ歌ノ城', 'dela', '#f7d21c', '#f3b400', '#d4121c', '全室24時間', 'band'], ['居酒屋酔月', 'boku', '#fbf3dc', '#f2e4bd', '#1c1410', '個室完備', 'frame'],
  ['焼肉牛若丸', 'reggae', '#120d0b', '#2a0d0a', '#ffcf5a', '食べ放題', 'frame'], ['ラーメン一番星', 'potta', '#d8161e', '#b90d16', '#fff6d8', '深夜4時迄', 'band'],
  ['純喫茶エデン', 'kaisei', '#0f3d33', '#0b2c26', '#f3e3b3', '珈琲と音楽', 'frame'], ['漫画喫茶', 'round', '#ffffff', '#e9f4ff', '#0b57c5', '24時間営業', 'band'],
  ['占い星読堂', 'minch', '#3a1a66', '#241046', '#ffd98a', '手相・タロット', 'frame'], ['古着ZIGZAG', 'rock', '#e8b52c', '#dd9d16', '#17130c', 'VINTAGE', 'plain'],
  ['質買取大黒堂', 'zenb', '#ffffff', '#f3f3f3', '#c40e1a', '高価買取', 'band'], ['寿司海坊主', 'boku', '#123a7c', '#0b2656', '#ffffff', '旬の鮮魚', 'frame'],
  ['美容室MOON', 'zen', '#f6f3ef', '#ece5dc', '#33302c', 'hair & make', 'plain'], ['中華龍鳳楼', 'minch', '#c4121b', '#8f0a12', '#ffd76a', '四川・広東', 'frame'],
  ['やきとり鳥松', 'yusei', '#fff4d9', '#ffe6ae', '#a3160f', '炭火焼', 'plain'], ['もつ鍋博多屋', 'dela', '#1b1715', '#0f0c0b', '#ff8a2a', '宴会2980円', 'band'],
  ['ゲームセンター', 'mochi', '#1430d8', '#7a17d2', '#ffffff', 'UFO CATCHER', 'plain'], ['麻雀さくら', 'zenb', '#0d7a43', '#075a30', '#ffffff', '学割あり', 'plain'],
  ['薬ドラッグ', 'round', '#ffffff', '#eafbef', '#0a8a3a', '処方箋受付', 'band'], ['コンタクト', 'round', '#17a3e0', '#0a7fc0', '#ffffff', '即日お渡し', 'plain'],
  ['ダーツ&BAR', 'train', '#101014', '#1c1c26', '#27e0d2', 'OPEN 18:00', 'neon'], ['タピオカ茶房', 'mochi', '#ffe3ef', '#ffc7dd', '#7a2b16', 'TAKE OUT', 'plain'],
  ['餃子酒場', 'reggae', '#ffd21e', '#ffbf00', '#151515', '生ビール290円', 'band'], ['串カツ横丁', 'potta', '#e23a12', '#c22b08', '#ffffff', '立呑み', 'band'],
  ['楽器レコード', 'zenb', '#1a1a1a', '#2b2b2b', '#f4f4f4', '買取強化中', 'plain'], ['歯科クリニック', 'round', '#ffffff', '#eef7fb', '#1177a8', '平日21時迄', 'band'],
  ['英会話スクール', 'zenb', '#f05a1e', '#e0470a', '#ffffff', '無料体験', 'plain'],
  ['SHIBUYA', 'bebas', '#0d0f14', '#1a1d26', '#ff3355', 'CENTER STREET', 'neon'], ['個室居酒屋灯', 'kaisei', '#28160c', '#140a05', '#ffb765', '夜景個室', 'frame'],
  ['プリクラ館', 'mochi', '#ff69a9', '#ff4b93', '#ffffff', 'PURIKURA', 'plain'], ['宝石時計', 'minch', '#0c0c10', '#1b1b22', '#e9cf97', '正規販売店', 'frame'],
  ['カレー道場', 'potta', '#f49a0b', '#e07d00', '#3b1405', '辛さ10段階', 'band'], ['眼科2F', 'round', '#ffffff', '#f2f8ff', '#133c8a', '予約不要', 'band'],
  ['ネイルサロン', 'zen', '#fbe9ee', '#f7d4de', '#a2445f', 'NAIL & EYE', 'plain'], ['格安スマホ', 'zenb', '#ffffff', '#fff0f0', '#e60039', '即日開通', 'band'],
  ['スナック薔薇', 'kaisei', '#4b0b2a', '#2b0518', '#ff9ec1', '会員制', 'neon'], ['手打ちうどん', 'boku', '#f8f1df', '#efe2c0', '#22344f', '讃岐', 'frame'],
  ['BAR夜光', 'train', '#0a0d18', '#101632', '#7fb2ff', '4F', 'neon'], ['エステ脱毛', 'zen', '#ffffff', '#f3ecff', '#7b46b8', '初回500円', 'plain'],
  ['海鮮丼港町', 'reggae', '#0e4c86', '#083561', '#ffe14d', '朝獲れ直送', 'band'], ['ボウリング', 'round', '#e5202b', '#c8101b', '#ffffff', '7F 8F', 'plain'],
  ['ビリヤード', 'zenb', '#0c5a3e', '#07402b', '#f8e9b6', '24H', 'plain'], ['まんが古書', 'yusei', '#fff9e8', '#fbeec8', '#b3261a', '全巻セット', 'frame'],
  ['MUSIC', 'mono', '#120818', '#1f0d2c', '#ff5fd0', 'LIVE HOUSE', 'neon'], ['シーシャ', 'rock', '#1e1533', '#130c22', '#5ff0c6', 'CHILL & TEA', 'neon'],
  ['韓国料理', 'dela', '#e6e9f2', '#ffffff', '#cf1430', 'サムギョプサル', 'band'], ['たこ焼八ちゃん', 'potta', '#ffcf2e', '#ffb800', '#b3140f', '10個580円', 'band'],
  ['貸会議室', 'zenb', '#24407a', '#1a2f5c', '#ffffff', '5F 6F', 'plain'], ['ホルモン', 'reggae', '#1a0f0c', '#0d0705', '#ff4a2a', '七輪炭火', 'frame'],
  ['クレープ', 'mochi', '#fff0a8', '#ffe27a', '#e2447a', 'CREPE', 'plain'], ['サウナ東京', 'dela', '#fdfdfb', '#eef1ef', '#d5281c', 'SAUNA 男女', 'band'],
  ['旅行格安', 'zenb', '#ffe500', '#ffd400', '#0a3a8c', 'TRAVEL', 'band'],
];
const F = [
  ['3F', '酔月', '個室居酒屋', '#1d1512', '#f4d9a0', 'boku'], ['4F', '歌ノ城', 'KARAOKE', '#f6c81a', '#c8141e', 'dela'], ['5F', 'MOON', 'hair salon', '#f7f5f1', '#2c2a28', 'zen'], ['2F', '一番星', 'ラーメン', '#cf141d', '#fff2cf', 'potta'],
  ['6F', '星読堂', '占い・タロット', '#2f1757', '#ffd98a', 'minch'], ['B1', '夜光', 'BAR', '#0b1024', '#8fc0ff', 'train'], ['7F', '牛若丸', '黒毛和牛 焼肉', '#130d0b', '#ffbf4d', 'reggae'], ['2F', 'EYE’Z', '眼鏡・コンタクト', '#ffffff', '#1766b4', 'round'],
  ['3F', 'リリィ', 'ネイルサロン', '#fbdfe8', '#a03a5c', 'mochi'], ['4F', '龍鳳楼', '中国料理', '#b30f18', '#ffd76a', 'minch'], ['5F', '雀さくら', '麻雀', '#0a6a3a', '#ffffff', 'zenb'], ['8F', 'SKY', 'DINING BAR', '#111827', '#f2f2f2', 'mich'],
  ['2F', '大黒堂', 'ブランド買取', '#ffffff', '#c40e1a', 'zenb'], ['3F', 'デンタル', '歯科・矯正', '#e9f7fb', '#0f7fa8', 'round'], ['B2', 'LOOP', 'LIVE HOUSE', '#0c0c0f', '#ff4fc3', 'mono'], ['6F', '海坊主', '寿司と地酒', '#0f2f68', '#ffffff', 'boku'],
  ['4F', '鳥松', '炭火やきとり', '#fff2d2', '#a3160f', 'yusei'], ['5F', 'マンガ館', '24時間', '#0b57c5', '#ffffff', 'round'], ['2F', '博多屋', 'もつ鍋', '#1a1614', '#ff8a2a', 'dela'], ['7F', '灯', '夜景個室', '#2a170d', '#ffb765', 'kaisei'],
  ['3F', '東進塾', '現役合格', '#ffffff', '#0b3a8c', 'zenb'], ['6F', 'CHILL', 'シーシャ', '#1a1130', '#5ff0c6', 'rock'], ['9F', '月見亭', '鉄板焼', '#e9e2d3', '#26201a', 'kaisei'], ['1F', 'Mogu', 'クレープ', '#ffc9dd', '#7a2b16', 'mochi'], ['4F', '皮フ科', '渋谷駅前', '#ffffff', '#0a8a4a', 'round'],
];
const H = [
  ['まちかどマート', 'round', '#ffffff', '#ffffff', '#0b7d3c', '24', 'konbini', 0], ['ドラッグ三千堂', 'dela', '#ffe11a', '#ffd000', '#d30f1c', '薬・化粧品', 'band', 1], ['SNEAKER LAB', 'arch', '#0c0c0d', '#19191b', '#ffffff', 'SHIBUYA TOKYO', 'plain', 2], ['渋谷珈琲店', 'kaisei', '#3b2417', '#2a180e', '#f3e2bf', 'SINCE 1978', 'frame', 3],
  ['ラーメン一番星', 'potta', '#cf121b', '#b00b14', '#fff3d2', '豚骨醤油', 'band', 4], ['ゲームパーク', 'mochi', '#ff4ea1', '#5b3cf0', '#ffffff', 'GAME PARK', 'plain', 5], ['LILAC closet', 'zen', '#ece6f3', '#e2d8ee', '#4a3b5c', 'women’s wear', 'plain', 6], ['大衆酒場 酔月', 'boku', '#f8efd6', '#efdfb6', '#1d1410', '生ビール 399円', 'frame', 7],
  ['カラオケ歌ノ城', 'dela', '#ff7a00', '#ff5a00', '#fff7c9', '30分 190円〜', 'band', 5], ['古着 ZIGZAG', 'rock', '#1d2b1f', '#152017', '#f0c13c', 'VINTAGE CLOTHING', 'plain', 6], ['牛丼 松竹庵', 'dela', '#f26a13', '#e65a00', '#ffffff', '並盛 430円', 'band', 4], ['回転寿司ぐるり', 'round', '#f8f8f6', '#eef2f4', '#0b3f9a', '一皿 120円', 'band', 7],
  ['ひゃくえもん', 'round', '#ff5fa0', '#ff4690', '#ffffff', '100円ショップ', 'band', 1], ['MIRAI mobile', 'mich', '#ffffff', '#eaf3ff', '#0a55d8', '携帯・スマホ', 'plain', 0], ['Mogu CREPE', 'paci', '#ffd9e6', '#ffc6da', '#8a2f3f', 'クレープ＆タピオカ', 'plain', 3], ['焼肉 牛若丸', 'reggae', '#14100e', '#0b0807', '#ffc65a', '黒毛和牛', 'frame', 7],
  ['EYE’Z 眼鏡', 'zenb', '#12314f', '#0c2238', '#ffffff', '最短20分', 'plain', 6], ['やきとり鳥松', 'yusei', '#fff1cd', '#ffe3a6', '#9c130c', '一本 88円', 'frame', 7], ['大盛堂書店', 'minch', '#0f2a55', '#0b1f40', '#ffffff', 'BOOKS', 'plain', 1], ['天ぷら江戸川', 'boku', '#f3ead4', '#e8dab6', '#5b2a12', '揚げたて', 'frame', 7],
  ['渋谷センター街', 'zenb', '#0c5f58', '#0a4d48', '#ffffff', 'SHIBUYA CENTER-GAI', 'gate', -1], ['渋谷駅', 'zenb', '#ffffff', '#ffffff', '#1a1a1a', 'Shibuya Station', 'jr', -1], ['ハチ公口', 'zenb', '#ffd800', '#ffd800', '#111111', 'Hachikō Exit', 'plain', -1], ['しぶちか', 'zenb', '#1b2c6b', '#17265c', '#ffffff', 'SHIBUCHIKA  A7', 'plain', -1],
  ['渋谷駅前交番', 'zenb', '#f7f7f5', '#f0f0ee', '#15233f', 'KOBAN', 'plain', -1], ['MONDO BURGER', 'arch', '#c8141c', '#b10d15', '#ffd21e', 'ハンバーガー', 'plain', 3], ['肉汁餃子ダイナマイト', 'dela', '#ffd400', '#ffc400', '#141414', '餃子 290円', 'band', 4], ['DONUT & COFFEE', 'arch', '#7fd3c6', '#69c7b9', '#5a2a1c', 'ドーナツ', 'plain', 3],
  ['宝くじチャンスセンター', 'round', '#e8232d', '#d5141f', '#fff23b', '1等 7億円', 'band', 0], ['カレー道場', 'potta', '#f2a312', '#e58b00', '#3b1405', '中辛 690円', 'band', 4], ['音盤堂 RECORDS', 'rock', '#201d1b', '#151312', '#ff7f3a', '中古レコード買取', 'plain', 2], ['讃岐うどん 麦', 'boku', '#ffffff', '#f7f2e6', '#1f3557', '自家製麺', 'frame', 4],
];

await p.evaluate(async ({ fonts }) => {
  for (const [k, f] of Object.entries(fonts)) { const ff = new FontFace(k, `url(/fonts/${f}.ttf)`); await ff.load(); document.fonts.add(ff); }
  const img = (s) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = '/art/' + s; });
  window.IM = {};
  for (const n of ['ad-beauty', 'ad-idol', 'ad-drink', 'ad-sneaker', 'ad-anime', 'ad-ramen', 'ad-fashion']) window.IM[n] = await img(n + '.jpg');
  window.J = '"zenb","zen",sans-serif';
  window.setF = (c, f, s) => { c.font = `${s}px ${f}, zenb, sans-serif`; };
  window.fit = (c, t, f, mw, mh, tr = 0) => { let s = mh; setF(c, f, s); c.letterSpacing = tr * s + 'px'; const w = c.measureText(t).width; if (w > mw) s *= mw / w; setF(c, f, s); c.letterSpacing = tr * s + 'px'; return s; };
  window.grad = (c, x, y, w, h, a, b, hor) => { const g = hor ? c.createLinearGradient(x, y, x + w, y) : c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  window.tokens = (t) => t.match(/[A-Za-z&’'0-9]+|[^A-Za-z&’'0-9]/g);
  // vertical Japanese setting: latin runs are rotated, long-vowel marks turned, small kana nudged
  window.vtext = (c, t, f, cx, y, w, h) => {
    const tk = tokens(t); let n = 0; const meas = tk.map((k) => { const lat = /[A-Za-z0-9]/.test(k); setF(c, f, 100); const u = lat ? (k.length <= 2 ? 1 : c.measureText(k).width / 100 + 0.1) : 1; n += u; return [k, lat, u]; });
    const s = Math.min(w, h / n); let yy = y + (h - s * n) / 2; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [k, lat, u] of meas) {
      c.save(); c.translate(cx, yy + (s * u) / 2); setF(c, f, s * 0.94);
      if ((lat && k.length > 2) || k === 'ー' || k === '&') { if (k !== '&') c.rotate(Math.PI / 2); if (k === 'ー') c.scale(1, -1); }
      else if (/[ァィゥェォッャュョぁぃぅぇぉっゃゅょ]/.test(k)) c.translate(s * 0.1, -s * 0.1);
      c.fillText(k, 0, 0, lat && k.length <= 2 ? s : undefined); if (c._stroke) c.strokeText(k, 0, 0); c.restore(); yy += s * u;
    }
    return s;
  };
  window.tube = (c, x, y, w, h) => { // light-box unevenness + frame
    c.save(); const g = c.createLinearGradient(x, y, x + w, y); g.addColorStop(0, 'rgba(0,0,0,.20)'); g.addColorStop(0.12, 'rgba(0,0,0,0)'); g.addColorStop(0.88, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.20)'); c.fillStyle = g; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(20,20,22,.9)'; c.lineWidth = 5; c.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5); c.restore();
  };
  window.cover = (c, im, x, y, w, h, fx = 0.5, fy = 0.5, z = 1) => { const s = Math.max(w / im.width, h / im.height) * z, sw = w / s, sh = h / s; c.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h); };
}, { fonts });

const meta = await p.evaluate(({ V, F, H }) => {
  const S = 4096, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'); window.CV = cv; c.fillStyle = '#111'; c.fillRect(0, 0, S, S);
  const out = []; const put = (cat, i, x, y, w, h, extra = {}) => out.push({ id: cat + i, cat, x, y, w, h, ...extra });
  // ---- V
  V.forEach(([t, f, a, b, fg, sub, st], i) => {
    const w = 160, h = 800, x = (i % 25) * 163 + 2, y = Math.floor(i / 25) * 804; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = grad(c, x, y, w, h, a, b); c.fillRect(x, y, w, h); let ty = y + 40, th = h - 130;
    if (st === 'band') { c.fillStyle = fg; c.fillRect(x, y + h - 92, w, 92); c.fillRect(x, y, w, 18); c.fillStyle = a; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, sub, 'zenb', w - 22, 40); c.fillText(sub, x + w / 2, y + h - 44); th = h - 155; }
    else { c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, sub, 'zenb', w - 30, 30); c.globalAlpha = 0.9; c.fillText(sub, x + w / 2, y + h - 46); c.globalAlpha = 1; }
    if (st === 'frame') { c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(x + 14, y + 14, w - 28, h - 28); c.lineWidth = 1; c.strokeRect(x + 20, y + 20, w - 40, h - 40); ty += 6; th -= 24; }
    if (st === 'neon') { c.strokeStyle = fg; c.lineWidth = 3; c.shadowColor = fg; c.shadowBlur = 9; c.strokeRect(x + 16, y + 16, w - 32, h - 32); c.shadowBlur = 12; }
    c.fillStyle = fg; c.letterSpacing = '0px'; vtext(c, t, f, x + w / 2, ty, w * (st === 'frame' ? 0.66 : 0.8), th); c.shadowBlur = 0;
    tube(c, x, y, w, h); c.restore(); put('V', i, x, y, w, h, { neon: st === 'neon' });
  });
  // ---- F
  F.forEach(([fl, t, sub, bg, fg, f], i) => {
    const w = 160, h = 340, x = i * 163 + 2, y = 1608; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = bg; c.fillRect(x, y, w, h);
    c.fillStyle = fg; c.fillRect(x, y, w, 62); c.fillStyle = bg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '0px'; setF(c, 'zenb', 46); c.fillText(fl, x + w / 2, y + 33);
    c.fillStyle = fg; const lat = /^[A-Za-z’]+$/.test(t); if (lat) { fit(c, t, f, w - 26, 70); c.fillText(t, x + w / 2, y + 172); } else vtext(c, t, f, x + w / 2, y + 72, w * 0.62, 204);
    fit(c, sub, 'zenb', w - 20, 25); c.fillText(sub, x + w / 2, y + 308); tube(c, x, y, w, h); c.restore(); put('F', i, x, y, w, h);
  });
  // ---- H
  H.forEach(([t, f, a, b, fg, sub, st, room], i) => {
    const w = 1020, h = 156, x = (i % 4) * 1024 + 2, y = 1952 + Math.floor(i / 4) * 160; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = grad(c, x, y, w, h, a, b, st === 'plain'); c.fillRect(x, y, w, h);
    c.letterSpacing = '0px'; c.textBaseline = 'middle'; let tx = x + 40, tw = w * 0.62;
    if (st === 'konbini') { c.fillStyle = '#0b7d3c'; c.fillRect(x, y, w, 30); c.fillStyle = '#f08300'; c.fillRect(x, y + h - 34, w, 34); c.fillStyle = '#0063b1'; c.fillRect(x, y + h - 44, w, 10); }
    if (st === 'band') { c.fillStyle = fg; c.beginPath(); c.moveTo(x + w * 0.7, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(x + w * 0.665, y + h); c.fill(); }
    if (st === 'frame') { c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(x + 12, y + 12, w - 24, h - 24); }
    if (st === 'jr') { c.fillStyle = '#0a8f3c'; c.fillRect(x, y + h - 20, w, 20); c.fillStyle = '#0a8f3c'; c.font = '900 92px arch'; c.textAlign = 'left'; c.fillText('JR', x + 36, y + 70); tx = x + 210; tw = 330; }
    if (st === 'gate') { c.strokeStyle = '#f5c542'; c.lineWidth = 5; c.strokeRect(x + 10, y + 10, w - 20, h - 20); }
    c.fillStyle = fg; c.textAlign = 'left'; const mh = st === 'konbini' ? 78 : st === 'jr' ? 96 : 104; const s = fit(c, t, f, tw, mh); const my = y + h / 2 + (st === 'konbini' ? -8 : st === 'jr' ? -8 : 2); c.fillText(t, tx, my); const used = c.measureText(t).width;
    c.fillStyle = st === 'band' ? a : fg; c.textAlign = 'center'; const sx = st === 'band' ? x + w * 0.845 : tx + used + (x + w - 24 - (tx + used)) / 2, sw = st === 'band' ? w * 0.27 : x + w - 40 - (tx + used) - 30; fit(c, sub, st === 'jr' ? 'zen' : 'zenb', Math.max(60, sw), st === 'konbini' ? 84 : 58); c.fillText(sub, sx, my);
    tube(c, x, y, w, h); c.restore(); put('H', i, x, y, w, h, { room });
  });
  // ---- P posters (400x540)
  const P = [['ad-anime', '折鶴の夜', '劇場アニメ 7.17 公開', 'minch', '#fff', 0.5, 0.2], ['ad-fashion', 'HARE TO KE', '秋冬コレクション', 'mich', '#fff', 0.5, 0.3], ['ad-beauty', 'LUMEN', '素肌に、光を。', 'mich', '#fff', 0.16, 0.4], ['ad-idol', 'NOVA5', '夜光虫 — ON SALE', 'arch', '#fff', 0.5, 0.7], ['ad-drink', 'KAMINARI', 'レモンの、雷。', 'dela', '#fff', 0.55, 0.5], ['ad-sneaker', 'ORBIT 3', '走れ、東京。', 'arch', '#fff', 0.72, 0.5], ['ad-ramen', '一番星', '深夜の一杯。', 'boku', '#fff4d6', 0.3, 0.5]];
  P.forEach(([im, t, sub, f, col, fx, fy], i) => {
    const w = 400, h = 540, x = i * 404 + 2, y = 3236; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); cover(c, IM[im], x, y, w, h, fx, fy); const g = c.createLinearGradient(x, y + h * 0.6, x, y + h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.62)'); c.fillStyle = g; c.fillRect(x, y + h * 0.6, w, h * 0.4);
    c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; fit(c, t, f, w - 50, 62); c.fillText(t, x + 24, y + h - 60); fit(c, sub, 'zenb', w - 50, 26); c.fillText(sub, x + 25, y + h - 24); c.restore(); put('P', i, x, y, w, h);
  });
  // graphic posters
  { const w = 400, h = 540, y = 3236; let x = 7 * 404 + 2; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#f2e9da'; c.fillRect(x, y, w, h); [['#e63b2e', 120, 150, 130], ['#1d4fb8', 270, 250, 110], ['#f3b71b', 150, 340, 90], ['#17181c', 300, 400, 46]].forEach(([k, a, b, r]) => { c.fillStyle = k; c.globalCompositeOperation = 'multiply'; c.beginPath(); c.arc(x + a, y + b, r, 0, 7); c.fill(); }); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#17181c'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; fit(c, 'TOKYO SOUND FES', 'arch', 350, 44); c.fillText('TOKYO SOUND FES', x + 24, y + 480); setF(c, 'zenb', 24); c.fillText('代々木公園 野外音楽堂', x + 25, y + 514); c.restore(); put('P', 7, x, y, w, h);
    x = 8 * 404 + 2; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = grad(c, x, y, w, h, '#1739c9', '#0b1a66'); c.fillRect(x, y, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; setF(c, 'dela', 150); c.fillText('半額', x + 200, y + 190); setF(c, 'zenb', 40); c.fillText('夏の大感謝祭', x + 200, y + 330); c.fillStyle = '#ffe21a'; c.fillRect(x + 40, y + 390, 320, 80); c.fillStyle = '#0b1a66'; setF(c, 'zenb', 44); c.fillText('MAX 50%OFF', x + 200, y + 432); c.restore(); put('P', 8, x, y, w, h);
    x = 9 * 404 + 2; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#0c0d10'; c.fillRect(x, y, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = `hsl(${330 + i * 12},90%,${56 - i * 3}%)`; c.fillRect(x, y + 40 + i * 26, w, 13); } c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; setF(c, 'bebas', 118); c.fillText('SHIBUYA', x + 22, y + 410); setF(c, 'zenb', 34); c.fillText('夜はまだ、はじまり。', x + 25, y + 470); setF(c, 'zen', 20); c.fillText('CENTER STREET NIGHT MARKET', x + 26, y + 506); c.restore(); put('P', 9, x, y, w, h); }
  // ---- S small squares (156)
  const sm = (i, fn) => { const x = (i % 26) * 157 + 2, y = 3780 + Math.floor(i / 26) * 158; c.save(); c.beginPath(); c.rect(x, y, 154, 154); c.clip(); c.translate(x, y); c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '0px'; fn(); c.restore(); put('S', i, x, y, 154, 154); };
  const bgx = (k) => { c.fillStyle = k; c.fillRect(0, 0, 154, 154); };
  const tag = (i, bg, fg, a, b, f = 'zenb', brd) => sm(i, () => { bgx(bg); if (brd) { c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(9, 9, 136, 136); } c.fillStyle = fg; fit(c, a, f, 128, b ? 62 : 92); c.fillText(a, 77, b ? 58 : 80); if (b) { fit(c, b, 'zenb', 130, 34); c.fillText(b, 77, 116); } });
  sm(0, () => { bgx('#1c4fae'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(77, 18); c.lineTo(136, 128); c.lineTo(18, 128); c.fill(); c.fillStyle = '#1c4fae'; c.beginPath(); c.arc(80, 58, 9, 0, 7); c.fill(); c.lineWidth = 9; c.strokeStyle = '#1c4fae'; c.lineCap = 'round'; c.beginPath(); c.moveTo(80, 70); c.lineTo(76, 92); c.lineTo(60, 116); c.moveTo(76, 92); c.lineTo(92, 114); c.moveTo(80, 74); c.lineTo(98, 86); c.moveTo(80, 74); c.lineTo(62, 84); c.stroke(); });
  sm(1, () => { bgx('#dfe3e6'); c.fillStyle = '#1c4fae'; c.beginPath(); c.arc(77, 77, 70, 0, 7); c.fill(); c.strokeStyle = '#d3202b'; c.lineWidth = 15; c.beginPath(); c.arc(77, 77, 63, 0, 7); c.moveTo(34, 34); c.lineTo(120, 120); c.stroke(); });
  sm(2, () => { bgx('#dfe3e6'); c.fillStyle = '#d3202b'; c.beginPath(); c.moveTo(77, 142); c.lineTo(8, 22); c.lineTo(146, 22); c.fill(); c.fillStyle = '#fff'; setF(c, 'zenb', 38); c.fillText('止まれ', 77, 54); });
  sm(3, () => { bgx('#1c4fae'); c.fillStyle = '#fff'; setF(c, 'arch', 108); c.fillText('P', 77, 82); });
  tag(4, '#ffe100', '#d30f1c', '飲み放題', '980円〜'); tag(5, '#d30f1c', '#fff', '営業中', 'OPEN'); tag(6, '#111', '#ffcf5a', '個室', '完全予約制'); tag(7, '#fff', '#0b7d3c', '免税', 'TAX FREE', 'zenb', 1); tag(8, '#0b57c5', '#fff', '24H', '年中無休'); tag(9, '#ff4b93', '#fff', 'SALE', '最大70%OFF', 'arch');
  tag(10, '#1b2c6b', '#fff', 'A6', '地下鉄 出入口', 'arch'); tag(11, '#fff', '#222', 'ハチ公', '1948.8.15', 'minch', 1); tag(12, '#0a8f3c', '#fff', '山手線', 'Yamanote Line'); tag(13, '#f7f7f5', '#c8141e', '禁煙', 'NO SMOKING', 'zenb', 1); tag(14, '#ff7a00', '#fff', '3F', 'エレベーター', 'arch'); tag(15, '#241046', '#ffd98a', '占', '当たる'); tag(16, '#fff2d2', '#a3160f', '焼鳥', '一本88円', 'yusei'); tag(17, '#e9f4ff', '#0b57c5', 'Wi-Fi', 'FREE', 'round');
  tag(18, '#ffffff', '#1a1a1a', '迷子', 'お知らせ'); tag(19, '#17a3e0', '#fff', '冷たい', 'つめた〜い', 'round'); tag(20, '#d8161e', '#fff', 'あたたか', 'あったか〜い', 'round'); tag(21, '#f5f1e6', '#3b2417', '珈琲', 'モーニング', 'kaisei'); tag(22, '#0c0c0f', '#27e0d2', 'BAR', 'OPEN', 'train'); tag(23, '#ffd400', '#141414', '工事中', '足元注意', 'zenb', 1); tag(24, '#fff', '#e60039', '学割', '3カ月0円'); tag(25, '#2a8f5a', '#fff', '薬', '処方せん');
  // LCD style menu boards / tapestries (row 2)
  for (let i = 0; i < 26; i++) sm(26 + i, () => {
    const im = IM[['ad-ramen', 'ad-drink', 'ad-sneaker', 'ad-fashion', 'ad-beauty', 'ad-anime', 'ad-idol'][i % 7]]; if (i < 14) { cover(c, im, 0, 0, 154, 154, 0.3 + 0.4 * ((i * 7) % 5) / 5, 0.4, 1.15); c.fillStyle = ['#d30f1c', '#0b57c5', '#111', '#ffe100', '#fff', '#0b7d3c'][i % 6]; c.fillRect(0, 112, 154, 42); c.fillStyle = ['#fff', '#fff', '#fff', '#d30f1c', '#222', '#fff'][i % 6]; const t = ['特製 890円', '新発売', '限定モデル', 'NEW IN', '試供品 進呈', '前売発売中', 'ON SALE'][i % 7]; fit(c, t, 'zenb', 138, 30); c.fillText(t, 77, 134); }
    else { bgx(['#f7f2e6', '#1a1614', '#ffffff', '#fff7d0'][i % 4]); c.fillStyle = ['#1d1410', '#f6e4b8', '#1a1a1a', '#8a1208'][i % 4]; setF(c, 'zenb', 22); c.fillText(['お品書き', 'MENU', 'フロアガイド', '本日のおすすめ'][i % 4], 77, 20); c.textAlign = 'left'; for (let k = 0; k < 7; k++) { setF(c, 'zen', 13); c.fillText(['生ビール', '唐揚げ', '枝豆', '刺身盛', '餃子', 'ハイボール', '焼鳥盛合せ', '冷奴', 'ポテト'][(k + i) % 9], 12, 46 + k * 15); c.textAlign = 'right'; c.fillText(290 + ((k * 137 + i * 53) % 9) * 60 + '円', 142, 46 + k * 15); c.textAlign = 'left'; } }
  });
  // mean linear colour per sign for the light bake
  const lin = (v) => Math.pow(v / 255, 2.2);
  for (const o of out) { const d = c.getImageData(o.x, o.y, o.w, o.h).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 37) { r += lin(d[i]); g += lin(d[i + 1]); b += lin(d[i + 2]); n++; } o.avg = [r / n, g / n, b / n].map((q) => +q.toFixed(4)); }
  return out;
}, { V, F, H });

async function save(name) { const b64 = await p.evaluate(() => new Promise((r) => CV.toBlob((bl) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(bl); }, 'image/png'))); fs.writeFileSync(path.join(OUT, name), Buffer.from(b64, 'base64')); }
await save('signs.png');
fs.writeFileSync('sculta/data/signs.json', JSON.stringify(meta));

const ads = await p.evaluate(() => {
  const cv = document.createElement('canvas'); cv.width = 4096; cv.height = 2240; const c = cv.getContext('2d'); window.CV = cv; const out = [];
  const L = (i, fn) => { const x = (i % 4) * 1024, y = Math.floor(i / 4) * 576; c.save(); c.beginPath(); c.rect(x, y, 1024, 576); c.clip(); c.translate(x, y); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.letterSpacing = '0px'; fn(); c.restore(); out.push({ x, y, w: 1024, h: 576 }); };
  const T = (t, f, s, x, y, col, al = 'left', tr = 0) => { setF(c, f, s); c.letterSpacing = tr * s + 'px'; c.fillStyle = col; c.textAlign = al; c.fillText(t, x, y); c.letterSpacing = '0px'; };
  L(0, () => { cover(c, IM['ad-beauty'], 0, 0, 1024, 576); T('LUMEN', 'mich', 74, 560, 250, '#fff', 'left', 0.16); T('素肌に、光を。', 'minch', 52, 562, 330, '#5a2340'); T('新・美容液ファンデーション', 'zen', 26, 564, 384, '#5a2340'); });
  L(1, () => { cover(c, IM['ad-idol'], 0, 0, 1024, 576); T('NOVA5', 'arch', 150, 512, 140, '#ffffff', 'center', 0.12); T('NEW SINGLE「夜光虫」 本日発売', 'zenb', 34, 512, 545, '#ffffff', 'center'); });
  L(2, () => { cover(c, IM['ad-drink'], 0, 0, 1024, 576); T('レモンの、', 'dela', 78, 46, 150, '#ffffff'); T('雷。', 'dela', 150, 46, 310, '#ffe21a'); T('KAMINARI SODA', 'arch', 34, 50, 372, '#ffffff'); });
  L(3, () => { cover(c, IM['ad-sneaker'], 0, 0, 1024, 576); T('走れ、', 'dela', 96, 46, 170, '#ffffff'); T('東京。', 'dela', 96, 46, 284, '#ffffff'); T('ORBIT 3', 'mich', 40, 50, 520, '#ffd9b0'); });
  L(4, () => { cover(c, IM['ad-ramen'], 0, 0, 1024, 576); c.textAlign = 'center'; c.fillStyle = '#fff1d0'; vtext(c, '深夜の一杯', 'boku', 880, 40, 92, 430); T('一番星ラーメン 渋谷店', 'zenb', 26, 1000, 545, '#ffcf8a', 'right'); });
  L(5, () => { c.fillStyle = '#ff2d55'; c.fillRect(0, 0, 1024, 576); for (let i = 0; i < 14; i++) { c.fillStyle = ['#ff2d55', '#ffcc00', '#111114', '#00c2c7'][i % 4]; c.save(); c.translate(512, 288); c.rotate((i / 14) * Math.PI * 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(900, -210); c.lineTo(900, 210); c.fill(); c.restore(); } c.fillStyle = '#fff'; c.fillRect(110, 170, 804, 236); T('渋谷', 'dela', 190, 512, 362, '#111114', 'center', 0.1); });
  L(6, () => { c.fillStyle = grad(c, 0, 0, 1024, 576, '#0a1540', '#06102c'); c.fillRect(0, 0, 1024, 576); c.fillStyle = '#17c3ff'; c.fillRect(0, 0, 1024, 74); T('渋谷 SHIBUYA NEWS', 'zenb', 42, 34, 54, '#06102c'); T('26', 'bebas', 260, 60, 330, '#ffffff'); T('℃', 'zenb', 80, 290, 220, '#ffffff'); c.fillStyle = '#ffb31a'; c.beginPath(); c.arc(520, 230, 74, 0, 7); c.fill(); c.fillStyle = '#e7eef8'; [[585, 268, 52], [640, 250, 66], [700, 276, 46]].forEach(([a, b, r]) => { c.beginPath(); c.arc(a, b, r, 0, 7); c.fill(); }); c.fillRect(585, 268, 118, 54); T('降水 30%', 'zenb', 46, 770, 262, '#8fd6ff'); c.fillStyle = '#0a8f3c'; c.fillRect(0, 420, 1024, 78); T('山手線　平常運転', 'zenb', 50, 34, 478, '#fff'); T('銀座線・半蔵門線　平常運転', 'zenb', 34, 34, 548, '#cfe4ff'); });
  L(7, () => { c.fillStyle = '#f2e9da'; c.fillRect(0, 0, 1024, 576); c.globalCompositeOperation = 'multiply'; [['#e63b2e', 660, 210, 200], ['#1d4fb8', 850, 330, 180], ['#f3b71b', 620, 440, 150], ['#0f9d78', 960, 120, 110]].forEach(([k, a, b, r]) => { c.fillStyle = k; c.beginPath(); c.arc(a, b, r, 0, 7); c.fill(); }); c.globalCompositeOperation = 'source-over'; T('TOKYO', 'arch', 118, 40, 190, '#17181c'); T('SOUND', 'arch', 118, 40, 305, '#17181c'); T('FES', 'arch', 118, 40, 420, '#17181c'); T('代々木公園 野外音楽堂', 'zenb', 34, 44, 510, '#17181c'); });
  const P = (i, im, fx, fy, z, fn) => { const x = i * 819, y = 1152, w = 816, h = 1088; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); cover(c, IM[im], 0, 0, w, h, fx, fy, z); c.textBaseline = 'alphabetic'; fn(w, h); c.restore(); out.push({ x, y, w, h }); };
  P(0, 'ad-anime', 0.5, 0.5, 1, () => { c.fillStyle = '#fff'; vtext(c, '折鶴の夜', 'minch', 700, 60, 116, 520); T('劇場アニメーション', 'zen', 28, 780, 990, '#fff', 'right'); T('7.17 FRI ROADSHOW', 'arch', 40, 780, 1046, '#fff', 'right'); });
  P(1, 'ad-fashion', 0.5, 0.4, 1, () => { T('HARE TO KE', 'mich', 76, 408, 92, '#ffffff', 'center', 0.04); T('ハレもケも、着る。', 'zenb', 40, 408, 1050, '#ffffff', 'center'); });
  P(2, 'ad-beauty', 0.1, 0.35, 1.12, () => { T('LUMEN ROUGE', 'mich', 58, 408, 1010, '#fff', 'center', 0.04); T('07 — 夕凪コーラル', 'minch', 36, 408, 1056, '#fff', 'center'); });
  P(3, 'ad-idol', 0.5, 0.75, 1, () => { T('NOVA5', 'arch', 150, 408, 170, '#fff', 'center', 0.04); T('WORLD TOUR 渋谷公演', 'zenb', 42, 408, 1040, '#fff', 'center'); });
  P(4, 'ad-drink', 0.58, 0.5, 1, () => { T('KAMINARI', 'arch', 104, 408, 132, '#fff', 'center'); T('強炭酸、解禁。', 'dela', 66, 408, 1036, '#fff', 'center'); });
  const lin = (v) => Math.pow(v / 255, 2.2);
  for (const o of out) { const d = c.getImageData(o.x, o.y, o.w, o.h).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 211) { r += lin(d[i]); g += lin(d[i + 1]); b += lin(d[i + 2]); n++; } o.avg = [r / n, g / n, b / n].map((q) => +q.toFixed(4)); }
  return out;
});
await save('ads.png');
fs.writeFileSync('sculta/data/ads.json', JSON.stringify(ads));

// foliage cards: 0 leaves (neutral luminance, tinted in shader) 1 blossom
await p.evaluate(() => {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const c = cv.getContext('2d'); window.CV = cv; let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const branch = (ox) => { c.strokeStyle = '#4a3a30'; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { c.lineWidth = 5 - i * 0.4; let x = ox + 256, y = 256; c.beginPath(); c.moveTo(x, y); const a = (i / 9) * 6.283 + R(); for (let k = 0; k < 5; k++) { x += Math.cos(a + (R() - 0.5)) * 40; y += Math.sin(a + (R() - 0.5)) * 40; c.lineTo(x, y); } c.stroke(); } };
  branch(0);
  for (let i = 0; i < 330; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 222, x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, l = 16 + R() * 15; const v = 120 + R() * 110; c.save(); c.translate(x, y); c.rotate(R() * 6.283); c.fillStyle = `rgb(${v},${v},${v * 0.94})`; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.62, l, 0); c.quadraticCurveTo(0, l * 0.62, -l, 0); c.fill(); c.strokeStyle = `rgba(${v * 0.6},${v * 0.6},${v * 0.55},.8)`; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke(); c.restore(); }
  branch(512);
  for (let i = 0; i < 210; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 220, x = 768 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, q = 11 + R() * 8; c.save(); c.translate(x, y); c.rotate(R() * 6.283); c.scale(1, 0.62 + R() * 0.38); for (let k = 0; k < 5; k++) { c.rotate(6.283 / 5); const v = 205 + R() * 50; c.fillStyle = `rgb(${v},${v * 0.94},${v * 0.95})`; c.beginPath(); c.ellipse(0, -q * 0.62, q * 0.45, q * 0.62, 0, 0, 7); c.fill(); } c.fillStyle = 'rgb(214,120,140)'; c.beginPath(); c.arc(0, 0, q * 0.2, 0, 7); c.fill(); c.restore(); }
});
await save('foliage.png');
await b.close(); srv.close();
console.log('signs', meta.length, 'ads', ads.length);
