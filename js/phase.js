/**
 * Lunar Phase Math, Syzygy Countdown, and URL Personalization
 */

const SYNODIC_MONTH_DAYS = 29.530588853;
const SYNODIC_MONTH_MS = SYNODIC_MONTH_DAYS * 86400 * 1000;
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

const PHASE_NAMES = [
    'New Moon',
    'Waxing Crescent',
    'First Quarter',
    'Waxing Gibbous',
    'Full Moon',
    'Waning Gibbous',
    'Last Quarter',
    'Waning Crescent'
];

/**
 * Pure function returning lunar phase state for any Date.
 * @param {Date} date
 * @returns {{ fraction: number, angle: number, illumination: number, ageDays: number, name: string }}
 */
export function getLunarState(date) {
    const safeDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    let fraction = ((safeDate.getTime() - KNOWN_NEW_MOON_MS) / SYNODIC_MONTH_MS) % 1;
    if (fraction < 0) fraction += 1;

    const angle = fraction * Math.PI * 2;
    const illumination = Math.round(((1 - Math.cos(angle)) / 2) * 100);
    const phaseIndex = Math.floor(fraction * 8 + 0.5) % 8;

    return {
        fraction,
        angle,
        illumination,
        ageDays: fraction * SYNODIC_MONTH_DAYS,
        name: PHASE_NAMES[phaseIndex]
    };
}

/**
 * Compute days until next Full Moon (fraction 0.5) and next New Moon (fraction 0/1).
 * @param {Date} date
 * @returns {{ daysToFull: number, daysToNew: number }}
 */
export function getNextSyzygyDays(date) {
    const { fraction } = getLunarState(date);
    const fullDelta = fraction <= 0.5 ? 0.5 - fraction : 1.5 - fraction;
    const newDelta = 1 - fraction;

    return {
        daysToFull: Math.max(0, Math.round(fullDelta * SYNODIC_MONTH_DAYS)),
        daysToNew: Math.max(0, Math.round(newDelta * SYNODIC_MONTH_DAYS))
    };
}

/**
 * Format Date as "Day Month Year" (e.g., "16 December 2026") and YYYY-MM-DD.
 */
export function formatLongDate(date) {
    return date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

export function toDateInputValue(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Parse a YYYY-MM-DD string in local noon (to avoid midnight UTC timezone shift).
 * @param {string} str
 * @returns {Date|null}
 */
export function parseLocalDateInput(str) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str || '')) return null;
    const [y, m, d] = str.split('-').map(Number);
    const parsed = new Date(y, m - 1, d, 21, 0, 0, 0);
    if (Number.isNaN(parsed.getTime())) return null;
    if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
        return null;
    }
    return parsed;
}

/**
 * Read optional personalization query params: ?date=YYYY-MM-DD&from=Name&to=Name
 */
export function readUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const rawDate = params.get('date');
    const from = (params.get('from') || '').trim().slice(0, 40);
    const to = (params.get('to') || '').trim().slice(0, 40);
    const date = parseLocalDateInput(rawDate);

    return { date, from, to };
}
