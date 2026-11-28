/**
 * comparison.js — Fighter Selection (/laptops) & Fullscreen 2D Battle Arena Controller
 *
 * Features:
 * - /laptops: fetch & filter contenders, max-2 selection, automatically launches
 *   the 2D Battle Arena in Fullscreen mode inside #arena-fullscreen-overlay.
 * - /compare: loads battle simulation directly into full-viewport Arena mode.
 * - Optional Spec Comparison Sheet stays hidden unless explicitly toggled open.
 * - Navigates onward to /battery (Battery Showdown).
 */

(function () {
    'use strict';

    const { apiCall, Session, Nav, Toast, Loading, formatCurrency, debounce, qs, qsa } = window.Arena;

    // ─── State ───────────────────────────────────────────────────────
    const STORAGE_KEY = 'arena_selected_laptops';
    let allLaptops = [];
    let filteredLaptops = [];
    let fighterSlots = [null, null]; // [player1Id, player2Id]
    let activeSlot = 0;              // 0 => Player 1, 1 => Player 2
    let selectedIds = [];
    let currentSpeed = 1;
    let matchTimerInterval = null;
    let arenaControlsBound = false;
    let arenaRewardGranted = false;
    const MAX_SELECT = 2;

    function syncSelectedIdsFromSlots() {
        selectedIds = fighterSlots.filter(Boolean);
    }

    function getSlotForLaptop(id) {
        const sid = String(id);
        if (fighterSlots[0] === sid) return 0;
        if (fighterSlots[1] === sid) return 1;
        return -1;
    }

    // ─── Fullscreen Helpers ──────────────────────────────────────────
    function getArenaOverlay() {
        return qs('#arena-fullscreen-overlay') || qs('#comparison-page');
    }

    function isNativeFullscreen() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function requestArenaFullscreen(el) {
        if (!el || isNativeFullscreen()) return;
        try {
            const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
            if (req) {
                const promise = req.call(el);
                if (promise && typeof promise.catch === 'function') {
                    promise.catch(() => { /* fallback CSS full-viewport overlay remains active */ });
                }
            }
        } catch (_) { /* CSS full-viewport overlay remains active */ }
    }

    function exitArenaFullscreen() {
        if (!isNativeFullscreen()) return;
        try {
            const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
            if (exit) {
                const promise = exit.call(document);
                if (promise && typeof promise.catch === 'function') {
                    promise.catch(() => {});
                }
            }
        } catch (_) { /* ignore */ }
    }

    function syncFullscreenButton() {
        const btn = qs('#arena-fullscreen-btn');
        if (!btn) return;
        const active = isNativeFullscreen();
        btn.setAttribute('aria-pressed', String(active));
        btn.innerHTML = active
            ? '<i class="fas fa-compress" aria-hidden="true"></i><span>Exit Fullscreen</span>'
            : '<i class="fas fa-expand" aria-hidden="true"></i><span>Fullscreen</span>';
    }

    // ─── /laptops: Fetch & Filter Contenders ─────────────────────────
    async function fetchLaptops() {
        const grid = qs('#laptops-grid') || qs('#laptop-grid') || qs('.laptop-grid');
        if (grid) grid.classList.add('is-loading');

        try {
            const params = buildFilterParams();
            const query = params ? `?${params}` : '';
            const data = await apiCall(`/api/laptops${query}`);
            allLaptops = Array.isArray(data) ? data : (data.items || data.laptops || []);
            filteredLaptops = [...allLaptops];

            populateBrandFilter(allLaptops);
            renderLaptopGrid(filteredLaptops);
        } catch (err) {
            Toast.error('Failed to load laptops. Please refresh.');
            console.error('Fetch laptops error:', err);
        } finally {
            if (grid) grid.classList.remove('is-loading');
        }
    }

    function buildFilterParams() {
        const params = new URLSearchParams();
        const brandEl = qs('#filter-brand');
        const npuEl = qs('#filter-npu');
        const minPriceEl = qs('#filter-min-price');
        const maxPriceEl = qs('#filter-max-price');

        if (brandEl && brandEl.value) params.set('brand', brandEl.value);
        if (npuEl && npuEl.checked) params.set('has_npu', 'true');
        if (minPriceEl && minPriceEl.value) params.set('min_price', minPriceEl.value);
        if (maxPriceEl && maxPriceEl.value) params.set('max_price', maxPriceEl.value);

        return params.toString();
    }

    function populateBrandFilter(laptops) {
        const brandEl = qs('#filter-brand');
        if (!brandEl || brandEl.dataset.populated === 'true') return;

        const brands = [...new Set(laptops.map(l => l.brand).filter(Boolean))].sort();
        brands.forEach(brand => {
            if (!qs(`option[value="${brand}"]`, brandEl)) {
                const opt = document.createElement('option');
                opt.value = brand;
                opt.textContent = brand;
                brandEl.appendChild(opt);
            }
        });
        brandEl.dataset.populated = 'true';
    }

    function renderLaptopGrid(laptops) {
        const grid = qs('#laptops-grid') || qs('#laptop-grid') || qs('.laptop-grid');
        if (!grid) return;

        grid.innerHTML = '';

        const emptyState = qs('#laptops-empty-state');
        if (!laptops.length) {
            if (emptyState) emptyState.classList.remove('hidden');
            updateSelectionUI();
            return;
        }
        if (emptyState) emptyState.classList.add('hidden');

        laptops.forEach((laptop, index) => {
            const slotIdx = getSlotForLaptop(laptop.id);
            const isSelected = slotIdx !== -1;
            const slotClass = slotIdx === 0 ? 'selected laptop-card--selected laptop-card--p1'
                : (slotIdx === 1 ? 'selected laptop-card--selected laptop-card--p2' : '');
            const card = document.createElement('div');
            card.className = `laptop-card card-animate ${slotClass}`;
            card.dataset.id = laptop.id;
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.setAttribute('aria-pressed', String(isSelected));

            const npuBadge = laptop.has_npu
                ? `<span class="badge badge-npu">AI PC • ${laptop.npu_tops ? laptop.npu_tops + ' TOPS' : 'NPU'}</span>`
                : `<span class="badge badge-secondary">Standard PC</span>`;

            const badgeLabel = slotIdx === 0 ? 'Player 1' : (slotIdx === 1 ? 'Player 2' : 'Ready');
            const actionLabel = slotIdx === 0
                ? 'Player 1 ✓'
                : (slotIdx === 1 ? 'Player 2 ✓' : `Set as Player ${activeSlot + 1}`);

            card.innerHTML = `
                <div class="laptop-thumb">
                    <i class="fas fa-laptop" aria-hidden="true"></i>
                    ${laptop.image_url ? `<img src="${laptop.image_url}" alt="${laptop.model || 'Laptop'}" loading="lazy" class="laptop-thumb__img" onerror="this.remove()">` : ''}
                    <span class="laptop-select-badge"><i class="fas fa-check" aria-hidden="true"></i> ${badgeLabel}</span>
                </div>
                <div class="laptop-card__body">
                    <div class="laptop-card__header">
                        <span class="laptop-card__brand">${laptop.brand || ''}</span>
                        ${npuBadge}
                    </div>
                    <h3 class="laptop-card__model">${laptop.model || 'Unknown Model'}</h3>
                    <p class="laptop-card__processor">${laptop.processor || ''}</p>
                    <div class="laptop-card__specs">
                        <span class="spec-chip">${laptop.ram_gb ? laptop.ram_gb + 'GB RAM' : ''}</span>
                        <span class="spec-chip">${laptop.storage || ''}</span>
                        <span class="spec-chip">${laptop.battery_wh ? laptop.battery_wh + 'Wh' : ''}</span>
                    </div>
                </div>
                <div class="laptop-card__actions">
                    <span class="laptop-card__price">${formatCurrency(Number(laptop.price) || 0)}</span>
                    <span class="laptop-card__select-indicator">${actionLabel}</span>
                </div>
            `;

            grid.appendChild(card);

            setTimeout(() => {
                card.classList.add('card-animate--visible');
            }, index * 50);
        });

        updateSelectionUI();
    }

    function resetFilters() {
        const brandEl = qs('#filter-brand');
        const npuEl = qs('#filter-npu');
        const minPriceEl = qs('#filter-min-price');
        const maxPriceEl = qs('#filter-max-price');

        if (brandEl) brandEl.value = '';
        if (npuEl) npuEl.checked = false;
        if (minPriceEl) minPriceEl.value = '';
        if (maxPriceEl) maxPriceEl.value = maxPriceEl.max || '250000';
        const priceLabel = qs('#filter-price-label');
        if (priceLabel && maxPriceEl) priceLabel.textContent = formatCurrency(Number(maxPriceEl.value) || 250000);
        applyClientFilters();
    }

    function applyClientFilters() {
        const brandEl = qs('#filter-brand');
        const npuEl = qs('#filter-npu');
        const minPriceEl = qs('#filter-min-price');
        const maxPriceEl = qs('#filter-max-price');

        const brand = brandEl ? brandEl.value.toLowerCase() : '';
        const onlyNpu = npuEl ? npuEl.checked : false;
        const minPrice = minPriceEl && minPriceEl.value ? Number(minPriceEl.value) : 0;
        const maxPrice = maxPriceEl && maxPriceEl.value ? Number(maxPriceEl.value) : Infinity;

        filteredLaptops = allLaptops.filter(laptop => {
            if (brand && (laptop.brand || '').toLowerCase() !== brand) return false;
            if (onlyNpu && !laptop.has_npu) return false;
            const price = Number(laptop.price) || 0;
            if (price < minPrice || price > maxPrice) return false;
            return true;
        });

        const grid = qs('#laptops-grid') || qs('#laptop-grid') || qs('.laptop-grid');
        if (grid) {
            grid.classList.add('grid-filtering');
            setTimeout(() => {
                renderLaptopGrid(filteredLaptops);
                grid.classList.remove('grid-filtering');
            }, 180);
        } else {
            renderLaptopGrid(filteredLaptops);
        }
    }

    function initFilters() {
        const debouncedFilter = debounce(applyClientFilters, 250);
        const brandEl = qs('#filter-brand');
        const npuEl = qs('#filter-npu');
        const minPriceEl = qs('#filter-min-price');
        const maxPriceEl = qs('#filter-max-price');
        const resetBtn = qs('#reset-filters-btn') || qs('#filter-reset-btn');
        const emptyResetBtn = qs('#empty-reset-btn');

        if (brandEl) brandEl.addEventListener('change', applyClientFilters);
        if (npuEl) npuEl.addEventListener('change', applyClientFilters);
        if (minPriceEl) minPriceEl.addEventListener('input', debouncedFilter);
        if (maxPriceEl) {
            maxPriceEl.addEventListener('input', debouncedFilter);
            maxPriceEl.addEventListener('input', () => {
                const priceLabel = qs('#filter-price-label');
                if (priceLabel) priceLabel.textContent = formatCurrency(Number(maxPriceEl.value) || 0);
            });
        }
        if (resetBtn) resetBtn.addEventListener('click', resetFilters);
        if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetFilters);
    }

    // ─── Card & Slot Selection (Auto-Swap for Player 1 / Player 2) ─
    function initCardSelection() {
        const slotsBar = qs('#fighter-slots-bar');
        if (slotsBar) {
            slotsBar.addEventListener('click', (e) => {
                const slotBtn = e.target.closest('.fighter-slot-card');
                if (!slotBtn) return;
                const slotNum = Number(slotBtn.dataset.slot);
                if (slotNum === 0 || slotNum === 1) {
                    activeSlot = slotNum;
                    updateSelectionUI();
                }
            });
        }

        const grid = qs('#laptops-grid') || qs('#laptop-grid') || qs('.laptop-grid');
        if (!grid) return;

        grid.addEventListener('click', (e) => {
            const card = e.target.closest('.laptop-card');
            if (!card) return;

            const id = String(card.dataset.id);
            const existingSlot = getSlotForLaptop(id);

            if (existingSlot === activeSlot) {
                // Clicking the fighter already in the active slot clears that slot
                fighterSlots[activeSlot] = null;
            } else if (existingSlot !== -1) {
                // Laptop is in the other slot: swap Player 1 <-> Player 2 cleanly
                const otherSlot = activeSlot === 0 ? 1 : 0;
                const prevActiveId = fighterSlots[activeSlot];
                fighterSlots[activeSlot] = id;
                fighterSlots[otherSlot] = prevActiveId;
                activeSlot = otherSlot;
            } else {
                // Assign new laptop directly into the active slot (auto-replacing if already filled)
                fighterSlots[activeSlot] = id;
                if (!fighterSlots[0]) {
                    activeSlot = 0;
                } else if (!fighterSlots[1]) {
                    activeSlot = 1;
                } else {
                    // Both slots filled: alternate so next click smoothly swaps the other contender
                    activeSlot = activeSlot === 0 ? 1 : 0;
                }
            }

            syncSelectedIdsFromSlots();
            updateSelectionUI();
        });

        grid.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const card = e.target.closest('.laptop-card');
            if (!card) return;
            e.preventDefault();
            card.click();
        });
    }

    function updateSelectionUI() {
        syncSelectedIdsFromSlots();

        // Sync rendered laptop cards in place
        qsa('.laptop-card').forEach(card => {
            const slotIdx = getSlotForLaptop(card.dataset.id);
            const isSelected = slotIdx !== -1;
            card.classList.toggle('selected', isSelected);
            card.classList.toggle('laptop-card--selected', isSelected);
            card.classList.toggle('laptop-card--p1', slotIdx === 0);
            card.classList.toggle('laptop-card--p2', slotIdx === 1);
            card.setAttribute('aria-pressed', String(isSelected));

            const badge = qs('.laptop-select-badge', card);
            if (badge) {
                const label = slotIdx === 0 ? 'Player 1' : (slotIdx === 1 ? 'Player 2' : 'Ready');
                badge.innerHTML = `<i class="fas fa-check" aria-hidden="true"></i> ${label}`;
            }

            const indicator = qs('.laptop-card__select-indicator', card);
            if (indicator) {
                indicator.textContent = slotIdx === 0
                    ? 'Player 1 ✓'
                    : (slotIdx === 1 ? 'Player 2 ✓' : `Set as Player ${activeSlot + 1}`);
            }
        });

        // Sync Player 1 & Player 2 slot cards
        [0, 1].forEach(slotIdx => {
            const slotNum = slotIdx + 1;
            const slotCard = qs(`#slot-card-p${slotNum}`);
            const statusEl = qs(`#slot-p${slotNum}-status`);
            const nameEl = qs(`#slot-p${slotNum}-name`);
            const metaEl = qs(`#slot-p${slotNum}-meta`);
            const lapId = fighterSlots[slotIdx];
            const lap = lapId ? allLaptops.find(l => String(l.id) === String(lapId)) : null;

            if (slotCard) {
                const isActive = activeSlot === slotIdx;
                slotCard.classList.toggle('fighter-slot-card--active', isActive);
                slotCard.setAttribute('aria-pressed', String(isActive));
            }
            if (statusEl) {
                statusEl.textContent = activeSlot === slotIdx
                    ? (lap ? 'Click card to swap' : 'Selecting next…')
                    : (lap ? 'Locked in' : 'Click to target');
            }
            if (nameEl) {
                nameEl.textContent = lap ? `${lap.brand} ${lap.model}` : 'Choose a laptop below';
            }
            if (metaEl) {
                metaEl.textContent = lap
                    ? `${lap.processor || ''} • ${formatCurrency(Number(lap.price) || 0)}`
                    : `Click any contender to assign Player ${slotNum}`;
            }
        });

        const countEl = qs('#selected-count-display') || qs('#selected-count');
        const compareBtn = qs('#compare-selected-btn') || qs('#compare-btn') || qs('.compare-btn');
        const preview = qs('#selected-laptops-preview');

        if (countEl) {
            countEl.textContent = `${selectedIds.length} / ${MAX_SELECT}`;
            countEl.dataset.selectedCount = String(selectedIds.length);
        }

        if (preview) {
            const l1 = fighterSlots[0] ? allLaptops.find(l => String(l.id) === String(fighterSlots[0])) : null;
            const l2 = fighterSlots[1] ? allLaptops.find(l => String(l.id) === String(fighterSlots[1])) : null;
            if (!l1 && !l2) {
                preview.innerHTML = `<span class="text-sm text-secondary">Picking for <strong class="text-white">Player ${activeSlot + 1}</strong> — click any laptop above.</span>`;
            } else {
                const p1Badge = `<span class="badge badge-accent">P1: ${l1 ? `${l1.brand} ${l1.model}` : 'Empty'}</span>`;
                const p2Badge = `<span class="badge badge-npu">P2: ${l2 ? `${l2.brand} ${l2.model}` : 'Empty'}</span>`;
                const hint = `<span class="text-xs text-muted">Next click updates Player ${activeSlot + 1}</span>`;
                preview.innerHTML = `${p1Badge}<span class="text-muted fw-bold">VS</span>${p2Badge}${hint}`;
            }
        }

        if (compareBtn) {
            const ready = selectedIds.length === MAX_SELECT;
            compareBtn.disabled = !ready;
            compareBtn.classList.toggle('btn--disabled', !ready);
            compareBtn.classList.toggle('btn--ready', ready);
        }
    }

    // ─── Enter Battle Arena Action (Launches Fullscreen Immediately) ─
    function initEnterArenaAction() {
        const enterBtn = qs('#compare-selected-btn') || qs('.compare-btn');
        if (!enterBtn) return;

        enterBtn.addEventListener('click', async () => {
            if (selectedIds.length !== MAX_SELECT) {
                Toast.warning('Please select exactly 2 fighters first.');
                return;
            }

            const overlay = getArenaOverlay();
            if (!overlay) {
                Nav.goTo('/compare');
                return;
            }

            // Open full-viewport overlay & request native OS fullscreen
            // synchronously inside the click gesture so browsers allow it.
            overlay.classList.remove('hidden');
            document.body.classList.add('arena-scroll-lock');
            requestArenaFullscreen(overlay);
            enterBtn.disabled = true;

            try {
                sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selectedIds));
                if (Session.exists()) {
                    Session.update({ selected_laptops: selectedIds }).catch(() => {});
                }

                await startArenaBattleFromSelection();
            } finally {
                enterBtn.disabled = selectedIds.length !== MAX_SELECT;
            }
        });
    }

    function closeInlineArenaOverlay() {
        const overlay = qs('#arena-fullscreen-overlay');
        if (window.ArenaBattle) window.ArenaBattle.destroy();
        stopRoundCountdown();
        exitArenaFullscreen();

        if (overlay && !overlay.classList.contains('arena-fullscreen-overlay--page')) {
            overlay.classList.add('hidden');
            document.body.classList.remove('arena-scroll-lock');
        } else {
            Nav.goTo('/laptops');
        }
    }

    // ─── Shared Arena Data Loader ────────────────────────────────────
    async function startArenaBattleFromSelection() {
        setText('#arena-commentary-text', 'Calibrating fighter stats from hardware specs…');
        const victoryCard = qs('#arena-victory-card');
        if (victoryCard) victoryCard.classList.add('hidden');

        // Ensure optional spec sheet always starts hidden when a match begins
        const panel = qs('#comparison-sheet-panel');
        if (panel) panel.classList.add('hidden');

        try {
            const result = await apiCall('/api/compare', 'POST', {
                laptop_id_a: selectedIds[0],
                laptop_id_b: selectedIds[1]
            });

            populateOptionalSpecSheet(result);
            bindArenaChromeOnce();

            if (result.battle && window.ArenaBattle) {
                initBattleArena(result.battle);
            } else {
                Toast.error('Battle simulation data unavailable.');
            }
        } catch (err) {
            Toast.error(err.message || 'Failed to load Battle Arena.');
            console.error('Arena load error:', err);
        }
    }

    // ─── /compare Direct Page Loader ─────────────────────────────────
    async function loadArenaPage() {
        if (selectedIds.length < 2) {
            Toast.warning('Select 2 contenders first — redirecting…');
            setTimeout(() => Nav.goTo('/laptops'), 1200);
            return;
        }

        const pageEl = getArenaOverlay();
        document.body.classList.add('arena-scroll-lock');
        if (pageEl) requestArenaFullscreen(pageEl);

        await startArenaBattleFromSelection();
    }

    function initBattleArena(battle) {
        arenaRewardGranted = false;
        populateFighterHud('a', battle.fighter_a);
        populateFighterHud('b', battle.fighter_b);
        renderAbilities('p1-abilities', battle.fighter_a, false);
        renderAbilities('p2-abilities', battle.fighter_b, true);

        const victoryCard = qs('#arena-victory-card');
        if (victoryCard) victoryCard.classList.add('hidden');

        bindArenaPlaybackControls();
        startRoundCountdown();

        window.ArenaBattle.start(battle, {
            onHpUpdate: (hpA, maxA, hyperA, hpB, maxB, hyperB) => {
                updateFighterBars('a', hpA, maxA, hyperA);
                updateFighterBars('b', hpB, maxB, hyperB);
            },
            onEvent: (ev) => {
                setText('#arena-commentary-text', ev.commentary || '');
                pulseAbilityChip(ev.attacker, ev.ability_slot);
            },
            onCallout: (text, mode) => {
                const el = qs('#arena-callout');
                if (!el) return;
                if (!text || mode === 'clear') {
                    el.classList.add('hidden');
                    el.classList.remove('callout-ko', 'callout-win', 'callout-fight');
                    return;
                }
                el.textContent = text;
                el.classList.remove('hidden', 'callout-ko', 'callout-win', 'callout-fight');
                if (mode === 'ko') el.classList.add('callout-ko');
                if (mode === 'win') el.classList.add('callout-win');
                if (mode === 'fight') el.classList.add('callout-fight');
            },
            onFinish: (finishedBattle) => {
                stopRoundCountdown();
                showVictoryBanner(finishedBattle);
                awardArenaScoreOnce(finishedBattle.winner_id);
            }
        });
    }

    async function awardArenaScoreOnce(winnerId) {
        if (arenaRewardGranted || !Session.exists()) return;
        arenaRewardGranted = true;
        try {
            const session = await Session.getData();
            const current = Number(session && session.total_score) || 0;
            await Session.update({
                total_score: current < 100 ? current + 100 : current,
                arena_winner: winnerId,
            });
        } catch (_) { /* non-fatal */ }
    }

    function populateFighterHud(slot, f) {
        if (!f) return;
        setText(`#hud-${slot}-brand`, f.brand || (slot === 'a' ? 'P1' : 'P2'));
        setText(`#hud-${slot}-class`, f.class_label || 'Fighter');
        setText(`#hud-${slot}-name`, `${f.brand || ''} ${f.model || ''}`.trim());
        setText(`#hud-${slot}-hp-text`, `${f.max_hp} / ${f.max_hp}`);
        setText(`#hud-${slot}-atk`, f.atk);
        setText(`#hud-${slot}-def`, f.defense);
        setText(`#hud-${slot}-spd`, f.speed);
        setText(`#hud-${slot}-ai`, f.has_npu ? `${Math.round(f.npu_tops || 0)} TOPS` : 'CPU');

        const synergyEl = qs(`#hud-${slot}-synergy`);
        if (synergyEl) {
            if (f.intel_synergy && f.intel_synergy.is_intel) {
                synergyEl.textContent = f.intel_synergy.trait_label || 'Intel Synergy';
                synergyEl.classList.remove('hidden');
            } else {
                synergyEl.classList.add('hidden');
            }
        }
        updateFighterBars(slot, f.max_hp, f.max_hp, 0);
    }

    function updateFighterBars(slot, hp, maxHp, hyperPct) {
        const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
        const fill = qs(`#hud-${slot}-hp-fill`);
        const trail = qs(`#hud-${slot}-hp-trail`);
        const bar = qs(`#hud-${slot}-hp-bar`);
        const hyper = qs(`#hud-${slot}-hyper-fill`);

        setText(`#hud-${slot}-hp-text`, `${Math.max(0, Math.round(hp))} / ${maxHp}`);

        if (fill) {
            fill.style.width = `${pct}%`;
            fill.classList.remove('hp-low', 'hp-medium');
            if (pct <= 25) fill.classList.add('hp-low');
            else if (pct <= 55) fill.classList.add('hp-medium');
        }
        if (trail) {
            setTimeout(() => { trail.style.width = `${pct}%`; }, 260);
        }
        if (bar) {
            bar.setAttribute('aria-valuenow', String(Math.round(pct)));
        }
        if (hyper) {
            hyper.style.width = `${Math.max(0, Math.min(100, hyperPct || 0))}%`;
        }
    }

    function renderAbilities(containerId, fighter, alignRight) {
        const container = qs(`#${containerId}`);
        if (!container || !fighter || !Array.isArray(fighter.abilities)) return;

        container.innerHTML = fighter.abilities.map(ab => `
            <div class="ability-chip ${alignRight ? 'ability-chip--right' : ''}" data-slot="${ab.slot}" title="${ab.detail || ''}">
                <span class="ability-chip__name">${ab.name}</span>
                <span class="ability-chip__detail">${ab.detail || ''}</span>
            </div>
        `).join('');
    }

    function pulseAbilityChip(attackerSlot, abilitySlot) {
        const trayId = attackerSlot === 'a' ? '#p1-abilities' : '#p2-abilities';
        const tray = qs(trayId);
        if (!tray) return;
        qsa('.ability-chip', tray).forEach(el => el.classList.remove('ability-chip--active'));
        const active = qs(`.ability-chip[data-slot="${abilitySlot}"]`, tray);
        if (active) {
            active.classList.add('ability-chip--active');
            setTimeout(() => active.classList.remove('ability-chip--active'), 900);
        }
    }

    function startRoundCountdown() {
        stopRoundCountdown();
        let seconds = 60;
        const timerEl = qs('#arena-round-timer');
        if (timerEl) timerEl.textContent = String(seconds);

        matchTimerInterval = setInterval(() => {
            seconds = Math.max(0, seconds - currentSpeed);
            if (timerEl) timerEl.textContent = String(seconds);
            if (seconds <= 0) stopRoundCountdown();
        }, 1000);
    }

    function stopRoundCountdown() {
        if (matchTimerInterval) {
            clearInterval(matchTimerInterval);
            matchTimerInterval = null;
        }
    }

    function bindArenaPlaybackControls() {
        const speedBtn = qs('#arena-speed-btn');
        const muteBtn = qs('#arena-mute-btn');
        const skipBtn = qs('#arena-skip-btn');
        const rematchBtn = qs('#arena-rematch-btn');
        const victoryRematchBtn = qs('#victory-rematch-btn');

        if (speedBtn) {
            speedBtn.onclick = () => {
                currentSpeed = currentSpeed === 1 ? 2 : 1;
                speedBtn.textContent = `${currentSpeed}x`;
                speedBtn.classList.toggle('is-active', currentSpeed === 2);
                window.ArenaBattle.setSpeed(currentSpeed);
            };
        }

        if (muteBtn) {
            muteBtn.onclick = () => {
                const muted = window.ArenaBattle.toggleMute();
                muteBtn.setAttribute('aria-pressed', String(muted));
                muteBtn.innerHTML = muted
                    ? '<i class="fas fa-volume-mute" aria-hidden="true"></i>'
                    : '<i class="fas fa-volume-up" aria-hidden="true"></i>';
            };
        }

        if (skipBtn) {
            skipBtn.onclick = () => window.ArenaBattle.skip();
        }

        const handleRematch = async () => {
            const victoryCard = qs('#arena-victory-card');
            if (victoryCard) victoryCard.classList.add('hidden');
            setText('#arena-commentary-text', 'Rematch initiated — generating new battle!');
            if (selectedIds.length === MAX_SELECT) {
                await startArenaBattleFromSelection();
            } else {
                startRoundCountdown();
                window.ArenaBattle.rematch();
            }
        };

        if (rematchBtn) rematchBtn.onclick = handleRematch;
        if (victoryRematchBtn) victoryRematchBtn.onclick = handleRematch;
    }

    function showVictoryBanner(battle) {
        const card = qs('#arena-victory-card');
        if (!card) return;

        const winner = battle.winner_slot === 'a' ? battle.fighter_a : battle.fighter_b;
        setText('#victory-winner-name', battle.winner_name || 'Arena Champion');
        setText(
            '#victory-subtitle',
            `Finished with ${battle.winner_hp_remaining} / ${winner.max_hp} HP remaining • Power Rating ${winner.power_rating}`
        );

        const list = qs('#victory-reasons-list');
        if (list) {
            const reasons = Array.isArray(battle.win_reasons) ? battle.win_reasons : [];
            list.innerHTML = reasons
                .map(r => `<li><i class="fas fa-check-circle text-success me-2" aria-hidden="true"></i>${r}</li>`)
                .join('');
        }

        card.classList.remove('hidden');
    }

    // ─── Chrome, Fullscreen Toggle & Optional Spec Sheet ─────────────
    function bindArenaChromeOnce() {
        if (arenaControlsBound) return;
        arenaControlsBound = true;

        const panel = qs('#comparison-sheet-panel');
        const toggleButtons = [qs('#toggle-spec-sheet-btn'), qs('#victory-spec-sheet-btn')].filter(Boolean);
        const closeBtn = qs('#close-spec-sheet-btn');
        const fsBtn = qs('#arena-fullscreen-btn');
        const swapBtn = qs('#change-laptops-btn');
        const nextBtn = qs('#continue-to-battery-btn');
        const skipLink = qs('#skip-to-battery-link');
        const eduLink = qs('#learn-npu-btn');

        const setSheetOpen = (open) => {
            if (!panel) return;
            panel.classList.toggle('hidden', !open);
            toggleButtons.forEach(btn => {
                btn.setAttribute('aria-expanded', String(open));
                const span = qs('span', btn);
                if (span) span.textContent = open ? 'Hide Spec Comparison Sheet' : 'View Spec Comparison Sheet';
            });
            if (open) {
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        };

        toggleButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                if (!panel) return;
                setSheetOpen(panel.classList.contains('hidden'));
            });
        });

        if (closeBtn) {
            closeBtn.addEventListener('click', () => setSheetOpen(false));
        }

        if (fsBtn) {
            fsBtn.addEventListener('click', () => {
                const overlay = getArenaOverlay();
                if (isNativeFullscreen()) {
                    exitArenaFullscreen();
                } else {
                    requestArenaFullscreen(overlay);
                }
            });
        }

        if (swapBtn) {
            swapBtn.addEventListener('click', () => closeInlineArenaOverlay());
        }

        const goNext = async (targetPath) => {
            exitArenaFullscreen();
            document.body.classList.remove('arena-scroll-lock');
            if (selectedIds.length === MAX_SELECT && Session.exists()) {
                try {
                    await Session.update({ selected_laptops: selectedIds });
                } catch (_) { /* continue anyway */ }
            }
            Nav.goTo(targetPath);
        };

        if (nextBtn) {
            nextBtn.addEventListener('click', () => goNext('/battery'));
        }
        if (skipLink) {
            skipLink.addEventListener('click', (e) => {
                e.preventDefault();
                goNext('/battery');
            });
        }
        if (eduLink) {
            eduLink.addEventListener('click', (e) => {
                e.preventDefault();
                goNext('/ai-education');
            });
        }

        document.addEventListener('fullscreenchange', syncFullscreenButton);
        document.addEventListener('webkitfullscreenchange', syncFullscreenButton);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && panel && !panel.classList.contains('hidden')) {
                setSheetOpen(false);
            }
        });
    }

    function populateOptionalSpecSheet(data) {
        const a = data.laptop_a || {};
        const b = data.laptop_b || {};
        const specs = data.specs || {};

        setText('#col-laptop-a', `${a.brand || ''} ${a.model || 'A'}`.trim());
        setText('#col-laptop-b', `${b.brand || ''} ${b.model || 'B'}`.trim());

        const rows = [
            ['processor', 'processor', v => v || '—', null],
            ['ram', 'ram_gb', v => v ? `${v} GB` : '—', true],
            ['storage', 'storage', v => v || '—', null],
            ['display', 'display', v => v || '—', null],
            ['graphics', 'graphics', v => v || '—', null],
            ['battery', 'battery_wh', v => v ? `${v} Wh` : '—', true],
            ['npu', 'has_npu', (v, tops) => v ? (tops ? `${tops} TOPS NPU` : 'Yes ✓') : 'No ✗', true],
            ['price', 'price', v => formatCurrency(Number(v) || 0), false],
        ];

        rows.forEach(([suffix, key, fmt, higherIsBetter]) => {
            const cellA = qs(`#spec-a-${suffix}`);
            const cellB = qs(`#spec-b-${suffix}`);
            const valA = specs[key] ? specs[key].laptop_a : null;
            const valB = specs[key] ? specs[key].laptop_b : null;
            const topsA = specs.npu_tops ? specs.npu_tops.laptop_a : null;
            const topsB = specs.npu_tops ? specs.npu_tops.laptop_b : null;

            if (cellA) cellA.textContent = key === 'npu' ? fmt(valA, topsA) : fmt(valA);
            if (cellB) cellB.textContent = key === 'npu' ? fmt(valB, topsB) : fmt(valB);

            if (higherIsBetter !== null && cellA && cellB) {
                cellA.classList.remove('spec-better', 'spec-worse');
                cellB.classList.remove('spec-better', 'spec-worse');
                const n1 = typeof valA === 'boolean' ? (valA ? 1 : 0) : parseFloat(valA);
                const n2 = typeof valB === 'boolean' ? (valB ? 1 : 0) : parseFloat(valB);
                if (!isNaN(n1) && !isNaN(n2) && n1 !== n2) {
                    const aBetter = higherIsBetter ? n1 > n2 : n1 < n2;
                    cellA.classList.add(aBetter ? 'spec-better' : 'spec-worse');
                    cellB.classList.add(aBetter ? 'spec-worse' : 'spec-better');
                }
            }
        });

        const benchBody = qs('#comparison-benchmark-body');
        if (benchBody && Array.isArray(data.benchmarks)) {
            benchBody.innerHTML = data.benchmarks.map(bm => {
                const aWins = bm.winner && a.model && String(bm.winner).includes(String(a.model));
                const bWins = bm.winner && b.model && String(bm.winner).includes(String(b.model));
                return `
                    <tr>
                        <td><i class="fas fa-tachometer-alt me-2 text-secondary" aria-hidden="true"></i>${(bm.benchmark_type || '').toUpperCase()} Benchmark</td>
                        <td class="${aWins ? 'spec-better' : ''}">${bm.laptop_a_avg ?? '—'}</td>
                        <td class="${bWins ? 'spec-better' : ''}">${bm.laptop_b_avg ?? '—'}</td>
                    </tr>
                `;
            }).join('');
        }
    }

    function setText(selector, value) {
        const el = qs(selector);
        if (el) el.textContent = value;
    }

    // ─── Restore Session Selection ───────────────────────────────────
    async function restoreSessionSelection() {
        const applyRestored = (ids) => {
            fighterSlots = [ids[0] ? String(ids[0]) : null, ids[1] ? String(ids[1]) : null];
            if (fighterSlots[0] && fighterSlots[1] && fighterSlots[0] === fighterSlots[1]) {
                fighterSlots[1] = null;
            }
            activeSlot = fighterSlots[0] ? (fighterSlots[1] ? 0 : 1) : 0;
            syncSelectedIdsFromSlots();
        };

        const params = new URLSearchParams(window.location.search);
        const qa = params.get('a');
        const qb = params.get('b');
        if (qa && qb) {
            applyRestored([qa, qb]);
            return;
        }

        if (Session.exists()) {
            try {
                const data = await Session.getData();
                if (data && Array.isArray(data.selected_laptops) && data.selected_laptops.length) {
                    applyRestored(data.selected_laptops.slice(0, MAX_SELECT));
                    return;
                }
            } catch (err) {
                console.warn('Could not restore selected laptops from session:', err);
            }
        }

        try {
            const raw = sessionStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    applyRestored(parsed.slice(0, MAX_SELECT));
                }
            }
        } catch (_) { /* ignore */ }
    }

    // ─── Init ────────────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', async () => {
        await restoreSessionSelection();
        initFilters();
        initCardSelection();
        initEnterArenaAction();

        if (qs('#comparison-page')) {
            await loadArenaPage();
        } else {
            await fetchLaptops();
        }
    });

})();
