/* ===== GROOVIO app.js ===== */
const $ = id => document.getElementById(id);
const MAX_MB = 50;

/* ---------- saving (localStorage) ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('gv_' + k)) ?? d; } catch { return d; } };
function save(k, v) {
  try { localStorage.setItem('gv_' + k, JSON.stringify(v)); return true; }
  catch { toast('Phone storage is full'); return false; }
}

/* Starter artists so the app is not empty. They are labelled "Demo". */
const demo = (id, fullname, username, role, live) => ({ id, fullname, username, role, live, demo: true, bio: 'Demo artist' });
const DEMOS = [
  demo('d1', 'Demo Drummer', 'demo_drums', 'Drummer', true),
  demo('d2', 'Demo Guitarist', 'demo_guitar', 'Guitarist'),
  demo('d3', 'Demo DJ', 'demo_dj', 'DJ/Producer', true),
  demo('d4', 'Demo Singer', 'demo_vocals', 'Singer'),
  demo('d5', 'Demo Pianist', 'demo_keys', 'Pianist'),
  demo('d6', 'Demo Dancer', 'demo_moves', 'Dancer')
];
const ICONS = { Drummer: '🥁', Guitarist: '🎸', 'DJ/Producer': '🎧', Singer: '🎤', Pianist: '🎹', Dancer: '💃' };

let users = load('users', []);
let meId = load('me', null);
let posts = load('posts', null) || DEMOS.map((a, i) => ({ id: 'p' + a.id, userId: a.id, type: 'demo', caption: 'Welcome to my ' + a.role + ' page 🎶', time: i, likes: [], comments: [] }));
let follows = load('follows', {});
let filter = 'All', picked = null, commentPostId = null, deleteId = null;

const me = () => users.find(u => u.id === meId);
const getUser = id => users.find(u => u.id === id) || DEMOS.find(u => u.id === id);
const myFollows = () => follows[meId] || [];
/* esc() stops typed text from running as code */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/* Simple scramble. NOT real security: Supabase will handle passwords later */
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 2200);
}

