import { defineConfig } from 'vite';

export default defineConfig( {
	// 'mpa'：缺少的素材回傳 404，而不是 SPA fallback 的 index.html（避免把 HTML 當成 .glb / 貼圖解析）
	appType: 'mpa',
	base: './', // 打包後以相對路徑引用 JS / CSS，可部署在任何子路徑
	server: { port: 5173, open: true },
	preview: { port: 4173 },
	build: {
		target: 'es2022',
		assetsDir: 'static', // 打包後的 JS 放 dist/static，dist/assets 保留給素材
		chunkSizeWarningLimit: 2500
	}
} );
