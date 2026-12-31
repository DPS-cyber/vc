/**
 * Vintage Cam — Pure WebGL1 film shader engine with automatic Canvas 2D fallback.
 * Replaces the 600KB Three.js CDN dependency completely so the app works 100% offline.
 */

const VERTEX_SHADER_SRC = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;

  uniform sampler2D uTexture;
  uniform vec2 uResolution;
  uniform float uSourceAspect;
  uniform float uCanvasAspect;
  uniform float uTime;
  uniform float uMirror;
  uniform float uZoom;
  uniform float uExposure;

  uniform float uLegacyFilter;
  uniform float uMono;
  uniform vec3 uGain;
  uniform vec3 uLift;
  uniform float uContrast;
  uniform float uSaturation;
  uniform float uFade;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uHalation;
  uniform vec3 uSplitShadow;
  uniform vec3 uSplitHighlight;

  uniform float uLeakIntensity;
  uniform float uLeakSeed;

  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec2 coverUv(vec2 uv) {
    vec2 outUv = uv;
    if (uMirror > 0.5) {
      outUv.x = 1.0 - outUv.x;
    }

    // Object-fit: cover aspect ratio correction
    if (uCanvasAspect > uSourceAspect) {
      float scale = uSourceAspect / uCanvasAspect;
      outUv.y = (outUv.y - 0.5) * scale + 0.5;
    } else {
      float scale = uCanvasAspect / uSourceAspect;
      outUv.x = (outUv.x - 0.5) * scale + 0.5;
    }

    // Smooth digital zoom
    float z = max(1.0, uZoom);
    outUv = (outUv - 0.5) / z + 0.5;
    return clamp(outUv, 0.001, 0.999);
  }

  vec3 grade(vec3 c) {
    // Exposure EV
    c *= exp2(uExposure);

    // Subtle film channel sensitivity
    c *= uGain;

    // Contrast curve centered slightly below mid-gray for analog punch
    c = (c - 0.48) * uContrast + 0.48;

    // Saturation or classic monochrome
    float luma = dot(max(c, 0.0), vec3(0.299, 0.587, 0.114));
    if (uMono > 0.5) {
      c = vec3(luma);
    } else {
      c = mix(vec3(luma), c, uSaturation);
    }

    // Shadow / highlight split toning (avoid pow(0.0, y) NaN on mobile Adreno/Mali GPUs)
    float shadowMask = pow(max(1.0 - luma, 0.0001), 1.6);
    float highlightMask = pow(max(luma, 0.0001), 1.8);
    c += uSplitShadow * shadowMask + uSplitHighlight * highlightMask;

    // Lifted matte blacks + analog tint
    c = mix(vec3(uFade), c, 1.0 - uFade * 0.85) + uLift * 0.65;

    // Soft highlight shoulder roll-off
    c = clamp(c, 0.0, 1.4);
    c = c / (1.0 + max(c - 0.82, 0.0) * 0.55);
    return clamp(c, 0.0, 1.0);
  }

  void main() {
    vec2 uv = coverUv(vUv);
    vec3 color = texture2D(uTexture, uv).rgb;

    // Exact original v1 filters: 1 = KODAK GOLD, 2 = FUJI PRO, 3 = TRI-X 400
    if (uLegacyFilter > 0.5) {
      color *= exp2(uExposure);
      if (uLegacyFilter < 1.5) {
        color *= vec3(1.1, 1.0, 0.85);
      } else if (uLegacyFilter < 2.5) {
        color *= vec3(0.9, 1.1, 1.0);
      } else {
        float g = dot(color, vec3(0.3, 0.59, 0.11));
        color = vec3(g * 1.2);
      }

      if (uLeakIntensity > 0.001) {
        float side = step(0.5, fract(uLeakSeed * 3.17));
        float lx = mix(vUv.x, 1.0 - vUv.x, side);
        float tilt = (vUv.y - fract(uLeakSeed * 7.31)) * 0.55;
        float edgeBand = exp(-max(0.0, lx - 0.02 + tilt * 0.25) * 4.8);
        float leakDy = (vUv.y - (0.3 + fract(uLeakSeed * 5.13) * 0.45)) * 2.1;
        float coreBand = exp(-(leakDy * leakDy));
        float leak = edgeBand * (0.45 + 0.55 * coreBand) * uLeakIntensity;
        vec3 leakColor = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.14, 0.08), fract(uLeakSeed * 11.7));
        color = 1.0 - (1.0 - clamp(color, 0.0, 1.0)) * (1.0 - leakColor * clamp(leak, 0.0, 0.75));
      }

      // Original v1 vignette: smoothstep(0.8, 0.4, distance(vUv, vec2(0.5)))
      float ld = distance(vUv, vec2(0.5));
      color *= smoothstep(0.8, 0.4, ld);

      // Original v1 grain: (random(...) - 0.5) * 0.12 scaled by grain slider
      if (uGrain > 0.001) {
        float scale = max(1.0, min(uResolution.x, uResolution.y) / 480.0);
        vec2 gUv = floor(gl_FragCoord.xy / scale);
        color += (hash12(gUv + fract(uTime * 0.05) * 173.0) - 0.5) * uGrain;
      }

      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
      return;
    }

    // Lightweight 4-tap warm halation bloom (CineStill 800T / retro lens glow)
    if (uHalation > 0.005) {
      vec2 stepPx = vec2(3.5) / max(uResolution, vec2(1.0));
      vec3 s1 = texture2D(uTexture, clamp(uv + vec2(stepPx.x, stepPx.y), 0.001, 0.999)).rgb;
      vec3 s2 = texture2D(uTexture, clamp(uv + vec2(-stepPx.x, stepPx.y), 0.001, 0.999)).rgb;
      vec3 s3 = texture2D(uTexture, clamp(uv + vec2(stepPx.x, -stepPx.y), 0.001, 0.999)).rgb;
      vec3 s4 = texture2D(uTexture, clamp(uv + vec2(-stepPx.x, -stepPx.y), 0.001, 0.999)).rgb;
      vec3 bloomAvg = (s1 + s2 + s3 + s4) * 0.25;
      float bright = smoothstep(0.66, 1.0, dot(bloomAvg, vec3(0.299, 0.587, 0.114)));
      color += vec3(1.0, 0.34, 0.12) * bright * uHalation * 0.72;
    }

    color = grade(color);

    // Organic edge light leak (seeded so each shot can get its own subtle burn)
    // Avoid pow(negative, 2.0) which evaluates to NaN (pure black) on Android mobile GPUs!
    if (uLeakIntensity > 0.001) {
      float side = step(0.5, fract(uLeakSeed * 3.17));
      float lx = mix(vUv.x, 1.0 - vUv.x, side);
      float tilt = (vUv.y - fract(uLeakSeed * 7.31)) * 0.55;
      float edgeBand = exp(-max(0.0, lx - 0.02 + tilt * 0.25) * 4.8);
      float leakDy = (vUv.y - (0.3 + fract(uLeakSeed * 5.13) * 0.45)) * 2.1;
      float coreBand = exp(-(leakDy * leakDy));
      float leak = edgeBand * (0.45 + 0.55 * coreBand) * uLeakIntensity;
      vec3 leakColor = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.14, 0.08), fract(uLeakSeed * 11.7));
      color = 1.0 - (1.0 - color) * (1.0 - leakColor * clamp(leak, 0.0, 0.75));
    }

    // Optical lens vignette
    vec2 vigUv = (vUv - 0.5) * vec2(1.0, 1.0);
    float dist = length(vigUv) * 1.42;
    float vig = 1.0 - smoothstep(0.52, 1.28, dist) * uVignette;
    color *= vig;

    // Fine 35mm film grain scaled sensibly across screen & high-res captures
    if (uGrain > 0.001) {
      float scale = max(1.0, min(uResolution.x, uResolution.y) / 480.0);
      vec2 grainUv = floor(gl_FragCoord.xy / scale);
      float n1 = hash12(grainUv + fract(uTime * 0.13) * 197.0);
      float n2 = hash12(grainUv * 1.37 + fract(uTime * 0.29) * 311.0);
      float grainVal = (n1 + n2 - 1.0);
      float lumaMask = 0.65 + 0.35 * (1.0 - abs(dot(color, vec3(0.3, 0.59, 0.11)) - 0.5) * 2.0);
      color += grainVal * uGrain * lumaMask;
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createGLPipeline(canvas) {
  const attrs = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'default'
  };
  const gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Program link error:', gl.getProgramInfoLog(program));
    return null;
  }

  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const uniformNames = [
    'uTexture', 'uResolution', 'uSourceAspect', 'uCanvasAspect',
    'uTime', 'uMirror', 'uZoom', 'uExposure',
    'uLegacyFilter', 'uMono', 'uGain', 'uLift', 'uContrast', 'uSaturation', 'uFade',
    'uVignette', 'uGrain', 'uHalation', 'uSplitShadow', 'uSplitHighlight',
    'uLeakIntensity', 'uLeakSeed'
  ];
  const uniforms = {};
  for (const name of uniformNames) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  gl.uniform1i(uniforms.uTexture, 0);

  return { gl, program, texture, uniforms, buffer };
}

