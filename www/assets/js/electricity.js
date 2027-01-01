document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let currentBalance = 0;
    let allDiscos = [];
    let selectedDisco = null;
    let selectedMeterType = 1; // 1 = Prepaid, 2 = Postpaid
    let verifiedCustomerName = null;
    let verifiedCustomerAddress = null;
    let currentPin = '';
    let verifySeq = 0;
    let isProcessing = false;

    let settings = {
        flat_service_fee: 50,
        min_amount: 1000,
        max_amount: 500000,
        is_enabled: true
    };

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
    }

    function roundMoney(n) {
        return Math.round(n * 100) / 100;
    }

    function getActiveServiceFee() {
        if (selectedDisco && selectedDisco.custom_service_fee !== null && selectedDisco.custom_service_fee !== undefined) {
            return Math.max(0, roundMoney(Number(selectedDisco.custom_service_fee)));
        }
        return Math.max(0, roundMoney(Number(settings.flat_service_fee) || 0));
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
            svg.appendChild(l1); svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);

        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4000);
    }

    const selectWrapper = document.getElementById('custom-select-wrapper');
    const selectTrigger = document.getElementById('custom-select-trigger');
    const selectText = document.getElementById('custom-select-text');
    const optionsList = document.getElementById('custom-options-list');
    const hiddenDiscoInput = document.getElementById('disco-id');

    const meterInput = document.getElementById('meter-number');
    const verifyBtn = document.getElementById('verify-btn');
    const nameBox = document.getElementById('customer-name-box');
    const amountInput = document.getElementById('amount');
    const feeDisplay = document.getElementById('fee-display');
    const submitBtn = document.getElementById('submit-btn');

    const pinModal = document.getElementById('pin-modal-overlay');
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const btnCancel = document.getElementById('modal-cancel');
    const btnConfirm = document.getElementById('modal-confirm');

    const successOverlay = document.getElementById('success-overlay');
    const successTitle = document.getElementById('success-title');
    const successDesc = document.getElementById('success-desc');
    const tokenSection = document.getElementById('token-section');
    const receiptToken = document.getElementById('receipt-token');
    const btnCopyToken = document.getElementById('btn-copy-token');
    const btnDoneReceipt = document.getElementById('btn-done-receipt');

    async function loadBalance() {
        const { data: wallet } = await window.db.from('wallets').select('balance').eq('user_id', user.id).single();
        if (wallet) {
            currentBalance = parseFloat(wallet.balance) || 0;
            document.getElementById('user-balance').textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }
    }

    async function loadElectricityConfig() {
        const [
            { data: settingsRow },
            { data: discosRows, error: discosErr }
        ] = await Promise.all([
            window.db.from('electricity_settings').select('flat_service_fee, min_amount, max_amount, is_enabled').eq('id', 1).maybeSingle(),
            window.db.from('electricity_discos').select('service_id, disco_name, short_code, custom_service_fee, sort_order').eq('is_active', true).order('sort_order', { ascending: true })
        ]);

        if (settingsRow) {
            settings = {
                flat_service_fee: Number(settingsRow.flat_service_fee) || 0,
                min_amount: Number(settingsRow.min_amount) || 1000,
                max_amount: Number(settingsRow.max_amount) || 500000,
                is_enabled: settingsRow.is_enabled !== false
            };
        }

        if (discosErr || !Array.isArray(discosRows)) {
            showToast('Could not load electricity providers. Please refresh.', 'error');
            allDiscos = [];
            return;
        }

        allDiscos = discosRows.map((d) => ({
            service_id: String(d.service_id),
            disco_name: String(d.disco_name || ''),
            short_code: String(d.short_code || ''),
            custom_service_fee: d.custom_service_fee !== null && d.custom_service_fee !== undefined
                ? Number(d.custom_service_fee)
                : null
        }));
    }

    await Promise.all([loadBalance(), loadElectricityConfig()]);

    selectTrigger.addEventListener('click', () => selectWrapper.classList.toggle('open'));
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.custom-select-wrapper')) selectWrapper.classList.remove('open');
    });

    function getValidAmount() {
        const amt = Number(amountInput.value);
        if (!Number.isFinite(amt) || amt < settings.min_amount || amt > settings.max_amount) return null;
        if (Math.abs(amt * 100 - Math.round(amt * 100)) > 1e-6) return null;
        return roundMoney(amt);
    }

    function updateSummaryAndButton() {
        amountInput.min = String(settings.min_amount);
        amountInput.max = String(settings.max_amount);

        const fee = getActiveServiceFee();
        feeDisplay.textContent = fee > 0
            ? `₦${fee.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`
            : 'FREE (₦0.00)';

        const amt = getValidAmount();
        const arrowSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';

        if (amt !== null) {
            const total = roundMoney(amt + fee);
            submitBtn.innerHTML = `Pay ₦${total.toLocaleString('en-NG')} ${arrowSvg}`;
        } else {
            submitBtn.innerHTML = `Proceed ${arrowSvg}`;
        }

        submitBtn.disabled = !(settings.is_enabled && selectedDisco && verifiedCustomerName && amt !== null);
    }

    function resetVerification() {
        verifySeq++;
        verifiedCustomerName = null;
        verifiedCustomerAddress = null;
        nameBox.style.display = 'none';
        nameBox.textContent = '';
        verifyBtn.disabled = false;
        verifyBtn.textContent = 'Verify';
        updateSummaryAndButton();
    }

    function renderDiscoOptions() {
        optionsList.textContent = '';
        if (allDiscos.length === 0) {
            selectText.textContent = 'No providers available right now';
            selectText.style.opacity = '0.6';
            return;
        }

        selectText.textContent = 'Select electricity provider...';
        selectText.style.opacity = '0.6';

        allDiscos.forEach((disco) => {
            const opt = document.createElement('div');
            opt.className = 'custom-option';

            const nameSpan = document.createElement('span');
            nameSpan.textContent = disco.disco_name;

            const codeBadge = document.createElement('span');
            codeBadge.className = 'disco-code-badge';
            codeBadge.textContent = disco.short_code;

            opt.appendChild(nameSpan);
            opt.appendChild(codeBadge);

            opt.addEventListener('click', () => {
                selectedDisco = disco;
                hiddenDiscoInput.value = disco.service_id;
                selectText.textContent = disco.disco_name;
                selectText.style.opacity = '1';
                selectWrapper.classList.remove('open');
                resetVerification();
            });

            optionsList.appendChild(opt);
        });
    }

    renderDiscoOptions();
    updateSummaryAndButton();

    document.querySelectorAll('.meter-type-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.meter-type-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            selectedMeterType = Number(btn.getAttribute('data-meter-type')) === 2 ? 2 : 1;
            resetVerification();
        });
    });

    meterInput.addEventListener('input', () => {
        meterInput.value = meterInput.value.replace(/\D/g, '').slice(0, 20);
        resetVerification();
    });

    amountInput.addEventListener('input', () => {
        document.querySelectorAll('.preset-chip').forEach((c) => c.classList.remove('active'));
        updateSummaryAndButton();
    });

    document.querySelectorAll('.preset-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            document.querySelectorAll('.preset-chip').forEach((c) => c.classList.remove('active'));
            chip.classList.add('active');
            amountInput.value = chip.getAttribute('data-amt');
            updateSummaryAndButton();
        });
    });

    verifyBtn.addEventListener('click', async () => {
        if (!selectedDisco) return showToast('Please select an electricity provider first.', 'error');

        const meterNum = meterInput.value.trim();
        if (!/^\d{6,20}$/.test(meterNum)) {
            return showToast('Please enter a valid meter number (6 to 20 digits).', 'error');
        }

        const seq = ++verifySeq;
        verifyBtn.textContent = 'Wait...';
        verifyBtn.disabled = true;

        try {
            const { data: resData, error } = await window.db.functions.invoke('verify-electricity', {
                method: 'POST',
                body: {
                    service_id: selectedDisco.service_id,
                    meter_number: meterNum,
                    meter_type: selectedMeterType
                }
            });

            if (seq !== verifySeq) return;
            if (error) throw new Error(error.message);
            if (resData && !resData.success) throw new Error(resData.message);

            verifiedCustomerName = String(resData?.customer_name || 'Verified Customer').trim();
            verifiedCustomerAddress = resData?.customer_address ? String(resData.customer_address).trim() : null;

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
            svg.style.marginTop = '1px';
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);

            const infoDiv = document.createElement('div');
            const nameLine = document.createElement('div');
            const strong = document.createElement('strong');
            strong.textContent = 'Meter Name: ';
            nameLine.appendChild(strong);
            nameLine.appendChild(document.createTextNode(verifiedCustomerName));
            infoDiv.appendChild(nameLine);

            if (verifiedCustomerAddress) {
                const addrLine = document.createElement('div');
                addrLine.style.fontSize = '0.72rem';
                addrLine.style.opacity = '0.85';
                addrLine.style.marginTop = '2px';
                addrLine.textContent = verifiedCustomerAddress;
                infoDiv.appendChild(addrLine);
            }

            nameBox.appendChild(svg);
            nameBox.appendChild(infoDiv);
            nameBox.style.display = 'flex';

            verifyBtn.textContent = 'Verified';
            showToast('Meter verified successfully!', 'success');
            updateSummaryAndButton();
        } catch (err) {
            if (seq !== verifySeq) return;
            showToast(err?.message || 'Meter verification failed.', 'error');
            verifyBtn.textContent = 'Verify';
            verifyBtn.disabled = false;
        }
    });

    function updatePinUI() {
        pinDots.forEach((dot, idx) => {
            if (idx < currentPin.length) dot.classList.add('filled');
            else dot.classList.remove('filled');
        });
        btnConfirm.disabled = currentPin.length !== 4 || isProcessing;
    }

    keypadBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            if (isProcessing) return;
            const val = btn.getAttribute('data-val');
            if (val === 'back') currentPin = currentPin.slice(0, -1);
            else if (/^\d$/.test(val) && currentPin.length < 4) currentPin += val;
            updatePinUI();
        });
    });

    document.getElementById('electricity-form').addEventListener('submit', (e) => {
        e.preventDefault();

        if (!settings.is_enabled) {
            return showToast('Electricity payments are temporarily unavailable.', 'error');
        }
        if (!selectedDisco) return showToast('Please select an electricity provider.', 'error');
        if (!verifiedCustomerName) return showToast('Please verify your meter number first.', 'error');

        const unitsAmt = getValidAmount();
        if (unitsAmt === null) {
            return showToast(`Amount must be between ₦${settings.min_amount.toLocaleString('en-NG')} and ₦${settings.max_amount.toLocaleString('en-NG')}.`, 'error');
        }

        const fee = getActiveServiceFee();
        const totalDebit = roundMoney(unitsAmt + fee);

        if (totalDebit > currentBalance) {
            return showToast(`Insufficient wallet balance. Requires ₦${totalDebit.toLocaleString('en-NG', { minimumFractionDigits: 2 })}.`, 'error');
        }

        const meterTypeLabel = selectedMeterType === 1 ? 'Prepaid' : 'Postpaid';
        document.getElementById('modal-disco').textContent = `${selectedDisco.short_code} (${meterTypeLabel})`;
        document.getElementById('modal-name').textContent = verifiedCustomerName;
        document.getElementById('modal-meter').textContent = meterInput.value.trim();
        document.getElementById('modal-units').textContent = `₦${unitsAmt.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        const modalFeeRow = document.getElementById('modal-fee-row');
        const modalFee = document.getElementById('modal-fee');
        if (fee > 0) {
            modalFee.textContent = `₦${fee.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
            modalFeeRow.style.display = 'flex';
        } else {
            modalFeeRow.style.display = 'none';
        }

        document.getElementById('modal-amount').textContent = `₦${totalDebit.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        currentPin = '';
        updatePinUI();
        pinModal.classList.add('active');
    });

    btnCancel.addEventListener('click', () => {
        if (isProcessing) return;
        pinModal.classList.remove('active');
        currentPin = '';
        updatePinUI();
    });

    btnConfirm.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPin) || isProcessing) return;
        if (!selectedDisco || !verifiedCustomerName) return;

        const unitsAmt = getValidAmount();
        const meterNum = meterInput.value.trim();
        if (unitsAmt === null || !/^\d{6,20}$/.test(meterNum)) return;

        isProcessing = true;
        btnConfirm.disabled = true;
        btnCancel.disabled = true;
        btnConfirm.textContent = 'Processing...';

        try {
            const { data: resData, error } = await window.db.functions.invoke('vend-electricity', {
                method: 'POST',
                body: {
                    service_id: selectedDisco.service_id,
                    meter_number: meterNum,
                    meter_type: selectedMeterType,
                    amount: unitsAmt,
                    pin: currentPin
                }
            });

            if (error) throw new Error(error.message || 'Connection to secure server failed.');
            if (resData && !resData.success) throw new Error(resData.message || 'Transaction failed.');

            const txData = resData?.data || {};
            const generatedToken = txData.token ? String(txData.token).trim() : '';

            if (resData?.pending) {
                successTitle.textContent = 'Processing...';
                successDesc.textContent = resData.message || 'Your electricity payment is being processed.';
                tokenSection.style.display = 'none';
            } else {
                successTitle.textContent = generatedToken ? 'Token Generated!' : 'Bill Paid!';
                successDesc.textContent = resData?.message || 'Your electricity payment was successful.';
                if (generatedToken) {
                    receiptToken.textContent = generatedToken;
                    tokenSection.style.display = 'block';
                } else {
                    tokenSection.style.display = 'none';
                }
            }

            document.getElementById('receipt-disco').textContent = txData.disco || selectedDisco.disco_name;
            document.getElementById('receipt-meter').textContent = `${txData.meter_number || meterNum} (${txData.meter_type || (selectedMeterType === 1 ? 'Prepaid' : 'Postpaid')})`;
            document.getElementById('receipt-name').textContent = txData.customer_name || verifiedCustomerName;
            document.getElementById('receipt-total').textContent = `₦${Number(txData.debited ?? roundMoney(unitsAmt + getActiveServiceFee())).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

            currentPin = '';
            pinModal.classList.remove('active');
            successOverlay.classList.add('active');
        } catch (err) {
            currentPin = '';
            showToast(err?.message || 'Transaction failed.', 'error');
            pinModal.classList.remove('active');
        } finally {
            isProcessing = false;
            btnCancel.disabled = false;
            btnConfirm.textContent = 'Pay Now';
            updatePinUI();
        }
    });

    btnCopyToken.addEventListener('click', async () => {
        const tokenText = receiptToken.textContent.trim();
        if (!tokenText || tokenText === '----') return;

        const originalHTML = btnCopyToken.innerHTML;
        const showCopied = () => {
            btnCopyToken.textContent = 'Token Copied!';
            showToast('Electricity token copied to clipboard.', 'success');
            setTimeout(() => { btnCopyToken.innerHTML = originalHTML; }, 2000);
        };

        if (navigator.clipboard && window.isSecureContext) {
            try { await navigator.clipboard.writeText(tokenText); showCopied(); return; } catch (_) {}
        }
        const temp = document.createElement('textarea');
        temp.value = tokenText;
        temp.style.position = 'fixed';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.focus();
        temp.select();
        try { document.execCommand('copy'); showCopied(); } catch (_) {} finally { temp.remove(); }
    });

    btnDoneReceipt.addEventListener('click', () => {
        window.location.reload();
    });
});