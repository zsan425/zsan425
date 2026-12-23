'use strict';
const owner = 'zsan425';
const known = [
  {repo:'zsan425/rk3588-dual-pipeline', name:'RK3588 Dual Pipeline', stars:0,
    description:'A Linux camera pipeline for simultaneous H.264 recording and NPU inference on the Orange Pi 5.', detail:'C++17 · V4L2 · RKMPP · RKNN'},
  {repo:'zsan425/ra6t2-freertos-battery-swap', name:'RA6T2 Battery Swap', stars:1,
    description:'An automated battery swap system with two Renesas microcontrollers for motion control and battery management.', detail:'C · FreeRTOS · RA6T2 · RA2E1'}
];
// Sublinear response: even a first star makes a visible difference.
function brightness(count) {
  if (!Number.isSafeInteger(count) || count < 0) return .18;
  return .11 + .89 * Math.sqrt(Math.min(1, Math.log1p(count) / Math.log1p(100000)));
}
const byId = id => document.getElementById(id);
const main = document.querySelector('main');
const stars = byId('stars'), dialog = document.querySelector('dialog'), panel = byId('focus');
const narrow = matchMedia('(max-width:760px), (max-aspect-ratio:1/1)');
const layouts = {
  wide: [[37,26],[71,42],[53,49],[84,18],[13,40],[57,18]],
  narrow: [[43,29],[72,48],[24,47],[78,23]]
};
let projects = known, page = 0, active = null, pending = null;
function element(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
}
function dismiss(restore = true) {
  const selected = active;
  active = null;
  if (selected) {
    selected.classList.remove('selected');
    selected.setAttribute('aria-expanded', 'false');
    main.classList.remove('focused');
    panel.hidden = true;
    for (const star of stars.children) star.inert = false;
    byId('pager').inert = false;
  }
  if (pending && !dialog.open) {
    const next = pending;
    pending = null;
    update(next);
  }
  if (selected && restore) {
    const target = [...stars.children].find(s=>s.dataset.repo === selected.dataset.repo);
    (target || byId('index')).focus({preventScroll:true});
  }
}
function selectStar(star,p) {
  if (active === star) return dismiss();
  active = star;
  star.classList.add('selected');
  star.setAttribute('aria-expanded','true');
  for (const other of stars.children) other.inert = other !== star;
  byId('pager').inert = true;
  byId('kind').textContent = p.merged ? 'Merged contribution' : 'Personal project';
  byId('project-name').textContent = p.name;
  byId('project-description').textContent = p.description;
  byId('project-detail').textContent = p.detail;
  byId('project-link').href = 'https://github.com/' + p.repo;
  main.classList.add('focused');
  panel.classList.toggle('gold',!!p.merged);
  panel.hidden = false;
  panel.scrollTop = 0;
  panel.focus({preventScroll:true});
}
function illuminate(star,p) {
  star.style.setProperty('--power',brightness(p.stars).toFixed(4));
  if (!p.merged || p.stars !== undefined) return;
  // The PR search does not return repository popularity. Resolve visible stars only.
  fetch('https://api.github.com/repos/'+p.repo, {credentials:'omit',referrerPolicy:'no-referrer'})
    .then(r=>r.ok ? r.json() : null)
    .then(r=>{
      if (!r || !Number.isSafeInteger(r.stargazers_count)) return;
      p.stars = r.stargazers_count;
      if (star.isConnected) star.style.setProperty('--power',brightness(p.stars).toFixed(4));
    }).catch(()=>{});
}
function draw() {
  const positions = narrow.matches ? layouts.narrow : layouts.wide;
  const size = positions.length, pages = Math.max(1, Math.ceil(projects.length/size));
  page = (page + pages) % pages;
  byId('pager').hidden = pages < 2;
  byId('count').textContent = (page+1) + ' / ' + pages;
  stars.replaceChildren();
  projects.slice(page*size, (page+1)*size).forEach((p,i) => {
    const star = element('button',p.merged ? 'star gold' : 'star');
    star.dataset.repo = p.repo;
    star.setAttribute('aria-label',p.name);
    star.setAttribute('aria-expanded','false');
    star.setAttribute('aria-controls','focus');
    star.style.setProperty('--x',positions[i][0]+'%');
    star.style.setProperty('--anchor',positions[i][0]+'vw');
    illuminate(star,p);
    star.style.setProperty('--y',positions[i][1]+'%');
    star.append(element('span','gem'), element('span','label',p.name));
    star.onclick = () => selectStar(star,p);
    stars.append(star);
  });
}
function update(next) {
  if (dialog.open || active) {pending = next;return;}
  // A popularity refresh must not remove a hovered or keyboard-focused button.
  if (stars.childElementCount && next.length === projects.length && next.every((p,i)=>p.repo === projects[i].repo && p.detail === projects[i].detail && p.description === projects[i].description && p.name === projects[i].name)) {
    for (const [i,p] of projects.entries()) p.stars = next[i].stars;
    for (const star of stars.children) illuminate(star,projects.find(p=>p.repo===star.dataset.repo));
    return;
  }
  projects = next;
  byId('entries').replaceChildren(...projects.map(p=>{
    const link = element('a',p.merged ? 'item gold' : 'item');
    link.href = 'https://github.com/' + p.repo;
    link.append(element('b','',p.name + ' ↗'),document.createTextNode(p.description),element('small','',p.detail));
    return link;
  }));
  draw();
}
byId('aurora').onclick = e => e.currentTarget.setAttribute('aria-pressed',String(main.classList.toggle('north')));
byId('index').onclick = () => {dismiss(false);dialog.showModal();};
byId('close').onclick = () => dialog.close();
dialog.onclose = () => dismiss(false);
byId('dismiss').onclick = () => dismiss();
byId('prev').onclick = () => {page--; draw();};
byId('next').onclick = () => {page++; draw();};
byId('map').onclick = e => {if (!e.target.closest('.star')) dismiss(false);};
document.addEventListener('keydown',e=>{if(e.key==='Escape' && active) dismiss();});
narrow.onchange = () => {dismiss(false);page=0;draw();};
update(known);

