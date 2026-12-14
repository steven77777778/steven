// =============================================================================
//  ProceduralTrees.js — 缺少 trees/*.glb 時的程序化樹木
//  雲杉：錐形樹幹 + 輪生下垂枝葉卡片；山毛櫸：樹幹/主枝 + 樹冠葉簇卡片
//  葉片貼圖以 Canvas 繪製（含 alpha 與由 alpha 推導的法線圖）
// =============================================================================
import * as THREE from 'three';
import { taperedTube, mergeSimple } from '../core/GeometryUtil.js';
import { ProceduralTextures, heightToNormal } from '../core/ProceduralTextures.js';
import { mulberry32 } from '../core/Noise.js';

function canvasTextures( draw, size = 512 ) {

	const c = document.createElement( 'canvas' );
	c.width = c.height = size;
	const g = c.getContext( '2d' );
	draw( g, size );
	const albedo = new THREE.CanvasTexture( c );
	albedo.colorSpace = THREE.SRGBColorSpace;
	albedo.anisotropy = 4;
	// 由 alpha（模糊後）推導法線，讓葉片有立體感
	const img = g.getImageData( 0, 0, size, size ).data;
	const H = new Float32Array( size * size );
	for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {

		// canvas 第 0 列在上方；DataTexture 第 0 列在下方 → 翻轉
		H[ ( size - 1 - y ) * size + x ] = img[ ( y * size + x ) * 4 + 3 ] / 255 * ( 0.6 + 0.4 * img[ ( y * size + x ) * 4 + 1 ] / 255 );

	}

	const nData = heightToNormal( H, size, 1.4 );
	const normal = new THREE.DataTexture( nData, size, size, THREE.RGBAFormat );
	normal.wrapS = normal.wrapT = THREE.ClampToEdgeWrapping;
	normal.minFilter = THREE.LinearMipmapLinearFilter;
	normal.generateMipmaps = true;
	normal.flipY = false;
	normal.needsUpdate = true;
	// CanvasTexture 預設 flipY = true，與上面翻轉後的法線一致
	return { albedo, normal };

}

function drawSpruceBranch( g, S ) {

	const rnd = mulberry32( 5 );
	g.clearRect( 0, 0, S, S );
	g.lineCap = 'round';
	const stem = ( x0, y0, x1, y1, w ) => {

		g.strokeStyle = '#3b2a1a'; g.lineWidth = w;
		g.beginPath(); g.moveTo( x0, y0 ); g.lineTo( x1, y1 ); g.stroke();

	};

	const needles = ( x0, y0, x1, y1, len, density ) => {

		const n = Math.floor( Math.hypot( x1 - x0, y1 - y0 ) * density );
		const ang = Math.atan2( y1 - y0, x1 - x0 );
		for ( let i = 0; i < n; i ++ ) {

			const t = i / n;
			const x = x0 + ( x1 - x0 ) * t, y = y0 + ( y1 - y0 ) * t;
			const l = len * ( 1 - 0.65 * t ) * ( 0.7 + 0.6 * rnd() );
			for ( const sgn of [ - 1, 1 ] ) {

				const a = ang + sgn * ( 0.9 + 0.5 * rnd() ) - 0.25;
				const gr = 50 + Math.floor( rnd() * 45 ), r = 22 + Math.floor( rnd() * 20 );
				g.strokeStyle = `rgb(${r},${gr},${18 + Math.floor( rnd() * 16 )})`;
				g.lineWidth = 1.6 + rnd() * 1.4;
				g.beginPath(); g.moveTo( x, y ); g.lineTo( x + Math.cos( a ) * l, y + Math.sin( a ) * l ); g.stroke();

			}

		}

	};

	// 主枝：左（樹幹側）→ 右（枝梢）
	const y = S * 0.5;
	stem( 0, y, S * 0.97, y + S * 0.03, 6 );
	needles( 0, y, S * 0.97, y + S * 0.03, S * 0.1, 0.55 );
	for ( let i = 0; i < 9; i ++ ) {

		const t = 0.1 + i * 0.095;
		const x0 = S * t, y0 = y + S * 0.03 * t;
		const len = S * ( 0.32 - 0.24 * t ) * ( 0.8 + 0.4 * rnd() );
		for ( const sgn of [ - 1, 1 ] ) {

			const x1 = x0 + len * 0.75, y1 = y0 + sgn * len * 0.62;
			stem( x0, y0, x1, y1, 3 );
			needles( x0, y0, x1, y1, S * 0.065, 0.7 );

		}

	}

}

