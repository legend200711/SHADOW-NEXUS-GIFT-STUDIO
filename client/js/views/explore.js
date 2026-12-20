import { api } from '../api.js';
import { html, ic, avatar, onAction, empty, loader, roleBadge } from '../ui.js';
import { viewRoot } from './view-root.js';
import { openGiftFlow } from '../components/gift-send.js';

export async function render(el) {
  const root = viewRoot(el);
  let filter = 'all', q = '', users = [];
  root.innerHTML = String(html`
    <div class="page-head"><div class="titles"><h1>Explore Members</h1><p>Find people across the Nexus — follow, message, or surprise them with a gift.</p></div></div>
    <div class="row wrap" style="margin-bottom:18px">
      <div style="position:relative;flex:1;min-width:220px"><input class="input" data-q placeholder="Search by name, username or bio…" aria-label="Search members" style="padding-left:40px"><span style="position:absolute;left:12px;top:11px;color:var(--muted);width:18px;height:18px">${ic('search')}</span></div>
      <div class="chips">${['all', 'online', 'following', 'suggested'].map((f) => html`<button class="chip ${f === filter ? 'active' : ''}" data-action="filter" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`)}</div>
    </div>
    <div class="grid grid-auto" style="--min:260px" data-list>${loader()}</div>`);

  const list = root.querySelector('[data-list]');
  const draw = () => {
    list.innerHTML = users.length ? users.map((u) => html`<div class="card tight" style="padding:0;overflow:hidden">
      <div style="height:70px;background:url('${u.coverUrl}') center/cover"></div>
      <div style="padding:0 16px 16px;margin-top:-30px">
        <a href="#/u/${u.username}">${avatar(u, 64)}</a>
        <div class="row" style="margin-top:6px"><a href="#/u/${u.username}" style="color:inherit"><strong>${u.displayName}</strong></a>${roleBadge(u.role)}${u.online ? html`<span class="badge status-active">online</span>` : ''}</div>
        <div class="text-muted" style="font-size:12.5px">@${u.username} · ${u.stats.followers} followers · ${u.stats.giftsReceived} gifts</div>
        <p class="text-2" style="font-size:13px;margin:8px 0 12px;min-height:40px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${u.bio}</p>
        ${u.isSelf ? html`<a class="btn sm block" href="#/u/${u.username}">View your profile</a>` : html`<div class="row">
          <button class="btn sm ${u.isFollowing ? '' : 'primary'}" data-action="follow" data-id="${u.id}" style="flex:1">${u.isFollowing ? 'Following' : 'Follow'}</button>
          <a class="btn sm" href="#/messages/${u.id}" aria-label="Message ${u.displayName}">${ic('message')}</a>
          <button class="btn sm gift" data-action="gift" data-id="${u.id}" aria-label="Send gift to ${u.displayName}">${ic('gift')}</button></div>`}
      </div></div>`).join('') : String(empty('users', 'No members match your search.'));
  };
  const load = async () => { users = (await api.get(`/users?filter=${filter}&q=${encodeURIComponent(q)}`)).users; draw(); };

  let t;
  root.querySelector('[data-q]').addEventListener('input', (e) => { q = e.target.value; clearTimeout(t); t = setTimeout(load, 250); });
  onAction(root, {
    filter: ({ f }, btn) => { filter = f; root.querySelectorAll('[data-action="filter"]').forEach((b) => b.classList.toggle('active', b === btn)); load(); },
    follow: async ({ id }) => {
      const u = users.find((x) => x.id === id);
      const { user } = u.isFollowing ? await api.del(`/users/${id}/follow`) : await api.post(`/users/${id}/follow`);
      users = users.map((x) => (x.id === id ? user : x)); draw();
    },
    gift: ({ id }) => openGiftFlow({ recipient: users.find((x) => x.id === id), lockRecipient: true, contextType: 'profile', contextId: id }),
  });
  await load();
}
