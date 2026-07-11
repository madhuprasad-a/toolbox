/* ===========================================================
   THE BENCH — tool metadata + per-tool builders
   Each builder(container) renders its own UI into `container`
   and wires up all behaviour. Kept dependency-light & vanilla.
=========================================================== */

/* ---------------- helpers ---------------- */
const H = {
  el(html){ const t=document.createElement('template'); t.innerHTML=html.trim(); return t.content.firstElementChild; },
  fmtBytes(n){ if(n<1024) return n+' B'; if(n<1024*1024) return (n/1024).toFixed(1)+' KB'; return (n/1024/1024).toFixed(2)+' MB'; },
  download(blob, filename){
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  },
  status(el, msg, type){
    el.textContent = msg;
    el.className = 'status' + (type ? ' '+type : '');
  },
  dropzone(container, {accept, multiple, label, sub}, onFiles){
    const dz = H.el(`
      <div class="dropzone" tabindex="0">
        <span class="ico">📁</span>
        <div class="label">${label || 'Click or drop file'+(multiple?'s':'')+' here'}</div>
        <div class="sub">${sub || (accept||'any file')}</div>
        <input type="file" style="display:none" ${multiple?'multiple':''} accept="${accept||''}">
      </div>`);
    container.appendChild(dz);
    const input = dz.querySelector('input');
    dz.addEventListener('click', ()=>input.click());
    dz.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' ') input.click(); });
    input.addEventListener('change', ()=> onFiles([...input.files]));
    ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev, e=>{ e.preventDefault(); dz.classList.add('drag'); }));
    ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev, e=>{ e.preventDefault(); dz.classList.remove('drag'); }));
    dz.addEventListener('drop', e=>{ onFiles([...e.dataTransfer.files]); });
    return dz;
  },
  panel(container, html){ const p = H.el(`<div class="panel">${html}</div>`); container.appendChild(p); return p; },
  escapeHtml(s){ return s.replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  readAsText(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsText(file); }); },
  readAsArrayBuffer(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsArrayBuffer(file); }); },
  readAsDataURL(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); }); },
  loadImage(src){ return new Promise((res,rej)=>{ const img=new Image(); img.onload=()=>res(img); img.onerror=rej; img.src=src; }); },
};

/* ---------------- tool metadata (drives home grid) ---------------- */
const TOOLS = [
  // PDF station
  {id:'pdf2jpg', station:'pdf', icon:'🖼️', name:'PDF → JPG', desc:'Export every page of a PDF as a JPG image.'},
  {id:'jpg2pdf', station:'pdf', icon:'📄', name:'JPG → PDF', desc:'Combine one or more images into a single PDF.'},
  {id:'mergepdf', station:'pdf', icon:'🧩', name:'Merge PDF', desc:'Combine multiple PDFs into one, in order.'},
  {id:'splitpdf', station:'pdf', icon:'✂️', name:'Split PDF', desc:'Pull a page range out into its own PDF file.'},
  {id:'compresspdf', station:'pdf', icon:'🗜️', name:'Compress PDF', desc:'Shrink a PDF by re-compressing its images.', limited:true},
  // Image station
  {id:'compressimg', station:'image', icon:'📉', name:'Compress Image', desc:'Reduce JPG/WebP file size with a quality slider.'},
  {id:'resizeimg', station:'image', icon:'📐', name:'Resize Image', desc:'Resize to exact dimensions or by percentage.'},
  {id:'cropimg', station:'image', icon:'🔲', name:'Crop Image', desc:'Drag a box and crop an image precisely.'},
  {id:'convertimg', station:'image', icon:'🔁', name:'Convert Image', desc:'Convert between JPG, PNG and WebP.'},
  // Captions
  {id:'srt2vtt', station:'caption', icon:'🎬', name:'SRT → VTT', desc:'Convert SubRip subtitles to WebVTT.'},
  {id:'vtt2srt', station:'caption', icon:'🎞️', name:'VTT → SRT', desc:'Convert WebVTT subtitles to SubRip.'},
  // Data & text
  {id:'jsonfmt', station:'data', icon:'{ }', name:'JSON Formatter', desc:'Pretty-print, minify and validate JSON.'},
  {id:'yamlfmt', station:'data', icon:'🧾', name:'YAML Formatter', desc:'Validate YAML and convert it to JSON.'},
  {id:'xmlfmt', station:'data', icon:'</>', name:'XML Formatter', desc:'Pretty-print and validate XML.'},
  {id:'csvjson', station:'data', icon:'⇄', name:'CSV ↔ JSON', desc:'Convert tabular CSV to JSON and back.'},
  {id:'base64', station:'data', icon:'𝔹', name:'Base64 Encode/Decode', desc:'Encode or decode text and files as Base64.'},
  {id:'uuidgen', station:'data', icon:'🆔', name:'UUID Generator', desc:'Generate v4 UUIDs, one or in bulk.'},
  {id:'diffcheck', station:'data', icon:'🔍', name:'Text Diff Checker', desc:'Compare two blocks of text line by line.'},
  {id:'mdpreview', station:'data', icon:'📝', name:'Markdown Preview', desc:'Write Markdown, preview the rendered HTML.'},
  // QR
  {id:'qrgen', station:'qr', icon:'▦', name:'QR Code Generator', desc:'Turn text, a URL or Wi-Fi info into a QR code.'},
  {id:'qrread', station:'qr', icon:'📷', name:'QR Code Reader', desc:'Decode a QR code from an uploaded image.'},
];

