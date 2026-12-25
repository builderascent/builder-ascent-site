/* Builder Ascent Learning Paths: on-device checkmarks.
 * Saves only to this browser's localStorage. No cookies, no network calls.
 */
(function () {
    'use strict';

    function getStore() {
        try {
            var s = window.localStorage, k = '__ba_lp_test__';
            s.setItem(k, '1');
            s.removeItem(k);
            return s;
        } catch (e) {
            return null;
        }
    }
    var store = getStore();

    function readDone(key) {
        if (!store) return [];
        try {
            var v = JSON.parse(store.getItem(key) || 'null');
            if (v && Object.prototype.toString.call(v.done) === '[object Array]') return v.done;
        } catch (e) { /* ignore bad data */ }
        return [];
    }
    function steps(el) {
        return el.getAttribute('data-lp-steps').split(',').map(Number);
    }
    function countDone(done, counted) {
        var n = 0;
        counted.forEach(function (s) { if (done.indexOf(s) !== -1) n++; });
        return n;
    }
    function today() {
        var d = new Date();
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }

    // ---------- Index cards: "Continue (3 of 11 done)" ----------
    Array.prototype.forEach.call(document.querySelectorAll('[data-lp-cta]'), function (a) {
        var counted = steps(a);
        var n = countDone(readDone(a.getAttribute('data-lp-key')), counted);
        if (n > 0) a.textContent = 'Continue (' + n + ' of ' + counted.length + ' done)';
    });

    // ---------- Path page ----------
    var page = document.querySelector('[data-lp-path]');
    if (!page) return;

    var key = page.getAttribute('data-lp-key');
    var slug = page.getAttribute('data-lp-slug');
    var counted = steps(page);
    var total = counted.length;
    var panel = document.getElementById('lp-progress');
    var heading = document.getElementById('lp-progress-title');
    var countEl = document.getElementById('lp-count');
    var fill = document.getElementById('lp-bar-fill');
    var reset = document.getElementById('lp-reset');
    var updated = document.getElementById('lp-updated');
    var noteSaved = document.getElementById('lp-note-saved');
    var noteBlocked = document.getElementById('lp-note-blocked');
    var printBtn = document.querySelector('[data-lp-print]');
    var boxes = Array.prototype.slice.call(document.querySelectorAll('.lp-check input[type="checkbox"]'));
    var known = boxes.map(function (b) { return Number(b.getAttribute('data-step')); });
    var done = readDone(key).filter(function (s, i, a) { return known.indexOf(s) !== -1 && a.indexOf(s) === i; });

    // Checkmarks saved for an older major version of this path no longer match its steps.
    if (store) {
        var old = [];
        for (var i = 0; i < store.length; i++) {
            var k = store.key(i);
            if (k && k.indexOf('ba-lp-' + slug + '-v') === 0 && k !== key) old.push(k);
        }
        old.forEach(function (k) { store.removeItem(k); });
        if (old.length) updated.hidden = false;
    } else {
        noteSaved.hidden = true;
        noteBlocked.hidden = false;
    }

    function sentence() {
        var n = countDone(done, counted);
        if (n === total) return 'All ' + total + ' steps done. Nice work.';
        return n + ' of ' + total + ' steps done.';
    }
    function paint(box) {
        var n = Number(box.getAttribute('data-step'));
        var li = document.getElementById('step-' + n);
        var on = done.indexOf(n) !== -1;
        box.checked = on;
        li.classList.toggle('is-done', on);
        li.querySelector('.lp-done').hidden = !on;
        li.querySelector('.lp-check-print').textContent = on ? '\u2611' : '\u2610';
    }
    function paintPanel() {
        var n = countDone(done, counted);
        fill.style.width = (total ? Math.round((n / total) * 100) : 0) + '%';
        reset.hidden = done.length === 0;
    }
    function save() {
        if (!store) return;
        try {
            if (done.length) store.setItem(key, JSON.stringify({ done: done.slice().sort(function (a, b) { return a - b; }), at: today() }));
            else store.removeItem(key);
        } catch (e) { /* storage full or blocked: keep this visit only */ }
    }

    boxes.forEach(function (box) {
        paint(box);
        box.addEventListener('change', function () {
            var n = Number(box.getAttribute('data-step'));
            var at = done.indexOf(n);
            if (box.checked && at === -1) done.push(n);
            if (!box.checked && at !== -1) done.splice(at, 1);
            save();
            paint(box);
            paintPanel();
            countEl.textContent = sentence();
        });
    });

    reset.addEventListener('click', function () {
        done = [];
        save();
        boxes.forEach(paint);
        paintPanel();
        countEl.textContent = 'Checkmarks cleared. 0 of ' + total + ' steps done.';
        heading.focus();
    });

    if (printBtn) {
        printBtn.addEventListener('click', function () { window.print(); });
        printBtn.hidden = false;
    }

    // Fill the text before showing the panel, so nothing is announced on load.
    countEl.textContent = sentence();
    paintPanel();
    Array.prototype.forEach.call(document.querySelectorAll('.lp-check'), function (el) { el.hidden = false; });
    panel.hidden = false;
})();
