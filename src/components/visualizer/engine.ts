import { invert3, squareToQuad, apply, type Quad } from "./geometry";

export type Pattern = "grid" | "brick" | "third" | "diagonal" | "herringbone";

export type Zone = {
  texture: HTMLImageElement | null;
  tileW: number; // متر (عرض البلاطة)
  tileH: number; // متر (طول البلاطة)
  sheen: "matte" | "satin" | "glossy";
};

export type SurfaceRender = {
  id: string;
  quad: Quad; // بإحداثيات بكسل الصورة
  planeW: number; // متر
  planeH: number; // متر
  mask: HTMLCanvasElement; // نفس أبعاد الصورة، الأبيض = منطقة التطبيق
  maskVersion: number;
  lower: Zone;
  upper: Zone | null; // للجدار المقسوم
  split: number; // ارتفاع الحد الفاصل بالمتر
  pattern: Pattern;
  rotation: number; // درجات
  scale: number; // تكبير/تصغير ظاهري
  groutMm: number;
  groutColor: [number, number, number];
  offset: [number, number]; // متر
  vary: boolean; // تنويع اتجاه العروق بين البلاطات
  light: number; // 0..1 قوة الحفاظ على إضاءة الصورة
};

const VS = `#version 300 es
in vec2 aPos; out vec2 vUV;
void main(){ vUV = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5); gl_Position = vec4(aPos,0.,1.); }`;

