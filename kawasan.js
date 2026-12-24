// Kawasan transmigrasi. Lahan, jalan, tambak, kampung nelayan dan instalasi air dibuat di Blender (kawasan-model.js);
// letak rumah dan mangrove memakai data yang sama dari Blender (kawasan-data.js). Adaptasi dari foto udara, bukan peta terukur.
// Koordinat kawasan: x = timur, z = selatan; laut di utara (z negatif). Satuan meter.
// Butiran halus pada permukaan yang dilihat dari dekat: mengalikan warna dengan derau di beberapa skala (meter),
// dan untuk dinding menambah noda tanah tipis di dekat lantai.
export function addDetail(mat, grain, o) {
  const f = v => Number(v).toFixed(3);
  mat.onBeforeCompile = sh => {
    sh.uniforms.tGrain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDw; varying vec3 vDl;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vDl = transformed; vec4 dw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n dw = instanceMatrix * dw;\n#endif\n vDw = (modelMatrix * dw).xyz;');
    const wall = o.wall ? `float gy = texture2D(tGrain, vec2(vDl.x + vDl.z, vDl.y) / 2.6).r; float gz = texture2D(tGrain, vec2(vDl.x + vDl.z, vDl.y * 0.25) / 1.1).r;
      float lo = smoothstep(1.0, 0.28, vDl.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.30, 0.20), clamp(lo * (gy * 1.5 - 0.35), 0.0, 0.45)); diffuseColor.rgb *= 0.965 + 0.06 * gz;`
      : `float d1 = texture2D(tGrain, vDw.xz / ${f(o.a)}).r, d2 = texture2D(tGrain, vDw.zx / ${f(o.b)}).r, d3 = texture2D(tGrain, vDw.xz / ${f(o.c)}).r;
      diffuseColor.rgb *= 1.0 + ${f(o.amp)} * ((d1 - 0.5) + (d2 - 0.5) + 0.7 * (d3 - 0.5));`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrain; varying vec3 vDw; varying vec3 vDl;').replace('#include <color_fragment>', '#include <color_fragment>\n' + wall);
  };
  mat.customProgramCacheKey = () => JSON.stringify(o);
  mat.needsUpdate = true;
}
export function buildKawasan(THREE, DATA) {
  const group = new THREE.Group();
  group.name = 'Kawasan';
  const col = hex => new THREE.Color(hex);
  const toHouse = a => ({ x: a[0], y: a[1], z: a[2], yaw: a[3] });
  const doneList = DATA.houses.map(toHouse), shellList = DATA.shells.map(toHouse);
  const SEA_Y = DATA.seaY;

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: 0x5f8793, roughness: 0.2, metalness: 0.15, transparent: true, opacity: 0.8, depthWrite: false }));   // agak bening: dasar dangkal di tepi pantai ikut terlihat
  {   // riak air: peta normal yang bergeser pelan
    const n = 128, cv = document.createElement('canvas'); cv.width = cv.height = n; const cx = cv.getContext('2d'), im = cx.createImageData(n, n), T = 6.28318 / n;
    const h = (x, y) => Math.sin((x * 3 + y * 2) * T) + Math.sin((x * -5 + y * 4) * T + 1) * 0.7 + Math.sin((x * 9 + y * 7) * T + 2) * 0.45 + Math.sin((x * -13 + y * 11) * T) * 0.3;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (y * n + x) * 4; im.data[q] = 128 + (h(x - 1, y) - h(x + 1, y)) * 90; im.data[q + 1] = 128 + (h(x, y - 1) - h(x, y + 1)) * 90; im.data[q + 2] = 255; im.data[q + 3] = 255; }
    cx.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14000 / 330, 14000 / 330); t.anisotropy = 8;
    sea.material.normalMap = t; sea.material.normalScale.set(0.05, 0.05); sea.material.roughness = 0.34;
  }
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshBasicMaterial({ color: 0x3c565b }));   // dasar laut dalam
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
  const GRID = { fine: { x0: -650, z0: -420, step: 6.5, nx: 201, nz: 167, h: null }, east: { x0: 650, z0: -251, step: 6.5, nx: 118, nz: 165, h: null }, south: { x0: -201.5, z0: 665.5, step: 6.5, nx: 132, nz: 25, h: null }, coarse: { x0: -1300, z0: -750, step: 20, nx: 152, nz: 101, h: null } };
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
    if (Number.isNaN(h)) h = sample(GRID.east, _loc.x, _loc.z);
    if (Number.isNaN(h)) h = sample(GRID.south, _loc.x, _loc.z);
    if (Number.isNaN(h)) h = sample(GRID.coarse, _loc.x, _loc.z);
    if (Number.isNaN(h)) h = SEA_Y;
    return Math.max(h, SEA_Y) + group.position.y;
  }
  const grain = grainTexture();
  function addModel(scene) {
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh && o.name === 'Lahan') fillGrid(GRID.fine, o); if (o.isMesh && o.name === 'Lahan_Timur') fillGrid(GRID.east, o); if (o.isMesh && o.name === 'Lahan_Selatan') fillGrid(GRID.south, o); if (o.isMesh && o.name === 'Lahan_Luar') fillGrid(GRID.coarse, o); });
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.receiveShadow = /^(Lahan|Jalan)/.test(o.name);
      if (/^Lahan/.test(o.name)) { o.material.bumpMap = grain; o.material.bumpScale = 2.6; o.material.roughness = 1; if (o.material.map) o.material.map.anisotropy = 8; addDetail(o.material, grain, { a: 5.3, b: 1.35, c: 47, amp: 0.55 }); }
      if (/^Jalan/.test(o.name)) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; o.material.polygonOffsetUnits = -2; o.material.side = THREE.DoubleSide; addDetail(o.material, grain, { a: 2.1, b: 0.6, c: 17, amp: 0.38 }); }
    });
    group.add(scene); site = scene; siteShade();
  }
  let site = null, sunDirL = null;
  function siteShade() {
    if (!site || !sunDirL) return; proj(17.63, 1, 0.46, /Tangki_Air|Tutup_Tangki|Bangunan_Pompa|Kantor_Instalasi|Tandon_Kantor|Ruang_Genset|Perpipaan|Lampu_Surya|Dinding_Penahan|Gubuk_Kerja/);
    proj(-3.12, 2, 0.34, /Lantai_Dermaga|Tiang_Pancang|Lampu_Dermaga|Titian|Dermaga_Apung|Tiang_Tambat|Kapal_Nelayan/);
    proj(0.42, 3, 0.42, /Bangunan_Dermaga|Gerbang_Dermaga|Bangunan_Pesisir/);
    (DATA.shade || []).forEach(([y, op, name], i) => proj(y + 0.06, 4 + i, op, new RegExp('^' + name + ' '), 0.3));   // fasilitas zona timur, masing-masing di tapak datarnya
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
    list.forEach(o => { const m = new THREE.Mesh(lift ? tall(o.geometry) : o.geometry, mat); m.matrixAutoUpdate = false; m.matrix.copy(P4).multiply(inv.clone().multiply(o.matrixWorld)); m.frustumCulled = false; m.renderOrder = 2; group.add(m); });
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
  const WHITE = col(0xe9e8e4), BLUE = new THREE.Color().setRGB(0.02, 0.15, 0.44), ACC = col(0x1a7fc4), YEL = col(0xd9a520), GREY = col(0x8f8f8a), BLACK = col(0x1b1b1d), TANK = col(0xd3391f), DARK = col(0x39424a);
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
    const mk = (geo, material, n, nm) => { const m = new THREE.InstancedMesh(geo, material, n); m.count = 0; m.name = nm; m.receiveShadow = true; m.userData.ids = []; m.frustumCulled = false; group.add(m); return m; };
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
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const u = Math.abs(x - 31.5) / 32, v = Math.abs(y - 31.5) / 32; im.data[(y * 64 + x) * 4 + 3] = 255 * sm((1 - u) / 0.32) * sm((1 - v) / 0.32); }
    c.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv), g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ map: t, color: 0x2a1c12, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const k = 1 / dir.y, sx = -dir.x * k, sz = -dir.z * k, all = [...doneList, ...shellList];
    const a = new THREE.InstancedMesh(g, m, all.length); all.forEach((h, i) => { Q.setFromAxisAngle(UP, h.yaw); a.setMatrixAt(i, M.compose(P.set(h.x + sx * 1.6, h.y + 0.12, h.z + sz * 1.6), Q, S.set(10.4, 1, 11.4))); }); group.add(a); a.userData.d = [sx * 1.6, sz * 1.6]; shadeHouse = a;
    const T = DATA.trees; if (T && T.length) { const b = new THREE.InstancedMesh(g, m, T.length); T.forEach((q, i) => { const r = q[4] * 2.5, h = q[3] + q[4] * 0.6; b.setMatrixAt(i, M.compose(P.set(q[0] + sx * h * 0.8, q[1] + 0.13, q[2] + sz * h * 0.8), Q.identity(), S.set(r, 1, r))); }); b.renderOrder = 1; group.add(b); }
    S.set(1, 1, 1); Q.identity(); hideShade(homeIdx, true);
  }
  function hideShade(i, hide) { if (!shadeHouse) return; const h = doneList[i]; if (hide) M.copy(ZERO); else { const d = shadeHouse.userData.d; Q.setFromAxisAngle(UP, h.yaw); M.compose(P.set(h.x + d[0], h.y + 0.12, h.z + d[1]), Q, S.set(10.4, 1, 11.4)); S.set(1, 1, 1); } shadeHouse.setMatrixAt(i, M); shadeHouse.instanceMatrix.needsUpdate = true; }

  // ---------- tanaman: bentuk dimodelkan di Blender (tanaman-model.js), letak dari data kawasan ----------
  // Pohon bercabang dengan tajuk dari gumpal-gumpal daun, rumpun mangrove, dan semak; digambar sebagai salinan (instancing).
  function addPlants(scene) {
    const geo = {}; let material = null;
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh) { geo[o.name] = o.geometry; material = material || o.material; } });
    if (!material) return;
    material.roughness = 0.95;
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
    // hutan di sekeliling zona timur: tajuk besar
    const R = (DATA.hutan || []).map(b => ({ b, x: b[0], y: b[1], z: b[2] }));
    if (R.length && geo.Rimba && geo.Bakau_Jauh) makeLOD([{ geometry: geo.Rimba, material }], { geometry: geo.Bakau_Jauh, material }, R, t => { Q.setFromAxisAngle(UP, t.b[4]); return M.compose(P.set(t.x, t.y, t.z), Q, S.set(t.b[3], t.b[3] * 1.1, t.b[3])); }, 90, 36, 'Hutan', t => t.b[5], geo.Rimba_Sedang && { geometry: geo.Rimba_Sedang, material, radius: 300, cap: 260 });
    // pohon alpukat: model rapat untuk yang dekat, siluet ringan untuk yang jauh
    const treeM = t => { const tot = t.t[3] + t.t[4] * 1.7, w = tot * Math.min(1.3, Math.max(0.8, t.t[4] * 2.1 / (tot * 0.95))); Q.setFromAxisAngle(UP, (t.k * 2.399) % 6.283); return M.compose(P.set(t.x, t.y, t.z), Q, S.set(w, tot, w)); };
    ['Pohon_A', 'Pohon_B', 'Pohon_C'].forEach((n, v) => {
      const list = (DATA.trees || []).map((t, k) => ({ t, k, x: t[0], y: t[1], z: t[2] })).filter(e => e.k % 3 === v);
      if (geo[n] && geo[n + '_Jauh'] && list.length) makeLOD([{ geometry: geo[n], material }], { geometry: geo[n + '_Jauh'], material }, list, treeM, 75, 7, 'Pohon Alpukat', t => 0.92 + 0.16 * t.t[5]).near[0].castShadow = true;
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
  function setHome(i) { hideShade(homeIdx, false); homeIdx = i; houseLOD.hidden = i; hideShade(i, true); place(); }

  return { group, doneList, total: doneList.length + shellList.length, useDetailed, setHome, addModel, addPlants, surfaceY, roadDist, updateLOD, addShade, grain, sea, get pick() { return [...houseLOD.near, houseLOD.far]; }, get homeIdx() { return homeIdx; },
    toWorld: (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z)) };
}
