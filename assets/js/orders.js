document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.href = '/auth/login.html'; return; }

    const user = session.user;
    let allTransactions = [];

    const headerCategories = document.getElementById('header-categories');
    const headerList = document.getElementById('header-list');
    const categoriesView = document.getElementById('categories-view');
    const listView = document.getElementById('orders-list-view');

    const btnBack = document.getElementById('btn-back-categories');
    const listTitle = document.getElementById('dynamic-list-title');
    const listContainer = document.getElementById('dynamic-tx-container');

    const LEGACY_DATA_PLANS = {
        '46': '1GB', '48': '2GB', '49': '3GB', '50': '5GB',
        '44': '500MB', '71': '2GB',
        '69': '1.5GB', '15': '1GB', '17': '2GB', '18': '3GB', '52': '5GB', '21': '10GB',
        '84': '1GB', '35': '500MB', '36': '1GB', '40': '2GB', '37': '3GB', '38': '5GB', '39': '10GB',
        '91': '500MB', '92': '1GB'
    };

    const escapeHtml = (val) => String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const formatCurrency = (amount) => parseFloat(amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const isCreditTx = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || tx.recipient || '').toLowerCase();
        const t = (tx.type || '').toLowerCase();
        const isMetadataCredit = tx.metadata && tx.metadata.transaction_type === 'credit';
        return isMetadataCredit || t === 'credit' || s.includes('fund') || s.includes('deposit') || p.includes('paystack') || p.includes('flutterwave') || p.includes('payvessel');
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

    const isInternalVendor = (val) => {
        const up = String(val || '').toUpperCase();
        return !up || up === 'SELF' || up.includes('CHEAPDATAHUB') || up.includes('VTPASS') || up.includes('INLOMAX');
    };

    const extractShortDataSize = (tx) => {
        const notes = String(tx.admin_notes || '');
        const inlMatch = notes.match(/Inlomax Data \[[^\]]+\]:\s*([^|(]+)/i);
        if (inlMatch && inlMatch[1]) {
            return inlMatch[1].trim().toUpperCase();
        }
        const legacyMatch = notes.match(/Plan ID:\s*(\d+)/i);
        if (legacyMatch && Object.hasOwn(LEGACY_DATA_PLANS, legacyMatch[1])) {
            return LEGACY_DATA_PLANS[legacyMatch[1]];
        }
        return '';
    };

    const formatRef = (ref) => {
        if (!ref) return 'N/A';
        return ref.length > 18 ? `${ref.slice(0, 7)}...${ref.slice(-6)}` : ref;
    };

    const getCleanTitle = (tx) => {
        if (isA2cTx(tx)) {
            const net = (tx.metadata?.network || tx.provider || 'MTN').toString().toUpperCase();
            return `${net} AIRTIME TO CASH`;
        }
        if (isCreditTx(tx)) return 'WALLET FUNDING';

        const txType = (tx.type || '').toLowerCase();
        const srvType = (tx.service_type || '').toLowerCase();
        const provider = (tx.provider || tx.network_or_operator || '').toUpperCase();
        const notes = (tx.admin_notes || '').toLowerCase();
        const ref = (tx.reference || tx.external_reference || '').toUpperCase();

        if (isCivilDocTx(tx)) {
            return tx.service_type ? tx.service_type.toUpperCase() : 'OFFICIAL DOCUMENT';
        }

        if (isElectricityTx(tx)) {
            const disco = (tx.service_type || '').replace(/electricity/gi, '').trim().toUpperCase();
            return disco ? `${disco} ELECTRICITY` : 'ELECTRICITY BILL';
        }

        if (isCableTx(tx)) {
            const cleanTv = (tx.service_type || '').replace(/tv/gi, '').trim().toUpperCase();
            if (cleanTv && !isInternalVendor(cleanTv)) return `${cleanTv} SUBSCRIPTION`;
            if (!isInternalVendor(provider)) return `${provider} SUBSCRIPTION`;
            return 'CABLE TV SUBSCRIPTION';
        }

        if (srvType.includes('certificate')) return srvType.toUpperCase();

        if (
            srvType.includes('education') ||
            srvType.includes('waec') ||
            srvType.includes('neco') ||
            srvType.includes('nabteb') ||
            srvType.includes('nbais') ||
            srvType.includes('examinify') ||
            txType.includes('education')
        ) {
            let examName = provider;
            if (isInternalVendor(examName)) {
                if (notes.includes('examinify')) examName = 'EXAMINIFY TOKEN';
                else if (notes.includes('nbais')) examName = 'NBAIS';
                else if (notes.includes('nabteb')) examName = 'NABTEB';
                else if (notes.includes('neco')) examName = 'NECO';
                else if (notes.includes('waec')) examName = 'WAEC';
                else examName = 'EXAM';
            }
            if (examName.includes('PIN') || examName.includes('TOKEN')) return examName;
            return `${examName} PIN PURCHASE`;
        }

        if (ref.startsWith('JMB_') || ref.startsWith('JMB-') || txType === 'jamb_order' || srvType.includes('jamb') || srvType.includes('admission') || srvType.includes('profile code')) {
            return tx.service_type ? tx.service_type.toUpperCase() : 'JAMB SERVICE';
        }
        if (ref.startsWith('NIN_') || txType === 'nin_order' || srvType.includes('nin') || srvType.includes('slip')) {
            return tx.service_type ? tx.service_type.toUpperCase() : 'NIN SERVICE';
        }

        if (srvType.includes('airtime') || txType.includes('airtime')) {
            let net = srvType.replace(/airtime/gi, '').trim().toUpperCase();
            if (isInternalVendor(net)) net = (tx.network_or_operator || '').toUpperCase();
            if (isInternalVendor(net) && !isInternalVendor(provider)) net = provider;
            return !isInternalVendor(net) ? `${net} AIRTIME` : 'AIRTIME TOP-UP';
        }
        if (srvType.includes('data') || txType.includes('data')) {
            let net = srvType.replace(/data/gi, '').replace(/-/g, ' ').trim().toUpperCase();
            if (isInternalVendor(net)) net = (tx.network_or_operator || '').toUpperCase();
            if (isInternalVendor(net) && !isInternalVendor(provider)) net = provider;
            const size = extractShortDataSize(tx);
            if (!isInternalVendor(net) && size) return `${net} ${size} DATA`;
            if (!isInternalVendor(net)) return `${net} DATA BUNDLE`;
            return size ? `${size} DATA BUNDLE` : 'DATA BUNDLE';
        }

        if (srvType === 'bank_transfer') return `TRANSFER TO ${provider}`;

        let clean = (tx.service_type || tx.recipient || 'PAYMENT')
            .replace(/vtpass|cheapdatahub|inlomax|external_checkout/gi, '')
            .replace(/[:\-_]/g, ' ')
            .trim()
            .toUpperCase();
        if (isInternalVendor(clean)) clean = !isInternalVendor(provider) ? provider : 'PAYMENT';
        return clean;
    };

    const getTransactionIcon = (tx) => {
        const raw = `${tx.type || ''} ${tx.service_type || ''} ${tx.recipient || ''} ${tx.provider || ''} ${tx.admin_notes || ''} ${tx.reference || ''}`.toLowerCase();

        if (isElectricityTx(tx)) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(29, 94, 208, 0.1); color: var(--bryt-primary); border: 1px solid rgba(29, 94, 208, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg></div>`;
        }

        if (isCivilDocTx(tx)) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(29, 94, 208, 0.1); color: var(--bryt-primary); border: 1px solid rgba(29, 94, 208, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><circle cx="10" cy="14" r="2"></circle><path d="M14 17l2 2"></path></svg></div>`;
        }

        let logoFile = null;
        if (isA2cTx(tx)) logoFile = raw.includes('airtel') ? 'airtel-logo.png' : 'mtn-logo.png';
        else if (raw.includes('mtn')) logoFile = 'mtn-logo.png';
        else if (raw.includes('airtel')) logoFile = 'airtel-logo.png';
        else if (raw.includes('glo')) logoFile = 'glo-logo.png';
        else if (raw.includes('9mobile') || raw.includes('etisalat')) logoFile = '9mob-logo.png';
        else if (raw.includes('dstv')) logoFile = 'dstv-logo.png';
        else if (raw.includes('gotv')) logoFile = 'gotv-logo.png';
        else if (raw.includes('startimes')) logoFile = 'startimes-logo.png';
        else if (raw.includes('showmax')) logoFile = 'showmax-logo.png';
        else if (raw.includes('waec')) logoFile = 'waec-logo.png';
        else if (raw.includes('neco')) logoFile = 'neco-logo.png';
        else if (raw.includes('nabteb')) logoFile = 'nabteb-logo.png';
        else if (raw.includes('nbais')) logoFile = 'nbais-logo.png';
        else if (raw.includes('examinify')) logoFile = 'examinify-logo.png';
        else if (raw.includes('jmb_') || raw.includes('jmb-') || raw.includes('jamb') || raw.includes('admission') || raw.includes('result') || raw.includes('profile code')) logoFile = 'jamb-logo.png';
        else if (raw.includes('nin_') || raw.includes('nin') || raw.includes('slip')) logoFile = 'nimc-logo.png';

        if (logoFile) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: #ffffff; border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; padding: 4px;"><img src="../../assets/img/${logoFile}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" onerror="this.onerror=null;this.src='../../assets/img/brytpay-logo.png'"></div>`;
        }

        if (isCreditTx(tx)) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(16, 185, 129, 0.1); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg></div>`;
        }

        if (raw.includes('bank_transfer') || raw.includes('transfer')) {
            return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: rgba(29, 94, 208, 0.1); color: var(--bryt-primary); border: 1px solid rgba(29, 94, 208, 0.2); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg></div>`;
        }

        return `<div class="tx-brand" style="width: 36px; height: 36px; border-radius: 12px; background: var(--bg-color); color: var(--text-main); border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg></div>`;
    };

    const determineCategory = (tx) => {
        const s = (tx.service_type || '').toLowerCase();
        const p = (tx.provider || tx.recipient || '').toLowerCase();
        const t = (tx.type || '').toLowerCase();
        const ref = (tx.reference || '').toUpperCase();

        if (isA2cTx(tx)) return 'a2c';
        if (isCreditTx(tx)) return 'funding';
        if (isCivilDocTx(tx)) return 'documents';
        if (isElectricityTx(tx)) return 'electricity';
        if (isCableTx(tx)) return 'tv';
        if (s.includes('certificate')) return 'certificates';
        if (
            s.includes('education') ||
            s.includes('waec') ||
            s.includes('neco') ||
            s.includes('nabteb') ||
            s.includes('nbais') ||
            s.includes('examinify') ||
            p.includes('nbais') ||
            p.includes('examinify') ||
            t.includes('education')
        ) return 'education';
        if (ref.startsWith('JMB_') || ref.startsWith('JMB-') || t === 'jamb_order' || s.includes('jamb') || s.includes('admission') || s.includes('profile code')) return 'jamb';
        if (ref.startsWith('NIN_') || t === 'nin_order' || s.includes('nin') || s.includes('slip')) return 'nin';
        if (s.includes('airtime') || t.includes('airtime')) return 'airtime';
        if (s.includes('data') || t.includes('data')) return 'data';
        if (s.includes('bank_transfer') || s.includes('transfer')) return 'transfers';

        return 'other';
    };

    const animateValue = (element, start, end, duration) => {
        let startTimestamp = null;
        const step = (timestamp) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            const easeOutQuart = 1 - Math.pow(1 - progress, 4);
            element.textContent = String(Math.floor(easeOutQuart * (end - start) + start));
            if (progress < 1) {
                window.requestAnimationFrame(step);
            } else {
                element.textContent = String(end);
            }
        };
        window.requestAnimationFrame(step);
    };

    async function fetchOrders() {
        const { data, error } = await window.db
            .from('transactions')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (error || !data) return;
        allTransactions = data;

        const counts = {
            education: 0, certificates: 0, documents: 0, jamb: 0,
            airtime: 0, a2c: 0, data: 0, electricity: 0, nin: 0, tv: 0, funding: 0, transfers: 0
        };

        allTransactions.forEach(tx => {
            const cat = determineCategory(tx);
            if (counts[cat] !== undefined) counts[cat]++;
        });

        Object.keys(counts).forEach(cat => {
            const el = document.getElementById(`count-${cat}`);
            if (el && counts[cat] > 0) {
                animateValue(el, 0, counts[cat], 800);
            } else if (el) {
                el.textContent = '0';
            }
        });
    }

    fetchOrders();

    function renderList(categoryCode, categoryName) {
        listTitle.textContent = categoryName;
        listContainer.textContent = '';

        const filtered = allTransactions.filter(tx => determineCategory(tx) === categoryCode);

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'padding: 40px 20px; text-align: center; color: #64748b; font-size: 0.85rem; font-weight: 600;';
            empty.textContent = `No ${categoryName} transactions found.`;
            listContainer.appendChild(empty);
            return;
        }

        let html = '';
        filtered.forEach(tx => {
            const date = new Date(tx.created_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            const brandLogo = getTransactionIcon(tx);
            const serviceName = escapeHtml(getCleanTitle(tx));

            const st = (tx.status || '').toLowerCase();
            const isCredit = categoryCode === 'funding' || categoryCode === 'a2c' || st === 'refunded';
            const sign = isCredit ? '+' : '-';
            const amountColor = isCredit ? '#10b981' : 'var(--text-main)';

            let displayStatus = 'Successful';
            let statusStyle = 'background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0;';

            if (st === 'pending' || st === 'processing') {
                displayStatus = 'Pending';
                statusStyle = 'background: #fef9c3; color: #a16207; border: 1px solid #fef08a;';
            } else if (st === 'failed' || st === 'reversed' || st === 'cancelled') {
                displayStatus = 'Failed';
                statusStyle = 'background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca;';
            } else if (st === 'refunded') {
                displayStatus = 'Refunded';
            }

            const sharedRef = encodeURIComponent(tx.reference || tx.external_reference || '');
            let targetUrl = `/dashboard/receipt/index.html?id=${encodeURIComponent(tx.id)}`;

            if (categoryCode === 'documents') {
                targetUrl = `/dashboard/documents/order-details.html?ref=${sharedRef}`;
            } else if (categoryCode === 'jamb') {
                targetUrl = `/dashboard/jamb/order-details.html?ref=${sharedRef}`;
            } else if (categoryCode === 'nin') {
                targetUrl = `/dashboard/nin/order-details.html?ref=${sharedRef}`;
            } else if (categoryCode === 'certificates') {
                targetUrl = `/dashboard/exam-certs/order-details.html?ref=${sharedRef}`;
            } else if (categoryCode === 'education' && !['failed', 'reversed', 'cancelled', 'refunded'].includes(st)) {
                targetUrl = `/dashboard/education/order-details.html?id=${encodeURIComponent(tx.id)}`;
            }

            html += `
                <a href="${targetUrl}" class="tx-row" style="display: flex; align-items: center; justify-content: space-between; padding: 14px 12px; border-bottom: 1px solid var(--border-light); gap: 10px; cursor: pointer; text-decoration: none;">
                    <div class="tx-left" style="display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1;">
                        ${brandLogo}
                        <div style="min-width: 0; flex: 1;">
                            <div style="font-weight: 700; font-size: 0.85rem; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2;">${serviceName}</div>
                            <div style="font-size: 0.68rem; color: #64748b; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 4px;">${escapeHtml(date)} · Ref: ${escapeHtml(formatRef(tx.reference || tx.external_reference))}</div>
                        </div>
                    </div>
                    <div class="tx-right" style="text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
                        <div style="font-weight: 800; font-size: 0.95rem; color: ${amountColor}; letter-spacing: -0.3px; white-space: nowrap;">
                            ${sign}₦${formatCurrency(tx.amount)}
                        </div>
                        <span style="display: inline-block; font-size: 0.65rem; font-weight: 700; padding: 3px 8px; border-radius: 12px; text-transform: capitalize; ${statusStyle}">${displayStatus}</span>
                    </div>
                </a>
            `;
        });
        listContainer.innerHTML = html;
    }

    document.querySelectorAll('.category-card').forEach(card => {
        card.addEventListener('click', () => {
            const catCode = card.getAttribute('data-category');
            const catName = card.querySelector('.cat-title').textContent;

            headerCategories.style.display = 'none';
            categoriesView.style.display = 'none';
            headerList.style.display = 'flex';
            listView.style.display = 'block';
            window.scrollTo(0, 0);

            renderList(catCode, catName);
        });
    });

    btnBack.addEventListener('click', () => {
        headerList.style.display = 'none';
        listView.style.display = 'none';
        headerCategories.style.display = 'flex';
        categoriesView.style.display = 'block';
    });
});