function drawGLFrame(pipe, source, sourceW, sourceH, outW, outH, state) {
  const { gl, texture, uniforms } = pipe;
  if (gl.canvas.width !== outW || gl.canvas.height !== outH) {
    gl.canvas.width = outW;
    gl.canvas.height = outH;
  }
  gl.viewport(0, 0, outW, outH);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  } catch {
    return false;
  }

  const f = state.film;
  gl.uniform2f(uniforms.uResolution, outW, outH);
  gl.uniform1f(uniforms.uSourceAspect, sourceW / Math.max(1, sourceH));
  gl.uniform1f(uniforms.uCanvasAspect, outW / Math.max(1, outH));
  gl.uniform1f(uniforms.uTime, state.time);
  gl.uniform1f(uniforms.uMirror, state.mirror ? 1.0 : 0.0);
  gl.uniform1f(uniforms.uZoom, state.zoom || 1.0);
  gl.uniform1f(uniforms.uExposure, state.exposure || 0.0);

  gl.uniform1f(uniforms.uLegacyFilter, f.legacyFilter || 0.0);
  gl.uniform1f(uniforms.uMono, f.mono ? 1.0 : 0.0);
  gl.uniform3fv(uniforms.uGain, f.gain);
  gl.uniform3fv(uniforms.uLift, f.lift);
  gl.uniform1f(uniforms.uContrast, f.contrast);
  gl.uniform1f(uniforms.uSaturation, f.saturation);
  gl.uniform1f(uniforms.uFade, f.fade);
  gl.uniform1f(uniforms.uVignette, f.vignette);
  gl.uniform1f(uniforms.uGrain, f.grain * state.grainMultiplier);
  gl.uniform1f(uniforms.uHalation, f.halation);
  gl.uniform3fv(uniforms.uSplitShadow, f.splitShadow);
  gl.uniform3fv(uniforms.uSplitHighlight, f.splitHighlight);

  gl.uniform1f(uniforms.uLeakIntensity, state.leakIntensity);
  gl.uniform1f(uniforms.uLeakSeed, state.leakSeed);

  gl.drawArrays(gl.TRIANGLES, 0, 6);
  return true;
}

