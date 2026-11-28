/**
 * profile.js — Profile & Preferences for Intel AI PC Arena
 *
 * Features: profile card selection, budget range slider, priority ranking,
 * session persistence, and transition animations.
 */

(function () {
    'use strict';

    const { apiCall, Session, Nav, Toast, Loading, formatCurrency, qs, qsa } = window.Arena;

    // State
    let selectedProfile = null;
    let budgetMin = 50000;
    let budgetMax = 200000;
    let priorities = ['AI Capability', 'Performance', 'Battery Life', 'Budget Fit'];

    // ─── Profile Card Selection ──────────────────────────────────────
    function initProfileCards() {
        const cards = qsa('.profile-card');
        if (!cards.length) return;

        cards.forEach(card => {
            card.addEventListener('click', () => {
                // Deselect all
                cards.forEach(c => {
                    c.classList.remove('selected', 'profile-card--selected', 'glow-effect');
                    c.setAttribute('aria-checked', 'false');
                });

                // Select clicked
                card.classList.add('selected', 'profile-card--selected', 'glow-effect');
                card.setAttribute('aria-checked', 'true');
                selectedProfile = card.dataset.profile;

                // Update hidden input if exists
                const hiddenInput = qs('#selected-profile');
                if (hiddenInput) hiddenInput.value = selectedProfile;

                // Enable continue button
                const nextBtn = qs('#profile-continue-btn') || qs('#profile-next-btn') || qs('.profile-next-btn');
                if (nextBtn) {
                    nextBtn.disabled = false;
                    nextBtn.classList.remove('btn--disabled');
                }
            });
        });
    }

    // ─── Budget Range Slider (Single/Dual Handle) ───────────────────────────
    function initBudgetSlider() {
        const slider = qs('#budget-slider');
        const display = qs('#budget-display');
        const minSlider = qs('#budget-min-slider');
        const maxSlider = qs('#budget-max-slider');
        const minDisplay = qs('#budget-min-display');
        const maxDisplay = qs('#budget-max-display');
        const rangeTrack = qs('.budget-range-track');

        if (slider) {
            slider.addEventListener('input', () => {
                budgetMax = parseInt(slider.value, 10);
                if (display) display.textContent = formatCurrency(budgetMax);
            });
            budgetMax = parseInt(slider.value, 10) || 100000;
        }

        if (!minSlider || !maxSlider) return;

        const SLIDER_MIN = parseInt(minSlider.min, 10) || 30000;
        const SLIDER_MAX = parseInt(maxSlider.max, 10) || 300000;
        const STEP = parseInt(minSlider.step, 10) || 5000;

        function updateSlider() {
            budgetMin = parseInt(minSlider.value, 10);
            budgetMax = parseInt(maxSlider.value, 10);

            // Prevent overlap
            if (budgetMin > budgetMax - STEP) {
                budgetMin = budgetMax - STEP;
                minSlider.value = budgetMin;
            }

            // Update displays
            if (minDisplay) minDisplay.textContent = formatCurrency(budgetMin);
            if (maxDisplay) maxDisplay.textContent = formatCurrency(budgetMax);

            // Update track fill
            if (rangeTrack) {
                const minPct = ((budgetMin - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
                const maxPct = ((budgetMax - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
                rangeTrack.style.setProperty('--range-left', `${minPct}%`);
                rangeTrack.style.setProperty('--range-right', `${100 - maxPct}%`);
            }
        }

        minSlider.addEventListener('input', () => {
            if (parseInt(minSlider.value, 10) >= parseInt(maxSlider.value, 10)) {
                minSlider.value = parseInt(maxSlider.value, 10) - STEP;
            }
            updateSlider();
        });

        maxSlider.addEventListener('input', () => {
            if (parseInt(maxSlider.value, 10) <= parseInt(minSlider.value, 10)) {
                maxSlider.value = parseInt(minSlider.value, 10) + STEP;
            }
            updateSlider();
        });

        // Initial update
        updateSlider();
    }

    // ─── Priority Ranking System ─────────────────────────────────────
    function initPriorityRanking() {
        const container = qs('#priority-list') || qs('.priority-list');
        if (!container) return;

        const items = qsa('.priority-item', container);
        if (!items.length) return;

        // Make items draggable
        let dragItem = null;
        let dragOverItem = null;

        items.forEach(item => {
            item.setAttribute('draggable', 'true');

            item.addEventListener('dragstart', (e) => {
                dragItem = item;
                item.classList.add('priority-item--dragging');
                e.dataTransfer.effectAllowed = 'move';
            });

            item.addEventListener('dragend', () => {
                item.classList.remove('priority-item--dragging');
                dragItem = null;
                updatePriorityNumbers();
            });

            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const rect = item.getBoundingClientRect();
                const midY = rect.top + rect.height / 2;

                if (e.clientY < midY) {
                    item.classList.add('priority-item--drag-above');
                    item.classList.remove('priority-item--drag-below');
                } else {
                    item.classList.add('priority-item--drag-below');
                    item.classList.remove('priority-item--drag-above');
                }
                dragOverItem = item;
            });

            item.addEventListener('dragleave', () => {
                item.classList.remove('priority-item--drag-above', 'priority-item--drag-below');
            });

            item.addEventListener('drop', (e) => {
                e.preventDefault();
                item.classList.remove('priority-item--drag-above', 'priority-item--drag-below');

                if (dragItem && dragItem !== item) {
                    const rect = item.getBoundingClientRect();
                    const midY = rect.top + rect.height / 2;

                    if (e.clientY < midY) {
                        container.insertBefore(dragItem, item);
                    } else {
                        container.insertBefore(dragItem, item.nextSibling);
                    }
                }
                updatePriorityNumbers();
            });
        });

        // Also support click-based rank buttons
        container.addEventListener('click', (e) => {
            const upBtn = e.target.closest('.priority-up, .priority-move-btn[data-move="up"]');
            const downBtn = e.target.closest('.priority-down, .priority-move-btn[data-move="down"]');

            if (upBtn) {
                const item = upBtn.closest('.priority-item');
                const prev = item.previousElementSibling;
                if (prev && prev.classList.contains('priority-item')) {
                    container.insertBefore(item, prev);
                    item.classList.add('priority-item--moved');
                    setTimeout(() => item.classList.remove('priority-item--moved'), 300);
                    updatePriorityNumbers();
                }
            }

            if (downBtn) {
                const item = downBtn.closest('.priority-item');
                const next = item.nextElementSibling;
                if (next && next.classList.contains('priority-item')) {
                    container.insertBefore(next, item);
                    item.classList.add('priority-item--moved');
                    setTimeout(() => item.classList.remove('priority-item--moved'), 300);
                    updatePriorityNumbers();
                }
            }
        });

        updatePriorityNumbers();
    }

    /** Update rank numbers on priority items */
    function updatePriorityNumbers() {
        const container = qs('#priority-list') || qs('.priority-list');
        if (!container) return;

        const items = qsa('.priority-item', container);
        priorities = [];

        items.forEach((item, index) => {
            const rankNum = qs('.priority-rank, [data-rank-badge]', item);
            if (rankNum) rankNum.textContent = index + 1;
            priorities.push(item.dataset.priority || item.textContent.trim());
        });
    }

    // ─── Save & Navigate ─────────────────────────────────────────────
    function initSaveButton() {
        const nextBtn = qs('#profile-continue-btn') || qs('.profile-next-btn');
        if (!nextBtn) return;

        nextBtn.addEventListener('click', async (e) => {
            e.preventDefault();

            // Validation
            if (!selectedProfile) {
                Toast.warning('Please select a profile to continue.');
                const cards = qs('.profile-cards') || qs('#profile-cards');
                if (cards) {
                    cards.classList.add('shake');
                    setTimeout(() => cards.classList.remove('shake'), 500);
                }
                return;
            }

            if (!Session.exists()) {
                Toast.error('Session expired. Redirecting...');
                setTimeout(() => Nav.goTo('/'), 1500);
                return;
            }

            nextBtn.disabled = true;
            Loading.show('Saving your preferences...');

            try {
                await Session.update({
                    profile: selectedProfile,
                    budget_min: budgetMin,
                    budget_max: budgetMax,
                    priorities: priorities,
                });

                Toast.success('Profile saved!');
                await window.Arena.sleep(400);
                Nav.goTo('/laptops');
            } catch (err) {
                Toast.error('Failed to save profile. Please try again.');
                console.error('Profile save error:', err);
                nextBtn.disabled = false;
                Loading.hide();
            }
        });
    }

    // ─── Load Existing Session Data ──────────────────────────────────
    async function loadExistingData() {
        if (!Session.exists()) return;

        try {
            const data = await Session.getData();
            if (!data) return;

            // Restore profile selection
            if (data.profile) {
                const card = qs(`.profile-card[data-profile="${data.profile}"]`);
                if (card) {
                    card.classList.add('selected', 'profile-card--selected', 'glow-effect');
                    card.setAttribute('aria-checked', 'true');
                    selectedProfile = data.profile;

                    const nextBtn = qs('#profile-continue-btn') || qs('#profile-next-btn') || qs('.profile-next-btn');
                    if (nextBtn) {
                        nextBtn.disabled = false;
                        nextBtn.classList.remove('btn--disabled');
                    }
                }
            }

            // Restore budget
            if (data.budget_min) {
                budgetMin = data.budget_min;
                const minSlider = qs('#budget-min-slider');
                if (minSlider) minSlider.value = budgetMin;
            }
            if (data.budget_max) {
                budgetMax = data.budget_max;
                const singleSlider = qs('#budget-slider');
                if (singleSlider) {
                    singleSlider.value = budgetMax;
                    singleSlider.dispatchEvent(new Event('input'));
                }
                const maxSlider = qs('#budget-max-slider');
                if (maxSlider) maxSlider.value = budgetMax;
            }

            // Trigger slider update
            const minSlider = qs('#budget-min-slider');
            if (minSlider) minSlider.dispatchEvent(new Event('input'));
        } catch (err) {
            console.warn('Could not load existing session data:', err);
        }
    }

    // ─── Entrance Animations ─────────────────────────────────────────
    function initAnimations() {
        const sections = qsa('.profile-section');
        sections.forEach((section, idx) => {
            setTimeout(() => {
                section.classList.add('profile-section--visible');
            }, 200 + idx * 200);
        });
    }

    // ─── Init ────────────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', () => {
        // Check for active session
        if (!Session.exists()) {
            Toast.info('Please start from the landing page.');
            setTimeout(() => Nav.goTo('/'), 1500);
            return;
        }

        initProfileCards();
        initBudgetSlider();
        initPriorityRanking();
        initSaveButton();
        initAnimations();
        loadExistingData();
    });

})();
