/**
 * 3D Moon Scene, Progressive Texture Cross-Fade, Camera Scroll Path,
 * Libration, Capped Drag Inertia, and Near-Side Feature Annotations.
 */
import * as THREE from 'three';

const LUNAR_FEATURES = [
    { name: 'Mare Imbrium', coords: '32.8° N · 15.6° W', lat: 32.8, lon: -15.6, flipLeft: false, vClass: '' },
    { name: 'Mare Tranquillitatis', coords: '8.5° N · 31.4° E', lat: 8.5, lon: 31.4, flipLeft: true, vClass: 'lunar-pin--down' },
    { name: 'Copernicus', coords: '9.6° N · 20.1° W', lat: 9.6, lon: -20.1, flipLeft: true, vClass: 'lunar-pin--up' },
    { name: 'Tycho', coords: '43.3° S · 11.2° W', lat: -43.3, lon: -11.2, flipLeft: false, vClass: '' }
];

const MOON_RADIUS = 1.45;
const NEAR_SIDE_YAW = -Math.PI / 2; // Centers u=0.5 (0° lon) toward +Z camera

/**
 * Convert selenographic lat/lon (degrees) to local Three.js SphereGeometry coordinates.
 */
function latLonToLocalVec3(latDeg, lonDeg, radius) {
    const u = 0.5 + lonDeg / 360;
    const v = 0.5 + latDeg / 180;
    const phi = u * Math.PI * 2;
    const theta = (1 - v) * Math.PI;
    return new THREE.Vector3(
        -radius * Math.cos(phi) * Math.sin(theta),
        radius * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta)
    );
}

