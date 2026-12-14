// =============================================================================
//  config.js — 所有物理與畫質參數集中於此
//  單位：公尺 / 公斤 / 秒 / 牛頓 / 弧度（除非註明為 deg / rpm / km/h）
// =============================================================================

export const CONFIG = {

	// -------------------------------------------------------------------------
	// 素材（全部從 /assets 載入；找不到才使用程序化備用並在 console 列出）
	// -------------------------------------------------------------------------
	assets: {
		base: './assets', // 相對於頁面網址（部署在子路徑時也能找到素材）
		car: 'car/car.glb',
		carYawDeg: 0, // 若 car.glb 車頭朝 -Z，設為 180（glTF 慣例為 +Z 向前）
		carTargetLength: 5.6, // 找不到輪胎節點時，以車長縮放（公尺）
		hdri: 'hdri/sky.hdr',
		// 瀏覽器無法列舉資料夾：會依序嘗試 trees/manifest.json（["a.glb","b.glb"]），再嘗試下列檔名
		treeFiles: [ 'tree_01.glb', 'tree_02.glb', 'tree_03.glb', 'tree_04.glb', 'tree_05.glb', 'tree_06.glb' ],
		props: {
			armco: 'props/armco.glb', // 單段護欄（沿 +X 或 +Z 延伸，長度自動量測）
			grandstand: 'props/grandstand.glb', // 看台（正面朝 +Z）
			tyre: 'props/tyre.glb' // 輪胎牆用的單顆輪胎
		},
		textureSets: [ 'asphalt', 'grass', 'gravel', 'kerb', 'metal' ],
		textureMaps: [ 'albedo', 'normal', 'roughness', 'ao', 'displacement' ],
		textureExtensions: [ 'jpg', 'png', 'webp' ],
		normalMapConvention: 'GL', // 'GL'（OpenGL，+Y）或 'DX'（DirectX，-Y）
		proceduralTextureSize: 512, // 備用噪聲貼圖解析度
		dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
		ktx2TranscoderPath: 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/basis/',
		// 每組貼圖在世界中的平鋪尺寸（公尺 / 一張貼圖）
		tileSize: { asphalt: 4.0, grass: 3.0, gravel: 2.5, kerb: 1.5, metal: 2.0 },
		displacementScale: { asphalt: 0.006, grass: 0.04, gravel: 0.035, kerb: 0.004, metal: 0.0 }
	},

	// -------------------------------------------------------------------------
	// 畫質預設（G 鍵循環切換；影響陰影、後處理、植被數量）
	// detailDistance：護欄立柱、輪胎牆、看台座椅等細節的顯示距離（公尺）
	// -------------------------------------------------------------------------
	quality: {
		preset: 'high', // 'ultra' | 'high' | 'medium' | 'low'
		presets: {
			ultra: { pixelRatio: 1.0, shadowMapSize: 4096, cascades: 4, shadowMaxFar: 520, gtao: true, gtaoSamples: 16, motionBlurSamples: 16, bloom: true, smaa: true, treeCount: 12000, treeLodDistance: 220, anisotropy: 16, detailDistance: 900 },
			high: { pixelRatio: 1.0, shadowMapSize: 4096, cascades: 4, shadowMaxFar: 420, gtao: true, gtaoSamples: 12, motionBlurSamples: 12, bloom: true, smaa: true, treeCount: 9000, treeLodDistance: 170, anisotropy: 8, detailDistance: 720 },
			medium: { pixelRatio: 0.85, shadowMapSize: 2048, cascades: 3, shadowMaxFar: 320, gtao: true, gtaoSamples: 8, motionBlurSamples: 8, bloom: true, smaa: true, treeCount: 6000, treeLodDistance: 130, anisotropy: 4, detailDistance: 560 },
			low: { pixelRatio: 0.7, shadowMapSize: 1024, cascades: 2, shadowMaxFar: 220, gtao: false, gtaoSamples: 8, motionBlurSamples: 6, bloom: false, smaa: true, treeCount: 3500, treeLodDistance: 90, anisotropy: 2, detailDistance: 400 }
		}
	},

	// -------------------------------------------------------------------------
	// 渲染
	// -------------------------------------------------------------------------
	render: {
		maxDevicePixelRatio: 1.0, // 1440p 目標下保持 1.0；4K 螢幕可調低
		exposure: 1.0,
		near: 0.25, // 追車 / T-cam
		nearCockpit: 0.05, // 座艙（需要看到方向盤）
		far: 7000,
		backgroundIntensity: 1.0,
		// 可見天空（太陽盤 / HDRI 太陽）的最大亮度：真實太陽可達數萬，直接進入 Bloom 會讓整個畫面泛白
		skyMaxLuminance: 40
	},

	// -------------------------------------------------------------------------
	// 光照：HDRI 環境光 + 與 HDRI 一致的動態太陽（CSM 陰影）
	// -------------------------------------------------------------------------
	lighting: {
		// 物理正確光照：three r155 起為預設（physicallyCorrectLights / useLegacyLights 已移除）
		sunIntensity: 4.2, // 方向光強度（搭配 ACES，曝光 1.0）
		envIntensity: 1.0, // HDRI / 天空 環境光強度
		hdriRotationDeg: 0, // HDRI 繞 Y 軸旋轉（太陽方向自動同步）
		hdriSunFallbackElevationDeg: 40, // HDRI 太陽偵測失敗時使用
		// 沒有 HDRI 時使用程序化大氣天空（Preetham），太陽可隨時間移動（[ ] 鍵）
		timeOfDay: 15.5, // 小時（0-24）
		dayCycleSpeed: 0, // 遊戲每秒前進的小時數（0 = 靜止）
		latitudeDeg: 50.3, // 太陽軌跡用緯度
		northOffsetDeg: 0,
		sky: { turbidity: 2.6, rayleigh: 1.3, mieCoefficient: 0.003, mieDirectionalG: 0.8, cloudCoverage: 0.35, cloudDensity: 0.45 },
		shadow: {
			bias: -0.00012,
			normalBias: 0.035,
			radius: 2.5, // PCF（Vogel disk）柔和半徑
			lightMargin: 220,
			lightFar: 3000,
			fade: true
		}
	},

	// -------------------------------------------------------------------------
	// 大氣霧 + 空氣透視（高度指數霧，色彩取自環境天空，太陽方向加上 Mie 散射）
	// -------------------------------------------------------------------------
	atmosphere: {
		density: 0.00016, // 基準高度處的消光係數 (1/m)
		heightFalloff: 0.0022, // 高度衰減 (1/m)
		baseHeight: 0.0,
		extinctionRGB: [ 0.78, 0.92, 1.25 ], // 藍光散射較多 → 遠景偏藍（空氣透視）
		mieStrength: 0.55,
		miePower: 10.0,
		maxOpacity: 0.92,
		useSkyColor: true
	},

	// -------------------------------------------------------------------------
	// 後處理
	// -------------------------------------------------------------------------
	post: {
		toneMapping: 'ACES',
		// 泛光（鏡頭眩光）：只取超過門檻的能量；五層模糊合計約 3 倍 strength，故 strength 需很小
		bloom: { strength: 0.06, radius: 0.6, threshold: 2.0, knee: 0.5, maxBrightness: 30 },
		gtao: { radius: 0.6, distanceExponent: 1.2, thickness: 1.0, scale: 1.0, distanceFallOff: 1.0, blendIntensity: 0.85 },
		motionBlur: { enabled: true, shutter: 0.55, maxLength: 0.035 }, // shutter：快門比例；maxLength：螢幕寬比例
		vignette: { amount: 0.28, radius: 0.85, softness: 0.55 },
		grading: {
			lift: [ 0.0, 0.0, 0.005 ],
			gamma: [ 1.0, 1.0, 1.0 ],
			gain: [ 1.02, 1.0, 0.98 ],
			contrast: 1.06,
			saturation: 1.08,
			tint: [ 1.0, 0.995, 0.985 ],
			grain: 0.018
		},
		smaa: true
	},

	// -------------------------------------------------------------------------
	// 賽道（原型：紐柏林 GP 賽道，約 5.1 km，順時針）
	// -------------------------------------------------------------------------
	track: {
		sampleSpacing: 1.0, // 路面網格縱向細分（公尺）
		minCornerRadius: 22, // 原始 GPS 點過稀造成的過急彎道會被平滑到此半徑以上
		roadWidth: 13.0,
		roadLateralSegments: 16,
		elevationRange: 60, // 總高度落差（公尺）
		elevationSmoothing: 25,
		bankingGain: 260, // 外傾（banking）= gain × 曲率，上限 bankingMaxDeg
		bankingMaxDeg: 4.5,
		bankingSmoothing: 30,
		crownSlope: 0.012, // 直線段的排水橫坡
		bumps: { large: 0.014, medium: 0.0045, fine: 0.0016 }, // 路面細微起伏振幅（公尺）
		kerb: { width: 1.25, height: 0.038, stripeLength: 1.5, rumblePeriod: 0.55, rumbleHeight: 0.006, minCurvature: 1 / 240, extend: 14 },
		runoff: { grassWidth: 11, gravelWidth: 24, asphaltWidth: 9, tightCurvature: 1 / 85, mediumCurvature: 1 / 380 },
		corridorExtra: 14, // 護欄外側草地寬度
		barrierMinGap: 4.0,
		terrain: { size: 9000, resolution: 360, hillAmplitude: 55, farHillAmplitude: 140, guideResolution: 160 },
		brakeBoards: { distances: [ 300, 200, 100 ], minStraight: 320, cornerCurvature: 1 / 95 },
		sectors: [ 0.33, 0.66 ],
		startOffset: 55 // 起跑位置在起終點線後方幾公尺
	},

	// -------------------------------------------------------------------------
	// 植被
	// -------------------------------------------------------------------------
	vegetation: {
		cellSize: 72,
		minDistanceFromBarrier: 10,
		maxDistance: 2600,
		impostorFrames: 16,
		impostorFrameSize: 256,
		scaleRange: [ 0.82, 1.28 ],
		forestThreshold: 0.42,
		seed: 1337
	},

	// -------------------------------------------------------------------------
	// 物理
	// -------------------------------------------------------------------------
	physics: {
		hz: 120, // 固定步長，與畫面分離
		substeps: 4, // 每步的輪胎/懸吊子步（剛性輪胎數值穩定）
		maxStepsPerFrame: 12,
		gravity: 9.81,
		airDensity: 1.225
	},

	vehicle: {
		mass: 798,
		inertia: { pitch: 1050, yaw: 1150, roll: 260 }, // kg·m²（車身座標：X 俯仰、Y 偏航、Z 側傾）
		cgHeight: 0.29,
		wheelbase: 3.60,
		frontWeight: 0.455, // 前軸靜態重量比
		trackFront: 1.60,
		trackRear: 1.55,
		wheels: {
			front: { radius: 0.355, inertia: 1.15, width: 0.305 },
			rear: { radius: 0.360, inertia: 1.45, width: 0.405 }
		},
		suspension: {
			front: { springRate: 220000, bumpDamping: 7200, reboundDamping: 9500, travelBump: 0.040, travelDroop: 0.040, antiRoll: 95000 },
			rear: { springRate: 255000, bumpDamping: 8200, reboundDamping: 10800, travelBump: 0.045, travelDroop: 0.045, antiRoll: 70000 },
			bumpStopRate: 900000
		},
		aero: {
			dragArea: 1.18, // CdA (m²)
			liftArea: 4.6, // ClA (m²)，下壓力 = ½ρ·ClA·v²
			frontShare: 0.40, // 前後下壓力分配 40/60
			dragHeight: 0.32, // 阻力作用點高於重心
			rideHeightSensitivity: 1.6, // 前端離地過高時下壓力降低（地面效應）
			referenceRideHeight: 0.035
		},
		tire: {
			muX: 1.78, muY: 1.72, // 名義負載下的峰值摩擦係數
			nominalLoad: 4000, // N
			loadSensitivity: 0.13, // 負載敏感度（負載越高摩擦係數越低）→ 重量轉移自然產生轉向特性
			peakSlipRatio: 0.095,
			peakSlipAngleDeg: 6.2,
			Cx: 1.55, Ex: 0.25, // 簡化 Pacejka 形狀係數（B 由峰值位置自動求解）
			Cy: 1.40, Ey: - 0.25,
			rollingResistance: 0.012,
			minLongSpeed: 1.2, // 低速滑移計算分母
			minLatSpeed: 2.0,
			maxLoad: 30000
		},
		surfaces: {
			asphalt: { grip: 1.0, rolling: 0.0 },
			kerb: { grip: 0.94, rolling: 0.01 },
			runoff: { grip: 0.92, rolling: 0.005 },
			grass: { grip: 0.58, rolling: 0.08 },
			gravel: { grip: 0.48, rolling: 0.34 }
		},
		engine: {
			idleRpm: 4200,
			launchRpm: 7800,
			limiterRpm: 13600,
			maxRpm: 14000,
			inertia: 0.085,
			// rpm → 扭力 (Nm)；峰值功率約 746 kW ≈ 1000 hp @ 11500 rpm
			torqueCurve: [
				[ 3000, 300 ], [ 4000, 365 ], [ 6000, 470 ], [ 8000, 580 ], [ 9500, 640 ],
				[ 10500, 655 ], [ 11500, 630 ], [ 12000, 594 ], [ 12800, 540 ], [ 13500, 470 ], [ 14000, 380 ]
			],
			engineBrake: { base: 35, perRpm: 0.0085 }, // 收油時的引擎煞車扭力
			clutchCapacity: 1100
		},
		gearbox: {
			ratios: [ 5.90, 4.40, 3.55, 2.95, 2.50, 2.16, 1.88, 1.64 ], // 8 速序列式
			reverse: 6.2,
			finalDrive: 3.2,
			efficiency: 0.93,
			shiftTime: 0.045, // 換檔斷扭時間（秒）
			autoUpRpm: 13200,
			autoDownRpm: 8200
		},
		differential: { preload: 60, powerLock: 0.32, coastLock: 0.18, viscous: 22 },
		brakes: { maxTorque: 12500, bias: 0.57, pedalGamma: 1.25 },
		steering: { maxLockDeg: 20, wheelRotationDeg: 200, ackermann: 0.25 },
		collision: { restitution: 0.18, friction: 0.45, groundFriction: 0.35 }
	},

	// -------------------------------------------------------------------------
	// 輔助（可於遊戲中切換）
	// -------------------------------------------------------------------------
	assists: {
		autoShift: false, // T
		tractionControl: true, // Y（鍵盤玩家建議開啟）
		tcTargetSlip: 0.11,
		abs: false, // U
		absTargetSlip: 0.12,
		keyboardSteerSpeedLimit: true
	},

	// -------------------------------------------------------------------------
	// 輸入
	// -------------------------------------------------------------------------
	input: {
		keyboard: {
			steerRate: 2.6, steerReturnRate: 5.0, throttleRate: 5.0, throttleRelease: 9.0, brakeRate: 7.0, brakeRelease: 10.0,
			highSpeedSteerScale: 0.38 // 高速時鍵盤最大轉向比例
		},
		gamepad: { deadzone: 0.06, steerGamma: 1.35, triggerDeadzone: 0.02, steerSensitivity: 1.0 }
	},

	// -------------------------------------------------------------------------
	// 攝影機（C 切換）
	// -------------------------------------------------------------------------
	camera: {
		fovMin: 70, fovMax: 85, fovSpeedKmh: 300,
		fovAxis: 'vertical', // 'vertical'（three.js 預設語意）或 'horizontal'
		fovSmoothing: 3.0,
		startMode: 'chase',
		chase: { distance: 5.6, height: 1.55, lookAhead: 5.0, lookHeight: 0.75, stiffness: 42, damping: 11.5, yawLag: 0.0 },
		tcam: { offset: [ 0, 0.80, - 0.30 ], pitchDeg: - 3.5 }, // 車體座標（重心為原點），約離地 1.09 m
		cockpit: { offset: [ 0, 0.50, - 0.02 ], pitchDeg: - 4, horizonLock: 0.25, headInertia: 0.012 }, // 駕駛眼睛（離地約 0.79 m）
		shake: {
			speedAmplitude: 0.0042, // rad @ 300 km/h
			kerbAmplitude: 0.011,
			bumpAmplitude: 0.0035,
			baseFrequency: 7.5,
			speedFrequency: 0.13,
			positionScale: 0.012,
			chaseScale: 0.45
		}
	},

	hud: {
		shiftLights: { count: 15, greenRpm: 10600, redRpm: 11900, blueRpm: 12800, flashRpm: 13300 },
		minimapSize: 210
	},

	audio: { enabled: true, volume: 0.32, cylindersPerRev: 5 }
};

// 依目前畫質預設合併出的設定
export function getQualitySettings() {
	const q = CONFIG.quality;
	return q.presets[ q.preset ] || q.presets.high;
}
