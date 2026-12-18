// 24K titanium-gold alloy pelican with layered machined feather scales,
// exact 2-bone analytical IK for both legs (locked to pedals) and wings (locked to drop bars),
// spring-damper gular pouch physics, sapphire cyber-fish, and aviator goggles.

const _ikDelta = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikOrtho = new THREE.Vector3();
const _ikCross = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);

/**
 * Analytical 2-bone IK solver in world space.
 * Places mid-joint (knee/elbow) smoothly in the plane spanned by target direction and poleDir.
 */
function solveTwoBoneIK(rootPos, targetPos, lenA, lenB, poleDir, outMid) {
  _ikDelta.subVectors(targetPos, rootPos);
  const rawDist = _ikDelta.length();
  const minD = Math.abs(lenA - lenB) + 0.02;
  const maxD = lenA + lenB - 0.015;
  const d = THREE.MathUtils.clamp(rawDist, minD, maxD);

  _ikDir.copy(_ikDelta).divideScalar(Math.max(0.0001, rawDist));

  // Project pole vector perpendicular to root->target axis
  const proj = poleDir.dot(_ikDir);
  _ikOrtho.copy(poleDir).addScaledVector(_ikDir, -proj);
  if (_ikOrtho.lengthSq() < 1e-6) {
    _ikCross.crossVectors(_ikDir, _upY);
    if (_ikCross.lengthSq() < 1e-6) _ikCross.set(0, 0, 1);
    _ikOrtho.copy(_ikCross).normalize();
  } else {
    _ikOrtho.normalize();
  }

  // Law of cosines for distance along axis (a) and perpendicular bend (h)
  const cosA = (lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d);
  const a = lenA * THREE.MathUtils.clamp(cosA, -1, 1);
  const h = Math.sqrt(Math.max(0, lenA * lenA - a * a));

  outMid.copy(rootPos).addScaledVector(_ikDir, a).addScaledVector(_ikOrtho, h);
  return outMid;
}

function alignSegment(mesh, start, end, radiusScale = 1) {
  _ikDelta.subVectors(end, start);
  const len = _ikDelta.length();
  mesh.position.copy(start).addScaledVector(_ikDelta, 0.5);
  mesh.quaternion.setFromUnitVectors(_upY, _ikDelta.normalize());
  mesh.scale.set(radiusScale, len, radiusScale);
}

