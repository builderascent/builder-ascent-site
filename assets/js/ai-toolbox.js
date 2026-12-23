/* Builder Ascent AI Toolbox: search, filters and copy on static pages.
 * No network requests, no storage, no tracking. Pages work without this file:
 * every resource is a plain link, and the controls below stay hidden.
 */
(function () {
    'use strict';
    var doc = document;
    function all(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

    /* ---------- Finder: search + type/role filters on static cards ---------- */
    var finder = doc.querySelector('.ai-finder');
    var list = doc.querySelector('[data-ai-results]');
    if (finder && list) {
        var heading = doc.getElementById('ai-find-title');
        var controls = finder.querySelector('.ai-finder-controls');
        var q = doc.getElementById('ai-q');
        var count = doc.getElementById('ai-count');
        var chips = all('.ft-chip[data-filter]', finder);
        var clearBtns = all('.ai-clear');
        var controlClear = finder.querySelector('.ai-clear');
        var empty = doc.querySelector('.ai-empty');
        var more = finder.querySelector('.ai-filter-more');
        var moreSummary = more ? more.querySelector('summary') : null;
        var items = Array.prototype.filter.call(list.children, function (el) { return el.tagName === 'LI'; });
        var total = items.length;
        var timer = null;

        if (heading) heading.textContent = 'Find a resource';
        controls.hidden = false;
        if (more && window.matchMedia && window.matchMedia('(min-width: 768px)').matches) more.open = true;

        var pressed = function (group) {
            return chips.filter(function (c) { return c.getAttribute('data-filter') === group && c.getAttribute('aria-pressed') === 'true'; })
                .map(function (c) { return c.getAttribute('data-value'); });
        };
        var term = function () { var t = q.value.trim().toLowerCase(); return t.length >= 2 ? t : ''; };
        var state = { shown: total, any: false };

        var countText = function () {
            return state.any ? 'Showing ' + state.shown + ' of ' + total + ' resources' : total + ' resource' + (total === 1 ? '' : 's');
        };
        var writeUrl = function (types, roles, text) {
            if (!window.history || !history.replaceState) return;
            var parts = [];
            if (types.length) parts.push('type=' + types.map(encodeURIComponent).join(','));
            if (roles.length) parts.push('role=' + roles.map(encodeURIComponent).join(','));
            if (text) parts.push('q=' + encodeURIComponent(text));
            try { history.replaceState(null, '', location.pathname + (parts.length ? '?' + parts.join('&') : '') + location.hash); } catch (e) { /* file: URLs */ }
        };
        var apply = function (announce) {
            var types = pressed('type'), roles = pressed('role'), t = term(), shown = 0;
            items.forEach(function (li) {
                var liRoles = (li.getAttribute('data-roles') || '').split(' ');
                var ok = (!types.length || types.indexOf(li.getAttribute('data-type')) > -1) &&
                    (!roles.length || liRoles.some(function (r) { return roles.indexOf(r) > -1; })) &&
                    (!t || (li.getAttribute('data-search') || '').indexOf(t) > -1);
                li.hidden = !ok;
                if (ok) shown++;
            });
            var raw = q.value.trim();
            state.shown = shown;
            state.any = !!(types.length || roles.length || t);
            if (controlClear) controlClear.hidden = !(types.length || roles.length || raw);
            if (empty) empty.hidden = shown !== 0;
            if (moreSummary) moreSummary.textContent = roles.length ? 'Filter by role (' + roles.length + ' selected)' : 'Filter by role';
            writeUrl(types, roles, raw);
            clearTimeout(timer);
            if (announce === 'now') count.textContent = countText();
            else if (announce === 'later') timer = setTimeout(function () { count.textContent = countText(); }, 500);
        };

        chips.forEach(function (c) {
            c.addEventListener('click', function () {
                c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
                apply('now');
            });
        });
        q.addEventListener('input', function () { apply('later'); });
        clearBtns.forEach(function (b) {
            b.addEventListener('click', function () {
                chips.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
                q.value = '';
                apply('now');
                q.focus();
            });
        });

        // Read filters from the URL (?type=prompt,skill&role=foreman&q=rfi). Unknown values are ignored.
        var fromUrl = false;
        try {
            var params = new URLSearchParams(location.search);
            ['type', 'role'].forEach(function (group) {
                var vals = (params.get(group) || '').split(',').filter(Boolean);
                chips.forEach(function (c) {
                    if (c.getAttribute('data-filter') === group && vals.indexOf(c.getAttribute('data-value')) > -1) {
                        c.setAttribute('aria-pressed', 'true'); fromUrl = true;
                    }
                });
            });
            var qv = params.get('q');
            if (qv) { q.value = qv; fromUrl = true; }
        } catch (e) { /* old browser: no URL filters */ }
        if (fromUrl) {
            if (more && pressed('role').length) more.open = true;
            apply('now');
        } else {
            apply(null);
        }
    }

    /* ---------- Copy prompt ---------- */
    var status = doc.querySelector('.ai-copy-status');
    var MSG_OK = 'Prompt copied. Paste it into your AI chat, then replace the [BRACKETED] parts with your information.';
    var MSG_FAIL = "Couldn't copy automatically. The prompt text is selected. Press Ctrl+C, or Cmd+C on a Mac, or long-press and choose Copy.";
    var statusTimer = null;

    function say(msg, isError, clearAfter) {
        if (!status) return;
        clearTimeout(statusTimer);
        status.textContent = '';
        status.classList.toggle('is-error', !!isError);
        setTimeout(function () {
            status.textContent = msg;
            if (clearAfter) statusTimer = setTimeout(function () { status.textContent = ''; }, clearAfter);
        }, 50);
    }
    function selectNode(node) {
        try {
            var range = doc.createRange();
            range.selectNodeContents(node);
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        } catch (e) { /* nothing more to do */ }
    }
    function legacyCopy(text, btn) {
        var ta = doc.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.setAttribute('aria-hidden', 'true');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        doc.body.appendChild(ta);
        ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) { /* iOS */ }
        var ok = false;
        try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
        doc.body.removeChild(ta);
        btn.focus();
        return ok;
    }
    all('.ai-copy-btn[data-copy-target]').forEach(function (btn) {
        btn.hidden = false;
        var label = btn.getAttribute('data-label') || btn.textContent;
        btn.addEventListener('click', function () {
            var src = doc.getElementById(btn.getAttribute('data-copy-target'));
            if (!src) return;
            var text = src.textContent;
            var done = function () {
                btn.textContent = 'Copied \u2713';
                clearTimeout(btn._aiTimer);
                btn._aiTimer = setTimeout(function () { btn.textContent = label; }, 3000);
                say(MSG_OK, false, 10000);
            };
            var failed = function () { btn.textContent = label; selectNode(src); say(MSG_FAIL, true, 0); };
            var fallback = function () { if (legacyCopy(text, btn)) done(); else failed(); };
            if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
                navigator.clipboard.writeText(text).then(done, fallback);
            } else {
                fallback();
            }
        });
    });

    /* ---------- Print the steps (workflows) ---------- */
    all('[data-ai-print]').forEach(function (b) {
        b.hidden = false;
        b.addEventListener('click', function () { window.print(); });
    });
    var reopened = [];
    window.addEventListener('beforeprint', function () {
        reopened = all('details:not([open])');
        reopened.forEach(function (d) { d.open = true; });
    });
    window.addEventListener('afterprint', function () {
        reopened.forEach(function (d) { d.open = false; });
        reopened = [];
    });
})();
