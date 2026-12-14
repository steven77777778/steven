// Track-side buildings: grandstands, pit building, bridge, marshal posts, banners, distant castle and wind turbines.
import * as THREE from 'three';
import * as TX from './textures.js';
import { lit } from './registry.js';
import { HALF_W } from './track.js';

const BRANDS = [
  ['NORDWERK', '#0d1b2a', '#ffffff'], ['VELOXA', '#e10600', '#ffffff'], ['APEX OIL', '#ffd100', '#111111'],
  ['KRONTEC', '#ffffff', '#0047ab'], ['HOCHWALD', '#145a32', '#ffffff'], ['TURBOLUX', '#111111', '#ff6a00'],
  ['SILVA TYRES', '#f2f2f2', '#c8102e'], ['EIFEL ENERGIE', '#003b70', '#7cd1ff']
];

export function buildScenery(scene, track, env) {
  const ex = [];
  const conc = TX.concreteTextures(256);
  const concMat = lit(new THREE.MeshStandardMaterial({ map: conc.map, normalMap: conc.normalMap, roughness: 0.9 }));
  const steel = lit(new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.75, roughness: 0.4 }));
  const roofMat = lit(new THREE.MeshStandardMaterial({ color: 0xe9ecef, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }));
  const seatTex = TX.seatsTexture();
  const seatMat = lit(new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.7 }));
  const crowdGeo = new THREE.BoxGeometry(0.42, 0.75, 0.32); crowdGeo.translate(0, 0.38, 0);
  const crowdMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.85 }));
  const crowd = [];
  const W = (i) => track.W(i);

  const placeAt = (obj, i, side, d) => {
    const sg = side ? 1 : -1;
    const x = track.px[i] + track.nx[i] * sg * d, z = track.pz[i] + track.nz[i] * sg * d;
    obj.position.set(x, env.heightAt(x, z), z);
    // local +z faces the track
    obj.rotation.y = Math.atan2(-track.nx[i] * sg, -track.nz[i] * sg);
    return obj;
  };

  // ---------- grandstand: rows stepping up away from the track (local -z), along local x
  function grandstand(len, rows) {
    const g = new THREE.Group();
    const rowD = 0.9, rowH = 0.5;
    for (let r = 0; r < rows; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(len, rowH * (r + 1) + 1.5, rowD), concMat);
      step.position.set(0, (rowH * (r + 1) + 1.5) / 2, -r * rowD);
      step.castShadow = true; step.receiveShadow = true; g.add(step);
      const seats = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.45), seatMat);
      seats.material.map.repeat && 0;
      seats.position.set(0, rowH * (r + 1) + 1.5 + 0.2, -r * rowD + 0.25);
      seats.rotation.x = -0.25; g.add(seats);
      for (let x = -len / 2 + 0.5; x < len / 2 - 0.4; x += 0.62) {
        if (Math.random() < 0.18) continue;
        crowd.push({ g, x: x + (Math.random() - 0.5) * 0.1, y: rowH * (r + 1) + 1.5, z: -r * rowD + 0.05 });
      }
    }
    const depth = rows * rowD, top = rowH * rows + 1.5;
    // back wall + roof
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, top + 6, 0.4), concMat);
    back.position.set(0, (top + 6) / 2, -depth); back.castShadow = true; g.add(back);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.25, depth + 3.5), roofMat);
    roof.position.set(0, top + 6, -depth / 2 + 1.2); roof.rotation.x = 0.06; roof.castShadow = true; g.add(roof);
    for (let x = -len / 2; x <= len / 2; x += 12) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.3, top + 6, 0.3), steel);
      col.position.set(x, (top + 6) / 2, 1.0); col.castShadow = true; g.add(col);
    }
    // sponsor strip on roof fascia
    const b = BRANDS[Math.floor(Math.random() * BRANDS.length)];
    const fascia = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.4), lit(new THREE.MeshStandardMaterial({ map: TX.labelTexture(b[0], { w: 1024, h: 96, bg: b[1], fg: b[2], size: 70, italic: true }), roughness: 0.6 })));
    fascia.position.set(0, top + 5.4, 1.62 + 0.1); g.add(fascia);
    return g;
  }

  const S = (m) => Math.round(m / track.ds);
  const stands = [];
  // main grandstand opposite pits
  for (const at of [-S(110), S(10), S(130)]) stands.push({ i: W(at), side: 1, len: 110, rows: 18 });
  for (const c of track.corners) {
    if (c.kmax < 1 / 75) continue;
    const side = c.dir > 0 ? 0 : 1;
    stands.push({ i: c.apex, side, len: 70, rows: 14 });
  }
  for (const s of stands) {
    const d = track.ribbon[s.side][s.i] + 9;
    const g = placeAt(grandstand(s.len, s.rows), s.i, s.side, d);
    g.position.y -= 1.2;
    scene.add(g);
    ex.push({ x: g.position.x, z: g.position.z, r: s.len * 0.6 + 12 });
  }
  // spectators
  const cm = new THREE.InstancedMesh(crowdGeo, crowdMat, crowd.length);
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color();
  const palette = [0xd62828, 0xf77f00, 0xfcbf49, 0xeae2b7, 0x003049, 0x2a9d8f, 0xffffff, 0x222222, 0xe63946, 0x457b9d, 0xff006e, 0x8ac926];
  scene.updateMatrixWorld(true);
  crowd.forEach((c, n) => {
    v.set(c.x, c.y, c.z).applyMatrix4(c.g.matrixWorld);
    m4.makeRotationY(c.g.rotation.y + (Math.random() - 0.5) * 0.4);
    m4.setPosition(v);
    const sc = 0.9 + Math.random() * 0.2;
    m4.scale(new THREE.Vector3(sc, sc, sc));
    cm.setMatrixAt(n, m4);
    cm.setColorAt(n, col.set(palette[Math.floor(Math.random() * palette.length)]));
  });
  cm.castShadow = true; cm.receiveShadow = true;
  scene.add(cm);
  // sway the crowd a little
  const crowdBase = crowd.map((_, n) => { const mm = new THREE.Matrix4(); cm.getMatrixAt(n, mm); return mm; });

  // ---------- pit building on the left of the main straight
  {
    const i = W(-S(20));
    const g = new THREE.Group();
    const len = 260;
    const glass = lit(new THREE.MeshStandardMaterial({ color: 0x1f2c3a, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.5 }));
    const white = lit(new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.55 }));
    const dark = lit(new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.8 }));
    const base = new THREE.Mesh(new THREE.BoxGeometry(len, 6, 18), white); base.position.y = 3; g.add(base);
    for (let x = -len / 2 + 6; x < len / 2 - 4; x += 9.5) {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 4.6), dark); door.position.set(x, 2.3, 9.01); g.add(door);
    }
    const mid = new THREE.Mesh(new THREE.BoxGeometry(len, 7, 16), glass); mid.position.set(0, 9.5, -0.5); g.add(mid);
    const top = new THREE.Mesh(new THREE.BoxGeometry(len + 4, 1.2, 22), white); top.position.y = 13.6; g.add(top);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(18, 24, 18), glass); tower.position.set(-len / 2 + 20, 12, -2); g.add(tower);
    const tcap = new THREE.Mesh(new THREE.BoxGeometry(20, 1.4, 20), white); tcap.position.set(-len / 2 + 20, 24.5, -2); g.add(tcap);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(60, 3.2), lit(new THREE.MeshStandardMaterial({ map: TX.labelTexture('EIFELRING', { w: 1024, h: 64, bg: '#f1f3f5', fg: '#0d1b2a', size: 52, italic: true }), roughness: 0.5 })));
    sign.position.set(30, 15.8, 11.01); g.add(sign);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const d = track.ribbon[0][i] + 10;
    placeAt(g, i, 0, d);
    g.position.y = track.py[i] - 0.2;
    scene.add(g);
    ex.push({ x: g.position.x, z: g.position.z, r: 150 });
  }

  // ---------- bridge over the long climb
  {
    let bi = 0, best = 1e9;
    for (let i = 0; i < track.N; i++) { const d = Math.abs(track.px[i] - 150) + Math.abs(track.pz[i] - 700); if (d < best && Math.abs(track.k[i]) < 1 / 800) { best = d; bi = i; } }
    const wl = track.wall[0][bi] + 3, wr = track.wall[1][bi] + 3;
    const g = new THREE.Group();
    const h = 7.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(wl + wr + 10, 1.1, 4.2), concMat); deck.position.set((wr - wl) / 2, h, 0); g.add(deck);
    for (const x of [-wl, wr]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, h + 4, 3.2), concMat); p.position.set(x, h / 2 - 2, 0); g.add(p); }
    for (const z of [-2.2, 2.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(wl + wr + 10, 1.2, 0.1), steel); rail.position.set((wr - wl) / 2, h + 1.15, z); g.add(rail);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(wl + wr - 2, 1.6), lit(new THREE.MeshStandardMaterial({ map: TX.labelTexture('EIFEL ENERGIE  •  NORDWERK', { w: 1024, h: 80, bg: '#003b70', fg: '#ffffff', size: 54, italic: true }), roughness: 0.6 })));
      ban.position.set((wr - wl) / 2, h - 0.2, z * 1.0 + Math.sign(z) * 0.02);
      if (z < 0) ban.rotation.y = Math.PI;
      g.add(ban);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(track.px[bi], track.py[bi], track.pz[bi]);
    g.rotation.y = Math.atan2(-track.nz[bi], track.nx[bi]);
    scene.add(g);
    ex.push({ x: g.position.x, z: g.position.z, r: 30 });
  }

  // ---------- banners on the armco
  {
    const mats = BRANDS.map(b => lit(new THREE.MeshStandardMaterial({ map: TX.labelTexture(b[0], { w: 512, h: 80, bg: b[1], fg: b[2], size: 50, italic: true }), roughness: 0.65 })));
    const geo = new THREE.PlaneGeometry(5.4, 0.62);
    let n = 0;
    for (let i = 0; i < track.N; i += S(70)) {
      for (const side of [0, 1]) {
        if (((i / S(70)) + side) % 2) continue;
        const sg = side ? 1 : -1;
        const w = track.wall[side][i] - 0.12;
        const m = new THREE.Mesh(geo, mats[n++ % mats.length]);
        const x = track.px[i] + track.nx[i] * sg * w, z = track.pz[i] + track.nz[i] * sg * w;
        m.position.set(x, track.py[i] + track.shoulderH(side, i, w + 0.12) + 0.62, z);
        m.rotation.y = Math.atan2(-track.nx[i] * sg, -track.nz[i] * sg);
        m.receiveShadow = true;
        scene.add(m);
      }
    }
  }

  // ---------- marshal posts
  {
    const hut = new THREE.BoxGeometry(2.2, 2.4, 2.0); hut.translate(0, 1.2, 0);
    const roof = new THREE.BoxGeometry(2.8, 0.2, 2.6); roof.translate(0, 2.5, 0);
    const hutMat = lit(new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 }));
    const roofM = lit(new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: 0.6 }));
    for (let i = S(260), k = 0; i < track.N; i += S(330), k++) {
      const side = k % 2;
      const d = track.wall[side][i] + 3.5;
      const g = new THREE.Group();
      const a = new THREE.Mesh(hut, hutMat), b = new THREE.Mesh(roof, roofM);
      a.castShadow = b.castShadow = true;
      g.add(a, b);
      placeAt(g, i, side, d);
      g.position.y = track.py[i] + track.shoulderH(side, i, d);
      scene.add(g);
    }
  }

  // ---------- castle on a hill (Eifel landmark style)
  {
    const g = new THREE.Group();
    const stone = lit(new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95 }));
    const roofR = lit(new THREE.MeshStandardMaterial({ color: 0x4a2f2a, roughness: 0.8 }));
    const keep = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 34, 16), stone); keep.position.y = 17; g.add(keep);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(10.5, 12, 16), roofR); cap.position.y = 40; g.add(cap);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(46, 16, 18), stone); hall.position.set(28, 8, 0); g.add(hall);
    const hr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 13, 10, 4, 1), roofR); hr.rotation.y = Math.PI / 4; hr.scale.set(2.5, 1, 1); hr.position.set(28, 21, 0); g.add(hr);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(80, 7, 60), stone); wall.position.set(18, 3.5, 0); g.add(wall);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const cx = -820, cz = -620;
    g.position.set(cx, env.heightAt(cx, cz) - 2, cz);
    g.scale.setScalar(1.4);
    scene.add(g);
    ex.push({ x: cx, z: cz, r: 90 });
  }

  // ---------- wind turbines on far hills
  const rotors = [];
  {
    const white = lit(new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.5 }));
    const towerG = new THREE.CylinderGeometry(1.2, 2.4, 100, 12); towerG.translate(0, 50, 0);
    const bladeG = new THREE.BoxGeometry(1.6, 52, 0.5); bladeG.translate(0, 26, 0);
    const spots = [[2200, -1200], [2400, -900], [2650, -650], [-1700, 1900], [-1900, 2200], [2600, 2300]];
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      const t = new THREE.Mesh(towerG, white); g.add(t);
      const nac = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.5, 10), white); nac.position.set(0, 101, 0); g.add(nac);
      const rotor = new THREE.Group(); rotor.position.set(0, 101, 5.2);
      for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(bladeG, white); b.rotation.z = k * Math.PI * 2 / 3; rotor.add(b); }
      rotor.userData.dynamic = true;
      g.add(rotor); rotors.push(rotor);
      g.position.set(x, env.heightAt(x, z) - 1, z);
      g.rotation.y = 0.6;
      g.traverse(o => { if (o.isMesh) o.castShadow = true; });
      scene.add(g);
      ex.push({ x, z, r: 25 });
    }
  }

  let tAcc = 0;
  return {
    exclusions: ex,
    update(dt, excitement) {
      tAcc += dt;
      for (const r of rotors) r.rotation.z += dt * 1.1;
      // cheering crowd bob (cheap: only every few frames)
      if (excitement > 0.01 && Math.floor(tAcc * 20) % 2 === 0) {
        for (let n = 0; n < crowdBase.length; n += 1) {
          const mm = crowdBase[n];
          m4.copy(mm);
          const jump = Math.max(0, Math.sin(tAcc * 9 + n * 1.7)) * 0.18 * excitement;
          m4.elements[13] += jump;
          cm.setMatrixAt(n, m4);
        }
        cm.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
export { HALF_W };
