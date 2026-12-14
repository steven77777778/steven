// =============================================================================
//  ProceduralCar.js — 備用開輪賽車模型（僅在 /assets/car/car.glb 缺少時使用）
//  以放樣曲面（單體殼、鼻錐、側箱、引擎蓋）、翼型擠出（前/後翼）、旋轉體
//  （輪胎、輪圈、安全帽）與錐形管（懸吊、Halo）建模 —— 不使用基本幾何體。
//  無任何真實車隊、贊助商或商標；塗裝為自創配色。
//  產生的節點命名與 GLB 規範一致（wheel_FL…、steering_wheel、halo、helmet），
//  讓 CarVisual 以同一套綁定流程處理。
//  車體座標：重心為原點，地面 y = -cgHeight，+Z 前、+X 左
// =============================================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { loftGeometry, mergeSimple, taperedTube, extrudeProfileX, roundedRectShape, airfoilShape } from '../core/GeometryUtil.js';
import { ProceduralTextures } from '../core/ProceduralTextures.js';

const V = CONFIG.vehicle;
const GROUND = - V.cgHeight;
const Y = ( hg ) => hg + GROUND; // 離地高度 → 車體 y
const A_FRONT = V.wheelbase * ( 1 - V.frontWeight );
const A_REAR = - V.wheelbase * V.frontWeight;

// ---------------------------------------------------------------------------
// 貼圖：塗裝、輪胎側壁、方向盤螢幕
// ---------------------------------------------------------------------------
function makeLiveryTexture() {

	const W = 1024, H = 512;
	const c = document.createElement( 'canvas' );
	c.width = W; c.height = H;
	const g = c.getContext( '2d' );
	// u：截面一周（0 = 左側中線，0.25 = 頂部，0.5 = 右側，0.75 = 底部）；v：車尾 → 車頭（flipY=false：畫布由上往下）
	g.fillStyle = '#0c1834';
	g.fillRect( 0, 0, W, H );
	// 下半部碳纖維深色
	g.fillStyle = '#07080b';
	g.fillRect( W * 0.53, 0, W * 0.44, H );
	// 頂部主色帶（亮青綠）與白色細線
	const stripe = ( u0, u1, color ) => {

		g.fillStyle = color;
		g.fillRect( W * u0, 0, W * ( u1 - u0 ), H );

	};

	stripe( 0.205, 0.295, '#13c9bd' );
	stripe( 0.195, 0.203, '#f4f6f8' );
	stripe( 0.297, 0.305, '#f4f6f8' );
	// 側面斜向色塊（左右對稱）
	for ( const base of [ 0.0, 0.5 ] ) {

		g.save();
		g.fillStyle = '#13c9bd';
		g.beginPath();
		const x0 = W * ( base + ( base === 0 ? 0.02 : 0.40 ) );
		const x1 = W * ( base + ( base === 0 ? 0.10 : 0.48 ) );
		g.moveTo( x0, H * 0.18 );
		g.lineTo( x1, H * 0.18 );
		g.lineTo( x1, H * 0.48 );
		g.lineTo( x0, H * 0.62 );
		g.closePath();
		g.fill();
		g.restore();

	}

	// 細微髒污與擦痕（物理感）
	for ( let i = 0; i < 1400; i ++ ) {

		const x = Math.random() * W, y = Math.random() * H * 0.5;
		g.fillStyle = `rgba(40,36,30,${Math.random() * 0.05})`;
		g.fillRect( x, y, 1 + Math.random() * 6, 1 + Math.random() * 2 );

	}

	// 車號（鼻錐頂部）
	g.save();
	g.translate( W * 0.25, H * 0.86 );
	g.rotate( Math.PI / 2 );
	g.fillStyle = '#f4f6f8';
	g.font = 'bold 64px "Arial Narrow", Arial, sans-serif';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillText( '27', 0, 0 );
	g.restore();
	const t = new THREE.CanvasTexture( c );
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	t.flipY = false;
	return t;

}

function makeTyreTexture() {

	const W = 1024, H = 128;
	const c = document.createElement( 'canvas' );
	c.width = W; c.height = H;
	const g = c.getContext( '2d' );
	g.fillStyle = '#1a1a1b';
	g.fillRect( 0, 0, W, H );
	// 胎面（中段）略亮、有磨耗紋
	g.fillStyle = '#202022';
	g.fillRect( 0, H * 0.32, W, H * 0.36 );
	for ( let i = 0; i < 2600; i ++ ) {

		g.fillStyle = `rgba(${70 + Math.random() * 40},${70 + Math.random() * 40},${70 + Math.random() * 40},${Math.random() * 0.12})`;
		g.fillRect( Math.random() * W, H * ( 0.32 + Math.random() * 0.36 ), 2 + Math.random() * 10, 1 );

	}

	// 側壁配方色環（中性黃）與通用文字（無品牌）
	for ( const y of [ 0.16, 0.84 ] ) {

		g.fillStyle = '#e8c21a';
		g.fillRect( 0, H * y - 3, W, 6 );
		g.fillStyle = 'rgba(235,235,235,0.85)';
		g.font = 'bold 15px Arial, sans-serif';
		g.textBaseline = 'middle';
		for ( let k = 0; k < 4; k ++ ) g.fillText( 'RACING SLICK  ·  305/720 R18', k * W / 4 + 20, H * ( y < 0.5 ? 0.075 : 0.925 ) );

	}

	const t = new THREE.CanvasTexture( c );
	t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = THREE.RepeatWrapping;
	t.anisotropy = 8;
	return t;

}

