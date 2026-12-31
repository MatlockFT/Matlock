(function () {
    const navigations = Array.from(document.querySelectorAll('[data-article-toc]'));
    const article = document.getElementById('article-content');

    if (!article) return;

    const mode = navigations[0]?.dataset.tocMode || 'sections';
    const directHeadings = Array.from(article.children).filter((node) => (
        node.tagName === 'H2' || node.tagName === 'H3'
    ));
    const explicitFightHeadings = directHeadings.filter((heading) => (
        heading.tagName === 'H2' && heading.classList.contains('article-fight-heading')
    ));
    const matchupPattern = /\b(?:vs\.?|versus)\b/i;
    const fightHeadings = explicitFightHeadings.length
        ? explicitFightHeadings
        : directHeadings.filter((heading) => (
            matchupPattern.test(heading.textContent || '')
        ));
    const useFightIndex = explicitFightHeadings.length > 0 || mode === 'fights' || fightHeadings.length >= 3;
    const headings = useFightIndex ? fightHeadings : directHeadings;

    if (!headings.length) return;

    const usedIds = new Set();
    const slugify = (value, fallback) => (
        value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback
    );

    headings.forEach((heading, index) => {
        const label = (heading.textContent || '').trim().replace(/\s+/g, ' ');
        let id = heading.id || slugify(label, 'section-' + (index + 1));
        const baseId = id;
        let suffix = 2;

        while (usedIds.has(id) || document.getElementById(id)) {
            if (document.getElementById(id) === heading && !usedIds.has(id)) break;
            id = baseId + '-' + suffix;
            suffix += 1;
        }

        heading.id = id;
        heading.classList.add('article-toc-target');
        usedIds.add(id);
    });

    const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const goToHeading = (heading) => {
        if (!heading) return;
        heading.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });

        if (window.history && window.history.pushState) {
            window.history.pushState(null, '', '#' + heading.id);
        } else {
            window.location.hash = heading.id;
        }
    };

    const tocLinks = [];

    navigations.forEach((navigation) => {
        const toggle = navigation.querySelector('[data-article-toc-toggle]');
        const panel = navigation.querySelector('[data-article-toc-panel]');
        const list = navigation.querySelector('[data-article-toc-list]');
        if (!toggle || !panel || !list) return;

        list.replaceChildren();

        const setOpen = (open, animate = false) => {
            toggle.setAttribute('aria-expanded', String(open));
            navigation.classList.toggle('is-open', open);

            if (!animate || reduceMotion() || typeof panel.animate !== 'function') {
                panel.getAnimations?.().forEach((animation) => animation.cancel());
                panel.classList.remove('is-animating');
                panel.hidden = !open;
                return;
            }

            panel.getAnimations().forEach((animation) => animation.cancel());
            panel.classList.add('is-animating');

            if (open) {
                panel.hidden = false;
                const targetHeight = panel.scrollHeight;
                const animation = panel.animate(
                    [
                        { height: '0px', opacity: 0, transform: 'translateY(-4px)' },
                        { height: targetHeight + 'px', opacity: 1, transform: 'translateY(0)' }
                    ],
                    {
                        duration: 190,
                        easing: 'cubic-bezier(.2,.75,.25,1)',
                        fill: 'both'
                    }
                );

                animation.addEventListener('finish', () => {
                    panel.classList.remove('is-animating');
                    animation.cancel();
                }, { once: true });
                return;
            }

            const startHeight = panel.getBoundingClientRect().height;
            const animation = panel.animate(
                [
                    { height: startHeight + 'px', opacity: 1, transform: 'translateY(0)' },
                    { height: '0px', opacity: 0, transform: 'translateY(-4px)' }
                ],
                {
                    duration: 155,
                    easing: 'cubic-bezier(.4,0,.6,1)',
                    fill: 'both'
                }
            );

            animation.addEventListener('finish', () => {
                panel.hidden = true;
                panel.classList.remove('is-animating');
                animation.cancel();
            }, { once: true });
        };

        headings.forEach((heading) => {
            const item = document.createElement('li');
            const link = document.createElement('a');
            item.dataset.level = heading.tagName.slice(1);
            link.href = '#' + heading.id;
            link.textContent = (heading.textContent || '').trim().replace(/\s+/g, ' ');
            link.dataset.tocTarget = heading.id;

            link.addEventListener('click', (event) => {
                event.preventDefault();
                if (navigation.dataset.tocSurface !== 'floating') setOpen(false, true);
                window.requestAnimationFrame(() => goToHeading(heading));
            });

            item.append(link);
            list.append(item);
            tocLinks.push(link);
        });

        toggle.addEventListener('click', () => {
            setOpen(toggle.getAttribute('aria-expanded') !== 'true', true);
        });

        setOpen(navigation.dataset.tocSurface === 'floating', false);
        navigation.hidden = false;
    });

    // Follow the article on wide screens, but clamp the rail navigation to the
    // end of the article body so it never floats over sharing or the footer.
    // Keep the CSS sticky behavior as a no-JavaScript fallback.
    const floatingToc = document.querySelector('.post-page-v3 .article-toc-floating');
    const tocRail = floatingToc?.closest('.post-rail');
    if (floatingToc && tocRail) {
        const wideScreen = window.matchMedia('(min-width: 1041px)');
        let followFrame = 0;

        const positionFloatingToc = () => {
            const active = wideScreen.matches && !floatingToc.hidden;
            if (!active) {
                floatingToc.classList.remove('is-following');
                floatingToc.style.transform = '';
                return;
            }

            floatingToc.classList.add('is-following');
            const railRect = tocRail.getBoundingClientRect();
            const articleBottom = Math.min(
                railRect.bottom,
                article.getBoundingClientRect().bottom
            );
            const headerHeight = parseFloat(getComputedStyle(floatingToc)
                .getPropertyValue('--v3-fixed-rail-height')) || 80;
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            const stickyOffset = headerHeight + rem;
            const travel = Math.max(0, window.scrollY + stickyOffset - (railRect.top + window.scrollY));
            const limit = Math.max(0, articleBottom - railRect.top - floatingToc.offsetHeight);
            const offset = Math.round(Math.min(travel, limit));
            floatingToc.style.transform = 'translate3d(0, ' + offset + 'px, 0)';
        };

        const queueFloatingToc = () => {
            if (followFrame) return;
            followFrame = window.requestAnimationFrame(() => {
                followFrame = 0;
                positionFloatingToc();
            });
        };

        window.addEventListener('scroll', queueFloatingToc, { passive: true });
        window.addEventListener('resize', queueFloatingToc);
        wideScreen.addEventListener?.('change', queueFloatingToc);
        if (typeof ResizeObserver === 'function') {
            const observer = new ResizeObserver(queueFloatingToc);
            observer.observe(tocRail);
            observer.observe(floatingToc);
            observer.observe(article);
        }
        queueFloatingToc();
    }

    const picksRoot = document.querySelector('[data-article-picks]');
    const postFightResultsNode = article.querySelector('[data-post-fight-results]');
    let postFightResults = null;

    if (postFightResultsNode) {
        try {
            postFightResults = JSON.parse(postFightResultsNode.textContent || '{}');
        } catch (error) {
            console.warn('Unable to parse post-fight pick results.', error);
        }
    }

    if (picksRoot) {
        const picksToggle = picksRoot.querySelector('[data-article-picks-toggle]');
        const picksPanel = picksRoot.querySelector('[data-article-picks-panel]');
        const picksList = picksRoot.querySelector('[data-article-picks-list]');
        const picksHeading = picksRoot.querySelector('.article-picks-heading');
        const pickCards = Array.from(article.querySelectorAll('.article-pick-card, [data-article-pick-card]')).filter((card) => !card.closest('[data-picks-summary="exclude"]'));
        const resultsByPick = postFightResults?.picks || {};

        const findFightHeading = (card) => {
            const block = card.closest('[data-writer-block="pick"]') || card;
            if (block.parentElement !== article) return null;

            let previous = block.previousElementSibling;
            while (previous) {
                if (fightHeadings.includes(previous)) return previous;
                previous = previous.previousElementSibling;
            }
            return null;
        };

        const readPickConfig = (card) => {
            const block = card.closest('[data-writer-block="pick"]');
            const encoded = block?.getAttribute('data-writer-config') || '';
            if (!encoded) return {};
            try {
                return JSON.parse(decodeURIComponent(encoded));
            } catch (error) {
                console.warn('Unable to parse pick config.', error);
                return {};
            }
        };

        if (picksToggle && picksPanel && picksList && pickCards.length) {
            picksList.replaceChildren();

            // Keep the source pick configuration intact; shorten labels only in this overview.
            const compactPickMethod = (value) => {
                const detail = String(value || '').replace(/\s+/g, ' ').trim();
                const round = detail.match(/\b(?:round|r)\s*(\d+)\b/i);
                let method = detail.replace(/\b(?:round|r)\s*\d+\b/ig, '').trim();
                if (/^submission$/i.test(method)) method = 'SUBMISSION';
                else if (/^split decision$/i.test(method)) method = 'SPLIT DEC';
                else if (/^unanimous decision$/i.test(method)) method = 'UD';
                else if (/^majority decision$/i.test(method)) method = 'MD';
                else if (/^decision$/i.test(method)) method = 'DEC';
                return [method, round ? 'R' + round[1] : ''].filter(Boolean).join(' · ');
            };

            const pickOpponent = (matchup, fighter) => {
                const parts = String(matchup || '')
                    .replace(/^(?:fight\s*\d+|main event|co-main event)\s*[:–-]\s*/i, '')
                    .split(/\s+(?:vs\.?|versus)\s+/i);
                if (parts.length !== 2) return matchup;
                const normalize = (value) => String(value).normalize('NFKD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/[^a-z0-9]/gi, '').toLowerCase();
                const selected = normalize(fighter);
                const first = normalize(parts[0]);
                const second = normalize(parts[1]);
                if (selected === first) return 'vs ' + parts[1].trim();
                if (selected === second) return 'vs ' + parts[0].trim();
                return matchup;
            };

            const entries = pickCards.map((card, index) => {
                const config = readPickConfig(card);
                const fighter = card.querySelector('[data-article-pick-fighter], .article-pick-card__fighter, .article-pick-card__main strong')?.textContent?.trim() || 'Pick ' + (index + 1);
                // The card's method and round are sibling spans. Reading their combined
                // textContent directly erases the separator ("KO/TKORound 1").
                const detailNode = card.querySelector('[data-article-pick-detail], .article-pick-card__result, .article-pick-card__main span');
                const visibleDetailParts = [
                    card.querySelector('[data-article-pick-method], .article-pick-card__method')?.textContent?.trim(),
                    card.querySelector('[data-article-pick-round], .article-pick-card__round')?.textContent?.trim()
                ].filter(Boolean);
                const configuredDetailParts = [config.method, config.round]
                    .map((part) => String(part || '').trim()).filter(Boolean);
                const detail = (visibleDetailParts.length ? visibleDetailParts : configuredDetailParts).join(' ')
                    || detailNode?.textContent?.trim().replace(/\s+/g, ' ') || '';
                const heading = findFightHeading(card);
                const matchup = String(config.matchup || '').trim() || heading?.textContent?.trim() || 'Fight ' + (index + 1);

                const configuredOutcome = ['correct','incorrect','void'].includes(String(config.outcome || ''))
                    ? String(config.outcome)
                    : '';
                const configuredResult = String(config.officialResult || '').trim();
                const legacy = resultsByPick[fighter] || null;

                let result = null;
                if (configuredOutcome || configuredResult) {
                    result = {
                        status: configuredOutcome,
                        correct: configuredOutcome === 'correct',
                        result: configuredResult
                    };
                } else if (legacy) {
                    result = {
                        status: legacy.correct ? 'correct' : 'incorrect',
                        correct: Boolean(legacy.correct),
                        result: String(legacy.result || '').trim()
                    };
                }

                return { card, fighter, detail, heading, matchup, result };
            });

            const count = picksRoot.querySelector('[data-article-picks-count]');
            if (count) count.textContent = entries.length + ' fights';

            const gradedEntries = entries.filter((entry) => entry.result?.status === 'correct' || entry.result?.status === 'incorrect');
            const correctCount = gradedEntries.filter((entry) => entry.result.status === 'correct').length;
            const incorrectCount = gradedEntries.filter((entry) => entry.result.status === 'incorrect').length;
            const voidCount = entries.filter((entry) => entry.result?.status === 'void').length;
            const hasConfigResults = entries.some((entry) => entry.result && (entry.result.status || entry.result.result));
            const hasLegacySummary = Boolean(
                postFightResults &&
                postFightResults.record &&
                postFightResults.percentage &&
                Object.keys(resultsByPick).length
            );
            const hasResults = hasConfigResults || hasLegacySummary;

            if (hasResults) {
                picksRoot.classList.add('has-post-fight-results');

                if (picksHeading) {
                    picksHeading.querySelector('.article-picks-heading-meta')?.remove();

                    const headingMeta = document.createElement('span');
                    headingMeta.className = 'article-picks-heading-meta';

                    const kicker = document.createElement('span');
                    kicker.className = 'article-picks-kicker';
                    kicker.textContent = gradedEntries.length + voidCount < entries.length ? 'Live Results' : 'Post-Fight Results';

                    const score = document.createElement('span');
                    score.className = 'article-picks-score';

                    const record = document.createElement('strong');
                    const percentage = document.createElement('span');

                    if (hasConfigResults) {
                        const decided = correctCount + incorrectCount;
                        const pct = decided ? Math.round((correctCount / decided) * 100) : 0;
                        record.textContent = correctCount + '-' + incorrectCount;
                        percentage.textContent = pct + '% · ' + decided + '/' + entries.length + ' graded' + (voidCount ? ' · ' + voidCount + ' void' : '');
                        score.setAttribute('aria-label', correctCount + ' correct picks, ' + incorrectCount + ' incorrect picks');
                    } else {
                        record.textContent = postFightResults.record;
                        percentage.textContent = postFightResults.percentage;
                        score.setAttribute(
                            'aria-label',
                            postFightResults.correct + ' correct picks out of ' + postFightResults.total
                        );
                    }

                    score.append(record, percentage);
                    headingMeta.append(kicker, score);
                    picksHeading.append(headingMeta);
                }
            } else {
                picksRoot.classList.remove('has-post-fight-results');
                picksHeading?.querySelector('.article-picks-heading-meta')?.remove();
            }

            entries.forEach((entry) => {
                const { fighter, detail, heading, matchup, result } = entry;
                const item = document.createElement('li');
                const link = document.createElement('a');

                const itemHead = document.createElement('span');
                itemHead.className = 'article-picks-item-head';

                const matchupLabel = document.createElement('span');
                matchupLabel.className = 'article-picks-matchup';
                matchupLabel.textContent = pickOpponent(matchup, fighter);
                itemHead.append(matchupLabel);

                if (result?.status) {
                    const status = document.createElement('span');
                    status.className = 'article-picks-status is-' + result.status;
                    status.textContent = result.status === 'correct'
                        ? 'Correct'
                        : result.status === 'incorrect'
                            ? 'Incorrect'
                            : 'Void';
                    itemHead.append(status);
                    link.classList.add('is-' + result.status);
                }

                const pickLine = document.createElement('span');
                pickLine.className = 'article-picks-selection';

                const pickValue = document.createElement('span');
                pickValue.className = 'article-picks-line-value';

                const fighterName = document.createElement('strong');
                fighterName.textContent = fighter;
                pickValue.append(fighterName);

                if (detail) {
                    const method = document.createElement('span');
                    method.textContent = compactPickMethod(detail);
                    method.title = detail;
                    pickValue.append(method);
                }

                pickLine.append(pickValue);
                link.append(pickLine, itemHead);

                if (result?.result) {
                    const resultLine = document.createElement('span');
                    resultLine.className = 'article-picks-result';

                    const resultLabel = document.createElement('b');
                    resultLabel.className = 'article-picks-line-label';
                    resultLabel.textContent = 'Result';

                    const resultValue = document.createElement('span');
                    resultValue.className = 'article-picks-line-value';
                    resultValue.textContent = result.result;

                    resultLine.append(resultLabel, resultValue);
                    link.append(resultLine);
                }

                link.href = heading ? '#' + heading.id : '#';

                if (heading) {
                    link.addEventListener('click', (event) => {
                        event.preventDefault();
                        window.requestAnimationFrame(() => goToHeading(heading));
                    });
                }

                item.append(link);
                picksList.append(item);
            });

            const setPicksOpen = (open) => {
                picksToggle.setAttribute('aria-expanded', String(open));
                picksPanel.hidden = !open;
                picksRoot.classList.toggle('is-open', open);
            };

            picksToggle.addEventListener('click', () => {
                setPicksOpen(picksToggle.getAttribute('aria-expanded') !== 'true');
            });

            setPicksOpen(false);
            picksRoot.hidden = false;
        }
    }

    if (article.dataset.fightGlow === 'true' && fightHeadings.length) {
        const palette = [
            '224,88,104','82,132,224','150,92,210','62,170,128',
            '221,142,62','62,162,184','204,92,150','142,165,70',
            '210,104,66','92,132,184','174,104,194','76,164,138'
        ];

        fightHeadings.forEach((heading, index) => {
            const nextHeading = fightHeadings[index + 1] || null;
            const nodes = [];
            let node = heading;

            while (node && node !== nextHeading) {
                const next = node.nextSibling;
                nodes.push(node);
                node = next;
            }

            let pickIndex = -1;
            nodes.forEach((candidate, candidateIndex) => {
                if (
                    candidate.nodeType === 1 &&
                    (candidate.matches?.('[data-writer-block="pick"]') || candidate.querySelector?.('[data-writer-block="pick"]'))
                ) {
                    pickIndex = candidateIndex;
                }
            });

            const wrapper = document.createElement('section');
            wrapper.className = 'fight-section-ambient';
            wrapper.dataset.fightSection = heading.id;
            wrapper.style.setProperty('--fight-glow-rgb', palette[index % palette.length]);

            heading.before(wrapper);
            nodes.slice(0, pickIndex >= 0 ? pickIndex + 1 : nodes.length).forEach((candidate) => wrapper.append(candidate));
        });
    }


    // Native CSS sticky is contained by the article row and never overlaps endmatter.

    const setActiveHeading = () => {
        let current = headings[0];
        headings.forEach((heading) => {
            if (heading.getBoundingClientRect().top <= (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--v3-fixed-rail-height')) || 80) + 28) current = heading;
        });

        tocLinks.forEach((link) => {
            link.classList.toggle('is-active', link.dataset.tocTarget === current.id);
        });
    };

    let scrollFrame = 0;
    const scheduleActiveHeading = () => {
        window.cancelAnimationFrame(scrollFrame);
        scrollFrame = window.requestAnimationFrame(() => {
            setActiveHeading();
        });
    };

    window.addEventListener('scroll', scheduleActiveHeading, { passive: true });
    window.addEventListener('resize', scheduleActiveHeading, { passive: true });
    window.addEventListener('load', scheduleActiveHeading, { once: true });
    setActiveHeading();
}());
