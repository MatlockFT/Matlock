(() => {
    const page = document.querySelector('[data-division-rankings]');
    if (!page) return;

    const panel = page.querySelector('[data-fight-preview]');
    const heading = panel.querySelector('[data-preview-name]');
    const status = panel.querySelector('[data-preview-status]');
    const list = panel.querySelector('[data-preview-bouts]');
    const membersLink = panel.querySelector('[data-preview-members]');
    const announcement = page.querySelector('[data-preview-announcement]');
    const touchPrimary = window.matchMedia('(hover: none) and (pointer: coarse)');
    const labels = {W: 'Win', L: 'Loss', D: 'Draw', NC: 'No contest'};
    const methods = {
        'Decision - Unanimous': 'Unanimous decision',
        'Decision - Split': 'Split decision',
        'Decision - Majority': 'Majority decision',
        DQ: 'Disqualification',
        Overturned: 'Result overturned',
    };
    const dateFormat = new Intl.DateTimeFormat('en-US', {
        month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
    });
    let historyRequest;
    let hoverTimer;
    let dismissTimer;
    let current;

    const scopeControls = page.querySelector('.division-rankings__scope');
    const scopeButtons = [...page.querySelectorAll('[data-ranking-scope-button]')];
    const scopePanels = [...page.querySelectorAll('[data-ranking-scope]')];
    function selectScope(scope) {
        close();
        scopeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.rankingScopeButton === scope)));
        scopePanels.forEach(panel => { panel.hidden = panel.dataset.rankingScope !== scope; });
    }
    if (scopeControls) {
        scopeControls.hidden = false;
        scopeButtons.forEach(button => button.addEventListener('click', () => selectScope(button.dataset.rankingScopeButton)));
        const target = document.getElementById(location.hash.slice(1));
        if (target?.closest('[data-ranking-scope="global"]')) selectScope('global');
        else if (!target && location.hash && document.getElementById('global-' + location.hash.slice(1))) selectScope('global');
    }
    // A cached page must never keep a stale movement visible indefinitely.
    page.querySelectorAll('[data-movement-date]').forEach(marker => {
        const changed = Date.parse(marker.dataset.movementDate);
        if (Number.isFinite(changed) && Date.now() >= changed + 7 * 86400000) marker.hidden = true;
    });

    function loadHistory() {
        if (!historyRequest) {
            historyRequest = fetch(page.dataset.fightHistoryUrl).then((response) => {
                if (!response.ok) throw new Error('Fight history request failed');
                return response.json();
            }).then((snapshot) => {
                if (snapshot.asOf !== page.dataset.rankingsAsOf ||
                    snapshot.latestResultDate !== page.dataset.rankingsThrough || !snapshot.fighters) {
                    throw new Error('Fight history does not match the rankings snapshot');
                }
                return snapshot.fighters;
            }).catch((error) => {
                historyRequest = undefined;
                throw error;
            });
        }
        return historyRequest;
    }

    function close() {
        clearTimeout(hoverTimer);
        clearTimeout(dismissTimer);
        if (!current) return;
        current.button.setAttribute('aria-expanded', 'false');
        panel.setAttribute('aria-hidden', 'true');
        membersLink.hidden = true;
        announcement.textContent = '';
        current = null;
    }

    function position() {
        if (!current) return;
        const anchor = current.trigger.getBoundingClientRect();
        const viewportWidth = document.documentElement.clientWidth;
        const viewportHeight = document.documentElement.clientHeight;
        if (anchor.bottom < 0 || anchor.top > viewportHeight || !current.trigger.getClientRects().length) {
            close();
            return;
        }
        const gap = 8;
        const edge = 10;
        const width = panel.offsetWidth;
        const height = panel.offsetHeight;
        const after = anchor.right + gap;
        const before = anchor.left - width - gap;
        const side = after + width <= viewportWidth - edge ? after : before >= edge ? before : null;
        const below = anchor.bottom + gap;
        const above = anchor.top - height - gap;
        const placeAbove = below + height > viewportHeight - edge && above >= edge;
        const preferredTop = side === null ? (placeAbove ? above : below) : anchor.top;
        const left = side ?? Math.max(edge, Math.min(anchor.left, viewportWidth - width - edge));
        const top = Math.max(edge, Math.min(preferredTop, viewportHeight - height - edge));
        panel.style.left = `${left}px`;
        panel.style.top = `${top}px`;
    }

    function display(fights, preview) {
        list.replaceChildren();
        if (!fights.length) {
            status.textContent = 'No bouts on record.';
            if (preview.announce) announcement.textContent = `No bouts on record for ${preview.name}.`;
            position();
            return;
        }

        const title = `Last ${fights.length} fight${fights.length === 1 ? '' : 's'}`;
        status.textContent = title;
        const items = fights.map((fight) => {
            const item = document.createElement('li');
            const result = document.createElement('span');
            result.className = 'division-rankings__result';
            result.dataset.result = fight.result;
            const abbreviation = document.createElement('span');
            abbreviation.setAttribute('aria-hidden', 'true');
            abbreviation.textContent = fight.result;
            const accessibleResult = document.createElement('span');
            accessibleResult.className = 'division-rankings__sr';
            accessibleResult.textContent = labels[fight.result];
            result.append(abbreviation, accessibleResult);
            const details = document.createElement('span');
            const opponent = document.createElement('strong');
            opponent.textContent = fight.opponent;
            const method = document.createElement('span');
            method.className = 'division-rankings__preview-method';
            method.textContent = [fight.promotion, methods[fight.method] || fight.method].filter(Boolean).join(' · ');
            details.append(opponent, method);
            const time = document.createElement('time');
            time.dateTime = fight.date;
            time.textContent = dateFormat.format(new Date(`${fight.date}T00:00:00Z`));
            item.append(result, details, time);
            return item;
        });
        list.append(...items);
        if (preview.announce) {
            const summary = fights.map((fight) => `${labels[fight.result]} against ${fight.opponent}`).join('. ');
            announcement.textContent = `${title} for ${preview.name}. ${summary}.`;
        }
        position();
    }

    async function open(trigger, pinned, announce) {
        close();
        const button = trigger.querySelector('[data-fight-preview-button]');
        const profile = trigger.querySelector('.division-rankings__name');
        const name = profile.textContent;
        const preview = {trigger, button, name, pinned, announce};
        current = preview;
        heading.textContent = name;
        status.textContent = 'Loading recent bouts…';
        list.replaceChildren();
        if (pinned) membersLink.href = profile.href;
        membersLink.hidden = !pinned;
        button.setAttribute('aria-expanded', 'true');
        panel.setAttribute('aria-hidden', 'false');
        position();
        try {
            const history = await loadHistory();
            if (current !== preview) return;
            display(history[trigger.dataset.fightPreviewTrigger] || [], preview);
        } catch {
            if (current !== preview) return;
            status.textContent = 'Recent bouts are unavailable.';
            if (announce) announcement.textContent = status.textContent;
            position();
        }
    }

    function dismissSoon() {
        clearTimeout(hoverTimer);
        clearTimeout(dismissTimer);
        if (current && !current.pinned) dismissTimer = setTimeout(close, 180);
    }

    page.addEventListener('pointerover', (event) => {
        if (event.pointerType !== 'mouse' || current?.pinned) return;
        if (event.target.closest('.division-rankings__movement')) { close(); return; }
        const trigger = event.target.closest('[data-fight-preview-trigger]');
        if (!trigger || trigger.contains(event.relatedTarget)) return;
        clearTimeout(dismissTimer);
        clearTimeout(hoverTimer);
        if (trigger !== current?.trigger) hoverTimer = setTimeout(() => open(trigger, false, false), 120);
    });
    page.addEventListener('pointerout', (event) => {
        const trigger = event.target.closest('[data-fight-preview-trigger]');
        if (event.pointerType === 'mouse' && trigger && !trigger.contains(event.relatedTarget)) dismissSoon();
    });
    panel.addEventListener('pointerenter', () => clearTimeout(dismissTimer));
    panel.addEventListener('pointerleave', dismissSoon);

    page.addEventListener('focusin', (event) => {
        const trigger = event.target.closest('[data-fight-preview-trigger]');
        if (!trigger) return;
        clearTimeout(dismissTimer);
        if (event.target.matches('.division-rankings__name:focus-visible')) open(trigger, false, true);
    });
    page.addEventListener('focusout', (event) => {
        const trigger = event.target.closest('[data-fight-preview-trigger]');
        if (trigger && !trigger.contains(event.relatedTarget) && !panel.contains(event.relatedTarget)) {
            if (current?.pinned) close();
            else dismissSoon();
        }
    });
    page.addEventListener('click', (event) => {
        const button = event.target.closest('[data-fight-preview-button]');
        const profile = event.target.closest('.division-rankings__name');
        const touchTap = profile && event.detail > 0 &&
            (event.pointerType === 'touch' || (!event.pointerType && touchPrimary.matches));
        if (!button && !touchTap) return;
        if (touchTap) event.preventDefault();
        const trigger = (button || profile).closest('[data-fight-preview-trigger]');
        if (current?.pinned && trigger === current.trigger) close();
        else open(trigger, true, true);
    });
    document.addEventListener('pointerdown', (event) => {
        if (current && !current.trigger.contains(event.target) && !panel.contains(event.target)) close();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        const restore = current && panel.contains(document.activeElement) ? current.button : null;
        close();
        restore?.focus({preventScroll: true});
    });
    window.addEventListener('scroll', position, {passive: true});
    window.addEventListener('resize', position);
    page.addEventListener('toggle', position, true);
    page.querySelectorAll('[data-fight-preview-button]').forEach((button) => { button.hidden = false; });
})();
