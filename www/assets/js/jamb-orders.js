document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/orders/')
            ? '/dashboard/orders/index.html'
            : '/dashboard/jamb/index.html';
    }

    const container = document.getElementById('orders-container');

    const { data, error } = await window.db
        .from('jamb_orders')
        .select('id, service_type, jamb_registration_number, amount, status, created_at')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });

    container.textContent = '';

    if (error || !data || data.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding: 40px 20px; text-align: center; color: #64748b; font-size: 0.85rem; font-weight: 600;';
        empty.textContent = 'No transactions found.';
        container.appendChild(empty);
        return;
    }

    data.forEach(order => {
        const dateObj = new Date(order.created_at);
        const dateStr = dateObj.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

        let statusStyle = 'background: #fef9c3; color: #a16207; border: 1px solid #fef08a;';
        let statusText = 'Pending';
        const st = (order.status || '').toUpperCase();

        if (st.includes('REFUND')) { statusStyle = 'background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0;'; statusText = 'Refunded'; }
        else if (st.includes('FAIL')) { statusStyle = 'background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca;'; statusText = 'Failed'; }
        else if (st.includes('COMPLETE') || st.includes('SUCCESS')) { statusStyle = 'background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0;'; statusText = 'Processed'; }
        else if (st.includes('PROCESS')) { statusStyle = 'background: #fef9c3; color: #a16207; border: 1px solid #fef08a;'; statusText = 'Processing'; }

        const row = document.createElement('a');
        row.href = `order-details.html?id=${encodeURIComponent(order.id)}`;
        row.className = 'tx-row';
        row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 14px 12px; border-bottom: 1px solid var(--border-light); gap: 10px; cursor: pointer; text-decoration: none;';

        const left = document.createElement('div');
        left.className = 'tx-left';
        left.style.cssText = 'display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1;';

        const brand = document.createElement('div');
        brand.className = 'tx-brand';
        brand.style.cssText = 'width: 36px; height: 36px; border-radius: 12px; background: var(--bg-color); border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; padding: 4px;';
        const img = document.createElement('img');
        img.src = '../../assets/img/jamb-logo.png';
        img.alt = 'JAMB';
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;';
        brand.appendChild(img);

        const info = document.createElement('div');
        info.style.cssText = 'min-width: 0; flex: 1;';
        const titleEl = document.createElement('div');
        titleEl.style.cssText = 'font-weight: 700; font-size: 0.85rem; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2;';
        titleEl.textContent = order.service_type || 'JAMB SERVICE';

        const metaEl = document.createElement('div');
        metaEl.style.cssText = 'font-size: 0.68rem; color: #64748b; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 4px;';
        metaEl.textContent = `${dateStr} • Reg: ${order.jamb_registration_number || 'N/A'}`;

        info.appendChild(titleEl);
        info.appendChild(metaEl);
        left.appendChild(brand);
        left.appendChild(info);

        const right = document.createElement('div');
        right.className = 'tx-right';
        right.style.cssText = 'text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px;';

        const amtEl = document.createElement('div');
        amtEl.style.cssText = 'font-weight: 800; font-size: 0.95rem; color: var(--text-main); letter-spacing: -0.3px; white-space: nowrap;';
        amtEl.textContent = `₦${(parseFloat(order.amount) || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

        const badge = document.createElement('span');
        badge.style.cssText = `display: inline-block; font-size: 0.65rem; font-weight: 700; padding: 3px 8px; border-radius: 12px; text-transform: capitalize; ${statusStyle}`;
        badge.textContent = statusText;

        right.appendChild(amtEl);
        right.appendChild(badge);

        row.appendChild(left);
        row.appendChild(right);
        container.appendChild(row);
    });
});