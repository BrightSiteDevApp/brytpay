document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    const MAX_RECIPIENTS = 15;
    let currentBalance = 0;
    let currentPin = '';
    let isProcessing = false;
    let recipients = []; // { phone, network, amount }
    let allBeneficiaries = [];

    const pricingMap = {
        mtn: { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true },
        airtel: { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true },
        glo: { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true },
        '9mobile': { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true }
    };

    const NETWORK_PREFIXES = {
        '0803': 'mtn', '0806': 'mtn', '0703': 'mtn', '0706': 'mtn', '0813': 'mtn', '0816': 'mtn', '0810': 'mtn', '0814': 'mtn', '0903': 'mtn', '0906': 'mtn', '0913': 'mtn', '0916': 'mtn', '0704': 'mtn', '0702': 'mtn',
        '0802': 'airtel', '0808': 'airtel', '0708': 'airtel', '0812': 'airtel', '0701': 'airtel', '0902': 'airtel', '0901': 'airtel', '0904': 'airtel', '0907': 'airtel', '0912': 'airtel', '0911': 'airtel',
        '0805': 'glo', '0807': 'glo', '0705': 'glo', '0815': 'glo', '0811': 'glo', '0905': 'glo', '0915': 'glo',
        '0809': '9mobile', '0818': '9mobile', '0817': '9mobile', '0909': '9mobile', '0908': '9mobile'
    };

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const ref = document.referrer || '';
        backBtn.href = ref.includes('/dashboard/services/') ? '/dashboard/services/index.html' : '/dashboard/index.html';
    }

    const balanceEl = document.getElementById('user-balance');
    const pasteInput = document.getElementById('bulk-paste-input');
    const defaultAmtInput = document.getElementById('default-amount');
    const listEl = document.getElementById('recipient-list');
    const countLabel = document.getElementById('batch-count-label');
    const btnClearList = document.getElementById('btn-clear-list');
    const btnReview = document.getElementById('btn-review-bulk');

    const benModal = document.getElementById('beneficiaries-modal');
    const benListEl = document.getElementById('beneficiaries-list');
    const benSearchEl = document.getElementById('search-beneficiary');

    const pinModal = document.getElementById('pin-modal-overlay');
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const modalCancel = document.getElementById('modal-cancel');
    const modalConfirm = document.getElementById('modal-confirm');

    const resultsOverlay = document.getElementById('results-overlay');

    const roundMoney = (n) => Math.round(n * 100) / 100;
    const fmtNaira = (n) => `₦${Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
            poly.setAttribute('points', '20 6 9 17 4 12'); svg.appendChild(poly);
        } else {
            const l1 = document.createElementNS(svgNS, 'line'); l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line'); l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.append(l1, l2);
        }
        iconWrap.appendChild(svg);
        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4200);
    }

    function normalizePhone(raw) {
        let digits = String(raw || '').replace(/\D/g, '');
        if (digits.startsWith('234') && digits.length === 13) digits = '0' + digits.slice(3);
        return /^0[789][01]\d{8}$/.test(digits) ? digits : null;
    }

    function detectNetwork(phone) {
        return NETWORK_PREFIXES[phone.substring(0, 4)] || 'mtn';
    }

    function getDefaultAmt() {
        const val = Number(defaultAmtInput.value);
        return Number.isFinite(val) && val >= 50 ? roundMoney(val) : 200;
    }

    function computeTotals() {
        let face = 0;
        let disc = 0;
        let debit = 0;
        let allValid = recipients.length > 0;

        recipients.forEach((r) => {
            const cfg = pricingMap[r.network] || { customer_discount_percent: 0, min_amount: 50, max_amount: 50000, is_active: true };
            const amt = Number(r.amount);
            if (!cfg.is_active || !Number.isFinite(amt) || amt < cfg.min_amount || amt > cfg.max_amount) {
                allValid = false;
                return;
            }
            const pct = Math.max(0, Math.min(10, Number(cfg.customer_discount_percent) || 0));
            const dAmt = roundMoney((amt * pct) / 100);
            const pay = roundMoney(Math.max(1, amt - dAmt));
            face = roundMoney(face + amt);
            disc = roundMoney(disc + dAmt);
            debit = roundMoney(debit + pay);
        });

        return { face, disc, debit, allValid };
    }

    function renderRecipients() {
        listEl.textContent = '';
        countLabel.textContent = `${recipients.length} / ${MAX_RECIPIENTS}`;
        btnClearList.style.display = recipients.length > 0 ? 'inline-block' : 'none';

        if (recipients.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'text-align:center; padding: 18px 10px; font-size: 0.78rem; color: var(--text-muted); font-weight: 600;';
            empty.textContent = 'No recipients added yet. Paste numbers above or pick from Saved Contacts.';
            listEl.appendChild(empty);
        } else {
            recipients.forEach((item, idx) => {
                const row = document.createElement('div');
                row.className = 'rec-row';

                const phoneEl = document.createElement('div');
                phoneEl.className = 'rec-phone';
                phoneEl.textContent = item.phone;

                const netSel = document.createElement('select');
                netSel.className = 'rec-net';
                ['mtn', 'airtel', 'glo', '9mobile'].forEach((net) => {
                    const opt = document.createElement('option');
                    opt.value = net;
                    opt.textContent = net === '9mobile' ? '9mobile' : net.toUpperCase();
                    netSel.appendChild(opt);
                });
                netSel.value = item.network;
                netSel.addEventListener('change', () => {
                    recipients[idx].network = netSel.value;
                    updateSummary();
                });

                const amtInp = document.createElement('input');
                amtInp.type = 'number';
                amtInp.className = 'rec-amt';
                amtInp.min = '50';
                amtInp.max = '50000';
                amtInp.value = String(item.amount);
                amtInp.addEventListener('input', () => {
                    recipients[idx].amount = Number(amtInp.value) || 0;
                    updateSummary();
                });

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'rec-del';
                delBtn.textContent = '✕';
                delBtn.addEventListener('click', () => {
                    recipients.splice(idx, 1);
                    renderRecipients();
                });

                row.append(phoneEl, netSel, amtInp, delBtn);
                listEl.appendChild(row);
            });
        }

        updateSummary();
    }

    function updateSummary() {
        const { face, disc, debit, allValid } = computeTotals();
        document.getElementById('sum-count').textContent = String(recipients.length);
        document.getElementById('sum-face').textContent = fmtNaira(face);
        document.getElementById('sum-debit').textContent = fmtNaira(debit);

        const discRow = document.getElementById('sum-disc-row');
        if (disc > 0) {
            document.getElementById('sum-disc').textContent = `-${fmtNaira(disc)}`;
            discRow.style.display = 'flex';
        } else {
            discRow.style.display = 'none';
        }

        btnReview.disabled = !allValid || recipients.length === 0;
        btnReview.textContent = recipients.length > 0
            ? `Pay ${fmtNaira(debit)} for ${recipients.length} Number${recipients.length > 1 ? 's' : ''}`
            : 'Send Bulk Airtime';
    }

    function addPhone(rawPhone, forcedNetwork = null) {
        const phone = normalizePhone(rawPhone);
        if (!phone) return 'invalid';
        if (recipients.some((r) => r.phone === phone)) return 'duplicate';
        if (recipients.length >= MAX_RECIPIENTS) return 'limit';
        recipients.push({
            phone,
            network: forcedNetwork || detectNetwork(phone),
            amount: getDefaultAmt()
        });
        return 'added';
    }

    // Parse pasted text
    document.getElementById('btn-parse-numbers').addEventListener('click', () => {
        const raw = pasteInput.value.trim();
        if (!raw) return showToast('Paste at least one phone number first.', 'error');

        const tokens = raw.split(/[\s,;|\n]+/).filter(Boolean);
        let added = 0;
        let dupes = 0;
        let invalid = 0;
        let hitLimit = false;

        tokens.forEach((tok) => {
            const r = addPhone(tok);
            if (r === 'added') added++;
            else if (r === 'duplicate') dupes++;
            else if (r === 'limit') hitLimit = true;
            else invalid++;
        });

        pasteInput.value = '';
        renderRecipients();

        if (added > 0) {
            const extra = [
                dupes ? `${dupes} duplicate skipped` : '',
                invalid ? `${invalid} invalid skipped` : '',
                hitLimit ? `max ${MAX_RECIPIENTS} reached` : ''
            ].filter(Boolean).join(', ');
            showToast(`Added ${added} number${added > 1 ? 's' : ''}${extra ? ` (${extra})` : ''}.`, 'success');
        } else {
            showToast(hitLimit ? `Maximum ${MAX_RECIPIENTS} numbers per batch reached.` : 'No new valid Nigerian phone numbers found.', 'error');
        }
    });

    // Apply Same Amount to All
    const applyAll = () => {
        const amt = getDefaultAmt();
        recipients.forEach((r) => { r.amount = amt; });
        renderRecipients();
    };
    document.getElementById('btn-apply-all-amt').addEventListener('click', () => {
        applyAll();
        if (recipients.length > 0) showToast(`Applied ₦${getDefaultAmt().toLocaleString('en-NG')} to all recipients.`, 'success');
    });

    document.querySelectorAll('.preset-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            defaultAmtInput.value = chip.getAttribute('data-amt');
            if (recipients.length > 0) applyAll();
        });
    });

    btnClearList.addEventListener('click', () => {
        recipients = [];
        renderRecipients();
    });

    // Beneficiaries Picker
    function renderBeneficiaries(q = '') {
        benListEl.textContent = '';
        const term = q.toLowerCase();
        const filtered = allBeneficiaries.filter((b) =>
            (b.name && b.name.toLowerCase().includes(term)) || (b.phone && b.phone.includes(term))
        );

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'text-align:center; padding: 20px; color: var(--text-muted); font-size: 0.78rem; font-weight: 600;';
            empty.textContent = 'No saved airtime contacts found.';
            benListEl.appendChild(empty);
            return;
        }

        filtered.forEach((b) => {
            const clean = normalizePhone(b.phone);
            const isAdded = clean && recipients.some((r) => r.phone === clean);
            const row = document.createElement('div');
            row.className = 'ben-item' + (isAdded ? ' added' : '');

            const info = document.createElement('div');
            const nm = document.createElement('div');
            nm.style.cssText = 'font-size: 0.84rem; font-weight: 800; color: var(--text-main);';
            nm.textContent = b.name || 'Contact';
            const ph = document.createElement('div');
            ph.style.cssText = 'font-size: 0.72rem; font-weight: 600; color: var(--text-muted); font-family: monospace;';
            ph.textContent = `${b.phone} • ${String(b.network || '').toUpperCase()}`;
            info.append(nm, ph);

            const tag = document.createElement('span');
            tag.style.cssText = `font-size: 0.7rem; font-weight: 800; color: ${isAdded ? '#16a34a' : 'var(--bryt-primary)'};`;
            tag.textContent = isAdded ? '✓ Added' : '+ Add';

            row.append(info, tag);
            row.addEventListener('click', () => {
                if (!clean) return;
                const existingIdx = recipients.findIndex((r) => r.phone === clean);
                if (existingIdx !== -1) {
                    recipients.splice(existingIdx, 1);
                } else {
                    const res = addPhone(clean, b.network);
                    if (res === 'limit') return showToast(`Maximum ${MAX_RECIPIENTS} numbers reached.`, 'error');
                }
                renderRecipients();
                renderBeneficiaries(benSearchEl.value);
            });
            benListEl.appendChild(row);
        });
    }

    document.getElementById('btn-open-beneficiaries').addEventListener('click', () => {
        renderBeneficiaries();
        benModal.classList.add('active');
    });
    document.getElementById('close-beneficiaries').addEventListener('click', () => benModal.classList.remove('active'));
    document.getElementById('done-beneficiaries').addEventListener('click', () => benModal.classList.remove('active'));
    benSearchEl.addEventListener('input', (e) => renderBeneficiaries(e.target.value));

    // PIN Keypad & Submission
    function updatePinUI() {
        pinDots.forEach((dot, idx) => dot.classList.toggle('filled', idx < currentPin.length));
        modalConfirm.disabled = currentPin.length !== 4 || isProcessing;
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

    btnReview.addEventListener('click', () => {
        const { face, debit, allValid } = computeTotals();
        if (!allValid || recipients.length === 0) return showToast('Check that all amounts are at least ₦50.', 'error');
        if (debit > currentBalance) return showToast(`Insufficient balance. You need ${fmtNaira(debit)}.`, 'error');

        document.getElementById('modal-count').textContent = `${recipients.length} number${recipients.length > 1 ? 's' : ''}`;
        document.getElementById('modal-face').textContent = fmtNaira(face);
        document.getElementById('modal-debit').textContent = fmtNaira(debit);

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

        isProcessing = true;
        modalConfirm.disabled = true;
        modalCancel.disabled = true;
        modalConfirm.textContent = `Sending (${recipients.length})...`;

        try {
            const { data, error } = await window.db.functions.invoke('vend-bulk-airtime', {
                method: 'POST',
                body: {
                    items: recipients.map((r) => ({ phone: r.phone, network: r.network, amount: r.amount })),
                    pin: currentPin
                }
            });

            if (error) throw new Error(error.message || 'Connection failed.');
            if (!data) throw new Error('Empty server response.');

            if (!data.data || !Array.isArray(data.data.results)) {
                throw new Error(data.message || 'Bulk airtime request failed.');
            }

            currentPin = '';
            pinModal.classList.remove('active');

            // Render per-number results screen
            const d = data.data;
            document.getElementById('res-heading').textContent = d.succeeded_count > 0 ? 'Batch Processed' : 'Batch Failed';
            document.getElementById('res-sub').textContent = data.message || '';

            const resList = document.getElementById('res-list');
            resList.textContent = '';
            d.results.forEach((r) => {
                const row = document.createElement('div');
                row.className = 'res-row';

                const left = document.createElement('div');
                const top = document.createElement('div');
                top.style.cssText = 'font-family: monospace; font-weight: 800; color: var(--text-main);';
                top.textContent = `${r.phone} (${String(r.network).toUpperCase()})`;
                const sub = document.createElement('div');
                sub.style.cssText = 'font-size: 0.7rem; color: var(--text-muted); font-weight: 600;';
                sub.textContent = `₦${Number(r.amount).toLocaleString('en-NG')} • ${r.message}`;
                left.append(top, sub);

                const pill = document.createElement('span');
                pill.className = 'res-pill ' + (r.status === 'success' ? 'ok' : r.status === 'pending' ? 'pend' : 'fail');
                pill.textContent = r.status === 'success' ? 'Sent' : r.status === 'pending' ? 'Pending' : 'Refunded';

                row.append(left, pill);
                resList.appendChild(row);
            });

            if (typeof d.new_balance === 'number') {
                currentBalance = d.new_balance;
                balanceEl.textContent = fmtNaira(currentBalance);
            }
            resultsOverlay.classList.add('active');
        } catch (err) {
            currentPin = '';
            showToast(err?.message || 'Transaction failed.', 'error');
            if (!String(err?.message || '').toLowerCase().includes('incorrect transaction pin')) {
                pinModal.classList.remove('active');
            }
        } finally {
            isProcessing = false;
            modalCancel.disabled = false;
            modalConfirm.textContent = 'Send Now';
            updatePinUI();
        }
    });

    document.getElementById('btn-new-batch').addEventListener('click', () => {
        recipients = [];
        renderRecipients();
        resultsOverlay.classList.remove('active');
    });

    // Initial Load: Balance, Live Airtime Pricing & Saved Contacts
    const [balRes, priceRes, benRes] = await Promise.all([
        window.db.from('wallets').select('balance').eq('user_id', user.id).single(),
        window.db.from('airtime_pricing').select('network, customer_discount_percent, min_amount, max_amount, is_active'),
        window.db.from('beneficiaries').select('id, name, phone, network').eq('user_id', user.id).in('network', ['mtn', 'airtel', 'glo', '9mobile']).order('created_at', { ascending: false })
    ]);

    if (balRes?.data) {
        currentBalance = parseFloat(balRes.data.balance) || 0;
        balanceEl.textContent = fmtNaira(currentBalance);
    }
    if (Array.isArray(priceRes?.data)) {
        priceRes.data.forEach((row) => {
            const k = String(row.network || '').toLowerCase();
            if (Object.hasOwn(pricingMap, k)) {
                pricingMap[k] = {
                    customer_discount_percent: Number(row.customer_discount_percent) || 0,
                    min_amount: Number(row.min_amount) || 50,
                    max_amount: Number(row.max_amount) || 50000,
                    is_active: row.is_active !== false
                };
            }
        });
    }
    if (Array.isArray(benRes?.data)) allBeneficiaries = benRes.data;
});