function draw2DFallback(ctx, source, sourceW, sourceH, outW, outH, state) {
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, outW, outH);

  const srcAspect = sourceW / Math.max(1, sourceH);
  const dstAspect = outW / Math.max(1, outH);
  let sx = 0, sy = 0, sw = sourceW, sh = sourceH;
  if (dstAspect > srcAspect) {
    sh = sourceW / dstAspect;
    sy = (sourceH - sh) / 2;
  } else {
    sw = sourceH * dstAspect;
    sx = (sourceW - sw) / 2;
  }

  const z = Math.max(1, state.zoom || 1);
  if (z > 1) {
    const zw = sw / z;
    const zh = sh / z;
    sx += (sw - zw) / 2;
    sy += (sh - zh) / 2;
    sw = zw;
    sh = zh;
  }

  if (state.mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  const evPct = Math.round(Math.pow(2, state.exposure || 0) * 100);
  if ('filter' in ctx) {
    ctx.filter = `${state.film.cssFilter} brightness(${evPct}%)`;
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH);
  ctx.restore();

  if (state.leakIntensity > 0.001) {
    const g = ctx.createLinearGradient(0, 0, outW * 0.65, outH * 0.45);
    g.addColorStop(0, `rgba(255, 92, 24, ${Math.min(0.45, state.leakIntensity * 0.8)})`);
    g.addColorStop(1, 'rgba(255, 92, 24, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Soft vignette
  const vigStrength = state.film.legacyFilter ? 0.55 : state.film.vignette;
  if (vigStrength > 0) {
    const r = Math.hypot(outW, outH) * 0.65;
    const vg = ctx.createRadialGradient(outW / 2, outH / 2, r * 0.35, outW / 2, outH / 2, r);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.65, vigStrength)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, outW, outH);
  }
}

