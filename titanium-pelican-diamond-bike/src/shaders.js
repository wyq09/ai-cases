// Custom GLSL shaders: 5-wavelength dispersive diamond fire, studio dome, volumetric beams, and mirror runway.

function createDiamondShaderMaterial(options = {}) {
  const {
    tint = new THREE.Color(0xf4fbff),
    fireStrength = 1.65,
    brilliance = 2.1,
    envScale = 1.0,
    facetSharpness = 18.0,
    useFlatDerivatives = true,
  } = options;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: tint.clone() },
      uFire: { value: fireStrength },
      uBrilliance: { value: brilliance },
      uEnvScale: { value: envScale },
      uFacetSharpness: { value: facetSharpness },
      uBoost: { value: 2.25 },
      uKeyDir: { value: new THREE.Vector3(0.45, 0.78, 0.42).normalize() },
      uRimDir: { value: new THREE.Vector3(-0.62, 0.55, -0.56).normalize() },
      uKeyColor: { value: new THREE.Color(0xfff6e0) },
      uRimColor: { value: new THREE.Color(0x74e5ff) },
      uAccentColor: { value: new THREE.Color(0xff5dc8) },
      uUseFlat: { value: useFlatDerivatives ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      uniform float uFire;
      uniform float uBrilliance;
      uniform float uEnvScale;
      uniform float uFacetSharpness;
      uniform float uBoost;
      uniform vec3 uKeyDir;
      uniform vec3 uRimDir;
      uniform vec3 uKeyColor;
      uniform vec3 uRimColor;
      uniform vec3 uAccentColor;
      uniform float uUseFlat;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      // High-contrast procedural HDR studio reflection environment
      // True diamonds look blinding ONLY because dark extinction facets contrast sharply with razor white/rainbow spikes!
      vec3 sampleJewelryStudio(vec3 dir, float time) {
        vec3 d = normalize(dir);
        float y = d.y;

        // Deep sapphire-obsidian interior contrast (makes facets read crisp & crystalline!)
        vec3 col = mix(vec3(0.012, 0.018, 0.036), vec3(0.04, 0.055, 0.11), smoothstep(-0.3, 0.85, y));

        // Razor-thin rotating overhead light blades
        float az = atan(d.z, d.x);
        float rot = time * 0.45;
        float strips = pow(max(0.0, sin(az * 6.0 + rot)), 46.0) * smoothstep(-0.15, 0.85, y);
        float fineStrips = pow(max(0.0, cos(az * 14.0 - rot * 1.45 + y * 5.0)), 68.0);
        float horizonRing = pow(max(0.0, 1.0 - abs(y - 0.12) * 10.5), 6.0);
        float topBox = pow(max(0.0, y), 18.0) * (0.45 + 0.55 * sin(az * 4.0 - rot * 0.5));

        col += uKeyColor * (strips * 3.1 + topBox * 1.9);
        col += uRimColor * (fineStrips * 4.2 + horizonRing * 0.95);
        col += uAccentColor * pow(max(0.0, sin(az * 8.0 - rot * 2.1 + y * 3.5)), 56.0) * 2.8;

        // Hard pinpoint key & rim specular bulbs (the blinding star makers!)
        float kDot = max(0.0, dot(d, normalize(uKeyDir + vec3(sin(time * 0.7) * 0.22, 0.0, cos(time * 0.6) * 0.22))));
        float rDot = max(0.0, dot(d, uRimDir));
        col += uKeyColor * pow(kDot, 128.0) * 11.0;
        col += uRimColor * pow(rDot, 96.0) * 8.5;

        // Subtle cool crystal reflection below
        if (y < 0.0) {
          float grid = pow(max(0.0, sin(d.x * 16.0) * sin(d.z * 16.0)), 14.0);
          col += mix(uKeyColor, uRimColor, 0.55) * grid * 0.45 * abs(y);
        }
        return col;
      }

      // Spectral wavelength to RGB approximation for fiery dispersion
      vec3 spectrumColor(float t) {
        vec3 c = 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        return pow(max(c, 0.0), vec3(1.15));
      }

      void main() {
        vec3 geoN = normalize(vWorldNormal);
        vec3 flatN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
        vec3 N = normalize(mix(geoN, flatN, uUseFlat));
        if (!gl_FrontFacing) N = -N;

        vec3 V = normalize(cameraPosition - vWorldPos);
        float NoV = max(0.0, dot(N, V));

        // Schlick Fresnel for diamond IOR = 2.417 => F0 = ((1-2.417)/(1+2.417))^2 ≈ 0.172
        float fresnel = 0.172 + (1.0 - 0.172) * pow(1.0 - NoV, 5.0);

        // External mirror reflection
        vec3 R = reflect(-V, N);
        vec3 reflCol = sampleJewelryStudio(R, uTime);

        // Internal total reflection with strong 5-wavelength chromatic dispersion (Abbe dispersion 0.044)
        vec3 internalAccum = vec3(0.0);
        float iors[5];
        iors[0] = 2.35; // deep red
        iors[1] = 2.39; // amber
        iors[2] = 2.417; // green (sodium D line)
        iors[3] = 2.45; // cyan
        iors[4] = 2.50; // violet

        vec3 weights[5];
        weights[0] = vec3(1.0, 0.08, 0.02);
        weights[1] = vec3(0.75, 0.55, 0.05);
        weights[2] = vec3(0.10, 0.95, 0.25);
        weights[3] = vec3(0.02, 0.55, 0.95);
        weights[4] = vec3(0.45, 0.08, 1.0);

        // Micro facet twist inside pavilion for multi-bounce internal bounce feel
        float facetSeed = dot(floor(vLocalPos * 24.0 + N * 9.0), vec3(12.9898, 78.233, 37.719));
        vec3 pavilionAxis = normalize(vec3(sin(facetSeed), cos(facetSeed * 0.73), sin(facetSeed * 1.41)) * 0.32 + vec3(0.0, 1.0, 0.0));

        for (int i = 0; i < 5; i++) {
          vec3 refr = refract(-V, N, 1.0 / iors[i]);
          // Two internal bounces inside virtual brilliant-cut pavilion
          vec3 bounce1 = reflect(refr, normalize(-N + pavilionAxis * 0.45));
          vec3 bounce2 = reflect(bounce1, normalize(cross(N, pavilionAxis) * 0.55 + N));
          vec3 envSample = sampleJewelryStudio(bounce1, uTime + float(i) * 0.05) * 0.65
                         + sampleJewelryStudio(bounce2, uTime - float(i) * 0.04) * 0.55;
          internalAccum += envSample * weights[i];
        }
        internalAccum *= (0.48 * uFire);

        // Crisp facet scintillation spikes (creates discrete blinding pinpoints without whitewashing!)
        vec3 H1 = normalize(V + normalize(uKeyDir + vec3(sin(uTime * 1.1) * 0.24, 0.08, cos(uTime * 0.9) * 0.24)));
        vec3 H2 = normalize(V + uRimDir);
        vec3 H3 = normalize(V + normalize(vec3(cos(uTime * 1.7), 0.72, sin(uTime * 1.3))));

        float s1 = pow(max(0.0, dot(N, H1)), uFacetSharpness * 9.0);
        float s2 = pow(max(0.0, dot(N, H2)), uFacetSharpness * 8.0);
        float s3 = pow(max(0.0, dot(N, H3)), uFacetSharpness * 10.5);

        float specHue = fract(dot(N, vec3(2.3, 3.7, 5.1)) + NoV * 2.1 + uTime * 0.32);
        vec3 sparkleFire = spectrumColor(specHue) * (s2 * 4.2 + s3 * 6.0) + vec3(1.0) * (s1 * 8.5 + s3 * 4.2);

        // Bright diamond rim edge fire
        float edgeFire = pow(1.0 - NoV, 3.8);
        vec3 edgeRainbow = spectrumColor(fract(dot(N, R) * 1.7 + uTime * 0.2 + NoV * 1.5)) * edgeFire * 0.95 * uFire;

        // Combine diamond optics with dark extinction contrast + vivid fire
        vec3 diamondCol = internalAccum * uTint * (uBrilliance * 0.56)
                        + reflCol * (0.16 + fresnel * 0.92) * uEnvScale
                        + edgeRainbow
                        + sparkleFire * (0.45 + 0.42 * uFire);

        // Crisp ice-blue crystal body floor (keeps facet geometry unmistakable)
        diamondCol += uTint * vec3(0.10, 0.14, 0.19) * (0.35 + 0.55 * fresnel);

        // Soft highlight clamp prevents 100-unit HDR blowouts from washing out the whole frame
        diamondCol = min(diamondCol * (uBoost * 0.48), vec3(7.5));

        gl_FragColor = vec4(diamondCol, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

function createStudioDomeMaterial(theme) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(theme.bgTop) },
      uHorizon: { value: new THREE.Color(theme.bgHorizon) },
      uBottom: { value: new THREE.Color(theme.bgBottom) },
      uGlowA: { value: new THREE.Color(theme.domeGlowA) },
      uGlowB: { value: new THREE.Color(theme.domeGlowB) },
      uGlowC: { value: new THREE.Color(theme.domeGlowC) },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform vec3 uGlowA;
      uniform vec3 uGlowB;
      uniform vec3 uGlowC;
      uniform float uIntensity;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 base = h >= 0.0
          ? mix(uHorizon, uTop, pow(h, 0.55))
          : mix(uHorizon, uBottom, pow(-h, 0.6));

        float az = atan(d.z, d.x);

        // Elegant slow aurora / luxury gallery light ribbons
        float rib1 = sin(az * 3.0 + uTime * 0.25 + sin(h * 5.0 + uTime * 0.18) * 1.4);
        float band1 = exp(-pow((h - 0.24 - rib1 * 0.09) * 8.5, 2.0));
        float rib2 = cos(az * 4.0 - uTime * 0.21 + h * 4.0);
        float band2 = exp(-pow((h - 0.42 - rib2 * 0.10) * 10.0, 2.0));
        float spotHalo = exp(-pow(length(vec2(sin(az - uTime * 0.15) * 1.6, h - 0.22)) * 2.1, 2.0));

        vec3 col = base;
        col += uGlowA * band1 * 0.28 * uIntensity;
        col += uGlowB * band2 * 0.26 * uIntensity;
        col += uGlowC * spotHalo * 0.22 * uIntensity;

        // Crisp distant light bokeh glints in upper gallery vault
        float stars = pow(max(0.0, sin(az * 47.0) * cos(h * 61.0 + az * 11.0)), 64.0) * smoothstep(0.02, 0.45, h);
        col += mix(uGlowA, vec3(1.0), 0.7) * stars * (0.9 + 0.6 * sin(uTime * 3.0 + az * 17.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

function createMirrorFloorMaterial(runwayTex, theme) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMirrorTex: { value: null },
      uRunwayTex: { value: runwayTex },
      uScrollX: { value: 0 },
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(theme.floorTint) },
      uHorizon: { value: new THREE.Color(theme.bgHorizon) },
      uGold: { value: new THREE.Color(theme.ringColorA) },
      uCyan: { value: new THREE.Color(theme.ringColorB) },
      uReflectStrength: { value: 0.78 },
      uBikePos: { value: new THREE.Vector3(0, 0, 0) },
      uTexMatrix: { value: new THREE.Matrix4() },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uTexMatrix;
      varying vec4 vMirrorUv;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vMirrorUv = uTexMatrix * worldPos;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMirrorTex;
      uniform sampler2D uRunwayTex;
      uniform float uScrollX;
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uHorizon;
      uniform vec3 uGold;
      uniform vec3 uCyan;
      uniform float uReflectStrength;
      uniform vec3 uBikePos;

      varying vec4 vMirrorUv;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        // Exact ground-locked runway mapping: texture repeats every 4.0 meters along X!
        vec2 runUv = vec2((vWorldPos.x + uScrollX) * 0.25, vWorldPos.z * 0.145 + 0.5);
        float inRunway = smoothstep(3.48, 3.30, abs(vWorldPos.z));
        vec3 baseTex = texture2D(uRunwayTex, runUv).rgb;

        // Subtle micro-ripple distortion on planar mirror reflection
        vec2 projUv = vMirrorUv.xy / max(0.0001, vMirrorUv.w);
        float dist = length(vWorldPos.xz);
        vec2 wobble = vec2(
          sin(vWorldPos.x * 12.0 + uScrollX * 3.0) * 0.0008,
          cos(vWorldPos.z * 14.0 + uTime * 1.4) * 0.0008
        );
        vec3 reflCol = texture2D(uMirrorTex, clamp(projUv + wobble, 0.002, 0.998)).rgb;

        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = 0.22 + 0.78 * pow(1.0 - max(0.0, V.y), 3.6);

        // Obsidian base + crisp gold runway markers + real planar mirror reflection
        vec3 obsidian = uTint * (0.45 + 0.55 * exp(-dist * 0.06));
        float runwayLineGlow = max(baseTex.r, max(baseTex.g, baseTex.b));
        vec3 curbGlow = mix(uGold, uCyan, smoothstep(0.0, 1.0, abs(vWorldPos.z) / 3.2)) * smoothstep(0.22, 0.85, runwayLineGlow) * inRunway;

        // Caustic light pool directly beneath the diamond bicycle
        float bikeDist = length((vWorldPos.xz - uBikePos.xz) * vec2(0.55, 1.1));
        float causticWave = 0.5 + 0.5 * sin(bikeDist * 9.0 - uTime * 4.5 + atan(vWorldPos.z, vWorldPos.x) * 6.0);
        vec3 diamondPool = mix(uGold, uCyan, 0.45 + 0.45 * sin(uTime * 1.5 + vWorldPos.x * 2.0))
                         * exp(-bikeDist * 0.85) * (0.28 + 0.24 * causticWave);

        // Tire contact tracks (soft warm glow trailing behind rear axle)
        float behindRear = smoothstep(0.3, -4.5, vWorldPos.x) * smoothstep(-14.0, -3.5, vWorldPos.x);
        float centerStrip = exp(-pow(vWorldPos.z * 4.6, 2.0));
        vec3 trail = uGold * behindRear * centerStrip * (0.28 + 0.14 * sin(vWorldPos.x * 5.0 + uScrollX * 1.25));

        vec3 col = mix(obsidian, baseTex * 0.65 + curbGlow * 0.95, inRunway * 0.90);
        col += reflCol * uReflectStrength * mix(0.32, 0.85, fresnel);
        col += diamondPool * 0.65 + trail * 0.55;

        // Distant radial fade seamlessly into the exact sky dome horizon color (zero hard edge!)
        float fade = exp(-pow(dist * 0.056, 2.0));
        col = mix(uHorizon * 0.92, col, fade);

        // Side glowing gold border rails
        float rail = exp(-pow((abs(vWorldPos.z) - 3.36) * 26.0, 2.0));
        col += mix(uGold, vec3(1.0), 0.35) * rail * 1.65 * fade;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createVolumetricBeamMaterial(colorHex, opacity = 0.14) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float edgeFade = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.65);
        float lenFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float shimmer = 0.8 + 0.2 * sin(vUv.x * 16.0 + uTime * 2.2);
        float alpha = edgeFade * lenFade * uOpacity * shimmer;
        gl_FragColor = vec4(uColor * alpha * 3.0, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

window.PELICAN_SHADERS = {
  createDiamondShaderMaterial,
  createStudioDomeMaterial,
  createMirrorFloorMaterial,
  createVolumetricBeamMaterial,
};
