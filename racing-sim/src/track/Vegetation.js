// =============================================================================
//  Vegetation.js — 樹林：InstancedMesh + 分格 LOD；遠景使用預先烘焙的
//  圓柱 impostor（16 個方位的 albedo + 法線圖集），以 MeshStandardMaterial
//  為基礎 → 仍受 HDRI 環境光、太陽、CSM 陰影接收與大氣霧影響
// =============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';
import { Perlin, mulberry32 } from '../core/Noise.js';
import { createProceduralTrees } from './ProceduralTrees.js';
import { smoothstep } from '../core/MathUtil.js';

const IMPOSTOR_NORMAL_VS = /* glsl */`
varying vec3 vN;
varying vec2 vUv;
void main() {
	vUv = uv;
	vN = normalize( normalMatrix * normal );
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;
const IMPOSTOR_NORMAL_FS = /* glsl */`
uniform sampler2D map;
uniform float useMap;
uniform float alphaTest;
varying vec3 vN;
varying vec2 vUv;
void main() {
	float a = useMap > 0.5 ? texture2D( map, vUv ).a : 1.0;
	if ( a < alphaTest ) discard;
	vec3 n = normalize( vN );
	gl_FragColor = vec4( n * 0.5 + 0.5, 1.0 );
}`;

// glTF 樹 → 原型（依材質合併，基部移到 y = 0）
function prototypeFromGLTF( gltf, index, ctx ) {

	const byMat = new Map();
	gltf.scene.updateMatrixWorld( true );
	gltf.scene.traverse( ( o ) => {

		if ( ! o.isMesh ) return;
		let g = o.geometry.clone();
		g.applyMatrix4( o.matrixWorld );
		if ( ! g.attributes.normal ) g.computeVertexNormals();
		if ( ! g.attributes.uv ) g.setAttribute( 'uv', new THREE.Float32BufferAttribute( new Float32Array( g.attributes.position.count * 2 ), 2 ) );
		for ( const name of Object.keys( g.attributes ) ) if ( ! [ 'position', 'normal', 'uv' ].includes( name ) ) g.deleteAttribute( name );
		g.morphAttributes = {};
		if ( ! g.index ) {

			const n = g.attributes.position.count;
			const idx = new Uint32Array( n );
			for ( let i = 0; i < n; i ++ ) idx[ i ] = i;
			g.setIndex( new THREE.BufferAttribute( idx, 1 ) );

		}
		const mat = Array.isArray( o.material ) ? o.material[ 0 ] : o.material;
		if ( ! byMat.has( mat ) ) byMat.set( mat, [] );
		byMat.get( mat ).push( g );

	} );
	const parts = [];
	const box = new THREE.Box3();
	for ( const [ mat, geoms ] of byMat ) {

		const g = geoms.length > 1 ? mergeGeometries( geoms, false ) : geoms[ 0 ];
		if ( ! g ) continue;
		g.computeBoundingBox();
		box.union( g.boundingBox );
		// 透明葉片 → alpha test（實例化不需排序）
		if ( mat.transparent || mat.alphaTest > 0 || ( mat.map && mat.map.format === THREE.RGBAFormat && mat.alphaMap ) ) {

			mat.alphaTest = Math.max( mat.alphaTest || 0, 0.4 );
			mat.transparent = false;
			mat.depthWrite = true;

		}

		ctx.registerMaterial( mat );
		parts.push( { geometry: g, material: mat } );

	}

	const h = box.max.y - box.min.y;
	let scale = 1;
	if ( h < 2 || h > 60 ) scale = 18 / Math.max( h, 1e-3 ); // 單位不對時正規化為 18 m
	const cx = ( box.min.x + box.max.x ) / 2, cz = ( box.min.z + box.max.z ) / 2;
	for ( const p of parts ) {

		p.geometry.translate( - cx, - box.min.y, - cz );
		p.geometry.scale( scale, scale, scale );
		p.geometry.computeBoundingSphere();

	}

	return { name: `glb-tree-${index}`, parts };

}

function measure( proto ) {

	const box = new THREE.Box3();
	for ( const p of proto.parts ) {

		p.geometry.computeBoundingBox();
		box.union( p.geometry.boundingBox );

	}

	proto.height = box.max.y;
	proto.radius = Math.max( Math.abs( box.min.x ), box.max.x, Math.abs( box.min.z ), box.max.z );
	return proto;

}

// 烘焙圓柱 impostor 圖集
function bakeImpostor( proto, renderer ) {

	const F = CONFIG.vegetation.impostorFrames, S = CONFIG.vegetation.impostorFrameSize;
	const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true };
	const albedoRT = new THREE.WebGLRenderTarget( F * S, S, opts );
	const normalRT = new THREE.WebGLRenderTarget( F * S, S, opts );
	const scene = new THREE.Scene();
	const albedoMeshes = [], normalMeshes = [];
	for ( const p of proto.parts ) {

		const src = p.material;
		const alphaTest = src.alphaTest > 0 ? src.alphaTest : 0;
		const am = new THREE.MeshBasicMaterial( { map: src.map || null, color: src.color ? src.color.clone() : 0xffffff, alphaTest, side: THREE.DoubleSide, vertexColors: !! src.vertexColors } );
		const nm = new THREE.ShaderMaterial( {
			vertexShader: IMPOSTOR_NORMAL_VS, fragmentShader: IMPOSTOR_NORMAL_FS, side: THREE.DoubleSide,
			uniforms: { map: { value: src.map || null }, useMap: { value: src.map ? 1 : 0 }, alphaTest: { value: alphaTest || 0.0 } }
		} );
		const a = new THREE.Mesh( p.geometry, am ), n = new THREE.Mesh( p.geometry, nm );
		albedoMeshes.push( a ); normalMeshes.push( n );
		scene.add( a, n );

	}

	const r = proto.radius * 1.06, h = proto.height;
	const halfH = h * 0.515;
	const cam = new THREE.OrthographicCamera( - r, r, halfH, - halfH, 0.1, r * 4 + 10 );
	const prevRT = renderer.getRenderTarget();
	const prevClear = renderer.getClearColor( new THREE.Color() ), prevAlpha = renderer.getClearAlpha();
	const prevAuto = renderer.autoClear;
	const prevShadow = renderer.shadowMap.enabled;
	renderer.shadowMap.enabled = false;
	renderer.setClearColor( 0x000000, 0 );
	for ( const [ rt, showA ] of [ [ albedoRT, true ], [ normalRT, false ] ] ) {

		albedoMeshes.forEach( ( m ) => ( m.visible = showA ) );
		normalMeshes.forEach( ( m ) => ( m.visible = ! showA ) );
		rt.scissorTest = false;
		rt.viewport.set( 0, 0, F * S, S );
		renderer.setRenderTarget( rt );
		renderer.clear( true, true, true );
		renderer.autoClear = false;
		rt.scissorTest = true;
		for ( let f = 0; f < F; f ++ ) {

			const th = ( f / F ) * Math.PI * 2;
			cam.position.set( Math.sin( th ) * ( r * 2 + 5 ), h / 2, Math.cos( th ) * ( r * 2 + 5 ) );
			cam.lookAt( 0, h / 2, 0 );
			cam.updateMatrixWorld();
			rt.viewport.set( f * S, 0, S, S );
			rt.scissor.set( f * S, 0, S, S );
			renderer.setRenderTarget( rt );
			renderer.clear( false, true, false );
			renderer.render( scene, cam );

		}

		rt.scissorTest = false;

	}

	renderer.autoClear = prevAuto;
	renderer.shadowMap.enabled = prevShadow;
	renderer.setRenderTarget( prevRT );
	renderer.setClearColor( prevClear, prevAlpha );
	albedoMeshes.forEach( ( m ) => m.material.dispose() );
	normalMeshes.forEach( ( m ) => m.material.dispose() );
	// 公告板幾何：x ∈ [-r, r]，y ∈ [h/2 - halfH, h/2 + halfH]
	const quad = new THREE.BufferGeometry();
	const y0 = h / 2 - halfH, y1 = h / 2 + halfH;
	quad.setAttribute( 'position', new THREE.Float32BufferAttribute( [ - r, y0, 0, r, y0, 0, r, y1, 0, - r, y1, 0 ], 3 ) );
	quad.setAttribute( 'normal', new THREE.Float32BufferAttribute( [ 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1 ], 3 ) );
	quad.setAttribute( 'uv', new THREE.Float32BufferAttribute( [ 0, 0, 1, 0, 1, 1, 0, 1 ], 2 ) );
	quad.setIndex( [ 0, 1, 2, 0, 2, 3 ] );
	return { albedo: albedoRT.texture, normal: normalRT.texture, quad, frames: F, rts: [ albedoRT, normalRT ] };

}

function impostorMaterial( imp, ctx ) {

	const m = new THREE.MeshStandardMaterial( { map: imp.albedo, alphaTest: 0.45, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.85 } );
	m.name = 'tree-impostor';
	const uniforms = { uFrames: { value: imp.frames }, uNormalAtlas: { value: imp.normal } };
	ctx.registerMaterial( m, ( shader ) => {

		Object.assign( shader.uniforms, uniforms );
		shader.vertexShader = shader.vertexShader
			.replace( '#include <common>', '#include <common>\nuniform float uFrames;\nvarying vec3 vBbRight;\nvarying vec3 vBbFwd;' )
			.replace( '#include <begin_vertex>', /* glsl */`
				#ifdef USE_INSTANCING
					mat4 instM = instanceMatrix;
				#else
					mat4 instM = mat4( 1.0 );
				#endif
				vec4 instCenter = modelMatrix * instM * vec4( 0.0, 0.0, 0.0, 1.0 );
				float instScale = length( instM[ 0 ].xyz );
				vec3 toCam = cameraPosition - instCenter.xyz;
				toCam.y = 0.0;
				toCam = normalize( toCam + vec3( 1e-4, 0.0, 0.0 ) );
				vec3 bbRight = vec3( toCam.z, 0.0, - toCam.x );
				vBbRight = bbRight;
				vBbFwd = toCam;
				vec3 worldOffset = ( bbRight * position.x + vec3( 0.0, position.y, 0.0 ) ) * instScale;
				vec3 transformed = inverse( mat3( modelMatrix ) * mat3( instM ) ) * worldOffset;
				vec3 instZ = normalize( instM[ 2 ].xyz );
				float yaw = atan( instZ.x, instZ.z );
				float ang = atan( toCam.x, toCam.z ) - yaw;
				float frame = mod( floor( ang / 6.2831853 * uFrames + 0.5 ), uFrames );
				#ifdef USE_MAP
					vMapUv = vec2( ( frame + uv.x ) / uFrames, uv.y );
				#endif
			` );
		shader.fragmentShader = shader.fragmentShader
			.replace( '#include <common>', '#include <common>\nuniform sampler2D uNormalAtlas;\nvarying vec3 vBbRight;\nvarying vec3 vBbFwd;' )
			.replace( '#include <normal_fragment_maps>', /* glsl */`
				#ifdef USE_MAP
					vec3 impN = texture2D( uNormalAtlas, vMapUv ).xyz * 2.0 - 1.0;
					vec3 impW = normalize( vBbRight * impN.x + vec3( 0.0, 1.0, 0.0 ) * impN.y + vBbFwd * impN.z );
					normal = normalize( ( viewMatrix * vec4( impW, 0.0 ) ).xyz );
				#endif
			` );

	}, 'impostor-v1' );
	return m;

}

export class Vegetation {

	constructor( track, assets, ctx, renderer, quality, exclusions = [] ) {

		this.track = track;
		this.group = new THREE.Group();
		this.group.name = 'vegetation';
		const V = CONFIG.vegetation;
		this.lodDistance = quality.treeLodDistance;

		// 原型
		let protos = assets.trees.map( ( g, i ) => prototypeFromGLTF( g, i, ctx ) ).filter( ( p ) => p.parts.length );
		if ( protos.length === 0 ) protos = createProceduralTrees( ctx );
		this.protos = protos.map( measure );

		// 分佈
		const cells = new Map();
		const rnd = mulberry32( V.seed );
		const P = new Perlin( V.seed + 1 );
		const size = 2 * 2300;
		const cx = track.bounds.cx, cz = track.bounds.cz;
		const target = quality.treeCount;
		let placed = 0, attempts = 0;
		const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
		const yAxis = new THREE.Vector3( 0, 1, 0 );
		while ( placed < target && attempts < target * 25 ) {

			attempts ++;
			const x = cx + ( rnd() - 0.5 ) * size, z = cz + ( rnd() - 0.5 ) * size;
			const dApprox = track.distanceToTrackApprox( x, z );
			if ( dApprox < 18 ) continue;
			// 森林遮罩 + 靠近賽道處較密（視覺可見度）
			const forest = P.fbm2( x / 520, z / 520, 4 ) + 0.35 * P.fbm2( x / 130 + 9, z / 130, 3 );
			const nearBoost = 0.25 * ( 1 - smoothstep( 60, 500, dApprox ) );
			const farFade = 1 - smoothstep( 1600, V.maxDistance, dApprox );
			const prob = smoothstep( V.forestThreshold - 0.55, V.forestThreshold - 0.15, forest + nearBoost ) * farFade;
			if ( rnd() > prob ) continue;
			let y;
			if ( dApprox < 90 ) {

				const pr = track.project( x, z, - 1 );
				const B = track.sideValue( track.barrierL, track.barrierR, pr.side, pr.f );
				if ( Math.abs( pr.t ) < B + V.minDistanceFromBarrier ) continue;
				const E = track.sideValue( track.extentL, track.extentR, pr.side, pr.f );
				y = Math.abs( pr.t ) < E ? track.heightAt( pr.f, pr.t, { x, z } ) : track.terrainHeight( x, z );

			} else {

				y = track.terrainHeight( x, z );

			}

			let blocked = false;
			for ( const e of exclusions ) if ( ( x - e.x ) ** 2 + ( z - e.z ) ** 2 < e.r * e.r ) blocked = true;
			if ( blocked ) continue;
			// 樹種成群：依低頻噪聲挑選
			const sp = P.noise2( x / 300 + 40, z / 300 ) * 0.5 + 0.5;
			let pi = Math.min( this.protos.length - 1, Math.floor( ( sp * 0.8 + rnd() * 0.35 ) * this.protos.length ) );
			pi = Math.max( 0, pi );
			const sc = V.scaleRange[ 0 ] + rnd() * ( V.scaleRange[ 1 ] - V.scaleRange[ 0 ] );
			q.setFromAxisAngle( yAxis, rnd() * Math.PI * 2 );
			s.set( sc, sc * ( 0.92 + rnd() * 0.16 ), sc );
			p.set( x, y - 0.15, z );
			m.compose( p, q, s );
			const key = `${Math.floor( x / V.cellSize )},${Math.floor( z / V.cellSize )}`;
			let cell = cells.get( key );
			if ( ! cell ) {

				cell = { x: ( Math.floor( x / V.cellSize ) + 0.5 ) * V.cellSize, z: ( Math.floor( z / V.cellSize ) + 0.5 ) * V.cellSize, lists: this.protos.map( () => [] ), near: false };
				cells.set( key, cell );

			}

			cell.lists[ pi ].push( ...m.elements );
			placed ++;

		}

		this.cells = [ ...cells.values() ].map( ( c ) => ( { ...c, lists: c.lists.map( ( l ) => Float32Array.from( l ) ) } ) );
		this.count = placed;
		const totals = this.protos.map( ( _, i ) => this.cells.reduce( ( a, c ) => a + c.lists[ i ].length / 16, 0 ) );

		// 近景 InstancedMesh（每原型每部件）與遠景 impostor
		this.near = [];
		this.far = [];
		this.protos.forEach( ( proto, i ) => {

			const cap = Math.max( 1, totals[ i ] );
			const meshes = proto.parts.map( ( part ) => {

				const im = new THREE.InstancedMesh( part.geometry, part.material, cap );
				im.count = 0;
				im.castShadow = true;
				im.receiveShadow = true;
				im.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
				im.name = `${proto.name}-lod0`;
				this.group.add( im );
				return im;

			} );
			this.near.push( meshes );
			const imp = bakeImpostor( proto, renderer );
			const fm = new THREE.InstancedMesh( imp.quad, impostorMaterial( imp, ctx ), cap );
			fm.count = 0;
			fm.castShadow = false;
			fm.receiveShadow = true;
			fm.frustumCulled = false;
			fm.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
			fm.name = `${proto.name}-impostor`;
			this.group.add( fm );
			this.far.push( fm );

		} );

		this._lastPos = new THREE.Vector3( 1e9, 0, 0 );
		this._timer = 0;
		console.info( `[Vegetation] ${placed} 棵樹（${this.protos.length} 種原型），${this.cells.length} 個 LOD 分格` );

	}

	setLodDistance( d ) {

		this.lodDistance = d;
		this._lastPos.set( 1e9, 0, 0 );

	}

	update( camera, dt ) {

		this._timer -= dt;
		const cp = camera.position;
		if ( this._timer > 0 && cp.distanceToSquared( this._lastPos ) < 64 ) return;
		this._timer = 0.25;
		this._lastPos.copy( cp );
		const lod = this.lodDistance;
		const halfDiag = CONFIG.vegetation.cellSize * 0.7071;
		const P = this.protos.length;
		const nearN = new Array( P ).fill( 0 ), farN = new Array( P ).fill( 0 );
		for ( const c of this.cells ) {

			const d = Math.hypot( c.x - cp.x, c.z - cp.z ) - halfDiag;
			const isNear = d < lod;
			for ( let i = 0; i < P; i ++ ) {

				const list = c.lists[ i ];
				if ( list.length === 0 ) continue;
				if ( isNear ) {

					for ( const im of this.near[ i ] ) im.instanceMatrix.array.set( list, nearN[ i ] * 16 );
					nearN[ i ] += list.length / 16;

				} else {

					this.far[ i ].instanceMatrix.array.set( list, farN[ i ] * 16 );
					farN[ i ] += list.length / 16;

				}

			}

		}

		for ( let i = 0; i < P; i ++ ) {

			for ( const im of this.near[ i ] ) {

				im.count = nearN[ i ];
				im.instanceMatrix.needsUpdate = true;
				if ( nearN[ i ] > 0 ) im.computeBoundingSphere();

			}

			this.far[ i ].count = farN[ i ];
			this.far[ i ].instanceMatrix.needsUpdate = true;

		}

	}

}