function drawBeechCluster( g, S ) {

	const rnd = mulberry32( 9 );
	g.clearRect( 0, 0, S, S );
	g.strokeStyle = '#4a3a28'; g.lineWidth = 4; g.lineCap = 'round';
	const twigs = [];
	for ( let i = 0; i < 6; i ++ ) {

		const a = rnd() * Math.PI * 2;
		const x1 = S / 2 + Math.cos( a ) * S * 0.42, y1 = S / 2 + Math.sin( a ) * S * 0.42;
		g.beginPath(); g.moveTo( S / 2, S / 2 ); g.lineTo( x1, y1 ); g.stroke();
		twigs.push( [ x1, y1 ] );

	}

	for ( let i = 0; i < 95; i ++ ) {

		const tw = twigs[ i % twigs.length ];
		const t = 0.25 + 0.75 * rnd();
		const x = S / 2 + ( tw[ 0 ] - S / 2 ) * t + ( rnd() - 0.5 ) * S * 0.12;
		const y = S / 2 + ( tw[ 1 ] - S / 2 ) * t + ( rnd() - 0.5 ) * S * 0.12;
		const rot = rnd() * Math.PI * 2, L = S * ( 0.06 + rnd() * 0.04 ), W = L * 0.55;
		const shade = 0.75 + rnd() * 0.5;
		const r = Math.floor( ( 38 + rnd() * 30 ) * shade ), gg = Math.floor( ( 82 + rnd() * 45 ) * shade ), b = Math.floor( ( 22 + rnd() * 18 ) * shade );
		g.save(); g.translate( x, y ); g.rotate( rot );
		g.fillStyle = `rgb(${r},${gg},${b})`;
		g.beginPath();
		g.moveTo( - L, 0 ); g.quadraticCurveTo( - L * 0.2, - W, L, 0 ); g.quadraticCurveTo( - L * 0.2, W, - L, 0 );
		g.fill();
		g.strokeStyle = `rgba(${r + 40},${gg + 40},${b + 20},0.6)`; g.lineWidth = 1.2;
		g.beginPath(); g.moveTo( - L * 0.9, 0 ); g.lineTo( L * 0.9, 0 ); g.stroke();
		g.restore();

	}

}

// 葉片卡片：沿 dir 延伸、往下彎（droop），roll 為繞枝軸旋轉
function branchCard( out, origin, dir, length, width, droop, roll, crownCenter, crownAxisOnly ) {

	const up = new THREE.Vector3( 0, 1, 0 );
	const side = new THREE.Vector3().crossVectors( dir, up ).normalize();
	side.applyAxisAngle( dir, roll );
	const segs = 3;
	const base = out.pos.length / 3;
	for ( let k = 0; k <= segs; k ++ ) {

		const t = k / segs;
		const p = origin.clone().addScaledVector( dir, length * t );
		p.y -= droop * length * t * t;
		const w = width * ( 0.55 + 0.45 * Math.sin( Math.PI * Math.min( 1, t * 1.15 + 0.1 ) ) );
		for ( const sgn of [ - 1, 1 ] ) {

			const q = p.clone().addScaledVector( side, sgn * w / 2 );
			out.pos.push( q.x, q.y, q.z );
			out.uv.push( t, sgn < 0 ? 0 : 1 );
			// 樹冠法線技巧：混合「由樹冠中心向外」方向，使葉叢受光柔和
			const radial = crownAxisOnly ? new THREE.Vector3( q.x, 0, q.z ) : q.clone().sub( crownCenter );
			radial.normalize();
			const n = radial.multiplyScalar( 0.75 ).add( new THREE.Vector3( 0, 0.45, 0 ) ).normalize();
			out.nrm.push( n.x, n.y, n.z );

		}

	}

	for ( let k = 0; k < segs; k ++ ) {

		const a = base + k * 2, b = a + 1, c = a + 2, d = a + 3;
		out.idx.push( a, c, b, b, c, d );

	}

}

