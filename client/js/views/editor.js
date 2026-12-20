// Full-screen gift editor workspace.
import { openEditor } from '../../studio/editor.js';
import { html, ic } from '../ui.js';

export async function render(main, params, query = {}) {
  main.classList.add('ws-host');
  try {
    const cleanup = await openEditor(main, params.projectId, { mode: query.mode || null });
    return () => { cleanup?.(); main.classList.remove('ws-host'); };
  } catch (e) {
    main.classList.remove('ws-host');
    main.innerHTML = String(html`<div class="card" style="margin:40px auto;max-width:560px"><h2>${ic('info')} This project could not be opened</h2><p class="text-muted">${e.message}</p><a class="btn primary" href="#/library">Back to the gift library</a></div>`);
    return null;
  }
}
