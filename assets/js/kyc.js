document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    // Smart back navigation
    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const ref = document.referrer || '';
        if (ref.includes('/dashboard/fund/')) backBtn.href = '/dashboard/fund/index.html';
        else if (ref.includes('/dashboard/send/')) backBtn.href = '/dashboard/send/index.html';
        else if (ref.includes('/dashboard/airtime-to-cash/')) backBtn.href = '/dashboard/airtime-to-cash/index.html';
        else backBtn.href = '/dashboard/account/index.html';
    }

    const loadingEl = document.getElementById('kyc-loading');
    const contentEl = document.getElementById('kyc-content');

    const panelTier1 = document.getElementById('panel-tier1');
    const panelTier2Nin = document.getElementById('panel-tier2-nin');
    const panelTier2Selfie = document.getElementById('panel-tier2-selfie');
    const panelPending = document.getElementById('panel-pending');
    const panelVerified = document.getElementById('panel-verified');

    const t1First = document.getElementById('t1-first-name');
    const t1Last = document.getElementById('t1-last-name');
    const t1Bvn = document.getElementById('t1-bvn');
    const t1Dob = document.getElementById('t1-dob');
    const t1Gender = document.getElementById('t1-gender');
    const btnSubmitTier1 = document.getElementById('btn-submit-tier1');

    const t2Nin = document.getElementById('t2-nin');
    const t2Dob = document.getElementById('t2-dob');
    const t2Gender = document.getElementById('t2-gender');
    const t2ExtraDobGender = document.getElementById('t2-extra-dob-gender');
    const btnSubmitNin = document.getElementById('btn-submit-nin');

    const t2Address = document.getElementById('t2-address');
    const t2SelfieInput = document.getElementById('t2-selfie-input');
    const btnPickSelfie = document.getElementById('btn-pick-selfie');
    const passportPreview = document.getElementById('passport-preview');
    const selfieMeta = document.getElementById('selfie-meta');
    const btnSubmitSelfie = document.getElementById('btn-submit-selfie');

    let stateData = null;
    let compressedSelfieBlob = null;

    function fmtWhole(n) {
        return `₦${Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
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
            const l1 = document.createElementNS(svgNS, 'line'); l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(svgNS, 'line'); l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
            svg.appendChild(l1); svg.appendChild(l2);
        }
        iconWrap.appendChild(svg);
        toastText.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4500);
    }

    async function invokeKyc(bodyPayload) {
        const { data, error } = await window.db.functions.invoke('kyc-verify', {
            method: 'POST',
            body: bodyPayload
        });

        if (error) {
            let msg = error.message || 'Connection error. Please try again.';
            try {
                if (error.context && typeof error.context.json === 'function') {
                    const errBody = await error.context.json();
                    if (errBody && errBody.message) msg = errBody.message;
                }
            } catch (_) {}
            throw new Error(msg);
        }
        if (data && data.success === false) {
            throw new Error(data.message || 'Verification failed.');
        }
        return data;
    }

    async function compressToPassport(file) {
        const objUrl = URL.createObjectURL(file);
        try {
            const img = await new Promise((resolve, reject) => {
                const i = new Image();
                i.onload = () => resolve(i);
                i.onerror = () => reject(new Error('Could not read selected image.'));
                i.src = objUrl;
            });

            const size = 400;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas unavailable.');

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, size, size);

            const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
            const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2);
            const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

            const toBlob = (quality) =>
                new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));

            let blob = await toBlob(0.78);
            if (blob && blob.size > 450 * 1024) blob = await toBlob(0.58);
            if (!blob || blob.size === 0) throw new Error('Could not compress selfie.');

            return { blob, previewDataUrl: canvas.toDataURL('image/jpeg', 0.78) };
        } finally {
            URL.revokeObjectURL(objUrl);
        }
    }

    function renderTiers(tiers, currentTier) {
        const listEl = document.getElementById('tiers-list');
        listEl.textContent = '';

        const perksByTier = {
            0: ['9PSB funding account (auto on signup)', 'Airtime, Data, Cable TV, Electricity, Exams, JAMB & Documents'],
            1: ['Dedicated Aella MFB virtual account (fees capped at ₦500)', 'Higher 9PSB deposit cap + BVN identity badge'],
            2: ['External Bank Transfers unlocked', 'Airtime-to-Cash (MTN & Airtel) unlocked', 'Verified Passport Profile Photo & highest daily limit']
        };

        (tiers || []).forEach((t) => {
            const num = Number(t.tier);
            const card = document.createElement('div');
            card.className = 'tier-card' + (num === currentTier ? ' current' : num < currentTier ? ' completed' : '');

            const head = document.createElement('div');
            head.className = 'tier-head';

            const nameEl = document.createElement('div');
            nameEl.className = 'tier-name';
            nameEl.textContent = `Tier ${num} — ${t.name}`;

            const tag = document.createElement('span');
            if (num === currentTier) { tag.className = 'tier-tag cur'; tag.textContent = 'Current'; }
            else if (num < currentTier) { tag.className = 'tier-tag done'; tag.textContent = 'Completed'; }
            else { tag.className = 'tier-tag lock'; tag.textContent = 'Locked'; }
            head.append(nameEl, tag);

            const limitsRow = document.createElement('div');
            limitsRow.className = 'tier-limits-row';
            const dBox = document.createElement('div');
            const dLbl = document.createElement('span'); dLbl.textContent = 'Daily Limit';
            const dVal = document.createElement('strong'); dVal.textContent = fmtWhole(t.daily_limit);
            dBox.append(dLbl, dVal);

            const bBox = document.createElement('div');
            const bLbl = document.createElement('span'); bLbl.textContent = 'Max Balance';
            const bVal = document.createElement('strong'); bVal.textContent = fmtWhole(t.max_balance);
            bBox.append(bLbl, bVal);

            limitsRow.append(dBox, bBox);

            const ul = document.createElement('ul');
            ul.className = 'tier-perks';
            (perksByTier[num] || []).forEach((perk) => {
                const li = document.createElement('li');
                li.textContent = perk;
                ul.appendChild(li);
            });

            card.append(head, limitsRow, ul);
            listEl.appendChild(card);
        });
    }

    function renderUI(data) {
        stateData = data;
        const p = data.profile;
        const f = data.flags;
        const tiers = data.tiers || [];
        const currentTier = Number(p.kyc_tier || 0);
        const curTierCfg = tiers.find((t) => Number(t.tier) === currentTier) || { name: 'Starter', daily_limit: 30000, max_balance: 50000 };

        document.getElementById('hero-name').textContent = p.full_name || 'BRYT Pay User';
        document.getElementById('hero-tier-badge').textContent = `Tier ${currentTier} • ${curTierCfg.name}`;
        document.getElementById('hero-daily-limit').textContent = fmtWhole(curTierCfg.daily_limit);
        document.getElementById('hero-max-balance').textContent = fmtWhole(curTierCfg.max_balance);

        const heroAvatar = document.getElementById('hero-avatar');
        if (p.avatar_url && (currentTier >= 2 || p.kyc_status === 'pending_review')) {
            heroAvatar.textContent = '';
            const img = document.createElement('img');
            img.src = p.avatar_url;
            img.alt = 'Passport photo';
            heroAvatar.appendChild(img);
        }

        const statusBadge = document.getElementById('hero-status-badge');
        statusBadge.className = 'tier-pill';
        if (currentTier >= 2 && p.kyc_status === 'verified') {
            statusBadge.classList.add('ok'); statusBadge.textContent = 'Full KYC';
        } else if (p.kyc_status === 'pending_review') {
            statusBadge.classList.add('warn'); statusBadge.textContent = 'Pending Review';
        } else if (p.kyc_status === 'rejected') {
            statusBadge.classList.add('err'); statusBadge.textContent = 'Action Required';
        } else {
            statusBadge.classList.add('hidden');
        }

        [panelTier1, panelTier2Nin, panelTier2Selfie, panelPending, panelVerified].forEach((el) => el.classList.add('hidden'));

        if (currentTier >= 2 && p.kyc_status === 'verified') {
            panelVerified.classList.remove('hidden');
        } else if (p.kyc_status === 'pending_review') {
            if (p.avatar_url) {
                const pendPrev = document.getElementById('pending-selfie-preview');
                pendPrev.textContent = '';
                const img = document.createElement('img');
                img.src = p.avatar_url; img.alt = 'Submitted passport';
                pendPrev.appendChild(img);
            }
            panelPending.classList.remove('hidden');
        } else if (!p.bvn_verified || currentTier < 1 || !p.has_aella) {
            panelTier1.classList.remove('hidden');
            t1First.value = p.first_name || '';
            t1Last.value = p.last_name || '';

            const legacyNote = document.getElementById('t1-legacy-name-note');
            const lockedNote = document.getElementById('t1-locked-name-note');
            const feeBanner = document.getElementById('t1-fee-banner');

            if (f.can_edit_name_once) {
                t1First.readOnly = false; t1Last.readOnly = false;
                t1First.classList.remove('input-locked'); t1Last.classList.remove('input-locked');
                legacyNote.classList.remove('hidden'); lockedNote.classList.add('hidden');
            } else {
                t1First.readOnly = true; t1Last.readOnly = true;
                t1First.classList.add('input-locked'); t1Last.classList.add('input-locked');
                legacyNote.classList.add('hidden'); lockedNote.classList.remove('hidden');
            }

            if (p.date_of_birth) t1Dob.value = String(p.date_of_birth).slice(0, 10);
            if (p.gender) t1Gender.value = p.gender;

            const retryFee = Number(f.bvn_retry_fee ?? 100);
            const nextFee = Number(f.bvn_next_fee ?? 0);

            if (p.bvn_verified && !p.has_aella) {
                feeBanner.className = 'banner info';
                feeBanner.textContent = 'Your BVN is verified! Re-enter your BVN to finish generating your dedicated Aella MFB virtual account (₦0).';
                btnSubmitTier1.disabled = false;
                btnSubmitTier1.textContent = 'Generate Aella MFB Account';
            } else if (f.bvn_attempts_left <= 0) {
                feeBanner.className = 'banner err';
                feeBanner.textContent = 'Maximum BVN attempts (3) reached. Please contact BRYT Pay Support on WhatsApp (0915 337 5488).';
                btnSubmitTier1.disabled = true;
            } else if (nextFee > 0) {
                feeBanner.className = 'banner warn';
                feeBanner.textContent = `Retry fee: ${fmtWhole(nextFee)} will be deducted from your wallet (${f.bvn_attempts_left} attempt${f.bvn_attempts_left === 1 ? '' : 's'} remaining).`;
                btnSubmitTier1.disabled = false;
                btnSubmitTier1.textContent = `Pay ${fmtWhole(nextFee)} & Retry BVN Verification`;
            } else {
                feeBanner.className = 'banner info';
                feeBanner.textContent = `First BVN verification is FREE (₦0). Double-check your details match your bank BVN record — retries cost ${fmtWhole(retryFee)}.`;
                btnSubmitTier1.disabled = false;
                btnSubmitTier1.textContent = 'Verify BVN & Upgrade to Tier 1 (Free)';
            }
        } else if (!p.nin_verified) {
            panelTier2Nin.classList.remove('hidden');
            const feeNote = document.getElementById('t2-nin-fee-note');
            t2ExtraDobGender.classList.toggle('hidden', !f.needs_dob_gender_for_nin);
            t2Dob.required = Boolean(f.needs_dob_gender_for_nin);
            t2Gender.required = Boolean(f.needs_dob_gender_for_nin);

            const ninRetryFee = Number(f.nin_retry_fee ?? 100);
            const ninNextFee = Number(f.nin_next_fee ?? 0);

            if (f.nin_attempts_left <= 0) {
                feeNote.className = 'banner err';
                feeNote.textContent = 'Maximum NIN attempts (3) reached. Please contact BRYT Pay Support on WhatsApp (0915 337 5488).';
                btnSubmitNin.disabled = true;
            } else if (ninNextFee > 0) {
                feeNote.className = 'banner warn';
                feeNote.textContent = `Retry fee: ${fmtWhole(ninNextFee)} will be deducted from your wallet (${f.nin_attempts_left} attempt${f.nin_attempts_left === 1 ? '' : 's'} remaining).`;
                btnSubmitNin.disabled = false;
                btnSubmitNin.textContent = `Pay ${fmtWhole(ninNextFee)} & Retry NIN Verification`;
            } else {
                feeNote.className = 'banner info';
                feeNote.textContent = `First NIN verification is FREE (₦0). Double-check your 11-digit NIN — retries cost ${fmtWhole(ninRetryFee)}.`;
                btnSubmitNin.disabled = false;
                btnSubmitNin.textContent = 'Verify NIN (Free)';
            }
        } else {
            panelTier2Selfie.classList.remove('hidden');
            document.getElementById('t2-nin-last4').textContent = p.nin_last4 ? `(****${p.nin_last4})` : '';
            if (p.residential_address && !t2Address.value) t2Address.value = p.residential_address;

            const rejBanner = document.getElementById('t2-rejected-banner');
            if (p.kyc_status === 'rejected' && p.kyc_rejection_reason) {
                rejBanner.textContent = `Previous submission rejected: ${p.kyc_rejection_reason} — Please retake your passport selfie (₦0, no extra fee).`;
                rejBanner.classList.remove('hidden');
            } else {
                rejBanner.classList.add('hidden');
            }
        }

        renderTiers(tiers, currentTier);
        loadingEl.classList.add('hidden');
        contentEl.classList.remove('hidden');
    }

    async function loadKycStatus() {
        try {
            const data = await invokeKyc({ action: 'get_status' });
            renderUI(data);
        } catch (err) {
            loadingEl.textContent = err.message || 'Could not load KYC details right now.';
            showToast(err.message || 'Failed to load verification details.', 'error');
        }
    }

    t1Bvn.addEventListener('input', () => { t1Bvn.value = t1Bvn.value.replace(/\D/g, '').slice(0, 11); });
    t2Nin.addEventListener('input', () => { t2Nin.value = t2Nin.value.replace(/\D/g, '').slice(0, 11); });
    [t1First, t1Last].forEach((el) => {
        el.addEventListener('input', () => {
            if (!el.readOnly) el.value = el.value.replace(/[^A-Za-z'-]/g, '').slice(0, 35);
        });
    });

    // TIER 1 SUBMIT
    document.getElementById('form-tier1').addEventListener('submit', async (e) => {
        e.preventDefault();
        const bvn = t1Bvn.value.replace(/\D/g, '');
        if (!/^\d{11}$/.test(bvn)) return showToast('Enter a valid 11-digit BVN.', 'error');
        if (!t1Dob.value) return showToast('Select your Date of Birth.', 'error');
        if (!t1Gender.value) return showToast('Select your Gender.', 'error');

        const prevText = btnSubmitTier1.textContent;
        btnSubmitTier1.disabled = true;
        btnSubmitTier1.textContent = 'Verifying BVN...';

        try {
            const res = await invokeKyc({
                action: 'verify_tier1',
                first_name: t1First.value.trim(),
                last_name: t1Last.value.trim(),
                bvn,
                dob: t1Dob.value,
                gender: t1Gender.value
            });
            t1Bvn.value = '';
            showToast(res.message || 'Tier 1 verified!', 'success');
            await loadKycStatus();
        } catch (err) {
            showToast(err.message || 'BVN verification failed.', 'error');
            await loadKycStatus();
        } finally {
            btnSubmitTier1.textContent = prevText;
        }
    });

    // TIER 2 STEP 1: NIN SUBMIT
    document.getElementById('form-tier2-nin').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nin = t2Nin.value.replace(/\D/g, '');
        if (!/^\d{11}$/.test(nin)) return showToast('Enter a valid 11-digit NIN.', 'error');

        const payload = { action: 'verify_nin', nin };
        if (stateData?.flags?.needs_dob_gender_for_nin) {
            if (!t2Dob.value || !t2Gender.value) return showToast('Please enter your Date of Birth and Gender.', 'error');
            payload.dob = t2Dob.value;
            payload.gender = t2Gender.value;
        }

        const prevText = btnSubmitNin.textContent;
        btnSubmitNin.disabled = true;
        btnSubmitNin.textContent = 'Verifying NIN...';

        try {
            const res = await invokeKyc(payload);
            t2Nin.value = '';
            showToast(res.message || 'NIN verified!', 'success');
            await loadKycStatus();
        } catch (err) {
            showToast(err.message || 'NIN verification failed.', 'error');
            await loadKycStatus();
        } finally {
            btnSubmitNin.textContent = prevText;
        }
    });

    // PASSPORT SELFIE PICKER & 400x400 COMPRESSOR
    btnPickSelfie.addEventListener('click', () => t2SelfieInput.click());

    t2SelfieInput.addEventListener('change', async () => {
        const file = t2SelfieInput.files && t2SelfieInput.files[0];
        if (!file) return;

        selfieMeta.textContent = 'Compressing passport photo...';
        btnSubmitSelfie.disabled = true;

        try {
            const { blob, previewDataUrl } = await compressToPassport(file);
            compressedSelfieBlob = blob;

            passportPreview.textContent = '';
            const img = document.createElement('img');
            img.src = previewDataUrl;
            img.alt = 'Passport preview';
            passportPreview.appendChild(img);

            const kb = Math.max(1, Math.round(blob.size / 1024));
            selfieMeta.textContent = `Passport ready (400×400 JPEG • ${kb} KB)`;
            btnPickSelfie.textContent = 'Retake Passport Selfie';
            btnSubmitSelfie.disabled = false;
        } catch (err) {
            compressedSelfieBlob = null;
            selfieMeta.textContent = 'Could not process image. Please try another clear photo.';
            showToast(err.message || 'Image processing failed.', 'error');
        }
    });

    // TIER 2 STEP 2: SELFIE + ADDRESS SUBMIT
    document.getElementById('form-tier2-selfie').addEventListener('submit', async (e) => {
        e.preventDefault();
        const address = t2Address.value.trim();
        if (address.length < 10) return showToast('Enter your full residential address (at least 10 characters).', 'error');
        if (!compressedSelfieBlob) return showToast('Please take or upload a clear passport selfie first.', 'error');

        btnSubmitSelfie.disabled = true;
        btnSubmitSelfie.textContent = 'Uploading Submission...';

        try {
            const fd = new FormData();
            fd.append('action', 'submit_tier2_selfie');
            fd.append('residential_address', address);
            fd.append('selfie', compressedSelfieBlob, 'passport.jpg');

            const res = await invokeKyc(fd);
            compressedSelfieBlob = null;
            showToast(res.message || 'Submitted for review!', 'success');
            await loadKycStatus();
        } catch (err) {
            showToast(err.message || 'Could not submit passport selfie.', 'error');
            btnSubmitSelfie.disabled = false;
            btnSubmitSelfie.textContent = 'Submit for Tier 2 Approval';
        }
    });

    await loadKycStatus();
});