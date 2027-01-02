document.addEventListener('DOMContentLoaded', async () => {
    // Master security reset
    sessionStorage.removeItem('bryt_unlocked');

    // Play Store reviewer test accounts (keep password in memory only, never localStorage)
    const TEST_REVIEWER_EMAILS = [
        'test@gmail.com',
        'test@brytpay.name.ng',
        'test@brytpay.com'
    ];
    const TEST_OTP = '123456';

    const PENDING_SIGNUP_KEY = 'bryt_pending_signup_v1';
    const PENDING_SIGNUP_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

    const PWD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const SINGLE_NAME_REGEX = /^[A-Za-z][A-Za-z'-]{1,34}$/;

    const hasPlusAlias = (email) => String(email || '').split('@')[0].includes('+');

    const formatLegalNamePart = (raw) => {
        const cleaned = String(raw || '')
            .replace(/[^A-Za-z'-]/g, '')
            .replace(/['-]{2,}/g, '-')
            .replace(/^['-]+|['-]+$/g, '')
            .slice(0, 35);
        return cleaned
            .toLowerCase()
            .replace(/(^|['-])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
    };

    // Persist pending signup across mobile tab refreshes (2-hour TTL)
    const savePendingSignup = (data) => {
        try {
            localStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify({
                email: data.email || '',
                name: data.name || '',
                phone: data.phone || '',
                refcode: data.refcode || '',
                expiresAt: Date.now() + PENDING_SIGNUP_TTL_MS
            }));
        } catch (_) {}
        sessionStorage.setItem('bryt_pending_email', data.email || '');
        sessionStorage.setItem('bryt_pending_name', data.name || '');
        sessionStorage.setItem('bryt_pending_phone', data.phone || '');
        sessionStorage.setItem('bryt_pending_refcode', data.refcode || '');
    };

    const getPendingSignup = () => {
        try {
            const raw = localStorage.getItem(PENDING_SIGNUP_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.email && Number(parsed.expiresAt || 0) > Date.now()) {
                    return parsed;
                }
                localStorage.removeItem(PENDING_SIGNUP_KEY);
            }
        } catch (_) {}
        const fallbackEmail = sessionStorage.getItem('bryt_pending_email');
        if (fallbackEmail) {
            return {
                email: fallbackEmail,
                name: sessionStorage.getItem('bryt_pending_name') || '',
                phone: sessionStorage.getItem('bryt_pending_phone') || '',
                refcode: sessionStorage.getItem('bryt_pending_refcode') || ''
            };
        }
        return null;
    };

    const clearPendingSignup = () => {
        try { localStorage.removeItem(PENDING_SIGNUP_KEY); } catch (_) {}
        sessionStorage.removeItem('bryt_pending_email');
        sessionStorage.removeItem('bryt_pending_name');
        sessionStorage.removeItem('bryt_pending_phone');
        sessionStorage.removeItem('bryt_pending_refcode');
    };

    // Idempotent onboarding completion (works whether verified from signup.html OR rescued from login.html)
    const completeAccountSetup = async (user, fallbackInfo = {}) => {
        const stored = getPendingSignup();
        const emailMatchesStored = stored && stored.email && stored.email.toLowerCase() === String(user.email || '').toLowerCase();

        const secureFullName =
            fallbackInfo.name ||
            (emailMatchesStored ? stored.name : '') ||
            user.user_metadata?.full_name ||
            '';
        const securePhone =
            fallbackInfo.phone ||
            (emailMatchesStored ? stored.phone : '') ||
            user.user_metadata?.phone_number ||
            '';
        const secureRefCode =
            fallbackInfo.refcode ||
            (emailMatchesStored ? stored.refcode : '') ||
            '';

        try {
            const updatePayload = { email: user.email };
            if (secureFullName) updatePayload.full_name = secureFullName;
            if (securePhone) updatePayload.phone_number = securePhone;

            const { data: updatedRows, error: profileError } = await window.db
                .from('profiles')
                .update(updatePayload)
                .eq('id', user.id)
                .select();

            if (!profileError && (!updatedRows || updatedRows.length === 0)) {
                await window.db.from('profiles').insert({
                    id: user.id,
                    full_name: secureFullName,
                    phone_number: securePhone,
                    email: user.email
                });
            }

            // ignoreDuplicates avoids triggering UPDATE under hardened INSERT-only wallet RLS
            await window.db
                .from('wallets')
                .upsert({ user_id: user.id, balance: 0.00 }, { onConflict: 'user_id', ignoreDuplicates: true });

            window.db.functions.invoke('send-welcome-email', { body: {} }).catch(() => {});

            if (secureRefCode && secureRefCode.length === 4) {
                try {
                    await window.db.rpc('link_referral', {
                        p_ref_code: secureRefCode,
                        p_referred_id: user.id,
                        p_referred_name: secureFullName
                    });
                } catch (_) {}
            }

            try {
                await window.db.functions.invoke('reserve-virtual-account', {
                    body: { action: 'reserve_basic', phoneNumber: securePhone }
                });
            } catch (_) {}
        } catch (_) {}

        clearPendingSignup();
    };

    const startResendCooldown = (btn, seconds = 60) => {
        if (!btn) return;
        if (btn._cooldownTimer) clearInterval(btn._cooldownTimer);
        let left = seconds;
        btn.disabled = true;
        btn.textContent = `Resend code in ${left}s`;
        btn._cooldownTimer = setInterval(() => {
            left--;
            if (left <= 0) {
                clearInterval(btn._cooldownTimer);
                btn._cooldownTimer = null;
                btn.disabled = false;
                btn.textContent = "Didn't get a code? Resend";
            } else {
                btn.textContent = `Resend code in ${left}s`;
            }
        }, 1000);
    };

    const isRateLimitErr = (err) => {
        const raw = String(err?.message || err || '').toLowerCase();
        return (
            raw.includes('rate limit') ||
            raw.includes('too many requests') ||
            raw.includes('only request this after') ||
            raw.includes('over_email_send_rate_limit') ||
            raw.includes('over_request_rate_limit')
        );
    };

    // Hardened same-origin redirect helper (blocks /%2Fevil.com, /\evil.com, javascript:, etc.)
    const handleSmartRedirect = () => {
        const fallback = '/dashboard/index.html';
        try {
            const urlParams = new URLSearchParams(window.location.search);
            const rawRedirect = (urlParams.get('redirect') || '').trim();
            if (!rawRedirect) {
                window.location.replace(fallback);
                return;
            }

            const decoded = decodeURIComponent(rawRedirect).trim();
            if (!decoded.startsWith('/') || decoded.startsWith('//') || decoded.includes('\\')) {
                window.location.replace(fallback);
                return;
            }

            const parsed = new URL(decoded, window.location.origin);
            if (parsed.origin !== window.location.origin || parsed.pathname.toLowerCase().startsWith('/auth/')) {
                window.location.replace(fallback);
                return;
            }

            window.location.replace(parsed.pathname + parsed.search + parsed.hash);
        } catch (_) {
            window.location.replace(fallback);
        }
    };

    const setHeaderContent = (container, heading, bodyText, highlightedText = '') => {
        if (!container) return;
        container.textContent = '';
        const h1 = document.createElement('h1');
        h1.textContent = heading;
        const p = document.createElement('p');
        p.appendChild(document.createTextNode(bodyText));
        if (highlightedText) {
            const strong = document.createElement('strong');
            strong.style.color = 'var(--text-main)';
            strong.textContent = highlightedText;
            p.appendChild(strong);
        }
        container.appendChild(h1);
        container.appendChild(p);
    };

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

    const formatAuthError = (err, context = 'general') => {
        const raw = String(err?.message || err || '').toLowerCase();

        if (raw.includes('email aliases') || raw.includes('using "+"')) {
            return 'Email aliases using "+" (e.g. name+1@gmail.com) are not allowed. Please enter your primary email address.';
        }
        if (raw.includes('gmail address is already registered')) {
            return 'This Gmail address is already registered on BRYT Pay. Please sign in instead.';
        }
        if (
            raw.includes('failed to fetch') ||
            raw.includes('networkerror') ||
            raw.includes('network request failed') ||
            raw.includes('load failed') ||
            raw.includes('fetch')
        ) {
            return 'Connection issue. Please check your internet connection and try again.';
        }
        if (isRateLimitErr(err)) {
            return 'Too many attempts right now. Please wait about 60 seconds and try again.';
        }
        if (
            raw.includes('user already registered') ||
            raw.includes('already been registered') ||
            raw.includes('email already')
        ) {
            return 'This email address is already registered on BRYT Pay. Please sign in to verify or continue.';
        }
        if (raw.includes('duplicate key') || raw.includes('phone_number')) {
            return 'This phone number is already registered on BRYT Pay with another account. Please sign in or use a different number.';
        }
        if (raw.includes('database error saving new user') || raw.includes('database error')) {
            return 'We could not complete your sign-up. This email or phone number may already be linked to another BRYT Pay account — please sign in or use your primary email.';
        }
        if (raw.includes('invalid login credentials') || raw.includes('invalid_credentials')) {
            return 'Incorrect email address or password. Please check your details and try again.';
        }
        if (raw.includes('email not confirmed')) {
            return 'Your email address has not been verified yet. Check your inbox for your 6-digit verification code.';
        }
        if (raw.includes('banned') || raw.includes('suspended') || raw.includes('disabled')) {
            return 'This account is currently restricted. Please contact BRYT Pay support on WhatsApp (0915 337 5488).';
        }
        if (
            context === 'otp' ||
            raw.includes('otp_expired') ||
            raw.includes('token has expired') ||
            raw.includes('invalid token')
        ) {
            return 'That 6-digit code is incorrect or has expired. Please double-check your email or tap Resend.';
        }
        if (raw.includes('different from the old password') || raw.includes('same_password')) {
            return 'Please choose a new password that is different from your previous password.';
        }
        if (raw.includes('password should be at least') || raw.includes('weak_password')) {
            return 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number.';
        }
        if (raw.includes('unable to validate email') || raw.includes('invalid email') || raw.includes('email_address_invalid')) {
            return 'Please enter a valid email address.';
        }

        if (context === 'signup') return 'We could not create your account right now. Please check your details and try again.';
        if (context === 'login') return 'We could not sign you in right now. Please check your email and password and try again.';
        if (context === 'reset') return 'We could not complete your password reset right now. Please request a fresh code and try again.';
        return 'Something went wrong. Please try again in a moment.';
    };

    ['phone', 'signup-otp-code', 'login-otp-code', 'reset-otp'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => {
                el.value = el.value.replace(/\D/g, '');
            });
        }
    });

    // Live letters-only guard for First Name and Surname
    ['first-name', 'last-name'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => {
                el.value = el.value.replace(/[^A-Za-z'-]/g, '');
            });
        }
    });

    // Password visibility toggle
    document.querySelectorAll('.toggle-password').forEach((toggle) => {
        toggle.addEventListener('click', function () {
            const input = this.previousElementSibling;
            if (!input) return;
            if (input.type === 'password') {
                input.type = 'text';
                this.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';
            } else {
                input.type = 'password';
                this.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
            }
        });
    });

    // ==========================================
    // --- SIGN UP LOGIC (3-STEP WIZARD + REFRESH RECOVERY) ---
    // ==========================================
    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
        let regEmail = '';
        let regName = '';
        let regPhone = '';
        let currentWizardStep = 1;

        const firstNameInput = document.getElementById('first-name');
        const lastNameInput = document.getElementById('last-name');
        const legacyFullNameInput = document.getElementById('fullname');
        const phoneInput = document.getElementById('phone');
        const emailInput = document.getElementById('email');
        const refCodeInput = document.getElementById('referral-code');
        const pwdInput = document.getElementById('password');
        const confirmPwdInput = document.getElementById('confirm-password');
        const pwdHint = document.getElementById('pwd-hint');
        const pwdMatchHint = document.getElementById('pwd-match-hint');
        const signupOtpForm = document.getElementById('signup-otp-form');
        const resendSignupOtpBtn = document.getElementById('resend-signup-otp-btn');
        const cancelSignupOtpBtn = document.getElementById('cancel-signup-otp');

        if (refCodeInput) {
            const urlRef = (new URLSearchParams(window.location.search).get('ref') || '')
                .replace(/[^A-Za-z0-9]/g, '')
                .toUpperCase()
                .slice(0, 4);
            if (urlRef.length === 4) refCodeInput.value = urlRef;
        }

        const wizardProgress = document.getElementById('signup-wizard-progress');
        const wizardStepCount = document.getElementById('wizard-step-count');
        const wizardStepName = document.getElementById('wizard-step-name');
        const stepEls = [
            document.getElementById('signup-step-1'),
            document.getElementById('signup-step-2'),
            document.getElementById('signup-step-3')
        ];
        const barEls = [
            document.getElementById('wbar-1'),
            document.getElementById('wbar-2'),
            document.getElementById('wbar-3')
        ];
        const isWizardMode = stepEls.every(Boolean);
        const STEP_LABELS = ['Legal Name', 'Contact Details', 'Account Security'];

        const btnStep1Next = document.getElementById('btn-step1-next');
        const btnStep2Back = document.getElementById('btn-step2-back');
        const btnStep2Next = document.getElementById('btn-step2-next');
        const btnStep3Back = document.getElementById('btn-step3-back');

        const openSignupOtpScreen = (emailAddr, isResumed = false) => {
            setHeaderContent(
                document.getElementById('signup-header'),
                'Check your email',
                'Enter the 6-digit code sent to ',
                emailAddr
            );
            if (wizardProgress) wizardProgress.style.display = 'none';
            signupForm.style.display = 'none';
            if (signupOtpForm) signupOtpForm.style.display = 'block';
            if (isResumed) {
                showSuccess('Welcome back! Enter the 6-digit code from your email below, or tap Resend if needed.');
            }
            const otpInput = document.getElementById('signup-otp-code');
            if (otpInput) otpInput.focus();
        };

        // Auto-resume pending OTP screen if mobile browser refreshed while checking email
        const savedPending = getPendingSignup();
        if (savedPending && savedPending.email) {
            regEmail = savedPending.email;
            regName = savedPending.name || '';
            regPhone = savedPending.phone || '';
            openSignupOtpScreen(savedPending.email, true);
        }

        if (cancelSignupOtpBtn) {
            cancelSignupOtpBtn.addEventListener('click', (e) => {
                e.preventDefault();
                clearPendingSignup();
                regEmail = '';
                regName = '';
                regPhone = '';
                hideMessages();
                if (signupOtpForm) signupOtpForm.style.display = 'none';
                signupForm.style.display = 'block';
                if (wizardProgress) wizardProgress.style.display = 'block';
                setHeaderContent(
                    document.getElementById('signup-header'),
                    'Join BRYT Pay',
                    'Instant airtime, data, and bill settlements.'
                );
                const btn = document.getElementById('signup-btn');
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                }
                if (isWizardMode) goToWizardStep(1);
            });
        }

        if (resendSignupOtpBtn) {
            resendSignupOtpBtn.addEventListener('click', async () => {
                const pending = getPendingSignup();
                const targetEmail = (regEmail || pending?.email || '').trim().toLowerCase();
                if (!targetEmail) {
                    return showError('Sign-up session expired. Please use a different email or sign in.');
                }

                resendSignupOtpBtn.disabled = true;
                resendSignupOtpBtn.textContent = 'Sending code...';
                hideMessages();

                try {
                    const { error } = await window.db.auth.resend({ type: 'signup', email: targetEmail });
                    if (error) {
                        if (isRateLimitErr(error)) {
                            showSuccess('A code was just sent. Check your inbox (and spam folder) or wait 60 seconds.');
                            startResendCooldown(resendSignupOtpBtn, 60);
                            return;
                        }
                        showError(formatAuthError(error, 'otp'));
                        resendSignupOtpBtn.disabled = false;
                        resendSignupOtpBtn.textContent = "Didn't get a code? Resend";
                        return;
                    }
                    showSuccess(`A fresh 6-digit code has been sent to ${targetEmail}.`);
                    startResendCooldown(resendSignupOtpBtn, 60);
                } catch (err) {
                    showError(formatAuthError(err, 'otp'));
                    resendSignupOtpBtn.disabled = false;
                    resendSignupOtpBtn.textContent = "Didn't get a code? Resend";
                }
            });
        }

        const goToWizardStep = (stepNum) => {
            if (!isWizardMode) return;
            currentWizardStep = stepNum;
            hideMessages();

            stepEls.forEach((el, idx) => el.classList.toggle('active', idx + 1 === stepNum));
            barEls.forEach((bar, idx) => {
                if (!bar) return;
                bar.classList.remove('active', 'done');
                if (idx + 1 < stepNum) bar.classList.add('done');
                else if (idx + 1 === stepNum) bar.classList.add('active');
            });

            if (wizardStepCount) wizardStepCount.textContent = `Step ${stepNum} of 3`;
            if (wizardStepName) wizardStepName.textContent = STEP_LABELS[stepNum - 1] || '';

            if (stepNum === 1 && firstNameInput) firstNameInput.focus();
            else if (stepNum === 2 && phoneInput) phoneInput.focus();
            else if (stepNum === 3 && pwdInput) pwdInput.focus();
        };

        const checkMatch = () => {
            if (!pwdMatchHint) return;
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
            if (pwdHint) {
                if (PWD_REGEX.test(pwdInput.value)) {
                    pwdHint.textContent = '✓ Password is strong';
                    pwdHint.className = 'password-hint valid';
                } else {
                    pwdHint.textContent = 'Min 8 chars, 1 uppercase, 1 lowercase, 1 number.';
                    pwdHint.className = 'password-hint invalid';
                }
            }
            checkMatch();
        });

        confirmPwdInput.addEventListener('input', checkMatch);

        const validateNameFields = (isTestAccount = false) => {
            let firstName = '';
            let lastName = '';

            if (firstNameInput && lastNameInput) {
                firstName = formatLegalNamePart(firstNameInput.value);
                lastName = formatLegalNamePart(lastNameInput.value);
                firstNameInput.value = firstName;
                lastNameInput.value = lastName;
                regName = `${firstName} ${lastName}`.trim();

                if (!SINGLE_NAME_REGEX.test(firstName)) {
                    firstNameInput.focus();
                    showError('Please enter a valid legal First Name (letters only, at least 2 characters).');
                    return null;
                }
                if (!SINGLE_NAME_REGEX.test(lastName)) {
                    lastNameInput.focus();
                    showError('Please enter a valid legal Surname (letters only, at least 2 characters).');
                    return null;
                }
                if (!isTestAccount && firstName.toLowerCase() === lastName.toLowerCase()) {
                    lastNameInput.focus();
                    showError('First Name and Surname cannot be identical. Enter your legal name as on your BVN/NIN.');
                    return null;
                }
            } else if (legacyFullNameInput) {
                regName = legacyFullNameInput.value.replace(/\s+/g, ' ').trim().slice(0, 80);
                if (regName.length < 4 || regName.split(' ').length < 2) {
                    showError('Please enter both your legal First Name and Surname.');
                    return null;
                }
            }
            return { firstName, lastName, fullName: regName };
        };

        const validateContactFields = () => {
            regPhone = phoneInput.value.replace(/\D/g, '').trim();
            regEmail = emailInput.value.trim().toLowerCase().slice(0, 120);

            if (!/^0[789][01]\d{8}$/.test(regPhone) && !/^\d{11}$/.test(regPhone)) {
                phoneInput.focus();
                showError('Please enter a valid 11-digit phone number (e.g. 08012345678).');
                return null;
            }
            if (!EMAIL_REGEX.test(regEmail)) {
                emailInput.focus();
                showError('Please enter a valid email address.');
                return null;
            }
            if (hasPlusAlias(regEmail)) {
                emailInput.focus();
                showError('Email aliases using "+" (e.g. name+1@gmail.com) are not allowed. Please enter your primary email address.');
                return null;
            }
            return { phone: regPhone, email: regEmail };
        };

        // Step 1 -> Step 2 handler
        if (isWizardMode && btnStep1Next) {
            btnStep1Next.addEventListener('click', async () => {
                hideMessages();
                const nameData = validateNameFields(false);
                if (!nameData) return;

                btnStep1Next.disabled = true;
                btnStep1Next.textContent = 'Checking name...';

                try {
                    const nameCheck = await window.db.rpc('check_legal_name', { p_full_name: nameData.fullName });
                    if (nameCheck?.error) {
                        showError('Could not verify your legal name right now. Please check your connection and try again.');
                        return;
                    }
                    if (nameCheck?.data && nameCheck.data.valid === false) {
                        showError(
                            nameCheck.data.message ||
                            'Business, brand, or invalid names are not allowed. Please enter your real legal name as on your BVN/NIN.'
                        );
                        if (firstNameInput) firstNameInput.focus();
                        return;
                    }
                    goToWizardStep(2);
                } catch (_) {
                    showError('Connection issue while verifying your name. Please try again.');
                } finally {
                    btnStep1Next.disabled = false;
                    btnStep1Next.textContent = 'Continue →';
                }
            });
        }

        // Step 2 Back & Next handlers
        if (isWizardMode && btnStep2Back) {
            btnStep2Back.addEventListener('click', () => goToWizardStep(1));
        }

        if (isWizardMode && btnStep2Next) {
            btnStep2Next.addEventListener('click', async () => {
                hideMessages();
                const contactData = validateContactFields();
                if (!contactData) return;

                btnStep2Next.disabled = true;
                btnStep2Next.textContent = 'Checking details...';

                try {
                    const [emailCheck, phoneCheck] = await Promise.all([
                        window.db.rpc('check_email_exists', { lookup_email: contactData.email }),
                        window.db.rpc('check_phone_exists', { lookup_phone: contactData.phone })
                    ]);

                    if (emailCheck?.data) {
                        showError('This email address is already registered on BRYT Pay. Go to Sign In to log in or finish email verification.');
                        emailInput.focus();
                        return;
                    }
                    if (phoneCheck?.data) {
                        showError('This phone number is already registered on BRYT Pay with another account. Please sign in or use a different phone number.');
                        phoneInput.focus();
                        return;
                    }

                    goToWizardStep(3);
                } catch (_) {
                    showError('Connection issue while checking your details. Please try again.');
                } finally {
                    btnStep2Next.disabled = false;
                    btnStep2Next.textContent = 'Continue →';
                }
            });
        }

        if (isWizardMode && btnStep3Back) {
            btnStep3Back.addEventListener('click', () => goToWizardStep(2));
        }

        if (isWizardMode) {
            [firstNameInput, lastNameInput].forEach((el) => {
                if (el) el.addEventListener('keydown', (ev) => {
                    if (ev.key === 'Enter') { ev.preventDefault(); btnStep1Next?.click(); }
                });
            });
            [phoneInput, emailInput].forEach((el) => {
                if (el) el.addEventListener('keydown', (ev) => {
                    if (ev.key === 'Enter') { ev.preventDefault(); btnStep2Next?.click(); }
                });
            });
        }

        // Final Submit (Step 3 or legacy single form)
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            if (isWizardMode && currentWizardStep === 1) {
                btnStep1Next?.click();
                return;
            }
            if (isWizardMode && currentWizardStep === 2) {
                btnStep2Next?.click();
                return;
            }

            const btn = document.getElementById('signup-btn');
            const rawEmailPreview = emailInput.value.trim().toLowerCase().slice(0, 120);
            const isTestAccount = TEST_REVIEWER_EMAILS.includes(rawEmailPreview);

            const nameData = validateNameFields(isTestAccount);
            if (!nameData) {
                if (isWizardMode) goToWizardStep(1);
                return;
            }

            const contactData = validateContactFields();
            if (!contactData) {
                if (isWizardMode) goToWizardStep(2);
                return;
            }

            const pwd = pwdInput.value;
            const confirmPwd = confirmPwdInput.value;
            const refCode = refCodeInput ? refCodeInput.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';

            if (refCode && refCode.length !== 4) {
                refCodeInput.focus();
                return showError('Referral code must be 4 characters, or leave it blank.');
            }
            if (!isTestAccount && !PWD_REGEX.test(pwd)) {
                pwdInput.focus();
                return showError('Password must be at least 8 characters with 1 uppercase letter, 1 lowercase letter, and 1 number.');
            }
            if (pwd !== confirmPwd) {
                confirmPwdInput.focus();
                return showError('Passwords do not match. Please re-enter them.');
            }

            btn.disabled = true;
            btn.textContent = 'Checking details...';
            hideMessages();

            try {
                const checks = [
                    window.db.rpc('check_email_exists', { lookup_email: contactData.email }),
                    window.db.rpc('check_phone_exists', { lookup_phone: contactData.phone })
                ];
                if (!isTestAccount) {
                    checks.push(window.db.rpc('check_legal_name', { p_full_name: nameData.fullName }));
                }

                const [emailCheck, phoneCheck, nameCheck] = await Promise.all(checks);

                if (!isTestAccount) {
                    if (nameCheck?.error) {
                        showError('Could not verify your legal name right now. Please check your connection and try again.');
                        btn.disabled = false;
                        btn.textContent = 'Create Account';
                        return;
                    }
                    if (nameCheck?.data && nameCheck.data.valid === false) {
                        if (isWizardMode) goToWizardStep(1);
                        showError(
                            nameCheck.data.message ||
                            'Business, brand, or invalid names are not allowed. Please enter your real legal name as on your BVN/NIN.'
                        );
                        btn.disabled = false;
                        btn.textContent = 'Create Account';
                        return;
                    }
                }

                if (emailCheck?.data) {
                    if (isWizardMode) goToWizardStep(2);
                    showError('This email address is already registered on BRYT Pay. Go to Sign In to log in or finish email verification.');
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }
                if (phoneCheck?.data) {
                    if (isWizardMode) goToWizardStep(2);
                    showError('This phone number is already registered on BRYT Pay with another account. Please sign in or use a different phone number.');
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }
            } catch (_) {
                if (!isTestAccount) {
                    showError('Connection issue while verifying your details. Please try again.');
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }
            }

            btn.textContent = 'Creating account...';

            try {
                const { error } = await window.db.auth.signUp({
                    email: contactData.email,
                    password: pwd,
                    options: {
                        data: {
                            full_name: nameData.fullName,
                            first_name: nameData.firstName || undefined,
                            last_name: nameData.lastName || undefined,
                            phone_number: contactData.phone
                        }
                    }
                });

                if (error) {
                    showError(formatAuthError(error, 'signup'));
                    btn.disabled = false;
                    btn.textContent = 'Create Account';
                    return;
                }

                savePendingSignup({
                    email: contactData.email,
                    name: nameData.fullName,
                    phone: contactData.phone,
                    refcode: refCode
                });

                openSignupOtpScreen(contactData.email, false);
                startResendCooldown(resendSignupOtpBtn, 60);
            } catch (err) {
                showError(formatAuthError(err, 'signup'));
                btn.disabled = false;
                btn.textContent = 'Create Account';
            }
        });

        signupOtpForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('verify-signup-btn');
            const token = document.getElementById('signup-otp-code').value.replace(/\D/g, '').trim();
            const pending = getPendingSignup();
            const verifyEmail = (regEmail || pending?.email || '').trim().toLowerCase();

            if (!verifyEmail) {
                return showError('Your sign-up session expired. Please go to Sign In to verify your email.');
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

                await completeAccountSetup(data.session.user, {
                    name: regName || pending?.name || '',
                    phone: regPhone || pending?.phone || '',
                    refcode: pending?.refcode || ''
                });

                handleSmartRedirect();
            } catch (err) {
                showError(formatAuthError(err, 'otp'));
                btn.disabled = false;
                btn.textContent = 'Verify & Complete';
            }
        });
    }

    // ==========================================
    // --- LOGIN, UNVERIFIED EMAIL RESCUE & FORGOT PASSWORD ---
    // ==========================================
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        const loginOtpForm = document.getElementById('login-otp-form');
        const resetEmailForm = document.getElementById('reset-email-form');
        const resetPwdForm = document.getElementById('reset-pwd-form');
        const authTitle = document.getElementById('auth-title');
        const resendLoginOtpBtn = document.getElementById('resend-login-otp-btn');
        const verifyLoginBtn = document.getElementById('verify-login-btn');

        let loginEmailForOtp = '';
        let loginOtpMode = 'email'; // 'email' (2-step login) OR 'signup' (unverified email rescue)
        let testReviewerPassInMemory = '';
        let recoveryEmail = '';

        document.getElementById('forgot-pwd-trigger').addEventListener('click', () => {
            loginForm.style.display = 'none';
            resetEmailForm.style.display = 'block';
            setHeaderContent(authTitle, 'Reset Password', "We'll send you a 6-digit code.");
            hideMessages();
        });

        document.getElementById('back-to-login').addEventListener('click', () => {
            resetEmailForm.style.display = 'none';
            loginForm.style.display = 'block';
            setHeaderContent(authTitle, 'Welcome Back', 'Sign in to manage your utility payments.');
            hideMessages();
        });

        document.getElementById('cancel-login-otp').addEventListener('click', (e) => {
            e.preventDefault();
            testReviewerPassInMemory = '';
            loginOtpMode = 'email';
            loginOtpForm.style.display = 'none';
            loginForm.style.display = 'block';
            document.getElementById('login-btn').disabled = false;
            document.getElementById('login-btn').textContent = 'Sign In';
            if (verifyLoginBtn) verifyLoginBtn.textContent = 'Verify & Sign In';
            setHeaderContent(authTitle, 'Welcome Back', 'Sign in to manage your utility payments.');
            hideMessages();
        });

        if (resendLoginOtpBtn) {
            resendLoginOtpBtn.addEventListener('click', async () => {
                const targetEmail = (loginEmailForOtp || '').trim().toLowerCase();
                if (!targetEmail) return showError('Session expired. Please sign in again.');

                resendLoginOtpBtn.disabled = true;
                resendLoginOtpBtn.textContent = 'Sending code...';
                hideMessages();

                try {
                    const { error } = loginOtpMode === 'signup'
                        ? await window.db.auth.resend({ type: 'signup', email: targetEmail })
                        : await window.db.auth.signInWithOtp({ email: targetEmail });

                    if (error) {
                        if (isRateLimitErr(error)) {
                            showSuccess('A code was just sent. Check your inbox (and spam folder) or wait 60 seconds.');
                            startResendCooldown(resendLoginOtpBtn, 60);
                            return;
                        }
                        showError(formatAuthError(error, 'otp'));
                        resendLoginOtpBtn.disabled = false;
                        resendLoginOtpBtn.textContent = "Didn't get a code? Resend";
                        return;
                    }

                    showSuccess(`A fresh 6-digit code has been sent to ${targetEmail}.`);
                    startResendCooldown(resendLoginOtpBtn, 60);
                } catch (err) {
                    showError(formatAuthError(err, 'otp'));
                    resendLoginOtpBtn.disabled = false;
                    resendLoginOtpBtn.textContent = "Didn't get a code? Resend";
                }
            });
        }

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('login-btn');
            const email = document.getElementById('email').value.trim().toLowerCase();
            const password = document.getElementById('password').value;

            if (!EMAIL_REGEX.test(email)) return showError('Please enter a valid email address.');

            btn.disabled = true;
            btn.textContent = 'Verifying Password...';
            hideMessages();

            try {
                const { error } = await window.db.auth.signInWithPassword({ email, password });

                // UNVERIFIED SIGNUP RESCUE: Automatically send signup OTP and open OTP form
                if (error && String(error.message || '').toLowerCase().includes('email not confirmed')) {
                    loginEmailForOtp = email;
                    loginOtpMode = 'signup';
                    btn.textContent = 'Sending verification code...';

                    const { error: resendErr } = await window.db.auth.resend({
                        type: 'signup',
                        email
                    });

                    loginForm.style.display = 'none';
                    loginOtpForm.style.display = 'block';
                    setHeaderContent(
                        authTitle,
                        'Verify Your Email',
                        'Your account is not verified yet. Enter the 6-digit code sent to ',
                        email
                    );
                    if (verifyLoginBtn) verifyLoginBtn.textContent = 'Verify & Complete Account';

                    if (resendErr && isRateLimitErr(resendErr)) {
                        showSuccess('A verification code was already sent recently. Enter the 6-digit code from your email below.');
                    } else if (resendErr) {
                        showError(formatAuthError(resendErr, 'otp'));
                    } else {
                        showSuccess(`We sent a fresh 6-digit verification code to ${email}.`);
                    }

                    startResendCooldown(resendLoginOtpBtn, 60);
                    const otpEl = document.getElementById('login-otp-code');
                    if (otpEl) { otpEl.value = ''; otpEl.focus(); }

                    btn.disabled = false;
                    btn.textContent = 'Sign In';
                    return;
                }

                if (error) {
                    showError(formatAuthError(error, 'login'));
                    btn.disabled = false;
                    btn.textContent = 'Sign In';
                    return;
                }

                loginEmailForOtp = email;
                loginOtpMode = 'email';
                if (verifyLoginBtn) verifyLoginBtn.textContent = 'Verify & Sign In';

                if (TEST_REVIEWER_EMAILS.includes(email)) {
                    testReviewerPassInMemory = password;
                    loginForm.style.display = 'none';
                    loginOtpForm.style.display = 'block';
                    setHeaderContent(authTitle, 'Two-Step Login', 'Enter your 6-digit security code.');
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
                setHeaderContent(authTitle, 'Two-Step Login', 'Check your email for the 6-digit security code.');
                startResendCooldown(resendLoginOtpBtn, 60);
                const otpEl = document.getElementById('login-otp-code');
                if (otpEl) { otpEl.value = ''; otpEl.focus(); }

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
            const currentEmail = loginEmailForOtp.toLowerCase();

            if (!currentEmail) {
                return showError('Login session expired. Please sign in again.');
            }
            if (!/^\d{6}$/.test(token)) {
                return showError('Please enter the 6-digit code sent to your email.');
            }

            btn.disabled = true;
            btn.textContent = loginOtpMode === 'signup' ? 'Setting up your account...' : 'Authenticating...';
            hideMessages();

            try {
                if (loginOtpMode === 'email' && TEST_REVIEWER_EMAILS.includes(currentEmail) && token === TEST_OTP) {
                    const { data: sessData } = await window.db.auth.getSession();
                    if (!sessData?.session) {
                        const { error: reAuthErr } = await window.db.auth.signInWithPassword({
                            email: currentEmail,
                            password: testReviewerPassInMemory
                        });
                        if (reAuthErr) {
                            showError(formatAuthError(reAuthErr, 'login'));
                            btn.disabled = false;
                            btn.textContent = 'Verify & Sign In';
                            return;
                        }
                    }

                    testReviewerPassInMemory = '';
                    handleSmartRedirect();
                    return;
                }

                const { data, error } = await window.db.auth.verifyOtp({
                    email: currentEmail,
                    token,
                    type: loginOtpMode === 'signup' ? 'signup' : 'email'
                });

                if (error || !data?.session) {
                    showError(formatAuthError(error || 'invalid token', 'otp'));
                    btn.disabled = false;
                    btn.textContent = loginOtpMode === 'signup' ? 'Verify & Complete Account' : 'Verify & Sign In';
                    return;
                }

                // If rescued from an interrupted signup, finish creating wallet, profile & 9PSB account
                if (loginOtpMode === 'signup') {
                    await completeAccountSetup(data.session.user);
                }

                handleSmartRedirect();
            } catch (err) {
                showError(formatAuthError(err, 'otp'));
                btn.disabled = false;
                btn.textContent = loginOtpMode === 'signup' ? 'Verify & Complete Account' : 'Verify & Sign In';
            }
        });

        resetEmailForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            recoveryEmail = document.getElementById('reset-email').value.trim().toLowerCase();
            const btn = document.getElementById('send-otp-btn');

            if (!EMAIL_REGEX.test(recoveryEmail)) return showError('Please enter a valid email address.');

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
            } catch (_) {}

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
                setHeaderContent(authTitle, 'Enter Code', 'Sent to ', recoveryEmail);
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

            if (!/^\d{6}$/.test(token)) return showError('Please enter the 6-digit recovery code sent to your email.');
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