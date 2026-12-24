document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let currentBalance = 0;
    let registeredEmail = user.email || '';
    let currentPinInput = '';
    let latestSlipData = null;
    let isProcessing = false;

    const BLOCKED_TEST_NINS = new Set([
        '12345678901',
        '01234567890',
        '98765432109',
        '10987654321',
        '12345678910',
        '12345678900'
    ]);

    const PRICING = {
        'Information Slip': 300,
        'Regular Slip': 400,
        'Standard Slip': 400,
        'Premium Slip': 500
    };

    let selectedService = '';
    let selectedPrice = 0;

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
    }

    function safeHttpsUrl(raw) {
        try {
            const parsed = new URL(String(raw || '').trim());
            return parsed.protocol === 'https:' ? parsed.href : '';
        } catch (_) {
            return '';
        }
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
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);
        } else {
            const l1 = document.createElementNS(svgNS, 'line');
            l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line');
            l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1);
            svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);

        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4500);
    }

    function validateNinInput(nin) {
        if (!/^\d{11}$/.test(nin)) {
            return 'Please enter a valid 11-digit NIN.';
        }
        if (/^(\d)\1{10}$/.test(nin) || new Set(nin.split('')).size < 3) {
            return 'That does not look like a valid NIN. Please check the number and try again.';
        }
        if (BLOCKED_TEST_NINS.has(nin)) {
            return 'Test or sequential numbers are not allowed. Enter a real 11-digit NIN.';
        }
        return null;
    }

    function formatNinPreview(nin) {
        return `${nin.slice(0, 4)} - ${nin.slice(4, 7)} - ${nin.slice(7)}`;
    }

    const userBalanceEl = document.getElementById('user-balance');
    const serviceModal = document.getElementById('service-modal');
    const modalCloseTrigger = document.getElementById('modal-close-trigger');
    const modalCancelBtn = document.getElementById('modal-cancel-btn');
    const ninForm = document.getElementById('nin-form');
    const inputIdentifier = document.getElementById('nin-identifier');
    const inputConfirmNin = document.getElementById('nin-confirm');
    const phonePrefixWarning = document.getElementById('phone-prefix-warning');
    const pinStepNinPreview = document.getElementById('pin-step-nin-preview');
    const inputCustomerEmail = document.getElementById('customer-email');
    const consentCheck = document.getElementById('consent-check');
    const registeredEmailHint = document.getElementById('registered-email-hint');
    const successOverlay = document.getElementById('success-overlay');

    const tabPhone = document.getElementById('tab-phone-num');
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const btnProceedToPin = document.getElementById('btn-proceed-to-pin');
    const btnSubmitPin = document.getElementById('modal-submit-pin');
    const btnDownloadSlip = document.getElementById('btn-download-slip');
    const btnOpenSlip = document.getElementById('btn-open-slip');
    const btnDoneSlip = document.getElementById('btn-done-slip');

    if (ninForm) {
        ninForm.addEventListener('submit', (e) => e.preventDefault());
    }

    function updateBalanceUI(balance) {
        currentBalance = parseFloat(balance) || 0;
        userBalanceEl.textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
    }

    async function loadProfileAndBalance() {
        const [{ data: wallet }, { data: profile }] = await Promise.all([
            window.db.from('wallets').select('balance').eq('user_id', user.id).single(),
            window.db.from('profiles').select('email').eq('id', user.id).single()
        ]);

        if (wallet) updateBalanceUI(wallet.balance);
        if (profile?.email) registeredEmail = profile.email;
        if (registeredEmail && registeredEmailHint) {
            registeredEmailHint.textContent = `Automatically sent to ${registeredEmail}. Enter a customer email above to also send them a copy.`;
        }
    }
    await loadProfileAndBalance();

    if (tabPhone) {
        tabPhone.addEventListener('click', (e) => {
            e.preventDefault();
            showToast('Phone number lookup is currently unavailable. Please use your 11-digit NIN.', 'error');
        });
    }

    window.goToStep = function (stepNum) {
        document.querySelectorAll('.modal-step').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.dot-nav').forEach(el => el.classList.remove('active'));
        document.getElementById(`step-${stepNum}`).classList.add('active');
        document.getElementById(`dot-${stepNum}`).classList.add('active');

        if (stepNum === 2) {
            currentPinInput = '';
            updatePinUI();
        }
    };

    inputIdentifier.addEventListener('input', () => {
        const clean = inputIdentifier.value.replace(/\D/g, '').slice(0, 11);
        inputIdentifier.value = clean;
        if (phonePrefixWarning) {
            const looksLikePhone = /^(070|080|081|090|091)\d*$/.test(clean) && clean.length >= 3;
            phonePrefixWarning.style.display = looksLikePhone ? 'block' : 'none';
        }
    });

    inputConfirmNin.addEventListener('input', () => {
        inputConfirmNin.value = inputConfirmNin.value.replace(/\D/g, '').slice(0, 11);
    });

    inputConfirmNin.addEventListener('paste', (e) => {
        e.preventDefault();
        showToast('Please re-type the 11-digit NIN to prevent typos.', 'error');
    });

    function closeModal() {
        if (isProcessing) return;
        serviceModal.classList.remove('active');
        setTimeout(() => { serviceModal.style.display = 'none'; }, 300);
    }

    if (modalCloseTrigger) modalCloseTrigger.addEventListener('click', closeModal);
    if (modalCancelBtn) modalCancelBtn.addEventListener('click', closeModal);
    serviceModal.addEventListener('click', (e) => {
        if (e.target === serviceModal) closeModal();
    });

    function updatePinUI() {
        pinDots.forEach((dot, idx) => {
            if (idx < currentPinInput.length) dot.classList.add('filled');
            else dot.classList.remove('filled');
        });
        btnSubmitPin.disabled = currentPinInput.length !== 4 || isProcessing;
    }

    keypadBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isProcessing) return;
            const val = btn.getAttribute('data-val');
            if (val === 'back') currentPinInput = currentPinInput.slice(0, -1);
            else if (/^\d$/.test(val) && currentPinInput.length < 4) currentPinInput += val;
            updatePinUI();
        });
    });

    document.querySelectorAll('.service-card').forEach(card => {
        card.addEventListener('click', () => {
            const svc = card.getAttribute('data-service') || '';
            if (!Object.hasOwn(PRICING, svc)) return;

            selectedService = svc;
            selectedPrice = PRICING[svc];

            const imgFile = (card.getAttribute('data-img') || '').replace(/[^a-zA-Z0-9._-]/g, '');

            document.getElementById('modal-service-title').textContent = selectedService;
            document.getElementById('modal-service-desc').textContent = card.getAttribute('data-desc') || '';
            document.getElementById('modal-slip-preview').src = `../../assets/img/${imgFile || 'nimc-logo.png'}`;
            document.getElementById('modal-pay-amt-pin').textContent = `₦${selectedPrice.toLocaleString('en-NG')}`;

            if (ninForm) ninForm.reset();
            if (phonePrefixWarning) phonePrefixWarning.style.display = 'none';
            goToStep(1);

            serviceModal.style.display = 'flex';
            setTimeout(() => serviceModal.classList.add('active'), 10);
        });
    });

    btnProceedToPin.addEventListener('click', () => {
        const cleanNin = inputIdentifier.value.replace(/\D/g, '');
        const confirmNin = inputConfirmNin.value.replace(/\D/g, '');

        const ninError = validateNinInput(cleanNin);
        if (ninError) {
            showToast(ninError, 'error');
            inputIdentifier.focus();
            return;
        }

        if (cleanNin !== confirmNin) {
            showToast('The two NIN entries do not match. Please double-check.', 'error');
            inputConfirmNin.focus();
            return;
        }

        const optEmail = inputCustomerEmail.value.trim();
        if (optEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(optEmail)) {
            showToast('Please enter a valid customer email address (or leave it blank).', 'error');
            inputCustomerEmail.focus();
            return;
        }

        if (!consentCheck.checked) {
            showToast('Please confirm the NIN is accurate and you have consent.', 'error');
            return;
        }

        if (currentBalance < selectedPrice) {
            showToast(`Insufficient balance. You need at least ₦${selectedPrice.toLocaleString('en-NG')}.`, 'error');
            return;
        }

        if (pinStepNinPreview) {
            pinStepNinPreview.textContent = `NIN: ${formatNinPreview(cleanNin)}`;
        }
        goToStep(2);
    });

    function triggerPdfDownload(slip) {
        if (!slip) return;
        const safeUrl = safeHttpsUrl(slip.public_url);

        if (window.Capacitor?.isNativePlatform?.() && safeUrl) {
            window.open(safeUrl, '_blank', 'noopener,noreferrer');
            return;
        }

        if (slip.pdf_base64) {
            const byteChars = atob(slip.pdf_base64);
            const byteNumbers = new Array(byteChars.length);
            for (let i = 0; i < byteChars.length; i++) {
                byteNumbers[i] = byteChars.charCodeAt(i);
            }
            const blob = new Blob([new Uint8Array(byteNumbers)], { type: 'application/pdf' });
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = String(slip.file_name || 'BRYT_NIN_SLIP.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        } else if (safeUrl) {
            window.open(safeUrl, '_blank', 'noopener,noreferrer');
        }
    }

    btnDownloadSlip.addEventListener('click', () => triggerPdfDownload(latestSlipData));

    btnDoneSlip.addEventListener('click', () => {
        successOverlay.classList.remove('active');
        latestSlipData = null;
        loadProfileAndBalance();
    });

    btnSubmitPin.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPinInput) || isProcessing) return;

        const cleanNin = inputIdentifier.value.replace(/\D/g, '');
        const customerEmail = inputCustomerEmail.value.trim().toLowerCase();

        isProcessing = true;
        btnSubmitPin.disabled = true;
        btnSubmitPin.textContent = 'Generating Slip...';

        try {
            const { data, error } = await window.db.functions.invoke('process-nin-slip', {
                method: 'POST',
                body: {
                    identifier_type: 'NIN_NUMBER',
                    identifier_value: cleanNin,
                    service_type: selectedService,
                    customer_email: customerEmail || null,
                    pin: currentPinInput,
                    consent: true
                }
            });

            if (error) {
                let serverMsg = error.message || 'Unable to generate slip.';
                try {
                    if (error.context && typeof error.context.json === 'function') {
                        const errBody = await error.context.json();
                        if (errBody?.error) serverMsg = errBody.error;
                    }
                } catch (_) {}
                throw new Error(serverMsg);
            }

            if (!data || !data.success) {
                throw new Error(data?.error || 'Failed to generate NIN slip.');
            }

            currentPinInput = '';
            latestSlipData = data;
            if (data.new_balance !== null && data.new_balance !== undefined) {
                updateBalanceUI(data.new_balance);
            }

            document.getElementById('res-verified-name').textContent = data.customer_name || 'Verified';
            document.getElementById('res-slip-type').textContent = data.service_type || selectedService;
            document.getElementById('res-order-ref').textContent = `#${data.order_reference}`;

            const emailList = Array.isArray(data.emailed_to) ? data.emailed_to.join(' & ') : registeredEmail;
            document.getElementById('success-email-note').textContent = data.email_sent
                ? `Your PDF slip is ready and a copy has been emailed to ${emailList}.`
                : 'Your PDF slip is ready for immediate download below.';

            const safeUrl = safeHttpsUrl(data.public_url);
            if (safeUrl) {
                btnOpenSlip.href = safeUrl;
                btnOpenSlip.rel = 'noopener noreferrer';
                btnOpenSlip.style.display = 'flex';
            } else {
                btnOpenSlip.style.display = 'none';
            }

            isProcessing = false;
            closeModal();
            successOverlay.classList.add('active');

            if (!window.Capacitor?.isNativePlatform?.()) {
                triggerPdfDownload(data);
            }
        } catch (err) {
            showToast(err?.message || 'Could not complete request.', 'error');
            currentPinInput = '';
            loadProfileAndBalance();
        } finally {
            isProcessing = false;
            btnSubmitPin.textContent = 'Pay & Generate';
            updatePinUI();
        }
    });
});