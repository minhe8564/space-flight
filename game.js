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
scene.add(new T.HemisphereLight(0xddeaff, 0x9786e8, 1.65));
const sun = new T.DirectionalLight(0xffe2ae, 2.15);
sun.position.set(-600, 390, -900);
scene.add(sun);
const solarCenter = vec(-5700, 1240, -9800);
const sunAxis = solarCenter.clone().normalize();
const time = { value: 0 };
const atmosphere = { value: 1 };
const haze = new T.Color(0xffb098);
const dusk = new T.TextureLoader().load("textures/dusk.png");
const sky = new T.Mesh(
  new T.SphereGeometry(4700, 40, 24),
  new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: {
      time,
      atmosphere,
      dusk: { value: dusk },
      galaxy: { value: new T.TextureLoader().load("textures/milky_way.jpg") },
      sunAxis: { value: sunAxis },
      solar: { value: new T.TextureLoader().load("textures/sun.jpg") },
    },
    vertexShader: `varying vec3 ray;
void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
uniform float time;
uniform sampler2D solar, galaxy, dusk;
uniform float atmosphere;
uniform vec3 sunAxis;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.23);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 vec3 d=normalize(ray);

 vec3 g=normalize(vec3(d.x+.4*d.y,d.y-.4*d.x,d.z));
 vec2 uv=vec2(atan(g.x,-g.z)/6.283+.5,asin(g.y)/3.142+.5);
 vec3 stars=texture2D(galaxy,uv).rgb;
 vec2 p=g.xy*3.8+g.z*1.2;
 float vapor=0.;
 for(int i=0;i<5;i++){
   vapor+=(noise(p)-.5)*exp2(-float(i)*.85);
   p=mat2(1.8,1.1,-1.1,1.8)*p+4.;
 }
 float veil=exp(-5.*abs(g.y+.16+vapor*.32));
 vec3 col=vec3(.009,.022,.062)+stars*vec3(.68,.82,1.09);
 col+=mix(vec3(.58,.22,.15),vec3(.035,.19,.46),smoothstep(-.9,.22,d.x))*veil*max(.02,.45+vapor);
 // Fold the panorama at the side horizons, keeping the zenith continuous.
 float longitude=atan(d.x,-d.z);
 vec2 pano=vec2(.5+asin(clamp(sin(longitude),-1.,1.))*.315,.379+asin(d.y)*.61);
 vec3 skyColor=texture2D(dusk,clamp(pano,.001,.999)).rgb;
 float horizon=1.-smoothstep(.42,1.,abs(d.y));
 col=mix(col,skyColor,atmosphere*horizon);
 vec3 axis=sunAxis;
 float radius=distance(d,axis);
 float plume=noise(d.xy*38.+time*.06)+.35*noise(d.xy*92.-time*.04);
 float corona=exp(-max(radius-.061,0.)*(12.+9.*plume));
 col+=vec3(1.,.45,.13)*(corona*(.46+plume)+.22*exp(-2.2*radius));
 col+=vec3(.9,.49,.25)*exp(-abs(d.y-axis.y)*125.-radius*3.);
 if(radius<.062){
   vec3 side=normalize(cross(axis,vec3(0.,1.,0.)));
   vec2 coord=vec2(dot(d,side),dot(d,cross(side,axis)))/.062;
   vec3 n=normalize(vec3(coord,sqrt(max(0.,1.-dot(coord,coord)))));
   vec2 uvSun=vec2(.5+atan(n.x,n.z)/6.283+time*.002,.5+asin(n.y)/3.142);
   col=mix(vec3(1.,.56,.15)+texture2D(solar,uvSun).rgb*vec3(.42,.75,.82)+.26*n.z,vec3(1.,.99,.84),atmosphere);
 }
 gl_FragColor=vec4(col,1.);
}`,
  }),
);
sky.renderOrder = -2;
scene.add(sky);
const loader = new T.TextureLoader();
const texture = (name) => loader.load("textures/" + name + ".jpg");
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
   vec3 color=base*(.065+sunlit*(.58+.51*max(daylight,0.)))+vec3(.012,.018,.06);
   color+=glow*(.44*pow(rim,3.)+pow(rim,10.))*(.16+sunlit);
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
planet("지구", "earth_daymap", 2450, -2820, -2350, 2320, 0x4bbfff, -0.35, 0.18);
planet("달", "moon", 3420, 930, -4650, 236, 0x9487a4, 0.2, 0.37);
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
  for (const { group, center, radius, label } of worlds) {
    group.visible = atmosphere.value < 0.98 || label === "달";
    if (!group.visible) continue;
    const offset = group.position.subVectors(center, camera.position);
    const distance = offset.length();
    // Preserve angular diameter at long range, within the camera far plane.
    const depth = clamp(distance, radius * 1.16, 3650);
    offset.setLength(depth).add(camera.position);
    const visibility = label === "달" ? 1 : 1 - atmosphere.value;
    group.scale.setScalar(
      visibility * radius * min(1, depth / max(distance, 1)),
    );
  }
}

