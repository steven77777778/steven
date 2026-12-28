import * as THREE from 'three';
/* Texture arrays that are block-compressed on the GPU while loading. A 2K material costs a quarter of the video memory of RGBA8, which is what makes
 * room for several hundred scanned layers. WebP -> channel packing -> mip chain -> BC7 (mode 6) or BC5 -> pixel buffer -> texture, without a CPU read-back. */
export type Pack = 'color' | 'rg' | 'rgb'; // sRGB colour (+alpha) | two linear tiles | three linear tiles
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D src;uniform int lod;uniform vec4 par;`;
/* copies the source image into the working texture; greyscale sheets hold their channels side by side */
const COPY = HEAD + `out vec4 o;void main(){vec2 uv=gl_FragCoord.xy/par.x;int n=int(par.y);if(n==0){o=textureLod(src,uv,0.);if(par.z>.5)o.rgb=mix(o.rgb/12.92,pow((o.rgb+.055)/1.055,vec3(2.4)),step(.04045,o.rgb));return;}
 vec3 c=vec3(0.);float h=.5/float(textureSize(src,0).x);for(int i=0;i<n;i++){float x=clamp(uv.x/float(n),h,1./float(n)-h)+float(i)/float(n);c[i]=textureLod(src,vec2(x,uv.y),0.).r;}o=vec4(c,1.);}`;
const TX = `vec4 T(ivec2 b,int i){ivec2 z=textureSize(src,lod);vec4 c=texelFetch(src,min(b*4+ivec2(i&3,i>>2),z-1),lod);if(par.z>.5)c.rgb=mix(c.rgb*12.92,1.055*pow(max(c.rgb,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c.rgb));return c*255.;}`;
const BC7 = HEAD + TX + `out uvec4 o;
uvec4 B;void put(uint v,int at,int n){int w=at>>5,s=at&31;B[w]|=v<<s;if(s+n>32)B[w+1]|=v>>(32-s);}
const float W[16]=float[16](0.,4.,9.,13.,17.,21.,26.,30.,34.,38.,43.,47.,51.,55.,60.,64.);
void ends(vec4 e,out uvec4 q,out uint p,out vec4 r){float best=1e9;for(int k=0;k<2;k++){vec4 v=clamp(floor((e-float(k))*.5+.5),0.,127.);vec4 d=v*2.+float(k);float s=dot((d-e)*(d-e),vec4(1.));if(s<best){best=s;q=uvec4(v);p=uint(k);r=d;}}}
void main(){ivec2 b=ivec2(gl_FragCoord.xy);vec4 x[16];vec4 m=vec4(0.);for(int i=0;i<16;i++){x[i]=T(b,i);m+=x[i];}m/=16.;
 mat4 C=mat4(0.);for(int i=0;i<16;i++){vec4 d=x[i]-m;C+=outerProduct(d,d);}vec4 a=vec4(1.,1.1,.9,.6);for(int i=0;i<6;i++){a=C*a;float l=max(max(abs(a.x),abs(a.y)),max(abs(a.z),abs(a.w)));if(l<1e-4){a=vec4(.577,.577,.577,0.);break;}a/=l;}a=normalize(a);
 float lo=1e9,hi=-1e9;for(int i=0;i<16;i++){float t=dot(x[i]-m,a);lo=min(lo,t);hi=max(hi,t);}vec4 e0=clamp(m+a*lo,0.,255.),e1=clamp(m+a*hi,0.,255.);uvec4 q0,q1;uint p0,p1;vec4 r0,r1;int ix[16];
 for(int it=0;it<2;it++){ends(e0,q0,p0,r0);ends(e1,q1,p1,r1);vec4 d=r1-r0;float dd=max(dot(d,d),1e-3);float aa=0.,ab=0.,bb=0.;vec4 ax=vec4(0.),bx=vec4(0.);for(int i=0;i<16;i++){float t=clamp(dot(x[i]-r0,d)/dd,0.,1.);int k=int(t*15.+.5);float be=abs(W[k]/64.-t);if(k>0&&abs(W[k-1]/64.-t)<be)k--;else if(k<15&&abs(W[k+1]/64.-t)<be)k++;ix[i]=k;float w=W[k]/64.,v=1.-w;aa+=v*v;ab+=v*w;bb+=w*w;ax+=v*x[i];bx+=w*x[i];}
  if(it==0){float det=aa*bb-ab*ab;if(abs(det)<1e-4)break;e0=clamp((ax*bb-bx*ab)/det,0.,255.);e1=clamp((bx*aa-ax*ab)/det,0.,255.);}}
 if(ix[0]>7){for(int i=0;i<16;i++)ix[i]=15-ix[i];uvec4 q=q0;q0=q1;q1=q;uint p=p0;p0=p1;p1=p;}
 B=uvec4(0u);put(64u,0,7);for(int c=0;c<4;c++){put(q0[c],7+c*14,7);put(q1[c],14+c*14,7);}put(p0,63,1);put(p1,64,1);put(uint(ix[0]),65,3);for(int i=1;i<16;i++)put(uint(ix[i]),64+i*4,4);o=B;}`;
const BC5 = HEAD + TX + `out uvec4 o;
uvec2 bc4(float x[16]){float lo=1e9,hi=-1e9;for(int i=0;i<16;i++){lo=min(lo,x[i]);hi=max(hi,x[i]);}lo=floor(lo+.5);hi=floor(hi+.5);if(hi<=lo){return uvec2(uint(lo)|(uint(lo)<<8),0u);}
 uvec2 r=uvec2(uint(hi)|(uint(lo)<<8),0u);for(int i=0;i<16;i++){int k=int((hi-x[i])/(hi-lo)*7.+.5);uint c=k==0?0u:k==7?1u:uint(k+1);int at=16+i*3;int w=at>>5,s=at&31;r[w]|=c<<s;if(s>29&&w==0)r[1]|=c>>(32-s);}return r;}
void main(){ivec2 b=ivec2(gl_FragCoord.xy);float x[16],y[16];for(int i=0;i<16;i++){vec4 c=T(b,i);x[i]=c.x;y[i]=c.y;}o=uvec4(bc4(x),bc4(y));}`;

class Encoder {
  private gl: WebGL2RenderingContext; private prog: Record<string, { p: WebGLProgram; lod: WebGLUniformLocation | null; par: WebGLUniformLocation | null }> = {}; private fbo: WebGLFramebuffer; private pbo: WebGLBuffer; private vao: WebGLVertexArrayObject; private tmp = new Map<string, WebGLTexture>(); bptc: any; rgtc: any; aniso: any; maxA = 1;
  constructor(public r: THREE.WebGLRenderer) { const gl = (this.gl = r.getContext() as WebGL2RenderingContext); this.bptc = gl.getExtension('EXT_texture_compression_bptc'); this.rgtc = gl.getExtension('EXT_texture_compression_rgtc'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); this.maxA = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1; this.fbo = gl.createFramebuffer()!; this.pbo = gl.createBuffer()!; this.vao = gl.createVertexArray()!; }
  /** scratch textures are kept between images, so a long load never piles up freed memory in the driver */
  private scratch(w: number, h: number, levels: number, fmt: number) { const gl = this.gl, k = [w, h, levels, fmt].join(); let t = this.tmp.get(k); if (t) { gl.bindTexture(gl.TEXTURE_2D, t); return t; } t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h); this.tmp.set(k, t); return t; }
  /** hands the scratch memory back once loading is over */
  trim() { for (const t of this.tmp.values()) this.gl.deleteTexture(t); this.tmp.clear(); }
  private use(k: string, fs: string) { const gl = this.gl; let q = this.prog[k]; if (!q) { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]] as [number, string][]) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('texture encoder: ' + gl.getProgramInfoLog(p)); q = this.prog[k] = { p, lod: gl.getUniformLocation(p, 'lod'), par: gl.getUniformLocation(p, 'par') }; } gl.useProgram(q.p); return q; }
  /** compresses one image into a layer; several images can be queued, three's state cache is reset once at the end */
  layer(dst: WebGLTexture, size: number, levels: number, l: number, bm: TexImageSource, pack: Pack, fmt: number, comp: boolean) {
    const gl = this.gl, srgb = pack === 'color', tiles = pack === 'color' ? 0 : pack === 'rg' ? 2 : 3; gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.activeTexture(gl.TEXTURE0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_PIXELS]) gl.pixelStorei(k, 0);
    const bw = (bm as any).width, bh = (bm as any).height, img = this.scratch(bw, bh, Math.floor(Math.log2(Math.max(bw, bh))) + 1, gl.RGBA8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bm); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const n = levels, work = this.scratch(size, size, Math.floor(Math.log2(size)) + 1, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, work, 0); gl.bindTexture(gl.TEXTURE_2D, img); const c = this.use('copy', COPY); gl.uniform1i(c.lod, 0); gl.uniform4f(c.par, size, tiles, srgb ? 1 : 0, 0); gl.viewport(0, 0, size, size); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, work); gl.generateMipmap(gl.TEXTURE_2D);
    if (!comp) { for (let m = 0; m < n; m++) { const s = Math.max(1, size >> m); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, work, m); gl.bindTexture(gl.TEXTURE_2D_ARRAY, dst); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, m, 0, 0, l, 0, 0, s, s); } }
    else {
      const q = fmt === this.rgtc?.COMPRESSED_RED_GREEN_RGTC2_EXT ? this.use('bc5', BC5) : this.use('bc7', BC7), B = size >> 2, rt = this.scratch(B, B, 1, gl.RGBA32UI); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0); gl.bindTexture(gl.TEXTURE_2D, work); gl.uniform4f(q.par, 0, 0, srgb ? 1 : 0, 0); gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
      for (let m = 0; m < n; m++) { const b = Math.max(1, (size >> m) >> 2), s = size >> m, bytes = b * b * 16; gl.uniform1i(q.lod, m); gl.viewport(0, 0, b, b); gl.bindTexture(gl.TEXTURE_2D, work); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_COPY); gl.readPixels(0, 0, b, b, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, this.pbo); gl.bindTexture(gl.TEXTURE_2D_ARRAY, dst); gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, m, 0, 0, l, s, s, 1, fmt, bytes, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.flush();
  }
}
let enc: Encoder | null = null;
export const trimEncoder = () => enc?.trim();
/** a 2D texture array of `layers` images of size², filled one image at a time */
export class TexArray {
  tex: THREE.ExternalTexture; ready: Uint8Array; bytes: number; private gt: WebGLTexture; private fmt: number; private comp: boolean; private levels: number;
  constructor(private r: THREE.WebGLRenderer, public size: number, public layers: number, private pack: Pack, repeat = true, aniso = 16) {
    if (!enc || enc.r !== r) enc = new Encoder(r); const gl = r.getContext() as WebGL2RenderingContext, e = enc; const bc = pack === 'rg' ? e.rgtc : e.bptc; this.comp = !!bc; this.fmt = pack === 'rg' ? (bc ? bc.COMPRESSED_RED_GREEN_RGTC2_EXT : gl.RGBA8) : pack === 'rgb' ? (bc ? bc.COMPRESSED_RGBA_BPTC_UNORM_EXT : gl.RGBA8) : bc ? bc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : gl.SRGB8_ALPHA8;
    if (!bc) this.size = size = Math.max(256, size >> 1); this.levels = Math.log2(size) - 1; /* the chain ends at one 4x4 block */ this.gt = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.gt); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, this.levels, this.fmt, size, size, layers); const W = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, W); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, W); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, this.levels - 1); if (e.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, e.maxA)); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    this.bytes = size * size * layers * (this.comp ? 1 : 4) * 1.333; this.ready = new Uint8Array(layers); this.tex = new THREE.ExternalTexture(this.gt as any); (this.tex as any).isDataArrayTexture = true; r.resetState();
  }
  set(l: number, bm: TexImageSource) { enc!.layer(this.gt, this.size, this.levels, l, bm, this.pack, this.fmt, this.comp); this.ready[l] = 1; this.r.resetState(); }
  dispose() { (this.r.getContext() as WebGL2RenderingContext).deleteTexture(this.gt); this.tex.dispose(); }
}
