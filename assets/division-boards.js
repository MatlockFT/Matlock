(() => {
    const page = document.querySelector('[data-division-rankings]');
    if (!page) return;

    const boards = Array.from(page.querySelectorAll('[data-ranking-board]'));
    const controls = page.querySelector('[data-ranking-controls]');
    const select = controls.querySelector('[data-ranking-select]');
    const input = controls.querySelector('input');
    const feedback = controls.querySelector('[data-ranking-feedback]');
    const empty = page.querySelector('[data-ranking-empty]');
    const normalize = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
    let savedToggles = null;

    function filterFighters() {
        const query = normalize(input.value);
        if (query && !savedToggles) {
            savedToggles = new Map(Array.from(page.querySelectorAll('details'), (details) => [details, details.open]));
        }

        let matches = 0;
        for (const board of boards) {
            const fighters = Array.from(board.querySelectorAll('[data-rank-fighter]'));
            const matching = fighters.filter((fighter) => {
                fighter.hidden = !normalize(fighter.dataset.rankFighter).includes(query);
                return !fighter.hidden;
            });
            matches += matching.length;
            board.hidden = matching.length === 0;
            for (const table of board.querySelectorAll('[data-ranking-table]')) {
                table.hidden = !matching.some((fighter) => table.contains(fighter));
            }
            for (const details of board.querySelectorAll('details')) {
                details.hidden = Boolean(query) && !matching.some((fighter) => details.contains(fighter));
                if (query) details.open = !details.hidden;
            }
        }

        if (!query && savedToggles) {
            for (const [details, wasOpen] of savedToggles) details.open = wasOpen;
            savedToggles = null;
        }
        empty.hidden = matches > 0;
        feedback.textContent = query ? `${matches} fighter${matches === 1 ? '' : 's'} found.` : '';
    }

    function clearSearch() {
        if (!input.value) return;
        input.value = '';
        filterFighters();
    }

    for (const link of page.querySelectorAll('[data-division-link]')) {
        link.addEventListener('click', (event) => {
            if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) clearSearch();
        });
    }
    select.addEventListener('change', () => {
        if (!select.value) return;
        clearSearch();
        const target = document.getElementById(select.value);
        if (location.hash !== '#' + select.value) location.hash = select.value;
        else target.scrollIntoView();
        target.focus({preventScroll: true});
        select.value = '';
    });
    window.addEventListener('hashchange', clearSearch);
    input.addEventListener('input', filterFighters);
    controls.hidden = false;
    page.classList.add('is-interactive');
})();
