document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let selectedNetwork = 'mtn';
    let currentSessionId = null;
    let currentPhone = '';
    let currentOtpLength = 6;
    let activeCheckingRef = null;
    let isBusy = false;

    const RATES = {
        mtn: { display_name: 'MTN', customer_rate: 70, min_amount: 500, max_amount: 50000, daily_limit_per_user: 100000, min_kyc_tier: 2, is_active: true },
        airtel: { display_name: 'Airtel', customer_rate: 70, min_amount: 500, max_amount: 10000, daily_limit_per_user: 10000, min_kyc_tier: 2, is_active: true }
    };

    const LOGOS = {
        mtn: 'mtn-logo.png',
        airtel: 'airtel-logo.png'
    };

    // Smart back navigation
    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
    }

    // Gate & layout containers
    const loadingCard = document.getElementById('a2c-loading-card');
    const kycBlocker = document.getElementById('a2c-kyc-blocker');
    const mainFlow = document.getElementById('a2c-main-flow');

    // Elements
    const balanceEl = document.getElementById('user-balance');
    const step1Form = document.getElementById('step1-form');
    const step2Form = document.getElementById('step2-form');
    const step3Form = document.getElementById('step3-form');
    const ind1 = document.getElementById('ind-step-1');
    const ind2 = document.getElementById('ind-step-2');
    const ind3 = document.getElementById('ind-step-3');

    const rulesBanner = document.getElementById('network-rules-banner');
    const sharePinHint = document.getElementById('share-pin-hint');
    const phoneInput = document.getElementById('a2c-phone');
    const btnRequestOtp = document.getElementById('btn-request-otp');

    const otpSentBanner = document.getElementById('otp-sent-banner');
    const otpLabel = document.getElementById('otp-input-label');
    const otpInput = document.getElementById('a2c-otp');
    const btnConfirmOtp = document.getElementById('btn-confirm-otp');
    const btnBackStep1 = document.getElementById('btn-back-step1');

    const simBalBox = document.getElementById('sim-balance-box');
    const simPhoneLabel = document.getElementById('sim-phone-label');
    const simBalVal = document.getElementById('sim-balance-value');
    const amountInput = document.getElementById('a2c-amount');
    const calcAirtime = document.getElementById('calc-airtime');
    const calcRate = document.getElementById('calc-rate');
    const calcPayout = document.getElementById('calc-payout');
    const sharePinInput = document.getElementById('a2c-share-pin');
    const sharePinLabel = document.getElementById('share-pin-label');
    const btnTogglePin = document.getElementById('btn-toggle-pin');
    const btnConvertNow = document.getElementById('btn-convert-now');
    const btnCancelStep3 = document.getElementById('btn-cancel-step3');

    const checkingCard = document.getElementById('checking-card');
    const checkingDesc = document.getElementById('checking-desc');
    const btnCheckActiveStatus = document.getElementById('btn-check-active-status');
    const btnStartNewFromCheck = document.getElementById('btn-start-new-from-check');

    const ordersListEl = document.getElementById('recent-orders-list');
    const btnRefreshOrders = document.getElementById('btn-refresh-orders');

    const claimModal = document.getElementById('claim-modal');
    const claimForm = document.getElementById('claim-form');
    const claimOrderRefInput = document.getElementById('claim-order-ref');
    const claimImageInput = document.getElementById('claim-image');
    const claimSmsText = document.getElementById('claim-sms-text');
    const btnCloseClaim = document.getElementById('btn-close-claim');
    const btnSubmitClaim = document.getElementById('btn-submit-claim');

    const successOverlay = document.getElementById('success-overlay');
    const successTitle = document.getElementById('success-title');
    const successDesc = document.getElementById('success-desc');
    const btnSuccessDone = document.getElementById('btn-success-done');

    function fmtNaira(val) {
        return `₦${Number(val || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function fmtWhole(val) {
        const n = Number(val || 0);
        return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
    }

    function showToast(message, type = 'success') {
        const toast = document.getElementById('bryt-toast');
        const toastText = document.getElementById('toast-text');
        const iconWrap = document.getElementById('toast-icon-wrap');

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
            const l1 = document.createElementNS(svgNS, 'line');
            l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line');
            l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1); svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);

        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4500);
    }

    async function invokeA2C(bodyPayload) {
        const { data, error } = await window.db.functions.invoke('a2c-process', {
            method: 'POST',
            body: bodyPayload
        });

        if (error) {
            let msg = error.message || 'Connection error. Please try again.';
            try {
                if (error.context && typeof error.context.json === 'function') {
                    const errBody = await error.context.json();
                    if (errBody && errBody.message) msg = errBody.message;
                }
            } catch (_) {}
            throw new Error(msg);
        }
        if (data && data.success === false) {
            throw new Error(data.message || 'Request failed.');
        }
        return data;
    }

    function setStep(stepNum) {
        [step1Form, step2Form, step3Form].forEach((f, idx) => {
            f.classList.toggle('active', idx + 1 === stepNum);
        });
        [ind1, ind2, ind3].forEach((el, idx) => {
            el.classList.remove('active', 'done');
            if (idx + 1 < stepNum) el.classList.add('done');
            else if (idx + 1 === stepNum) el.classList.add('active');
        });
    }

    function updateNetworkUI() {
        const r = RATES[selectedNetwork];
        const exampleIn = 10000;
        const exampleOut = Math.round(exampleIn * (Number(r.customer_rate) / 100));

        rulesBanner.textContent = '';
        const strong = document.createElement('strong');
        strong.textContent = `${r.display_name} Rate: ${r.customer_rate}%`;
        rulesBanner.appendChild(strong);
        const extraNote = selectedNetwork === 'airtel' ? ' • 1 transfer/day per line.' : '.';
        rulesBanner.appendChild(
            document.createTextNode(
                ` (${fmtWhole(exampleIn)} airtime → ${fmtWhole(exampleOut)} wallet cash). Limits: ${fmtWhole(r.min_amount)} – ${fmtWhole(r.max_amount)}${extraNote}`
            )
        );

        sharePinHint.textContent = selectedNetwork === 'mtn'
            ? 'Make sure your MTN 4-digit Share PIN is changed from the default 0000 via *321# before continuing.'
            : 'Make sure you know your 4-digit Airtel Me2U Transfer PIN (default 1234, manageable via *321#) before continuing.';

        sharePinLabel.textContent = selectedNetwork === 'mtn'
            ? '4-Digit MTN Share PIN'
            : '4-Digit Airtel Me2U PIN';

        amountInput.min = String(r.min_amount);
        amountInput.max = String(r.max_amount);
        btnRequestOtp.disabled = !r.is_active;
        btnRequestOtp.textContent = r.is_active ? 'Send OTP to Phone' : `${r.display_name} Temporarily Paused`;

        updateCalculator();
    }

    function updateCalculator() {
        const r = RATES[selectedNetwork];
        const amt = Number(amountInput.value || 0);
        const ratePct = Number(r.customer_rate || 70);
        const payout = amt > 0 ? Math.round(amt * (ratePct / 100) * 100) / 100 : 0;

        calcAirtime.textContent = fmtNaira(amt);
        calcRate.textContent = `${ratePct}%`;
        calcPayout.textContent = fmtNaira(payout);
    }

    async function loadBalance() {
        const { data: wallet } = await window.db.from('wallets').select('balance').eq('user_id', user.id).single();
        if (wallet) {
            balanceEl.textContent = fmtNaira(wallet.balance);
        }
    }

    async function loadRates() {
        const { data, error } = await window.db
            .from('a2c_rates')
            .select('network, display_name, customer_rate, min_amount, max_amount, daily_limit_per_user, min_kyc_tier, is_active');

        if (!error && Array.isArray(data)) {
            data.forEach((row) => {
                const key = String(row.network || '').toLowerCase();
                if (Object.hasOwn(RATES, key)) {
                    RATES[key] = {
                        display_name: row.display_name || key.toUpperCase(),
                        customer_rate: Number(row.customer_rate),
                        min_amount: Number(row.min_amount),
                        max_amount: Number(row.max_amount),
                        daily_limit_per_user: Number(row.daily_limit_per_user),
                        min_kyc_tier: Number(row.min_kyc_tier ?? 2),
                        is_active: Boolean(row.is_active)
                    };
                }
            });
        }

        ['mtn', 'airtel'].forEach((net) => {
            const badge = document.getElementById(`rate-badge-${net}`);
            const btn = document.querySelector(`.network-btn[data-network="${net}"]`);
            if (badge) badge.textContent = RATES[net].is_active ? `${RATES[net].customer_rate}% Payout` : 'Paused';
            if (btn) btn.classList.toggle('disabled', !RATES[net].is_active);
        });

        updateNetworkUI();
    }

    async function checkOrderStatus(orderRef, triggerBtn = null) {
        const prevText = triggerBtn ? triggerBtn.textContent : '';
        if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = 'Checking...'; }

        try {
            const res = await invokeA2C({ action: 'check_status', order_ref: orderRef });
            if (res.status === 'success' || res.wallet_credited) {
                checkingCard.classList.remove('active');
                activeCheckingRef = null;
                successTitle.textContent = 'Wallet Credited!';
                successDesc.textContent = res.message || `${fmtNaira(res.customer_payout)} has been credited to your BRYT Pay wallet.`;
                successOverlay.classList.add('active');
                await Promise.all([loadBalance(), loadRecentOrders()]);
            } else if (res.status === 'failed') {
                checkingCard.classList.remove('active');
                showToast(res.message || 'Transfer failed.', 'error');
                await loadRecentOrders();
            } else {
                showToast(res.message || 'Still confirming with network. Check again in a minute.', 'success');
            }
        } catch (err) {
            showToast(err.message || 'Could not check status right now.', 'error');
        } finally {
            if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = prevText; }
        }
    }

    function openClaimModal(orderRef) {
        claimOrderRefInput.value = orderRef;
        claimImageInput.value = '';
        claimSmsText.value = '';
        claimModal.classList.add('active');
    }

    async function loadRecentOrders() {
        const { data, error } = await window.db
            .from('a2c_orders')
            .select('order_ref, provider_transid, network, phone, airtime_amount, customer_payout, status, wallet_credited, claim_status, claim_reason, claim_attempts, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(10);

        ordersListEl.textContent = '';

        if (error) {
            ordersListEl.textContent = 'Could not load conversion history.';
            return;
        }
        if (!data || data.length === 0) {
            ordersListEl.textContent = 'No Airtime-to-Cash conversions yet.';
            return;
        }

        data.forEach((order) => {
            const row = document.createElement('div');
            row.className = 'order-item';

            const left = document.createElement('div');
            left.className = 'order-left';

            const logoBox = document.createElement('div');
            logoBox.className = 'order-logo';
            const img = document.createElement('img');
            const netKey = Object.hasOwn(LOGOS, order.network) ? order.network : 'mtn';
            img.src = `../../assets/img/${LOGOS[netKey]}`;
            img.alt = netKey.toUpperCase();
            logoBox.appendChild(img);

            const info = document.createElement('div');
            info.style.minWidth = '0';

            const title = document.createElement('div');
            title.className = 'order-title';
            title.textContent = `${netKey.toUpperCase()} ${fmtWhole(order.airtime_amount)} → ${order.phone}`;

            const sub = document.createElement('div');
            sub.className = 'order-sub';
            const dt = new Date(order.created_at).toLocaleString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            sub.textContent = `${dt} • ${order.order_ref.slice(-10)}`;

            info.append(title, sub);
            if (order.claim_status === 'rejected' && order.claim_reason) {
                const reasonEl = document.createElement('div');
                reasonEl.className = 'order-sub';
                reasonEl.style.color = '#dc2626';
                reasonEl.textContent = `Claim rejected: ${order.claim_reason}`;
                info.appendChild(reasonEl);
            }

            left.append(logoBox, info);

            const right = document.createElement('div');
            right.className = 'order-right';

            const payoutEl = document.createElement('div');
            payoutEl.className = 'order-payout';
            payoutEl.textContent = `+${fmtNaira(order.customer_payout)}`;

            const pill = document.createElement('span');
            const st = String(order.status || 'pending').toLowerCase();
            if (st === 'success' || order.wallet_credited) {
                pill.className = 'status-pill st-success';
                pill.textContent = 'Credited';
            } else if (st === 'checking' || st === 'pending' || st === 'claim_pending') {
                pill.className = 'status-pill st-checking';
                pill.textContent = st === 'claim_pending' ? 'Claim Reviewing' : 'Checking';
            } else {
                pill.className = 'status-pill st-failed';
                pill.textContent = st === 'claim_rejected' ? 'Claim Rejected' : 'Failed';
            }

            right.append(payoutEl, pill);

            const ageMins = (Date.now() - new Date(order.created_at).getTime()) / 60000;
            if (!order.wallet_credited && (st === 'checking' || st === 'pending')) {
                const chkBtn = document.createElement('button');
                chkBtn.type = 'button';
                chkBtn.className = 'mini-action-btn';
                chkBtn.textContent = 'Check Status';
                chkBtn.addEventListener('click', () => checkOrderStatus(order.order_ref, chkBtn));
                right.appendChild(chkBtn);
            }

            const canTryClaim =
                !order.wallet_credited &&
                Boolean(order.provider_transid) &&
                Number(order.claim_attempts || 0) < 2 &&
                (st === 'failed' || st === 'claim_rejected' || ((st === 'checking' || st === 'pending') && ageMins >= 30));

            if (canTryClaim) {
                const claimBtn = document.createElement('button');
                claimBtn.type = 'button';
                claimBtn.className = 'mini-action-btn';
                claimBtn.textContent = Number(order.claim_attempts || 0) > 0 ? 'Retry Claim' : 'Submit Claim';
                claimBtn.addEventListener('click', () => openClaimModal(order.order_ref));
                right.appendChild(claimBtn);
            }

            row.append(left, right);
            ordersListEl.appendChild(row);
        });
    }

    // Network Selection
    document.querySelectorAll('.network-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const net = btn.getAttribute('data-network');
            if (!Object.hasOwn(RATES, net)) return;
            document.querySelectorAll('.network-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            selectedNetwork = net;
            updateNetworkUI();
        });
    });

    // Sanitize numeric inputs
    phoneInput.addEventListener('input', () => { phoneInput.value = phoneInput.value.replace(/\D/g, '').slice(0, 11); });
    otpInput.addEventListener('input', () => { otpInput.value = otpInput.value.replace(/\D/g, '').slice(0, currentOtpLength); });
    sharePinInput.addEventListener('input', () => { sharePinInput.value = sharePinInput.value.replace(/\D/g, '').slice(0, 4); });
    amountInput.addEventListener('input', updateCalculator);

    document.querySelectorAll('.amt-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            amountInput.value = chip.getAttribute('data-amt');
            updateCalculator();
        });
    });

    btnTogglePin.addEventListener('click', () => {
        const isPass = sharePinInput.type === 'password';
        sharePinInput.type = isPass ? 'text' : 'password';
        btnTogglePin.textContent = isPass ? 'Hide' : 'Show';
    });

    // STEP 1 SUBMIT: REQUEST OTP
    step1Form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isBusy) return;

        const phone = phoneInput.value.replace(/\D/g, '');
        if (!/^0[789][01]\d{8}$/.test(phone)) {
            return showToast('Enter a valid 11-digit Nigerian phone number.', 'error');
        }

        isBusy = true;
        btnRequestOtp.disabled = true;
        btnRequestOtp.textContent = 'Sending OTP...';

        try {
            const res = await invokeA2C({ action: 'request_otp', network: selectedNetwork, phone });

            currentSessionId = res.session_id;
            currentPhone = res.phone || phone;
            currentOtpLength = Number(res.otp_length || (selectedNetwork === 'mtn' ? 6 : 4));

            otpInput.value = '';
            otpInput.maxLength = currentOtpLength;
            otpInput.placeholder = currentOtpLength === 6 ? 'e.g. 482913' : 'e.g. 4829';
            otpLabel.textContent = `Enter ${currentOtpLength}-Digit SMS OTP`;
            otpSentBanner.textContent = `An OTP was sent to ${currentPhone} (${RATES[selectedNetwork].display_name}). Enter the ${currentOtpLength}-digit code below.`;

            setStep(2);
            otpInput.focus();
            showToast(res.message || 'OTP sent successfully!', 'success');
        } catch (err) {
            showToast(err.message || 'Could not send OTP.', 'error');
        } finally {
            isBusy = false;
            btnRequestOtp.disabled = !RATES[selectedNetwork].is_active;
            btnRequestOtp.textContent = 'Send OTP to Phone';
        }
    });

    btnBackStep1.addEventListener('click', () => {
        currentSessionId = null;
        otpInput.value = '';
        setStep(1);
    });

    // STEP 2 SUBMIT: CONFIRM OTP
    step2Form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isBusy || !currentSessionId) return;

        const otp = otpInput.value.replace(/\D/g, '');
        if (otp.length !== currentOtpLength) {
            return showToast(`Enter the exact ${currentOtpLength}-digit OTP sent to ${currentPhone}.`, 'error');
        }

        isBusy = true;
        btnConfirmOtp.disabled = true;
        btnConfirmOtp.textContent = 'Verifying OTP...';

        try {
            const res = await invokeA2C({ action: 'confirm_otp', session_id: currentSessionId, otp });

            if (res.sim_balance !== null && res.sim_balance !== undefined) {
                simPhoneLabel.textContent = `${RATES[selectedNetwork].display_name} • ${currentPhone}`;
                simBalVal.textContent = `Airtime: ${fmtNaira(res.sim_balance)}`;
                simBalBox.style.display = 'flex';
            } else {
                simBalBox.style.display = 'none';
            }

            amountInput.value = '';
            sharePinInput.value = '';
            updateCalculator();
            setStep(3);
            amountInput.focus();
            showToast('OTP verified! Enter amount and Share PIN.', 'success');
        } catch (err) {
            showToast(err.message || 'Invalid OTP.', 'error');
        } finally {
            isBusy = false;
            btnConfirmOtp.disabled = false;
            btnConfirmOtp.textContent = 'Verify OTP';
        }
    });

    btnCancelStep3.addEventListener('click', () => {
        currentSessionId = null;
        amountInput.value = '';
        sharePinInput.value = '';
        setStep(1);
    });

    // STEP 3 SUBMIT: CONVERT AIRTIME
    step3Form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isBusy || !currentSessionId) return;

        const r = RATES[selectedNetwork];
        const amount = Math.floor(Number(amountInput.value));
        const sharePin = sharePinInput.value.replace(/\D/g, '');

        if (!Number.isFinite(amount) || amount < r.min_amount || amount > r.max_amount) {
            return showToast(`Amount must be between ${fmtWhole(r.min_amount)} and ${fmtWhole(r.max_amount)}.`, 'error');
        }
        if (!/^\d{4}$/.test(sharePin)) {
            return showToast('Enter your valid 4-digit network Share PIN.', 'error');
        }
        if (selectedNetwork === 'mtn' && sharePin === '0000') {
            return showToast('MTN blocks the default 0000 Share PIN. Change it via *321# first.', 'error');
        }

        isBusy = true;
        btnConvertNow.disabled = true;
        btnConvertNow.textContent = 'Converting Airtime...';

        try {
            const res = await invokeA2C({
                action: 'convert',
                session_id: currentSessionId,
                amount,
                share_pin: sharePin
            });

            sharePinInput.value = '';
            currentSessionId = null;

            if (res.status === 'success') {
                successTitle.textContent = 'Wallet Credited!';
                successDesc.textContent = res.message || `${fmtNaira(res.customer_payout)} has been credited to your BRYT Pay wallet.`;
                successOverlay.classList.add('active');
                setStep(1);
                await Promise.all([loadBalance(), loadRecentOrders()]);
            } else if (res.status === 'checking') {
                activeCheckingRef = res.order_ref;
                checkingDesc.textContent = `${res.message || 'Confirming with network.'} (Ref: ${res.order_ref})`;
                checkingCard.classList.add('active');
                setStep(1);
                await loadRecentOrders();
                showToast('Checking transaction with network — do not retry.', 'success');
            } else {
                showToast(res.message || 'Conversion failed.', 'error');
                setStep(1);
                await loadRecentOrders();
            }
        } catch (err) {
            sharePinInput.value = '';
            currentSessionId = null;
            showToast(err.message || 'Conversion failed. Please try again.', 'error');
            setStep(1);
            await loadRecentOrders();
        } finally {
            isBusy = false;
            btnConvertNow.disabled = false;
            btnConvertNow.textContent = 'Convert Airtime Now';
        }
    });

    btnCheckActiveStatus.addEventListener('click', () => {
        if (activeCheckingRef) checkOrderStatus(activeCheckingRef, btnCheckActiveStatus);
    });
    btnStartNewFromCheck.addEventListener('click', () => {
        checkingCard.classList.remove('active');
        activeCheckingRef = null;
    });
    btnSuccessDone.addEventListener('click', () => {
        successOverlay.classList.remove('active');
        loadBalance();
        loadRecentOrders();
    });
    btnRefreshOrders.addEventListener('click', () => {
        loadBalance();
        loadRecentOrders();
    });

    // Claim Modal Handlers
    btnCloseClaim.addEventListener('click', () => claimModal.classList.remove('active'));
    claimModal.addEventListener('click', (e) => {
        if (e.target === claimModal) claimModal.classList.remove('active');
    });

    claimForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = claimImageInput.files && claimImageInput.files[0];
        const orderRef = claimOrderRefInput.value.trim();

        if (!orderRef || !file) return showToast('Attach your debit SMS screenshot first.', 'error');
        if (file.size > 5 * 1024 * 1024) return showToast('Screenshot must be 5 MB or smaller.', 'error');

        btnSubmitClaim.disabled = true;
        btnSubmitClaim.textContent = 'Uploading...';

        try {
            const fd = new FormData();
            fd.append('action', 'submit_claim');
            fd.append('order_ref', orderRef);
            fd.append('sms_image', file, file.name || 'debit-sms.jpg');
            if (claimSmsText.value.trim()) fd.append('sms_text', claimSmsText.value.trim());

            const res = await invokeA2C(fd);
            claimModal.classList.remove('active');
            showToast(res.message || 'Claim submitted successfully!', 'success');
            await loadRecentOrders();
        } catch (err) {
            showToast(err.message || 'Could not upload claim.', 'error');
        } finally {
            btnSubmitClaim.disabled = false;
            btnSubmitClaim.textContent = 'Upload Claim';
        }
    });

    // INITIALIZE: Load Balance, Rates & Check Tier Eligibility
    const [, , profileRes] = await Promise.all([
        loadBalance(),
        loadRates(),
        window.db.from('profiles').select('kyc_tier, kyc_status').eq('id', user.id).single()
    ]);

    const profile = profileRes?.data || { kyc_tier: 0, kyc_status: 'none' };
    const userTier = Number(profile.kyc_tier || 0);
    const activeTiers = Object.values(RATES).filter((r) => r.is_active).map((r) => Number(r.min_kyc_tier || 0));
    const requiredTier = activeTiers.length > 0 ? Math.min(...activeTiers) : 2;

    if (loadingCard) loadingCard.style.display = 'none';

    if (userTier < requiredTier) {
        const lockIcon = document.getElementById('a2c-lock-icon');
        const titleEl = document.getElementById('a2c-blocker-title');
        const descEl = document.getElementById('a2c-blocker-desc');
        const ctaEl = document.getElementById('a2c-blocker-cta');

        if (profile.kyc_status === 'pending_review') {
            if (lockIcon) lockIcon.classList.add('pending');
            if (titleEl) titleEl.textContent = `Tier ${requiredTier} Verification Pending`;
            if (descEl) descEl.textContent = 'Your Tier 2 submission is currently under review and will be approved soon. Airtime-to-Cash unlocks automatically once approved.';
            if (ctaEl) ctaEl.textContent = 'View Verification Status';
        } else {
            if (titleEl) titleEl.textContent = `Tier ${requiredTier} Verification Required`;
            if (ctaEl) ctaEl.textContent = `Upgrade to Tier ${requiredTier}`;
        }

        if (kycBlocker) kycBlocker.style.display = 'block';
        return;
    }

    if (mainFlow) mainFlow.style.display = 'block';
    await loadRecentOrders();
});