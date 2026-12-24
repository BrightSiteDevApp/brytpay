document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.href = '/auth/login.html'; return; }

    const container = document.getElementById('orders-container');

    const { data: orders, error } = await window.db
        .from('document_orders')
        .select('id, order_reference, service_type, full_name, amount, status, created_at')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(50);

    container.textContent = '';

    if (error) {
        const msg = document.createElement('div');
        msg.style.cssText = 'padding: 32px 16px; text-align: center; color: #ef4444; font-size: 0.82rem; font-weight: 700;';
        msg.textContent = 'Could not load your document orders right now.';
        container.appendChild(msg);
        return;
    }

    if (!orders || orders.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding: 40px 20px; text-align: center; color: #64748b; font-size: 0.84rem; font-weight: 600;';
        empty.textContent = 'You have not placed any document orders yet.';
        container.appendChild(empty);
        return;
    }

    orders.forEach(order => {
        const row = document.createElement('a');
        row.className = 'tx-row';
        row.href = `order-details.html?id=${encodeURIComponent(order.id)}`;

        const left = document.createElement('div');
        left.className = 'tx-left';

        const iconWrap = document.createElement('div');
        iconWrap.className = 'tx-icon';
        iconWrap.style.cssText = 'background: #ffffff; border: 1px solid var(--border-light); padding: 6px; overflow: hidden;';

        const img = document.createElement('img');
        img.src = '../../assets/img/brytpay-logo1.png';
        img.alt = 'BRYT Pay';
        img.style.cssText = 'width: 100%; height: 100%; object-fit: contain; display: block;';
        img.onerror = () => {
            img.onerror = null;
            img.src = '../../assets/img/brytpay-logo.png';
        };
        iconWrap.appendChild(img);

        const info = document.createElement('div');
        info.className = 'tx-info';

        const title = document.createElement('div');
        title.className = 'tx-title';
        title.textContent = order.service_type || 'Official Document';

        const dateStr = new Date(order.created_at).toLocaleDateString('en-NG', {
            day: 'numeric', month: 'short', year: 'numeric'
        });
        const meta = document.createElement('div');
        meta.className = 'tx-meta';
        meta.textContent = `${order.full_name || 'Applicant'} • ${dateStr}`;

        info.appendChild(title);
        info.appendChild(meta);
        left.appendChild(iconWrap);
        left.appendChild(info);

        const right = document.createElement('div');
        right.className = 'tx-right';

        const amt = document.createElement('div');
        amt.className = 'tx-amount';
        amt.textContent = `₦${Number(order.amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        const badge = document.createElement('span');
        const st = String(order.status || 'PAID').toUpperCase();
        badge.className = `status-pill ${st === 'COMPLETED' ? 'st-completed' : (st === 'FAILED' || st === 'REFUND_PENDING' ? 'st-failed' : 'st-processing')}`;
        badge.textContent = st === 'PAID' ? 'PROCESSING' : st.replace('_', ' ');

        right.appendChild(amt);
        right.appendChild(badge);

        row.appendChild(left);
        row.appendChild(right);
        container.appendChild(row);
    });
});