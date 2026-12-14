// =============================================================================
//  MathUtil.js — 小工具
// =============================================================================

export const clamp = ( x, a, b ) => ( x < a ? a : ( x > b ? b : x ) );
export const lerp = ( a, b, t ) => a + ( b - a ) * t;
export const saturate = ( x ) => ( x < 0 ? 0 : ( x > 1 ? 1 : x ) );
export const smoothstep = ( a, b, x ) => {

	const t = saturate( ( x - a ) / ( b - a ) );
	return t * t * ( 3 - 2 * t );

};

// 與幀率無關的指數平滑
export const damp = ( current, target, lambda, dt ) => lerp( current, target, 1 - Math.exp( - lambda * dt ) );

export const wrapIndex = ( i, n ) => ( ( i % n ) + n ) % n;

export const DEG = Math.PI / 180;

// 臨界阻尼彈簧（純量），回傳新的 [x, v]
export function springStep( x, v, target, stiffness, damping, dt ) {

	const a = stiffness * ( target - x ) - damping * v;
	v += a * dt;
	x += v * dt;
	return [ x, v ];

}

export function formatLapTime( t ) {

	if ( t === null || t === undefined || ! isFinite( t ) ) return '--:--.---';
	const m = Math.floor( t / 60 );
	const s = t - m * 60;
	return `${m}:${s.toFixed( 3 ).padStart( 6, '0' )}`;

}

// 平滑化循環陣列（盒狀濾波，重複 passes 次 ≈ 高斯）
export function smoothCyclic( arr, radius, passes = 2 ) {

	const n = arr.length;
	let src = Float64Array.from( arr );
	let dst = new Float64Array( n );
	const r = Math.max( 1, Math.round( radius ) );
	for ( let p = 0; p < passes; p ++ ) {

		let sum = 0;
		for ( let k = - r; k <= r; k ++ ) sum += src[ wrapIndex( k, n ) ];
		for ( let i = 0; i < n; i ++ ) {

			dst[ i ] = sum / ( 2 * r + 1 );
			sum += src[ wrapIndex( i + r + 1, n ) ] - src[ wrapIndex( i - r, n ) ];

		}

		const t = src; src = dst; dst = t;

	}

	for ( let i = 0; i < n; i ++ ) arr[ i ] = src[ i ];
	return arr;

}
