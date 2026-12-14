/*
 * Command palette (⌘K / Ctrl-K)
 * Keyboard- and touch-driven launcher for pages and actions.
 * Self-contained: injects its own trigger button and <dialog>, reuses the
 * page's existing theme / retro toggles so behaviour stays in one place.
 * No inline scripts or styles (CSP-safe); progressive enhancement - if the
 * native <dialog> API is unavailable the feature simply does nothing.
 */
(function () {
    'use strict';

    var doc = document;
    var probe = doc.createElement('dialog');
    if (typeof probe.showModal !== 'function') return; // graceful no-op on old browsers

    var isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
    var modLabel = isMac ? '\u2318' : 'Ctrl';

    // ---- Command set -------------------------------------------------------
    var commands = [];
    function add(cmd) { commands.push(cmd); }

    function go(path) { window.location.href = path; }

    function ic(name) { return (typeof mnkIcon === 'function') ? mnkIcon(name) : ''; }

    add({ icon: ic('home'), title: 'About', hint: 'Page', keys: 'home index start bio intro', run: function () { go('/'); } });
    add({ icon: ic('grid'), title: 'Projects', hint: 'Page', keys: 'work repos code github', run: function () { go('/projects'); } });
    add({ icon: ic('thought'), title: 'Thoughts', hint: 'Page', keys: 'blog posts writing notes', run: function () { go('/thoughts'); } });
    add({ icon: ic('gear'), title: 'Uses', hint: 'Page', keys: 'gear setup tools stack hardware studio jupyter notes macbook koss microphone scarlett rokit', run: function () { go('/uses'); } });
    add({ icon: ic('page'), title: 'Now', hint: 'Page', keys: 'now seattle desk currently building today', run: function () { go('/now'); } });
    add({ icon: ic('book'), title: 'Guestbook', hint: 'Page', keys: 'guestbook sign book visitors place wall', run: function () { go('/guestbook'); } });
    add({ icon: ic('page'), title: 'Colophon', hint: 'Page', keys: 'colophon supply chain csp swa rybbit guestbook how its made source', run: function () { go('/colophon'); } });

    var themeBtn = doc.querySelector('.theme-toggle');
    if (themeBtn) add({ icon: ic('moon'), title: 'Toggle light / dark theme', hint: 'Action', keys: 'dark light mode colour appearance', run: function () { themeBtn.click(); } });

    var retroBtn = doc.querySelector('.geocities-toggle');
    if (retroBtn) add({ icon: ic('geocities'), title: 'Toggle retro mode', hint: 'Action', keys: 'geocities 90s nostalgia web1 old www globe', run: function () { retroBtn.click(); } });

    add({ icon: ic('link'), title: 'Copy link to this page', hint: 'Action', keys: 'url share clipboard permalink', run: copyPageLink });
    add({ icon: ic('book'), title: 'Sign the guestbook', hint: 'Action', keys: 'guestbook sign book visitors place', run: function () {
        go('/guestbook#sign');
    } });
    add({ icon: ic('page'), title: 'Ask Clippy', hint: 'Action', keys: 'clippy balloon help office assistant', run: function () {
        if (typeof window.askClippy === 'function') window.askClippy();
        else go('/#about');
    } });

    // Native share sheet - only offered where the browser supports it; elsewhere
    // the copy-link command above covers the same need.
    if (typeof navigator.share === 'function') {
        add({ icon: ic('share'), title: 'Share this page\u2026', hint: 'Action', keys: 'share send native sheet url social', run: sharePage });
    }

    var randThought = doc.getElementById('random-thought-btn');
    add({ icon: ic('dice'), title: 'Random thought', hint: randThought ? 'Action' : 'Thoughts', keys: 'shuffle surprise lucky', run: function () { randThought ? randThought.click() : go('/thoughts'); } });

    var randProject = doc.getElementById('random-project-btn');
    add({ icon: ic('dice'), title: 'Random project', hint: randProject ? 'Action' : 'Projects', keys: 'shuffle surprise lucky repo', run: function () { randProject ? randProject.click() : go('/projects'); } });
    add({ icon: ic('dice'), title: 'Random use', hint: 'Uses', keys: 'shuffle surprise lucky stack studio', run: function () {
        if (document.getElementById('random-use-btn')) document.getElementById('random-use-btn').click();
        else go('/uses');
    } });
    add({ icon: ic('hammer'), title: 'Currently building', hint: 'Status', keys: 'building github pushing now', run: function () {
        var el = document.getElementById('currently-building');
        if (el) el.scrollIntoView({ block: 'center' });
        else go('/now');
    } });

    add({ icon: ic('rss'), title: 'Subscribe via RSS', hint: 'Feed', keys: 'feed rss atom follow updates', run: function () { go('/feed.xml'); } });

    var ghLink = doc.querySelector('a[href*="github.com"]');
    var ghHref = ghLink ? ghLink.href : 'https://github.com/manaiakalani';
    add({ icon: ic('github'), title: 'Open GitHub profile', hint: 'External', keys: 'github source code repos', run: function () { window.open(ghHref, '_blank', 'noopener'); } });

    function copyPageLink() {
        var url = window.location.href;
        function copied() {
            empty.textContent = 'Copied.';
            setTimeout(function () { if (empty.textContent === 'Copied.') empty.textContent = ''; }, 1500);
        }
        function fallback() {
            var ta = doc.createElement('textarea');
            ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
            doc.body.appendChild(ta); ta.select();
            try { doc.execCommand('copy'); copied(); } catch (e) { /* ignore */ }
            doc.body.removeChild(ta);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(copied).catch(fallback);
        } else {
            fallback();
        }
    }

    function sharePage() {
        // navigator.share must run inside the originating user gesture (runIndex
        // calls this synchronously before closing). Fall back to copy on failure.
        try {
            var p = navigator.share({ title: doc.title, url: window.location.href });
            if (p && p.catch) p.catch(function () { /* cancelled or unsupported target */ });
        } catch (e) {
            copyPageLink();
        }
    }

    // ---- Page content index (lazy) ----------------------------------------
    // Beyond command names, the palette searches real page text (thoughts,
    // uses, about) via a committed search.json. Fetched once on first open;
    // any failure is non-fatal - command matching keeps working regardless.
    var contentCmds = null;    // null = not loaded yet
    var contentLoading = false;

    function iconFor(kind) {
        return { Thought: ic('thought'), Uses: ic('gear'), About: ic('person') }[kind] || ic('page');
    }

    function loadContent() {
        if (contentCmds || contentLoading) return;
        contentLoading = true;
        fetch('/search.json', { credentials: 'same-origin' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (data) {
                var arr = (data && Array.isArray(data.items)) ? data.items : [];
                contentCmds = arr.map(function (it) {
                    var url = String(it.u || '');
                    return {
                        icon: iconFor(it.s),
                        title: String(it.t || ''),
                        hint: String(it.s || 'Page'),
                        keys: String(it.b || '') + ' ' + String(it.d || ''),
                        _content: true,
                        run: function () { go(url); }
                    };
                }).filter(function (c) { return c.title && c.keys; });
                if (dialog.open) render();  // surface results that arrived mid-search
            })
            .catch(function () { contentCmds = []; })  // fail closed
            .finally(function () { contentLoading = false; });
    }

    // ---- Fuzzy matching ----------------------------------------------------
    function subseq(q, text) {
        var pos = [], ti = 0;
        for (var qi = 0; qi < q.length; qi++) {
            var found = -1;
            for (; ti < text.length; ti++) {
                if (text[ti] === q[qi]) { found = ti; ti++; break; }
            }
            if (found === -1) return null;
            pos.push(found);
        }
        return pos;
    }

    function evaluate(cmd, q) {
        if (!q) return { ok: true, score: 0, marks: null };
        var title = cmd.title.toLowerCase();
        var tpos = subseq(q, title);
        if (tpos) {
            var span = tpos[tpos.length - 1] - tpos[0];
            return { ok: true, score: 1000 - tpos[0] * 4 - span, marks: tpos };
        }
        var hay = (cmd.title + ' ' + cmd.hint + ' ' + cmd.keys).toLowerCase();
        var hpos = subseq(q, hay);
        if (hpos) return { ok: true, score: 200 - hpos[0], marks: null };
        return { ok: false };
    }

    function esc(s) {
        return s.replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function highlight(title, marks) {
        if (!marks || !marks.length) return esc(title);
        var set = {}; marks.forEach(function (p) { set[p] = true; });
        var out = '';
        for (var i = 0; i < title.length; i++) {
            var ch = esc(title[i]);
            out += set[i] ? '<mark>' + ch + '</mark>' : ch;
        }
        return out;
    }

    // ---- DOM ---------------------------------------------------------------
    var dialog = doc.createElement('dialog');
    dialog.className = 'cmdk';
    dialog.id = 'cmdk-dialog';
    dialog.setAttribute('aria-label', 'Command menu');
    dialog.innerHTML =
        '<div class="cmdk__box">' +
            '<div class="cmdk__search">' +
                '<span class="cmdk__search-icon" aria-hidden="true">' + ic('search') + '</span>' +
                '<input type="text" class="cmdk__input" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" placeholder="Search this site\u2026" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search pages, actions, and writing" />' +
                '<button type="button" class="cmdk__close" aria-label="Close search">×</button>' +
            '</div>' +
            '<ul class="cmdk__list" id="cmdk-list" role="listbox" aria-label="Commands"></ul>' +
            '<p class="cmdk__empty" role="status" aria-live="polite"></p>' +
            '<div class="cmdk__foot">' +
                '<span><kbd>\u2191</kbd><kbd>\u2193</kbd> navigate</span>' +
                '<span><kbd>\u21B5</kbd> select</span>' +
                '<span><kbd>esc</kbd> close</span>' +
            '</div>' +
        '</div>';
    doc.body.appendChild(dialog);

    var input = dialog.querySelector('.cmdk__input');
    var list = dialog.querySelector('.cmdk__list');
    var empty = dialog.querySelector('.cmdk__empty');

    var results = [];   // current runnable results (commands then content)
    var itemEls = [];   // parallel <li> refs (excludes non-interactive separators)
    var activeIdx = 0;

    function render() {
        var q = input.value.toLowerCase().replace(/\s+/g, '');

        var cmdScored = [];
        commands.forEach(function (cmd) {
            var r = evaluate(cmd, q);
            if (r.ok) cmdScored.push({ cmd: cmd, score: r.score, marks: r.marks });
        });
        cmdScored.sort(function (a, b) { return b.score - a.score; });

        // Content matches rank below commands, need >=2 chars, and are capped.
        var contentScored = [];
        if (q.length >= 2 && contentCmds && contentCmds.length) {
            contentCmds.forEach(function (cmd) {
                var r = evaluate(cmd, q);
                if (r.ok) contentScored.push({ cmd: cmd, score: r.score, marks: r.marks });
            });
            contentScored.sort(function (a, b) { return b.score - a.score; });
            if (contentScored.length > 6) contentScored = contentScored.slice(0, 6);
        }

        results = cmdScored.concat(contentScored);
        itemEls = [];
        list.innerHTML = '';
        empty.textContent = results.length === 0 ? 'No matches. Try \u201Ctheme\u201D or \u201Cprojects\u201D.' : '';

        var contentStart = cmdScored.length;
        results.forEach(function (item, i) {
            if (i === contentStart && contentScored.length) {
                var sep = doc.createElement('li');
                sep.className = 'cmdk__group';
                sep.setAttribute('role', 'presentation');
                sep.textContent = 'From your pages';
                list.appendChild(sep);
            }
            var li = doc.createElement('li');
            li.className = 'cmdk__item';
            li.id = 'cmdk-opt-' + i;
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', 'false');
            li.innerHTML =
                '<span class="cmdk__icon" aria-hidden="true">' + item.cmd.icon + '</span>' +
                '<span class="cmdk__label">' + highlight(item.cmd.title, item.marks) + '</span>' +
                '<span class="cmdk__tag">' + esc(item.cmd.hint) + '</span>';
            li.addEventListener('click', function () { runIndex(i); });
            li.addEventListener('pointermove', function () { setActive(i); });
            list.appendChild(li);
            itemEls.push(li);
        });
        setActive(0);
    }

    function setActive(i) {
        if (!results.length) { input.removeAttribute('aria-activedescendant'); return; }
        activeIdx = (i + results.length) % results.length;
        for (var n = 0; n < itemEls.length; n++) {
            var on = n === activeIdx;
            itemEls[n].classList.toggle('is-active', on);
            itemEls[n].setAttribute('aria-selected', on ? 'true' : 'false');
        }
        input.setAttribute('aria-activedescendant', 'cmdk-opt-' + activeIdx);
        var el = itemEls[activeIdx];
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    function runIndex(i) {
        var item = results[i];
        if (!item) return;
        // Execute within the originating user gesture (Clipboard API and
        // window.open require transient activation), then close the dialog.
        try { item.cmd.run(); } finally { close(); }
    }

    // Mobile keyboards can cover the layout viewport even with dvh units.
    var viewport = window.visualViewport;
    function fitMenu() {
        dialog.style.setProperty('--menu-height', viewport.height + 'px');
    }

    dialog.querySelector('.cmdk__close').addEventListener('click', close);

    function open(prefill) {
        if (dialog.open) { input.focus(); return; } // idempotent: showModal() twice throws
        loadContent();
        input.value = prefill || '';
        render();
        if (viewport) {
            fitMenu();
            viewport.addEventListener('resize', fitMenu);
        }
        dialog.showModal();
        doc.documentElement.classList.add('cmdk-open');
        launcher.setAttribute('aria-expanded', 'true');
        input.focus();
    }

    function close() {
        if (dialog.open) dialog.close();
    }

    function toggle() { dialog.open ? close() : open(); }

    dialog.addEventListener('close', function () {
        if (viewport) viewport.removeEventListener('resize', fitMenu);
        doc.documentElement.classList.remove('cmdk-open');
        launcher.setAttribute('aria-expanded', 'false');
    });

    // Click on the backdrop (the dialog element itself, outside the box) closes.
    dialog.addEventListener('click', function (e) {
        if (e.target === dialog) close();
    });

    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIdx + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIdx - 1); }
        else if (e.key === 'Enter') { e.preventDefault(); runIndex(activeIdx); }
        else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
        else if (e.key === 'End') { e.preventDefault(); setActive(results.length - 1); }
    });

    // ---- Global triggers ---------------------------------------------------
    function isTyping(el) {
        if (!el) return false;
        var tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    }

    doc.addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
            e.preventDefault();
            toggle();
        } else if (!dialog.open && e.key === '?' && !isTyping(e.target)) {
            e.preventDefault();
            open();
        }
    });

    // ---- Launcher button (discoverable trigger for touch users) ------------
    var launcher = doc.createElement('button');
    launcher.type = 'button';
    launcher.className = 'cmdk-launcher';
    launcher.setAttribute('aria-label', 'Search (' + modLabel + 'K)');
    launcher.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
    launcher.setAttribute('aria-haspopup', 'dialog');
    launcher.setAttribute('aria-controls', 'cmdk-dialog');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.title = 'Search (' + modLabel + 'K)';
    launcher.innerHTML = ic('search') +
        '<span class="cmdk-launcher-label">Search</span>' +
        '<kbd class="cmdk-launcher-key">' + modLabel + 'K</kbd>';
    launcher.addEventListener('click', function () { open(); });
    window.openCommandPalette = open;
    var header = doc.querySelector('header') || doc.body;
    header.appendChild(launcher);
})();