function createFeatherBladeGeo(length = 0.28, width = 0.08, thickness = 0.014) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.65, length * 0.28, width * 0.36, length * 0.78);
  shape.quadraticCurveTo(0, length * 1.06, -width * 0.36, length * 0.78);
  shape.quadraticCurveTo(-width * 0.65, length * 0.28, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: width * 0.06,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildPelican(materials, starTex) {
  const P = window.PELICAN_CONSTANTS.PELICAN_GEO;
  const createGem = window.PELICAN_BIKE.createBrilliantDiamondGeometry;

  const root = new THREE.Group();
  root.name = 'titanium_pelican';

  // --- Pelvis / Torso root ---
  const pelvis = new THREE.Group();
  pelvis.name = 'pelican_pelvis';
  root.add(pelvis);

  const torso = new THREE.Group();
  torso.name = 'pelican_torso';
  torso.position.set(0.06, 0.24, 0);
  pelvis.add(torso);

  // Sculpted egg-like armored 24K titanium body
  const bodyGeo = new THREE.SphereGeometry(0.42, 28, 22);
  bodyGeo.scale(1.24, 0.94, 0.86);
  const bodyMesh = new THREE.Mesh(bodyGeo, materials.titaniumFeatherBody);
  bodyMesh.position.set(0.04, 0.24, 0);
  bodyMesh.rotation.z = -0.34;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  torso.add(bodyMesh);

  // Chest armor breastplate in bright mirror 24K gold
  const chestGeo = new THREE.SphereGeometry(0.32, 22, 18);
  chestGeo.scale(0.92, 1.05, 0.78);
  const chestMesh = new THREE.Mesh(chestGeo, materials.goldMirror);
  chestMesh.position.set(0.28, 0.30, 0);
  chestMesh.rotation.z = -0.25;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Central dorsal titanium spine crest with diamond inlays
  const spineGemGeo = createGem(0.046, 0.024, 0.036, 10);
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const plate = new THREE.Mesh(createFeatherBladeGeo(0.20, 0.085, 0.022), materials.titaniumRoseGold);
    plate.position.set(-0.36 + t * 0.56, 0.44 + Math.sin(t * Math.PI) * 0.14, 0);
    plate.rotation.set(0, Math.PI * 0.5, 1.25 - t * 0.22);
    torso.add(plate);

    const gem = new THREE.Mesh(spineGemGeo, materials.diamondHero);
    gem.position.set(-0.30 + t * 0.52, 0.52 + Math.sin(t * Math.PI) * 0.13, 0);
    gem.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.4);
    torso.add(gem);
  }

  // Layered machined 24K titanium body plumage scales (catches cascading specular glints!)
  const bodyScaleGeo = createFeatherBladeGeo(0.19, 0.095, 0.012);
  const scalePositions = [];
  for (let row = 0; row < 5; row++) {
    const v = row / 4;
    const xBase = -0.26 + v * 0.54;
    const yBase = 0.06 + v * 0.18;
    const count = 6;
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < count; i++) {
        const ang = (i / (count - 1)) * 1.18 - 0.12;
        const r = 0.345 + (row % 2) * 0.014;
        scalePositions.push({
          pos: new THREE.Vector3(
            xBase + Math.cos(ang) * 0.04,
            yBase + Math.sin(ang) * r * 0.72,
            s * Math.cos(ang) * r * 0.92
          ),
          rot: new THREE.Euler(s * (0.28 + ang * 0.25), s * (0.35 + v * 0.12), Math.PI * 0.5 + 0.32),
          matIdx: (row + i) % 3,
        });
      }
    }
  }
  scalePositions.forEach((sc) => {
    const mat = sc.matIdx === 0 ? materials.titaniumGold : sc.matIdx === 1 ? materials.titaniumRoseGold : materials.goldMirror;
    const m = new THREE.Mesh(bodyScaleGeo, mat);
    m.position.copy(sc.pos);
    m.rotation.copy(sc.rot);
    torso.add(m);
  });

  // Layered fan tail feathers
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.42, 0.12, 0);
  torso.add(tailGroup);
  const tailBladeGeo = createFeatherBladeGeo(0.46, 0.125, 0.016);
  const tailFeathers = [];
  for (let i = -3; i <= 3; i++) {
    const f = new THREE.Mesh(
      tailBladeGeo,
      Math.abs(i) % 2 === 0 ? materials.titaniumGold : materials.titaniumRoseGold
    );
    f.rotation.order = 'YXZ';
    f.rotation.set(Math.PI * 0.5 + 0.36 + Math.abs(i) * 0.04, -Math.PI * 0.5 + i * 0.18, 0);
    f.position.set(-0.04, 0.02 - Math.abs(i) * 0.012, i * 0.032);
    f.castShadow = true;
    tailGroup.add(f);
    tailFeathers.push({ mesh: f, index: i, baseRotX: f.rotation.x });
  }

  // --- S-curved articulated titanium neck ---
  const neckBase = new THREE.Group();
  neckBase.position.set(0.32, 0.52, 0);
  torso.add(neckBase);

  const neckSegments = [];
  const segHeights = [0.22, 0.22, 0.20, 0.16];
  let parentNeck = neckBase;
  segHeights.forEach((h, idx) => {
    const seg = new THREE.Group();
    if (idx > 0) seg.position.y = segHeights[idx - 1] * 0.92;
    const radTop = 0.132 - idx * 0.014;
    const radBot = 0.156 - idx * 0.016;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(radTop, radBot, h * 1.15, 16),
      idx % 2 === 0 ? materials.titaniumGold : materials.goldMirror
    );
    cyl.position.y = h * 0.48;
    cyl.castShadow = true;
    seg.add(cyl);

    // Anodized heat-tinted collar ring between vertebrae
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(radBot * 0.96, 0.016, 8, 18),
      materials.titaniumAnodized
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = 0.02;
    seg.add(collar);

    parentNeck.add(seg);
    neckSegments.push(seg);
    parentNeck = seg;
  });

  // --- Head, Iconic Giant 24K Beak, Spring-Damper Pouch, Eyes, Crest & Aviator Goggles ---
  const head = new THREE.Group();
  head.name = 'pelican_head';
  head.position.set(0.03, 0.17, 0);
  parentNeck.add(head);

  // Cranium dome
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 18), materials.goldMirror);
  skull.scale.set(1.22, 0.96, 0.88);
  skull.castShadow = true;
  head.add(skull);

  // Sweeping aerodynamic crest feathers on top of the head
  const crestGeo = createFeatherBladeGeo(0.28, 0.056, 0.010);
  const crestFeathers = [];
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(crestGeo, i % 2 === 0 ? materials.titaniumRoseGold : materials.diamondHero);
    c.position.set(-0.08 - i * 0.026, 0.115 - i * 0.012, (i - 2) * 0.012);
    c.rotation.order = 'ZYX';
    c.rotation.set((i - 2) * 0.05, 0, Math.PI * 0.62 + i * 0.12);
    head.add(c);
    crestFeathers.push({ mesh: c, baseZ: c.rotation.z, idx: i });
  }

  // Upper beak (sculpted long golden bill with hooked raptorial tip!)
  const beakLen = 0.96;
  const upperBeakShape = new THREE.Shape();
  upperBeakShape.moveTo(0.08, 0.055);
  upperBeakShape.quadraticCurveTo(beakLen * 0.48, 0.072, beakLen * 0.92, 0.005);
  upperBeakShape.quadraticCurveTo(beakLen * 1.03, -0.04, beakLen * 0.96, -0.105);
  upperBeakShape.quadraticCurveTo(beakLen * 0.90, -0.03, beakLen * 0.78, -0.018);
  upperBeakShape.lineTo(0.08, -0.022);
  upperBeakShape.closePath();
  const upperBeakGeo = new THREE.ExtrudeGeometry(upperBeakShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 3,
  });
  upperBeakGeo.translate(0, 0, -0.08);
  const upperBeak = new THREE.Mesh(upperBeakGeo, materials.goldMirror);
  upperBeak.castShadow = true;
  head.add(upperBeak);

  // Subtle beak side accent ridges & tiny diamond nail at tip
  const beakNail = new THREE.Mesh(createGem(0.038, 0.02, 0.032, 10), materials.diamondHero);
  beakNail.position.set(beakLen * 0.96, -0.035, 0);
  beakNail.rotation.z = -1.2;
  head.add(beakNail);

  [-1, 1].forEach((s) => {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(beakLen * 0.72, 0.014, 0.016), materials.titaniumRoseGold);
    ridge.position.set(0.46, 0.015, s * 0.105);
    ridge.rotation.z = -0.06;
    head.add(ridge);
  });

  // Lower jaw + Iconic sleek elastic Gular Pouch hanging cleanly UNDER the lower mandible!
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0.08, -0.025, 0);
  head.add(jawPivot);

  // Tapered U-shaped lower mandible frame running from skull out to tip
  const lowerJawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, -0.01, -0.085),
    new THREE.Vector3(0.36, -0.02, -0.068),
    new THREE.Vector3(0.76, -0.012, -0.028),
    new THREE.Vector3(0.84, -0.008, 0),
    new THREE.Vector3(0.76, -0.012, 0.028),
    new THREE.Vector3(0.36, -0.02, 0.068),
    new THREE.Vector3(0.02, -0.01, 0.085),
  ]);
  const lowerJawRim = new THREE.Mesh(
    new THREE.TubeGeometry(lowerJawCurve, 28, 0.018, 10, false),
    materials.titaniumRoseGold
  );
  jawPivot.add(lowerJawRim);

  // Sculpted teardrop pelican gular pouch tucked cleanly beneath the jaw
  const pouchPivot = new THREE.Group();
  pouchPivot.position.set(0.38, -0.015, 0);
  jawPivot.add(pouchPivot);

  const pouchShape = new THREE.Shape();
  pouchShape.moveTo(-0.34, 0.01);
  pouchShape.lineTo(0.45, 0.005);
  pouchShape.quadraticCurveTo(0.28, -0.14, 0.02, -0.25);
  pouchShape.quadraticCurveTo(-0.22, -0.27, -0.34, 0.01);
  const pouchGeo = new THREE.ExtrudeGeometry(pouchShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.052,
    bevelSize: 0.020,
    bevelSegments: 6,
  });
  pouchGeo.translate(0, 0, -0.034);
  pouchGeo.computeVertexNormals();
  const pouchMesh = new THREE.Mesh(pouchGeo, materials.gularPouch);
  pouchMesh.castShadow = true;
  pouchPivot.add(pouchMesh);

  // Subtle gold structural arc along pouch bottom rim
  const pouchKeelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.33, -0.01, 0),
    new THREE.Vector3(-0.14, -0.23, 0),
    new THREE.Vector3(0.08, -0.24, 0),
    new THREE.Vector3(0.30, -0.13, 0),
    new THREE.Vector3(0.45, 0.0, 0),
  ]);
  const pouchKeel = new THREE.Mesh(
    new THREE.TubeGeometry(pouchKeelCurve, 24, 0.012, 8, false),
    materials.goldMirror
  );
  pouchPivot.add(pouchKeel);

  // Optional sapphire mechanical fish poking out of the beak!
  const fishGroup = new THREE.Group();
  fishGroup.position.set(0.76, -0.025, 0.04);
  fishGroup.rotation.set(0.1, -0.45, -0.18);
  const fishBody = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), materials.sapphireFish);
  fishBody.scale.set(1.55, 0.68, 0.42);
  fishGroup.add(fishBody);
  const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 4), materials.diamondHero);
  fishTail.rotation.z = -Math.PI * 0.5;
  fishTail.position.set(0.20, 0, 0);
  fishGroup.add(fishTail);
  [-1, 1].forEach((s) => {
    const fEye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), materials.eyeGlow);
    fEye.position.set(-0.10, 0.022, s * 0.036);
    fishGroup.add(fEye);
  });
  jawPivot.add(fishGroup);

  // Sparkling sapphire-diamond eyes
  [-1, 1].forEach((side) => {
    const eyeSocket = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 16), materials.titaniumAnodized);
    eyeSocket.position.set(0.095, 0.048, side * 0.132);
    eyeSocket.rotation.y = side * 1.15;
    head.add(eyeSocket);

    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 14), materials.eyeGlow);
    eyeBall.position.set(0.098, 0.048, side * 0.134);
    head.add(eyeBall);

    const eyeStar = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starTex,
        color: 0x9cf0ff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      })
    );
    eyeStar.position.set(0.13, 0.055, side * 0.155);
    eyeStar.scale.set(0.22, 0.22, 1);
    head.add(eyeStar);
  });

  // Optional rainbow-polarized luxury aviator goggles
  const goggles = new THREE.Group();
  goggles.position.set(0.12, 0.06, 0);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.016, 8, 28), materials.titaniumAnodized);
  strap.rotation.x = Math.PI * 0.5;
  strap.position.set(-0.12, 0.01, 0);
  strap.scale.set(1.18, 0.92, 1);
  goggles.add(strap);

  [-1, 1].forEach((side) => {
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.048, 18), materials.goldMirror);
    frame.rotation.z = Math.PI * 0.5;
    frame.rotation.y = -side * 0.25;
    frame.position.set(0.035, 0, side * 0.088);
    goggles.add(frame);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.016, 18), materials.goggleLens);
    lens.rotation.z = Math.PI * 0.5;
    lens.rotation.y = -side * 0.25;
    lens.position.set(0.054, 0, side * 0.088);
    goggles.add(lens);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 0.08), materials.goldMirror);
  bridge.position.set(0.058, 0.01, 0);
  goggles.add(bridge);
  head.add(goggles);

  // --- Articulated IK Legs (strictly anchored to bicycle pedals!) ---
  const thighGeo = new THREE.CylinderGeometry(0.048, 0.082, 1.0, 12);
  const shinGeo = new THREE.CylinderGeometry(0.032, 0.046, 1.0, 12);
  const jointBallGeo = new THREE.SphereGeometry(0.058, 14, 12);

  function buildLeg() {
    const legRoot = new THREE.Group();
    const thigh = new THREE.Mesh(thighGeo, materials.titaniumGold);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(shinGeo, materials.goldMirror);
    shin.castShadow = true;
    const hipBall = new THREE.Mesh(jointBallGeo, materials.titaniumAnodized);
    hipBall.scale.setScalar(1.18);
    const kneeBall = new THREE.Mesh(jointBallGeo, materials.titaniumAnodized);
    const kneeGem = new THREE.Mesh(createGem(0.036, 0.02, 0.028, 8), materials.diamondHero);
    kneeBall.add(kneeGem);
    kneeGem.position.set(0.045, 0, 0);
    kneeGem.rotation.z = -Math.PI * 0.5;

    // Articulated webbed titanium foot (3 spread toes + glowing web fan)
    const foot = new THREE.Group();
    const webShape = new THREE.Shape();
    webShape.moveTo(-0.07, -0.03);
    webShape.lineTo(0.14, -0.075);
    webShape.quadraticCurveTo(0.11, -0.03, 0.16, 0);
    webShape.quadraticCurveTo(0.11, 0.03, 0.14, 0.075);
    webShape.lineTo(-0.07, 0.03);
    webShape.closePath();
    const webGeo = new THREE.ExtrudeGeometry(webShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    webGeo.rotateX(Math.PI * 0.5);
    webGeo.translate(0, 0.015, 0);
    const webMesh = new THREE.Mesh(webGeo, materials.titaniumRoseGold);
    webMesh.castShadow = true;
    foot.add(webMesh);

    const ankleSocket = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), materials.titaniumAnodized);
    ankleSocket.position.set(-0.02, 0.048, 0);
    foot.add(ankleSocket);

    legRoot.add(thigh, shin, hipBall, kneeBall, foot);
    return { legRoot, thigh, shin, hipBall, kneeBall, foot };
  }

  const legL = buildLeg();
  const legR = buildLeg();
  root.add(legL.legRoot, legR.legRoot);

  // --- Articulated IK Wings (locked to handlebar grips + sweeping trailing feathers!) ---
  const upperWingGeo = new THREE.CylinderGeometry(0.062, 0.088, 1.0, 10);
  upperWingGeo.scale(1.0, 1.0, 0.56);
  const foreWingGeo = new THREE.CylinderGeometry(0.042, 0.062, 1.0, 10);
  foreWingGeo.scale(1.0, 1.0, 0.52);
  const wingFeatherGeo = createFeatherBladeGeo(0.56, 0.11, 0.014);
  const wingSecFeatherGeo = createFeatherBladeGeo(0.36, 0.088, 0.012);

  function buildWing(side) {
    const wg = new THREE.Group();
    const upper = new THREE.Mesh(upperWingGeo, materials.titaniumGold);
    upper.castShadow = true;
    const fore = new THREE.Mesh(foreWingGeo, materials.titaniumRoseGold);
    fore.castShadow = true;
    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), materials.titaniumAnodized);
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), materials.goldMirror);
    const wristClamp = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), materials.goldMirror);

    // Sweeping primary titanium flight feathers fanning back from forearm
    const primaryFeathers = [];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(
        wingFeatherGeo,
        i % 2 === 0 ? materials.goldMirror : materials.titaniumRoseGold
      );
      f.castShadow = true;
      wg.add(f);
      primaryFeathers.push({ mesh: f, frac: 0.15 + i * 0.15, index: i, side });
    }
    const secondaryFeathers = [];
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(wingSecFeatherGeo, materials.titaniumGold);
      wg.add(f);
      secondaryFeathers.push({ mesh: f, frac: 0.12 + i * 0.18, index: i, side });
    }

    wg.add(upper, fore, shoulderBall, elbowBall, wristClamp);
    return { wg, upper, fore, shoulderBall, elbowBall, wristClamp, primaryFeathers, secondaryFeathers };
  }

  const wingL = buildWing(-1);
  const wingR = buildWing(1);
  root.add(wingL.wg, wingR.wg);

  // --- Secondary spring-damper physics state for gular pouch & body ---
  let pouchAngle = 0;
  let pouchVel = 0;
  let prevRideY = 0;
  let prevVelY = 0;

  // Scratch vectors
  const _saddleW = new THREE.Vector3();
  const _hipCenterW = new THREE.Vector3();
  const _hipW = new THREE.Vector3();
  const _ankleW = new THREE.Vector3();
  const _kneeW = new THREE.Vector3();
  const _pedalW = new THREE.Vector3();
  const _pedalQ = new THREE.Quaternion();
  const _shoulderW = new THREE.Vector3();
  const _gripW = new THREE.Vector3();
  const _elbowW = new THREE.Vector3();
  const _poleKnee = new THREE.Vector3();
  const _poleElbow = new THREE.Vector3();
  const _fPos = new THREE.Vector3();
  const _fDir = new THREE.Vector3();

  function update(state, bikeInfo, dt) {
    const {
      crankAngle,
      speedNorm,
      sprintMix,
      rideHeightOffset,
      frameRoll,
      time,
      showFish,
      showGoggles,
      burstImpulse,
    } = state;

    fishGroup.visible = !!showFish;
    goggles.visible = !!showGoggles;

    // Derive vertical acceleration for authentic pouch & crest bounce
    const velY = (rideHeightOffset - prevRideY) / Math.max(0.008, dt);
    const accY = THREE.MathUtils.clamp((velY - prevVelY) / Math.max(0.008, dt), -28, 28);
    prevRideY = rideHeightOffset;
    prevVelY = velY;

    // 1. Pelvis follows saddle with authentic 1x/2x pelvic pedaling rock
    bikeInfo.getSaddleWorld(_saddleW);
    const bob = Math.sin(crankAngle * 2.0) * 0.032 * (0.35 + 0.65 * speedNorm) + sprintMix * 0.14;
    const rockRoll = Math.sin(crankAngle) * 0.055 * (0.4 + 0.6 * sprintMix);
    const hipForward = sprintMix * 0.12;
    _hipCenterW.copy(_saddleW).add(P.hipOffsetFromSaddle);
    _hipCenterW.x += hipForward;
    _hipCenterW.y += bob;

    pelvis.position.copy(_hipCenterW);
    pelvis.rotation.set(rockRoll + frameRoll * 0.45, Math.sin(crankAngle) * 0.04, -0.06 - sprintMix * 0.18);

    // Torso leans forward into aerodynamic aero-tuck during sprint!
    torso.rotation.set(
      -rockRoll * 0.4 + Math.sin(crankAngle) * 0.025,
      Math.sin(crankAngle) * 0.03,
      -0.14 - sprintMix * 0.34 + Math.sin(crankAngle * 2.0) * 0.024
    );

    // 2. S-curve neck + vestibulo-ocular stabilized head gaze
    const neckCurves = [0.28 + sprintMix * 0.16, 0.08, -0.22 - sprintMix * 0.08, -0.18];
    const breathe = Math.sin(time * 2.6 + crankAngle) * 0.025;
    neckSegments.forEach((seg, idx) => {
      seg.rotation.z = -(neckCurves[idx] + (idx === 0 ? breathe : -breathe * 0.5));
      seg.rotation.x = Math.sin(crankAngle + idx * 0.4) * 0.022;
    });
    // Keep head steady looking straight ahead down the runway
    pelvis.updateMatrixWorld(true);
    head.rotation.z = 0.18 + sprintMix * 0.34 + Math.sin(crankAngle * 2.0) * 0.03;
    head.rotation.y = Math.sin(time * 1.1) * 0.08;
    head.rotation.x = -rockRoll * 0.35;

    // 3. Spring-damper physics for the massive iconic golden gular pouch!
    const pedalPulse = Math.sin(crankAngle * 2.0) * (0.28 + speedNorm * 0.75 + sprintMix * 1.1);
    const targetPouch = -0.12 - speedNorm * 0.08 - burstImpulse * 0.18;
    const springF = (targetPouch - pouchAngle) * 42.0 - pouchVel * 4.8 + (-accY * 0.035 + pedalPulse * 0.6);
    pouchVel += springF * Math.min(0.05, dt);
    pouchAngle = THREE.MathUtils.clamp(pouchAngle + pouchVel * Math.min(0.05, dt), -0.42, 0.32);

    jawPivot.rotation.z = pouchAngle * 0.48 - (showFish ? 0.12 : 0.02);
    const squash = 1.0 - pouchAngle * 0.45 + Math.sin(time * 7.5) * 0.025 * speedNorm;
    pouchPivot.scale.set(1.0 + pouchAngle * 0.15, THREE.MathUtils.clamp(squash, 0.72, 1.38), 1.0 + (1.0 - squash) * 0.35);

    // Wriggling sapphire fish tail
    if (showFish) {
      fishTail.rotation.y = Math.sin(time * 16.0) * 0.45;
      fishGroup.rotation.z = -0.18 + Math.sin(time * 9.5) * 0.10;
    }

    // Crest & tail airflow flutter
    crestFeathers.forEach((c) => {
      c.mesh.rotation.z = c.baseZ + Math.sin(time * (10 + speedNorm * 14) + c.idx * 0.8) * (0.04 + 0.07 * speedNorm);
    });
    tailFeathers.forEach((t) => {
      t.mesh.rotation.x = t.baseRotX + Math.sin(time * 6.0 + crankAngle * 2.0 + t.index * 0.35) * (0.04 + 0.04 * speedNorm);
    });

    // 4. Solve exact 2-Bone IK for Left and Right legs (locked strictly to pedal tops!)
    [
      { key: 'left', side: -1, leg: legL },
      { key: 'right', side: 1, leg: legR },
    ].forEach(({ key, side, leg }) => {
      _hipW.set(0, P.hipDropY, side * P.hipHalfZ).applyMatrix4(pelvis.matrixWorld);
      bikeInfo.getPedalAnchorWorld(key, _pedalW);
      bikeInfo.getPedalQuaternion(key, _pedalQ);

      leg.foot.position.copy(_pedalW);
      leg.foot.quaternion.copy(_pedalQ);

      _ankleW.copy(P.ankleAbovePedal).applyQuaternion(_pedalQ).add(_pedalW);
      // Slight outward pole vector prevents knees from clipping into diamond top tube
      _poleKnee.set(1.0, 0.25, side * 0.30).normalize();
      solveTwoBoneIK(_hipW, _ankleW, P.femurLen, P.tibiaLen, _poleKnee, _kneeW);

      leg.hipBall.position.copy(_hipW);
      leg.kneeBall.position.copy(_kneeW);
      alignSegment(leg.thigh, _hipW, _kneeW, 1);
      alignSegment(leg.shin, _kneeW, _ankleW, 1);
    });

    // 5. Solve exact 2-Bone IK for Left and Right wings (locked to drop handlebar grips!)
    [
      { index: 0, side: -1, wing: wingL },
      { index: 1, side: 1, wing: wingR },
    ].forEach(({ index, side, wing }) => {
      _shoulderW.set(
        P.shoulderLocalOffset.x,
        P.shoulderLocalOffset.y,
        side * P.shoulderLocalOffset.z
      ).applyMatrix4(torso.matrixWorld);

      bikeInfo.getGripWorld(index, _gripW);
      // Bend elbows outward & slightly up/back for commanding athletic posture
      _poleElbow.set(-0.25, 0.35, side * 1.0).normalize();
      solveTwoBoneIK(_shoulderW, _gripW, P.upperWingLen, P.foreWingLen, _poleElbow, _elbowW);

      wing.shoulderBall.position.copy(_shoulderW);
      wing.elbowBall.position.copy(_elbowW);
      wing.wristClamp.position.copy(_gripW);
      alignSegment(wing.upper, _shoulderW, _elbowW, 1);
      alignSegment(wing.fore, _elbowW, _gripW, 1);

      // Trail feathers sweep gracefully backward (nearly horizontal-diagonal) off forearm & upper wing
      _fDir.subVectors(_gripW, _elbowW).normalize();
      wing.primaryFeathers.forEach((pf) => {
        _fPos.lerpVectors(_elbowW, _gripW, pf.frac);
        pf.mesh.position.copy(_fPos);
        const flutter = Math.sin(time * (12 + speedNorm * 16) + pf.index * 0.9 + side) * (0.035 + 0.045 * speedNorm);
        pf.mesh.rotation.order = 'YXZ';
        pf.mesh.rotation.set(
          Math.PI * 0.5 + 0.12 + flutter,
          -Math.PI * 0.5 + side * (0.14 + pf.index * 0.05),
          Math.PI * 0.08 * side
        );
      });
      wing.secondaryFeathers.forEach((sf) => {
        _fPos.lerpVectors(_shoulderW, _elbowW, sf.frac);
        sf.mesh.position.copy(_fPos);
        const flutter = Math.sin(time * (9 + speedNorm * 12) + sf.index * 0.7 - side) * 0.03;
        sf.mesh.rotation.order = 'YXZ';
        sf.mesh.rotation.set(
          Math.PI * 0.5 + 0.16 + flutter,
          -Math.PI * 0.5 + side * (0.12 + sf.index * 0.04),
          Math.PI * 0.06 * side
        );
      });
    });

    root.updateMatrixWorld(true);
  }

  return {
    root,
    head,
    update,
  };
}

window.PELICAN_RIG = {
  buildPelican,
  solveTwoBoneIK,
};
