document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const userEmail = (session.user.email || '').trim().toLowerCase();
    const { data: adminRecord } = await window.db
        .from('admins')
        .select('email')
        .ilike('email', userEmail)
        .maybeSingle();

    if (!adminRecord) {
        alert('Security Alert: Admin privileges required.');
        window.location.replace('/dashboard/');
        return;
    }

    const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
    const ALLOWED_EXTS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

    const tbody = document.getElementById('admin-orders-body');
    const modal = document.getElementById('admin-modal');
    const statusSelect = document.getElementById('update-status');
    const customerNoteInput = document.getElementById('update-customer-note');
    const notesInput = document.getElementById('update-notes');
    const uploadSection = document.getElementById('upload-section');
    const fileInput = document.getElementById('document-upload');
    const saveBtn = document.getElementById('modal-save');
    const searchInput = document.getElementById('search-orders');

    let allOrders = [];
    let currentOrder = null;

    statusSelect.addEventListener('change', () => {
        uploadSection.style.display = statusSelect.value === 'COMPLETED' ? 'block' : 'none';
        if (statusSelect.value !== 'COMPLETED') fileInput.value = '';
    });

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            const q = searchInput.value.trim().toLowerCase();
            if (!q) return renderOrders(allOrders);
            const filtered = allOrders.filter(o =>
                (o.order_reference || '').toLowerCase().includes(q) ||
                (o.jamb_registration_number || '').toLowerCase().includes(q) ||
                (o.customer_full_name || '').toLowerCase().includes(q) ||
                (o.service_type || '').toLowerCase().includes(q)
            );
            renderOrders(filtered);
        });
    }

    function renderEmptyRow(msg, color = '') {
        tbody.textContent = '';
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 3;
        td.style.cssText = `text-align: center; padding: 20px;${color ? ` color: ${color};` : ''}`;
        td.textContent = msg;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    function renderOrders(ordersToRender) {
        tbody.textContent = '';
        if (!ordersToRender || ordersToRender.length === 0) {
            renderEmptyRow('No orders found.');
            return;
        }

        ordersToRender.forEach(order => {
            const badgeClass = order.status === 'COMPLETED'
                ? 'badge-completed'
                : (order.status === 'PROCESSING' || order.status === 'PAID' ? 'badge-processing' : 'badge-failed');

            const tr = document.createElement('tr');

            const tdSvc = document.createElement('td');
            const svcCol = document.createElement('div');
            svcCol.className = 'service-col';

            const img = document.createElement('img');
            img.src = '../../assets/img/jamb-logo.png';
            img.style.width = '24px';
            img.alt = 'JAMB';
            img.onerror = () => { img.onerror = null; img.src = '../../assets/img/brytpay-logo1.png'; };

            const svcSpan = document.createElement('span');
            svcSpan.textContent = order.service_type || 'JAMB';

            svcCol.appendChild(img);
            svcCol.appendChild(svcSpan);
            tdSvc.appendChild(svcCol);

            const tdRef = document.createElement('td');
            const refSpan = document.createElement('span');
            refSpan.className = 'order-ref';
            refSpan.textContent = order.order_reference || '---';
            tdRef.appendChild(refSpan);

            const tdStatus = document.createElement('td');
            const stSpan = document.createElement('span');
            stSpan.className = `status-badge ${badgeClass}`;
            stSpan.textContent = order.status || 'PAID';
            tdStatus.appendChild(stSpan);

            tr.appendChild(tdSvc);
            tr.appendChild(tdRef);
            tr.appendChild(tdStatus);

            tr.addEventListener('click', () => {
                currentOrder = order;
                fileInput.value = '';
                document.getElementById('modal-order-ref').textContent = order.order_reference || '---';
                document.getElementById('modal-name').textContent = order.customer_full_name || '---';
                document.getElementById('modal-reg').textContent = order.jamb_registration_number || 'N/A';
                document.getElementById('modal-whatsapp').textContent = order.whatsapp_number || 'N/A';
                document.getElementById('modal-email').textContent = order.email || 'N/A';

                statusSelect.value = order.status;
                if (customerNoteInput) customerNoteInput.value = order.customer_note || '';
                notesInput.value = order.admin_notes || '';
                uploadSection.style.display = order.status === 'COMPLETED' ? 'block' : 'none';
                modal.style.display = 'flex';
            });
            tbody.appendChild(tr);
        });
    }

    async function loadAdminOrders() {
        const { data, error } = await window.db.rpc('admin_get_all_jamb_orders');
        if (error) {
            renderEmptyRow(`Could not load orders: ${error.message}`, '#ef4444');
            return;
        }
        allOrders = data || [];
        renderOrders(allOrders);
    }

    document.getElementById('modal-cancel').addEventListener('click', () => { modal.style.display = 'none'; });

    saveBtn.addEventListener('click', async () => {
        if (!currentOrder) return;
        const newStatus = statusSelect.value;
        let documentPath = null;

        if (newStatus === 'COMPLETED' && !currentOrder.document_path && fileInput.files.length === 0) {
            return alert('You must upload the document to mark this order as COMPLETED.');
        }

        if (
            ['FAILED', 'REFUND_PENDING'].includes(newStatus) &&
            !['FAILED', 'REFUND_PENDING'].includes(currentOrder.status)
        ) {
            const ok = confirm(
                `Mark ${currentOrder.order_reference} as ${newStatus} and automatically refund the customer's wallet?`
            );
            if (!ok) return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
            if (newStatus === 'COMPLETED' && fileInput.files.length > 0) {
                const file = fileInput.files[0];
                const fileExt = (file.name.split('.').pop() || '').toLowerCase();
                if (!ALLOWED_EXTS.has(fileExt)) {
                    throw new Error('Only PDF, JPG, JPEG, or PNG files are permitted.');
                }
                if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
                    throw new Error('File must be under 10 MB.');
                }

                saveBtn.textContent = 'Uploading Document...';
                const filePath = `${currentOrder.user_id}/${currentOrder.id}.${fileExt}`;

                const { error: uploadError } = await window.db.storage
                    .from('jamb_documents')
                    .upload(filePath, file, { upsert: true });

                if (uploadError) throw new Error('Document upload failed. Ensure "jamb_documents" bucket exists.');
                documentPath = filePath;
            }

            saveBtn.textContent = 'Finalizing...';
            const { error: rpcError } = await window.db.rpc('admin_update_jamb_status', {
                p_order_id: currentOrder.id,
                p_status: newStatus,
                p_notes: notesInput.value.trim() || null,
                p_doc_path: documentPath || currentOrder.document_path || null,
                p_customer_note: customerNoteInput ? (customerNoteInput.value.trim() || null) : null
            });

            if (rpcError) throw rpcError;

            alert(`Order updated to ${newStatus}. Email webhook triggered!`);
            modal.style.display = 'none';
            await loadAdminOrders();
        } catch (err) {
            alert(err?.message || 'Could not update order.');
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save & Dispatch';
        }
    });

    loadAdminOrders();
});