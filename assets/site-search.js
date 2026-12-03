(async () => {
    const search = document.querySelector('[data-site-search]');
    if (!search) return;
    const controls = search.querySelector('[data-site-search-controls]');
    const fallback = search.querySelector('[data-site-search-fallback]');

    try {
        await import(search.dataset.siteSearch);
        const stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = search.dataset.siteSearchStyle;
        document.head.append(stylesheet);
        controls.hidden = false;
        fallback.hidden = true;
    } catch {
        fallback.firstChild.textContent = 'Site search is temporarily unavailable. ';
    }
})();
