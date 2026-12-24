document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }
    const user = session.user;
    let currentBalance = 0;
    let currentPinInput = '';
    let isProcessing = false;

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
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
        setTimeout(() => toast.classList.remove('show'), 4500);
    }

    function formatClientError(err) {
        const raw = String(err?.message || err || '').toLowerCase();
        if (
            raw.includes('failed to fetch') ||
            raw.includes('failed to send a request') ||
            raw.includes('network') ||
            raw.includes('non-2xx')
        ) {
            return 'Connection issue. Please check your internet and try again.';
        }
        return err?.message || 'Unable to complete your purchase right now. Please try again.';
    }

    async function loadBalance() {
        const { data: wallet } = await window.db.from('wallets').select('balance').eq('user_id', user.id).single();
        if (wallet) {
            currentBalance = parseFloat(wallet.balance) || 0;
            document.getElementById('user-balance').textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }
    }
    await loadBalance();

    const tabManual = document.getElementById('tab-manual');
    const tabAuto = document.getElementById('tab-auto');
    const manualSection = document.getElementById('manual-section');
    const autoSection = document.getElementById('auto-section');

    tabAuto.addEventListener('click', () => {
        tabAuto.classList.add('active'); tabManual.classList.remove('active');
        autoSection.style.display = 'block'; manualSection.style.display = 'none';
    });

    tabManual.addEventListener('click', () => {
        tabManual.classList.add('active'); tabAuto.classList.remove('active');
        manualSection.style.display = 'block'; autoSection.style.display = 'none';
    });

    const IS_SANDBOX = false;

    const PRICING_CONFIG = {
        waec: {
            label: 'WAEC Scratch Card',
            receiptTitle: 'WAEC RESULT CHECKER',
            unitLabel: 'PIN',
            logo: 'waec-logo.png',
            unitPrice: IS_SANDBOX ? 3507 : 5397
        },
        neco: {
            label: 'NECO Token',
            receiptTitle: 'NECO RESULT TOKEN',
            unitLabel: 'Token',
            logo: 'neco-logo.png',
            unitPrice: IS_SANDBOX ? 1249 : 2200
        },
        nabteb: {
            label: 'NABTEB Scratch Card',
            receiptTitle: 'NABTEB RESULT CHECKER',
            unitLabel: 'PIN',
            logo: 'nabteb-logo.png',
            unitPrice: 943
        },
        nbais: {
            label: 'NBAIS Scratch Card',
            receiptTitle: 'NBAIS RESULT CHECKER',
            unitLabel: 'PIN',
            logo: 'nbais-logo.png',
            unitPrice: 1900
        },
        examinify: {
            label: 'Examinify Biometric Token',
            receiptTitle: 'EXAMINIFY BIOMETRIC TOKEN',
            unitLabel: 'Token',
            logo: 'examinify-logo.png',
            unitPrice: 800
        }
    };

    let autoExamType = 'waec';
    let autoExamLogo = PRICING_CONFIG.waec.logo;

    const selectWrapper = document.getElementById('custom-select-wrapper');
    const selectTrigger = document.getElementById('custom-select-trigger');
    const selectText = document.getElementById('custom-select-text');
    const optionsList = document.getElementById('custom-options-list');
    const hiddenQtyInput = document.getElementById('exam-quantity');

    const pinModal = document.getElementById('pin-modal-overlay');
    const modalNetworkLogo = document.getElementById('modal-network-logo');
    const modalPlan = document.getElementById('modal-plan');
    const modalQty = document.getElementById('modal-qty');
    const modalAmount = document.getElementById('modal-amount');
    const btnCancel = document.getElementById('modal-cancel');
    const btnConfirm = document.getElementById('modal-confirm');

    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');

    const successOverlay = document.getElementById('success-overlay');
    const pinRevealBox = document.getElementById('pin-reveal-content');
    const liveDownloadBtn = document.getElementById('btn-download-receipt-live');

    function renderQtyDropdown() {
        optionsList.textContent = '';
        const config = PRICING_CONFIG[autoExamType];
        const unitPrice = config.unitPrice;
        const unit = config.unitLabel;

        selectText.textContent = 'Select quantity...';
        selectText.style.opacity = '0.6';
        hiddenQtyInput.value = '';
        hiddenQtyInput.dataset.total = '';

        for (let i = 1; i <= 5; i++) {
            const total = unitPrice * i;
            const formattedPrice = `₦${total.toLocaleString('en-NG')}`;
            const label = `${i} ${unit}${i > 1 ? 's' : ''}`;

            const opt = document.createElement('div');
            opt.className = 'custom-option';

            const span = document.createElement('span');
            span.textContent = label;
            const strong = document.createElement('strong');
            strong.textContent = formattedPrice;

            opt.appendChild(span);
            opt.appendChild(document.createTextNode(' '));
            opt.appendChild(strong);
            opt.dataset.qty = String(i);
            opt.dataset.total = String(total);

            opt.addEventListener('click', () => {
                hiddenQtyInput.value = String(i);
                hiddenQtyInput.dataset.total = String(total);
                selectText.textContent = `${label} — ${formattedPrice}`;
                selectText.style.opacity = '1';
                selectWrapper.classList.remove('open');
            });

            optionsList.appendChild(opt);
        }
    }
    renderQtyDropdown();

    selectTrigger.addEventListener('click', () => selectWrapper.classList.toggle('open'));
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.custom-select-wrapper')) selectWrapper.classList.remove('open');
    });

    document.querySelectorAll('.auto-exam-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.auto-exam-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const exam = btn.getAttribute('data-exam');
            autoExamType = Object.hasOwn(PRICING_CONFIG, exam) ? exam : 'waec';
            autoExamLogo = PRICING_CONFIG[autoExamType].logo;
            renderQtyDropdown();
        });
    });

    function updatePinUI() {
        pinDots.forEach((dot, idx) => {
            if (idx < currentPinInput.length) dot.classList.add('filled');
            else dot.classList.remove('filled');
        });
        btnConfirm.disabled = currentPinInput.length !== 4 || isProcessing;
    }

    keypadBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isProcessing) return;
            const val = btn.getAttribute('data-val');
            if (val === 'back') currentPinInput = currentPinInput.slice(0, -1);
            else if (/^\d$/.test(val) && currentPinInput.length < 4) currentPinInput += val;
            updatePinUI();
        });
    });

    document.getElementById('auto-exam-form').addEventListener('submit', (e) => {
        e.preventDefault();

        const config = PRICING_CONFIG[autoExamType];
        const qty = parseInt(hiddenQtyInput.value, 10);
        const totalAmount = Number(hiddenQtyInput.dataset.total);

        if (!Number.isInteger(qty) || qty < 1 || qty > 5 || !Number.isFinite(totalAmount)) {
            return showToast('Please select a quantity.', 'error');
        }

        if (currentBalance < totalAmount) {
            return showToast(`Insufficient balance. You need ₦${totalAmount.toLocaleString('en-NG')} to buy ${qty} ${config.unitLabel}${qty > 1 ? 's' : ''}.`, 'error');
        }

        modalNetworkLogo.src = `../../assets/img/${autoExamLogo}`;
        modalPlan.textContent = config.label;
        modalQty.textContent = `${qty} ${config.unitLabel}${qty > 1 ? 's' : ''}`;
        modalAmount.textContent = `₦${totalAmount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        currentPinInput = '';
        updatePinUI();
        pinModal.classList.add('active');
    });

    btnCancel.addEventListener('click', () => {
        if (isProcessing) return;
        pinModal.classList.remove('active');
        currentPinInput = '';
        updatePinUI();
    });

    btnConfirm.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPinInput) || isProcessing) return;

        const qty = parseInt(hiddenQtyInput.value, 10);
        if (!Number.isInteger(qty) || qty < 1 || qty > 5) return;

        isProcessing = true;
        btnConfirm.disabled = true;
        btnCancel.disabled = true;
        btnConfirm.textContent = 'Verifying PIN...';

        try {
            // Verify PIN server-side with shared 5-attempt lockout
            const { data: pinCheck, error: pinErr } = await window.db.rpc('verify_user_pin', {
                p_pin: currentPinInput
            });
            if (pinErr) throw pinErr;
            if (!pinCheck || !pinCheck.success) {
                currentPinInput = '';
                showToast(pinCheck?.message || 'Incorrect PIN. Please try again.', 'error');
                return;
            }

            btnConfirm.textContent = 'Processing...';
            const { data: resData, error } = await window.db.functions.invoke('vend-exam-swift', {
                method: 'POST',
                body: { exam_type: autoExamType, quantity: qty, pin: currentPinInput }
            });

            if (error) throw error;
            if (!resData || resData.success === false) {
                throw new Error(resData?.message || 'Unable to complete your purchase right now. Please try again.');
            }

            currentPinInput = '';
            pinModal.classList.remove('active');

            pinRevealBox.textContent = resData.pins;
            liveDownloadBtn.onclick = () => downloadReceipt(autoExamType, resData.pins);
            successOverlay.classList.add('active');

            await loadBalance();
        } catch (err) {
            currentPinInput = '';
            showToast(formatClientError(err), 'error');
            pinModal.classList.remove('active');
            await loadBalance();
        } finally {
            isProcessing = false;
            btnCancel.disabled = false;
            btnConfirm.textContent = 'Pay Now';
            updatePinUI();
        }
    });

    window.downloadReceipt = async function (examType, pinsText) {
        const key = String(examType || '').toLowerCase();
        const config = Object.hasOwn(PRICING_CONFIG, key) ? PRICING_CONFIG[key] : null;
        const receiptTitle = config ? config.receiptTitle : 'EXAM RESULT CHECKER';
        const safeLogoFile = config ? config.logo : 'brytpay-logo1.png';

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const pinLines = String(pinsText || '').split('\n').filter(l => l.trim() !== '');

        const scale = 3;
        const baseWidth = 640;
        const baseHeight = 290 + (pinLines.length * 90);

        canvas.width = baseWidth * scale;
        canvas.height = baseHeight * scale;

        ctx.scale(scale, scale);
        ctx.textBaseline = 'middle';

        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, baseWidth, baseHeight);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(20, 20, baseWidth - 40, baseHeight - 40);

        ctx.fillStyle = '#1D5ED0';
        ctx.fillRect(20, 20, baseWidth - 40, 100);

        const loadImg = (src) => new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = src;
        });

        const brytLogo = await loadImg('../../assets/img/brytpay-logo.png');
        const examLogo = await loadImg(`../../assets/img/${safeLogoFile}`);

        ctx.fillStyle = '#ffffff';
        ctx.font = receiptTitle.length > 20 ? 'bold 23px sans-serif' : 'bold 28px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(receiptTitle, 45, 70);

        if (examLogo) {
            ctx.beginPath();
            ctx.arc(baseWidth - 80, 70, 45, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.drawImage(examLogo, baseWidth - 115, 35, 70, 70);
        }

        let y = 180;
        pinLines.forEach((line) => {
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(45, y - 35, baseWidth - 90, 75);
            ctx.fillStyle = '#f1f5f9';
            ctx.fillRect(45, y - 38, baseWidth - 90, 75);

            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 18px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(line, baseWidth / 2, y);
            y += 90;
        });

        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(20, baseHeight - 100, baseWidth - 40, 2);

        if (brytLogo) {
            ctx.drawImage(brytLogo, (baseWidth / 2) - 60, baseHeight - 85, 120, 50);
        } else {
            ctx.fillStyle = '#1D5ED0';
            ctx.font = 'bold 18px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('BRYT PAY', baseWidth / 2, baseHeight - 60);
        }

        ctx.fillStyle = '#64748b';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Visit brytpay.name.ng to purchase more securely', baseWidth / 2, baseHeight - 20);

        const safeFilePrefix = config ? key.toUpperCase() : 'EXAM';
        if (window.Capacitor !== undefined) {
            const base64data = canvas.toDataURL('image/png', 1.0).split(',')[1];
            const fileName = `BRYT_${safeFilePrefix}_PIN.png`;
            try {
                const savedFile = await window.Capacitor.Plugins.Filesystem.writeFile({
                    path: fileName, data: base64data, directory: 'CACHE'
                });
                await window.Capacitor.Plugins.Share.share({ title: 'PIN Card', url: savedFile.uri });
            } catch (_) {
                showToast('Could not save receipt image.', 'error');
            }
        } else {
            const link = document.createElement('a');
            link.download = `BRYT_${safeFilePrefix}_PIN.png`;
            link.href = canvas.toDataURL('image/png', 1.0);
            link.click();
        }
    };

    // MANUAL LOGIC
    let manualExam = 'WAEC';
    let manualPrice = 5500;
    const slipAmountEl = document.getElementById('slip-amount');

    document.querySelectorAll('.manual-exam-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.manual-exam-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            manualExam = btn.getAttribute('data-exam') || 'WAEC';
            manualPrice = parseFloat(btn.getAttribute('data-price')) || 5500;
            slipAmountEl.textContent = `₦${manualPrice.toLocaleString('en-NG')}`;
        });
    });

    document.getElementById('copy-btn').addEventListener('click', async () => {
        const btn = document.getElementById('copy-btn');
        const accNo = document.getElementById('acc-no').textContent.trim();
        const originalText = btn.innerHTML;

        const successUI = () => {
            btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #0ea5e9;"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!';
            setTimeout(() => { btn.innerHTML = originalText; }, 2000);
        };

        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(accNo);
                return successUI();
            } catch (_) {}
        }

        const textArea = document.createElement('textarea');
        textArea.value = accNo;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        try {
            if (document.execCommand('copy')) successUI();
        } catch (_) {}
        document.body.removeChild(textArea);
    });

    document.getElementById('whatsapp-btn').addEventListener('click', () => {
        const encodedMessage = encodeURIComponent(`Hello, I have made a payment of ₦${manualPrice.toLocaleString('en-NG')} to your Fidelity Bank account for a ${manualExam}. Kindly verify and provide the PIN/Token.`);
        window.open(`https://wa.me/2349153375488?text=${encodedMessage}`, '_blank', 'noopener,noreferrer');
    });
});