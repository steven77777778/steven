// =============================================================================
//  GeometryUtil.js — 程序化建模工具（放樣曲面、錐形管、截面掃掠）
//  用於備用模型（車體、樹木、看台）：以截面曲線建模，不使用 Box/Cylinder/Sphere
// =============================================================================
import * as THREE from 'three';

const sgnPow = ( v, p ) => Math.sign( v ) * Math.pow( Math.abs( v ), p );

function catmull( p0, p1, p2, p3, t ) {

	const t2 = t * t, t3 = t2 * t;
	return 0.5 * ( 2 * p1 + ( - p0 + p2 ) * t + ( 2 * p0 - 5 * p1 + 4 * p2 - p3 ) * t2 + ( - p0 + 3 * p1 - 3 * p2 + p3 ) * t3 );

}

// 放樣：沿 Z 軸以超橢圓截面建構光滑曲面
// sections: [{ z, w, h, y=0, x=0, n=2.5, bottom=1, top=1 }]（依 z 遞增）
export function loftGeometry( sections, options = {} ) {

	const radial = options.radial || 32;
	const steps = options.steps || Math.max( 8, ( sections.length - 1 ) * 6 );
	const capStart = options.capStart !== false;
	const capEnd = options.capEnd !== false;
	const keys = [ 'z', 'w', 'h', 'y', 'x', 'n', 'bottom', 'top' ];
	const defaults = { y: 0, x: 0, n: 2.5, bottom: 1, top: 1 };
	const S = sections.map( ( s ) => ( { ...defaults, ...s } ) );
	const rings = [];
	for ( let k = 0; k <= steps; k ++ ) {

		const u = ( k / steps ) * ( S.length - 1 );
		const i = Math.min( Math.floor( u ), S.length - 2 );
		const t = u - i;
		const ring = {};
		for ( const key of keys ) {

			const p0 = S[ Math.max( 0, i - 1 ) ][ key ], p1 = S[ i ][ key ], p2 = S[ i + 1 ][ key ], p3 = S[ Math.min( S.length - 1, i + 2 ) ][ key ];
			ring[ key ] = key === 'z' ? p1 + ( p2 - p1 ) * t : catmull( p0, p1, p2, p3, t );

		}

		ring.w = Math.max( ring.w, 0.001 );
		ring.h = Math.max( ring.h, 0.001 );
		ring.n = Math.max( ring.n, 1.2 );
		rings.push( ring );

	}

	const cols = radial + 1;
	const pos = [], uv = [], idx = [];
	const zMin = rings[ 0 ].z, zMax = rings[ rings.length - 1 ].z;
	for ( let k = 0; k < rings.length; k ++ ) {

		const r = rings[ k ];
		const e = 2 / r.n;
		for ( let j = 0; j < cols; j ++ ) {

			const th = ( j / radial ) * Math.PI * 2;
			const c = Math.cos( th ), s = Math.sin( th );
			const hy = s < 0 ? r.bottom : r.top;
			pos.push( r.x + ( r.w / 2 ) * sgnPow( c, e ), r.y + hy * ( r.h / 2 ) * sgnPow( s, e ), r.z );
			uv.push( j / radial, ( r.z - zMin ) / Math.max( 1e-6, zMax - zMin ) );

		}

	}

	for ( let k = 0; k < rings.length - 1; k ++ ) {

		for ( let j = 0; j < radial; j ++ ) {

			const a = k * cols + j, b = a + 1, c = a + cols, d = c + 1;
			idx.push( a, b, d, a, d, c );

		}

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uv, 2 ) );
	g.setIndex( idx );
	g.computeVertexNormals();
	// 縫合接縫的法線
	const n = g.attributes.normal;
	for ( let k = 0; k < rings.length; k ++ ) {

		const a = k * cols, b = k * cols + radial;
		const nx = n.getX( a ) + n.getX( b ), ny = n.getY( a ) + n.getY( b ), nz = n.getZ( a ) + n.getZ( b );
		const l = Math.hypot( nx, ny, nz ) || 1;
		n.setXYZ( a, nx / l, ny / l, nz / l );
		n.setXYZ( b, nx / l, ny / l, nz / l );

	}

	const parts = [ g ];
	if ( capStart ) parts.push( capGeometry( rings[ 0 ], radial, - 1 ) );
	if ( capEnd ) parts.push( capGeometry( rings[ rings.length - 1 ], radial, 1 ) );
	return mergeSimple( parts );

}

