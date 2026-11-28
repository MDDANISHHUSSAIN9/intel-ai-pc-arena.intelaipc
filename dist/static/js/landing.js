/**
 * landing.js — Landing Page Interactivity for Intel AI PC Arena
 *
 * Features: particle background, hero text animations, typewriter effect,
 * feature card entrance animations, session creation, and smooth scroll.
 */

(function () {
    'use strict';

    const { apiCall, Session, Nav, Toast, Loading, qs, qsa, sleep } = window.Arena;

    // ─── Particle / Floating Animation ───────────────────────────────
    function initParticles() {
        const canvas = qs('#particle-canvas');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        let particles = [];
        let animId = null;

        function resize() {
            canvas.width = canvas.parentElement.offsetWidth || window.innerWidth;
            canvas.height = canvas.parentElement.offsetHeight || window.innerHeight;
        }

        function createParticle() {
            const colors = [
                'rgba(0, 198, 255, 0.6)',   // cyan
                'rgba(139, 92, 246, 0.5)',   // violet
                'rgba(0, 255, 136, 0.4)',    // green
                'rgba(255, 255, 255, 0.3)',  // white
                'rgba(59, 130, 246, 0.5)',   // blue
            ];
            return {
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                radius: Math.random() * 3 + 1,
                color: colors[Math.floor(Math.random() * colors.length)],
                vx: (Math.random() - 0.5) * 0.8,
                vy: (Math.random() - 0.5) * 0.8,
                alpha: Math.random() * 0.5 + 0.2,
                pulse: Math.random() * Math.PI * 2,
            };
        }

        function initParticleArray() {
            const count = Math.min(Math.floor((canvas.width * canvas.height) / 8000), 120);
            particles = [];
            for (let i = 0; i < count; i++) {
                particles.push(createParticle());
            }
        }

        function drawParticles() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            particles.forEach(p => {
                // Pulse alpha
                p.pulse += 0.02;
                const currentAlpha = p.alpha + Math.sin(p.pulse) * 0.15;

                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = p.color.replace(/[\d.]+\)$/, `${Math.max(0, currentAlpha)})`);
                ctx.fill();

                // Move
                p.x += p.vx;
                p.y += p.vy;

                // Wrap around edges
                if (p.x < -10) p.x = canvas.width + 10;
                if (p.x > canvas.width + 10) p.x = -10;
                if (p.y < -10) p.y = canvas.height + 10;
                if (p.y > canvas.height + 10) p.y = -10;
            });

            // Draw connection lines between close particles
            for (let i = 0; i < particles.length; i++) {
                for (let j = i + 1; j < particles.length; j++) {
                    const dx = particles[i].x - particles[j].x;
                    const dy = particles[i].y - particles[j].y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < 120) {
                        ctx.beginPath();
                        ctx.moveTo(particles[i].x, particles[i].y);
                        ctx.lineTo(particles[j].x, particles[j].y);
                        ctx.strokeStyle = `rgba(0, 198, 255, ${0.15 * (1 - dist / 120)})`;
                        ctx.lineWidth = 0.5;
                        ctx.stroke();
                    }
                }
            }

            animId = requestAnimationFrame(drawParticles);
        }

        // Init
        resize();
        initParticleArray();
        drawParticles();

        // Resize handler
        window.addEventListener('resize', () => {
            resize();
            initParticleArray();
        });

        // Cleanup when navigating away
        window.addEventListener('beforeunload', () => {
            if (animId) cancelAnimationFrame(animId);
        });
    }

    // ─── Hero Text Animation (fade in + slide up with stagger) ───────
    function animateHeroText() {
        const heroElements = qsa('.hero-animate');
        if (!heroElements.length) return;

        heroElements.forEach((el, index) => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(30px)';

            setTimeout(() => {
                el.classList.add('hero-visible');
            }, 200 + index * 200);
        });
    }

    // ─── Feature Cards Entrance Animation ────────────────────────────
    function animateFeatureCards() {
        const cards = qsa('.feature-card');
        if (!cards.length) return;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry, idx) => {
                if (entry.isIntersecting) {
                    // Stagger animation for each card
                    const card = entry.target;
                    const index = cards.indexOf(card);
                    setTimeout(() => {
                        card.classList.add('feature-card--visible');
                    }, index * 150);
                    observer.unobserve(card);
                }
            });
        }, { threshold: 0.15 });

        cards.forEach(card => observer.observe(card));
    }

    // ─── Typewriter Effect for Tagline ───────────────────────────────
    function initTypewriter() {
        const el = qs('.typewriter-text');
        if (!el) return;

        const text = el.dataset.text || el.textContent;
        el.textContent = '';
        el.classList.add('typewriter-active');

        let charIndex = 0;
        const speed = 50; // ms per character

        function type() {
            if (charIndex < text.length) {
                el.textContent += text.charAt(charIndex);
                charIndex++;
                setTimeout(type, speed);
            } else {
                el.classList.remove('typewriter-active');
                el.classList.add('typewriter-done');
            }
        }

        // Start after hero animation settles
        setTimeout(type, 1000);
    }

    // ─── Start Journey Button ────────────────────────────────────────
    function initStartButton() {
        const btn = qs('#start-journey-btn') || qs('.start-journey-btn');
        if (!btn) return;

        btn.addEventListener('click', async (e) => {
            e.preventDefault();

            // Prevent double-click
            if (btn.disabled) return;
            btn.disabled = true;
            btn.classList.add('is-loading');

            try {
                Loading.show('Initializing your AI Arena experience...');
                await Session.create();
                await sleep(500); // Let the user see the loading state

                Nav.goTo('/profile');
            } catch (err) {
                Toast.error('Failed to start session. Please try again.');
                console.error('Session creation failed:', err);
                btn.disabled = false;
                btn.classList.remove('is-loading');
                Loading.hide();
            }
        });
    }

    // ─── Smooth Scroll ───────────────────────────────────────────────
    function initSmoothScroll() {
        document.addEventListener('click', (e) => {
            const link = e.target.closest('a[href^="#"]');
            if (!link) return;

            const targetId = link.getAttribute('href').slice(1);
            const target = document.getElementById(targetId);
            if (!target) return;

            e.preventDefault();
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        });
    }

    // ─── Stats Counter Animation ─────────────────────────────────────
    function animateStats() {
        const statElements = qsa('.stat-number');
        if (!statElements.length) return;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const el = entry.target;
                    const target = parseInt(el.dataset.target, 10) || 0;
                    const suffix = el.dataset.suffix || '';
                    window.Arena.animateCounter(el, 0, target, 2000, (val) => val + suffix);
                    observer.unobserve(el);
                }
            });
        }, { threshold: 0.5 });

        statElements.forEach(el => observer.observe(el));
    }

    // ─── Init ────────────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', () => {
        initParticles();
        animateHeroText();
        initTypewriter();
        animateFeatureCards();
        initStartButton();
        initSmoothScroll();
        animateStats();
    });

})();