const FS_PHOTO = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uPhoto; out vec4 o;
void main(){ o = texture(uPhoto, vUV); }`;

const FS_SURFACE = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 o;
uniform sampler2D uMask, uShade, uTexA, uTexB;
uniform mat3 uHinv; uniform float uSign;
uniform vec2 uImg, uPlane;
uniform vec2 uTileA, uTileB; uniform float uGlossA, uGlossB;
uniform bool uHasB; uniform float uSplit;
uniform int uPattern; uniform float uRot, uScale, uGrout; uniform vec3 uGroutColor; uniform vec2 uOffset;
uniform bool uVary; uniform float uLight; uniform vec3 uTint;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
vec3 toLin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 toSrgb(vec3 c){ return pow(max(c,0.), vec3(1./2.2)); }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }

// يحسب: معرّف البلاطة، الإحداثي المحلي داخلها (0..1)، ونسبة الفاصل (grout)
void tileLayout(vec2 L, vec2 T, out vec2 id, out vec2 uv, out float grout, out vec2 dUVdx, out vec2 dUVdy){
  float g = uGrout;
  vec2 cell = T + vec2(g);
  vec2 P = L;
  if (uPattern == 3) P = rot(0.7853982) * P;
  if (uPattern == 4) {
    // هيرنغبون (عظم السمكة): شبكة بمتجهي انتقال (1,1) و(n,-n) — لوح أفقي [0,n]×[0,1] ولوح رأسي [n,n+1]×[1-n,1]
    float w = min(T.x, T.y) + g;
    float n = max(2., floor(max(T.x, T.y) / min(T.x, T.y) + 0.5));
    vec2 p = P / w;
    vec2 px = dFdx(p), py = dFdy(p);
    vec2 aa = fwidth(p) + 1e-5;
    float gg = g / w * 0.5;
    float a = floor((p.x + p.y) * 0.5), b = floor((p.x - p.y) / (2. * n));
    id = vec2(0.); uv = vec2(0.5); grout = 1.; dUVdx = px; dUVdy = py;
    for (int i = 0; i < 14; i++) {
      float da = -float(i);
      if (da < -(n * 0.5 + 3.)) break;
      for (int j = -1; j <= 1; j++) {
        vec2 Tt = (a + da) * vec2(1.) + (b + float(j)) * vec2(n, -n);
        vec2 l = p - Tt;
        if (l.x >= 0. && l.x < n && l.y >= 0. && l.y < 1.) {
          id = vec2(a + da, b + float(j));
          float ix = smoothstep(gg, gg + aa.x, l.x) * smoothstep(gg, gg + aa.x, n - l.x);
          float iy = smoothstep(gg, gg + aa.y, l.y) * smoothstep(gg, gg + aa.y, 1. - l.y);
          grout = g > 0. ? 1. - ix * iy : 0.;
          uv = vec2(l.y, l.x / n); dUVdx = vec2(px.y, px.x / n); dUVdy = vec2(py.y, py.x / n);
          return;
        }
        vec2 lv = l - vec2(n, 1. - n);
        if (lv.x >= 0. && lv.x < 1. && lv.y >= 0. && lv.y < n) {
          id = vec2(a + da, b + float(j)) + vec2(500.);
          float ix = smoothstep(gg, gg + aa.x, lv.x) * smoothstep(gg, gg + aa.x, 1. - lv.x);
          float iy = smoothstep(gg, gg + aa.y, lv.y) * smoothstep(gg, gg + aa.y, n - lv.y);
          grout = g > 0. ? 1. - ix * iy : 0.;
          uv = vec2(lv.x, lv.y / n); dUVdx = vec2(px.x, px.y / n); dUVdy = vec2(py.x, py.y / n);
          return;
        }
      }
    }
    return;
  }
  float row = floor(P.y / cell.y);
  if (uPattern == 1) P.x += row * 0.5 * cell.x;
  if (uPattern == 2) P.x += row * cell.x / 3.;
  vec2 gc = P / cell;
  id = floor(gc);
  vec2 inner = fract(gc) * cell; // متر داخل الخلية
  vec2 aa = fwidth(P) + 1e-5;
  float ix = smoothstep(0., aa.x, inner.x) * smoothstep(0., aa.x, T.x - inner.x);
  float iy = smoothstep(0., aa.y, inner.y) * smoothstep(0., aa.y, T.y - inner.y);
  grout = g > 0. ? 1. - ix * iy : 0.;
  uv = clamp(inner / T, 0., 1.);
  dUVdx = dFdx(P / T); dUVdy = dFdy(P / T);
}

void main(){
  float m = texture(uMask, vUV).a;
  vec2 px = vUV * uImg;
  vec3 q = uHinv * vec3(px, 1.);
  if (m < 0.003 || q.z * uSign <= 0.) { discard; }
  vec2 st = q.xy / q.z;
  vec2 P = st * uPlane; // متر: x على العرض، y على العمق/الارتفاع
  bool upper = uHasB && P.y >= uSplit;
  vec2 T = upper ? uTileB : uTileA;
  float gloss = upper ? uGlossB : uGlossA;
  vec2 base = upper ? vec2(0., uSplit) : vec2(0.);
  vec2 L = rot(radians(uRot)) * (P - base - uOffset) / uScale;

  vec2 id, uv, dx, dy; float grout;
  tileLayout(L, T, id, uv, grout, dx, dy);
  float h = hash(id + (upper ? 17.3 : 0.));
  if (uVary) {
    if (h > 0.5) { uv = 1. - uv; }
    bool square = abs(T.x - T.y) < 1e-3;
    if (square && fract(h * 7.31) > 0.5) { uv = vec2(uv.y, 1. - uv.x); }
  }
  vec3 tc = upper ? textureGrad(uTexB, uv, dx, dy).rgb : textureGrad(uTexA, uv, dx, dy).rgb;
  vec3 c = toLin(tc);
  c *= 1. + (fract(h * 13.7) - 0.5) * 0.04; // تفاوت طفيف بين البلاطات كما في الواقع
  // ظل خفيف عند حواف البلاطة (عمق الفاصل)
  vec3 gcol = toLin(uGroutColor) * 0.85;
  c = mix(c, gcol, grout);

  float shade = texture(uShade, vUV).r * 2.;
  float s = mix(1., shade, uLight);
  vec3 tint = mix(vec3(1.), uTint, 0.35 * uLight);
  // التظليل: ضرب للظلال، وتفتيح ناعم للمناطق المضيئة يحافظ على تفاصيل الخامة دون احتراق
  c *= tint * min(s, 1.);
  if (s > 1.) c = c + (1. - c) * (s - 1.) * 0.45;
  c = c / (1. + max(c - 0.85, 0.) * 2.); // ضغط ناعم للإضاءات العالية
  // لمعان: إبراز مناطق الضوء وانعكاس ناعم
  c += vec3(pow(max(shade - 0.7, 0.), 2.)) * gloss * 0.35 * uLight * (1. - grout);
  o = vec4(toSrgb(c), smoothstep(0., 1., m));
}`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  return p;
}

