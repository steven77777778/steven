// node tools/ue/lights.mjs <out.json>  ->  every light source of the city (position, direction, area, colour, kind)
import fs from 'node:fs'; import { city } from '../../sculta/city.mjs'; const W = city(); fs.writeFileSync(process.argv[2], JSON.stringify(W.lights.map((l) => l.map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)))));
