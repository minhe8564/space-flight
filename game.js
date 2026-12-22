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
scene.fog = new T.Fog(0x080e26, 500, 2300);
scene.add(new T.HemisphereLight(0xddeaff, 0x9786e8, 1.65));
const sun = new T.DirectionalLight(0xffe2ae, 2.15);
sun.position.set(-600, 390, -900);
scene.add(sun);
const time = { value: 0 };
const sky = new T.Mesh(
  new T.SphereGeometry(4700, 40, 24),
  new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: {
      time,
      solar: { value: new T.TextureLoader().load("textures/sun.jpg") },
    },
    vertexShader: `varying vec3 ray;
void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
uniform float time;
uniform sampler2D solar;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.23);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 vec3 d=normalize(ray);

 vec2 uv=vec2(atan(d.x,-d.z),asin(d.y));
 float clouds=0.;
 vec2 p=d.xy*3.7+d.z*1.3;
 for(int i=0;i<6;i++){
   clouds+=(noise(p)-.5)*exp2(-float(i)*.73);
   p=mat2(1.8,1.1,-1.1,1.8)*p+4.;
 }
 float band=exp(-4.*abs(d.y-.39*d.x+.17+clouds*.36));
 vec3 col=vec3(.012,.019,.065)+mix(vec3(.07,.32,.59),vec3(.55,.13,.49),smoothstep(-.6,.6,d.x))*band*max(.04,.62+clouds);
 for(int i=0;i<3;i++){
   vec2 cell=uv*(95.+float(i)*123.);
   float seed=hash(floor(cell));
   float star=length(fract(cell)-.5);
   if(seed>.961)col+=vec3(.85,.91,1.)*(1.-smoothstep(.015,.17,star))*(.8+.2*sin(time*2.+seed*712.));
 }

 vec3 axis=normalize(vec3(-.26,.225,-1.));
 float radius=distance(d,axis);
 float plume=noise(d.xy*38.+time*.06)+.35*noise(d.xy*92.-time*.04);
 float corona=exp(-max(radius-.089,0.)*(12.+9.*plume));
 col+=vec3(1.,.45,.13)*(corona*(.46+plume)+.22*exp(-2.2*radius));
 col+=vec3(.9,.49,.25)*exp(-abs(d.y-axis.y)*125.-radius*3.);
 if(radius<.09){
   vec2 coord=(d.xy-axis.xy)/.09;
   vec3 n=normalize(vec3(coord,sqrt(max(0.,1.-dot(coord,coord)))));
   vec2 uvSun=vec2(.5+atan(n.x,n.z)/6.283+time*.002,.5+asin(n.y)/3.142);
   col=vec3(1.,.56,.15)+texture2D(solar,uvSun).rgb*vec3(.42,.75,.82)+.26*n.z;
 }
 gl_FragColor=vec4(col,1.);
}`,
  }),
);
sky.renderOrder = -2;
scene.add(sky);
// A compressed fly-by route. Keep each world outside the playable corridor
// even when the pilot leaves the route and approaches its centre.
const loader = new T.TextureLoader();
const texture = (name) => loader.load("textures/" + name + ".jpg");
const clouds = texture("earth_clouds");
const sphere = new T.SphereGeometry(1, 96, 64);
const planetNames = [
  "수성",
  "금성",
  "지구",
  "화성",
  "목성",
  "토성",
  "천왕성",
  "해왕성",
];
const worlds = [];
function planet(name, x, y, z, radius, tint, tilt, phase) {
  const group = new T.Group();
  group.rotation.z = tilt;
  const material = new T.ShaderMaterial({
    uniforms: {
      surface: { value: texture(name) },
      clouds: { value: clouds },
      time,
      earth: { value: name === "earth_daymap" },
      phase: { value: phase },
      lightDirection: {
        value: vec(x < 0 ? 0.55 : -0.62, 0.52, 0.33).normalize(),
      },
      glow: { value: new T.Color(tint) },
    },
    vertexShader: `
 varying vec3 n, eye;
 varying vec2 tex;
 void main(){
   tex=uv;
   n=mat3(modelMatrix)*normal;
   vec4 world=modelMatrix*vec4(position,1.);
   eye=cameraPosition-world.xyz;
   gl_Position=projectionMatrix*viewMatrix*world;
 }`,
    fragmentShader: `
 varying vec3 n,eye;
 varying vec2 tex;
 uniform sampler2D surface,clouds;
 uniform bool earth;
 uniform float time,phase;
 uniform vec3 glow,lightDirection;
 void main(){
   vec3 normal=normalize(n),view=normalize(eye);
   vec3 light=lightDirection;
   float daylight=dot(normal,light);
   float rim=1.-max(0.,dot(normal,view));
   vec2 coord=vec2(fract(tex.x+phase+time*.002),tex.y);
   vec3 base=texture2D(surface,coord).rgb;
   if(earth){
     float water=smoothstep(.03,.22,base.b-base.r);
     base=mix(base,vec3(.025,.23,.62),water*.63);
     base+=water*pow(max(0.,dot(reflect(-light,normal),view)),45.)*.9;
     float vapor=texture2D(clouds,vec2(fract(coord.x+time*.001),coord.y)).r;
     base=mix(base,vec3(.98,.98,1.),smoothstep(.05,.92,vapor));
   }
   float sunlit=smoothstep(-.15,.38,daylight);
   vec3 color=base*(.09+sunlit*(.68+.55*max(daylight,0.)))+vec3(.012,.018,.06);
   color+=glow*(.7*pow(rim,3.)+pow(rim,10.))*(.16+sunlit);
   gl_FragColor=vec4(color,1.);
 }`,
  });
  group.add(new T.Mesh(sphere, material));
  const halo = new T.Mesh(
    sphere,
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: material.uniforms,
      vertexShader: material.vertexShader,
      fragmentShader: `varying vec3 n,eye;
   uniform vec3 glow,lightDirection;
   void main(){
     vec3 normal=normalize(n);
     float edge=abs(dot(normal,normalize(eye)));
     float light=smoothstep(-.5,.6,dot(normal,lightDirection));
     gl_FragColor=vec4(glow,pow(edge/.47,8.)*(.12+.77*light));
   }`,
    }),
  );
  halo.scale.setScalar(1.13);
  group.add(halo);
  if (name === "saturn" || name === "uranus") {
    const rings = new T.Mesh(
      new T.RingGeometry(1.2, 2.24, 192),
      new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { icy: { value: name === "uranus" } },
        vertexShader: `varying vec3 p;
    void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 p;
    uniform bool icy;
    void main(){
      float r=length(p);
      float opacity=.54+.13*sin(130.*r)+.09*sin(294.*r)+.09*sin(39.*r);
      opacity*=smoothstep(.018,.036,abs(r-1.92))*smoothstep(1.2,1.55,r);
      if(icy)opacity*=.45*step(.68,sin(59.*r));
      gl_FragColor=vec4(icy?vec3(.53,.86,.98):vec3(1.,.85,.69),opacity);
    }`,
      }),
    );
    rings.rotation.x = 0.91;
    group.add(rings);
  }
  scene.add(group);
  worlds.push({ group, center: vec(x, y, z), radius });
}
planet("mercury", -326, 184, 218, 55, 0xada6af, 0.03, 0.1);
planet("venus_atmosphere", 655, -90, -160, 139, 0xffb052, 0.1, 0.55);
planet("earth_daymap", 585, 332, -680, 222, 0x4bbfff, -0.35, 0.18);
planet("moon", 308, 499, -770, 67, 0x9487a4, 0.2, 0.37);
planet("mars", -748, 313, -1060, 123, 0xff7550, -0.4, 0.54);
planet("jupiter", -980, -375, -1630, 420, 0xffc085, 0.12, 0.5);
planet("saturn", 1020, -498, -2100, 306, 0xffda98, 0.44, 0.42);
planet("uranus", -442, 364, -2590, 177, 0x8effff, 1.42, 0.16);
planet("neptune", 746, 172, -3320, 222, 0x487eff, 0.32, 0.33);