export function createMoonController({
    canvas,
    haloEl,
    annotationsContainer,
    initialPhaseAngle,
    initialIllumination,
    onBaseLoaded
}) {
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
        38,
        window.innerWidth / window.innerHeight,
        0.1,
        100
    );
    camera.position.set(1.45, 0, 5.8);

    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    function updateRendererSize() {
        const isMobile = window.innerWidth <= 900;
        const maxDpr = isMobile ? 1.5 : 2;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
    }
    updateRendererSize();

    // Lighting: low --earthshine ambient + phase-driven DirectionalLight
    const ambientLight = new THREE.AmbientLight(0x5a6f9a, 0.16);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xf8f2e4, 2.35);
    scene.add(sunLight);

    // Moon Geometry & Cross-Fade Shader Hook for 2K -> 4K Swap
    const moonGroup = new THREE.Group();
    scene.add(moonGroup);

    const moonGeom = new THREE.SphereGeometry(MOON_RADIUS, 96, 96);
    const crossFadeUniforms = {
        uMapNext: { value: null },
        uMix: { value: 0 }
    };

    const moonMat = new THREE.MeshStandardMaterial({
        color: 0xa0a5b0,
        roughness: 0.94,
        metalness: 0.01,
        normalScale: new THREE.Vector2(0.85, 0.85)
    });

    moonMat.onBeforeCompile = (shader) => {
        shader.uniforms.uMapNext = crossFadeUniforms.uMapNext;
        shader.uniforms.uMix = crossFadeUniforms.uMix;

        shader.fragmentShader =
            'uniform sampler2D uMapNext;\nuniform float uMix;\n' +
            shader.fragmentShader.replace(
                '#include <map_fragment>',
                `#ifdef USE_MAP
                    vec4 baseTexel = texture2D( map, vMapUv );
                    if ( uMix > 0.001 ) {
                        vec4 nextTexel = texture2D( uMapNext, vMapUv );
                        baseTexel = mix( baseTexel, nextTexel, uMix );
                    }
                    diffuseColor *= baseTexel;
                #endif`
            );
    };

    const moonMesh = new THREE.Mesh(moonGeom, moonMat);
    moonMesh.rotation.z = THREE.MathUtils.degToRad(6.7);
    moonMesh.rotation.y = NEAR_SIDE_YAW;
    moonGroup.add(moonMesh);

    // Progressive Texture Loading: 2K -> 4K + Normal Map
    const textureLoader = new THREE.TextureLoader();
    let tex2k = null;
    let tex4k = null;
    let texNormal = null;
    let isCrossFading = false;
    let crossFadeProgress = 0;

    function finishBaseReady() {
        if (typeof onBaseLoaded === 'function') {
            onBaseLoaded();
        }
    }

    function applyColorTexture(tex, isHighRes) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        if (!isHighRes) {
            tex2k = tex;
            moonMat.map = tex;
            moonMat.color.setHex(0xffffff);
            moonMat.needsUpdate = true;
            finishBaseReady();
        } else {
            tex4k = tex;
            crossFadeUniforms.uMapNext.value = tex;
            crossFadeUniforms.uMix.value = 0;
            isCrossFading = true;
            crossFadeProgress = 0;
        }
    }

    textureLoader.load(
        'textures/moon_color_2k.jpg',
        (tex) => {
            applyColorTexture(tex, false);
            textureLoader.load(
                'textures/moon_color_4k.jpg',
                (hiTex) => applyColorTexture(hiTex, true),
                undefined,
                () => {
                    // Fallback: keep 2K if 4K fails
                }
            );
        },
        undefined,
        () => {
            // Fallback to original clean_moon.jpg if textures/ is missing
            textureLoader.load(
                'clean_moon.jpg',
                (tex) => applyColorTexture(tex, false),
                undefined,
                () => {
                    moonMat.color.setHex(0x8c92a0);
                    moonMat.needsUpdate = true;
                    finishBaseReady();
                }
            );
        }
    );

    textureLoader.load(
        'textures/normal_moon.jpg',
        (norm) => {
            norm.colorSpace = THREE.NoColorSpace;
            texNormal = norm;
            moonMat.normalMap = norm;
            moonMat.needsUpdate = true;
        },
        undefined,
        () => {
            // Normal map is optional enhancement
        }
    );

    // Desktop/mobile Beat 3 annotations; directional flips and staggered vertical offsets prevent collisions
    const featurePins = LUNAR_FEATURES.map((feat) => {
        const el = document.createElement('div');
        const classes = ['lunar-pin'];
        if (feat.flipLeft) classes.push('lunar-pin--flip');
        if (feat.vClass) classes.push(feat.vClass);
        el.className = classes.join(' ');
        el.innerHTML =
            '<span class="lunar-pin-dot"></span>' +
            '<span class="lunar-pin-line"></span>' +
            '<span class="lunar-pin-text">' +
            `<span class="lunar-pin-name">${feat.name}</span>` +
            `<span class="lunar-pin-coords">${feat.coords}</span>` +
            '</span>';
        if (annotationsContainer) {
            annotationsContainer.appendChild(el);
        }
        return {
            el,
            flipLeft: feat.flipLeft,
            localPos: latLonToLocalVec3(feat.lat, feat.lon, MOON_RADIUS * 1.005)
        };
    });

    // Pointer Drag-to-Rotate (fixed: zero velocity on down & pause before release, capped inertia)
    const MAX_VEL = 0.032;
    let isDragging = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let lastMoveTime = 0;
    let dragVelYaw = 0;
    let dragVelPitch = 0;
    let userYaw = 0;
    let userPitch = 0.04;

    canvas.addEventListener('pointerdown', (e) => {
        isDragging = true;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        lastMoveTime = performance.now();
        dragVelYaw = 0;
        dragVelPitch = 0;
        if (canvas.setPointerCapture) {
            canvas.setPointerCapture(e.pointerId);
        }
    });

    canvas.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - lastPtrX;
        const dy = e.clientY - lastPtrY;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        lastMoveTime = performance.now();

        dragVelYaw = THREE.MathUtils.clamp(dx * 0.005, -MAX_VEL, MAX_VEL);
        dragVelPitch = THREE.MathUtils.clamp(dy * 0.004, -MAX_VEL, MAX_VEL);
        userYaw += dragVelYaw;
        userPitch = THREE.MathUtils.clamp(userPitch + dragVelPitch, -0.7, 0.7);
    });

    function endDrag(e) {
        if (!isDragging) return;
        isDragging = false;
        // Zero inertia if pointer paused before release
        if (performance.now() - lastMoveTime > 70) {
            dragVelYaw = 0;
            dragVelPitch = 0;
        }
        if (canvas.releasePointerCapture && e && e.pointerId !== undefined) {
            try {
                canvas.releasePointerCapture(e.pointerId);
            } catch (_) {
                // Already released
            }
        }
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // Desktop subtle cursor light tilt
    let pointerNormX = 0;
    let pointerNormY = 0;
    let smoothedLightTiltX = 0;
    let smoothedLightTiltY = 0;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

    if (!isCoarsePointer) {
        window.addEventListener(
            'pointermove',
            (e) => {
                pointerNormX = (e.clientX / window.innerWidth) * 2 - 1;
                pointerNormY = (e.clientY / window.innerHeight) * 2 - 1;
            },
            { passive: true }
        );
    }

    // Camera Scroll Path & Phase Targets
    // Note: Camera shifts OPPOSITE the text columns so moon never sits behind text.
    function getBeatCameraKeyframes() {
        const vw = window.innerWidth;
        const vh = window.innerHeight || 1;
        const aspect = vw / vh;
        const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(38 / 2));
        const isMobile = vw <= 900;

        if (isMobile) {
            // Fit moon cleanly inside ~60% of viewport width and sit well above the text block
            const fitZ = THREE.MathUtils.clamp(
                MOON_RADIUS / (0.30 * tanHalfFov * aspect),
                9.5,
                15.2
            );
            const halfH = fitZ * tanHalfFov;
            const upperOffset = -halfH * 0.52;
            const loveZ = Math.max(fitZ * 1.32, 16.5);
            const loveOffset = -(loveZ * tanHalfFov) * 0.68;

            return [
                { x: 0.0, y: upperOffset, z: fitZ, lookX: 0.0, lookY: upperOffset * 0.92 },
                { x: 0.0, y: upperOffset, z: fitZ, lookX: 0.0, lookY: upperOffset * 0.92 },
                { x: 0.0, y: upperOffset * 1.03, z: fitZ * 1.02, lookX: 0.0, lookY: upperOffset * 0.94 },
                { x: 0.0, y: upperOffset, z: fitZ, lookX: 0.0, lookY: upperOffset * 0.92 },
                { x: 0.0, y: loveOffset, z: loveZ, lookX: 0.0, lookY: loveOffset * 0.92 }
            ];
        }

        // Desktop: 5 columns text, moon centered in opposite 7 columns; Beat 5 pulls small moon high above centered quote
        return [
            { x: 1.48, y: -0.05, z: 5.7, lookX: 1.35, lookY: -0.02 },
            { x: 1.55, y: 0.0, z: 5.55, lookX: 1.40, lookY: 0.0 },
            { x: -1.55, y: 0.02, z: 5.5, lookX: -1.40, lookY: 0.02 },
            { x: 1.52, y: 0.0, z: 5.65, lookX: 1.38, lookY: 0.0 },
            { x: 0.0, y: -4.2, z: 18.4, lookX: 0.0, lookY: -3.82 }
        ];
    }

    // Dynamic lighting angle state (starts as thin crescent on Arrival, eases to real phase)
    let currentLightAngle = 0.48;
    let selectedNightAngle = initialPhaseAngle;
    let arrivalBlended = false;
    const currentCam = { ...getBeatCameraKeyframes()[0] };

    function updateHaloStrength(illumination) {
        if (haloEl) {
            const strength = 0.35 + (illumination / 100) * 0.6;
            haloEl.style.setProperty('--halo-opacity', strength.toFixed(2));
        }
    }
    updateHaloStrength(initialIllumination);

    function setTargetPhaseAngle(angle, illumination) {
        selectedNightAngle = angle;
        updateHaloStrength(illumination);
    }

    // Shortest-arc angle interpolation
    function lerpAngle(a, b, t) {
        let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return a + diff * t;
    }

    const tmpWorldPos = new THREE.Vector3();
    const tmpMoonCenter = new THREE.Vector3();
    const tmpNormal = new THREE.Vector3();
    const tmpViewDir = new THREE.Vector3();
    const tmpProj = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    function updateAnnotations(beat3Visibility) {
        if (!annotationsContainer) return;
        const showPins = beat3Visibility > 0.35;
        annotationsContainer.classList.toggle('is-visible', showPins);
        if (!showPins) return;

        moonGroup.getWorldPosition(tmpMoonCenter);
        const w = window.innerWidth;
        const h = window.innerHeight;

        for (let i = 0; i < featurePins.length; i++) {
            const pin = featurePins[i];
            tmpWorldPos.copy(pin.localPos).applyMatrix4(moonMesh.matrixWorld);
            tmpNormal.copy(tmpWorldPos).sub(tmpMoonCenter).normalize();
            tmpViewDir.copy(camera.position).sub(tmpWorldPos).normalize();

            const facing = tmpNormal.dot(tmpViewDir);
            if (facing < 0.16) {
                pin.el.style.opacity = '0';
                continue;
            }

            tmpProj.copy(tmpWorldPos).project(camera);
            const sx = (tmpProj.x * 0.5 + 0.5) * w;
            const sy = (-tmpProj.y * 0.5 + 0.5) * h;
            const edgeAlpha = THREE.MathUtils.clamp((facing - 0.16) / 0.25, 0, 1);

            pin.el.style.opacity = edgeAlpha.toFixed(2);
            const xShift = pin.flipLeft ? '-100%' : '0%';
            pin.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(${xShift}, -50%)`;
        }
    }

    function updateHalo() {
        if (!haloEl) return;
        moonGroup.getWorldPosition(tmpProj);
        tmpProj.project(camera);
        const sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
        const distScale = THREE.MathUtils.clamp(5.6 / camera.position.z, 0.55, 1.15);
        haloEl.style.left = `${sx.toFixed(1)}px`;
        haloEl.style.top = `${sy.toFixed(1)}px`;
        haloEl.style.transform = `translate(-50%, -50%) scale(${distScale.toFixed(3)})`;
    }

    function update(dt, elapsed, scrollInfo, reducedMotion, loaderDismissed) {
        // 1. Cross-fade 2K -> 4K without pop, then dispose 2K
        if (isCrossFading) {
            crossFadeProgress = Math.min(1, crossFadeProgress + dt / 0.6);
            crossFadeUniforms.uMix.value = crossFadeProgress;
            if (crossFadeProgress >= 1 && tex4k) {
                isCrossFading = false;
                const old2k = tex2k;
                moonMat.map = tex4k;
                crossFadeUniforms.uMapNext.value = null;
                crossFadeUniforms.uMix.value = 0;
                moonMat.needsUpdate = true;
                tex2k = null;
                if (old2k) old2k.dispose();
            }
        }

        // 2. Smooth Camera Dolly Along 5-Beat Scroll Path
        const keyframes = getBeatCameraKeyframes();
        const segFloat = scrollInfo.segmentProgress; // 0..4 across the 5 beats
        const idxA = Math.min(keyframes.length - 1, Math.floor(segFloat));
        const idxB = Math.min(keyframes.length - 1, idxA + 1);
        const localT = segFloat - idxA;
        const easedT = localT * localT * (3 - 2 * localT);

        const targetCam = {
            x: THREE.MathUtils.lerp(keyframes[idxA].x, keyframes[idxB].x, easedT),
            y: THREE.MathUtils.lerp(keyframes[idxA].y, keyframes[idxB].y, easedT),
            z: THREE.MathUtils.lerp(keyframes[idxA].z, keyframes[idxB].z, easedT),
            lookX: THREE.MathUtils.lerp(keyframes[idxA].lookX, keyframes[idxB].lookX, easedT),
            lookY: THREE.MathUtils.lerp(keyframes[idxA].lookY, keyframes[idxB].lookY, easedT)
        };

        const camAlpha = reducedMotion ? 1 : 1 - Math.exp(-5.0 * dt);
        currentCam.x = THREE.MathUtils.lerp(currentCam.x, targetCam.x, camAlpha);
        currentCam.y = THREE.MathUtils.lerp(currentCam.y, targetCam.y, camAlpha);
        currentCam.z = THREE.MathUtils.lerp(currentCam.z, targetCam.z, camAlpha);
        currentCam.lookX = THREE.MathUtils.lerp(currentCam.lookX, targetCam.lookX, camAlpha);
        currentCam.lookY = THREE.MathUtils.lerp(currentCam.lookY, targetCam.lookY, camAlpha);

        camera.position.set(currentCam.x, currentCam.y, currentCam.z);
        lookTarget.set(currentCam.lookX, currentCam.lookY, 0);
        camera.lookAt(lookTarget);

        // 3. Moon Self-Rotation, Libration & Drag Inertia
        if (!isDragging) {
            if (!reducedMotion) {
                userYaw += 0.022 * dt;
            }
            userYaw += dragVelYaw;
            userPitch = THREE.MathUtils.clamp(userPitch + dragVelPitch, -0.7, 0.7);
            const decay = Math.exp(-5.0 * dt);
            dragVelYaw *= decay;
            dragVelPitch *= decay;
        }

        const librationYaw = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.035;
        const librationPitch = reducedMotion ? 0 : Math.cos(elapsed * 0.17) * 0.022;
        moonMesh.rotation.y = NEAR_SIDE_YAW + userYaw + librationYaw;
        moonMesh.rotation.x = userPitch + librationPitch;
        moonMesh.updateMatrixWorld();

        // 4. Phase Lighting Choreography:
        //    Arrival brightens from thin crescent -> Beat 3 sweeps full cycle -> Beat 4 uses selected night
        if (loaderDismissed && !arrivalBlended) {
            arrivalBlended = true;
        }

        let desiredAngle = initialPhaseAngle;
        if (!arrivalBlended && !reducedMotion) {
            desiredAngle = 0.48; // Arrival initial thin crescent
        } else if (scrollInfo.beat3Sweep > 0 && scrollInfo.beat3Sweep < 1 && !reducedMotion) {
            // Sweep through a full 360° lunar month across Beat 3, ending back on today's phase
            desiredAngle = initialPhaseAngle + scrollInfo.beat3Sweep * Math.PI * 2;
        } else if (scrollInfo.inBeat4Or5) {
            desiredAngle = selectedNightAngle;
        } else {
            desiredAngle = initialPhaseAngle;
        }

        const lightAlpha = reducedMotion ? 1 : 1 - Math.exp(-4.2 * dt);
        if (scrollInfo.beat3Sweep > 0 && scrollInfo.beat3Sweep < 1 && !reducedMotion) {
            currentLightAngle = THREE.MathUtils.lerp(currentLightAngle, desiredAngle, 1 - Math.exp(-7.0 * dt));
        } else {
            currentLightAngle = lerpAngle(currentLightAngle, desiredAngle, lightAlpha);
        }

        // Subtle desktop pointer light shift (few degrees)
        const targetTiltX = reducedMotion || isCoarsePointer ? 0 : pointerNormX * 0.14;
        const targetTiltY = reducedMotion || isCoarsePointer ? 0 : -pointerNormY * 0.10;
        smoothedLightTiltX = THREE.MathUtils.lerp(smoothedLightTiltX, targetTiltX, lightAlpha);
        smoothedLightTiltY = THREE.MathUtils.lerp(smoothedLightTiltY, targetTiltY, lightAlpha);

        const lightDist = 12;
        const finalAngle = currentLightAngle + smoothedLightTiltX;
        sunLight.position.set(
            Math.sin(finalAngle) * lightDist,
            1.1 + smoothedLightTiltY * 3.0,
            -Math.cos(finalAngle) * lightDist
        );

        // 5. Update Camera World Matrix, Annotations & CSS Halo
        camera.updateMatrixWorld();
        updateAnnotations(scrollInfo.beat3Visibility);
        updateHalo();
    }

    function render() {
        renderer.render(scene, camera);
    }

    function dispose() {
        moonGeom.dispose();
        moonMat.dispose();
        if (tex2k) tex2k.dispose();
        if (tex4k) tex4k.dispose();
        if (texNormal) texNormal.dispose();
        renderer.dispose();
    }

    return {
        scene,
        update,
        render,
        resize: updateRendererSize,
        setTargetPhaseAngle,
        dispose
    };
}
