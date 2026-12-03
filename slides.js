'use strict';

const themes = {
  ink: ['172044', 'F5F3FF', 'B8A5FF'],
  paper: ['FCF6E8', '25213A', '793FC5'],
  forest: ['123B35', 'F1FDF5', '89D8A7'],
  coral: ['3D233B', 'FFF0E8', 'FFAF94']
};
const canvasModel = typeof module !== 'undefined' ? require('./slide-canvas.js') : SlideCanvas;
const layouts = ['cover', 'text', 'bullets', 'image', 'freeform'];
const effects = { none: '', fade: '<p:fade/>', push: '<p:push dir="l"/>', wipe: '<p:wipe dir="l"/>' };
const durations = { fast: '220ms', med: '450ms', slow: '750ms' };

function newSlide() {
  return { title: '', body: '', notes: '', layout: 'text', theme: 'ink', transition: 'none', speed: 'med', image: '', imageDescription: '', objects: [] };
}

function normalizeDeck(raw) {
  if (!raw || !Array.isArray(raw.slides) || raw.slides.length === 0 || raw.slides.length > 150) {
    throw new Error('Choose a Lumina Slides file with 1 to 150 slides.');
  }
  const string = (value, maxLength) => typeof value === 'string' ? value.slice(0, maxLength) : '';
  return {
    title: string(raw.title, 100),
    slides: raw.slides.map(slide => {
      if (!slide || typeof slide !== 'object') throw new Error('The presentation contains an invalid slide.');
      const image = string(slide.image, 1900000);
      return {
        title: string(slide.title, 180), body: string(slide.body, 3000), notes: string(slide.notes, 5000),
        layout: layouts.includes(slide.layout) ? slide.layout : 'text',
        theme: Object.hasOwn(themes, slide.theme) ? slide.theme : 'ink',
        transition: Object.hasOwn(effects, slide.transition) ? slide.transition : 'none',
        speed: Object.hasOwn(durations, slide.speed) ? slide.speed : 'med',
        image: /^data:image\/(png|jpeg);base64,[0-9A-Za-z+/]+={0,2}$/.test(image) ? image : '',
        imageDescription: string(slide.imageDescription, 250),
        objects: Array.isArray(slide.objects) ? slide.objects.slice(0, 40).map(canvasModel.normalizeObject).filter(Boolean) : []
      };
    })
  };
}

function readImageSize(data) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('A slide image could not be decoded.'));
    image.src = data;
  });
}

