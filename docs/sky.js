'use strict';
const owner = 'zsan425';
const known = [
  {repo:'zsan425/rk3588-dual-pipeline', name:'RK3588 Dual Pipeline', chip:'RK3588', stars:0,
    description:'One camera feed powers H.264 recording and NPU inference in parallel on the Orange Pi 5.', detail:'C++17 · V4L2 · RKMPP · RKNN'},
  {repo:'zsan425/ra6t2-freertos-battery-swap', name:'RA6T2 Battery Swap', chip:'RA6T2', stars:1,
    description:'Two Renesas microcontrollers coordinate motion and battery management for automated swaps.', detail:'C · FreeRTOS · RA6T2 · RA2E1'}
];
// Size is visual only. A missing count keeps the smallest visible marker.
function starSize(count) {
  if (!Number.isSafeInteger(count) || count < 100) return 'small';
  return count > 1000 ? 'large' : 'medium';
}
const byId = id => document.getElementById(id);
// Keep the published contribution visible even if anonymous GitHub requests fail.
const highlight = byId('highlight');
const featured = {
  repo:'alibaba/open-code-review', name:'open-code-review', merged:true, number:2444,
  description:'After a review gets a worker slot, it now checks the remaining token budget again before starting.',
  detail:'alibaba/open-code-review · Merged PR #2444',
  url:byId('pull').href
};
const main = document.querySelector('main');
const stars = byId('stars'), dialog = document.querySelector('dialog'), panel = byId('focus');
const narrow = matchMedia('(max-width:760px), (max-aspect-ratio:1/1)');
const layouts = {
  wide: [[23,33],[72,20],[45,24],[86,32],[35,43],[57,37]],
  narrow: [[18,31],[74,22],[43,23],[45,39]]
};
let projects = [], page = 0, active = null, pending = null;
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
    highlight.inert = false;
    byId('dismiss').hidden = true;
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
function detailText(p) {
  if (!p.merged || !Number.isSafeInteger(p.stars)) return p.detail;
  return p.detail + ' · ' + p.stars.toLocaleString('en-US') + ' repository stars';
}
function selectStar(star,p) {
  if (active === star) return dismiss();
  active = star;
  star.classList.add('selected');
  star.setAttribute('aria-expanded','true');
  for (const other of stars.children) other.inert = other !== star;
  byId('pager').inert = true;
  const title = byId('project-name');
  if (p.chip) title.replaceChildren(element('span','chip',p.chip),p.name.slice(p.chip.length));
  else title.textContent = p.name;
  byId('project-description').textContent = p.description;
  byId('project-detail').textContent = detailText(p);
  const repoUrl = 'https://github.com/' + p.repo;
  const link = byId('project-link');
  link.href = p.url || repoUrl;
  link.querySelector('span').textContent = p.merged ? 'View PR #' + p.number : 'View on GitHub';
  byId('repository').hidden = !p.merged;
  byId('repository').href = repoUrl;
  highlight.inert = true;
  main.classList.add('focused');
  byId('dismiss').hidden = false;
  panel.classList.toggle('gold',!!p.merged);
  panel.hidden = false;
  panel.scrollTop = 0;
  panel.focus({preventScroll:true});
}
function illuminate(star,p) {
  star.dataset.size = starSize(p.stars);
  if (!p.merged || p.stars !== undefined || p.loading) return;
  // The PR search does not return repository popularity. Resolve visible stars only.
  p.loading = true;
  fetch('https://api.github.com/repos/'+p.repo, {credentials:'omit',referrerPolicy:'no-referrer'})
    .then(r=>r.ok ? r.json() : null)
    .then(r=>{
      if (!r || !Number.isSafeInteger(r.stargazers_count)) return;
      p.stars = r.stargazers_count;
      const current = star.isConnected ? star : [...stars.children].find(item=>item.dataset.repo===p.repo);
      if (current) current.dataset.size = starSize(p.stars);
      if (current && current.classList?.contains('selected')) byId('project-detail').textContent = detailText(p);
    }).catch(()=>{}).finally(()=>{p.loading = false;});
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
    star.setAttribute('aria-label',p.merged ? p.detail : p.name);
    star.setAttribute('aria-expanded','false');
    star.setAttribute('aria-controls','focus');
    star.style.setProperty('--x',positions[i][0]+'%');
    star.style.setProperty('--anchor',positions[i][0]+'vw');
    illuminate(star,p);
    star.style.setProperty('--y',positions[i][1]+'%');
    star.append(element('span','gem'), element('span','label',p.merged ? p.name+' · PR #'+p.number : p.name));
    star.onclick = () => selectStar(star,p);
    stars.append(star);
  });
}
function update(next) {
  if (dialog.open || active) {pending = next;return;}
  // A popularity refresh must not remove a hovered or keyboard-focused button.
  if (stars.childElementCount && next.length === projects.length && next.every((p,i)=>p.repo === projects[i].repo && p.detail === projects[i].detail && p.description === projects[i].description && p.name === projects[i].name)) {
    for (const [i,p] of projects.entries()) p.stars = next[i].stars ?? p.stars;
    for (const star of stars.children) illuminate(star,projects.find(p=>p.repo===star.dataset.repo));
    return;
  }
  projects = next;
  byId('entries').replaceChildren(...projects.map(p=>{
    const link = element('a',p.merged ? 'item gold' : 'item');
    link.href = p.url || 'https://github.com/' + p.repo;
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
update([...known,featured]);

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
    if(!pr.pull_request?.merged_at || pr.user.login.toLowerCase()!==owner || !Number.isSafeInteger(pr.number) || pr.number<1) continue;
    const repo = pr.repository_url.match(/^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)$/)?.[1];
    if(!repo || repo.split('/')[0].toLowerCase()===owner || result.has(repo)) continue;
    result.set(repo,true);
    list.push({repo,name:repo.split('/')[1],merged:true,number:pr.number,url:'https://github.com/'+repo+'/pull/'+pr.number,
      description:pr.title.slice(0,160),detail:repo+' · Merged PR #'+pr.number});
  }
  return list;
}
Promise.all([collect('users/'+owner+'/repos?type=owner').catch(()=>null),
  collect('search/issues?q=author:'+owner+'+is:pr+is:public+is:merged&sort=updated',true).catch(()=>[])])
  .then(([repos,prs])=>{
    const next = catalogue(repos || [],prs);
    if (!repos) next.unshift(...known);
    const match = next.findIndex(p=>p.repo===featured.repo);
    const recent = match<0 ? null : next.splice(match,1)[0];
    // The two personal projects and the featured upstream share the first view.
    next.splice(2,0,recent && recent.number!==featured.number ? recent : featured);
    update(next);
  });
