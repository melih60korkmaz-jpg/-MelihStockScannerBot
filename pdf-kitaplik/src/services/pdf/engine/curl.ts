/**
 * Sayfa kıvırma: kâğıt, kıvrım çizgisinde bir silindire sarılıp geri katlanır.
 * Her ekran pikseli için kâğıdın hangi noktasının (ön veya arka yüz) göründüğü hesaplanır.
 * Sayfanın ayrıldığı yerler saydam kalır ve alttaki sayfa görünür.
 */
const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

const FRAGMENT = `
precision highp float;
uniform sampler2D sheet;
uniform sampler2D reverse; // açık kitapta yaprağın arka yüzündeki sayfa
uniform float book;    // 1: yaprak ciltten dönüp karşı sayfaya oturur
uniform vec2 screen;   // CSS piksel
uniform float ratio;
uniform vec4 page;     // sol, üst, genişlik, yükseklik
uniform vec2 dir;      // kıvrımın serbest kenara bakan yönü
uniform float fold;    // silindir ekseninin dir boyunca konumu
uniform float radius;
uniform float mirror;  // sağdan sola okuma
uniform vec3 tint;
uniform vec2 binding;  // x: görüntünün cilde uzaklığı, y: cilt gölgesinin genişliği
uniform float grain;   // 1: kâğıt dokusu ve cilt gölgesi
const float PI = 3.14159265;

bool inside(vec2 p) { return p.x >= 0.0 && p.y >= 0.0 && p.x <= page.z && p.y <= page.w; }
vec3 shade(vec3 color, vec2 p) {
  // Kâğıt lifi ve cilde doğru koyulaşma; düz sayfadaki CSS katmanıyla aynı görünüm.
  float noise = fract(sin(dot(floor(p * 1.5), vec2(12.9898, 78.233))) * 43758.5453);
  float spine = pow(1.0 - clamp((p.x + binding.x) / binding.y, 0.0, 1.0), 2.0);
  return color * tint * (1.0 - grain * (0.035 * noise + 0.17 * spine));
}
vec3 paper(vec2 p) {
  vec2 uv = p / page.zw;
  if (mirror > 0.5) uv.x = 1.0 - uv.x;
  return shade(texture2D(sheet, uv).rgb, p);
}
// Arka yüzde yazı soluk ve ters görünür.
vec3 back(vec2 p, float light) {
  if (book < 0.5) return mix(paper(p), tint, 0.9) * light;
  // Arka yüz, karşı tarafa yattığında düz okunacak biçimde aynalanır.
  vec2 uv = p / page.zw;
  if (mirror < 0.5) uv.x = 1.0 - uv.x;
  return shade(texture2D(reverse, uv).rgb, p) * light;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x / ratio, screen.y - gl_FragCoord.y / ratio);
  if (mirror > 0.5) at.x = screen.x - at.x;
  float left = mirror > 0.5 ? screen.x - page.x - page.z : page.x;
  vec2 x = at - vec2(left, page.y);
  float s = dot(x, dir) - fold;

  vec3 shadow = vec3(0.16, 0.11, 0.05);
  if (s > radius) {
    float reach = 1.0 - smoothstep(0.0, radius * 2.2, s - radius);
    gl_FragColor = vec4(shadow, inside(x) ? 0.2 * reach * reach : 0.0);
  } else if (s > 0.0) {
    float angle = asin(s / radius);
    vec2 over = x + dir * (radius * (PI - angle) - s);
    vec2 under = x + dir * (radius * angle - s);
    if (inside(over)) {
      // Kıvrımın sırtında yumuşak bir ışık çizgisi.
      float light = 0.86 + 0.12 * cos(angle) + 0.05 * exp(-pow((s / radius - 0.55) * 4.0, 2.0));
      gl_FragColor = vec4(min(back(over, light), vec3(1.0)), 1.0);
    } else if (inside(under)) gl_FragColor = vec4(paper(under) * (1.0 - 0.28 * pow(s / radius, 3.0)), 1.0);
    else gl_FragColor = vec4(shadow, inside(x) ? 0.2 : 0.0);
  } else {
    vec2 flap = x + dir * (PI * radius - 2.0 * s);
    if (inside(flap)) {
      float bend = 1.0 - smoothstep(0.0, radius * 2.5, -s);
      gl_FragColor = vec4(back(flap, 0.985 - 0.035 * bend), 1.0);
    } else {
      // Kalkan yaprağın altındaki sayfaya düşen yumuşak gölge.
      float near = 1.0 - smoothstep(0.0, 36.0, length(max(max(-flap, flap - page.zw), 0.0)));
      if (inside(x)) gl_FragColor = vec4(paper(x) * (1.0 - 0.16 * near), 1.0);
      else gl_FragColor = vec4(shadow, 0.14 * near);
    }
  }
  gl_FragColor.rgb *= gl_FragColor.a;
}
`;

