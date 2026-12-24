document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let selectedNetwork = 'mtn';
    let selectedType = 'sme-data';
    let selectedLogo = 'mtn-logo.png';
    let currentBalance = 0;
    let currentPin = '';
    let isProcessing = false;

    let allBeneficiaries = [];
    let pendingDeleteId = null;
    let pendingDeleteBtn = null;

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

    const curatedCheapPlans = {
        'mtn_sme-data': [
            { code: '46', price: 599,  label: 'MTN 1GB SME (30 Days)' },
            { code: '48', price: 1208, label: 'MTN 2GB SME (30 Days)' },
            { code: '49', price: 1439, label: 'MTN 3GB SME (30 Days)' },
            { code: '50', price: 2153, label: 'MTN 5GB SME (30 Days)' }
        ],
        'mtn_shared-data': [
            { code: '44', price: 315,  label: 'MTN 500MB Data Share (30 Days)' },
            { code: '71', price: 945,  label: 'MTN 2GB Gifting (7 Days)' }
        ],
        'airtel_dd-data': [
            { code: '69', price: 525,  label: 'Airtel 1.5GB Gifting (1 Day)' },
            { code: '15', price: 840,  label: 'Airtel 1GB Gifting (7 Days)' },
            { code: '17', price: 1565, label: 'Airtel 2GB Gifting (30 Days)' },
            { code: '18', price: 2058, label: 'Airtel 3GB Gifting (30 Days)' },
            { code: '52', price: 1649, label: 'Airtel 5GB Gifting (7 Days)' },
            { code: '21', price: 4274, label: 'Airtel 10GB Gifting (30 Days)' }
        ],
        'glo_sme-data': [
            { code: '84', price: 263,  label: 'Glo 1GB (1 Day)' },
            { code: '35', price: 237,  label: 'Glo 500MB CG (30 Days)' },
            { code: '36', price: 447,  label: 'Glo 1GB CG (30 Days)' },
            { code: '40', price: 893,  label: 'Glo 2GB CG (30 Days)' },
            { code: '37', price: 1365, label: 'Glo 3GB CG (30 Days)' },
            { code: '38', price: 2363, label: 'Glo 5GB CG (30 Days)' },
            { code: '39', price: 4610, label: 'Glo 10GB CG (30 Days)' }
        ],
        'glo_cg-data': [
            { code: '84', price: 263,  label: 'Glo 1GB (1 Day)' },
            { code: '35', price: 237,  label: 'Glo 500MB CG (30 Days)' },
            { code: '36', price: 447,  label: 'Glo 1GB CG (30 Days)' },
            { code: '40', price: 893,  label: 'Glo 2GB CG (30 Days)' },
            { code: '37', price: 1365, label: 'Glo 3GB CG (30 Days)' },
            { code: '38', price: 2363, label: 'Glo 5GB CG (30 Days)' },
            { code: '39', price: 4610, label: 'Glo 10GB CG (30 Days)' }
        ],
        '9mobile_cg-data': [
            { code: '91', price: 250,  label: '9mobile 500MB (30 Days)' },
            { code: '92', price: 450,  label: '9mobile 1GB (30 Days)' }
        ]
    };

    const phoneInput = document.getElementById('phone');
    const hiddenPlanInput = document.getElementById('data-plan');
    const selectWrapper = document.getElementById('custom-select-wrapper');
    const selectTrigger = document.getElementById('custom-select-trigger');
    const selectText = document.getElementById('custom-select-text');
    const optionsList = document.getElementById('custom-options-list');
    const submitBtn = document.getElementById('submit-btn');
    const carrierIndicator = document.getElementById('carrier-indicator');

    const pinModal = document.getElementById('pin-modal-overlay');
    const modalPlan = document.getElementById('modal-plan');
    const modalPhone = document.getElementById('modal-phone');
    const modalAmount = document.getElementById('modal-amount');
    const modalCancel = document.getElementById('modal-cancel');
    const modalConfirm = document.getElementById('modal-confirm');
    const modalLogo = document.getElementById('modal-network-logo');
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');

    const successOverlay = document.getElementById('success-overlay');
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
                if (selectedNetwork !== detectedNetwork) {
                    const targetBtn = document.querySelector(`.network-btn[data-network="${detectedNetwork}"]`);
                    if (targetBtn) targetBtn.click();
                }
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
            document.getElementById('user-balance').textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }
    }
    await Promise.all([fetchBalance(), loadBeneficiaries()]);

    selectTrigger.addEventListener('click', () => selectWrapper.classList.toggle('open'));
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.custom-select-wrapper')) selectWrapper.classList.remove('open');
    });

    function updateButton() {
        const arrowSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
        if (hiddenPlanInput.value) {
            const [, priceStr] = hiddenPlanInput.value.split('|');
            const amt = Number(priceStr);
            if (Number.isFinite(amt) && amt > 0) {
                submitBtn.innerHTML = `Pay ₦${amt.toLocaleString('en-NG')} ${arrowSvg}`;
                return;
            }
        }
        submitBtn.innerHTML = `Proceed ${arrowSvg}`;
    }

    function renderDropdownOptions() {
        optionsList.textContent = '';
        const combinedKey = `${selectedNetwork}_${selectedType}`;
        const currentPlans = curatedCheapPlans[combinedKey] || [];

        if (currentPlans.length === 0) {
            selectText.textContent = 'No plans available for this category';
            selectText.style.opacity = '0.6';
            hiddenPlanInput.value = '';
            updateButton();
            return;
        }

        selectText.textContent = 'Select a data plan...';
        selectText.style.opacity = '0.6';
        hiddenPlanInput.value = '';
        updateButton();

        currentPlans.forEach(plan => {
            const formattedPrice = `₦${plan.price.toLocaleString('en-NG')}`;
            const opt = document.createElement('div');
            opt.className = 'custom-option';

            const nameSpan = document.createElement('span');
            nameSpan.textContent = plan.label;
            const priceStrong = document.createElement('strong');
            priceStrong.textContent = formattedPrice;

            opt.appendChild(nameSpan);
            opt.appendChild(priceStrong);
            opt.dataset.value = `${plan.code}|${plan.price}|${selectedNetwork}|${plan.label}`;

            opt.addEventListener('click', () => {
                hiddenPlanInput.value = opt.dataset.value;
                selectText.textContent = `${plan.label} — ${formattedPrice}`;
                selectText.style.opacity = '1';
                selectWrapper.classList.remove('open');
                updateButton();
            });
            optionsList.appendChild(opt);
        });
    }

    renderDropdownOptions();

    document.querySelectorAll('.network-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.network-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const net = btn.getAttribute('data-network');
            selectedNetwork = Object.hasOwn(NETWORK_LOGOS, net) ? net : 'mtn';
            selectedType = btn.getAttribute('data-type') || 'sme-data';
            selectedLogo = NETWORK_LOGOS[selectedNetwork];

            if (carrierIndicator.classList.contains('active')) {
                carrierIndicator.textContent = selectedNetwork.toUpperCase();
            }

            renderDropdownOptions();
        });
    });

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

    document.getElementById('data-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const phone = phoneInput.value.trim();

        if (!hiddenPlanInput.value) return showToast('Please select a data plan.', 'error');

        const [, priceStr, , label] = hiddenPlanInput.value.split('|');

        if (!/^\d{11}$/.test(phone)) return showToast('Please enter a valid 11-digit phone number.', 'error');

        const amount = Number(priceStr);
        if (!Number.isFinite(amount) || amount <= 0) return showToast('Invalid data plan selected.', 'error');
        if (amount > currentBalance) {
            showToast('Insufficient wallet balance.', 'error');
            return;
        }

        modalLogo.src = `../../assets/img/${selectedLogo}`;
        modalPlan.textContent = label;
        modalPhone.textContent = phone;
        modalAmount.textContent = `₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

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
        if (!hiddenPlanInput.value || !/^\d{11}$/.test(phone)) return;
        const [plan_code, , network] = hiddenPlanInput.value.split('|');

        isProcessing = true;
        modalConfirm.disabled = true;
        modalCancel.disabled = true;
        modalConfirm.textContent = 'Processing...';

        try {
            const { data: resData, error } = await window.db.functions.invoke('vend-data-swift', {
                method: 'POST',
                body: {
                    network,
                    plan_code,
                    phone,
                    pin: currentPin
                }
            });

            if (error) throw new Error(error.message || 'Connection to secure server failed.');
            if (resData && resData.success === false) throw new Error(resData.message || 'Transaction failed.');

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