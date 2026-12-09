(() => {
  'use strict';

  // A trefoil sleeve assembled from individual round silver wires.
  const TAU = Math.PI * 2;
  const ringCount = 176;
  const ringSteps = 60;
  const wireSides = 6;

  function center(t) {
    const radius = 1.45 + 0.7 * Math.cos(3 * t);
    return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), 0.91 * Math.sin(3 * t)];
  }

  function unit(v) {
    const length = Math.hypot(...v);
    return v.map(value => value / length);
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  function buildSleeve() {
    const vertices = new Float32Array(ringCount * ringSteps * wireSides * 7);
    const indices = new Uint16Array(ringCount * ringSteps * wireSides * 6);
    let vertexCursor = 0;
    let indexCursor = 0;

    // Sample the centreline by arc length so the pitch stays constant through bends.
    const sampleCount = 1536;
    const distances = [0];
    let last = center(0);
    for (let i = 1; i <= sampleCount; i++) {
      const next = center(TAU * i / sampleCount);
      distances.push(distances[i - 1] + Math.hypot(...next.map((v, axis) => v - last[axis])));
      last = next;
    }

    let sample = 1;
    for (let ring = 0; ring < ringCount; ring++) {
      const distance = distances[sampleCount] * ring / ringCount;
      while (distances[sample] < distance) sample++;
      const fraction = (distance - distances[sample - 1]) / (distances[sample] - distances[sample - 1]);
      const t = TAU * (sample - 1 + fraction) / sampleCount;
      const origin = center(t);
      const ahead = center(t + 0.001);
      const behind = center(t - 0.001);
      const tangent = unit(ahead.map((v, i) => v - behind[i]));
      const side = unit(cross(tangent, [0, 0, 1]));
      const up = cross(side, tangent);
      const radius = 0.435 + 0.07 * Math.cos(3 * t - 0.8);

      for (let j = 0; j < ringSteps; j++) {
        const around = TAU * j / ringSteps;
        const outward = side.map((v, k) => v * Math.cos(around) + up[k] * Math.sin(around));
        const at = origin.map((v, k) => v + radius * outward[k]);
        for (let k = 0; k < wireSides; k++) {
          const angle = TAU * k / wireSides;
          const normal = outward.map((v, axis) => v * Math.cos(angle) + tangent[axis] * Math.sin(angle));
          const position = at.map((v, axis) => v + 0.028 * normal[axis]);
          // The inside of the sleeve receives less light from the studio.
          const exposure = 0.7 + 0.3 * Math.cos(angle);
          vertices.set([...position, ...normal, exposure], vertexCursor);
          vertexCursor += 7;
          const base = ring * ringSteps * wireSides;
          const next = ((j + 1) % ringSteps) * wireSides;
          const other = (k + 1) % wireSides;
          const a = base + j * wireSides + k;
          const b = base + next + k;
          const c = base + next + other;
          const d = base + j * wireSides + other;
          indices.set([a,b,c,a,c,d], indexCursor);
          indexCursor += 6;
        }
      }
    }
    return {vertices, indices};
  }

  function rotation(x, y, z) {
    const sx = Math.sin(x), cx = Math.cos(x);
    const sy = Math.sin(y), cy = Math.cos(y);
    const sz = Math.sin(z), cz = Math.cos(z);
    return [
      cz * cy, sz * cy, -sy,
      cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx,
      cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx
    ];
  }

  const vertexShader = `
    attribute vec3 position, normal;
    attribute float exposure;
    uniform mat3 rotation;
    uniform vec2 scale;
    varying vec3 vNormal, vPoint;
    varying float vExposure;
    void main() {
      vPoint = rotation * position;
      vNormal = rotation * normal;
      vExposure = exposure;
      gl_Position = vec4(vPoint.xy * scale / (1.0 - 0.045 * vPoint.z), -vPoint.z * 0.15, 1.0);
    }`;

  const fragmentShader = `
    precision mediump float;
    varying vec3 vNormal, vPoint;
    varying float vExposure;
    void main() {
      vec3 n = normalize(vNormal);
      vec3 r = reflect(vec3(0.,0.,-1.), n);
      float broad = max(0., dot(n, vec3(-0.50, 0.69, 0.52)));
      float glint = pow(max(0., dot(r, vec3(-0.61, 0.69, 0.39))), 7.);
      float box = smoothstep(0.13, 0.79, r.y) * (1. - smoothstep(0.18, 0.73, abs(r.x + 0.22)));
      float edge = pow(max(0., dot(r, vec3(0.84, -0.18, 0.51))), 5.);
      float light = 0.18 + 0.44*broad + 0.52*glint + 0.42*box + 0.39*edge;
      float depth = clamp(0.83 + vPoint.z * 0.135, 0.48, 1.08);
      float metal = clamp(light * depth * vExposure, 0., 1.);
      gl_FragColor = vec4(metal*0.98, metal*0.99, metal, 1.);
    }`;

  const frame = document.querySelector('.sculpture');
  const canvas = frame?.querySelector('canvas');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', {alpha: true, antialias: true, powerPreference: 'low-power'});
  if (!gl) return;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexShader);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentShader);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const mesh = buildSleeve();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [['position', 3, 0], ['normal', 3, 12], ['exposure', 1, 24]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset);
  }
  const uRotation = gl.getUniformLocation(program, 'rotation');
  const uScale = gl.getUniformLocation(program, 'scale');
  const indexCount = mesh.indices.length;
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let moving = document.documentElement.dataset.motion === 'playing' || (!media.matches && document.documentElement.dataset.motion !== 'paused');
  let visible = true;
  let clock = 0;
  let previousTime = 0;
  let request = 0;
  let aimX = 0, aimY = 0, tiltX = 0, tiltY = 0;

  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const small = Math.min(canvas.width, canvas.height);
    gl.uniform2f(uScale, small / (2.78 * canvas.width), small / (2.78 * canvas.height));
    const turn = rotation(0.54 + 0.22*Math.sin(clock*0.20) + tiltY,
      -0.44 + 0.58*Math.sin(clock*0.15) + tiltX, -0.27 + 0.12*Math.sin(clock*0.13));
    gl.uniformMatrix3fv(uRotation, false, turn);
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 1.6, 1140 / Math.max(1, box.width, box.height));
    canvas.width = Math.max(1, Math.round(box.width * density));
    canvas.height = Math.max(1, Math.round(box.height * density));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
    if (box.width && box.height) {
      const poster = frame.querySelector('img');
      if (poster) poster.style.visibility = 'hidden';
    }
  }

  function animate(now) {
    request = requestAnimationFrame(animate);
    if (!previousTime) previousTime = now;
    const delta = now - previousTime;
    if (delta < 1000 / 30 - 1) return;
    previousTime = now;
    clock += Math.min(delta, 100) / 1000;
    tiltX += (aimX - tiltX) * 0.08;
    tiltY += (aimY - tiltY) * 0.08;
    draw();
  }

  function schedule() {
    cancelAnimationFrame(request);
    previousTime = 0;
    if (moving && visible && !document.hidden) request = requestAnimationFrame(animate);
  }

  function setMotion(value) {
    moving = value;
    if (!moving) {
      aimX = aimY = tiltX = tiltY = 0;
      draw();
    }
    schedule();
  }

  frame.addEventListener('pointermove', event => {
    if (!moving || event.pointerType === 'touch') return;
    const bounds = frame.getBoundingClientRect();
    aimX = 0.22 * ((event.clientX - bounds.left) / bounds.width - 0.5);
    aimY = 0.18 * ((event.clientY - bounds.top) / bounds.height - 0.5);
  });
  frame.addEventListener('pointerleave', () => { aimX = aimY = 0; });
  document.addEventListener('portfolio-motion', event => setMotion(Boolean(event.detail)));
  document.addEventListener('visibilitychange', schedule);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(frame);
  canvas.addEventListener('webglcontextlost', () => {
    moving = false;
    schedule();
    const poster = frame.querySelector('img');
    if (poster) poster.style.visibility = 'visible';
    if (motionControl) motionControl.hidden = true;
    delete frame.dataset.ready;
  });
  resize();
  frame.dataset.ready = 'true';
  const motionControl = document.getElementById('motion');
  if (motionControl) motionControl.hidden = false;
  schedule();
})();