export interface Sheet {
  image: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
  /** Cilt kenarından uzaklık ve sayfanın tam genişliği; yakınlaştırmada görüntü ciltten başlamaz. */
  fromSpine: number;
  pageWidth: number;
}

export class Curl {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGLRenderingContext | null;
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {};
  private sheet: Sheet | null = null;
  private book = false;
  private textures: WebGLTexture[] = [];

  constructor() {
    this.canvas.className = 'curl';
    this.gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true });
    const gl = this.gl;
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      this.gl = null;
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    for (const unit of [0, 1]) {
      const texture = gl.createTexture()!;
      this.textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const [key, value] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      ]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    }
    gl.uniform1i(gl.getUniformLocation(program, 'sheet'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'reverse'), 1);
    for (const name of ['screen', 'ratio', 'page', 'dir', 'fold', 'radius', 'mirror', 'tint', 'grain', 'book', 'binding']) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
  }

  /** WebGL yoksa veya bağlam kaybolduysa kaydırmalı geçişe dönülür. */
  get available() {
    return !!this.gl && !this.gl.isContextLost();
  }

  start(sheet: Sheet, mirror: boolean, tint: [number, number, number], grain: boolean, reverse: HTMLCanvasElement | null) {
    const gl = this.gl!;
    this.sheet = sheet;
    this.book = !!reverse;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * ratio);
    this.canvas.height = Math.round(window.innerHeight * ratio);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    [sheet.image, reverse].forEach((image, unit) => {
      if (!image) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    });
    gl.uniform1f(this.uniforms.book, reverse ? 1 : 0);
    gl.uniform2f(this.uniforms.screen, window.innerWidth, window.innerHeight);
    gl.uniform1f(this.uniforms.ratio, ratio);
    gl.uniform4f(this.uniforms.page, sheet.left, sheet.top, sheet.width, sheet.height);
    gl.uniform1f(this.uniforms.mirror, mirror ? 1 : 0);
    gl.uniform2f(this.uniforms.binding, sheet.fromSpine, sheet.pageWidth * 0.11);
    gl.uniform3f(this.uniforms.tint, ...tint);
    gl.uniform1f(this.uniforms.grain, grain ? 1 : 0);
  }

  /**
   * `amount`: 0 sayfa düz, 1 tamamen çevrilmiş. `lift`: -1 (üst köşeden) … 1 (alt köşeden).
   */
  draw(amount: number, lift: number) {
    const { gl, sheet } = this;
    if (!gl || !sheet) return;
    // Kâğıt kalkarken geniş bükülür, başta ve sonda düze yaklaşır.
    // Açık kitapta yaprak karşı tarafa düz oturmalı; bu yüzden bükülme sonda sıfırlanır.
    const radius = this.book
      ? 1 + sheet.width * 0.19 * Math.sin(Math.PI * amount)
      : sheet.width * (0.07 + 0.11 * Math.sin(Math.PI * amount));
    // Sayfa çevrildikçe kıvrım dikleşir ve eğim kaybolur.
    const tilt = lift * 0.45 * (1 - amount);
    const length = Math.hypot(1, tilt);
    const dx = 1 / length;
    const dy = tilt / length;
    const start = dx * sheet.width + Math.max(0, dy * sheet.height);
    const end = this.book ? (-Math.PI * radius) / 2 : -sheet.width * 0.14 + Math.min(0, dy * sheet.height);
    gl.uniform2f(this.uniforms.dir, dx, dy);
    gl.uniform1f(this.uniforms.fold, start + (end - start) * amount);
    gl.uniform1f(this.uniforms.radius, radius);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  end() {
    this.sheet = null;
    this.canvas.remove();
    // Tuval belleği hemen bırakılır.
    this.canvas.width = this.canvas.height = 1;
  }
}
