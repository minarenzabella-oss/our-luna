/**
 * Our Luna — Main ES Module Entrypoint
 */
import * as THREE from 'three';
import {
    getLunarState,
    getNextSyzygyDays,
    formatLongDate,
    toDateInputValue,
    parseLocalDateInput,
    readUrlParams
} from './js/phase.js';
import { createStarfield } from './js/stars.js';
import { createMoonController } from './js/moon.js';
import {
    updateSkyTint,
    prepareLineReveals,
    updateLiveFavicon,
    createLoaderController,
    initCursorRing,
    initMagneticDots,
    initTabTitleSwap
} from './js/ui.js';

const ORIGINAL_TITLE = 'Our Luna — Under the Same Sky';
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let prefersReducedMotion = reducedMotionQuery.matches;

// --- 1. Lunar State, URL Personalization & DOM Readouts ---
const today = new Date();
const todayLunar = getLunarState(today);
const syzygy = getNextSyzygyDays(today);
const urlParams = readUrlParams();

const phaseEl = document.getElementById('moon-phase');
const countdownEl = document.getElementById('moon-countdown');
const dateInput = document.getElementById('memory-date');
const memoryPhaseName = document.getElementById('memory-phase-name');
const memoryPhaseIllum = document.getElementById('memory-phase-illum');
const dedicationEl = document.getElementById('personal-dedication');
const closingSigEl = document.getElementById('closing-signature');
const closingDatelineEl = document.getElementById('closing-dateline');

if (phaseEl) {
    phaseEl.textContent = `${todayLunar.name} · ${todayLunar.illumination}% illuminated`;
}
if (countdownEl) {
    countdownEl.textContent =
        `Full Moon in ${syzygy.daysToFull}d · New Moon in ${syzygy.daysToNew}d`;
}

if (urlParams.to || urlParams.from) {
    if (dedicationEl) {
        const parts = [];
        if (urlParams.to) parts.push(`For ${urlParams.to}`);
        if (urlParams.from) parts.push(`from ${urlParams.from}`);
        dedicationEl.textContent = parts.join(', ');
        dedicationEl.hidden = false;
    }
    if (closingSigEl && urlParams.from) {
        closingSigEl.textContent = urlParams.to
            ? `For ${urlParams.to}, always — ${urlParams.from}`
            : `Always yours — ${urlParams.from}`;
    }
}

const initialMemoryDate = urlParams.date || today;
let activeMemoryLunar = getLunarState(initialMemoryDate);

function syncMemoryReadout(dateObj) {
    activeMemoryLunar = getLunarState(dateObj);
    if (memoryPhaseName) {
        memoryPhaseName.textContent = activeMemoryLunar.name;
    }
    if (memoryPhaseIllum) {
        memoryPhaseIllum.textContent = `${activeMemoryLunar.illumination}% illuminated`;
    }
    if (closingDatelineEl) {
        closingDatelineEl.textContent =
            `Written under a ${activeMemoryLunar.name}, ${formatLongDate(dateObj)}`;
    }
}

if (dateInput) {
    dateInput.value = toDateInputValue(initialMemoryDate);
}
syncMemoryReadout(initialMemoryDate);

// Live favicon + tab title
updateLiveFavicon(todayLunar.fraction);
initTabTitleSwap(ORIGINAL_TITLE);

// --- 2. Loader, Text Reveals & UI Interactions ---
prepareLineReveals(prefersReducedMotion);
initCursorRing(prefersReducedMotion);
initMagneticDots(prefersReducedMotion);

const revealGroups = Array.from(document.querySelectorAll('.reveal-group'));
if (prefersReducedMotion) {
    revealGroups.forEach((grp) => grp.classList.add('is-visible'));
}

const beats = Array.from(document.querySelectorAll('.story-beat'));
const dotLinks = Array.from(document.querySelectorAll('.dot-link'));
const progressBar = document.getElementById('scroll-progress-bar');

// --- 3. Three.js Scene Orchestration ---
const canvas = document.getElementById('moon-canvas');
const haloEl = document.getElementById('moon-halo');
const annotationsContainer = document.getElementById('lunar-annotations');

const loader = createLoaderController();

let moonCtrl = null;
let starsCtrl = null;

if (canvas) {
    moonCtrl = createMoonController({
        canvas,
        haloEl,
        annotationsContainer,
        initialPhaseAngle: todayLunar.angle,
        initialIllumination: todayLunar.illumination,
        onBaseLoaded: () => loader.markAssetsReady()
    });
    starsCtrl = createStarfield(moonCtrl.scene);

    if (urlParams.date) {
        moonCtrl.setTargetPhaseAngle(activeMemoryLunar.angle, activeMemoryLunar.illumination);
    }
} else {
    loader.markAssetsReady();
}

