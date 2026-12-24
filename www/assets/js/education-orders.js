document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/orders/')
            ? '/dashboard/orders/index.html'
            : '/dashboard/education/index.html';
    }

    const container = document.getElementById('orders-container');

    const EXAM_LABELS = {
        waec: 'WAEC Scratch Card',
        neco: 'NECO Result Token',
        nabteb: 'NABTEB Scratch Card',
        nbais: 'NBAIS Scratch Card',
        examinify: 'EXAMINIFY Biometric Token'
    };

    async function loadPINOrders() {
        const { data, error } = await window.db
            .from('transactions')
            .select('id, provider, service_type, admin_notes, reference, external_reference, amount, created_at')
            .eq('user_id', session.user.id)
            .eq('status', 'successful')
            .like('admin_notes', '%PIN Details%')
            .order('created_at', { ascending: false });

        container.textContent = '';

        if (error || !data || data.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'padding: 40px 20px; text-align: center; color: #64748b; font-size: 0.85rem; font-weight: 600;';
            empty.textContent = 'No Education PINs found.';
            container.appendChild(empty);
            return;
        }

        data.forEach(tx => {
            const txStr = `${tx.provider || ''} ${tx.service_type || ''} ${tx.admin_notes || ''}`.toLowerCase();
            let examType = 'waec';
            if (txStr.includes('examinify')) examType = 'examinify';
            else if (txStr.includes('nbais')) examType = 'nbais';
            else if (txStr.includes('nabteb')) examType = 'nabteb';
            else if (txStr.includes('neco')) examType = 'neco';
            else if (txStr.includes('waec')) examType = 'waec';

            const displayTitle = EXAM_LABELS[examType] || `${examType.toUpperCase()} Result Checker`;
            const dateObj = new Date(tx.created_at);
            const dateStr = dateObj.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            const refClean = String(tx.reference || tx.external_reference || tx.id.slice(0, 8).toUpperCase());
            const refDisplay = refClean.length > 15 ? `${refClean.slice(0, 8)}...` : refClean;

            const row = document.createElement('a');
            row.href = `order-details.html?id=${encodeURIComponent(tx.id)}`;
            row.className = 'tx-row';
            row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 14px 12px; border-bottom: 1px solid var(--border-light); gap: 10px; cursor: pointer; text-decoration: none;';

            const left = document.createElement('div');
            left.className = 'tx-left';
            left.style.cssText = 'display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1;';

            const brand = document.createElement('div');
            brand.className = 'tx-brand';
            brand.style.cssText = 'width: 36px; height: 36px; border-radius: 12px; background: #ffffff; border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; padding: 4px;';
            const img = document.createElement('img');
            img.src = `../../assets/img/${examType}-logo.png`;
            img.alt = examType;
            img.style.cssText = 'width:100%;height:100%;object-fit:contain;';
            img.onerror = () => { img.onerror = null; img.src = '../../assets/img/brytpay-logo1.png'; };
            brand.appendChild(img);

            const info = document.createElement('div');
            info.style.cssText = 'min-width: 0; flex: 1;';
            const titleEl = document.createElement('div');
            titleEl.style.cssText = 'font-weight: 700; font-size: 0.85rem; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2;';
            titleEl.textContent = displayTitle;

            const metaEl = document.createElement('div');
            metaEl.style.cssText = 'font-size: 0.68rem; color: #64748b; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 4px;';
            metaEl.textContent = `${dateStr} • Ref: ${refDisplay}`;

            info.appendChild(titleEl);
            info.appendChild(metaEl);
            left.appendChild(brand);
            left.appendChild(info);

            const right = document.createElement('div');
            right.className = 'tx-right';
            right.style.cssText = 'text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 6px;';

            const amtEl = document.createElement('div');
            amtEl.style.cssText = 'font-weight: 800; font-size: 0.95rem; color: var(--text-main); letter-spacing: -0.3px; white-space: nowrap;';
            amtEl.textContent = `₦${(parseFloat(tx.amount) || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

            const badge = document.createElement('span');
            badge.style.cssText = 'display: inline-block; font-size: 0.65rem; font-weight: 700; padding: 3px 8px; border-radius: 12px; text-transform: capitalize; background: rgba(21, 128, 61, 0.1); color: #16a34a; border: 1px solid rgba(21, 128, 61, 0.2);';
            badge.textContent = 'Completed';

            right.appendChild(amtEl);
            right.appendChild(badge);

            row.appendChild(left);
            row.appendChild(right);
            container.appendChild(row);
        });
    }

    await loadPINOrders();
});