const STATION_LABELS = {
  pdf:'01 · PDF Bench', image:'02 · Image Bench', caption:'03 · Caption Bench',
  data:'04 · Data & Text Bench', qr:'05 · QR Bench'
};

/* ---------------- builders ---------------- */
const BUILDERS = {};

/* ---- PDF → JPG ---- */
BUILDERS.pdf2jpg = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div><div class="status"></div><div class="thumbgrid"></div>`);
  const status = p.querySelector('.status'); const grid = p.querySelector('.thumbgrid');
  H.dropzone(p.querySelector('.dz-mount'), {accept:'application/pdf', label:'Click or drop a PDF here'}, async (files)=>{
    const file = files[0]; if(!file) return;
    grid.innerHTML=''; H.status(status,'Rendering pages…','busy');
    try{
      const buf = await H.readAsArrayBuffer(file);
      const pdf = await pdfjsLib.getDocument({data:buf}).promise;
      for(let i=1;i<=pdf.numPages;i++){
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({scale:2});
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({canvasContext:canvas.getContext('2d'), viewport}).promise;
        const blob = await new Promise(res=>canvas.toBlob(res,'image/jpeg',0.92));
        const url = URL.createObjectURL(blob);
        const th = H.el(`<div class="th"><img src="${url}"><a download="page-${i}.jpg" href="${url}">page-${i}.jpg ↓</a></div>`);
        grid.appendChild(th);
      }
      H.status(status, `Done — ${pdf.numPages} page(s) rendered.`, 'ok');
    }catch(e){ H.status(status, 'Could not read that PDF: '+e.message, 'err'); }
  });
};

/* ---- JPG → PDF ---- */
BUILDERS.jpg2pdf = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div><div class="filelist"></div>
    <div class="btnrow"><button class="btn" disabled>Build PDF</button></div><div class="status"></div>`);
  const list = p.querySelector('.filelist'); const btn = p.querySelector('button.btn'); const status = p.querySelector('.status');
  let files = [];
  const render = ()=>{
    list.innerHTML = files.map((f,i)=>`<div class="row"><span class="name">${H.escapeHtml(f.name)} — ${H.fmtBytes(f.size)}</span><button data-i="${i}">✕</button></div>`).join('');
    btn.disabled = files.length===0;
    list.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{ files.splice(+b.dataset.i,1); render(); });
  };
  H.dropzone(p.querySelector('.dz-mount'), {accept:'image/*', multiple:true, label:'Click or drop images here', sub:'Added in the order you drop them'}, (fl)=>{ files.push(...fl); render(); });
  btn.onclick = async ()=>{
    H.status(status,'Building PDF…','busy');
    try{
      const {jsPDF} = window.jspdf;
      let doc;
      for(let i=0;i<files.length;i++){
        const dataUrl = await H.readAsDataURL(files[i]);
        const img = await H.loadImage(dataUrl);
        const orient = img.width>img.height ? 'l':'p';
        const pageW = orient==='l'? 297:210, pageH = orient==='l'?210:297;
        if(!doc) doc = new jsPDF({orientation:orient, unit:'mm', format:'a4'});
        else doc.addPage('a4', orient);
        const ratio = Math.min(pageW/img.width, pageH/img.height);
        const w = img.width*ratio, h = img.height*ratio;
        doc.addImage(dataUrl, 'JPEG', (pageW-w)/2, (pageH-h)/2, w, h);
      }
      H.download(doc.output('blob'), 'images.pdf');
      H.status(status, `Done — ${files.length} image(s) combined.`, 'ok');
    }catch(e){ H.status(status,'Failed to build PDF: '+e.message,'err'); }
  };
};