function cardsGeometry( out ) {

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( out.pos, 3 ) );
	g.setAttribute( 'normal', new THREE.Float32BufferAttribute( out.nrm, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( out.uv, 2 ) );
	g.setIndex( out.idx );
	return g;

}

function makeSpruce( seed, height, slim, mats ) {

	const rnd = mulberry32( seed );
	const trunk = taperedTube( [ new THREE.Vector3( 0, - 0.5, 0 ), new THREE.Vector3( 0.05, height * 0.5, - 0.03 ), new THREE.Vector3( 0, height, 0.02 ) ], [ 0.3 * slim + 0.05, 0.16, 0.02 ], { radial: 9, segments: 18, uvScaleV: 0.4, wobble: 0.06 } );
	const out = { pos: [], nrm: [], uv: [], idx: [] };
	const y0 = 2.2;
	const maxR = height * 0.24 * slim;
	for ( let y = y0; y < height - 0.3; y += 0.42 + rnd() * 0.1 ) {

		const h = ( y - y0 ) / ( height - y0 );
		const L = maxR * Math.pow( 1 - h, 0.85 ) + 0.35;
		const n = 6 + Math.floor( rnd() * 2 );
		const off = rnd() * Math.PI * 2;
		for ( let b = 0; b < n; b ++ ) {

			const a = off + ( b / n ) * Math.PI * 2 + ( rnd() - 0.5 ) * 0.4;
			const dir = new THREE.Vector3( Math.sin( a ), - 0.12 - 0.15 * h, Math.cos( a ) ).normalize();
			const origin = new THREE.Vector3( 0, y, 0 );
			const center = new THREE.Vector3( 0, y, 0 );
			branchCard( out, origin, dir, L, L * 0.62, 0.22, ( rnd() - 0.5 ) * 0.6, center, true );
			if ( L > 1.2 ) branchCard( out, origin.clone().add( new THREE.Vector3( 0, 0.12, 0 ) ), dir, L * 0.85, L * 0.5, 0.15, Math.PI / 2 + ( rnd() - 0.5 ) * 0.5, center, true );

		}

	}

	// 樹頂
	branchCard( out, new THREE.Vector3( 0, height - 1.2, 0 ), new THREE.Vector3( 0, 1, 0 ), 1.6, 0.7, 0, 0, new THREE.Vector3( 0, height - 2, 0 ), false );
	branchCard( out, new THREE.Vector3( 0, height - 1.2, 0 ), new THREE.Vector3( 0, 1, 0 ), 1.6, 0.7, 0, Math.PI / 2, new THREE.Vector3( 0, height - 2, 0 ), false );
	return { name: `spruce-${seed}`, parts: [ { geometry: trunk, material: mats.barkConifer }, { geometry: cardsGeometry( out ), material: mats.spruceLeaves } ] };

}

