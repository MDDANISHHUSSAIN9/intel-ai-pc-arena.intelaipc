/**
 * app.js — Core Application Module for Intel AI PC Arena
 *
 * Provides: API helper, session management, navigation, toast notifications,
 * loading states, utility functions, and the global Arena namespace.
 */

(function () {
    'use strict';

    // ─── Global Namespace ────────────────────────────────────────────
    window.Arena = window.Arena || {};


    // ─── API Helper ──────────────────────────────────────────────────
    /**
     * Make an API call with error handling.
     * @param {string} endpoint - API path (e.g., '/api/laptops')
     * @param {string} [method='GET'] - HTTP method
     * @param {Object|null} [body=null] - Request body for POST/PUT
     * @returns {Promise<Object>} Parsed response data
     */
    async function apiCall(endpoint, method = 'GET', body = null) {
        const options = {
            method,
            headers: { 'Content-Type': 'application/json' },
        };

        if (body && (method === 'POST' || method === 'PUT')) {
            options.body = JSON.stringify(body);
        }

        try {
            const response = await window.ArenaLocalApi(endpoint, options);
            const json = await response.json();

            if (!response.ok || json.success === false) {
                const errMsg = json.error || json.message || `Request failed (${response.status})`;
                throw new Error(errMsg);
            }

            return json.data !== undefined ? json.data : json;
        } catch (err) {
            if (err.name === 'TypeError' && err.message.includes('fetch')) {
                throw new Error('Network error — please check your connection.');
            }
            throw err;
        }
    }

    // ─── Session Manager ─────────────────────────────────────────────
    const Session = {
        TOKEN_KEY: 'arena_session_token',

        /** Save session token */
        setToken(token) {
            sessionStorage.setItem(this.TOKEN_KEY, token);
        },

        /** Retrieve session token */
        getToken() {
            return sessionStorage.getItem(this.TOKEN_KEY);
        },

        /** Clear session */
        clear() {
            sessionStorage.removeItem(this.TOKEN_KEY);
        },

        /** Check if session exists */
        exists() {
            return !!this.getToken();
        },

        /** Create a new session via the API */
        async create() {
            const data = await apiCall('/api/session', 'POST');
            if (data && data.token) {
                this.setToken(data.token);
            }
            return data;
        },

        /** Get session data from the API */
        async getData() {
            const token = this.getToken();
            if (!token) return null;
            return await apiCall(`/api/session/${token}`);
        },

        /** Update session data */
        async update(payload) {
            const token = this.getToken();
            if (!token) throw new Error('No active session');
            return await apiCall(`/api/session/${token}`, 'PUT', payload);
        },

        /** Delete session */
        async destroy() {
            const token = this.getToken();
            if (token) {
                try {
                    await apiCall(`/api/session/${token}`, 'DELETE');
                } catch (_) { /* ignore */ }
            }
            this.clear();
        }
    };

    // ─── Navigation Manager ──────────────────────────────────────────
    const Nav = {
        /** Navigate to a page with optional transition animation */
        goTo(path) {
            const main = document.querySelector('main') || document.body;
            main.classList.add('page-exit');

            setTimeout(() => {
                window.location.href = path;
            }, 300);
        },

        /** Handle step transition within a page (multi-step flows) */
        transitionStep(hideSelector, showSelector, direction = 'left') {
            const hideEl = document.querySelector(hideSelector);
            const showEl = document.querySelector(showSelector);

            if (hideEl) {
                hideEl.classList.add(direction === 'left' ? 'slide-out-left' : 'slide-out-right');
                setTimeout(() => {
                    hideEl.classList.add('hidden');
                    hideEl.classList.remove('slide-out-left', 'slide-out-right');
                }, 400);
            }

            if (showEl) {
                setTimeout(() => {
                    showEl.classList.remove('hidden');
                    showEl.classList.add(direction === 'left' ? 'slide-in-right' : 'slide-in-left');
                    setTimeout(() => {
                        showEl.classList.remove('slide-in-right', 'slide-in-left');
                    }, 400);
                }, 400);
            }
        }
    };

    // ─── Toast Notification System ───────────────────────────────────
    const Toast = {
        container: null,

        /** Initialize the toast container */
        init() {
            if (this.container) return;
            this.container = document.createElement('div');
            this.container.id = 'toast-container';
            this.container.className = 'toast-container';
            document.body.appendChild(this.container);
        },

        /**
         * Show a toast notification
         * @param {string} message - Toast message
         * @param {'success'|'error'|'info'|'warning'} [type='info'] - Toast type
         * @param {number} [duration=3500] - Auto-dismiss in ms
         */
        show(message, type = 'info', duration = 3500) {
            this.init();

            const icons = {
                success: '✓',
                error: '✗',
                info: 'ℹ',
                warning: '⚠'
            };

            const toast = document.createElement('div');
            toast.className = `toast toast-${type}`;
            toast.innerHTML = `
                <span class="toast__icon">${icons[type] || icons.info}</span>
                <span class="toast__message">${message}</span>
                <button class="toast__close" aria-label="Close">&times;</button>
            `;

            // Close button handler
            const closeBtn = toast.querySelector('.toast__close');
            closeBtn.addEventListener('click', () => this.dismiss(toast));

            this.container.appendChild(toast);

            // Auto dismiss
            if (duration > 0) {
                setTimeout(() => this.dismiss(toast), duration);
            }

            return toast;
        },

        /** Dismiss a toast */
        dismiss(toast) {
            if (!toast || !toast.parentNode) return;
            toast.classList.add('toast-out');
            setTimeout(() => {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 300);
        },

        /** Convenience methods */
        success(msg, dur) { return this.show(msg, 'success', dur); },
        error(msg, dur)   { return this.show(msg, 'error', dur || 5000); },
        info(msg, dur)    { return this.show(msg, 'info', dur); },
        warning(msg, dur) { return this.show(msg, 'warning', dur); }
    };

    // ─── Loading State Manager ───────────────────────────────────────
    const Loading = {
        overlay: null,

        /** Show a full-page loading overlay */
        show(message = 'Loading...') {
            if (this.overlay) return;

            this.overlay = document.createElement('div');
            this.overlay.className = 'loading-overlay';
            this.overlay.innerHTML = `
                <div class="loading-overlay__content">
                    <div class="loading-spinner"></div>
                    <p class="loading-overlay__text">${message}</p>
                </div>
            `;
            const overlay = this.overlay;
            document.body.appendChild(overlay);

            requestAnimationFrame(() => {
                if (this.overlay === overlay) {
                    overlay.classList.add('loading-overlay--visible');
                }
            });
        },

        /** Hide the loading overlay */
        hide() {
            if (!this.overlay) return;
            this.overlay.classList.remove('loading-overlay--visible');
            const el = this.overlay;
            setTimeout(() => {
                if (el.parentNode) el.parentNode.removeChild(el);
            }, 300);
            this.overlay = null;
        },

        /** Show inline loading on a specific element */
        inline(element, show = true) {
            if (!element) return;
            if (show) {
                element.classList.add('is-loading');
                element.dataset.originalText = element.textContent;
                element.disabled = true;
            } else {
                element.classList.remove('is-loading');
                if (element.dataset.originalText) {
                    element.textContent = element.dataset.originalText;
                }
                element.disabled = false;
            }
        }
    };

    // ─── Utility Functions ───────────────────────────────────────────

    /**
     * Format a number as Indian Rupee currency
     * @param {number} amount
     * @returns {string} e.g., "₹1,45,000"
     */
    function formatCurrency(amount) {
        if (typeof amount !== 'number' || isNaN(amount)) return '₹0';
        return '₹' + amount.toLocaleString('en-IN', {
            maximumFractionDigits: 0
        });
    }

    /**
     * Debounce a function
     * @param {Function} fn
     * @param {number} delay - ms
     * @returns {Function}
     */
    function debounce(fn, delay = 300) {
        let timer;
        return function (...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), delay);
        };
    }

    /**
     * Throttle a function
     * @param {Function} fn
     * @param {number} limit - ms
     * @returns {Function}
     */
    function throttle(fn, limit = 200) {
        let inThrottle = false;
        return function (...args) {
            if (!inThrottle) {
                fn.apply(this, args);
                inThrottle = true;
                setTimeout(() => { inThrottle = false; }, limit);
            }
        };
    }

    /**
     * Animate a numeric counter from start to end
     * @param {HTMLElement} el - Element to update
     * @param {number} start
     * @param {number} end
     * @param {number} duration - ms
     * @param {Function} [formatter] - Optional formatting function
     */
    function animateCounter(el, start, end, duration = 1500, formatter = null) {
        if (!el) return;
        const startTime = performance.now();
        const diff = end - start;

        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // Ease out cubic
            const eased = 1 - Math.pow(1 - progress, 3);
            const value = Math.round(start + diff * eased);

            el.textContent = formatter ? formatter(value) : value;

            if (progress < 1) {
                requestAnimationFrame(update);
            }
        }

        requestAnimationFrame(update);
    }

    /**
     * Wait for a specified duration (promise-based)
     * @param {number} ms
     * @returns {Promise<void>}
     */
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Safely query a DOM element
     * @param {string} selector
     * @param {Element} [parent=document]
     * @returns {Element|null}
     */
    function qs(selector, parent = document) {
        return parent.querySelector(selector);
    }

    /**
     * Safely query all matching DOM elements
     * @param {string} selector
     * @param {Element} [parent=document]
     * @returns {Element[]}
     */
    function qsa(selector, parent = document) {
        return Array.from(parent.querySelectorAll(selector));
    }

    // ─── Page Entry Animation ────────────────────────────────────────
    function initPageEntrance() {
        const main = document.querySelector('main') || document.body;
        main.classList.add('page-enter');
        requestAnimationFrame(() => {
            main.classList.add('page-enter-active');
        });
    }

    // ─── Initialization ─────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', () => {
        Toast.init();
        initPageEntrance();
    });

    // ─── Export to Arena Namespace ────────────────────────────────────
    Object.assign(window.Arena, {
        apiCall,
        Session,
        Nav,
        Toast,
        Loading,
        formatCurrency,
        debounce,
        throttle,
        animateCounter,
        sleep,
        qs,
        qsa,
    });

})();
