/**
 * arena_battle.js — 2D Street Fighter-Style Canvas Battle Engine
 *
 * Renders two Cyber-Silicon Warriors on a 1000x480 cyber-coliseum canvas,
 * executing deterministic spec-driven combat events from battle_service.py.
 */

(function () {
    'use strict';

    const W = 1000;
    const H = 480;
    const FLOOR_Y = 392;
    const HOME_X_A = 270;
    const HOME_X_B = 730;

    // ─── Lightweight Retro Arcade Web Audio Synth ────────────────────
    const Sfx = {
        ctx: null,
        muted: false,

        ensureCtx() {
            if (this.muted) return null;
            if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                this.ctx = new AudioCtx();
            }
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        },

        play(kind) {
            const ctx = this.ensureCtx();
            if (!ctx) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);

            if (kind === 'hit') {
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(190, now);
                osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
                gain.gain.setValueAtTime(0.12, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
                osc.start(now);
                osc.stop(now + 0.15);
            } else if (kind === 'block') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(680, now);
                osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
                gain.gain.setValueAtTime(0.09, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
                osc.start(now);
                osc.stop(now + 0.12);
            } else if (kind === 'special') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(240, now);
                osc.frequency.exponentialRampToValueAtTime(920, now + 0.22);
                osc.frequency.exponentialRampToValueAtTime(160, now + 0.42);
                gain.gain.setValueAtTime(0.14, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
                osc.start(now);
                osc.stop(now + 0.45);
            } else if (kind === 'ko') {
                osc.type = 'square';
                osc.frequency.setValueAtTime(320, now);
                osc.frequency.exponentialRampToValueAtTime(48, now + 0.55);
                gain.gain.setValueAtTime(0.16, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
                osc.start(now);
                osc.stop(now + 0.6);
            } else if (kind === 'knockdown') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(140, now);
                osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
                gain.gain.setValueAtTime(0.16, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
                osc.start(now);
                osc.stop(now + 0.31);
            } else if (kind === 'dodge') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(420, now);
                osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
                gain.gain.setValueAtTime(0.06, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
                osc.start(now);
                osc.stop(now + 0.11);
            }
        }
    };

    // ─── Engine State ────────────────────────────────────────────────
    const state = {
        canvas: null,
        ctx: null,
        battle: null,
        callbacks: {},
        rafId: null,
        lastFrameTime: 0,
        elapsedMs: 0,
        speed: 1,
        paused: false,
        finished: false,
        nextEventIdx: 0,
        shakeTime: 0,
        shakeMag: 0,
        flashAlpha: 0,
        reducedMotion: false,
        fighters: { a: null, b: null },
        projectiles: [],
        particles: [],
        popups: [],
        rings: [],
        stars: [],
    };

    function createFighterRig(profile, slot) {
        return {
            slot,
            profile,
            x: slot === 'a' ? HOME_X_A : HOME_X_B,
            homeX: slot === 'a' ? HOME_X_A : HOME_X_B,
            y: FLOOR_Y,
            dir: slot === 'a' ? 1 : -1,
            hp: profile.max_hp,
            maxHp: profile.max_hp,
            hyper: 0,
            pose: 'idle',        // idle | dash | attack | kick | combo | special | block | dodge | hit | knockdown | getup | ko | victory
            poseTimer: 0,
            fallAngle: 0,        // 0 upright -> -Math.PI/2.15 flat on ground
            hitFlash: 0,
            bobPhase: slot === 'a' ? 0 : Math.PI,
            primary: slot === 'a' ? (profile.primary_color || '#8B5CF6') : (profile.primary_color === '#8B5CF6' ? '#00D4AA' : (profile.primary_color || '#00D4AA')),
            accent: slot === 'a' ? (profile.accent_color || '#00D4AA') : '#8B5CF6',
        };
    }

    function initStars() {
        state.stars = [];
        for (let i = 0; i < 48; i++) {
            state.stars.push({
                x: (i * 197) % W,
                y: 22 + ((i * 89) % 210),
                r: (i % 3 === 0) ? 1.8 : 1.0,
                phase: i * 0.7,
            });
        }
    }

    // ─── Public Controller ───────────────────────────────────────────
    function start(battleData, callbacks = {}) {
        destroy();

        const canvas = document.getElementById('battle-arena-canvas');
        if (!canvas || !battleData) return;

        state.canvas = canvas;
        state.ctx = canvas.getContext('2d');
        state.battle = battleData;
        state.callbacks = callbacks;
        state.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        state.elapsedMs = 0;
        state.nextEventIdx = 0;
        state.finished = false;
        state.paused = false;
        state.shakeTime = 0;
        state.flashAlpha = 0;
        state.projectiles = [];
        state.particles = [];
        state.popups = [];
        state.rings = [];

        state.fighters.a = createFighterRig(battleData.fighter_a, 'a');
        state.fighters.b = createFighterRig(battleData.fighter_b, 'b');
        initStars();

        if (callbacks.onHpUpdate) {
            callbacks.onHpUpdate(
                state.fighters.a.hp, state.fighters.a.maxHp, 0,
                state.fighters.b.hp, state.fighters.b.maxHp, 0
            );
        }
        if (callbacks.onCallout) {
            callbacks.onCallout('READY…', 'intro');
            setTimeout(() => {
                if (!state.finished && state.elapsedMs < 1100 && callbacks.onCallout) {
                    callbacks.onCallout('FIGHT!', 'fight');
                }
            }, Math.round(450 / state.speed));
            setTimeout(() => {
                if (!state.finished && callbacks.onCallout) {
                    callbacks.onCallout('', 'clear');
                }
            }, Math.round(1150 / state.speed));
        }

        state.lastFrameTime = performance.now();
        state.rafId = requestAnimationFrame(loop);
    }

    function setSpeed(mult) {
        state.speed = mult === 2 ? 2 : 1;
    }

    function toggleMute() {
        Sfx.muted = !Sfx.muted;
        return Sfx.muted;
    }

    function skip() {
        if (!state.battle || state.finished) return;
        const events = state.battle.events || [];
        while (state.nextEventIdx < events.length) {
            const ev = events[state.nextEventIdx++];
            applyEventState(ev, true);
        }
        finalizeMatch();
    }

    function rematch() {
        if (!state.battle) return;
        start(state.battle, state.callbacks);
    }

    function destroy() {
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
    }

    // ─── Main Loop ───────────────────────────────────────────────────
    function loop(now) {
        const rawDt = Math.min(0.05, (now - state.lastFrameTime) / 1000);
        state.lastFrameTime = now;
        const dt = rawDt * state.speed;

        if (!state.paused) {
            update(dt, rawDt);
        }
        render(now / 1000);

        if (!state.finished || state.particles.length > 0 || state.popups.length > 0 || state.rings.length > 0) {
            state.rafId = requestAnimationFrame(loop);
        } else {
            // Render one final settled frame
            render(now / 1000);
        }
    }

    function update(dt, rawDt) {
        state.elapsedMs += dt * 1000;

        // Trigger scheduled combat events
        const events = (state.battle && state.battle.events) || [];
        while (state.nextEventIdx < events.length && state.elapsedMs >= events[state.nextEventIdx].time_ms) {
            const ev = events[state.nextEventIdx++];
            applyEventState(ev, false);
        }

        // Update fighters
        ['a', 'b'].forEach(slot => {
            const f = state.fighters[slot];
            if (!f) return;
            f.bobPhase += dt * 4.5;
            if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt * 4.5);

            if (f.poseTimer > 0) {
                f.poseTimer -= dt;
                if (f.poseTimer <= 0 && f.pose !== 'ko' && f.pose !== 'victory') {
                    if (f.pose === 'knockdown') {
                        f.pose = 'getup';
                        f.poseTimer = 0.42;
                    } else {
                        f.pose = 'idle';
                    }
                }
            }

            // Smooth ground fall & recovery angle
            const targetAngle = (f.pose === 'ko' || f.pose === 'knockdown') ? (-Math.PI / 2.15) : 0;
            const angleSpeed = f.pose === 'getup' ? 9.5 : 14.0;
            f.fallAngle += (targetAngle - f.fallAngle) * Math.min(1, dt * angleSpeed);

            // Dynamic footwork & spacing
            if (f.pose === 'idle') {
                const prowl = state.reducedMotion ? 0 : Math.sin(f.bobPhase * 0.55) * 32;
                const neutralX = (f.slot === 'a' ? HOME_X_A + 45 : HOME_X_B - 45) + prowl * f.dir;
                f.x += (neutralX - f.x) * Math.min(1, dt * 5.2);
            } else if (f.pose === 'victory') {
                f.x += (f.homeX - f.x) * Math.min(1, dt * 5.5);
            } else if (f.pose === 'dash') {
                const target = f.slot === 'a' ? (HOME_X_B - 135) : (HOME_X_A + 135);
                f.x += (target - f.x) * Math.min(1, dt * 13);
            } else if (f.pose === 'hit' || f.pose === 'knockdown') {
                const slide = f.pose === 'knockdown' ? 120 : 75;
                f.x += (-f.dir * slide * dt);
                f.x = Math.max(115, Math.min(W - 115, f.x));
            } else if (f.pose === 'dodge') {
                f.x += (-f.dir * 135 * dt);
                f.x = Math.max(115, Math.min(W - 115, f.x));
            }
        });

        // Update projectiles (NPU / Tensor beams)
        for (let i = state.projectiles.length - 1; i >= 0; i--) {
            const p = state.projectiles[i];
            p.x += p.vx * dt;
            p.life -= dt;
            spawnSparks(p.x, p.y, p.color, 1, 70);
            if (p.life <= 0 || Math.abs(p.x - p.targetX) < 34) {
                spawnImpactBurst(p.targetX, p.y, p.color, 18);
                state.projectiles.splice(i, 1);
            }
        }

        // Update particles
        for (let i = state.particles.length - 1; i >= 0; i--) {
            const pt = state.particles[i];
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.vy += 420 * dt;
            pt.life -= dt;
            if (pt.life <= 0) state.particles.splice(i, 1);
        }

        // Update shockwave rings
        for (let i = state.rings.length - 1; i >= 0; i--) {
            const r = state.rings[i];
            r.radius += r.speed * dt;
            r.life -= dt;
            if (r.life <= 0) state.rings.splice(i, 1);
        }

        // Update floating damage popups
        for (let i = state.popups.length - 1; i >= 0; i--) {
            const pop = state.popups[i];
            pop.y -= 48 * dt;
            pop.life -= dt;
            if (pop.life <= 0) state.popups.splice(i, 1);
        }

        if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - rawDt);
        if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 2.8);

        // End match cleanly shortly after last event
        if (!state.finished && state.nextEventIdx >= events.length && state.elapsedMs >= (state.battle.duration_ms || 14000)) {
            finalizeMatch();
        }
    }

    function applyEventState(ev, isSkip) {
        const atk = state.fighters[ev.attacker];
        const def = state.fighters[ev.defender];
        if (!atk || !def) return;

        atk.hp = ev.attacker === 'a' ? ev.hp_a : ev.hp_b;
        def.hp = ev.defender === 'a' ? ev.hp_a : ev.hp_b;
        state.fighters.a.hp = ev.hp_a;
        state.fighters.b.hp = ev.hp_b;
        state.fighters.a.hyper = ev.hyper_a;
        state.fighters.b.hyper = ev.hyper_b;

        if (state.callbacks.onHpUpdate) {
            state.callbacks.onHpUpdate(
                ev.hp_a, state.fighters.a.maxHp, ev.hyper_a,
                ev.hp_b, state.fighters.b.maxHp, ev.hyper_b
            );
        }
        if (state.callbacks.onEvent) {
            state.callbacks.onEvent(ev);
        }

        if (isSkip) return;

        const isSpecial = ev.action === 'special_npu' || ev.action === 'ultimate_ko';
        const isKnockdown = !!ev.knockdown && !ev.ko;
        const strikePose = ev.action === 'kick' ? 'kick' : (ev.action === 'combo' ? 'combo' : 'attack');

        if (isSpecial) {
            atk.pose = 'special';
            atk.poseTimer = 0.72;
            def.pose = ev.ko ? 'ko' : (isKnockdown ? 'knockdown' : 'hit');
            def.poseTimer = ev.ko ? 99 : (isKnockdown ? 0.92 : 0.6);
            def.hitFlash = 1.0;

            state.projectiles.push({
                x: atk.x + atk.dir * 55,
                y: FLOOR_Y - 98,
                targetX: def.x,
                vx: atk.dir * 1350,
                color: atk.primary,
                radius: ev.ko ? 22 : 15,
                life: 0.45,
            });

            if (isKnockdown) {
                spawnImpactBurst(def.x, FLOOR_Y - 12, '#A0A0B8', 16);
            }

            if (!state.reducedMotion) {
                state.shakeTime = ev.ko ? 0.48 : (isKnockdown ? 0.36 : 0.28);
                state.shakeMag = ev.ko ? 14 : (isKnockdown ? 11 : 8);
                state.flashAlpha = ev.ko ? 0.45 : 0.22;
            }
            Sfx.play(ev.ko ? 'ko' : (isKnockdown ? 'knockdown' : 'special'));
        } else if (ev.dodged) {
            atk.pose = 'attack';
            atk.poseTimer = 0.36;
            atk.x = def.x - atk.dir * 125;
            def.pose = 'dodge';
            def.poseTimer = 0.44;
            Sfx.play('dodge');
        } else if (ev.blocked) {
            atk.pose = strikePose;
            atk.poseTimer = 0.42;
            atk.x = def.x - atk.dir * 125;
            def.pose = 'block';
            def.poseTimer = 0.45;
            spawnImpactBurst(def.x - def.dir * 24, FLOOR_Y - 102, '#00D4AA', 12);
            Sfx.play('block');
        } else {
            atk.pose = strikePose;
            atk.poseTimer = ev.action === 'combo' ? 0.56 : 0.44;
            atk.x = def.x - atk.dir * 112;
            def.pose = isKnockdown ? 'knockdown' : 'hit';
            def.poseTimer = isKnockdown ? 0.9 : 0.36;
            def.hitFlash = 0.85;
            spawnImpactBurst(def.x, FLOOR_Y - 100, atk.primary, isKnockdown ? 22 : 14);
            if (isKnockdown) {
                spawnImpactBurst(def.x, FLOOR_Y - 10, '#A0A0B8', 14);
            }
            if (!state.reducedMotion) {
                state.shakeTime = isKnockdown ? 0.28 : 0.14;
                state.shakeMag = isKnockdown ? 9 : 5;
            }
            Sfx.play(isKnockdown ? 'knockdown' : 'hit');
        }

        // Damage / Dodge / Knockdown popup
        let popupText = `-${ev.damage}`;
        if (ev.dodged) popupText = 'DODGED!';
        else if (ev.blocked && ev.damage === 0) popupText = 'BLOCKED!';
        else if (isKnockdown) popupText = `DOWN! -${ev.damage}`;
        else if (ev.crit) popupText = `CRIT -${ev.damage}!`;

        state.popups.push({
            x: def.x + (def.slot === 'a' ? -15 : 15),
            y: FLOOR_Y - 175,
            text: popupText,
            color: ev.ko ? '#EF4444' : (ev.dodged ? '#00D4AA' : (isKnockdown ? '#8B5CF6' : (ev.crit ? '#00D4AA' : '#FFFFFF'))),
            scale: ev.ko ? 1.35 : (isKnockdown || ev.crit ? 1.15 : 1.0),
            life: 1.05,
        });

        if (ev.ko && state.callbacks.onCallout) {
            state.callbacks.onCallout('K.O.!', 'ko');
        }
    }

    function finalizeMatch() {
        if (state.finished) return;
        state.finished = true;

        const winSlot = state.battle.winner_slot;
        const loseSlot = winSlot === 'a' ? 'b' : 'a';
        if (state.fighters[winSlot]) {
            state.fighters[winSlot].pose = 'victory';
            state.fighters[winSlot].poseTimer = 99;
        }
        if (state.fighters[loseSlot]) {
            state.fighters[loseSlot].pose = 'ko';
            state.fighters[loseSlot].hp = 0;
        }

        if (state.callbacks.onCallout) {
            state.callbacks.onCallout('WINNER!', 'win');
        }
        if (state.callbacks.onFinish) {
            state.callbacks.onFinish(state.battle);
        }
    }

    function spawnSparks(x, y, color, count, speedScale = 160) {
        if (state.reducedMotion) return;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (0.4 + Math.random() * 0.9) * speedScale;
            state.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 60,
                color,
                size: 2 + Math.random() * 3.5,
                life: 0.35 + Math.random() * 0.25,
            });
        }
    }

    function spawnImpactBurst(x, y, color, count) {
        spawnSparks(x, y, color, count, 260);
        state.rings.push({
            x, y,
            radius: 12,
            speed: 240,
            color,
            life: 0.32,
            maxLife: 0.32,
        });
    }

    // ─── Canvas Rendering ────────────────────────────────────────────
    function render(timeSec) {
        const ctx = state.ctx;
        if (!ctx) return;

        ctx.save();
        if (state.shakeTime > 0 && !state.reducedMotion) {
            const dx = (Math.random() - 0.5) * state.shakeMag * 2;
            const dy = (Math.random() - 0.5) * state.shakeMag * 2;
            ctx.translate(dx, dy);
        }

        drawArenaBackdrop(ctx, timeSec);

        // Draw fighters (draw defender first so attacker overlaps cleanly)
        const fa = state.fighters.a;
        const fb = state.fighters.b;
        if (fa && fb) {
            if (fb.pose === 'attack' || fb.pose === 'special') {
                drawFighter(ctx, fa, timeSec);
                drawFighter(ctx, fb, timeSec);
            } else {
                drawFighter(ctx, fb, timeSec);
                drawFighter(ctx, fa, timeSec);
            }
        }

        drawProjectiles(ctx);
        drawRings(ctx);
        drawParticles(ctx);
        drawPopups(ctx);

        if (state.flashAlpha > 0 && !state.reducedMotion) {
            ctx.fillStyle = `rgba(139, 92, 246, ${state.flashAlpha * 0.35})`;
            ctx.fillRect(0, 0, W, H);
        }

        ctx.restore();
    }

    function drawArenaBackdrop(ctx, timeSec) {
        // Luna deep obsidian-navy sky
        const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
        sky.addColorStop(0, '#0F0F1A');
        sky.addColorStop(0.65, '#151528');
        sky.addColorStop(1, '#1A1A2E');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, FLOOR_Y);

        // Stars
        state.stars.forEach(s => {
            const alpha = 0.2 + 0.3 * Math.sin(timeSec * 1.6 + s.phase);
            ctx.fillStyle = `rgba(160, 160, 184, ${alpha})`;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fill();
        });

        // Coliseum monoliths
        const pillars = [70, 185, 340, 660, 815, 930];
        pillars.forEach((px, idx) => {
            const pw = idx % 2 === 0 ? 44 : 30;
            const ph = 180 + (idx % 3) * 45;
            ctx.fillStyle = 'rgba(26, 26, 46, 0.9)';
            ctx.fillRect(px - pw / 2, FLOOR_Y - ph, pw, ph);
            ctx.strokeStyle = '#2D2D4A';
            ctx.lineWidth = 1;
            ctx.strokeRect(px - pw / 2, FLOOR_Y - ph, pw, ph);

            // Vertical purple/cyan core strip
            const pulse = 0.35 + 0.25 * Math.sin(timeSec * 2.5 + idx);
            ctx.fillStyle = idx % 2 === 0
                ? `rgba(139, 92, 246, ${pulse})`
                : `rgba(0, 212, 170, ${pulse * 0.85})`;
            ctx.fillRect(px - 2, FLOOR_Y - ph + 16, 4, ph - 32);
        });

        // Center Arena emblem halo
        ctx.save();
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.24)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(W / 2, FLOOR_Y - 125, 95, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(0, 212, 170, 0.16)';
        ctx.beginPath();
        ctx.arc(W / 2, FLOOR_Y - 125, 118, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Arena Floor
        const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
        floorGrad.addColorStop(0, '#252540');
        floorGrad.addColorStop(1, '#0F0F1A');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);

        // Perspective Grid Lines
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.22)';
        ctx.lineWidth = 1;
        for (let i = -8; i <= 8; i++) {
            ctx.beginPath();
            ctx.moveTo(W / 2 + i * 56, FLOOR_Y);
            ctx.lineTo(W / 2 + i * 118, H);
            ctx.stroke();
        }
        [0.2, 0.45, 0.74].forEach(t => {
            const y = FLOOR_Y + (H - FLOOR_Y) * t;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
        });

        // Glowing horizon line
        ctx.strokeStyle = '#8B5CF6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, FLOOR_Y);
        ctx.lineTo(W, FLOOR_Y);
        ctx.stroke();
    }

    function drawFighter(ctx, f, timeSec) {
        const isDown = f.pose === 'ko' || f.pose === 'knockdown' || Math.abs(f.fallAngle) > 0.25;
        const isKO = f.pose === 'ko';
        const bob = (isDown || state.reducedMotion) ? 0 : Math.sin(f.bobPhase) * 4;
        const archetype = f.profile.archetype || 'core_brawler';

        // Floor shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.beginPath();
        ctx.ellipse(f.x, FLOOR_Y + 6, isDown ? 64 : 44, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle Intel AI Boost floor ring
        if (f.profile.intel_synergy && f.profile.intel_synergy.is_intel && !isKO) {
            ctx.strokeStyle = 'rgba(0, 212, 170, 0.5)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(f.x, FLOOR_Y + 5, 52, 13, 0, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.save();
        const dropRatio = Math.min(1, Math.abs(f.fallAngle) / (Math.PI / 2.15));
        ctx.translate(f.x, f.y + bob - dropRatio * 16);
        ctx.scale(f.dir, 1);

        if (Math.abs(f.fallAngle) > 0.02) {
            ctx.rotate(f.fallAngle);
        } else if (f.pose === 'hit' || f.pose === 'dodge') {
            ctx.rotate(-0.2);
        } else if (f.pose === 'attack' || f.pose === 'kick' || f.pose === 'combo' || f.pose === 'dash') {
            ctx.rotate(0.14);
        }

        const primary = f.hitFlash > 0.25 ? '#FFFFFF' : f.primary;
        const accent = f.hitFlash > 0.25 ? '#E2E8F0' : f.accent;
        const armorDark = f.hitFlash > 0.25 ? '#CBD5E1' : '#162044';
        const armorMid = f.hitFlash > 0.25 ? '#F8FAFC' : '#24346b';

        // NPU Energy Wings (Neural Striker / NPU laptops)
        if (f.profile.has_npu && !isDown) {
            const wingPulse = 0.5 + 0.3 * Math.sin(timeSec * 5 + f.bobPhase);
            ctx.fillStyle = primary;
            ctx.globalAlpha = wingPulse * 0.55;
            ctx.beginPath();
            ctx.moveTo(-14, -108);
            ctx.lineTo(-68, -142);
            ctx.lineTo(-42, -92);
            ctx.closePath();
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(-14, -92);
            ctx.lineTo(-56, -108);
            ctx.lineTo(-34, -74);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
        }

        // Back Leg
        drawLimb(ctx, -12, -58, -22, -28, -24, 0, 13, armorDark, primary);
        // Front Leg (animated kick arc when kicking)
        if (f.pose === 'kick') {
            drawLimb(ctx, 10, -58, 42, -72, 74, -68, 14, armorMid, accent);
        } else {
            const kickOffset = (f.pose === 'attack' || f.pose === 'combo') ? 16 : 0;
            drawLimb(ctx, 10, -58, 22 + kickOffset * 0.5, -28, 20 + kickOffset, 0, 14, armorMid, accent);
        }

        // Torso Armor
        ctx.fillStyle = armorMid;
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-24, -118);
        ctx.lineTo(24, -118);
        ctx.lineTo(18, -56);
        ctx.lineTo(-18, -56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Chest Silicon Reactor Core
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.arc(4, -94, archetype === 'apex_titan' ? 10 : 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(4, -94, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Shoulder Pauldron
        ctx.fillStyle = archetype === 'apex_titan' ? accent : armorDark;
        ctx.strokeStyle = primary;
        ctx.beginPath();
        ctx.roundRect(-28, -126, archetype === 'apex_titan' ? 28 : 22, 18, 5);
        ctx.fill();
        ctx.stroke();

        // Head & Cyber Visor
        ctx.fillStyle = armorDark;
        ctx.strokeStyle = primary;
        ctx.beginPath();
        ctx.roundRect(-14, -154, 28, 30, 8);
        ctx.fill();
        ctx.stroke();

        // Helmet crest for Neural Striker / Volt Runner
        if (archetype === 'neural_striker' || archetype === 'volt_runner') {
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.moveTo(-6, -154);
            ctx.lineTo(-22, -170);
            ctx.lineTo(6, -154);
            ctx.closePath();
            ctx.fill();
        }

        // Glowing Visor
        ctx.fillStyle = primary;
        ctx.fillRect(-2, -144, 17, 7);

        // Attacking / Guarding Front Arm + Energy Blade
        let handX = 28;
        let handY = -88;
        if (f.pose === 'attack' || f.pose === 'combo') {
            handX = f.pose === 'combo' ? 80 + Math.sin(timeSec * 36) * 8 : 76;
            handY = f.pose === 'combo' ? -104 + Math.cos(timeSec * 36) * 10 : -102;
        } else if (f.pose === 'kick') {
            handX = 18;
            handY = -114;
        } else if (f.pose === 'special') {
            handX = 64;
            handY = -100;
        } else if (f.pose === 'victory') {
            handX = 22;
            handY = -168;
        } else if (f.pose === 'block') {
            handX = 26;
            handY = -114;
        } else if (f.pose === 'getup') {
            handX = 32;
            handY = -56;
        }

        drawLimb(ctx, 14, -110, (14 + handX) * 0.52, handY + 10, handX, handY, 11, armorMid, primary);

        // Energy Gauntlet / Slash Arc
        if (f.pose === 'attack' || f.pose === 'combo') {
            ctx.strokeStyle = primary;
            ctx.lineWidth = f.pose === 'combo' ? 5 : 4;
            ctx.beginPath();
            ctx.arc(44, -98, 42, -0.7, 0.65);
            ctx.stroke();
            if (f.pose === 'combo') {
                ctx.strokeStyle = accent;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(52, -104, 48, -0.5, 0.75);
                ctx.stroke();
            }
        } else if (f.pose === 'kick') {
            ctx.strokeStyle = accent;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(42, -68, 38, -0.55, 0.55);
            ctx.stroke();
        } else if (f.pose === 'block') {
            ctx.strokeStyle = '#00D4AA';
            ctx.fillStyle = 'rgba(0, 212, 170, 0.16)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(34, -96, 14, 46, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawLimb(ctx, x1, y1, x2, y2, x3, y3, width, fill, stroke) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width + 3;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.stroke();

        ctx.strokeStyle = fill;
        ctx.lineWidth = width - 1;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.stroke();
    }

    function drawProjectiles(ctx) {
        state.projectiles.forEach(p => {
            ctx.save();
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.radius * 1.9, p.radius * 0.85, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.radius * 0.95, p.radius * 0.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });
    }

    function drawRings(ctx) {
        state.rings.forEach(r => {
            const alpha = Math.max(0, r.life / r.maxLife);
            ctx.save();
            ctx.strokeStyle = r.color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        });
    }

    function drawParticles(ctx) {
        state.particles.forEach(pt => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, pt.life * 2);
            ctx.fillStyle = pt.color;
            ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
            ctx.restore();
        });
    }

    function drawPopups(ctx) {
        state.popups.forEach(pop => {
            ctx.save();
            ctx.globalAlpha = Math.min(1, pop.life * 1.4);
            ctx.font = `700 ${Math.round(22 * pop.scale)}px "Space Grotesk", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#0F0F1A';
            ctx.lineWidth = 5;
            ctx.strokeText(pop.text, pop.x, pop.y);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, pop.x, pop.y);
            ctx.restore();
        });
    }

    window.ArenaBattle = {
        start,
        setSpeed,
        toggleMute,
        skip,
        rematch,
        destroy,
    };
})();
