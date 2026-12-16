/**
 * UI Choreography: Masked Line-by-Line Reveals, Loader Phase Cycle,
 * Scroll-Linked Sky Tint, Live Canvas Favicon, Tab Title & Desktop Cursor Ring.
 */

function mixHexColor(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
    const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
    const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
    return `rgb(${r}, ${g}, ${bl})`;
}

/**
 * Update document --sky-current smoothly:
 *   0.0 (Arrival) -> Dusk Indigo #111834
 *   0.5 (Midnight) -> Deep Navy #080c19
 *   1.0 (Sign of Love) -> Faint Warm Gold-Obsidian #181310
 */
export function updateSkyTint(globalProgress) {
    let color;
    if (globalProgress < 0.5) {
        color = mixHexColor('#111834', '#080c19', globalProgress * 2);
    } else {
        color = mixHexColor('#080c19', '#181310', (globalProgress - 0.5) * 2);
    }
    document.documentElement.style.setProperty('--sky-current', color);
}

/**
 * Split .reveal-lines text into masked visual line spans with 85ms stagger.
 */
export function prepareLineReveals(reducedMotion) {
    const targets = Array.from(document.querySelectorAll('.reveal-lines'));
    targets.forEach((el) => {
        if (!el.dataset.rawText) {
            el.dataset.rawText = el.textContent.trim();
        }
        const raw = el.dataset.rawText;
        if (!raw) return;

        if (reducedMotion) {
            el.textContent = raw;
            return;
        }

        const words = raw.split(/\s+/);
        el.innerHTML = words.map((w) => `<span class="split-word">${w}</span>`).join(' ');

        const wordEls = Array.from(el.querySelectorAll('.split-word'));
        const lines = [];
        let currentTop = null;
        let currentLine = [];

        wordEls.forEach((span) => {
            const top = Math.round(span.getBoundingClientRect().top);
            if (currentTop === null || Math.abs(top - currentTop) <= 4) {
                currentTop = currentTop === null ? top : currentTop;
                currentLine.push(span.textContent);
            } else {
                lines.push(currentLine.join(' '));
                currentTop = top;
                currentLine = [span.textContent];
            }
        });
        if (currentLine.length) {
            lines.push(currentLine.join(' '));
        }

        el.innerHTML = lines
            .map(
                (line, idx) =>
                    `<span class="reveal-line-mask"><span class="reveal-line-inner" style="--line-delay: ${idx * 85}ms;">${line}</span></span>`
            )
            .join('');
    });
}

/**
 * Draw current lunar phase onto a 32x32 canvas and assign as live favicon.
 */
export function updateLiveFavicon(phaseFraction) {
    const link = document.getElementById('favicon-link');
    if (!link) return;

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Deep sky disc
    ctx.fillStyle = '#05070d';
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();

    // Subtle earthshine disc
    ctx.fillStyle = '#1b243d';
    ctx.beginPath();
    ctx.arc(16, 16, 11, 0, Math.PI * 2);
    ctx.fill();

    // Lit lunar mask via horizontal terminator ellipse
    ctx.save();
    ctx.beginPath();
    ctx.arc(16, 16, 11, 0, Math.PI * 2);
    ctx.clip();

    const waxing = phaseFraction <= 0.5;
    const cosA = Math.cos(phaseFraction * Math.PI * 2);
    const rx = Math.abs(cosA) * 11;

    ctx.fillStyle = '#efe9dc';
    ctx.beginPath();
    if (waxing) {
        ctx.arc(16, 16, 11, -Math.PI / 2, Math.PI / 2, false);
        ctx.ellipse(16, 16, rx, 11, 0, Math.PI / 2, -Math.PI / 2, cosA > 0);
    } else {
        ctx.arc(16, 16, 11, Math.PI / 2, -Math.PI / 2, false);
        ctx.ellipse(16, 16, rx, 11, 0, -Math.PI / 2, Math.PI / 2, cosA > 0);
    }
    ctx.fill();
    ctx.restore();

    link.type = 'image/png';
    link.href = canvas.toDataURL('image/png');
}

/**
 * Loader controller: cycles moon SVG phase while assets load, enforces >= 900ms min display.
 */
export function createLoaderController() {
    const loaderEl = document.getElementById('page-loader');
    const pathEl = document.getElementById('loader-phase-path');
    const startTime = performance.now();
    const MIN_DURATION_MS = 900;
    let dismissed = false;
    let readySignal = false;
    let rafId = null;

    function updateGlyph(now) {
        if (dismissed || !pathEl) return;
        const t = ((now - startTime) % 1400) / 1400;
        const rx = 2 + Math.abs(Math.sin(t * Math.PI * 2)) * 16;
        const sweep = t < 0.5 ? 0 : 1;
        pathEl.setAttribute('d', `M24 6 A18 18 0 1 1 24 42 A${rx.toFixed(1)} 18 0 1 ${sweep} 24 6 Z`);
        rafId = requestAnimationFrame(updateGlyph);
    }

    if (pathEl) {
        rafId = requestAnimationFrame(updateGlyph);
    }

    function dismiss() {
        if (dismissed) return;
        dismissed = true;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (loaderEl) {
            loaderEl.classList.add('is-dismissed');
            loaderEl.setAttribute('aria-hidden', 'true');
        }
    }

    function markAssetsReady() {
        if (readySignal) return;
        readySignal = true;
        const elapsed = performance.now() - startTime;
        const remaining = Math.max(0, MIN_DURATION_MS - elapsed);
        setTimeout(dismiss, remaining);
    }

    // Safety fallback so slow CDN never traps the user
    setTimeout(markAssetsReady, 3200);

    return {
        markAssetsReady,
        isDismissed: () => dismissed
    };
}

/**
 * Desktop-only soft cursor ring (hides over form controls).
 */
export function initCursorRing(reducedMotion) {
    const ring = document.getElementById('cursor-ring');
    if (!ring || reducedMotion) return;
    if (window.matchMedia('(hover: none), (pointer: coarse)').matches) return;

    let visible = false;

    window.addEventListener(
        'pointermove',
        (e) => {
            if (!visible) {
                visible = true;
                ring.classList.add('is-visible');
            }
            ring.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;

            const target = e.target;
            const isFormControl =
                target && target.closest && target.closest('input, select, textarea, label');
            const isInteractive =
                target && target.closest && target.closest('a, button, #moon-canvas');

            ring.classList.toggle('is-hidden', Boolean(isFormControl));
            ring.classList.toggle('is-interactive', Boolean(isInteractive && !isFormControl));
        },
        { passive: true }
    );

    document.addEventListener('mouseleave', () => {
        visible = false;
        ring.classList.remove('is-visible');
    });
}

/**
 * Desktop-only magnetic hover on side navigation dots.
 */
export function initMagneticDots(reducedMotion) {
    if (reducedMotion) return;
    if (window.matchMedia('(hover: none), (pointer: coarse)').matches) return;

    const dots = Array.from(document.querySelectorAll('.dot-link'));
    dots.forEach((dot) => {
        dot.addEventListener('pointermove', (e) => {
            const rect = dot.getBoundingClientRect();
            const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.25;
            const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.25;
            dot.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        });
        dot.addEventListener('pointerleave', () => {
            dot.style.transform = '';
        });
    });
}

/**
 * Setup tab-visibility title swap ("Come back. Look up.").
 */
export function initTabTitleSwap(originalTitle) {
    document.addEventListener('visibilitychange', () => {
        document.title = document.hidden ? 'Come back. Look up.' : originalTitle;
    });
}
