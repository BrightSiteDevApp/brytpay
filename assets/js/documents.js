document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.href = '/auth/login.html'; return; }

    const user = session.user;
    let currentBalance = 0;
    let selectedService = '';
    let selectedPrice = 0;
    let selectedMode = 'birth'; // 'birth' | 'origin'
    let currentPinInput = '';
    let compressedPassportBlob = null;
    let previewObjectUrl = null;
    let createdOrderId = null;

    const NIGERIAN_STATES = [
        'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue',
        'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu',
        'FCT - Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina',
        'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo',
        'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'
    ];

    // Smart Back Routing
    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const ref = document.referrer || '';
        backBtn.href = ref.includes('/dashboard/services/')
            ? '/dashboard/services/index.html'
            : '/dashboard/index.html';
    }

    // Populate Nigerian States dropdown safely
    const stateSelect = document.getElementById('state-of-origin');
    if (stateSelect) {
        NIGERIAN_STATES.forEach(st => {
            const opt = document.createElement('option');
            opt.value = st;
            opt.textContent = st;
            stateSelect.appendChild(opt);
        });
    }

    // Restrict DOB max to today
    const dobInput = document.getElementById('dob');
    if (dobInput) {
        dobInput.max = new Date().toISOString().split('T')[0];
        dobInput.min = '1900-01-01';
    }

    function showToast(message, type = 'success') {
        const toast = document.getElementById('bryt-toast');
        const toastText = document.getElementById('toast-text');
        const iconWrap = document.getElementById('toast-icon-wrap');

        toast.className = `bryt-toast toast-${type}`;
        iconWrap.textContent = '';

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '3');

        if (type === 'success') {
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);
        } else {
            const l1 = document.createElementNS(svgNS, 'line');
            l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6');
            l1.setAttribute('x2', '6');  l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line');
            l2.setAttribute('x1', '6');  l2.setAttribute('y1', '6');
            l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1);
            svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);
        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4200);
    }

    // Elements
    const userBalanceEl = document.getElementById('user-balance');
    const serviceModal = document.getElementById('service-modal');
    const modalTitle = document.getElementById('modal-service-title');
    const noticeText = document.getElementById('dynamic-notice-text');
    const docForm = document.getElementById('doc-form');

    const fullNameInput = document.getElementById('full-name');
    const genderGroup = document.getElementById('gender-group');
    const genderInput = document.getElementById('gender');
    const placeOfBirthGroup = document.getElementById('place-of-birth-group');
    const placeOfBirthInput = document.getElementById('place-of-birth');
    const fatherNameInput = document.getElementById('father-name');
    const motherNameInput = document.getElementById('mother-name');

    const originFieldsGroup = document.getElementById('origin-fields-group');
    const lgaInput = document.getElementById('local-government');
    const townInput = document.getElementById('origin-town');
    const homeAddressInput = document.getElementById('home-address');
    const whatsappInput = document.getElementById('whatsapp');
    const emailInput = document.getElementById('email');

    // Passport elements
    const passportDropzone = document.getElementById('passport-dropzone');
    const passportFileInput = document.getElementById('passport-file');
    const passportEmpty = document.getElementById('passport-empty');
    const passportPreviewWrap = document.getElementById('passport-preview-wrap');
    const passportThumb = document.getElementById('passport-thumb');
    const passportSizeBadge = document.getElementById('passport-size-badge');
    const btnChangePhoto = document.getElementById('btn-change-photo');

    // PIN elements
    const pinDots = document.querySelectorAll('.pin-dot');
    const keypadBtns = document.querySelectorAll('.keypad-btn');
    const btnSubmitPin = document.getElementById('modal-submit-pin');

    const NOTICES = {
        'Birth Certificate': 'Enter details exactly as you want them printed. Processing takes 3–12 hours and your certificate will be delivered via email and in-app.',
        'State of Origin': 'Upload a clear passport photograph on a plain white background (auto-compressed under 100 KB). Processing takes 3–12 hours.'
    };

    function randomHex(byteLen) {
        const bytes = new Uint8Array(byteLen);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    }

    function resetPassportState() {
        compressedPassportBlob = null;
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }
        passportFileInput.value = '';
        passportThumb.removeAttribute('src');
        passportEmpty.style.display = 'block';
        passportPreviewWrap.style.display = 'none';
    }

    // Center-crop to 35:45 ratio, paint white background, and compress to <= 95 KB JPEG
    async function compressPassportPhoto(file) {
        const MAX_TARGET_BYTES = 95 * 1024; // 95 KB
        const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

        if (!ALLOWED_MIMES.has(file.type)) {
            throw new Error('Please choose a JPG, PNG, or WebP passport photo.');
        }
        if (file.size > 15 * 1024 * 1024) {
            throw new Error('Image file is too large (max 15 MB before compression).');
        }

        const imgUrl = URL.createObjectURL(file);
        try {
            const img = await new Promise((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error('Could not read the selected image.'));
                el.src = imgUrl;
            });

            const srcW = img.naturalWidth;
            const srcH = img.naturalHeight;
            if (!srcW || !srcH || srcW < 100 || srcH < 100) {
                throw new Error('Passport photo resolution is too small. Please pick a clearer photo.');
            }

            // Center-crop to 35:45 portrait aspect ratio
            const targetRatio = 35 / 45;
            const srcRatio = srcW / srcH;
            let cropW = srcW;
            let cropH = srcH;
            let sx = 0;
            let sy = 0;

            if (srcRatio > targetRatio) {
                cropW = Math.round(srcH * targetRatio);
                sx = Math.round((srcW - cropW) / 2);
            } else {
                cropH = Math.round(srcW / targetRatio);
                // Bias slightly upward so head/face isn't clipped
                sy = Math.round((srcH - cropH) * 0.25);
            }

            const dimensions = [
                { w: 420, h: 540 },
                { w: 350, h: 450 },
                { w: 280, h: 360 }
            ];

            let finalBlob = null;
            let finalDims = dimensions[0];

            for (const dim of dimensions) {
                const canvas = document.createElement('canvas');
                canvas.width = dim.w;
                canvas.height = dim.h;
                const ctx = canvas.getContext('2d');
                if (!ctx) throw new Error('Image processing is not supported on this browser.');

                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, dim.w, dim.h);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, dim.w, dim.h);

                for (let q = 0.85; q >= 0.35; q -= 0.1) {
                    const blob = await new Promise(resolve =>
                        canvas.toBlob(b => resolve(b), 'image/jpeg', Number(q.toFixed(2)))
                    );
                    if (blob && blob.size <= MAX_TARGET_BYTES) {
                        finalBlob = blob;
                        finalDims = dim;
                        break;
                    }
                    finalBlob = blob;
                    finalDims = dim;
                }
                if (finalBlob && finalBlob.size <= MAX_TARGET_BYTES) break;
            }

            if (!finalBlob) throw new Error('Could not compress passport photo.');
            return { blob: finalBlob, width: finalDims.w, height: finalDims.h };
        } finally {
            URL.revokeObjectURL(imgUrl);
        }
    }

    passportDropzone.addEventListener('click', (e) => {
        if (e.target === btnChangePhoto) return;
        passportFileInput.click();
    });
    btnChangePhoto.addEventListener('click', (e) => {
        e.stopPropagation();
        passportFileInput.click();
    });

    passportFileInput.addEventListener('change', async () => {
        const file = passportFileInput.files && passportFileInput.files[0];
        if (!file) return;

        try {
            showToast('Optimizing passport photo...', 'success');
            const result = await compressPassportPhoto(file);
            compressedPassportBlob = result.blob;

            if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = URL.createObjectURL(result.blob);
            passportThumb.src = previewObjectUrl;

            const kb = Math.max(1, Math.round(result.blob.size / 1024));
            passportSizeBadge.textContent = `Ready • ${kb} KB (${result.width}×${result.height})`;
            passportEmpty.style.display = 'none';
            passportPreviewWrap.style.display = 'flex';
            showToast(`Passport compressed to ${kb} KB.`, 'success');
        } catch (err) {
            resetPassportState();
            showToast(err.message || 'Could not process passport photo.', 'error');
        }
    });

    function goToStep(stepNum) {
        document.querySelectorAll('.modal-step').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.dot').forEach(el => el.classList.remove('active'));
        document.getElementById(`step-${stepNum}`).classList.add('active');
        document.getElementById(`dot-${stepNum}`).classList.add('active');

        if (stepNum === 3) {
            currentPinInput = '';
            updatePinUI();
        }
    }

    function validateStep1() {
        const name = fullNameInput.value.trim();
        const dob = dobInput.value.trim();
        const father = fatherNameInput.value.trim();
        const mother = motherNameInput.value.trim();

        if (name.length < 3) { showToast('Enter the applicant full name.', 'error'); fullNameInput.focus(); return false; }
        if (!dob) { showToast('Select a valid date of birth.', 'error'); dobInput.focus(); return false; }

        if (selectedMode === 'birth') {
            if (!['Male', 'Female'].includes(genderInput.value)) {
                showToast('Select applicant gender.', 'error'); genderInput.focus(); return false;
            }
            if (placeOfBirthInput.value.trim().length < 2) {
                showToast('Enter place of birth (Town / Village).', 'error'); placeOfBirthInput.focus(); return false;
            }
        }

        if (father.length < 3) { showToast("Enter father's full name.", 'error'); fatherNameInput.focus(); return false; }
        if (mother.length < 3) { showToast("Enter mother's full name.", 'error'); motherNameInput.focus(); return false; }
        return true;
    }

    function validateStep2() {
        if (selectedMode === 'origin') {
            if (!stateSelect.value) { showToast('Select State of Origin.', 'error'); stateSelect.focus(); return false; }
            if (lgaInput.value.trim().length < 2) { showToast('Enter Local Government Area.', 'error'); lgaInput.focus(); return false; }
            if (townInput.value.trim().length < 2) { showToast('Enter Town / Village.', 'error'); townInput.focus(); return false; }
            if (homeAddressInput.value.trim().length < 5) { showToast('Enter full home address.', 'error'); homeAddressInput.focus(); return false; }
            if (!compressedPassportBlob) { showToast('Upload a white-background passport photo.', 'error'); return false; }
        }

        const phone = whatsappInput.value.replace(/\D/g, '');
        if (!/^0[789][01]\d{8}$/.test(phone)) {
            showToast('Enter a valid 11-digit Nigerian WhatsApp number.', 'error'); whatsappInput.focus(); return false;
        }
        const email = emailInput.value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            showToast('Enter a valid delivery email address.', 'error'); emailInput.focus(); return false;
        }
        if (currentBalance < selectedPrice) {
            showToast(`Insufficient wallet balance. You need ₦${selectedPrice.toLocaleString('en-NG')}.`, 'error');
            return false;
        }
        return true;
    }

    document.getElementById('btn-step-1-next').addEventListener('click', () => {
        if (validateStep1()) goToStep(2);
    });
    document.getElementById('btn-step-2-back').addEventListener('click', () => goToStep(1));
    document.getElementById('btn-step-2-next').addEventListener('click', () => {
        if (validateStep2()) goToStep(3);
    });
    document.getElementById('btn-step-3-back').addEventListener('click', () => goToStep(2));

    async function loadBalanceAndLivePrices() {
        const [{ data: wallet }, { data: livePrices }] = await Promise.all([
            window.db.from('wallets').select('balance').eq('user_id', user.id).single(),
            window.db.from('document_service_prices').select('service_type, price').eq('is_active', true)
        ]);

        if (wallet) {
            currentBalance = parseFloat(wallet.balance) || 0;
            userBalanceEl.textContent = `₦${currentBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
        }

        if (Array.isArray(livePrices) && livePrices.length > 0) {
            const priceMap = new Map();
            livePrices.forEach(row => {
                priceMap.set(String(row.service_type).trim().toLowerCase(), Number(row.price));
            });

            document.querySelectorAll('.service-card').forEach(card => {
                const svc = (card.getAttribute('data-service') || '').trim().toLowerCase();
                if (priceMap.has(svc)) {
                    const amt = priceMap.get(svc);
                    card.setAttribute('data-price', String(amt));
                    const priceEl = card.querySelector('.service-price');
                    if (priceEl) priceEl.textContent = `₦${amt.toLocaleString('en-NG')}`;
                }
            });
        }
    }

    await loadBalanceAndLivePrices();

    function closeModal() {
        serviceModal.classList.remove('active');
        setTimeout(() => { serviceModal.style.display = 'none'; }, 280);
    }

    document.getElementById('modal-close-trigger').addEventListener('click', closeModal);
    serviceModal.addEventListener('click', (e) => {
        if (e.target === serviceModal) closeModal();
    });

    document.querySelectorAll('.service-card').forEach(card => {
        card.addEventListener('click', () => {
            selectedService = card.getAttribute('data-service');
            selectedPrice = parseFloat(card.getAttribute('data-price'));
            selectedMode = card.getAttribute('data-type') || 'birth';

            modalTitle.textContent = selectedService;
            noticeText.textContent = NOTICES[selectedService] || '';
            document.getElementById('modal-pay-amt-pin').textContent = `₦${selectedPrice.toLocaleString('en-NG')}`;

            docForm.reset();
            resetPassportState();

            // Pre-fill user email for convenience
            if (user.email) emailInput.value = user.email;

            if (selectedMode === 'birth') {
                genderGroup.style.display = 'block';
                placeOfBirthGroup.style.display = 'block';
                originFieldsGroup.style.display = 'none';
            } else {
                genderGroup.style.display = 'none';
                placeOfBirthGroup.style.display = 'none';
                originFieldsGroup.style.display = 'block';
            }

            goToStep(1);
            serviceModal.style.display = 'flex';
            setTimeout(() => serviceModal.classList.add('active'), 10);
        });
    });

    function updatePinUI() {
        pinDots.forEach((dot, idx) => {
            if (idx < currentPinInput.length) dot.classList.add('filled');
            else dot.classList.remove('filled');
        });
        btnSubmitPin.disabled = currentPinInput.length !== 4;
    }

    keypadBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-val');
            if (val === 'back') currentPinInput = currentPinInput.slice(0, -1);
            else if (val && currentPinInput.length < 4) currentPinInput += val;
            updatePinUI();
        });
    });

    docForm.addEventListener('submit', (e) => e.preventDefault());

    btnSubmitPin.addEventListener('click', async () => {
        if (!/^\d{4}$/.test(currentPinInput)) {
            return showToast('Enter your 4-digit PIN.', 'error');
        }
        if (!validateStep1() || !validateStep2()) return;

        btnSubmitPin.disabled = true;
        btnSubmitPin.textContent = 'Processing...';

        let uploadedPassportPath = null;

        try {
            // Upload compressed passport right before RPC (cleaned up automatically if RPC fails)
            if (selectedMode === 'origin') {
                btnSubmitPin.textContent = 'Uploading Passport...';
                const path = `passports/${user.id}/${Date.now()}_${randomHex(4)}.jpg`;

                const { error: upErr } = await window.db.storage
                    .from('civil_documents')
                    .upload(path, compressedPassportBlob, {
                        contentType: 'image/jpeg',
                        upsert: false
                    });

                if (upErr) throw new Error('Passport upload failed. Please try again.');
                uploadedPassportPath = path;
            }

            btnSubmitPin.textContent = 'Confirming Order...';

            const { data, error } = await window.db.rpc('process_document_order', {
                p_service_type: selectedService,
                p_full_name: fullNameInput.value.trim(),
                p_date_of_birth: dobInput.value.trim(),
                p_father_full_name: fatherNameInput.value.trim(),
                p_mother_full_name: motherNameInput.value.trim(),
                p_whatsapp: whatsappInput.value.replace(/\D/g, ''),
                p_email: emailInput.value.trim().toLowerCase(),
                p_pin: currentPinInput,
                p_gender: selectedMode === 'birth' ? genderInput.value : null,
                p_place_of_birth: selectedMode === 'birth' ? placeOfBirthInput.value.trim() : null,
                p_state_of_origin: selectedMode === 'origin' ? stateSelect.value : null,
                p_local_government: selectedMode === 'origin' ? lgaInput.value.trim() : null,
                p_town: selectedMode === 'origin' ? townInput.value.trim() : null,
                p_home_address: selectedMode === 'origin' ? homeAddressInput.value.trim() : null,
                p_passport_path: uploadedPassportPath
            });

            if (error) throw error;

            createdOrderId = data.order_id;
            closeModal();
            document.getElementById('service-selection-view').style.display = 'none';
            document.getElementById('success-ref').textContent = data.order_reference;
            document.getElementById('success-service').textContent = data.service_type || selectedService;
            document.getElementById('success-applicant').textContent = fullNameInput.value.trim();
            document.getElementById('doc-success-card').style.display = 'block';

            await loadBalanceAndLivePrices();
        } catch (err) {
            // Remove orphan passport upload if debit/PIN failed
            if (uploadedPassportPath) {
                try {
                    await window.db.storage.from('civil_documents').remove([uploadedPassportPath]);
                } catch (_) { /* ignore */ }
            }
            currentPinInput = '';
            updatePinUI();
            showToast(err?.message || 'Order could not be completed.', 'error');
        } finally {
            btnSubmitPin.disabled = currentPinInput.length !== 4;
            btnSubmitPin.textContent = 'Pay Now';
        }
    });

    document.getElementById('btn-track-order').addEventListener('click', () => {
        if (createdOrderId) {
            window.location.href = `order-details.html?id=${encodeURIComponent(createdOrderId)}`;
        } else {
            window.location.href = 'orders.html';
        }
    });
});