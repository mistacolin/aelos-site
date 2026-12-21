// The waitlist forms on the home page. Each posts its email address to /api/waitlist and
// shows the result in the line under the field. The hidden "company" field is a trap for
// bots: people never see it, so a filled one is dropped by the server.
const ENDPOINT = '/api/waitlist';
const DONE = "You're on the list. We'll email you when Aelos is out.";
const BAD = 'That email address does not look right.';
const FAILED = 'That did not go through. Please try again in a moment.';

for (const form of document.querySelectorAll('form.wait')) {
  const email = form.elements.email, button = form.querySelector('button'), note = form.querySelector('.wait-note');
  const say = (text, state) => { note.textContent = text; form.dataset.state = state; };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.dataset.state === 'sending') return;
    const address = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { say(BAD, 'error'); email.focus(); return; }
    say('Adding you to the list.', 'sending');
    button.disabled = true;
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: address, company: form.elements.company.value, source: form.dataset.wait }),
      });
      if (res.status === 422) { say(BAD, 'error'); button.disabled = false; return; }
      if (!res.ok) throw new Error(String(res.status));
      // one signup covers both forms on the page
      for (const f of document.querySelectorAll('form.wait')) {
        f.dataset.state = 'done';
        f.querySelector('.wait-note').textContent = DONE;
      }
    } catch {
      say(FAILED, 'error');
      button.disabled = false;
    }
  });
}
