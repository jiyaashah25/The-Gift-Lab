/**
 * Minimal levelled logger for the API server.
 *
 * - Level comes from LOG_LEVEL (debug | info | warn | error | silent).
 *   Defaults to "info", or "warn" under NODE_ENV=test so test output stays readable.
 * - Calls console methods at call time, so code and tests that temporarily replace
 *   console.error / console.warn keep working.
 * - CLI scripts under src/scripts/ print their own report output and do not use this logger.
 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

function currentThreshold() {
    const configured = String(process.env.LOG_LEVEL || '').trim().toLowerCase();
    if (configured in LEVELS) return LEVELS[configured];
    return process.env.NODE_ENV === 'test' ? LEVELS.warn : LEVELS.info;
}

function write(level, args) {
    if (LEVELS[level] < currentThreshold()) return;
    // Look up the console method on every call (not at module load) so replacements still apply.
    const method = level === 'debug' ? 'log' : level;
    console[method](...args);
}

export const logger = {
    debug: (...args) => write('debug', args),
    info: (...args) => write('info', args),
    warn: (...args) => write('warn', args),
    error: (...args) => write('error', args),
};