// The coast uses the same height field for shading the shallows and placing trees.
const coast = new T.Group();
scene.add(coast);
const seaLevel = -72;
const coastSize = 7200;
function elevation(x, z) {
  const channel = x - 175 * sin(z * 0.004) - 68 * sin(z * 0.012);
  const ridge = abs(sin(channel * 0.00235 + 0.15 * sin(0.006 * z)));
  const slopes =
    138 + 76 * cos(0.009 * z + 0.004 * x) + 54 * sin(0.017 * x + 0.006 * z);
  return (
    ridge * slopes -
    74 +
    21 * sin(0.016 * x + 0.018 * z) +
    11 * cos(0.036 * z - 0.019 * x) +
    5 * sin(0.058 * x + 0.082 * z)
  );
}
const terrain = new T.PlaneGeometry(coastSize, coastSize, 384, 384).rotateX(
  -PI / 2,
);
const ocean = terrain.clone();
const heights = [],
  pigments = [];
const coords = terrain.attributes.position;
for (let i = 0; i < coords.count; i++) {
  const x = coords.getX(i),
    z = coords.getZ(i);
  const y = elevation(x, z);
  heights.push(y);
  coords.setY(i, y);
  const tone =
    y < 6
      ? 0xffcc94
      : y < 50
        ? 0xc08c54
        : y < 100
          ? 0x94665b
          : y < 154
            ? 0x725875
            : 0xd6b5a8;
  pigments.push(
    ...new T.Color(tone).multiplyScalar(0.75 + 0.25 * random()).toArray(),
  );
}
terrain.setAttribute("color", new T.Float32BufferAttribute(pigments, 3));
terrain.computeVertexNormals();
const cliffs = new T.Mesh(
  terrain,
  new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
);
coast.add(cliffs);
const grove = new T.InstancedMesh(
  new T.IcosahedronGeometry(1, 0),
  new T.MeshLambertMaterial({ flatShading: true }),
  18000,
);
let treeIndex = 0;
const tree = new T.Object3D();
for (let i = 0; i < 65000 && treeIndex < grove.count; i++) {
  const x = (random() - 0.5) * 4300,
    z = (random() - 0.5) * 6100;
  const y = elevation(x, z);
  if (y < 8 || y > 125 || sin(x * 0.023) + cos(z * 0.031) < -0.85) continue;
  const r = 6 + random() * 9;
  tree.position.set(x, y + r * 0.42, z);
  tree.rotation.y = random() * tau;
  tree.scale.set(r, r * (0.96 + random()), r);
  tree.updateMatrix();
  grove.setMatrixAt(treeIndex, tree.matrix);
  const hue = sin(x * 0.033) + cos(0.019 * z) + random();
  const tint =
    hue < -0.4
      ? 0x404067
      : hue < 0.22
        ? 0x872e4a
        : hue < 1.15
          ? 0xe45124
          : 0xffad39;
  grove.setColorAt(
    treeIndex++,
    new T.Color(tint).multiplyScalar(0.65 + 0.42 * random()),
  );
}
grove.count = treeIndex;
coast.add(grove);
ocean.setAttribute("coast", new T.Float32BufferAttribute(heights, 1));
const water = new T.Mesh(
  ocean,
  new T.ShaderMaterial({
    uniforms: { time, sunAxis: { value: sunAxis }, atmosphere },
    vertexShader: `
 attribute float coast;
 varying vec3 point;
 varying float level;
 void main(){
   point=(modelMatrix*vec4(position,1.)).xyz;
   level=coast;
   gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
 }`,
    fragmentShader: `
 varying vec3 point;
 varying float level;
 uniform float time;
 uniform vec3 sunAxis;
 uniform float atmosphere;
 void main(){
   vec3 eye=point-cameraPosition;
   vec2 p=point.xz;
   float dist=length(eye);
   float swell=sin(p.x*.092+p.y*.27+time*.93)+cos(p.y*.45-time);
   float wave=sin(p.y*.9+sin(p.x*.19)+time*1.7)+sin(p.x*.47+p.y*1.77-time*2.)+swell*.65;
   float shallows=exp(min(level+.8*swell,0.)*.053);
   vec3 col=mix(vec3(.055,.16,.36),vec3(.14,.75,.8),shallows);
   float fresnel=pow(1.-abs(normalize(eye).y),3.);
   col+=vec3(.29,.21,.34)*fresnel+.016*floor(wave*2.);
   float spec=pow(max(0.,dot(normalize(eye.xz),normalize(sunAxis.xz))),26.);
   col+=spec*vec3(.86,.42,.16)*(.4+fresnel);
   float sparkle=smoothstep(2.66-spec*3.1,3.-spec*3.1,wave);
   col=mix(col,vec3(1.,.98,.91),sparkle);
   if(level>-2.1+1.2*swell+.5*wave)col=vec3(.96,.96,.91);
   col=mix(col,vec3(1.,.688,.595),smoothstep(360.,2440.,dist));
   gl_FragColor=vec4(col,atmosphere*(1.-smoothstep(2150.,3100.,dist)));
 }`,
  }),
);
coast.add(water);
coast.position.y = seaLevel;
const layers = [water, cliffs, grove];
for (const layer of layers) {
  layer.material.transparent = true;
  layer.renderOrder = -1;
}
// Blend distant ridges into the horizon before the edge of the mesh.
for (const layer of [cliffs, grove]) {
  layer.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <fog_fragment>",
      `
      #include <fog_fragment>
      gl_FragColor.a*=1.-smoothstep(1420.,2310.,vFogDepth);
    `,
    );
  };
}
function updateAtmosphere() {
  const edge = max(abs(position.x), abs(position.z));
  const air =
    clamp((970 - position.y) / 570, 0, 1) * clamp((3550 - edge) / 980, 0, 1);
  atmosphere.value = air * air * (3 - 2 * air);
  coast.visible = air > 0;
  for (const layer of layers) layer.material.opacity = atmosphere.value;
  scene.fog.color.set(0x080e26).lerp(haze, atmosphere.value);
  dust.visible = air < 0.85;
  rocks.visible = air < 0.6;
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
    const r = 0.85 - j * 0.151;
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
 void main(){
   float radius=length(v);
   float flare=exp(-abs(v.y)*47.-abs(v.x)*3.);
   float glow=pow(max(0.,1.-radius),4.);
   gl_FragColor=vec4(vec3(1.,.36,.075),glow*1.9+flare*.58);
 }`,
});
for (const side of [-1, 1]) {
  const exhaust = new T.Mesh(new T.PlaneGeometry(9, 9), engineGlow);
  exhaust.position.set(1.55 * side, 0.32, 6.65);
  ship.add(exhaust);
  // Armoured wing roots, navigation lights and twin tail stabilizers.
  block(side * 1.55, 1.34, 2.8, 0.92, 0.1, 3.4, blue);
  for (let j = 0; j < 4; j++) {
    block(side * 1.55, 1.41, 2 + j * 0.46, 0.72, 0.085, 0.22, navy);
  }
  block(side * 3.8, 0.34, 1.52, 0.19, 0.06, 3.2, gold);
  block(
    side * 7.7,
    0.58,
    5.65,
    0.25,
    0.18,
    0.58,
    side > 0 ? 0x73fffa : 0xff3848,
    false,
  );
  block(side * 2.55, 0.21, 4.18, 1.25, 0.15, 3.6, ice).rotation.y = side * 0.41;
  block(side * 2.95, 0.13, 5.24, 1.66, 0.16, 1.73, blue).rotation.y =
    side * 0.41;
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
      opacity: abs(offset) > 2 ? 0.69 : 0.17,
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
      const width = (wing ? 0.055 : 0.34 + boost * 0.36) * (1 - i / 96);
      position.setXYZ(i * 2, p.x, p.y - width, p.z);
      position.setXYZ(i * 2 + 1, p.x, p.y + width, p.z);
    }
    position.needsUpdate = true;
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
  const target = vec(lateral, vertical, -depth)
    .applyEuler(ship.rotation)
    .add(position);
  if (coast.visible)
    target.y = max(
      target.y,
      seaLevel + max(0, elevation(target.x, target.z)) + 44,
    );
  return target;
}
function deployFleet() {
  waves[wave].forEach((kind, index) => {
    const model = buildEnemy(kind);
    const slot = [0, -1, 1, 1.85, -1.85][index];
    const enemy = {
      model,
      slot,
      kind,
      hp: types[kind].health,
      cooldown: 1.4 + index * 0.61,
    };
    model.position.copy(formation(enemy));
    scene.add(model);
    enemies.push(enemy);
  });
}
function clearBattle() {
  for (const list of [enemies, effects, bolts]) {
    for (const item of list) scene.remove(item.model);
    list.length = 0;
  }
  wave = fireDelay = damageFlash = nextWave = 0;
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
function burst(point, count) {
  for (let i = 0; i < count; i++) {
    const model = new T.Mesh(
      cube,
      pigment([0xff6230, 0xffc552, 0xfff6d2][i % 3]),
    );
    model.position.copy(point);
    model.scale.setScalar(1 + random() * 3);
    scene.add(model);
    effects.push({
      model,
      life: 0.22 + random() * 0.48,
      velocity: vec(
        random() - 0.5,
        random() - 0.5,
        random() - 0.5,
      ).multiplyScalar(110),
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
    const start = ship.localToWorld(vec(side * 6, 0, -2));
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
  burst(target, 35);
  soundEffect(155, 0.45);
  scene.remove(locked.model);
  enemies.splice(enemies.indexOf(locked), 1);
  locked = null;
  score++;
  if (!enemies.length) {
    for (const bolt of bolts) scene.remove(bolt.model);
    bolts.length = 0;
    nextWave = 1.7;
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
function battle(dt) {
  for (const enemy of enemies) {
    const model = enemy.model;
    model.position.lerp(
      formation(enemy),
      1 - Math.exp(-dt * (enemy.kind === 0 ? 3.9 : 2.6)),
    );
    model.lookAt(position);
    model.rotateZ((0.32 * sin(clock * 1.6 + enemy.slot)) / (1 + enemy.kind));
    if (mode === "fly" && (enemy.cooldown -= dt) <= 0) {
      volley(enemy);
      enemy.cooldown = types[enemy.kind].interval;
    }
  }
  if (mode !== "fly") return;
  damageFlash = max(0, damageFlash - dt);
  for (const list of [effects, bolts]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      if (item.velocity) item.model.position.addScaledVector(item.velocity, dt);
      if (item.damage && position.distanceTo(item.model.position) < 15) {
        shield = max(0, shield - item.damage);
        damageFlash = 0.32;
        item.life = 0;
        soundEffect(96, 0.26);
      }
      if ((item.life -= dt) <= 0) {
        scene.remove(item.model);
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
  if (nextWave > 0)
    c.fillText(
      wave === 2 ? "함대 격멸" : "다음 적 함대 접근 중",
      w / 2,
      h * 0.24,
    );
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
let launchAltitude = 147;
$("orbit").onclick = () => {
  launchAltitude = launchAltitude === 147 ? 1120 : 147;
  $("orbit").textContent =
    launchAltitude === 147 ? "우주에서 시작" : "해안에서 시작";
  start();
};
function start() {
  if (mode !== "pause") {
    score = heading = pitch = bank = roll = boost = follow = tilt = 0;
    speed = 112;
    position.set(0, launchAltitude, 820);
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
  $("orbit").hidden = state === "pause";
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
  const travel = clamp((abs(value) - 0.1) / 0.9, 0, 1);
  return Math.sign(value) * travel * (0.65 + 0.35 * travel);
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
  if (max(abs(position.x), abs(position.z)) < coastSize / 2) {
    const ground = max(0, elevation(position.x, position.z));
    position.y = max(position.y, seaLevel + ground + 48);
  }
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
      bank = 0.22 * sin(clock * 0.72) - 0.27;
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
  engineGlow.uniforms.power.value = boost;
  flames.forEach((f, i) => {
    const length = (1.06 + boost * 1.46) * (1 + 0.1 * sin(clock * 65 + i));
    f.position.z = 5.5 + ((i % 5) + 0.5) * length;
    f.scale.z = length * 1.2;
  });
  if (mode === "fly") updateTrails();
  for (const trail of trails) trail.ribbon.visible = mode !== "ready";
  camera.fov = (innerWidth < 650 ? 84 : 72) + boost * 14;
  camera.updateProjectionMatrix();
  if (cockpit) {
    camera.position.copy(position);
    camera.rotation.copy(ship.rotation);
  } else {
    const distance = innerWidth < 650 ? 38 : 33;
    camera.rotation.set(tilt - 0.235, follow, bank * 0.29, "YXZ");
    camera.position
      .copy(position)
      .add(vec(0, 2.8, distance).applyQuaternion(camera.quaternion));
  }
  sky.position.copy(camera.position);
  updateAtmosphere();
  updateWorlds();
  if (dust.visible) updateDust();
  camera.updateMatrixWorld();
  if (mode === "ready" || mode === "fly") battle(dt);
  renderer.render(scene, camera);
  instruments();
}
deployFleet();
requestAnimationFrame(frame);
