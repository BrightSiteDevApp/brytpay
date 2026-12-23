document.addEventListener('DOMContentLoaded', async () => {
    // ==========================================
    // 🧹 MASTER SECURITY RESET
    // ==========================================
    sessionStorage.removeItem('bryt_unlocked');

    // ==========================================
    // 🚀 TEST & REVIEWER OVERRIDE CONFIG
    // ==========================================
    const TEST_REVIEWER_EMAILS = [
        'test@gmail.com',
        'test@brytpay.name.ng',
        'test@brytpay.com'
    ];
    const TEST_OTP = '123456';

    const PWD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    // ==========================================
    // 🛡️ SMART REDIRECT HELPER (Anti-Open Redirect)
    // ==========================================
    const handleSmartRedirect = () => {
        const urlParams = new URLSearchParams(window.location.search);
        const redirectUrl = urlParams.get('redirect');

        if (redirectUrl && redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')) {
            window.location.href = decodeURIComponent(redirectUrl);
        } else {
            window.location.href = '/dashboard/index.html';
        }
    };

    // ==========================================
    // ⏱️ INSTANT SESSION CHECK (Web Version)
    // ==========================================
    const { data: { session } } = await window.db.auth.getSession();
    if (session) {
        handleSmartRedirect();
        return;
    }

    const errorEl = document.getElementById('auth-error');
    const successEl = document.getElementById('auth-success');

    const hideMessages = () => {
        if (errorEl) errorEl.style.display = 'none';
        if (successEl) successEl.style.display = 'none';
    };

    const showError = (msg) => {
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.style.display = 'block';
            errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (successEl) successEl.style.display = 'none';
    };

    const showSuccess = (msg) => {
        if (successEl) {
            successEl.textContent = msg;
            successEl.style.display = 'block';
        }
        if (errorEl) errorEl.style.display = 'none';
    };

    // ==========================================
    // 💬 HUMAN-FRIENDLY ERROR TRANSLATOR
    // ==========================================
    const formatAuthError = (err, context = 'general') => {
        const raw = String(err?.message || err || '').toLowerCase();

        // Network & connectivity issues
        if (
            raw.includes('failed to fetch') ||
            raw.includes('networkerror') ||
            raw.includes('network request failed') ||
            raw.includes('load failed') ||
            raw.includes('fetch')
        ) {
            return 'Connection issue. Please check your internet connection and try again.';
        }

        // Rate limiting / cooldowns
        if (
            raw.includes('rate limit') ||
            raw.includes('too many requests') ||
            raw.includes('only request this after') ||
            raw.includes('over_email_send_rate_limit') ||
            raw.includes('over_request_rate_limit')
        ) {
            return 'Too many attempts right now. Please wait about 60 seconds and try again.';
        }

        // Duplicate email
        if (
            raw.includes('user already registered') ||
            raw.includes('already been registered') ||
            raw.includes('email already')
        ) {
            return 'This email address is already registered on BRYT Pay. Please sign in instead.';
        }

        // Duplicate phone / unique constraint
        if (raw.includes('duplicate key') || raw.includes('phone_number')) {
            return 'This phone number is already registered on BRYT Pay with another account. Please sign in or use a different number.';
        }

        // Masked Supabase signup trigger failure
        if (raw.includes('database error saving new user') || raw.includes('database error')) {
            return 'We could not complete your sign-up. This phone number or email may already be linked to another BRYT Pay account — please try signing in or contact support.';
        }

        // Invalid login credentials
        if (raw.includes('invalid login credentials') || raw.includes('invalid_credentials')) {
            return 'Incorrect email address or password. Please check your details and try again.';
        }

        // Unverified email
        if (raw.includes('email not confirmed')) {
            return 'Your email address has not been verified yet. Please check your inbox for your 6-digit verification code.';
        }

        // Account suspended / banned
        if (raw.includes('banned') || raw.includes('suspended') || raw.includes('disabled')) {
            return 'This account is currently restricted. Please contact BRYT Pay support on WhatsApp (0915 337 5488).';
        }

        // OTP verification errors
        if (
            context === 'otp' ||
            raw.includes('otp_expired') ||
            raw.includes('token has expired') ||
            raw.includes('invalid token')
        ) {
            return 'That 6-digit code is incorrect or has expired. Please double-check your email or request a new code.';
        }

        // Password reset: same password
        if (raw.includes('different from the old password') || raw.includes('same_password')) {
            return 'Please choose a new password that is different from your previous password.';
        }

        // Weak password
        if (raw.includes('password should be at least') || raw.includes('weak_password')) {
            return 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number.';
        }

        // Invalid email format
        if (raw.includes('unable to validate email') || raw.includes('invalid email') || raw.includes('email_address_invalid')) {
            return 'Please enter a valid email address.';
        }

        // Clean contextual fallbacks (never expose raw technical strings)
        if (context === 'signup') {
            return 'We could not create your account right now. Please check your details and try again.';
        }
        if (context === 'login') {
            return 'We could not sign you in right now. Please check your email and password and try again.';
        }
        if (context === 'reset') {
            return 'We could not complete your password reset right now. Please request a fresh code and try again.';
        }
        return 'Something went wrong. Please try again in a moment.';
    };

    // Enforce digits-only on phone and OTP inputs
    ['phone', 'signup-otp-code', 'login-otp-code', 'reset-otp'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => {
                el.value = el.value.replace(/\D/g, '');
            });
        }
    });

    // ==========================================
    // --- PASSWORD VISIBILITY TOGGLE ---
    // ==========================================
    document.querySelectorAll('.toggle-password').forEach((toggle) => {
        toggle.addEventListener('click', function () {
            const input = this.previousElementSibling;
            if (input.type === 'password') {
                input.type = 'text';
                this.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
            } else {
                input.type = 'password';
                this.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
            }
        });
    });

    // ==========================================
    // --- SIGN UP LOGIC ---
    // ==========================================
    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
        let regEmail = '';
        let regName = '';
        let regPhone = '';

        const pwdInput = document.getElementById('password');
        const confirmPwdInput = document.getElementById('confirm-password');
        const pwdHint = document.getElementById('pwd-hint');
        const pwdMatchHint = document.getElementById('pwd-match-hint');

        const checkMatch = () => {
            if (!confirmPwdInput.value) {
                pwdMatchHint.textContent = '';
                pwdMatchHint.className = 'password-hint';
                return;
            }
            if (confirmPwdInput.value === pwdInput.value) {
                pwdMatchHint.textContent = '✓ Passwords match';
                pwdMatchHint.className = 'password-hint valid';
            } else {
                pwdMatchHint.textContent = 'Passwords do not match.';
                pwdMatchHint.className = 'password-hint invalid';
            }
        };

        pwdInput.addEventListener('input', () => {
            if (PWD_REGEX.test(pwdInput.value)) {
                pwdHint.textContent = '✓ Password is strong';
                pwdHint.className = 'password-hint valid';
            } else {
                pwdHint.textContent = 'Min 8 chars, 1 uppercase, 1 lowercase, 1 number.';
                pwdHint.className = 'password-hint invalid';
            }
            checkMatch();
        });

        confirmPwdInput.addEventListener('input', checkMatch);

        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('signup-btn');

            regName = document.getElementById('fullname').value.trim();
            regPhone = document.getElementById('phone').value.replace(/\D/g, '').trim();
            regEmail = document.getElementById('email').value.trim().toLowerCase();
            const pwd = pwdInput.value;
            const confirmPwd = confirmPwdInput.value;
            const isTestAccount = TEST_REVIEWER_EMAILS.includes(regEmail);

            // Capture & Sanitize Referral Code
            const refCodeInput = document.getElementById('referral-code');
            const refCode = refCodeInput ? refCodeInput.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';

            if (regName.length < 2) {
                return showError('Please enter your full name.');
            }
            if (!/^\d{11}$/.test(regPhone)) {
                return showError('Please enter a valid 11-digit phone number (e.g. 08012345678).');
            }
            if (!EMAIL_REGEX.test(regEmail)) {
                return showError('Please enter a valid email address.');
            }
            if (refCode && refCode.length !== 4) {
                return showError('Referral code must be 4 characters, or leave it blank.');
            }
            if (!isTestAccount && !PWD_REGEX.test(pwd)) {
                return showError('Password must be at least 8 characters with 1 uppercase letter, 1 lowercase letter, and 1 number.');
            }
            if (pwd !== confirmPwd) {
                return showError('Passwords do not match. Please re-enter them.');
            }

            btn.disabled = true;
            btn.textContent = 'Checking details...';
            hideMessages();

            try {
                // Pre-check BOTH email and phone number in parallel
                const [emailCheck, phoneCheck] = await Promise.all([
                    window.db.rpc('check_email_exists', { lookup_email: regEmail }),
                    window.db.rpc('check_phone_exists', { lookup_phone: regPhone })
                ]);

                if (emailCheck?.data) {
                    showError('This email address is already registered on BRYT Pay. Please sign in instead.');
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }

                if (phoneCheck?.data) {
                    showError('This phone number is already registered on BRYT Pay with another account. Please sign in or use a different phone number.');
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }
            } catch (err) {
                console.warn('Pre-check RPC skipped:', err);
            }

            btn.textContent = 'Creating account...';

            try {
                const { error } = await window.db.auth.signUp({
                    email: regEmail,
                    password: pwd,
                    options: { data: { full_name: regName, phone_number: regPhone } }
                });

                if (error) {
                    showError(formatAuthError(error, 'signup'));
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }

                const signupHeader = document.getElementById('signup-header');
                signupHeader.innerHTML = `<h1>Check your email</h1><p>We sent a 6-digit code to <strong id="safe-reg-email" style="color: var(--text-main);"></strong></p>`;
                document.getElementById('safe-reg-email').textContent = regEmail;

                localStorage.setItem('bryt_pending_email', regEmail);
                localStorage.setItem('bryt_pending_name', regName);
                localStorage.setItem('bryt_pending_phone', regPhone);
                localStorage.setItem('bryt_pending_refcode', refCode);

                signupForm.style.display = 'none';
                document.getElementById('signup-otp-form').style.display = 'block';
            } catch (err) {
                showError(formatAuthError(err, 'signup'));
                btn.disabled = false;
                btn.textContent = 'Create Account';
            }
        });

        document.getElementById('signup-otp-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('verify-signup-btn');
            const token = document.getElementById('signup-otp-code').value.replace(/\D/g, '').trim();
            const verifyEmail = regEmail || localStorage.getItem('bryt_pending_email');
            const secureRefCode = localStorage.getItem('bryt_pending_refcode') || '';

            if (!verifyEmail) {
                return showError('Your sign-up session expired. Please refresh the page and sign up again.');
            }
            if (!/^\d{6}$/.test(token)) {
                return showError('Please enter the 6-digit verification code sent to your email.');
            }

            btn.disabled = true;
            btn.textContent = 'Setting up your account...';
            hideMessages();

            try {
                const { data, error } = await window.db.auth.verifyOtp({ email: verifyEmail, token, type: 'signup' });

                if (error || !data?.session) {
                    showError(formatAuthError(error || 'invalid token', 'otp'));
                    btn.disabled = false;
                    btn.textContent = 'Verify & Complete';
                    return;
                }

                const user = data.session.user;
                const secureFullName = regName || localStorage.getItem('bryt_pending_name') || user.user_metadata?.full_name || '';
                const securePhone = regPhone || localStorage.getItem('bryt_pending_phone') || user.user_metadata?.phone_number || '';

                try {
                    const { data: updatedRows, error: profileError } = await window.db
                        .from('profiles')
                        .update({
                            full_name: secureFullName,
                            phone_number: securePhone,
                            email: user.email
                        })
                        .eq('id', user.id)
                        .select();

                    if (!profileError && (!updatedRows || updatedRows.length === 0)) {
                        await window.db.from('profiles').upsert({
                            id: user.id,
                            full_name: secureFullName,
                            phone_number: securePhone,
                            email: user.email
                        });
                    }

                    await window.db.from('wallets').upsert({ user_id: user.id, balance: 0.00 });
                    window.db.functions.invoke('send-welcome-email', { body: {} }).catch((err) => console.error(err));

                    if (secureRefCode && secureRefCode.length === 4) {
                        try {
                            await window.db.rpc('link_referral', {
                                p_ref_code: secureRefCode,
                                p_referred_id: user.id,
                                p_referred_name: secureFullName
                            });
                        } catch (refErr) {
                            console.error('Referral linking failed:', refErr);
                        }
                    }

                    try {
                        await window.db.functions.invoke('reserve-virtual-account', {
                            body: { action: 'reserve_basic', phoneNumber: securePhone }
                        });
                    } catch (reserveErr) {
                        console.error('Basic account gen failed:', reserveErr);
                    }

                    localStorage.removeItem('bryt_pending_email');
                    localStorage.removeItem('bryt_pending_name');
                    localStorage.removeItem('bryt_pending_phone');
                    localStorage.removeItem('bryt_pending_refcode');
                } catch (err) {
                    console.error('Unexpected Profile Error:', err);
                }

                handleSmartRedirect();
            } catch (err) {
                showError(formatAuthError(err, 'otp'));
                btn.disabled = false;
                btn.textContent = 'Verify & Complete';
            }
        });
    }

    // ==========================================
    // --- LOGIN & FORGOT PASSWORD LOGIC ---
    // ==========================================
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        const loginOtpForm = document.getElementById('login-otp-form');
        const resetEmailForm = document.getElementById('reset-email-form');
        const resetPwdForm = document.getElementById('reset-pwd-form');
        const authTitle = document.getElementById('auth-title');

        let loginEmailForOtp = '';
        let recoveryEmail = '';

        document.getElementById('forgot-pwd-trigger').addEventListener('click', () => {
            loginForm.style.display = 'none';
            resetEmailForm.style.display = 'block';
            authTitle.innerHTML = `<h1>Reset Password</h1><p>We'll send you a 6-digit code.</p>`;
            hideMessages();
        });

        document.getElementById('back-to-login').addEventListener('click', () => {
            resetEmailForm.style.display = 'none';
            loginForm.style.display = 'block';
            authTitle.innerHTML = `<h1>Welcome Back</h1><p>Sign in to manage your utility payments.</p>`;
            hideMessages();
        });

        document.getElementById('cancel-login-otp').addEventListener('click', (e) => {
            e.preventDefault();
            loginOtpForm.style.display = 'none';
            loginForm.style.display = 'block';
            document.getElementById('login-btn').disabled = false;
            document.getElementById('login-btn').textContent = 'Sign In';
            authTitle.innerHTML = `<h1>Welcome Back</h1><p>Sign in to manage your utility payments.</p>`;
            hideMessages();
        });

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('login-btn');
            const email = document.getElementById('email').value.trim().toLowerCase();
            const password = document.getElementById('password').value;

            if (!EMAIL_REGEX.test(email)) {
                return showError('Please enter a valid email address.');
            }

            btn.disabled = true;
            btn.textContent = 'Verifying Password...';
            hideMessages();

            try {
                const { error } = await window.db.auth.signInWithPassword({ email, password });

                if (error) {
                    showError(formatAuthError(error, 'login'));
                    btn.disabled = false;
                    btn.textContent = 'Sign In';
                    return;
                }

                loginEmailForOtp = email;

                if (TEST_REVIEWER_EMAILS.includes(email)) {
                    localStorage.setItem('bryt_test_email', email);
                    localStorage.setItem('bryt_test_pass', password);

                    loginForm.style.display = 'none';
                    loginOtpForm.style.display = 'block';
                    authTitle.innerHTML = `<h1>Two-Step Login</h1><p>Enter your 6-digit security code.</p>`;
                    btn.disabled = false;
                    btn.textContent = 'Sign In';
                    return;
                }

                await window.db.auth.signOut();
                const { error: otpError } = await window.db.auth.signInWithOtp({ email });

                if (otpError) {
                    showError(formatAuthError(otpError, 'otp'));
                    btn.disabled = false;
                    btn.textContent = 'Sign In';
                    return;
                }

                loginForm.style.display = 'none';
                loginOtpForm.style.display = 'block';
                authTitle.innerHTML = `<h1>Two-Step Login</h1><p>Check your email for the 6-digit security code.</p>`;
                btn.disabled = false;
                btn.textContent = 'Sign In';
            } catch (err) {
                showError(formatAuthError(err, 'login'));
                btn.disabled = false;
                btn.textContent = 'Sign In';
            }
        });

        loginOtpForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('verify-login-btn');
            const token = document.getElementById('login-otp-code').value.replace(/\D/g, '').trim();
            const currentEmail = (loginEmailForOtp || localStorage.getItem('bryt_test_email') || '').toLowerCase();

            if (!/^\d{6}$/.test(token)) {
                return showError('Please enter the 6-digit security code sent to your email.');
            }

            btn.disabled = true;
            btn.textContent = 'Authenticating...';
            hideMessages();

            try {
                if (TEST_REVIEWER_EMAILS.includes(currentEmail) && token === TEST_OTP) {
                    const { data: sessData } = await window.db.auth.getSession();
                    if (!sessData?.session) {
                        const savedPass = localStorage.getItem('bryt_test_pass') || '123456';
                        const { error: reAuthErr } = await window.db.auth.signInWithPassword({
                            email: currentEmail,
                            password: savedPass
                        });
                        if (reAuthErr) {
                            showError(formatAuthError(reAuthErr, 'login'));
                            btn.disabled = false;
                            btn.textContent = 'Verify & Sign In';
                            return;
                        }
                    }

                    localStorage.removeItem('bryt_test_email');
                    localStorage.removeItem('bryt_test_pass');
                    handleSmartRedirect();
                    return;
                }

                const { error } = await window.db.auth.verifyOtp({
                    email: currentEmail || loginEmailForOtp,
                    token,
                    type: 'email'
                });

                if (error) {
                    showError(formatAuthError(error, 'otp'));
                    btn.disabled = false;
                    btn.textContent = 'Verify & Sign In';
                    return;
                }

                handleSmartRedirect();
            } catch (err) {
                showError(formatAuthError(err, 'otp'));
                btn.disabled = false;
                btn.textContent = 'Verify & Sign In';
            }
        });

        resetEmailForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            recoveryEmail = document.getElementById('reset-email').value.trim().toLowerCase();
            const btn = document.getElementById('send-otp-btn');

            if (!EMAIL_REGEX.test(recoveryEmail)) {
                return showError('Please enter a valid email address.');
            }

            btn.disabled = true;
            btn.textContent = 'Checking...';
            hideMessages();

            try {
                const { data: emailExists } = await window.db.rpc('check_email_exists', { lookup_email: recoveryEmail });
                if (!emailExists) {
                    showError('We could not find a BRYT Pay account with that email address.');
                    btn.disabled = false;
                    btn.textContent = 'Send 6-Digit Code';
                    return;
                }
            } catch (err) {
                console.warn('RPC Check skipped:', err);
            }

            btn.textContent = 'Sending code...';

            try {
                const { error } = await window.db.auth.resetPasswordForEmail(recoveryEmail);

                if (error) {
                    showError(formatAuthError(error, 'reset'));
                    btn.disabled = false;
                    btn.textContent = 'Send 6-Digit Code';
                    return;
                }

                resetEmailForm.style.display = 'none';
                resetPwdForm.style.display = 'block';

                authTitle.innerHTML = `<h1>Enter Code</h1><p>Sent to <strong id="safe-recovery-email" style="color: var(--text-main);"></strong></p>`;
                document.getElementById('safe-recovery-email').textContent = recoveryEmail;

                showSuccess('We sent a 6-digit recovery code to your email.');
                btn.disabled = false;
                btn.textContent = 'Send 6-Digit Code';
            } catch (err) {
                showError(formatAuthError(err, 'reset'));
                btn.disabled = false;
                btn.textContent = 'Send 6-Digit Code';
            }
        });

        resetPwdForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const token = document.getElementById('reset-otp').value.replace(/\D/g, '').trim();
            const newPassword = document.getElementById('new-password').value;
            const btn = document.getElementById('save-pwd-btn');

            if (!/^\d{6}$/.test(token)) {
                return showError('Please enter the 6-digit recovery code sent to your email.');
            }
            if (!PWD_REGEX.test(newPassword)) {
                return showError('New password must be at least 8 characters with 1 uppercase letter, 1 lowercase letter, and 1 number.');
            }

            btn.disabled = true;
            btn.textContent = 'Updating password...';
            hideMessages();

            try {
                const { error: verifyError } = await window.db.auth.verifyOtp({
                    email: recoveryEmail,
                    token,
                    type: 'recovery'
                });

                if (verifyError) {
                    showError(formatAuthError(verifyError, 'otp'));
                    btn.disabled = false;
                    btn.textContent = 'Save & Sign In';
                    return;
                }

                const { error: updateError } = await window.db.auth.updateUser({ password: newPassword });

                if (updateError) {
                    await window.db.auth.signOut();
                    showError(formatAuthError(updateError, 'reset'));
                    btn.disabled = false;
                    btn.textContent = 'Save & Sign In';

                    resetPwdForm.style.display = 'none';
                    resetEmailForm.style.display = 'block';
                    return;
                }

                handleSmartRedirect();
            } catch (err) {
                showError(formatAuthError(err, 'reset'));
                btn.disabled = false;
                btn.textContent = 'Save & Sign In';
            }
        });
    }
});