// =============================================================================
//  Tire.js — 簡化 Pacejka Magic Formula 輪胎模型（組合滑移：相似法 / 摩擦橢圓）
//    F = D · sin( C · atan( B·x − E·(B·x − atan(B·x)) ) )
//  x 以「正規化滑移」表示（峰值在 1），B 由 C、E 自動求解，使峰值滑移與設定一致。
//  D = μ(Fz)·Fz，μ 隨負載升高而下降（負載敏感度）→ 重量轉移自然影響轉向特性。
// =============================================================================

function magic( B, C, E, x ) {

	const bx = B * x;
	return Math.sin( C * Math.atan( bx - E * ( bx - Math.atan( bx ) ) ) );

}

// 求 B 使 magic(B,C,E,x) 的峰值出現在 x = 1
function solveB( C, E ) {

	const target = Math.tan( Math.PI / ( 2 * C ) );
	let lo = 0.01, hi = 60;
	for ( let i = 0; i < 80; i ++ ) {

		const mid = 0.5 * ( lo + hi );
		const v = mid * ( 1 - E ) + E * Math.atan( mid );
		if ( v < target ) lo = mid; else hi = mid;

	}

	return 0.5 * ( lo + hi );

}

export class TireModel {

	constructor( p ) {

		this.p = p;
		this.kp = p.peakSlipRatio;
		this.tanAp = Math.tan( p.peakSlipAngleDeg * Math.PI / 180 );
		this.Bx = solveB( p.Cx, p.Ex );
		this.By = solveB( p.Cy, p.Ey );
		this.slopeX = this.Bx * p.Cx; // 原點斜率（正規化）
		this.slopeY = this.By * p.Cy;

	}

	// kappa：滑移率；tanAlpha：tan(滑移角)，正值表示輪胎向左滑；grip：路面係數
	// out.fx（沿輪胎前進方向）、out.fy（向左為正）
	compute( Fz, kappa, tanAlpha, grip, out ) {

		const p = this.p;
		if ( Fz <= 0 ) {

			out.fx = 0; out.fy = 0; out.mu = 0;
			return out;

		}

		const Fzc = Math.min( Fz, p.maxLoad );
		const loadFactor = Math.max( 0.45, 1 - p.loadSensitivity * ( Fzc / p.nominalLoad - 1 ) );
		const Dx = p.muX * loadFactor * grip * Fzc;
		const Dy = p.muY * loadFactor * grip * Fzc;
		const sx = kappa / this.kp;
		const sy = tanAlpha / this.tanAp;
		const rho = Math.hypot( sx, sy );
		out.mu = p.muY * loadFactor * grip;
		out.rho = rho;
		if ( rho < 1e-6 ) {

			out.fx = Dx * this.slopeX * sx;
			out.fy = - Dy * this.slopeY * sy;
			return out;

		}

		const fxN = magic( this.Bx, p.Cx, p.Ex, rho );
		const fyN = magic( this.By, p.Cy, p.Ey, rho );
		out.fx = Dx * fxN * ( sx / rho );
		out.fy = - Dy * fyN * ( sy / rho );
		return out;

	}

}
