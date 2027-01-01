document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();

    if (!session) {
        window.location.replace('/auth/login.html');
        return;
    }

    const { data: roles, error: roleErr } = await window.db.rpc('get_my_staff_roles');

    if (roleErr || !roles?.is_admin) {
        alert('Security Alert: You are not authorized to view the Admin Area.');
        window.location.replace('/dashboard/');
        return;
    }

    window.__BRYT_ADMIN_VERIFIED__ = true;
    document.body.style.display = 'block';
    document.dispatchEvent(new CustomEvent('bryt:admin-ready', { detail: { session, roles } }));
});