function drawDateStamp(ctx, text, x, y, fontSize) {
  if (!text) return;
  ctx.save();
  ctx.font = `700 ${fontSize}px ui-monospace, "SF Mono", "Courier New", monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  // Amber LED bloom
  ctx.shadowColor = 'rgba(255, 85, 0, 0.85)';
  ctx.shadowBlur = Math.max(4, fontSize * 0.32);
  ctx.fillStyle = 'rgba(255, 118, 22, 0.92)';
  ctx.fillText(text, x, y);
  // Bright core pass
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 185, 92, 0.55)';
  ctx.fillText(text, x, y);
  ctx.restore();
}

export class CameraEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.pipe = createGLPipeline(canvas);
    this.mode = this.pipe ? 'webgl' : '2d';
    this.ctx2d = this.mode === '2d' ? canvas.getContext('2d') : null;

    this.captureCanvas = null;
    this.capturePipe = null;

    this.source = null; // HTMLVideoElement | HTMLImageElement | null
    this.sourceW = 0;
    this.sourceH = 0;
    this.rafId = null;
    this.time = 0;
    this.destroyed = false;

    this.state = {
      film: null,
      grainMultiplier: 1.0,
      exposure: 0,
      zoom: 1.0,
      mirror: false,
      leakIntensity: 0.14,
      leakSeed: 0.42
    };

    // Recover gracefully if browser drops WebGL context
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.mode = '2d';
      this.pipe = null;
      this.ctx2d = this.canvas.getContext('2d');
    });
  }

  setSource(source, width, height) {
    this.source = source;
    this.sourceW = width;
    this.sourceH = height;
    this.renderOnce();
  }

  clearSource() {
    this.source = null;
    this.sourceW = 0;
    this.sourceH = 0;
  }

  updateState(partial) {
    Object.assign(this.state, partial);
    if (this.source && this.source.tagName === 'IMG') {
      this.renderOnce();
    }
  }

  resizeToContainer() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.source && this.source.tagName === 'IMG') {
      this.renderOnce();
    }
  }

  startLoop() {
    if (this.rafId !== null) return;
    const tick = () => {
      if (this.destroyed) return;
      this.rafId = requestAnimationFrame(tick);
      if (!this.source) return;
      if (this.source.tagName === 'VIDEO') {
        if (this.source.readyState < 2 || !this.source.videoWidth) return;
        this.sourceW = this.source.videoWidth;
        this.sourceH = this.source.videoHeight;
        this.time += 1.0;
        this.renderOnce();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  renderOnce() {
    if (!this.source || !this.state.film) return;
    const w = this.canvas.width || 640;
    const h = this.canvas.height || 480;
    const renderState = { ...this.state, time: this.time };

    if (this.mode === 'webgl' && this.pipe) {
      const ok = drawGLFrame(this.pipe, this.source, this.sourceW, this.sourceH, w, h, renderState);
      if (!ok) {
        this.mode = '2d';
        this.ctx2d = this.canvas.getContext('2d');
      }
    }
    if (this.mode === '2d' && this.ctx2d) {
      draw2DFallback(this.ctx2d, this.source, this.sourceW, this.sourceH, w, h, renderState);
    }
  }

  _ensureCapturePipeline() {
    if (!this.captureCanvas) {
      this.captureCanvas = document.createElement('canvas');
    }
    if (!this.capturePipe && this.mode === 'webgl') {
      this.capturePipe = createGLPipeline(this.captureCanvas);
    }
  }

  /**
   * Captures the active video or imported image at full cropped resolution
   * with film shader grading, optional light leak, quartz date stamp, and Polaroid border.
   */
  async capture({ aspectRatio = null, dateText = '', borderStyle = 'none', leakMode = 'subtle', filmName = '' }) {
    if (!this.source || !this.sourceW || !this.sourceH || !this.state.film) {
      throw new Error('No camera feed or photo loaded.');
    }

    // Match viewfinder crop ratio while maximizing source resolution (capped at 2048px)
    const srcW = this.source.tagName === 'VIDEO' ? this.source.videoWidth : this.sourceW;
    const srcH = this.source.tagName === 'VIDEO' ? this.source.videoHeight : this.sourceH;
    const srcAspect = srcW / Math.max(1, srcH);

    let targetAspect = aspectRatio;
    if (!targetAspect) {
      const rect = this.canvas.getBoundingClientRect();
      targetAspect = rect.width && rect.height ? rect.width / rect.height : srcAspect;
    }

    let cropW, cropH;
    if (targetAspect > srcAspect) {
      cropW = srcW;
      cropH = srcW / targetAspect;
    } else {
      cropH = srcH;
      cropW = srcH * targetAspect;
    }

    const maxDim = 2048;
    const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
    const outW = Math.max(2, Math.round(cropW * scale));
    const outH = Math.max(2, Math.round(cropH * scale));

    const leakSeed = leakMode === 'random' ? Math.random() : this.state.leakSeed;
    const leakIntensity =
      leakMode === 'off'
        ? 0
        : leakMode === 'random'
          ? 0.24 + Math.random() * 0.34
          : 0.14;

    const captureState = {
      ...this.state,
      time: this.time + Math.random() * 100,
      leakSeed,
      leakIntensity
    };

    // 1. Render graded image onto offscreen canvas
    this._ensureCapturePipeline();
    let gradedCanvas = this.captureCanvas;
    let rendered = false;

    if (this.capturePipe) {
      rendered = drawGLFrame(this.capturePipe, this.source, srcW, srcH, outW, outH, captureState);
    }

    if (!rendered) {
      gradedCanvas.width = outW;
      gradedCanvas.height = outH;
      const ctx = gradedCanvas.getContext('2d');
      draw2DFallback(ctx, this.source, srcW, srcH, outW, outH, captureState);
    }

    // 2. Compose final export canvas (with optional classic Polaroid frame + date stamp)
    const finalCanvas = document.createElement('canvas');
    let finalCtx;

    if (borderStyle === 'classic') {
      const sidePad = Math.round(Math.min(outW, outH) * 0.058);
      const topPad = sidePad;
      const bottomPad = Math.round(Math.min(outW, outH) * 0.19);
      finalCanvas.width = outW + sidePad * 2;
      finalCanvas.height = outH + topPad + bottomPad;
      finalCtx = finalCanvas.getContext('2d');

      // Warm archival instant-film paper stock
      finalCtx.fillStyle = '#f6f3ec';
      finalCtx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

      // Subtle inner photo recess shadow
      finalCtx.save();
      finalCtx.shadowColor = 'rgba(0,0,0,0.18)';
      finalCtx.shadowBlur = Math.max(4, sidePad * 0.18);
      finalCtx.fillStyle = '#000';
      finalCtx.fillRect(sidePad, topPad, outW, outH);
      finalCtx.restore();

      finalCtx.drawImage(gradedCanvas, sidePad, topPad, outW, outH);

      // Inside-frame quartz stamp if enabled
      if (dateText) {
        const stampSize = Math.max(18, Math.round(Math.min(outW, outH) * 0.036));
        drawDateStamp(
          finalCtx,
          dateText,
          sidePad + outW - Math.round(outW * 0.045),
          topPad + outH - Math.round(outH * 0.045),
          stampSize
        );
      }

      // Subtle handwritten-feel caption along the bottom chin
      const captionSize = Math.max(14, Math.round(bottomPad * 0.18));
      finalCtx.save();
      finalCtx.font = `600 ${captionSize}px ui-monospace, "SF Mono", "Courier New", monospace`;
      finalCtx.fillStyle = '#5c5851';
      finalCtx.textAlign = 'left';
      finalCtx.textBaseline = 'middle';
      finalCtx.fillText(filmName, sidePad, topPad + outH + bottomPad * 0.52);
      if (dateText) {
        finalCtx.textAlign = 'right';
        finalCtx.fillStyle = '#8b8479';
        finalCtx.fillText(dateText, finalCanvas.width - sidePad, topPad + outH + bottomPad * 0.52);
      }
      finalCtx.restore();
    } else {
      finalCanvas.width = outW;
      finalCanvas.height = outH;
      finalCtx = finalCanvas.getContext('2d');
      finalCtx.drawImage(gradedCanvas, 0, 0);

      if (dateText) {
        const stampSize = Math.max(18, Math.round(Math.min(outW, outH) * 0.038));
        drawDateStamp(
          finalCtx,
          dateText,
          outW - Math.round(outW * 0.042),
          outH - Math.round(outH * 0.045),
          stampSize
        );
      }
    }

    // 3. Generate full-res JPEG blob
    const blob = await new Promise((resolve, reject) => {
      finalCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPEG.'))),
        'image/jpeg',
        0.92
      );
    });

    // 4. Generate lightweight gallery thumbnail
    const thumbMax = 240;
    const tScale = Math.min(1, thumbMax / Math.max(finalCanvas.width, finalCanvas.height));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.max(1, Math.round(finalCanvas.width * tScale));
    thumbCanvas.height = Math.max(1, Math.round(finalCanvas.height * tScale));
    thumbCanvas.getContext('2d').drawImage(finalCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);

    return {
      blob,
      thumbDataUrl,
      width: finalCanvas.width,
      height: finalCanvas.height
    };
  }
}
