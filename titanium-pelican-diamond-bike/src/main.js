// Main orchestrator: WebGL2 renderer, PBR/GLSL optical materials, physics loop,
// smooth orbit camera, theme/bling switching, and debug inspection hook.

(function bootstrap() {
  const canvas = document.getElementById('gl-canvas');
  const errorBox = document.getElementById('fallback-error');
  const errorMsg = document.getElementById('fallback-msg');

  const showError = (msg) => {
    errorMsg.textContent = msg;
    errorBox.hidden = false;
  };

  if (!canvas || !window.THREE) {
    showError('渲染上下文或 Three.js 核心未能正确加载。');
    return;
  }

  const C = window.PELICAN_CONSTANTS;
  const T = window.PELICAN_TEXTURES;
  const S = window.PELICAN_SHADERS;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: true,
    });
  } catch (err) {
    showError(String(err));
    return;
  }

  const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(getDpr());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; // Tone mapping runs cleanly inside HDR postFX
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  const initialTheme = C.LIGHTING_THEMES.obsidian;
  scene.fog = new THREE.FogExp2(initialTheme.fogColor, initialTheme.fogDensity);

  const camera = new THREE.PerspectiveCamera(
    C.CAMERA_PRESETS.hero.fov,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.05,
    140
  );

  // --- Application state ---
  const state = {
    bling: 'supernova',
    theme: 'obsidian',
    mode: 'cruise',
    camPreset: 'hero',
    speedMultiplier: 1.0,
    paused: false,
    showFish: true,
    showGoggles: true,

    time: 0,
    crankAngle: 0.45, // Hero starting pose shows dramatic mid-stride knee angle
    wheelAngle: 0.45 * C.BIKE_GEO.gearRatio,
    groundDist: 0,
    crankOmega: 0,
    wheelSpeed: 0,
    speedKmh: 0,
    rpm: 0,
    sprintMix: 0,
    flashPulse: 0,
    burstTimer: 0,
    bunnyPhase: 0,
  };

  // --- Procedural HDR Environment & Micro-Machined Maps ---
  let currentEnvRT = T.buildStudioEnvironment(renderer, initialTheme);
  scene.environment = currentEnvRT.texture;
  const brushed = T.createBrushedTitaniumMaps();
  const featherBump = T.createFeatherScaleMaps();
  const starTex = T.createStarSpriteTexture();

  // --- Real optical PBR & custom dispersive GLSL materials ---
  const diamondFrame = S.createDiamondShaderMaterial({
    tint: new THREE.Color(0xeef9ff),
    fireStrength: 1.85,
    brilliance: 2.35,
    envScale: 1.2,
    facetSharpness: 20.0,
  });

  const diamondHero = S.createDiamondShaderMaterial({
    tint: new THREE.Color(0xffffff),
    fireStrength: 2.45,
    brilliance: 2.9,
    envScale: 1.45,
    facetSharpness: 26.0,
  });

  const diamondGem = S.createDiamondShaderMaterial({
    tint: new THREE.Color(0xf6fbff),
    fireStrength: 2.1,
    brilliance: 2.5,
    envScale: 1.3,
    facetSharpness: 22.0,
  });

  const diamondTire = new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff,
    metalness: 0.15,
    roughness: 0.06,
    transmission: 0.62,
    ior: 2.2,
    thickness: 0.32,
    iridescence: 1.0,
    iridescenceIOR: 1.9,
    iridescenceThicknessRange: [180, 520],
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.8,
  });

  const titaniumGold = new THREE.MeshPhysicalMaterial({
    color: 0xffd152,
    metalness: 1.0,
    roughness: 0.11,
    bumpMap: brushed.bumpMap,
    bumpScale: 0.012,
    roughnessMap: brushed.roughnessMap,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.72,
    iridescenceIOR: 1.75,
    iridescenceThicknessRange: [160, 460],
    envMapIntensity: 2.75,
  });

  const titaniumFeatherBody = new THREE.MeshPhysicalMaterial({
    color: 0xffd86b,
    metalness: 1.0,
    roughness: 0.13,
    bumpMap: featherBump,
    bumpScale: 0.038,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.88,
    iridescenceIOR: 1.85,
    iridescenceThicknessRange: [200, 540],
    envMapIntensity: 2.85,
  });

  const titaniumRoseGold = new THREE.MeshPhysicalMaterial({
    color: 0xf4a882,
    metalness: 1.0,
    roughness: 0.10,
    bumpMap: brushed.bumpMap,
    bumpScale: 0.009,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.92,
    iridescenceIOR: 1.9,
    iridescenceThicknessRange: [260, 620],
    envMapIntensity: 2.8,
  });

  const titaniumAnodized = new THREE.MeshPhysicalMaterial({
    color: 0x7cb8ff,
    metalness: 1.0,
    roughness: 0.10,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 1.0,
    iridescenceIOR: 2.1,
    iridescenceThicknessRange: [300, 680],
    envMapIntensity: 3.1,
  });

  const goldMirror = new THREE.MeshPhysicalMaterial({
    color: 0xffe06e,
    metalness: 1.0,
    roughness: 0.045,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    iridescence: 0.35,
    iridescenceIOR: 1.6,
    envMapIntensity: 3.1,
  });

  const goldLug = new THREE.MeshPhysicalMaterial({
    color: 0xffd04a,
    metalness: 1.0,
    roughness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 2.9,
  });

  const gularPouch = new THREE.MeshPhysicalMaterial({
    color: 0xffc652,
    metalness: 0.78,
    roughness: 0.14,
    transmission: 0.18,
    thickness: 0.25,
    ior: 1.65,
    iridescence: 0.85,
    iridescenceIOR: 1.75,
    iridescenceThicknessRange: [180, 480],
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.2,
    side: THREE.DoubleSide,
  });

  const goggleLens = new THREE.MeshPhysicalMaterial({
    color: 0x26d4ff,
    metalness: 0.85,
    roughness: 0.03,
    iridescence: 1.0,
    iridescenceIOR: 2.0,
    iridescenceThicknessRange: [220, 640],
    clearcoat: 1.0,
    envMapIntensity: 3.6,
  });

  const sapphireFish = new THREE.MeshPhysicalMaterial({
    color: 0x25a8ff,
    emissive: 0x0a3d8c,
    emissiveIntensity: 1.2,
    metalness: 0.35,
    roughness: 0.05,
    clearcoat: 1.0,
    iridescence: 0.85,
    envMapIntensity: 3.0,
  });

  const eyeGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x9cf2ff).multiplyScalar(2.4),
  });

  const materials = {
    diamondFrame,
    diamondHero,
    diamondGem,
    diamondTire,
    titaniumGold,
    titaniumFeatherBody,
    titaniumRoseGold,
    titaniumAnodized,
    goldMirror,
    goldLug,
    gularPouch,
    goggleLens,
    sapphireFish,
    eyeGlow,
  };

  const metallicMats = [
    titaniumGold, titaniumFeatherBody, titaniumRoseGold,
    titaniumAnodized, goldMirror, goldLug, diamondTire, goggleLens,
  ];
  const diamondMats = [diamondFrame, diamondHero, diamondGem];

  // --- Dramatic Studio Lighting Rig ---
  const hemiLight = new THREE.HemisphereLight(0xfff4d8, 0x161224, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(initialTheme.keyColor, initialTheme.keyIntensity * 0.62);
  keyLight.position.set(5.5, 9.5, 5.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -4.5;
  keyLight.shadow.camera.right = 4.5;
  keyLight.shadow.camera.top = 5.0;
  keyLight.shadow.camera.bottom = -1.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(initialTheme.rimColor, initialTheme.rimIntensity * 0.58);
  rimLight.position.set(-6.0, 5.5, -5.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(initialTheme.fillColor, initialTheme.fillIntensity * 0.55);
  fillLight.position.set(-3.5, 2.2, 6.0);
  scene.add(fillLight);

  // Orbiting high-intensity specular sparkle point lights (make metal feathers & gems flash constantly!)
  const glintLightA = new THREE.PointLight(initialTheme.keyColor, 9, 16, 1.5);
  const glintLightB = new THREE.PointLight(initialTheme.accentColor, 8, 16, 1.5);
  scene.add(glintLightA, glintLightB);

  // --- Build Stage, Diamond Bicycle, and 24K Titanium Pelican ---
  const stage = window.PELICAN_STAGE.buildStage(renderer, scene, initialTheme);
  const bike = window.PELICAN_BIKE.buildBicycle(materials, starTex);
  const pelican = window.PELICAN_RIG.buildPelican(materials, starTex);
  scene.add(bike.root);
  scene.add(pelican.root);

  const audio = window.PELICAN_AUDIO.createAudioEngine();
  const postfx = window.PELICAN_POSTFX.createPostProcessor(
    renderer,
    window.innerWidth * getDpr(),
    window.innerHeight * getDpr()
  );

  // --- Smooth damped spherical orbit camera ---
  const camState = {
    yaw: C.CAMERA_PRESETS.hero.yaw,
    pitch: C.CAMERA_PRESETS.hero.pitch,
    dist: C.CAMERA_PRESETS.hero.dist,
    fov: C.CAMERA_PRESETS.hero.fov,
    target: C.CAMERA_PRESETS.hero.target.clone(),

    goalYaw: C.CAMERA_PRESETS.hero.yaw,
    goalPitch: C.CAMERA_PRESETS.hero.pitch,
    goalDist: C.CAMERA_PRESETS.hero.dist,
    goalFov: C.CAMERA_PRESETS.hero.fov,
    goalTarget: C.CAMERA_PRESETS.hero.target.clone(),
    autoOrbit: false,
  };

  let dragging = false;
  let activePointerId = null;
  let lastPX = 0;
  let lastPY = 0;
  const touches = new Map();
  let lastPinchDist = null;

  canvas.addEventListener('pointerdown', (e) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 1) {
      dragging = true;
      activePointerId = e.pointerId;
      lastPX = e.clientX;
      lastPY = e.clientY;
      camState.autoOrbit = false;
      canvas.classList.add('dragging');
      canvas.setPointerCapture(e.pointerId);
    } else if (touches.size === 2) {
      const pts = Array.from(touches.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (touches.size === 2) {
      const pts = Array.from(touches.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (lastPinchDist !== null) {
        const delta = lastPinchDist - dist;
        camState.goalDist = THREE.MathUtils.clamp(camState.goalDist + delta * 0.012, 1.55, 11.5);
      }
      lastPinchDist = dist;
      return;
    }

    if (dragging && e.pointerId === activePointerId) {
      const dx = e.clientX - lastPX;
      const dy = e.clientY - lastPY;
      lastPX = e.clientX;
      lastPY = e.clientY;
      camState.goalYaw -= dx * 0.0065;
      camState.goalPitch = THREE.MathUtils.clamp(camState.goalPitch + dy * 0.0055, -0.06, 1.28);
    }
  });

  const endPointer = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) lastPinchDist = null;
    if (e.pointerId === activePointerId) {
      dragging = false;
      activePointerId = null;
      canvas.classList.remove('dragging');
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    camState.goalDist = THREE.MathUtils.clamp(camState.goalDist + e.deltaY * 0.004, 1.55, 11.5);
  }, { passive: false });

  function updateCamera(dt, shakeAmp = 0) {
    if (camState.autoOrbit) {
      camState.goalYaw += dt * 0.34;
    }
    const damp = 1 - Math.exp(-dt * 8.5);
    camState.yaw = THREE.MathUtils.lerp(camState.yaw, camState.goalYaw, damp);
    camState.pitch = THREE.MathUtils.lerp(camState.pitch, camState.goalPitch, damp);
    camState.dist = THREE.MathUtils.lerp(camState.dist, camState.goalDist, damp);
    camState.fov = THREE.MathUtils.lerp(camState.fov, camState.goalFov, damp);
    camState.target.lerp(camState.goalTarget, damp);

    const cosP = Math.cos(camState.pitch);
    const sx = (Math.random() - 0.5) * shakeAmp;
    const sy = (Math.random() - 0.5) * shakeAmp;
    camera.position.set(
      camState.target.x + Math.sin(camState.yaw) * cosP * camState.dist + sx,
      Math.max(0.18, camState.target.y + Math.sin(camState.pitch) * camState.dist + sy),
      camState.target.z + Math.cos(camState.yaw) * cosP * camState.dist
    );
    camera.fov = camState.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(camState.target);
  }

  // --- Controls API ---
  function applyBling(level) {
    const preset = C.BLING_PRESETS[level] || C.BLING_PRESETS.supernova;
    state.bling = level;
    metallicMats.forEach((m) => {
      if (m.envMapIntensity !== undefined) m.envMapIntensity = preset.envIntensity;
    });
    diamondMats.forEach((m) => {
      m.uniforms.uBoost.value = preset.diamondBoost;
    });
  }

  function applyTheme(themeKey) {
    const next = C.LIGHTING_THEMES[themeKey] || C.LIGHTING_THEMES.obsidian;
    state.theme = themeKey;
    scene.fog.color.setHex(next.fogColor);
    scene.fog.density = next.fogDensity;

    keyLight.color.setHex(next.keyColor);
    keyLight.intensity = next.keyIntensity * 0.62;
    rimLight.color.setHex(next.rimColor);
    rimLight.intensity = next.rimIntensity * 0.58;
    fillLight.color.setHex(next.fillColor);
    fillLight.intensity = next.fillIntensity * 0.55;
    glintLightA.color.setHex(next.keyColor);
    glintLightB.color.setHex(next.accentColor);

    diamondMats.forEach((m) => {
      m.uniforms.uKeyColor.value.setHex(next.keyColor);
      m.uniforms.uRimColor.value.setHex(next.rimColor);
      m.uniforms.uAccentColor.value.setHex(next.accentColor);
    });

    const newEnv = T.buildStudioEnvironment(renderer, next);
    scene.environment = newEnv.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = newEnv;

    stage.applyTheme(next);
  }

  function setCameraPreset(name, instant = false) {
    const preset = C.CAMERA_PRESETS[name] || C.CAMERA_PRESETS.hero;
    state.camPreset = name;
    camState.goalYaw = preset.yaw;
    camState.goalPitch = preset.pitch;
    camState.goalDist = preset.dist;
    camState.goalFov = preset.fov;
    camState.goalTarget.copy(preset.target);
    camState.autoOrbit = !!preset.autoOrbit;
    if (instant) {
      camState.yaw = preset.yaw;
      camState.pitch = preset.pitch;
      camState.dist = preset.dist;
      camState.fov = preset.fov;
      camState.target.copy(preset.target);
    }
  }

  function triggerBurst() {
    state.burstTimer = 1.65;
    state.flashPulse = 1.0;
    audio.triggerBurst();
  }

  const app = {
    setBling: (v) => applyBling(v),
    setTheme: (v) => applyTheme(v),
    setMode: (v) => {
      state.mode = v;
      if (v === 'bunnyhop') state.bunnyPhase = 0;
    },
    setCameraPreset: (v) => setCameraPreset(v, false),
    setSpeedMultiplier: (v) => { state.speedMultiplier = v; },
    setPaused: (v) => { state.paused = !!v; },
    setShowFish: (v) => { state.showFish = !!v; },
    setShowGoggles: (v) => { state.showGoggles = !!v; },
    toggleAudio: () => audio.setEnabled(!audio.isEnabled()),
    triggerBurst,
    getState: () => state,
  };

  const ui = window.PELICAN_UI.bindUI(app);
  applyBling(state.bling);
  setCameraPreset('hero', true);

  // --- Resize handler ---
  const onResize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const dpr = getDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    postfx.resize(w * dpr, h * dpr);
    stage.resize(w * dpr, h * dpr);
  };
  window.addEventListener('resize', onResize);

  // --- Main physics & optical render step ---
  function stepSimulation(rawDt) {
    const dt = state.paused ? 0 : Math.min(0.05, rawDt);
    const preset = C.BLING_PRESETS[state.bling];

    // Mode parameters
    let targetOmega = 5.4; // cruise ~51.6 RPM
    let targetSprint = 0.0;
    if (state.mode === 'sprint') {
      targetOmega = 9.2;
      targetSprint = 1.0;
    } else if (state.mode === 'slow') {
      targetOmega = 1.65;
      targetSprint = 0.15;
    } else if (state.mode === 'bunnyhop') {
      targetOmega = 6.6;
      targetSprint = 0.6;
    }

    if (state.burstTimer > 0) {
      state.burstTimer = Math.max(0, state.burstTimer - rawDt);
      targetOmega = Math.max(targetOmega, 11.4);
      targetSprint = 1.0;
    }
    state.flashPulse = Math.max(0, state.flashPulse - rawDt * preset.flashDecay);

    const effDt = dt;
    state.time += effDt;
    const simTime = state.time;

    // Smooth cadence & posture blend
    const desiredOmega = targetOmega * state.speedMultiplier;
    state.crankOmega = THREE.MathUtils.lerp(state.crankOmega, desiredOmega, effDt > 0 ? 1 - Math.exp(-effDt * 4.5) : 0);
    state.sprintMix = THREE.MathUtils.lerp(state.sprintMix, state.speedMultiplier > 0.05 ? targetSprint : 0, 1 - Math.exp(-Math.max(0.016, rawDt) * 5.0));

    // Exact mechanical drivetrain integration (ZERO SLIP!)
    state.crankAngle += state.crankOmega * effDt;
    state.wheelAngle = state.crankAngle * C.BIKE_GEO.gearRatio;
    const linearSpeedMs = state.crankOmega * C.BIKE_GEO.gearRatio * C.BIKE_GEO.wheelRadius;
    state.wheelSpeed = linearSpeedMs;
    state.groundDist = state.wheelAngle * C.BIKE_GEO.wheelRadius;
    state.speedKmh = linearSpeedMs * 3.6;
    state.rpm = (state.crankOmega * 60) / (Math.PI * 2);

    // Subtle out-of-the-saddle dance / frame sway & optional bunny-hop stunt
    const activeFactor = Math.min(1.0, state.speedMultiplier);
    const frameRoll = Math.sin(state.crankAngle) * (0.022 + 0.048 * state.sprintMix) * activeFactor;
    const steerAngle = -Math.sin(state.crankAngle) * (0.025 + 0.04 * state.sprintMix) * activeFactor;

    let rideHeightOffset = 0;
    let framePitch = 0;
    if (state.mode === 'bunnyhop' && effDt > 0) {
      state.bunnyPhase = (state.bunnyPhase + effDt * 0.92) % 1.0;
      const arc = state.bunnyPhase < 0.65 ? Math.sin((state.bunnyPhase / 0.65) * Math.PI) : 0;
      rideHeightOffset = arc * 0.68;
      framePitch = state.bunnyPhase < 0.65 ? Math.cos((state.bunnyPhase / 0.65) * Math.PI) * 0.24 : 0;
    }

    // Update bicycle first (computes exact pedal, saddle, handlebar grip world transforms)
    const bikeInfo = bike.update({
      crankAngle: state.crankAngle,
      steerAngle,
      frameRoll,
      framePitch,
      rideHeightOffset,
      time: simTime,
      blingBoost: preset.diamondBoost,
    });

    // Update pelican with exact 2-bone IK locked to bike anchors
    pelican.update(
      {
        crankAngle: state.crankAngle,
        speedNorm: Math.min(1.5, state.speedKmh / 45),
        sprintMix: state.sprintMix,
        rideHeightOffset,
        frameRoll,
        time: simTime,
        showFish: state.showFish,
        showGoggles: state.showGoggles,
        burstImpulse: state.flashPulse,
      },
      bikeInfo,
      effDt || 0.016
    );

    // Animate dazzling orbiting jewelry spotlight glints
    const pulse = 1.0 + Math.sin(simTime * 5.2) * 0.28 * preset.lightPulse + state.flashPulse * 1.4;
    glintLightA.position.set(Math.cos(simTime * 1.25) * 4.2, 2.8 + Math.sin(simTime * 2.1) * 1.1, Math.sin(simTime * 1.25) * 4.2);
    glintLightB.position.set(Math.cos(-simTime * 0.95 + 2.1) * 4.6, 1.9 + Math.cos(simTime * 1.7) * 0.9, Math.sin(-simTime * 0.95 + 2.1) * 4.0);
    glintLightA.intensity = 9.5 * pulse * (0.65 + preset.lightPulse * 0.45);
    glintLightB.intensity = 8.5 * pulse * (0.65 + preset.lightPulse * 0.45);

    diamondMats.forEach((m) => {
      m.uniforms.uTime.value = simTime;
      m.uniforms.uBoost.value = preset.diamondBoost * (1.0 + state.flashPulse * 0.85);
    });

    stage.update(effDt, simTime, state.groundDist, state.wheelSpeed, preset.sparkRate, rideHeightOffset, state.burstTimer > 0);
    audio.update(effDt, state.wheelSpeed, preset.diamondBoost);

    updateCamera(Math.max(0.001, rawDt), state.flashPulse * 0.055);
    ui.updateTelemetry(state);
  }

  function renderFrame() {
    const preset = C.BLING_PRESETS[state.bling];
    stage.renderMirror(camera);
    postfx.render(scene, camera, preset, state.time, state.flashPulse);
  }

  // Initial synchronous draw
  stepSimulation(0.016);
  renderFrame();

  // --- Animation loop ---
  let lastTs = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    stepSimulation(rawDt);
    renderFrame();
  }
  requestAnimationFrame(animate);

  // --- Deterministic inspection hook for visual verification ---
  window.__PELICAN_DEBUG__ = {
    setCameraPreset: (name) => {
      setCameraPreset(name, true);
      ui.syncControls(state);
      renderFrame();
    },
    setBling: (level) => {
      applyBling(level);
      ui.syncControls(state);
      renderFrame();
    },
    setTheme: (themeKey) => {
      applyTheme(themeKey);
      ui.syncControls(state);
      renderFrame();
    },
    setMode: (mode) => {
      state.mode = mode;
      state.bunnyPhase = 0;
      ui.syncControls(state);
    },
    setPaused: (v) => {
      state.paused = !!v;
      ui.syncControls(state);
    },
    setSpeed: (v) => {
      state.speedMultiplier = v;
      ui.syncControls(state);
    },
    setPose: (crankRad) => {
      state.crankAngle = crankRad;
      stepSimulation(0);
      renderFrame();
    },
    setOrbit: (yaw, pitch, dist, tx, ty, tz) => {
      camState.autoOrbit = false;
      camState.yaw = camState.goalYaw = yaw;
      camState.pitch = camState.goalPitch = pitch;
      camState.dist = camState.goalDist = dist;
      if (tx !== undefined) {
        camState.target.set(tx, ty, tz);
        camState.goalTarget.set(tx, ty, tz);
      }
      updateCamera(0.016, 0);
      renderFrame();
    },
    triggerBurst: () => {
      triggerBurst();
      stepSimulation(0.016);
      renderFrame();
    },
    stepFrames: (n = 30, dt = 0.033) => {
      const wasPaused = state.paused;
      state.paused = false;
      for (let i = 0; i < n; i++) stepSimulation(dt);
      state.paused = wasPaused;
      renderFrame();
    },
    getState: () => ({
      bling: state.bling,
      theme: state.theme,
      mode: state.mode,
      camPreset: state.camPreset,
      crankAngle: state.crankAngle,
      wheelAngle: state.wheelAngle,
      groundDist: state.groundDist,
      gearRatioCheck: state.wheelAngle / Math.max(0.0001, state.crankAngle),
      groundSlipCheck: state.groundDist / Math.max(0.0001, state.wheelAngle * C.BIKE_GEO.wheelRadius),
      speedKmh: state.speedKmh,
      rpm: state.rpm,
      paused: state.paused,
    }),
  };
})();