/* ---------- media files (IndexedDB) ---------- */
let db; const urls = {};
const openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open('groovio', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('media');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const media = (mode, fn) => new Promise((ok, no) => {
  if (!db) return no(new Error('no storage'));
  const t = db.transaction('media', mode), r = fn(t.objectStore('media'));
  t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
});
async function fillMedia(box) {
  for (const el of box.querySelectorAll('[data-media]')) {
    const id = el.dataset.media;
    try {
      if (!urls[id]) {
        const file = await media('readonly', s => s.get(id));
        if (file) urls[id] = URL.createObjectURL(file);
      }
      if (urls[id]) el.src = urls[id];
    } catch { toast('Could not load a file'); }
  }
}
function mediaHTML(p, reel) {
  if (p.type === 'demo') return `<div class="demo-art">${ICONS[getUser(p.userId).role]}</div>`;
  if (p.type === 'image') return `<img class="media" data-media="${p.id}" alt="${esc(p.caption)}">`;
  if (p.type === 'audio') return `<audio class="media" data-media="${p.id}" controls></audio>`;
  return `<video class="media" data-media="${p.id}" playsinline ${reel ? 'loop muted data-act="sound"' : 'controls'}></video>`;
}

/* ---------- building blocks ---------- */
const avatar = (u, big) => `<div class="avatar${big ? ' big' : ''}">${esc(u.fullname[0].toUpperCase())}</div>`;
const followBtn = id => id === meId ? '' :
  `<button class="btn sm ${myFollows().includes(id) ? 'following' : ''}" data-act="follow" data-id="${id}">${myFollows().includes(id) ? 'Following' : 'Follow'}</button>`;
const userRow = u => `<div class="user"><button data-act="artist" data-id="${u.id}">${avatar(u)}</button>
  <button class="info" data-act="artist" data-id="${u.id}"><b>${esc(u.fullname)}</b>${u.live ? ' 🔴 LIVE' : ''}<small>@${esc(u.username)} · ${esc(u.role)}${u.demo ? ' · Demo' : ''}</small></button>${followBtn(u.id)}</div>`;
const likeBtn = p => `<button data-act="like" data-id="${p.id}" class="${p.likes.includes(meId) ? 'liked' : ''}">♥ <span>${p.likes.length}</span></button>`;
const actions = p => `${likeBtn(p)}<button data-act="comment" data-id="${p.id}">💬 <span data-count="${p.id}">${p.comments.length}</span></button>
  <button data-act="share" data-id="${p.id}">↗ Share</button>${p.userId === meId ? `<button data-act="delete" data-id="${p.id}">🗑 Delete</button>` : ''}`;
const postHTML = p => `<article class="post">${userRow(getUser(p.userId))}${mediaHTML(p)}<div class="actions">${actions(p)}</div><p class="caption">${esc(p.caption)}</p></article>`;
const sorted = () => posts.filter(p => getUser(p.userId)).sort((a, b) => b.time - a.time);

/* ---------- pages ---------- */
function renderHome() {
  $('stories').innerHTML = `<button class="story" data-act="go" data-page="create"><div class="ring">${avatar(me())}</div>+ Add</button>` +
    DEMOS.concat(users.filter(u => u.id !== meId)).map(u =>
      `<button class="story" data-act="artist" data-id="${u.id}"><div class="ring">${avatar(u)}</div>${esc(u.username.slice(0, 9))}</button>`).join('');
  $('feed').innerHTML = sorted().map(postHTML).join('');
  fillMedia($('feed'));
}
function renderExplore() {
  const q = $('searchInput').value.trim().toLowerCase();
  const list = users.filter(u => u.id !== meId).concat(DEMOS).filter(u =>
    (filter === 'All' || (filter === 'LIVE' ? u.live : u.role === filter)) &&
    (u.fullname + ' ' + u.username + ' ' + u.role).toLowerCase().includes(q));
  $('artistList').innerHTML = list.map(userRow).join('') || '<p class="empty">No artists found. Try another search.</p>';
}
function renderReels() {
  $('reels').innerHTML = sorted().map(p => {
    const u = getUser(p.userId);
    return `<div class="reel">${mediaHTML(p, true)}<div class="side">${actions(p)}</div>
      <div class="reel-info"><b>@${esc(u.username)}</b> · ${esc(u.role)} ${followBtn(u.id)}<p>${esc(p.caption)}</p></div></div>`;
  }).join('');
  fillMedia($('reels'));
  /* play only the video on screen */
  const watch = new IntersectionObserver(list => list.forEach(e => {
    const v = e.target.querySelector('video');
    if (v) e.isIntersecting ? v.play().catch(() => {}) : v.pause();
  }), { threshold: .6 });
  $('reels').querySelectorAll('.reel').forEach(r => watch.observe(r));
}
function counts() {
  const mine = posts.filter(p => p.userId === meId);
  $('postCount').textContent = mine.length;
  $('followingCount').textContent = myFollows().length;
  $('followerCount').textContent = Object.values(follows).filter(list => list.includes(meId)).length;
}
function renderProfile() {
  const u = me();
  $('profileAvatar').textContent = u.fullname[0].toUpperCase();
  $('profileName').textContent = u.fullname;
  $('profileUsername').textContent = '@' + u.username;
  $('profileRole').textContent = u.role;
  $('profileBio').textContent = u.bio || '';
  counts();
  $('profileGrid').innerHTML = sorted().filter(p => p.userId === meId).map(p =>
    `<button class="tile" data-act="open" data-id="${p.id}">${p.type === 'image' ? `<img data-media="${p.id}" alt="">` : p.type === 'video' ? `<video data-media="${p.id}" muted preload="metadata"></video>` : '🎵'}</button>`).join('') ||
    '<p class="muted">No posts yet. Tap + to share your first.</p>';
  fillMedia($('profileGrid'));
}
const renders = { home: renderHome, explore: renderExplore, reels: renderReels, create: () => {}, profile: renderProfile };
const currentPage = () => document.querySelector('.nav-btn.active').dataset.page;
function showPage(name) {
  document.querySelectorAll('audio,video').forEach(m => m.pause());
  document.querySelectorAll('.page').forEach(p => p.hidden = p.id !== 'page-' + name);
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page === name));
  /* empty other pages so no hidden video keeps playing */
  $('feed').innerHTML = $('reels').innerHTML = '';
  renders[name]();
  window.scrollTo(0, 0);
}
function view(title, html) {
  $('viewTitle').textContent = title; $('viewBody').innerHTML = html;
  $('viewModal').hidden = false; fillMedia($('viewBody'));
}
function closeModal(id) {
  $(id).hidden = true;
  if (id === 'viewModal') $('viewBody').innerHTML = '';
}

