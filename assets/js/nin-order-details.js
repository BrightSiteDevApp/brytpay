document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/orders/')
            ? '/dashboard/orders/index.html'
            : '/dashboard/nin/orders.html';
    }

    const urlParams = new URLSearchParams(window.location.search);
    const orderId = (urlParams.get('id') || '').trim();
    const orderRef = (urlParams.get('ref') || '').trim();
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    let query = window.db.from('nin_orders').select('*').eq('user_id', session.user.id);
    if (orderRef && /^[A-Z0-9_-]{4,40}$/i.test(orderRef)) {
        query = query.eq('order_reference', orderRef);
    } else if (UUID_RE.test(orderId)) {
        query = query.eq('id', orderId);
    } else {
        window.location.replace('orders.html');
        return;
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) { alert('Order not found.'); window.location.replace('orders.html'); return; }

    const dateObj = new Date(data.created_at);
    document.getElementById('sum-title').textContent = data.service_type;
    document.getElementById('sum-price').textContent = `₦${(parseFloat(data.amount) || 0).toLocaleString('en-NG')}`;
    document.getElementById('sum-ref').textContent = data.order_reference;
    document.getElementById('sum-amount').textContent = `₦${(parseFloat(data.amount) || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
    document.getElementById('sum-date').textContent = `${dateObj.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })} - ${dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).toLowerCase()}`;

    const statusBadge = document.getElementById('sum-status');
    const st = (data.status || '').toUpperCase();

    if (st.includes('REFUND')) {
        statusBadge.textContent = 'Refunded';
        statusBadge.style.cssText = 'background: rgba(21, 128, 61, 0.1); color: #16a34a; border: 1px solid rgba(21, 128, 61, 0.2);';
    } else if (st.includes('FAIL')) {
        statusBadge.textContent = 'Failed';
        statusBadge.style.cssText = 'background: rgba(220, 38, 38, 0.1); color: #dc2626; border: 1px solid rgba(220, 38, 38, 0.2);';
    } else if (st.includes('COMPLETE') || st.includes('SUCCESS')) {
        statusBadge.textContent = 'Ready';
        statusBadge.style.cssText = 'background: rgba(21, 128, 61, 0.1); color: #16a34a; border: 1px solid rgba(21, 128, 61, 0.2);';
    } else {
        statusBadge.textContent = 'Processing';
        statusBadge.style.cssText = 'background: rgba(202, 138, 4, 0.1); color: #ca8a04; border: 1px solid rgba(202, 138, 4, 0.2);';
    }

    const btnOpenQuery = document.getElementById('btn-open-query');
    if (!st.includes('COMPLETE') && !st.includes('SUCCESS')) {
        btnOpenQuery.disabled = true;
        btnOpenQuery.textContent = 'Unavailable';
        btnOpenQuery.style.opacity = '0.5';
        btnOpenQuery.style.cursor = 'not-allowed';
    }

    const dlBtn = document.getElementById('btn-download-doc');
    if ((st.includes('COMPLETE') || st.includes('SUCCESS')) && data.document_path) {
        dlBtn.disabled = false;
        dlBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> View Slip';

        dlBtn.addEventListener('click', async () => {
            dlBtn.disabled = true;
            dlBtn.textContent = 'Loading...';

            try {
                const { data: urlData } = await window.db.storage.from('nin_documents').createSignedUrl(data.document_path, 60);
                if (!urlData || !urlData.signedUrl) throw new Error('Could not generate document link');

                if (window.Capacitor !== undefined) {
                    window.open(urlData.signedUrl, '_system', 'noopener,noreferrer');
                    dlBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg> Opened';
                } else {
                    const response = await fetch(urlData.signedUrl);
                    const blob = await response.blob();
                    const localUrl = window.URL.createObjectURL(blob);

                    const safeId = String(data.identifier_value || data.order_reference || 'SLIP').replace(/[^a-zA-Z0-9_-]/g, '_');
                    const ext = String(data.document_path.split('.').pop() || 'pdf').replace(/[^a-zA-Z0-9]/g, '');
                    const a = document.createElement('a');
                    a.style.display = 'none';
                    a.href = localUrl;
                    a.download = `BRYT_NIN_${safeId}.${ext}`;
                    document.body.appendChild(a);
                    a.click();

                    setTimeout(() => window.URL.revokeObjectURL(localUrl), 5000);
                    document.body.removeChild(a);
                    dlBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg> Downloaded';
                }
            } catch (_) {
                alert('Document load failed. Please check your internet connection.');
                dlBtn.textContent = 'Try Again';
            } finally {
                dlBtn.disabled = false;
            }
        });
    }

    const overlay = document.getElementById('query-overlay');
    btnOpenQuery.addEventListener('click', () => {
        if (!st.includes('COMPLETE') && !st.includes('SUCCESS')) return;
        document.getElementById('q-name').textContent = data.customer_full_name;
        document.getElementById('q-reg').textContent = data.identifier_value;
        document.getElementById('q-year').textContent = data.identifier_type === 'PHONE_NUMBER' ? 'Phone Number' : 'NIN';

        overlay.style.display = 'flex';
        setTimeout(() => overlay.classList.add('active'), 10);
    });

    const closeModal = () => {
        overlay.classList.remove('active');
        setTimeout(() => { overlay.style.display = 'none'; }, 300);
    };

    document.getElementById('btn-close-query').addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });

    let isSubmittingQuery = false;
    document.getElementById('btn-submit-query').addEventListener('click', async () => {
        if (isSubmittingQuery) return;
        const msg = document.getElementById('q-message').value.trim().slice(0, 500);
        if (!msg) { alert('Please describe your issue.'); return; }

        const btn = document.getElementById('btn-submit-query');
        isSubmittingQuery = true;
        btn.disabled = true;
        btn.textContent = 'Submitting...';

        try {
            const { error: qErr } = await window.db.from('nin_queries').insert({
                order_id: data.id,
                user_id: session.user.id,
                message: msg
            });
            if (qErr) throw qErr;

            alert('Query submitted successfully!');
            closeModal();
            document.getElementById('q-message').value = '';
        } catch (_) {
            alert('Failed to submit query. Please try again.');
        } finally {
            isSubmittingQuery = false;
            btn.disabled = false;
            btn.textContent = 'Submit Query';
        }
    });
});