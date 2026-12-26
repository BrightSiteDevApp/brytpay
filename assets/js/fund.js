document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session }, error: sessionErr } = await window.db.auth.getSession();
    if (!session || sessionErr) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    const stateLoading = document.getElementById('state-loading');
    const stateActive = document.getElementById('state-active');
    const stateUnregistered = document.getElementById('state-unregistered');
    const btnTriggerBasic = document.getElementById('btn-trigger-basic');

    const btnUpgradeKycInline = document.getElementById('btn-upgrade-kyc-inline');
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

    function extractLockedNameParts(fullName) {
        const words = String(fullName || '')
            .replace(/\s+/g, ' ')
            .trim()
            .split(' ')
            .map((w) => w.replace(/[^A-Za-z'-]/g, '').replace(/^['-]+|['-]+$/g, ''))
            .filter((w) => w.length >= 2);

        if (words.length < 2) {
            return { valid: false, firstName: words[0] || '', lastName: '' };
        }

        const firstName = words[0].slice(0, 35);
        const lastName = words[words.length - 1].slice(0, 35);
        const valid = firstName.toLowerCase() !== lastName.toLowerCase();
        return { valid, firstName, lastName };
    }

    function lockProfileNameFields(fullName) {
        const parsed = extractLockedNameParts(fullName);

        if (firstNameInput) {
            firstNameInput.value = parsed.firstName;
            firstNameInput.readOnly = true;
            firstNameInput.setAttribute('aria-readonly', 'true');
        }
        if (lastNameInput) {
            lastNameInput.value = parsed.lastName;
            lastNameInput.readOnly = true;
            lastNameInput.setAttribute('aria-readonly', 'true');
        }

        if (!parsed.valid) {
            if (modalError) {
                modalError.textContent = 'Your profile needs both a legal First Name and Surname before generating an Aella account. Please message BRYT Pay Support on WhatsApp (0915 337 5488) to update your profile name.';
                modalError.style.display = 'block';
            }
            if (btnSubmitKyc) btnSubmitKyc.disabled = true;
        } else {
            if (modalError) modalError.style.display = 'none';
            if (btnSubmitKyc) btnSubmitKyc.disabled = false;
        }

        return parsed;
    }

    // ONLY strips the "BRYT Pay" prefix for Aella MFB accounts
    function stripAellaPrefix(aellaName, fallbackFullName) {
        const cleaned = String(aellaName || '')
            .replace(/^BRYT\s*Pay\s*[-/]?\s*/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        return cleaned || String(fallbackFullName || 'BRYT Pay User').trim();
    }

    function createSvgIcon(type) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        if (type === 'bank') {
            svg.setAttribute('width', '15');
            svg.setAttribute('height', '15');
            svg.setAttribute('stroke-width', '2.2');
            ['M3 21h18', 'M3 10h18', 'M5 6l7-3 7 3', 'M4 10v11', 'M20 10v11', 'M8 14v3', 'M12 14v3', 'M16 14v3'].forEach((d) => {
                const p = document.createElementNS(svgNS, 'path');
                p.setAttribute('d', d);
                svg.appendChild(p);
            });
        } else if (type === 'copy') {
            svg.setAttribute('width', '15');
            svg.setAttribute('height', '15');
            svg.setAttribute('stroke-width', '2.3');
            const rect = document.createElementNS(svgNS, 'rect');
            rect.setAttribute('x', '9'); rect.setAttribute('y', '9');
            rect.setAttribute('width', '13'); rect.setAttribute('height', '13');
            rect.setAttribute('rx', '2'); rect.setAttribute('ry', '2');
            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');
            svg.appendChild(rect);
            svg.appendChild(path);
        } else if (type === 'check') {
            svg.setAttribute('width', '15');
            svg.setAttribute('height', '15');
            svg.setAttribute('stroke-width', '2.8');
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);
        } else if (type === 'share') {
            svg.setAttribute('width', '13');
            svg.setAttribute('height', '13');
            svg.setAttribute('stroke-width', '2.3');
            [
                { cx: '18', cy: '5', r: '3' },
                { cx: '6', cy: '12', r: '3' },
                { cx: '18', cy: '19', r: '3' }
            ].forEach((c) => {
                const circle = document.createElementNS(svgNS, 'circle');
                circle.setAttribute('cx', c.cx);
                circle.setAttribute('cy', c.cy);
                circle.setAttribute('r', c.r);
                svg.appendChild(circle);
            });
            [
                ['8.59', '13.51', '15.42', '17.49'],
                ['15.41', '6.51', '8.59', '10.49']
            ].forEach(([x1, y1, x2, y2]) => {
                const line = document.createElementNS(svgNS, 'line');
                line.setAttribute('x1', x1); line.setAttribute('y1', y1);
                line.setAttribute('x2', x2); line.setAttribute('y2', y2);
                svg.appendChild(line);
            });
        }
        return svg;
    }

    async function shareAccountDetails(acc) {
        const text = `Bank: ${acc.bank}\nAccount Number: ${acc.acc}\nAccount Name: ${acc.shareName || acc.name}`;
        if (navigator.share) {
            try {
                await navigator.share({ title: 'My BRYT Pay Account Details', text });
                return;
            } catch (err) {
                if (err && err.name === 'AbortError') return;
            }
        }
        window.copyTextToClipboard(text, 'Account details copied to share!');
    }

    function buildCompactAccountCard(acc) {
        const card = document.createElement('div');
        card.className = `acct-card ${acc.primary ? 'acct-card--primary' : 'acct-card--secondary'}`;

        // Row 1: Full Bank Name + Badge + Share Icon
        const top = document.createElement('div');
        top.className = 'acct-top';

        const bankGroup = document.createElement('div');
        bankGroup.className = 'acct-bank-group';

        const iconWrap = document.createElement('div');
        iconWrap.className = 'acct-bank-icon';
        iconWrap.appendChild(createSvgIcon('bank'));

        const bankNameEl = document.createElement('div');
        bankNameEl.className = 'acct-bank-name';
        bankNameEl.textContent = acc.bank;

        bankGroup.appendChild(iconWrap);
        bankGroup.appendChild(bankNameEl);

        const topRight = document.createElement('div');
        topRight.className = 'acct-top-right';

        if (acc.badge) {
            const badgeEl = document.createElement('span');
            badgeEl.className = 'acct-badge';
            badgeEl.textContent = acc.badge;
            topRight.appendChild(badgeEl);
        }

        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'btn-icon-share';
        shareBtn.setAttribute('aria-label', 'Share account details');
        shareBtn.appendChild(createSvgIcon('share'));
        shareBtn.addEventListener('click', () => shareAccountDetails(acc));
        topRight.appendChild(shareBtn);

        top.appendChild(bankGroup);
        top.appendChild(topRight);

        // Row 2: Account Number + Dedicated Copy Icon Right Beside It
        const numRow = document.createElement('div');
        numRow.className = 'acct-num-row';

        const numInline = document.createElement('div');
        numInline.className = 'acct-num-inline';

        const numEl = document.createElement('span');
        numEl.className = 'acct-number';
        numEl.textContent = acc.acc;

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn-inline-copy';
        copyBtn.setAttribute('aria-label', `Copy ${acc.bank} account number`);
        copyBtn.appendChild(createSvgIcon('copy'));
        copyBtn.addEventListener('click', () => {
            window.copyVirtualAccount(acc.acc);
            copyBtn.classList.add('copied');
            copyBtn.textContent = '';
            copyBtn.appendChild(createSvgIcon('check'));
            setTimeout(() => {
                copyBtn.classList.remove('copied');
                copyBtn.textContent = '';
                copyBtn.appendChild(createSvgIcon('copy'));
            }, 1400);
        });

        numInline.appendChild(numEl);
        numInline.appendChild(copyBtn);
        numRow.appendChild(numInline);

        // Row 3: Account Holder Name + Fee Pill
        const footer = document.createElement('div');
        footer.className = 'acct-footer';

        const holderEl = document.createElement('div');
        holderEl.className = 'acct-holder';
        holderEl.textContent = acc.name;

        const feePill = document.createElement('span');
        feePill.className = 'acct-fee-pill';
        feePill.textContent = acc.fee;

        footer.appendChild(holderEl);
        footer.appendChild(feePill);

        card.appendChild(top);
        card.appendChild(numRow);
        card.appendChild(footer);
        return card;
    }

    /**
     * Strict display rules (max 2 accounts shown):
     * - Original provider names preserved for PayVessel & Topify; ONLY Aella displays customer name without "BRYT Pay".
     * - If Aella exists: Aella MFB (#1 Primary) + PalmPay/Moniepoint (#2). 9PSB hidden silently if user has PalmPay/Moniepoint.
     * - If Aella does NOT exist: PalmPay/Moniepoint (#1) + 9PSB (#2).
     */
    function selectAccountsToDisplay(profile) {
        const legacyTopifyName = profile.virtual_account_name || profile.full_name || 'BRYT Pay User';
        const accounts = [];
        const hasAella = Boolean(profile.aella_account_number);

        // 1. Aella MFB (Primary when present — customer name only on card)
        if (hasAella) {
            const cleanName = stripAellaPrefix(profile.aella_account_name, profile.full_name);
            const rawBankName = String(profile.aella_account_name || `BRYT Pay ${cleanName}`).replace(/\s+/g, ' ').trim();
            accounts.push({
                bank: 'Aella Microfinance Bank',
                acc: String(profile.aella_account_number).trim(),
                name: cleanName,
                shareName: rawBankName,
                fee: '1.5% • Capped at ₦500',
                primary: true,
                badge: 'Primary'
            });
        }

        // 2. Existing PalmPay / Moniepoint (Original names preserved)
        if (profile.palmpay_account_number) {
            accounts.push({
                bank: 'PalmPay',
                acc: String(profile.palmpay_account_number).trim(),
                name: legacyTopifyName,
                shareName: legacyTopifyName,
                fee: 'Fee: 1.5%',
                primary: false,
                badge: hasAella ? 'Secondary' : 'Active'
            });
        } else if (profile.payvessel_palmpay_account_number) {
            accounts.push({
                bank: 'PalmPay',
                acc: String(profile.payvessel_palmpay_account_number).trim(),
                name: 'BRYT Pay (Nexpay)',
                shareName: 'BRYT Pay (Nexpay)',
                fee: 'Fee: 1.5%',
                primary: false,
                badge: hasAella ? 'Secondary' : 'Active'
            });
        } else if (profile.moniepoint_account_number) {
            accounts.push({
                bank: 'Moniepoint',
                acc: String(profile.moniepoint_account_number).trim(),
                name: legacyTopifyName,
                shareName: legacyTopifyName,
                fee: 'Fee: 1.5%',
                primary: false,
                badge: hasAella ? 'Secondary' : 'Active'
            });
        }

        // 3. Default Signup 9PSB (Original name preserved; hidden silently once 2 accounts exist)
        if (profile.psb9_account_number && accounts.length < 2) {
            accounts.push({
                bank: '9Payment Service Bank (9PSB)',
                acc: String(profile.psb9_account_number).trim(),
                name: 'PAYVESSEL/BRYT Pay',
                shareName: 'PAYVESSEL/BRYT Pay',
                fee: 'Flat ₦50',
                primary: false,
                badge: accounts.length === 0 ? 'Default' : 'Secondary'
            });
        }

        return accounts.slice(0, 2);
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
        setTimeout(() => toast.classList.remove('show'), 3800);
    };

    window.copyTextToClipboard = function (text, successMsg) {
        if (!text) return;
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(() => {
                window.showToast(successMsg, 'success');
            });
        } else {
            const temp = document.createElement('textarea');
            temp.value = text;
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            document.body.removeChild(temp);
            window.showToast(successMsg, 'success');
        }
    };

    window.copyVirtualAccount = function (accNo) {
        const clean = String(accNo || '').trim();
        if (!clean || clean === '0000000000') return;
        window.copyTextToClipboard(clean, `Copied ${clean} to clipboard!`);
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

            const displayAccounts = profile ? selectAccountsToDisplay(profile) : [];

            if (profile && displayAccounts.length > 0) {
                cachedFullName = (profile.full_name || profile.virtual_account_name || '').trim();
                const vaContainer = document.getElementById('virtual-accounts-container');

                if (vaContainer) {
                    vaContainer.textContent = '';
                    displayAccounts.forEach((acc) => {
                        vaContainer.appendChild(buildCompactAccountCard(acc));
                    });
                }

                const hasAella = Boolean(profile.aella_account_number);
                const hasLegacyKyc = Boolean(
                    profile.palmpay_account_number ||
                    profile.payvessel_palmpay_account_number ||
                    profile.moniepoint_account_number
                );
                const inlineUpgradeBox = document.getElementById('inline-upgrade-box');

                if (inlineUpgradeBox) {
                    if (hasAella) {
                        inlineUpgradeBox.style.display = 'none';
                    } else {
                        inlineUpgradeBox.style.display = 'flex';
                        if (hasLegacyKyc) {
                            if (upgradeTitle) upgradeTitle.textContent = 'Get Aella MFB Account';
                            if (upgradeDesc) upgradeDesc.textContent = 'Recommended • 1.5% fee capped at ₦500';
                            if (btnUpgradeKycInline) btnUpgradeKycInline.textContent = 'Generate';
                        } else {
                            if (upgradeTitle) upgradeTitle.textContent = 'Unlock Unlimited Account';
                            if (upgradeDesc) upgradeDesc.textContent = 'Verify BVN for Aella MFB (cap ₦500)';
                            if (btnUpgradeKycInline) btnUpgradeKycInline.textContent = 'Verify';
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
            const originalText = btnTriggerBasic.textContent;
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
                btnTriggerBasic.textContent = originalText;
            } finally {
                isProvisioning = false;
            }
        };
    }

    if (btnUpgradeKycInline) {
        btnUpgradeKycInline.onclick = () => {
            lockProfileNameFields(cachedFullName);
            if (kycModal) kycModal.style.display = 'flex';
        };
    }

    const modalCloseBtn = document.getElementById('modal-close');
    if (modalCloseBtn) {
        modalCloseBtn.onclick = () => {
            if (!isProvisioning && kycModal) kycModal.style.display = 'none';
        };
    }
    if (kycModal) {
        kycModal.addEventListener('click', (e) => {
            if (e.target === kycModal && !isProvisioning) kycModal.style.display = 'none';
        });
    }

    if (kycForm) {
        kycForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isProvisioning) return;
            if (modalError) modalError.style.display = 'none';

            // Always derive submitted names from the locked profile full_name
            const lockedName = lockProfileNameFields(cachedFullName);
            if (!lockedName.valid) return;

            const { firstName, lastName } = lockedName;
            const bvn = (bvnInput ? bvnInput.value : '').replace(/\D/g, '').trim();
            const dob = (dobInput ? dobInput.value : '').trim();
            const gender = (genderInput ? genderInput.value : '').trim();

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