/*
 * Builder Ascent Field Tools - Field Math Engine (v1)
 *
 * Pure calculation functions for the Field Math tools:
 *   - Feet-inch-fraction converter (and add / subtract)
 *   - Slope and grade converter
 *   - Squaring (3-4-5 and diagonals)
 *   - Pipe fall and invert elevations
 * No DOM access, no network, no storage. Lengths are carried internally in
 * INCHES at full precision; rounding to a fraction happens only for display.
 *
 * Exposed as window.BAFieldMath (and module.exports when available).
 */
(function (root) {
    'use strict';

    var MM_PER_IN = 25.4;
    var EPS = 1e-9;

    function isNum(x) { return typeof x === 'number' && isFinite(x); }

    /* ---------- Length parsing ----------
     * Accepts (spaces optional, curly quotes and primes allowed):
     *   12'6"  12' 6 3/8"  12'-6 3/8"  12-6 3/8  12'      -> feet + inches
     *   (a hyphen between feet and inches, as in the Field Manual's 12'-6", is a separator, never a minus)
     *   6 3/8"  3/8"  150.5"                               -> inches
     *   3810mm  381 cm  3.81 m                             -> metric
     *   12.5  (no mark)                                    -> opts.unit ('ft' or 'in', default 'ft')
     *   6 3/8  or  1/2 (fraction, no mark)                 -> inches when opts.unit is 'in'; when it is
     *                                                         'ft' it is NOT computed (a bare fraction is
     *                                                         usually inches): returns ambiguous: true with
     *                                                         asInches / asFeet so the UI can show both.
     * opts.maxInches (optional): reject longer lengths with "Too large".
     * Returns { ok, inches, empty, error } and never NaN.
     */
    var MSG_NEED_MARK = 'Add \' for feet or " for inches (example: 6 3/8" or 6\' 3/8")';
    function ambiguous(n) {
        return { ok: false, inches: null, ambiguous: true, asInches: n, asFeet: n * 12, error: MSG_NEED_MARK };
    }
    var NUM = '(\\d+(?:\\.\\d+)?|\\.\\d+)';
    var FRAC = '(\\d+)\\s*\\/\\s*(\\d+)';
    var RE_PLAIN = new RegExp('^' + NUM + '(?:\\s+' + FRAC + ')?$');
    var RE_FRAC_ONLY = new RegExp('^' + FRAC + '$');
    var RE_FTIN = new RegExp('^' + NUM + "\\s*'\\s*-?\\s*(?:" + NUM + '?\\s*(?:-?\\s*' + FRAC + ')?\\s*"?)?$');
    var RE_DASH = new RegExp('^(\\d+)\\s*-\\s*' + NUM + '(?:\\s*[\\s-]\\s*' + FRAC + ')?\\s*"?$');
    var RE_IN = new RegExp('^(?:' + NUM + '\\s*)?(?:-?\\s*' + FRAC + ')?\\s*"$');
    var RE_METRIC = new RegExp('^' + NUM + '\\s*(mm|cm|m)$', 'i');

    function fraction(num, den) {
        if (num === undefined || den === undefined) return { ok: true, value: 0 };
        var a = parseInt(num, 10), b = parseInt(den, 10);
        if (!(b > 0)) return { ok: false, error: 'Fraction cannot divide by zero' };
        if (a >= b) return { ok: false, error: 'Use a proper fraction, like 3/8' };
        return { ok: true, value: a / b };
    }

    function normalize(raw) {
        return (raw === null || raw === undefined ? '' : String(raw)).trim()
            .replace(/[′’‘`´]/g, "'")
            .replace(/[″“”]/g, '"')
            .replace(/''/g, '"')
            .replace(/[\u2010-\u2015\u2212]/g, '-') // typographic dashes / minus (e.g. 12'–6" pasted from a document)
            .replace(/\s+/g, ' ');
    }

    function parseLength(raw, opts) {
        opts = opts || {};
        var unit = opts.unit === 'in' ? 'in' : 'ft';
        var s = normalize(raw);
        if (s === '') return { ok: false, empty: true, inches: null, error: opts.optional ? null : 'Required' };
        if (s.charAt(0) === '-') return { ok: false, inches: null, error: 'Cannot be negative' };
        if (s.indexOf(',') !== -1) return { ok: false, inches: null, error: 'Use a period for decimals, no commas' };

        var m, fr, inches;
        if ((m = RE_METRIC.exec(s))) {
            var v = parseFloat(m[1]), u = m[2].toLowerCase();
            inches = (u === 'mm' ? v : u === 'cm' ? v * 10 : v * 1000) / MM_PER_IN;
        } else if ((m = RE_PLAIN.exec(s))) {
            fr = fraction(m[2], m[3]);
            if (!fr.ok) return { ok: false, inches: null, error: fr.error };
            if (m[2] !== undefined && m[1].indexOf('.') !== -1) return { ok: false, inches: null, error: 'Use a whole number before a fraction, like 6 3/8' };
            var n = parseFloat(m[1]) + fr.value;
            if (m[2] !== undefined && unit === 'ft') return ambiguous(n);
            inches = unit === 'in' ? n : n * 12;
        } else if ((m = RE_FRAC_ONLY.exec(s))) {
            fr = fraction(m[1], m[2]);
            if (!fr.ok) return { ok: false, inches: null, error: fr.error };
            if (unit === 'ft') return ambiguous(fr.value);
            inches = fr.value;
        } else if ((m = RE_FTIN.exec(s)) || (m = RE_DASH.exec(s))) {
            var ft = parseFloat(m[1]);
            var inch = m[2] !== undefined ? parseFloat(m[2]) : 0;
            fr = fraction(m[3], m[4]);
            if (!fr.ok) return { ok: false, inches: null, error: fr.error };
            inch += fr.value;
            if (inch >= 12) return { ok: false, inches: null, error: 'Inches must be less than 12 after the feet mark' };
            inches = ft * 12 + inch;
        } else if ((m = RE_IN.exec(s)) && (m[1] !== undefined || m[2] !== undefined)) {
            fr = fraction(m[2], m[3]);
            if (!fr.ok) return { ok: false, inches: null, error: fr.error };
            inches = (m[1] !== undefined ? parseFloat(m[1]) : 0) + fr.value;
        } else {
            return { ok: false, inches: null, error: "Try 12'6 3/8\", 150.5\", 12.53 or 3810mm" };
        }
        if (!isNum(inches)) return { ok: false, inches: null, error: 'Numbers only' };
        if (!opts.allowZero && inches <= 0) return { ok: false, inches: null, error: 'Must be greater than zero' };
        if (isNum(opts.maxInches) && inches > opts.maxInches + EPS) {
            return { ok: false, inches: null, error: 'Too large. Use ' + (opts.maxInches / 12).toLocaleString('en-US') + ' ft or less' };
        }
        return { ok: true, inches: inches, error: null };
    }

    /* ---------- Signed decimal (elevations) ----------
     * Accepts "98.50", "-2.25", "+100". Dot decimal only, no commas.
     */
    function parseSigned(raw, opts) {
        opts = opts || {};
        var s = (raw === null || raw === undefined ? '' : String(raw)).trim();
        if (s === '') return { ok: false, empty: true, value: null, error: opts.optional ? null : 'Required' };
        if (s.indexOf(',') !== -1) return { ok: false, value: null, error: 'Use a period for decimals, no commas' };
        if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, value: null, error: 'Numbers only, like 98.50' };
        var v = parseFloat(s);
        if (!isNum(v)) return { ok: false, value: null, error: 'Numbers only' };
        return { ok: true, value: v, error: null };
    }

    /* ---------- Fraction formatting ---------- */

    function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }

    // Splits a non-negative inch value into whole inches + reduced fraction at 1/denom.
    function toFraction(inches, denom) {
        var d = denom || 16;
        var units = Math.round(Math.abs(inches) * d + EPS);
        var whole = Math.floor(units / d);
        var num = units - whole * d;
        var den = d;
        if (num) { var g = gcd(num, den); num /= g; den /= g; }
        return { whole: whole, num: num, den: den, rounded: units / d, error: units / d - Math.abs(inches) };
    }

    function fracText(num, den) { return num ? num + '/' + den : ''; }

    // 150.375 -> 12' 6 3/8"   (rounded to nearest 1/denom inch, with carry)
    function formatFtIn(inches, denom) {
        if (!isNum(inches)) return '—';
        var f = toFraction(inches, denom);
        var neg = inches < 0 && f.rounded > 0; // no "-0' 0"" after rounding
        var ft = Math.floor(f.whole / 12);
        var inch = f.whole - ft * 12;
        var inPart = inch || f.num ? (inch ? String(inch) : '') + (inch && f.num ? ' ' : '') + fracText(f.num, f.den) : '0';
        return (neg ? '-' : '') + ft + "' " + inPart + '"';
    }

    // 150.375 -> 150 3/8"
    function formatInches(inches, denom) {
        if (!isNum(inches)) return '—';
        var f = toFraction(inches, denom);
        var neg = inches < 0 && f.rounded > 0; // no "-0"" after rounding
        var txt = f.whole || !f.num ? String(f.whole) + (f.num ? ' ' + fracText(f.num, f.den) : '') : fracText(f.num, f.den);
        return (neg ? '-' : '') + txt + '"';
    }

    /* ---------- 1. Converter ---------- */

    function convertLength(inches, denom) {
        var d = denom || 16;
        var f = toFraction(inches, d);
        return {
            inches: inches,
            decimalFeet: inches / 12,
            decimalInches: inches,
            mm: inches * MM_PER_IN,
            m: inches * MM_PER_IN / 1000,
            ftIn: formatFtIn(inches, d),
            inchesFrac: formatInches(inches, d),
            roundingIn: f.rounded - Math.abs(inches) // + means display is long, - short
        };
    }

    // a and b in inches; op '+' or '-'. Returns { ok, inches, error }.
    function combine(a, b, op) {
        if (!isNum(a) || !isNum(b)) return { ok: false, inches: null, error: 'Need two dimensions' };
        var r = op === '-' ? a - b : a + b;
        if (op === '-' && r < -EPS) return { ok: true, inches: r, negative: true, error: null };
        return { ok: true, inches: Math.abs(r) < EPS ? 0 : r, error: null };
    }

    /* ---------- 2. Slope & grade ----------
     * Slope is carried as a ratio r = rise / run (unitless).
     * kinds: 'percent' (2 = 2%), 'inft' (0.25 = 1/4" per ft), 'ratio' (12 = 1:12, run per 1 rise), 'degrees'
     */
    function slopeFrom(kind, value) {
        if (!isNum(value) || value < 0) return { ok: false, r: null, error: 'Must be zero or more' };
        var r;
        switch (kind) {
            case 'percent': r = value / 100; break;
            case 'inft': r = value / 12; break;
            case 'ratio':
                if (value <= 0) return { ok: false, r: null, error: 'Run must be greater than zero' };
                r = 1 / value; break;
            case 'degrees':
                if (value >= 90) return { ok: false, r: null, error: 'Must be less than 90°' };
                r = Math.tan(value * Math.PI / 180); break;
            default: return { ok: false, r: null, error: 'Unknown slope type' };
        }
        return { ok: true, r: r, error: null };
    }

    function slopeFromRiseRun(riseIn, runIn) {
        if (!isNum(riseIn) || riseIn < 0) return { ok: false, r: null, error: 'Rise must be zero or more' };
        if (!isNum(runIn) || runIn <= 0) return { ok: false, r: null, error: 'Run must be greater than zero' };
        return { ok: true, r: riseIn / runIn, error: null };
    }

    function describeSlope(r) {
        return {
            r: r,
            percent: r * 100,
            inPerFt: r * 12,
            runPerRise: r > 0 ? 1 / r : Infinity, // 1 : x
            degrees: Math.atan(r) * 180 / Math.PI
        };
    }

    // Rise over a horizontal run (inches in, inches out).
    function riseOver(r, runIn) { return r * runIn; }

    // Common reference slopes, generic only (no code claims).
    var COMMON_SLOPES = [
        { label: '1/8" per ft', r: 0.125 / 12 },
        { label: '1/4" per ft', r: 0.25 / 12 },
        { label: '1/2" per ft', r: 0.5 / 12 },
        { label: '1%', r: 0.01 },
        { label: '2%', r: 0.02 },
        { label: '1:20', r: 1 / 20 },
        { label: '1:12', r: 1 / 12 },
        { label: '4:12 (roof pitch)', r: 4 / 12 },
        { label: '6:12 (roof pitch)', r: 6 / 12 }
    ];

    /* ---------- 3. Squaring ---------- */

    function diagonal(aIn, bIn) { return Math.sqrt(aIn * aIn + bIn * bIn); }

    // 3-4-5 multiples in feet that fit inside the two sides (short side gets the 3).
    var SETS_345 = [1, 2, 3, 4, 5, 6, 8, 10];
    function fit345(aIn, bIn) {
        var shortFt = Math.min(aIn, bIn) / 12, longFt = Math.max(aIn, bIn) / 12;
        return SETS_345.map(function (k) {
            return { k: k, a: 3 * k, b: 4 * k, c: 5 * k, fits: 3 * k <= shortFt + EPS && 4 * k <= longFt + EPS };
        });
    }
    function best345(aIn, bIn) {
        var fits = fit345(aIn, bIn).filter(function (s) { return s.fits; });
        return fits.length ? fits[fits.length - 1] : null;
    }

    // Two measured diagonals of a layout with equal opposite sides.
    // MATCH_TOL: the two diagonals agree with each other.
    // TARGET_TOL: the diagonals (their average) agree with the calculated diagonal. Looser than
    // MATCH_TOL because the calculated diagonal is shown rounded to 1/16" and read off a tape.
    var MATCH_TOL_IN = 1 / 32;
    var TARGET_TOL_IN = 1 / 16;
    function diagonalCheck(d1In, d2In, targetIn) {
        var diff = Math.abs(d1In - d2In);
        var out = { diff: diff, longer: d1In > d2In + EPS ? 1 : d2In > d1In + EPS ? 2 : 0 };
        out.match = diff < MATCH_TOL_IN;
        if (isNum(targetIn)) {
            out.d1Off = d1In - targetIn;
            out.d2Off = d2In - targetIn;
            out.avgOff = (out.d1Off + out.d2Off) / 2; // + both long, - both short
            out.onTarget = Math.abs(out.avgOff) <= TARGET_TOL_IN + EPS;          // average vs calculated
            out.bothOnTarget = Math.abs(out.d1Off) <= TARGET_TOL_IN + EPS &&
                Math.abs(out.d2Off) <= TARGET_TOL_IN + EPS;                       // each vs calculated
        }
        return out;
    }

    /* ---------- 4. Pipe fall & invert ----------
     * Elevations in decimal feet; length in inches (from parseLength); slope as ratio r.
     */
    function pipeDownstream(startElevFt, r, lengthIn) {
        var fallFt = r * lengthIn / 12;
        return { fallFt: fallFt, endElevFt: startElevFt - fallFt };
    }

    function pipeSlope(upElevFt, downElevFt, lengthIn) {
        if (!isNum(lengthIn) || lengthIn <= 0) return { ok: false, error: 'Length must be greater than zero' };
        var fallFt = upElevFt - downElevFt;
        return { ok: true, fallFt: fallFt, r: fallFt / (lengthIn / 12), uphill: fallFt < -EPS, error: null };
    }

    // Station list from start (0) to length, every intervalIn; always ends on the full length.
    var MAX_STATIONS = 201;
    function stations(startElevFt, r, lengthIn, intervalIn) {
        var rows = [], truncated = false;
        if (!(intervalIn > 0) || !(lengthIn > 0)) return { rows: rows, truncated: false };
        for (var x = 0; x < lengthIn - EPS; x += intervalIn) {
            if (rows.length >= MAX_STATIONS - 1) { truncated = true; break; }
            rows.push({ distIn: x, elevFt: startElevFt - r * x / 12 });
        }
        rows.push({ distIn: lengthIn, elevFt: startElevFt - r * lengthIn / 12 });
        return { rows: rows, truncated: truncated };
    }

    var api = {
        MM_PER_IN: MM_PER_IN,
        parseLength: parseLength,
        parseSigned: parseSigned,
        toFraction: toFraction,
        formatFtIn: formatFtIn,
        formatInches: formatInches,
        convertLength: convertLength,
        combine: combine,
        slopeFrom: slopeFrom,
        slopeFromRiseRun: slopeFromRiseRun,
        describeSlope: describeSlope,
        riseOver: riseOver,
        COMMON_SLOPES: COMMON_SLOPES,
        diagonal: diagonal,
        fit345: fit345,
        best345: best345,
        diagonalCheck: diagonalCheck,
        MATCH_TOL_IN: MATCH_TOL_IN,
        TARGET_TOL_IN: TARGET_TOL_IN,
        pipeDownstream: pipeDownstream,
        pipeSlope: pipeSlope,
        stations: stations
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BAFieldMath = api;
})(typeof window !== 'undefined' ? window : this);