/* ---- Merge PDF ---- */
BUILDERS.mergepdf = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div><div class="filelist"></div>
    <div class="btnrow"><button class="btn" disabled>Merge PDFs</button></div><div class="status"></div>`);
  const list = p.querySelector('.filelist'); const btn = p.querySelector('button.btn'); const status = p.querySelector('.status');
  let files = [];
  const render = ()=>{
    list.innerHTML = files.map((f,i)=>`<div class="row"><span class="name">${i+1}. ${H.escapeHtml(f.name)} — ${H.fmtBytes(f.size)}</span><button data-i="${i}">✕</button></div>`).join('');
    btn.disabled = files.length<2;
    list.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{ files.splice(+b.dataset.i,1); render(); });
  };
  H.dropzone(p.querySelector('.dz-mount'), {accept:'application/pdf', multiple:true, label:'Click or drop 2+ PDFs here', sub:'Merged in the order listed below'}, (fl)=>{ files.push(...fl); render(); });
  btn.onclick = async ()=>{
    H.status(status,'Merging…','busy');
    try{
      const out = await PDFLib.PDFDocument.create();
      for(const f of files){
        const buf = await H.readAsArrayBuffer(f);
        const src = await PDFLib.PDFDocument.load(buf);
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(pg=>out.addPage(pg));
      }
      const bytes = await out.save();
      H.download(new Blob([bytes],{type:'application/pdf'}), 'merged.pdf');
      H.status(status, `Done — merged ${files.length} files.`, 'ok');
    }catch(e){ H.status(status,'Merge failed: '+e.message,'err'); }
  };
};

/* ---- Split PDF ---- */
BUILDERS.splitpdf = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <label class="field"><span>Page range (e.g. 1-3, or 2,4,6)</span><input type="text" id="range" placeholder="1-3"></label>
    <div class="btnrow"><button class="btn" disabled>Extract pages</button></div><div class="status"></div>`);
  const status = p.querySelector('.status'); const btn = p.querySelector('button.btn'); const rangeInput = p.querySelector('#range');
  let file=null, numPages=0;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'application/pdf', label:'Click or drop a PDF here'}, async(files)=>{
    file = files[0]; if(!file) return;
    const buf = await H.readAsArrayBuffer(file);
    const src = await PDFLib.PDFDocument.load(buf);
    numPages = src.getPageCount();
    H.status(status, `Loaded — ${numPages} page(s). Enter a range above.`, 'ok');
    btn.disabled = false;
  });
  const parseRange = (str, max)=>{
    const out = new Set();
    str.split(',').forEach(part=>{
      part = part.trim(); if(!part) return;
      if(part.includes('-')){ const [a,b] = part.split('-').map(n=>parseInt(n,10)); for(let i=a;i<=b;i++) if(i>=1&&i<=max) out.add(i-1); }
      else { const n = parseInt(part,10); if(n>=1&&n<=max) out.add(n-1); }
    });
    return [...out].sort((a,b)=>a-b);
  };
  btn.onclick = async ()=>{
    if(!file) return;
    try{
      const idx = parseRange(rangeInput.value || `1-${numPages}`, numPages);
      if(idx.length===0){ H.status(status,'That range matched no pages.','err'); return; }
      H.status(status,'Extracting…','busy');
      const buf = await H.readAsArrayBuffer(file);
      const src = await PDFLib.PDFDocument.load(buf);
      const out = await PDFLib.PDFDocument.create();
      const pages = await out.copyPages(src, idx);
      pages.forEach(pg=>out.addPage(pg));
      const bytes = await out.save();
      H.download(new Blob([bytes],{type:'application/pdf'}), 'split.pdf');
      H.status(status, `Done — extracted ${idx.length} page(s).`, 'ok');
    }catch(e){ H.status(status,'Split failed: '+e.message,'err'); }
  };
};

/* ---- Compress PDF (re-encode embedded images; limited but real) ---- */
BUILDERS.compresspdf = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <p style="color:var(--text-faint);font-size:12.5px;margin-top:10px">
    Browser-only compression can't match Ghostscript-grade server tools. This re-saves the PDF with
    stream compression enabled, which helps most on PDFs with uncompressed or duplicated data.</p>
    <div class="btnrow"><button class="btn" disabled>Compress</button></div><div class="status"></div>`);
  const status = p.querySelector('.status'); const btn = p.querySelector('button.btn');
  let file=null;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'application/pdf', label:'Click or drop a PDF here'}, (files)=>{ file=files[0]; btn.disabled=!file; });
  btn.onclick = async ()=>{
    if(!file) return;
    H.status(status,'Compressing…','busy');
    try{
      const buf = await H.readAsArrayBuffer(file);
      const doc = await PDFLib.PDFDocument.load(buf, {updateMetadata:false});
      const bytes = await doc.save({useObjectStreams:true});
      const pct = (100*(1 - bytes.length/buf.byteLength)).toFixed(1);
      H.download(new Blob([bytes],{type:'application/pdf'}), 'compressed.pdf');
      H.status(status, `Done — ${H.fmtBytes(buf.byteLength)} → ${H.fmtBytes(bytes.length)} (${pct>0?pct+'% smaller':'minimal change'}).`, 'ok');
    }catch(e){ H.status(status,'Compression failed: '+e.message,'err'); }
  };
};

/* ---- Compress Image ---- */
BUILDERS.compressimg = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <label class="field"><span>Quality: <b id="qval">80</b>%</span><input type="range" id="q" min="10" max="100" value="80"></label>
    <label class="field"><span>Output format</span>
      <select id="fmt"><option value="image/jpeg">JPG</option><option value="image/webp">WebP</option></select>
    </label>
    <div class="btnrow"><button class="btn" disabled>Compress</button></div>
    <div class="status"></div><div class="thumbgrid"></div>`);
  const status=p.querySelector('.status'), btn=p.querySelector('button.btn'), grid=p.querySelector('.thumbgrid');
  const q=p.querySelector('#q'), qval=p.querySelector('#qval'), fmt=p.querySelector('#fmt');
  q.oninput = ()=> qval.textContent = q.value;
  let file=null;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'image/*', label:'Click or drop an image here'}, (files)=>{ file=files[0]; btn.disabled=!file; });
  btn.onclick = async ()=>{
    if(!file) return;
    H.status(status,'Compressing…','busy'); grid.innerHTML='';
    try{
      const dataUrl = await H.readAsDataURL(file);
      const img = await H.loadImage(dataUrl);
      const canvas = document.createElement('canvas'); canvas.width=img.width; canvas.height=img.height;
      canvas.getContext('2d').drawImage(img,0,0);
      const blob = await new Promise(res=>canvas.toBlob(res, fmt.value, +q.value/100));
      const ext = fmt.value==='image/webp'?'webp':'jpg';
      const url = URL.createObjectURL(blob);
      grid.appendChild(H.el(`<div class="th"><img src="${url}"><a download="compressed.${ext}" href="${url}">compressed.${ext} \u2193</a></div>`));
      H.status(status, `Done \u2014 ${H.fmtBytes(file.size)} \u2192 ${H.fmtBytes(blob.size)}.`, 'ok');
    }catch(e){ H.status(status,'Compression failed: '+e.message,'err'); }
  };
};

