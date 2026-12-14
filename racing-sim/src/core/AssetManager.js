// =============================================================================
//  AssetManager.js — 從 /assets 載入 .glb / PBR 貼圖 / HDRI
//  - 以內容（magic bytes）驗證檔案，避免把 dev server 的 HTML fallback 當成素材
//  - 缺少的貼圖 → 程序化噪聲 PBR 貼圖；缺少的模型 → 程序化建模（皆會列在 console）
// =============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { CONFIG } from '../config.js';
import { ProceduralTextures } from './ProceduralTextures.js';

function bytesStart( buf, arr ) {

	const u = new Uint8Array( buf, 0, Math.min( buf.byteLength, arr.length ) );
	for ( let i = 0; i < arr.length; i ++ ) if ( u[ i ] !== arr[ i ] ) return false;
	return true;

}

function asciiAt( buf, offset, len ) {

	const u = new Uint8Array( buf, offset, Math.min( len, Math.max( 0, buf.byteLength - offset ) ) );
	return String.fromCharCode( ...u );

}

const VALIDATORS = {
	glb: ( b ) => asciiAt( b, 0, 4 ) === 'glTF',
	hdr: ( b ) => asciiAt( b, 0, 2 ) === '#?',
	jpg: ( b ) => bytesStart( b, [ 0xFF, 0xD8, 0xFF ] ),
	png: ( b ) => bytesStart( b, [ 0x89, 0x50, 0x4E, 0x47 ] ),
	webp: ( b ) => asciiAt( b, 0, 4 ) === 'RIFF' && asciiAt( b, 8, 4 ) === 'WEBP',
	json: ( b ) => {

		const s = asciiAt( b, 0, 1 );
		return s === '{' || s === '[';

	}
};