if (dateInput) {
    dateInput.addEventListener('change', () => {
        const picked = parseLocalDateInput(dateInput.value) || today;
        syncMemoryReadout(picked);
        if (moonCtrl) {
            moonCtrl.setTargetPhaseAngle(activeMemoryLunar.angle, activeMemoryLunar.illumination);
        }
    });
}

// --- 4. Scroll Measurement & Frame Loop ---
function measureScrollInfo() {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const vh = window.innerHeight || 1;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const globalProgress = THREE.MathUtils.clamp(scrollY / maxScroll, 0, 1);

    const viewCenter = scrollY + vh * 0.5;
    const centers = beats.map((b) => b.offsetTop + b.offsetHeight * 0.5);

    let segmentProgress = 0;
    for (let i = 0; i < centers.length - 1; i++) {
        if (viewCenter >= centers[i] && viewCenter <= centers[i + 1]) {
            const span = Math.max(1, centers[i + 1] - centers[i]);
            segmentProgress = i + (viewCenter - centers[i]) / span;
            break;
        }
        if (viewCenter > centers[centers.length - 1]) {
            segmentProgress = centers.length - 1;
        }
    }

    // Beat 3 (index 2: Cycles of Light) terminator sweep progress 0..1
    const beat3 = beats[2];
    let beat3Sweep = 0;
    let beat3Visibility = 0;
    if (beat3) {
        const start = beat3.offsetTop - vh * 0.25;
        const end = beat3.offsetTop + beat3.offsetHeight - vh * 0.45;
        const raw = (scrollY - start) / Math.max(1, end - start);
        beat3Sweep = THREE.MathUtils.clamp(raw, 0, 1);

        const rect = beat3.getBoundingClientRect();
        const visiblePx = Math.min(rect.bottom, vh) - Math.max(rect.top, 0);
        beat3Visibility = THREE.MathUtils.clamp(visiblePx / (vh * 0.5), 0, 1);
    }

    // Beat 4 & Beat 5 check (segmentProgress >= 2.65)
    const inBeat4Or5 = segmentProgress >= 2.65;

    return {
        globalProgress,
        segmentProgress,
        beat3Sweep,
        beat3Visibility,
        inBeat4Or5
    };
}

let rafId = null;
let lastTime = performance.now();
let elapsed = 0;
let canvasOnscreen = true;

function tick(now) {
    rafId = requestAnimationFrame(tick);

    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    elapsed += dt;

    const scrollInfo = measureScrollInfo();
    updateSkyTint(scrollInfo.globalProgress);
    if (progressBar) {
        progressBar.style.width = `${(scrollInfo.globalProgress * 100).toFixed(2)}%`;
    }

    if (moonCtrl && starsCtrl) {
        moonCtrl.update(dt, elapsed, scrollInfo, prefersReducedMotion, loader.isDismissed());
        starsCtrl.update(dt, elapsed, scrollInfo.globalProgress, prefersReducedMotion);
        moonCtrl.render();
    }

    // Deterministic reveal & active-dot sync (guarantees fast scroll jumps never miss)
    const vh = window.innerHeight || 1;
    revealGroups.forEach((grp) => {
        if (grp.classList.contains('is-visible')) return;
        const r = grp.getBoundingClientRect();
        if (r.top < vh * 0.92 && r.bottom > 0) {
            grp.classList.add('is-visible');
        }
    });

    const activeIdx = Math.min(beats.length - 1, Math.max(0, Math.round(scrollInfo.segmentProgress)));
    const activeBeatId = beats[activeIdx] ? beats[activeIdx].id : '';
    if (activeBeatId) {
        dotLinks.forEach((link) => {
            const isActive = link.dataset.section === activeBeatId;
            if (link.classList.contains('is-active') !== isActive) {
                link.classList.toggle('is-active', isActive);
                if (isActive) link.setAttribute('aria-current', 'location');
                else link.removeAttribute('aria-current');
            }
        });
    }
}

function startLoop() {
    if (rafId === null && !document.hidden && canvasOnscreen) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
    }
}

function stopLoop() {
    if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else startLoop();
});

if ('IntersectionObserver' in window && canvas) {
    const canvasObs = new IntersectionObserver((entries) => {
        canvasOnscreen = entries[0].isIntersecting;
        if (canvasOnscreen) startLoop();
        else stopLoop();
    });
    canvasObs.observe(canvas);
}

let resizeTimer = null;
window.addEventListener('resize', () => {
    if (moonCtrl) moonCtrl.resize();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        prepareLineReveals(prefersReducedMotion);
    }, 150);
});

if (reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', (e) => {
        prefersReducedMotion = e.matches;
        prepareLineReveals(prefersReducedMotion);
    });
}

startLoop();

window.addEventListener('pagehide', () => {
    stopLoop();
    if (starsCtrl) starsCtrl.dispose();
    if (moonCtrl) moonCtrl.dispose();
});
