(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (navigator.connection?.saveData) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'christmas-snow-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const context = canvas.getContext('2d', {alpha: true});
    if (!context) return;
    document.body.appendChild(canvas);

    const random = (min, max) => min + Math.random() * (max - min);
    let flakes = [];
    let width;
    let height;
    let frame = 0;
    let lastDraw = 0;

    function resize() {
        width = document.documentElement.clientWidth;
        height = window.innerHeight;
        const density = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        context.setTransform(density, 0, 0, density, 0, 0);

        const count = Math.max(17, Math.min(43, Math.round(width / 33)));
        flakes = Array.from({length: count}, () => {
            const radius = random(.9, 2.65);
            return {
                x: random(0, width), y: random(0, height),
                radius, velocity: 12 + radius * 11,
                phase: random(0, 2 * Math.PI), sway: random(3, 12),
                opacity: random(.36, .72),
            };
        });
    }

    function draw(now) {
        const elapsed = now - lastDraw;
        frame = requestAnimationFrame(draw);
        if (lastDraw && elapsed < 30) return;
        const delta = lastDraw ? Math.min(elapsed / 1000, .075) : 0;
        lastDraw = now;
        const dark = document.documentElement.dataset.theme === 'dark';
        context.clearRect(0, 0, width, height);
        context.fillStyle = dark ? '#f3fafd' : '#819d9b';

        for (const flake of flakes) {
            flake.y += flake.velocity * delta;
            flake.x += Math.sin(now / 1400 + flake.phase) * flake.sway * delta;
            if (flake.y > height + flake.radius) {
                flake.x = random(0, width);
                flake.y = -flake.radius;
            }
            const x = (flake.x % width + width) % width;
            context.beginPath();
            context.globalAlpha = dark ? flake.opacity : flake.opacity * .8;
            context.arc(x, flake.y, flake.radius, 0, 2 * Math.PI);
            context.fill();
            if (!dark && flake.radius > 1.8) {
                context.lineWidth = .55;
                context.strokeStyle = '#f6fffc';
                context.stroke();
            }
        }
    }

    function syncAnimation() {
        canvas.hidden = reducedMotion.matches;
        if (canvas.hidden || document.hidden) {
            cancelAnimationFrame(frame);
            frame = 0;
            lastDraw = 0;
        } else if (!frame) {
            frame = requestAnimationFrame(draw);
        }
    }

    window.addEventListener('resize', resize, {passive: true});
    document.addEventListener('visibilitychange', syncAnimation);
    reducedMotion.addEventListener('change', syncAnimation);
    resize();
    syncAnimation();
})();
