const T = THREE,
  $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(62, 1, 0.2, 6400);
const renderer = new T.WebGLRenderer({ canvas: $("world"), antialias: false });
const ctx = $("hud").getContext("2d");
const { sin, cos, PI, abs, max, min } = Math,
  tau = PI * 2;
const vec = (...args) => new T.Vector3(...args);
const clamp = (v, a, b) => min(b, max(a, v));
const ease = (v, target, k, dt) => v + (target - v) * (1 - Math.exp(-k * dt));
let seed = 439;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function resize() {
  const scale = min(0.8, 1050 / innerWidth, 700 / innerHeight);
  renderer.setSize(innerWidth * scale, innerHeight * scale, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  ctx.canvas.width = innerWidth;
  ctx.canvas.height = innerHeight;
}
onresize = resize;
resize();
scene.fog = new T.Fog(0xffd3b3, 280, 2550);
scene.add(new T.HemisphereLight(0xffeee1, 0xa699d6, 1.65));
const sun = new T.DirectionalLight(0xffe2ae, 2.15);
sun.position.set(-600, 390, -900);
scene.add(sun);
const time = { value: 0 };
const sky = new T.Mesh(
  new T.SphereGeometry(4700, 40, 24),
  new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: { time },
    vertexShader: `varying vec3 ray;
void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
uniform float time;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.23);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 vec3 d=normalize(ray);
 float dist=distance(d,normalize(vec3(-.49,.215,-1.)));
 vec3 col=mix(vec3(1.,.84,.69),vec3(.73,.55,.73),smoothstep(.01,.4,d.y));
 col=mix(col,vec3(.12,.21,.46),smoothstep(.3,.95,d.y));
 col+=vec3(.34,.22,.075)*exp(-dist*4.);
 if(dist<.077)col=vec3(1.,1.,.91);
 if(d.y>.02){
 vec2 uv=d.xz/(d.y+.015)*vec2(1.3,3.)+time*.015;
 float v=noise(uv)*.56+noise(uv*2.7)*.27+noise(uv*7.)*.12+noise(uv*19.)*.05;
 float a=smoothstep(.51,.56,v)*smoothstep(.025,.16,d.y);
 col=mix(col,mix(vec3(1.,.82,.73),vec3(.47,.43,.63),floor(smoothstep(.53,.8,v)*6.)/6.),a*.88);
 }
 gl_FragColor=vec4(col,1.);
}`,
  }),
);
sky.renderOrder = -2;
scene.add(sky);
// Periodic terrain keeps the coastline continuous across tile boundaries.
const size = 4800,
  divisions = 320;
function height(x, z) {
  const u = (x * tau) / size,
    v = (z * tau) / size;
  const ridge = abs(sin(u + 0.36 * sin(3 * v) + 0.1 * sin(7 * v)));
  const detail =
    sin(7 * u + 3 * v) * cos(5 * v - u) * 44 +
    sin(16 * u - 9 * v) * cos(12 * v) * 20 +
    sin(35 * u + 19 * v) * cos(27 * v) * 10 +
    sin(69 * u - 57 * v) * 4;
  return (
    -68 + ridge * (195 + 105 * cos(4 * v + u) + 60 * sin(6 * u + v)) + detail
  );
}
const land = new T.PlaneGeometry(size, size, divisions, divisions).rotateX(
  -PI / 2,
);
const vertices = land.attributes.position,
  colors = [],
  depth = [];