export function makeDisplayCanvas() {

	const c = document.createElement( 'canvas' );
	c.width = 256; c.height = 144;
	return c;

}

// ---------------------------------------------------------------------------
// 輔助幾何
// ---------------------------------------------------------------------------
function lathe( points, segments = 48, phiStart = 0, phiLength = Math.PI * 2 ) {

	return new THREE.LatheGeometry( points.map( ( p ) => new THREE.Vector2( p[ 0 ], p[ 1 ] ) ), segments, phiStart, phiLength );

}

// 由上視 (x, z) 截面沿 Y 擠出（底板）
function extrudeTopView( points, thickness, bevel = 0.004 ) {

	const s = new THREE.Shape();
	s.moveTo( points[ 0 ][ 0 ], points[ 0 ][ 1 ] );
	for ( let i = 1; i < points.length; i ++ ) s.lineTo( points[ i ][ 0 ], points[ i ][ 1 ] );
	s.closePath();
	const g = new THREE.ExtrudeGeometry( s, { depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 } );
	// shape (x, y) = (車身 x, 車身 z)；擠出 +Z → 轉成 -Y
	g.rotateX( Math.PI / 2 );
	return g;

}

function tube( pts, r, radial = 8 ) {

	return taperedTube( pts.map( ( p ) => new THREE.Vector3( p[ 0 ], p[ 1 ], p[ 2 ] ) ), Array.isArray( r ) ? r : [ r ], { radial, segments: Math.max( 4, pts.length * 6 ) } );

}

function mirrorX( geo ) {

	const g = geo.clone();
	// scale 會一併以法線矩陣翻轉法線；另需反轉三角形繞序
	g.scale( - 1, 1, 1 );
	if ( ! g.index ) g.setIndex( Array.from( { length: g.attributes.position.count }, ( _, i ) => i ) );
	const a = g.index.array;
	for ( let i = 0; i < a.length; i += 3 ) {

		const t = a[ i + 1 ]; a[ i + 1 ] = a[ i + 2 ]; a[ i + 2 ] = t;

	}

	return g;

}

function symmetric( geo ) {

	return [ geo, mirrorX( geo ) ];

}

function wingGeometry( chord, thickness, camber, aoaDeg, span, le, hg ) {

	const g = extrudeProfileX( airfoilShape( chord, thickness, camber, aoaDeg, 28 ), span, { bevel: 0.002, curveSegments: 4 } );
	g.translate( 0, Y( hg ), le );
	return g;

}

function plateGeometry( z0, z1, y0, y1, thickness, radius, x ) {

	const len = z0 - z1, h = y1 - y0;
	const g = extrudeProfileX( roundedRectShape( len, h, radius, ( z0 + z1 ) / 2, ( y0 + y1 ) / 2 ), thickness, { bevel: 0.002, curveSegments: 6 } );
	g.translate( x, 0, 0 );
	return g;

}

// ---------------------------------------------------------------------------
// 輪胎 + 輪圈（輪心為原點，軸向 X，外側 +X）
// ---------------------------------------------------------------------------
function wheelGeometries( R, W ) {

	const rimR = 0.232;
	const h = W / 2;
	const tyre = lathe( [
		[ rimR, - h + 0.012 ], [ rimR + 0.012, - h ], [ R - 0.04, - h - 0.006 ], [ R - 0.012, - h + 0.018 ],
		[ R, - h + 0.05 ], [ R + 0.002, 0 ], [ R, h - 0.05 ], [ R - 0.012, h - 0.018 ],
		[ R - 0.04, h + 0.006 ], [ rimR + 0.012, h ], [ rimR, h - 0.012 ]
	], 64 );
	tyre.rotateZ( - Math.PI / 2 );
	// 輪圈：內桶 → 外緣 → 外側輪蓋（微凹）→ 輪轂（雙面材質的薄殼）
	const rim = lathe( [
		[ rimR - 0.03, - h + 0.04 ], [ rimR, - h + 0.012 ], [ rimR - 0.006, - h + 0.03 ], [ rimR - 0.008, h - 0.03 ],
		[ rimR + 0.002, h - 0.02 ], [ rimR + 0.004, h - 0.006 ], [ rimR - 0.012, h - 0.016 ], [ 0.16, h - 0.03 ],
		[ 0.06, h - 0.022 ], [ 0.045, h - 0.006 ], [ 0.012, h - 0.004 ]
	], 48 );
	rim.rotateZ( - Math.PI / 2 );
	const nut = lathe( [ [ 0.03, h - 0.01 ], [ 0.034, h + 0.012 ], [ 0.028, h + 0.028 ], [ 0.001, h + 0.03 ] ], 6 );
	nut.rotateZ( - Math.PI / 2 );
	return { tyre, rim, nut };

}