/* ---- Resize Image ---- */
BUILDERS.resizeimg = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <div class="row-inline">
      <label class="field"><span>Width (px)</span><input type="number" id="w"></label>
      <label class="field"><span>Height (px)</span><input type="number" id="h"></label>
    </div>
    <label class="field"><span><input type="checkbox" id="lock" checked style="width:auto;margin-right:6px">Lock aspect ratio</span></label>
    <div class="btnrow"><button class="btn" disabled>Resize</button></div>
    <div class="status"></div><div class="thumbgrid"></div>`);
  const status=p.querySelector('.status'), btn=p.querySelector('button.btn'), grid=p.querySelector('.thumbgrid');
  const wI=p.querySelector('#w'), hI=p.querySelector('#h'), lock=p.querySelector('#lock');
  let file=null, ratio=1;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'image/*', label:'Click or drop an image here'}, async(files)=>{
    file=files[0]; if(!file) return;
    const img = await H.loadImage(await H.readAsDataURL(file));
    ratio = img.width/img.height; wI.value=img.width; hI.value=img.height; btn.disabled=false;
  });
  wI.oninput = ()=>{ if(lock.checked) hI.value = Math.round(wI.value/ratio); };
  hI.oninput = ()=>{ if(lock.checked) wI.value = Math.round(hI.value*ratio); };
  btn.onclick = async ()=>{
    if(!file) return;
    H.status(status,'Resizing…','busy'); grid.innerHTML='';
    try{
      const img = await H.loadImage(await H.readAsDataURL(file));
      const canvas=document.createElement('canvas'); canvas.width=+wI.value; canvas.height=+hI.value;
      canvas.getContext('2d').drawImage(img,0,0,+wI.value,+hI.value);
      const blob = await new Promise(res=>canvas.toBlob(res,'image/png'));
      const url = URL.createObjectURL(blob);
      grid.appendChild(H.el(`<div class="th"><img src="${url}"><a download="resized.png" href="${url}">resized.png \u2193</a></div>`));
      H.status(status, `Done \u2014 ${wI.value}\u00d7${hI.value}px.`, 'ok');
    }catch(e){ H.status(status,'Resize failed: '+e.message,'err'); }
  };
};

/* ---- Crop Image ---- */
BUILDERS.cropimg = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <div style="position:relative;display:none" id="stage">
      <canvas id="cv" style="max-width:100%;border:1px solid var(--line);border-radius:6px;cursor:crosshair"></canvas>
    </div>
    <div class="sub" style="font-family:var(--mono);font-size:11.5px;color:var(--text-faint);margin-top:8px">Drag on the image to select a crop box.</div>
    <div class="btnrow"><button class="btn" disabled>Crop &amp; download</button></div>
    <div class="status"></div><div class="thumbgrid"></div>`);
  const status=p.querySelector('.status'), btn=p.querySelector('button.btn'), grid=p.querySelector('.thumbgrid');
  const stage=p.querySelector('#stage'), cv=p.querySelector('#cv'), ctx=cv.getContext('2d');
  let img=null, sel=null, dragging=false, start=null, scale=1;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'image/*', label:'Click or drop an image here'}, async(files)=>{
    const file=files[0]; if(!file) return;
    img = await H.loadImage(await H.readAsDataURL(file));
    const maxW = 760; scale = Math.min(1, maxW/img.width);
    cv.width = img.width*scale; cv.height = img.height*scale;
    stage.style.display='block'; sel=null; btn.disabled=true;
    draw();
  });
  const draw = ()=>{
    ctx.clearRect(0,0,cv.width,cv.height); ctx.drawImage(img,0,0,cv.width,cv.height);
    if(sel){ ctx.strokeStyle='#f2b705'; ctx.lineWidth=2; ctx.setLineDash([6,4]);
      ctx.strokeRect(sel.x,sel.y,sel.w,sel.h);
      ctx.fillStyle='rgba(242,183,5,0.12)'; ctx.fillRect(sel.x,sel.y,sel.w,sel.h); }
  };
  const posFromEvent = (e)=>{ const r=cv.getBoundingClientRect(); const cx=(e.touches?e.touches[0].clientX:e.clientX)-r.left; const cy=(e.touches?e.touches[0].clientY:e.clientY)-r.top;
    return {x:Math.max(0,Math.min(cv.width,cx*(cv.width/r.width))), y:Math.max(0,Math.min(cv.height,cy*(cv.height/r.height)))}; };
  const startDrag = (e)=>{ dragging=true; start=posFromEvent(e); sel={x:start.x,y:start.y,w:0,h:0}; };
  const moveDrag = (e)=>{ if(!dragging) return; const p2=posFromEvent(e);
    sel = {x:Math.min(start.x,p2.x), y:Math.min(start.y,p2.y), w:Math.abs(p2.x-start.x), h:Math.abs(p2.y-start.y)}; draw(); };
  const endDrag = ()=>{ dragging=false; btn.disabled = !(sel && sel.w>4 && sel.h>4); };
  cv.addEventListener('mousedown', startDrag); cv.addEventListener('mousemove', moveDrag); window.addEventListener('mouseup', endDrag);
  cv.addEventListener('touchstart', startDrag); cv.addEventListener('touchmove', moveDrag); cv.addEventListener('touchend', endDrag);
  btn.onclick = ()=>{
    if(!sel) return;
    const out = document.createElement('canvas');
    out.width = sel.w/scale; out.height = sel.h/scale;
    out.getContext('2d').drawImage(img, sel.x/scale, sel.y/scale, sel.w/scale, sel.h/scale, 0,0, out.width, out.height);
    out.toBlob(blob=>{
      const url = URL.createObjectURL(blob); grid.innerHTML='';
      grid.appendChild(H.el(`<div class="th"><img src="${url}"><a download="cropped.png" href="${url}">cropped.png \u2193</a></div>`));
      H.status(status, `Done \u2014 ${Math.round(out.width)}\u00d7${Math.round(out.height)}px.`, 'ok');
    },'image/png');
  };
};