const rocks = new T.InstancedMesh(
  new T.IcosahedronGeometry(1, 0),
  new T.MeshLambertMaterial({ flatShading: true, color: 0x95899a, fog: false }),
  1250,
);
const stone = new T.Object3D();
for (let i = 0; i < rocks.count; i++) {
  const x = random() * 4500 - 2250;
  stone.position.set(x, 394 + 0.32 * x + random() * 180, -980 + random() * 450);
  const r = 2 + random() ** 6 * 18;
  stone.scale.set(r, r * (0.5 + random()), r * 0.74);
  stone.rotation.set(random() * tau, random() * tau, random() * tau);
  stone.updateMatrix();
  rocks.setMatrixAt(i, stone.matrix);
}
scene.add(rocks);
function updateWorlds() {
  for (const { group, center, radius } of worlds) {
    const offset = group.position.subVectors(center, camera.position);
    const distance = offset.length();
    // Preserve angular diameter at long range, within the camera far plane.
    const depth = clamp(distance, radius * 2.6, 3600);
    offset.setLength(depth).add(camera.position);
    group.scale.setScalar(radius * min(1, depth / max(distance, 1)));
  }
}

// Local particles supply translational parallax against the distant sky.
const dust = new T.InstancedMesh(
  new T.BoxGeometry(),
  new T.MeshBasicMaterial({ color: 0xc4ddff }),
  1200,
);
dust.frustumCulled = false;
scene.add(dust);
const grains = Array.from({ length: dust.count }, () =>
  vec(random() * 360, random() * 360, random() * 360),
);
const particle = new T.Object3D();
function updateDust() {
  const wrap = (v) => v - 360 * Math.round(v / 360);
  particle.quaternion.copy(ship.quaternion);
  grains.forEach((g, i) => {
    const offset = particle.position.subVectors(g, position);
    offset.set(wrap(offset.x), wrap(offset.y), wrap(offset.z));
    const scale =
      0.085 *
      min(1, offset.length() / 45) *
      clamp((180 - offset.length()) / 45, 0, 1);
    particle.scale.set(scale, scale, scale * (5 + boost * 45));
    offset.add(position);
    particle.updateMatrix();
    dust.setMatrixAt(i, particle.matrix);
  });
  dust.instanceMatrix.needsUpdate = true;
}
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
  return vec(x, 147 + 80 * sin(i * 1.1), z);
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
  mouse = null;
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
  if (/^(Arrow|Key[WASD])/.test(e.code)) mouse = null;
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
let mouse = null;
function axis(value) {
  const travel = clamp((abs(value) - 0.1) / 0.9, 0, 1);
  return Math.sign(value) * travel * (0.65 + 0.35 * travel);
}
const world = $("world");
world.onpointerleave = () => {
  mouse = null;
};
world.onpointerdown = (e) => {
  if (e.pointerType === "mouse") return;
  world.setPointerCapture(e.pointerId);
  touch.set(e.pointerId, { x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
};
world.onpointermove = (e) => {
  if (e.pointerType === "mouse" && mode === "fly") {
    mouse = {
      dx: axis((2 * e.clientX) / innerWidth - 1),
      dy: axis(1 - (2 * e.clientY) / innerHeight),
    };
    return;
  }
  const p = touch.get(e.pointerId);
  if (p) {
    p.dx = clamp((e.clientX - p.x) / 75, -1, 1);
    p.dy = clamp((p.y - e.clientY) / 75, -1, 1);
  }
};
world.onpointercancel = world.onpointerup = (e) => touch.delete(e.pointerId);
const down = (...codes) => Number(codes.some((code) => keys.has(code)));
function fly(dt) {
  const drag = touch.values().next().value ?? mouse;
  const turn =
    drag?.dx ?? down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
  const climb = drag?.dy ?? down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
  boost = ease(boost, keys.has("Space") || touch.size > 1 ? 1 : 0, 3, dt);
  speed = ease(speed, 112 + 110 * boost - 25 * sin(pitch), 2, dt);
  bank = ease(bank, -turn * 0.74, 3.7, dt);
  roll += (down("KeyQ") - down("KeyE")) * dt * 2.2;
  if (!down("KeyQ", "KeyE"))
    roll = ease(Math.atan2(sin(roll), cos(roll)), 0, 5, dt);
  heading += (sin(bank) * dt * 0.87 * 112) / speed;
  if (mouse) pitch = ease(pitch, climb * 0.72, 3.6, dt);
  else if (climb) pitch = clamp(pitch + climb * 0.56 * dt, -1.35, 1.35);
  else pitch = ease(pitch, 0, 2.6, dt);
  const distance = speed * dt;
  position.x -= sin(heading) * cos(pitch) * distance;
  position.z -= cos(heading) * cos(pitch) * distance;
  position.y += sin(pitch) * distance;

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
      "/8  " +
      (planetNames[score] ?? "완료") +
      "  " +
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
    c.fillText("RANGE", 0, -r * 0.52);
    c.fillText(
      Math.round(route[score]?.distanceTo(position) ?? 0) + " M",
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
  sky.position.copy(camera.position);
  updateWorlds();
  updateDust();
  rings.forEach((ring, i) => (ring.visible = i >= score && i <= score + 1));
  renderer.render(scene, camera);
  instruments();
}
requestAnimationFrame(frame);
