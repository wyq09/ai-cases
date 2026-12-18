// Precision diamond bicycle with faceted tubes, brilliant-cut pave gems,
// true tangent-laced 2-cross spokes, exact closed-loop chain solver, and real head-tube steering.

function createBrilliantDiamondGeometry(radius = 0.08, crownHeight = 0.036, pavilionDepth = 0.09, segments = 12) {
  const tableR = radius * 0.56;
  const girdleTopY = crownHeight * 0.14;
  const girdleBotY = -crownHeight * 0.08;
  const positions = [];

  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const am = ((i + 0.5) / segments) * Math.PI * 2;

    const t0 = [Math.cos(a0) * tableR, crownHeight, Math.sin(a0) * tableR];
    const t1 = [Math.cos(a1) * tableR, crownHeight, Math.sin(a1) * tableR];
    const gm = [Math.cos(am) * radius * 0.99, girdleTopY, Math.sin(am) * radius * 0.99];
    const g0 = [Math.cos(a0) * radius, girdleTopY, Math.sin(a0) * radius];
    const g1 = [Math.cos(a1) * radius, girdleTopY, Math.sin(a1) * radius];
    const b0 = [Math.cos(a0) * radius, girdleBotY, Math.sin(a0) * radius];
    const b1 = [Math.cos(a1) * radius, girdleBotY, Math.sin(a1) * radius];
    const culet = [0, -pavilionDepth, 0];
    const center = [0, crownHeight, 0];

    // Table
    pushTri(center, t1, t0);
    // Crown star & bezel facets
    pushTri(t0, t1, gm);
    pushTri(t0, gm, g0);
    pushTri(t1, g1, gm);
    // Girdle band
    pushTri(g0, gm, b0);
    pushTri(gm, b1, b0);
    pushTri(gm, g1, b1);
    // Pavilion facets to culet
    pushTri(b0, b1, culet);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function createGearShape(outerRadius, teeth, innerRadius, spokeHoles = 5) {
  const shape = new THREE.Shape();
  const rootR = outerRadius - Math.min(0.022, (outerRadius * 0.12));
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.36;
    const a3 = a0 + step * 0.56;
    const a4 = a0 + step * 0.78;
    const p0 = [Math.cos(a0) * rootR, Math.sin(a0) * rootR];
    if (i === 0) shape.moveTo(p0[0], p0[1]);
    else shape.lineTo(p0[0], p0[1]);
    shape.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
    shape.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    shape.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  if (spokeHoles > 0) {
    const holeInner = Math.max(innerRadius + 0.028, outerRadius * 0.34);
    const holeOuter = rootR - 0.032;
    if (holeOuter > holeInner + 0.02) {
      const arcStep = (Math.PI * 2) / spokeHoles;
      for (let i = 0; i < spokeHoles; i++) {
        const s0 = i * arcStep + 0.16;
        const s1 = (i + 1) * arcStep - 0.16;
        const hole = new THREE.Path();
        hole.moveTo(Math.cos(s0) * holeInner, Math.sin(s0) * holeInner);
        const segs = 6;
        for (let k = 0; k <= segs; k++) {
          const a = s0 + (s1 - s0) * (k / segs);
          hole.lineTo(Math.cos(a) * holeOuter, Math.sin(a) * holeOuter);
        }
        for (let k = segs; k >= 0; k--) {
          const a = s0 + (s1 - s0) * (k / segs);
          hole.lineTo(Math.cos(a) * holeInner, Math.sin(a) * holeInner);
        }
        hole.closePath();
        shape.holes.push(hole);
      }
    }
  } else {
    const centerHole = new THREE.Path();
    centerHole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
    shape.holes.push(centerHole);
  }

  return shape;
}

function makeStrutMatrix(a, b, radStart, radEnd, outGroup, mat, sides = 8, lugMat = null, gemMat = null) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);

  // Non-indexed faceted prism so every facet catches sharp specular fire
  const geo = new THREE.CylinderGeometry(radEnd, radStart, len, sides, 2, false).toNonIndexed();
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  outGroup.add(mesh);

  if (lugMat) {
    const lugGeo = new THREE.CylinderGeometry(radStart * 1.32, radStart * 1.32, Math.min(0.068, len * 0.12), 10);
    const lugA = new THREE.Mesh(lugGeo, lugMat);
    lugA.position.copy(a).lerp(b, 0.04);
    lugA.quaternion.copy(mesh.quaternion);
    lugA.castShadow = true;
    outGroup.add(lugA);

    const lugB = new THREE.Mesh(lugGeo, lugMat);
    lugB.position.copy(b).lerp(a, 0.04);
    lugB.quaternion.copy(mesh.quaternion);
    lugB.castShadow = true;
    outGroup.add(lugB);
  }

  // Embed gleaming pave diamonds along the top/sides of the faceted tube
  if (gemMat && len > 0.32) {
    const gemCount = Math.max(3, Math.floor(len / 0.12));
    const gemGeo = createBrilliantDiamondGeometry(radStart * 0.56, radStart * 0.28, radStart * 0.45, 8);
    const up = dir.clone().normalize();
    const sideAxis = new THREE.Vector3(0, 0, 1);
    const quatPos = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sideAxis);
    const quatNeg = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sideAxis.clone().negate());

    for (let i = 1; i < gemCount; i++) {
      const t = i / gemCount;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      const r = THREE.MathUtils.lerp(radStart, radEnd, t) * 0.92;
      const g1 = new THREE.Mesh(gemGeo, gemMat);
      g1.position.copy(p).addScaledVector(sideAxis, r);
      g1.quaternion.copy(quatPos);
      outGroup.add(g1);

      const g2 = new THREE.Mesh(gemGeo, gemMat);
      g2.position.copy(p).addScaledVector(sideAxis, -r);
      g2.quaternion.copy(quatNeg);
      outGroup.add(g2);
    }
    void up;
  }

  return mesh;
}

