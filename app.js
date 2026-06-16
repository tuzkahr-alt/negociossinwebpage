let allResults = [], filtered = [], currentView = 'cards';
let map, service, geocoder;

const CATEGORY_MAP = {
  todos: ['restaurant','cafe','bakery','bar','store','clothing_store','electronics_store','hardware_store','furniture_store','hair_care','beauty_salon','spa','car_repair','car_wash','gym','lodging','supermarket','grocery_or_supermarket','pharmacy','doctor','dentist','lawyer','accounting'],
  restaurant: ['restaurant','cafe','bakery','bar'],
  store: ['store','clothing_store','electronics_store','hardware_store','furniture_store','shoe_store','florist','pet_store'],
  hair_care: ['hair_care','beauty_salon','spa'],
  car_repair: ['car_repair','car_wash'],
  gym: ['gym'],
  lodging: ['lodging'],
  pharmacy: ['pharmacy','doctor','hospital'],
  dentist: ['dentist'],
  lawyer: ['lawyer','accounting','real_estate_agency']
};

const CAT_LABEL = {
  restaurant:'Restaurante', cafe:'Café', bakery:'Panadería', bar:'Bar',
  store:'Tienda', clothing_store:'Ropa', electronics_store:'Electrónica',
  hardware_store:'Ferretería', furniture_store:'Mueblería', shoe_store:'Zapatería',
  florist:'Florería', pet_store:'Mascotas', hair_care:'Peluquería',
  beauty_salon:'Estética', spa:'Spa', car_repair:'Taller Mecánico',
  car_wash:'Lavado Auto', gym:'Gimnasio', lodging:'Hospedaje',
  supermarket:'Supermercado', grocery_or_supermarket:'Almacén',
  pharmacy:'Farmacia', doctor:'Médico', hospital:'Hospital',
  dentist:'Dentista', lawyer:'Abogado', accounting:'Contabilidad',
  real_estate_agency:'Inmobiliaria'
};

function catStyle(type) {
  if (['restaurant','cafe','bakery','bar'].includes(type)) return { badge:'cat-restaurant', stripe:'stripe-restaurant' };
  if (['store','clothing_store','electronics_store','hardware_store','furniture_store','shoe_store'].includes(type)) return { badge:'cat-store', stripe:'stripe-store' };
  if (['hair_care','beauty_salon','spa'].includes(type)) return { badge:'cat-hair', stripe:'stripe-hair' };
  if (['car_repair','car_wash'].includes(type)) return { badge:'cat-auto', stripe:'stripe-auto' };
  if (['gym'].includes(type)) return { badge:'cat-gym', stripe:'stripe-gym' };
  if (['lodging'].includes(type)) return { badge:'cat-lodge', stripe:'stripe-lodge' };
  if (['pharmacy','doctor','hospital','dentist'].includes(type)) return { badge:'cat-health', stripe:'stripe-health' };
  return { badge:'cat-default', stripe:'stripe-default' };
}

window.onload = () => {
  const k = localStorage.getItem('gk');
  if (k) document.getElementById('apiKey').value = k;
};

function saveKey() {
  const k = document.getElementById('apiKey').value.trim();
  if (!k) { alert('Ingresa una API Key válida (AIza...)'); return; }
  localStorage.setItem('gk', k);
  const btn = document.querySelector('.btn-save');
  btn.textContent = '✓ OK';
  setTimeout(() => btn.textContent = 'Guardar', 1500);
}

