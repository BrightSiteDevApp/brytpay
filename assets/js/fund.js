document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session }, error: sessionErr } = await window.db.auth.getSession();
    if (!session || sessionErr) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    const stateLoading = document.getElementById('state-loading');
    const stateActive = document.getElementById('state-active');
    const stateUnregistered = document.getElementById('state-unregistered');
    const btnTriggerBasic = document.getElementById('btn-trigger-basic');

    const upgradeTitle = document.getElementById('upgrade-title');
    const upgradeDesc = document.getElementById('upgrade-desc');
    const btnUpgradeKycInline = document.getElementById('btn-upgrade-kyc-inline');

    let isProvisioning = false;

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
            svg.setAttribute('width', '15'); svg.setAttribute('height', '15'); svg.setAttribute('stroke-width', '2.2');
            ['M3 21h18', 'M3 10h18', 'M5 6l7-3 7 3', 'M4 10v11', 'M20 10v11', 'M8 14v3', 'M12 14v3', 'M16 14v3'].forEach((d) => {
                const p = document.createElementNS(svgNS, 'path'); p.setAttribute('d', d); svg.appendChild(p);
            });
        } else if (type === 'copy') {
            svg.setAttribute('width', '15'); svg.setAttribute('height', '15'); svg.setAttribute('stroke-width', '2.3');
            const rect = document.createElementNS(svgNS, 'rect');
            rect.setAttribute('x', '9'); rect.setAttribute('y', '9'); rect.setAttribute('width', '13'); rect.setAttribute('height', '13'); rect.setAttribute('rx', '2'); rect.setAttribute('ry', '2');
            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');
            svg.append(rect, path);
        } else if (type === 'check') {
            svg.setAttribute('width', '15'); svg.setAttribute('height', '15'); svg.setAttribute('stroke-width', '2.8');
            const poly = document.createElementNS(svgNS, 'polyline'); poly.setAttribute('points', '20 6 9 17 4 12'); svg.appendChild(poly);
        } else if (type === 'share') {
            svg.setAttribute('width', '13'); svg.setAttribute('height', '13'); svg.setAttribute('stroke-width', '2.3');
            [{ cx: '18', cy: '5', r: '3' }, { cx: '6', cy: '12', r: '3' }, { cx: '18', cy: '19', r: '3' }].forEach((c) => {
                const circle = document.createElementNS(svgNS, 'circle');
                circle.setAttribute('cx', c.cx); circle.setAttribute('cy', c.cy); circle.setAttribute('r', c.r); svg.appendChild(circle);
            });
            [['8.59', '13.51', '15.42', '17.49'], ['15.41', '6.51', '8.59', '10.49']].forEach(([x1, y1, x2, y2]) => {
                const line = document.createElementNS(svgNS, 'line');
                line.setAttribute('x1', x1); line.setAttribute('y1', y1); line.setAttribute('x2', x2); line.setAttribute('y2', y2); svg.appendChild(line);
            });
        }
        return svg;
    }

    async function shareAccountDetails(acc) {
        const text = `Bank: ${acc.bank}\nAccount Number: ${acc.acc}\nAccount Name: ${acc.shareName || acc.name}`;
        if (navigator.share) {
            try { await navigator.share({ title: 'My BRYT Pay Account Details', text }); return; }
            catch (err) { if (err && err.name === 'AbortError') return; }
        }
        window.copyTextToClipboard(text, 'Account details copied to share!');
    }

    function buildCompactAccountCard(acc) {
        const card = document.createElement('div');
        card.className = `acct-card ${acc.primary ? 'acct-card--primary' : 'acct-card--secondary'}`;

        const top = document.createElement('div'); top.className = 'acct-top';
        const bankGroup = document.createElement('div'); bankGroup.className = 'acct-bank-group';
        const iconWrap = document.createElement('div'); iconWrap.className = 'acct-bank-icon'; iconWrap.appendChild(createSvgIcon('bank'));
        const bankNameEl = document.createElement('div'); bankNameEl.className = 'acct-bank-name'; bankNameEl.textContent = acc.bank;
        bankGroup.append(iconWrap, bankNameEl);

        const topRight = document.createElement('div'); topRight.className = 'acct-top-right';
        if (acc.badge) {
            const badgeEl = document.createElement('span'); badgeEl.className = 'acct-badge'; badgeEl.textContent = acc.badge; topRight.appendChild(badgeEl);
        }
        const shareBtn = document.createElement('button');
        shareBtn.type = 'button'; shareBtn.className = 'btn-icon-share'; shareBtn.setAttribute('aria-label', 'Share account details');
        shareBtn.appendChild(createSvgIcon('share'));
        shareBtn.addEventListener('click', () => shareAccountDetails(acc));
        topRight.appendChild(shareBtn);
        top.append(bankGroup, topRight);

        const numRow = document.createElement('div'); numRow.className = 'acct-num-row';
        const numInline = document.createElement('div'); numInline.className = 'acct-num-inline';
        const numEl = document.createElement('span'); numEl.className = 'acct-number'; numEl.textContent = acc.acc;

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button'; copyBtn.className = 'btn-inline-copy'; copyBtn.setAttribute('aria-label', `Copy ${acc.bank} account number`);
        copyBtn.appendChild(createSvgIcon('copy'));
        copyBtn.addEventListener('click', () => {
            window.copyVirtualAccount(acc.acc);
            copyBtn.classList.add('copied');
            copyBtn.textContent = ''; copyBtn.appendChild(createSvgIcon('check'));
            setTimeout(() => {
                copyBtn.classList.remove('copied');
                copyBtn.textContent = ''; copyBtn.appendChild(createSvgIcon('copy'));
            }, 1400);
        });
        numInline.append(numEl, copyBtn);
        numRow.appendChild(numInline);

        const footer = document.createElement('div'); footer.className = 'acct-footer';
        const holderEl = document.createElement('div'); holderEl.className = 'acct-holder'; holderEl.textContent = acc.name;
        const feePill = document.createElement('span'); feePill.className = 'acct-fee-pill'; feePill.textContent = acc.fee;
        footer.append(holderEl, feePill);

        card.append(top, numRow, footer);
        return card;
    }

    function selectAccountsToDisplay(profile) {
        const legacyTopifyName = profile.virtual_account_name || profile.full_name || 'BRYT Pay User';
        const accounts = [];
        const hasAella = Boolean(profile.aella_account_number);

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
            const poly = document.createElementNS(svgNS, 'polyline'); poly.setAttribute('points', '20 6 9 17 4 12'); svg.appendChild(poly);
        } else {
            const l1 = document.createElementNS(svgNS, 'line'); l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line'); l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.append(l1, l2);
        }
        iconWrap.appendChild(svg);
        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3800);
    };

    window.copyTextToClipboard = function (text, successMsg) {
        if (!text) return;
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(() => window.showToast(successMsg, 'success'));
        } else {
            const temp = document.createElement('textarea');
            temp.value = text; document.body.appendChild(temp);
            temp.select(); document.execCommand('copy'); document.body.removeChild(temp);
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
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'wallets', filter: `user_id=eq.${user.id}` }, (payload) => {
            if (payload.new && typeof payload.new.balance !== 'undefined') {
                renderBalance(payload.new.balance);
                window.showToast('Wallet balance updated!', 'success');
            }
        })
        .subscribe();

    window.addEventListener('beforeunload', () => {
        try { window.db.removeChannel(balanceChannel); } catch (_) {}
    });

    async function loadWalletBalance(userId) {
        const balanceEl = document.getElementById('user-balance');
        try {
            const { data: wallet } = await window.db.from('wallets').select('balance').eq('user_id', userId).maybeSingle();
            if (wallet && wallet.balance !== null && wallet.balance !== undefined) renderBalance(wallet.balance);
        } catch (_) {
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
                .select('full_name, kyc_tier, psb9_account_number, palmpay_account_number, payvessel_palmpay_account_number, moniepoint_account_number, virtual_account_name, aella_account_number, aella_account_name')
                .eq('id', userId)
                .single();

            if (stateLoading) stateLoading.style.display = 'none';
            const displayAccounts = profile ? selectAccountsToDisplay(profile) : [];

            if (profile && displayAccounts.length > 0) {
                const vaContainer = document.getElementById('virtual-accounts-container');
                if (vaContainer) {
                    vaContainer.textContent = '';
                    displayAccounts.forEach((acc) => vaContainer.appendChild(buildCompactAccountCard(acc)));
                }

                const hasAella = Boolean(profile.aella_account_number);
                const inlineUpgradeBox = document.getElementById('inline-upgrade-box');

                if (inlineUpgradeBox) {
                    if (hasAella) {
                        inlineUpgradeBox.style.display = 'none';
                    } else {
                        inlineUpgradeBox.style.display = 'flex';
                        if (upgradeTitle) upgradeTitle.textContent = 'Get Aella MFB Account';
                        if (upgradeDesc) upgradeDesc.textContent = 'Verify BVN in KYC Page • 1.5% capped at ₦500';
                        if (btnUpgradeKycInline) btnUpgradeKycInline.textContent = 'Verify';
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

    if (btnTriggerBasic) {
        btnTriggerBasic.onclick = async () => {
            if (isProvisioning) return;
            isProvisioning = true;
            btnTriggerBasic.disabled = true;
            const originalText = btnTriggerBasic.textContent;
            btnTriggerBasic.textContent = 'Generating...';

            try {
                const { data, error } = await window.db.functions.invoke('reserve-virtual-account', {
                    body: { action: 'reserve_basic' }
                });
                if (error || !data?.success) throw new Error(data?.error || error?.message || 'Failed to generate account.');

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
});