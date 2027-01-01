document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let selectedNetwork = 'mtn';
    let selectedLogo = 'mtn-logo.png';
    let currentBalance = 0;
    let currentPin = '';
    let isProcessing = false;

    let allBeneficiaries = [];
    let pendingDeleteId = null;
    let pendingDeleteBtn = null;

    const pricingMap = {
        mtn: { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true },
        airtel: { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true },
        glo: { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true },
        '9mobile': { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true }
    };

    const NETWORK_LOGOS = {
        mtn: 'mtn-logo.png',
        airtel: 'airtel-logo.png',
        glo: 'glo-logo.png',
        '9mobile': '9mob-logo.png'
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

    function getNetworkConfig(net = selectedNetwork) {
        return pricingMap[net] || { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true };
    }

    function computePricing(amount) {
        const cfg = getNetworkConfig();
        const discountPct = Math.max(0, Math.min(10, Number(cfg.customer_discount_percent) || 0));
        const discountAmt = roundMoney((amount * discountPct) / 100);
        const payable = roundMoney(Math.max(1, amount - discountAmt));
        return { discountPct, discountAmt, payable };
    }

    function createTrashSvg() {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '16');
        svg.setAttribute('height', '16');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2.5');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        const poly = document.createElementNS(svgNS, 'polyline');
        poly.setAttribute('points', '3 6 5 6 21 6');
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2');
        svg.appendChild(poly);
        svg.appendChild(path);
        return svg;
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

    const userBalanceEl = document.getElementById('user-balance');
    const phoneInput = document.getElementById('phone');
    const amountInput = document.getElementById('amount');
    const airtimeForm = document.getElementById('airtime-form');
    const submitBtn = document.getElementById('submit-btn');
    const carrierIndicator = document.getElementById('carrier-indicator');
    const discountPill = document.getElementById('discount-pill');

    const pinModal = document.getElementById('pin-modal-overlay');
    const modalNetwork = document.getElementById('modal-network');
    const modalPhone = document.getElementById('modal-phone');
    const modalDiscountRow = document.getElementById('modal-discount-row');
    const modalDiscount = document.getElementById('modal-discount');
    const modalAmount = document.getElementById('modal-amount');
    const modalCancel = document.getElementById('modal-cancel');
    const modalConfirm = document.getElementById('modal-confirm');
    const modalLogo = document.getElementById('modal-network-logo');
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');

    const successOverlay = document.getElementById('success-overlay');
    const successTitle = document.getElementById('success-title');
    const successDesc = document.getElementById('success-desc');
    const saveBeneficiaryBox = document.getElementById('save-beneficiary-box');
    const btnSaveBeneficiary = document.getElementById('btn-save-beneficiary');
    const btnSkipSave = document.getElementById('btn-skip-save');
    const beneficiaryNameInput = document.getElementById('beneficiary-name');

    const benModalOverlay = document.getElementById('beneficiaries-modal');
    const btnOpenBeneficiaries = document.getElementById('btn-open-beneficiaries');
    const btnCloseBeneficiaries = document.getElementById('close-beneficiaries');
    const benListContainer = document.getElementById('beneficiaries-list');
    const searchBeneficiaryInput = document.getElementById('search-beneficiary');

    const deleteModal = document.getElementById('delete-modal');
    const btnCancelDelete = document.getElementById('cancel-delete');
    const btnConfirmDelete = document.getElementById('confirm-delete');
    const deleteBenName = document.getElementById('delete-ben-name');

    const networkPrefixes = {
        '0803': 'mtn', '0806': 'mtn', '0703': 'mtn', '0706': 'mtn', '0813': 'mtn', '0816': 'mtn', '0810': 'mtn', '0814': 'mtn', '0903': 'mtn', '0906': 'mtn', '0913': 'mtn', '0916': 'mtn', '0704': 'mtn', '0702': 'mtn',
        '0802': 'airtel', '0808': 'airtel', '0708': 'airtel', '0812': 'airtel', '0701': 'airtel', '0902': 'airtel', '0901': 'airtel', '0904': 'airtel', '0907': 'airtel', '0912': 'airtel', '0911': 'airtel',
        '0805': 'glo', '0807': 'glo', '0705': 'glo', '0815': 'glo', '0811': 'glo', '0905': 'glo', '0915': 'glo',
        '0809': '9mobile', '0818': '9mobile', '0817': '9mobile', '0909': '9mobile', '0908': '9mobile'
    };

    async function loadAirtimePricing() {
        try {
            const { data, error } = await window.db
                .from('airtime_pricing')
                .select('network, customer_discount_percent, min_amount, max_amount, is_active');

            if (!error && Array.isArray(data)) {
                data.forEach((row) => {
                    const key = String(row.network || '').toLowerCase();
                    if (Object.hasOwn(pricingMap, key)) {
                        pricingMap[key] = {
                            customer_discount_percent: Number(row.customer_discount_percent) || 0,
                            min_amount: Number(row.min_amount) || 50,
                            max_amount: Number(row.max_amount) || 50000,
                            is_active: row.is_active !== false
                        };
                    }
                });

                document.querySelectorAll('.network-btn').forEach((btn) => {
                    const net = btn.getAttribute('data-network');
                    const cfg = getNetworkConfig(net);
                    btn.classList.toggle('disabled', !cfg.is_active);
                });
            }
        } catch (_) {}
    }

    async function loadBeneficiaries() {
        try {
            const { data, error } = await window.db.from('beneficiaries')
                .select('id, name, phone, network, created_at')
                .eq('user_id', user.id)
                .in('network', ['mtn', 'airtel', 'glo', '9mobile'])
                .order('created_at', { ascending: false });

            if (!error && data) allBeneficiaries = data;
        } catch (_) {}
    }

    function renderBeneficiaries(searchQuery = '') {
        benListContainer.textContent = '';

        const term = String(searchQuery || '').toLowerCase();
        const filtered = allBeneficiaries.filter(b =>
            (b.name && b.name.toLowerCase().includes(term)) ||
            (b.phone && b.phone.includes(term))
        );

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'text-align: center; color: #64748b; font-size: 0.8rem; font-weight: 600; padding: 20px;';
            empty.textContent = 'No contacts found.';
            benListContainer.appendChild(empty);
            return;
        }

        filtered.forEach(ben => {
            const logoFile = Object.hasOwn(NETWORK_LOGOS, ben.network) ? NETWORK_LOGOS[ben.network] : 'mtn-logo.png';
            const initial = ben.name ? ben.name.charAt(0).toUpperCase() : '#';

            const item = document.createElement('div');
            item.className = 'beneficiary-item';

            const avatar = document.createElement('div');
            avatar.className = 'ben-avatar';
            avatar.textContent = initial;

            const info = document.createElement('div');
            info.className = 'ben-info';
            const nameEl = document.createElement('div');
            nameEl.className = 'ben-name';
            nameEl.textContent = ben.name || 'Saved Contact';
            const phoneEl = document.createElement('div');
            phoneEl.className = 'ben-phone';
            phoneEl.textContent = ben.phone || '';
            info.appendChild(nameEl);
            info.appendChild(phoneEl);

            const logoImg = document.createElement('img');
            logoImg.src = `../../assets/img/${logoFile}`;
            logoImg.className = 'ben-network-logo';
            logoImg.alt = String(ben.network || '');
            logoImg.style.marginRight = '4px';

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn-del-ben';
            delBtn.title = 'Delete Contact';
            delBtn.style.cssText = 'background: rgba(239, 68, 68, 0.1); border: none; color: #ef4444; width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;';
            delBtn.appendChild(createTrashSvg());

            item.appendChild(avatar);
            item.appendChild(info);
            item.appendChild(logoImg);
            item.appendChild(delBtn);

            item.addEventListener('click', (e) => {
                if (e.target.closest('.btn-del-ben')) {
                    e.stopPropagation();
                    pendingDeleteId = ben.id;
                    pendingDeleteBtn = delBtn;
                    deleteBenName.textContent = ben.name || ben.phone;
                    deleteModal.classList.add('active');
                    return;
                }
                phoneInput.value = String(ben.phone || '').replace(/\D/g, '').slice(0, 11);
                benModalOverlay.classList.remove('active');
                phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
            });

            benListContainer.appendChild(item);
        });
    }

    if (btnOpenBeneficiaries) {
        btnOpenBeneficiaries.addEventListener('click', () => {
            renderBeneficiaries();
            benModalOverlay.classList.add('active');
        });
    }
    if (btnCloseBeneficiaries) {
        btnCloseBeneficiaries.addEventListener('click', () => benModalOverlay.classList.remove('active'));
    }
    if (searchBeneficiaryInput) {
        searchBeneficiaryInput.addEventListener('input', (e) => renderBeneficiaries(e.target.value));
    }

    if (btnCancelDelete) {
        btnCancelDelete.addEventListener('click', () => {
            deleteModal.classList.remove('active');
            pendingDeleteId = null;
            pendingDeleteBtn = null;
        });
    }

    if (btnConfirmDelete) {
        btnConfirmDelete.addEventListener('click', async () => {
            if (!pendingDeleteId) return;

            btnConfirmDelete.disabled = true;
            btnConfirmDelete.textContent = 'Deleting...';
            if (pendingDeleteBtn) pendingDeleteBtn.style.opacity = '0.5';

            const { error } = await window.db
                .from('beneficiaries')
                .delete()
                .eq('id', pendingDeleteId)
                .eq('user_id', user.id);

            if (!error) {
                allBeneficiaries = allBeneficiaries.filter(b => b.id !== pendingDeleteId);
                renderBeneficiaries(searchBeneficiaryInput.value);
                showToast('Contact removed.', 'success');
            } else {
                showToast('Failed to remove contact.', 'error');
                if (pendingDeleteBtn) pendingDeleteBtn.style.opacity = '1';
            }

            deleteModal.classList.remove('active');
            btnConfirmDelete.disabled = false;
            btnConfirmDelete.textContent = 'Delete';
            pendingDeleteId = null;
            pendingDeleteBtn = null;
        });
    }

    phoneInput.addEventListener('input', (e) => {
        const val = e.target.value.replace(/\D/g, '').slice(0, 11);
        e.target.value = val;
        if (val.length >= 4) {
            const detectedNetwork = networkPrefixes[val.substring(0, 4)];
            if (detectedNetwork) {
                const targetBtn = document.querySelector(`.network-btn[data-network="${detectedNetwork}"]`);
                if (targetBtn && !targetBtn.classList.contains('active')) targetBtn.click();
                carrierIndicator.textContent = detectedNetwork.toUpperCase();
                carrierIndicator.classList.add('active');
                return;
            }
        }
        carrierIndicator.classList.remove('active');
    });

    async function fetchBalance() {
        const { data } = await window.db.from('wallets').select('balance').eq('user_id', user.id).single();
        if (data) {
            currentBalance = parseFloat(data.balance) || 0;
            userBalanceEl.textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }
    }

    await Promise.all([fetchBalance(), loadBeneficiaries(), loadAirtimePricing()]);

    function getValidAmount() {
        const cfg = getNetworkConfig();
        const amt = Number(amountInput.value);
        if (!Number.isFinite(amt) || amt < cfg.min_amount || amt > cfg.max_amount) return null;
        if (Math.abs(amt * 100 - Math.round(amt * 100)) > 1e-6) return null;
        return roundMoney(amt);
    }

    function updateButton() {
        const cfg = getNetworkConfig();
        amountInput.min = String(cfg.min_amount);
        amountInput.max = String(cfg.max_amount);

        const amt = getValidAmount();
        const arrowSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';

        if (amt !== null) {
            const { discountPct, payable } = computePricing(amt);
            submitBtn.innerHTML = `Pay ₦${payable.toLocaleString('en-NG')} ${arrowSvg}`;
            if (discountPill) {
                if (discountPct > 0) {
                    discountPill.textContent = `${discountPct}% discount applied • You pay ₦${payable.toLocaleString('en-NG', { minimumFractionDigits: 2 })} for ₦${amt.toLocaleString('en-NG')} airtime`;
                    discountPill.style.display = 'block';
                } else {
                    discountPill.style.display = 'none';
                }
            }
        } else {
            submitBtn.innerHTML = `Proceed ${arrowSvg}`;
            if (discountPill) {
                if (cfg.customer_discount_percent > 0) {
                    discountPill.textContent = `${cfg.customer_discount_percent}% instant discount active on ${selectedNetwork.toUpperCase()}`;
                    discountPill.style.display = 'block';
                } else {
                    discountPill.style.display = 'none';
                }
            }
        }
    }

    document.querySelectorAll('.network-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const net = btn.getAttribute('data-network');
            const cfg = getNetworkConfig(net);
            if (!cfg.is_active) {
                showToast(`${String(net).toUpperCase()} airtime is temporarily unavailable.`, 'error');
                return;
            }
            document.querySelectorAll('.network-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedNetwork = Object.hasOwn(NETWORK_LOGOS, net) ? net : 'mtn';
            selectedLogo = NETWORK_LOGOS[selectedNetwork];

            if (carrierIndicator.classList.contains('active')) {
                carrierIndicator.textContent = selectedNetwork.toUpperCase();
            }
            updateButton();
        });
    });

    amountInput.addEventListener('input', updateButton);

    document.querySelectorAll('.preset-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            amountInput.value = chip.getAttribute('data-amt');
            updateButton();
        });
    });

    updateButton();

    function updatePinUI() {
        pinDots.forEach((dot, idx) => {
            if (idx < currentPin.length) dot.classList.add('filled');
            else dot.classList.remove('filled');
        });
        modalConfirm.disabled = currentPin.length !== 4 || isProcessing;
    }

    keypadBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isProcessing) return;
            const val = btn.getAttribute('data-val');
            if (val === 'back') currentPin = currentPin.slice(0, -1);
            else if (/^\d$/.test(val) && currentPin.length < 4) currentPin += val;
            updatePinUI();
        });
    });

    airtimeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const cfg = getNetworkConfig();
        if (!cfg.is_active) {
            showToast(`${selectedNetwork.toUpperCase()} airtime is temporarily unavailable.`, 'error');
            return;
        }

        const phone = phoneInput.value.trim();
        const amount = getValidAmount();

        if (!/^\d{11}$/.test(phone)) {
            showToast('Please enter a valid 11-digit phone number.', 'error');
            return;
        }
        if (amount === null) {
            showToast(`Airtime amount must be between ₦${cfg.min_amount.toLocaleString('en-NG')} and ₦${cfg.max_amount.toLocaleString('en-NG')}.`, 'error');
            return;
        }

        const { discountPct, discountAmt, payable } = computePricing(amount);
        if (payable > currentBalance) {
            showToast('Insufficient wallet balance.', 'error');
            return;
        }

        modalLogo.src = `../../assets/img/${selectedLogo}`;
        modalNetwork.textContent = `${selectedNetwork.toUpperCase()} Airtime (₦${amount.toLocaleString('en-NG')})`;
        modalPhone.textContent = phone;

        if (modalDiscountRow && modalDiscount) {
            if (discountPct > 0 && discountAmt > 0) {
                modalDiscount.textContent = `-₦${discountAmt.toLocaleString('en-NG', { minimumFractionDigits: 2 })} (${discountPct}%)`;
                modalDiscountRow.style.display = 'flex';
            } else {
                modalDiscountRow.style.display = 'none';
            }
        }

        modalAmount.textContent = `₦${payable.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        currentPin = '';
        updatePinUI();
        pinModal.classList.add('active');
    });

    modalCancel.addEventListener('click', () => {
        if (isProcessing) return;
        pinModal.classList.remove('active');
        currentPin = '';
        updatePinUI();
    });

    modalConfirm.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPin) || isProcessing) return;

        const phone = phoneInput.value.trim();
        const amount = getValidAmount();
        if (amount === null || !/^\d{11}$/.test(phone)) return;

        isProcessing = true;
        modalConfirm.disabled = true;
        modalCancel.disabled = true;
        modalConfirm.textContent = 'Processing...';

        try {
            const { data, error } = await window.db.functions.invoke('vend-airtime', {
                method: 'POST',
                body: {
                    network: selectedNetwork,
                    phone,
                    amount,
                    pin: currentPin
                }
            });

            if (error) throw new Error(error.message || 'Connection to secure server failed.');
            if (data && data.status === false) throw new Error(data.message || 'Transaction failed.');

            if (data?.pending) {
                if (successTitle) successTitle.textContent = 'Processing...';
                if (successDesc) successDesc.textContent = data.message || 'Your airtime is being processed and will arrive shortly.';
            } else {
                if (successTitle) successTitle.textContent = 'Sent!';
                if (successDesc) successDesc.textContent = 'Airtime top-up successful.';
            }

            currentPin = '';
            pinModal.classList.remove('active');
            successOverlay.classList.add('active');

            const alreadySaved = allBeneficiaries.some(b => b.phone === phone);
            if (alreadySaved) {
                setTimeout(() => { window.location.reload(); }, 1500);
            } else {
                setTimeout(() => { saveBeneficiaryBox.style.display = 'block'; }, 1000);
            }
        } catch (err) {
            currentPin = '';
            showToast(err?.message || 'Transaction failed.', 'error');
            pinModal.classList.remove('active');
        } finally {
            isProcessing = false;
            modalCancel.disabled = false;
            modalConfirm.textContent = 'Pay Now';
            updatePinUI();
        }
    });

    btnSaveBeneficiary.addEventListener('click', async () => {
        const benName = beneficiaryNameInput.value.trim().slice(0, 60);
        const phone = phoneInput.value.trim();

        if (!benName) {
            showToast('Please enter a name.', 'error');
            return;
        }

        btnSaveBeneficiary.disabled = true;
        btnSaveBeneficiary.textContent = 'Saving...';

        try {
            const { error } = await window.db.from('beneficiaries').insert({
                user_id: user.id,
                name: benName,
                phone,
                network: selectedNetwork
            });
            if (error) throw error;

            showToast('Contact saved!', 'success');
            setTimeout(() => { window.location.reload(); }, 1000);
        } catch (_) {
            showToast('Failed to save contact.', 'error');
            btnSaveBeneficiary.disabled = false;
            btnSaveBeneficiary.textContent = 'Save Contact';
        }
    });

    btnSkipSave.addEventListener('click', () => {
        window.location.reload();
    });
});