/**
 * Exact 2D external tangent closed loop solver between rear cog (c1, r1) and chainring (c2, r2).
 * Evaluates clockwise (top chain moves +X toward front, bottom returns -X toward rear).
 */
function buildChainLoop(c1, r1, c2, r2) {
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);
  const alpha = Math.acos(THREE.MathUtils.clamp((r2 - r1) / d, -1, 1));

  // External tangent normal angles (pointing outward from center)
  // Top side uses + (PI - alpha), bottom uses - (PI - alpha)
  const topNormal = baseAngle + Math.PI - alpha;
  const botNormal = baseAngle - (Math.PI - alpha);

  // Tangent points on chainring (c2) and cog (c1)
  const pRingTop = { x: c2.x + Math.cos(topNormal) * r2, y: c2.y + Math.sin(topNormal) * r2 };
  const pCogTop = { x: c1.x + Math.cos(topNormal) * r1, y: c1.y + Math.sin(topNormal) * r1 };
  const pCogBot = { x: c1.x + Math.cos(botNormal) * r1, y: c1.y + Math.sin(botNormal) * r1 };
  const pRingBot = { x: c2.x + Math.cos(botNormal) * r2, y: c2.y + Math.sin(botNormal) * r2 };

  // Arc sweeping clockwise (decreasing angle) around ring from topNormal -> botNormal
  let ringSweep = topNormal - botNormal;
  while (ringSweep <= 0) ringSweep += Math.PI * 2;
  while (ringSweep > Math.PI * 2) ringSweep -= Math.PI * 2;
  const ringArcLen = ringSweep * r2;

  // Arc sweeping clockwise around cog from botNormal -> topNormal
  let cogSweep = botNormal - topNormal;
  while (cogSweep <= 0) cogSweep += Math.PI * 2;
  while (cogSweep > Math.PI * 2) cogSweep -= Math.PI * 2;
  const cogArcLen = cogSweep * r1;

  const botLen = Math.hypot(pCogBot.x - pRingBot.x, pCogBot.y - pRingBot.y);
  const topLen = Math.hypot(pRingTop.x - pCogTop.x, pRingTop.y - pCogTop.y);
  const totalLen = topLen + ringArcLen + botLen + cogArcLen;

  function sample(s) {
    let u = ((s % totalLen) + totalLen) % totalLen;

    // 1. Top span: cogTop -> ringTop (moving forward +X)
    if (u < topLen) {
      const t = u / topLen;
      return {
        x: THREE.MathUtils.lerp(pCogTop.x, pRingTop.x, t),
        y: THREE.MathUtils.lerp(pCogTop.y, pRingTop.y, t),
        tx: (pRingTop.x - pCogTop.x) / topLen,
        ty: (pRingTop.y - pCogTop.y) / topLen,
        angle: Math.atan2(pRingTop.y - pCogTop.y, pRingTop.x - pCogTop.x),
      };
    }
    u -= topLen;

    // 2. Chainring arc: topNormal -> botNormal (clockwise)
    if (u < ringArcLen) {
      const t = u / ringArcLen;
      const a = topNormal - t * ringSweep;
      const angle = a - Math.PI * 0.5;
      return {
        x: c2.x + Math.cos(a) * r2,
        y: c2.y + Math.sin(a) * r2,
        tx: Math.cos(angle),
        ty: Math.sin(angle),
        angle,
      };
    }
    u -= ringArcLen;

    // 3. Bottom span: ringBot -> cogBot (returning -X)
    if (u < botLen) {
      const t = u / botLen;
      return {
        x: THREE.MathUtils.lerp(pRingBot.x, pCogBot.x, t),
        y: THREE.MathUtils.lerp(pRingBot.y, pCogBot.y, t),
        tx: (pCogBot.x - pRingBot.x) / botLen,
        ty: (pCogBot.y - pRingBot.y) / botLen,
        angle: Math.atan2(pCogBot.y - pRingBot.y, pCogBot.x - pRingBot.x),
      };
    }
    u -= botLen;

    // 4. Cog arc: botNormal -> topNormal (clockwise)
    const t = u / cogArcLen;
    const a = botNormal - t * cogSweep;
    const angle = a - Math.PI * 0.5;
    return {
      x: c1.x + Math.cos(a) * r1,
      y: c1.y + Math.sin(a) * r1,
      tx: Math.cos(angle),
      ty: Math.sin(angle),
      angle,
    };
  }

  return { totalLen, sample };
}

