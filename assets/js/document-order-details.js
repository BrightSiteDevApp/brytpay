document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.href = '/auth/login.html'; return; }

    const params = new URLSearchParams(window.location.search);
    const orderId = (params.get('id') || '').trim();
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!UUID_RE.test(orderId)) {
        window.location.href = 'orders.html';
        return;
    }

    const { data: order, error } = await window.db
        .from('document_orders')
        .select('*')
        .eq('id', orderId)
        .eq('user_id', session.user.id)
        .maybeSingle();

    if (error || !order) {
        alert('Order not found.');
        window.location.href = 'orders.html';
        return;
    }

    document.getElementById('sum-title').textContent = order.service_type;
    document.getElementById('sum-price').textContent = `₦${Number(order.amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
    document.getElementById('sum-ref').textContent = order.order_reference;
    document.getElementById('sum-name').textContent = order.full_name;
    document.getElementById('sum-dob').textContent = order.date_of_birth || '---';
    document.getElementById('sum-date').textContent = new Date(order.created_at).toLocaleString('en-NG', {
        day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });

    const statusEl = document.getElementById('sum-status');
    const st = String(order.status || 'PAID').toUpperCase();
    statusEl.className = `status-pill ${st === 'COMPLETED' ? 'st-completed' : (st === 'FAILED' || st === 'REFUND_PENDING' ? 'st-failed' : 'st-processing')}`;
    statusEl.textContent = st === 'PAID' ? 'PROCESSING' : st.replace('_', ' ');

    if (order.customer_note) {
        document.getElementById('customer-note-body').textContent = order.customer_note;
        document.getElementById('customer-note-banner').style.display = 'block';
    }

    // Query sheet values
    document.getElementById('q-ref').textContent = order.order_reference;
    document.getElementById('q-service').textContent = order.service_type;
    document.getElementById('q-name').textContent = order.full_name;

    // Download Completed Document (Private Signed URL)
    const btnDownload = document.getElementById('btn-download-doc');
    const downloadLabel = document.getElementById('download-btn-label');

    if (st === 'COMPLETED' && order.document_path) {
        btnDownload.disabled = false;
        downloadLabel.textContent = 'Download Document';

        btnDownload.addEventListener('click', async () => {
            btnDownload.disabled = true;
            downloadLabel.textContent = 'Preparing...';
            try {
                const { data: signed, error: signErr } = await window.db.storage
                    .from('civil_documents')
                    .createSignedUrl(order.document_path, 60, { download: true });

                if (signErr || !signed?.signedUrl) {
                    throw new Error('Could not generate secure download link.');
                }
                window.location.href = signed.signedUrl;
            } catch (err) {
                alert(err.message || 'Download failed. Please try again.');
            } finally {
                btnDownload.disabled = false;
                downloadLabel.textContent = 'Download Document';
            }
        });
    } else if (st === 'FAILED' || st === 'REFUND_PENDING') {
        downloadLabel.textContent = 'Refunded';
    }

    // Query Sheet Controls
    const overlay = document.getElementById('query-overlay');
    const openQuery = () => {
        overlay.style.display = 'flex';
        setTimeout(() => overlay.classList.add('active'), 10);
    };
    const closeQuery = () => {
        overlay.classList.remove('active');
        setTimeout(() => { overlay.style.display = 'none'; }, 300);
    };

    document.getElementById('btn-open-query').addEventListener('click', openQuery);
    document.getElementById('btn-close-query').addEventListener('click', closeQuery);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeQuery(); });

    document.getElementById('btn-submit-query').addEventListener('click', () => {
        const msg = document.getElementById('q-message').value.trim();
        if (!msg) return alert('Please describe your issue first.');

        const text =
            `Hello BRYT Pay Support,\n` +
            `Document Order Query:\n` +
            `Ref: ${order.order_reference}\n` +
            `Service: ${order.service_type}\n` +
            `Applicant: ${order.full_name}\n\n` +
            `Message: ${msg}`;

        window.open(`https://wa.me/2349153375488?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
        closeQuery();
    });
});