/* ---- Convert Image (JPG/PNG/WebP) ---- */
BUILDERS.convertimg = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <label class="field"><span>Convert to</span>
      <select id="fmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select>
    </label>
    <div class="btnrow"><button class="btn" disabled>Convert</button></div>
    <div class="status"></div><div class="thumbgrid"></div>`);
  const status=p.querySelector('.status'), btn=p.querySelector('button.btn'), grid=p.querySelector('.thumbgrid'), fmt=p.querySelector('#fmt');
  let file=null;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'image/*', label:'Click or drop an image here'}, (files)=>{ file=files[0]; btn.disabled=!file; });
  btn.onclick = async ()=>{
    if(!file) return;
    H.status(status,'Converting…','busy'); grid.innerHTML='';
    try{
      const img = await H.loadImage(await H.readAsDataURL(file));
      const canvas=document.createElement('canvas'); canvas.width=img.width; canvas.height=img.height;
      if(fmt.value==='image/jpeg'){ const ctx=canvas.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(img,0,0); }
      else canvas.getContext('2d').drawImage(img,0,0);
      const blob = await new Promise(res=>canvas.toBlob(res, fmt.value, 0.92));
      const ext = fmt.value.split('/')[1].replace('jpeg','jpg');
      const url = URL.createObjectURL(blob);
      grid.appendChild(H.el(`<div class="th"><img src="${url}"><a download="converted.${ext}" href="${url}">converted.${ext} \u2193</a></div>`));
      H.status(status, `Done \u2014 converted to ${ext.toUpperCase()}.`, 'ok');
    }catch(e){ H.status(status,'Conversion failed: '+e.message,'err'); }
  };
};

/* ---- SRT <-> VTT ---- */
const srtTimeToVtt = (t)=> t.replace(',', '.');
const vttTimeToSrt = (t)=> t.replace('.', ',');

BUILDERS.srt2vtt = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div><div class="output"><pre id="out">Converted VTT will appear here…</pre></div>
    <div class="btnrow"><button class="btn" disabled>Download .vtt</button></div><div class="status"></div>`);
  const out=p.querySelector('#out'), btn=p.querySelector('button.btn'), status=p.querySelector('.status');
  let result=null;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'.srt', label:'Click or drop an .srt file here'}, async(files)=>{
    const file=files[0]; if(!file) return;
    const text = await H.readAsText(file);
    result = 'WEBVTT\n\n' + text.replace(/\r/g,'').split('\n').map(line=>{
      if(/\d{2}:\d{2}:\d{2},\d{3}/.test(line)) return srtTimeToVtt(line);
      return line;
    }).join('\n');
    out.textContent = result; btn.disabled=false; H.status(status,'Converted.','ok');
  });
  btn.onclick = ()=> H.download(new Blob([result],{type:'text/vtt'}), 'subtitles.vtt');
};