async function exportDeck(deck, PowerPoint, Zip, measureImage = readImageSize) {
  const pptx = new PowerPoint();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = deck.title.trim() || 'Untitled presentation';
  for (const item of deck.slides) {
    const slide = pptx.addSlide();
    const [background, color, accent] = themes[item.theme];
    slide.background = { color: background };
    if (item.layout === 'freeform') {
      for (const object of item.objects) {
        const x = object.x * 13.333333 / 100;
        const y = object.y * 7.5 / 100;
        const w = object.w * 13.333333 / 100;
        const h = object.h * 7.5 / 100;
        if (object.kind === 'text') {
          slide.addText(object.text, { x, y, w, h, fontSize: object.size, color: object.color, margin: 0, fit: 'shrink', valign: 'top' });
        } else if (object.kind === 'image' && object.image) {
          const { width, height } = await measureImage(object.image);
          const scale = Math.min(w / width, h / height);
          const widthInches = width * scale;
          const heightInches = height * scale;
          slide.addImage({ data: object.image, x: x + (w - widthInches) / 2, y: y + (h - heightInches) / 2, w: widthInches, h: heightInches, altText: object.text });
        } else if (object.kind === 'rectangle' || object.kind === 'ellipse') {
          const shape = object.kind === 'ellipse' ? pptx.ShapeType.ellipse : pptx.ShapeType.rect;
          slide.addShape(shape, { x, y, w, h, fill: { color: object.color }, line: { color: object.color, transparency: 100 } });
        }
      }
      if (item.notes) slide.addNotes(item.notes);
      continue;
    }
    const top = item.layout === 'cover' ? 2.25 : 0.8;
    const imageLayout = item.layout === 'image';
    slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: top, w: 1.4, h: 0.07, line: { color: accent, transparency: 100 }, fill: { color: accent } });
    if (item.title) slide.addText(item.title, {
      x: 0.9, y: top + 0.22, w: 11.5, h: 1.1, color, bold: true, fontSize: 34, margin: 0, fit: 'shrink', valign: 'mid'
    });
    if (item.body) {
      const list = item.layout === 'bullets';
      const text = list ? item.body.split('\n').filter(line => line.trim()).map((line, index, lines) => ({
        text: line, options: { bullet: true, breakLine: index + 1 < lines.length }
      })) : item.body;
      slide.addText(text, {
        x: 0.9, y: top + 1.45, w: imageLayout ? 5.45 : 11.5, h: 6.67 - (top + 1.45),
        color, fontSize: 22, margin: 0, fit: 'shrink', valign: 'top'
      });
    }
    if (imageLayout && item.image) {
      const { width, height } = await measureImage(item.image);
      const scale = Math.min(5.55 / width, 4.4 / height);
      const w = width * scale;
      const h = height * scale;
      slide.addImage({ data: item.image, x: 6.85 + (5.55 - w) / 2, y: 2.25 + (4.4 - h) / 2, w, h, altText: item.imageDescription });
    }
    if (item.notes) slide.addNotes(item.notes);
  }

  const zip = await Zip.loadAsync(await pptx.write({ outputType: 'arraybuffer' }));
  for (const [index, slide] of deck.slides.entries()) {
    if (!effects[slide.transition]) continue;
    const file = 'ppt/slides/slide' + (index + 1) + '.xml';
    const xml = await zip.file(file).async('string');
    const transition = '<p:transition spd="' + slide.speed + '" advClick="1">' + effects[slide.transition] + '</p:transition>';
    zip.file(file, xml.replace(/<\/p:sld>/, transition + '</p:sld>'));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

if (typeof module !== 'undefined') module.exports = { normalizeDeck, exportDeck, newSlide };

if (typeof document !== 'undefined') {
  const el = id => document.getElementById(id);
  const dialog = el('show');
  let deck = {
    title: 'Untitled presentation',
    slides: [{ ...newSlide(), title: 'Your presentation starts here', body: 'Add a title, pick a theme, and make it yours.', layout: 'cover' }]
  };
  const params = new URLSearchParams(location.search);
  const requestedDeck = params.get('deck');
  const versionId = params.get('version');
  const deckId = versionId ? crypto.randomUUID() : /^[a-zA-Z0-9_-]{1,80}$/.test(requestedDeck || '') ? requestedDeck : 'original';
  const storageKey = LuminaLibrary.deckKey(deckId);
  let active = 0;
  let presenting = 0;
  let message = 'Stored in this browser';
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) deck = normalizeDeck(JSON.parse(saved));
  } catch {
    message = 'Could not restore your stored presentation.';
  }

  if (requestedDeck === 'skin-seminar' && !localStorage.getItem(storageKey)) {
    deck=normalizeDeck({title:'Structure and Functions of the Skin',slides:[{...newSlide(),title:'Structure and Functions of the Skin',body:'MD Dermatology clinical seminar | 45 minutes',layout:'cover'},...[["Learning objectives · 1 min","Describe epidermal differentiation and barrier architecture.\nRelate dermal and appendage anatomy to clinical disease.\nLocalise blistering disorders using structure–function relationships."],["Skin as an organ · 1 min","Epidermis: avascular stratified squamous epithelium.\nDermis: vascular connective tissue, nerves and appendages.\nSubcutis: adipose lobules and fibrous septa.\nFunctions: barrier, immunity, sensation, thermoregulation and metabolism."],["Regional variation · 1 min","Palms and soles: thick stratum corneum, no pilosebaceous units.\nEyelids: thin epidermis and dermis.\nScalp: dense terminal follicles.\nClinical implication: site affects morphology, absorption and treatment."],["Epidermal layers · 2 min","Basale → spinosum → granulosum → lucidum (thick skin) → corneum.\nBasal cells proliferate; suprabasal cells differentiate.\nGranular cells form the cornified envelope and release lipids.\nDiagram cue: labelled cross-section."],["Basal layer and keratins · 1 min","Basal keratinocytes express K5/K14; suprabasal cells predominantly K1/K10.\nHemidesmosomes anchor basal cells to basement membrane.\nK5/K14 variants can cause epidermolysis bullosa simplex."],["Spinous layer · 1 min","Desmosomes provide mechanical cohesion.\nDesmogleins and desmocollins link keratin intermediate filaments through plaque proteins.\nAcantholysis: loss of keratinocyte cohesion."],["Granular layer · 1 min","Keratohyalin granules contain profilaggrin.\nFilaggrin aggregates keratin; breakdown products contribute to natural moisturising factor.\nLamellar bodies deliver extracellular barrier lipids."],["Cornified envelope · 1 min","Involucrin, loricrin and other proteins crosslinked by transglutaminases.\nCorneocytes surrounded by lipid lamellae: ceramides, cholesterol, free fatty acids.\nBrick-and-mortar model; diagram cue."],["Barrier and desquamation · 2 min","Barrier limits transepidermal water loss and entry of irritants.\nAcidic surface supports lipid processing and microbial ecology.\nCorneodesmosome degradation regulates shedding.\nAtopic dermatitis: barrier and immune dysfunction interact."],["Melanocytes · 2 min","Neural crest-derived cells in basal epidermis and follicles.\nTyrosinase catalyses key steps in melanogenesis.\nMelanosomes transferred to keratinocytes; supranuclear pigment protects DNA.\nPigmentation varies with melanosome properties and distribution."],["Langerhans and Merkel cells · 1 min","Langerhans cells: epidermal antigen-presenting dendritic cells; CD1a, langerin.\nMerkel cells: mechanosensory complexes with afferent nerves; CK20 marker.\nClinical correlation: contact dermatitis and Merkel cell carcinoma."],["Dermoepidermal junction · 2 min","Hemidesmosomes: integrin alpha6beta4, BP180 (type XVII collagen), BP230.\nLaminin-332 links adhesion structures to basement membrane.\nType IV collagen forms basement membrane network; type VII collagen anchoring fibrils.\nDiagram cue: junction and cleavage planes."],["Blister localisation · 2 min","Pemphigus vulgaris: suprabasal acantholysis, often mucosal disease; Dsg3 ± Dsg1.\nPemphigus foliaceus: superficial acantholysis; Dsg1.\nBullous pemphigoid: subepidermal blister; BP180/BP230.\nDystrophic EB: type VII collagen defects."],["Dermis · 2 min","Papillary dermis: fine collagen, capillary loops and loose matrix.\nReticular dermis: thicker collagen bundles and elastic fibres.\nFibroblasts synthesise extracellular matrix; collagen I predominates.\nClinical: scarring, solar elastosis, connective tissue disease."],["Subcutis · 1 min","Adipose lobules separated by connective tissue septa.\nInsulation, energy storage, cushioning and endocrine activity.\nPanniculitis classified by septal/lobular pattern and vasculitis."],["Hair follicle · 2 min","Infundibulum, isthmus, lower segment and bulb.\nBulge region contains epithelial stem cells.\nAnagen growth, catagen regression, telogen rest, exogen shedding.\nClinical: alopecia areata versus scarring alopecia."],["Sebaceous glands · 1 min","Holocrine secretion into pilosebaceous unit, except specialised free glands.\nSebum contains triglycerides, wax esters, squalene and other lipids.\nAndrogen responsiveness; acne involves sebum, follicular keratinisation, microbes and inflammation."],["Sweat glands · 2 min","Eccrine: widespread, duct opens to surface; sympathetic cholinergic control; evaporative cooling.\nApocrine: axillary/anogenital regions, usually follicular opening.\nHidradenitis suppurativa is primarily follicular occlusion/inflammation, not simply apocrine infection."],["Nail unit · 1 min","Matrix produces most nail plate; bed supports adherence.\nProximal/lateral folds and hyponychium protect nail unit.\nMatrix disease: pitting; bed disease: onycholysis and subungual hyperkeratosis."],["Vascular and lymphatic networks · 1 min","Superficial and deep dermal vascular plexuses.\nCapillary loops nourish epidermis by diffusion.\nVasodilation and vasoconstriction regulate heat exchange.\nLymphatics drain fluid and transport immune cells."],["Cutaneous sensation · 1 min","Free nerve endings: pain, temperature and itch.\nMerkel complexes: sustained touch; Meissner corpuscles: light dynamic touch.\nPacinian corpuscles: vibration; Ruffini endings: stretch.\nNeuropathic itch may occur without primary inflammation."],["Cutaneous immunity · 2 min","Keratinocytes produce cytokines and antimicrobial peptides.\nResident immune cells include dendritic cells, T cells and mast cells.\nInnate sensing and adaptive responses protect against pathogens.\nPsoriasis: IL-23/IL-17 axis; atopic dermatitis: type 2 inflammation."],["Microbiome and metabolism · 1 min","Microbial communities vary by moist, dry and sebaceous sites.\nUVB converts 7-dehydrocholesterol to previtamin D3.\nSkin contributes to endocrine and metabolic signalling.\nAvoid equating microbial presence with infection."],["Wound healing · 2 min","Haemostasis → inflammation → proliferation → remodelling (overlapping phases).\nKeratinocyte migration restores epithelium; angiogenesis and fibroplasia repair dermis.\nCollagen remodelling changes tensile strength.\nClinical: hypertrophic scar versus keloid."],["Clinical case 1 · 2 min","Older adult with intense pruritus and tense bullae.\nAsk: which cleavage plane and adhesion proteins?\nAnswer: subepidermal, consider bullous pemphigoid.\nConfirm with lesional H&E and perilesional DIF; correlate clinically."],["Clinical case 2 · 2 min","Child with xerosis, flexural eczema and recurrent flares.\nAsk: which barrier structures and immune pathways are involved?\nAnswer: cornified envelope/lipids, filaggrin-related pathways and type 2 inflammation.\nLink to emollients and anti-inflammatory therapy."],["Clinical case 3 · 1 min","Patient with oral erosions and flaccid bullae.\nAsk: which cell junction fails?\nAnswer: desmosomal adhesion; consider pemphigus vulgaris.\nDIF: intercellular IgG/C3 pattern; correlate with serology."],["Take-home messages · 1 min","Structure predicts morphology and histological cleavage plane.\nBarrier, immunity and microbiome are interconnected.\nAppendages and dermal matrix explain regional disease patterns.\nUse anatomy to guide biopsy site and interpretation."],["References and discussion · 3 min","Rook’s Textbook of Dermatology: structure and function of skin (verify edition/chapter).\nBolognia et al., Dermatology: skin biology and structure.\nFitzpatrick’s Dermatology: epidermal differentiation and barrier.\nReview textbook figures and current disease-specific guidelines before teaching."]].map(([title,body])=>({...newSlide(),title:title.split(' · ')[0],body,notes:title.split(' · ')[1]||'',layout:'bullets'}))]});
  }
  if(params.get('transfer')==='studio'){
    try{const raw=sessionStorage.getItem('lumina-slide-transfer');if(raw){deck=normalizeDeck(JSON.parse(raw));sessionStorage.removeItem('lumina-slide-transfer');}}catch(e){message='Could not import presentation draft.';}
  }
  const undoStack=[],redoStack=[];let lastHistory=null,restoring=false;
  function historySnapshot(){return {json:JSON.stringify(deck),active};}
  function historyButtons(){el('slide-undo').disabled=!undoStack.length;el('slide-redo').disabled=!redoStack.length;}
  function pushHistory(stack,snapshot){stack.push(snapshot);let bytes=stack.reduce((n,s)=>n+s.json.length,0);while(stack.length>25||bytes>12000000){bytes-=stack.shift().json.length;}}
  function historyStep(from,to){if(!from.length)return;pushHistory(to,historySnapshot());const previous=from.pop();restoring=true;try{deck=normalizeDeck(JSON.parse(previous.json));active=Math.min(previous.active,deck.slides.length-1);save();render();}finally{restoring=false;historyButtons();}}
  el('slide-undo').onclick=()=>historyStep(undoStack,redoStack);
  el('slide-redo').onclick=()=>historyStep(redoStack,undoStack);
  document.addEventListener('keydown',e=>{if(dialog.open||e.target.closest('input,textarea,select,[contenteditable=true]')||!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();if(k==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)historyStep(redoStack,undoStack);else historyStep(undoStack,redoStack);}});
  function save() {
    const now=historySnapshot();
    if(!restoring&&lastHistory&&lastHistory.json!==now.json){pushHistory(undoStack,lastHistory);redoStack.length=0;}
    lastHistory=now;historyButtons();
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...deck, updatedAt: Date.now() }));
      el('save-status').textContent = 'Saved on this device';
    } catch {
      el('save-status').textContent = 'Device storage is full or unavailable. Save an editable copy to keep your changes.';
    }
  }

  function applyColors(node, theme) {
    const [background, foreground, accent] = themes[theme];
    node.style.setProperty('--bg', '#' + background);
    node.style.setProperty('--fg', '#' + foreground);
    node.style.setProperty('--mark', '#' + accent);
  }

  function paint(node, slide, animate = false) {
    node.dataset.layout = slide.layout;
    node.dataset.effect = animate ? slide.transition : 'none';
    node.style.setProperty('--duration', durations[slide.speed]);
    applyColors(node, slide.theme);

    if (slide.layout === 'freeform') {
      const frame = document.createElement('div');
      frame.className = 'slide-inner freeform-frame';
      const editing = node.id === 'canvas';
      paintSlideObjects(frame, slide.objects, editing ? freeform.selected() : -1, editing ? freeform.select : null);
      node.replaceChildren(frame);
      return;
    }
    const frame = document.createElement('div');
    frame.className = 'slide-inner';
    const accent = document.createElement('div');
    accent.className = 'accent';
    accent.setAttribute('aria-hidden', 'true');
    const title = document.createElement('h2');
    title.textContent = slide.title || (animate ? '' : 'Untitled slide');
    frame.append(accent, title);
    const content = document.createElement('div');
    content.className = 'slide-content';
    if (slide.layout === 'bullets') {
      const list = document.createElement('ul');
      for (const line of slide.body.split('\n').filter(line => line.trim())) {
        const item = document.createElement('li');
        item.textContent = line;
        list.append(item);
      }
      content.append(list);
    } else {
      const body = document.createElement('p');
      body.className = 'slide-text';
      body.textContent = slide.body;
      content.append(body);
    }
    if (slide.layout === 'image' && slide.image) {
      const image = document.createElement('img');
      image.src = slide.image;
      image.alt = slide.imageDescription;
      content.append(image);
    } else if (slide.layout === 'image' && !animate) {
      const placeholder = document.createElement('span');
      placeholder.className = 'image-placeholder';
      placeholder.textContent = 'Add an image';
      content.append(placeholder);
    }
    frame.append(content);
    node.replaceChildren(frame);
  }

  function renderList() {
    const list = el('slide-list');
    const focusedSlide = Number(document.activeElement?.dataset.slideIndex);
    const buttons = deck.slides.map((slide, index) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'thumb';
      button.type = 'button';
      button.dataset.slideIndex = index;
      button.setAttribute('aria-current', String(index === active));
      const number = document.createElement('span');
      number.textContent = String(index + 1);
      const thumb = document.createElement('span');
      thumb.className = 'mini';
      thumb.textContent = slide.title || 'Untitled slide';
      applyColors(thumb, slide.theme);
      button.append(number, thumb);
      button.addEventListener('click', () => {
        active = index;
        if(lastHistory)lastHistory.active=active;
        render();
        el('slide-list').querySelector('[aria-current=true]')?.focus();
      });
      row.append(button);
      return row;
    });
    list.replaceChildren(...buttons);
    if (Number.isInteger(focusedSlide)) list.querySelector('[data-slide-index="' + active + '"]')?.focus();
  }

  const fields = {
    'slide-title': 'title', 'slide-body': 'body', notes: 'notes', theme: 'theme',
    layout: 'layout', transition: 'transition', speed: 'speed', 'image-description': 'imageDescription'
  };
  function render() {
    freeform.reset();
    const slide = deck.slides[active];
    el('deck-title').value = deck.title;
    for (const [id, property] of Object.entries(fields)) el(id).value = slide[property];
    el('image-controls').hidden = slide.layout !== 'image';
    el('image-file').value = '';
    el('clear-image').disabled = !slide.image;
    el('up').disabled = active === 0;
    el('down').disabled = active === deck.slides.length - 1;
    el('remove').disabled = deck.slides.length <= 1;
    el('add').disabled = el('duplicate').disabled = el('apply-template').disabled = deck.slides.length >= 150;
    el('speed').disabled = slide.transition === 'none';
    paint(el('canvas'), slide);
    freeform.updateFields();
    renderList();
  }

  for (const [id, property] of Object.entries(fields)) {
    const node = el(id);
    node.addEventListener(node.tagName === 'SELECT' ? 'change' : 'input', () => {
      const slide = deck.slides[active];
      slide[property] = node.value;
      save();
      if (id === 'layout' || id === 'transition') render();
      else if (id !== 'notes') {
        paint(el('canvas'), slide);
        if (id === 'slide-title' || id === 'theme') renderList();
      }
    });
  }

  el('deck-title').addEventListener('input', event => { deck.title = event.target.value; save(); });
  function insert(slide) {
    active++;
    deck.slides.splice(active, 0, slide);
    save();
    render();
    el('slide-title').focus();
  }
  el('add').onclick = () => insert({ ...newSlide(), theme: deck.slides[active].theme });
  el('duplicate').onclick = () => {
    const slide = deck.slides[active];
    insert({ ...slide, objects: slide.objects.map(object => ({ ...object })) });
  };
  el('apply-template').onclick = () => {
    if (deck.slides.length >= 150) return;
    const theme = deck.slides[active].theme;
    const choice = el('template').value;
    const name = el('template').selectedOptions[0].textContent;
    insert({ ...newSlide(), title: name, theme, layout: 'freeform', objects: canvasModel.template(choice, themes[theme]) });
  };
  el('remove').onclick = () => {
    const name = deck.slides[active].title || 'this untitled slide';
    if (!window.confirm('Delete ' + name + '?')) return;
    deck.slides.splice(active, 1);
    active = Math.min(active, deck.slides.length - 1);
    save();
    render();
    el('slide-list').querySelector('[aria-current=true]')?.focus();
  };

  function move(offset) {
    const next = active + offset;
    if (next < 0 || next >= deck.slides.length) return;
    const [slide] = deck.slides.splice(active, 1);
    deck.slides.splice(next, 0, slide);
    active = next;
    save();
    render();
    el('slide-list').querySelector('[aria-current=true]')?.focus();
  }
  el('up').onclick = () => move(-1);
  el('down').onclick = () => move(1);
  el('apply-theme').onclick = () => {
    const theme = deck.slides[active].theme;
    deck.slides.forEach(slide => { slide.theme = theme; });
    save();
    render();
  };

  el('image-file').addEventListener('change', event => {
    const file = event.target.files[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1400000) {
      el('save-status').textContent = 'Choose a JPG or PNG up to 1.4 MB.';
      event.target.value = '';
      return;
    }
    const destination = deck.slides[active];
    const reader = new FileReader();
    reader.onload = () => {
      if (!deck.slides.includes(destination)) return;
      destination.image = reader.result;
      save();
      render();
    };
    reader.onerror = () => { el('save-status').textContent = 'The image could not be read.'; };
    reader.readAsDataURL(file);
  });
  el('clear-image').onclick = () => {
    deck.slides[active].image = '';
    save();
    render();
  };

  let peer=null,pointerOn=false,pointerLast=0, audienceWindow=null,castConnection=null,castEpoch=0,presentationTimer=null,presentationStarted=0;
  function castStatus(message){el('cast-status').textContent=message;}
  function audiencePayload(){
    const source=el('show-slide');
    // Send only the painted audience slide, not the deck, notes or editor.
    return JSON.stringify({type:'lumina-slide-v1',markup:[...source.children].filter(n=>!n.classList.contains('cast-pointer')).map(n=>n.outerHTML).join(''),layout:source.dataset.layout,effect:source.dataset.effect,bg:source.style.getPropertyValue('--bg'),fg:source.style.getPropertyValue('--fg'),mark:source.style.getPropertyValue('--mark'),duration:source.style.getPropertyValue('--duration')});
  }
  function sendPayload(payload){
    if(audienceWindow&&!audienceWindow.closed)audienceWindow.postMessage(payload,location.origin);
    if(castConnection?.state==="connected"){try{castConnection.send(payload);}catch{castStatus("Display message failed.");}}
    if(peer)peer.send(payload);
  }
  function sendAudience(){
    if(!dialog.open)return;
    const payload=audiencePayload();
    sendPayload(payload);
  }
  window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===audienceWindow&&event.data?.type==='lumina-audience-ready')sendAudience();});
  el('audience-open').onclick=()=>{
    if(audienceWindow&&!audienceWindow.closed){audienceWindow.focus();sendAudience();return;}
    audienceWindow=window.open('./audience.html','lumina-audience-'+crypto.randomUUID(),'popup,width=960,height=540');
    castStatus(audienceWindow?'Audience window opened. Select only that window in your browser or system casting menu.':'Popup blocked. Allow popups to open the audience display.');
  };
  el('cast-start').onclick=async()=>{
    if(typeof window.PresentationRequest!=='function'){castStatus('Native presentation connection is unavailable in this browser. Open Audience window and use the browser or device casting menu.');return;}
    if(castConnection?.state==='connected'){castStatus('A display is already connected.');return;}
    const token=++castEpoch;el('cast-start').disabled=true;
    try{
      const request=new PresentationRequest(new URL('./audience.html',location.href).href);
      const connection=await request.start();
      if(token!==castEpoch||!dialog.open){connection.terminate();return;}
      castConnection=connection;el('cast-stop').disabled=false;
      const ready=()=>{if(castConnection!==connection)return;castStatus('Display connected. Only the current slide is sent.');sendAudience();};
      const ended=()=>{if(castConnection!==connection)return;castConnection=null;el('cast-stop').disabled=true;el('cast-start').disabled=false;castStatus('Display disconnected.');};
      connection.addEventListener('connect',ready);connection.addEventListener('close',ended);connection.addEventListener('terminate',ended);
      connection.addEventListener('message',event=>{if(event.data==='lumina-audience-ready')ready();});
      if(connection.state==='connected')ready();else castStatus('Connecting to display…');
    }catch(e){if(token===castEpoch)castStatus('No display connected. Use the Audience window or system casting menu.');}
    finally{if(token===castEpoch&&!castConnection)el('cast-start').disabled=false;}
  };
  function stopCast(){++castEpoch;const connection=castConnection;castConnection=null;if(connection){try{connection.terminate();}catch{}}el('cast-stop').disabled=true;el('cast-start').disabled=false;}
  el('cast-stop').onclick=()=>{stopCast();castStatus('Display disconnected.');};
  function closePeer(){if(peer)peer.close();peer=null;el('peer-offer-text').value='';el('peer-answer-text').value='';}
  el('peer-offer').onclick=async()=>{closePeer();try{peer=LuminaPeer.create(s=>{castStatus('Browser receiver: '+s);if(s==='connected')sendAudience();},()=>{});el('peer-offer-text').value=await peer.offer();castStatus('Copy the offer to the receiver.');}catch(e){castStatus(e.message);closePeer();}};
  el('peer-connect').onclick=async()=>{try{if(!peer)throw Error('Create an offer first.');await peer.connect(el('peer-answer-text').value.trim());castStatus('Connecting browser receiver…');}catch(e){castStatus(e.message);}};
  el('peer-close').onclick=()=>{closePeer();castStatus('Browser receiver disconnected.');};
  function pointerAt(x,y){const p=el('show-slide');let dot=p.querySelector('.cast-pointer');if(!dot){dot=document.createElement('span');dot.className='cast-pointer';p.append(dot);}dot.hidden=x===null;if(x!==null){dot.style.left=x+'%';dot.style.top=y+'%';}sendPayload(JSON.stringify({type:'lumina-pointer-v1',x,y}));}
  el('pointer-toggle').onclick=()=>{pointerOn=!pointerOn;el('pointer-toggle').setAttribute('aria-pressed',String(pointerOn));if(!pointerOn)pointerAt(null,null);};
  el('show-slide').addEventListener('pointermove',e=>{if(!pointerOn||Date.now()-pointerLast<80)return;pointerLast=Date.now();const r=e.currentTarget.getBoundingClientRect();pointerAt(Math.max(0,Math.min(100,100*(e.clientX-r.left)/r.width)),Math.max(0,Math.min(100,100*(e.clientY-r.top)/r.height)));});
  el('show-slide').addEventListener('pointerleave',()=>{if(pointerOn)pointerAt(null,null);});
  function tickPresenter(){const s=Math.floor((Date.now()-presentationStarted)/1000);el('present-timer').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
  dialog.addEventListener('close',()=>{clearInterval(presentationTimer);stopCast();closePeer();pointerOn=false;el('pointer-toggle').setAttribute('aria-pressed','false');if(audienceWindow&&!audienceWindow.closed)audienceWindow.close();audienceWindow=null;castStatus('');});
  function showSlide(index) {
    if (index < 0 || index >= deck.slides.length) return;
    presenting = index;
    paint(el('show-slide'), deck.slides[index], true);
    el('counter').textContent = (index + 1) + ' / ' + deck.slides.length;
    el('previous').disabled = index === 0;
    el('next').disabled = index === deck.slides.length - 1;
    el('present-notes').textContent = deck.slides[index].notes || 'No notes for this slide.';
    sendAudience();
  }
  el('present').onclick = () => {
    el('present-notes').hidden = true;
    el('toggle-notes').setAttribute('aria-expanded', 'false');
    dialog.showModal();
    presentationStarted=Date.now();tickPresenter();clearInterval(presentationTimer);presentationTimer=setInterval(tickPresenter,1000);
    showSlide(active);
    el('exit').focus();
  };
  el('previous').onclick = () => showSlide(presenting - 1);
  el('next').onclick = () => showSlide(presenting + 1);
  el('exit').onclick = () => dialog.close();
  el('toggle-notes').onclick = () => {
    const notes = el('present-notes');
    notes.hidden = !notes.hidden;
    el('toggle-notes').setAttribute('aria-expanded', String(!notes.hidden));
  };
  dialog.addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') showSlide(0);
    else if (event.key === 'End') showSlide(deck.slides.length - 1);
    else showSlide(presenting + (['ArrowRight', 'PageDown'].includes(event.key) ? 1 : -1));
  });

  function download(bytes, type, extension) {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const link = document.createElement('a');
    const name = deck.title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 80);
    link.href = url;
    link.download = (name || 'presentation') + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  el('backup').onclick = () => download(JSON.stringify(deck), 'application/json', '.lumina-slides.json');
  el('restore').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 30000000) throw new Error('Editable copies must be under 30 MB.');
      const restored = normalizeDeck(JSON.parse(await file.text()));
      if (!window.confirm('Replace the open presentation with this copy?')) return;
      deck = restored;
      active = 0;
      save();
      render();
    } catch (error) {
      el('save-status').textContent = 'Could not open the copy. ' + error.message;
    } finally {
      event.target.value = '';
    }
  });
  el('export').onclick = async () => {
    const button = el('export');
    button.disabled = true;
    el('save-status').textContent = 'Creating PowerPoint…';
    try {
      const snapshot = normalizeDeck(deck);
      const bytes = await exportDeck(snapshot, window.PptxGenJS, window.JSZip);
      download(bytes, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx');
      el('save-status').textContent = 'PowerPoint file ready.';
    } catch (error) {
      el('save-status').textContent = 'Could not export PowerPoint. ' + error.message;
    } finally {
      button.disabled = false;
    }
  };

  const freeform = setupCanvasEditor({
    getSlide: () => deck.slides[active],
    getColors: () => themes[deck.slides[active].theme],
    save,
    draw: () => paint(el('canvas'), deck.slides[active]),
    report: message => { el('save-status').textContent = message; }
  });

  el('add-research-chart').onclick = () => openResearchChart(({ title, description, png }) => {
    const slide = deck.slides[active];
    const object = canvasModel.normalizeObject({ kind: 'image', image: png, text: description, x: 10, y: 9, w: 80, h: 82 });
    if (!object.image) throw new Error('The chart image is too large.');
    if (slide.layout === 'freeform') {
      if (slide.objects.length >= 40) throw new Error('This slide already contains 40 objects.');
      slide.objects.push(object);
      save();
      render();
      freeform.select(slide.objects.length - 1);
    } else {
      if (deck.slides.length >= 150) throw new Error('This deck already contains 150 slides.');
      insert({ ...newSlide(), title, theme: slide.theme, layout: 'freeform', objects: [object] });
    }
  });

  el('pptx-import').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const button = event.target;
    button.disabled = true;
    el('save-status').textContent = 'Importing PowerPoint…';
    try {
      const imported = await OfficeImport.powerpoint(file, window.JSZip, DOMParser);
      const title = file.name.replace(/\.pptx$/i, '');
      const newDeck = normalizeDeck({ title, slides:imported });
      const id = crypto.randomUUID();
      localStorage.setItem(LuminaLibrary.deckKey(id), JSON.stringify({ ...newDeck, updatedAt:Date.now() }));
      location.href = './slides.html?deck=' + encodeURIComponent(id);
    } catch (error) {
      el('save-status').textContent = 'Could not import PowerPoint. ' + error.message;
    } finally { button.disabled = false; }
  });

  function hubURL(value,source=false){const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password)throw new Error('Use a valid HTTPS address.');if(source&&!['slideshare.net','www.slideshare.net'].includes(u.hostname))throw new Error('Enter a SlideShare presentation URL.');return u.href;}
  function hubAction(fn){try{fn();el('hubStatus').textContent='';}catch(e){el('hubStatus').textContent=e.message;}}
  el('hubFind').onclick=()=>hubAction(()=>{const q=el('hubSearch').value.trim();if(!q)throw new Error('Enter a topic.');window.open('https://www.slideshare.net/search?q='+encodeURIComponent(q),'_blank','noopener,noreferrer');});
  el('hubOpen').onclick=()=>hubAction(()=>window.open(hubURL(el('hubSource').value,true),'_blank','noopener,noreferrer'));
  el('hubDownload').onclick=()=>hubAction(()=>{hubURL(el('hubSource').value,true);const target=hubURL(el('hubDownloader').value);if(confirm('Open this external downloader? Use only permitted downloads.'))window.open(target,'_blank','noopener,noreferrer');});
  el('hubCite').onclick=()=>hubAction(()=>{const source=hubURL(el('hubSource').value,true),credit=el('hubCredit').value.trim()||'SlideShare reference';const slide=deck.slides[active];const note=[slide.notes,credit+' — '+source+' (accessed '+new Date().toISOString().slice(0,10)+')'].filter(Boolean).join('\n');if(note.length>5000)throw new Error('Slide notes exceed the length limit.');slide.notes=note;save();render();});
  el('hubPptx').onclick=()=>el('pptx-import').click();
  async function initialize() {
    if (versionId) {
      try {
        const version = await LuminaLibrary.get(versionId);
        if (version?.fileType !== 'slide') throw new Error('Missing version');
        deck = normalizeDeck(version.value);
        deck.title = (deck.title || 'Presentation').slice(0, 80) + ' (version copy)';
        history.replaceState(null, '', './slides.html?deck=' + encodeURIComponent(deckId));
        save();
      } catch {
        el('save-status').textContent = 'Could not open that version.';
      }
    } else if (deckId !== 'original' && message === 'Stored in this browser') {
      try { if (!localStorage.getItem(storageKey)) save(); } catch {}
    }
    lastHistory=historySnapshot();historyButtons();
    render();
  }

  el('save-status').textContent = message;
  initialize();
}
