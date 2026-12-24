document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await window.db.auth.getSession();
    if (!session) { window.location.replace('/auth/login.html'); return; }

    const backBtn = document.getElementById('smart-back-btn');
    if (backBtn) {
        const referrer = document.referrer || '';
        backBtn.href = referrer.includes('/dashboard/orders/')
            ? '/dashboard/orders/index.html'
            : '/dashboard/education/orders.html';
    }

    const urlParams = new URLSearchParams(window.location.search);
    const orderId = (urlParams.get('id') || '').trim();
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(orderId)) { window.location.replace('orders.html'); return; }

    const { data: tx, error } = await window.db
        .from('transactions')
        .select('*')
        .eq('id', orderId)
        .eq('user_id', session.user.id)
        .maybeSingle();

    if (error || !tx) {
        alert('PIN order not found.');
        window.location.replace('orders.html');
        return;
    }

    const EXAM_META = {
        waec: { title: 'WAEC Scratch Card', receiptTitle: 'WAEC RESULT CHECKER' },
        neco: { title: 'NECO Result Token', receiptTitle: 'NECO RESULT TOKEN' },
        nabteb: { title: 'NABTEB Scratch Card', receiptTitle: 'NABTEB RESULT CHECKER' },
        nbais: { title: 'NBAIS Scratch Card', receiptTitle: 'NBAIS RESULT CHECKER' },
        examinify: { title: 'EXAMINIFY Biometric Token', receiptTitle: 'EXAMINIFY BIOMETRIC TOKEN' }
    };

    const txStr = `${tx.provider || ''} ${tx.service_type || ''} ${tx.admin_notes || ''}`.toLowerCase();
    let examType = 'waec';
    if (txStr.includes('examinify')) examType = 'examinify';
    else if (txStr.includes('nbais')) examType = 'nbais';
    else if (txStr.includes('nabteb')) examType = 'nabteb';
    else if (txStr.includes('neco')) examType = 'neco';
    else if (txStr.includes('waec')) examType = 'waec';

    const meta = EXAM_META[examType];
    const st = (tx.status || '').toLowerCase();
    const isFailedOrRefunded = ['failed', 'reversed', 'cancelled', 'refunded'].includes(st);

    const notes = tx.admin_notes || '';
    const parts = notes.split('PIN Details:');
    const hasPins = parts.length > 1 && parts[1].trim() !== '';
    const pinsText = hasPins
        ? parts[1].trim()
        : isFailedOrRefunded
            ? 'This order was not completed. Your wallet has been refunded.'
            : 'PIN generation pending...';

    document.getElementById('sum-title').textContent = meta.title;
    document.getElementById('sum-price').textContent = `₦${(parseFloat(tx.amount) || 0).toLocaleString('en-NG')}`;

    const dateObj = new Date(tx.created_at);
    document.getElementById('sum-date').textContent = `${dateObj.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })} - ${dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).toLowerCase()}`;

    document.getElementById('sum-ref').textContent = tx.reference || tx.id.slice(0, 8).toUpperCase();
    document.getElementById('sum-pins').textContent = pinsText;
    document.getElementById('exam-logo').src = `../../assets/img/${examType}-logo.png`;

    const downloadBtn = document.getElementById('btn-download-doc');
    if (!hasPins) {
        downloadBtn.style.display = 'none';
    } else {
        downloadBtn.addEventListener('click', () => {
            downloadReceipt(examType, meta.receiptTitle, pinsText);
        });
    }

    async function downloadReceipt(examKey, receiptTitle, pinsContent) {
        const btn = document.getElementById('btn-download-doc');
        const originalHTML = btn.innerHTML;
        btn.textContent = 'Generating...';
        btn.disabled = true;

        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const pinLines = String(pinsContent || '').split('\n').filter(l => l.trim() !== '');

            const scale = 3;
            const baseWidth = 640;
            const baseHeight = 290 + (pinLines.length * 90);

            canvas.width = baseWidth * scale;
            canvas.height = baseHeight * scale;

            ctx.scale(scale, scale);
            ctx.textBaseline = 'middle';

            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 0, baseWidth, baseHeight);

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(20, 20, baseWidth - 40, baseHeight - 40);

            ctx.fillStyle = '#1D5ED0';
            ctx.fillRect(20, 20, baseWidth - 40, 100);

            const loadImg = (src) => new Promise((resolve) => {
                const img = new Image();
                img.crossOrigin = 'Anonymous';
                img.onload = () => resolve(img);
                img.onerror = () => resolve(null);
                img.src = src;
            });

            const brytLogo = await loadImg('../../assets/img/brytpay-logo.png');
            const examLogo = await loadImg(`../../assets/img/${examKey.toLowerCase()}-logo.png`);

            ctx.fillStyle = '#ffffff';
            ctx.font = receiptTitle.length > 20 ? 'bold 23px sans-serif' : 'bold 28px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(receiptTitle, 45, 70);

            if (examLogo) {
                ctx.beginPath();
                ctx.arc(baseWidth - 80, 70, 45, 0, Math.PI * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                ctx.drawImage(examLogo, baseWidth - 115, 35, 70, 70);
            }

            let y = 180;
            pinLines.forEach((line) => {
                ctx.fillStyle = '#e2e8f0';
                ctx.fillRect(45, y - 35, baseWidth - 90, 75);
                ctx.fillStyle = '#f1f5f9';
                ctx.fillRect(45, y - 38, baseWidth - 90, 75);

                ctx.fillStyle = '#0f172a';
                ctx.font = 'bold 18px monospace';
                ctx.textAlign = 'center';
                ctx.fillText(line, baseWidth / 2, y);
                y += 90;
            });

            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(20, baseHeight - 100, baseWidth - 40, 2);

            if (brytLogo) {
                ctx.drawImage(brytLogo, (baseWidth / 2) - 60, baseHeight - 85, 120, 50);
            } else {
                ctx.fillStyle = '#1D5ED0';
                ctx.font = 'bold 18px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('BRYT PAY', baseWidth / 2, baseHeight - 60);
            }

            ctx.fillStyle = '#64748b';
            ctx.font = '14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Visit brytpay.name.ng to purchase more securely', baseWidth / 2, baseHeight - 20);

            if (window.Capacitor !== undefined) {
                const base64data = canvas.toDataURL('image/png', 1.0).split(',')[1];
                const fileName = `BRYT_${examKey.toUpperCase()}_PIN.png`;
                const savedFile = await window.Capacitor.Plugins.Filesystem.writeFile({
                    path: fileName, data: base64data, directory: 'CACHE'
                });
                await window.Capacitor.Plugins.Share.share({ title: 'PIN Card', url: savedFile.uri });
            } else {
                const link = document.createElement('a');
                link.download = `BRYT_${examKey.toUpperCase()}_PIN.png`;
                link.href = canvas.toDataURL('image/png', 1.0);
                link.click();
            }
        } catch (_) {
            alert('Could not save PIN card.');
        } finally {
            btn.innerHTML = originalHTML;
            btn.disabled = false;
        }
    }
});