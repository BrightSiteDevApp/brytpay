document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) {
        window.location.href = '/auth/login.html';
        return;
    }

    const { data: roles, error: roleErr } = await window.db.rpc('get_my_staff_roles');

    if (roleErr) {
        console.error('[staff-jamb] Role check failed:', roleErr);
        alert(`Could not verify staff access (${roleErr.message}). Please refresh and try again.`);
        window.location.href = '/dashboard/';
        return;
    }

    const isMainAdmin = Boolean(roles?.is_admin);
    const isJambStaff = Boolean(roles?.is_jamb_staff);

    if (!isJambStaff && !isMainAdmin) {
        alert(`Access Denied: ${roles?.email || session.user.email} is not authorized to view the JAMB Staff Desk.`);
        window.location.href = '/dashboard/';
        return;
    }

    document.body.style.display = 'block';

    const MAX_RECENT_ORDERS = 50;

    const tbody = document.getElementById('staff-orders-body');
    const modal = document.getElementById('staff-modal');
    const statusSelect = document.getElementById('update-status');
    const customerNoteInput = document.getElementById('update-customer-note');
    const notesInput = document.getElementById('update-notes');
    const uploadSection = document.getElementById('upload-section');
    const fileInput = document.getElementById('document-upload');
    const saveBtn = document.getElementById('modal-save');
    const searchInput = document.getElementById('search-orders');
    const editableControls = document.getElementById('editable-controls');
    const finalizedNote = document.getElementById('finalized-note');
    const refreshBtn = document.getElementById('btn-refresh');

    let allOrders = [];
    let currentOrder = null;
    let activeFilter = 'PENDING';

    if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
            refreshBtn.classList.add('spinning');
            refreshBtn.disabled = true;
            await loadOrders();
            refreshBtn.classList.remove('spinning');
            refreshBtn.disabled = false;
        });
    }

    document.getElementById('modal-cancel').addEventListener('click', () => {
        modal.style.display = 'none';
    });

    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
    });

    statusSelect.addEventListener('change', () => {
        uploadSection.style.display = statusSelect.value === 'COMPLETED' ? 'block' : 'none';
        if (statusSelect.value !== 'COMPLETED') fileInput.value = '';
    });

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.getAttribute('data-filter');
            applyFiltersAndRender();
        });
    });

    searchInput.addEventListener('input', () => applyFiltersAndRender());

    function updateStats() {
        const pendingCount = allOrders.filter(o => o.status === 'PAID' || o.status === 'PROCESSING').length;
        const completedCount = allOrders.filter(o => o.status === 'COMPLETED').length;
        document.getElementById('stat-pending').textContent = pendingCount;
        document.getElementById('stat-completed').textContent = completedCount;
        document.getElementById('stat-total').textContent = allOrders.length;
    }

    function applyFiltersAndRender() {
        const q = searchInput.value.trim().toLowerCase();

        const filtered = allOrders.filter(order => {
            if (activeFilter === 'PENDING' && order.status !== 'PAID' && order.status !== 'PROCESSING') {
                return false;
            }
            if (activeFilter === 'COMPLETED' && order.status !== 'COMPLETED') {
                return false;
            }
            if (!q) return true;

            return (
                (order.order_reference || '').toLowerCase().includes(q) ||
                (order.customer_full_name || '').toLowerCase().includes(q) ||
                (order.jamb_registration_number || '').toLowerCase().includes(q) ||
                (order.service_type || '').toLowerCase().includes(q)
            );
        });

        renderOrders(filtered);
    }

    function renderOrders(ordersToRender) {
        tbody.textContent = '';

        if (ordersToRender.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 3;
            td.style.textAlign = 'center';
            td.style.padding = '24px';
            td.style.color = 'var(--text-muted)';
            td.textContent = 'No JAMB orders found.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        ordersToRender.forEach(order => {
            const badgeClass =
                order.status === 'COMPLETED'
                    ? 'badge-completed'
                    : order.status === 'PROCESSING'
                        ? 'badge-processing'
                        : order.status === 'PAID'
                            ? 'badge-paid'
                            : 'badge-failed';

            const tr = document.createElement('tr');

            const tdService = document.createElement('td');
            const serviceCol = document.createElement('div');
            serviceCol.className = 'service-col';

            const img = document.createElement('img');
            img.src = '../../assets/img/jamb-logo.png';
            img.alt = 'JAMB';
            img.className = 'jamb-logo';
            serviceCol.appendChild(img);

            const infoWrap = document.createElement('div');
            const titleEl = document.createElement('div');
            titleEl.textContent = order.service_type || 'JAMB Service';
            const subEl = document.createElement('div');
            subEl.className = 'sub-meta';
            subEl.textContent = order.customer_full_name || 'Candidate';
            infoWrap.appendChild(titleEl);
            infoWrap.appendChild(subEl);

            serviceCol.appendChild(infoWrap);
            tdService.appendChild(serviceCol);

            const tdRef = document.createElement('td');
            const refSpan = document.createElement('span');
            refSpan.className = 'order-ref';
            refSpan.textContent = order.order_reference || '---';
            tdRef.appendChild(refSpan);

            const tdStatus = document.createElement('td');
            const statusSpan = document.createElement('span');
            statusSpan.className = `status-badge ${badgeClass}`;
            statusSpan.textContent = order.status || 'PAID';
            tdStatus.appendChild(statusSpan);

            tr.appendChild(tdService);
            tr.appendChild(tdRef);
            tr.appendChild(tdStatus);

            tr.addEventListener('click', () => openOrderModal(order));
            tbody.appendChild(tr);
        });
    }

    function openOrderModal(order) {
        currentOrder = order;
        fileInput.value = '';

        document.getElementById('modal-order-ref').textContent = order.order_reference || '---';
        document.getElementById('modal-service').textContent = order.service_type || 'JAMB Service';
        document.getElementById('modal-name').textContent = order.customer_full_name || '---';
        document.getElementById('modal-reg').textContent = order.jamb_registration_number || 'N/A';

        const yearRow = document.getElementById('modal-year-row');
        if (order.jamb_year) {
            document.getElementById('modal-year').textContent = order.jamb_year;
            yearRow.style.display = 'flex';
        } else {
            yearRow.style.display = 'none';
        }

        customerNoteInput.value = order.customer_note || '';
        notesInput.value = order.admin_notes || '';

        const isFinalized = ['COMPLETED', 'FAILED', 'REFUND_PENDING'].includes(order.status);
        if (isFinalized && !isMainAdmin) {
            editableControls.style.display = 'none';
            saveBtn.style.display = 'none';
            finalizedNote.style.display = 'block';
            finalizedNote.textContent = `Order is ${order.status}. Contact admin if any change is needed.`;
        } else {
            editableControls.style.display = 'block';
            saveBtn.style.display = 'block';
            finalizedNote.style.display = 'none';
            statusSelect.value = order.status === 'COMPLETED' ? 'COMPLETED' : 'PROCESSING';
            uploadSection.style.display = statusSelect.value === 'COMPLETED' ? 'block' : 'none';
        }

        modal.style.display = 'flex';
    }

    async function loadOrders() {
        const { data, error } = await window.db.rpc('staff_get_jamb_orders');
        if (error) {
            tbody.textContent = '';
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 3;
            td.style.textAlign = 'center';
            td.style.padding = '24px';
            td.style.color = '#ef4444';
            td.textContent = `Could not load orders: ${error.message}`;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        allOrders = (data || []).slice(0, MAX_RECENT_ORDERS);
        updateStats();
        applyFiltersAndRender();
    }

    saveBtn.addEventListener('click', async () => {
        if (!currentOrder) return;

        const newStatus = statusSelect.value;
        let documentPath = null;

        if (newStatus === 'COMPLETED' && !currentOrder.document_path && fileInput.files.length === 0) {
            return alert('Please upload the JAMB document before marking this order as COMPLETED.');
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
            if (newStatus === 'COMPLETED' && fileInput.files.length > 0) {
                saveBtn.textContent = 'Uploading Document...';
                const file = fileInput.files[0];
                const fileExt = file.name.split('.').pop();
                const filePath = `${currentOrder.user_id}/${currentOrder.id}.${fileExt}`;

                const { error: uploadError } = await window.db.storage
                    .from('jamb_documents')
                    .upload(filePath, file, { upsert: true });

                if (uploadError) throw new Error(`Document upload failed: ${uploadError.message}`);
                documentPath = filePath;
            }

            saveBtn.textContent = 'Finalizing...';
            const { error: rpcError } = await window.db.rpc('staff_update_jamb_status', {
                p_order_id: currentOrder.id,
                p_status: newStatus,
                p_notes: notesInput.value.trim() || null,
                p_doc_path: documentPath || currentOrder.document_path || null,
                p_customer_note: customerNoteInput.value.trim() || null
            });

            if (rpcError) throw rpcError;

            alert(
                newStatus === 'COMPLETED'
                    ? 'Order marked COMPLETED! The document and note have been dispatched to the customer.'
                    : 'Order updated to PROCESSING.'
            );
            modal.style.display = 'none';
            await loadOrders();
        } catch (err) {
            alert(err.message || 'Could not update order.');
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save & Dispatch';
        }
    });

    await loadOrders();
});