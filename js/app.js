(function(){
  const stationsEl = document.getElementById('stations');
  const home = document.getElementById('home');
  const toolRoot = document.getElementById('toolRoot');
  const search = document.getElementById('search');
  let activeStation = 'all';

  function renderHome(){
    const q = (search.value||'').trim().toLowerCase();
    const groups = {};
    TOOLS.forEach(t=>{
      if(activeStation!=='all' && t.station!==activeStation) return;
      if(q && !(t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q))) return;
      (groups[t.station] = groups[t.station]||[]).push(t);
    });
    stationsEl.innerHTML='';
    const order = ['pdf','image','caption','data','qr'];
    let any=false;
    order.forEach(st=>{
      if(!groups[st]) return;
      any=true;
      const section = H.el(`<section class="station">
        <div class="station-title"><span class="n">${STATION_LABELS[st].split(' · ')[0]}</span>&nbsp;· ${STATION_LABELS[st].split(' · ')[1]}</div>
        <div class="grid"></div>
      </section>`);
      const grid = section.querySelector('.grid');
      groups[st].forEach(t=>{
        const card = H.el(`<button class="tool-card">
          ${t.limited?'<span class="tag limited">Limited</span>':''}
          <span class="ico">${t.icon}</span>
          <h3>${t.name}</h3>
          <p>${t.desc}</p>
        </button>`);
        card.addEventListener('click', ()=> openTool(t.id));
        grid.appendChild(card);
      });
      stationsEl.appendChild(section);
    });
    if(!any){
      stationsEl.innerHTML = `<div style="text-align:center;color:var(--text-faint);font-family:var(--mono);font-size:13px;padding:40px 0">No tools match “${q}”.</div>`;
    }
  }

  function openTool(id){
    const meta = TOOLS.find(t=>t.id===id);
    if(!meta) return;
    home.style.display='none';
    toolRoot.innerHTML = '';
    const view = H.el(`<div class="tool-view active">
      <button class="back">← All tools</button>
      <h2>${meta.icon} ${meta.name}</h2>
      <p class="sub">${meta.desc}</p>
      <div class="mount"></div>
    </div>`);
    toolRoot.appendChild(view);
    view.querySelector('.back').addEventListener('click', closeTool);
    try{
      BUILDERS[id](view.querySelector('.mount'));
    }catch(e){
      view.querySelector('.mount').innerHTML = `<div class="status err">This tool failed to load: ${e.message}. Check your connection — some tools load a library from a CDN.</div>`;
    }
    window.scrollTo({top:0, behavior:'instant'});
    history.replaceState(null,'','#'+id);
  }

  function closeTool(){
    toolRoot.innerHTML='';
    home.style.display='';
    history.replaceState(null,'','#');
    window.scrollTo({top:0, behavior:'instant'});
  }

  document.getElementById('logoBtn').addEventListener('click', closeTool);
  document.getElementById('navHome').addEventListener('click', closeTool);
  document.getElementById('navAbout').addEventListener('click', ()=>{
    alert('THE BENCH is a set of free, browser-only file & data tools. Nothing you open here is uploaded anywhere — every conversion runs on your device using JavaScript.');
  });

  search.addEventListener('input', renderHome);
  document.querySelectorAll('.chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      document.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed','false'));
      chip.setAttribute('aria-pressed','true');
      activeStation = chip.dataset.station;
      renderHome();
    });
  });

  renderHome();
  const initial = location.hash.replace('#','');
  if(initial && TOOLS.some(t=>t.id===initial)) openTool(initial);
})();