for (let i = 0; i < vertices.count; i++) {
  const x = vertices.getX(i),
    z = vertices.getZ(i),
    h = height(x, z);
  vertices.setY(i, h);
  depth.push(h);
  const color = new T.Color(
    h < 6
      ? 0xffd396
      : h < 100
        ? 0x94a24d
        : h < 158
          ? 0x78874f
          : h < 235
            ? 0x786374
            : 0xb6a3a1,
  );
  color.multiplyScalar(
    0.68 + random() * 0.36 + 0.13 * sin(x * 0.05 + z * 0.07),
  );
  colors.push(...color.toArray());
}
land.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
land.computeVertexNormals();
const tile = new T.Group();
tile.add(
  new T.Mesh(
    land,
    new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  ),
);
const ocean = new T.PlaneGeometry(size, size, divisions, divisions).rotateX(
  -PI / 2,
);
ocean.setAttribute("shore", new T.Float32BufferAttribute(depth, 1));
tile.add(
  new T.Mesh(
    ocean,
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `attribute float shore;
varying float h;varying vec3 p;
void main(){h=shore;p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying float h;varying vec3 p;uniform float time;
void main(){
 vec3 eye=p-cameraPosition;
 float f=sin(p.x*.33+sin(p.z*.17+time)*1.8)+sin(p.z*1.25+time*2.)+sin(p.z*.69+p.x*.11-time);
 float glint=pow(max(0.,dot(normalize(eye.xz),normalize(vec2(-.49,-1.)))),60.);
 vec3 col=mix(vec3(.11,.24,.45),vec3(.19,.81,.81),exp(min(0.,h*.057)));
 col+=.025*floor(f*1.8)+glint*vec3(.5,.32,.2);
 if(f>2.89-glint*1.95||h>-1.8+f*.6)col=vec3(1.,.95,.81);
 gl_FragColor=vec4(mix(col,vec3(1.,.827,.7),smoothstep(280.,2550.,length(eye))),1.);
}`,
    }),
  ),
);
const treeCount = 21000;
const trees = new T.InstancedMesh(
  new T.IcosahedronGeometry(1, 0),
  new T.MeshLambertMaterial({ flatShading: true }),
  treeCount,
);
const dummy = new T.Object3D();
let count = 0;
for (let i = 0; i < 100000 && count < treeCount; i++) {
  const x = (random() - 0.5) * size,
    z = (random() - 0.5) * size,
    h = height(x, z);
  if (h < 8 || h > 155 || sin(x * 0.023 + z * 0.014) + cos(z * 0.026) < -0.76)
    continue;
  const r = 6 + random() * 10;
  dummy.position.set(x, h + r * 0.45, z);
  dummy.scale.set(r, r * (1 + random() * 0.8), r);
  dummy.rotation.y = random() * 6;
  dummy.updateMatrix();
  trees.setMatrixAt(count, dummy.matrix);
  const value = sin(x * 0.025) + cos(z * 0.019) + random();
  trees.setColorAt(
    count++,
    new T.Color(
      value < -0.5
        ? 0x344c48
        : value < 0.25
          ? 0x943749
          : value < 1.3
            ? 0xde5524
            : 0xffaa29,
    ).multiplyScalar(0.6 + random() * 0.45),
  );
}
trees.count = count;
tile.add(trees);
const tiles = Array.from({ length: 4 }, () => {
  const group = tile.clone();
  scene.add(group);
  return group;
});
const ship = new T.Group(),
  cube = new T.BoxGeometry();
scene.add(ship);
const navy = 0x092555,
  blue = 0x1463ac,
  ice = 0x98e8ff,
  gold = 0xffb332;
