import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, avatar, onAction, toastError, empty, loader, setBusy, userLine } from '../ui.js';
import { viewRoot } from './view-root.js';
import { postCard, postActions } from '../components/post-card.js';

export async function render(el, _params, query) {
  const root = viewRoot(el);
  let scope = query.scope === 'following' ? 'following' : 'all';
  let posts = [];
  let image = null;

  root.innerHTML = String(html`
    <div class="layout-main-side">
      <div class="stack">
        <form class="card composer" data-composer>
          <div class="row" style="align-items:flex-start">${avatar({ ...store.user, online: true }, 44)}
            <textarea class="textarea" name="body" maxlength="2000" placeholder="What's sparking in the Nexus, ${store.user.displayName.split(' ')[0]}?" aria-label="Write a post"></textarea></div>
          <div data-preview></div>
          <div class="row" style="border-top:1px solid var(--border);padding-top:10px;margin-top:6px">
            <label class="btn ghost sm" style="cursor:pointer">${ic('image')} Photo<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-file hidden></label>
            <span class="spacer"></span>
            <button class="btn primary sm" data-post-btn>${ic('send')} Post</button>
          </div>
        </form>
        <div class="tabs" role="tablist"><button class="tab ${scope === 'all' ? 'active' : ''}" data-action="scope" data-scope="all">Everyone</button><button class="tab ${scope === 'following' ? 'active' : ''}" data-action="scope" data-scope="following">Following</button></div>
        <div class="stack" data-posts>${loader()}</div>
      </div>
      <aside class="stack" data-side></aside>
    </div>`);

  const list = root.querySelector('[data-posts]');
  const drawPosts = () => { list.innerHTML = posts.length ? posts.map((p) => postCard(p)).join('') : String(empty('feed', scope === 'following' ? 'Follow members to see their posts here.' : 'No posts yet. Be the first!')); };
  const load = async () => {
    list.innerHTML = String(loader());
    posts = (await api.get(`/social/posts?scope=${scope}`)).posts;
    drawPosts();
  };

  const handlers = postActions(root, {
    getPost: (id) => posts.find((p) => p.id === id),
    replacePost: (post, { openComments } = {}) => {
      posts = posts.map((p) => (p.id === post.id ? post : p));
      const node = root.querySelector(`[data-post="${post.id}"]`);
      if (node) { node.outerHTML = String(postCard(post)); if (openComments) root.querySelector(`[data-post="${post.id}"] [data-comments]`).hidden = false; }
    },
    removePost: (id) => { posts = posts.filter((p) => p.id !== id); root.querySelector(`[data-post="${id}"]`)?.remove(); },
  });
  onAction(root, {
    ...handlers,
    scope: ({ scope: s }, btn) => { scope = s; root.querySelectorAll('[data-action="scope"]').forEach((b) => b.classList.toggle('active', b === btn)); load(); },
    'remove-image': () => { image = null; root.querySelector('[data-preview]').innerHTML = ''; },
    follow: async ({ id }, btn) => { await api.post(`/users/${id}/follow`); btn.outerHTML = '<span class="badge status-active">Following</span>'; },
  });

  root.querySelector('[data-file]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const prev = root.querySelector('[data-preview]');
    prev.innerHTML = String(loader());
    try {
      image = (await api.upload('post', file)).url;
      prev.innerHTML = String(html`<div class="preview-img"><img src="${image}" alt="Upload preview"><button type="button" class="icon-btn" style="position:absolute;top:6px;right:6px" data-action="remove-image" aria-label="Remove image">${ic('x')}</button></div>`);
    } catch (err) { prev.innerHTML = ''; toastError(err); }
    e.target.value = '';
  });

  root.querySelector('[data-composer]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ta = e.target.elements.body;
    const btn = e.target.querySelector('[data-post-btn]');
    setBusy(btn, true);
    try {
      const { post } = await api.post('/social/posts', { body: ta.value, imageUrl: image });
      ta.value = ''; image = null; root.querySelector('[data-preview]').innerHTML = '';
      posts.unshift(post); drawPosts();
    } catch (err) { toastError(err); }
    setBusy(btn, false);
  });

  // Sidebar: suggested members
  api.get('/users?filter=suggested').then(({ users }) => {
    root.querySelector('[data-side]').innerHTML = String(html`<div class="card"><div class="card-head">${ic('users')}<h3>Who to follow</h3></div>
      <div class="stack" style="--gap:12px">${users.slice(0, 6).map((u) => html`<div class="row">${userLine(u, { size: 36 })}<span class="spacer"></span><button class="btn sm" data-action="follow" data-id="${u.id}">Follow</button></div>`)}</div></div>
      <div class="card"><div class="card-head">${ic('gift')}<h3>Gift a post</h3></div><p class="text-2" style="font-size:13.5px">Tap <strong style="color:var(--coin)">Send gift</strong> on any post to reward its author. Gifts appear on the post and play a live animation for the recipient.</p></div>`);
  }).catch(() => {});

  await load();
}
