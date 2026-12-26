document.addEventListener('DOMContentLoaded', async () => {
    if (window.__brytPushInitialized) return;
    if (!window.Capacitor || !window.Capacitor.Plugins || !window.Capacitor.Plugins.PushNotifications) return;

    window.__brytPushInitialized = true;
    const { PushNotifications } = window.Capacitor.Plugins;
    const TOKEN_CACHE_KEY = 'bryt_fcm_token';

    const showPushToast = (msg, isError = false) => {
        let toast = document.getElementById('push-setup-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'push-setup-toast';
            toast.style.cssText = `
                position: fixed; top: 20px; left: 16px; right: 16px; margin: 0 auto;
                background: #ffffff; color: #0B1220; padding: 14px 16px;
                border-radius: 12px; font-size: 0.85rem; font-weight: 700; z-index: 9999999;
                box-shadow: 0 10px 30px rgba(0,0,0,0.15); border-left: 4px solid #1D5ED0;
                display: flex; align-items: flex-start; gap: 10px; transition: 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                opacity: 0; pointer-events: none; max-width: 400px; line-height: 1.4;
                transform: translateY(-100px);
            `;
            document.body.appendChild(toast);
        }

        toast.style.borderLeftColor = isError ? '#ef4444' : '#10b981';
        toast.textContent = '';

        const iconSpan = document.createElement('span');
        iconSpan.style.cssText = 'flex-shrink: 0; margin-top: 2px;';
        iconSpan.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${isError ? '#ef4444' : '#10b981'}" stroke-width="2.5">${
            isError
                ? '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>'
                : '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
        }</svg>`;

        const textSpan = document.createElement('span');
        textSpan.textContent = String(msg || '');

        toast.appendChild(iconSpan);
        toast.appendChild(textSpan);

        setTimeout(() => {
            toast.style.transform = 'translateY(0)';
            toast.style.opacity = '1';
        }, 100);

        setTimeout(() => {
            toast.style.transform = 'translateY(-100px)';
            toast.style.opacity = '0';
        }, 5000);
    };

    const syncTokenToSupabase = async (tokenValue) => {
        const clean = String(tokenValue || '').trim();
        if (!clean || !window.db) return;

        try {
            localStorage.setItem(TOKEN_CACHE_KEY, clean);
        } catch (_) {}

        try {
            const { data, error } = await window.db.rpc('register_push_token', {
                p_token: clean,
                p_platform: 'android'
            });
            if (error || (data && data.success === false)) {
                console.error('[Push] Token sync failed:', error?.message || data?.error);
            }
        } catch (err) {
            console.error('[Push] Token sync exception:', err);
        }
    };

    // Create high-importance Android notification channel so alerts pop up with sound
    const ensureAndroidChannel = async () => {
        try {
            if (typeof PushNotifications.createChannel === 'function') {
                await PushNotifications.createChannel({
                    id: 'bryt_alerts',
                    name: 'BRYT Pay Alerts',
                    description: 'Wallet funding alerts, transaction receipts, and updates',
                    importance: 5,
                    visibility: 1,
                    sound: 'default',
                    vibration: true,
                    lights: true
                });
            }
        } catch (_) {}
    };

    PushNotifications.addListener('registration', async (token) => {
        if (token && token.value) {
            await syncTokenToSupabase(token.value);
        }
    });

    PushNotifications.addListener('registrationError', (err) => {
        console.error('[Push] Native FCM registration error:', JSON.stringify(err));
    });

    PushNotifications.addListener('pushNotificationReceived', (notification) => {
        const title = notification?.title || 'BRYT Pay';
        const body = notification?.body || '';
        showPushToast(`🔔 ${title}${body ? `: ${body}` : ''}`);
    });

    PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        const targetUrl = action?.notification?.data?.url;
        if (typeof targetUrl === 'string' && targetUrl.startsWith('/') && !targetUrl.startsWith('//')) {
            window.location.href = targetUrl;
        }
    });

    // Automatically link a guest token to the user's account the instant they sign in or sign up
    if (window.db && window.db.auth) {
        window.db.auth.onAuthStateChange(async (event, session) => {
            const cachedToken = localStorage.getItem(TOKEN_CACHE_KEY);
            if (!cachedToken) return;

            if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session) {
                await syncTokenToSupabase(cachedToken);
            }
        });
    }

    const registerPush = async () => {
        try {
            await ensureAndroidChannel();
            let permStatus = await PushNotifications.checkPermissions();

            if (permStatus.receive === 'prompt' || permStatus.receive === 'prompt-with-rationale') {
                permStatus = await PushNotifications.requestPermissions();
                if (permStatus.receive === 'granted') {
                    showPushToast('Notifications turned on! You will get instant alerts.');
                }
            }

            if (permStatus.receive === 'granted') {
                await PushNotifications.register();
                // Also re-sync cached token immediately in case native registration event doesn't re-fire
                const cachedToken = localStorage.getItem(TOKEN_CACHE_KEY);
                if (cachedToken) {
                    await syncTokenToSupabase(cachedToken);
                }
            }
        } catch (err) {
            console.error('[Push] Setup error:', err);
        }
    };

    // Prompt promptly when the app opens (works even on login/signup before registering)
    setTimeout(registerPush, 1000);
});