// ==========================================
// 1. INSTANT GUARD (Runs before page loads)
// ==========================================
(function globalSecurityGuard() {
    const isUnlocked = sessionStorage.getItem('bryt_unlocked') === 'true';
    const currentPath = window.location.pathname.toLowerCase();
    const isIndexPage =
        currentPath.endsWith('/dashboard') ||
        currentPath.endsWith('/dashboard/') ||
        currentPath.endsWith('/dashboard/index.html');

    if (!isUnlocked && !isIndexPage) {
        window.location.replace('/dashboard/index.html');
    }
})();

// ==========================================
// 2. CACHE & BACKGROUND BUSTERS
// ==========================================
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        const isUnlocked = sessionStorage.getItem('bryt_unlocked') === 'true';
        const currentPath = window.location.pathname.toLowerCase();
        const isIndexPage =
            currentPath.endsWith('/dashboard') ||
            currentPath.endsWith('/dashboard/') ||
            currentPath.endsWith('/dashboard/index.html');

        if (!isUnlocked && !isIndexPage) {
            window.location.replace('/dashboard/index.html');
        }
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        const isUnlocked = sessionStorage.getItem('bryt_unlocked') === 'true';
        const currentPath = window.location.pathname.toLowerCase();
        const isIndexPage =
            currentPath.endsWith('/dashboard') ||
            currentPath.endsWith('/dashboard/') ||
            currentPath.endsWith('/dashboard/index.html');

        if (!isUnlocked && !isIndexPage) {
            window.location.replace('/dashboard/index.html');
        }
    }
});

// ==========================================
// 3. NATIVE SPLASH & OTAKIT DISMISSAL HELPER
// ==========================================
function dismissNativeSplashAndNotifyReady() {
    try {
        if (window.Capacitor && window.Capacitor.Plugins) {
            if (window.Capacitor.Plugins.OtaKit && typeof window.Capacitor.Plugins.OtaKit.notifyAppReady === 'function') {
                window.Capacitor.Plugins.OtaKit.notifyAppReady();
            }
            if (window.Capacitor.Plugins.SplashScreen && typeof window.Capacitor.Plugins.SplashScreen.hide === 'function') {
                window.Capacitor.Plugins.SplashScreen.hide();
            }
        }
    } catch (_) {}
}

