document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();

    if (!session) {
        window.location.replace('/auth/login.html');
        return;
    }

    const userEmail = (session.user.email || '').trim().toLowerCase();
    const { data: adminRecord, error: adminError } = await window.db
        .from('admins')
        .select('email')
        .ilike('email', userEmail)
        .maybeSingle();

    if (adminError || !adminRecord) {
        alert('Security Alert: You are not authorized to view the Admin Area.');
        window.location.replace('/dashboard/');
        return;
    }

    document.body.style.display = 'block';
});