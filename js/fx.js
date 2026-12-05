(function () {
  var G = window.Game = window.Game || {};
  var MAX = 300, AMB = 36, F = G.fx = {}, particleLevel = 'medium', emitEvery = 2, emitSerial = 0, ambientLimit = 18;
  var P, C, pa, ca, pts, T = 0, next = AMB;
  var slashMesh = null, slashMat = null, slashT = 0, slashDur = 0.18, slashYaw = 0;
  var CH = 24, chM = null, chD, chCol, chN = 0, chAct = 0, chx = new Float32Array(CH), chy = new Float32Array(CH), chz = new Float32Array(CH), chvx = new Float32Array(CH), chvy = new Float32Array(CH), chvz = new Float32Array(CH), chl = new Float32Array(CH);
  var vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX), life = new Float32Array(MAX), grav = new Float32Array(MAX);
  var bx = new Float32Array(AMB), by = new Float32Array(AMB), bz = new Float32Array(AMB), ph = new Float32Array(AMB), sp = new Float32Array(AMB);
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function particleSpriteTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    var ctx = canvas.getContext('2d');
    var gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.72, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    var texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }

  F.setQuality = function (level) {
    particleLevel = level === 'low' || level === 'high' ? level : 'medium';
    emitEvery = particleLevel === 'low' ? 3 : particleLevel === 'medium' ? 2 : 1;
    ambientLimit = particleLevel === 'low' ? 6 : particleLevel === 'medium' ? 18 : AMB;
    if (pts && pts.material) pts.material.size = particleLevel === 'low' ? 0.18 : particleLevel === 'medium' ? 0.22 : 0.26;
    for (var i = ambientLimit; i < AMB; i++) P[i * 3 + 1] = -1000;
  };
  F.init = function (scene) {
    var i, geo = new THREE.BufferGeometry();
    P = new Float32Array(MAX * 3); C = new Float32Array(MAX * 3);
    for (i = 0; i < MAX; i++) P[i * 3 + 1] = -1000;
    for (i = 0; i < AMB; i++) { bx[i] = 1e9; bz[i] = 1e9; ph[i] = Math.random() * 6.283; sp[i] = rnd(0.6, 1.4); }
    pa = new THREE.BufferAttribute(P, 3); ca = new THREE.BufferAttribute(C, 3);
    geo.setAttribute('position', pa); geo.setAttribute('color', ca);
    var sprite = particleSpriteTexture();
    pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.26, sizeAttenuation: true, map: sprite,
      vertexColors: true, fog: true, transparent: true,
      alphaTest: 0.02, depthWrite: false
    }));
    pts.frustumCulled = false;
    scene.add(pts);
    chM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xffffff }), CH);
    chM.frustumCulled = false; chD = new THREE.Object3D(); chCol = new THREE.Color();
    chD.scale.set(0, 0, 0); chD.updateMatrix();
    for (i = 0; i < CH; i++) { chM.setMatrixAt(i, chD.matrix); chM.setColorAt(i, chCol.setHex(0x808080)); }
    scene.add(chM);
    var sPos = [], sIdx = [], segs = 10, iR = 0.55, oR = 1.0, a0 = -0.95, a1 = 0.95;
    for (i = 0; i <= segs; i++) {
      var u = i / segs, ang = a0 + (a1 - a0) * u, ca2 = Math.cos(ang), sa2 = Math.sin(ang);
      var thick = Math.sin(u * Math.PI), rIn = oR - (oR - iR) * (0.35 + 0.65 * thick);
      sPos.push(sa2 * rIn, 0, -ca2 * rIn, sa2 * oR, 0, -ca2 * oR);
      if (i < segs) { var b2 = i * 2; sIdx.push(b2, b2 + 1, b2 + 2, b2 + 1, b2 + 3, b2 + 2); }
    }
    var sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    sGeo.setIndex(sIdx);
    slashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false });
    slashMesh = new THREE.Mesh(sGeo, slashMat);
    slashMesh.visible = false;
    slashMesh.frustumCulled = false;
    slashMesh.userData.noShadow = true;
    scene.add(slashMesh);
  };
  // block debris: up to 24 pooled cubes (one InstancedMesh), gravity + bounce, 0.8 s
  F.chips = function (x, y, z, color, n) {
    if (!chM) return;
    var i, k, a, s; n = Math.min(CH, n || CH); chCol.setHex(color > 0 ? color : 0x80704f);
    for (i = 0; i < n; i++) {
      k = chN; chN = (chN + 1) % CH; a = rnd(0, 6.283); s = rnd(1, 3.2);
      chx[k] = x + rnd(-0.35, 0.35); chy[k] = y + rnd(-0.2, 0.3); chz[k] = z + rnd(-0.35, 0.35);
      chvx[k] = Math.cos(a) * s; chvy[k] = rnd(2.5, 5); chvz[k] = Math.sin(a) * s; chl[k] = 0.8;
      chM.setColorAt(k, chCol);
    }
    if (chM.instanceColor) chM.instanceColor.needsUpdate = true;
    chAct = CH;
  };
  function chipsUpdate(dt) {
    var i, live = 0, gh, W = G.world, sc;
    for (i = 0; i < CH; i++) {
      if (chl[i] <= 0) continue;
      chl[i] -= dt;
      if (chl[i] <= 0) { chD.scale.set(0, 0, 0); chD.updateMatrix(); chM.setMatrixAt(i, chD.matrix); continue; }
      live++;
      chvy[i] -= 24 * dt; chx[i] += chvx[i] * dt; chy[i] += chvy[i] * dt; chz[i] += chvz[i] * dt;
      gh = W.getHeight(chx[i], chz[i]) + 0.08;
      if (chy[i] < gh && chvy[i] < 0) { chy[i] = gh; chvy[i] *= -0.4; chvx[i] *= 0.6; chvz[i] *= 0.6; }
      sc = chl[i] < 0.2 ? chl[i] / 0.2 : 1;
      chD.position.set(chx[i], chy[i], chz[i]); chD.rotation.set(chl[i] * 7, chl[i] * 5, 0); chD.scale.set(sc, sc, sc); chD.updateMatrix();
      chM.setMatrixAt(i, chD.matrix);
    }
    chM.instanceMatrix.needsUpdate = true;
    if (!live) chAct = 0;
  }
  function emit(x, y, z, ax, ay, az, g, l, r, gg, b) {
    emitSerial++;
    if (emitEvery > 1 && emitSerial % emitEvery !== 0) return;
    var i = next, k = i * 3; next = next + 1 >= MAX ? AMB : next + 1;
    P[k] = x; P[k + 1] = y; P[k + 2] = z; C[k] = r; C[k + 1] = gg; C[k + 2] = b;
    vx[i] = ax; vy[i] = ay; vz[i] = az; grav[i] = g; life[i] = l;
  }
  function clr(c) { return c > 0 ? [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255] : null; }
  // enemy body colour (first spec part) for the death puff
  F.colorOf = function (e) {
    var s = e && e.def && e.def.spec, p = s && s.parts && s.parts[0];
    return p && typeof p.color === 'number' ? p.color : 0xaaaaaa;
  };
  // kinds: hit, death, pickup, dust, blockbreak, blockplace. color = 0xRRGGBB (optional), scale = particle count factor (optional)
  F.burst = function (x, y, z, kind, color, scale) {
    if (!pts) return;
    var c = clr(color), n, i, a, s, e, j, r, g, b, sc = scale || 1;
    if (kind === 'hit') {
      for (i = 0; i < 8; i++) { a = rnd(0, 6.283); e = rnd(-0.2, 1); s = rnd(3, 6); emit(x, y, z, Math.cos(a) * s * (1 - e * 0.4), e * s, Math.sin(a) * s * (1 - e * 0.4), 9, rnd(0.25, 0.45), 1, rnd(0.85, 1), rnd(0.4, 0.8)); }
    } else if (kind === 'death') {
      n = Math.round(14 * sc); r = c ? c[0] : 0.7; g = c ? c[1] : 0.7; b = c ? c[2] : 0.7;
      for (i = 0; i < n; i++) { a = rnd(0, 6.283); s = rnd(1.2, 3.2) * (sc > 1 ? 1.4 : 1); j = rnd(0.8, 1.15); emit(x + rnd(-0.2, 0.2), y + rnd(-0.2, 0.3), z + rnd(-0.2, 0.2), Math.cos(a) * s, rnd(0.8, 3), Math.sin(a) * s, 3, rnd(0.5, 0.9), r * j, g * j, b * j); }
    } else if (kind === 'pickup') {
      for (i = 0; i < 10; i++) { j = rnd(0, 1); emit(x + rnd(-0.3, 0.3), y + rnd(-0.2, 0.2), z + rnd(-0.3, 0.3), rnd(-0.5, 0.5), rnd(1.5, 3), rnd(-0.5, 0.5), -1.5, rnd(0.7, 1.1), 1, 0.85 + j * 0.15, 0.35 + j * 0.6); }
    } else if (kind === 'dust') {
      r = c ? 0.65 * c[0] + 0.35 : 0.78; g = c ? 0.65 * c[1] + 0.35 : 0.74; b = c ? 0.65 * c[2] + 0.35 : 0.66;
      for (i = 0; i < 3; i++) { j = rnd(0.9, 1.1); emit(x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2), rnd(-0.9, 0.9), rnd(0.6, 1.2), rnd(-0.9, 0.9), 2.5, rnd(0.3, 0.5), r * j, g * j, b * j); }
    } else if (kind === 'splash') {
      n = Math.round(12 * sc);
      for (i = 0; i < n; i++) { a = rnd(0, 6.283); s = rnd(0.6, 2) * sc; j = rnd(0.9, 1); emit(x + rnd(-0.3, 0.3), y, z + rnd(-0.3, 0.3), Math.cos(a) * s, rnd(2.5, 5) * Math.min(sc, 1.5), Math.sin(a) * s, 12, rnd(0.4, 0.7), 0.7 * j, 0.86 * j, j); }
    } else if (kind === 'heal') {
      for (i = 0; i < 10; i++) { a = rnd(0, 6.283); s = rnd(0.25, 0.75); j = rnd(0.85, 1); emit(x + Math.cos(a) * 0.45, y + rnd(0.1, 0.9), z + Math.sin(a) * 0.45, Math.cos(a) * s, rnd(1.4, 2.6), Math.sin(a) * s, -0.6, rnd(0.55, 0.9), 0.35 * j, 0.96 * j, 0.45 * j); }
    } else if (kind === 'blockbreak' || kind === 'blockplace') {
      var brk = kind === 'blockbreak'; n = brk ? 12 : 6; r = c ? c[0] : 0.5; g = c ? c[1] : 0.45; b = c ? c[2] : 0.4;
      for (i = 0; i < n; i++) { a = rnd(0, 6.283); s = brk ? rnd(1.5, 4) : rnd(0.8, 1.8); j = rnd(0.75, 1.1); emit(x + rnd(-0.4, 0.4), y + rnd(-0.3, 0.3), z + rnd(-0.4, 0.4), Math.cos(a) * s, brk ? rnd(2, 4) : rnd(1, 2), Math.sin(a) * s, brk ? 14 : 12, brk ? rnd(0.5, 0.9) : rnd(0.35, 0.55), r * j, g * j, b * j); }
    }
  };
  // Reused 3D melee arc; its geometry/material are created once in init and never allocated per strike.
  F.slash = function (x, y, z, yaw, reach, color) {
    if (!slashMesh || !slashMat) return;
    slashT = slashDur;
    slashYaw = yaw || 0;
    var sc = Math.max(1.2, (reach || 2.2) * 0.88);
    slashMesh.position.set(x, y, z);
    slashMesh.scale.set(sc, 1, sc);
    slashMesh.rotation.set(0.12, slashYaw - 0.35, -0.18);
    if (slashMat.color && slashMat.color.setHex) slashMat.color.setHex(color > 0 ? color : 0xfff2cc);
    slashMat.opacity = 0.78;
    slashMesh.visible = true;
  };
  F.update = function (dt, px, py, pz) {
    if (!pts) return;
    T += dt;
    if (chAct && dt > 0) chipsUpdate(dt);
    if (slashT > 0 && dt > 0 && slashMesh) {
      slashT -= dt;
      if (slashT <= 0) { slashT = 0; slashMesh.visible = false; }
      else {
        var sp2 = 1 - slashT / slashDur;
        slashMesh.rotation.y = slashYaw - 0.35 + sp2 * 0.7;
        if (slashMat) slashMat.opacity = (1 - sp2) * 0.78;
      }
    }
    var D = G.dungeon, inD = D && D.active, W = G.world, night = G.sky ? G.sky.night : 0, i, k, h, dx, dz, bl;
    for (i = 0; i < AMB; i++) { // ambient: pollen by day, fireflies at night
      k = i * 3;
      if (i >= ambientLimit) { P[k + 1] = -1000; continue; }
      if (inD || (night < 0.3 && (i & 1))) { P[k + 1] = -1000; continue; }
      dx = bx[i] - px; dz = bz[i] - pz;
      if (dx * dx + dz * dz > 196) {
        bx[i] = px + rnd(-12, 12); bz[i] = pz + rnd(-12, 12);
        h = W.ow.getHeight(bx[i], bz[i]); if (h < W.SEA) h = W.SEA;
        by[i] = h + 0.5 + rnd(0, 2.2);
      }
      P[k] = bx[i] + Math.sin(T * 0.5 * sp[i] + ph[i]) * 1.3;
      P[k + 1] = by[i] + Math.sin(T * 0.9 * sp[i] + ph[i] * 2) * 0.4;
      P[k + 2] = bz[i] + Math.cos(T * 0.45 * sp[i] + ph[i]) * 1.3;
      bl = 0.25 + 0.75 * Math.max(0, Math.sin(T * 2.2 * sp[i] + ph[i] * 3));
      C[k] = (1 - night) + night * 0.8 * bl; C[k + 1] = (1 - night) * 0.96 + night * bl; C[k + 2] = (1 - night) * 0.7 + night * 0.25 * bl;
    }
    if (dt > 0) for (i = AMB; i < MAX; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt; k = i * 3;
      if (life[i] <= 0) { P[k + 1] = -1000; continue; }
      vy[i] -= grav[i] * dt;
      P[k] += vx[i] * dt; P[k + 1] += vy[i] * dt; P[k + 2] += vz[i] * dt;
    }
    pa.needsUpdate = true; ca.needsUpdate = true;
  };
})();