function buildBicycle(materials, starTex) {
  const G = window.PELICAN_CONSTANTS.BIKE_GEO;
  const root = new THREE.Group();
  root.name = 'diamond_bicycle';

  const frameGroup = new THREE.Group();
  frameGroup.name = 'bike_frame';
  root.add(frameGroup);

  const starAnchors = [];
  const registerStar = (parent, pos, scale = 0.28, color = 0xffffff, phase = 0) => {
    const mat = new THREE.SpriteMaterial({
      map: starTex,
      color: new THREE.Color(color),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.copy(pos);
    sp.scale.set(scale, scale, 1);
    parent.add(sp);
    starAnchors.push({ sprite: sp, baseScale: scale, phase });
    return sp;
  };

  // --- Frame diamond tubes ---
  makeStrutMatrix(G.bb, G.seatCluster, 0.044, 0.038, frameGroup, materials.diamondFrame, 8, materials.goldLug, materials.diamondGem);
  makeStrutMatrix(G.bb, G.headBottom, 0.052, 0.046, frameGroup, materials.diamondFrame, 8, materials.goldLug, materials.diamondGem);
  makeStrutMatrix(G.seatCluster, G.headTop, 0.040, 0.038, frameGroup, materials.diamondFrame, 8, materials.goldLug, materials.diamondGem);
  makeStrutMatrix(G.headBottom, G.headTop, 0.050, 0.050, frameGroup, materials.titaniumAnodized, 12, materials.goldLug, materials.diamondGem);

  // Seatpost & diamond saddle
  makeStrutMatrix(G.seatCluster, G.saddleCenter.clone().add(new THREE.Vector3(0, -0.05, 0)), 0.026, 0.025, frameGroup, materials.goldMirror, 12);

  // Rear stays (symmetric double triangle)
  [-1, 1].forEach((side) => {
    const dropout = G.rearAxle.clone().add(new THREE.Vector3(0, 0, side * G.rearStayHalfZ));
    const bbSide = G.bb.clone().add(new THREE.Vector3(0, -0.01, side * 0.062));
    const seatSide = G.seatCluster.clone().add(new THREE.Vector3(0, -0.04, side * 0.046));
    makeStrutMatrix(bbSide, dropout, 0.028, 0.020, frameGroup, materials.diamondFrame, 6, materials.goldLug);
    makeStrutMatrix(seatSide, dropout, 0.024, 0.018, frameGroup, materials.diamondFrame, 6, materials.goldLug);
  });

  // Hero crown solitaire diamond mounted in the head-tube crest & BB lug
  const bigGemGeo = createBrilliantDiamondGeometry(0.088, 0.042, 0.095, 16);
  const headCrestGem = new THREE.Mesh(bigGemGeo, materials.diamondHero);
  headCrestGem.position.copy(G.headTop).add(new THREE.Vector3(0.075, -0.02, 0));
  headCrestGem.rotation.z = -Math.PI * 0.5;
  frameGroup.add(headCrestGem);
  registerStar(frameGroup, headCrestGem.position.clone().add(new THREE.Vector3(0.04, 0, 0)), 0.52, 0xe6f8ff, 0.4);

  // Bottom bracket sculpted titanium shell
  const bbShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.074, 0.074, 0.16, 20),
    materials.goldMirror
  );
  bbShell.rotation.x = Math.PI * 0.5;
  bbShell.position.copy(G.bb);
  bbShell.castShadow = true;
  frameGroup.add(bbShell);

  // Sculpted luxury saddle (diamond-faceted carbon-gold shell)
  const saddleGroup = new THREE.Group();
  saddleGroup.position.copy(G.saddleCenter);
  const saddleCurve = new THREE.Shape();
  saddleCurve.moveTo(-0.22, 0);
  saddleCurve.quadraticCurveTo(-0.18, 0.11, -0.05, 0.075);
  saddleCurve.quadraticCurveTo(0.10, 0.042, 0.22, 0.025);
  saddleCurve.quadraticCurveTo(0.24, 0, 0.22, -0.025);
  saddleCurve.quadraticCurveTo(0.10, -0.042, -0.05, -0.075);
  saddleCurve.quadraticCurveTo(-0.18, -0.11, -0.22, 0);
  const saddleGeo = new THREE.ExtrudeGeometry(saddleCurve, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  saddleGeo.rotateX(Math.PI * 0.5);
  saddleGeo.translate(0, 0.032, 0);
  const saddleMesh = new THREE.Mesh(saddleGeo, materials.titaniumGold);
  saddleMesh.castShadow = true;
  saddleGroup.add(saddleMesh);

  // Rails under saddle
  [-0.045, 0.045].forEach((z) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.30, 8), materials.diamondGem);
    rail.rotation.z = Math.PI * 0.5;
    rail.position.set(-0.02, -0.022, z);
    saddleGroup.add(rail);
  });
  frameGroup.add(saddleGroup);

  // Brake calipers (fixed to frame/fork)
  const rearCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.06), materials.goldMirror);
  rearCaliper.position.copy(G.rearAxle).add(new THREE.Vector3(-0.13, 0.12, -G.hubHalfWidth - 0.015));
  frameGroup.add(rearCaliper);

  // --- Steerable fork + stem + drop handlebar (rotates around exact head-tube axis!) ---
  const headAxis = new THREE.Vector3().subVectors(G.headTop, G.headBottom).normalize();
  const steerPivot = new THREE.Group();
  steerPivot.name = 'steer_pivot';
  steerPivot.position.copy(G.headBottom);
  frameGroup.add(steerPivot);

  const toLocalSteer = (worldPt) => worldPt.clone().sub(G.headBottom);
  const forkCrownLocal = new THREE.Vector3(0.02, -0.04, 0);
  const frontAxleLocal = toLocalSteer(G.frontAxle);

  [-1, 1].forEach((side) => {
    const topFork = forkCrownLocal.clone().add(new THREE.Vector3(0, 0, side * 0.052));
    const midFork = new THREE.Vector3().lerpVectors(topFork, frontAxleLocal.clone().add(new THREE.Vector3(0, 0, side * G.forkHalfZ)), 0.48);
    midFork.x += 0.04;
    const tipFork = frontAxleLocal.clone().add(new THREE.Vector3(0, 0, side * G.forkHalfZ));
    makeStrutMatrix(topFork, midFork, 0.032, 0.026, steerPivot, materials.diamondFrame, 8, materials.goldLug, materials.diamondGem);
    makeStrutMatrix(midFork, tipFork, 0.026, 0.019, steerPivot, materials.diamondFrame, 8, materials.goldLug, materials.diamondGem);
  });

  // Front brake caliper attached to fork
  const frontCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.06), materials.goldMirror);
  frontCaliper.position.copy(frontAxleLocal).add(new THREE.Vector3(-0.13, 0.12, -G.hubHalfWidth - 0.015));
  steerPivot.add(frontCaliper);

  // Stem & aero drop handlebars
  const headTopLocal = toLocalSteer(G.headTop);
  const stemTopLocal = toLocalSteer(G.stemTop);
  makeStrutMatrix(headTopLocal, headTopLocal.clone().addScaledVector(headAxis, 0.12), 0.032, 0.032, steerPivot, materials.goldMirror, 12);
  makeStrutMatrix(headTopLocal.clone().addScaledVector(headAxis, 0.10), stemTopLocal, 0.028, 0.026, steerPivot, materials.goldMirror, 10, materials.titaniumAnodized);

  // Main handlebar crossbar
  const barLeft = stemTopLocal.clone().add(new THREE.Vector3(0, 0, -G.gripLocalZ));
  const barRight = stemTopLocal.clone().add(new THREE.Vector3(0, 0, G.gripLocalZ));
  makeStrutMatrix(barLeft, barRight, 0.024, 0.024, steerPivot, materials.diamondFrame, 10, materials.goldLug);

  const gripAnchors = [];
  [-1, 1].forEach((side) => {
    const curvePts = [
      stemTopLocal.clone().add(new THREE.Vector3(0, 0, side * G.gripLocalZ)),
      stemTopLocal.clone().add(new THREE.Vector3(G.gripForward + 0.05, -0.01, side * (G.gripLocalZ + 0.02))),
      stemTopLocal.clone().add(new THREE.Vector3(G.gripForward + 0.09, -0.14, side * (G.gripLocalZ + 0.015))),
      stemTopLocal.clone().add(new THREE.Vector3(-0.08, -0.22, side * (G.gripLocalZ + 0.015))),
    ];
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const tubeGeo = new THREE.TubeGeometry(curve, 22, 0.022, 10, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, materials.goldMirror);
    tubeMesh.castShadow = true;
    steerPivot.add(tubeMesh);

    // Radiant diamond bar-end plug
    const endPlug = new THREE.Mesh(createBrilliantDiamondGeometry(0.036, 0.022, 0.028, 10), materials.diamondHero);
    endPlug.position.copy(curvePts[3]);
    endPlug.rotation.z = Math.PI * 0.5;
    steerPivot.add(endPlug);
    registerStar(steerPivot, endPlug.position, 0.26, 0xfff0b8, side > 0 ? 1.2 : 2.8);

    // Brake lever hood & grip anchor (exact point for pelican wing hands!)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.042), materials.titaniumAnodized);
    hood.position.copy(stemTopLocal).add(new THREE.Vector3(G.gripForward + 0.03, 0.035, side * G.gripLocalZ));
    steerPivot.add(hood);

    const anchor = new THREE.Object3D();
    anchor.position.copy(stemTopLocal).add(new THREE.Vector3(G.gripForward, G.gripDrop + 0.01, side * G.gripLocalZ));
    steerPivot.add(anchor);
    gripAnchors.push(anchor);
  });

  // --- Wheel builder (transparent crystal tire + pave diamond rim + 2-cross spokes + disc rotor) ---
  function buildWheel(name) {
    const wheel = new THREE.Group();
    wheel.name = name;

    // Sculpted crystal diamond outer tire with tread blocks for crisp zero-slip read
    const tireGeo = new THREE.TorusGeometry(G.wheelRadius - G.tireTube, G.tireTube, 18, 64);
    const tireMesh = new THREE.Mesh(tireGeo, materials.diamondTire);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    wheel.add(tireMesh);

    // Faceted tread chevrons around tire perimeter (clearly shows rolling motion!)
    const treadGeo = new THREE.BoxGeometry(0.042, 0.016, 0.088);
    const treadCount = 48;
    const treadInst = new THREE.InstancedMesh(treadGeo, materials.goldMirror, treadCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treadCount; i++) {
      const a = (i / treadCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (G.wheelRadius - 0.004), Math.sin(a) * (G.wheelRadius - 0.004), 0);
      dummy.rotation.set(0, 0, a - Math.PI * 0.5);
      dummy.scale.set(i % 4 === 0 ? 1.45 : 1.0, 1, i % 4 === 0 ? 1.15 : 0.85);
      dummy.updateMatrix();
      treadInst.setMatrixAt(i, dummy.matrix);
    }
    treadInst.instanceMatrix.needsUpdate = true;
    wheel.add(treadInst);

    // Deep-section diamond-faceted aero rim
    const rimGeo = new THREE.TorusGeometry(G.rimRadius - 0.036, 0.044, 6, 48).toNonIndexed();
    rimGeo.computeVertexNormals();
    const rimMesh = new THREE.Mesh(rimGeo, materials.diamondFrame);
    wheel.add(rimMesh);

    // Pave brilliant-cut diamonds glittering around BOTH sides of the rim
    const paveGeo = createBrilliantDiamondGeometry(0.028, 0.016, 0.024, 8);
    const paveCount = 36;
    const paveInst = new THREE.InstancedMesh(paveGeo, materials.diamondHero, paveCount * 2);
    let pIdx = 0;
    for (let i = 0; i < paveCount; i++) {
      const a = (i / paveCount) * Math.PI * 2;
      const r = G.rimRadius - 0.040;
      [-1, 1].forEach((side) => {
        dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, side * 0.038);
        dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, side));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        paveInst.setMatrixAt(pIdx++, dummy.matrix);
      });
    }
    paveInst.instanceMatrix.needsUpdate = true;
    wheel.add(paveInst);

    // 4 hero rim star markers (at 0/90/180/270 deg) for explosive rotating star arcs
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      registerStar(
        wheel,
        new THREE.Vector3(Math.cos(a) * (G.rimRadius - 0.036), Math.sin(a) * (G.rimRadius - 0.036), 0.048),
        0.30,
        i % 2 === 0 ? 0xffffff : 0xffe48c,
        i * 1.57
      );
    }

    // Gold inner & outer rim pinstripe rings
    [-0.045, 0.045].forEach((z) => {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(G.rimRadius - 0.008, 0.009, 8, 64), materials.goldMirror);
      stripe.position.z = z;
      wheel.add(stripe);
    });

    // Precision CNC hub with anodized titanium flanges
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, G.hubHalfWidth * 2, 20), materials.goldMirror);
    hub.rotation.x = Math.PI * 0.5;
    wheel.add(hub);
    [-1, 1].forEach((side) => {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.016, 20), materials.titaniumAnodized);
      flange.rotation.x = Math.PI * 0.5;
      flange.position.z = side * (G.hubHalfWidth - 0.014);
      wheel.add(flange);

      const centerGem = new THREE.Mesh(createBrilliantDiamondGeometry(0.036, 0.02, 0.022, 10), materials.diamondHero);
      centerGem.rotation.x = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      centerGem.position.z = side * (G.hubHalfWidth + 0.012);
      wheel.add(centerGem);
    });

    // True 2-cross tangential laced spokes (12 per flange = 24 total)
    const spokeRadius = 0.0068;
    const flangeR = 0.068;
    const rimInnerR = G.rimRadius - 0.072;
    const crossOffsetAngle = 0.42; // realistic tangential lacing angle

    [-1, 1].forEach((side) => {
      const countSide = G.spokeCount / 2;
      for (let i = 0; i < countSide; i++) {
        const baseA = (i / countSide) * Math.PI * 2 + (side > 0 ? 0.13 : 0);
        const tangentDir = i % 2 === 0 ? 1 : -1;
        const rimA = baseA + tangentDir * crossOffsetAngle;
        const start = new THREE.Vector3(Math.cos(baseA) * flangeR, Math.sin(baseA) * flangeR, side * (G.hubHalfWidth - 0.014));
        const end = new THREE.Vector3(Math.cos(rimA) * rimInnerR, Math.sin(rimA) * rimInnerR, side * 0.006);
        makeStrutMatrix(start, end, spokeRadius, spokeRadius, wheel, i % 2 === 0 ? materials.diamondGem : materials.goldMirror, 6);

        // Diamond spoke nipple
        const nip = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), materials.diamondHero);
        nip.position.copy(end);
        wheel.add(nip);
      }
    });

    // Perforated diamond brake rotor (non-drive side -Z)
    const rotorShape = createGearShape(G.rotorRadius, 12, 0.048, 6);
    const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, { depth: 0.010, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
    rotorGeo.translate(0, 0, -0.005);
    const rotorMesh = new THREE.Mesh(rotorGeo, materials.titaniumAnodized);
    rotorMesh.position.z = -G.hubHalfWidth - 0.015;
    wheel.add(rotorMesh);

    return wheel;
  }

  const rearWheel = buildWheel('rear_wheel');
  rearWheel.position.copy(G.rearAxle);
  frameGroup.add(rearWheel);

  const frontWheel = buildWheel('front_wheel');
  frontWheel.position.copy(frontAxleLocal);
  steerPivot.add(frontWheel);

  // --- Rear cassette (5 stacked gears, largest = active cogRadius 16T) ---
  const cassetteGroup = new THREE.Group();
  cassetteGroup.position.set(G.rearAxle.x, G.rearAxle.y, G.chainPlaneZ - 0.008);
  frameGroup.add(cassetteGroup);
  const cogSizes = [
    { r: G.cogRadius, t: G.cogTeeth, z: 0.008, mat: materials.goldMirror },
    { r: G.cogRadius * 0.86, t: 14, z: -0.008, mat: materials.titaniumAnodized },
    { r: G.cogRadius * 0.74, t: 12, z: -0.022, mat: materials.diamondGem },
    { r: G.cogRadius * 0.64, t: 11, z: -0.036, mat: materials.goldMirror },
  ];
  cogSizes.forEach((cog) => {
    const cg = new THREE.ExtrudeGeometry(createGearShape(cog.r, cog.t, 0.034, 0), {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.001,
      bevelSegments: 1,
    });
    cg.translate(0, 0, -0.0045);
    const cm = new THREE.Mesh(cg, cog.mat);
    cm.position.z = cog.z;
    cassetteGroup.add(cm);
  });

  // Rear derailleur cage & decorative pulley wheels
  const derailleur = new THREE.Group();
  derailleur.position.set(G.rearAxle.x, G.rearAxle.y - 0.21, G.chainPlaneZ + 0.006);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.19, 0.028), materials.titaniumAnodized);
  cage.rotation.z = 0.28;
  derailleur.add(cage);
  const pulleyGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.014, 12);
  const pulleyTop = new THREE.Mesh(pulleyGeo, materials.goldMirror);
  pulleyTop.rotation.x = Math.PI * 0.5;
  pulleyTop.position.set(0.02, 0.075, 0);
  const pulleyBot = new THREE.Mesh(pulleyGeo, materials.diamondHero);
  pulleyBot.rotation.x = Math.PI * 0.5;
  pulleyBot.position.set(-0.02, -0.075, 0);
  derailleur.add(pulleyTop, pulleyBot);
  frameGroup.add(derailleur);

  // --- Crankset + 52T chainring + exact 180-deg cranks + self-leveling diamond pedals ---
  const crankPivot = new THREE.Group();
  crankPivot.name = 'crank_pivot';
  crankPivot.position.copy(G.bb);
  frameGroup.add(crankPivot);

  const ringGeo = new THREE.ExtrudeGeometry(
    createGearShape(G.chainringRadius, G.chainringTeeth, 0.046, 5),
    { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 }
  );
  ringGeo.translate(0, 0, -0.007);
  const chainringMesh = new THREE.Mesh(ringGeo, materials.goldMirror);
  chainringMesh.position.z = G.chainPlaneZ;
  chainringMesh.castShadow = true;
  crankPivot.add(chainringMesh);

  // Diamond bezel studs around the chainring face
  const ringGemGeo = createBrilliantDiamondGeometry(0.022, 0.012, 0.016, 8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const g = new THREE.Mesh(ringGemGeo, materials.diamondHero);
    g.position.set(Math.cos(a) * (G.chainringRadius * 0.65), Math.sin(a) * (G.chainringRadius * 0.65), G.chainPlaneZ + 0.014);
    g.rotation.x = Math.PI * 0.5;
    crankPivot.add(g);
  }
  registerStar(crankPivot, new THREE.Vector3(0, 0, G.chainPlaneZ + 0.028), 0.36, 0xffe48c, 0.9);

  // Cranks & self-leveling pedals (side +1 = right/drive side, side -1 = left side)
  const pedalPivots = { left: null, right: null };
  const pedalAnchors = { left: null, right: null };

  [
    { key: 'right', side: 1, phase: 0 },
    { key: 'left', side: -1, phase: Math.PI },
  ].forEach(({ key, side, phase }) => {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = phase;
    const zArm = side * 0.16;

    // Faceted gold crank arm
    const armGeo = new THREE.BoxGeometry(G.crankLength + 0.06, 0.056, 0.028);
    armGeo.translate(G.crankLength * 0.5, 0, 0);
    const armMesh = new THREE.Mesh(armGeo, materials.titaniumGold);
    armMesh.position.z = zArm;
    armMesh.castShadow = true;
    armGroup.add(armMesh);

    // Pave diamond inlay along crank arm
    for (let k = 0; k < 4; k++) {
      const gem = new THREE.Mesh(createBrilliantDiamondGeometry(0.016, 0.008, 0.012, 8), materials.diamondHero);
      gem.position.set(0.065 + k * 0.068, 0, zArm + side * 0.018);
      gem.rotation.x = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      armGroup.add(gem);
    }

    // Pedal spindle
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), materials.goldMirror);
    spindle.rotation.x = Math.PI * 0.5;
    spindle.position.set(G.crankLength, 0, side * 0.215);
    armGroup.add(spindle);

    // Self-leveling diamond pedal platform
    const pedal = new THREE.Group();
    pedal.position.set(G.crankLength, 0, side * G.pedalHalfZ);

    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.11), materials.diamondFrame);
    plat.castShadow = true;
    pedal.add(plat);

    const rimTrim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.014, 0.12), materials.goldMirror);
    pedal.add(rimTrim);

    // Anchor on top surface of pedal for pelican foot IK
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.016, 0);
    pedal.add(anchor);

    armGroup.add(pedal);
    crankPivot.add(armGroup);
    pedalPivots[key] = pedal;
    pedalAnchors[key] = anchor;
  });

  // --- Exact Closed-Loop Gold & Diamond Roller Chain (92 links!) ---
  const chainLoop = buildChainLoop(
    { x: G.rearAxle.x, y: G.rearAxle.y },
    G.cogRadius,
    { x: G.bb.x, y: G.bb.y },
    G.chainringRadius
  );

  const linkPlateGeo = new THREE.BoxGeometry(chainLoop.totalLen / G.chainLinks * 0.96, 0.024, 0.028);
  const linkPinGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.036, 8);
  linkPinGeo.rotateX(Math.PI * 0.5);

  const chainPlates = new THREE.InstancedMesh(linkPlateGeo, materials.titaniumGold, G.chainLinks);
  const chainPins = new THREE.InstancedMesh(linkPinGeo, materials.diamondHero, G.chainLinks);
  chainPlates.castShadow = true;
  frameGroup.add(chainPlates, chainPins);

  const chainDummy = new THREE.Object3D();
  function updateChain(crankAngle) {
    // Chainring clockwise rotation (-crankAngle around +Z) advances chain arc-length by +crankAngle * chainringRadius
    const chainOffset = crankAngle * G.chainringRadius;
    const step = chainLoop.totalLen / G.chainLinks;
    for (let i = 0; i < G.chainLinks; i++) {
      const pt = chainLoop.sample(i * step + chainOffset);
      const isOuter = i % 2 === 0;
      chainDummy.position.set(pt.x, pt.y, G.chainPlaneZ);
      chainDummy.rotation.set(0, 0, pt.angle);
      chainDummy.scale.set(1, isOuter ? 1.12 : 0.84, isOuter ? 1.15 : 0.78);
      chainDummy.updateMatrix();
      chainPlates.setMatrixAt(i, chainDummy.matrix);

      chainDummy.scale.set(1, 1, 1);
      chainDummy.updateMatrix();
      chainPins.setMatrixAt(i, chainDummy.matrix);
    }
    chainPlates.instanceMatrix.needsUpdate = true;
    chainPins.instanceMatrix.needsUpdate = true;
  }

  // Head-tube local axis quaternion cache
  const _steerQuat = new THREE.Quaternion();
  const _worldPos = new THREE.Vector3();

  function update(state) {
    const { crankAngle, steerAngle, frameRoll, framePitch, rideHeightOffset, time, blingBoost } = state;

    // 1. Frame suspension/lean/bunnyhop kinematics
    root.position.y = rideHeightOffset;
    root.rotation.x = frameRoll;
    root.rotation.z = framePitch;

    // 2. Steering strictly around true tilted head-tube axis
    _steerQuat.setFromAxisAngle(headAxis, steerAngle);
    steerPivot.quaternion.copy(_steerQuat);

    // 3. Exact gear-ratio coupling: wheelAngle = crankAngle * (52 / 16)
    const wheelAngle = crankAngle * G.gearRatio;
    rearWheel.rotation.z = -wheelAngle;
    frontWheel.rotation.z = -wheelAngle;
    cassetteGroup.rotation.z = -wheelAngle;
    crankPivot.rotation.z = -crankAngle;

    // Rear derailleur pulleys spin proportionally
    pulleyTop.rotation.y = wheelAngle * 2.1;
    pulleyBot.rotation.y = wheelAngle * 2.1;

    // 4. Keep pedals level (+ subtle biological ankling pitch)
    const ankleL = -0.14 * Math.sin(crankAngle + Math.PI);
    const ankleR = -0.14 * Math.sin(crankAngle);
    pedalPivots.right.rotation.z = crankAngle + ankleR;
    pedalPivots.left.rotation.z = crankAngle - Math.PI + ankleL;

    // 5. Exact closed-loop chain advance
    updateChain(crankAngle);

    // 6. Twinkle star flare sprites
    for (let i = 0; i < starAnchors.length; i++) {
      const s = starAnchors[i];
      const pulse = 0.45 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(time * 7.2 + s.phase + wheelAngle * 0.6), 6.0);
      const sc = s.baseScale * 0.68 * pulse * (0.55 + 0.48 * blingBoost);
      s.sprite.scale.set(sc, sc, 1);
      s.sprite.material.opacity = Math.min(1.0, 0.28 + 0.65 * pulse * (blingBoost * 0.55));
    }

    root.updateMatrixWorld(true);
    return {
      wheelAngle,
      getPedalAnchorWorld(sideKey, out = new THREE.Vector3()) {
        return pedalAnchors[sideKey].getWorldPosition(out);
      },
      getPedalQuaternion(sideKey, out = new THREE.Quaternion()) {
        return pedalPivots[sideKey].getWorldQuaternion(out);
      },
      getSaddleWorld(out = new THREE.Vector3()) {
        return saddleGroup.getWorldPosition(out);
      },
      getGripWorld(index, out = new THREE.Vector3()) {
        return gripAnchors[index].getWorldPosition(out);
      },
      getRearContactWorld(out = new THREE.Vector3()) {
        _worldPos.set(G.rearAxle.x, 0, 0);
        return out.copy(_worldPos).add(new THREE.Vector3(0, rideHeightOffset, 0));
      },
      getFrontContactWorld(out = new THREE.Vector3()) {
        _worldPos.set(G.frontAxle.x, 0, 0);
        return out.copy(_worldPos).add(new THREE.Vector3(0, rideHeightOffset, 0));
      },
    };
  }

  // Initial sync
  update({
    crankAngle: 0,
    steerAngle: 0,
    frameRoll: 0,
    framePitch: 0,
    rideHeightOffset: 0,
    time: 0,
    blingBoost: 2.25,
  });

  return {
    root,
    update,
    starAnchors,
  };
}

window.PELICAN_BIKE = {
  buildBicycle,
  createBrilliantDiamondGeometry,
  buildChainLoop,
};
