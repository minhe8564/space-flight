const T = THREE,
  $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(62, 1, 0.2, 6400);
const renderer = new T.WebGLRenderer({ canvas: $("world"), antialias: true });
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
  const scale = min(
    window.devicePixelRatio || 1,
    2,
    Math.sqrt(3200000 / (innerWidth * innerHeight)),
  );
  renderer.setSize(innerWidth * scale, innerHeight * scale, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const density = min(window.devicePixelRatio || 1, 2);
  ctx.canvas.width = innerWidth * density;
  ctx.canvas.height = innerHeight * density;
  ctx.setTransform(density, 0, 0, density, 0, 0);
}
onresize = resize;
resize();
scene.fog = new T.Fog(0x080e26, 500, 2300);
scene.add(new T.HemisphereLight(0xc2d9ff, 0x504188, 1.36));
const sun = new T.DirectionalLight(0xfff1d6, 2.3);
sun.position.set(-600, 390, -900);
scene.add(sun);
const solarCenter = vec(-4450, 1750, -9800);
const sunAxis = solarCenter.clone().normalize();
const time = { value: 0 };
const sky = new T.Mesh(
  new T.SphereGeometry(4700, 40, 24),
  new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: {
      galaxy: { value: new T.TextureLoader().load("textures/milky_way.jpg") },
      sunAxis: { value: sunAxis },
      solar: { value: new T.TextureLoader().load("textures/sun.jpg") },
    },
    vertexShader: `varying vec3 ray;
void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
uniform sampler2D solar, galaxy;
uniform vec3 sunAxis;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.23);}
void main(){
 vec3 d=normalize(ray);
 vec3 g=normalize(vec3(d.x+.4*d.y,d.y-.4*d.x,d.z));
 vec2 uv=vec2(atan(g.x,-g.z)/6.283+.5,asin(g.y)/3.142+.5);
 vec3 stars=texture2D(galaxy,uv).rgb;

 float air=1.-smoothstep(480.,1800.,cameraPosition.y);
 float horizon=exp(-6.*max(d.y,0.));
 vec3 col=vec3(.012,.022,.074)+stars*vec3(.54,.76,1.2);
 col+=air*(vec3(.036,.061,.16)+vec3(.27,.47,.56)*horizon);
 for(int i=0;i<2;i++){
   vec2 p=uv*vec2(1170.,585.)*(1.+float(i)*.76);
   float id=hash(floor(p));
   if(id>.976){
     float dist=length(fract(p)-.5);
     col+=vec3(.72,.84,1.)*smoothstep(.976,1.,id)*(1.-smoothstep(.015,.25,dist));
   }
 }
 float radius=distance(d,sunAxis);
 float halo=exp(-3.2*radius);
 col+=vec3(.68,.43,.17)*halo*(.48+.52*air);
 col+=vec3(1.,.82,.44)*exp(-14.*radius);
 col+=vec3(1.,.87,.62)*(.23*exp(-90.*radius)+.75*exp(-380.*radius));
 if(radius<.013){
   vec3 side=normalize(cross(sunAxis,vec3(0.,1.,0.)));
   vec2 disk=vec2(dot(d,side),dot(d,cross(side,sunAxis)))/.026+.5;
   col=vec3(1.3,1.24,1.1)*(.83+.17*texture2D(solar,disk).r);
 }
 gl_FragColor=vec4(col,1.);
}`,
  }),
);
sky.renderOrder = -2;
scene.add(sky);
// Recenter the mesh without moving the waves. World coordinates keep
// reflections and shoals anchored as the camera banks and accelerates.
const ocean = new T.Mesh(
  new T.PlaneGeometry(7600, 7600).rotateX(-PI / 2),
  new T.ShaderMaterial({
    uniforms: { time, sunAxis: { value: sunAxis } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
varying vec3 point;
void main(){
  point=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`,
    fragmentShader: `
varying vec3 point;
uniform float time;
uniform vec3 sunAxis;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  vec3 ray=point-cameraPosition;
  float dist=length(ray);
  vec3 d=ray/dist;
  vec2 p=point.xz;
  // Broad, uneven bands of submerged reefs.
  float shelf=noise(p*.0022+4.)+.36*noise(p*.006)+.14*noise(p*.018);
  float shallow=smoothstep(.68,1.22,shelf);
  vec3 water=mix(vec3(.032,.078,.218),vec3(.04,.47,.63),shallow);
  water=mix(water,vec3(.19,.79,.78),smoothstep(.98,1.29,shelf));
  // Cross two swells and filter out ripples smaller than a pixel.
  float t=time;
  float swell=noise(p*vec2(.035,.087)+vec2(.14,-.39)*t);
  vec2 q=mat2(.94,.34,-.34,.94)*p;
  float chop=noise(q*vec2(.086,.21)+vec2(-.27,.63)*t+swell);
  vec2 uv=p*vec2(.16,.64)+vec2(.12,-1.12)*t+chop;
  float detail=1.-smoothstep(.45,2.5,length(fwidth(uv)));
  float ripple=mix(.5,noise(uv),detail);
  if(dist<185.){
    float fine=noise(uv*3.8+vec2(.25,1.9)*t);
    ripple=mix(ripple,fine,.52*(1.-smoothstep(40.,185.,dist)));
  }
  float wave=.41*swell+.34*chop+.25*ripple;
  water+=vec3(.046,.098,.125)*floor((wave-.5)*9.)*.34;
  float grazing=pow(1.-abs(d.y),3.);
  water+=vec3(.14,.19,.29)*grazing;
  // Break the light path into short, irregular silver facets.
  vec3 mirror=reflect(d,vec3(0,1,0));
  vec3 delta=mirror-sunAxis;
  float shine=exp(-15.*dot(delta.xz,delta.xz)-5.*delta.y*delta.y);
  float glitter=.5*chop+.34*ripple+.16*swell;
  float threshold=.86-.35*shine;
  float fleck=smoothstep(threshold,threshold+.045,glitter);
  water+=vec3(.83,.57,.24)*shine*(.16+wave*.44);
  water=mix(water,vec3(1.,.99,.95),fleck);
  float air=1.-smoothstep(480.,1800.,cameraPosition.y);
  float haze=smoothstep(450.,3350.,dist);
  water=mix(water,vec3(.32,.56,.78)+vec3(.39,.24,.075)*sqrt(shine),haze);
  gl_FragColor=vec4(water,air*(1.-smoothstep(2600.,3750.,dist)));
}`,
  }),
);
ocean.renderOrder = -1;
scene.add(ocean);

const loader = new T.TextureLoader();
const texture = (name) => loader.load("textures/" + name + ".jpg");
const nightMap = texture("earth_nightmap");
const clouds = texture("earth_clouds");
const sphere = new T.SphereGeometry(1, 96, 64);
const worlds = [];
function planet(label, name, x, y, z, radius, tint, tilt, phase) {
  const group = new T.Group();
  group.rotation.z = tilt;
  const material = new T.ShaderMaterial({
    uniforms: {
      surface: { value: texture(name) },
      clouds: { value: clouds },
      nightMap: { value: nightMap },
      time,
      earth: { value: name === "earth_daymap" },
      phase: { value: phase },
      lightDirection: {
        value: vec(x < 0 ? 0.55 : -0.62, 0.52, -1.6).normalize(),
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
 uniform sampler2D surface,clouds,nightMap;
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
   vec3 color=base*(.022+sunlit*(.23+.49*max(daylight,0.)))+vec3(.002,.005,.016);
   if(earth){
     float city=texture2D(nightMap,coord).r;
     color=base*vec3(.012,.029,.062)+vec3(.002,.005,.016);
     color+=vec3(.52,.76,1.)*smoothstep(.12,.94,city)*(.94-.55*rim);
     color+=vec3(.02,.12,.29)*pow(rim,4.);
   }
   color+=glow*(.44*pow(rim,3.)+pow(rim,10.))*(.18+.58*sunlit);
   float air=1.-smoothstep(480.,1800.,cameraPosition.y);
   float mist=exp(-6.*max(-view.y,0.));
   color+=air*(vec3(.04,.07,.15)+vec3(.28,.49,.63)*mist);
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
     gl_FragColor=vec4(glow,pow(edge/.47,8.)*(.075+.5*light));
   }`,
    }),
  );
  halo.renderOrder = -2;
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
    rings.renderOrder = -2;
    rings.rotation.x = 0.91;
    group.add(rings);
  }
  scene.add(group);
  worlds.push({
    label,
    group,
    center: vec(x, y, z),
    radius,
    color: "#" + tint.toString(16).padStart(6, "0"),
  });
}
planet("수성", "mercury", -2650, -60, -12800, 165, 0xada6af, 0.03, 0.1);
planet(
  "금성",
  "venus_atmosphere",
  -10600,
  250,
  -4060,
  385,
  0xffb052,
  0.1,
  0.55,
);
planet("지구", "earth_daymap", 3280, 830, -3950, 1380, 0x4bbfff, -0.35, 0.18);
planet("달", "moon", 1180, 1510, -4650, 236, 0x9487a4, 0.2, 0.37);
planet("화성", "mars", -12500, 1250, 3700, 550, 0xff7550, -0.4, 0.54);
planet("목성", "jupiter", 12400, -1150, 2750, 1970, 0xffc085, 0.12, 0.5);
planet("토성", "saturn", -16800, 680, 10600, 1750, 0xffda98, 0.44, 0.42);
planet("천왕성", "uranus", 18600, 1400, -11000, 890, 0x8effff, 1.42, 0.16);
planet("해왕성", "neptune", -31300, 690, -15600, 975, 0x487eff, 0.32, 0.33);

