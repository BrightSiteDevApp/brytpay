document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.href = '/auth/login.html'; return; }

    const user = session.user;
    let currentBalance = 0;
    let registeredEmail = user.email || '';
    let currentPinInput = '';
    let latestSlipData = null;

    // Smart back routing
    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
    }

    function showToast(message, type = 'success') {
        const toast = document.getElementById('bryt-toast');
        const toastText = document.getElementById('toast-text');
        const iconWrap = document.getElementById('toast-icon-wrap');

        toast.className = `bryt-toast toast-${type}`;
        iconWrap.textContent = '';

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '3');

        if (type === 'success') {
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);
        } else {
            const l1 = document.createElementNS(svgNS, 'line');
            l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6');
            l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line');
            l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6');
            l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1);
            svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);

        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4500);
    }

    const PRICING = {
        NIN_NUMBER: { 'Information Slip': 300, 'Regular Slip': 400, 'Standard Slip': 400, 'Premium Slip': 500 },
        PHONE_NUMBER: { 'Information Slip': 350, 'Regular Slip': 450, 'Standard Slip': 450, 'Premium Slip': 600 }
    };

    let activeType = 'NIN_NUMBER';
    let selectedService = '';
    let selectedPrice = 0;

    const userBalanceEl = document.getElementById('user-balance');
    const serviceModal = document.getElementById('service-modal');
    const modalCloseTrigger = document.getElementById('modal-close-trigger');
    const modalCancelBtn = document.getElementById('modal-cancel-btn');
    const labelIdentifier = document.getElementById('label-identifier');
    const inputIdentifier = document.getElementById('nin-identifier');
    const inputCustomerEmail = document.getElementById('customer-email');
    const consentCheck = document.getElementById('consent-check');
    const registeredEmailHint = document.getElementById('registered-email-hint');
    const successOverlay = document.getElementById('success-overlay');

    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const btnProceedToPin = document.getElementById('btn-proceed-to-pin');
    const btnSubmitPin = document.getElementById('modal-submit-pin');
    const btnDownloadSlip = document.getElementById('btn-download-slip');
    const btnOpenSlip = document.getElementById('btn-open-slip');
    const btnDoneSlip = document.getElementById('btn-done-slip');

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

    window.goToStep = function(stepNum) {
        document.querySelectorAll('.modal-step').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.dot-nav').forEach(el => el.classList.remove('active'));
        document.getElementById(`step-${stepNum}`).classList.add('active');
        document.getElementById(`dot-${stepNum}`).classList.add('active');

        if (stepNum === 2) {
            currentPinInput = '';
            updatePinUI();
        }
    };

    // Keep digits only in NIN / Phone input
    inputIdentifier.addEventListener('input', () => {
        inputIdentifier.value = inputIdentifier.value.replace(/\D/g, '').slice(0, 11);
    });

    const tabNin = document.getElementById('tab-nin-num');
    const tabPhone = document.getElementById('tab-phone-num');

    function updateCardPrices() {
        document.getElementById('price-info').textContent = `₦${PRICING[activeType]['Information Slip']}`;
        document.getElementById('price-reg').textContent = `₦${PRICING[activeType]['Regular Slip']}`;
        document.getElementById('price-stan').textContent = `₦${PRICING[activeType]['Standard Slip']}`;
        document.getElementById('price-pre').textContent = `₦${PRICING[activeType]['Premium Slip']}`;
    }

    tabNin.addEventListener('click', () => {
        tabNin.classList.add('active');
        tabPhone.classList.remove('active');
        activeType = 'NIN_NUMBER';
        labelIdentifier.textContent = 'National Identity Number (NIN)';
        inputIdentifier.placeholder = 'Enter the 11-digit NIN';
        updateCardPrices();
    });

    tabPhone.addEventListener('click', () => {
        tabPhone.classList.add('active');
        tabNin.classList.remove('active');
        activeType = 'PHONE_NUMBER';
        labelIdentifier.textContent = 'Linked Phone Number';
        inputIdentifier.placeholder = 'Enter the 11-digit phone number';
        updateCardPrices();
    });

    function closeModal() {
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
        btnSubmitPin.disabled = currentPinInput.length !== 4;
    }

    keypadBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-val');
            if (val === 'back') {
                currentPinInput = currentPinInput.slice(0, -1);
            } else if (val && currentPinInput.length < 4) {
                currentPinInput += val;
            }
            updatePinUI();
        });
    });

    document.querySelectorAll('.service-card').forEach(card => {
        card.addEventListener('click', () => {
            selectedService = card.getAttribute('data-service');
            selectedPrice = PRICING[activeType][selectedService];

            document.getElementById('modal-service-title').textContent = selectedService;
            document.getElementById('modal-service-desc').textContent = card.getAttribute('data-desc');
            document.getElementById('modal-slip-preview').src = `../../assets/img/${card.getAttribute('data-img')}`;
            document.getElementById('modal-pay-amt-pin').textContent = `₦${selectedPrice.toLocaleString()}`;

            document.getElementById('nin-form').reset();
            goToStep(1);

            serviceModal.style.display = 'flex';
            setTimeout(() => serviceModal.classList.add('active'), 10);
        });
    });

    // Step 1 -> Step 2 validation
    btnProceedToPin.addEventListener('click', () => {
        const cleanId = inputIdentifier.value.replace(/\D/g, '');
        const label = activeType === 'PHONE_NUMBER' ? 'phone number' : 'NIN';

        if (cleanId.length !== 11) {
            showToast(`Please enter a valid 11-digit ${label}.`, 'error');
            inputIdentifier.focus();
            return;
        }

        const optEmail = inputCustomerEmail.value.trim();
        if (optEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(optEmail)) {
            showToast('Please enter a valid customer email address (or leave it blank).', 'error');
            inputCustomerEmail.focus();
            return;
        }

        if (!consentCheck.checked) {
            showToast('Please confirm that you have obtained consent from the NIN owner.', 'error');
            return;
        }

        if (currentBalance < selectedPrice) {
            showToast(`Insufficient balance. You need at least ₦${selectedPrice.toLocaleString()}.`, 'error');
            return;
        }

        goToStep(2);
    });

    // Helper: download Base64 PDF (with Capacitor / mobile fallback)
    function triggerPdfDownload(slip) {
        if (!slip) return;

        // On native Capacitor WebView, opening the HTTPS PDF URL lets Android save/view cleanly
        if (window.Capacitor?.isNativePlatform?.() && slip.public_url) {
            window.open(slip.public_url, '_blank');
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
            a.download = slip.file_name || 'BRYT_NIN_SLIP.pdf';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        } else if (slip.public_url) {
            window.open(slip.public_url, '_blank');
        }
    }

    btnDownloadSlip.addEventListener('click', () => triggerPdfDownload(latestSlipData));

    btnDoneSlip.addEventListener('click', () => {
        successOverlay.classList.remove('active');
        latestSlipData = null;
        loadProfileAndBalance();
    });

    // Step 2: Call automated Edge Function
    btnSubmitPin.addEventListener('click', async () => {
        if (currentPinInput.length !== 4) return;

        const identifierValue = inputIdentifier.value.replace(/\D/g, '');
        const customerEmail = inputCustomerEmail.value.trim();

        btnSubmitPin.disabled = true;
        btnSubmitPin.textContent = 'Generating Slip...';

        try {
            const { data, error } = await window.db.functions.invoke('process-nin-slip', {
                body: {
                    identifier_type: activeType,
                    identifier_value: identifierValue,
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
                } catch {}
                throw new Error(serverMsg);
            }

            if (!data || !data.success) {
                throw new Error(data?.error || 'Failed to generate NIN slip.');
            }

            latestSlipData = data;
            if (data.new_balance !== null && data.new_balance !== undefined) {
                updateBalanceUI(data.new_balance);
            }

            // Populate instant success overlay
            document.getElementById('res-verified-name').textContent = data.customer_name || 'Verified';
            document.getElementById('res-slip-type').textContent = data.service_type || selectedService;
            document.getElementById('res-order-ref').textContent = `#${data.order_reference}`;

            const emailList = Array.isArray(data.emailed_to) ? data.emailed_to.join(' & ') : registeredEmail;
            document.getElementById('success-email-note').textContent = data.email_sent
                ? `Your PDF slip is ready and a copy has been emailed to ${emailList}.`
                : 'Your PDF slip is ready for immediate download below.';

            if (data.public_url) {
                btnOpenSlip.href = data.public_url;
                btnOpenSlip.style.display = 'flex';
            } else {
                btnOpenSlip.style.display = 'none';
            }

            closeModal();
            successOverlay.classList.add('active');

            // Auto-start download on web browsers
            if (!window.Capacitor?.isNativePlatform?.()) {
                triggerPdfDownload(data);
            }
        } catch (err) {
            showToast(err.message || 'Could not complete request.', 'error');
            currentPinInput = '';
            updatePinUI();
            loadProfileAndBalance();
        } finally {
            btnSubmitPin.textContent = 'Pay & Generate';
            btnSubmitPin.disabled = currentPinInput.length !== 4;
        }
    });
});