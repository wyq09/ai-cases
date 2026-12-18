// Custom HalfFloat HDR optical post-processing pipeline:
// Bright Extract -> 4-level Kawase Bloom -> Anamorphic Lens Streak -> 6-Ray Diamond Starburst
// -> Chromatic Aberration + Ghost Lens Flare + ACES Filmic Tone Mapping.

function createPostProcessor(renderer, initialWidth, initialHeight) {
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMesh = new THREE.Mesh(quadGeo, null);
  quadScene.add(quadMesh);

  const makeRT = (w, h) =>
    new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

  let sceneRT = new THREE.WebGLRenderTarget(Math.max(2, initialWidth), Math.max(2, initialHeight), {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples: 0,
  });

  let brightRT = makeRT(initialWidth / 2, initialHeight / 2);
  let bloomA = makeRT(initialWidth / 2, initialHeight / 2);
  let bloomB = makeRT(initialWidth / 4, initialHeight / 4);
  let bloomC = makeRT(initialWidth / 8, initialHeight / 8);
  let bloomTmpB = makeRT(initialWidth / 4, initialHeight / 4);
  let bloomTmpC = makeRT(initialWidth / 8, initialHeight / 8);
  let streakRT = makeRT(initialWidth / 2, initialHeight / 4);
  let streakTmpRT = makeRT(initialWidth / 2, initialHeight / 4);
  let starRT = makeRT(initialWidth / 2, initialHeight / 2);

  const baseVert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  // 1. Bright highlight extraction with soft knee (keeps deep obsidian blacks ultra-clean)
  const brightMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      uThreshold: { value: 0.78 },
      uKnee: { value: 0.45 },
    },
    vertexShader: baseVert,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene;
      uniform float uThreshold;
      uniform float uKnee;
      varying vec2 vUv;
      void main() {
        vec3 col = min(texture2D(tScene, vUv).rgb, vec3(9.0));
        float lum = max(col.r, max(col.g, col.b));
        float soft = clamp(lum - uThreshold + uKnee, 0.0, 2.0 * uKnee);
        soft = (soft * soft) / (4.0 * uKnee + 0.0001);
        float contrib = max(soft, lum - uThreshold) / max(lum, 0.0001);
        gl_FragColor = vec4(col * max(0.0, contrib), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // 2. Separable wide Gaussian blur pass
  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uDir: { value: new THREE.Vector2(1 / 512, 0) },
    },
    vertexShader: baseVert,
    fragmentShader: /* glsl */ `
      uniform sampler2D tInput;
      uniform vec2 uDir;
      varying vec2 vUv;
      void main() {
        vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
        sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
        sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
        sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
        sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // 3. Anamorphic horizontal streak (cinema glare!)
  const streakMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uStep: { value: new THREE.Vector2(1 / 480, 0) },
      uTint: { value: new THREE.Color(0x9eeaff) },
    },
    vertexShader: baseVert,
    fragmentShader: /* glsl */ `
      uniform sampler2D tInput;
      uniform vec2 uStep;
      uniform vec3 uTint;
      varying vec2 vUv;
      void main() {
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        for (int i = -10; i <= 10; i++) {
          float fi = float(i);
          float w = exp(-abs(fi) * 0.24);
          vec2 off = uStep * fi * 2.2;
          vec3 s = texture2D(tInput, clamp(vUv + off, 0.001, 0.999)).rgb;
          acc += s * w;
          wSum += w;
        }
        vec3 res = (acc / wSum) * mix(vec3(1.0), uTint, 0.38);
        gl_FragColor = vec4(res, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // 4. 6-ray diamond starburst flare (razor-sharp diagonal spikes!)
  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uAspect: { value: 16 / 9 },
      uLen: { value: 0.0055 },
      uTime: { value: 0 },
    },
    vertexShader: baseVert,
    fragmentShader: /* glsl */ `
      uniform sampler2D tInput;
      uniform float uAspect;
      uniform float uLen;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec3 acc = vec3(0.0);
        vec2 aspectScale = vec2(1.0 / uAspect, 1.0);
        float rot = sin(uTime * 0.35) * 0.08;
        vec2 dirs[3];
        dirs[0] = vec2(cos(0.52 + rot), sin(0.52 + rot)) * aspectScale;
        dirs[1] = vec2(cos(-0.52 + rot), sin(-0.52 + rot)) * aspectScale;
        dirs[2] = vec2(cos(1.57 + rot), sin(1.57 + rot)) * aspectScale;

        for (int d = 0; d < 3; d++) {
          for (int i = -12; i <= 12; i++) {
            float fi = float(i) * 0.5;
            float w = exp(-abs(fi) * 0.44);
            vec2 off = dirs[d] * fi * uLen;
            vec3 c = texture2D(tInput, clamp(vUv + off, 0.001, 0.999)).rgb;
            float hueShift = abs(fi) / 6.0;
            vec3 rainbow = mix(vec3(1.0, 0.96, 0.85), vec3(0.62, 0.90, 1.0), hueShift);
            acc += c * w * rainbow;
          }
        }
        gl_FragColor = vec4(acc * 0.052, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // 5. Final optical composite + ACES Filmic Tone Mapping + Flash Burst + Ghost Ring
  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tBloomA: { value: null },
      tBloomB: { value: null },
      tBloomC: { value: null },
      tStreak: { value: null },
      tStar: { value: null },
      uExposure: { value: 1.18 },
      uBloomStrength: { value: 1.12 },
      uStreakStrength: { value: 0.82 },
      uStarStrength: { value: 0.92 },
      uAberration: { value: 0.0026 },
      uFlashPulse: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: baseVert,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene;
      uniform sampler2D tBloomA;
      uniform sampler2D tBloomB;
      uniform sampler2D tBloomC;
      uniform sampler2D tStreak;
      uniform sampler2D tStar;
      uniform float uExposure;
      uniform float uBloomStrength;
      uniform float uStreakStrength;
      uniform float uStarStrength;
      uniform float uAberration;
      uniform float uFlashPulse;
      uniform float uTime;
      varying vec2 vUv;

      vec3 acesFilm(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float r2 = dot(centered, centered);
        vec2 caOffset = centered * uAberration * (1.0 + uFlashPulse * 2.4) * (0.4 + r2 * 2.8);

        // Radial chromatic dispersion on main HDR image
        vec3 base;
        base.r = texture2D(tScene, clamp(vUv + caOffset, 0.001, 0.999)).r;
        base.g = texture2D(tScene, vUv).g;
        base.b = texture2D(tScene, clamp(vUv - caOffset, 0.001, 0.999)).b;

        vec3 bloom = texture2D(tBloomA, vUv).rgb * 0.46
                   + texture2D(tBloomB, vUv).rgb * 0.62
                   + texture2D(tBloomC, vUv).rgb * 0.78;

        vec3 streak = texture2D(tStreak, vUv).rgb;
        vec3 star = texture2D(tStar, vUv).rgb;

        // Subtle opposite-quadrant lens ghost flare from brightest center highlights
        vec2 ghostUv = vec2(1.0) - vUv;
        vec3 ghost = texture2D(tBloomC, ghostUv).rgb * vec3(0.55, 0.78, 1.0) * 0.18;

        float flashBoost = 1.0 + uFlashPulse * 0.85;
        vec3 hdr = base
                 + bloom * uBloomStrength * flashBoost
                 + streak * uStreakStrength * (1.0 + uFlashPulse * 1.1)
                 + star * uStarStrength * (1.0 + uFlashPulse * 1.25)
                 + ghost * (0.35 + 0.65 * uStreakStrength);

        // Brief incandescent starburst flash wash on burst trigger (controlled so subject stays crisp!)
        hdr += vec3(1.0, 0.94, 0.80) * uFlashPulse * 0.10 * exp(-r2 * 3.8);

        hdr *= uExposure * (1.0 + uFlashPulse * 0.16);

        vec3 mapped = acesFilm(hdr);
        mapped = pow(mapped, vec3(1.0 / 2.2));

        // Luxury micro-contrast & rich gold/prism saturation
        float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
        mapped = mix(vec3(luma), mapped, 1.16);
        mapped = clamp((mapped - 0.5) * 1.06 + 0.5, 0.0, 1.0);

        // Gentle luxury vignette (keeps focus glued to the gleaming bike & pelican)
        float vig = 1.0 - smoothstep(0.42, 1.08, r2 * 1.55);
        mapped *= mix(0.72, 1.0, vig);

        // Micro film dither prevents banding on dark obsidian gradients
        float dither = (fract(sin(dot(gl_FragCoord.xy + uTime * 13.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        mapped += dither;

        gl_FragColor = vec4(mapped, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  function pass(mat, target) {
    quadMesh.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function resize(w, h) {
    const rw = Math.max(2, Math.floor(w));
    const rh = Math.max(2, Math.floor(h));
    sceneRT.setSize(rw, rh);
    brightRT.setSize(Math.max(2, Math.floor(rw / 2)), Math.max(2, Math.floor(rh / 2)));
    bloomA.setSize(Math.max(2, Math.floor(rw / 2)), Math.max(2, Math.floor(rh / 2)));
    bloomB.setSize(Math.max(2, Math.floor(rw / 4)), Math.max(2, Math.floor(rh / 4)));
    bloomC.setSize(Math.max(2, Math.floor(rw / 8)), Math.max(2, Math.floor(rh / 8)));
    bloomTmpB.setSize(Math.max(2, Math.floor(rw / 4)), Math.max(2, Math.floor(rh / 4)));
    bloomTmpC.setSize(Math.max(2, Math.floor(rw / 8)), Math.max(2, Math.floor(rh / 8)));
    streakRT.setSize(Math.max(2, Math.floor(rw / 2)), Math.max(2, Math.floor(rh / 4)));
    streakTmpRT.setSize(Math.max(2, Math.floor(rw / 2)), Math.max(2, Math.floor(rh / 4)));
    starRT.setSize(Math.max(2, Math.floor(rw / 2)), Math.max(2, Math.floor(rh / 2)));
    starMat.uniforms.uAspect.value = rw / Math.max(1, rh);
  }

  function render(scene, camera, params, time, flashPulse) {
    // 1. Render full HDR scene
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    // 2. Bright extract
    brightMat.uniforms.tScene.value = sceneRT.texture;
    brightMat.uniforms.uThreshold.value = Math.max(0.28, params.bloomThreshold - flashPulse * 0.25);
    pass(brightMat, brightRT);

    // 3. Multi-scale Gaussian Bloom pyramid
    blurMat.uniforms.tInput.value = brightRT.texture;
    blurMat.uniforms.uDir.value.set(1.5 / brightRT.width, 0);
    pass(blurMat, bloomA);

    blurMat.uniforms.tInput.value = bloomA.texture;
    blurMat.uniforms.uDir.value.set(0, 1.5 / brightRT.height);
    pass(blurMat, bloomTmpB);

    blurMat.uniforms.tInput.value = bloomTmpB.texture;
    blurMat.uniforms.uDir.value.set(2.0 / bloomTmpB.width, 0);
    pass(blurMat, bloomB);

    blurMat.uniforms.tInput.value = bloomB.texture;
    blurMat.uniforms.uDir.value.set(0, 2.0 / bloomB.height);
    pass(blurMat, bloomTmpC);

    blurMat.uniforms.tInput.value = bloomTmpC.texture;
    blurMat.uniforms.uDir.value.set(2.2 / bloomTmpC.width, 0);
    pass(blurMat, bloomC);

    // 4. Anamorphic horizontal glare streak
    streakMat.uniforms.tInput.value = brightRT.texture;
    streakMat.uniforms.uStep.value.set(1.0 / streakRT.width, 0);
    pass(streakMat, streakTmpRT);
    streakMat.uniforms.tInput.value = streakTmpRT.texture;
    streakMat.uniforms.uStep.value.set(2.4 / streakRT.width, 0);
    pass(streakMat, streakRT);

    // 5. 6-ray diamond starburst flare
    starMat.uniforms.tInput.value = brightRT.texture;
    starMat.uniforms.uLen.value = 0.0052 + (params.starStrength * 0.0018) + flashPulse * 0.003;
    starMat.uniforms.uTime.value = time;
    pass(starMat, starRT);

    // 6. Final optical composite to screen
    compositeMat.uniforms.tScene.value = sceneRT.texture;
    compositeMat.uniforms.tBloomA.value = bloomA.texture;
    compositeMat.uniforms.tBloomB.value = bloomB.texture;
    compositeMat.uniforms.tBloomC.value = bloomC.texture;
    compositeMat.uniforms.tStreak.value = streakRT.texture;
    compositeMat.uniforms.tStar.value = starRT.texture;
    compositeMat.uniforms.uExposure.value = params.exposure;
    compositeMat.uniforms.uBloomStrength.value = params.bloomStrength;
    compositeMat.uniforms.uStreakStrength.value = params.streakStrength;
    compositeMat.uniforms.uStarStrength.value = params.starStrength;
    compositeMat.uniforms.uAberration.value = params.aberration;
    compositeMat.uniforms.uFlashPulse.value = flashPulse;
    compositeMat.uniforms.uTime.value = time;
    pass(compositeMat, null);
  }

  return {
    resize,
    render,
  };
}

window.PELICAN_POSTFX = {
  createPostProcessor,
};