function block(x, y, z, w, h, d, color, lit = true) {
  const mat = lit
    ? new T.MeshStandardMaterial({ color })
    : new T.MeshBasicMaterial({ color });
  const mesh = new T.Mesh(cube, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  ship.add(mesh);
  return mesh;
}
block(0, 0, 0, 2.8, 1.45, 8, navy);
block(0, 0.71, -0.8, 2.3, 0.45, 7.5, blue);
block(0, 0.98, -1, 1.85, 0.22, 7.1, ice);
block(0, 0.14, -4.7, 1.65, 1.1, 2, blue);
block(0, 0.2, -5.95, 0.88, 0.72, 1, gold);
block(0, 1.18, -1.6, 1.5, 0.75, 2.8, navy);
block(0, 1.59, -1.65, 1.18, 0.16, 2.1, 0x55bade);
const flames = [];
for (const sign of [-1, 1]) {
  for (let j = 0; j < 12; j++) {
    const x = sign * (1.37 + j * 0.57),
      z = j * 0.42;
    block(x, 0, z, 0.59, 0.44, 5.4 - j * 0.34, navy);
    block(x, 0.25, z - 0.24, 0.59, 0.11, 4.6 - j * 0.32, j === 9 ? gold : blue);
    block(x, 0.32, z - 2.47 + j * 0.17, 0.59, 0.1, 0.42, ice);
  }
  block(sign * 7.7, 0.26, 4.5, 0.27, 0.48, 2.7, gold);
  block(sign * 1.55, 0.32, 2.25, 1.7, 1.8, 5.6, navy);
  block(sign * 1.55, 1.24, 2, 1.6, 0.16, 5, ice);
  for (let j = 0; j < 5; j++)
    block(
      sign * (1.8 + j * 0.2),
      1.4 + j * 0.46,
      3.1 + j * 0.32,
      0.33,
      0.5,
      3.2 - j * 0.42,
      j === 4 ? gold : blue,
    );
  block(sign * 1.55, 0.32, 5.1, 1.37, 1.4, 0.36, 0x522736);
  block(sign * 1.55, 0.32, 5.32, 1.12, 1.12, 0.15, 0xff6429, false);
  block(sign * 1.55, 0.32, 5.42, 0.88, 0.88, 0.15, 0xffef95, false);
  for (let j = 0; j < 5; j++) {
    const r = 0.76 - j * 0.135;
    flames.push(
      block(
        sign * 1.55,
        0.32,
        5.5,
        r,
        r,
        1,
        j < 2 ? 0xfff9c0 : j < 4 ? 0xffac38 : 0xff5933,
        false,
      ),
    );
  }
}
const trails = [-7.7, 7.7, -1.55, 1.55].map((offset) => {
  const geometry = new T.BufferGeometry(),
    points = new Float32Array(96 * 6);
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  const indices = [];
  for (let i = 0; i < 190; i++) indices.push(i, i + 1, i + 2);
  geometry.setIndex(indices);
  const ribbon = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      color: 0xfff5df,
      transparent: true,
      opacity: abs(offset) > 2 ? 0.68 : 0.24,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  ribbon.frustumCulled = false;
  scene.add(ribbon);
  return { offset, ribbon, history: [] };
});
function updateTrails() {
  for (const { offset, ribbon, history } of trails) {
    const wing = abs(offset) > 2;
    const tip = ship.localToWorld(vec(offset, 0.3, wing ? 5.7 : 5.5));
    if (!history.length || tip.distanceTo(history[0]) > 2.2)
      history.unshift(tip);
    if (history.length > 96) history.pop();
    const position = ribbon.geometry.attributes.position;
    for (let i = 0; i < 96; i++) {
      const p = history[min(i, history.length - 1)];
      const width = (wing ? 0.095 : 0.46 + boost * 0.46) * (1 - i / 96);
      position.setXYZ(i * 2, p.x, p.y - width, p.z);
      position.setXYZ(i * 2 + 1, p.x, p.y + width, p.z);
    }
    position.needsUpdate = true;
  }
}
const route = Array.from({ length: 8 }, (_, i) => {
  const z = 380 - i * 440,
    x = i === 0 ? 0 : 210 * sin(i * 1.3);
  return vec(x, max(112 + 35 * cos(i * 1.1), height(x, z) + 88), z);
});
const rings = route.map((p, i) => {
  const mesh = new T.Mesh(
    new T.TorusGeometry(45, 1.7, 6, 48),
    new T.MeshBasicMaterial({ color: 0xffbf36 }),
  );
  mesh.position.copy(p);
  mesh.lookAt(route[i + 1] || p.clone().add(vec(0, 0, -1)));
  scene.add(mesh);
  return mesh;
});
let mode = "ready",
  cockpit = false,
  score = 0,
  heading = 0,
  pitch = 0,
  bank = 0,
  roll = 0,
  speed = 112,
  boost = 0,
  clock = 0,
  follow = 0,
  tilt = 0,
  last = 0;
const position = vec(0, 147, 820),
  keys = new Set(),
  touch = new Map();
let audio, gain, engine;
$("sound").onclick = () => {
  if (!audio) {
    audio = new AudioContext();
    engine = audio.createOscillator();
    gain = audio.createGain();
    engine.type = "triangle";
    engine.connect(gain).connect(audio.destination);
    gain.gain.value = 0;
    engine.start();
  }
  audio.resume();
  const enabled = $("sound").textContent.includes("OFF");
  $("sound").textContent = enabled ? "음향 ON" : "음향 OFF";
  gain.gain.setTargetAtTime(enabled ? 0.07 : 0, audio.currentTime, 0.05);
};
function start() {
  if (mode !== "pause") {
    score = heading = pitch = bank = roll = boost = follow = tilt = 0;
    speed = 112;
    position.set(0, 147, 820);
    trails.forEach((t) => (t.history.length = 0));
  }
  mode = "fly";
  $("menu").hidden = true;
  $("pause").hidden = false;
}
function stop(state, text) {
  mode = state;
  keys.clear();
  touch.clear();
  $("menu").hidden = false;
  $("pause").hidden = true;
  $("message").textContent = text;
  $("start").textContent = state === "pause" ? "▶　비행 계속" : "↻　다시 비행";
}
function pause() {
  if (mode === "fly") stop("pause", "비행 일시정지");
  else if (mode === "pause") start();
}
function toggle() {
  cockpit = !cockpit;
  $("view").textContent = cockpit ? "후방 시점" : "조종석";
}
$("start").onclick = start;
$("pause").onclick = pause;
$("view").onclick = toggle;
onkeydown = (e) => {
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "KeyP") pause();
  if (e.code === "KeyC") toggle();
  if (e.code === "Enter" && mode !== "fly") {
    e.preventDefault();
    start();
  }
};
onkeyup = (e) => keys.delete(e.code);
onblur = () => {
  keys.clear();
  touch.clear();
  if (mode === "fly") pause();
};
const world = $("world");
world.onpointerdown = (e) => {
  world.setPointerCapture(e.pointerId);
  touch.set(e.pointerId, { x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
};
world.onpointermove = (e) => {
  const p = touch.get(e.pointerId);
  if (p) {
    p.dx = clamp((e.clientX - p.x) / 75, -1, 1);
    p.dy = clamp((p.y - e.clientY) / 75, -1, 1);
  }
};
world.onpointercancel = world.onpointerup = (e) => touch.delete(e.pointerId);
const down = (...codes) => Number(codes.some((code) => keys.has(code)));
function fly(dt) {
  const drag = touch.values().next().value;
  const turn =
    drag?.dx ?? down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
  const climb = drag?.dy ?? down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
  boost = ease(boost, keys.has("Space") || touch.size > 1 ? 1 : 0, 3, dt);
  speed = ease(speed, 112 + 110 * boost - 25 * sin(pitch), 2, dt);
  bank = ease(bank, -turn * 1.15, 4.6, dt);
  roll += (down("KeyQ") - down("KeyE")) * dt * 3.8;
  if (!down("KeyQ", "KeyE"))
    roll = ease(Math.atan2(sin(roll), cos(roll)), 0, 5, dt);
  heading += (sin(bank) * dt * 1.06 * 112) / speed;
  pitch = clamp(pitch + climb * 1.06 * dt, -1.35, 1.35);
  if (!climb) pitch = ease(pitch, 0, 2.6, dt);
  const distance = speed * dt;
  position.x -= sin(heading) * cos(pitch) * distance;
  position.z -= cos(heading) * cos(pitch) * distance;
  position.y += sin(pitch) * distance;
  if (position.y > 1500) position.y = 1500;
  if (
    position.distanceTo(route[score]) < 44 &&
    abs(
      position
        .clone()
        .sub(route[score])
        .dot(rings[score].getWorldDirection(vec())),
    ) < 5
  ) {
    score++;
    if (score === 8) stop("end", "임무 완료 · 신호 링 8개 통과");
  }
  if (position.y < max(0, height(position.x, position.z)) + 2)
    stop("end", "충돌 · 신호 링 " + score + " / 8 통과");
}
function instruments() {
  const w = innerWidth,
    h = innerHeight,
    c = ctx;
  c.clearRect(0, 0, w, h);
  c.font = "bold 13px monospace";
  c.textAlign = "left";
  c.fillStyle = "#12192bbb";
  c.fillRect(12, 16, 300, 32);
  c.fillStyle = "#fff7dc";
  c.fillText(
    "◇ " +
      score +
      "/8   " +
      Math.round(speed * 3.6) +
      " KM/H   ALT " +
      Math.round(position.y) +
      " M",
    24,
    37,
  );
  if (mode === "fly") {
    const target = route[score].clone().project(camera);
    const behind = target.z > 1;
    const x = behind
      ? target.x > 0
        ? 51
        : w - 51
      : clamp(((target.x + 1) * w) / 2, 51, w - 51);
    const y = behind ? h / 2 : clamp(((1 - target.y) * h) / 2, 75, h * 0.75);
    c.fillStyle = "#ffdc76";
    c.textAlign = "center";
    c.shadowColor = "#151222";
    c.shadowBlur = 4;
    c.fillText(
      (behind ? (x < w / 2 ? "↶ " : "↷ ") : "◇ ") +
        Math.round(position.distanceTo(route[score])) +
        " m",
      x,
      y - 17,
    );
    c.shadowBlur = 0;
  }
  if (!cockpit) return;
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(bank + roll);
  c.strokeStyle = "#baffd3";
  c.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) {
    const y = (pitch - (i * PI) / 18) * h * 0.76;
    if (abs(y) > h * 0.22) continue;
    for (const sign of [-1, 1]) {
      c.beginPath();
      c.moveTo(sign * 22, y);
      c.lineTo(sign * (i ? 46 : 72), y);
      c.stroke();
    }
  }
  c.restore();
  c.lineWidth = 1.5;
  c.strokeStyle = "#d5ffd3";
  c.beginPath();
  c.arc(w / 2, h / 2, 6, 0, tau);
  c.stroke();
  c.lineWidth = 14;
  c.strokeStyle = "#242538";
  c.beginPath();
  c.ellipse(w / 2, h * 0.83, w * 0.48, h * 0.96, 0, PI, 2 * PI);
  c.stroke();
  c.fillStyle = "#17192a";
  c.beginPath();
  c.moveTo(0, h * 0.82);
  c.lineTo(w * 0.25, h * 0.74);
  c.lineTo(w * 0.75, h * 0.74);
  c.lineTo(w, h * 0.82);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.fill();
  const r = min(w * 0.075, h * 0.083);
  if (w > 14 * r) {
    c.save();
    c.translate(w / 2 - 5.9 * r, h * 0.855);
    c.fillStyle = "#101726";
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.strokeStyle = "#556174";
    c.lineWidth = 2;
    c.strokeRect(-r, -r, 2 * r, 2 * r);
    c.beginPath();
    c.rect(-r, -r, 2 * r, 2 * r);
    c.clip();
    c.rotate(heading);
    c.scale(r / 950, r / 950);
    c.strokeStyle = "#e29843";
    c.lineWidth = 14;
    c.beginPath();
    route.forEach((p) => c.lineTo(p.x - position.x, p.z - position.z));
    c.stroke();
    route.forEach((p, i) => {
      c.fillStyle = i === score ? "#fff9b1" : "#be773d";
      c.fillRect(p.x - position.x - 37, p.z - position.z - 37, 74, 74);
    });
    c.rotate(-heading);
    c.fillStyle = "#83f6df";
    c.beginPath();
    c.moveTo(0, -115);
    c.lineTo(75, 80);
    c.lineTo(-75, 80);
    c.fill();
    c.restore();
    c.save();
    c.translate(w / 2 + 5.9 * r, h * 0.855);
    c.fillStyle = "#101726";
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.font = "bold " + r * 0.22 + "px monospace";
    c.textAlign = "center";
    c.fillStyle = "#f9dea3";
    c.fillText("AGL", 0, -r * 0.52);
    c.fillText(
      Math.round(position.y - max(0, height(position.x, position.z))) + " M",
      0,
      -r * 0.18,
    );
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i < 6 + boost * 6 ? "#77e8b6" : "#36435b";
      c.fillRect((i - 6) * r * 0.13, r * 0.24, r * 0.09, r * 0.38);
    }
    c.restore();
  }
  const gauges = [
    ["KM/H", speed * 3.6, 850],
    ["ALT", position.y, 1500],
    ["HDG", ((((-heading * 180) / PI) % 360) + 360) % 360, 360],
    ["THR", 50 + boost * 50, 100],
  ];
  gauges.forEach(([name, value, limit], i) => {
    c.save();
    c.translate(w / 2 + (i - 1.5) * 2.4 * r, h * 0.855);
    c.fillStyle = "#080e1d";
    c.strokeStyle = "#626678";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.fill();
    c.stroke();
    c.fillStyle = "#eeebdc";
    c.textAlign = "center";
    c.font = "bold " + max(10, r * 0.24) + "px monospace";
    c.fillText(name, 0, -r * 0.29);
    c.fillText(Math.round(value), 0, r * 0.5);
    c.rotate(-2.4);
    for (let k = 0; k <= 24; k++) {
      c.fillRect(-1, -r * 0.9, 2, k % 4 ? 3 : 7);
      c.rotate(0.2);
    }
    c.rotate(-5 + (4.8 * value) / limit);
    c.fillStyle = "#ffb65c";
    c.fillRect(-1.5, -r * 0.74, 3, r * 0.83);
    c.restore();
  });
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = min(0.06, (now - last) / 1000);
  last = now;
  if (mode !== "pause" && mode !== "end") {
    clock += dt;
    time.value = clock;
    if (mode === "ready") {
      position.set(
        0,
        156 + 16 * sin(clock * 0.6),
        820 - 100 * sin(clock * 0.35),
      );
      bank = 0.28 * sin(clock * 0.72) - 0.24;
      heading = 0.1 * sin(clock * 0.42);
      pitch = 0.025 * cos(clock * 0.6);
    } else {
      const steps = Math.ceil(dt * 120);
      for (let i = 0; i < steps && mode === "fly"; i++) fly(dt / steps);
    }
    follow = ease(follow, heading, 8, dt);
    tilt = ease(tilt, pitch, 8, dt);
    if (engine) engine.frequency.value = 38 + speed * 0.29;
  }
  ship.position.copy(position);
  ship.rotation.set(pitch, heading, bank + roll, "YXZ");
  ship.visible = !cockpit;
  flames.forEach((f, i) => {
    const length = (0.62 + boost * 1.26) * (1 + 0.1 * sin(clock * 65 + i));
    f.position.z = 5.5 + ((i % 5) + 0.5) * length;
    f.scale.z = length * 1.2;
  });
  if (mode === "fly") updateTrails();
  for (const trail of trails) trail.ribbon.visible = mode !== "ready";
  camera.fov = (innerWidth < 650 ? 79 : 60) + boost * 14;
  camera.updateProjectionMatrix();
  if (cockpit) {
    camera.position.copy(position);
    camera.rotation.copy(ship.rotation);
  } else {
    const distance = innerWidth < 650 ? 39 : 28;
    camera.rotation.set(tilt - 0.16, follow, bank * 0.29, "YXZ");
    camera.position
      .copy(position)
      .add(vec(0, 2.8, distance).applyQuaternion(camera.quaternion));
  }
  if (!cockpit) {
    const floor = max(0, height(camera.position.x, camera.position.z)) + 4;
    if (camera.position.y < floor) {
      camera.position.y = floor;
      camera.lookAt(position);
    }
  }
  sky.position.copy(camera.position);
  tiles.forEach((tile, i) => {
    const x = Math.floor(position.x / size) + (i % 2),
      z = Math.floor(position.z / size) + Math.floor(i / 2);
    tile.position.set(x * size, 0, z * size);
  });
  rings.forEach((ring, i) => (ring.visible = i >= score && i <= score + 1));
  renderer.render(scene, camera);
  instruments();
}
requestAnimationFrame(frame);
