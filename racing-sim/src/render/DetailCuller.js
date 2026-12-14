// =============================================================================
//  DetailCuller.js — 細節物件距離剔除
//  掃描場景中 userData.detailCull（距離倍率）的物件，依與相機的距離切換可見性。
//  實際距離 = 倍率 × 畫質預設 detailDistance；以包圍球邊緣計算，並加遲滯避免閃爍。
//  （同時減少主畫面與陰影貼圖的繪製量：被隱藏的物件不會進入任何渲染通道）
// =============================================================================
import * as THREE from 'three';

const _sphere = new THREE.Sphere();

export class DetailCuller {

	constructor( root, baseDistance ) {

		this.items = [];
		this.baseDistance = baseDistance;
		this.timer = 0;
		root.updateMatrixWorld( true );
		root.traverse( ( o ) => {

			if ( o.userData && typeof o.userData.detailCull === 'number' ) {

				const geo = o.geometry;
				let sphere;
				if ( o.isInstancedMesh ) {

					if ( ! o.boundingSphere ) o.computeBoundingSphere();
					sphere = o.boundingSphere.clone();

				} else if ( geo ) {

					if ( ! geo.boundingSphere ) geo.computeBoundingSphere();
					sphere = geo.boundingSphere.clone();

				} else {

					sphere = new THREE.Box3().setFromObject( o ).getBoundingSphere( new THREE.Sphere() );
					o.updateMatrixWorld( true );
					sphere.applyMatrix4( o.matrixWorld.clone().invert() );

				}

				this.items.push( { object: o, local: sphere, world: new THREE.Sphere(), factor: o.userData.detailCull } );

			}

		} );
		this.refreshBounds();

	}

	// 物件移動後需重新計算（靜態場景只在建構時呼叫一次）
	refreshBounds() {

		for ( const it of this.items ) {

			it.object.updateWorldMatrix( true, false );
			it.world.copy( it.local ).applyMatrix4( it.object.matrixWorld );

		}

	}

	setBaseDistance( d ) {

		this.baseDistance = d;
		this.timer = 0;

	}

	update( camera, dt ) {

		// 每 0.1 秒更新一次即足夠（以 300 km/h 計約移動 8 m）
		this.timer -= dt;
		if ( this.timer > 0 ) return;
		this.timer = 0.1;
		const cp = camera.position;
		for ( const it of this.items ) {

			_sphere.copy( it.world );
			const d = Math.max( 0, _sphere.center.distanceTo( cp ) - _sphere.radius );
			const limit = it.factor * this.baseDistance;
			// 遲滯 ±4%
			if ( it.object.visible ) {

				if ( d > limit * 1.04 ) it.object.visible = false;

			} else if ( d < limit * 0.96 ) {

				it.object.visible = true;

			}

		}

	}

}
