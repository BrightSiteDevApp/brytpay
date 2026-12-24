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
    const PROVIDER_LOGOS = {
        waec: 'waec-logo.png',
        neco: 'neco-logo.png',
        nabteb: 'nabteb-logo.png',
        nbais: 'nbais-logo.png'
    };

    const tbody = document.getElementById('admin-orders-body');
    const modal = document.getElementById('admin-modal');
    const statusSelect = document.getElementById('update-status');
    const uploadSection = document.getElementById('upload-section');
    const fileInput = document.getElementById('document-upload');
    const saveBtn = document.getElementById('modal-save');

    let currentOrder = null;

    statusSelect.addEventListener('change', () => {
        uploadSection.style.display = statusSelect.value === 'COMPLETED' ? 'block' : 'none';
        if (statusSelect.value !== 'COMPLETED') fileInput.value = '';
    });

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

    async function loadAdminOrders() {
        const { data, error } = await window.db.rpc('admin_get_all_exam_cert_orders');
        if (error) {
            renderEmptyRow(`Could not load orders: ${error.message}`, '#ef4444');
            return;
        }
        if (!data || data.length === 0) {
            renderEmptyRow('No orders found.');
            return;
        }

        tbody.textContent = '';
        data.forEach(order => {
            const badgeClass = order.status === 'COMPLETED'
                ? 'badge-completed'
                : (order.status === 'PROCESSING' ? 'badge-processing' : 'badge-failed');

            const providerKey = String(order.service_provider || '').trim().toLowerCase();
            const logoFile = Object.hasOwn(PROVIDER_LOGOS, providerKey)
                ? PROVIDER_LOGOS[providerKey]
                : 'brytpay-logo1.png';

            const tr = document.createElement('tr');

            const tdSvc = document.createElement('td');
            const svcCol = document.createElement('div');
            svcCol.className = 'service-col';

            const img = document.createElement('img');
            img.src = `../../assets/img/${logoFile}`;
            img.className = 'exam-logo';
            img.alt = 'Exam Provider';
            img.onerror = () => { img.onerror = null; img.src = '../../assets/img/brytpay-logo1.png'; };

            const svcSpan = document.createElement('span');
            svcSpan.textContent = `${order.service_provider || 'Exam'} Cert`;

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
            stSpan.textContent = order.status || 'PROCESSING';
            tdStatus.appendChild(stSpan);

            tr.appendChild(tdSvc);
            tr.appendChild(tdRef);
            tr.appendChild(tdStatus);

            tr.addEventListener('click', () => {
                currentOrder = order;
                fileInput.value = '';
                document.getElementById('modal-order-ref').textContent = order.order_reference || '---';
                document.getElementById('modal-name').textContent = order.customer_full_name || '---';
                document.getElementById('modal-candidate-no').textContent = order.candidate_number || '---';
                document.getElementById('modal-year').textContent = order.exam_year || '---';
                document.getElementById('modal-type').textContent = order.exam_type || '---';
                statusSelect.value = order.status;
                document.getElementById('update-notes').value = order.admin_notes || '';
                uploadSection.style.display = order.status === 'COMPLETED' ? 'block' : 'none';
                modal.style.display = 'flex';
            });
            tbody.appendChild(tr);
        });
    }

    document.getElementById('modal-cancel').addEventListener('click', () => { modal.style.display = 'none'; });

    saveBtn.addEventListener('click', async () => {
        if (!currentOrder) return;
        const newStatus = statusSelect.value;
        let documentPath = null;

        if (newStatus === 'COMPLETED' && !currentOrder.document_path && fileInput.files.length === 0) {
            return alert('You must upload the certificate to mark this order as COMPLETED.');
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

                const filePath = `${currentOrder.user_id}/${currentOrder.id}.${fileExt}`;
                const { error: uploadError } = await window.db.storage
                    .from('exam_cert_documents')
                    .upload(filePath, file, { upsert: true });

                if (uploadError) throw new Error('Document upload failed.');
                documentPath = filePath;
            }

            const { error: rpcError } = await window.db.rpc('admin_update_exam_cert_status', {
                p_order_id: currentOrder.id,
                p_status: newStatus,
                p_notes: document.getElementById('update-notes').value.trim() || null,
                p_doc_path: documentPath || currentOrder.document_path || null
            });

            if (rpcError) throw rpcError;

            alert(`Order updated to ${newStatus}. Email dispatched!`);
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