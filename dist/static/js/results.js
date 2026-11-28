/**
 * results.js — Final Results Page for Intel AI PC Arena
 *
 * Features: celebration animations on load, confetti effect, animated score counter,
 * game summary (profile, arena score), recommended laptop + QR code,
 * Start Over (clear session -> landing), and Share button (Web Share / clipboard).
 */

(function () {
    'use strict';

    const { apiCall, Session, Nav, Toast, Loading, formatCurrency, animateCounter, qs, qsa } = window.Arena;

    // ─── Confetti Animation ──────────────────────────────────────────
    function launchConfetti() {
        const container = qs('#confetti-container') || document.body;
        const colors = ['#8B5CF6', '#00D4AA', '#22C55E', '#A78BFA', '#FFFFFF'];
        const count = 75;

        const wrapper = document.createElement('div');
        wrapper.className = 'confetti-wrapper';
        container.appendChild(wrapper);

        for (let i = 0; i < count; i++) {
            const piece = document.createElement('span');
            const isCircle = Math.random() > 0.5;
            piece.className = `confetti-piece ${isCircle ? 'confetti-piece--circle' : 'confetti-piece--square'}`;

            // Use CSS custom properties so animations/positions are driven via CSS classes
            piece.style.setProperty('--confetti-x', `${Math.random() * 100}vw`);
            piece.style.setProperty('--confetti-delay', `${Math.random() * 1.5}s`);
            piece.style.setProperty('--confetti-duration', `${2.5 + Math.random() * 2}s`);
            piece.style.setProperty('--confetti-color', colors[i % colors.length]);

            wrapper.appendChild(piece);
        }

        // Clean up after animation completes
        setTimeout(() => {
            if (wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
        }, 5500);
    }

    // ─── Load & Render Final Results ─────────────────────────────────
    async function loadFinalResults() {
        const token = Session.getToken();
        if (!token) {
            Toast.info('No session found. Starting fresh!');
            setTimeout(() => Nav.goTo('/'), 1500);
            return;
        }

        Loading.show('Preparing your Arena summary...');

        try {
            const session = await Session.getData();
            let recData = null;

            try {
                recData = await apiCall('/api/recommend', 'POST', { token });
            } catch (_) { /* optional if already cached or unavailable */ }

            renderSummary(session);
            renderRecommendedLaptop(recData);
            launchConfetti();
        } catch (err) {
            Toast.error('Failed to load results.');
            console.error('Results load error:', err);
        } finally {
            Loading.hide();
        }
    }

    /** Render game summary and animate final score */
    function renderSummary(session) {
        if (!session) return;

        const scoreEl = qs('#final-score-counter') || qs('.final-score');
        const profileEl = qs('#summary-profile');
        const missionsEl = qs('#summary-missions-completed');
        const budgetEl = qs('#summary-budget');
        const priorityEl = qs('#summary-top-priority');
        const rankEl = qs('#final-rank-badge');

        const totalScore = Number(session.total_score) || 0;
        const completedCount = session.mission_scores
            ? Object.keys(session.mission_scores).length
            : 0;

        if (scoreEl) {
            animateCounter(scoreEl, 0, totalScore, 1800);
        }

        if (profileEl) {
            profileEl.textContent = (session.profile || 'Explorer').replace(/_/g, ' ');
        }

        if (missionsEl) {
            missionsEl.textContent = `${completedCount} Completed`;
        }

        if (budgetEl) {
            if (session.budget_min && session.budget_max) {
                budgetEl.textContent = `${formatCurrency(Number(session.budget_min))} – ${formatCurrency(Number(session.budget_max))}`;
            } else if (session.budget_max) {
                budgetEl.textContent = `Up to ${formatCurrency(Number(session.budget_max))}`;
            }
        }

        if (priorityEl && Array.isArray(session.priorities) && session.priorities.length) {
            const labels = {
                ai: 'AI & NPU Power',
                performance: 'Raw Performance',
                battery: 'Battery Life',
                budget: 'Value & Budget'
            };
            priorityEl.textContent = labels[session.priorities[0]] || session.priorities[0];
        }

        if (rankEl) {
            rankEl.textContent =
                totalScore >= 100 ? 'Arena Legend' :
                totalScore >= 75 ? 'AI PC Expert' :
                totalScore >= 50 ? 'Tech Explorer' :
                totalScore >= 25 ? 'Curious Rookie' : 'Fresh Recruit';
        }

        // Trigger celebration entrance on summary cards
        qsa('.result-card, .glass-card-static').forEach((card, idx) => {
            setTimeout(() => card.classList.add('result-card--visible'), 150 + idx * 120);
        });
    }

    /** Render recommended laptop into the template's final recommendation card */
    function renderRecommendedLaptop(recData) {
        if (!recData) return;

        const best = Array.isArray(recData)
            ? recData[0]
            : (recData.best_match || (Array.isArray(recData.recommendations) ? recData.recommendations[0] : recData));
        if (!best) return;

        const laptop = best.laptop || best;
        const qrSrc = best.qr_code || recData.qr_code || laptop.qr_code || '';

        const setText = (sel, val) => { const el = qs(sel); if (el) el.textContent = val; };

        setText('#final-laptop-brand', laptop.brand || '');
        setText('#final-laptop-model', `${laptop.brand || ''} ${laptop.model || ''}`.trim() || 'Loading Top Pick...');
        setText('#final-laptop-price', formatCurrency(Number(laptop.price) || 0));
        setText('#final-laptop-summary', best.explanation ||
            'Tailored to your workload, budget, and AI readiness priorities.');

        // Product link
        const link = qs('#product-link-btn');
        if (link) {
            if (laptop.product_url) {
                link.href = laptop.product_url;
                link.classList.remove('hidden');
            } else {
                link.classList.add('hidden');
            }
        }

        // QR code
        const qrBox = qs('#results-qr-code');
        if (qrBox && qrSrc) {
            qrBox.innerHTML = `<img src="${qrSrc}" alt="QR code for ${laptop.model || 'your laptop match'}" style="max-width: 100%; max-height: 100%;">`;
        }
    }

    // ─── Start Over Button ───────────────────────────────────────────
    function initStartOver() {
        const btn = qs('#start-over-btn') || qs('.start-over-btn');
        if (!btn) return;

        btn.addEventListener('click', async () => {
            btn.disabled = true;
            Loading.show('Resetting Arena...');
            await Session.destroy();
            Nav.goTo('/');
        });
    }

    // ─── Share Button ────────────────────────────────────────────────
    function initShareButton() {
        const btn = qs('#share-results-btn') || qs('.share-results-btn');
        if (!btn) return;

        btn.addEventListener('click', async () => {
            const scoreEl = qs('#final-score-counter') || qs('.final-score');
            const scoreText = scoreEl ? scoreEl.textContent : '0';
            const shareUrl = window.location.href;
            const shareText = `I scored ${scoreText} pts in the Intel AI PC Arena and found my ideal AI PC!`;

            if (navigator.share) {
                try {
                    await navigator.share({
                        title: 'Intel AI PC Arena Results',
                        text: shareText,
                        url: shareUrl
                    });
                    Toast.success('Results shared!');
                    return;
                } catch (err) {
                    if (err.name === 'AbortError') return;
                }
            }

            // Clipboard fallback
            try {
                await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
                Toast.success('Results link copied to clipboard!');
            } catch (_) {
                Toast.info(`Share this URL: ${shareUrl}`);
            }
        });
    }

    // ─── Init ────────────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', () => {
        initStartOver();
        initShareButton();
        loadFinalResults();
    });

})();
