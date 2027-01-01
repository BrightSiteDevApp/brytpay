document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    let selectedNetwork = 'mtn';
    let selectedType = '';
    let selectedLogo = 'mtn-logo.png';
    let selectedPlan = null;
    let currentBalance = 0;
    let currentPin = '';
    let isProcessing = false;

    let allDataPlans = [];
    let allBeneficiaries = [];
    let pendingDeleteId = null;
    let pendingDeleteBtn = null;

    const NETWORK_LOGOS = {
        mtn: 'mtn-logo.png',
        airtel: 'airtel-logo.png',
        glo: 'glo-logo.png',
        '9mobile': '9mob-logo.png'
    };

    const TYPE_DISPLAY_ORDER = [
        'SME',
        'DATA SHARE',
        'CORPORATE GIFTING',
        'AWOOF',
        'GIFTING',
        'SOCIAL BUNDLE',
        'BROADBAND'
    ];

    const TYPE_LABELS = {
        'SME': 'SME',
        'DATA SHARE': 'Data Share',
        'CORPORATE GIFTING': 'Corporate Gifting',
        'AWOOF': 'Awoof',
        'GIFTING': 'Gifting',
        'SOCIAL BUNDLE': 'Social Bundle',
        'BROADBAND': 'Broadband / Router'
    };

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
    }

    function formatTypeLabel(rawType) {
        const upper = String(rawType || '').trim().toUpperCase();
        if (Object.hasOwn(TYPE_LABELS, upper)) return TYPE_LABELS[upper];
        return upper
            .toLowerCase()
            .replace(/\b\w/g, (c) => c.toUpperCase());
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

    const phoneInput = document.getElementById('phone');
    const hiddenPlanInput = document.getElementById('data-plan');
    const typeChipsWrap = document.getElementById('data-type-chips');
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

    async function loadDataPlans() {
        const { data, error } = await window.db
            .from('data_plans')
            .select('service_id, network, data_type, plan_name, validity, sell_price')
            .eq('is_active', true)
            .order('sell_price', { ascending: true });

        if (error) {
            console.error('[data] Failed to load plans:', error);
            showToast('Could not load data plans. Please refresh.', 'error');
            allDataPlans = [];
            return;
        }
        allDataPlans = (data || []).map((row) => ({
            service_id: String(row.service_id),
            network: String(row.network || '').toLowerCase(),
            data_type: String(row.data_type || 'STANDARD').toUpperCase(),
            plan_name: String(row.plan_name || ''),
            validity: String(row.validity || ''),
            sell_price: Number(row.sell_price) || 0
        }));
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

    await Promise.all([fetchBalance(), loadBeneficiaries(), loadDataPlans()]);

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

    function renderDataTypes() {
        typeChipsWrap.textContent = '';
        const networkPlans = allDataPlans.filter((p) => p.network === selectedNetwork);

        const countsByType = new Map();
        networkPlans.forEach((p) => {
            countsByType.set(p.data_type, (countsByType.get(p.data_type) || 0) + 1);
        });

        const availableTypes = Array.from(countsByType.keys()).sort((a, b) => {
            const idxA = TYPE_DISPLAY_ORDER.indexOf(a);
            const idxB = TYPE_DISPLAY_ORDER.indexOf(b);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.localeCompare(b);
        });

        if (availableTypes.length === 0) {
            selectedType = '';
            const empty = document.createElement('span');
            empty.style.cssText = 'font-size: 0.75rem; color: #64748b; font-weight: 600;';
            empty.textContent = 'No data plans available for this network right now.';
            typeChipsWrap.appendChild(empty);
            renderDropdownOptions();
            return;
        }

        if (!availableTypes.includes(selectedType)) {
            selectedType = availableTypes[0];
        }

        availableTypes.forEach((typeKey) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `type-chip${typeKey === selectedType ? ' active' : ''}`;

            const labelSpan = document.createElement('span');
            labelSpan.textContent = formatTypeLabel(typeKey);

            const countSpan = document.createElement('span');
            countSpan.className = 'chip-count';
            countSpan.textContent = String(countsByType.get(typeKey));

            chip.appendChild(labelSpan);
            chip.appendChild(countSpan);

            chip.addEventListener('click', () => {
                selectedType = typeKey;
                typeChipsWrap.querySelectorAll('.type-chip').forEach((c) => c.classList.remove('active'));
                chip.classList.add('active');
                renderDropdownOptions();
            });

            typeChipsWrap.appendChild(chip);
        });

        renderDropdownOptions();
    }

    function renderDropdownOptions() {
        optionsList.textContent = '';
        selectedPlan = null;
        hiddenPlanInput.value = '';
        selectWrapper.classList.remove('open');

        const filteredPlans = allDataPlans.filter(
            (p) => p.network === selectedNetwork && p.data_type === selectedType
        );

        if (filteredPlans.length === 0) {
            selectText.textContent = 'No plans available for this category';
            selectText.style.opacity = '0.6';
            updateButton();
            return;
        }

        selectText.textContent = `Select a ${formatTypeLabel(selectedType)} plan...`;
        selectText.style.opacity = '0.6';
        updateButton();

        filteredPlans.forEach((plan) => {
            const formattedPrice = `₦${plan.sell_price.toLocaleString('en-NG')}`;
            const opt = document.createElement('div');
            opt.className = 'custom-option';

            const meta = document.createElement('div');
            meta.className = 'custom-option-meta';

            const title = document.createElement('span');
            title.className = 'custom-option-title';
            title.textContent = plan.plan_name;

            const sub = document.createElement('span');
            sub.className = 'custom-option-sub';
            sub.textContent = plan.validity
                ? `${formatTypeLabel(plan.data_type)} • ${plan.validity}`
                : formatTypeLabel(plan.data_type);

            meta.appendChild(title);
            meta.appendChild(sub);

            const priceStrong = document.createElement('strong');
            priceStrong.textContent = formattedPrice;

            opt.appendChild(meta);
            opt.appendChild(priceStrong);

            opt.addEventListener('click', () => {
                selectedPlan = plan;
                hiddenPlanInput.value = plan.service_id;
                const validityPart = plan.validity ? ` (${plan.validity})` : '';
                selectText.textContent = `${plan.plan_name}${validityPart} — ${formattedPrice}`;
                selectText.style.opacity = '1';
                selectWrapper.classList.remove('open');
                updateButton();
            });

            optionsList.appendChild(opt);
        });
    }

    renderDataTypes();

    document.querySelectorAll('.network-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.network-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const net = btn.getAttribute('data-network');
            selectedNetwork = Object.hasOwn(NETWORK_LOGOS, net) ? net : 'mtn';
            selectedLogo = NETWORK_LOGOS[selectedNetwork];

            if (carrierIndicator.classList.contains('active')) {
                carrierIndicator.textContent = selectedNetwork.toUpperCase();
            }

            renderDataTypes();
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

        if (!selectedPlan || !hiddenPlanInput.value) {
            return showToast('Please select a data plan.', 'error');
        }
        if (!/^\d{11}$/.test(phone)) {
            return showToast('Please enter a valid 11-digit phone number.', 'error');
        }
        if (selectedPlan.sell_price > currentBalance) {
            showToast('Insufficient wallet balance.', 'error');
            return;
        }

        const validityText = selectedPlan.validity ? ` • ${selectedPlan.validity}` : '';
        modalLogo.src = `../../assets/img/${selectedLogo}`;
        modalPlan.textContent = `${selectedNetwork.toUpperCase()} ${selectedPlan.plan_name} (${formatTypeLabel(selectedPlan.data_type)}${validityText})`;
        modalPhone.textContent = phone;
        modalAmount.textContent = `₦${selectedPlan.sell_price.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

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
        if (!selectedPlan || !/^\d{11}$/.test(phone)) return;

        isProcessing = true;
        modalConfirm.disabled = true;
        modalCancel.disabled = true;
        modalConfirm.textContent = 'Processing...';

        try {
            const { data: resData, error } = await window.db.functions.invoke('vend-data', {
                method: 'POST',
                body: {
                    network: selectedPlan.network,
                    service_id: selectedPlan.service_id,
                    phone,
                    pin: currentPin
                }
            });

            if (error) throw new Error(error.message || 'Connection to secure server failed.');
            if (resData && resData.success === false) throw new Error(resData.message || 'Transaction failed.');

            if (resData?.pending) {
                if (successTitle) successTitle.textContent = 'Processing...';
                if (successDesc) successDesc.textContent = resData.message || 'Your data bundle is being processed and will arrive shortly.';
            } else {
                if (successTitle) successTitle.textContent = 'Sent!';
                if (successDesc) successDesc.textContent = resData?.message || 'Data bundle top-up successful.';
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