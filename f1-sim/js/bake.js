// Merge static meshes that share a material into single draw calls (huge win for the 3 shadow cascades).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function bakeStatic(root, skip) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const victims = [];
  root.traverse((o) => {
    if (skip.has(o)) return;
    for (let p = o; p; p = p.parent) if (skip.has(p) || p.userData.dynamic) return;
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
    if (o.material.transparent || o.renderOrder !== 0) return;
    const g = o.geometry;
    const attrs = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n');
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${attrs}`;
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, list: [] });
    groups.get(key).list.push(o);
  });
  let before = 0, after = 0;
  for (const grp of groups.values()) {
    before += grp.list.length;
    if (grp.list.length < 2) { after += grp.list.length; continue; }
    const geos = grp.list.map((o) => {
      const g = o.geometry.clone();
      for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
      g.applyMatrix4(o.matrixWorld);
      return g.index ? g : g;
    });
    // all-indexed or all non-indexed is guaranteed by the key
    const merged = mergeGeometries(geos, false);
    if (!merged) { after += grp.list.length; continue; }
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, grp.mat);
    m.castShadow = grp.cast; m.receiveShadow = grp.recv;
    root.add(m);
    for (const o of grp.list) victims.push(o);
    geos.forEach(g => g.dispose());
    after++;
  }
  for (const o of victims) o.parent && o.parent.remove(o);
  return { before, after };
}
