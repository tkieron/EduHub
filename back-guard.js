// One same-document history entry gives system Back a cancellable destination.
(() => {
  'use strict';
  const home = new URL('./',document.currentScript.src).href;
  const lesson = location.pathname.startsWith(new URL('apps/',home).pathname);
  const marker = 'eduHubBackGuard';
  const history = window.history;
  let dialog, watcher, leaving = false;
  function armHistory() {
    if (!history.state?.[marker]) history.pushState({...history.state,[marker]:true},'');
  }
  function stay() { dialog?.close(); }
  function leave() {
    leaving = true;
    window.EduHub?.saveLesson();
    watcher?.destroy();
    stay();
    // First remove the guard entry. The next pop is the real exit.
    if (history.state?.[marker]) history.back();
    else exitPage();
  }
  function exitPage() {
    if (lesson) {
      const ref = document.referrer;
      if (ref && new URL(ref).origin === location.origin && new URL('./',ref).href === home) history.back();
      else location.replace(home);
    } else {
      window.close();
      history.back();
      // An installed PWA can start without a previous document. Some browsers
      // reserve closing that OS window for the user's next system Back gesture.
      setTimeout(() => {
        if (!leaving || document.hidden || document.getElementById('eduhub-exit-note')) return;
        const note=document.createElement('div');
        note.id='eduhub-exit-note'; note.setAttribute('role','status');
        note.textContent='Naciśnij Wstecz jeszcze raz, aby zamknąć EduHub.';
        note.style.cssText='position:fixed;bottom:12px;inset-inline:12px;z-index:9999;background:#163e2d;color:#fff;padding:14px;border-radius:10px;text-align:center;font:16px system-ui';
        document.body.append(note);
        // A user who continues working should get protection again.
        document.addEventListener('pointerdown',() => { note.remove(); leaving=false; armHistory(); watch(); },{once:true,capture:true});
      },250);
    }
  }
  function ask() {
    if (leaving) return;
    if (dialog?.open) { stay(); return; }
    const open = document.querySelector('dialog[open]');
    if (open) { if (open.dispatchEvent(new Event('cancel',{cancelable:true}))) open.close(); return; }
    window.EduHub?.saveLesson();
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'eduhub-back-dialog';
      dialog.setAttribute('aria-labelledby','eduhub-back-title');
      dialog.style.cssText='border:0;border-radius:16px;padding:24px;max-width:min(90vw,380px);background:#fff;color:#183b2f;box-shadow:0 12px 60px #142e2944;font:16px system-ui';
      const title = document.createElement('h2');
      title.id='eduhub-back-title';
      title.textContent=lesson?'Wrócić do EduHuba?':'Czy chcesz wyjść z EduHuba?';
      title.style.cssText='font:700 22px system-ui;margin:0 0 18px';
      const actions = document.createElement('div');
      actions.style.cssText='display:flex;flex-wrap:wrap;gap:10px';
      for (const [label,action,primary] of [['Zostań',stay,true],[lesson?'Wróć do EduHuba':'Wyjdź',leave,false]]) {
        const btn = document.createElement('button');
        btn.type='button'; btn.autofocus=primary; btn.textContent=label; btn.onclick=action;
        btn.style.cssText='padding:11px 16px;border:1px solid #237050;border-radius:9px;font:600 16px system-ui;cursor:pointer;background:'+(primary?'#196343;color:white':'white;color:#16503b');
        actions.append(btn);
      }
      dialog.append(title,actions);
      document.body.append(dialog);
    }
    dialog.showModal();
  }
  function watch() {
    if (!('CloseWatcher' in window) || leaving) return;
    watcher?.destroy();
    watcher = new CloseWatcher();
    watcher.onclose = () => { ask(); if (!leaving) watch(); };
  }
  // On return from a pre-upgrade lesson, keep its forward entry available
  // to the library's recovery action; pushing now would discard it.
  function armOnArrival() {
    const nav=window.navigation;
    const forward=nav?.entries()[nav.currentEntry.index+1];
    if (!lesson && forward?.url?.startsWith(new URL('apps/',home).href)) return;
    armHistory();
  }
  armOnArrival();
  window.addEventListener('popstate',() => {
    if (leaving) { exitPage(); return; }
    if (history.state?.[marker]) return;
    armHistory(); ask();
  });
  window.addEventListener('pageshow',() => { leaving=false; armOnArrival(); watch(); });
  window.addEventListener('pagehide',() => watcher?.destroy());
})();
