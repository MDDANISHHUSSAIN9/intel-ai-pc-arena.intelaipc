/**
 * battery.js — Battery Comparison Visualization for Intel AI PC Arena
 *
 * Features: POST /api/battery/compare, battery-fill visual drain animation,
 * workload selector, test-conditions disclosure, comparability warnings, and
 * navigation to recommendations.
 */

(function () {
    'use strict';

    const { apiCall, Session, Nav, Toast, Loading, animateCounter, qs, qsa } = window.Arena;

    // ─── State ───────────────────────────────────────────────────────
    let selectedLaptopIds = [];
    let laptopsById = {};
    let currentWorkload = 'video_playback';

    // ─── Initialize Laptop IDs ───────────────────────────────────────
    async function resolveLaptopIds() {
        if (Session.exists()) {
            try {
                const session = await Session.getData();
                if (session && Array.isArray(session.selected_laptops) && session.selected_laptops.length >= 2) {
                    selectedLaptopIds = session.selected_laptops.slice(0, 2);
                    await loadLaptopDetails();
                    return;
                }
            } catch (_) { /* fallback below */ }
        }

        // Fallback: fetch first 2 laptops from API
        try {
            const data = await apiCall('/api/laptops?per_page=2');
            const list = Array.isArray(data) ? data : (data.items || data.laptops || []);
            if (list.length >= 2) {
                selectedLaptopIds = [list[0].id, list[1].id];
                list.forEach(l => { laptopsById[String(l.id)] = l; });
            }
        } catch (err) {
            console.error('Failed to resolve laptops for battery compare:', err);
        }
        await loadLaptopDetails();
    }

    /** Fetch brand/model details for the two selected laptops (for display) */
    async function loadLaptopDetails() {
        await Promise.all(selectedLaptopIds.map(async (id) => {
            if (laptopsById[String(id)]) return;
            try {
                const lap = await apiCall(`/api/laptops/${id}`);
                if (lap) laptopsById[String(id)] = lap;
            } catch (_) { /* non-fatal */ }
        }));
    }

    function laptopLabel(id, fallback) {
        const lap = laptopsById[String(id)];
        return lap ? `${lap.brand || ''} ${lap.model || ''}`.trim() : fallback;
    }

    // ─── Fetch & Render Battery Comparison ───────────────────────────
    async function compareBattery(workload) {
        if (selectedLaptopIds.length < 2) {
            Toast.warning('Please select 2 laptops on the comparison page first.');
            return;
        }

        currentWorkload = workload || currentWorkload;
        Loading.show('Running battery workload simulation...');

        try {
            const data = await apiCall('/api/battery/compare', 'POST', {
                laptop_id_a: selectedLaptopIds[0],
                laptop_id_b: selectedLaptopIds[1],
                workload: currentWorkload
            });

            renderWarning(data);
            renderTestConditions(data);
            renderBatteryResults(data);
        } catch (err) {
            Toast.error(err.message || 'Failed to load battery comparison.');
            console.error('Battery compare error:', err);
        } finally {
            Loading.hide();
        }
    }

    // ─── Comparability Warning ───────────────────────────────────────
    function renderWarning(data) {
        const warningEl = qs('#battery-comparability-warning') || qs('#battery-warning') || qs('.battery-warning');
        const warningText = qs('#battery-warning-text');
        if (!warningEl) return;

        const isComparable = data.comparable !== false && !data.warning;
        if (isComparable) {
            warningEl.classList.add('hidden');
        } else {
            warningEl.classList.remove('hidden');
            if (warningText) {
                warningText.textContent = data.warning ||
                    'These two laptops were tested under different screen brightness or workload settings. Compare with caution.';
            }
        }
    }

    // ─── Battery Results (fill visuals + labels) ────────────────────
    function renderBatteryResults(data) {
        const slots = [
            { suffix: 'a', stats: data.laptop_a, id: selectedLaptopIds[0], fallback: 'Contender A' },
            { suffix: 'b', stats: data.laptop_b, id: selectedLaptopIds[1], fallback: 'Contender B' },
        ];

        slots.forEach(slot => {
            const stats = slot.stats || {};

            // Names / brand badges
            const nameEl = qs(`#battery-${slot.suffix}-name`);
            const brandEl = qs(`#battery-${slot.suffix}-brand`);
            if (nameEl) nameEl.textContent = laptopLabel(slot.id, slot.fallback);
            if (brandEl) {
                const lap = laptopsById[String(slot.id)];
                brandEl.textContent = lap ? (lap.brand || 'Laptop') : (slot.suffix === 'a' ? 'Laptop A' : 'Laptop B');
            }

            // Remaining percentage (fall back to 100 if unknown)
            const remaining = stats.avg_remaining_pct != null
                ? Math.max(0, Math.min(100, Number(stats.avg_remaining_pct)))
                : null;

            const pctEl = qs(`#battery-${slot.suffix}-pct`);
            const fillEl = qs(`#battery-${slot.suffix}-fill`);

            if (pctEl) {
                const target = remaining != null ? Math.round(remaining) : 100;
                animateCounter(pctEl, 100, target, 1200, v => `${v}%`);
            }
            if (fillEl) {
                fillEl.classList.remove('low', 'medium');
                const target = remaining != null ? remaining : 100;
                if (target <= 30) fillEl.classList.add('low');
                else if (target <= 60) fillEl.classList.add('medium');
                // Animate height from 100% down to target
                fillEl.style.height = '100%';
                requestAnimationFrame(() => {
                    setTimeout(() => { fillEl.style.height = `${target}%`; }, 250);
                });
            }

            // Duration / run info
            const durEl = qs(`#battery-${slot.suffix}-duration`);
            if (durEl) {
                const parts = [];
                if (stats.avg_duration_minutes != null) parts.push(`Avg runtime: ${stats.avg_duration_minutes} min`);
                if (stats.avg_consumed_pct != null) parts.push(`Consumed: ${stats.avg_consumed_pct}%`);
                if (stats.run_count) parts.push(`${stats.run_count} run${stats.run_count > 1 ? 's' : ''}`);
                durEl.textContent = parts.length ? parts.join(' • ') : 'Estimated Runtime: — hrs';
            }
        });

        // Winner highlight
        const winner = data.winner;
        ['a', 'b'].forEach(sfx => {
            const card = qs(`#battery-card-${sfx}`);
            if (!card) return;
            card.classList.remove('glow-effect', 'battery-winner');
        });
        if (winner && winner !== 'tie') {
            const winnerSfx = String(winner) === String(selectedLaptopIds[0]) ? 'a'
                : String(winner) === String(selectedLaptopIds[1]) ? 'b' : null;
            if (winnerSfx) {
                const card = qs(`#battery-card-${winnerSfx}`);
                if (card) card.classList.add('glow-effect', 'battery-winner');
            }
        }
    }

    // ─── Test Conditions Disclosure ──────────────────────────────────
    function renderTestConditions(data) {
        const body = qs('#battery-test-conditions');
        if (!body) return;

        const parts = [`Workload: <strong>${currentWorkload.replace(/_/g, ' ')}</strong>`];
        if (data.comparison_basis === 'remaining_battery_pct') {
            parts.push('Compared on average <strong>remaining battery %</strong> after identical test runs.');
        } else if (data.comparison_basis === 'duration_minutes') {
            parts.push('Compared on average <strong>runtime duration</strong>.');
        }
        if (Array.isArray(data.comparable_workloads) && data.comparable_workloads.length) {
            parts.push(`Shared workloads: <strong>${data.comparable_workloads.join(', ')}</strong>`);
        }
        if (data.workload_note) {
            parts.push(`<span class="text-warning">${data.workload_note}</span>`);
        }
        parts.push('Standardized 150-nit display brightness, Wi-Fi connected, Windows Balanced power mode.');
        body.innerHTML = parts.join(' ');
    }

    // ─── Workload Selector ───────────────────────────────────────────
    function initWorkloadSelector() {
        const tabs = qs('#workload-selector') || qs('.workload-selector') || qs('#workload-tabs');
        if (!tabs) return;

        tabs.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-workload]');
            if (!tab) return;

            qsa('[data-workload]', tabs).forEach(t => {
                t.classList.remove('active', 'workload-tab--active');
                t.setAttribute('aria-checked', 'false');
            });
            tab.classList.add('active');
            tab.setAttribute('aria-checked', 'true');

            compareBattery(tab.dataset.workload);
        });
    }

    // ─── Next Button ─────────────────────────────────────────────────
    function initNextButton() {
        const nextBtn = qs('#continue-to-recommendations-btn') || qs('#battery-next-btn') || qs('.battery-next-btn');
        if (!nextBtn) return;

        nextBtn.addEventListener('click', () => Nav.goTo('/recommendations'));
    }

    // ─── Init ────────────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', async () => {
        initWorkloadSelector();
        initNextButton();

        // Use the workload of the button marked active in the template
        const activeBtn = qs('#workload-selector [data-workload].active') || qs('#workload-selector [data-workload]');
        if (activeBtn && activeBtn.dataset.workload) currentWorkload = activeBtn.dataset.workload;

        await resolveLaptopIds();
        await compareBattery(currentWorkload);
    });

})();