// ==========================================
// MAIN DOM LOGIC
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    dismissNativeSplashAndNotifyReady();
    setTimeout(dismissNativeSplashAndNotifyReady, 800);

    const unlockScreen = document.getElementById('app-unlock-screen');
    const isUnlocked = sessionStorage.getItem('bryt_unlocked') === 'true';
    const currentPath = window.location.pathname.toLowerCase();
    const isIndexPage =
        currentPath.endsWith('/dashboard') ||
        currentPath.endsWith('/dashboard/') ||
        currentPath.endsWith('/dashboard/index.html');

    let needsAellaAccount = false;
    let aellaPromptScheduled = false;

    const LEGACY_DATA_PLANS = {
        '46': '1GB', '48': '2GB', '49': '3GB', '50': '5GB',
        '44': '500MB', '71': '2GB',
        '69': '1.5GB', '15': '1GB', '17': '2GB', '18': '3GB', '52': '5GB', '21': '10GB',
        '84': '1GB', '35': '500MB', '36': '1GB', '40': '2GB', '37': '3GB', '38': '5GB', '39': '10GB',
        '91': '500MB', '92': '1GB'
    };

    function setUnlockStatus(message, type = 'verifying') {
        const uErr = document.getElementById('unlock-error');
        if (!uErr) return;
        uErr.textContent = message || '';
        uErr.className = 'unlock-status' + (message ? ` is-${type}` : '');
    }

    function maybeShowAellaPrompt() {
        if (!isIndexPage || !needsAellaAccount || aellaPromptScheduled) return;
        if (sessionStorage.getItem('bryt_unlocked') !== 'true') return;
        if (sessionStorage.getItem('bryt_aella_prompt_dismissed') === 'true') return;

        const pinSetup = document.getElementById('pin-setup-overlay');
        if (pinSetup && pinSetup.classList.contains('active')) return;

        const modal = document.getElementById('aella-upgrade-modal');
        if (!modal) return;

        const goBtn = document.getElementById('btn-aella-generate');
        if (goBtn) goBtn.href = '/dashboard/kyc/index.html';

        aellaPromptScheduled = true;
        setTimeout(() => {
            if (
                needsAellaAccount &&
                sessionStorage.getItem('bryt_unlocked') === 'true' &&
                sessionStorage.getItem('bryt_aella_prompt_dismissed') !== 'true'
            ) {
                modal.classList.add('active');
            }
        }, 450);
    }

    const aellaModal = document.getElementById('aella-upgrade-modal');
    const btnAellaLater = document.getElementById('btn-aella-later');
    if (aellaModal && btnAellaLater) {
        const dismissAellaForSession = () => {
            sessionStorage.setItem('bryt_aella_prompt_dismissed', 'true');
            aellaModal.classList.remove('active');
        };
        btnAellaLater.addEventListener('click', dismissAellaForSession);
        aellaModal.addEventListener('click', (e) => {
            if (e.target === aellaModal) dismissAellaForSession();
        });
    }

    function releaseUnlockScreen() {
        document.documentElement.classList.remove('app-locked');
        window.onpopstate = null;
        if (unlockScreen) {
            unlockScreen.style.opacity = '0';
            setTimeout(() => {
                if (unlockScreen.parentNode) unlockScreen.remove();
                maybeShowAellaPrompt();
            }, 300);
        } else {
            maybeShowAellaPrompt();
        }
    }

    if (!isUnlocked && isIndexPage && unlockScreen) {
        document.documentElement.classList.add('app-locked');
        unlockScreen.style.display = 'flex';
        for (let i = 0; i < 10; i++) {
            history.pushState(null, '', location.href);
        }
        window.onpopstate = function () {
            if (sessionStorage.getItem('bryt_unlocked') !== 'true') {
                history.pushState(null, '', location.href);
            }
        };
    } else if (isUnlocked) {
        document.documentElement.classList.remove('app-locked');
    }

    const escapeHtml = (val) => String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const supportTrigger = document.getElementById('support-trigger');
    const supportMenu = document.getElementById('support-menu');
    if (supportTrigger && supportMenu) {
        supportTrigger.addEventListener('click', (e) => {
            e.stopPropagation();
            supportMenu.style.display = supportMenu.style.display === 'block' ? 'none' : 'block';
        });
        document.addEventListener('click', (e) => {
            if (!supportTrigger.contains(e.target) && !supportMenu.contains(e.target)) {
                supportMenu.style.display = 'none';
            }
        });
    }

    if (!window.db || !window.db.auth) {
        setUnlockStatus('Connection issue. Please check your internet and reopen.', 'error');
        return;
    }

    let session = null;
    try {
        const { data } = await window.db.auth.getSession();
        session = data ? data.session : null;
    } catch (_) {
        setUnlockStatus('Connection issue. Please check your internet and try again.', 'error');
        return;
    }

    if (!session) {
        document.documentElement.classList.remove('app-locked');
        window.location.replace('/auth/login.html');
        return;
    }

    const user = session.user;
    let currentBalance = 0;
    let isBalanceHidden = localStorage.getItem('brytpay_balance_hidden') === 'true';
    let unlockKeypadInitialized = false;
    let primaryAccountNumber = '';

    const btnCardCopy = document.getElementById('btn-card-copy');
    const cardAccNumEl = document.getElementById('wallet-va-number');
    if (btnCardCopy) {
        btnCardCopy.addEventListener('click', () => {
            if (primaryAccountNumber) window.copyVirtualAccount(primaryAccountNumber);
        });
    }
    if (cardAccNumEl) {
        cardAccNumEl.addEventListener('click', () => {
            if (primaryAccountNumber) window.copyVirtualAccount(primaryAccountNumber);
        });
    }

    if (!isUnlocked && isIndexPage && unlockScreen) {
        initUnlockKeypad();
    }

    function stripAellaPrefix(aellaName, fallbackFullName) {
        const cleaned = String(aellaName || '')
            .replace(/^BRYT\s*Pay\s*[-/]?\s*/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        return cleaned || String(fallbackFullName || 'BRYT Pay User').trim();
    }

    function pickPrimaryAccount(profile) {
        const legacyTopifyName = profile.virtual_account_name || profile.full_name || 'BRYT Pay User';

        if (profile.aella_account_number) {
            return {
                bank: 'Aella Microfinance Bank',
                acc: String(profile.aella_account_number).trim(),
                name: stripAellaPrefix(profile.aella_account_name, profile.full_name)
            };
        }
        if (profile.palmpay_account_number) {
            return { bank: 'PalmPay', acc: String(profile.palmpay_account_number).trim(), name: legacyTopifyName };
        }
        if (profile.payvessel_palmpay_account_number) {
            return { bank: 'PalmPay', acc: String(profile.payvessel_palmpay_account_number).trim(), name: 'BRYT Pay (Nexpay)' };
        }
        if (profile.moniepoint_account_number) {
            return { bank: 'Moniepoint', acc: String(profile.moniepoint_account_number).trim(), name: legacyTopifyName };
        }
        if (profile.psb9_account_number) {
            return { bank: '9Payment Service Bank (9PSB)', acc: String(profile.psb9_account_number).trim(), name: 'PAYVESSEL/BRYT Pay' };
        }
        return null;
    }

    async function loadDashboardPassportAvatar(profile) {
        if (!profile || !profile.avatar_path || Number(profile.kyc_tier || 0) < 2) return;
        try {
            const { data: signed } = await window.db.storage
                .from('kyc-selfies')
                .createSignedUrl(profile.avatar_path, 3600);
            if (!signed?.signedUrl) return;

            const targets = [
                document.querySelector('.profile-avatar'),
                document.getElementById('unlock-avatar')
            ].filter(Boolean);

            targets.forEach((el) => {
                el.style.overflow = 'hidden';
                el.textContent = '';
                const img = document.createElement('img');
                img.src = signed.signedUrl;
                img.alt = 'Profile photo';
                img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:50%;';
                el.appendChild(img);
            });
        } catch (_) {}
    }

    async function handleAppLaunch() {
        try {
            const [profileRes, hasPinRes] = await Promise.all([
                window.db
                    .from('profiles')
                    .select('full_name, account_id, kyc_tier, avatar_path, aella_account_number, aella_account_name, psb9_account_number, palmpay_account_number, payvessel_palmpay_account_number, moniepoint_account_number, virtual_account_name')
                    .eq('id', user.id)
                    .single(),
                window.db.rpc('has_user_pin')
            ]);

            const data = profileRes.data;
            const hasPin = hasPinRes.data;

            if (profileRes.error || !data) {
                if (!isUnlocked) {
                    setUnlockStatus('Slow network. Please enter your PIN or refresh.', 'error');
                }
                return;
            }

            const greetingEl = document.getElementById('user-greeting');
            const displayIdEl = document.getElementById('display-account-id');
            const unlockAvatar = document.getElementById('unlock-avatar');
            const unlockNameEl = document.getElementById('unlock-email');

            if (greetingEl) {
                greetingEl.textContent = data.full_name ? data.full_name.split(' ')[0] : 'User';
                greetingEl.classList.remove('skeleton');
            }
            if (unlockAvatar) {
                unlockAvatar.textContent = data.full_name ? data.full_name.charAt(0).toUpperCase() : 'U';
            }
            if (unlockNameEl) {
                unlockNameEl.textContent = data.full_name || 'User';
            }
            if (displayIdEl && data.account_id) {
                displayIdEl.textContent = data.account_id;
            }

            loadDashboardPassportAvatar(data);

            const primaryAcc = pickPrimaryAccount(data);
            const vaStrip = document.getElementById('wallet-va-strip');
            const vaBankEl = document.getElementById('wallet-va-bank');
            const vaNumEl = document.getElementById('wallet-va-number');
            const vaNameEl = document.getElementById('wallet-va-name');

            if (vaStrip && vaBankEl && vaNumEl && vaNameEl) {
                if (primaryAcc) {
                    primaryAccountNumber = primaryAcc.acc;
                    vaBankEl.textContent = primaryAcc.bank;
                    vaNumEl.textContent = primaryAcc.acc;
                    vaNameEl.textContent = primaryAcc.name;
                    vaStrip.style.display = 'block';
                } else {
                    primaryAccountNumber = '';
                    vaStrip.style.display = 'none';
                }
            }

            needsAellaAccount = !data.aella_account_number;

            if (hasPin === false) {
                sessionStorage.setItem('bryt_unlocked', 'true');
                document.documentElement.classList.remove('app-locked');
                window.onpopstate = null;
                if (unlockScreen) unlockScreen.style.display = 'none';
                if (!isIndexPage) {
                    window.location.replace('/dashboard/index.html');
                    return;
                }
                initPinSetup();
            } else if (!isUnlocked) {
                if (!isIndexPage) {
                    window.location.replace('/dashboard/index.html');
                    return;
                }
                if (unlockScreen) unlockScreen.style.display = 'flex';
                initUnlockKeypad();
            } else {
                maybeShowAellaPrompt();
            }
        } catch (_) {
            if (!isUnlocked) {
                setUnlockStatus('Slow network. Please enter your PIN to continue.', 'error');
            }
        }
    }

    handleAppLaunch();

    // ==========================================
    // SERVER-SIDE UNLOCK KEYPAD (5-Attempt Lockout)
    // ==========================================
    function initUnlockKeypad() {
        if (unlockKeypadInitialized) return;
        unlockKeypadInitialized = true;

        const uDots = document.querySelectorAll('.u-dot');
        const uBtns = document.querySelectorAll('.u-key');
        let enteredPin = '';
        let isVerifying = false;

        function updateUDots() {
            uDots.forEach((dot, idx) => {
                if (idx < enteredPin.length) dot.classList.add('filled');
                else dot.classList.remove('filled');
            });

            if (enteredPin.length === 4 && !isVerifying) {
                verifyUnlock();
            }
        }

        async function verifyUnlock() {
            isVerifying = true;
            setUnlockStatus('Verifying...', 'verifying');

            try {
                const { data, error } = await window.db.rpc('verify_user_pin', { p_pin: enteredPin });
                if (error) throw error;

                if (data && data.success) {
                    setUnlockStatus('Verified ✓', 'success');
                    sessionStorage.setItem('bryt_unlocked', 'true');
                    setTimeout(() => { releaseUnlockScreen(); }, 180);
                    return;
                }

                setUnlockStatus(data?.message || 'Incorrect PIN', 'error');
                enteredPin = '';
                const display = unlockScreen ? unlockScreen.querySelector('.pin-display') : document.querySelector('.pin-display');
                if (display) {
                    display.style.transform = 'translateX(10px)';
                    setTimeout(() => { display.style.transform = 'translateX(-10px)'; }, 50);
                    setTimeout(() => { display.style.transform = 'translateX(10px)'; }, 100);
                    setTimeout(() => { display.style.transform = 'translateX(0)'; }, 150);
                }
            } catch (_) {
                setUnlockStatus('Connection issue. Please try again.', 'error');
                enteredPin = '';
            } finally {
                isVerifying = false;
                updateUDots();
            }
        }

        uBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                if (isVerifying) return;
                setUnlockStatus('');
                const val = btn.getAttribute('data-val');
                if (val === 'back') enteredPin = enteredPin.slice(0, -1);
                else if (/^\d$/.test(val) && enteredPin.length < 4) enteredPin += val;
                updateUDots();
            });
        });

        const unlockLogoutBtn = document.getElementById('btn-unlock-logout');
        if (unlockLogoutBtn) {
            unlockLogoutBtn.addEventListener('click', async () => {
                unlockLogoutBtn.textContent = 'Signing out...';
                sessionStorage.clear();
                document.documentElement.classList.remove('app-locked');
                await window.db.auth.signOut();
                window.location.replace('/auth/login.html');
            });
        }
    }

    // ==========================================
    // INLINE UNLOCK RECOVERY (FORGOT PIN)
    // ==========================================
    const btnTriggerForgot = document.getElementById('btn-trigger-forgot-pin');
    const mainView = document.getElementById('unlock-main-view');
    const recView = document.getElementById('unlock-recovery-view');

    if (btnTriggerForgot && mainView && recView) {
        btnTriggerForgot.addEventListener('click', () => {
            mainView.style.display = 'none';
            recView.style.display = 'block';
        });

        document.getElementById('btn-cancel-recovery').addEventListener('click', () => {
            recView.style.display = 'none';
            mainView.style.display = 'block';
            document.getElementById('unlock-recovery-step1').style.display = 'block';
            document.getElementById('unlock-recovery-step2').style.display = 'none';
            document.getElementById('unlock-recovery-desc').textContent = 'Click below to send a secure 6-digit recovery code to your registered email.';
        });

        const btnUnlockSend = document.getElementById('btn-unlock-send-otp');
        btnUnlockSend.addEventListener('click', async () => {
            btnUnlockSend.disabled = true; btnUnlockSend.textContent = 'Sending...';
            try {
                const { data, error } = await window.db.functions.invoke('reset-pin', { body: { action: 'send' } });
                if (error) throw error;
                if (data && data.error) throw new Error(data.error);

                document.getElementById('unlock-recovery-step1').style.display = 'none';
                document.getElementById('unlock-recovery-step2').style.display = 'block';
                const descEl = document.getElementById('unlock-recovery-desc');
                descEl.textContent = '';
                const sp = document.createElement('span');
                sp.style.cssText = 'color: #10b981; font-weight: bold;';
                sp.textContent = 'Code sent!';
                descEl.appendChild(sp);
                descEl.appendChild(document.createTextNode(' Enter the 6-digit code and your new PIN.'));
            } catch (err) {
                alert(err?.message || 'Unable to send recovery code right now. Please try again.');
            }
            btnUnlockSend.disabled = false; btnUnlockSend.textContent = 'Send Recovery Code';
        });

        const btnUnlockVerify = document.getElementById('btn-unlock-verify-otp');
        btnUnlockVerify.addEventListener('click', async () => {
            const otp = document.getElementById('unlock-recovery-otp').value.replace(/\D/g, '');
            const newPin = document.getElementById('unlock-recovery-newpin').value.replace(/\D/g, '');

            if (!/^\d{6}$/.test(otp)) return alert('Please enter the 6-digit code from your email.');
            if (!/^\d{4}$/.test(newPin)) return alert('Your new PIN must be exactly 4 digits.');

            btnUnlockVerify.disabled = true; btnUnlockVerify.textContent = 'Verifying...';

            try {
                const { data, error } = await window.db.functions.invoke('reset-pin', { body: { action: 'verify', otp, newPin } });
                if (error) throw error;
                if (data && data.error) throw new Error(data.error);

                sessionStorage.setItem('bryt_unlocked', 'true');
                releaseUnlockScreen();
            } catch (err) {
                alert(err?.message || 'Could not verify code. Please check the code and try again.');
                btnUnlockVerify.disabled = false; btnUnlockVerify.textContent = 'Verify & Reset PIN';
            }
        });
    }

    // ==========================================
    // INITIALIZE PIN SETUP (FIRST TIME)
    // ==========================================
    function initPinSetup() {
        const overlay = document.getElementById('pin-setup-overlay');
        const dots = document.querySelectorAll('.pin-dot:not(.u-dot)');
        const keypadBtns = document.querySelectorAll('.keypad-btn:not(.u-key)');
        const saveBtn = document.getElementById('btn-save-pin');
        let currentPin = '';

        if (!overlay) return;
        overlay.classList.add('active');

        function updateDots() {
            dots.forEach((dot, idx) => {
                if (idx < currentPin.length) dot.classList.add('filled');
                else dot.classList.remove('filled');
            });
            saveBtn.disabled = currentPin.length !== 4;
        }

        keypadBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const val = btn.getAttribute('data-val');
                if (val === 'back') currentPin = currentPin.slice(0, -1);
                else if (/^\d$/.test(val) && currentPin.length < 4) currentPin += val;
                updateDots();
            });
        });

        saveBtn.addEventListener('click', async () => {
            if (!/^\d{4}$/.test(currentPin)) return;
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';

            const { error } = await window.db.from('profiles').update({ transaction_pin: currentPin }).eq('id', user.id);

            if (error) {
                alert('Connection error. Please try again.');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save PIN';
            } else {
                saveBtn.style.background = '#10b981';
                saveBtn.textContent = 'PIN Saved! ✓';
                setTimeout(() => {
                    overlay.classList.remove('active');
                    maybeShowAellaPrompt();
                }, 1000);
            }
        });
    }

    window.showToast = function (message, type = 'success') {
        const toast = document.getElementById('bryt-toast');
        const toastText = document.getElementById('toast-text');
        const iconWrap = document.getElementById('toast-icon-wrap');

        if (!toast || !toastText || !iconWrap) return;

        toast.className = `bryt-toast toast-${type}`;
        iconWrap.textContent = '';

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '14'); svg.setAttribute('height', '14');
        svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '3');

        if (type === 'success') {
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12'); svg.appendChild(poly);
        } else {
            const l1 = document.createElementNS(svgNS, 'line'); l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line'); l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1); svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);
        toastText.textContent = message;
        toast.classList.add('show');

        setTimeout(() => toast.classList.remove('show'), 4000);
    };

    window.copyVirtualAccount = function (accNo) {
        if (!accNo || accNo === '0000000000') return;

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(accNo).then(() => { window.showToast(`Copied ${accNo} to clipboard!`, 'success'); });
        } else {
            const temp = document.createElement('textarea'); temp.value = accNo; document.body.appendChild(temp);
            temp.select(); document.execCommand('copy'); document.body.removeChild(temp);
            window.showToast(`Copied ${accNo} to clipboard!`, 'success');
        }
    };

    async function checkUnreadNotifications() {
        const notifDot = document.getElementById('notif-dot');
        if (!notifDot) return;
        try {
            const { data, error } = await window.db
                .from('user_notifications')
                .select('id, user_id')
                .or(`user_id.eq.${user.id},user_id.is.null`)
                .eq('is_read', false);
            if (error || !data) return;
            let localRead = [];
            try { localRead = JSON.parse(localStorage.getItem('bryt_read_notifs') || '[]'); } catch (_) {}
            if (!Array.isArray(localRead)) localRead = [];
            const hasUnread = data.some(notif => (notif.user_id === null ? !localRead.includes(notif.id) : true));
            notifDot.classList.toggle('active', hasUnread);
        } catch (_) {}
    }

    const hour = new Date().getHours();
    const greetingTime = document.getElementById('greeting-time');
    if (greetingTime) {
        if (hour < 12) greetingTime.textContent = 'Good morning,';
        else if (hour < 18) greetingTime.textContent = 'Good afternoon,';
        else greetingTime.textContent = 'Good evening,';
    }

    async function loadWallet() {
        try {
            const { data } = await window.db.from('wallets').select('balance').eq('user_id', user.id).single();
            if (data) currentBalance = parseFloat(data.balance) || 0;
        } catch (_) {} finally {
            updateBalanceUI(isBalanceHidden);
            const balanceAmount = document.getElementById('balance-amount');
            if (balanceAmount) balanceAmount.classList.remove('skeleton');
        }
    }

    function formatCurrency(amount) { return parseFloat(amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

    const toggleBtn = document.getElementById('toggle-balance');
    const balanceAmount = document.getElementById('balance-amount');
    const balanceCurrency = document.getElementById('balance-currency');

    function updateBalanceUI(hidden) {
        if (!balanceAmount) return;
        if (hidden) {
            balanceAmount.textContent = '••••••••';
            if (balanceCurrency) balanceCurrency.style.display = 'none';
            if (toggleBtn) toggleBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';
        } else {
            balanceAmount.textContent = formatCurrency(currentBalance);
            if (balanceCurrency) balanceCurrency.style.display = 'inline';
            if (toggleBtn) toggleBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
        }
    }

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            isBalanceHidden = !isBalanceHidden;
            localStorage.setItem('brytpay_balance_hidden', isBalanceHidden);
            updateBalanceUI(isBalanceHidden);
        });
    }

    const isCreditTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || tx.recipient || '').toLowerCase();
        const t = (tx.type || '').toLowerCase();
        const isMetadataCredit = tx.metadata && tx.metadata.transaction_type === 'credit';
        return isMetadataCredit || t === 'credit' || s.includes('fund') || s.includes('deposit') || s.includes('topup') || p.includes('paystack') || p.includes('flutterwave') || p.includes('payvessel') || p.includes('topup');
    };

    const isA2cTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return Boolean(tx.metadata && tx.metadata.a2c) || ref.startsWith('BRYT_A2C_') || s.includes('airtime to cash');
    };

    const isCivilDocTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return ref.startsWith('DOC_') || p.includes('bryt documents') || s.includes('birth certificate') || s.includes('state of origin');
    };

    const isElectricityTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const t = (tx.type || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return ref.startsWith('BRYT_ELC_') || s.includes('electric') || t.includes('electric');
    };

    const isCableTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return ref.startsWith('BRYT_TV_') || /\btv\b/.test(s) || s.includes('dstv') || s.includes('gotv') || s.includes('startimes') || s.includes('showmax') || p.includes('dstv') || p.includes('gotv') || p.includes('startimes') || p.includes('showmax');
    };

    const isInternalVendor = (val) => {
        const up = String(val || '').toUpperCase();
        return !up || up === 'SELF' || up.includes('CHEAPDATAHUB') || up.includes('VTPASS') || up.includes('INLOMAX');
    };

    const extractShortDataSize = (tx) => {
        const notes = String(tx.admin_notes || '');
        const inlMatch = notes.match(/Inlomax Data \[[^\]]+\]:\s*([^|(]+)/i);
        if (inlMatch && inlMatch[1]) return inlMatch[1].trim().toUpperCase();
        const legacyMatch = notes.match(/Plan ID:\s*(\d+)/i);
        if (legacyMatch && Object.hasOwn(LEGACY_DATA_PLANS, legacyMatch[1])) return LEGACY_DATA_PLANS[legacyMatch[1]];
        return '';
    };

    const formatRef = (ref) => {
        if (!ref) return 'N/A';
        return ref.length > 18 ? `${ref.slice(0, 7)}...${ref.slice(-6)}` : ref;
    };

    const getCleanTitle = (tx) => {
        if (isA2cTx(tx)) {
            const net = (tx.metadata?.network || tx.provider || 'MTN').toString().toUpperCase();
            return `${net} AIRTIME TO CASH`;
        }
        if (isCreditTx(tx)) return 'WALLET FUNDING';

        const txType = (tx.type || '').toLowerCase();
        const srvType = (tx.service_type || '').toLowerCase();
        const provider = (tx.provider || tx.network_or_operator || '').toUpperCase();
        const provLower = provider.toLowerCase();
        const notes = (tx.admin_notes || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();

        if (isCivilDocTx(tx)) return tx.service_type ? tx.service_type.toUpperCase() : 'OFFICIAL DOCUMENT';
        if (isElectricityTx(tx)) {
            const disco = (tx.service_type || '').replace(/electricity/gi, '').trim().toUpperCase();
            return disco ? `${disco} ELECTRICITY` : 'ELECTRICITY BILL';
        }
        if (isCableTx(tx)) {
            const cleanTv = (tx.service_type || '').replace(/tv/gi, '').trim().toUpperCase();
            if (cleanTv && !isInternalVendor(cleanTv)) return `${cleanTv} SUBSCRIPTION`;
            if (!isInternalVendor(provider)) return `${provider} SUBSCRIPTION`;
            return 'CABLE TV SUBSCRIPTION';
        }
        if (srvType.includes('certificate')) return srvType.toUpperCase();
        if (
            srvType.includes('education') || srvType.includes('waec') || srvType.includes('neco') ||
            srvType.includes('nabteb') || srvType.includes('nbais') || srvType.includes('examinify') ||
            provLower.includes('nbais') || provLower.includes('examinify') || txType.includes('education')
        ) {
            let examName = provider;
            if (isInternalVendor(examName)) {
                if (notes.includes('examinify')) examName = 'EXAMINIFY TOKEN';
                else if (notes.includes('nbais')) examName = 'NBAIS';
                else if (notes.includes('nabteb')) examName = 'NABTEB';
                else if (notes.includes('neco')) examName = 'NECO';
                else if (notes.includes('waec')) examName = 'WAEC';
                else examName = 'EXAM';
            }
            if (examName.includes('PIN') || examName.includes('TOKEN')) return examName;
            return `${examName} PIN PURCHASE`;
        }

        if (ref.startsWith('JMB_') || ref.startsWith('JMB-') || txType === 'jamb_order' || srvType.includes('jamb') || srvType.includes('admission') || srvType.includes('profile code')) return tx.service_type ? tx.service_type.toUpperCase() : 'JAMB SERVICE';
        if (ref.startsWith('NIN_') || txType === 'nin_order' || srvType.includes('nin') || srvType.includes('slip')) return tx.service_type ? tx.service_type.toUpperCase() : 'NIN SERVICE';

        if (srvType.includes('airtime') || txType.includes('airtime')) {
            let net = srvType.replace(/airtime/gi, '').trim().toUpperCase();
            if (isInternalVendor(net)) net = (tx.network_or_operator || '').toUpperCase();
            if (isInternalVendor(net) && !isInternalVendor(provider)) net = provider;
            return !isInternalVendor(net) ? `${net} AIRTIME` : 'AIRTIME TOP-UP';
        }
        if (srvType.includes('data') || txType.includes('data')) {
            let net = srvType.replace(/data/gi, '').replace(/-/g, ' ').trim().toUpperCase();
            if (isInternalVendor(net)) net = (tx.network_or_operator || '').toUpperCase();
            if (isInternalVendor(net) && !isInternalVendor(provider)) net = provider;
            const size = extractShortDataSize(tx);
            if (!isInternalVendor(net) && size) return `${net} ${size} DATA`;
            if (!isInternalVendor(net)) return `${net} DATA BUNDLE`;
            return size ? `${size} DATA BUNDLE` : 'DATA BUNDLE';
        }

        if (srvType === 'bank_transfer') return `TRANSFER TO ${provider}`;

        let clean = (tx.service_type || tx.recipient || 'PAYMENT')
            .replace(/vtpass|cheapdatahub|inlomax|external_checkout/gi, '')
            .replace(/[:\-_]/g, ' ')
            .trim()
            .toUpperCase();
        if (isInternalVendor(clean)) clean = !isInternalVendor(provider) ? provider : 'PAYMENT';
        return clean;
    };

    const getTransactionIcon = (tx) => {
        const raw = `${tx.type || ''} ${tx.service_type || ''} ${tx.recipient || ''} ${tx.provider || ''} ${tx.admin_notes || ''} ${tx.reference || ''}`.toLowerCase();

        if (isElectricityTx(tx)) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(29, 94, 208, 0.1); color: var(--bryt-primary); border: 1px solid rgba(29, 94, 208, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg></div>`;
        }

        if (isCivilDocTx(tx)) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(29, 94, 208, 0.1); color: var(--bryt-primary); border: 1px solid rgba(29, 94, 208, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><circle cx="10" cy="14" r="2"></circle><path d="M14 17l2 2"></path></svg></div>`;
        }

        let logoFile = null;
        if (isA2cTx(tx)) logoFile = raw.includes('airtel') ? 'airtel-logo.png' : 'mtn-logo.png';
        else if (raw.includes('cbt')) logoFile = 'brytcbtsim-logo.png';
        else if (raw.includes('dgm')) logoFile = 'brytdgm-logo.png';
        else if (raw.includes('mtn')) logoFile = 'mtn-logo.png';
        else if (raw.includes('airtel')) logoFile = 'airtel-logo.png';
        else if (raw.includes('glo')) logoFile = 'glo-logo.png';
        else if (raw.includes('9mobile') || raw.includes('etisalat')) logoFile = '9mob-logo.png';
        else if (raw.includes('dstv')) logoFile = 'dstv-logo.png';
        else if (raw.includes('gotv')) logoFile = 'gotv-logo.png';
        else if (raw.includes('startimes')) logoFile = 'startimes-logo.png';
        else if (raw.includes('showmax')) logoFile = 'showmax-logo.png';
        else if (raw.includes('waec')) logoFile = 'waec-logo.png';
        else if (raw.includes('neco')) logoFile = 'neco-logo.png';
        else if (raw.includes('nabteb')) logoFile = 'nabteb-logo.png';
        else if (raw.includes('nbais')) logoFile = 'nbais-logo.png';
        else if (raw.includes('examinify')) logoFile = 'examinify-logo.png';
        else if (raw.includes('jmb_') || raw.includes('jmb-') || raw.includes('jamb') || raw.includes('admission') || raw.includes('result') || raw.includes('profile code')) logoFile = 'jamb-logo.png';
        else if (raw.includes('nin_') || raw.includes('nin') || raw.includes('slip')) logoFile = 'nimc-logo.png';

        if (logoFile) return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: #ffffff; border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; padding: 4px;"><img src="../assets/img/${logoFile}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" onerror="this.onerror=null;this.src='../assets/img/brytpay-logo1.png'"></div>`;
        if (isCreditTx(tx)) return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(16, 185, 129, 0.1); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg></div>`;
        if (raw.includes('bank_transfer') || raw.includes('transfer')) return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(29, 94, 208, 0.1); color: var(--bryt-primary); border: 1px solid rgba(29, 94, 208, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg></div>`;

        return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: var(--bg-color); color: #64748b; border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg></div>`;
    };

    async function loadTransactions() {
        const container = document.getElementById('transactions-container');
        if (!container) return;

        try {
            const { data, error } = await window.db.from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5);

            if (error || !data || data.length === 0) {
                container.innerHTML = '<div class="empty-state" style="padding: 2rem; text-align: center; color: #94a3b8; font-size: 0.85rem;">No recent activity found.</div>';
                return;
            }

            let html = '';
            data.forEach(tx => {
                const date = new Date(tx.created_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                const brandLogo = getTransactionIcon(tx);
                const serviceName = escapeHtml(getCleanTitle(tx));
                const isCredit = isCreditTx(tx) || isA2cTx(tx) || (tx.status || '').toLowerCase() === 'refunded';

                const st = (tx.status || '').toLowerCase();
                let displayStatus = 'Successful';
                let statusStyle = 'background: rgba(16, 185, 129, 0.1); color: #16a34a; border: 1px solid rgba(16, 185, 129, 0.2);';

                if (st === 'pending' || st === 'processing') {
                    displayStatus = 'Pending';
                    statusStyle = 'background: rgba(234, 179, 8, 0.1); color: #ca8a04; border: 1px solid rgba(234, 179, 8, 0.2);';
                } else if (st === 'failed' || st === 'reversed' || st === 'cancelled') {
                    displayStatus = 'Failed';
                    statusStyle = 'background: rgba(239, 68, 68, 0.1); color: #dc2626; border: 1px solid rgba(239, 68, 68, 0.2);';
                } else if (st === 'refunded') {
                    displayStatus = 'Refunded';
                }

                const sign = isCredit ? '+' : '-';
                const amountColor = isCredit ? '#10b981' : 'var(--text-main)';

                html += `
                    <a href="/dashboard/receipt/index.html?id=${encodeURIComponent(tx.id)}" class="tx-row" style="display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid var(--border-light); gap: 10px; cursor: pointer; text-decoration: none; color: inherit;">
                        <div class="tx-left" style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                            ${brandLogo}
                            <div style="min-width: 0; flex: 1;">
                                <div style="font-weight: 800; font-size: 0.82rem; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2;">${serviceName}</div>
                                <div style="font-size: 0.65rem; color: #64748b; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 3px;">${escapeHtml(date)} · Ref: ${escapeHtml(formatRef(tx.reference || tx.external_reference))}</div>
                            </div>
                        </div>
                        <div class="tx-right" style="text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
                            <div style="font-weight: 800; font-size: 0.88rem; color: ${amountColor}; letter-spacing: -0.3px; white-space: nowrap;">${sign}₦${formatCurrency(tx.amount)}</div>
                            <span style="display: inline-block; font-size: 0.62rem; font-weight: 800; padding: 3px 8px; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.4px; ${statusStyle}">${displayStatus}</span>
                        </div>
                    </a>
                `;
            });
            container.innerHTML = html;
        } catch (_) {} finally {
            container.classList.remove('skeleton');
        }
    }

    async function managePushConsent() {
        const consentUI = document.getElementById('push-consent-ui');
        const btnAllow = document.getElementById('btn-allow-push');
        const btnDeny = document.getElementById('btn-deny-push');
        if (!consentUI) return;
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

        const dismissedUntil = localStorage.getItem('bryt_push_dismissed_until');
        if (dismissedUntil && Date.now() < parseInt(dismissedUntil, 10)) return;
        if (Notification.permission === 'granted' || Notification.permission === 'denied') return;

        setTimeout(() => { consentUI.classList.add('active'); }, 1500);

        btnDeny.addEventListener('click', () => {
            consentUI.classList.remove('active');
            localStorage.setItem('bryt_push_dismissed_until', (Date.now() + 172800000).toString());
        });

        btnAllow.addEventListener('click', async () => {
            btnAllow.textContent = 'Connecting...';
            btnAllow.disabled = true;
            try {
                const permission = await Notification.requestPermission();
                if (permission !== 'granted') { consentUI.classList.remove('active'); return; }
                const registration = await navigator.serviceWorker.ready;
                const VAPID_PUBLIC_KEY = 'BLfbGDEa2tl28dIanGQ5KffDXg9rEuSdyI49VurFSGZyef8h1Gg3B-uf6-B6BuBZfYz1bCt0VPiybjqodHC5gKk';
                const urlBase64ToUint8Array = (base64String) => {
                    const padding = '='.repeat((4 - base64String.length % 4) % 4);
                    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
                    const rawData = window.atob(base64);
                    const outputArray = new Uint8Array(rawData.length);
                    for (let i = 0; i < rawData.length; ++i) { outputArray[i] = rawData.charCodeAt(i); }
                    return outputArray;
                };
                const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
                await window.db.from('push_subscriptions').insert({ user_id: user.id, subscription: subscription });
                btnAllow.textContent = 'Connected! ✓';
                btnAllow.style.background = '#10b981';
                setTimeout(() => { consentUI.classList.remove('active'); }, 1000);
            } catch (_) {}
        });
    }

    checkUnreadNotifications();
    loadWallet();
    loadTransactions();
    managePushConsent();
});