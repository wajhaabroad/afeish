/* hero — one 3D moment: a reel of frames on a dark stage.
   hand-written WebGL, no library. loads only when data-hero="gl". */
(function () {
  var root = document.documentElement;
  if (root.dataset.hero !== 'gl') return;
  var canvas = document.querySelector('.hero-stage canvas');
  if (!canvas) return;
  var gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!gl) { console.warn('no ctx on canvas'); root.dataset.hero = 'flat'; return; }

  var VS = [
    'attribute vec2 p;',
    'uniform float uAngle,uBob,uFlip,uR,uW,uH,uFov,uAspect,uPitch;',
    'uniform vec3 uCam;',
    'varying vec2 vUv; varying float vDepth; varying float vFace;',
    'void main(){',
    '  float c=cos(uAngle), s=sin(uAngle);',
    '  vec3 right=vec3(c,0.0,-s); vec3 up=vec3(0.0,1.0,0.0); vec3 n=vec3(s,0.0,c);',
    '  vec3 center=vec3(s*uR,uBob,c*uR);',
    '  vec3 w=center+right*(p.x*uW)+up*(p.y*uH);',
    '  float cp=cos(uPitch), sp=sin(uPitch);',
    '  w=vec3(w.x, w.y*cp-w.z*sp, w.y*sp+w.z*cp);',
    '  n=vec3(n.x, n.y*cp-n.z*sp, n.y*sp+n.z*cp);',
    '  vec3 v=w-uCam;',
    '  float f=1.0/tan(uFov*0.5);',
    '  float A=-(50.0+0.1)/(50.0-0.1), B=-2.0*50.0*0.1/(50.0-0.1);',
    '  gl_Position=vec4(v.x*f/uAspect, v.y*f, A*v.z+B, -v.z);',
    '  vUv=p+0.5; if(uFlip>0.5) vUv.y=1.0-vUv.y;',
    '  vDepth=-v.z;',
    '  vFace=dot(normalize(n), normalize(uCam-w));',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'varying vec2 vUv; varying float vDepth; varying float vFace;',
    'uniform sampler2D uTex; uniform float uHasTex,uMirror,uTime;',
    'float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}',
    'void main(){',
    '  vec3 c;',
    '  if(uHasTex>0.5){ c=texture2D(uTex,vUv).rgb; }',
    '  else { c=mix(vec3(0.10,0.10,0.11),vec3(0.22,0.18,0.12),vUv.y*0.8+vUv.x*0.2); }',
    '  float lit=mix(0.55,1.0,smoothstep(-0.2,0.9,vFace));',
    '  c*=lit;',
    '  c+=vec3(0.16,0.11,0.04)*pow(1.0-vFace,3.0);',
    '  float fog=smoothstep(4.6,10.5,vDepth);',
    '  c=mix(c,vec3(0.035,0.035,0.041),fog);',
    '  float ex=min(min(vUv.x,1.0-vUv.x),min(vUv.y,1.0-vUv.y));',
    '  c+=vec3(0.55,0.40,0.16)*smoothstep(0.0,0.012,ex)*0.35;',
    '  float a=1.0;',
    '  if(uMirror>0.5){ a=0.16*(1.0-vUv.y); }',
    '  a*=1.0-fog*0.85;',
    '  gl_FragColor=vec4(c,a);',
    '}'
  ].join('\n');

  function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('shader', gl.getShaderInfoLog(o)); return o; }
  var prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('link', gl.getProgramInfoLog(prog)); root.dataset.hero = 'flat'; return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ['uAngle', 'uBob', 'uMirror', 'uFlip', 'uR', 'uW', 'uH', 'uFov', 'uAspect', 'uCam', 'uTex', 'uHasTex', 'uTime', 'uPitch']
    .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  var ids = (canvas.getAttribute('data-frames') || '').split(',').filter(Boolean);
  var N = Math.max(ids.length, 6) + 2, R = 3.2, W = 1.02, H = 0.574;
  var camX = 0.85, camZ = 7.9, FOV = 0.7;
  var textures = [], hasTex = [];
  for (var i = 0; i < N; i++) { textures.push(null); hasTex.push(0); }

  gl.clearColor(0.035, 0.035, 0.04, 1);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  var dpr = Math.min(window.devicePixelRatio || 1, 1.5), aspect = 1;
  function size() {
    var r = canvas.getBoundingClientRect();
    if (!r.width) return;
    aspect = r.width / Math.max(r.height, 1);
    // frame the reel so no frame is cut off at rest, whatever the viewport
    var target = 0.88, narrow = aspect < 0.95;
    R = narrow ? 1.9 : 3.2;
    camX = narrow ? 0.15 : 0.85;
    var need = (R + W * 0.5 + camX) / (target * aspect);
    FOV = 2 * Math.atan(Math.max(Math.tan(0.35), need / camZ));
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(U.uAspect, aspect);
  }

  var angle = 0.6, target = 0, spin = 0, t0 = 0, running = false, frame = 0;
  function draw(t) {
    var dt = Math.min((t - t0) / 1000 || 0, 0.05); t0 = t;
    spin += (0.075 + target * 0.5 - spin) * 0.04;
    angle += spin * dt;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(U.uCam, camX, 0.12, camZ);
    gl.uniform1f(U.uR, R); gl.uniform1f(U.uW, W); gl.uniform1f(U.uH, H);
    gl.uniform1f(U.uFov, FOV); gl.uniform1f(U.uPitch, 0.02); gl.uniform1f(U.uTime, t / 1000);
    function pass(mirror, offset) {
      gl.uniform1f(U.uMirror, mirror); gl.uniform1f(U.uFlip, mirror);
      for (var i = 0; i < N; i++) {
        var a = angle + (i / N) * Math.PI * 2;
        var bob = Math.sin(a * 1.3 + 0.4) * 0.09 + offset;
        gl.uniform1f(U.uAngle, a);
        gl.uniform1f(U.uBob, bob);
        gl.uniform1f(U.uHasTex, hasTex[i]);
        if (textures[i]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures[i]); gl.uniform1i(U.uTex, 0); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    gl.depthMask(false); pass(1, -H - 0.16);
    gl.depthMask(true); pass(0, 0);
    if (running) frame = requestAnimationFrame(draw);
  }
  function start() { if (running) return; running = true; t0 = performance.now(); frame = requestAnimationFrame(draw); }
  function stop() { running = false; cancelAnimationFrame(frame); }

  function tex(img) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  function load() {
    for (var i = 0; i < N; i++) (function (i) {
      if (!ids.length) return;
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { textures[i] = tex(img); hasTex[i] = 1; if (!running) start(); };
      img.onerror = function () { };
      img.src = 'https://i.ytimg.com/vi/' + ids[i % ids.length] + '/mqdefault.jpg';
    })(i);
  }

  size();
  start();
  draw(performance.now());
  if (window.requestIdleCallback) requestIdleCallback(load, { timeout: 1800 }); else setTimeout(load, 900);

  var vis = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { vis = e[0].isIntersecting; if (vis && !document.hidden) start(); else stop(); },
      { threshold: 0.01 }).observe(canvas.closest('.hero') || canvas);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (vis) start(); });
  window.addEventListener('resize', size, { passive: true });

  var hero = canvas.closest('.hero');
  if (hero && !matchMedia('(hover:none)').matches) {
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      target = ((e.clientX - r.left) / r.width - 0.5) * 2;
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { target = 0; });
  }
  var sy = 0;
  window.addEventListener('scroll', function () {
    var y = window.scrollY || 0;
    if (Math.abs(y - sy) > 6) { target = Math.max(-1, Math.min(1, target + (y - sy) * 0.004)); sy = y; }
  }, { passive: true });

})();