function capGeometry( r, radial, dir ) {

	const pos = [ r.x, r.y, r.z ], nrm = [ 0, 0, dir ], uv = [ 0.5, 0.5 ], idx = [];
	const e = 2 / r.n;
	for ( let j = 0; j <= radial; j ++ ) {

		const th = ( j / radial ) * Math.PI * 2;
		const c = Math.cos( th ), s = Math.sin( th );
		const hy = s < 0 ? r.bottom : r.top;
		pos.push( r.x + ( r.w / 2 ) * sgnPow( c, e ), r.y + hy * ( r.h / 2 ) * sgnPow( s, e ), r.z );
		nrm.push( 0, 0, dir );
		uv.push( 0.5 + 0.5 * c, 0.5 + 0.5 * s );

	}

	for ( let j = 1; j <= radial; j ++ ) {

		if ( dir > 0 ) idx.push( 0, j, j + 1 ); else idx.push( 0, j + 1, j );

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'normal', new THREE.Float32BufferAttribute( nrm, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uv, 2 ) );
	g.setIndex( idx );
	return g;

}

// 合併同屬性（position/normal/uv）的幾何
export function mergeSimple( geoms ) {

	let vCount = 0, iCount = 0;
	for ( const g of geoms ) {

		vCount += g.attributes.position.count;
		iCount += g.index ? g.index.count : g.attributes.position.count;

	}

	const pos = new Float32Array( vCount * 3 ), nrm = new Float32Array( vCount * 3 ), uv = new Float32Array( vCount * 2 );
	const idx = vCount > 65535 ? new Uint32Array( iCount ) : new Uint16Array( iCount );
	let vo = 0, io = 0;
	for ( const g of geoms ) {

		if ( ! g.attributes.normal ) g.computeVertexNormals();
		const c = g.attributes.position.count;
		pos.set( g.attributes.position.array.subarray( 0, c * 3 ), vo * 3 );
		nrm.set( g.attributes.normal.array.subarray( 0, c * 3 ), vo * 3 );
		if ( g.attributes.uv ) uv.set( g.attributes.uv.array.subarray( 0, c * 2 ), vo * 2 );
		if ( g.index ) {

			const a = g.index.array;
			for ( let i = 0; i < a.length; i ++ ) idx[ io + i ] = a[ i ] + vo;
			io += a.length;

		} else {

			for ( let i = 0; i < c; i ++ ) idx[ io + i ] = vo + i;
			io += c;

		}

		vo += c;

	}

	const out = new THREE.BufferGeometry();
	out.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
	out.setAttribute( 'normal', new THREE.BufferAttribute( nrm, 3 ) );
	out.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );
	out.setIndex( new THREE.BufferAttribute( idx, 1 ) );
	return out;

}

// 錐形管（沿 3D 曲線，半徑沿長度內插），平行傳輸框架
export function taperedTube( points, radii, options = {} ) {

	const radial = options.radial || 8;
	const segments = options.segments || Math.max( 4, points.length * 3 );
	const curve = points.length > 2 ? new THREE.CatmullRomCurve3( points, false, 'centripetal' ) : new THREE.LineCurve3( points[ 0 ], points[ 1 ] );
	const frames = curve.computeFrenetFrames( segments, false );
	const pos = [], uv = [], idx = [];
	const cols = radial + 1;
	const uvScaleV = options.uvScaleV || 1;
	const length = curve.getLength();
	const radiusAt = ( t ) => {

		const f = t * ( radii.length - 1 );
		const i = Math.min( Math.floor( f ), radii.length - 2 );
		return radii.length === 1 ? radii[ 0 ] : radii[ i ] + ( radii[ i + 1 ] - radii[ i ] ) * ( f - i );

	};

	const p = new THREE.Vector3();
	for ( let k = 0; k <= segments; k ++ ) {

		const t = k / segments;
		curve.getPointAt( t, p );
		const N = frames.normals[ k ], B = frames.binormals[ k ];
		const r = radiusAt( t );
		for ( let j = 0; j < cols; j ++ ) {

			const a = ( j / radial ) * Math.PI * 2;
			const c = Math.cos( a ), s = Math.sin( a );
			const wob = options.wobble ? 1 + options.wobble * Math.sin( a * 3 + k * 0.7 ) : 1;
			pos.push( p.x + r * wob * ( c * N.x + s * B.x ), p.y + r * wob * ( c * N.y + s * B.y ), p.z + r * wob * ( c * N.z + s * B.z ) );
			uv.push( j / radial, ( t * length * uvScaleV ) );

		}

	}

	for ( let k = 0; k < segments; k ++ ) {

		for ( let j = 0; j < radial; j ++ ) {

			const a = k * cols + j, b = a + 1, c = a + cols, d = c + 1;
			idx.push( a, b, d, a, d, c ); // 法線朝外：(B × T) = N

		}

	}

	const g = new THREE.BufferGeometry();
	g.setAttribute( 'position', new THREE.Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uv, 2 ) );
	g.setIndex( idx );
	g.computeVertexNormals();
	const n = g.attributes.normal;
	for ( let k = 0; k <= segments; k ++ ) {

		const a = k * cols, b = a + radial;
		const nx = n.getX( a ) + n.getX( b ), ny = n.getY( a ) + n.getY( b ), nz = n.getZ( a ) + n.getZ( b );
		const l = Math.hypot( nx, ny, nz ) || 1;
		n.setXYZ( a, nx / l, ny / l, nz / l ); n.setXYZ( b, nx / l, ny / l, nz / l );

	}

	return g;

}

