document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.href = '/auth/login.html'; return; }

    const user = session.user;
    let currentBalance = 0;
    let selectedService = '';
    let selectedPrice = 0;
    let selectedMode = 'standard'; // 'standard' | 'reprint' | 'retrieval-profile' | 'retrieval-reg'
    let activeRetrievalOption = null;
    let currentPinInput = '';

    // Smart Back Routing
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
            l1.setAttribute('x2', '6');  l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line');
            l2.setAttribute('x1', '6');  l2.setAttribute('y1', '6');
            l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1);
            svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);

        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4000);
    }

    const userBalanceEl = document.getElementById('user-balance');
    const serviceModal = document.getElementById('service-modal');
    const modalCloseTrigger = document.getElementById('modal-close-trigger');
    const modalTitle = document.getElementById('modal-service-title');

    const reprintGroup = document.getElementById('reprint-group');
    const reprintTypeInput = document.getElementById('reprint-type');
    const jambForm = document.getElementById('jamb-form');

    const noticeBox = document.getElementById('dynamic-service-notice');
    const noticeText = document.getElementById('dynamic-notice-text');

    const fullNameInput = document.getElementById('full-name');
    const standardRegRow = document.getElementById('standard-reg-row');
    const jambRegInput = document.getElementById('jamb-reg');
    const jambYearInput = document.getElementById('jamb-year');

    const retrievalGroup = document.getElementById('retrieval-group');
    const retrievalMethodPills = document.getElementById('retrieval-method-pills');
    const retrievalInputLabel = document.getElementById('retrieval-input-label');
    const retrievalIdentifierInput = document.getElementById('retrieval-identifier');
    const retrievalYearInput = document.getElementById('retrieval-year');

    const whatsappInput = document.getElementById('whatsapp');
    const emailInput = document.getElementById('email');

    // Custom Reprint Select
    const reprintSelectWrapper = document.getElementById('reprint-select-wrapper');
    const reprintSelectTrigger = document.getElementById('reprint-select-trigger');
    const reprintSelectText = document.getElementById('reprint-select-text');

    // PIN Keypad Elements
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const btnSubmitPin = document.getElementById('modal-submit-pin');

    // Lookup options for the 2 retrieval services
    const RETRIEVAL_METHODS = {
        'retrieval-profile': [
            {
                key: 'phone',
                pill: 'Phone Number',
                label: 'Registered Phone Number',
                prefix: 'Phone',
                type: 'tel',
                placeholder: 'e.g. 08012345678',
                maxlength: 11,
                uppercase: false,
            },
            {
                key: 'prev_reg',
                pill: 'Prev. Reg No.',
                label: 'Previous JAMB Reg Number',
                prefix: 'Prev Reg',
                type: 'text',
                placeholder: 'e.g. 202512345678AB',
                maxlength: 25,
                uppercase: true,
            },
            {
                key: 'email',
                pill: 'Reg. Email',
                label: 'Registered Email Address',
                prefix: 'Email',
                type: 'email',
                placeholder: 'e.g. candidate@gmail.com',
                maxlength: 100,
                uppercase: false,
            },
        ],
        'retrieval-reg': [
            {
                key: 'profile_code',
                pill: 'Profile Code',
                label: 'JAMB Profile Code (10 Digits)',
                prefix: 'Profile Code',
                type: 'tel',
                placeholder: 'e.g. 4928173645',
                maxlength: 12,
                uppercase: false,
            },
            {
                key: 'phone',
                pill: 'Phone Number',
                label: 'Registered Phone Number',
                prefix: 'Phone',
                type: 'tel',
                placeholder: 'e.g. 08012345678',
                maxlength: 11,
                uppercase: false,
            },
            {
                key: 'email',
                pill: 'Reg. Email',
                label: 'Registered Email Address',
                prefix: 'Email',
                type: 'email',
                placeholder: 'e.g. candidate@gmail.com',
                maxlength: 100,
                uppercase: false,
            },
        ],
    };

    const notices = {
        'Admission Letter': 'Ensure you have accepted your admission on JAMB CAPS before placing this order.',
        'Original Result': 'Get your official JAMB Original Result (with passport photo) required for institutional clearance.',
        'JAMB Reprinting': 'Reprint official JAMB documents: Exam Slips, Registration Slips, or Change of Course/Institution.',
        'Admission Status': "Check your live JAMB Admission Status. You'll receive a downloadable screenshot of your portal.",
        'O-Level Result Check': 'Verify that your O-Level result is uploaded on your JAMB portal. A proof screenshot will be delivered to your app and email.',
        'Profile Code Retrieval': 'Submit any ONE of your registered phone number, previous JAMB reg number, or registered email to retrieve your 10-digit Profile Code.',
        'JAMB Reg Number Retrieval': 'Submit any ONE of your JAMB Profile Code, registered phone number, or registered email to retrieve your JAMB Registration Number.',
    };

    if (reprintSelectTrigger) {
        reprintSelectTrigger.addEventListener('click', () => {
            reprintSelectWrapper.classList.toggle('open');
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('#reprint-select-wrapper')) {
                reprintSelectWrapper.classList.remove('open');
            }
        });

        document.querySelectorAll('#reprint-options-list .custom-option').forEach(opt => {
            opt.addEventListener('click', () => {
                reprintTypeInput.value = opt.getAttribute('data-value');
                reprintSelectText.textContent = opt.textContent;
                reprintSelectText.style.opacity = '1';
                reprintSelectWrapper.classList.remove('open');
            });
        });
    }

    function applyRetrievalOption(opt) {
        activeRetrievalOption = opt;
        retrievalInputLabel.textContent = opt.label;
        retrievalIdentifierInput.type = opt.type;
        retrievalIdentifierInput.placeholder = opt.placeholder;
        retrievalIdentifierInput.maxLength = opt.maxlength;
        retrievalIdentifierInput.style.textTransform = opt.uppercase ? 'uppercase' : 'none';
        retrievalIdentifierInput.value = '';
    }

    function renderRetrievalPills(mode) {
        const options = RETRIEVAL_METHODS[mode] || [];
        retrievalMethodPills.textContent = '';

        options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `identifier-pill${idx === 0 ? ' active' : ''}`;
            btn.textContent = opt.pill;
            btn.addEventListener('click', () => {
                retrievalMethodPills.querySelectorAll('.identifier-pill').forEach(p => p.classList.remove('active'));
                btn.classList.add('active');
                applyRetrievalOption(opt);
            });
            retrievalMethodPills.appendChild(btn);
        });

        if (options.length > 0) {
            applyRetrievalOption(options[0]);
        }
    }

    function validateRetrievalIdentifier() {
        const raw = retrievalIdentifierInput.value.trim();
        if (!raw) {
            showToast(`Please enter your ${activeRetrievalOption?.label || 'lookup detail'}.`, 'error');
            retrievalIdentifierInput.focus();
            return null;
        }

        const key = activeRetrievalOption?.key;
        if (key === 'phone') {
            const digits = raw.replace(/\D/g, '');
            if (!/^0[789][01]\d{8}$/.test(digits)) {
                showToast('Enter a valid 11-digit Nigerian registered phone number.', 'error');
                retrievalIdentifierInput.focus();
                return null;
            }
            return `${activeRetrievalOption.prefix}: ${digits}`;
        }

        if (key === 'email') {
            const cleanEmail = raw.toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
                showToast('Enter a valid registered email address.', 'error');
                retrievalIdentifierInput.focus();
                return null;
            }
            return `${activeRetrievalOption.prefix}: ${cleanEmail}`;
        }

        if (key === 'profile_code') {
            const digits = raw.replace(/\D/g, '');
            if (!/^\d{10}$/.test(digits)) {
                showToast('JAMB Profile Code must be exactly 10 digits.', 'error');
                retrievalIdentifierInput.focus();
                return null;
            }
            return `${activeRetrievalOption.prefix}: ${digits}`;
        }

        // Previous JAMB Reg Number
        const cleanReg = raw.toUpperCase();
        if (cleanReg.length < 8) {
            showToast('Enter a valid previous JAMB Registration Number.', 'error');
            retrievalIdentifierInput.focus();
            return null;
        }
        return `${activeRetrievalOption.prefix}: ${cleanReg}`;
    }

    window.goToStep = function (stepNum) {
        document.querySelectorAll('.modal-step').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.dot').forEach(el => el.classList.remove('active'));
        document.getElementById(`step-${stepNum}`).classList.add('active');
        document.getElementById(`dot-${stepNum}`).classList.add('active');

        if (stepNum === 3) {
            currentPinInput = '';
            updatePinUI();
        }
    };

    window.validateAndGoToStep = function (currentStep, nextStep) {
        const isRetrieval = selectedMode === 'retrieval-profile' || selectedMode === 'retrieval-reg';
        const isReprint = selectedMode === 'reprint';

        if (currentStep === 1) {
            if (isReprint && !reprintTypeInput.value) {
                showToast('Please select a reprint document type.', 'error');
                return;
            }

            if (!fullNameInput.checkValidity()) {
                fullNameInput.reportValidity();
                return;
            }

            if (isRetrieval) {
                if (!validateRetrievalIdentifier()) return;
                const optYear = retrievalYearInput.value.trim();
                if (optYear && (!/^\d{4}$/.test(optYear) || Number(optYear) < 2000 || Number(optYear) > 2030)) {
                    showToast('Exam year must be between 2000 and 2030.', 'error');
                    retrievalYearInput.focus();
                    return;
                }
            } else {
                if (!jambRegInput.checkValidity()) { jambRegInput.reportValidity(); return; }
                if (!jambYearInput.checkValidity()) { jambYearInput.reportValidity(); return; }
            }
        }

        if (currentStep === 2) {
            const phoneDigits = whatsappInput.value.replace(/\D/g, '');
            if (!/^0[789][01]\d{8}$/.test(phoneDigits)) {
                showToast('Please enter a valid 11-digit Nigerian phone number.', 'error');
                whatsappInput.focus();
                return;
            }
            if (!emailInput.checkValidity()) {
                emailInput.reportValidity();
                return;
            }
            if (currentBalance < selectedPrice) {
                showToast(`Insufficient balance. You need at least ₦${selectedPrice.toLocaleString()} to process this request.`, 'error');
                return;
            }
        }

        goToStep(nextStep);
    };

    async function loadBalanceAndLivePrices() {
        const [{ data: wallet }, { data: livePrices }] = await Promise.all([
            window.db.from('wallets').select('balance').eq('user_id', user.id).single(),
            window.db.from('jamb_service_prices').select('service_type, price').eq('is_active', true),
        ]);

        if (wallet) {
            currentBalance = parseFloat(wallet.balance) || 0;
            userBalanceEl.textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }

        // Sync live server prices onto the cards automatically
        if (Array.isArray(livePrices) && livePrices.length > 0) {
            const priceMap = new Map();
            livePrices.forEach(row => {
                priceMap.set(String(row.service_type).trim().toLowerCase(), Number(row.price));
            });

            document.querySelectorAll('.service-card').forEach(card => {
                const name = card.getAttribute('data-service') || '';
                const type = card.getAttribute('data-type') || 'standard';
                const lookupKey = type === 'reprint'
                    ? 'reprint: utme registration slip'
                    : name.trim().toLowerCase();

                if (priceMap.has(lookupKey)) {
                    const liveAmt = priceMap.get(lookupKey);
                    card.setAttribute('data-price', String(liveAmt));
                    const priceEl = card.querySelector('.service-price');
                    if (priceEl) priceEl.textContent = `₦${liveAmt.toLocaleString('en-NG')}`;
                }
            });
        }
    }

    await loadBalanceAndLivePrices();

    function closeModal() {
        serviceModal.classList.remove('active');
        setTimeout(() => {
            serviceModal.style.display = 'none';
        }, 300);
    }

    modalCloseTrigger.addEventListener('click', closeModal);
    serviceModal.addEventListener('click', (e) => {
        if (e.target === serviceModal) closeModal();
    });

    document.querySelectorAll('.service-card').forEach(card => {
        card.addEventListener('click', () => {
            selectedService = card.getAttribute('data-service');
            selectedPrice = parseFloat(card.getAttribute('data-price'));
            selectedMode = card.getAttribute('data-type') || 'standard';

            const isReprint = selectedMode === 'reprint';
            const isRetrieval = selectedMode === 'retrieval-profile' || selectedMode === 'retrieval-reg';

            modalTitle.textContent = selectedService;
            document.getElementById('modal-pay-amt-pin').textContent = `₦${selectedPrice.toLocaleString('en-NG')}`;

            if (notices[selectedService]) {
                noticeText.textContent = notices[selectedService];
                noticeBox.style.display = 'block';
            } else {
                noticeBox.style.display = 'none';
            }

            jambForm.reset();

            if (isReprint) {
                reprintGroup.style.display = 'block';
                reprintTypeInput.value = '';
                reprintSelectText.textContent = 'Select a document...';
                reprintSelectText.style.opacity = '0.6';
            } else {
                reprintGroup.style.display = 'none';
                reprintTypeInput.value = 'Not Applicable';
            }

            if (isRetrieval) {
                standardRegRow.style.display = 'none';
                jambRegInput.required = false;
                jambYearInput.required = false;

                retrievalGroup.style.display = 'block';
                retrievalIdentifierInput.required = true;
                renderRetrievalPills(selectedMode);
            } else {
                retrievalGroup.style.display = 'none';
                retrievalIdentifierInput.required = false;
                activeRetrievalOption = null;

                standardRegRow.style.display = 'flex';
                jambRegInput.required = true;
                jambYearInput.required = true;
            }

            goToStep(1);
            serviceModal.style.display = 'flex';
            setTimeout(() => serviceModal.classList.add('active'), 10);
        });
    });

    // PIN Keypad Logic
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

    jambForm.addEventListener('submit', (e) => e.preventDefault());

    btnSubmitPin.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPinInput)) {
            return showToast('Please enter your 4-digit PIN.', 'error');
        }

        const isReprint = selectedMode === 'reprint';
        const isRetrieval = selectedMode === 'retrieval-profile' || selectedMode === 'retrieval-reg';

        const fullName = fullNameInput.value.trim();
        const whatsapp = whatsappInput.value.replace(/\D/g, '');
        const email = emailInput.value.trim().toLowerCase();

        let jambReg = '';
        let jambYear = '';

        if (isRetrieval) {
            const formattedId = validateRetrievalIdentifier();
            if (!formattedId) return;
            jambReg = formattedId;
            jambYear = retrievalYearInput.value.trim();
        } else {
            jambReg = jambRegInput.value.trim().toUpperCase();
            jambYear = jambYearInput.value.trim();
        }

        const finalServiceName = isReprint ? `Reprint: ${reprintTypeInput.value}` : selectedService;

        btnSubmitPin.disabled = true;
        btnSubmitPin.textContent = 'Processing...';

        try {
            const { data, error } = await window.db.rpc('process_jamb_order', {
                p_customer_name: fullName,
                p_jamb_reg: jambReg,
                p_whatsapp: whatsapp,
                p_email: email,
                p_service_type: finalServiceName,
                p_amount: selectedPrice,
                p_jamb_year: jambYear,
                p_pin: currentPinInput,
            });

            if (error) throw error;

            closeModal();
            document.getElementById('service-selection-view').style.display = 'none';

            document.getElementById('success-ref').textContent = data.order_reference;
            document.getElementById('success-service').textContent = finalServiceName;
            document.getElementById('success-candidate').textContent = fullName;
            document.getElementById('jamb-success-card').style.display = 'block';

            await loadBalanceAndLivePrices();
        } catch (err) {
            currentPinInput = '';
            updatePinUI();
            showToast(err?.message || 'Order could not be completed. Please try again.', 'error');
        } finally {
            btnSubmitPin.disabled = currentPinInput.length !== 4;
            btnSubmitPin.textContent = 'Pay Now';
        }
    });
});