function loadMaps(key) {
  return new Promise((res, rej) => {
    if (window.google?.maps) { res(); return; }
    window.__mc = res;
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&libraries=places&callback=__mc`;
    s.onerror = () => rej(new Error('Error al cargar Google Maps. Verifica tu API Key.'));
    document.head.appendChild(s);
  });
}

async function startSearch() {
  const key = document.getElementById('apiKey').value.trim() || localStorage.getItem('gk');
  if (!key) { alert('Primero ingresa tu API Key de Google Maps en el panel izquierdo.'); return; }
  const city = document.getElementById('city').value.trim();
  if (!city) { alert('Escribe una ciudad o zona para buscar.'); return; }

  const catKey = document.getElementById('category').value;
  const radius = +document.getElementById('radius').value;
  const types = CATEGORY_MAP[catKey] || CATEGORY_MAP.todos;

  allResults = []; filtered = [];
  updateStats(); clearViews();
  document.getElementById('emptyState').classList.add('hidden');
  document.getElementById('exportBtn').disabled = true;
  document.getElementById('searchBtn').disabled = true;
  status(`Localizando ${city}...`);

  try {
    await loadMaps(key);
    const loc = await geocode(city);
    const div = document.createElement('div');
    document.body.appendChild(div);
    map = new google.maps.Map(div, { center: loc, zoom: 14 });
    service = new google.maps.places.PlacesService(map);

    const seen = new Set();
    for (let i = 0; i < types.length; i++) {
      status(`Buscando: ${CAT_LABEL[types[i]] || types[i]} (${i+1}/${types.length})`);
      const res = await nearbySearch(loc, radius, types[i]);
      for (const p of res) {
        if (!seen.has(p.place_id) && !p.website) {
          seen.add(p.place_id);
          allResults.push(p);
          addCard(p);
          addRow(p);
          updateStats();
        }
      }
      await wait(200);
    }

    clearStatus();
    document.getElementById('searchBtn').disabled = false;
    document.getElementById('exportBtn').disabled = allResults.length === 0;
    filtered = [...allResults];
    applySort();

    if (allResults.length === 0) {
      document.getElementById('emptyState').classList.remove('hidden');
      document.getElementById('emptyState').querySelector('h2').textContent = 'Sin resultados en esta área';
      document.getElementById('emptyState').querySelector('p').textContent = 'Prueba con un radio mayor o una categoría diferente.';
    }
  } catch(e) {
    clearStatus();
    document.getElementById('searchBtn').disabled = false;
    alert('Error: ' + e.message);
  }
}

function geocode(city) {
  return new Promise((res, rej) => {
    geocoder = new google.maps.Geocoder();
    geocoder.geocode({ address: city }, (r, s) => {
      if (s === 'OK') res(r[0].geometry.location);
      else rej(new Error(`No se encontró "${city}"`));
    });
  });
}

function nearbySearch(loc, radius, type) {
  return new Promise(res => {
    const all = [];
    function go(token) {
      const req = { location: loc, radius, type, ...(token ? { pageToken: token } : {}) };
      service.nearbySearch(req, (results, status, pag) => {
        if (status === google.maps.places.PlacesServiceStatus.OK && results) {
          all.push(...results);
          if (pag?.hasNextPage && all.length < 60)
            setTimeout(() => pag.nextPage(), 300);
          else res(all.map(p => fmt(p, type)));
        } else res([]);
      });
    }
    go(null);
  });
}

function fmt(p, type) {
  const st = catStyle(type);
  return {
    place_id: p.place_id,
    name: p.name,
    address: p.vicinity || '—',
    phone: p.formatted_phone_number || null,
    website: p.website || null,
    rating: p.rating || null,
    reviews: p.user_ratings_total || 0,
    type,
    label: CAT_LABEL[type] || type,
    badgeClass: st.badge,
    stripeClass: st.stripe,
    maps_url: `https://www.google.com/maps/place/?q=place_id:${p.place_id}`,
    open_now: p.opening_hours?.open_now
  };
}

function addCard(p) {
  const g = document.getElementById('gridArea');
  g.classList.remove('hidden');
  const stars = p.rating ? renderStars(p.rating) : null;
  const el = document.createElement('div');
  el.className = 'biz-card';
  el.dataset.id = p.place_id;
  el.innerHTML = `
    <div class="card-stripe ${p.stripeClass}"></div>
    <div class="card-body">
      <div class="card-top">
        <div class="card-name">${esc(p.name)}</div>
        <span class="cat-badge ${p.badgeClass}">${esc(p.label)}</span>
      </div>
      <div class="card-addr"><i class="ti ti-map-pin" style="font-size:12px;color:#9490b0"></i>${esc(p.address)}</div>
      ${stars ? `<div class="card-rating"><span class="stars" style="color:#f59e0b">${stars}</span><span class="rating-val">${p.rating.toFixed(1)}</span><span class="review-ct">(${p.reviews.toLocaleString()})</span></div>` : ''}
    </div>
    <div class="card-foot">
      ${p.phone
        ? `<a class="btn-call" href="tel:${p.phone}"><i class="ti ti-phone" style="font-size:14px"></i>${esc(p.phone)}</a>`
        : `<span class="no-phone"><i class="ti ti-phone-off" style="font-size:12px"></i> Sin teléfono</span>`}
      <a class="btn-maps" href="${p.maps_url}" target="_blank"><i class="ti ti-map" style="font-size:13px"></i> Maps</a>
      <button class="btn-info" onclick="showModal('${p.place_id}')" title="Ver detalle"><i class="ti ti-dots"></i></button>
    </div>
  `;
  g.appendChild(el);
}

function addRow(p) {
  const body = document.getElementById('listBody');
  const tr = document.createElement('tr');
  tr.dataset.id = p.place_id;
  tr.innerHTML = `
    <td>${esc(p.name)}</td>
    <td><span class="cat-badge ${p.badgeClass}">${esc(p.label)}</span></td>
    <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.address)}</td>
    <td>${p.phone ? `<a href="tel:${p.phone}" style="color:#10b981;font-weight:600;text-decoration:none">${esc(p.phone)}</a>` : '<span style="color:#9490b0">—</span>'}</td>
    <td>${p.rating ? `<span style="font-weight:600">${p.rating.toFixed(1)}</span> <span style="color:#f59e0b;font-size:11px">★</span>` : '—'}</td>
    <td><a class="btn-maps" href="${p.maps_url}" target="_blank" style="font-size:11px;padding:5px 8px"><i class="ti ti-external-link" style="font-size:12px"></i> Ver</a></td>
  `;
  body.appendChild(tr);
}

function renderStars(r) {
  const full = Math.round(r);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}

function rebuildViews() {
  document.getElementById('gridArea').innerHTML = '';
  document.getElementById('listBody').innerHTML = '';
  if (filtered.length > 0) {
    document.getElementById('gridArea').classList.remove('hidden');
  }
  filtered.forEach(p => { addCard(p); addRow(p); });
  updateStats();
}

function filterResults() {
  const q = document.getElementById('filterInput').value.toLowerCase();
  filtered = allResults.filter(p =>
    p.name.toLowerCase().includes(q) ||
    p.address.toLowerCase().includes(q) ||
    p.label.toLowerCase().includes(q) ||
    (p.phone && p.phone.includes(q))
  );
  applySort();
}

function applySort() {
  const by = document.getElementById('sortSelect').value;
  filtered.sort((a, b) => {
    if (by === 'rating') return (b.rating || 0) - (a.rating || 0);
    if (by === 'reviews') return b.reviews - a.reviews;
    return a.name.localeCompare(b.name, 'es');
  });
  rebuildViews();
}

function setView(v) {
  currentView = v;
  document.getElementById('vCards').classList.toggle('on', v === 'cards');
  document.getElementById('vList').classList.toggle('on', v === 'list');
  document.getElementById('gridArea').classList.toggle('hidden', v !== 'cards');
  document.getElementById('listArea').classList.toggle('hidden', v !== 'list');
}

function showModal(id) {
  const p = allResults.find(r => r.place_id === id);
  if (!p) return;
  document.getElementById('mStripe').className = `modal-stripe ${p.stripeClass}`;
  const stars = p.rating ? renderStars(p.rating) : null;
  document.getElementById('modalContent').innerHTML = `
    <div class="modal-top">
      <div style="padding-right:30px">
        <div class="modal-name">${esc(p.name)}</div>
        <span class="cat-badge ${p.badgeClass}" style="display:inline-block;margin-top:6px">${esc(p.label)}</span>
      </div>
    </div>
    <div class="modal-body">
      <div>
        <div class="modal-row">
          <span class="lbl"><i class="ti ti-map-pin" style="font-size:15px"></i> Dirección</span>
          <span class="val">${esc(p.address)}</span>
        </div>
        <div class="modal-row">
          <span class="lbl"><i class="ti ti-phone" style="font-size:15px"></i> Teléfono</span>
          <span class="val" style="color:${p.phone ? '#10b981' : '#9490b0'}">${p.phone ? esc(p.phone) : 'No registrado'}</span>
        </div>
        ${p.rating ? `
        <div class="modal-row">
          <span class="lbl"><i class="ti ti-star" style="font-size:15px"></i> Rating</span>
          <span class="val"><span style="color:#f59e0b">${renderStars(p.rating)}</span> ${p.rating.toFixed(1)} <span style="font-weight:400;color:#9490b0">(${p.reviews.toLocaleString()} reseñas)</span></span>
        </div>` : ''}
        ${p.open_now !== undefined && p.open_now !== null ? `
        <div class="modal-row">
          <span class="lbl"><i class="ti ti-clock" style="font-size:15px"></i> Estado</span>
          <span class="val" style="color:${p.open_now ? '#10b981' : '#ef4444'}">${p.open_now ? '● Abierto ahora' : '● Cerrado ahora'}</span>
        </div>` : ''}
        <div class="modal-row">
          <span class="lbl"><i class="ti ti-world-off" style="font-size:15px"></i> Sitio web</span>
          <span class="val" style="color:#ef4444">Sin sitio web</span>
        </div>
      </div>
      <div class="modal-tip">
        💡 <strong>Oportunidad detectada:</strong> Este negocio no tiene presencia web. Puedes ofrecerles sitio web, redes sociales o marketing digital.
      </div>
      <div class="modal-cta">
        ${p.phone ? `<a href="tel:${p.phone}" class="btn-call" style="border-radius:8px">${esc(p.phone)}</a>` : ''}
        <a href="${p.maps_url}" target="_blank" class="btn-maps" style="border-radius:8px;flex:1">
          <i class="ti ti-map" style="font-size:14px"></i> Ver en Google Maps
        </a>
      </div>
    </div>
  `;
  document.getElementById('modal').classList.remove('hidden');
}

function maybeClose(e) {
  if (e.target === document.getElementById('modal')) closeModal();
}
function closeModal() {
  document.getElementById('modal').classList.add('hidden');
}

function exportExcel() {
  const rows = [['Nombre','Categoría','Dirección','Teléfono','Rating','Reseñas','Google Maps','Sitio Web']];
  filtered.forEach(p => rows.push([p.name, p.label, p.address, p.phone||'', p.rating||'', p.reviews, p.maps_url, 'Sin sitio web']));
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [25,15,35,16,8,10,50,14].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Oportunidades');
  XLSX.writeFile(wb, `oportunidades_${document.getElementById('city').value.replace(/[^a-z0-9]/gi,'_')}_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function updateStats() {
  document.getElementById('totalFound').textContent = allResults.length;
  document.getElementById('totalWithPhone').textContent = allResults.filter(r => r.phone).length;
  document.getElementById('totalRated').textContent = allResults.filter(r => r.rating).length;
}

function status(msg) {
  document.getElementById('statusMsg').textContent = msg;
  document.getElementById('statusBar').classList.remove('hidden');
}
function clearStatus() {
  document.getElementById('statusBar').classList.add('hidden');
}
function clearViews() {
  document.getElementById('gridArea').innerHTML = '';
  document.getElementById('listBody').innerHTML = '';
}

function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
