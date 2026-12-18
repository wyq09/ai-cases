// Luxury obsidian mirror stage with REAL planar reflection render target,
// rotating jewelry-gallery light halos, sweeping volumetric beams, racing gold pylons,
// bouncing diamond/gold tire sparks, and floating prism dust.

function buildStage(renderer, scene, theme) {
  const S = window.PELICAN_SHADERS;
  const T = window.PELICAN_TEXTURES;

  // 1. Aurora / Luxury Studio Sky Dome
  const domeMat = S.createStudioDomeMaterial(theme);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(58, 36, 24), domeMat);
  scene.add(dome);

  // 2. Real-time planar mirror floor (y = 0)
  const mirrorSize = Math.min(1024, Math.max(512, Math.floor(window.innerWidth * 0.7)));
  const mirrorTarget = new THREE.WebGLRenderTarget(mirrorSize, mirrorSize, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const runwayTex = T.createRunwayTexture();
  const floorMat = S.createMirrorFloorMaterial(runwayTex, theme);
  floorMat.uniforms.uMirrorTex.value = mirrorTarget.texture;

  const floorGeo = new THREE.PlaneGeometry(140, 120);
  floorGeo.rotateX(-Math.PI * 0.5);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'obsidian_mirror_floor';
  scene.add(floorMesh);

  // Subtle shadow-catcher plane right above floor for grounded contact shadows under tires
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8),
    new THREE.ShadowMaterial({ opacity: 0.45 })
  );
  shadowCatcher.rotation.x = -Math.PI * 0.5;
  shadowCatcher.position.y = 0.002;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  // Mirror camera & projective texture matrix helper
  const mirrorCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0
  );
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // 3. Rotating Giant Halo Light Rings (cast dramatic sweeping gleams across titanium!)
  const ringGroup = new THREE.Group();
  ringGroup.position.set(0, 3.8, -1.8);
  scene.add(ringGroup);

  const ringMatA = new THREE.MeshBasicMaterial({
    color: new THREE.Color(theme.ringColorA).multiplyScalar(1.95),
  });
  const ringMatB = new THREE.MeshBasicMaterial({
    color: new THREE.Color(theme.ringColorB).multiplyScalar(1.85),
  });

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.045, 10, 96), ringMatA);
  ringA.rotation.x = 0.25;
  ringGroup.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.036, 10, 96), ringMatB);
  ringB.rotation.set(-0.38, 0.52, 0.14);
  ringGroup.add(ringB);

  const floorRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.022, 8, 96),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.ringColorA).multiplyScalar(1.55) })
  );
  floorRing.rotation.x = Math.PI * 0.5;
  floorRing.position.y = 0.015;
  scene.add(floorRing);

  // 4. Sweeping Volumetric Light Cones
  const beams = [];
  const beamConfigs = [
    { pos: [-5.5, 9.5, -4.5], target: [0.0, 0.6, 0], color: theme.beamColorA, op: 0.13, speed: 0.55, phase: 0 },
    { pos: [5.5, 9.5, -4.2], target: [0.2, 0.8, 0], color: theme.beamColorB, op: 0.12, speed: -0.48, phase: 2.1 },
    { pos: [0.0, 10.5, 5.8], target: [0.1, 1.4, 0], color: 0xffffff, op: 0.08, speed: 0.35, phase: 4.0 },
  ];
  beamConfigs.forEach((cfg) => {
    const geo = new THREE.CylinderGeometry(0.18, 2.8, 12.5, 24, 1, true);
    geo.translate(0, -6.25, 0);
    const mat = S.createVolumetricBeamMaterial(cfg.color, cfg.op);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...cfg.pos);
    scene.add(mesh);
    beams.push({ mesh, mat, cfg });
  });

  // 5. Scrolling roadside golden light pylons (amplify sense of speed & zero-slip!)
  const pylonCount = 12;
  const pylonSpacing = 4.0;
  const pylonSpan = pylonCount * pylonSpacing;
  const pylonGeo = new THREE.OctahedronGeometry(0.14, 0);
  const pylonStemGeo = new THREE.BoxGeometry(0.055, 1.35, 0.055);
  const pylonGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffd56c,
    metalness: 0.96,
    roughness: 0.14,
  });
  const pylonGemMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(theme.ringColorA).multiplyScalar(2.15),
  });
  const pylons = [];
  for (let i = 0; i < pylonCount; i++) {
    [-3.75, 3.75].forEach((z) => {
      const grp = new THREE.Group();
      const stem = new THREE.Mesh(pylonStemGeo, pylonGoldMat);
      stem.position.y = 0.675;
      grp.add(stem);
      const gem = new THREE.Mesh(pylonGeo, pylonGemMat);
      gem.position.y = 1.52;
      grp.add(gem);
      grp.position.set(-pylonSpan * 0.5 + i * pylonSpacing, 0, z);
      scene.add(grp);
      pylons.push({ grp, gem, baseX: -pylonSpan * 0.5 + i * pylonSpacing, idx: i });
    });
  }

  // 6. Bouncing gold & diamond sparks sprayed from tire contact points!
  const sparkCount = 180;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkColors = new Float32Array(sparkCount * 3);
  const sparkData = [];
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 0.22,
    map: T.createStarSpriteTexture(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);

  const sparklePalette = [
    new THREE.Color(0xfff4b0).multiplyScalar(2.6),
    new THREE.Color(0xffffff).multiplyScalar(3.2),
    new THREE.Color(0x69e8ff).multiplyScalar(2.8),
    new THREE.Color(0xff77d6).multiplyScalar(2.5),
  ];

  const resetSpark = (sp, idx, originX, speed) => {
    sp.x = originX + (Math.random() - 0.5) * 0.14;
    sp.y = 0.03 + Math.random() * 0.08;
    sp.z = (Math.random() - 0.5) * 0.16;
    const kick = 1.6 + speed * 0.85 + Math.random() * 3.0;
    sp.vx = -kick;
    sp.vy = 0.55 + Math.random() * (1.8 + speed * 0.25);
    sp.vz = (Math.random() - 0.5) * 1.9;
    sp.life = 0.25 + Math.random() * 0.75;
    sp.maxLife = sp.life;
    const c = sparklePalette[idx % sparklePalette.length];
    sparkColors[idx * 3] = c.r;
    sparkColors[idx * 3 + 1] = c.g;
    sparkColors[idx * 3 + 2] = c.b;
  };

  for (let i = 0; i < sparkCount; i++) {
    const sp = { x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 };
    resetSpark(sp, i, i % 3 === 0 ? 1.24 : -1.12, 2.0);
    sp.life *= Math.random();
    sparkData.push(sp);
  }
  sparkGeo.attributes.color.needsUpdate = true;

  // 7. Ambient floating prism bokeh motes racing past the bike
  const moteCount = 120;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteSpeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 24;
    motePos[i * 3 + 1] = 0.35 + Math.random() * 5.8;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    moteSpeeds[i] = 0.6 + Math.random() * 1.1;
    const c = sparklePalette[i % sparklePalette.length];
    moteCol[i * 3] = c.r * 0.55;
    moteCol[i * 3 + 1] = c.g * 0.55;
    moteCol[i * 3 + 2] = c.b * 0.55;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.16,
    map: T.createStarSpriteTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // --- Theme update ---
  function applyTheme(nextTheme) {
    domeMat.uniforms.uTop.value.setHex(nextTheme.bgTop);
    domeMat.uniforms.uHorizon.value.setHex(nextTheme.bgHorizon);
    domeMat.uniforms.uBottom.value.setHex(nextTheme.bgBottom);
    domeMat.uniforms.uGlowA.value.setHex(nextTheme.domeGlowA);
    domeMat.uniforms.uGlowB.value.setHex(nextTheme.domeGlowB);
    domeMat.uniforms.uGlowC.value.setHex(nextTheme.domeGlowC);

    floorMat.uniforms.uTint.value.setHex(nextTheme.floorTint);
    floorMat.uniforms.uHorizon.value.setHex(nextTheme.bgHorizon);
    floorMat.uniforms.uGold.value.setHex(nextTheme.ringColorA);
    floorMat.uniforms.uCyan.value.setHex(nextTheme.ringColorB);

    ringMatA.color.setHex(nextTheme.ringColorA).multiplyScalar(1.95);
    ringMatB.color.setHex(nextTheme.ringColorB).multiplyScalar(1.85);
    floorRing.material.color.setHex(nextTheme.ringColorA).multiplyScalar(1.55);
    pylonGemMat.color.setHex(nextTheme.ringColorA).multiplyScalar(2.15);

    beams[0].mat.uniforms.uColor.value.setHex(nextTheme.beamColorA);
    beams[1].mat.uniforms.uColor.value.setHex(nextTheme.beamColorB);
  }

  function update(dt, time, groundDist, wheelSpeed, sparkRate, rideHeight, burstActive) {
    // 1. Scroll runway strictly synchronized with wheel ground displacement (zero slip!)
    floorMat.uniforms.uScrollX.value = groundDist;
    floorMat.uniforms.uTime.value = time;
    floorMat.uniforms.uBikePos.value.set(0, rideHeight, 0);
    domeMat.uniforms.uTime.value = time;

    // 2. Rotate luxury halo rings & sweep volumetric beams
    ringA.rotation.z = time * 0.28;
    ringB.rotation.z = -time * 0.22;
    ringGroup.rotation.y = Math.sin(time * 0.25) * 0.32;

    beams.forEach((b) => {
      b.mat.uniforms.uTime.value = time;
      const sway = Math.sin(time * b.cfg.speed + b.cfg.phase);
      const tx = b.cfg.target[0] + sway * 1.65;
      const tz = b.cfg.target[2] + Math.cos(time * b.cfg.speed * 0.8 + b.cfg.phase) * 0.85;
      b.mesh.lookAt(tx, b.cfg.target[1], tz);
      // Cylinder points along -Y so rotate X +90° after lookAt
      b.mesh.rotateX(Math.PI * 0.5);
    });

    // 3. Scroll side pylons with exact groundDist
    for (let i = 0; i < pylons.length; i++) {
      const p = pylons[i];
      let x = p.baseX - (groundDist % pylonSpan);
      if (x < -pylonSpan * 0.5) x += pylonSpan;
      if (x > pylonSpan * 0.5) x -= pylonSpan;
      p.grp.position.x = x;
      p.gem.rotation.y = time * 2.2 + p.idx;
      p.gem.position.y = 1.52 + Math.sin(time * 3.0 + p.idx) * 0.08;
    }

    // 4. Physics update for bouncing gold/diamond sparks
    const rateScale = Math.min(2.8, sparkRate * (burstActive ? 1.85 : 1.0));
    sparkMat.size = 0.19 + 0.10 * Math.min(2.0, sparkRate);
    for (let i = 0; i < sparkCount; i++) {
      const sp = sparkData[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        if (wheelSpeed > 0.25 || burstActive) {
          resetSpark(sp, i, i % 4 === 0 ? 1.24 : -1.12, wheelSpeed * rateScale);
        } else {
          sp.y = -20;
        }
      } else {
        sp.vy -= 9.8 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;
        if (sp.y < 0.02) {
          sp.y = 0.02;
          sp.vy = Math.abs(sp.vy) * 0.42;
          sp.vx *= 0.85;
        }
      }
      sparkPositions[i * 3] = sp.x;
      sparkPositions[i * 3 + 1] = sp.y;
      sparkPositions[i * 3 + 2] = sp.z;
    }
    sparkGeo.attributes.position.needsUpdate = true;

    // 5. Ambient floating prism motes
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] -= wheelSpeed * 0.72 * moteSpeeds[i] * dt + 0.15 * dt;
      motePos[i * 3 + 1] += Math.sin(time * 1.4 + i) * 0.12 * dt;
      if (motePos[i * 3] < -12) motePos[i * 3] += 24;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }

  /**
   * Renders the real mirrored scene from below y = 0 into mirrorTarget.
   */
  const _camPos = new THREE.Vector3();
  const _camDir = new THREE.Vector3();
  const _lookAt = new THREE.Vector3();
  function renderMirror(mainCamera) {
    if (mainCamera.position.y <= 0.05) return;

    floorMesh.visible = false;
    shadowCatcher.visible = false;

    mainCamera.getWorldPosition(_camPos);
    mainCamera.getWorldDirection(_camDir);

    mirrorCamera.fov = mainCamera.fov;
    mirrorCamera.aspect = mainCamera.aspect;
    mirrorCamera.near = mainCamera.near;
    mirrorCamera.far = mainCamera.far;
    mirrorCamera.position.set(_camPos.x, -_camPos.y, _camPos.z);

    _lookAt.copy(_camPos).add(_camDir);
    _lookAt.y = -_lookAt.y;
    mirrorCamera.up.set(0, 1, 0);
    mirrorCamera.lookAt(_lookAt);
    mirrorCamera.updateMatrixWorld(true);
    mirrorCamera.updateProjectionMatrix();

    // Update projective texture matrix for exact perspective reflection alignment
    textureMatrix.copy(biasMatrix);
    textureMatrix.multiply(mirrorCamera.projectionMatrix);
    textureMatrix.multiply(mirrorCamera.matrixWorldInverse);
    floorMat.uniforms.uTexMatrix.value.copy(textureMatrix);

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(mirrorTarget);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(prevTarget);

    floorMesh.visible = true;
    shadowCatcher.visible = true;
  }

  function resize(w, h) {
    const ms = Math.min(1024, Math.max(512, Math.floor(Math.max(w, h) * 0.6)));
    mirrorTarget.setSize(ms, ms);
  }

  return {
    floorMesh,
    floorMat,
    domeMat,
    applyTheme,
    update,
    renderMirror,
    resize,
    clipPlane,
  };
}

window.PELICAN_STAGE = {
  buildStage,
};
