document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session }, error: sessionErr } = await window.db.auth.getSession();
    if (!session || sessionErr) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    const stateLoading = document.getElementById('state-loading');
    const stateActive = document.getElementById('state-active');
    const stateUnregistered = document.getElementById('state-unregistered');
    const btnTriggerBasic = document.getElementById('btn-trigger-basic');

    const btnUpgradeKycInline = document.getElementById('btn-upgrade-kyc-inline');
    const kycModal = document.getElementById('kyc-modal');
    const kycForm = document.getElementById('kyc-form');
    const modalError = document.getElementById('modal-error');
    const btnSubmitKyc = document.getElementById('btn-submit-kyc');
    const docNumberInput = document.getElementById('doc-number');

    let isProvisioning = false;

    if (docNumberInput) {
        docNumberInput.addEventListener('input', () => {
            docNumberInput.value = docNumberInput.value.replace(/\D/g, '').slice(0, 11);
        });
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

    function buildVirtualAccountCard(bankName, accNo, displayAccName, feeText) {
        const cleanAcc = String(accNo || '').trim();

        const card = document.createElement('div');
        card.className = 'va-card';

        const left = document.createElement('div');
        left.className = 'va-info-left';

        const iconWrap = document.createElement('div');
        iconWrap.className = 'va-icon-wrap';
        iconWrap.appendChild(createBankSvg());

        const info = document.createElement('div');

        const bankEl = document.createElement('div');
        bankEl.className = 'va-bank-title';
        bankEl.textContent = bankName;

        const accEl = document.createElement('div');
        accEl.className = 'va-acc-number';
        accEl.textContent = cleanAcc;

        const nameEl = document.createElement('div');
        nameEl.className = 'va-acc-name';
        nameEl.textContent = displayAccName;

        const feeEl = document.createElement('div');
        feeEl.className = 'va-fee-text';
        feeEl.textContent = feeText;

        info.appendChild(bankEl);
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
                .select('full_name, psb9_account_number, palmpay_account_number, payvessel_palmpay_account_number, moniepoint_account_number, virtual_account_name')
                .eq('id', userId)
                .single();

            if (stateLoading) stateLoading.style.display = 'none';

            if (profile && profile.psb9_account_number) {
                const vaContainer = document.getElementById('virtual-accounts-container');
                if (vaContainer) {
                    vaContainer.textContent = '';
                    const legacyTopifyName = profile.virtual_account_name || profile.full_name || 'BRYT Pay User';

                    if (profile.psb9_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            '9Payment Service Bank (9PSB)',
                            profile.psb9_account_number,
                            'PAYVESSEL/BRYT Pay',
                            'Fixed fee: ₦50'
                        ));
                    }
                    if (profile.palmpay_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'PalmPay',
                            profile.palmpay_account_number,
                            legacyTopifyName,
                            'Fixed fee: 1.5%'
                        ));
                    }
                    if (profile.payvessel_palmpay_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'PalmPay',
                            profile.payvessel_palmpay_account_number,
                            'BRYT Pay (Nexpay)',
                            'Fixed fee: 1.5%'
                        ));
                    }
                    if (profile.moniepoint_account_number) {
                        vaContainer.appendChild(buildVirtualAccountCard(
                            'Moniepoint',
                            profile.moniepoint_account_number,
                            legacyTopifyName,
                            'Fixed fee: 1.5%'
                        ));
                    }
                }

                const isVerified = Boolean(profile.palmpay_account_number || profile.payvessel_palmpay_account_number);
                const inlineUpgradeBox = document.getElementById('inline-upgrade-box');
                if (inlineUpgradeBox) inlineUpgradeBox.style.display = isVerified ? 'none' : 'block';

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

            const docType = (document.getElementById('doc-type').value || '').trim();
            const docNumber = (docNumberInput ? docNumberInput.value : '').replace(/\D/g, '').trim();

            if (!/^\d{11}$/.test(docNumber)) {
                if (modalError) {
                    modalError.textContent = 'Identity number must be exactly 11 digits.';
                    modalError.style.display = 'block';
                }
                return;
            }

            isProvisioning = true;
            btnSubmitKyc.disabled = true;
            btnSubmitKyc.textContent = 'Provisioning Accounts...';

            try {
                await callReserveVirtualAccount({
                    action: 'upgrade_and_expand',
                    identityType: docType,
                    identityNumber: docNumber
                });

                if (docNumberInput) docNumberInput.value = '';
                if (kycModal) kycModal.style.display = 'none';
                if (stateActive) stateActive.style.display = 'none';
                if (stateLoading) stateLoading.style.display = 'block';

                await loadAccountState(user.id);
                window.showToast('Virtual accounts verified successfully!', 'success');
            } catch (err) {
                if (modalError) {
                    modalError.textContent = err?.message || 'Failed to upgrade accounts.';
                    modalError.style.display = 'block';
                }
            } finally {
                isProvisioning = false;
                btnSubmitKyc.disabled = false;
                btnSubmitKyc.textContent = 'Verify & Upgrade';
            }
        });
    }
});