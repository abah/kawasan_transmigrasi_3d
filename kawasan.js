// Kawasan transmigrasi. Lahan, jalan, tambak, kampung nelayan dan instalasi air dibuat di Blender (kawasan-model.js);
// letak rumah dan mangrove memakai data yang sama dari Blender (kawasan-data.js). Letak jalan, garis pantai dan pulau: © OpenStreetMap contributors (ODbL).
// Satuan meter; y ke atas. Sumbu dataran diputar: arah utara sebenarnya ada di DATA.utara (x, z), laut di sisi z negatif = tenggara.
// Butiran halus pada permukaan yang dilihat dari dekat: mengalikan warna dengan derau di beberapa skala (meter),
// dan untuk dinding menambah noda tanah tipis di dekat lantai.
// Tekstur rinci tanah (bisa diulang), dicampur menurut jarak. Netral sampai aturTanah() dipanggil: tidak menambah kerja GPU.
// ukuran = meter per ulangan; kuat / kuatNormal = 0..1; jauh = jarak pudar (meter).
const TANAH = { aktif: false, tDetA: { value: null }, tDetN: { value: null }, detP: { value: null } };
// Tambahan kecil pada shader bawaan. vDl = titik dalam benda, vDw = titik dalam kerangka kawasan, vAcak = angka acak tetap per salinan.
// Lampu ruangan (jangkauan 9 m di dalam rumah) tidak pernah sampai ke lahan, jalan, dan hutan: lewati hitungannya di sana, hemat kerja GPU.
let LAMPU = '';
const tanpaLampu = f => LAMPU ? f.replace('#include <lights_fragment_begin>', LAMPU) : f;
function tempel(mat, kunci, grain, o) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.tGrain = { value: grain }; Object.assign(sh.uniforms, o.uni || {});
    const V = 'varying vec3 vDl; varying vec3 vDw; varying float vAcak;\n';
    let v = sh.vertexShader.replace('#include <common>', '#include <common>\n' + V)
      .replace('#include <project_vertex>', `#include <project_vertex>
 vDl = transformed; vec4 dw = vec4(transformed, 1.0); vAcak = 0.5;
#ifdef USE_INSTANCING
 dw = instanceMatrix * dw; vec2 hk = floor(instanceMatrix[3].xz * 4.0); vAcak = fract(sin(dot(mod(hk, 613.0), vec2(12.9898, 78.233))) * 4375.85);
#endif
 vDw = dw.xyz; ${o.vp || ''}`);
    if (o.vn) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vn);
    if (o.vb) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vb);
    sh.vertexShader = v;
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrain;\n' + V + (o.fd || ''));
    for (const [k, c] of [['color_fragment', o.fc], ['roughnessmap_fragment', o.fr], ['normal_fragment_begin', o.fn], ['lights_fragment_end', o.fe], ['opaque_fragment', o.fo]]) if (c) f = f.replace(`#include <${k}>`, `#include <${k}>\n${c}`);
    sh.fragmentShader = tanpaLampu(f);
  };
  mat.customProgramCacheKey = () => 'C:' + kunci; mat.needsUpdate = true;
}
// Atap seng: debu tipis, pudar tidak rata, kilap lebih jelas. Hanya kotoran yang beda; bentuk dan warna dasar semua rumah sama.
const ATAP_WARNA = `{ float k1 = texture2D(tGrain, vDw.xz / 6.7).r, k2 = texture2D(tGrain, vDw.zx / 1.9).r;
  diffuseColor.rgb *= 0.90 + 0.20 * vAcak; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 1.22, 1.04), 0.5 * k1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.31, 0.34), clamp(0.02 + (k1 - 0.46) * 0.26 + (k2 - 0.5) * 0.12, 0.0, 0.15)); }`;