function makeBeech( seed, height, mats ) {

	const rnd = mulberry32( seed );
	const tubes = [];
	const trunkTop = height * 0.45;
	tubes.push( taperedTube( [ new THREE.Vector3( 0, - 0.5, 0 ), new THREE.Vector3( 0.1, trunkTop * 0.5, 0 ), new THREE.Vector3( 0, trunkTop, 0.1 ) ], [ 0.42, 0.3, 0.22 ], { radial: 10, segments: 12, uvScaleV: 0.35 } ) );
	const crownC = new THREE.Vector3( 0, height * 0.66, 0 );
	const crownR = new THREE.Vector3( height * 0.3, height * 0.32, height * 0.3 );
	for ( let b = 0; b < 6; b ++ ) {

		const a = ( b / 6 ) * Math.PI * 2 + rnd() * 0.5;
		const start = new THREE.Vector3( 0, trunkTop * ( 0.75 + rnd() * 0.25 ), 0 );
		const mid = new THREE.Vector3( Math.sin( a ) * crownR.x * 0.35, crownC.y - 1 + rnd() * 2, Math.cos( a ) * crownR.z * 0.35 );
		const end = new THREE.Vector3( Math.sin( a ) * crownR.x * 0.7, crownC.y + crownR.y * ( 0.2 + rnd() * 0.4 ), Math.cos( a ) * crownR.z * 0.7 );
		tubes.push( taperedTube( [ start, mid, end ], [ 0.18, 0.1, 0.03 ], { radial: 6, segments: 8, uvScaleV: 0.35 } ) );

	}

	const out = { pos: [], nrm: [], uv: [], idx: [] };
	const count = 420;
	for ( let i = 0; i < count; i ++ ) {

		// 樹冠橢球殼上的隨機點
		const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2;
		const r = Math.sqrt( 1 - u * u ), shell = 0.62 + 0.38 * Math.cbrt( rnd() );
		const dirR = new THREE.Vector3( r * Math.cos( th ), u * 0.9, r * Math.sin( th ) );
		const p = new THREE.Vector3( dirR.x * crownR.x * shell, dirR.y * crownR.y * shell, dirR.z * crownR.z * shell ).add( crownC );
		if ( p.y < trunkTop * 0.9 ) p.y = trunkTop * 0.9 + rnd();
		const size = 2.2 + rnd() * 1.2;
		const dir = new THREE.Vector3( rnd() - 0.5, rnd() * 0.6 - 0.3, rnd() - 0.5 ).normalize();
		const origin = p.clone().addScaledVector( dir, - size / 2 );
		branchCard( out, origin, dir, size, size, 0.05, rnd() * Math.PI, crownC, false );

	}

	return { name: `beech-${seed}`, parts: [ { geometry: mergeSimple( tubes ), material: mats.barkBeech }, { geometry: cardsGeometry( out ), material: mats.beechLeaves } ] };

}

export function createProceduralTrees( ctx ) {

	const spruceTex = canvasTextures( drawSpruceBranch );
	const beechTex = canvasTextures( drawBeechCluster );
	const barkC = ProceduralTextures.makeBarkSet( 256, 31, true );
	const barkB = ProceduralTextures.makeBarkSet( 256, 32, false );
	const leaf = ( t, color ) => new THREE.MeshStandardMaterial( {
		map: t.albedo, normalMap: t.normal, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.86, metalness: 0, color, envMapIntensity: 0.55 // 樹冠內部受天空遮蔽 → 降低環境光
	} );
	const mats = {
		spruceLeaves: leaf( spruceTex, 0xd8e2d0 ),
		beechLeaves: leaf( beechTex, 0xe8eee0 ),
		barkConifer: new THREE.MeshStandardMaterial( { map: barkC.albedo, normalMap: barkC.normal, roughnessMap: barkC.roughness, roughness: 1 } ),
		barkBeech: new THREE.MeshStandardMaterial( { map: barkB.albedo, normalMap: barkB.normal, roughnessMap: barkB.roughness, roughness: 1 } )
	};
	// 葉片使用「樹冠法線」：雙面渲染時不翻轉背面法線，避免葉叢背光面發黑
	const noFlip = ( shader ) => {

		shader.fragmentShader = shader.fragmentShader.replace( '#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace( 'gl_FrontFacing ? 1.0 : - 1.0', '1.0' ) );

	};

	ctx.registerMaterial( mats.spruceLeaves, noFlip, 'foliage-noflip' );
	ctx.registerMaterial( mats.beechLeaves, noFlip, 'foliage-noflip' );
	ctx.registerMaterial( mats.barkConifer );
	ctx.registerMaterial( mats.barkBeech );
	return [
		makeSpruce( 101, 22, 1.0, mats ),
		makeSpruce( 202, 27, 0.8, mats ),
		makeBeech( 303, 21, mats )
	];

}
