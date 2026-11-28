/**
 * recommendations.js — Recommendation Display for Intel AI PC Arena
 *
 * Features: POST /api/recommend, best-match card population, animated
 * suitability score ring, Chart.js radar breakdown, alternative cards,
 * details toggle, and product links.
 */

(function () {
    'use strict';

    const { apiCall, Session, Nav, Toast, Loading, formatCurrency, animateCounter, qs, qsa } = window.Arena;

    let radarChart = null;

    // ─── Fetch Recommendations ───────────────────────────────────────
    async function loadRecommendations() {
        const token = Session.getToken();
        if (!token) {
            Toast.warning('No active session found. Redirecting to start...');
            setTimeout(() => Nav.goTo('/'), 1500);
            return;
        }

        Loading.show('Analyzing your profile, budget & battle preferences…');

        try {
            const data = await apiCall('/api/recommend', 'POST', {
                token
            });

            const recs = Array.isArray(data)
                ? data
                : (data.recommendations || (data.best_match ? [data.best_match] : []));

            if (!recs.length) {
                Toast.info('No matching recommendations found for your criteria.');
                return;
            }

            const best = recs[0];
            const alternatives = recs.slice(1);

            renderBestMatch(best);
            renderScore(best);
            renderScoreRadar(best);
            renderAlternatives(alternatives);
            initDetailsToggle();
        } catch (err) {
            Toast.error(err.message || 'Failed to generate recommendations.');
            console.error('Recommend error:', err);
        } finally {
            Loading.hide();
        }
    }

    function setText(selector, value) {
        const el = qs(selector);
        if (el) el.textContent = value;
    }

    // ─── Render Best Match (populate template fields) ────────────────
    function renderBestMatch(best) {
        const laptop = best.laptop || {};

        setText('#best-match-brand', laptop.brand || '');
        setText('#best-match-model', laptop.model || 'Recommended AI PC');
        setText('#best-match-price', formatCurrency(Number(laptop.price) || 0));
        setText('#best-match-explanation', best.explanation || '');

        // NPU badge
        const npuBadge = qs('#best-match-npu-badge');
        if (npuBadge) {
            if (laptop.has_npu) {
                npuBadge.textContent = laptop.npu_tops ? `${laptop.npu_tops} TOPS NPU • AI PC Ready` : 'Dedicated NPU • AI PC Ready';
            } else {
                npuBadge.textContent = 'Standard CPU';
            }
        }

        // Specs list in details panel
        const specsList = qs('#best-match-specs-list');
        if (specsList) {
            const specs = [
                laptop.processor ? `<li><strong>Processor:</strong> ${laptop.processor}</li>` : '',
                laptop.ram_gb ? `<li><strong>RAM:</strong> ${laptop.ram_gb} GB</li>` : '',
                laptop.storage ? `<li><strong>Storage:</strong> ${laptop.storage}</li>` : '',
                laptop.display ? `<li><strong>Display:</strong> ${laptop.display}</li>` : '',
                laptop.graphics ? `<li><strong>Graphics:</strong> ${laptop.graphics}</li>` : '',
                laptop.battery_wh ? `<li><strong>Battery:</strong> ${laptop.battery_wh} Wh</li>` : '',
                laptop.ai_capabilities ? `<li><strong>AI Capabilities:</strong> ${laptop.ai_capabilities}</li>` : '',
            ].filter(Boolean);
            specsList.innerHTML = specs.join('');
        }

        // Animated reveal
        const card = qs('#best-match-card');
        if (card) requestAnimationFrame(() => card.classList.add('glow-effect'));

        // QR code (provided by API when available)
        const qrBox = qs('#best-match-qr');
        const qrSrc = best.qr_code || '';
        if (qrBox) {
            if (qrSrc) {
                qrBox.innerHTML = `<img src="${qrSrc}" alt="Product QR Code" class="qr-image">`;
                qrBox.classList.remove('hidden');
            }
        }
    }

    /** Animate the suitability score ring text */
    function renderScore(best) {
        const scoreEl = qs('#best-match-score');
        const target = Math.max(0, Math.min(100, Math.round(
            Number(best.suitability_score) || 0
        )));
        if (scoreEl) {
            animateCounter(scoreEl, 0, target, 1400, v => `${v}%`);
        }
    }

    // ─── Details Toggle ──────────────────────────────────────────────
    function initDetailsToggle() {
        const toggleBtn = qs('#best-match-details-toggle');
        const panel = qs('#best-match-details');
        if (!toggleBtn || !panel) return;

        toggleBtn.addEventListener('click', () => {
            const isHidden = panel.classList.toggle('hidden');
            toggleBtn.setAttribute('aria-expanded', String(!isHidden));
            const icon = qs('i', toggleBtn);
            if (icon) icon.classList.toggle('fa-chevron-up', !isHidden);
            if (icon) icon.classList.toggle('fa-chevron-down', isHidden);
        });
    }

    // ─── Score Breakdown Radar Chart ─────────────────────────────────
    function renderScoreRadar(best) {
        const canvas = qs('#recommendation-radar-chart') || qs('#score-radar-chart');
        if (!canvas || typeof Chart === 'undefined') return;

        const laptop = best.laptop || {};
        const normalised = best.normalised || {};

        const labels = [
            'AI Capability',
            'Performance',
            'Battery Life',
            'Budget Fit',
            'NPU TOPS'
        ];

        const toPct = v => Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 100);
        const values = [
            toPct(normalised.ai),
            toPct(normalised.performance),
            toPct(normalised.battery),
            toPct(normalised.budget),
            laptop.npu_tops ? Math.min(100, Math.round(Number(laptop.npu_tops) * 2)) : 0
        ];

        if (radarChart) radarChart.destroy();

        radarChart = new Chart(canvas.getContext('2d'), {
            type: 'radar',
            data: {
                labels,
                datasets: [{
                    label: 'Suitability Breakdown',
                    data: values,
                    backgroundColor: 'rgba(139, 92, 246, 0.22)',
                    borderColor: '#8B5CF6',
                    pointBackgroundColor: '#00D4AA',
                    pointBorderColor: '#FFFFFF',
                    pointHoverBackgroundColor: '#22C55E',
                    borderWidth: 2,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: {
                        min: 0,
                        max: 100,
                        angleLines: { color: '#2D2D4A' },
                        grid: { color: '#2D2D4A' },
                        pointLabels: {
                            color: '#FFFFFF',
                            font: { size: 12, weight: '500' }
                        },
                        ticks: {
                            display: false,
                            stepSize: 20
                        }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: '#A0A0B8' }
                    }
                }
            }
        });
    }

    // ─── Alternative Recommendations ─────────────────────────────────
    function renderAlternatives(alternatives) {
        const container = qs('#alternative-recommendations-grid') || qs('#alternatives-grid') || qs('.alternatives-grid');
        if (!container) return;

        if (!alternatives || !alternatives.length) {
            container.innerHTML = '<p class="text-secondary text-sm">No other matches in your budget — you found the best one!</p>';
            return;
        }

        container.innerHTML = alternatives.slice(0, 4).map((item, idx) => {
            const laptop = item.laptop || {};
            const score = Math.round(Number(item.suitability_score) || 0);
            return `
                <div class="glass-card card-animate" data-rank="${idx + 2}">
                    <div class="flex items-center justify-between flex-wrap gap-2 mb-3">
                        <span class="badge badge-accent">#${idx + 2} Runner Up</span>
                        <span class="badge badge-secondary">${score}% Match</span>
                    </div>
                    <h4 class="text-lg fw-bold mb-1">${laptop.brand || ''} ${laptop.model || ''}</h4>
                    <p class="text-sm text-secondary mb-2">${laptop.processor || ''}</p>
                    <p class="text-xs text-muted mb-3">${item.explanation || ''}</p>
                    <div class="flex items-center justify-between flex-wrap gap-2">
                        <span class="fw-bold text-gradient">${formatCurrency(Number(laptop.price) || 0)}</span>
                        ${laptop.product_url ? `<a href="${laptop.product_url}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline">View ↗</a>` : ''}
                    </div>
                </div>
            `;
        }).join('');

        qsa('.card-animate', container).forEach((card, i) => {
            setTimeout(() => card.classList.add('card-animate--visible'), 200 + i * 120);
        });
    }

    // ─── Init ────────────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', () => {
        loadRecommendations();

        const nextBtn = qs('#recommendations-next-btn');
        if (nextBtn) {
            nextBtn.addEventListener('click', () => Nav.goTo('/results'));
        }
    });

})();
