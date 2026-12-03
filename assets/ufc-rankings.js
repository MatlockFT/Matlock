(() => {
    const page = document.querySelector('[data-division-rankings]');
    if (!page) return;

    const links = Array.from(page.querySelectorAll('[data-division-link]'));
    const boards = Array.from(page.querySelectorAll('[data-ranking-board]'));
    const search = page.querySelector('[data-ranking-search]');
    const input = search.querySelector('input');
    const feedback = search.querySelector('[data-ranking-feedback]');
    const normalize = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
    let current;

    function filterFighters() {
        const query = normalize(input.value);
        const unranked = current.querySelector('[data-ranking-unranked]');
        let rankedCount = 0;
        let unrankedCount = 0;
        current.querySelectorAll('[data-rank-fighter]').forEach((row) => {
            row.hidden = !normalize(row.dataset.rankFighter).includes(query);
            if (row.hidden) return;
            if (row.closest('[data-ranking-unranked]')) unrankedCount++;
            else rankedCount++;
        });
        current.querySelector('[data-ranking-empty]').hidden = rankedCount > 0;
        if (unranked) {
            unranked.hidden = Boolean(query && !unrankedCount);
            if (query && unrankedCount) unranked.open = true;
        }
        feedback.textContent = query ? `${rankedCount} ranked, ${unrankedCount} unranked matches.` : '';
    }

    function showDivision() {
        current = boards.find((board) => '#' + board.id === location.hash)
            || boards.find((board) => board.id === 'lightweight');
        boards.forEach((board) => { board.hidden = board !== current; });
        links.forEach((link) => {
            if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
        filterFighters();
    }

    links.forEach((link) => {
        link.addEventListener('click', (event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (location.hash === link.hash) return;
            history.pushState(null, '', link.hash);
            input.value = '';
            showDivision();
        });
    });
    window.addEventListener('hashchange', () => {
        input.value = '';
        showDivision();
    });
    input.addEventListener('input', filterFighters);
    search.hidden = false;
    showDivision();
})();
