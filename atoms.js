/**
 * Lightweight fireworks background.
 * It pauses when the tab is hidden and respects prefers-reduced-motion.
 */
(function () {
    if (window.bookGeneratorFireworksLoaded) return;
    window.bookGeneratorFireworksLoaded = true;

    const canvas = document.getElementById('atomsCanvas');
    if (!canvas) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = canvas.getContext('2d');
    const state = {
        width: 0,
        height: 0,
        dpr: 1,
        rockets: [],
        sparks: [],
        raf: null,
        running: false,
        lastAuto: 0
    };

    const config = {
        colors: ['#7ee787', '#79c0ff', '#d2a8ff', '#ffd33d', '#ff7b72', '#ffffff'],
        maxRockets: 6,
        maxSparks: 360,
        sparksPerExplosion: 80,
        autoDelayMs: 2200,
        gravity: 0.06,
        friction: 0.985
    };

    class Rocket {
        constructor(startX, startY, targetX, targetY) {
            this.x = startX;
            this.y = startY;
            this.targetX = targetX;
            this.targetY = targetY;
            const angle = Math.atan2(targetY - startY, targetX - startX);
            const distance = Math.hypot(targetX - startX, targetY - startY);
            const speed = Math.min(Math.max(distance / 32, 6), 14);
            this.vx = Math.cos(angle) * speed;
            this.vy = Math.sin(angle) * speed;
            this.hue = Math.floor(Math.random() * 360);
            this.trail = [];
            this.exploded = false;
        }

        update() {
            this.trail.push({ x: this.x, y: this.y });
            if (this.trail.length > 12) this.trail.shift();
            this.x += this.vx;
            this.y += this.vy;
            this.vy += 0.11;
            this.vx *= 0.992;
            if (this.vy >= 0 || this.y <= this.targetY) this.explode();
        }

        explode() {
            this.exploded = true;
            const available = config.maxSparks - state.sparks.length;
            const count = Math.min(config.sparksPerExplosion, available);
            for (let i = 0; i < count; i += 1) {
                const angle = (Math.PI * 2 * i) / count + Math.random() * 0.18;
                const speed = 1.4 + Math.random() * 5.8;
                const color = config.colors[Math.floor(Math.random() * config.colors.length)];
                state.sparks.push(new Spark(this.x, this.y, Math.cos(angle) * speed, Math.sin(angle) * speed, color));
            }
        }

        draw() {
            for (let i = 0; i < this.trail.length; i += 1) {
                const point = this.trail[i];
                const alpha = i / this.trail.length;
                ctx.beginPath();
                ctx.fillStyle = `hsla(${this.hue}, 100%, 70%, ${alpha})`;
                ctx.arc(point.x, point.y, 1.5 + alpha * 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.beginPath();
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = `hsl(${this.hue}, 100%, 70%)`;
            ctx.shadowBlur = 12;
            ctx.arc(this.x, this.y, 2.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }

    class Spark {
        constructor(x, y, vx, vy, color) {
            this.x = x;
            this.y = y;
            this.vx = vx;
            this.vy = vy;
            this.color = color;
            this.alpha = 1;
            this.decay = 0.007 + Math.random() * 0.013;
            this.size = 1 + Math.random() * 2;
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;
            this.vx *= config.friction;
            this.vy *= config.friction;
            this.vy += config.gravity;
            this.alpha -= this.decay;
        }

        draw() {
            if (this.alpha <= 0) return;
            ctx.beginPath();
            ctx.shadowColor = this.color;
            ctx.shadowBlur = 10 * this.alpha;
            ctx.fillStyle = hexToRgba(this.color, this.alpha);
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }

    function hexToRgba(hex, alpha) {
        const value = hex.replace('#', '');
        const r = parseInt(value.slice(0, 2), 16);
        const g = parseInt(value.slice(2, 4), 16);
        const b = parseInt(value.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function resize() {
        state.dpr = Math.min(window.devicePixelRatio || 1, 2);
        state.width = window.innerWidth;
        state.height = window.innerHeight;
        canvas.width = Math.floor(state.width * state.dpr);
        canvas.height = Math.floor(state.height * state.dpr);
        canvas.style.width = `${state.width}px`;
        canvas.style.height = `${state.height}px`;
        ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    }

    function launch(targetX = null, targetY = null) {
        if (state.rockets.length >= config.maxRockets) return;
        const startX = targetX ?? (80 + Math.random() * Math.max(120, state.width - 160));
        const startY = state.height + 16;
        const endX = targetX ?? (startX + (Math.random() - 0.5) * 180);
        const endY = targetY ?? (state.height * 0.18 + Math.random() * state.height * 0.42);
        state.rockets.push(new Rocket(startX, startY, endX, endY));
    }

    function loop(time) {
        if (!state.running) return;

        ctx.fillStyle = 'rgba(5, 7, 13, 0.20)';
        ctx.fillRect(0, 0, state.width, state.height);

        const gradient = ctx.createRadialGradient(state.width / 2, state.height / 2, 0, state.width / 2, state.height / 2, Math.max(state.width, state.height));
        gradient.addColorStop(0, 'rgba(15, 23, 42, .22)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, state.width, state.height);

        if (time - state.lastAuto > config.autoDelayMs) {
            state.lastAuto = time;
            if (Math.random() < 0.65) launch();
        }

        for (let i = state.rockets.length - 1; i >= 0; i -= 1) {
            const rocket = state.rockets[i];
            rocket.update();
            rocket.draw();
            if (rocket.exploded) state.rockets.splice(i, 1);
        }

        for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
            const spark = state.sparks[i];
            spark.update();
            spark.draw();
            if (spark.alpha <= 0) state.sparks.splice(i, 1);
        }

        while (state.sparks.length > config.maxSparks) state.sparks.shift();
        state.raf = requestAnimationFrame(loop);
    }

    function start() {
        if (state.running) return;
        state.running = true;
        state.raf = requestAnimationFrame(loop);
    }

    function stop() {
        state.running = false;
        if (state.raf) cancelAnimationFrame(state.raf);
        state.raf = null;
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 120);
    });

    canvas.addEventListener('pointerdown', (event) => {
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        launch(x, y);
        setTimeout(() => launch(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 30), 130);
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stop();
        else start();
    });

    resize();
    start();
}());