const GLOSS = { matte: 0, satin: 0.5, glossy: 1 };

export class Renderer {
  gl: WebGL2RenderingContext;
  private pPhoto: WebGLProgram;
  private pSurf: WebGLProgram;
  private photoTex: WebGLTexture | null = null;
  private texCache = new Map<HTMLImageElement, WebGLTexture>();
  private maskCache = new Map<string, { v: number; tex: WebGLTexture; shade: WebGLTexture }>();
  private photoData: ImageData | null = null;
  private smallPhoto: ImageData | null = null;
  private tint: [number, number, number] = [1, 1, 1];
  private whiteTex: WebGLTexture;
  width = 0;
  height = 0;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
    if (!gl) throw new Error("المتصفح لا يدعم WebGL2");
    this.gl = gl;
    this.pPhoto = compile(gl, VS, FS_PHOTO);
    this.pSurf = compile(gl, VS, FS_SURFACE);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.whiteTex = this.makeTex(new ImageData(new Uint8ClampedArray([200, 200, 200, 255]), 1, 1), false);
  }

  private makeTex(src: TexImageSource, mip: boolean) {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const ext = gl.getExtension("EXT_texture_filter_anisotropic");
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }

  setPhoto(img: HTMLImageElement) {
    this.width = img.naturalWidth;
    this.height = img.naturalHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    if (this.photoTex) this.gl.deleteTexture(this.photoTex);
    this.photoTex = this.makeTex(img, false);
    const c = document.createElement("canvas");
    c.width = this.width;
    c.height = this.height;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    this.photoData = ctx.getImageData(0, 0, this.width, this.height);
    const sw = Math.max(64, Math.round(this.width / 4)), sh = Math.max(64, Math.round(this.height / 4));
    const s = document.createElement("canvas");
    s.width = sw;
    s.height = sh;
    const sctx = s.getContext("2d", { willReadFrequently: true })!;
    sctx.drawImage(img, 0, 0, sw, sh);
    this.smallPhoto = sctx.getImageData(0, 0, sw, sh);
    this.tint = lightTintOf(this.smallPhoto);
    this.maskCache.forEach((v) => { this.gl.deleteTexture(v.tex); this.gl.deleteTexture(v.shade); });
    this.maskCache.clear();
  }

  private texFor(img: HTMLImageElement | null) {
    if (!img) return this.whiteTex;
    let t = this.texCache.get(img);
    if (!t) {
      t = this.makeTex(img, true);
      this.texCache.set(img, t);
    }
    return t;
  }

  private maskFor(s: SurfaceRender, shadeFn: (photo: ImageData, mask: ImageData) => ImageData) {
    const hit = this.maskCache.get(s.id);
    if (hit && hit.v === s.maskVersion) return hit;
    if (hit) { this.gl.deleteTexture(hit.tex); this.gl.deleteTexture(hit.shade); }
    const tex = this.makeTex(s.mask, false);
    const sp = this.smallPhoto!;
    const c = document.createElement("canvas");
    c.width = sp.width;
    c.height = sp.height;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(s.mask, 0, 0, sp.width, sp.height);
    const shade = this.makeTex(shadeFn(sp, ctx.getImageData(0, 0, sp.width, sp.height)), false);
    const v = { v: s.maskVersion, tex, shade };
    this.maskCache.set(s.id, v);
    return v;
  }

  render(surfaces: SurfaceRender[], shadeFn: (photo: ImageData, mask: ImageData) => ImageData, showOriginalOnly = false) {
    const gl = this.gl;
    if (!this.photoTex) return;
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.pPhoto);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.uniform1i(gl.getUniformLocation(this.pPhoto, "uPhoto"), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (showOriginalOnly) return;

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = this.pSurf;
    gl.useProgram(p);
    const U = (n: string) => gl.getUniformLocation(p, n);
    for (const s of surfaces) {
      if (!s.lower.texture && !s.upper?.texture) continue;
      const H = squareToQuad(s.quad);
      const Hinv = invert3(H);
      const cx = (s.quad[0][0] + s.quad[1][0] + s.quad[2][0] + s.quad[3][0]) / 4;
      const cy = (s.quad[0][1] + s.quad[1][1] + s.quad[2][1] + s.quad[3][1]) / 4;
      const sign = Math.sign(apply(Hinv, cx, cy)[2]) || 1;
      const mk = this.maskFor(s, shadeFnWrap(shadeFn));
      const bind = (unit: number, tex: WebGLTexture, name: string) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(U(name), unit);
      };
      // إنشاء كل الخامات قبل الربط (إنشاء خامة جديدة يغيّر الربط على الوحدة النشطة)
      const texA = this.texFor(s.lower.texture);
      const texB = this.texFor(s.upper?.texture ?? s.lower.texture);
      bind(0, mk.tex, "uMask");
      bind(1, mk.shade, "uShade");
      bind(2, texA, "uTexA");
      bind(3, texB, "uTexB");
      // mat3 في GLSL عمودي الترتيب
      gl.uniformMatrix3fv(U("uHinv"), false, [Hinv[0], Hinv[3], Hinv[6], Hinv[1], Hinv[4], Hinv[7], Hinv[2], Hinv[5], Hinv[8]]);
      gl.uniform1f(U("uSign"), sign);
      gl.uniform2f(U("uImg"), this.width, this.height);
      gl.uniform2f(U("uPlane"), s.planeW, s.planeH);
      gl.uniform2f(U("uTileA"), s.lower.tileW, s.lower.tileH);
      gl.uniform1f(U("uGlossA"), GLOSS[s.lower.sheen]);
      const up = s.upper ?? s.lower;
      gl.uniform2f(U("uTileB"), up.tileW, up.tileH);
      gl.uniform1f(U("uGlossB"), GLOSS[up.sheen]);
      gl.uniform1i(U("uHasB"), s.upper ? 1 : 0);
      gl.uniform1f(U("uSplit"), s.split);
      gl.uniform1i(U("uPattern"), ["grid", "brick", "third", "diagonal", "herringbone"].indexOf(s.pattern));
      gl.uniform1f(U("uRot"), s.rotation);
      gl.uniform1f(U("uScale"), s.scale);
      gl.uniform1f(U("uGrout"), s.groutMm / 1000);
      gl.uniform3f(U("uGroutColor"), s.groutColor[0] / 255, s.groutColor[1] / 255, s.groutColor[2] / 255);
      gl.uniform2f(U("uOffset"), s.offset[0], s.offset[1]);
      gl.uniform1i(U("uVary"), s.vary ? 1 : 0);
      gl.uniform1f(U("uLight"), s.light);
      gl.uniform3f(U("uTint"), ...this.tint);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  get photo() {
    return this.photoData;
  }
}

function shadeFnWrap(f: (photo: ImageData, mask: ImageData) => ImageData) {
  return f;
}

function lightTintOf(photo: ImageData): [number, number, number] {
  let r = 0, g = 0, b = 0;
  const n = photo.width * photo.height;
  for (let i = 0; i < n; i++) { r += photo.data[i * 4]; g += photo.data[i * 4 + 1]; b += photo.data[i * 4 + 2]; }
  const l = (r + g + b) / 3 || 1;
  return [r / l, g / l, b / l];
}
