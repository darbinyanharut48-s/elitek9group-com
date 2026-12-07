document.addEventListener('DOMContentLoaded', () => {
    const chat = document.getElementById('chat');
    const widget = document.getElementById('chat-widget');
    const launcher = document.getElementById('voiceBtn');
    const close = document.getElementById('close-chat-btn');
    if (!chat || !widget || !launcher || !close) return;

    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/dogbot.css?v=20261207a';
    document.head.appendChild(css);
    widget.classList.add('dogbot-chat');
    widget.setAttribute('role', 'dialog');
    widget.setAttribute('aria-label', 'DogBot website assistant');
    chat.setAttribute('role', 'log');
    chat.setAttribute('aria-live', 'polite');
    close.setAttribute('aria-label', 'Close DogBot');
    launcher.setAttribute('aria-label', 'Chat or talk with DogBot');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'chat-widget');
    widget.querySelector('#chat-header span').textContent = 'DogBot';

    // Static markup only. Messages and provider responses use textContent.
    launcher.innerHTML = '<video autoplay muted loop playsinline style="width:100%;height:100%;object-fit:cover;border-radius:50%;"><source src="/assets/images/dogbot-icon.mp4" type="video/mp4"></video><span class="btn-text">Chat or talk<br>with DogBot</span>';
    const form = document.createElement('form');
    form.className = 'dogbot-compose';
    form.innerHTML = '<label class="dogbot-input-label" for="dogbot-input">Your question</label><div class="dogbot-input-row"><input id="dogbot-input" type="text" maxlength="1000" placeholder="Ask about training, dogs, or visits…" autocomplete="off" required><button class="dogbot-send" type="submit">Send</button></div><div class="dogbot-tools"><button class="dogbot-mic" type="button" aria-pressed="false">🎙 Speak</button><select aria-label="Voice input language"><option value="en-US">English</option><option value="ru-RU">Русский</option><option value="hy-AM">Հայերեն</option><option value="he-IL">עברית</option></select><label class="dogbot-sound"><input type="checkbox"> Read replies</label></div><div class="dogbot-status" role="status" aria-live="polite"></div><p class="dogbot-privacy">AI answers can be mistaken. Messages go to Google Gemini and may be used to improve Google products. Please don’t share personal or sensitive details.</p>';
    widget.appendChild(form);
    const contact = document.createElement('div');
    contact.className = 'dogbot-contact';
    const contactLink = document.createElement('a');
    contactLink.href = '/consultation';
    contactLink.textContent = 'Prefer a trainer? Book a free consultation';
    contact.appendChild(contactLink);
    widget.appendChild(contact);

    const input = form.querySelector('input[type="text"]');
    const send = form.querySelector('.dogbot-send');
    const mic = form.querySelector('.dogbot-mic');
    const language = form.querySelector('select');
    const sound = form.querySelector('input[type="checkbox"]');
    const status = form.querySelector('.dogbot-status');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = SpeechRecognition ? new SpeechRecognition() : null;
    let listening = false;
    let busy = false;
    let controller = null;
    let open = false;
    let greeted = false;
    const history = [];
    const trainerLinks = [
        { title: 'Voskan: 818-357-3797', url: 'tel:+18183573797' },
        { title: 'Simon: 818-802-8803', url: 'tel:+18188028803' },
        { title: 'Free consultation', url: '/consultation' }
    ];

    function addMessage(role, text, links = []) {
        const p = document.createElement('p');
        p.className = role === 'user' ? 'dogbot-user' : 'dogbot-message';
        const label = document.createElement('strong');
        label.textContent = role === 'user' ? 'You' : 'DogBot';
        p.append(label, document.createTextNode(text));
        if (links.length) {
            const list = document.createElement('span');
            list.className = 'dogbot-message-links';
            links.forEach(link => {
                // Only same-site paths and the two verified trainer numbers.
                if (typeof link.url !== 'string' || /[\\\s]/.test(link.url)) return;
                if (!/^\/(?!\/)/.test(link.url) && !trainerLinks.some(t => t.url === link.url)) return;
                const a = document.createElement('a');
                a.href = link.url;
                a.textContent = link.title;
                list.appendChild(a);
            });
            p.appendChild(list);
        }
        chat.appendChild(p);
        while (chat.children.length > 50) chat.firstElementChild.remove();
        chat.scrollTop = chat.scrollHeight;
    }

    function stopVoice() {
        if (recognition && listening) recognition.abort();
        listening = false;
        mic.textContent = '🎙 Speak';
        mic.setAttribute('aria-pressed', 'false');
        launcher.classList.remove('is-listening-active');
        if (window.speechSynthesis) window.speechSynthesis.cancel();
    }

    function setOpen(show) {
        open = show;
        widget.style.display = show ? 'flex' : 'none';
        launcher.setAttribute('aria-expanded', String(show));
        launcher.querySelector('.btn-text').style.visibility = show ? 'hidden' : '';
        if (show) {
            if (!greeted) {
                greeted = true;
                addMessage('assistant', 'Hi, I’m DogBot! Ask me about Elite K9 Group training, available dogs, Tune-Up stays, or visiting our team. You can type or use the microphone.');
                const suggestions = document.createElement('div');
                suggestions.className = 'dogbot-suggestions';
                ['What training do you offer?', 'Which dogs are available?', 'Where are you located?'].forEach(question => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.textContent = question;
                    button.onclick = () => { if (!busy) { input.value = question; form.requestSubmit(); } };
                    suggestions.appendChild(button);
                });
                chat.appendChild(suggestions);
            }
            input.focus({ preventScroll: true });
        } else {
            stopVoice();
            if (controller) controller.abort();
            launcher.focus({ preventScroll: true });
        }
    }
    launcher.onclick = () => setOpen(!open);
    close.onclick = () => setOpen(false);
    widget.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    });
    sound.onchange = () => { if (!sound.checked && window.speechSynthesis) window.speechSynthesis.cancel(); };
    if (!window.speechSynthesis) sound.disabled = true;

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const message = input.value.trim();
        if (!message || busy) return;
        stopVoice();
        busy = true;
        send.disabled = true;
        mic.disabled = true;
        input.value = '';
        addMessage('user', message);
        status.textContent = 'Checking our website information…';
        controller = new AbortController();
        const timeout = setTimeout(() => controller && controller.abort(), 25000);
        try {
            const response = await fetch('/api/dogbot', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message, history: history.slice(-6), language: language.value }),
                signal: controller.signal
            });
            const data = await response.json();
            if (typeof data.answer !== 'string' || !data.answer.trim()) throw new Error('Invalid answer');
            const links = [
                ...(Array.isArray(data.sources) ? data.sources : []),
                ...(data.needsTrainer ? trainerLinks : [])
            ];
            addMessage('assistant', data.answer, links);
            if (response.ok && !data.unavailable) {
                history.push({ role: 'user', content: message }, { role: 'assistant', content: data.answer });
                if (history.length > 6) history.splice(0, history.length - 6);
            } else {
                input.value = message;
            }
            if (sound.checked && open && window.speechSynthesis) {
                const speech = new SpeechSynthesisUtterance(data.answer);
                speech.lang = data.language || language.value;
                window.speechSynthesis.speak(speech);
            }
            status.textContent = data.unavailable ? 'You can try again or contact our trainers.' : '';
        } catch (error) {
            input.value = message;
            if (open) {
                addMessage('assistant', 'I can’t check that right now. Please contact our trainers — they’ll be happy to answer your questions!', trainerLinks);
                status.textContent = 'Your question is saved below. You can try again.';
            }
        } finally {
            clearTimeout(timeout);
            controller = null;
            busy = false;
            send.disabled = false;
            mic.disabled = !recognition;
        }
    });

    if (recognition) {
        recognition.interimResults = false;
        recognition.continuous = false;
        mic.onclick = () => {
            if (listening) { stopVoice(); status.textContent = ''; return; }
            if (busy) return;
            stopVoice();
            recognition.lang = language.value;
            try {
                recognition.start();
                listening = true;
                mic.textContent = 'Stop listening';
                mic.setAttribute('aria-pressed', 'true');
                launcher.classList.add('is-listening-active');
                status.textContent = 'Listening…';
            } catch (error) {
                stopVoice();
                status.textContent = 'Microphone unavailable. You can type your question.';
            }
        };
        recognition.onresult = event => {
            if (!open) return;
            input.value = event.results[0][0].transcript.slice(0, 1000);
            form.requestSubmit();
        };
        recognition.onend = () => {
            listening = false;
            mic.textContent = '🎙 Speak';
            mic.setAttribute('aria-pressed', 'false');
            launcher.classList.remove('is-listening-active');
            if (status.textContent === 'Listening…') status.textContent = '';
        };
        recognition.onerror = event => {
            if (event.error !== 'aborted') status.textContent = 'Microphone unavailable. You can type your question.';
        };
    } else {
        mic.disabled = true;
        mic.title = 'Voice input is not supported by this browser. Please type your question.';
        status.textContent = 'Voice input is unavailable here. Text chat still works.';
    }
});
