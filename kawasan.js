// Kawasan transmigrasi. Lahan, jalan, tambak, kampung nelayan dan instalasi air dibuat di Blender (kawasan-model.js);
// letak rumah dan mangrove memakai data yang sama dari Blender (kawasan-data.js). Adaptasi dari foto udara, bukan peta terukur.
// Koordinat kawasan: x = timur, z = selatan; laut di utara (z negatif). Satuan meter.
export function buildKawasan(THREE, DATA) {
  const group = new THREE.Group();
  group.name = 'Kawasan';
  const col = hex => new THREE.Color(hex);
  const toHouse = a => ({ x: a[0], y: a[1], z: a[2], yaw: a[3] });
  const doneList = DATA.houses.map(toHouse), shellList = DATA.shells.map(toHouse);
  const SEA_Y = DATA.seaY;

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: 0x5f8793, roughness: 0.2, metalness: 0.15, transparent: true, opacity: 0.8, depthWrite: false }));   // agak bening: dasar dangkal di tepi pantai ikut terlihat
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
  const GRID = { fine: { x0: -650, z0: -420, step: 6.5, nx: 201, nz: 167, h: null }, coarse: { x0: -1300, z0: -750, step: 20, nx: 131, nz: 101, h: null } };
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
    return Math.max(a, b, c, d) * 0 + (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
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
  function addModel(scene) {
    const grain = grainTexture();
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh && o.name === 'Lahan') fillGrid(GRID.fine, o); if (o.isMesh && o.name === 'Lahan_Luar') fillGrid(GRID.coarse, o); });
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.receiveShadow = /^(Lahan|Jalan)/.test(o.name);
      if (/^Lahan/.test(o.name)) { o.material.bumpMap = grain; o.material.bumpScale = 2.2; o.material.roughness = 1; o.material.needsUpdate = true; }
      if (/^Jalan/.test(o.name)) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; o.material.polygonOffsetUnits = -2; o.material.side = THREE.DoubleSide; }
    });
    group.add(scene);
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
  const WHITE = col(0xe9e8e4), BLUE = new THREE.Color().setRGB(0.05, 0.27, 0.74), ACC = col(0x1a7fc4), YEL = col(0xd9a520), GREY = col(0x8f8f8a), BLACK = col(0x1b1b1d), TANK = col(0xd3391f), DARK = col(0x39424a);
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
  // rumah terpilih digambar oleh model detail interaktif, jadi salinannya di kapling itu disembunyikan
  let pick = [inst(houseGeo, doneList, 'Rumah Kawasan')];
  const hideHome = () => pick.forEach(m => { m.setMatrixAt(homeIdx, ZERO); m.instanceMatrix.needsUpdate = true; });
  const showAt = i => { const h = doneList[i]; Q.setFromAxisAngle(UP, h.yaw); M.compose(P.set(h.x, h.y, h.z), Q, S.set(1, 1, 1)); pick.forEach(m => { m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; }); };
  hideHome();
  inst(shellGeo, shellList, 'Rumah Belum Jadi');
  // ganti rumah sederhana dengan salinan model rumah detail (geometri digabung per material)
  function useDetailed(parts) {
    pick.forEach(m => { group.remove(m); });
    pick = parts.map((p, i) => { const m = inst(p.geometry, doneList, 'Rumah Salinan ' + i); m.material = p.material; return m; });
    hideHome();
  }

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
    const T = (DATA.trees || []).map((t, k) => [t, k]);
    const tree = ([t, k]) => { const tot = t[3] + t[4] * 1.7; return { x: t[0], y: t[1], z: t[2], sx: tot * Math.min(1.3, Math.max(0.8, t[4] * 2.1 / (tot * 0.95))), sy: tot, tint: 0.92 + 0.16 * t[5], k }; };
    ['Pohon_A', 'Pohon_B', 'Pohon_C'].forEach((n, v) => put(n, T.filter(e => e[1] % 3 === v), tree));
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
  function setHome(i) { showAt(homeIdx); homeIdx = i; hideHome(); place(); }

  return { group, doneList, total: doneList.length + shellList.length, useDetailed, setHome, addModel, addPlants, surfaceY, get pick() { return pick; }, get homeIdx() { return homeIdx; },
    toWorld: (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z)) };
}