/* ---------- sign up, log in, log out ---------- */
function start() {
  const loggedIn = !!me();
  $('auth').hidden = loggedIn; $('app').hidden = !loggedIn;
  if (loggedIn) showPage('home');
}
function authTab(signup) {
  $('signupForm').hidden = !signup; $('loginForm').hidden = signup;
  $('tabSignup').classList.toggle('active', signup); $('tabLogin').classList.toggle('active', !signup);
}
$('tabSignup').onclick = () => authTab(true);
$('tabLogin').onclick = () => authTab(false);
const values = form => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, k === 'password' ? v : v.trim()]));
function checkName(d, ownId) {
  if (!d.fullname) return 'Enter your full name';
  if (!/^[a-z0-9_.]{3,20}$/i.test(d.username)) return 'Username: 3-20 letters, numbers, _ or .';
  if (users.concat(DEMOS).some(u => u.id !== ownId && u.username.toLowerCase() === d.username.toLowerCase())) return 'That username is taken';
  return '';
}
$('signupForm').onsubmit = e => {
  e.preventDefault();
  const d = values(e.target);
  let err = checkName(d);
  if (!err && !/^\S+@\S+\.\S+$/.test(d.email)) err = 'Enter a valid email';
  if (!err && users.some(u => u.email === d.email.toLowerCase())) err = 'That email already has an account. Log in instead';
  if (!err && d.password.length < 6) err = 'Password needs 6 or more characters';
  if (!err && !d.role) err = 'Choose your role';
  $('signupError').textContent = err;
  if (err) return;
  const user = { id: 'u' + Date.now(), fullname: d.fullname, username: d.username, email: d.email.toLowerCase(), pass: hash(d.password), role: d.role, bio: '' };
  users.push(user);
  if (!save('users', users)) return;
  meId = user.id; save('me', meId); e.target.reset(); start();
};
$('loginForm').onsubmit = e => {
  e.preventDefault();
  const d = values(e.target), name = d.login.toLowerCase();
  const u = users.find(u => u.email === name || u.username.toLowerCase() === name);
  const err = !d.login || !d.password ? 'Fill in both fields' : !u ? 'No account found on this phone' : u.pass !== hash(d.password) ? 'Wrong password' : '';
  $('loginError').textContent = err;
  if (err) return;
  meId = u.id; save('me', meId); e.target.reset(); start();
};
$('logoutBtn').onclick = () => { meId = null; save('me', null); clearPick(); $('caption').value = ''; authTab(false); $('feed').innerHTML = ''; start(); };

/* ---------- all other taps ---------- */
document.addEventListener('click', e => {
  const close = e.target.closest('[data-close]');
  if (close) return closeModal(close.dataset.close);
  const nav = e.target.closest('.nav-btn');
  if (nav) return showPage(nav.dataset.page);
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const { act, id, page } = el.dataset;
  const p = posts.find(x => x.id === id);
  if (act === 'go') showPage(page);
  if (act === 'sound') { el.muted = !el.muted; el.play().catch(() => {}); toast(el.muted ? 'Sound off' : 'Sound on'); }
  if (act === 'like') {
    p.likes = p.likes.includes(meId) ? p.likes.filter(x => x !== meId) : [...p.likes, meId];
    save('posts', posts);
    document.querySelectorAll(`[data-act="like"][data-id="${id}"]`).forEach(b => b.outerHTML = likeBtn(p));
  }
  if (act === 'follow') {
    const on = !myFollows().includes(id);
    follows[meId] = on ? [...myFollows(), id] : myFollows().filter(x => x !== id);
    save('follows', follows);
    document.querySelectorAll(`[data-act="follow"][data-id="${id}"]`).forEach(b => { b.textContent = on ? 'Following' : 'Follow'; b.classList.toggle('following', on); });
    counts();
  }
  if (act === 'artist') {
    const u = getUser(id);
    view(u.fullname, userRow(u) + `<p>${esc(u.bio)}</p>` + (sorted().filter(x => x.userId === id).map(x => mediaHTML(x) + `<div class="actions">${actions(x)}</div><p>${esc(x.caption)}</p>`).join('') || '<p class="empty">No posts yet</p>'));
  }
  if (act === 'open') view('Your post', postHTML(p));
  if (act === 'comment') { commentPostId = id; renderComments(); $('commentModal').hidden = false; }
  if (act === 'share') share(p);
  if (act === 'delete') { deleteId = id; $('confirmModal').hidden = false; }
});
/* comment and confirm boxes sit on top of the post viewer */
$('commentModal').style.zIndex = $('confirmModal').style.zIndex = 15;