export function rupaAtap(mat, grain) { mat.metalness = 0; mat.roughness = 0.6; mat.color.setRGB(0.80, 0.98, 0.90); if (mat.normalScale) mat.normalScale.set(0.7, 0.7); tempel(mat, 'atap', grain, { fc: ATAP_WARNA }); }
export function addDetail(mat, grain, o) {
  const f = v => Number(v).toFixed(3);
  mat.onBeforeCompile = sh => {
    sh.uniforms.tGrain = { value: grain }; const rinci = o.tanah && TANAH.aktif; if (rinci) Object.assign(sh.uniforms, { tDetA: TANAH.tDetA, tDetN: TANAH.tDetN, detP: TANAH.detP });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDw; varying vec3 vDl;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vDl = transformed; vec4 dw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n dw = instanceMatrix * dw;\n#endif\n vDw = (modelMatrix * dw).xyz;');
    const wall = o.wall ? `float gy = texture2D(tGrain, vec2(vDl.x + vDl.z, vDl.y) / 2.6).r; float gz = texture2D(tGrain, vec2(vDl.x + vDl.z, vDl.y * 0.25) / 1.1).r;
      float lo = smoothstep(1.0, 0.28, vDl.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.30, 0.20), clamp(lo * (gy * 1.5 - 0.35), 0.0, 0.45)); diffuseColor.rgb *= 0.965 + 0.06 * gz;`
      : `float d1 = texture2D(tGrain, vDw.xz / ${f(o.a)}).r, d2 = texture2D(tGrain, vDw.zx / ${f(o.b)}).r, d3 = texture2D(tGrain, vDw.xz / ${f(o.c)}).r;
      diffuseColor.rgb *= 1.0 + ${f(o.amp)} * ((d1 - 0.5) + (d2 - 0.5) + 0.7 * (d3 - 0.5));`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrain; varying vec3 vDw; varying vec3 vDl;').replace('#include <color_fragment>', '#include <color_fragment>\n' + wall);
    if (o.tanah) sh.fragmentShader = tanpaLampu(sh.fragmentShader);
    if (rinci) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDetA; uniform sampler2D tDetN; uniform vec4 detP;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n float detF = exp(-dot(vViewPosition, vViewPosition) / (detP.w * detP.w)); diffuseColor.rgb *= mix(vec3(1.0), texture2D(tDetA, vDw.xz / detP.x).rgb * 2.0, detP.y * detF);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec2 dn = texture2D(tDetN, vDw.xz / detP.x).xy * 2.0 - 1.0; normal = normalize(normal + (viewMatrix * vec4(dn.x, 0.0, dn.y, 0.0)).xyz * detP.z * detF); }');
  };
  mat.customProgramCacheKey = () => JSON.stringify(o) + (o.tanah && TANAH.aktif ? 'R' : '');
  mat.needsUpdate = true;
}
export function buildKawasan(THREE, DATA) {
  const group = new THREE.Group();
  group.name = 'Kawasan';
  LAMPU = THREE.ShaderChunk.lights_fragment_begin.replace('( NUM_POINT_LIGHTS > 0 )', '( 0 > 1 )');
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogFactor = 1.0 - exp(-pow(vFogDepth / fogFar, 1.45)); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;
  const col = hex => new THREE.Color(hex);
  const toHouse = a => ({ x: a[0], y: a[1], z: a[2], yaw: a[3] });
  const doneList = DATA.houses.map(toHouse), shellList = DATA.shells.map(toHouse);
  const SEA_Y = DATA.seaY;

  // air laut: keruh abu-abu kehijauan, dangkal lebih cokelat dan bening di tepi, memantulkan langit berkabut
  const grain = grainTexture();
  const petaRiak = (() => {   // riak air: peta normal yang bergeser pelan
    const n = 128, cv = document.createElement('canvas'); cv.width = cv.height = n; const cx = cv.getContext('2d'), im = cx.createImageData(n, n), T = 6.28318 / n;
    const h = (x, y) => Math.sin((x * 3 + y * 2) * T) + Math.sin((x * -5 + y * 4) * T + 1) * 0.7 + Math.sin((x * 9 + y * 7) * T + 2) * 0.45 + Math.sin((x * -13 + y * 11) * T) * 0.3 + Math.sin((x * 6 - y * 17) * T + 4) * 0.22;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (y * n + x) * 4; im.data[q] = 128 + (h(x - 1, y) - h(x + 1, y)) * 90; im.data[q + 1] = 128 + (h(x, y - 1) - h(x, y + 1)) * 90; im.data[q + 2] = 255; im.data[q + 3] = 255; }
    cx.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const kosong = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); kosong.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tN: { value: petaRiak }, tG: { value: grain }, tD: { value: kosong }, kotak: { value: new THREE.Vector4(0, 0, 1, 1) }, t: { value: 0 }, sinar: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: `varying vec3 vP; varying vec3 vL;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vL = vec3(position.x, 0.0, -position.y); vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D tN; uniform sampler2D tG; uniform sampler2D tD; uniform vec4 kotak; uniform float t; uniform vec3 sinar; varying vec3 vP; varying vec3 vL;
      #include <common>
      #include <fog_pars_fragment>
      void main(){
        vec3 v = cameraPosition - vP; float jr = length(v); v /= jr;
        vec2 p = vL.xz, a = texture2D(tN, p / 19.0 + vec2(t, t * 0.6)).xy - 0.5, b = texture2D(tN, mat2(0.80, 0.60, -0.60, 0.80) * p / 53.0 - vec2(t * 0.5, t * 0.35)).xy - 0.5;
        float angin = texture2D(tG, p / vec2(2300.0, 900.0) + t * 0.01).r * 0.65 + texture2D(tG, p.yx / vec2(610.0, 340.0)).r * 0.35;
        vec2 r2 = (a * 0.55 + b * 0.7) * (0.30 / (1.0 + jr * 0.012)) * (0.55 + 0.9 * angin);
        vec3 n = normalize(vec3(r2.x, 1.0, r2.y));
        float fr = 0.05 + 0.85 * pow(1.0 - max(dot(n, v), 0.0), 2.6); vec3 r = reflect(-v, n);
        vec2 q = (p - kotak.xy) * kotak.zw, tp = min(q, 1.0 - q);
        float d = mix(1.0, texture2D(tD, clamp(q, 0.0, 1.0)).r, smoothstep(0.0, 0.05, min(tp.x, tp.y)));
        vec3 badan = mix(vec3(0.600, 0.590, 0.510), vec3(0.470, 0.555, 0.555), smoothstep(0.02, 0.75, d)) + (angin - 0.5) * 0.10;
        vec3 langit = mix(vec3(0.70, 0.765, 0.785), vec3(0.79, 0.855, 0.875), smoothstep(0.0, 0.45, r.y));
        vec3 c = mix(badan, langit, fr) + vec3(1.0, 0.96, 0.88) * pow(max(dot(r, sinar), 0.0), 70.0) * 0.30;
        float buih = smoothstep(0.045, 0.0, d) * smoothstep(0.42, 0.7, texture2D(tG, p / 5.0 + t * 0.4).r); c = mix(c, vec3(0.80, 0.81, 0.78), buih * 0.45);
        gl_FragColor = vec4(c, mix(0.50, 0.97, smoothstep(0.0, 0.30, d)) + 0.03 * fr);
        #include <fog_fragment>
      }` }));
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshBasicMaterial({ color: 0x55625c }));   // dasar laut dalam
  bed.rotation.x = -Math.PI / 2; bed.position.y = SEA_Y - 7.4; group.add(bed);
  sea.rotation.x = -Math.PI / 2; sea.position.y = SEA_Y; sea.name = 'Laut';
  group.add(sea);

  // model kawasan dari Blender
  // butiran tanah halus: tekstur derau berulang sebagai bump, supaya lahan tidak tampak licin dari dekat
  function grainTexture() {
    const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(n, n);
    const hsh = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
    const oct = (x, y, f, k) => {   // derau nilai yang menyambung di tepi (periodik)
      const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, w = t => t * t * (3 - 2 * t);
      const g = (a, b) => hsh(((a % f) + f) % f, ((b % f) + f) % f, k);
      return (g(i, j) * (1 - w(u)) + g(i + 1, j) * w(u)) * (1 - w(v)) + (g(i, j + 1) * (1 - w(u)) + g(i + 1, j + 1) * w(u)) * w(v);
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 0.5 * oct(x / n, y / n, 8, 1) + 0.3 * oct(x / n, y / n, 24, 2) + 0.2 * oct(x / n, y / n, 64, 3);
      const q = (y * n + x) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = Math.round(v * 255); im.data[q + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2600 / 7, 2000 / 7);
    return t;
  }
  // peta ketinggian lahan (dibaca dari mesh lahan buatan Blender), untuk menjaga kamera tetap di atas tanah
  const GRID = { fine: { x0: -448, z0: -280, step: 5.6, nx: 303, nz: 185, h: null }, coarse: { x0: -1112.33764, z0: -641.73325, step: 17.112887, nx: 152, nz: 101, h: null } };
  function fillGrid(g, mesh) {
    g.h = new Float32Array(g.nx * g.nz).fill(NaN);
    const p = mesh.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      const ix = Math.round((v.x - g.x0) / g.step), iz = Math.round((v.z - g.z0) / g.step);
      if (ix >= 0 && ix < g.nx && iz >= 0 && iz < g.nz) g.h[iz * g.nx + ix] = v.y;
    }
  }
  function sample(g, x, z) {
    if (!g.h) return NaN;
    const fx = (x - g.x0) / g.step, fz = (z - g.z0) / g.step;
    if (fx < 0 || fz < 0 || fx > g.nx - 1 || fz > g.nz - 1) return NaN;
    const ix = Math.min(g.nx - 2, Math.floor(fx)), iz = Math.min(g.nz - 2, Math.floor(fz)), tx = fx - ix, tz = fz - iz;
    const a = g.h[iz * g.nx + ix], b = g.h[iz * g.nx + ix + 1], c = g.h[(iz + 1) * g.nx + ix], d = g.h[(iz + 1) * g.nx + ix + 1];
const t1 = tx > tz ? a + (b - a) * tx + (d - b) * tz : a + (d - c) * tx + (c - a) * tz;
    const t2 = tx + tz < 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
    return Math.max(t1, t2);
  }
  // jarak sebuah titik dunia ke sumbu jalan terdekat
  function roadDist(world) {
    _loc.copy(world); group.worldToLocal(_loc); let m = 1e9;
    for (const [ax, az, bx, bz] of DATA.roads) {
      const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((_loc.x - ax) * dx + (_loc.z - az) * dz) / (dx * dx + dz * dz)));
      m = Math.min(m, Math.hypot(_loc.x - ax - dx * t, _loc.z - az - dz * t));
    }
    return m;
  }
  const _loc = new THREE.Vector3();
  // tinggi permukaan (tanah atau laut) di bawah sebuah titik dunia, dalam koordinat dunia; null bila lahan belum dimuat
  function surfaceY(world) {
    if (!GRID.coarse.h && !GRID.fine.h) return null;
    _loc.copy(world); group.worldToLocal(_loc);
    let h = sample(GRID.fine, _loc.x, _loc.z);
    if (Number.isNaN(h)) h = sample(GRID.coarse, _loc.x, _loc.z);
    if (Number.isNaN(h)) h = SEA_Y;
    return Math.max(h, SEA_Y) + group.position.y;
  }
  // kedalaman air di tepi pantai, dibaca dari mesh lahan yang sama (ikut berubah bila lahan berubah)
  function petaDalam() {
    const g = GRID.coarse; if (!g.h) return; const W = 384, H = 256, bx = (g.nx - 1) * g.step, bz = (g.nz - 1) * g.step, px = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = g.x0 + bx * (i + 0.5) / W, z = g.z0 + bz * (j + 0.5) / H; let h = sample(GRID.fine, x, z); if (Number.isNaN(h)) h = sample(g, x, z);
      const q = (j * W + i) * 4; px[q] = px[q + 1] = px[q + 2] = Number.isNaN(h) ? 255 : 255 * Math.min(1, Math.max(0, (SEA_Y - h) / 4.2)); px[q + 3] = 255;
    }
    const t = new THREE.DataTexture(px, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    const u = sea.material.uniforms; u.tD.value = t; u.kotak.value.set(g.x0, g.z0, 1 / bx, 1 / bz);
  }
  // benda tipis (tiang, kabel) memudar sebelum lebih kecil dari satu piksel, supaya tidak berkedip
  function tipis(o, dekat, jauh) {
    const m = o.material = o.material.clone(); m.alphaToCoverage = true;
    tempel(m, 'tipis' + dekat + '-' + jauh, grain, { vp: `vAcak = 1.0 - smoothstep(${dekat.toFixed(1)}, ${jauh.toFixed(1)}, -mvPosition.z); if (vAcak <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`, fo: 'gl_FragColor.a = vAcak;' });
  }
  // jalan beton: permukaan datar (bukan melengkung seperti pipa), tepi kotor tidak rata, bahu tanah, bercak lumpur
  function rupaJalan(mat) {
    mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2; mat.side = THREE.DoubleSide; mat.roughness = 0.95;
    tempel(mat, 'jalan', grain, { fc: `
      float g1 = texture2D(tGrain, vDw.xz / 2.3).r, g2 = texture2D(tGrain, vDw.zx / 9.0).r, g3 = texture2D(tGrain, vDw.xz / 57.0).r, g4 = texture2D(tGrain, vDw.xz / 0.55).r;
      float tepi = clamp((diffuseColor.r / max(diffuseColor.b, 0.01) - 1.20) / 0.43, 0.0, 1.0) * step(0.2, diffuseColor.r);
      float bahu = smoothstep(0.42, 0.56, tepi + (g1 - 0.5) * 0.34 + (g2 - 0.5) * 0.25);
      vec3 beton = diffuseColor.rgb * vec3(1.12, 1.08, 1.02) * (0.72 + 0.32 * g1 + 0.24 * g4);
      vec3 lumpur = vec3(0.36, 0.245, 0.17);
      beton = mix(beton, lumpur * 1.15, step(0.2, diffuseColor.r) * clamp(smoothstep(0.46, 0.74, g3 * 0.5 + g2 * 0.5) * 0.7 + smoothstep(0.05, 0.5, tepi) * (0.25 + 0.6 * g2), 0.0, 0.72));
      beton *= 1.0 - 0.6 * smoothstep(0.26, 0.42, tepi) * (1.0 - 0.8 * smoothstep(50.0, 200.0, length(vViewPosition))) * (1.0 - bahu);
      diffuseColor.rgb = mix(beton, vec3(0.40, 0.285, 0.205) * (0.62 + 0.38 * g1 + 0.38 * g2), bahu);`,
      fn: `{ vec3 fx = dFdx(vViewPosition), fy = dFdy(vViewPosition), fg = normalize(cross(fx, fy)); vec3 atas = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); fg *= sign(dot(fg, atas) + 1e-5); normal = normalize(mix(fg, atas, 0.55)); }` });
  }
  // daratan jauh: rendah dan samar, dengan bercak hutan
  function rupaJauh(o) {
    const k = /^Daratan_Seberang_Foto/.test(o.name) ? 1 : /^Perbukitan/.test(o.name) ? 0.36 : /^Daratan_Seberang/.test(o.name) ? 0.9 : 0.7;
    if (!/^Pulau/.test(o.name)) { o.scale.y = k; o.position.y = SEA_Y * (1 - k); }
    if (/^Daratan_Seberang_Foto/.test(o.name)) {   // siluet samar: ujungnya melandai ke laut, warnanya memudar ke kabut
      const g = o.geometry = o.geometry.clone(), p = g.attributes.position, v = new THREE.Vector3(), inv = o.matrixWorld.clone().invert(), a = [];
      for (let i = 0; i < p.count; i++) a.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
      const xs = a.map(q => q.x), zs = a.map(q => q.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), dx = x1 - x0, dz = z1 - z0;
      const pos = new Float32Array(p.count * 3), sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
      a.forEach((q, i) => { const u = dx > dz ? (q.x - x0) / dx : (q.z - z0) / dz, w = 0.5 + 0.5 * Math.sin(u * 23) * Math.sin(u * 9 + 1); q.y = SEA_Y - 1 + (q.y - SEA_Y + 1) * sm(Math.min(u, 1 - u) / 0.22) * (0.72 + 0.28 * w); q.applyMatrix4(inv).toArray(pos, i * 3); });
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.material = new THREE.MeshBasicMaterial({ color: 0x7f9498, fog: false }); return;
    }
    if (o.material.userData.c) return; o.material.userData.c = 1; o.material.color.set(/^Perbukitan/.test(o.name) ? 0x74898e : 0x667c80);
    tempel(o.material, 'jauh', grain, { fc: 'diffuseColor.rgb *= 0.5 + 0.5 * texture2D(tGrain, vDw.xz / 310.0).r + 0.5 * texture2D(tGrain, vDw.zx / 77.0).r;' });
  }
  function addModel(scene) {
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh && o.name === 'Lahan') fillGrid(GRID.fine, o); if (o.isMesh && o.name === 'Lahan_Luar') fillGrid(GRID.coarse, o); });
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.receiveShadow = /^(Lahan|Jalan)/.test(o.name);
      if (/^(Daratan|Perbukitan|Pulau)/.test(o.name)) rupaJauh(o);
      if (/^(Tiang_Listrik|Tiang_Zona|Lampu_Jalan)/.test(o.name)) /Tiang_Listrik/.test(o.name) && o.material.name === 'Baja Rangka' ? tipis(o, 60, 190) : tipis(o, 130, 420);
      if (/^(Atap|Kanopi Kapal|Tenda|Terpal Biru)/.test(o.material.name) && !o.material.userData.c && !o.material.map) { o.material.userData.c = 1; o.material.roughness = 0.5; }
      if (o.name === 'Lahan_Sambungan') { o.material = new THREE.MeshStandardMaterial({ color: (location.hash === '#eksisting' ? new THREE.Color().setRGB(0.25, 0.285, 0.165, THREE.SRGBColorSpace) : new THREE.Color().setRGB(0.20, 0.30, 0.17, THREE.SRGBColorSpace)), roughness: 1 }); tempel(o.material, 'sambungan', grain, { fc: 'diffuseColor.rgb *= 0.30 + 0.5 * texture2D(tGrain, vDw.xz / 310.0).r + 0.5 * texture2D(tGrain, vDw.zx / 77.0).r + 0.4 * texture2D(tGrain, vDw.xz / 23.0).r;' }); return; }
      if (/^Lahan/.test(o.name)) { o.material.bumpMap = grain; o.material.bumpScale = 2.6; o.material.roughness = 1; if (o.material.map) o.material.map.anisotropy = 8; addDetail(o.material, grain, { a: 5.3, b: 1.35, c: 47, amp: 0.55, tanah: 1 }); }
      if (/^Jalan/.test(o.name)) rupaJalan(o.material);
    });
    group.add(scene); site = scene; petaDalam(); siteShade();
  }
  // Tekstur rinci tanah: aturTanah({ warna, normal, ukuran: 3, kuat: 0.8, kuatNormal: 0.6, jauh: 90 }).
  // warna = peta terang-gelap linier (NoColorSpace) dengan rata-rata abu-abu 0,5; normal = peta normal (merah = x, hijau = z).
  function aturTanah(p) {
    for (const t of [p.warna, p.normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; }
    TANAH.tDetA.value = p.warna; TANAH.tDetN.value = p.normal; TANAH.detP.value = new THREE.Vector4(p.ukuran ?? 3, p.kuat ?? 0.8, p.kuatNormal ?? 0.6, p.jauh ?? 90); TANAH.aktif = true;
    if (site) site.traverse(o => { if (o.isMesh && /^Lahan/.test(o.name)) o.material.needsUpdate = true; });
  }
  let site = null, sunDirL = null;
  function siteShade() {
    if (!site || !sunDirL) return; proj(DATA.hp, 1, 0.36, /Tangki_Air|Tutup_Tangki|Bangunan_Pompa|Kantor_Instalasi|Tandon_Kantor|Ruang_Genset|Perpipaan|Lampu_Surya|Dinding_Penahan|Gubuk_Kerja/);
    proj(-3.12, 2, 0.24, /Lantai_Dermaga|Tiang_Pancang|Lampu_Dermaga|Titian|Dermaga_Apung|Tiang_Tambat|Kapal_Nelayan/);
    proj(0.42, 3, 0.34, /Bangunan_Dermaga|Gerbang_Dermaga|Bangunan_Pesisir/);
    (DATA.shade || []).forEach(([y, op, name], i) => proj(y + 0.06, 4 + i, op * 0.8, new RegExp('^' + name + ' '), 0.3));   // fasilitas zona barat, masing-masing di tapak datarnya
  }
  function proj(y0, ref, op, rx, lift) {   // lift: lantai rendah tidak ikut dibayangkan
    const d = sunDirL, kx = d.x / d.y, kz = d.z / d.y, list = [];
    const mat = new THREE.MeshBasicMaterial({ color: 0x1c1610, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: ref, stencilZPass: THREE.ReplaceStencilOp });
    site.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    site.traverse(o => { if (!o.isMesh) return; let n = ''; for (let q = o; q && q !== site; q = q.parent) n += q.name + ' '; if (rx.test(n) && !/Lampu_Jalan/.test(n)) list.push(o); });
    const P4 = new THREE.Matrix4().set(1, -kx, 0, kx * y0, 0, 0, 0, y0, 0, -kz, 1, kz * y0, 0, 0, 0, 1);
    const tall = g => {
      const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, keep = [], at = i => ix ? ix.getX(i) : i;
      for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (Math.max(p.getY(a), p.getY(b), p.getY(c)) > y0 + lift) keep.push(a, b, c); }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', p); q.setIndex(keep); return q;
    };
    const pos = [], idx = [], v = new THREE.Vector3(), X = new THREE.Matrix4();
    list.forEach(o => {
      const g = lift ? tall(o.geometry) : o.geometry, p = g.attributes.position, b = pos.length / 3, n = g.index ? g.index.count : p.count; X.copy(P4).multiply(inv.clone().multiply(o.matrixWorld));
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(X); pos.push(v.x, v.y, v.z); }
      for (let i = 0; i < n; i++) idx.push(b + (g.index ? g.index.getX(i) : i));
    });
    if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.renderOrder = 2; group.add(m);
  }

  // ---------- geometri rumah sederhana (untuk ratusan rumah lain) ----------
  function colored(build) {
    const pos = [], colr = [];
    const tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) colr.push(k.r, k.g, k.b); };
    const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
    const box = (x0, x1, y0, y1, z0, z1, k) => {
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], k);
    };
    build({ tri, quad, box });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.computeVertexNormals();
    return g;
  }
  const WHITE = col(0xe9e8e4), BLUE = new THREE.Color().setRGB(0.006, 0.092, 0.245), ACC = col(0x1a7fc4), YEL = col(0xd9a520), GREY = col(0x8f8f8a), BLACK = col(0x1b1b1d), TANK = col(0xd3391f), DARK = col(0x39424a);
  const houseGeo = colored(({ tri, quad, box }) => {
    box(-3.12, 3.12, 0, 0.3, -3.62, 3.62, GREY);
    box(-3, 3, 0.3, 3.05, -3.5, 3.5, WHITE);
    box(-3.6, 3.6, 2.9, 3.06, -4.1, 4.1, YEL);
    // atap limas + pelana depan
    const e = 3.05, r = 5.13, A = [-3.6, e, 4.1], B = [3.6, e, 4.1], C = [3.6, e, -4.1], D = [-3.6, e, -4.1], R1 = [0.8, r, 0.5], R2 = [0.8, r, -0.5], G = [0.8, r, 4.7];
    quad(D, A, R1, R2, BLUE); tri(C, D, R2, BLUE); quad([3.6, e, 4.7], C, R2, G, BLUE); tri(A, [-2, e, 4.1], R1, BLUE);
    quad([-2, e, 4.7], G, R1, [-2, e, 4.1], BLUE);
    tri([-1.9, e, 4.05], [3.5, e, 4.05], [0.8, r - 0.08, 4.05], WHITE);
    // aksen biru, portal, pintu dan jendela
    box(-0.95, 0.03, 0.3, 3.0, 3.5, 3.53, ACC); box(-0.1, 2.08, 2.44, 2.57, 3.5, 4.3, ACC); box(1.93, 2.08, 0.3, 2.44, 3.5, 4.3, ACC);
    box(-2.35, -1.55, 1.3, 2.45, 3.5, 3.52, DARK); box(1.15, 1.8, 0.9, 2.4, 3.5, 3.52, DARK); box(2.25, 2.85, 0.9, 2.4, 3.5, 3.52, DARK);
    box(-0.2, 2.4, 0, 0.3, 3.5, 4.8, GREY);
  });
  const tankGeo = colored(({ tri, quad, box }) => {
    // menara air + tandon
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(-6.6 + sx * 0.75 - 0.06, -6.6 + sx * 0.75 + 0.06, 0, 2.6, -2.5 + sz * 0.75 - 0.06, -2.5 + sz * 0.75 + 0.06, BLACK);
    box(-7.4, -5.8, 2.55, 2.65, -3.3, -1.7, BLACK);
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, p = a => [-6.6 + 0.6 * Math.cos(a), 0, -2.5 + 0.6 * Math.sin(a)];
      const q0 = p(a0), q1 = p(a1);
      quad([q1[0], 2.65, q1[2]], [q0[0], 2.65, q0[2]], [q0[0], 3.85, q0[2]], [q1[0], 3.85, q1[2]], TANK);
      tri([q0[0], 3.85, q0[2]], [-6.6, 4.1, -2.5], [q1[0], 3.85, q1[2]], TANK);
    }
  });
  const shellGeo = colored(({ box }) => {
    box(-3.12, 3.12, 0, 0.3, -3.62, 3.62, GREY);
    box(-3, 3, 0.3, 3.0, -3.5, -3.3, GREY); box(-3, 3, 0.3, 3.0, 3.3, 3.5, GREY); box(-3, -2.8, 0.3, 3.0, -3.3, 3.3, GREY); box(2.8, 3, 0.3, 3.0, -3.3, 3.3, GREY);
  });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  tempel(mat, 'rumah', grain, {
    fc: `float atap = step(3.045, vDl.y) * step(vColor.r * 3.0, vColor.b) * step(0.2, vColor.b);
      if (atap > 0.5) ${ATAP_WARNA}
      else { float gy = texture2D(tGrain, (vDw.xz + vDw.yy) / 2.6).r; diffuseColor.rgb *= mix(1.0, 0.62, smoothstep(2.25, 3.0, vDl.y) * step(vDl.y, 3.06)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.30, 0.20), clamp(smoothstep(1.0, 0.28, vDl.y) * (gy * 1.5 - 0.35), 0.0, 0.45)); }`,
    fr: 'roughnessFactor = mix(roughnessFactor, 0.62, atap);' });
  let homeIdx = DATA.home;
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  const inst = (geo, list, name) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((h, i) => { Q.setFromAxisAngle(UP, h.yaw); M.compose(P.set(h.x, h.y, h.z), Q, S); m.setMatrixAt(i, M); });
    m.instanceMatrix.needsUpdate = true; m.name = name; m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
    return m;
  };
  // Dua tingkat detail: yang dekat kamera memakai model lengkap, yang jauh model ringan dengan siluet sama.
  // Isi kedua kelompok hanya disusun ulang bila daftar yang dekat berubah.
  const lods = [];
  function makeLOD(near, far, list, matrixOf, radius, cap, name, tintOf, mid) {   // mid: tingkat detail tengah (opsional)
    const L = { near: [], far: null, key: '', hidden: -1, list, radius, cap }, tmp = new THREE.Color();
    const mk = (geo, material, n, nm) => { const m = new THREE.InstancedMesh(geo, material, n); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.array.fill(1); m.count = 0; m.name = nm; m.receiveShadow = true; m.userData.ids = []; m.frustumCulled = false; group.add(m); return m; };
    L.far = mk(far.geometry, far.material, list.length, name + ' jauh'); L.near = near.map(p => mk(p.geometry, p.material, cap, name)); if (mid) L.mid = mk(mid.geometry, mid.material, mid.cap, name + ' sedang');
    const fill = (m, ids) => { m.count = ids.length; m.userData.ids = ids; ids.forEach((id, k) => { m.setMatrixAt(k, matrixOf(list[id], id)); if (tintOf) m.setColorAt(k, tmp.setScalar(tintOf(list[id]))); }); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.boundingSphere = null; };
    L.update = (p, force) => {
      const c = []; list.forEach((h, i) => { if (i === L.hidden) return; const d = Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z); if (d < (mid ? mid.radius : radius)) c.push([d, i]); });
      c.sort((a, b) => a[0] - b[0]); const nn = mid ? c.slice(0, cap).filter(e => e[0] < radius) : c.slice(0, cap), ids = nn.map(e => e[1]).sort((a, b) => a - b), md = mid ? c.slice(nn.length, nn.length + mid.cap).map(e => e[1]).sort((a, b) => a - b) : [], key = ids.join() + '|' + md.join() + '|' + L.hidden;
      if (key === L.key && !force) return; L.key = key; const set = new Set([...ids, ...md]); if (mid) fill(L.mid, md);
      L.near.forEach(m => fill(m, ids)); fill(L.far, list.map((_, i) => i).filter(i => i !== L.hidden && !set.has(i)));
    };
    lods.push(L); return L;
  }
  const houseM = h => { Q.setFromAxisAngle(UP, h.yaw); return M.compose(P.set(h.x, h.y, h.z), Q, S.set(1, 1, 1)); };
  let houseLOD = makeLOD([], { geometry: houseGeo, material: mat }, doneList, houseM, 0, 1, 'Rumah Kawasan');
  houseLOD.hidden = homeIdx;
  inst(shellGeo, shellList, 'Rumah Belum Jadi');
  // menara air: hanya di rumah yang terlihat memilikinya pada foto (DATA.tangki); rumah terpilih punya modelnya sendiri
  const tankIds = DATA.tangki || [], tanks = inst(tankGeo, tankIds.map(k => doneList[k]), 'Menara Air');
  function hideTank(i, hide) { const k = tankIds.indexOf(i); if (k < 0) return; const h = doneList[i]; if (hide) M.copy(ZERO); else { Q.setFromAxisAngle(UP, h.yaw); S.set(1, 1, 1); M.compose(P.set(h.x, h.y, h.z), Q, S); } tanks.setMatrixAt(k, M); tanks.instanceMatrix.needsUpdate = true; }
  hideTank(homeIdx, true);
  // salinan model rumah lengkap (geometri digabung per material) untuk rumah-rumah di dekat kamera
  function useDetailed(parts) {
    [...houseLOD.near, houseLOD.far].forEach(m => group.remove(m)); lods.splice(lods.indexOf(houseLOD), 1);
    houseLOD = makeLOD(parts, { geometry: houseGeo, material: mat }, doneList, houseM, 120, 14, 'Rumah Kawasan'); houseLOD.hidden = homeIdx;
  }
  const _cam = new THREE.Vector3();
  function updateLOD(camWorld, force) { group.worldToLocal(_cam.copy(camWorld)); lods.forEach(L => L.update(_cam, force)); }
  // bayangan lembut di tanah untuk rumah dan pohon yang tidak ikut peta bayangan
  let shadeHouse = null;
  function addShade(dir) {
    sunDirL = dir.clone(); siteShade();
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), im = c.createImageData(64, 64), sm = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const u = Math.abs(x - 31.5) / 32, v = Math.abs(y - 31.5) / 32; im.data[(y * 64 + x) * 4 + 3] = 255 * sm((1 - u) / 0.52) * sm((1 - v) / 0.52); }
    c.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv), g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ map: t, color: 0x2a1c12, transparent: true, opacity: 0.44, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const k = 1 / dir.y, sx = -dir.x * k, sz = -dir.z * k, all = [...doneList, ...shellList];
    const a = new THREE.InstancedMesh(g, m, all.length); all.forEach((h, i) => { Q.setFromAxisAngle(UP, h.yaw); a.setMatrixAt(i, M.compose(P.set(h.x + sx * 1.4, h.y + 0.12, h.z + sz * 1.4), Q, S.set(10.8, 1, 11.8))); }); group.add(a); a.userData.d = [sx * 1.4, sz * 1.4]; shadeHouse = a;
    const T = DATA.trees; if (T && T.length) { const b = new THREE.InstancedMesh(g, m, T.length); T.forEach((q, i) => { const r = q[4] * 2.5, h = q[3] + q[4] * 0.6; b.setMatrixAt(i, M.compose(P.set(q[0] + sx * h * 0.8, q[1] + 0.13, q[2] + sz * h * 0.8), Q.identity(), S.set(r, 1, r))); }); b.renderOrder = 1; group.add(b); }
    S.set(1, 1, 1); Q.identity(); hideShade(homeIdx, true);
  }
  function hideShade(i, hide) { if (!shadeHouse) return; const h = doneList[i]; if (hide) M.copy(ZERO); else { const d = shadeHouse.userData.d; Q.setFromAxisAngle(UP, h.yaw); M.compose(P.set(h.x + d[0], h.y + 0.12, h.z + d[1]), Q, S.set(10.8, 1, 11.8)); S.set(1, 1, 1); } shadeHouse.setMatrixAt(i, M); shadeHouse.instanceMatrix.needsUpdate = true; }

  // ---------- tanaman: bentuk dimodelkan di Blender (tanaman-model.js), letak dari data kawasan ----------
  // Pohon bercabang dengan tajuk dari gumpal-gumpal daun, rumpun mangrove, dan semak; digambar sebagai salinan (instancing).
  function addPlants(scene) {
    const geo = {}; let material = null;
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh) { geo[o.name] = o.geometry; material = material || o.material; } });
    if (!material) return;
    // daun memakai bahan Lambert (tanpa pantulan): lebih ringan di GPU; cahaya langit ditambahkan sebagai gradasi atas-bawah
    material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); material.name = 'Tanaman'; const alpukat = material.clone();
    const rupaDaun = (m, kunci, cy, bawah, atas, jenuh, warna, goyang) => { m.side = THREE.DoubleSide; tempel(m, kunci, grain, {
      vn: ` vec3 bola = normalize(vec3(position.x, (position.y - ${cy}) * 1.2 + 0.15, position.z) + 0.0001); objectNormal = normalize(mix(objectNormal, bola, 0.72));`,
      vb: goyang ? ` { float hv = fract(sin(dot(position, vec3(41.3, 17.7, 29.1))) * 91.7); transformed *= 0.90 + 0.26 * hv;
#ifdef USE_INSTANCING
 transformed.y *= 0.82 + 0.42 * fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.73);
#endif
 }` : '',
      fn: 'normal = normalize(vNormal);',
      fe: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(vec3(0.20, 0.165, 0.13), vec3(0.50, 0.57, 0.60), 0.5 + 0.5 * dot(normal, viewMatrix[1].xyz));',
      fc: `{ float daun = smoothstep(0.95, 1.15, diffuseColor.g / max(diffuseColor.r, 0.001)); float d1 = texture2D(tGrain, vDw.xz / 83.0).r, d2 = texture2D(tGrain, (vDw.xz + vDw.yy * 0.7) / 13.0).r, d3 = texture2D(tGrain, (vDw.zx + vDw.yy * 1.3) / 3.1).r;
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, ${jenuh}) * vec3(${warna});
        diffuseColor.rgb *= mix(vec3(1.26, 1.08, 0.70), vec3(0.80, 0.95, 0.96), clamp(0.5 + (d1 - 0.5) * 1.6 + (vAcak - 0.5) * 0.9, 0.0, 1.0));
        diffuseColor.rgb *= (0.45 + 0.40 * d2 + 0.70 * d3) * mix(1.0, mix(0.38, 1.08, smoothstep(${bawah}, ${atas}, vDl.y)), daun); }` }); };
    rupaDaun(material, 'hutan', '0.0', '-0.75', '0.65', '0.50', '0.66, 0.67, 0.74', true); rupaDaun(alpukat, 'alpukat', '0.6', '0.2', '0.85', '0.80', '0.95, 0.95, 0.88', false);
    const TINT = [0.85, 1.0, 0.75, 1.15, 1.2, 1.1], tmp = new THREE.Color();
    const put = (name, list, fn) => {
      if (!geo[name] || !list.length) return;
      const m = new THREE.InstancedMesh(geo[name], material, list.length);
      list.forEach((b, i) => {
        const t = fn(b, i);
        Q.setFromAxisAngle(UP, (t.k * 2.399) % 6.283);
        M.compose(P.set(t.x, t.y, t.z), Q, S.set(t.sx, t.sy, t.sx)); m.setMatrixAt(i, M); m.setColorAt(i, tmp.setScalar(t.tint));
      });
      S.set(1, 1, 1); Q.identity();
      m.name = name; group.add(m);
    };
    const big = DATA.blobs.map((b, k) => [b, k]).filter(e => e[0][3] >= 2), small = DATA.blobs.map((b, k) => [b, k]).filter(e => e[0][3] < 2);
    const clump = ([b, k]) => ({ x: b[0], y: b[1], z: b[2], sx: b[3], sy: b[3] * b[5] * 1.1, tint: TINT[b[4]], k });
    put('Rumpun_A', big.filter(e => e[1] % 2), clump);
    put('Rumpun_B', big.filter(e => !(e[1] % 2)), clump);
    put('Semak', small, ([b, k]) => ({ x: b[0], y: b[1], z: b[2], sx: b[3], sy: b[3] * b[5], tint: TINT[b[4]], k }));
    // hutan bakau di dermaga: [x, y, z, jari-jari, putar, terang]
    const B = (DATA.bakau || []).map(b => ({ b, x: b[0], y: b[1], z: b[2] }));
    if (B.length && geo.Bakau && geo.Bakau_Jauh) makeLOD([{ geometry: geo.Bakau, material }], { geometry: geo.Bakau_Jauh, material }, B, t => { Q.setFromAxisAngle(UP, t.b[4]); return M.compose(P.set(t.x, t.y, t.z), Q, S.set(t.b[3], t.b[3] * 1.15, t.b[3])); }, 85, 90, 'Hutan Bakau', t => t.b[5]);
    // hutan di sekeliling zona barat: tajuk besar
    const R = (DATA.hutan || []).map(b => ({ b, x: b[0], y: b[1], z: b[2] }));
    if (R.length && geo.Rimba && geo.Bakau_Jauh) makeLOD([{ geometry: geo.Rimba, material }], { geometry: geo.Bakau_Jauh, material }, R, t => { Q.setFromAxisAngle(UP, t.b[4]); return M.compose(P.set(t.x, t.y, t.z), Q, S.set(t.b[3], t.b[3] * 1.1, t.b[3])); }, 90, 36, 'Hutan', t => t.b[5], geo.Rimba_Sedang && { geometry: geo.Rimba_Sedang, material, radius: 300, cap: 260 });
    // pohon alpukat: model rapat untuk yang dekat, siluet ringan untuk yang jauh
    const treeM = t => { const tot = t.t[3] + t.t[4] * 1.7, w = tot * Math.min(1.3, Math.max(0.8, t.t[4] * 2.1 / (tot * 0.95))); Q.setFromAxisAngle(UP, (t.k * 2.399) % 6.283); return M.compose(P.set(t.x, t.y, t.z), Q, S.set(w, tot, w)); };
    ['Pohon_A', 'Pohon_B', 'Pohon_C'].forEach((n, v) => {
      const list = (DATA.trees || []).map((t, k) => ({ t, k, x: t[0], y: t[1], z: t[2] })).filter(e => e.k % 3 === v);
      if (geo[n] && geo[n + '_Jauh'] && list.length) makeLOD([{ geometry: geo[n], material: alpukat }], { geometry: geo[n + '_Jauh'], material: alpukat }, list, treeM, 75, 7, 'Pohon Alpukat', t => 0.92 + 0.16 * t.t[5]).near[0].castShadow = true;
    });
  }

  // ---------- letakkan kawasan sehingga rumah terpilih tepat di titik rumah detail ----------
  // rumah detail: depan menghadap +z, pusat badan rumah di (0, 0, -3.5)
  function place() {
    const h = doneList[homeIdx];
    group.rotation.y = -h.yaw;
    const c0 = new THREE.Vector3(h.x, h.y, h.z).applyAxisAngle(UP, -h.yaw);
    group.position.set(-c0.x, -c0.y - 0.04, -3.5 - c0.z);
    group.updateMatrixWorld(true);
  }
  place();
  function setHome(i) { hideShade(homeIdx, false); hideTank(homeIdx, false); homeIdx = i; houseLOD.hidden = i; hideShade(i, true); hideTank(i, true); place(); }

  return { aturTanah, riak: (now, arah) => { sea.material.uniforms.t.value = now * 0.000012; if (arah) sea.material.uniforms.sinar.value.copy(arah); }, group, doneList, total: doneList.length + shellList.length, useDetailed, setHome, addModel, addPlants, surfaceY, roadDist, updateLOD, addShade, grain, sea, get pick() { return [...houseLOD.near, houseLOD.far]; }, get homeIdx() { return homeIdx; },
    utaraDunia: () => new THREE.Vector3(DATA.utara[0], 0, DATA.utara[1]).transformDirection(group.matrixWorld),
    toWorld: (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z)) };
}
