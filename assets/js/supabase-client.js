// assets/js/supabase-client.js
const SUPABASE_URL = 'https://yivxlmjaiczsnxakumof.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlpdnhsbWphaWN6c254YWt1bW9mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkyMzIzNDMsImV4cCI6MjEwNDgwODM0M30.Niu_DNJKGCF1CClm3xl4hjYr2yGgvgOs37w85OuThGQ';

if (!window.supabase) {
    console.error('Supabase CDN not loaded. Check your HTML script tags.');
}

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.db = supabaseClient;

// Shared XSS-safe HTML escaper available to every BRYT Pay page
window.brytEscapeHtml = function (val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const isInternalRelativeHref = (href) =>
    Boolean(href) && !/^(https?:|mailto:|tel:|javascript:|data:|vbscript:|#)/i.test(href.trim());

// Auto-rewrite directory links for Capacitor WebViews
if (window.Capacitor !== undefined) {
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('a').forEach((link) => {
            const href = link.getAttribute('href');
            if (isInternalRelativeHref(href)) {
                if (href.endsWith('/')) {
                    link.setAttribute('href', href + 'index.html');
                } else if (href.includes('/?')) {
                    link.setAttribute('href', href.replace('/?', '/index.html?'));
                }
            }
        });
    });

    document.addEventListener('click', (e) => {
        const link = e.target.closest('a');
        if (!link) return;

        const href = link.getAttribute('href');
        if (isInternalRelativeHref(href)) {
            if (href.endsWith('/')) {
                e.preventDefault();
                window.location.href = href + 'index.html';
            } else if (href.includes('/?')) {
                e.preventDefault();
                window.location.href = href.replace('/?', '/index.html?');
            }
        }
    });
}

// Automatically hide bottom navigation while typing & notify Capacitor OTA readiness
document.addEventListener('DOMContentLoaded', async () => {
    const navBar = document.querySelector('.mobile-nav');
    if (navBar) {
        document.querySelectorAll('input, select, textarea').forEach((input) => {
            input.addEventListener('focus', () => { navBar.style.display = 'none'; });
            input.addEventListener('blur', () => { navBar.style.display = 'flex'; });
        });
    }

    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.OtaKit) {
        try {
            await window.Capacitor.Plugins.OtaKit.notifyAppReady();
        } catch (e) {
            console.error('OtaKit Ready Signal Failed:', e);
        }
    }
});

// Automatically load global network guard across all pages
if (!document.getElementById('bryt-network-guard-script')) {
    const netGuardScript = document.createElement('script');
    netGuardScript.id = 'bryt-network-guard-script';
    netGuardScript.src = '/assets/js/network-guard.js';
    document.head.appendChild(netGuardScript);
}