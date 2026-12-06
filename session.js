// Loaded by the host before a lesson starts. A lesson supplies only its JSON state.
(() => {
  'use strict';
  const tag = document.currentScript;
  const id = tag.dataset.installation;
  const version = tag.dataset.version;
  const key = 'eduhub:session:' + id;
  let adapter, baseline, lastPayload, interrupted = false, restoring = false;
  let observer;
  function read() {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function notice(message) {
    if (!document.body) return;
    let box = document.getElementById('eduhub-session-notice');
    if (!box) {
      box = document.createElement('aside');
      box.id = 'eduhub-session-notice';
      box.setAttribute('role','status');
      box.style.cssText = 'position:fixed;bottom:0;inset-inline:0;z-index:99999;padding:10px;background:#fff3bc;color:#422e0b;text-align:center;font:16px system-ui';
      document.body.append(box);
    }
    if (box.textContent !== message) box.textContent = message;
  }
  function flush() {
    if (!adapter || restoring || interrupted) return;
    try {
      const value = adapter.capture();
      if (!value) return; // Home or a paused lesson has nothing new to save.
      const payload = JSON.stringify(value);
      if (payload === lastPayload) return;
      if (localStorage.getItem(key) !== baseline) {
        interrupted = true;
        notice('Nowszy zapis jest w innym oknie. Otwórz lekcję ponownie, aby go wczytać.');
        return;
      }
      if (value.phase === 'done' && !baseline) return;
      const raw = JSON.stringify({schema:1, version, savedAt:Date.now(), ...value});
      localStorage.setItem(key, raw);
      baseline = raw;
      lastPayload = payload;
    } catch {
      notice('Nie udało się zapisać postępu. Zostaw lekcję otwartą i sprawdź dostępne miejsce na urządzeniu.');
    }
  }
  function registerLesson(next) {
    if (adapter) return;
    adapter = next;
    baseline = read();
    let saved;
    try { saved = JSON.parse(baseline); } catch { /* An unreadable record can be replaced by a new round. */ }
    restoring = true;
    try {
      if (saved?.schema === 1 && saved.version === version && saved.phase === 'play') {
        const {schema,version:release,savedAt,...payload}=saved;
        lastPayload=JSON.stringify(payload);
        adapter.restore(saved.data);
      } else if (!baseline && adapter.migrate) {
        adapter.migrate();
      }
    } catch {
      notice('Nie udało się przywrócić tej rundy. Możesz rozpocząć kolejną.');
    } finally { restoring = false; }
    flush();
    observer = new MutationObserver(flush);
    observer.observe(document.body, {childList:true, subtree:true, attributes:true, characterData:true});
    // Native input can run microtasks between the capture phase and the
    // lesson's target handler. Save after bubbling; a task covers stopped events.
    let pending;
    function afterAction() { clearTimeout(pending); pending=setTimeout(flush,0); }
    for (const event of ['input','change','click','drop','keyup','submit']) {
      window.addEventListener(event,afterAction,true);
      window.addEventListener(event,flush);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    window.addEventListener('pagehide', flush);
  }
  window.EduHub = Object.freeze({
    version:'0.3', isEduHub:true, registerLesson, saveLesson:flush,
    getGroqKey() { try { return localStorage.getItem('eduhub:groq-key') || ''; } catch { return ''; } },
    savedState() { try { const s = JSON.parse(read()); return s?.version === version ? s.data : null; } catch { return null; } }
  });
})();