// ---------------------------------------------------------------------------
// 主建構函式
// ---------------------------------------------------------------------------
export function createProceduralCar( ctx ) {

	const root = new THREE.Group();
	root.name = 'procedural-car';

	// ---- 材質 ----
	const carbonTex = ProceduralTextures.makeCarbonTexture( 256 );
	carbonTex.wrapS = carbonTex.wrapT = THREE.RepeatWrapping;
	carbonTex.repeat.set( 6, 6 );
	const livery = makeLiveryTexture();
	const mats = {
		paint: new THREE.MeshPhysicalMaterial( { name: 'car-paint', map: livery, metalness: 0.3, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05 } ),
		carbon: new THREE.MeshPhysicalMaterial( { name: 'car-carbon', map: carbonTex, metalness: 0.15, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12 } ),
		carbonMatte: new THREE.MeshStandardMaterial( { name: 'car-carbon-matte', map: carbonTex, metalness: 0.1, roughness: 0.62 } ),
		tyre: new THREE.MeshStandardMaterial( { name: 'car-tyre', map: makeTyreTexture(), metalness: 0, roughness: 0.86 } ),
		rim: new THREE.MeshStandardMaterial( { name: 'car-rim', color: 0x26282c, metalness: 0.85, roughness: 0.32, side: THREE.DoubleSide } ),
		nut: new THREE.MeshStandardMaterial( { name: 'car-nut', color: 0xc8202a, metalness: 0.6, roughness: 0.3 } ),
		metal: new THREE.MeshStandardMaterial( { name: 'car-metal', color: 0x8a8d92, metalness: 0.9, roughness: 0.28 } ),
		intake: new THREE.MeshStandardMaterial( { name: 'car-intake', color: 0x050506, metalness: 0, roughness: 0.9 } ),
		helmet: new THREE.MeshPhysicalMaterial( { name: 'car-helmet', color: 0xf2f2f0, metalness: 0.1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 } ),
		helmetAccent: new THREE.MeshPhysicalMaterial( { name: 'car-helmet-accent', color: 0x13c9bd, metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 } ),
		visor: new THREE.MeshPhysicalMaterial( { name: 'car-visor', color: 0x0a0c10, metalness: 0.4, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 } ),
		mirror: new THREE.MeshStandardMaterial( { name: 'car-mirror', color: 0xdfe4ea, metalness: 1, roughness: 0.04 } ),
		light: new THREE.MeshStandardMaterial( { name: 'car-rain-light', color: 0x330000, emissive: 0xff1010, emissiveIntensity: 2.5, roughness: 0.4 } ),
		suit: new THREE.MeshStandardMaterial( { name: 'car-suit', color: 0x1c2a4a, metalness: 0, roughness: 0.85 } ),
		glove: new THREE.MeshStandardMaterial( { name: 'car-glove', color: 0x14161a, metalness: 0, roughness: 0.8 } ),
		grip: new THREE.MeshStandardMaterial( { name: 'car-grip', color: 0x121314, metalness: 0, roughness: 0.95 } ),
		tcam: new THREE.MeshPhysicalMaterial( { name: 'car-tcam', color: 0xf0d400, metalness: 0.1, roughness: 0.35, clearcoat: 1 } ),
		exhaust: new THREE.MeshStandardMaterial( { name: 'car-exhaust', color: 0x6b5a4a, metalness: 0.9, roughness: 0.45 } )
	};
	const displayCanvas = makeDisplayCanvas();
	const displayTex = new THREE.CanvasTexture( displayCanvas );
	displayTex.colorSpace = THREE.SRGBColorSpace;
	mats.display = new THREE.MeshStandardMaterial( { name: 'car-display', color: 0x000000, emissive: 0xffffff, emissiveMap: displayTex, emissiveIntensity: 1.3, roughness: 0.2 } );
	for ( const m of Object.values( mats ) ) ctx.registerMaterial( m );

	const buckets = new Map();
	const add = ( mat, ...geos ) => {

		if ( ! buckets.has( mat ) ) buckets.set( mat, [] );
		buckets.get( mat ).push( ...geos.flat() );

	};

	// ---- 單體殼 + 鼻錐 + 引擎蓋（單一放樣）----
	const tubSections = [
		{ z: - 1.95, w: 0.26, h: 0.24, y: Y( 0.28 ), n: 2.2 },
		{ z: - 1.55, w: 0.40, h: 0.34, y: Y( 0.31 ), n: 2.4 },
		{ z: - 1.05, w: 0.58, h: 0.46, y: Y( 0.37 ), n: 2.6 },
		{ z: - 0.55, w: 0.70, h: 0.56, y: Y( 0.42 ), n: 2.8 },
		{ z: - 0.15, w: 0.76, h: 0.60, y: Y( 0.44 ), n: 3.0 },
		{ z: 0.10, w: 0.78, h: 0.52, y: Y( 0.40 ), n: 3.0, top: 0.62 },
		{ z: 0.45, w: 0.74, h: 0.52, y: Y( 0.40 ), n: 3.0, top: 0.62 },
		{ z: 0.80, w: 0.66, h: 0.50, y: Y( 0.42 ), n: 2.8, top: 0.72 },
		{ z: 1.05, w: 0.56, h: 0.46, y: Y( 0.44 ), n: 2.6, top: 1.12 },
		{ z: 1.45, w: 0.46, h: 0.38, y: Y( 0.44 ), n: 2.5, top: 1.0 },
		{ z: 1.95, w: 0.36, h: 0.28, y: Y( 0.40 ), n: 2.4 },
		{ z: 2.40, w: 0.28, h: 0.21, y: Y( 0.34 ), n: 2.3 },
		{ z: 2.80, w: 0.19, h: 0.14, y: Y( 0.28 ), n: 2.2 },
		{ z: 3.06, w: 0.09, h: 0.07, y: Y( 0.25 ), n: 2.0 }
	];
	add( mats.paint, loftGeometry( tubSections, { radial: 48, steps: 120 } ) );

	// 駕駛艙側壁
	add( mats.paint, symmetric( loftGeometry( [
		{ z: - 0.16, w: 0.13, h: 0.28, x: 0.31, y: Y( 0.62 ), n: 3 },
		{ z: 0.20, w: 0.11, h: 0.26, x: 0.31, y: Y( 0.62 ), n: 3 },
		{ z: 0.60, w: 0.10, h: 0.22, x: 0.29, y: Y( 0.62 ), n: 3 },
		{ z: 0.96, w: 0.08, h: 0.12, x: 0.25, y: Y( 0.66 ), n: 3 }
	], { radial: 20, steps: 24 } ) ) );
	// 駕駛艙內襯（深色）
	add( mats.intake, loftGeometry( [
		{ z: - 0.12, w: 0.50, h: 0.06, y: Y( 0.56 ), n: 4 },
		{ z: 0.5, w: 0.48, h: 0.06, y: Y( 0.57 ), n: 4 },
		{ z: 0.92, w: 0.40, h: 0.06, y: Y( 0.60 ), n: 4 }
	], { radial: 16, steps: 12 } ) );

	// 進氣箱 / 鯊魚鰭
	add( mats.paint, loftGeometry( [
		{ z: - 1.92, w: 0.02, h: 0.08, y: Y( 0.48 ), n: 2.2 },
		{ z: - 1.50, w: 0.05, h: 0.16, y: Y( 0.56 ), n: 2.2 },
		{ z: - 1.00, w: 0.13, h: 0.22, y: Y( 0.67 ), n: 2.4 },
		{ z: - 0.60, w: 0.24, h: 0.30, y: Y( 0.78 ), n: 2.6 },
		{ z: - 0.30, w: 0.30, h: 0.34, y: Y( 0.83 ), n: 2.8 },
		{ z: - 0.15, w: 0.28, h: 0.20, y: Y( 0.84 ), n: 2.8 }
	], { radial: 32, steps: 48 } ) );
	add( mats.intake, loftGeometry( [
		{ z: - 0.16, w: 0.20, h: 0.13, y: Y( 0.86 ), n: 3 },
		{ z: - 0.143, w: 0.20, h: 0.13, y: Y( 0.86 ), n: 3 }
	], { radial: 24, steps: 2 } ) );
	// T 型攝影機艙
	add( mats.tcam, loftGeometry( [
		{ z: - 0.40, w: 0.05, h: 0.03, y: Y( 1.02 ), n: 2.5 },
		{ z: - 0.32, w: 0.11, h: 0.05, y: Y( 1.02 ), n: 2.5 },
		{ z: - 0.24, w: 0.07, h: 0.035, y: Y( 1.02 ), n: 2.5 }
	], { radial: 16, steps: 8 } ), tube( [ [ 0, Y( 0.98 ), - 0.33 ], [ 0, Y( 1.01 ), - 0.33 ] ], 0.008, 6 ) );

	// ---- 側箱（可樂瓶收腰）----
	const pod = loftGeometry( [
		{ z: - 1.58, w: 0.06, h: 0.10, x: 0.40, y: Y( 0.20 ), n: 2.4 },
		{ z: - 1.30, w: 0.18, h: 0.18, x: 0.42, y: Y( 0.22 ), n: 2.6 },
		{ z: - 0.80, w: 0.32, h: 0.30, x: 0.47, y: Y( 0.29 ), n: 2.8 },
		{ z: - 0.20, w: 0.40, h: 0.40, x: 0.50, y: Y( 0.34 ), n: 3.2 },
		{ z: 0.40, w: 0.38, h: 0.38, x: 0.52, y: Y( 0.36 ), n: 3.4 },
		{ z: 0.62, w: 0.32, h: 0.30, x: 0.53, y: Y( 0.37 ), n: 3.4 }
	], { radial: 36, steps: 60 } );
	add( mats.paint, symmetric( pod ) );
	const podMouth = loftGeometry( [
		{ z: 0.61, w: 0.27, h: 0.24, x: 0.53, y: Y( 0.37 ), n: 3.4 },
		{ z: 0.635, w: 0.27, h: 0.24, x: 0.53, y: Y( 0.37 ), n: 3.4 }
	], { radial: 28, steps: 2 } );
	add( mats.intake, symmetric( podMouth ) );

	// ---- 底板 + 擴散器 ----
	const floorPts = [
		[ 0.34, 1.38 ], [ 0.62, 1.05 ], [ 0.78, 0.62 ], [ 0.80, - 1.00 ], [ 0.56, - 1.32 ], [ 0.52, - 1.80 ], [ 0.42, - 1.98 ],
		[ - 0.42, - 1.98 ], [ - 0.52, - 1.80 ], [ - 0.56, - 1.32 ], [ - 0.80, - 1.00 ], [ - 0.78, 0.62 ], [ - 0.62, 1.05 ], [ - 0.34, 1.38 ]
	];
	const floor = extrudeTopView( floorPts, 0.018, 0.004 );
	floor.translate( 0, Y( 0.05 ), 0 );
	add( mats.carbonMatte, floor );
	const diffShape = new THREE.Shape();
	diffShape.moveTo( - 1.30, 0.032 );
	diffShape.quadraticCurveTo( - 1.65, 0.05, - 2.02, 0.22 );
	diffShape.lineTo( - 2.02, 0.235 );
	diffShape.quadraticCurveTo( - 1.65, 0.064, - 1.30, 0.046 );
	diffShape.closePath();
	const diff = extrudeProfileX( diffShape, 0.92, { bevel: 0.002, curveSegments: 8 } );
	diff.translate( 0, GROUND, 0 );
	add( mats.carbonMatte, diff );
	for ( const x of [ - 0.23, 0, 0.23 ] ) add( mats.carbonMatte, plateGeometry( - 1.45, - 2.0, Y( 0.04 ), Y( 0.20 ), 0.008, 0.02, x ) );

	// ---- 前翼 ----
	add( mats.carbon,
		wingGeometry( 0.30, 0.09, - 0.06, - 4, 1.86, 3.04, 0.085 ),
		wingGeometry( 0.20, 0.08, - 0.07, - 16, 1.74, 2.82, 0.13 ),
		wingGeometry( 0.16, 0.08, - 0.07, - 27, 1.60, 2.68, 0.18 )
	);
	add( mats.paint, plateGeometry( 3.10, 2.46, Y( 0.03 ), Y( 0.29 ), 0.014, 0.05, 0.935 ), plateGeometry( 3.10, 2.46, Y( 0.03 ), Y( 0.29 ), 0.014, 0.05, - 0.935 ) );
	add( mats.carbon, symmetric( tube( [ [ 0.07, Y( 0.21 ), 2.86 ], [ 0.09, Y( 0.13 ), 2.92 ], [ 0.10, Y( 0.09 ), 2.96 ] ], [ 0.016, 0.012 ], 6 ) ) );

	// ---- 後翼、尾樑翼、支柱 ----
	add( mats.carbon,
		wingGeometry( 0.34, 0.10, - 0.08, - 11, 1.0, - 2.12, 0.80 ),
		wingGeometry( 0.22, 0.09, - 0.08, - 30, 0.98, - 2.40, 0.90 ),
		wingGeometry( 0.18, 0.09, - 0.06, - 8, 0.90, - 2.28, 0.40 )
	);
	add( mats.paint, plateGeometry( - 1.98, - 2.70, Y( 0.42 ), Y( 1.01 ), 0.014, 0.08, 0.505 ), plateGeometry( - 1.98, - 2.70, Y( 0.42 ), Y( 1.01 ), 0.014, 0.08, - 0.505 ) );
	add( mats.carbon, symmetric( tube( [ [ 0.045, Y( 0.38 ), - 1.80 ], [ 0.045, Y( 0.62 ), - 2.02 ], [ 0.045, Y( 0.90 ), - 2.20 ], [ 0.045, Y( 0.93 ), - 2.30 ] ], [ 0.02, 0.014 ], 6 ) ) );
	// 防撞結構 + 雨燈
	add( mats.carbon, loftGeometry( [
		{ z: - 2.56, w: 0.11, h: 0.09, y: Y( 0.27 ), n: 2.4 },
		{ z: - 2.20, w: 0.15, h: 0.13, y: Y( 0.27 ), n: 2.4 },
		{ z: - 1.90, w: 0.22, h: 0.20, y: Y( 0.28 ), n: 2.4 }
	], { radial: 20, steps: 12 } ) );
	add( mats.light, loftGeometry( [
		{ z: - 2.585, w: 0.09, h: 0.05, y: Y( 0.27 ), n: 3 },
		{ z: - 2.555, w: 0.10, h: 0.06, y: Y( 0.27 ), n: 3 }
	], { radial: 16, steps: 2 } ) );
	add( mats.exhaust, tube( [ [ 0, Y( 0.44 ), - 1.86 ], [ 0, Y( 0.45 ), - 2.02 ], [ 0, Y( 0.46 ), - 2.10 ] ], [ 0.038, 0.045 ], 16 ) );

	// ---- 後照鏡 ----
	const mirrorHousing = loftGeometry( [
		{ z: 0.79, w: 0.15, h: 0.06, x: 0.45, y: Y( 0.76 ), n: 3 },
		{ z: 0.83, w: 0.16, h: 0.07, x: 0.45, y: Y( 0.76 ), n: 3 },
		{ z: 0.88, w: 0.10, h: 0.04, x: 0.45, y: Y( 0.76 ), n: 2.4 }
	], { radial: 20, steps: 8 } );
	add( mats.paint, symmetric( mirrorHousing ) );
	add( mats.mirror, symmetric( loftGeometry( [
		{ z: 0.785, w: 0.135, h: 0.048, x: 0.45, y: Y( 0.76 ), n: 3.2 },
		{ z: 0.79, w: 0.135, h: 0.048, x: 0.45, y: Y( 0.76 ), n: 3.2 }
	], { radial: 20, steps: 1 } ) ) );
	add( mats.carbon, symmetric( tube( [ [ 0.30, Y( 0.70 ), 0.74 ], [ 0.38, Y( 0.74 ), 0.80 ], [ 0.42, Y( 0.76 ), 0.83 ] ], 0.009, 6 ) ) );

	// ---- 懸吊（每輪一組，可隨行程擺動）----
	const armGroups = [];
	const suspDefs = [
		{ // 前左
			wheel: 0, pivot: [ 0.20, Y( 0.36 ), A_FRONT ],
			arms: [
				[ [ 0.20, Y( 0.52 ), A_FRONT + 0.22 ], [ 0.70, Y( 0.49 ), A_FRONT ] ],
				[ [ 0.22, Y( 0.50 ), A_FRONT - 0.26 ], [ 0.70, Y( 0.49 ), A_FRONT ] ],
				[ [ 0.15, Y( 0.24 ), A_FRONT + 0.30 ], [ 0.72, Y( 0.20 ), A_FRONT + 0.01 ] ],
				[ [ 0.19, Y( 0.25 ), A_FRONT - 0.34 ], [ 0.72, Y( 0.20 ), A_FRONT + 0.01 ] ],
				[ [ 0.71, Y( 0.22 ), A_FRONT - 0.01 ], [ 0.16, Y( 0.58 ), A_FRONT - 0.10 ] ],
				[ [ 0.18, Y( 0.33 ), A_FRONT - 0.10 ], [ 0.71, Y( 0.34 ), A_FRONT - 0.10 ] ]
			]
		},
		{ // 後左
			wheel: 2, pivot: [ 0.24, Y( 0.34 ), A_REAR ],
			arms: [
				[ [ 0.28, Y( 0.47 ), A_REAR + 0.20 ], [ 0.64, Y( 0.51 ), A_REAR ] ],
				[ [ 0.24, Y( 0.45 ), A_REAR - 0.30 ], [ 0.64, Y( 0.51 ), A_REAR ] ],
				[ [ 0.26, Y( 0.18 ), A_REAR + 0.34 ], [ 0.66, Y( 0.20 ), A_REAR ] ],
				[ [ 0.22, Y( 0.18 ), A_REAR - 0.30 ], [ 0.66, Y( 0.20 ), A_REAR ] ],
				[ [ 0.64, Y( 0.48 ), A_REAR + 0.02 ], [ 0.22, Y( 0.22 ), A_REAR + 0.08 ] ],
				[ [ 0.24, Y( 0.30 ), A_REAR - 0.28 ], [ 0.66, Y( 0.32 ), A_REAR - 0.12 ] ]
			]
		}
	];
	for ( const def of suspDefs ) {

		for ( const side of [ 1, - 1 ] ) {

			const grp = new THREE.Group();
			grp.name = `suspension_${def.wheel + ( side > 0 ? 0 : 1 )}`;
			grp.position.set( def.pivot[ 0 ] * side, def.pivot[ 1 ], def.pivot[ 2 ] );
			const geos = def.arms.map( ( arm ) => tube( arm.map( ( p ) => [ p[ 0 ] * side - def.pivot[ 0 ] * side, p[ 1 ] - def.pivot[ 1 ], p[ 2 ] - def.pivot[ 2 ] ] ), [ 0.016, 0.012 ], 6 ) );
			const mesh = new THREE.Mesh( mergeSimple( geos ), mats.carbon );
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			grp.add( mesh );
			grp.userData.wheelIndex = def.wheel + ( side > 0 ? 0 : 1 );
			grp.userData.side = side;
			grp.userData.reach = 0.5;
			root.add( grp );
			armGroups.push( grp );

		}

	}

	// ---- Halo ----
	const haloLoop = [
		[ 0.34, Y( 0.70 ), 0.02 ], [ 0.36, Y( 0.84 ), 0.20 ], [ 0.31, Y( 0.91 ), 0.46 ], [ 0.17, Y( 0.93 ), 0.64 ], [ 0, Y( 0.935 ), 0.70 ],
		[ - 0.17, Y( 0.93 ), 0.64 ], [ - 0.31, Y( 0.91 ), 0.46 ], [ - 0.36, Y( 0.84 ), 0.20 ], [ - 0.34, Y( 0.70 ), 0.02 ]
	];
	const haloGeo = mergeSimple( [
		tube( haloLoop, [ 0.024, 0.022, 0.024 ], 12 ),
		tube( [ [ 0, Y( 0.93 ), 0.69 ], [ 0, Y( 0.86 ), 0.86 ], [ 0, Y( 0.73 ), 0.96 ] ], [ 0.022, 0.026 ], 10 )
	] );
	const halo = new THREE.Mesh( haloGeo, mats.carbon );
	halo.name = 'halo';
	halo.castShadow = true;
	root.add( halo );

	// ---- 駕駛：安全帽、身體、手臂 ----
	const driver = new THREE.Group();
	driver.name = 'driver';
	const helmetGroup = new THREE.Group();
	helmetGroup.name = 'helmet';
	helmetGroup.position.set( 0, Y( 0.80 ), - 0.07 );
	const shellPts = [ [ 0.001, - 0.13 ], [ 0.085, - 0.135 ], [ 0.122, - 0.10 ], [ 0.138, - 0.04 ], [ 0.141, 0.02 ], [ 0.13, 0.08 ], [ 0.10, 0.122 ], [ 0.06, 0.148 ], [ 0.001, 0.156 ] ];
	const shell = lathe( shellPts, 40 );
	shell.scale( 1, 1, 1.12 );
	const helmetMesh = new THREE.Mesh( shell, mats.helmet );
	helmetMesh.castShadow = true;
	helmetGroup.add( helmetMesh );
	const stripeGeo = lathe( [ [ 0.1425, 0.0 ], [ 0.1425, 0.03 ] ], 40 );
	stripeGeo.scale( 1, 1, 1.12 );
	helmetGroup.add( new THREE.Mesh( stripeGeo, mats.helmetAccent ) );
	const visorGeo = lathe( [ [ 0.139, - 0.035 ], [ 0.1445, - 0.02 ], [ 0.146, 0.01 ], [ 0.142, 0.035 ] ], 24, - 1.05, 2.1 );
	visorGeo.scale( 1, 1, 1.12 );
	helmetGroup.add( new THREE.Mesh( visorGeo, mats.visor ) );
	driver.add( helmetGroup );
	const torso = loftGeometry( [
		{ z: - 0.32, w: 0.40, h: 0.26, y: Y( 0.50 ), n: 2.6 },
		{ z: - 0.15, w: 0.44, h: 0.24, y: Y( 0.56 ), n: 2.6 },
		{ z: 0.05, w: 0.36, h: 0.20, y: Y( 0.52 ), n: 2.4 },
		{ z: 0.30, w: 0.30, h: 0.14, y: Y( 0.45 ), n: 2.4 }
	], { radial: 24, steps: 16 } );
	const torsoMesh = new THREE.Mesh( torso, mats.suit );
	driver.add( torsoMesh );
	root.add( driver );

	// 上臂（固定）＋ 前臂（每幀由手肘指向握把）
	const upperArms = symmetric( tube( [ [ 0.19, Y( 0.62 ), - 0.12 ], [ 0.22, Y( 0.56 ), 0.08 ], [ 0.20, Y( 0.56 ), 0.18 ] ], [ 0.045, 0.04 ], 10 ) );
	add( mats.suit, upperArms );
	const forearmGeo = taperedTube( [ new THREE.Vector3( 0, 0, 0 ), new THREE.Vector3( 0, 0, 0.5 ), new THREE.Vector3( 0, 0, 1 ) ], [ 0.038, 0.032 ], { radial: 10, segments: 6 } );
	const forearms = [];
	for ( const side of [ 1, - 1 ] ) {

		const fa = new THREE.Mesh( forearmGeo, mats.suit );
		fa.name = 'forearm';
		fa.userData.elbow = new THREE.Vector3( 0.20 * side, Y( 0.56 ), 0.18 );
		fa.userData.side = side;
		root.add( fa );
		forearms.push( fa );

	}

	// ---- 方向盤 ----
	const swTilt = new THREE.Group();
	swTilt.position.set( 0, Y( 0.64 ), 0.42 );
	swTilt.rotation.x = 0.30;
	const steering = new THREE.Group();
	steering.name = 'steering_wheel';
	swTilt.add( steering );
	const swShape = roundedRectShape( 0.28, 0.15, 0.05 );
	const holeL = roundedRectShape( 0.035, 0.085, 0.015, 0.095, - 0.005 );
	const holeR = roundedRectShape( 0.035, 0.085, 0.015, - 0.095, - 0.005 );
	swShape.holes.push( holeL, holeR );
	const swGeo = new THREE.ExtrudeGeometry( swShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 } );
	swGeo.translate( 0, 0, - 0.015 );
	const swBody = new THREE.Mesh( swGeo, mats.carbon );
	swBody.castShadow = true;
	steering.add( swBody );
	for ( const side of [ 1, - 1 ] ) {

		const grip = loftGeometry( [
			{ z: - 0.06, w: 0.045, h: 0.05, n: 2.2 },
			{ z: 0.0, w: 0.05, h: 0.055, n: 2.2 },
			{ z: 0.06, w: 0.045, h: 0.05, n: 2.2 }
		], { radial: 16, steps: 8 } );
		grip.rotateX( Math.PI / 2 );
		grip.translate( 0.12 * side, - 0.005, 0 );
		const gm = new THREE.Mesh( grip, mats.grip );
		steering.add( gm );
		// 手套（隨方向盤）
		const glove = lathe( [ [ 0.001, - 0.05 ], [ 0.03, - 0.045 ], [ 0.038, 0 ], [ 0.03, 0.045 ], [ 0.001, 0.05 ] ], 14 );
		glove.scale( 1, 1, 0.9 );
		glove.translate( 0.12 * side, - 0.005, - 0.02 );
		steering.add( new THREE.Mesh( glove, mats.glove ) );
		// 換檔撥片
		const paddle = extrudeProfileX( roundedRectShape( 0.07, 0.05, 0.01 ), 0.006, { bevel: 0.001 } );
		paddle.rotateY( Math.PI / 2 );
		paddle.translate( 0.085 * side, 0.01, 0.035 );
		steering.add( new THREE.Mesh( paddle, mats.carbonMatte ) );
		// 旋鈕
		for ( const k of [ 0, 1 ] ) {

			const knob = lathe( [ [ 0.001, 0 ], [ 0.011, 0 ], [ 0.012, 0.01 ], [ 0.009, 0.016 ], [ 0.001, 0.017 ] ], 12 );
			knob.rotateX( - Math.PI / 2 );
			knob.translate( 0.055 * side, - 0.045 + k * 0.03, - 0.021 );
			steering.add( new THREE.Mesh( knob, k ? mats.nut : mats.metal ) );

		}

	}

	const displayGeo = new THREE.ShapeGeometry( roundedRectShape( 0.095, 0.054, 0.006 ) );
	{

		// ShapeGeometry 的 UV 為形狀座標 → 正規化到 0..1
		// （網格繞 Y 轉 180° 面向駕駛：局部 +X 即駕駛視線的右方，故 U 不需鏡射）
		const p = displayGeo.attributes.position, uv = displayGeo.attributes.uv;
		for ( let i = 0; i < p.count; i ++ ) uv.setXY( i, ( p.getX( i ) + 0.0475 ) / 0.095, ( p.getY( i ) + 0.027 ) / 0.054 );

	}

	const display = new THREE.Mesh( displayGeo, mats.display );
	display.rotation.y = Math.PI;
	display.position.set( 0, 0.02, - 0.0225 );
	steering.add( display );
	root.add( swTilt );

	// ---- 輪胎 ----
	const wheelDefs = [
		{ key: 'FL', x: V.trackFront / 2, z: A_FRONT, W: V.wheels.front },
		{ key: 'FR', x: - V.trackFront / 2, z: A_FRONT, W: V.wheels.front },
		{ key: 'RL', x: V.trackRear / 2, z: A_REAR, W: V.wheels.rear },
		{ key: 'RR', x: - V.trackRear / 2, z: A_REAR, W: V.wheels.rear }
	];
	const wheelGeoCache = {};
	for ( const d of wheelDefs ) {

		const ck = `${d.W.radius}_${d.W.width}`;
		if ( ! wheelGeoCache[ ck ] ) wheelGeoCache[ ck ] = wheelGeometries( d.W.radius, d.W.width );
		const geos = wheelGeoCache[ ck ];
		const wheel = new THREE.Group();
		wheel.name = `wheel_${d.key}`;
		wheel.position.set( d.x, GROUND + d.W.radius, d.z );
		const inner = new THREE.Group();
		if ( d.x < 0 ) inner.scale.x = - 1; // 外側朝 -X
		const tyre = new THREE.Mesh( geos.tyre, mats.tyre );
		const rim = new THREE.Mesh( geos.rim, mats.rim );
		const nut = new THREE.Mesh( geos.nut, mats.nut );
		for ( const m of [ tyre, rim, nut ] ) {

			m.castShadow = true;
			m.receiveShadow = true;
			inner.add( m );

		}

		wheel.add( inner );
		root.add( wheel );

	}

	// ---- 合併靜態幾何 ----
	for ( const [ mat, geos ] of buckets ) {

		const mesh = new THREE.Mesh( mergeSimple( geos ), mat );
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		mesh.name = `body-${mat.name}`;
		root.add( mesh );

	}

	root.traverse( ( o ) => {

		if ( o.isMesh && ! o.castShadow && o.material !== mats.display ) o.castShadow = true;

	} );

	root.userData.procedural = {
		armGroups,
		forearms,
		steering,
		display: { canvas: displayCanvas, texture: displayTex },
		driver,
		helmet: helmetGroup
	};
	return root;

}