BUILDERS.vtt2srt = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div><div class="output"><pre id="out">Converted SRT will appear here…</pre></div>
    <div class="btnrow"><button class="btn" disabled>Download .srt</button></div><div class="status"></div>`);
  const out=p.querySelector('#out'), btn=p.querySelector('button.btn'), status=p.querySelector('.status');
  let result=null;
  H.dropzone(p.querySelector('.dz-mount'), {accept:'.vtt', label:'Click or drop a .vtt file here'}, async(files)=>{
    const file=files[0]; if(!file) return;
    let text = await H.readAsText(file);
    text = text.replace(/\r/g,'').replace(/^WEBVTT.*\n+/,'');
    const blocks = text.split(/\n\n+/).filter(b=>b.trim());
    let counter=1;
    result = blocks.map(block=>{
      const lines = block.split('\n').filter(l=>!/^NOTE/.test(l));
      return lines.map(line=>{
        if(/\d{2}:\d{2}:\d{2}\.\d{3}/.test(line)) return vttTimeToSrt(line.split(' --> ').map(vttTimeToSrt).join(' --> '));
        return line;
      }).join('\n');
    }).map(b=> (counter++) + '\n' + b).join('\n\n');
    out.textContent = result; btn.disabled=false; H.status(status,'Converted.','ok');
  });
  btn.onclick = ()=> H.download(new Blob([result],{type:'application/x-subrip'}), 'subtitles.srt');
};

/* ---- JSON formatter ---- */
BUILDERS.jsonfmt = (c)=>{
  const p = H.panel(c, `<label class="field"><span>Paste JSON</span><textarea id="in" placeholder='{"hello":"world"}'></textarea></label>
    <div class="btnrow">
      <button class="btn" id="pretty">Pretty print</button>
      <button class="btn ghost" id="min">Minify</button>
      <button class="btn ghost" id="copy">Copy output</button>
    </div>
    <div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const inp=p.querySelector('#in'), out=p.querySelector('#out'), status=p.querySelector('.status');
  const run = (mode)=>{
    try{ const val = JSON.parse(inp.value);
      out.textContent = mode==='min' ? JSON.stringify(val) : JSON.stringify(val, null, 2);
      H.status(status,'Valid JSON.','ok');
    }catch(e){ H.status(status,'Invalid JSON: '+e.message,'err'); out.textContent=''; }
  };
  p.querySelector('#pretty').onclick = ()=>run('pretty');
  p.querySelector('#min').onclick = ()=>run('min');
  p.querySelector('#copy').onclick = ()=> navigator.clipboard.writeText(out.textContent);
};

/* ---- YAML formatter (validate + YAML<->JSON) ---- */
BUILDERS.yamlfmt = (c)=>{
  const p = H.panel(c, `<label class="field"><span>Paste YAML</span><textarea id="in" placeholder="key: value"></textarea></label>
    <div class="btnrow">
      <button class="btn" id="toJson">Validate → JSON</button>
      <button class="btn ghost" id="copy">Copy output</button>
    </div>
    <div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const inp=p.querySelector('#in'), out=p.querySelector('#out'), status=p.querySelector('.status');
  p.querySelector('#toJson').onclick = ()=>{
    try{ const val = jsyaml.load(inp.value); out.textContent = JSON.stringify(val, null, 2); H.status(status,'Valid YAML.','ok'); }
    catch(e){ H.status(status,'Invalid YAML: '+e.message,'err'); out.textContent=''; }
  };
  p.querySelector('#copy').onclick = ()=> navigator.clipboard.writeText(out.textContent);
};

/* ---- XML formatter ---- */
BUILDERS.xmlfmt = (c)=>{
  const p = H.panel(c, `<label class="field"><span>Paste XML</span><textarea id="in" placeholder="<root><item/></root>"></textarea></label>
    <div class="btnrow"><button class="btn" id="fmt">Pretty print</button><button class="btn ghost" id="copy">Copy output</button></div>
    <div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const inp=p.querySelector('#in'), out=p.querySelector('#out'), status=p.querySelector('.status');
  const pretty = (xmlStr)=>{
    const parser = new DOMParser(); const doc = parser.parseFromString(xmlStr,'application/xml');
    const err = doc.querySelector('parsererror'); if(err) throw new Error('malformed XML');
    const serialize = (node, depth)=>{
      const pad = '  '.repeat(depth);
      if(node.nodeType===3){ const t=node.textContent.trim(); return t? pad+H.escapeHtml(t)+'\n' : ''; }
      if(node.nodeType!==1) return '';
      const attrs = [...node.attributes].map(a=>` ${a.name}="${a.value}"`).join('');
      const children = [...node.childNodes].filter(n=>!(n.nodeType===3 && !n.textContent.trim()));
      if(children.length===0) return `${pad}<${node.tagName}${attrs}/>\n`;
      let inner = children.map(n=>serialize(n, depth+1)).join('');
      return `${pad}<${node.tagName}${attrs}>\n${inner}${pad}</${node.tagName}>\n`;
    };
    return serialize(doc.documentElement, 0);
  };
  p.querySelector('#fmt').onclick = ()=>{
    try{ out.textContent = pretty(inp.value); H.status(status,'Valid XML.','ok'); }
    catch(e){ H.status(status,'Invalid XML: '+e.message,'err'); out.textContent=''; }
  };
  p.querySelector('#copy').onclick = ()=> navigator.clipboard.writeText(out.textContent);
};

/* ---- CSV <-> JSON ---- */
BUILDERS.csvjson = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <label class="field"><span>...or paste CSV / JSON directly</span><textarea id="in" placeholder="name,age&#10;Ada,30"></textarea></label>
    <div class="btnrow">
      <button class="btn" id="toJson">CSV → JSON</button>
      <button class="btn ghost" id="toCsv">JSON → CSV</button>
      <button class="btn ghost" id="dl">Download output</button>
    </div>
    <div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const inp=p.querySelector('#in'), out=p.querySelector('#out'), status=p.querySelector('.status');
  let lastExt='json';
  H.dropzone(p.querySelector('.dz-mount'), {accept:'.csv,.json', label:'Click or drop a .csv / .json file here'}, async(files)=>{
    const file=files[0]; if(!file) return; inp.value = await H.readAsText(file);
  });
  p.querySelector('#toJson').onclick = ()=>{
    const res = Papa.parse(inp.value.trim(), {header:true, skipEmptyLines:true});
    if(res.errors.length){ H.status(status,'CSV parse error: '+res.errors[0].message,'err'); return; }
    out.textContent = JSON.stringify(res.data, null, 2); lastExt='json'; H.status(status,`Parsed ${res.data.length} row(s).`,'ok');
  };
  p.querySelector('#toCsv').onclick = ()=>{
    try{ const data = JSON.parse(inp.value); out.textContent = Papa.unparse(data); lastExt='csv'; H.status(status,'Converted to CSV.','ok'); }
    catch(e){ H.status(status,'Invalid JSON: '+e.message,'err'); }
  };
  p.querySelector('#dl').onclick = ()=>{
    if(!out.textContent) return;
    H.download(new Blob([out.textContent],{type:'text/plain'}), 'output.'+lastExt);
  };
};

