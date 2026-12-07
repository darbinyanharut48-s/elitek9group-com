(() => {
    const form = document.getElementById('referral-form');
    if (!form) return;
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById('referral-form-status');
    const success = document.getElementById('referral-success');
    let sending = false;

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (sending) return;
        for (const input of form.querySelectorAll('input:not([type="radio"]):not([type="hidden"])')) {
            input.value = input.value.trim();
        }
        if (!form.reportValidity()) return;

        sending = true;
        button.disabled = true;
        button.textContent = 'Sending request...';
        form.setAttribute('aria-busy', 'true');
        status.textContent = '';
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 20000);
        try {
            const response = await fetch(form.action, {
                method: 'POST',
                body: new FormData(form),
                headers: { Accept: 'application/json' },
                signal: controller.signal
            });
            if (!response.ok) throw new Error('Request failed');
            form.reset();
            form.hidden = true;
            success.hidden = false;
            success.querySelector('h2').focus();
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({
                event: 'lead_form_submit',
                form_name: 'referral_program',
                page_path: window.location.pathname,
                page_title: document.title
            });
        } catch (error) {
            status.textContent = "We couldn't confirm your request. Please try again, or call 818-357-3797 for help.";
        } finally {
            window.clearTimeout(timeout);
            sending = false;
            button.disabled = false;
            button.textContent = 'Request My Referral Code';
            form.removeAttribute('aria-busy');
        }
    });
})();