// Anonymous requests only. Preserve the verified starting map on network failure.
async function collect(path, search=false) {
  const all = [];
  for(let n=1;n<=10;n++) {
    const res = await fetch('https://api.github.com/' + path + '&per_page=100&page=' + n, {credentials:'omit',referrerPolicy:'no-referrer'});
    if (!res.ok) throw new Error('GitHub unavailable');
    const data = await res.json();
    if(data.incomplete_results) throw new Error('Incomplete search');
    const rows = search ? data.items : data;
    all.push(...rows);
    if(rows.length<100 || (search && all.length>=data.total_count)) break;
  }
  return all;
}
function catalogue(repos,prs) {
  const result = new Map();
  for (const r of repos) {
    if (r.private !== false || r.fork || r.archived || r.disabled || r.size === 0 || r.owner.login.toLowerCase() !== owner || [owner,owner+'.github.io','.github'].includes(r.name.toLowerCase())) continue;
    const item = known.find(p=>p.repo===r.full_name) || {repo:r.full_name,name:r.name,description:(r.description || r.full_name).slice(0,160),detail:r.language || 'Personal project'};
    result.set(r.full_name,{...item,stars:r.stargazers_count ?? item.stars});
  }
  const list = [...known.map(p=>result.get(p.repo)).filter(Boolean), ...[...result.values()].filter(p=>!known.some(k=>k.repo===p.repo))];
  for(const pr of prs) {
    if(!pr.pull_request?.merged_at || pr.user.login.toLowerCase()!==owner) continue;
    const repo = pr.repository_url.match(/^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)$/)?.[1];
    if(!repo || repo.split('/')[0].toLowerCase()===owner || result.has(repo)) continue;
    result.set(repo,true);
    list.push({repo,name:repo.split('/')[1],merged:true,description:pr.title.slice(0,160),detail:repo+' · Merged PR #'+pr.number});
  }
  return list;
}
Promise.all([collect('users/'+owner+'/repos?type=owner'),collect('search/issues?q=author:'+owner+'+is:pr+is:public+is:merged&sort=updated',true).catch(()=>[])])
  .then(([repos,prs])=>{const next=catalogue(repos,prs);if(next.length && JSON.stringify(next)!==JSON.stringify(known)) update(next);})
  .catch(()=>{});