/* ---- Base64 ---- */
BUILDERS.base64 = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div>
    <label class="field"><span>Text</span><textarea id="in" placeholder="Type text, or drop a file above"></textarea></label>
    <div class="btnrow">
      <button class="btn" id="enc">Encode →</button>
      <button class="btn ghost" id="dec">Decode →</button>
      <button class="btn ghost" id="copy">Copy output</button>
    </div>
    <div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const inp=p.querySelector('#in'), out=p.querySelector('#out'), status=p.querySelector('.status');
  H.dropzone(p.querySelector('.dz-mount'), {label:'Click or drop any file to Base64-encode it'}, async(files)=>{
    const file=files[0]; if(!file) return;
    const dataUrl = await H.readAsDataURL(file);
    out.textContent = dataUrl.split(',')[1];
    H.status(status, `Encoded ${file.name} (${H.fmtBytes(file.size)}).`, 'ok');
  });
  p.querySelector('#enc').onclick = ()=>{
    try{ out.textContent = btoa(unescape(encodeURIComponent(inp.value))); H.status(status,'Encoded.','ok'); }
    catch(e){ H.status(status,'Could not encode: '+e.message,'err'); }
  };
  p.querySelector('#dec').onclick = ()=>{
    try{ out.textContent = decodeURIComponent(escape(atob(inp.value.trim()))); H.status(status,'Decoded.','ok'); }
    catch(e){ H.status(status,'Could not decode — is this valid Base64?','err'); }
  };
  p.querySelector('#copy').onclick = ()=> navigator.clipboard.writeText(out.textContent);
};

