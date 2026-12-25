document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session }, error: sessionErr } = await window.db.auth.getSession();
    if (!session || sessionErr) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    const stateLoading = document.getElementById('state-loading');
    const stateActive = document.getElementById('state-active');
    const stateUnregistered = document.getElementById('state-unregistered');
    const btnTriggerBasic = document.getElementById('btn-trigger-basic');

    const btnUpgradeKycInline = document.getElementById('btn-upgrade-kyc-inline');
    const upgradeBadge = document.getElementById('upgrade-badge');
    const upgradeTitle = document.getElementById('upgrade-title');
    const upgradeDesc = document.getElementById('upgrade-desc');

    const kycModal = document.getElementById('kyc-modal');
    const kycForm = document.getElementById('kyc-form');
    const modalError = document.getElementById('modal-error');
    const btnSubmitKyc = document.getElementById('btn-submit-kyc');

    const firstNameInput = document.getElementById('kyc-first-name');
    const lastNameInput = document.getElementById('kyc-last-name');
    const bvnInput = document.getElementById('kyc-bvn');
    const dobInput = document.getElementById('kyc-dob');
    const genderInput = document.getElementById('kyc-gender');

    let isProvisioning = false;
    let cachedFullName = '';

    if (bvnInput) {
        bvnInput.addEventListener('input', () => {
            bvnInput.value = bvnInput.value.replace(/\D/g, '').slice(0, 11);
        });
    }

    function prefillNameFields(fullName) {
        const clean = String(fullName || '').replace(/\s+/g, ' ').trim();
        if (!clean) return;
        const parts = clean.split(' ');
        if (firstNameInput && !firstNameInput.value) {
            firstNameInput.value = parts[0] || '';
        }
        if (lastNameInput && !lastNameInput.value && parts.length > 1) {
            lastNameInput.value = parts[parts.length - 1] || '';
        }
    }

    function createBankSvg() {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '18');
        svg.setAttribute('height', '18');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2.5');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        const rect = document.createElementNS(svgNS, 'rect');
        rect.setAttribute('x', '3'); rect.setAttribute('y', '21');
        rect.setAttribute('width', '18'); rect.setAttribute('height', '2');

        const poly = document.createElementNS(svgNS, 'polygon');
        poly.setAttribute('points', '12 3 3 9 21 9 12 3');

        svg.appendChild(rect);
        svg.appendChild(poly);

        [6, 10, 14, 18].forEach((x) => {
            const line = document.createElementNS(svgNS, 'line');
            line.setAttribute('x1', String(x)); line.setAttribute('y1', '12');
            line.setAttribute('x2', String(x)); line.setAttribute('y2', '18');
            svg.appendChild(line);
        });
        return svg;
    }

    function buildVirtualAccountCard(bankName, accNo, displayAccName, feeText, options = {}) {
        const cleanAcc = String(accNo || '').trim();

        const card = document.createElement('div');
        card.className = options.primary ? 'va-card va-card-primary' : 'va-card';

        const left = document.createElement('div');
        left.className = 'va-info-left';

        const iconWrap = document.createElement('div');
        iconWrap.className = 'va-icon-wrap';
        iconWrap.appendChild(createBankSvg());

        const info = document.createElement('div');

        const bankRow = document.createElement('div');
        bankRow.className = 'va-bank-row';

        const bankEl = document.createElement('div');
        bankEl.className = 'va-bank-title';
        bankEl.textContent = bankName;
        bankRow.appendChild(bankEl);

        if (options.badge) {
            const badgeEl = document.createElement('span');
            badgeEl.className = 'va-badge';
            badgeEl.textContent = options.badge;
            bankRow.appendChild(badgeEl);
        }

        const accEl = document.createElement('div');
        accEl.className = 'va-acc-number';
        accEl.textContent = cleanAcc;

        const nameEl = document.createElement('div');
        nameEl.className = 'va-acc-name';
        nameEl.textContent = displayAccName;

        const feeEl = document.createElement('div');
        feeEl.className = 'va-fee-text';
        feeEl.textContent = feeText;

        info.appendChild(bankRow);
        info.appendChild(accEl);
        info.appendChild(nameEl);
        info.appendChild(feeEl);

        left.appendChild(iconWrap);
        left.appendChild(info);

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn-va-copy';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', () => window.copyVirtualAccount(cleanAcc));

        card.appendChild(left);
        card.appendChild(copyBtn);
        return card;
    }

    window.showToast = function (message, type = 'success') {
        const toast = document.getElementById('bryt-toast');
        const toastText = document.getElementById('toast-text');
        const iconWrap = document.getElementById('toast-icon-wrap');

        if (!toast || !toastText || !iconWrap) return;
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
    };

    window.copyVirtualAccount = function (accNo) {
        const clean = String(accNo || '').trim();
        if (!clean || clean === '0000000000') return;

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(clean).then(() => {
                window.showToast(`Copied ${clean} to clipboard!`, 'success');
            });
        } else {
            const temp = document.createElement('textarea');
            temp.value = clean;
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            document.body.removeChild(temp);
            window.showToast(`Copied ${clean} to clipboard!`, 'success');
        }
    };

    await Promise.all([loadWalletBalance(user.id), loadAccountState(user.id)]);

    const balanceChannel = window.db
        .channel(`wallet-balance-sync-${user.id}`)
        .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'wallets', filter: `user_id=eq.${user.id}` },
            (payload) => {
                if (payload.new && typeof payload.new.balance !== 'undefined') {
                    renderBalance(payload.new.balance);
                    window.showToast('Wallet balance updated!', 'success');
                }
            }
        )
        .subscribe();

    window.addEventListener('beforeunload', () => {
        try { window.db.removeChannel(balanceChannel); } catch (_) {}
    });

    async function loadWalletBalance(userId) {
        const balanceEl = document.getElementById('user-balance');
        try {
            const { data: wallet } = await window.db
                .from('wallets')
                .select('balance')
                .eq('user_id', userId)
                .maybeSingle();

            if (wallet && wallet.balance !== null && wallet.balance !== undefined) {
                renderBalance(wallet.balance);
            }
        } catch (_) {
            // Fall through so skeleton always clears
        } finally {
            if (balanceEl) balanceEl.classList.remove('skeleton');
        }
    }

    function renderBalance(val) {
        const balanceEl = document.getElementById('user-balance');
        const num = parseFloat(val) || 0;
        if (balanceEl) {
            balanceEl.textContent = `₦${num.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
            balanceEl.classList.remove('skeleton');
        }
    }

    async function loadAccountState(userId) {
        try {
            const { data: profile } = await window.db
                .from('profiles')
                .select('full_name, psb9_account_number, palmpay_account_number, payvessel_palmpay_account_number, moniepoint_account_number, virtual_account_name, aella_account_number, aella_account_name')
                .eq('id', userId)
                .single();

            if (stateLoading) stateLoading.style.display = 'none';

            if (profile && (profile.psb9_account_number || profile.aella_account_number)) {
                cachedFullName = profile.full_name || profile.virtual_account_name || '';
                const vaContainer = document.getElementById('virtual-accounts-container');

                if (vaContainer) {
                    vaContainer.textContent = '';
                    const legacyTopifyName = profile.virtual_account_name || profile.full_name || 'BRYT Pay User';

                    // 1. Primary Recommended Account: Aella MFB
                    if (profile.aella_account_number) {
                        const aellaDisplayName = (profile.aella_account_name || `BRYT Pay ${profile.full_name || ''}`)
                            .replace(/\s+/g, ' ')
                            .trim();
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'Aella Microfinance Bank',
                            profile.aella_account_number,
                            aellaDisplayName,
                            'Fee: 1.5% (capped at ₦500)',
                            { primary: true, badge: 'Primary' }
                        ));
                    }

                    // 2. Default Signup Account: PayVessel 9PSB
                    if (profile.psb9_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            '9Payment Service Bank (9PSB)',
                            profile.psb9_account_number,
                            'PAYVESSEL/BRYT Pay',
                            'Fixed fee: ₦50'
                        ));
                    }

                    // 3. Existing Legacy Accounts (kept active)
                    if (profile.palmpay_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'PalmPay',
                            profile.palmpay_account_number,
                            legacyTopifyName,
                            'Fee: 1.5%'
                        ));
                    }
                    if (profile.payvessel_palmpay_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'PalmPay',
                            profile.payvessel_palmpay_account_number,
                            'BRYT Pay (Nexpay)',
                            'Fee: 1.5%'
                        ));
                    }
                    if (profile.moniepoint_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'Moniepoint',
                            profile.moniepoint_account_number,
                            legacyTopifyName,
                            'Fee: 1.5%'
                        ));
                    }
                }

                const hasAella = Boolean(profile.aella_account_number);
                const hasLegacySecondary = Boolean(
                    profile.palmpay_account_number ||
                    profile.payvessel_palmpay_account_number ||
                    profile.moniepoint_account_number
                );
                const inlineUpgradeBox = document.getElementById('inline-upgrade-box');

                if (inlineUpgradeBox) {
                    if (hasAella) {
                        inlineUpgradeBox.style.display = 'none';
                    } else {
                        inlineUpgradeBox.style.display = 'block';
                        if (hasLegacySecondary) {
                            if (upgradeBadge) upgradeBadge.textContent = 'Optional • Recommended';
                            if (upgradeTitle) upgradeTitle.textContent = 'Generate New Branded Account (Aella MFB)';
                            if (upgradeDesc) {
                                upgradeDesc.textContent =
                                    'Your existing accounts still work. Add a third account in your own name (BRYT Pay – Your Name) with a 1.5% fee capped at ₦500 — best for larger transfers.';
                            }
                            if (btnUpgradeKycInline) btnUpgradeKycInline.textContent = 'Generate Recommended Account';
                        } else {
                            if (upgradeBadge) upgradeBadge.textContent = 'Recommended';
                            if (upgradeTitle) upgradeTitle.textContent = 'Get Your Branded BRYT Pay Account';
                            if (upgradeDesc) {
                                upgradeDesc.textContent =
                                    'Verify your BVN to lift limits and unlock your dedicated Aella MFB account (BRYT Pay – Your Name) with a 1.5% fee capped at ₦500.';
                            }
                            if (btnUpgradeKycInline) btnUpgradeKycInline.textContent = 'Generate Account Now';
                        }
                    }
                }

                if (stateUnregistered) stateUnregistered.style.display = 'none';
                if (stateActive) stateActive.style.display = 'block';
            } else {
                if (stateActive) stateActive.style.display = 'none';
                if (stateUnregistered) stateUnregistered.style.display = 'block';
            }
        } catch (_) {
            if (stateLoading) stateLoading.style.display = 'none';
            if (stateUnregistered) stateUnregistered.style.display = 'block';
        }
    }

    async function callReserveVirtualAccount(bodyPayload) {
        const { data: { session: freshSession } } = await window.db.auth.getSession();
        if (!freshSession || !freshSession.access_token) {
            window.location.replace('/auth/login.html');
            throw new Error('Session expired. Please sign in again.');
        }

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${freshSession.access_token}`
        };
        if (window.db.supabaseKey) headers.apikey = window.db.supabaseKey;

        const response = await fetch(`${window.db.supabaseUrl}/functions/v1/reserve-virtual-account`, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyPayload),
            signal: AbortSignal.timeout(30000)
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) {
            throw new Error(result.error || result.message || 'Account provisioning failed.');
        }
        return result;
    }

    if (btnTriggerBasic) {
        btnTriggerBasic.onclick = async () => {
            if (isProvisioning) return;
            isProvisioning = true;
            btnTriggerBasic.disabled = true;
            const originalHTML = btnTriggerBasic.innerHTML;
            btnTriggerBasic.textContent = 'Generating...';

            try {
                await callReserveVirtualAccount({ action: 'reserve_basic' });
                window.showToast('Account generated successfully!', 'success');

                if (stateUnregistered) stateUnregistered.style.display = 'none';
                if (stateLoading) stateLoading.style.display = 'block';

                await loadAccountState(user.id);
            } catch (err) {
                window.showToast(err?.message || 'Failed to generate account.', 'error');
                btnTriggerBasic.disabled = false;
                btnTriggerBasic.innerHTML = originalHTML;
            } finally {
                isProvisioning = false;
            }
        };
    }

    if (btnUpgradeKycInline) {
        btnUpgradeKycInline.onclick = () => {
            if (modalError) modalError.style.display = 'none';
            prefillNameFields(cachedFullName);
            if (kycModal) kycModal.style.display = 'flex';
        };
    }

    const modalCloseBtn = document.getElementById('modal-close');
    if (modalCloseBtn) {
        modalCloseBtn.onclick = () => {
            if (!isProvisioning && kycModal) kycModal.style.display = 'none';
        };
    }

    if (kycForm) {
        kycForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isProvisioning) return;
            if (modalError) modalError.style.display = 'none';

            const firstName = (firstNameInput ? firstNameInput.value : '').replace(/\s+/g, ' ').trim();
            const lastName = (lastNameInput ? lastNameInput.value : '').replace(/\s+/g, ' ').trim();
            const bvn = (bvnInput ? bvnInput.value : '').replace(/\D/g, '').trim();
            const dob = (dobInput ? dobInput.value : '').trim();
            const gender = (genderInput ? genderInput.value : '').trim();

            if (firstName.length < 2 || lastName.length < 2) {
                if (modalError) {
                    modalError.textContent = 'Please enter both your first name and last name.';
                    modalError.style.display = 'block';
                }
                return;
            }
            if (!/^\d{11}$/.test(bvn)) {
                if (modalError) {
                    modalError.textContent = 'BVN must be exactly 11 digits.';
                    modalError.style.display = 'block';
                }
                return;
            }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
                if (modalError) {
                    modalError.textContent = 'Please select your date of birth.';
                    modalError.style.display = 'block';
                }
                return;
            }
            if (gender !== 'Male' && gender !== 'Female') {
                if (modalError) {
                    modalError.textContent = 'Please select your gender.';
                    modalError.style.display = 'block';
                }
                return;
            }

            isProvisioning = true;
            btnSubmitKyc.disabled = true;
            btnSubmitKyc.textContent = 'Generating Account...';

            try {
                const res = await callReserveVirtualAccount({
                    action: 'generate_aella',
                    firstName,
                    lastName,
                    bvn,
                    dob,
                    gender
                });

                if (bvnInput) bvnInput.value = '';
                if (kycModal) kycModal.style.display = 'none';
                if (stateActive) stateActive.style.display = 'none';
                if (stateLoading) stateLoading.style.display = 'block';

                await loadAccountState(user.id);
                window.showToast(res.message || 'Aella MFB account generated successfully!', 'success');
            } catch (err) {
                if (modalError) {
                    modalError.textContent = err?.message || 'Failed to generate account.';
                    modalError.style.display = 'block';
                }
            } finally {
                isProvisioning = false;
                btnSubmitKyc.disabled = false;
                btnSubmitKyc.textContent = 'Verify & Generate Account';
            }
        });
    }
});