// 2D 截面沿 X 方向擠出（翼片、端板、方向盤等）：shape 位於 (z, y) 平面
export function extrudeProfileX( shape, width, options = {} ) {

	const g = new THREE.ExtrudeGeometry( shape, {
		depth: width,
		bevelEnabled: options.bevel !== undefined ? options.bevel > 0 : true,
		bevelThickness: options.bevel || 0.004,
		bevelSize: options.bevel || 0.004,
		bevelSegments: 2,
		curveSegments: options.curveSegments || 16,
		steps: options.steps || 1
	} );
	// shape 的 (x,y) = (車身 z, y)，擠出方向 +Z → 繞 Y 轉 -90° 後沿 -X，再置中
	g.rotateY( - Math.PI / 2 );
	g.translate( width / 2, 0, 0 );
	return g;

}

// 圓角矩形 Shape
export function roundedRectShape( w, h, r, cx = 0, cy = 0 ) {

	const s = new THREE.Shape();
	const x = cx - w / 2, y = cy - h / 2;
	r = Math.min( r, w / 2, h / 2 );
	s.moveTo( x + r, y );
	s.lineTo( x + w - r, y );
	s.quadraticCurveTo( x + w, y, x + w, y + r );
	s.lineTo( x + w, y + h - r );
	s.quadraticCurveTo( x + w, y + h, x + w - r, y + h );
	s.lineTo( x + r, y + h );
	s.quadraticCurveTo( x, y + h, x, y + h - r );
	s.lineTo( x, y + r );
	s.quadraticCurveTo( x, y, x + r, y );
	return s;

}

// 翼型截面（NACA 4 位數近似）
export function airfoilShape( chord, thickness, camber = 0.06, aoaDeg = 0, points = 24 ) {

	const up = [], lo = [];
	for ( let i = 0; i <= points; i ++ ) {

		const x = ( 1 - Math.cos( ( i / points ) * Math.PI ) ) / 2;
		const yt = 5 * thickness * ( 0.2969 * Math.sqrt( x ) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4 );
		const p = 0.4;
		const yc = x < p ? ( camber / ( p * p ) ) * ( 2 * p * x - x * x ) : ( camber / ( ( 1 - p ) ** 2 ) ) * ( 1 - 2 * p + 2 * p * x - x * x );
		up.push( [ x, yc + yt ] );
		lo.push( [ x, yc - yt ] );

	}

	const a = aoaDeg * Math.PI / 180;
	const tr = ( [ x, y ] ) => {

		// 前緣在 +z（車頭方向），翼型向後延伸
		const zx = - x * chord, yy = y * chord;
		return [ zx * Math.cos( a ) - yy * Math.sin( a ), zx * Math.sin( a ) + yy * Math.cos( a ) ];

	};

	const s = new THREE.Shape();
	const first = tr( up[ 0 ] );
	s.moveTo( first[ 0 ], first[ 1 ] );
	for ( let i = 1; i < up.length; i ++ ) {

		const q = tr( up[ i ] ); s.lineTo( q[ 0 ], q[ 1 ] );

	}

	for ( let i = lo.length - 2; i > 0; i -- ) {

		const q = tr( lo[ i ] ); s.lineTo( q[ 0 ], q[ 1 ] );

	}

	s.closePath();
	return s;

}
