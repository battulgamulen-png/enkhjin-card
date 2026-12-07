// 3D тэнгэр: WebGL-ээр зурсан өнгөний шилжилт, үүл, нар/сар, гүнтэй одод, цас/бороо.
// Гаднын сан ашиглаагүй (Хятадад CDN удаан байж болзошгүй тул).
(() => {
  const canvas = document.getElementById('sky');
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const PHASES = {
    night: { c1: '#0a0f26', c2: '#1a2150', c3: '#3b3068', stars: 1, scheme: 'dark' },
    dawn: { c1: '#8ea3da', c2: '#efbcbc', c3: '#fde3c2', stars: 0.12, scheme: 'light' },
    day: { c1: '#6c9ad6', c2: '#a9cbea', c3: '#e3eff7', stars: 0, scheme: 'light' },
    dusk: { c1: '#1d1c4c', c2: '#6a4a8c', c3: '#e69c7c', stars: 0.5, scheme: 'dark' },
  };
  const target = { c1: hex(PHASES.night.c1), c2: hex(PHASES.night.c2), c3: hex(PHASES.night.c3), stars: 1, cloud: 0.25, precip: 0, kind: 0, moon: 1, orb: [0.8, 0.9], moonPhase: 0.3 };
  const cur = JSON.parse(JSON.stringify(target));
  const cam = [0, 0], camPointer = [0, 0], camPage = [0, 0];
  let travel = 0, travelVel = 0;

  const Sky = window.Sky = {
    ok: false,
    PHASES,
    setPhase(name) {
      const p = PHASES[name];
      target.c1 = hex(p.c1); target.c2 = hex(p.c2); target.c3 = hex(p.c3); target.stars = p.stars;
      document.body.dataset.sky = name;
      document.body.dataset.scheme = p.scheme;
    },
    setOrb(x, y, isMoon) { target.orb = [x, y]; target.moon = isMoon ? 1 : 0; },
    setMoonPhase(p) { target.moonPhase = p; cur.moonPhase = p; },
    setWeather({ cloud = 0.25, precip = 'none' } = {}) {
      target.cloud = cloud;
      target.precip = precip === 'none' ? 0 : 1;
      if (precip !== 'none') { target.kind = precip === 'rain' ? 1 : 0; cur.kind = target.kind; }
    },
    setPage(index, total) { camPage[0] = (index - (total - 1) / 2) * 0.22; },
    boost(direction) { travelVel += 2.2; camPage[1] = direction * 0.08; setTimeout(() => { camPage[1] = 0; }, 300); },
    enableTilt() {
      if (this.tiltAsked || typeof DeviceOrientationEvent === 'undefined') return;
      this.tiltAsked = true;
      const listen = () => window.addEventListener('deviceorientation', (e) => {
        if (e.gamma === null || e.beta === null) return;
        camPointer[0] = Math.max(-1, Math.min(1, e.gamma / 30)) * 0.6;
        camPointer[1] = -Math.max(-1, Math.min(1, (e.beta - 45) / 30)) * 0.6;
      });
      if (typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission().then((s) => { if (s === 'granted') listen(); }).catch(() => {});
      else listen();
    },
  };

  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) { document.body.classList.add('no-webgl'); return; }
  Sky.ok = true;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };

  let skyProg, starProg, fallProg;
  try {
    skyProg = program(
      'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0., 1.); }',
      `precision highp float;
      uniform vec2 uRes; uniform float uTime, uMoon, uPhase, uCloud; uniform vec3 uC1, uC2, uC3; uniform vec2 uOrb, uCam;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for(int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + vec2(11.3, 7.1); a *= .5; } return v; }
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes;
        float aspect = uRes.x / uRes.y;
        vec2 p = vec2((uv.x - .5) * aspect, uv.y - .5);
        float y = uv.y + uCam.y * .05;
        vec3 col = mix(uC3, uC2, smoothstep(0., .55, y));
        col = mix(col, uC1, smoothstep(.42, 1., y));
        // Нар / сар: бөмбөрцөг шиг гэрэлтүүлэгтэй
        vec2 o = vec2((uOrb.x - .5) * aspect, uOrb.y - .5) - uCam * .035;
        vec2 d = (p - o) / .052; float r = length(d);
        vec3 glowCol = mix(vec3(1., .86, .62), vec3(.78, .82, 1.), uMoon);
        col += glowCol * (.30*exp(-r*1.2) + .10*exp(-r*.38)) * mix(1., .6, uMoon);
        if (r < 1.06) {
          float z = sqrt(max(0., 1. - r*r)); vec3 n = vec3(d, z);
          vec3 sun = mix(vec3(1., .98, .88), vec3(1., .82, .52), r*r);
          float ang = uPhase * 6.28318;
          vec3 L = normalize(vec3(sin(ang), .15, -cos(ang)));
          float lit = smoothstep(-.04, .22, dot(n, L));
          float crater = fbm(d*2.6 + vec2(3., 1.)) * .5 + fbm(d*6.) * .22;
          vec3 moonCol = vec3(.97, .95, .88) * (.66 + crater*.5) * (.82 + .18*z);
          vec3 moon = mix(col + moonCol*.05, moonCol, lit);
          col = mix(col, mix(sun, moon, uMoon), smoothstep(1.03, .96, r));
        }
        // Үүл: хоёр давхарга, камер хөдлөхөд өөр хурдаар шилжинэ
        vec2 q = vec2(p.x*1.1 + uTime*.010 + uCam.x*.12, y*2.4);
        float n1 = fbm(q*1.5 + vec2(0., 3.));
        float n2 = fbm(q*3.0 + vec2(uTime*.018 + uCam.x*.28, 9.));
        float band = smoothstep(.02, .42, y) * smoothstep(1.08, .6, y);
        float cl = smoothstep(1.02 - uCloud*.62, 1.36 - uCloud*.5, n1*.8 + n2*.45 + .12) * band;
        vec3 cloudCol = mix(uC3, vec3(1.), .5) + glowCol*.08;
        col = mix(col, cloudCol, cl * .62);
        col += uC3 * .10 * exp(-y*6.);
        col *= 1. - .20*dot(p, p);
        col += (hash(gl_FragCoord.xy + uTime) - .5) / 255.;
        gl_FragColor = vec4(col, 1.);
      }`);
    starProg = program(
      `attribute vec4 aP; uniform float uTime, uAspect, uDpr, uAlpha, uTravel; uniform vec2 uCam; varying float vA; varying float vS;
      void main(){
        float z = mod(aP.z - uTravel, 9.) + 1.;
        vec2 xy = (aP.xy - uCam * 1.6) / z;
        gl_Position = vec4(xy.x*1.3/uAspect, xy.y*1.3, 0., 1.);
        float fade = smoothstep(1., 2.4, z) * smoothstep(10., 8., z);
        float tw = .62 + .38*sin(uTime*(.8 + aP.w*2.2) + aP.w*40.);
        vA = uAlpha * fade * tw; vS = aP.w;
        gl_PointSize = uDpr * (1.7 + 7.5/z) * (.55 + aP.w);
      }`,
      `precision mediump float; varying float vA; varying float vS;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); a *= a;
        vec3 c = mix(vec3(1., .93, .82), vec3(.82, .88, 1.), vS);
        gl_FragColor = vec4(c, a * vA); }`);
    fallProg = program(
      `attribute vec4 aP; uniform float uTime, uAspect, uDpr, uAlpha, uKind; uniform vec2 uCam; varying float vA;
      void main(){
        float sp = mix(.42, 3.4, uKind) * (.6 + aP.w*.8);
        float y = mod(aP.y - uTime*sp, 10.) - 5.;
        float x = aP.x + sin(uTime*(.5 + aP.w) + aP.w*30.) * .2 * (1. - uKind);
        vec2 xy = (vec2(x, y) - uCam*.9) / aP.z;
        gl_Position = vec4(xy.x*1.3/uAspect, xy.y*1.3, 0., 1.);
        gl_PointSize = uDpr * mix(1.5 + 10./aP.z, 4. + 30./aP.z, uKind);
        vA = uAlpha * smoothstep(6.6, 3., aP.z);
      }`,
      `precision mediump float; uniform highp float uKind; varying float vA;
      void main(){ vec2 c = gl_PointCoord - .5;
        float snow = smoothstep(.5, .08, length(c));
        float rain = smoothstep(.05, 0., abs(c.x + c.y*.12)) * smoothstep(.5, .15, abs(c.y));
        gl_FragColor = vec4(vec3(1.), mix(snow*.85, rain*.5, uKind) * vA); }`);
  } catch (error) {
    console.error(error);
    Sky.ok = false; document.body.classList.add('no-webgl');
    return;
  }

  const buffer = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
  const quad = buffer([-1, -1, 1, -1, -1, 1, 1, 1]);
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const STARS = small ? 520 : 900, FALL = small ? 260 : 420;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const starData = [], fallData = [];
  for (let i = 0; i < STARS; i++) starData.push(rnd(-9, 9), rnd(-8, 8), rnd(0, 9), Math.random());
  for (let i = 0; i < FALL; i++) fallData.push(rnd(-8, 8), rnd(0, 10), rnd(1, 6.5), Math.random());
  const starBuf = buffer(starData), fallBuf = buffer(fallData);

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const resize = () => {
    const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  };
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('mousemove', (e) => {
    camPointer[0] = (e.clientX / window.innerWidth - 0.5) * 0.9;
    camPointer[1] = -(e.clientY / window.innerHeight - 0.5) * 0.9;
  });

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.15 : 1;
  const mix = (a, b, k) => a + (b - a) * k;
  let last = performance.now(), time = 0;
  const bind = (prog, buf, size) => {
    gl.useProgram(prog.p); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const loc = gl.getAttribLocation(prog.p, size === 2 ? 'aPos' : 'aP');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    time += dt * calm;
    const k = 1 - Math.exp(-dt * 1.1), kc = 1 - Math.exp(-dt * 3.2);
    for (const key of ['c1', 'c2', 'c3']) for (let i = 0; i < 3; i++) cur[key][i] = mix(cur[key][i], target[key][i], k);
    for (const key of ['stars', 'cloud', 'precip', 'moon']) cur[key] = mix(cur[key], target[key], k);
    cur.orb[0] = mix(cur.orb[0], target.orb[0], k); cur.orb[1] = mix(cur.orb[1], target.orb[1], k);
    cam[0] = mix(cam[0], camPointer[0] + camPage[0], kc); cam[1] = mix(cam[1], camPointer[1] + camPage[1], kc);
    travelVel = mix(travelVel, 0, 1 - Math.exp(-dt * 2.4));
    travel += dt * calm * (0.035 + travelVel);

    const aspect = canvas.width / canvas.height;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    bind(skyProg, quad, 2);
    let u = skyProg.u;
    gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uC1, cur.c1); gl.uniform3fv(u.uC2, cur.c2); gl.uniform3fv(u.uC3, cur.c3);
    gl.uniform2f(u.uOrb, cur.orb[0], cur.orb[1]); gl.uniform2f(u.uCam, cam[0], cam[1]);
    gl.uniform1f(u.uMoon, cur.moon); gl.uniform1f(u.uPhase, cur.moonPhase); gl.uniform1f(u.uCloud, cur.cloud);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND);
    if (cur.stars > 0.01) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      bind(starProg, starBuf, 4); u = starProg.u;
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uAlpha, cur.stars * (1 - cur.cloud * 0.5)); gl.uniform1f(u.uTravel, travel); gl.uniform2f(u.uCam, cam[0], cam[1]);
      gl.drawArrays(gl.POINTS, 0, STARS);
    }
    if (cur.precip > 0.01) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      bind(fallProg, fallBuf, 4); u = fallProg.u;
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uAlpha, cur.precip); gl.uniform1f(u.uKind, cur.kind); gl.uniform2f(u.uCam, cam[0], cam[1]);
      gl.drawArrays(gl.POINTS, 0, FALL);
    }
  };
  requestAnimationFrame(frame);
})();
