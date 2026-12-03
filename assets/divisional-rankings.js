(() => {
    const page = document.querySelector('[data-division-rankings]');
    if (!page) return;

    const links = Array.from(page.querySelectorAll('[data-division-link]'));
    const boards = Array.from(page.querySelectorAll('[data-ranking-board]'));
    const controls = page.querySelector('[data-ranking-controls]');
    const select = controls.querySelector('[data-ranking-select]');
    const input = controls.querySelector('input');
    const feedback = controls.querySelector('[data-ranking-feedback]');
    const normalize = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
    let current;

    function filterFighters() {
        const query = normalize(input.value);
        const leaders = current.querySelector('[data-ranking-leaders]');
        const table = current.querySelector('[data-ranking-table]');
        const unranked = current.querySelector('[data-ranking-unranked]');
        const filter = (group) => {
            if (!group) return 0;
            let matches = 0;
            group.querySelectorAll('[data-rank-fighter]').forEach((row) => {
                row.hidden = !normalize(row.dataset.rankFighter).includes(query);
                if (!row.hidden) matches++;
            });
            group.hidden = matches === 0;
            return matches;
        };

        const rankedCount = filter(leaders) + filter(table);
        const unrankedCount = filter(unranked);
        if (unranked && query && unrankedCount) unranked.open = true;
        current.querySelector('[data-ranking-empty]').hidden = rankedCount > 0;
        feedback.textContent = query ? `${rankedCount} ranked, ${unrankedCount} unranked matches.` : '';
    }

    function showDivision() {
        current = boards.find((board) => '#' + board.id === location.hash) || boards[0];
        boards.forEach((board) => { board.hidden = board !== current; });
        links.forEach((link) => {
            if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
        select.value = current.id;
        filterFighters();
    }

    function navigate(hash) {
        if (location.hash === hash) return;
        history.pushState(null, '', hash);
        input.value = '';
        showDivision();
    }

    links.forEach((link) => {
        link.addEventListener('click', (event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate(link.hash);
        });
    });
    select.addEventListener('change', () => navigate('#' + select.value));
    window.addEventListener('hashchange', () => {
        input.value = '';
        showDivision();
    });
    input.addEventListener('input', filterFighters);
    controls.hidden = false;
    page.classList.add('is-interactive');
    showDivision();
})();
