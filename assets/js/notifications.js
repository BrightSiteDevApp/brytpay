document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const user = session.user;
    const container = document.getElementById('notifications-container');
    const markAllBtn = document.getElementById('mark-all-read');

    const getLocalRead = () => {
        try {
            const parsed = JSON.parse(localStorage.getItem('bryt_read_notifs') || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            return [];
        }
    };

    const getIconInfo = (type) => {
        if (type === 'alert') return { className: 'type-alert', svg: '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>' };
        if (type === 'success') return { className: 'type-success', svg: '<polyline points="20 6 9 17 4 12"></polyline>' };
        return { className: 'type-system', svg: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>' };
    };

    const formatExactDate = (dateStr) => {
        const dateObj = new Date(dateStr);
        return dateObj.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
    };

    async function markAsRead(id, isGlobal, cardEl, btnEl) {
        if (cardEl) cardEl.classList.remove('unread');
        if (btnEl) btnEl.remove();

        const remainingUnread = document.querySelectorAll('.notif-card.unread').length;
        if (remainingUnread === 0 && markAllBtn) markAllBtn.style.display = 'none';

        if (isGlobal) {
            const localRead = getLocalRead();
            if (!localRead.includes(id)) {
                localRead.push(id);
                localStorage.setItem('bryt_read_notifs', JSON.stringify(localRead));
            }
        } else {
            await window.db
                .from('user_notifications')
                .update({ is_read: true })
                .eq('id', id)
                .eq('user_id', user.id);
        }
    }

    async function loadNotifications() {
        const { data, error } = await window.db
            .from('user_notifications')
            .select('id, user_id, type, title, message, is_read, created_at')
            .or(`user_id.eq.${user.id},user_id.is.null`)
            .order('created_at', { ascending: false });

        container.textContent = '';

        if (error || !data || data.length === 0) {
            container.innerHTML = `
                <div class="empty-inbox">
                    <div class="empty-icon">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"></path></svg>
                    </div>
                    <h3 class="empty-title">All Caught Up</h3>
                    <p class="empty-desc">You have no new notifications right now. Check back later for updates.</p>
                </div>`;
            return;
        }

        const localRead = getLocalRead();
        let unreadCount = 0;

        data.forEach(notif => {
            const icon = getIconInfo(notif.type);
            const isGlobal = notif.user_id === null;
            const isReadLocally = isGlobal && localRead.includes(notif.id);
            const isUnread = !notif.is_read && !isReadLocally;
            if (isUnread) unreadCount++;

            const card = document.createElement('div');
            card.className = `notif-card${isUnread ? ' unread' : ''}`;
            card.dataset.id = String(notif.id);
            card.dataset.global = String(isGlobal);

            const iconWrap = document.createElement('div');
            iconWrap.className = `notif-icon-wrap ${icon.className}`;
            iconWrap.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${icon.svg}</svg>`;

            const body = document.createElement('div');
            body.className = 'notif-body';

            const titleEl = document.createElement('h4');
            titleEl.className = 'notif-title';
            titleEl.textContent = notif.title || 'Notification';

            const textEl = document.createElement('p');
            textEl.className = 'notif-text';
            textEl.textContent = notif.message || '';

            const footer = document.createElement('div');
            footer.className = 'notif-footer';

            const timeEl = document.createElement('span');
            timeEl.className = 'notif-time';
            timeEl.textContent = formatExactDate(notif.created_at);
            footer.appendChild(timeEl);

            if (isUnread) {
                const readBtn = document.createElement('button');
                readBtn.type = 'button';
                readBtn.className = 'btn-action-read';
                readBtn.textContent = 'Mark as read';
                readBtn.addEventListener('click', () => markAsRead(notif.id, isGlobal, card, readBtn));
                footer.appendChild(readBtn);
            }

            body.appendChild(titleEl);
            body.appendChild(textEl);
            body.appendChild(footer);

            card.appendChild(iconWrap);
            card.appendChild(body);
            container.appendChild(card);
        });

        if (unreadCount > 0 && markAllBtn) {
            markAllBtn.style.display = 'block';
        }
    }

    if (markAllBtn) {
        markAllBtn.addEventListener('click', async () => {
            const localRead = getLocalRead();

            document.querySelectorAll('.notif-card.unread').forEach(card => {
                card.classList.remove('unread');
                const btn = card.querySelector('.btn-action-read');
                if (btn) btn.remove();

                const id = card.getAttribute('data-id');
                const isGlobal = card.getAttribute('data-global') === 'true';
                if (isGlobal && id && !localRead.includes(id)) {
                    localRead.push(id);
                }
            });

            localStorage.setItem('bryt_read_notifs', JSON.stringify(localRead));
            await window.db.from('user_notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
            markAllBtn.style.display = 'none';
        });
    }

    loadNotifications();
});