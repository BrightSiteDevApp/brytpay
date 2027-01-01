document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) return window.location.href = '/auth/login.html';

    const user = session.user;
    const urlParams = new URLSearchParams(window.location.search);
    const txId = (urlParams.get('id') || '').trim();

    if (!txId) {
        alert('Transaction ID is missing.');
        window.location.href = '/dashboard/history/index.html';
        return;
    }

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        if (referrer.includes('/dashboard/orders/')) {
            backBtn.href = '/dashboard/orders/index.html';
        } else if (referrer.includes('/dashboard/') && !referrer.includes('/history/') && !referrer.includes('/orders/')) {
            backBtn.href = '/dashboard/index.html';
        } else {
            backBtn.href = '/dashboard/history/index.html';
        }
    }

    const recDate = document.getElementById('rec-date');
    const recAmount = document.getElementById('rec-amount');
    const recStatus = document.getElementById('rec-status');
    const receiptDetailsList = document.getElementById('receipt-details-list');
    const recTimestamp = document.getElementById('rec-timestamp');
    const providerLogo = document.getElementById('receipt-provider-logo');
    const pinContainer = document.getElementById('pin-container');
    const pinDisplay = document.getElementById('pin-display');

    const actionContainer = document.getElementById('smart-action-container');
    const downloadPdfBtn = document.getElementById('download-pdf-btn');
    const downloadImgBtn = document.getElementById('download-img-btn');

    const DISCO_FULL_NAMES = {
        IKEDC: 'Ikeja Electricity (IKEDC)',
        EKEDC: 'Eko Electricity (EKEDC)',
        AEDC: 'Abuja Electricity (AEDC)',
        IBEDC: 'Ibadan Electricity (IBEDC)',
        EEDC: 'Enugu Electricity (EEDC)',
        PHED: 'Port Harcourt Electricity (PHED)',
        BEDC: 'Benin Electricity (BEDC)',
        KAEDCO: 'Kaduna Electricity (KAEDCO)',
        KEDCO: 'Kano Electricity (KEDCO)',
        JED: 'Jos Electricity (JED)',
        YEDC: 'Yola Electricity (YEDC)',
        APLEMD: 'Aba Power Electricity (APLEMD)'
    };

    const LEGACY_DATA_PLANS = {
        '46': '1GB SME (30 Days)', '48': '2GB SME (30 Days)', '49': '3GB SME (30 Days)', '50': '5GB SME (30 Days)',
        '44': '500MB Data Share (30 Days)', '71': '2GB Gifting (7 Days)',
        '69': '1.5GB Gifting (1 Day)', '15': '1GB Gifting (7 Days)', '17': '2GB Gifting (30 Days)',
        '18': '3GB Gifting (30 Days)', '52': '5GB Gifting (7 Days)', '21': '10GB Gifting (30 Days)',
        '84': '1GB (1 Day)', '35': '500MB CG (30 Days)', '36': '1GB CG (30 Days)',
        '40': '2GB CG (30 Days)', '37': '3GB CG (30 Days)', '38': '5GB CG (30 Days)', '39': '10GB CG (30 Days)',
        '91': '500MB (30 Days)', '92': '1GB (30 Days)'
    };

    const escapeHtml = (val) => String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const formatNaira = (val) => `₦${parseFloat(val || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const cleanStr = (str) => {
        if (!str) return '';
        return str.replace(/vtpass/gi, '')
            .replace(/cheapdatahub/gi, '')
            .replace(/inlomax/gi, '')
            .replace(/external_checkout/gi, '')
            .replace(/[:\-_]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toUpperCase();
    };

    const isInternalVendor = (val) => {
        const up = String(val || '').toUpperCase();
        return !up || up === 'SELF' || up.includes('CHEAPDATAHUB') || up.includes('VTPASS') || up.includes('INLOMAX');
    };

    const formatRef = (ref) => {
        if (!ref) return 'N/A';
        if (ref.length > 20) return `${ref.substring(0, 8)}...${ref.substring(ref.length - 8)}`;
        return ref;
    };

    const isCreditTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || tx.recipient || '').toLowerCase();
        const t = (tx.type || '').toLowerCase();
        const isMetadataCredit = tx.metadata && tx.metadata.transaction_type === 'credit';
        return isMetadataCredit || t === 'credit' || s.includes('fund') || s.includes('deposit') || s.includes('topup') || p.includes('paystack') || p.includes('flutterwave') || p.includes('payvessel') || p.includes('topup');
    };

    const isA2cTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return Boolean(tx.metadata && tx.metadata.a2c) || ref.startsWith('BRYT_A2C_') || s.includes('airtime to cash');
    };

    const isCivilDocTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return (
            ref.startsWith('DOC_') ||
            p.includes('bryt documents') ||
            s.includes('birth certificate') ||
            s.includes('state of origin')
        );
    };

    const isElectricityTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const t = (tx.type || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return ref.startsWith('BRYT_ELC_') || s.includes('electric') || t.includes('electric');
    };

    const isCableTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();
        return (
            ref.startsWith('BRYT_TV_') ||
            /\btv\b/.test(s) ||
            s.includes('dstv') || s.includes('gotv') || s.includes('startimes') || s.includes('showmax') ||
            p.includes('dstv') || p.includes('gotv') || p.includes('startimes') || p.includes('showmax')
        );
    };

    const parseMoneyFromMatch = (match) => {
        if (!match || !match[1]) return null;
        const num = parseFloat(String(match[1]).replace(/,/g, ''));
        return Number.isFinite(num) && num >= 0 ? num : null;
    };

    const parseDataPlanFromNotes = (tx) => {
        const notes = String(tx.admin_notes || '');
        const inlMatch = notes.match(/Inlomax Data \[[^\]]+\]:\s*([^|]+)/i);
        if (inlMatch && inlMatch[1]) {
            return inlMatch[1].trim();
        }
        const legacyMatch = notes.match(/Plan ID:\s*(\d+)/i);
        if (legacyMatch && Object.hasOwn(LEGACY_DATA_PLANS, legacyMatch[1])) {
            return LEGACY_DATA_PLANS[legacyMatch[1]];
        }
        return null;
    };

    const parseAirtimeValueFromNotes = (tx) => {
        const notes = String(tx.admin_notes || '');
        const match = notes.match(/(?:Inlomax Airtime|Airtime Delivered):\s*₦?([\d,]+(?:\.\d+)?)/i);
        const parsed = parseMoneyFromMatch(match);
        if (parsed !== null && parsed > 0) return parsed;
        const fallback = parseFloat(tx.amount || 0);
        return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
    };

    const parseCablePackageFromNotes = (tx) => {
        const notes = String(tx.admin_notes || '');
        const match = notes.match(/Inlomax Cable \[[^\]]+\]:\s*([^|]+)/i);
        if (match && match[1]) return match[1].trim();
        return null;
    };

    const parseElectricityFromNotes = (tx) => {
        const notes = String(tx.admin_notes || '');
        const tokenMatch = notes.match(/Token:\s*([^|]+)/i);
        const typeMatch = notes.match(/\((Prepaid|Postpaid)\)/i);
        const unitsMatch = notes.match(/Units:\s*₦?([\d,]+(?:\.\d+)?)/i);
        const feeMatch = notes.match(/Fee:\s*₦?([\d,]+(?:\.\d+)?)/i);

        return {
            token: tokenMatch && tokenMatch[1] ? tokenMatch[1].trim() : null,
            meterType: typeMatch && typeMatch[1] ? typeMatch[1].trim() : null,
            unitsAmount: parseMoneyFromMatch(unitsMatch),
            serviceFee: parseMoneyFromMatch(feeMatch)
        };
    };

    const copyText = async (text) => {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return;
        }
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.prepend(textArea);
        textArea.select();
        document.execCommand('copy');
        textArea.remove();
    };

    const getLogoPath = (tx) => {
        const raw = `${tx.type || ''} ${tx.service_type || ''} ${tx.recipient || ''} ${tx.provider || ''} ${tx.admin_notes || ''} ${tx.reference || ''}`.toLowerCase();

        if (isElectricityTx(tx)) return 'brytpay-logo.png';
        if (isCivilDocTx(tx)) return 'brytpay-logo1.png';
        if (isA2cTx(tx)) return raw.includes('airtel') ? 'airtel-logo.png' : 'mtn-logo.png';
        if (raw.includes('cbt')) return 'brytcbtsim-logo.png';
        if (raw.includes('dgm')) return 'brytdgm-logo.png';
        if (isCreditTx(tx)) return 'brytpay-logo.png';
        if (raw.includes('mtn')) return 'mtn-logo.png';
        if (raw.includes('airtel')) return 'airtel-logo.png';
        if (raw.includes('glo')) return 'glo-logo.png';
        if (raw.includes('9mobile') || raw.includes('etisalat')) return '9mob-logo.png';
        if (raw.includes('dstv')) return 'dstv-logo.png';
        if (raw.includes('gotv')) return 'gotv-logo.png';
        if (raw.includes('startimes')) return 'startimes-logo.png';
        if (raw.includes('showmax')) return 'showmax-logo.png';
        if (raw.includes('waec')) return 'waec-logo.png';
        if (raw.includes('neco')) return 'neco-logo.png';
        if (raw.includes('nabteb')) return 'nabteb-logo.png';
        if (raw.includes('nbais')) return 'nbais-logo.png';
        if (raw.includes('examinify')) return 'examinify-logo.png';
        if (raw.includes('jmb_') || raw.includes('jmb-') || raw.includes('jamb') || raw.includes('admission') || raw.includes('result') || raw.includes('profile code')) return 'jamb-logo.png';
        if (raw.includes('nin_') || raw.includes('nin') || raw.includes('slip')) return 'nimc-logo.png';
        if (raw.includes('bank_transfer') || raw.includes('transfer')) return 'brytpay-logo.png';

        return 'brytpay-logo.png';
    };

    async function fetchTransaction() {
        const { data, error } = await window.db
            .from('transactions')
            .select('*')
            .eq('id', txId)
            .eq('user_id', user.id)
            .single();

        if (error || !data) return window.location.href = '/dashboard/history/index.html';

        const txDate = new Date(data.created_at);
        recDate.textContent = txDate.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        recAmount.textContent = formatNaira(data.amount);
        recTimestamp.textContent = `Downloaded: ${new Date().toLocaleString('en-NG')}`;

        const st = (data.status || '').toLowerCase();
        const isSuccessful = ['successful', 'completed', 'processed'].includes(st);

        if (['successful', 'completed', 'processed', 'refunded'].includes(st)) {
            recStatus.textContent = st === 'refunded' ? 'REFUNDED' : 'SUCCESSFUL';
            recStatus.style.background = 'rgba(34, 197, 94, 0.1)';
            recStatus.style.color = '#16a34a';
        } else if (['pending', 'processing'].includes(st)) {
            recStatus.textContent = 'PROCESSING';
            recStatus.style.background = 'rgba(234, 179, 8, 0.1)';
            recStatus.style.color = '#ca8a04';
        } else {
            recStatus.textContent = 'FAILED';
            recStatus.style.background = 'rgba(239, 68, 68, 0.1)';
            recStatus.style.color = '#dc2626';
        }

        providerLogo.src = `../../assets/img/${getLogoPath(data)}`;

        let displayService = '';
        let displayProvider = '';
        let displayRecipient = '';
        let recipientLabel = 'Recipient';
        let extraRowsHtml = '';

        let trackUrl = null;
        let trackText = '';

        const txType = (data.type || '').toLowerCase();
        const rawService = (data.service_type || '').toLowerCase();
        const rawProvider = (data.provider || '').toLowerCase();
        const ref = (data.reference || data.external_reference || '').toUpperCase();
        const sharedRef = encodeURIComponent(data.reference || data.external_reference || '');

        if (pinContainer) pinContainer.style.display = 'none';

        if (isA2cTx(data)) {
            const net = (data.metadata?.network || data.provider || data.network_or_operator || 'MTN').toString().toUpperCase();
            const airtimeSent = Number(data.metadata?.airtime_amount || 0);
            const ratePct = Number(data.metadata?.customer_rate || 0);

            displayService = `${net} AIRTIME TO CASH`;
            displayProvider = net;
            recipientLabel = 'Phone Number';
            displayRecipient = data.recipient || data.metadata?.phone || 'N/A';

            if (airtimeSent > 0) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Airtime Converted</div><div class="receipt-value">${escapeHtml(formatNaira(airtimeSent))}</div></div>`;
            }
            if (ratePct > 0) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Payout Rate</div><div class="receipt-value">${escapeHtml(ratePct)}%</div></div>`;
            }
        } else if (isCreditTx(data)) {
            displayService = 'WALLET FUNDING';
            displayProvider = 'FUNDING GATEWAY';
            displayRecipient = user.email || 'Your Wallet';
        } else if (isCivilDocTx(data)) {
            displayService = (data.service_type || 'OFFICIAL DOCUMENT').toUpperCase();
            displayProvider = 'BRYT PAY DOCUMENTS DESK';
            displayRecipient = data.recipient || 'Applicant';
            trackUrl = `/dashboard/documents/order-details.html?ref=${sharedRef}`;
            trackText = 'View Document Order →';
        } else if (isElectricityTx(data)) {
            const discoCode = (data.service_type || '').replace(/electricity/gi, '').trim().toUpperCase();
            const fullDisco = Object.hasOwn(DISCO_FULL_NAMES, discoCode) ? DISCO_FULL_NAMES[discoCode] : (discoCode || 'ELECTRICITY DISCO');
            const elec = parseElectricityFromNotes(data);

            displayService = discoCode ? `${discoCode} ELECTRICITY` : 'ELECTRICITY BILL';
            displayProvider = fullDisco;
            recipientLabel = 'Meter Number';
            displayRecipient = data.recipient || 'N/A';

            if (elec.meterType) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Meter Type</div><div class="receipt-value">${escapeHtml(elec.meterType.toUpperCase())}</div></div>`;
            }
            if (elec.unitsAmount !== null) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Units Amount</div><div class="receipt-value">${escapeHtml(formatNaira(elec.unitsAmount))}</div></div>`;
            }
            if (elec.serviceFee !== null && elec.serviceFee > 0) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Service Charge</div><div class="receipt-value">${escapeHtml(formatNaira(elec.serviceFee))}</div></div>`;
            }

            if (elec.token && pinContainer && pinDisplay) {
                const pinTitleEl = pinContainer.querySelector('.pin-title');
                if (pinTitleEl) pinTitleEl.textContent = 'Prepaid Electricity Token';
                pinDisplay.innerHTML = `
                    <div style="font-size: 0.95rem; letter-spacing: 1.2px; margin-bottom: 6px;">${escapeHtml(elec.token)}</div>
                    <button type="button" id="copy-token-btn" style="background: var(--bryt-primary); color: #ffffff; border: none; border-radius: 8px; padding: 6px 12px; font-size: 0.65rem; font-weight: 800; cursor: pointer;">Copy Token</button>
                `;
                pinContainer.style.display = 'block';

                const copyTokenBtn = document.getElementById('copy-token-btn');
                if (copyTokenBtn) {
                    copyTokenBtn.addEventListener('click', async () => {
                        try {
                            await copyText(elec.token);
                            copyTokenBtn.textContent = 'Copied!';
                            setTimeout(() => { copyTokenBtn.textContent = 'Copy Token'; }, 2000);
                        } catch (_) {}
                    });
                }
            }
        } else if (isCableTx(data)) {
            let tvBrand = (data.service_type || '').replace(/tv/gi, '').trim().toUpperCase();
            if (isInternalVendor(tvBrand)) {
                const cleanProv = cleanStr(data.provider);
                tvBrand = !isInternalVendor(cleanProv) ? cleanProv : 'CABLE TV';
            }
            const cablePkg = parseCablePackageFromNotes(data);

            displayService = `${tvBrand} SUBSCRIPTION`;
            displayProvider = tvBrand;
            recipientLabel = tvBrand === 'SHOWMAX' ? 'Phone Number' : 'Smartcard / IUC';
            displayRecipient = data.recipient || 'N/A';

            if (cablePkg) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Package</div><div class="receipt-value">${escapeHtml(cablePkg)}</div></div>`;
            }
        } else if (ref.startsWith('JMB_') || ref.startsWith('JMB-') || txType === 'jamb_order' || rawService.includes('jamb') || rawService.includes('admission') || rawService.includes('result') || rawService.includes('profile code')) {
            displayService = data.service_type || 'JAMB SERVICE';
            displayProvider = 'BRYT PAY JAMB DESK';
            displayRecipient = 'JAMB Candidate';
            trackUrl = `/dashboard/jamb/order-details.html?ref=${sharedRef}`;
            trackText = 'View JAMB Details →';
        } else if (ref.startsWith('NIN_') || txType === 'nin_order' || rawService.includes('nin') || rawService.includes('slip')) {
            displayService = data.service_type || 'NIN SERVICE';
            displayProvider = 'BRYT PAY NIN DESK';
            displayRecipient = 'NIN Holder';
            trackUrl = `/dashboard/nin/order-details.html?ref=${sharedRef}`;
            trackText = 'View NIN Details →';
        } else if (
            rawService.includes('education') ||
            rawService.includes('waec') ||
            rawService.includes('neco') ||
            rawService.includes('nabteb') ||
            rawService.includes('nbais') ||
            rawService.includes('examinify') ||
            rawProvider.includes('nbais') ||
            rawProvider.includes('examinify') ||
            txType.includes('education') ||
            rawService.includes('certificate')
        ) {
            const cleanProv = cleanStr(data.provider);
            displayService = rawService.includes('certificate')
                ? (cleanStr(data.service_type) || 'EXAM CERTIFICATE')
                : (!isInternalVendor(cleanProv) ? cleanProv : (cleanStr(data.service_type) || 'EXAM SERVICE'));
            displayProvider = 'BRYT PAY EXAMS';
            displayRecipient = data.recipient || 'N/A';

            if (rawService.includes('certificate')) {
                trackUrl = `/dashboard/exam-certs/order-details.html?ref=${sharedRef}`;
                trackText = 'View Certificate →';
            } else if (isSuccessful) {
                trackUrl = `/dashboard/education/order-details.html?id=${encodeURIComponent(data.id)}`;
                trackText = rawProvider.includes('examinify') ? 'View Full Token →' : 'View Full PIN →';
            }
        } else if (rawService.includes('data') || txType.includes('data')) {
            let net = rawService.replace(/data/gi, '').replace(/-/g, ' ').trim().toUpperCase();
            if (isInternalVendor(net)) net = cleanStr(data.network_or_operator);
            if (isInternalVendor(net)) net = cleanStr(data.provider);
            const dataPlanLabel = parseDataPlanFromNotes(data);

            displayService = !isInternalVendor(net) ? `${net} DATA BUNDLE` : 'DATA BUNDLE';
            displayProvider = !isInternalVendor(net) ? net : 'BRYT PAY';
            recipientLabel = 'Phone Number';
            displayRecipient = data.recipient || 'N/A';

            if (dataPlanLabel) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Data Plan</div><div class="receipt-value">${escapeHtml(dataPlanLabel)}</div></div>`;
            }
        } else if (rawService.includes('airtime') || txType.includes('airtime')) {
            let net = rawService.replace(/airtime/gi, '').trim().toUpperCase();
            if (isInternalVendor(net)) net = cleanStr(data.network_or_operator);
            if (isInternalVendor(net)) net = cleanStr(data.provider);
            const airtimeValue = parseAirtimeValueFromNotes(data);
            const paidAmt = parseFloat(data.amount || 0);

            displayService = !isInternalVendor(net) ? `${net} AIRTIME TOP-UP` : 'AIRTIME TOP-UP';
            displayProvider = !isInternalVendor(net) ? net : 'BRYT PAY';
            recipientLabel = 'Phone Number';
            displayRecipient = data.recipient || 'N/A';

            if (airtimeValue !== null) {
                extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Airtime Value</div><div class="receipt-value">${escapeHtml(formatNaira(airtimeValue))}</div></div>`;
                if (airtimeValue > paidAmt + 0.005) {
                    extraRowsHtml += `<div class="receipt-row"><div class="receipt-key">Discount Saved</div><div class="receipt-value" style="color: #16a34a;">-${escapeHtml(formatNaira(airtimeValue - paidAmt))}</div></div>`;
                }
            }
        } else if (rawService === 'bank_transfer') {
            displayService = 'EXTERNAL BANK TRANSFER';
            displayProvider = data.provider || 'BANK NETWORK';
            displayRecipient = data.recipient;

            const totalAmount = parseFloat(data.amount);
            const feeAmount = totalAmount < 10050 ? 50 : 100;
            const sentAmount = totalAmount - feeAmount;

            extraRowsHtml += `
                <div class="receipt-row"><div class="receipt-key">Amount Sent</div><div class="receipt-value">${escapeHtml(formatNaira(sentAmount))}</div></div>
                <div class="receipt-row"><div class="receipt-key">Transaction Fee</div><div class="receipt-value">${escapeHtml(formatNaira(feeAmount))}</div></div>
            `;
        } else {
            displayService = cleanStr(data.service_type) || 'PAYMENT';
            const prov = cleanStr(data.provider);
            displayProvider = !isInternalVendor(prov) ? prov : 'BRYT PAY';
            displayRecipient = data.recipient || 'N/A';
        }

        let rowsHtml = `<div class="receipt-row"><div class="receipt-key">Service Type</div><div class="receipt-value">${escapeHtml(displayService)}</div></div>`;
        rowsHtml += extraRowsHtml;
        rowsHtml += `
            <div class="receipt-row"><div class="receipt-key">Provider</div><div class="receipt-value">${escapeHtml(displayProvider)}</div></div>
            <div class="receipt-row"><div class="receipt-key">${escapeHtml(recipientLabel)}</div><div class="receipt-value">${escapeHtml(displayRecipient)}</div></div>
        `;

        const actualRef = data.reference || data.external_reference || 'N/A';

        rowsHtml += `
            <div class="receipt-row" style="align-items: center;">
                <div class="receipt-key" style="margin-top: 2px;">Ref. Number</div>
                <div class="receipt-value" style="display: flex; align-items: center; justify-content: flex-end; gap: 6px;" title="${escapeHtml(actualRef)}">
                    <span>${escapeHtml(formatRef(actualRef))}</span>
                    ${actualRef !== 'N/A' ? `
                    <button id="copy-ref-btn" style="background: transparent; border: none; cursor: pointer; color: #94a3b8; display: flex; align-items: center; justify-content: center; padding: 2px; transition: 0.2s;" title="Copy Reference">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                    ` : ''}
                </div>
            </div>
        `;

        receiptDetailsList.innerHTML = rowsHtml;

        const copyBtn = document.getElementById('copy-ref-btn');
        if (copyBtn) {
            copyBtn.addEventListener('click', async () => {
                try {
                    await copyText(actualRef);
                    const originalHTML = copyBtn.innerHTML;
                    copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1D5ED0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
                    setTimeout(() => { copyBtn.innerHTML = originalHTML; }, 2000);
                } catch (_) {}
            });
        }

        if (actionContainer) {
            if (trackUrl) {
                const btnLink = actionContainer.querySelector('a');
                if (btnLink) {
                    btnLink.href = trackUrl;
                    btnLink.textContent = trackText;
                }
                actionContainer.style.display = 'block';
            } else {
                actionContainer.style.display = 'none';
            }
        }
    }

    await fetchTransaction();

    function prepForRender(element) {
        element.style.setProperty('--card-bg', '#ffffff');
        element.style.setProperty('--bg-color', '#f8fafc');
        element.style.setProperty('--text-main', '#0B1220');
        element.style.setProperty('--border-light', '#e2e8f0');
        element.style.background = '#ffffff';
        element.style.color = '#0B1220';
        const texts = element.querySelectorAll('.receipt-title, .receipt-value, .pin-data');
        texts.forEach(el => { el.style.color = '#0B1220'; });
    }

    function restoreFromRender(element) {
        element.style.removeProperty('--card-bg');
        element.style.removeProperty('--bg-color');
        element.style.removeProperty('--text-main');
        element.style.removeProperty('--border-light');
        element.style.background = '';
        element.style.color = '';
        const texts = element.querySelectorAll('.receipt-title, .receipt-value, .pin-data');
        texts.forEach(el => { el.style.color = ''; });
    }

    function toggleExportButtons(hidden) {
        const copyRefBtn = document.getElementById('copy-ref-btn');
        const copyTokenBtn = document.getElementById('copy-token-btn');
        if (copyRefBtn) copyRefBtn.style.display = hidden ? 'none' : 'flex';
        if (copyTokenBtn) copyTokenBtn.style.display = hidden ? 'none' : 'inline-block';
    }

    function isNativeCapacitor() {
        return Boolean(
            window.Capacitor &&
            typeof window.Capacitor.isNativePlatform === 'function' &&
            window.Capacitor.isNativePlatform()
        );
    }

    async function saveAndShareNative(fileName, base64Data) {
        const Filesystem = window.Capacitor?.Plugins?.Filesystem;
        const Share = window.Capacitor?.Plugins?.Share;

        if (!Filesystem || !Share) {
            throw new Error('Native file sharing plugins are unavailable.');
        }

        const cleanBase64 = base64Data.replace(/\s+/g, '');
        const savedFile = await Filesystem.writeFile({
            path: fileName,
            data: cleanBase64,
            directory: 'CACHE'
        });

        await Share.share({
            title: 'BRYT Pay Receipt',
            files: [savedFile.uri],
            dialogTitle: 'Save or Share Receipt'
        });
    }

    function triggerBlobDownload(blob, fileName) {
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    }

    downloadPdfBtn.addEventListener('click', async () => {
        if (typeof window.html2pdf !== 'function') {
            alert('PDF library did not finish loading. Please refresh the page and try again.');
            return;
        }

        downloadPdfBtn.disabled = true;
        const originalText = downloadPdfBtn.innerHTML;
        downloadPdfBtn.textContent = 'Preparing...';
        toggleExportButtons(true);

        const element = document.getElementById('receipt-content');
        const fileName = `BRYT_Receipt_${txId.substring(0, 8)}.pdf`;
        prepForRender(element);

        const opt = {
            margin: 0.4,
            filename: fileName,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
            jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
        };

        try {
            if (isNativeCapacitor()) {
                const pdfDataUri = await window.html2pdf().set(opt).from(element).outputPdf('datauristring');
                const base64Data = pdfDataUri.split(',')[1];
                if (!base64Data) throw new Error('Could not encode PDF.');
                await saveAndShareNative(fileName, base64Data);
            } else {
                const pdfBlob = await window.html2pdf().set(opt).from(element).outputPdf('blob');
                triggerBlobDownload(pdfBlob, fileName);
            }
        } catch (err) {
            console.error('PDF Export Error:', err);
            alert('Failed to generate PDF receipt. Please try again.');
        } finally {
            restoreFromRender(element);
            toggleExportButtons(false);
            downloadPdfBtn.disabled = false;
            downloadPdfBtn.innerHTML = originalText;
        }
    });

    downloadImgBtn.addEventListener('click', async () => {
        if (typeof window.html2canvas !== 'function') {
            alert('Image library did not finish loading. Please refresh the page and try again.');
            return;
        }

        downloadImgBtn.disabled = true;
        const originalText = downloadImgBtn.innerHTML;
        downloadImgBtn.textContent = 'Preparing...';
        toggleExportButtons(true);

        const element = document.getElementById('receipt-content');
        const fileName = `BRYT_Receipt_${txId.substring(0, 8)}.png`;
        prepForRender(element);

        try {
            const canvas = await window.html2canvas(element, {
                scale: 3,
                useCORS: true,
                backgroundColor: '#ffffff',
                scrollX: 0,
                scrollY: 0
            });

            if (isNativeCapacitor()) {
                const base64Data = canvas.toDataURL('image/png').split(',')[1];
                if (!base64Data) throw new Error('Could not encode image.');
                await saveAndShareNative(fileName, base64Data);
            } else {
                await new Promise((resolve, reject) => {
                    canvas.toBlob((blob) => {
                        if (!blob) return reject(new Error('Could not build image blob.'));
                        triggerBlobDownload(blob, fileName);
                        resolve();
                    }, 'image/png');
                });
            }
        } catch (err) {
            console.error('Image Export Error:', err);
            alert('Failed to generate receipt image. Please try again.');
        } finally {
            restoreFromRender(element);
            toggleExportButtons(false);
            downloadImgBtn.disabled = false;
            downloadImgBtn.innerHTML = originalText;
        }
    });
});