const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export class AssetManager {

	constructor( renderer ) {

		this.renderer = renderer;
		this.base = CONFIG.assets.base.replace( /\/$/, '' );
		this.missing = [];
		this.found = [];

		this.gltfLoader = new GLTFLoader();
		const draco = new DRACOLoader();
		draco.setDecoderPath( CONFIG.assets.dracoDecoderPath );
		this.gltfLoader.setDRACOLoader( draco );
		this.gltfLoader.setMeshoptDecoder( MeshoptDecoder );
		if ( renderer ) {

			const ktx2 = new KTX2Loader();
			ktx2.setTranscoderPath( CONFIG.assets.ktx2TranscoderPath );
			ktx2.detectSupport( renderer );
			this.gltfLoader.setKTX2Loader( ktx2 );

		}

		this.textureLoader = new THREE.TextureLoader();
		this.hdrLoader = new HDRLoader();
		this.hdrLoader.setDataType( THREE.FloatType ); // 以 CPU 讀取像素找出太陽方向
		this.maxAnisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;

	}

	url( path ) {

		return `${this.base}/${path}`;

	}

	// 取回並驗證檔案；失敗回傳 null
	async fetchValidated( path, kind ) {

		const url = this.url( path );
		try {

			const res = await fetch( url, { cache: 'no-cache' } );
			if ( ! res.ok ) return null;
			const type = ( res.headers.get( 'content-type' ) || '' ).toLowerCase();
			if ( type.includes( 'text/html' ) ) return null;
			const buffer = await res.arrayBuffer();
			if ( buffer.byteLength < 8 ) return null;
			const ok = VALIDATORS[ kind ] ? VALIDATORS[ kind ]( buffer ) : true;
			if ( ! ok ) {

				console.warn( `[Assets] ${url} 內容格式不符（預期 ${kind}），已略過` );
				return null;

			}

			return { url, buffer };

		} catch ( e ) {

			return null;

		}

	}

	markMissing( path, fallback ) {

		this.missing.push( { 素材: `/assets/${path}`, 備用方案: fallback } );

	}

	async loadGLTF( path, fallbackText ) {

		const r = await this.fetchValidated( path, 'glb' );
		if ( ! r ) {

			if ( fallbackText ) this.markMissing( path, fallbackText );
			return null;

		}

		const dir = r.url.substring( 0, r.url.lastIndexOf( '/' ) + 1 );
		try {

			const gltf = await this.gltfLoader.parseAsync( r.buffer, dir );
			this.found.push( r.url );
			return gltf;

		} catch ( e ) {

			console.error( `[Assets] 無法解析 ${r.url}`, e );
			if ( fallbackText ) this.markMissing( path, fallbackText + '（檔案解析失敗）' );
			return null;

		}

	}

	async loadImageTexture( path, srgb ) {

		const ext = path.split( '.' ).pop().toLowerCase();
		const r = await this.fetchValidated( path, ext === 'jpeg' ? 'jpg' : ext );
		if ( ! r ) return null;
		const blobUrl = URL.createObjectURL( new Blob( [ r.buffer ], { type: MIME[ ext ] || 'application/octet-stream' } ) );
		try {

			const tex = await this.textureLoader.loadAsync( blobUrl );
			tex.name = r.url;
			tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
			tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
			tex.anisotropy = this.maxAnisotropy;
			tex.needsUpdate = true;
			this.found.push( r.url );
			return tex;

		} finally {

			URL.revokeObjectURL( blobUrl );

		}

	}

	// 嘗試多種副檔名
	async loadMap( setName, mapName, manifestEntry ) {

		const srgb = mapName === 'albedo';
		if ( manifestEntry ) return this.loadImageTexture( manifestEntry, srgb );
		for ( const ext of CONFIG.assets.textureExtensions ) {

			const tex = await this.loadImageTexture( `textures/${setName}/${mapName}.${ext}`, srgb );
			if ( tex ) return tex;

		}

		return null;

	}

	async loadTextureSet( setName, manifest, seed ) {

		const maps = CONFIG.assets.textureMaps;
		const entries = ( manifest && manifest.textures && manifest.textures[ setName ] ) || {};
		const loaded = await Promise.all( maps.map( ( m ) => this.loadMap( setName, m, entries[ m ] ) ) );
		const set = { sources: {} };
		let procedural = null;
		maps.forEach( ( m, i ) => {

			if ( loaded[ i ] ) {

				set[ m ] = loaded[ i ];
				set.sources[ m ] = 'file';

			} else {

				if ( ! procedural ) procedural = ProceduralTextures.generateSet( setName, CONFIG.assets.proceduralTextureSize, seed );
				set[ m ] = procedural[ m ];
				set[ m ].anisotropy = this.maxAnisotropy;
				set.sources[ m ] = 'procedural';
				this.markMissing( `textures/${setName}/${m}.{${CONFIG.assets.textureExtensions.join( ',' )}}`, '程序化噪聲 PBR 貼圖' );

			}

		} );
		return set;

	}

	async loadHDRI( path ) {

		const r = await this.fetchValidated( path, 'hdr' );
		if ( ! r ) {

			this.markMissing( path, '程序化大氣天空（Preetham + 雲層）作為環境光與背景' );
			return null;

		}

		const blobUrl = URL.createObjectURL( new Blob( [ r.buffer ] ) );
		try {

			const tex = await this.hdrLoader.loadAsync( blobUrl );
			tex.mapping = THREE.EquirectangularReflectionMapping;
			tex.name = r.url;
			this.found.push( r.url );
			return tex;

		} catch ( e ) {

			console.error( '[Assets] HDRI 解析失敗', e );
			this.markMissing( path, '程序化大氣天空（HDRI 解析失敗）' );
			return null;

		} finally {

			URL.revokeObjectURL( blobUrl );

		}

	}

	async loadJSON( path ) {

		const r = await this.fetchValidated( path, 'json' );
		if ( ! r ) return null;
		try {

			return JSON.parse( new TextDecoder().decode( r.buffer ) );

		} catch ( e ) {

			console.warn( `[Assets] ${r.url} JSON 格式錯誤`, e );
			return null;

		}

	}

	async loadAll( onProgress = () => {} ) {

		const A = CONFIG.assets;
		const manifest = ( await this.loadJSON( 'manifest.json' ) ) || {};
		const step = async ( label, promise ) => {

			onProgress( label );
			return promise;

		};

		const out = { textures: {}, props: {}, trees: [], car: null, hdri: null };

		// 模型
		out.car = await step( '載入車輛模型', this.loadGLTF( manifest.car || A.car, '程序化放樣開輪車（截面放樣建模）' ) );

		let treeList = Array.isArray( manifest.trees ) ? manifest.trees : await this.loadJSON( 'trees/manifest.json' );
		if ( ! Array.isArray( treeList ) ) treeList = A.treeFiles;
		onProgress( '載入樹木模型' );
		const trees = await Promise.all( treeList.map( ( f ) => this.loadGLTF( f.includes( '/' ) ? f : `trees/${f}`, null ) ) );
		out.trees = trees.filter( Boolean );
		if ( out.trees.length === 0 ) this.markMissing( 'trees/*.glb（' + treeList.join( ', ' ) + '）', '程序化樹木（雲杉 ×2、山毛櫸）' );

		onProgress( '載入場景道具' );
		const props = manifest.props || A.props;
		out.props.armco = await this.loadGLTF( props.armco || A.props.armco, '程序化 W 型鋼板護欄（截面沿賽道掃掠）' );
		out.props.grandstand = await this.loadGLTF( props.grandstand || A.props.grandstand, '程序化看台（階梯截面擠出 + 座椅實例）' );
		out.props.tyre = await this.loadGLTF( props.tyre || A.props.tyre, '程序化輪胎（旋轉截面）' );

		// 貼圖
		let seed = 11;
		for ( const set of A.textureSets ) {

			onProgress( `載入貼圖：${set}` );
			await new Promise( ( r ) => setTimeout( r, 0 ) ); // 讓進度畫面更新
			out.textures[ set ] = await this.loadTextureSet( set, manifest, seed ++ );

		}

		onProgress( '產生細節貼圖' );
		await new Promise( ( r ) => setTimeout( r, 0 ) );
		out.textures.noise = ProceduralTextures.makeNoiseTexture( 256 );
		out.textures.cracks = ProceduralTextures.makeCrackTexture( 512 );
		out.textures.concrete = ProceduralTextures.generateSet( 'concrete', 256, 77 );

		onProgress( '載入 HDRI' );
		out.hdri = await this.loadHDRI( manifest.hdri || A.hdri );

		out.missing = this.missing;
		this.reportMissing();
		return out;

	}

	reportMissing() {

		if ( this.missing.length === 0 ) {

			console.info( '%c[Assets] 所有素材皆已找到 ✔', 'color:#3c3' );
			return;

		}

		console.warn( `%c[Assets] 缺少 ${this.missing.length} 項素材，已改用程序化備用：`, 'color:#fa0;font-weight:bold' );
		console.table( this.missing );
		for ( const m of this.missing ) console.warn( `  ✗ ${m.素材}  →  ${m.備用方案}` );
		console.info( '請參閱 README.md 的「素材下載建議」將檔案放到 public/assets/ 下。' );

	}

}
