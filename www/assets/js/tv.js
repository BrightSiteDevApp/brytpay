document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let selectedNetwork = 'dstv';
    let selectedLogo = 'dstv-logo.png';
    let selectedPlan = null;
    let verifiedCustomerName = null;
    let currentBalance = 0;
    let currentPinInput = '';
    let verifySeq = 0;
    let isProcessing = false;
    let allCablePlans = [];

    const TV_LOGOS = {
        dstv: 'dstv-logo.png',
        gotv: 'gotv-logo.png',
        startimes: 'startimes-logo.png',
        showmax: 'showmax-logo.png'
    };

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
        setTimeout(() => toast.classList.remove('show'), 4000);
    }

    const hiddenPlanInput = document.getElementById('tv-plan');
    const smartcardInput = document.getElementById('smartcard');
    const verifyBtn = document.getElementById('verify-btn');
    const nameBox = document.getElementById('customer-name-box');
    const submitBtn = document.getElementById('submit-btn');
    const inputLabel = document.getElementById('input-label');

    const selectWrapper = document.getElementById('custom-select-wrapper');
    const selectTrigger = document.getElementById('custom-select-trigger');
    const selectText = document.getElementById('custom-select-text');
    const optionsList = document.getElementById('custom-options-list');

    const pinModal = document.getElementById('pin-modal-overlay');
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const btnCancel = document.getElementById('modal-cancel');
    const btnConfirm = document.getElementById('modal-confirm');

    const successOverlay = document.getElementById('success-overlay');
    const successTitle = document.getElementById('success-title');
    const successDesc = document.getElementById('success-desc');

    async function loadBalance() {
        const { data: wallet } = await window.db.from('wallets').select('balance').eq('user_id', user.id).single();
        if (wallet) {
            currentBalance = parseFloat(wallet.balance) || 0;
            document.getElementById('user-balance').textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }
    }

    async function loadCablePlans() {
        const { data, error } = await window.db
            .from('cable_plans')
            .select('service_id, provider, plan_name, sell_price')
            .eq('is_active', true)
            .order('sell_price', { ascending: true });

        if (error) {
            console.error('[tv] Failed to load cable plans:', error);
            showToast('Could not load TV packages. Please refresh.', 'error');
            allCablePlans = [];
            return;
        }

        allCablePlans = (data || []).map((row) => ({
            service_id: String(row.service_id),
            provider: String(row.provider || '').toLowerCase(),
            plan_name: String(row.plan_name || ''),
            sell_price: Number(row.sell_price) || 0
        }));
    }

    await Promise.all([loadBalance(), loadCablePlans()]);

    selectTrigger.addEventListener('click', () => selectWrapper.classList.toggle('open'));
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.custom-select-wrapper')) selectWrapper.classList.remove('open');
    });

    function updateButton() {
        const arrowSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
        if (selectedPlan && selectedPlan.sell_price > 0) {
            submitBtn.innerHTML = `Pay ₦${selectedPlan.sell_price.toLocaleString('en-NG')} ${arrowSvg}`;
            return;
        }
        submitBtn.innerHTML = `Proceed ${arrowSvg}`;
    }

    function renderDropdownOptions() {
        optionsList.textContent = '';
        selectedPlan = null;
        hiddenPlanInput.value = '';
        selectWrapper.classList.remove('open');
        updateButton();

        const currentPlans = allCablePlans.filter((p) => p.provider === selectedNetwork);
        smartcardInput.disabled = false;

        if (currentPlans.length === 0) {
            selectText.textContent = 'No packages available right now';
            selectText.style.opacity = '0.6';
            resetVerification();
            return;
        }

        selectText.textContent = 'Select a package...';
        selectText.style.opacity = '0.6';

        currentPlans.forEach((plan) => {
            const formattedPrice = `₦${plan.sell_price.toLocaleString('en-NG')}`;
            const opt = document.createElement('div');
            opt.className = 'custom-option';

            const nameSpan = document.createElement('span');
            nameSpan.textContent = plan.plan_name;
            const priceStrong = document.createElement('strong');
            priceStrong.textContent = formattedPrice;

            opt.appendChild(nameSpan);
            opt.appendChild(priceStrong);

            opt.addEventListener('click', () => {
                selectedPlan = plan;
                hiddenPlanInput.value = plan.service_id;
                selectText.textContent = `${plan.plan_name} — ${formattedPrice}`;
                selectText.style.opacity = '1';
                selectWrapper.classList.remove('open');
                updateButton();
            });
            optionsList.appendChild(opt);
        });

        resetVerification();
    }

    function resetVerification() {
        verifySeq++;
        verifiedCustomerName = null;
        nameBox.style.display = 'none';
        nameBox.style.background = 'rgba(34, 197, 94, 0.1)';
        nameBox.style.borderColor = 'rgba(34, 197, 94, 0.3)';
        nameBox.style.color = '#16a34a';
        nameBox.textContent = '';

        if (selectedNetwork === 'showmax') {
            inputLabel.textContent = '3. Showmax Phone Number';
            smartcardInput.placeholder = 'e.g. 08012345678';
            smartcardInput.maxLength = 11;
        } else {
            inputLabel.textContent = '3. Smartcard / IUC Number';
            smartcardInput.placeholder = 'e.g. 1029384756';
            smartcardInput.maxLength = 14;
        }

        verifyBtn.style.display = 'block';
        verifyBtn.disabled = false;
        submitBtn.disabled = true;
        verifyBtn.textContent = 'Verify';
    }

    renderDropdownOptions();

    document.querySelectorAll('.network-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.network-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const net = btn.getAttribute('data-network');
            selectedNetwork = Object.hasOwn(TV_LOGOS, net) ? net : 'dstv';
            selectedLogo = TV_LOGOS[selectedNetwork];
            smartcardInput.value = '';
            renderDropdownOptions();
        });
    });

    smartcardInput.addEventListener('input', () => {
        const maxLen = selectedNetwork === 'showmax' ? 11 : 14;
        smartcardInput.value = smartcardInput.value.replace(/\D/g, '').slice(0, maxLen);
        resetVerification();
    });

    verifyBtn.addEventListener('click', async () => {
        const smartcard = smartcardInput.value.trim();
        if (selectedNetwork === 'showmax') {
            if (!/^\d{11}$/.test(smartcard)) return showToast('Enter a valid 11-digit Showmax phone number.', 'error');
        } else if (!smartcard) {
            return showToast('Enter a Smartcard or IUC number.', 'error');
        }

        const seq = ++verifySeq;
        verifyBtn.textContent = 'Wait...';
        verifyBtn.disabled = true;

        try {
            const { data: resData, error } = await window.db.functions.invoke('verify-cable', {
                method: 'POST',
                body: { network: selectedNetwork, smartcard }
            });

            if (seq !== verifySeq) return;
            if (error) throw new Error(error.message);
            if (resData && !resData.success) throw new Error(resData.message);

            verifiedCustomerName = String(resData?.customer_name || 'Verified Account').trim();
            const currentBouquet = resData?.current_bouquet ? ` (${resData.current_bouquet})` : '';

            nameBox.textContent = '';
            const svgNS = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('width', '18');
            svg.setAttribute('height', '18');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2.5');
            svg.style.flexShrink = '0';
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);

            const labelSpan = document.createElement('span');
            const strong = document.createElement('strong');
            strong.textContent = 'Account: ';
            labelSpan.appendChild(strong);
            labelSpan.appendChild(document.createTextNode(`${verifiedCustomerName}${currentBouquet}`));

            nameBox.appendChild(svg);
            nameBox.appendChild(labelSpan);
            nameBox.style.display = 'flex';

            submitBtn.disabled = false;
            verifyBtn.textContent = 'Verified';
            showToast('Account Verified Successfully', 'success');
        } catch (err) {
            if (seq !== verifySeq) return;
            showToast(err?.message || 'Verification failed.', 'error');
            verifyBtn.textContent = 'Verify';
            verifyBtn.disabled = false;
        }
    });

    function updatePinUI() {
        pinDots.forEach((dot, idx) => {
            if (idx < currentPinInput.length) dot.classList.add('filled');
            else dot.classList.remove('filled');
        });
        btnConfirm.disabled = currentPinInput.length !== 4 || isProcessing;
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

    document.getElementById('tv-form').addEventListener('submit', (e) => {
        e.preventDefault();

        if (!verifiedCustomerName) return showToast('Please verify the Account first.', 'error');
        if (!selectedPlan || !hiddenPlanInput.value) return showToast('Please select a package.', 'error');

        const amount = selectedPlan.sell_price;
        if (!Number.isFinite(amount) || amount <= 0) return showToast('Invalid package selected.', 'error');
        if (amount > currentBalance) {
            return showToast(`Insufficient balance. Requires ₦${amount.toLocaleString('en-NG')}.`, 'error');
        }

        document.getElementById('modal-network-logo').src = `../../assets/img/${selectedLogo}`;
        document.getElementById('modal-name').textContent = verifiedCustomerName;
        document.getElementById('modal-plan').textContent = `${selectedNetwork.toUpperCase()} — ${selectedPlan.plan_name}`;
        document.getElementById('modal-amount').textContent = `₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        currentPinInput = '';
        updatePinUI();
        pinModal.classList.add('active');
    });

    btnCancel.addEventListener('click', () => {
        if (isProcessing) return;
        pinModal.classList.remove('active');
        currentPinInput = '';
        updatePinUI();
    });

    btnConfirm.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPinInput) || isProcessing) return;
        if (!selectedPlan || !verifiedCustomerName) return;

        isProcessing = true;
        btnConfirm.disabled = true;
        btnCancel.disabled = true;
        btnConfirm.textContent = 'Processing...';

        try {
            const { data: resData, error } = await window.db.functions.invoke('vend-cable', {
                method: 'POST',
                body: {
                    network: selectedPlan.provider,
                    smartcard: smartcardInput.value.trim(),
                    service_id: selectedPlan.service_id,
                    pin: currentPinInput
                }
            });

            if (error) throw new Error(error.message || 'Connection to secure server failed.');
            if (resData && !resData.success) throw new Error(resData.message || 'Transaction failed.');

            if (resData?.pending) {
                if (successTitle) successTitle.textContent = 'Processing...';
                if (successDesc) successDesc.textContent = resData.message || 'Your TV subscription is being processed.';
            } else {
                if (successTitle) successTitle.textContent = 'Activated!';
                if (successDesc) successDesc.textContent = resData?.message || 'TV Subscription successful.';
            }

            currentPinInput = '';
            pinModal.classList.remove('active');
            successOverlay.classList.add('active');

            setTimeout(() => { window.location.reload(); }, 1500);
        } catch (err) {
            currentPinInput = '';
            showToast(err?.message || 'Transaction failed.', 'error');
            pinModal.classList.remove('active');
        } finally {
            isProcessing = false;
            btnCancel.disabled = false;
            btnConfirm.textContent = 'Pay Now';
            updatePinUI();
        }
    });
});