async function share(p) {
  const text = `@${getUser(p.userId).username} on GROOVIO: ${p.caption}`;
  try {
    if (navigator.share) await navigator.share({ title: 'GROOVIO', text });
    else { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
  } catch (err) {
    if (err.name !== 'AbortError') view('Copy to share', `<textarea rows="3" readonly>${esc(text)}</textarea>`);
  }
}

/* ---------- comments ---------- */
function renderComments() {
  const p = posts.find(x => x.id === commentPostId);
  $('commentList').innerHTML = p.comments.map(c => `<p><b>@${esc(getUser(c.userId)?.username)}</b> ${esc(c.text)}</p>`).join('') || '<p class="muted">No comments yet. Say something.</p>';
}
$('commentForm').onsubmit = e => {
  e.preventDefault();
  const text = $('commentInput').value.trim();
  if (!text) return toast('Write a comment first');
  const p = posts.find(x => x.id === commentPostId);
  p.comments.push({ userId: meId, text });
  save('posts', posts);
  $('commentInput').value = '';
  renderComments();
  document.querySelectorAll(`[data-count="${p.id}"]`).forEach(s => s.textContent = p.comments.length);
};

/* ---------- delete post ---------- */
$('confirmDelete').onclick = async () => {
  posts = posts.filter(p => p.id !== deleteId);
  save('posts', posts);
  try { await media('readwrite', s => s.delete(deleteId)); } catch {}
  closeModal('confirmModal'); closeModal('viewModal');
  showPage(currentPage()); toast('Post deleted');
};

/* ---------- create ---------- */
function clearPick() {
  if (picked) URL.revokeObjectURL(picked.url);
  picked = null; $('preview').innerHTML = ''; $('fileInput').value = ''; $('createError').textContent = '';
}
$('fileInput').onchange = e => {
  const file = e.target.files[0];
  clearPick();
  if (!file) return;
  const type = file.type.split('/')[0];
  if (!['video', 'image', 'audio'].includes(type)) return $('createError').textContent = 'Choose a video, photo or audio file';
  if (file.size > MAX_MB * 1024 * 1024) return $('createError').textContent = `File too big. The limit is ${MAX_MB} MB`;
  picked = { file, type, url: URL.createObjectURL(file) };
  $('preview').innerHTML = type === 'image' ? `<img class="media" src="${picked.url}" alt="Preview">` : `<${type} class="media" src="${picked.url}" controls playsinline></${type}>`;
};
$('publishBtn').onclick = async () => {
  if (!picked) return $('createError').textContent = 'Choose a file first';
  const id = 'p' + Date.now();
  $('publishBtn').disabled = true;
  try {
    await media('readwrite', s => s.put(picked.file, id));
    posts.push({ id, userId: meId, type: picked.type, caption: $('caption').value.trim(), time: Date.now(), likes: [], comments: [] });
    if (!save('posts', posts)) { posts.pop(); return; }
    clearPick(); $('caption').value = '';
    showPage('home'); toast('Published');
  } catch { $('createError').textContent = 'Could not save. Free up phone space or try a smaller file'; }
  finally { $('publishBtn').disabled = false; }
};

/* ---------- search, filters, edit profile ---------- */
$('searchInput').oninput = renderExplore;
$('chips').onclick = e => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  filter = chip.dataset.filter;
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === chip));
  renderExplore();
};
$('editProfileBtn').onclick = () => {
  const f = $('editForm').elements, u = me();
  ['fullname', 'username', 'role', 'bio'].forEach(k => f[k].value = u[k] || '');
  $('editError').textContent = ''; $('editModal').hidden = false;
};
$('editForm').onsubmit = e => {
  e.preventDefault();
  const d = values(e.target), err = checkName(d, meId);
  $('editError').textContent = err;
  if (err) return;
  Object.assign(me(), d); save('users', users);
  closeModal('editModal'); renderProfile(); toast('Profile saved');
};

/* ---------- go ---------- */
openDB().then(d => db = d).catch(() => toast('Uploads are not supported in this preview')).finally(start);
