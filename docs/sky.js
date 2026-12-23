'use strict';
const owner = 'zsan425';
const known = [
  {repo:'zsan425/rk3588-dual-pipeline', name:'RK3588 Dual Pipeline',
    description:'A Linux camera pipeline for simultaneous H.264 recording and NPU inference on the Orange Pi 5.', detail:'C++17 · V4L2 · RKMPP · RKNN'},
  {repo:'zsan425/ra6t2-freertos-battery-swap', name:'RA6T2 Battery Swap',
    description:'An automated battery swap system with two Renesas microcontrollers for motion control and battery management.', detail:'C · FreeRTOS · RA6T2 · RA2E1'}
];
const byId = id => document.getElementById(id);
const map = byId('map'), stars = byId('stars'), dialog = document.querySelector('dialog');
const narrow = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)');
const layouts = {
  wide: [[31,45],[68,36],[51,58],[15,61],[87,55],[54,20]],
  narrow: [[33,34],[65,54],[33,65]]
};
let projects = known, page = 0, active, touchPreview, pending;
function element(tag, style, text) {
  const node = document.createElement(tag);
  node.className = style;
  if (text) node.textContent = text;
  return node;
}
function dismiss() {
  active?.classList.remove('active');
  active = touchPreview = null;
  if (pending) { const next = pending; pending = null; update(next); }
}
function show(link) {
  if (active !== link) {
    active?.classList.remove('active');
    touchPreview = null;
    active = link;
  }
  link.classList.add('active');
  const card = link.querySelector('.card');
  card.style.left = '50%';
  card.classList.remove('down');
  const box = card.getBoundingClientRect();
  const center = link.getBoundingClientRect().top;
  const title = document.querySelector('h1').getBoundingClientRect();
  const ceiling = box.left < title.right ? title.bottom : byId('index').getBoundingClientRect().bottom;
  if (box.top < ceiling + 8 && center + box.height + 100 < map.clientHeight - 50) card.classList.add('down');
  const shift = Math.max(12 - box.left, Math.min(innerWidth - box.right - 12, 0));
  card.style.left = 'calc(50% + ' + shift + 'px)';
}
function projectLink(p, indexEntry) {
  const link = element('a', (indexEntry ? 'item' : 'star') + (p.merged ? ' gold' : ''));
  link.href = 'https://github.com/' + p.repo;
  const info = element('span', indexEntry ? 'description' : 'card');
  info.append(element('b','', p.name + (indexEntry ? '' : ' ↗')), document.createTextNode(p.description), element('small','',p.detail));
  if (!indexEntry) {
    const label = element('span','label',p.name);
    const updateLabel = () => {
      const max = narrow.matches ? Math.min(195, map.clientWidth*.59) : map.clientWidth*.26;
      label.style.maxWidth = max + 'px';
      label.style.overflow = 'hidden';
      label.style.textOverflow = 'ellipsis';
    };
    updateLabel();
    link.append(element('span','gem'), label);
    link.setAttribute('aria-label',p.name + '. ' + p.description + ' ' + p.detail + '. Open repository.');
    let touch = false;
    link.onpointerdown = e => { touch = e.pointerType === 'touch' || e.pointerType === 'pen'; };
    link.onpointerenter = e => { if (e.pointerType === 'mouse') show(link); };
    link.onpointerleave = e => { if (e.pointerType === 'mouse' && active === link && document.activeElement !== link) dismiss(); };
    link.onfocus = () => show(link);
    link.onblur = () => { if (active === link) dismiss(); };
    link.onclick = e => {
      if (touch && e.detail && touchPreview !== link) {
        e.preventDefault(); show(link); touchPreview = link;
      }
      touch = false;
    };
  }
  link.append(info);
  return link;
}
function draw() {
  const positions = narrow.matches ? layouts.narrow : layouts.wide;
  const size = positions.length, pages = Math.ceil(projects.length / size);
  page = (page + pages) % pages;
  byId('pager').hidden = pages < 2;
  byId('count').textContent = (page+1) + ' / ' + pages;
  const subset = projects.slice(page*size, (page+1)*size);
  stars.replaceChildren();
  subset.forEach((p,i) => {
    const a = projectLink(p,false);
    a.style.left = positions[i][0] + '%'; a.style.top = positions[i][1] + '%';
    stars.append(a);
  });
  const svg = byId('lines');
  svg.replaceChildren();
  const points = narrow.matches ? [[12,28],[33,34],[51,31],[49,43],[76,46],[65,54],[83,62]] : [[12,39],[22,47],[31,45],[41,36],[49,41],[58,29],[68,36],[79,32],[89,42]];
  const line = document.createElementNS(svg.namespaceURI,'polyline');
  line.setAttribute('points',points.join(' '));
  line.setAttribute('vector-effect','non-scaling-stroke');
  line.setAttribute('stroke-dasharray','3 5');
  svg.append(line);
  for (const [x,y] of points) {
    const dot = element('span','dot');
    dot.style.cssText='position:absolute;width:4px;height:4px;border-radius:50%;background:#ecf9ff;box-shadow:0 0 7px #8fcfff;transform:translate(-50%,-50%);pointer-events:none;left:'+x+'%;top:'+y+'%';
    stars.prepend(dot);
  }
}
function update(next) {
  if (dialog.open || active) { pending = next; return; }
  projects = next;
  byId('entries').replaceChildren(...projects.map(p=>projectLink(p,true)));
  draw();
}
byId('index').onclick = () => { dismiss(); dialog.showModal(); };
byId('close').onclick = () => dialog.close();
dialog.onclose = dismiss;
byId('prev').onclick = () => { dismiss(); page--; draw(); };
byId('next').onclick = () => { dismiss(); page++; draw(); };
document.addEventListener('pointerdown',e=>{ if (!e.target.closest('.star')) dismiss(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') dismiss(); });
narrow.onchange = () => {dismiss();page=0;draw();};
window.addEventListener('resize',()=>{ if(active) show(active); });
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
    result.set(r.full_name,item);
  }
  const list = [...known.filter(p=>result.has(p.repo)), ...[...result.values()].filter(p=>!known.includes(p))];
  for(const pr of prs) {
    if(!pr.pull_request?.merged_at || pr.user.login.toLowerCase()!==owner) continue;
    const repo = pr.repository_url.match(/^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)$/)?.[1];
    if(!repo || repo.split('/')[0].toLowerCase()===owner || result.has(repo)) continue;
    result.set(repo,true);
    list.push({repo,name:repo.split('/')[1],merged:true,description:pr.title.slice(0,160),detail:repo+' · Merged PR #'+pr.number});
  }
  return list;
}
Promise.all([collect('users/'+owner+'/repos?type=owner'),collect('search/issues?q=author:'+owner+'+is:pr+is:public+is:merged&sort=updated',true)])
  .then(([repos,prs])=>{const next=catalogue(repos,prs);if(next.length && JSON.stringify(next)!==JSON.stringify(known)) update(next);})
  .catch(()=>{});
