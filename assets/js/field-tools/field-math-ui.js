/*
 * Builder Ascent Field Tools - Field Math UI (v1)
 *
 * One script for the four Field Math pages. Each page sets
 * <body data-tool="convert|slope|square|pipe"> and this script wires that tool.
 * Depends on BAFieldTools (field-tools-core.js) and BAFieldMath (field-math-engine.js).
 * No network, no storage: nothing typed here leaves the device.
 */
(function () {
    'use strict';

    var core = window.BAFieldTools;
    var M = window.BAFieldMath;
    if (!core || !M) return;

    function $(id) { return document.getElementById(id); }
    function radio(name) {
        var el = document.querySelector('input[name="' + name + '"]:checked');
        return el ? el.value : null;
    }
    function setText(id, txt) { var el = $(id); if (el) el.textContent = txt; }
    function setErr(id, msg) {
        var el = $(id + '-err');
        var input = $(id);
        if (el) el.textContent = msg || '';
        if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    }
    function show(id, on) { var el = $(id); if (el) el.hidden = !on; }
    // Display rounding; never shows "-0.00" when a tiny negative rounds to zero.
    function fmt(x, p) {
        var s = core.formatNumber(x, p);
        return /^-[0.,]+$/.test(s) ? s.slice(1) : s;
    }
    // Puts a minus sign in front of a formatted value only if it is not all zeros.
    function neg(isNeg, txt) { return isNeg && /[1-9]/.test(txt) ? '-' + txt : txt; }
    // Squaring page inch values at 1/32", same convention as the diagonal difference:
    // exactly zero reads "0"", anything under 1/32" reads "less than 1/32"" (never rounded up to 1/32").
    var IN32 = 1 / 32;
    function in32(x) {
        var a = Math.abs(x);
        if (a < 1e-9) return '0"';
        if (a < IN32 - 1e-9) return 'less than 1/32"';
        return M.formatInches(a, 32);
    }
    // "+5/16"" / "-3/32"" / "less than 1/32"" / "0"" (no sign under 1/32").
    function signedIn(x) {
        var t = in32(x);
        return /^\d/.test(t) && /[1-9]/.test(t) ? (x > 0 ? '+' : '-') + t : t;
    }

    // Plain numbers in length boxes mean feet or inches, per the page's unit switch.
    function plainUnit() { return radio('plain') === 'in' ? 'in' : 'ft'; }

    // Longest length accepted in any box (100,000 ft); longer input shows "Too large".
    var MAX_LENGTH_IN = 100000 * 12;

    // Reads a length box, shows errors and an "reads as" echo. Returns inches or null.
    function readLength(id, opts) {
        opts = opts || {};
        var r = M.parseLength($(id).value, { unit: plainUnit(), optional: opts.optional, allowZero: opts.allowZero, maxInches: MAX_LENGTH_IN });
        setErr(id, r.ok || r.empty ? (r.empty && !opts.optional && opts.touched ? r.error : '') : r.error);
        var echo = $(id + '-echo');
        if (echo) {
            echo.textContent = r.ok ? 'Reads as ' + M.formatFtIn(r.inches, opts.denom || 16) + '  (' + fmt(r.inches / 12, 4) + ' ft)'
                // Fraction with no mark while "Feet" is selected: not computed; show both readings.
                : r.ambiguous ? 'Reads as either ' + M.formatFtIn(r.asInches, 16) + ' (inches) or ' + M.formatFtIn(r.asFeet, 16) + ' (feet). Not calculated until you add a mark.'
                : '';
        }
        return r.ok ? r.inches : null;
    }

    // Slope value box (slope and pipe pages): help text, placeholder and echo follow the selected unit.
    var SLOPE_HELP = {
        percent: { help: 'Type the percent. For 1%, type 1. For 2.5%, type 2.5.', ph: 'e.g. 1' },
        inft: { help: 'Type inches per foot as a decimal. For 1/8" per ft, type 0.125. For 1/4" per ft, type 0.25.', ph: 'e.g. 0.125' },
        ratio: { help: 'Type the run for 1 of rise. For 1 : 12, type 12.', ph: 'e.g. 12' },
        degrees: { help: 'Type the angle in degrees, less than 90. For 5\u00B0, type 5.', ph: 'e.g. 5' }
    };
    function syncSlopeHelp(kind) {
        var h = SLOPE_HELP[kind] || SLOPE_HELP.percent;
        setText('fm-slope-help', h.help);
        var input = $('fm-slope');
        if (input) input.setAttribute('placeholder', h.ph);
    }
    function slopeEcho(kind, v, r) {
        var echo = $('fm-slope-echo');
        if (!echo) return;
        if (r === null) { echo.textContent = ''; return; }
        var d = M.describeSlope(r);
        var entered = kind === 'percent' ? v + '%' : kind === 'inft' ? v + '" per ft' : kind === 'ratio' ? '1 : ' + v : v + '\u00B0';
        var pct = fmt(d.percent, P_PCT) + '%', inft = fmt(d.inPerFt, P_INFT) + '" per ft';
        var other = kind === 'percent' ? inft : kind === 'inft' ? pct : pct + ' = ' + inft;
        echo.textContent = 'Reads as ' + entered + (r === 0 ? '  (level)' : '  (' + other + ')');
    }

    function readNumber(id, opts) {
        var r = core.parseNumber($(id).value, opts || {});
        setErr(id, r.ok || r.empty ? '' : r.error);
        return r.ok ? r.value : null;
    }

    function readSigned(id, opts) {
        var r = M.parseSigned($(id).value, opts || {});
        setErr(id, r.ok || r.empty ? '' : r.error);
        return r.ok ? r.value : null;
    }

    // Toggle elements with data-show-when="name=value"
    function syncConditional() {
        document.querySelectorAll('[data-show-when]').forEach(function (el) {
            var parts = el.getAttribute('data-show-when').split('=');
            var values = parts[1].split('|');
            el.hidden = values.indexOf(radio(parts[0])) === -1;
        });
    }

    function fracIn(inches) { return M.formatInches(inches, 16); }

    // One display precision per quantity, used on screen, in echoes and in copied summaries:
    // percent 3 places, in/ft 3 places, ratio (1 : x) 2 places, degrees 2 places.
    var P_PCT = 3, P_INFT = 3, P_RATIO = 2, P_DEG = 2;

    function slopeLine(d) {
        if (d.r === 0) return '0% (level)';
        return fmt(d.percent, P_PCT) + '%  |  ' + fmt(d.inPerFt, P_INFT) + '" per ft (~' + fracIn(d.inPerFt) + ')  |  1 : ' + fmt(d.runPerRise, P_RATIO) + '  |  ' + fmt(d.degrees, P_DEG) + '°';
    }

    /* ---------- Summary / copy / reset ---------- */
    var summaryText = '';
    function setSummary(lines) {
        summaryText = lines.length ? lines.join('\n') : '';
        var box = $('ft-summary');
        if (box) box.value = summaryText || 'Enter numbers to build a summary.';
    }
    function header(title) {
        var label = $('ft-label') ? $('ft-label').value.trim() : '';
        var lines = ['BUILDER ASCENT FIELD MATH - ' + title];
        if (label) lines.push(label);
        return lines;
    }
    var footerLine = 'Calculated from my entries. Verify against plans, specs and field conditions.';

    function wireCommon(update) {
        var form = $('ft-form');
        form.addEventListener('input', update);
        form.addEventListener('change', function () { syncConditional(); update(); });
        form.addEventListener('submit', function (e) { e.preventDefault(); });
        $('ft-copy').addEventListener('click', function () {
            var status = $('ft-copy-status');
            if (!summaryText) { status.textContent = 'Nothing to copy yet.'; return; }
            core.copyText(summaryText).then(function (ok) {
                status.textContent = ok ? 'Copied. Paste it into a text, email or your daily report.' : 'Could not copy. Select the summary and copy it by hand.';
            });
        });
        $('ft-reset').addEventListener('click', function () {
            form.reset();
            form.querySelectorAll('.ft-error-text').forEach(function (el) { el.textContent = ''; });
            form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.setAttribute('aria-invalid', 'false'); });
            $('ft-copy-status').textContent = '';
            syncConditional();
            update();
        });
        document.querySelectorAll('[data-example]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var data = JSON.parse(btn.getAttribute('data-example'));
                Object.keys(data).forEach(function (key) {
                    var el = $(key);
                    if (el) { el.value = data[key]; return; }
                    var r = document.querySelector('input[name="' + key.split(':')[0] + '"][value="' + data[key] + '"]');
                    if (r) r.checked = true;
                });
                syncConditional();
                update();
            });
        });
        syncConditional();
        update();
    }

    /* ---------- 1. Converter ---------- */
    function initConvert() {
        function update() {
            var denom = parseInt(radio('denom'), 10) || 16;
            var op = radio('op');
            // "Reads as" echoes at 1/32" (the finest choice) so they never round coarser than the
            // result; the result line rounds to the selected fraction and says how far it moved.
            var a = readLength('fm-a', { denom: 32 });
            var b = op === 'none' ? null : readLength('fm-b', { denom: 32 });
            var value = a;
            var negative = false;
            if (op !== 'none') {
                if (a === null || b === null) value = null;
                else {
                    var c = M.combine(a, b, op);
                    value = Math.abs(c.inches); negative = !!c.negative;
                }
            }
            show('ft-results-empty', value === null);
            show('ft-results-body', value !== null);
            if (value === null) { setSummary([]); return; }
            var r = M.convertLength(value, denom);
            var ftIn = neg(negative, r.ftIn), inFrac = neg(negative, r.inchesFrac);
            var decFt = neg(negative, fmt(r.decimalFeet, 4)), mm = neg(negative, fmt(r.mm, 1));
            setText('r-ftin', ftIn);
            setText('r-inches', inFrac);
            setText('r-decft', decFt);
            setText('r-decin', neg(negative, fmt(r.decimalInches, 3)));
            setText('r-mm', mm);
            setText('r-m', neg(negative, fmt(r.m, 3)));
            setText('r-denom', '1/' + denom);
            var off = Math.abs(r.roundingIn);
            setText('r-rounding', off < 1e-6 ? 'Exact at 1/' + denom + '".' : 'Rounded to the nearest 1/' + denom + '" (' + (r.roundingIn > 0 ? 'shown ' : 'shown ') + fmt(off, 4) + '" ' + (r.roundingIn > 0 ? 'long' : 'short') + ').');
            setText('r-op-note', op === 'none' ? '' : negative ? 'Second dimension is larger: the result is negative.' : '');

            var lines = header('LENGTH CONVERSION');
            if (op === 'none') lines.push('Entered: ' + $('fm-a').value.trim());
            else lines.push($('fm-a').value.trim() + (op === '+' ? ' + ' : ' - ') + $('fm-b').value.trim());
            lines.push('= ' + ftIn + '  (nearest 1/' + denom + '")');
            lines.push('= ' + inFrac + '  |  ' + decFt + ' ft  |  ' + mm + ' mm');
            lines.push(footerLine);
            setSummary(lines);
        }
        wireCommon(update);
    }

    /* ---------- 2. Slope & grade ---------- */
    function initSlope() {
        function update() {
            var mode = radio('mode');
            var r = null;
            var source = '';
            syncSlopeHelp(radio('kind'));
            if (mode === 'riserun') {
                slopeEcho(null, null, null);
                var rise = readLength('fm-rise', { allowZero: true });
                var run = readLength('fm-run');
                if (rise !== null && run !== null) {
                    var s = M.slopeFromRiseRun(rise, run);
                    if (s.ok) { r = s.r; source = 'Rise ' + M.formatFtIn(rise, 16) + ' over run ' + M.formatFtIn(run, 16); }
                }
            } else {
                var kind = radio('kind');
                var v = readNumber('fm-slope', { min: 0 });
                if (v !== null) {
                    var k = M.slopeFrom(kind, v);
                    setErr('fm-slope', k.ok ? '' : k.error);
                    if (k.ok) {
                        r = k.r;
                        source = 'Slope entered: ' + (kind === 'percent' ? v + '%' : kind === 'inft' ? v + '" per ft' : kind === 'ratio' ? '1 : ' + v : v + '°');
                    }
                }
                slopeEcho(kind, v, r);
            }
            show('ft-results-empty', r === null);
            show('ft-results-body', r !== null);
            if (r === null) { setSummary([]); return; }
            var d = M.describeSlope(r);
            setText('r-percent', fmt(d.percent, P_PCT));
            setText('r-inft', fmt(d.inPerFt, P_INFT) + '"');
            setText('r-inft-frac', r === 0 ? '0"' : '~' + fracIn(d.inPerFt));
            setText('r-ratio', r === 0 ? 'level' : '1 : ' + fmt(d.runPerRise, P_RATIO));
            setText('r-degrees', fmt(d.degrees, P_DEG) + '°');
            setText('r-per10', M.formatFtIn(M.riseOver(r, 120), 16));
            var check = readLength('fm-check', { optional: true });
            show('r-check-row', check !== null);
            if (check !== null) {
                setText('r-check-label', 'Rise over ' + M.formatFtIn(check, 16));
                setText('r-check', M.formatFtIn(M.riseOver(r, check), 16) + '  (' + fmt(M.riseOver(r, check) / 12, 3) + ' ft)');
            }
            var lines = header('SLOPE / GRADE');
            lines.push(source);
            lines.push('= ' + slopeLine(d));
            if (check !== null) lines.push('Rise over ' + M.formatFtIn(check, 16) + ': ' + M.formatFtIn(M.riseOver(r, check), 16));
            lines.push(footerLine);
            setSummary(lines);
        }
        wireCommon(update);
    }

    /* ---------- 3. Squaring ---------- */
    function initSquare() {
        var list = $('r-345-list');
        function update() {
            // Every length on this page (sides, calculated diagonal, measured diagonals, difference
            // and offsets) is shown at 1/32", the match tolerance, so the numbers agree with each other.
            var a = readLength('fm-a', { denom: 32 });
            var b = readLength('fm-b', { denom: 32 });
            var d1 = readLength('fm-d1', { optional: true, denom: 32 });
            var d2 = readLength('fm-d2', { optional: true, denom: 32 });
            var have = a !== null && b !== null;
            show('ft-results-empty', !have);
            show('ft-results-body', have);
            if (!have) { setSummary([]); return; }
            var diag = M.diagonal(a, b);
            setText('r-diag', M.formatFtIn(diag, 32));
            setText('r-diag-ft', fmt(diag / 12, 4));
            setText('r-diag-in', M.formatInches(diag, 32));

            var best = M.best345(a, b);
            setText('r-345', best ? best.a + "' - " + best.b + "' - " + best.c + "'" : 'Sides are under 3\' x 4\' - use the diagonal');
            list.innerHTML = '';
            M.fit345(a, b).forEach(function (s) {
                var li = document.createElement('li');
                li.textContent = s.a + "' / " + s.b + "' / " + s.c + "'" + (s.fits ? '' : '  (does not fit)');
                if (!s.fits) li.className = 'fm-muted';
                if (best && s.k === best.k) li.className = 'fm-best';
                list.appendChild(li);
            });

            var checkOn = d1 !== null && d2 !== null;
            show('r-check', checkOn);
            var lines = header('SQUARING');
            lines.push('Sides: ' + M.formatFtIn(a, 32) + ' x ' + M.formatFtIn(b, 32));
            lines.push('Diagonal: ' + M.formatFtIn(diag, 32) + '  (' + fmt(diag / 12, 4) + ' ft)');
            if (best) lines.push('Largest 3-4-5 that fits: ' + best.a + "' - " + best.b + "' - " + best.c + "'");
            if (checkOn) {
                var c = M.diagonalCheck(d1, d2, diag);
                // Difference shown at 1/32" (the match tolerance), never rounded across the line:
                // a match (under 1/32") reads "less than 1/32"", a mismatch (1/32" or more) never does.
                var diffTxt = c.diff < 1e-9 ? '0"' : c.match ? 'less than 1/32"' : M.formatInches(c.diff, 32);
                setText('r-diff', diffTxt);
                setText('r-d1-off', signedIn(c.d1Off));
                setText('r-d2-off', signedIn(c.d2Off));
                var offTxt = in32(c.avgOff) + ' ' + (c.avgOff > 0 ? 'longer' : 'shorter');
                var msg;
                if (c.match && c.bothOnTarget) {
                    msg = 'Diagonals match each other to less than 1/32" and the calculated diagonal to within 1/16". With opposite sides equal, the layout is square.';
                } else if (c.match) {
                    msg = 'Diagonals match each other but are ' + offTxt + ' than the calculated diagonal \u2014 check your side lengths.';
                } else {
                    msg = 'Diagonal ' + c.longer + ' is longer by ' + diffTxt + '. Move the corners at the ends of the long diagonal in, and recheck until both match.';
                    if (!c.onTarget) msg += ' On average the diagonals are also ' + offTxt + ' than the calculated diagonal \u2014 check your side lengths.';
                }
                setText('r-check-text', msg);
                lines.push('Measured diagonals: ' + M.formatFtIn(d1, 32) + ' / ' + M.formatFtIn(d2, 32) + '  (difference ' + diffTxt + ')');
                lines.push('Vs. calculated: ' + signedIn(c.d1Off) + ' / ' + signedIn(c.d2Off) + (c.match && !c.bothOnTarget || !c.match && !c.onTarget ? '  - check side lengths' : ''));
            }
            lines.push(footerLine);
            setSummary(lines);
        }
        wireCommon(update);
    }

    /* ---------- 4. Pipe fall & invert ---------- */
    function initPipe() {
        var tbody = $('t-rows');
        function update() {
            var mode = radio('mode');
            var up = readSigned('fm-up');
            var len = readLength('fm-len');
            var r = null, endElev = null, fall = null, uphill = false, slopeSrc = '';
            syncSlopeHelp(radio('kind'));
            if (mode === 'down') {
                var kind = radio('kind');
                var v = readNumber('fm-slope', { min: 0 });
                if (v !== null) {
                    var k = M.slopeFrom(kind, v);
                    setErr('fm-slope', k.ok ? '' : k.error);
                    if (k.ok) { r = k.r; slopeSrc = kind === 'percent' ? v + '%' : v + '" per ft'; }
                }
                slopeEcho(kind, v, r);
                if (up !== null && len !== null && r !== null) {
                    var pd = M.pipeDownstream(up, r, len);
                    fall = pd.fallFt; endElev = pd.endElevFt;
                }
            } else {
                slopeEcho(null, null, null);
                var dn = readSigned('fm-dn');
                if (up !== null && dn !== null && len !== null) {
                    var ps = M.pipeSlope(up, dn, len);
                    if (ps.ok) { r = ps.r; fall = ps.fallFt; endElev = dn; uphill = ps.uphill; }
                }
            }
            var have = fall !== null;
            show('ft-results-empty', !have);
            show('ft-results-body', have);
            if (!have) { setSummary([]); return; }
            var d = M.describeSlope(Math.abs(r));
            // Slope values keep their true sign (neg() drops it when the value shows as zero).
            // "(rise)", the reverse-grade warning and NOTE only appear when the fall shown
            // (to 0.001 ft) is not zero: under 0.0005 ft of rise reads as level.
            // When the fall shows as non-zero (e.g. -0.001 ft), no other value may read as a bare
            // zero: the ft-in line says "less than 1/32"" and percent / in-per-ft get extra decimal
            // places (up to 6) until a digit shows, keeping the same sign as the fall.
            var reverse = uphill;
            var fallShown = /[1-9]/.test(fmt(Math.abs(fall), 3));
            uphill = uphill && fallShown;
            function slopeTxt(x, p) {
                var t = fmt(x, p);
                for (var q = p + 1; fallShown && !/[1-9]/.test(t) && q <= 6; q++) t = fmt(x, q);
                return neg(reverse, t);
            }
            var fallFtIn = M.formatFtIn(Math.abs(fall) * 12, 16);
            if (fallShown && !/[1-9]/.test(fallFtIn)) fallFtIn = 'less than 1/32"';
            var pctTxt = slopeTxt(d.percent, P_PCT), inftTxt = slopeTxt(d.inPerFt, P_INFT);
            setText('r-end', fmt(endElev, 2));
            setText('r-fall', fmt(fall, 3) + ' ft');
            setText('r-fall-ftin', fallFtIn + (uphill ? ' (rise)' : ''));
            setText('r-pct', pctTxt + '%');
            setText('r-inft', inftTxt + '" per ft');
            show('r-uphill', uphill);

            var interval = readLength('fm-int', { optional: true });
            tbody.innerHTML = '';
            var st = { rows: [], truncated: false };
            if (interval !== null) {
                st = M.stations(up, r, len, interval);
                st.rows.forEach(function (row) {
                    var tr = document.createElement('tr');
                    [M.formatFtIn(row.distIn, 16), fmt(row.distIn / 12, 2), fmt(row.elevFt, 2)].forEach(function (t) {
                        var td = document.createElement('td'); td.textContent = t; tr.appendChild(td);
                    });
                    tbody.appendChild(tr);
                });
            }
            show('t-wrap', interval !== null);
            show('t-trunc', st.truncated);

            var lines = header('PIPE FALL / INVERT');
            lines.push('Upstream invert: ' + fmt(up, 2) + '  |  Length: ' + M.formatFtIn(len, 16) + ' (' + fmt(len / 12, 2) + ' ft)');
            if (mode === 'down') lines.push('Slope: ' + slopeSrc + '  ->  fall ' + fmt(fall, 3) + ' ft, downstream invert ' + fmt(endElev, 2));
            else lines.push('Downstream invert: ' + fmt(endElev, 2) + '  ->  fall ' + fmt(fall, 3) + ' ft, slope ' + pctTxt + '% (' + inftTxt + '" per ft)');
            if (uphill) lines.push('NOTE: downstream invert is HIGHER than upstream - check direction and elevations.');
            lines.push(footerLine);
            setSummary(lines);
        }
        wireCommon(update);
    }

    var tools = { convert: initConvert, slope: initSlope, square: initSquare, pipe: initPipe };
    var tool = document.body.getAttribute('data-tool');
    if (tools[tool] && $('ft-form')) tools[tool]();
})();
