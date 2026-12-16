/**
 * Starfield Layers, Faint Milky Way Band & Rare Shooting Star
 */
import * as THREE from 'three';

function createSoftStarTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const half = size / 2;

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.25, 'rgba(239, 233, 220, 0.8)');
    grad.addColorStop(0.6, 'rgba(90, 111, 154, 0.22)');
    grad.addColorStop(1, 'rgba(5, 7, 13, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createMilkyWayTexture() {
    const width = 1024;
    const height = 256;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, width, height);

    // Subtle vertical nebula band across the canvas
    const band = ctx.createLinearGradient(0, 0, 0, height);
    band.addColorStop(0, 'rgba(11, 16, 32, 0)');
    band.addColorStop(0.28, 'rgba(90, 111, 154, 0.05)');
    band.addColorStop(0.5, 'rgba(239, 233, 220, 0.085)');
    band.addColorStop(0.72, 'rgba(90, 111, 154, 0.045)');
    band.addColorStop(1, 'rgba(11, 16, 32, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, width, height);

    // Soft organic dust clouds along the band
    for (let i = 0; i < 64; i++) {
        const x = Math.random() * width;
        const y = height * (0.35 + Math.random() * 0.3);
        const r = 40 + Math.random() * 110;
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
        cloud.addColorStop(0, i % 3 === 0 ? 'rgba(217, 192, 143, 0.035)' : 'rgba(90, 111, 154, 0.045)');
        cloud.addColorStop(1, 'rgba(5, 7, 13, 0)');
        ctx.fillStyle = cloud;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function createStarfield(scene) {
    const starTexture = createSoftStarTexture();
    const layers = [];

    function addLayer(count, size, colorHex, zMin, zMax, baseOpacity, amp, freq, phase, parallax) {
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const idx = i * 3;
            positions[idx] = (Math.random() - 0.5) * 44;
            positions[idx + 1] = (Math.random() - 0.5) * 28;
            positions[idx + 2] = zMin + Math.random() * (zMax - zMin);
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const material = new THREE.PointsMaterial({
            size,
            map: starTexture,
            color: colorHex,
            transparent: true,
            opacity: baseOpacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });

        const points = new THREE.Points(geometry, material);
        scene.add(points);
        layers.push({ points, material, baseOpacity, amp, freq, phase, parallax });
    }

    addLayer(460, 0.075, 0x9aa9cc, -22, -14, 0.52, 0.07, 0.6, 0.0, 0.35);
    addLayer(200, 0.115, 0xefe9dc, -14, -8, 0.70, 0.14, 1.0, 1.3, 0.70);
    addLayer(55, 0.165, 0xd9c08f, -8, -4, 0.76, 0.19, 1.4, 2.6, 1.15);
    addLayer(38, 0.185, 0xfaf6ee, -7, -3.5, 0.78, 0.18, 1.75, 4.1, 1.25);

    // Faint Milky Way Band behind the deep stars
    const mwTex = createMilkyWayTexture();
    const mwGeom = new THREE.PlaneGeometry(52, 16);
    const mwMat = new THREE.MeshBasicMaterial({
        map: mwTex,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const milkyWay = new THREE.Mesh(mwGeom, mwMat);
    milkyWay.position.set(0, 0.5, -24);
    milkyWay.rotation.z = THREE.MathUtils.degToRad(-24);
    scene.add(milkyWay);

    // Rare Shooting Star (1 every 25-40s)
    const shootGeom = new THREE.PlaneGeometry(1.6, 0.032);
    const shootMat = new THREE.MeshBasicMaterial({
        color: 0xefe9dc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const shootingStar = new THREE.Mesh(shootGeom, shootMat);
    shootingStar.position.set(0, 0, -12);
    scene.add(shootingStar);

    let shootActive = false;
    let shootAge = 0;
    const shootDuration = 0.75;
    let nextShootDelay = 25 + Math.random() * 15;
    const shootStart = new THREE.Vector3();
    const shootDir = new THREE.Vector3();

    function spawnShootingStar() {
        shootActive = true;
        shootAge = 0;
        const fromLeft = Math.random() > 0.5;
        shootStart.set(fromLeft ? -11 : 11, 3.5 + Math.random() * 3.5, -13);
        shootDir.set(fromLeft ? 13 : -13, -5.5 - Math.random() * 2.5, 0).normalize();
        shootingStar.rotation.z = Math.atan2(shootDir.y, shootDir.x);
    }

    function update(dt, elapsed, scrollProgress, reducedMotion) {
        for (let i = 0; i < layers.length; i++) {
            const layer = layers[i];
            layer.points.position.y = scrollProgress * layer.parallax;
            if (!reducedMotion) {
                layer.points.rotation.y = elapsed * 0.0035 * (i + 1);
                layer.material.opacity =
                    layer.baseOpacity + Math.sin(elapsed * layer.freq + layer.phase) * layer.amp;
            } else {
                layer.material.opacity = layer.baseOpacity;
            }
        }

        milkyWay.position.y = 0.5 + scrollProgress * 0.25;

        if (reducedMotion) {
            shootMat.opacity = 0;
            shootActive = false;
            return;
        }

        if (!shootActive) {
            nextShootDelay -= dt;
            if (nextShootDelay <= 0) {
                spawnShootingStar();
                nextShootDelay = 25 + Math.random() * 15;
            }
        } else {
            shootAge += dt;
            const p = shootAge / shootDuration;
            if (p >= 1) {
                shootActive = false;
                shootMat.opacity = 0;
            } else {
                const dist = p * 18;
                shootingStar.position.copy(shootStart).addScaledVector(shootDir, dist);
                shootMat.opacity = Math.sin(p * Math.PI) * 0.82;
            }
        }
    }

    function dispose() {
        starTexture.dispose();
        mwTex.dispose();
        mwGeom.dispose();
        mwMat.dispose();
        shootGeom.dispose();
        shootMat.dispose();
        layers.forEach((l) => {
            l.points.geometry.dispose();
            l.material.dispose();
        });
    }

    return { update, dispose };
}