const rocks = new T.InstancedMesh(
  new T.IcosahedronGeometry(1, 0),
  new T.MeshLambertMaterial({ flatShading: true, color: 0x95899a, fog: false }),
  480,
);
const stone = new T.Object3D();
for (let i = 0; i < rocks.count; i++) {
  const x = random() * 6000 - 4900;
  stone.position.set(
    x,
    -540 + 0.25 * x + random() * 460,
    -2400 + random() * 2000,
  );
  const r = 3 + random() ** 9 * 46;
  stone.scale.set(r, r * (0.5 + random()), r * 0.74);
  stone.rotation.set(random() * tau, random() * tau, random() * tau);
  stone.updateMatrix();
  rocks.setMatrixAt(i, stone.matrix);
}
scene.add(rocks);
function updateWorlds() {
  sunAxis.subVectors(solarCenter, camera.position).normalize();
  sun.position.copy(sunAxis);
  for (const { group, center, radius } of worlds) {
    const offset = group.position.subVectors(center, camera.position);
    const distance = offset.length();
    // Preserve angular diameter at long range, within the camera far plane.
    const depth = clamp(distance, radius * 1.16, 3650);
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
const graphite = 0x071a39,
  cobalt = 0x0864c8,
  frost = 0xaff2ff,
  gold = 0xffaa22;
function airframe(parent) {
  const positions = [],
    colors = [];
  function face(color, a, b, c, d) {
    const tint = new T.Color(color);
    for (const point of d ? [a, b, c, a, c, d] : [a, b, c]) {
      positions.push(...point);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  // Cross sections are [longitudinal position, centre height, half width, half height].
  function hull(x, sections, sides = 10) {
    let previous;
    for (const [z, y, w, h, color] of sections) {
      const ring = Array.from({ length: sides }, (_, i) => {
        const angle = (tau * (i + 0.5)) / sides;
        return [x + w * sin(angle), y + h * cos(angle), z];
      });
      if (previous) {
        for (let i = 0; i < sides; i++) {
          const next = (i + 1) % sides;
          face(color, previous[i], ring[i], ring[next], previous[next]);
        }
      }
      previous = ring;
    }
  }
  function foil(side, inner, outer, thickness, color) {
    const [x, y, front, back] = inner,
      [u, v, tip, end] = outer;
    const a = [side * x, y, front],
      b = [side * u, v, tip],
      c = [side * u, v, end],
      d = [side * x, y, back];
    const root = [side * x, y + thickness, front * 0.62 + back * 0.38];
    const edge = [side * u, v + thickness * 0.35, tip * 0.62 + end * 0.38];
    face(color, a, b, edge, root);
    face(color, root, edge, c, d);
    face(graphite, b, c, edge);
    face(graphite, a, d, c, b);
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        flatShading: true,
        roughness: 0.57,
        metalness: 0.08,
      }),
    );
    parent.add(mesh);
  }
  return { hull, foil, finish };
}
// Separate visual bank from the frame used by steering and targeting.
const spacecraft = new T.Group();
ship.add(spacecraft);
const body = airframe(spacecraft);
// Rounded pressure hull, dorsal observation dome and recessed engine bell.
body.hull(
  0,
  [
    [-10, 0, 0, 0],
    [-9.45, 0, 1.3, 1.08, frost],
    [-8, 0.06, 2.18, 1.73, cobalt],
    [-5, 0.08, 2.92, 2.21, cobalt],
    [-4.72, 0.08, 2.96, 2.22, gold],
    [-0.6, 0.08, 3.24, 2.4, cobalt],
    [3, 0, 2.92, 2.18, 0x064196],
    [3.27, 0, 2.9, 2.12, gold],
    [4.12, 0, 2.65, 2, graphite],
    [4.58, 0, 2.47, 1.95, cobalt],
    [5.18, 0, 2.12, 1.88, graphite],
    [5.33, 0, 1.84, 1.76, frost],
    [5.35, 0, 1.62, 1.62, graphite],
    [4.93, 0, 1.41, 1.41, 0x2368a9],
    [4.94, 0, 0, 0, graphite],
  ],
  16,
);
body.hull(
  0,
  [
    [-8, 1.6, 0, 0],
    [-6.7, 1.91, 1.23, 0.79, frost],
    [-4.2, 2.12, 1.58, 1.02, 0x147eb7],
    [-2.6, 2.21, 1.29, 0.93, 0x082856],
    [-2.33, 2.23, 1.24, 0.88, gold],
    [-1.6, 2.23, 0.96, 0.69, frost],
    [2, 2, 0, 0, cobalt],
  ],
  12,
);
const podX = 6.25;
for (const side of [-1, 1]) {
  // Swept armoured pylons connect the independent ion drives.
  body.foil(
    side,
    [1.55, 0.12, -6.5, 3.55],
    [podX, 0.53, -0.7, 5.85],
    1.02,
    cobalt,
  );
  body.foil(
    side,
    [2, 0.87, -5.8, -2.73],
    [podX, 0.69, -0.54, 1.16],
    0.32,
    frost,
  );
  body.foil(side, [2, 0.82, 1.9, 3.8], [podX, 0.64, 4.35, 6], 0.22, graphite);
  body.foil(side, [2, 0.88, 2.38, 2.93], [podX, 0.72, 4.48, 5.05], 0.12, gold);
  body.hull(
    side * podX,
    [
      [-2, 0.62, 0, 0],
      [0.62, 0.64, 0.95, 0.94, frost],
      [2.7, 0.65, 1.08, 1.14, cobalt],
      [4.7, 0.66, 1.04, 1.09, 0x0a448e],
      [5, 0.66, 1.04, 1.08, gold],
      [6.1, 0.68, 0.86, 0.9, graphite],
      [6.35, 0.68, 0.67, 0.68, cobalt],
      [6.36, 0.68, 0, 0, graphite],
    ],
    12,
  );
  body.foil(
    side,
    [6.66, 0.8, 1.8, 5.93],
    [8.51, 1.36, 6.75, 7.18],
    0.45,
    cobalt,
  );
  body.foil(
    side,
    [6.83, 1.12, 2.08, 3.1],
    [8.51, 1.39, 6.74, 6.95],
    0.1,
    frost,
  );
}
body.finish();
const drives = [
  { x: 0, y: 0, z: 5.36, r: 1.32 },
  ...[-1, 1].map((side) => ({ x: side * podX, y: 0.68, z: 6.38, r: 0.51 })),
];
const jets = [];
// Camera-facing engine bloom follows the nozzles in either bank direction.
const engineGlow = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  uniforms: { power: { value: 0 } },
  vertexShader: `
 varying vec2 v;
 uniform float power;
 void main(){
   v=uv*2.-1.;
   vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
   center.xy+=position.xy*(1.+power*.35);
   gl_Position=projectionMatrix*center;
 }`,
  fragmentShader: `
 varying vec2 v;
 uniform float power;
 void main(){
   float radius=length(v);
   float flare=exp(-abs(v.y)*47.-abs(v.x)*3.);
   float glow=pow(max(0.,1.-radius),4.);
   gl_FragColor=vec4(mix(vec3(.06,.54,1.),vec3(.15,.75,1.),power),glow*1.35+flare*.24);
 }`,
});
const jetMaterial = new T.ShaderMaterial({
  uniforms: { power: engineGlow.uniforms.power, time },
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexShader: `
 varying float distanceAlong;
 void main(){
   distanceAlong=position.z*.5+.5;
   vec3 p=vec3(position.xy*(1.-distanceAlong),distanceAlong);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
  fragmentShader: `
 uniform float power,time;
 varying float distanceAlong;
 void main(){
   float t=distanceAlong;
   float pulse=.93+.07*sin(time*54.-t*28.);
   vec3 flame=mix(vec3(.08,.48,1.),vec3(.09,.84,1.),power);
   vec3 color=mix(vec3(1.,.97,.86),flame,smoothstep(.01,.48,t));
   gl_FragColor=vec4(color,pulse*(1.+power*.94)*(1.-smoothstep(.38,.99,t)));
 }`,
});
for (const drive of drives) {
  const { x, y, z, r } = drive;
  const central = x === 0;
  const light = new T.MeshBasicMaterial({
    color: central ? 0xffe18b : 0x78efff,
  });
  const core = new T.Mesh(new T.SphereGeometry(r * 0.77, 16, 10), light);
  core.position.set(x, y, z - 0.04);
  core.scale.z = 0.26;
  spacecraft.add(core);
  const ring = new T.Mesh(
    new T.TorusGeometry(r * 1.05, 0.082 * r, 6, 32),
    new T.MeshBasicMaterial({ color: 0x72eaff }),
  );
  ring.position.set(x, y, z);
  spacecraft.add(ring);
  const glow = new T.Mesh(new T.PlaneGeometry(7 * r, 7 * r), engineGlow);
  glow.position.set(x, y, z + 0.38);
  spacecraft.add(glow);
  const jet = new T.Mesh(new T.SphereGeometry(1, 16, 22), jetMaterial);
  jet.position.set(x, y, z);
  spacecraft.add(jet);
  jets.push({ jet, drive });
}
function animateFlight() {
  spacecraft.rotation.z = bank * 0.34;
  spacecraft.rotation.x = clamp((pitch - tilt) * 0.34, -0.08, 0.08);
  engineGlow.uniforms.power.value = boost;
  for (const { jet, drive } of jets) {
    const flicker = 0.97 + 0.03 * sin(clock * 57 + drive.x);
    const thrust = 1 + 0.19 * bank * Math.sign(drive.x);
    const width = drive.r * 1.17;
    jet.scale.set(
      width,
      width,
      drive.r * (3.1 + boost * 6.7) * flicker * thrust,
    );
  }
}
// Each ribbon follows the world-space path of a side pod, including during rolls.
const trailSamples = 100;
const trails = [-1, 1].map((side) => {
  const geometry = new T.BufferGeometry();
  const points = new T.Float32BufferAttribute(
    new Float32Array(trailSamples * 6),
    3,
  );
  geometry.setAttribute("position", points);
  const indices = [],
    fade = [];
  for (let i = 0; i < trailSamples; i++) {
    const j = i * 2;
    if (i > 0) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
    const intensity = (1 - i / trailSamples) ** 1.3;
    fade.push(intensity, intensity);
  }
  geometry.setIndex(indices);
  geometry.setAttribute("fade", new T.Float32BufferAttribute(fade, 1));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `attribute float fade;varying float alpha;
   void main(){alpha=fade;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float alpha;
   void main(){gl_FragColor=vec4(.84,.93,1.,alpha*.85);}`,
  });
  const ribbon = new T.Mesh(geometry, material);
  ribbon.frustumCulled = false;
  scene.add(ribbon);
  return { side, ribbon, history: [], points };
});
function updateTrails() {
  const tangent = vec(),
    normal = vec();
  for (const { side, history, points } of trails) {
    const tip = spacecraft.localToWorld(vec(side * podX, 0.68, 6.45));
    if (!history.length || tip.distanceTo(history[0]) > 1.6)
      history.unshift(tip);
    if (history.length >= trailSamples) history.pop();
    for (let i = 0; i < trailSamples; i++) {
      const p = i === 0 ? tip : history[min(i - 1, history.length - 1)];
      const next = history[min(i, history.length - 1)];
      tangent.subVectors(
        next,
        i < 2 ? tip : history[min(i - 2, history.length - 1)],
      );
      normal.subVectors(camera.position, p).cross(tangent).normalize();
      normal.multiplyScalar(0.032 + 0.013 * boost);
      points.setXYZ(i * 2, p.x - normal.x, p.y - normal.y, p.z - normal.z);
      points.setXYZ(i * 2 + 1, p.x + normal.x, p.y + normal.y, p.z + normal.z);
    }
    points.needsUpdate = true;
  }
}
const types = [
  {
    health: 3,
    radius: 12,
    color: 0xff374b,
    interval: 2.7,
    damage: 7,
  },
  {
    health: 6,
    radius: 18,
    color: 0xff9226,
    interval: 3.6,
    damage: 11,
  },
  {
    health: 16,
    radius: 32,
    color: 0xde69ff,
    interval: 4,
    damage: 14,
  },
];
const waves = [
  [0, 0, 1],
  [1, 0, 0, 1],
  [2, 0, 1, 0, 1],
];
const enemies = [],
  effects = [],
  bolts = [];
let wave = 0,
  shield = 100,
  fireDelay = 0,
  damageFlash = 0,
  nextWave = 0,
  firing = false,
  shotQueued = false,
  locked = null;
const paint = new Map();
function pigment(color) {
  if (!paint.has(color)) paint.set(color, new T.MeshBasicMaterial({ color }));
  return paint.get(color);
}
const armor = new T.MeshLambertMaterial({ color: 0x534967 });
const steel = new T.MeshLambertMaterial({ color: 0xc7bed0 });
function buildEnemy(kind) {
  const model = new T.Group();
  const accent = pigment(types[kind].color);
  function piece(x, y, z, w, h, d, material = armor, tilt = 0) {
    const part = new T.Mesh(cube, material);
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.z = tilt;
    model.add(part);
  }
  piece(0, 0, 0, 6, 5, 15);
  piece(0, 2, 2, 4, 2, 7, steel);
  piece(0, 0.6, 7.6, 5, 1.5, 0.5, accent);
  for (const side of [-1, 1]) {
    if (kind === 0) {
      for (const up of [-1, 1]) {
        piece(7 * side, up * 2, 0, 11, 1.4, 6, steel, up * side * 0.45);
        piece(12 * side, up * 4.4, 1, 1.8, 1.7, 12, armor);
        piece(12 * side, up * 4.4, 7, 1.6, 1.5, 1, accent);
      }
    } else if (kind === 1) {
      piece(9 * side, 0, -1, 16, 3, 8, steel);
      piece(13 * side, 0, 0, 7, 8, 17);
      piece(13 * side, 0, 9, 5, 5, 2, accent);
      piece(13 * side, 0, 10, 3, 3, 1, pigment(0xffedb4));
      piece(15 * side, 5, -5, 2, 7, 6, steel, side * 0.32);
    } else {
      piece(12 * side, 0, -3, 22, 9, 36);
      piece(11 * side, 5, -4, 17, 2, 30, steel);
      piece(22 * side, 1, -8, 7, 14, 26);
      piece(22 * side, 1, 6, 5, 11, 2, accent);
      piece(29 * side, 3, -12, 7, 4, 18, steel);
      piece(10 * side, 0, 18, 12, 4, 8, steel);
      piece(10 * side, 0, 22, 10, 2, 1, accent);
      for (let j = 0; j < 5; j++)
        piece(side * (5 + j * 3), 3, 15.1, 1.5, 1, 1, accent);
    }
  }
  return model;
}
function formation(enemy) {
  const { slot, kind } = enemy;
  const phase = clock * (kind === 0 ? 1.15 : 0.54) + slot * 2;
  const depth = (kind === 2 ? 385 : 235) + abs(slot) * 42 + sin(phase) * 32;
  const spread = min(0.42, camera.aspect * 0.28);
  const lateral =
    depth *
    (slot * spread * (mode === "ready" ? 1 : cos(clock * 0.4)) +
      sin(phase) * spread * 0.53);
  const vertical = depth * (0.055 + 0.105 * cos(phase * 1.35));
  return vec(lateral, vertical, -depth).applyEuler(ship.rotation).add(position);
}
function deployFleet() {
  waves[wave].forEach((kind, index) => {
    const model = buildEnemy(kind);
    const slot = [0, -1, 1, 1.85, -1.85][index];
    const duration = [2.6, 3.15, 3.9][kind];
    const enemy = {
      model,
      slot,
      kind,
      hp: types[kind].health,
      cooldown: wave === 0 ? 1.4 + index * 0.61 : 0.8 + index * 0.12,
      duration,
      arrival: wave === 0 ? duration : -index * 0.28,
      side: Math.sign(slot) || (wave === 1 ? -1 : 1),
    };
    enemy.anchor = formation(enemy);
    model.position.copy(enemy.anchor);
    model.visible = wave === 0;
    scene.add(model);
    enemies.push(enemy);
  });
}
function clearBattle() {
  for (const list of [enemies, effects, bolts]) {
    for (const item of list) removeEffect(item);
    list.length = 0;
  }
  wave = shake = fireDelay = damageFlash = nextWave = 0;
  shield = 100;
  locked = null;
  ship.rotation.set(0, 0, 0, "YXZ");
  deployFleet();
}
function soundEffect(hz, duration) {
  if (!audio || !$("sound").textContent.includes("ON")) return;
  const oscillator = audio.createOscillator(),
    volume = audio.createGain();
  oscillator.type = "sawtooth";
  oscillator.frequency.setValueAtTime(hz, audio.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(
    hz * 0.16,
    audio.currentTime + duration,
  );
  volume.gain.setValueAtTime(0.045, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
}
// Reuse the same geometry and shader program for every detonation.
const flarePlane = new T.PlaneGeometry(2, 2);
const flarePool = [];
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
let shake = 0;
function flareMesh() {
  return new T.Mesh(
    flarePlane,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time, ignition: { value: 0 } },
      vertexShader: `
varying vec2 p;
void main(){
  p=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
      fragmentShader: `
varying vec2 p;
uniform float time, ignition;
float hash(vec2 v){
  vec3 q=fract(v.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 v){
  vec2 i=floor(v),f=fract(v);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  float t=max(0.,time-ignition);
  float r=length(p);
  if(r>1.)discard;
  float flash=exp(-12.*t);
  float shock=exp(-90.*abs(r-.93*(1.-exp(-5.*t))))*exp(-4.*t);
  float radius=.09+.35*(1.-exp(-6.*t))+.13*t;
  vec2 q=(p-vec2(0.,.11*t*t))/radius;
  vec2 v=q*2.8+fract(ignition)*63.-vec2(0.,t);
  float cloud=.55*noise(v)+.27*noise(v*2.3+t)+.13*noise(v*5.2-t)+.05*noise(v*13.);
  float density=1.-length(q)+(cloud-.5)*1.35;
  float heat=clamp(.52+density*.72-t*1.55,0.,1.);
  vec3 col=mix(vec3(.085,.077,.105)+.19*cloud,vec3(.93,.16,.018),smoothstep(.0,.32,heat));
  col=mix(col,vec3(1.,.75,.12),smoothstep(.32,.66,heat));
  col=mix(col,vec3(1.,1.,.9),smoothstep(.64,.9,heat));
  float opacity=smoothstep(-.18,.17,density)*(1.-smoothstep(.52,1.35,t));
  float glow=exp(-4.*r-3.*t)+flash*(exp(-3.*r)+exp(-65.*abs(p.y)-2.*r));
  float light=(glow+shock)*(1.-smoothstep(.78,1.,r));
  gl_FragColor=vec4(mix(col,vec3(1.,.73,.36),clamp(light,0.,1.))+light*.48,
                    clamp(opacity+light,0.,1.));
}`,
    }),
  );
}
function removeEffect(item) {
  scene.remove(item.model);
  if (item.flare) flarePool.push(item.model);
}
function detonate(point, kind) {
  const size = 1 + kind * 0.32;
  const model = flarePool.pop() || flareMesh();
  model.position.copy(point);
  model.scale.setScalar(56 * size);
  model.quaternion.copy(camera.quaternion);
  model.material.uniforms.ignition.value = clock;
  scene.add(model);
  effects.push({ model, flare: true, life: 1.35 });
  shake = min(
    1,
    shake + (165 * size) / max(100, camera.position.distanceTo(point)),
  );
  burst(point, 52 + kind * 12);
  blastSound(size);
}
let blastNoise;
function blastSound(size) {
  if (!audio || !$("sound").textContent.includes("ON")) return;
  if (!blastNoise) {
    blastNoise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = blastNoise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const now = audio.currentTime;
  const noise = audio.createBufferSource();
  noise.buffer = blastNoise;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(6200, now);
  filter.frequency.exponentialRampToValueAtTime(230, now + 0.24);
  const boom = audio.createOscillator();
  boom.frequency.setValueAtTime(119, now);
  boom.frequency.exponentialRampToValueAtTime(32, now + 0.29);
  for (const source of [noise, boom]) {
    const level = audio.createGain();
    const duration = (source === noise ? 0.88 : 0.46) * size;
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(
      source === noise ? 0.32 : 0.1,
      now + 0.006,
    );
    level.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    (source === noise ? noise.connect(filter) : boom)
      .connect(level)
      .connect(audio.destination);
    source.start(now);
    source.stop(now + duration);
  }
}
function shakeView() {
  if (reducedMotion?.matches || shake < 0.002) return;
  const amount = shake * (cockpit ? 0.65 : 1);
  camera.rotateX(amount * (0.016 * sin(clock * 83) + 0.009 * cos(clock * 51)));
  camera.rotateY(amount * 0.014 * sin(clock * 67));
  camera.rotateZ(amount * 0.023 * cos(clock * 45));
}
function burst(point, count) {
  for (let i = 0; i < count; i++) {
    const fragment = count > 4 && i % 5 === 0;
    const model = new T.Mesh(
      cube,
      fragment ? armor : pigment([0xff6230, 0xffc552, 0xfff6d2][i % 3]),
    );
    model.position.copy(point);
    const velocity = vec(random() - 0.5, random() - 0.5, random() - 0.5)
      .normalize()
      .multiplyScalar(38 + random() * 145);
    model.lookAt(velocity.clone().add(point));
    if (fragment) model.scale.set(1.2, 2.3, 2 + random() * 4);
    else model.scale.set(0.55, 0.55, 3 + random() * 10);
    scene.add(model);
    effects.push({
      model,
      velocity,
      fragment,
      spark: !fragment,
      life: fragment ? 1.2 : 0.18 + random() * 0.65,
    });
  }
}
function aim() {
  return mouse ? vec(mouse.x, mouse.y, 0.5) : vec(0, cockpit ? 0 : 0.2, 0.5);
}
function acquire() {
  const cursor = aim();
  let best = Infinity;
  locked = null;
  for (const enemy of enemies) {
    if (!enemy.model.visible || position.distanceTo(enemy.model.position) > 650)
      continue;
    const screen = enemy.model.position.clone().project(camera);
    if (screen.z > 1 || screen.z < -1 || abs(screen.x) > 1 || abs(screen.y) > 1)
      continue;
    const miss = Math.hypot(
      (screen.x - cursor.x) * camera.aspect,
      screen.y - cursor.y,
    );
    const tolerance =
      (mouse ? 0.14 : 0.34) +
      types[enemy.kind].radius / position.distanceTo(enemy.model.position);
    if (miss < tolerance && miss < best) {
      best = miss;
      locked = enemy;
    }
  }
}
function fire() {
  const target = locked
    ? locked.model.position
    : aim()
        .unproject(camera)
        .sub(camera.position)
        .normalize()
        .multiplyScalar(900)
        .add(position);
  for (const side of [-1, 1]) {
    const start = spacecraft.localToWorld(vec(side * podX, 0.62, -2));
    const beam = new T.Mesh(cube, pigment(0x7bffff));
    beam.position.lerpVectors(start, target, 0.5);
    beam.scale.set(0.32, 0.32, start.distanceTo(target));
    beam.lookAt(target);
    scene.add(beam);
    effects.push({ model: beam, life: 0.065 });
  }
  soundEffect(680, 0.12);
  if (!locked) return;
  burst(target, 4);
  if (--locked.hp > 0) return;
  detonate(target, locked.kind);
  scene.remove(locked.model);
  enemies.splice(enemies.indexOf(locked), 1);
  locked = null;
  score++;
  if (!enemies.length) {
    for (const bolt of bolts) scene.remove(bolt.model);
    bolts.length = 0;
    nextWave = wave === waves.length - 1 ? 1.7 : 0.45;
  }
}
function volley(enemy) {
  const type = types[enemy.kind];
  const origin = enemy.model.position;
  const lead = position.distanceTo(origin) / (175 + speed);
  const direction = vec(0, 0, -speed * lead)
    .applyQuaternion(ship.quaternion)
    .add(position)
    .sub(origin)
    .normalize();
  const right = vec(1, 0, 0).applyQuaternion(ship.quaternion);
  for (let i = -enemy.kind; i <= enemy.kind; i++) {
    const model = new T.Mesh(cube, pigment(type.color));
    model.scale.set(1.5, 1.5, 13);
    model.position.copy(origin);
    const velocity = direction
      .clone()
      .addScaledVector(right, i * 0.135)
      .normalize()
      .multiplyScalar(175);
    model.lookAt(origin.clone().add(velocity));
    scene.add(model);
    bolts.push({ model, velocity, life: 3, damage: type.damage });
  }
}
function advanceEnemy(enemy, dt) {
  const { model, anchor, kind, side, duration } = enemy;
  anchor.lerp(formation(enemy), 1 - Math.exp(-dt * (kind === 0 ? 3.9 : 2.6)));
  enemy.arrival = min(duration, enemy.arrival + dt);
  model.visible = enemy.arrival >= 0;
  if (!model.visible) return;

  // Track the moving formation throughout the approach so the ship
  // matches both its position and velocity when it joins the fight.
  const remaining = 1 - enemy.arrival / duration;
  model.position.copy(anchor);
  if (remaining > 0) {
    const spread = min(1, camera.aspect * 0.74);
    const offset = vec(
      side * spread * (520 + 740 * remaining),
      (enemy.slot < 0 ? -320 : 360) * remaining,
      -2140,
    );
    offset.multiplyScalar(remaining ** 2).applyQuaternion(ship.quaternion);
    model.position.add(offset);
  }
  model.position.y = max(16, model.position.y);
  model.lookAt(position);
  const bankIn = side * sin(PI * remaining) ** 2 * 0.78;
  model.rotateZ((bankIn + 0.32 * sin(clock * 1.6 + enemy.slot)) / (1 + kind));
}
function battle(dt) {
  for (const enemy of enemies) {
    advanceEnemy(enemy, dt);
    if (
      mode === "fly" &&
      enemy.arrival >= enemy.duration &&
      (enemy.cooldown -= dt) <= 0
    ) {
      volley(enemy);
      enemy.cooldown = types[enemy.kind].interval;
    }
  }
  if (mode !== "fly") return;
  shake *= Math.exp(-6.5 * dt);
  damageFlash = max(0, damageFlash - dt);
  for (const list of [effects, bolts]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      if (item.velocity) item.model.position.addScaledVector(item.velocity, dt);
      if (item.flare) item.model.quaternion.copy(camera.quaternion);
      if (item.fragment || item.spark) {
        item.velocity.multiplyScalar(Math.exp(-dt * (item.spark ? 2.6 : 1.7)));
        if (item.fragment) {
          item.model.rotateX(7 * dt);
          item.model.rotateY(4 * dt);
        } else if (item.life < 0.32) item.model.material = pigment(0xff601a);
        if (item.life < 0.24)
          item.model.scale.multiplyScalar(Math.exp(-12 * dt));
      }
      if (item.damage && position.distanceTo(item.model.position) < 15) {
        shield = max(0, shield - item.damage);
        damageFlash = 0.32;
        shake = min(1, shake + 0.33);
        item.life = 0;
        soundEffect(96, 0.26);
      }
      if ((item.life -= dt) <= 0) {
        removeEffect(item);
        list.splice(i, 1);
      }
    }
  }
  if (!shield) {
    stop("end", "기체 파괴 · 적기 " + score + "대 격추");
    return;
  }
  if (nextWave > 0 && (nextWave -= dt) <= 0) {
    if (wave === waves.length - 1) {
      stop("end", "태양계 방어 성공 · 적기 " + score + "대 격추");
      return;
    }
    wave++;
    shield = min(100, shield + 30);
    deployFleet();
  }
  acquire();
  fireDelay -= dt;
  if (
    (shotQueued || firing || keys.has("KeyF") || touch.size) &&
    fireDelay <= 0
  ) {
    shotQueued = false;
    fireDelay = 0.14;
    fire();
  }
}
function combatHUD(c, w, h) {
  if (damageFlash > 0) {
    c.fillStyle = "rgba(255,35,55," + damageFlash * 0.62 + ")";
    c.fillRect(0, 0, w, h);
  }
  c.fillStyle = "#10162edb";
  c.fillRect(12, 14, 292, 37);
  c.fillStyle = "#fffbeb";
  c.fillText(
    "WAVE " + (wave + 1) + "/3   격추 " + score + "   보호막 " + shield + "%",
    23,
    35,
  );
  c.fillStyle = shield > 30 ? "#68e2ff" : "#ff5844";
  c.fillRect(12, 48, 2.92 * shield, 3);
  if (mode !== "fly") return;
  c.save();
  c.textAlign = "center";
  c.shadowColor = "#090718";
  c.shadowBlur = 4;
  if (nextWave > 0 && wave === waves.length - 1)
    c.fillText("함대 격멸", w / 2, h * 0.24);
  const cursor = aim();
  c.strokeStyle = locked ? "#6fffff" : "white";
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(((cursor.x + 1) * w) / 2, ((1 - cursor.y) * h) / 2, 11, 0, tau);
  c.stroke();
  c.restore();
}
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
    clearBattle();
    trails.forEach((t) => (t.history.length = 0));
  }
  mode = "fly";
  $("menu").hidden = true;
  $("pause").hidden = false;
}
function stop(state, text) {
  mouse = null;
  firing = false;
  shotQueued = false;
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
  if (e.code === "KeyM" || (mapOpen && e.code === "Escape")) {
    toggleMap();
    return;
  }
  if (mapOpen) return;
  if (e.code === "KeyF" && mode === "fly") shotQueued = true;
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
  if (mode === "fly" && !mapOpen) pause();
};
let mouse = null;
function axis(value) {
  const travel = clamp((abs(value) - 0.08) / 0.92, 0, 1);
  return Math.sign(value) * travel * (0.84 + 0.16 * travel);
}
const world = $("world");
world.onpointerleave = () => {
  mouse = null;
};
world.onpointerdown = (e) => {
  if (mapOpen) return;
  if (mode !== "fly") return;
  world.setPointerCapture(e.pointerId);
  if (e.pointerType === "mouse") {
    if (e.button === 0) {
      world.onpointermove(e);
      firing = true;
      shotQueued = true;
    }
    return;
  }
  touch.set(e.pointerId, { x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
};
world.onpointermove = (e) => {
  if (mapOpen) return;
  if (e.pointerType === "mouse" && mode === "fly") {
    mouse = {
      x: (2 * e.clientX) / innerWidth - 1,
      y: 1 - (2 * e.clientY) / innerHeight,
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
world.onpointercancel =
  world.onpointerup =
  world.onlostpointercapture =
    (e) => {
      if (e.pointerType === "mouse") firing = false;
      touch.delete(e.pointerId);
    };
const down = (...codes) => Number(codes.some((code) => keys.has(code)));
function fly(dt) {
  const drag = touch.values().next().value ?? mouse;
  const turn =
    drag?.dx ?? down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
  const climb = drag?.dy ?? down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
  boost = ease(boost, keys.has("Space") || touch.size > 1 ? 1 : 0, 3, dt);
  speed = ease(speed, 112 + 110 * boost - 25 * sin(pitch), 2, dt);
  bank = ease(bank, -turn * 0.91, 4.2, dt);
  roll += (down("KeyQ") - down("KeyE")) * dt * 2.85;
  if (!down("KeyQ", "KeyE"))
    roll = ease(Math.atan2(sin(roll), cos(roll)), 0, 5, dt);
  heading += (sin(bank) * dt * 0.97 * 112) / speed;
  if (mouse) pitch = ease(pitch, climb * 0.93, 4.0, dt);
  else if (climb) pitch = clamp(pitch + climb * 0.8 * dt, -1.35, 1.35);
  else pitch = ease(pitch, 0, 2.6, dt);
  // Ease out of dives before skimming the water, even at full boost.
  pitch = max(pitch, (-max(0, position.y - 14) * 2.4) / speed);
  const distance = speed * dt;
  position.x -= sin(heading) * cos(pitch) * distance;
  position.z -= cos(heading) * cos(pitch) * distance;
  position.y += sin(pitch) * distance;
}
let mapOpen = false;
function toggleMap() {
  mapOpen = !mapOpen;
  keys.clear();
  touch.clear();
  mouse = null;
  firing = shotQueued = false;
  $("map").textContent = mapOpen ? "지도 닫기" : "지도 M";
  $("menu").hidden = mapOpen || mode === "fly";
  $("view").hidden = mapOpen;
  $("pause").hidden = mapOpen || mode !== "fly";
}
$("map").onclick = toggleMap;
function marker(c, x, y, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = "#65ffec";
  c.beginPath();
  c.moveTo(0, -9);
  c.lineTo(7, 7);
  c.lineTo(0, 4);
  c.lineTo(-7, 7);
  c.fill();
  c.restore();
}
function radar(c, w, h) {
  const r = min(86, w * 0.13, h * 0.16);
  c.save();
  c.translate(w - r - 20, h - r - 52);
  c.fillStyle = "rgba(3,12,27,.78)";
  c.strokeStyle = "#94cfff88";
  c.lineWidth = 1;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.fill();
  c.stroke();
  c.clip();
  c.fillStyle = "#65eaff21";
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, r, -PI * 0.72, -PI * 0.28);
  c.fill();
  c.strokeStyle = "#85bbde44";
  c.beginPath();
  c.arc(0, 0, r * 0.5, 0, tau);
  c.moveTo(-r, 0);
  c.lineTo(r, 0);
  c.moveTo(0, -r);
  c.lineTo(0, r);
  c.stroke();
  marker(c, 0, 0, 0);
  c.rotate(heading);
  for (const enemy of enemies) {
    if (!enemy.model.visible) continue;
    const p = enemy.model.position;
    c.fillStyle = enemy === locked ? "#fff48e" : "#ff665d";
    c.beginPath();
    c.arc(
      ((p.x - position.x) * r) / 540,
      ((p.z - position.z) * r) / 540,
      3 + enemy.kind,
      0,
      tau,
    );
    c.fill();
  }
  c.restore();
}
function drawMap(c, w, h) {
  c.save();
  c.fillStyle = "rgba(3,9,23,.94)";
  c.fillRect(0, 0, w, h);
  const cx = w / 2,
    cy = h * 0.53;
  const span = max(
    30000,
    abs(position.x - solarCenter.x) * 1.2,
    abs(position.z - solarCenter.z) * 1.2,
  );
  const mapRadius = min(w * 0.43, h * 0.39);
  // Compress outer distances to leave room for the inner planets.
  function project(center) {
    const dx = center.x - solarCenter.x,
      dz = center.z - solarCenter.z;
    const scale = mapRadius / Math.sqrt(span * max(1, Math.hypot(dx, dz)));
    return [dx * scale, dz * scale];
  }
  c.translate(cx, cy);
  c.lineWidth = 1;
  c.strokeStyle = "#85bafa12";
  for (let i = -12; i <= 12; i++) {
    c.beginPath();
    c.moveTo(-w, i * 48);
    c.lineTo(w, i * 48);
    c.moveTo(i * 48, -h);
    c.lineTo(i * 48, h);
    c.stroke();
  }
  const bodies = [
    { label: "태양", center: solarCenter, color: "#ffb74e", radius: 2100 },
    ...worlds,
  ];
  c.font = "bold 13px system-ui";
  c.textAlign = "center";
  for (const body of bodies) {
    const [x, z] = project(body.center);
    if (body.label === "달") continue;
    c.strokeStyle = "#96cfff22";
    c.beginPath();
    c.arc(0, 0, Math.hypot(x, z), 0, tau);
    c.stroke();
  }
  for (const body of bodies) {
    const [x, z] = project(body.center);
    const radius =
      body.label === "태양" ? 10 : clamp(body.radius * 0.004, 3, 8);
    c.fillStyle = body.color;
    c.shadowColor = body.color;
    c.shadowBlur = 11;
    c.beginPath();
    c.arc(x, z, radius, 0, tau);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = "#e1ecff";
    const above = ["달", "수성", "화성", "금성", "해왕성", "천왕성"].includes(
      body.label,
    );
    const side = body.label === "지구" ? 1 : body.label === "금성" ? -1 : 0;
    c.fillText(
      body.label,
      x + side * 16,
      z + (above ? -radius - 6 : radius + 15),
    );
  }
  const [x, z] = project(position);
  marker(c, x, z, -heading);
  c.fillStyle = "#65ffec";
  c.fillText("내 기체", x - 15, z + 24);
  c.restore();
  c.fillStyle = "#d4ebff";
  c.font = "bold 16px system-ui";
  c.fillText("태양계 지도", 20, 35);
  c.font = "13px system-ui";
  c.fillText("거리 축약 표시  ·  지도 열림 중 비행 정지", 20, h - 56);
}

function instruments() {
  const w = innerWidth,
    h = innerHeight,
    c = ctx;
  c.clearRect(0, 0, w, h);
  c.font = "bold 13px monospace";
  c.textAlign = "left";
  if (mapOpen) return drawMap(c, w, h);
  if (mode !== "ready") combatHUD(c, w, h);
  if (mode === "fly" && (!cockpit || w <= 14 * min(w * 0.075, h * 0.083)))
    radar(c, w, h);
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
    for (const enemy of enemies) {
      if (!enemy.model.visible) continue;
      const p = enemy.model.position;
      c.fillStyle = enemy === locked ? "#72fbff" : "#ff7159";
      c.fillRect(p.x - position.x - 24, p.z - position.z - 24, 48, 48);
    }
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
      Math.round(locked?.model.position.distanceTo(position) ?? 0) + " M",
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
  if (mapOpen) {
    instruments();
    return;
  }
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
    follow = ease(follow, heading, 5.6, dt);
    tilt = ease(tilt, pitch, 8, dt);
    if (engine) engine.frequency.value = 38 + speed * 0.29;
  }
  ship.position.copy(position);
  ship.rotation.set(pitch, heading, bank + roll, "YXZ");
  ship.visible = !cockpit;
  animateFlight();
  camera.fov = (innerWidth < 650 ? 84 : 72) + boost * 14;
  camera.updateProjectionMatrix();
  if (cockpit) {
    camera.position.copy(position);
    camera.rotation.copy(ship.rotation);
  } else {
    const distance = innerWidth < 650 ? 40 : 32;
    camera.rotation.set(tilt - 0.205, follow, bank * 0.23, "YXZ");
    camera.position
      .copy(position)
      .add(vec(0, 4.25, distance).applyQuaternion(camera.quaternion));
  }
  if (mode === "fly") updateTrails();
  for (const trail of trails)
    trail.ribbon.visible = mode !== "ready" && !cockpit;
  // Draw the sea after the planets and their translucent halos.
  ocean.position.set(camera.position.x, 0, camera.position.z);
  ocean.visible = camera.position.y < 1800;
  sky.position.copy(camera.position);
  updateWorlds();
  updateDust();
  camera.updateMatrixWorld();
  if (mode === "ready" || mode === "fly") battle(dt);
  // Keep targeting independent of the visual impact.
  shakeView();
  renderer.render(scene, camera);
  instruments();
}
deployFleet();
requestAnimationFrame(frame);
