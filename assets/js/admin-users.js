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

    const tbody = document.getElementById('admin-users-body');
    const searchInput = document.getElementById('search-users');
    const modal = document.getElementById('user-modal');
    const btnSubmitWallet = document.getElementById('btn-submit-wallet');
    const btnMakeAdmin = document.getElementById('btn-make-admin');
    const btnToggleSuspend = document.getElementById('btn-toggle-suspend');

    let allUsers = [];
    let currentUser = null;

    window.toggleAccordion = function (id) {
        const item = document.getElementById(id);
        if (!item) return;
        const isActive = item.classList.contains('active');
        document.querySelectorAll('.accordion-item').forEach(el => el.classList.remove('active'));
        if (!isActive) item.classList.add('active');
    };

    function formatCurrency(amount) {
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(Number(amount || 0));
    }

    function renderEmptyRow(message, color = '#94a3b8') {
        tbody.textContent = '';
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 3;
        td.style.cssText = `text-align: center; padding: 20px; color: ${color}; font-size: 0.75rem;`;
        td.textContent = message;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    function renderUsers(users) {
        tbody.textContent = '';
        if (!users || users.length === 0) {
            renderEmptyRow('No users found.');
            return;
        }

        users.forEach(user => {
            const tr = document.createElement('tr');

            // User Column
            const tdUser = document.createElement('td');
            tdUser.setAttribute('data-label', 'User');

            const userCol = document.createElement('div');
            userCol.className = 'user-col';

            const nameSpan = document.createElement('span');
            nameSpan.className = 'user-name';
            nameSpan.textContent = user.full_name || 'Unregistered User';

            const emailSpan = document.createElement('span');
            emailSpan.className = 'user-email';
            emailSpan.textContent = user.email || '';

            userCol.appendChild(nameSpan);
            userCol.appendChild(emailSpan);

            if (user.is_suspended) {
                const badge = document.createElement('span');
                badge.className = 'status-badge badge-suspended';
                badge.style.marginTop = '4px';
                badge.textContent = 'Suspended';
                userCol.appendChild(badge);
            }
            tdUser.appendChild(userCol);

            // Account ID Column
            const tdAcc = document.createElement('td');
            tdAcc.setAttribute('data-label', 'Account ID');
            const accSpan = document.createElement('span');
            accSpan.className = 'acc-id';
            accSpan.textContent = user.account_id || 'N/A';
            tdAcc.appendChild(accSpan);

            // Balance Column
            const tdBal = document.createElement('td');
            tdBal.setAttribute('data-label', 'Balance');
            const balSpan = document.createElement('span');
            balSpan.className = 'balance-text';
            balSpan.textContent = formatCurrency(user.wallet_balance);
            tdBal.appendChild(balSpan);

            tr.appendChild(tdUser);
            tr.appendChild(tdAcc);
            tr.appendChild(tdBal);

            tr.addEventListener('click', () => {
                currentUser = user;
                document.getElementById('m-name').textContent = user.full_name || 'User Profile';
                document.getElementById('m-email').textContent = user.email || '';
                document.getElementById('wallet-amount').value = '';
                document.getElementById('wallet-pin').value = '';
                document.getElementById('admin-pin').value = '';

                document.querySelectorAll('.accordion-item').forEach(el => el.classList.remove('active'));

                btnToggleSuspend.textContent = user.is_suspended ? 'Unsuspend Account' : 'Suspend Account';
                btnToggleSuspend.className = user.is_suspended ? 'btn-action btn-primary' : 'btn-action btn-danger';

                modal.style.display = 'flex';
                loadUserTransactions(user.user_id);
            });

            tbody.appendChild(tr);
        });
    }

    async function loadUserTransactions(userId) {
        const txList = document.getElementById('tx-list');
        txList.textContent = '';

        const loadingSpan = document.createElement('span');
        loadingSpan.style.cssText = 'color: #64748b; font-size: 0.75rem;';
        loadingSpan.textContent = 'Loading transactions...';
        txList.appendChild(loadingSpan);

        try {
            const { data, error } = await window.db.rpc('admin_get_user_transactions', { p_user_id: userId });
            if (error) throw error;

            txList.textContent = '';
            if (!data || data.length === 0) {
                const emptySpan = document.createElement('span');
                emptySpan.style.cssText = 'color: #64748b; font-size: 0.75rem;';
                emptySpan.textContent = 'No recent transactions.';
                txList.appendChild(emptySpan);
                return;
            }

            data.forEach(tx => {
                const date = new Date(tx.created_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
                const item = document.createElement('div');
                item.className = 'tx-item';

                const left = document.createElement('div');
                const nameEl = document.createElement('div');
                nameEl.className = 'tx-name';
                nameEl.textContent = String(tx.service_type || 'Transaction').replace(/_/g, ' ');

                const dateEl = document.createElement('div');
                dateEl.className = 'tx-date';
                dateEl.textContent = `${date} • ${tx.status || ''}`;

                left.appendChild(nameEl);
                left.appendChild(dateEl);

                const amtEl = document.createElement('div');
                amtEl.className = 'tx-amount';
                amtEl.textContent = formatCurrency(tx.amount);

                item.appendChild(left);
                item.appendChild(amtEl);
                txList.appendChild(item);
            });
        } catch (_) {
            txList.textContent = '';
            const errSpan = document.createElement('span');
            errSpan.style.cssText = 'color: #ef4444; font-size: 0.75rem;';
            errSpan.textContent = 'Failed to load history.';
            txList.appendChild(errSpan);
        }
    }

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            const filtered = allUsers.filter(u =>
                (u.email && u.email.toLowerCase().includes(query)) ||
                (u.account_id && u.account_id.toLowerCase().includes(query)) ||
                (u.full_name && u.full_name.toLowerCase().includes(query))
            );
            renderUsers(filtered);
        });
    }

    async function loadUsers() {
        try {
            const { data, error } = await window.db.rpc('admin_get_all_users');
            if (error) throw error;
            allUsers = data || [];
            renderUsers(allUsers);
        } catch (_) {
            renderEmptyRow('Error loading users.', '#b91c1c');
        }
    }

    // SECURE ACTION: ADJUST WALLET (Double-click locked + confirmation)
    btnSubmitWallet.addEventListener('click', async () => {
        if (!currentUser) return;
        const rawAmount = Number(document.getElementById('wallet-amount').value);
        const actionType = document.getElementById('wallet-action').value.trim().toLowerCase();
        const pin = document.getElementById('wallet-pin').value.trim();

        if (
            !Number.isFinite(rawAmount) ||
            rawAmount <= 0 ||
            Math.abs(rawAmount * 100 - Math.round(rawAmount * 100)) > 1e-6
        ) {
            return alert('Enter a valid positive amount (up to 2 decimal places).');
        }
        if (!['credit', 'debit'].includes(actionType)) {
            return alert('Invalid adjustment type.');
        }
        if (!pin) return alert('Master PIN is required.');

        const amount = Math.round(rawAmount * 100) / 100;
        const confirmed = confirm(
            `Confirm ${actionType.toUpperCase()} of ${formatCurrency(amount)} for ${currentUser.email}?`
        );
        if (!confirmed) return;

        btnSubmitWallet.disabled = true;
        btnSubmitWallet.textContent = 'Processing...';

        try {
            const { error } = await window.db.rpc('admin_adjust_wallet', {
                p_user_id: currentUser.user_id,
                p_amount: amount,
                p_type: actionType,
                p_pin: pin
            });

            if (error) throw error;

            alert('Wallet updated successfully!');
            modal.style.display = 'none';
            await loadUsers();
        } catch (err) {
            alert(err?.message || 'Wallet adjustment failed.');
        } finally {
            btnSubmitWallet.disabled = false;
            btnSubmitWallet.textContent = 'Confirm Transaction';
        }
    });

    // SECURE ACTION: MAKE ADMIN (Double-click locked + confirmation)
    btnMakeAdmin.addEventListener('click', async () => {
        if (!currentUser) return;
        const pin = document.getElementById('admin-pin').value.trim();
        if (!pin) return alert('Master PIN is required to promote admins.');

        const confirmed = confirm(
            `Grant FULL ADMIN ACCESS to ${currentUser.email}? They will be able to adjust wallets and manage all orders.`
        );
        if (!confirmed) return;

        btnMakeAdmin.disabled = true;
        btnMakeAdmin.textContent = 'Verifying...';

        try {
            const { error } = await window.db.rpc('admin_promote_user', {
                p_email: currentUser.email,
                p_pin: pin
            });
            if (error) throw error;

            alert(`${currentUser.email} is now an Admin!`);
            modal.style.display = 'none';
        } catch (err) {
            alert(err?.message || 'Could not promote user.');
        } finally {
            btnMakeAdmin.disabled = false;
            btnMakeAdmin.textContent = 'Grant Admin Access';
        }
    });

    // SECURE ACTION: SUSPEND / UNSUSPEND USER (Double-click locked + confirmation)
    btnToggleSuspend.addEventListener('click', async () => {
        if (!currentUser) return;
        const actionLabel = currentUser.is_suspended ? 'UNSUSPEND' : 'SUSPEND';
        if (!confirm(`${actionLabel} account ${currentUser.email}?`)) return;

        btnToggleSuspend.disabled = true;
        const origText = btnToggleSuspend.textContent;
        btnToggleSuspend.textContent = 'Updating...';

        try {
            const { data: newStatus, error } = await window.db.rpc('admin_toggle_suspend', {
                p_user_id: currentUser.user_id
            });
            if (error) throw error;

            alert(`Account ${newStatus ? 'Suspended' : 'Unsuspended'} successfully.`);
            modal.style.display = 'none';
            await loadUsers();
        } catch (err) {
            alert('Failed to update status: ' + (err?.message || 'Server error'));
            btnToggleSuspend.textContent = origText;
        } finally {
            btnToggleSuspend.disabled = false;
        }
    });

    loadUsers();
});