/* ---- UUID generator ---- */
BUILDERS.uuidgen = (c)=>{
  const p = H.panel(c, `
    <label class="field"><span>How many?</span><input type="number" id="n" value="5" min="1" max="1000"></label>
    <div class="btnrow"><button class="btn" id="gen">Generate</button><button class="btn ghost" id="copy">Copy all</button></div>
    <div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const n=p.querySelector('#n'), out=p.querySelector('#out'), status=p.querySelector('.status');
  const gen = ()=>{
    const count = Math.max(1, Math.min(1000, +n.value||1));
    const ids = Array.from({length:count}, ()=> crypto.randomUUID());
    out.textContent = ids.join('\n');
    H.status(status, `Generated ${count} UUID(s).`, 'ok');
  };
  p.querySelector('#gen').onclick = gen;
  p.querySelector('#copy').onclick = ()=> navigator.clipboard.writeText(out.textContent);
  gen();
};

/* ---- Text diff ---- */
BUILDERS.diffcheck = (c)=>{
  const p = H.panel(c, `
    <div class="row-inline">
      <label class="field"><span>Original</span><textarea id="a"></textarea></label>
      <label class="field"><span>Changed</span><textarea id="b"></textarea></label>
    </div>
    <div class="btnrow"><button class="btn" id="run">Compare</button></div>
    <div class="status"></div>
    <div class="output"><div id="out" class="diffout"></div></div>`);
  const a=p.querySelector('#a'), b=p.querySelector('#b'), out=p.querySelector('#out'), status=p.querySelector('.status');
  const lcsDiff = (aLines, bLines)=>{
    const n=aLines.length, m=bLines.length;
    const dp = Array.from({length:n+1}, ()=>new Array(m+1).fill(0));
    for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--)
      dp[i][j] = aLines[i]===bLines[j] ? dp[i+1][j+1]+1 : Math.max(dp[i+1][j], dp[i][j+1]);
    let i=0,j=0; const ops=[];
    while(i<n && j<m){
      if(aLines[i]===bLines[j]){ ops.push(['eq',aLines[i]]); i++; j++; }
      else if(dp[i+1][j] >= dp[i][j+1]){ ops.push(['rem',aLines[i]]); i++; }
      else { ops.push(['add',bLines[j]]); j++; }
    }
    while(i<n){ ops.push(['rem',aLines[i]]); i++; }
    while(j<m){ ops.push(['add',bLines[j]]); j++; }
    return ops;
  };
  p.querySelector('#run').onclick = ()=>{
    const ops = lcsDiff(a.value.split('\n'), b.value.split('\n'));
    out.innerHTML = ops.map(([type,line])=>{
      const cls = type==='add'?'add':type==='rem'?'rem':'';
      const prefix = type==='add'?'+ ':type==='rem'?'- ':'  ';
      return `<div class="${cls}">${prefix}${H.escapeHtml(line)||' '}</div>`;
    }).join('');
    const add = ops.filter(o=>o[0]==='add').length, rem = ops.filter(o=>o[0]==='rem').length;
    H.status(status, `${add} line(s) added, ${rem} line(s) removed.`, 'ok');
  };
};

/* ---- Markdown preview ---- */
BUILDERS.mdpreview = (c)=>{
  const p = H.panel(c, `
    <div class="row-inline">
      <label class="field"><span>Markdown</span><textarea id="in" placeholder="# Hello&#10;Some **markdown** here.">## Try me

Some *markdown* with a [link](https://example.com) and:

- a list
- of things</textarea></label>
      <label class="field"><span>Preview</span><div id="out" style="background:var(--bg-raised);border:1px solid var(--line);border-radius:6px;padding:14px;min-height:160px;font-size:14px;overflow:auto;max-height:420px"></div></label>
    </div>`);
  const inp=p.querySelector('#in'), out=p.querySelector('#out');
  const render = ()=>{ out.innerHTML = marked.parse(inp.value); };
  inp.addEventListener('input', render); render();
};

/* ---- QR generator ---- */
BUILDERS.qrgen = (c)=>{
  const p = H.panel(c, `
    <label class="field"><span>Text or URL</span><textarea id="in" placeholder="https://example.com" style="min-height:80px"></textarea></label>
    <div class="btnrow"><button class="btn" id="gen">Generate QR</button><button class="btn ghost" id="dl" disabled>Download PNG</button></div>
    <div class="status"></div>
    <div class="thumbgrid" id="grid"></div>`);
  const inp=p.querySelector('#in'), status=p.querySelector('.status'), grid=p.querySelector('#grid');
  const dl = p.querySelector('#dl');
  let lastUrl=null;
  p.querySelector('#gen').onclick = async ()=>{
    if(!inp.value.trim()){ H.status(status,'Type some text first.','err'); return; }
    if(typeof QRCode === 'undefined'){ H.status(status,'QR library failed to load from the CDN — check your connection and refresh.','err'); return; }
    try{
      const canvas = document.createElement('canvas');
      await QRCode.toCanvas(canvas, inp.value, {width:280, margin:2, color:{dark:'#0b0f14', light:'#ffffff'}});
      const url = canvas.toDataURL('image/png'); lastUrl = url;
      grid.innerHTML = `<div class="th" style="max-width:200px"><img src="${url}"></div>`;
      dl.disabled = false; H.status(status,'QR code generated.','ok');
    }catch(e){ H.status(status,'Could not generate QR: '+e.message,'err'); }
  };
  dl.onclick = ()=>{ if(!lastUrl) return; const a=document.createElement('a'); a.href=lastUrl; a.download='qrcode.png'; a.click(); };
};

/* ---- QR reader ---- */
BUILDERS.qrread = (c)=>{
  const p = H.panel(c, `<div class="dz-mount"></div><div class="status"></div>
    <div class="output"><pre id="out"></pre></div>`);
  const status=p.querySelector('.status'), out=p.querySelector('#out');
  H.dropzone(p.querySelector('.dz-mount'), {accept:'image/*', label:'Click or drop a QR code image here'}, async(files)=>{
    const file=files[0]; if(!file) return;
    if(typeof jsQR === 'undefined'){ H.status(status,'QR library failed to load from the CDN — check your connection and refresh.','err'); return; }
    H.status(status,'Reading…','busy');
    try{
      const img = await H.loadImage(await H.readAsDataURL(file));
      const canvas=document.createElement('canvas'); canvas.width=img.width; canvas.height=img.height;
      const ctx=canvas.getContext('2d'); ctx.drawImage(img,0,0);
      const data = ctx.getImageData(0,0,canvas.width,canvas.height);
      const result = jsQR(data.data, canvas.width, canvas.height);
      if(result){ out.textContent = result.data; H.status(status,'Decoded successfully.','ok'); }
      else { out.textContent=''; H.status(status,'No QR code found in that image.','err'); }
    }catch(e){ H.status(status,'Could not read image: '+e.message,'err'); }
  });
};
