document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) {
        window.location.href = '/auth/login.html';
        return;
    }

    const userEmail = (session.user.email || '').trim().toLowerCase();

    const [{ data: staffRecord }, { data: adminRecord }] = await Promise.all([
        window.db.from('document_staff').select('email').ilike('email', userEmail).eq('is_active', true).maybeSingle(),
        window.db.from('admins').select('email').ilike('email', userEmail).maybeSingle()
    ]);

    if (!staffRecord && !adminRecord) {
        alert('Access Denied: You are not authorized to view the Documents Staff Desk.');
        window.location.href = '/dashboard/';
        return;
    }

    const isMainAdmin = Boolean(adminRecord);
    document.body.style.display = 'block';

    const MAX_RECENT_ORDERS = 50;
    const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
    const ALLOWED_EXTS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

    const tbody = document.getElementById('staff-orders-body');
    const modal = document.getElementById('staff-modal');
    const detailsList = document.getElementById('modal-details-list');
    const passportCard = document.getElementById('passport-card');
    const passportImg = document.getElementById('modal-passport-img');
    const btnDownloadPassport = document.getElementById('btn-download-passport');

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

    function createCopySvg(isCheck = false) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', isCheck ? '#16a34a' : 'currentColor');
        svg.setAttribute('stroke-width', isCheck ? '3' : '2.5');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        if (isCheck) {
            const poly = document.createElementNS(svgNS, 'polyline');
            poly.setAttribute('points', '20 6 9 17 4 12');
            svg.appendChild(poly);
        } else {
            const rect = document.createElementNS(svgNS, 'rect');
            rect.setAttribute('x', '9'); rect.setAttribute('y', '9');
            rect.setAttribute('width', '13'); rect.setAttribute('height', '13');
            rect.setAttribute('rx', '2'); rect.setAttribute('ry', '2');
            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');
            svg.appendChild(rect);
            svg.appendChild(path);
        }
        return svg;
    }

    function copyText(text, btn) {
        const val = String(text || '').trim();
        if (!val || val === '---') return;

        const showDone = () => {
            btn.textContent = '';
            btn.appendChild(createCopySvg(true));
            setTimeout(() => {
                btn.textContent = '';
                btn.appendChild(createCopySvg(false));
            }, 1400);
        };

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(val).then(showDone);
        } else {
            const ta = document.createElement('textarea');
            ta.value = val;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            showDone();
        }
    }

    document.getElementById('btn-copy-ref').addEventListener('click', (e) => {
        copyText(document.getElementById('modal-order-ref').textContent, e.currentTarget);
    });

    if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
            refreshBtn.classList.add('spinning');
            refreshBtn.disabled = true;
            await loadOrders();
            refreshBtn.classList.remove('spinning');
            refreshBtn.disabled = false;
        });
    }

    const closeModal = () => {
        modal.style.display = 'none';
        passportImg.removeAttribute('src');
    };

    document.getElementById('modal-cancel').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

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
        document.getElementById('stat-pending').textContent = String(pendingCount);
        document.getElementById('stat-completed').textContent = String(completedCount);
        document.getElementById('stat-total').textContent = String(allOrders.length);
    }

    function applyFiltersAndRender() {
        const q = searchInput.value.trim().toLowerCase();
        const filtered = allOrders.filter(order => {
            if (activeFilter === 'PENDING' && order.status !== 'PAID' && order.status !== 'PROCESSING') return false;
            if (activeFilter === 'COMPLETED' && order.status !== 'COMPLETED') return false;
            if (!q) return true;
            return (
                (order.order_reference || '').toLowerCase().includes(q) ||
                (order.full_name || '').toLowerCase().includes(q) ||
                (order.service_type || '').toLowerCase().includes(q) ||
                (order.state_of_origin || '').toLowerCase().includes(q) ||
                (order.local_government || '').toLowerCase().includes(q)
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
            td.style.cssText = 'text-align: center; padding: 24px; color: var(--text-muted); font-weight: 600;';
            td.textContent = 'No document orders found.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        ordersToRender.forEach(order => {
            const badgeClass =
                order.status === 'COMPLETED' ? 'badge-completed' :
                order.status === 'PROCESSING' ? 'badge-processing' :
                order.status === 'PAID' ? 'badge-paid' : 'badge-failed';

            const tr = document.createElement('tr');

            const tdService = document.createElement('td');
            const serviceCol = document.createElement('div');
            serviceCol.className = 'service-col';

            const badgeIcon = document.createElement('div');
            badgeIcon.className = 'doc-badge-icon';
            badgeIcon.textContent = order.service_type === 'Birth Certificate' ? 'BC' : 'SO';

            const infoWrap = document.createElement('div');
            const titleEl = document.createElement('div');
            titleEl.textContent = order.service_type || 'Document';
            const subEl = document.createElement('div');
            subEl.className = 'sub-meta';
            subEl.textContent = order.full_name || 'Applicant';

            infoWrap.appendChild(titleEl);
            infoWrap.appendChild(subEl);
            serviceCol.appendChild(badgeIcon);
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

    function addDetailRow(label, value, copyable = true) {
        const row = document.createElement('div');
        row.className = 'modal-row';

        const lbl = document.createElement('span');
        lbl.textContent = `${label}:`;

        const wrap = document.createElement('div');
        wrap.className = 'detail-wrap';

        const strong = document.createElement('strong');
        strong.textContent = value || 'N/A';
        wrap.appendChild(strong);

        if (copyable && value) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-copy';
            btn.title = `Copy ${label}`;
            btn.appendChild(createCopySvg(false));
            btn.addEventListener('click', () => copyText(value, btn));
            wrap.appendChild(btn);
        }

        row.appendChild(lbl);
        row.appendChild(wrap);
        detailsList.appendChild(row);
    }

    async function openOrderModal(order) {
        currentOrder = order;
        fileInput.value = '';

        document.getElementById('modal-service-heading').textContent = order.service_type || 'Document Order';
        document.getElementById('modal-order-ref').textContent = order.order_reference || '---';

        detailsList.textContent = '';
        addDetailRow('Service', order.service_type, false);
        addDetailRow('Full Name', order.full_name, true);
        addDetailRow('Date of Birth', order.date_of_birth, true);

        if (order.service_type === 'Birth Certificate') {
            addDetailRow('Gender', order.gender, true);
            addDetailRow('Place of Birth', order.place_of_birth, true);
            addDetailRow("Father's Name", order.father_full_name, true);
            addDetailRow("Mother's Name", order.mother_full_name, true);
        } else {
            addDetailRow("Father's Name", order.father_full_name, true);
            addDetailRow("Mother's Name", order.mother_full_name, true);
            addDetailRow('State of Origin', order.state_of_origin, true);
            addDetailRow('LGA', order.local_government, true);
            addDetailRow('Town', order.town, true);
            addDetailRow('Home Address', order.home_address, true);
        }

        // Load private passport photo preview & download link (State of Origin)
        passportCard.style.display = 'none';
        passportImg.removeAttribute('src');
        btnDownloadPassport.onclick = null;

        if (order.passport_path) {
            const { data: previewSigned } = await window.db.storage
                .from('civil_documents')
                .createSignedUrl(order.passport_path, 180);

            if (previewSigned?.signedUrl) {
                passportImg.src = previewSigned.signedUrl;
                passportCard.style.display = 'flex';

                btnDownloadPassport.onclick = async () => {
                    const { data: dlSigned } = await window.db.storage
                        .from('civil_documents')
                        .createSignedUrl(order.passport_path, 60, {
                            download: `${order.order_reference}_passport.jpg`
                        });
                    if (dlSigned?.signedUrl) {
                        window.location.href = dlSigned.signedUrl;
                    }
                };
            }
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
        const { data, error } = await window.db.rpc('staff_get_document_orders');
        if (error) {
            tbody.textContent = '';
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 3;
            td.style.cssText = 'text-align: center; padding: 24px; color: #ef4444; font-weight: 700;';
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
            return alert('Please upload the processed document before marking this order as COMPLETED.');
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
            if (newStatus === 'COMPLETED' && fileInput.files.length > 0) {
                const file = fileInput.files[0];
                const rawExt = (file.name.split('.').pop() || '').toLowerCase();
                if (!ALLOWED_EXTS.has(rawExt)) {
                    throw new Error('Only PDF, JPG, JPEG, or PNG files are permitted.');
                }
                if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
                    throw new Error('File must be under 10 MB.');
                }

                saveBtn.textContent = 'Uploading Document...';
                const filePath = `completed/${currentOrder.user_id}/${currentOrder.id}.${rawExt}`;

                const { error: uploadError } = await window.db.storage
                    .from('civil_documents')
                    .upload(filePath, file, { upsert: true });

                if (uploadError) throw new Error(`Document upload failed: ${uploadError.message}`);
                documentPath = filePath;
            }

            saveBtn.textContent = 'Finalizing...';
            const { error: rpcError } = await window.db.rpc('staff_update_document_status', {
                p_order_id: currentOrder.id,
                p_status: newStatus,
                p_notes: notesInput.value.trim() || null,
                p_doc_path: documentPath || currentOrder.document_path || null,
                p_customer_note: customerNoteInput.value.trim() || null
            });

            if (rpcError) throw rpcError;

            alert(
                newStatus === 'COMPLETED'
                    ? 'Order marked COMPLETED! The document has been emailed and unlocked in-app.'
                    : 'Order updated to PROCESSING.'
            );
            closeModal();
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