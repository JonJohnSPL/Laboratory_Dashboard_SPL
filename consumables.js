const CONSUMABLES_LEGACY_STORAGE_KEY = 'lab-consumables-gas-supply';
const CONSUMABLES_STORAGE_KEY = 'lab-consumables-v2';
const DEFAULT_PAGE_CONFIG = {
  category:'Gas Supply',
  isGas:true,
  seedDefaults:true,
  itemNoun:'Gas',
  itemNounLower:'gas',
  itemNounPlural:'Gas Types',
  itemNounPluralLower:'gas types',
  inventoryTitle:'Gas Supply',
  vendorDefault:'AirGas',
  unitDefault:'Cylinder',
  packageLabel:'Cylinder Size',
  packagePlaceholder:'e.g. 300, 200, T',
  itemNameLabel:'Gas Name',
  itemNamePlaceholder:'Helium',
  iconLabel:'Icon Label',
  activeLabel:'Active gas type',
  notesPlaceholder:'Optional storage, purchasing, or instrument notes',
  searchPlaceholder:'Search gas, vendor, notes...',
  addButtonLabel:'+ Add Gas',
  modalAddTitle:'Add Gas',
  modalEditTitle:'Edit Gas',
  noSelectionTitle:'No Gas Selected',
  noSelectionText:'Add a gas type or choose one from the list to review stock counts, reorder rules, and recent activity.',
  emptyTableText:'No gas supply rows match the current filter.',
  emptyInventoryText:'Add a gas type to begin tracking AirGas cylinder inventory.',
  unknownItemLabel:'Unknown gas',
  detailNoNotesText:'No notes saved for this gas type.',
  countLabels:{ new:'New', inUse:'In Use', empty:'Empty' },
  countUnitNote:'tally',
  reorderRuleText:(item) => `Needs order when unopened backup cylinders are ${esc(item.reorderPoint)} or fewer.`,
  actionLabels:{ receive:'Receive Stock', start:'Start Cylinder', empty:'Mark Empty', return:'Return Empty', adjust:'Adjust Counts' },
  receiveOrderNote:(order) => `Received order for ${order.quantity} cylinder(s).`
};
const pageConfig = Object.assign({}, DEFAULT_PAGE_CONFIG, window.CONSUMABLES_PAGE_CONFIG || {});
pageConfig.countLabels = Object.assign({}, DEFAULT_PAGE_CONFIG.countLabels, pageConfig.countLabels || {});
pageConfig.actionLabels = Object.assign({}, DEFAULT_PAGE_CONFIG.actionLabels, pageConfig.actionLabels || {});
const PAGE_CATEGORY = String(pageConfig.category || 'Gas Supply').trim() || 'Gas Supply';
const IS_GAS_CATEGORY = pageConfig.isGas !== false;
const AUTO_REFRESH_MS = 15000;
const DEFAULT_ITEMS = [
  { itemKey:'HELIUM', itemName:'Helium', category:'Gas Supply', gasSymbol:'He', gasFormula:'He', gasCode:'HE' },
  { itemKey:'ARGON', itemName:'Argon', category:'Gas Supply', gasSymbol:'Ar', gasFormula:'Ar', gasCode:'AR' },
  { itemKey:'AIR', itemName:'Air', category:'Gas Supply', gasSymbol:'Air', gasFormula:'Air', gasCode:'AI', gasSubtitle:'Compressed' },
  { itemKey:'HYDROGEN', itemName:'Hydrogen', category:'Gas Supply', gasSymbol:'H2', gasFormula:'H<sub>2</sub>', gasCode:'HY' },
  { itemKey:'NITROGEN', itemName:'Nitrogen', category:'Gas Supply', gasSymbol:'N2', gasFormula:'N<sub>2</sub>', gasCode:'NI' }
];
const OPEN_ORDER_STATUSES = ['Needed', 'Ordered'];

let state = {
  items: [],
  counts: [],
  orders: [],
  activity: []
};
let currentFilter = 'all';
let currentView = 'inventory';
let searchTerm = '';
let selectedItemId = null;
let editItemId = '';
let countModalState = { itemId:'', action:'' };
let editOrderId = '';
let itemIconLabelEdited = false;
let autoRefreshTimer = null;
let autoRefreshInFlight = false;
let saveInFlight = false;
let hideSaveStatusTimer = null;
let lastLoadedSnapshot = '';

(function tickClock(){
  const now = new Date();
  const clockNode = document.getElementById('clock');
  const dateNode = document.getElementById('datedisp');
  if(clockNode){
    clockNode.textContent = now.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
  }
  if(dateNode){
    dateNode.textContent = now.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', year:'numeric' });
  }
  setTimeout(tickClock, 1000);
})();

function uid(prefix = 'cons'){
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function esc(value){
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[ch]));
}

function todayISO(){
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function parseDate(value){
  if(!value) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fmtDate(value){
  const date = parseDate(value);
  return date ? date.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' }) : 'Not set';
}

function fmtDateTime(value){
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-US', { month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' })
    : 'Not set';
}

function normalizeKey(value){
  const fallbackPrefix = IS_GAS_CATEGORY ? 'GAS' : 'ITEM';
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || `${fallbackPrefix}_${Date.now()}`;
}

function categoryKey(value = PAGE_CATEGORY){
  return normalizeKey(value) || 'CONSUMABLE';
}

function buildItemKey(name){
  const base = normalizeKey(name);
  return IS_GAS_CATEGORY ? base : `${categoryKey()}_${base}`;
}

function normalizeCategory(value){
  return String(value || PAGE_CATEGORY).trim() || PAGE_CATEGORY;
}

function matchesPageCategory(item){
  return normalizeCategory(item?.category).toLowerCase() === PAGE_CATEGORY.toLowerCase();
}

function gasIconAbbreviation(value){
  const letters = String(value || '').match(/[A-Za-z0-9]/g) || [];
  const raw = letters.slice(0, 2).join('');
  if(!raw) return 'Ga';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function gasIconCode(value){
  return gasIconAbbreviation(value).toUpperCase();
}

function toCount(value){
  return Math.max(0, Math.trunc(Number(value || 0)));
}

function toPositiveCount(value, fallback = 1){
  const parsed = Math.trunc(Number(value || fallback));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function isRemoteMode(){
  return !!(window.appAuth && typeof window.appAuth.getMode === 'function' && window.appAuth.getMode() === 'remote');
}

function showSaveStatus(status, message){
  const indicator = document.getElementById('save-indicator');
  if(!indicator) return;
  clearTimeout(hideSaveStatusTimer);
  indicator.style.visibility = 'visible';
  indicator.className = `save-indicator ${status}`;
  indicator.textContent = message;
}

function hideSaveStatusSoon(delay = 2200){
  clearTimeout(hideSaveStatusTimer);
  hideSaveStatusTimer = setTimeout(() => {
    const indicator = document.getElementById('save-indicator');
    if(indicator) indicator.style.visibility = 'hidden';
  }, delay);
}

function setLastUpdateText(message){
  const node = document.getElementById('last-update');
  if(node) node.textContent = message;
}

function createDefaultItem(source, index = 0){
  const icon = getGasIconMeta(source.itemKey || source.item_key || source.itemName || source.item_name || '');
  return {
    id: source.id || uid('item'),
    itemKey: normalizeKey(source.itemKey || source.item_key || source.itemName || source.item_name || `GAS_${index + 1}`),
    itemName: String(source.itemName || source.item_name || source.itemKey || source.item_key || '').trim(),
    category: normalizeCategory(source.category),
    vendorName: String(source.vendorName || source.vendor_name || pageConfig.vendorDefault || '').trim() || pageConfig.vendorDefault || '',
    vendorPartNumber: String(source.vendorPartNumber || source.vendor_part_number || '').trim(),
    url: String(source.url || '').trim(),
    barcode: String(source.barcode || '').trim(),
    imageData: String(source.imageData || source.image_data || ''),
    cylinderSize: String(source.cylinderSize || source.cylinder_size || '').trim(),
    unitName: String(source.unitName || source.unit_name || pageConfig.unitDefault || 'Each').trim() || pageConfig.unitDefault || 'Each',
    reorderPoint: toCount(source.reorderPoint ?? source.reorder_point ?? 2),
    gasSymbol: String(source.gasSymbol || source.gas_symbol || icon.symbol || '').trim(),
    gasFormula: String(source.gasFormula || source.gas_formula || icon.formula || '').trim(),
    gasCode: String(source.gasCode || source.gas_code || icon.code || '').trim(),
    gasSubtitle: String(source.gasSubtitle || source.gas_subtitle || icon.subtitle || '').trim(),
    isActive: source.isActive ?? source.is_active ?? true,
    notes: String(source.notes || ''),
    createdAt: source.createdAt || source.created_at || '',
    updatedAt: source.updatedAt || source.updated_at || ''
  };
}

function normalizeItem(source, index = 0){
  const item = createDefaultItem(source || {}, index);
  item.itemName = item.itemName || item.itemKey;
  item.category = normalizeCategory(item.category);
  if(IS_GAS_CATEGORY){
    const icon = getGasIconMeta(item.itemKey || item.itemName);
    const defaultSymbol = icon.symbol || gasIconAbbreviation(item.itemName || item.itemKey);
    const defaultFormula = icon.formula || defaultSymbol;
    const defaultCode = icon.code || gasIconCode(item.itemName || item.itemKey);
    const fullNameWasSavedAsIcon = !icon.symbol && item.itemName && (
      item.gasSymbol.toLowerCase() === item.itemName.toLowerCase()
      || item.gasFormula.toLowerCase() === item.itemName.toLowerCase()
    );
    item.gasSymbol = fullNameWasSavedAsIcon ? defaultSymbol : (item.gasSymbol || defaultSymbol);
    item.gasFormula = fullNameWasSavedAsIcon ? defaultFormula : (item.gasFormula || defaultFormula);
    item.gasCode = item.gasCode || defaultCode;
    item.gasSubtitle = item.gasSubtitle || icon.subtitle || item.itemName;
  }
  item.isActive = item.isActive !== false && item.isActive !== 'false';
  return item;
}

function getGasIconMeta(value){
  const key = normalizeKey(value);
  const map = {
    AIR: { symbol:'Air', formula:'Air', code:'AI', subtitle:'Compressed' },
    HELIUM: { symbol:'He', formula:'He', code:'HE', subtitle:'Helium' },
    NITROGEN: { symbol:'N2', formula:'N<sub>2</sub>', code:'NI', subtitle:'Nitrogen' },
    HYDROGEN: { symbol:'H2', formula:'H<sub>2</sub>', code:'HY', subtitle:'Hydrogen' },
    ARGON: { symbol:'Ar', formula:'Ar', code:'AR', subtitle:'Argon' }
  };
  return map[key] || {};
}

function normalizeCount(source){
  return {
    id: String(source?.id || uid('count')),
    itemId: String(source?.itemId || source?.item_id || ''),
    newCount: toCount(source?.newCount ?? source?.new_count),
    inUseCount: toCount(source?.inUseCount ?? source?.in_use_count),
    emptyCount: toCount(source?.emptyCount ?? source?.empty_count),
    updatedAt: source?.updatedAt || source?.updated_at || ''
  };
}

function normalizeOrder(source){
  const status = String(source?.orderStatus || source?.order_status || 'Needed');
  return {
    id: String(source?.id || uid('ord')),
    itemId: String(source?.itemId || source?.item_id || ''),
    quantity: toPositiveCount(source?.quantity, 1),
    orderStatus: ['Needed', 'Ordered', 'Received', 'Canceled'].includes(status) ? status : 'Needed',
    orderedOn: source?.orderedOn || source?.ordered_on || '',
    receivedOn: source?.receivedOn || source?.received_on || '',
    notes: String(source?.notes || ''),
    createdAt: source?.createdAt || source?.created_at || '',
    updatedAt: source?.updatedAt || source?.updated_at || ''
  };
}

function normalizeActivity(source){
  return {
    id: String(source?.id || uid('act')),
    itemId: String(source?.itemId || source?.item_id || ''),
    orderId: String(source?.orderId || source?.order_id || ''),
    activityType: String(source?.activityType || source?.activity_type || ''),
    quantityDelta: Number(source?.quantityDelta ?? source?.quantity_delta ?? 0),
    newBefore: toCount(source?.newBefore ?? source?.new_before),
    newAfter: toCount(source?.newAfter ?? source?.new_after),
    inUseBefore: toCount(source?.inUseBefore ?? source?.in_use_before),
    inUseAfter: toCount(source?.inUseAfter ?? source?.in_use_after),
    emptyBefore: toCount(source?.emptyBefore ?? source?.empty_before),
    emptyAfter: toCount(source?.emptyAfter ?? source?.empty_after),
    notes: String(source?.notes || ''),
    createdAt: source?.createdAt || source?.created_at || new Date().toISOString()
  };
}

function normalizePayload(payload, options = {}){
  const seededItems = DEFAULT_ITEMS.map((item, index) => createDefaultItem(item, index));
  const rawItems = Array.isArray(payload?.items) && payload.items.length
    ? payload.items
    : (pageConfig.seedDefaults === false ? [] : seededItems);
  let allItems = rawItems.map(normalizeItem);
  if(!options.includeAllCategories && pageConfig.seedDefaults !== false && !allItems.some(matchesPageCategory)){
    allItems = [...allItems, ...seededItems.map((item) => normalizeItem(item))];
  }
  allItems.sort((a, b) => a.itemName.localeCompare(b.itemName));
  const items = options.includeAllCategories ? allItems : allItems.filter(matchesPageCategory);
  const itemIds = new Set(items.map((item) => item.id));
  const counts = (Array.isArray(payload?.counts) ? payload.counts : [])
    .map(normalizeCount)
    .filter((count) => itemIds.has(count.itemId));
  items.forEach((item) => {
    if(!counts.some((count) => count.itemId === item.id)){
      counts.push({ id:uid('count'), itemId:item.id, newCount:0, inUseCount:0, emptyCount:0, updatedAt:'' });
    }
  });
  const orders = (Array.isArray(payload?.orders) ? payload.orders : [])
    .map(normalizeOrder)
    .filter((order) => itemIds.has(order.itemId));
  const activity = (Array.isArray(payload?.activity) ? payload.activity : [])
    .map(normalizeActivity)
    .filter((row) => itemIds.has(row.itemId))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { items, counts, orders, activity };
}

function readLocalPayload(){
  const raw = localStorage.getItem(CONSUMABLES_STORAGE_KEY) || localStorage.getItem(CONSUMABLES_LEGACY_STORAGE_KEY);
  return raw ? JSON.parse(raw) : {};
}

function serializeState(nextState = state){
  return JSON.stringify(nextState);
}

function snapshotState(nextState = state){
  return JSON.stringify({
    items: nextState.items,
    counts: nextState.counts,
    orders: nextState.orders,
    activity: nextState.activity.slice(0, 100)
  });
}

function getRepository(){
  return isRemoteMode() ? remoteRepository : localRepository;
}

const localRepository = {
  async list(){
    try {
      return normalizePayload(readLocalPayload());
    } catch {
      return normalizePayload({});
    }
  },

  async persist(nextState){
    localStorage.setItem(CONSUMABLES_STORAGE_KEY, serializeState(nextState));
  },

  async listAll(){
    try {
      return normalizePayload(readLocalPayload(), { includeAllCategories:true });
    } catch {
      return normalizePayload({}, { includeAllCategories:true });
    }
  },

  async saveItem(draft, existing){
    const now = new Date().toISOString();
    const fullState = await this.listAll();
    const item = normalizeItem({
      ...existing,
      ...draft,
      id: existing?.id || draft.id || uid('item'),
      createdAt: existing?.createdAt || now,
      updatedAt: now
    });
    const next = { ...fullState };
    next.items = existing ? next.items.map((row) => row.id === item.id ? item : row) : [...next.items, item];
    if(!next.counts.some((count) => count.itemId === item.id)){
      next.counts = [...next.counts, { id:uid('count'), itemId:item.id, newCount:0, inUseCount:0, emptyCount:0, updatedAt:now }];
    }
    state = normalizePayload(next);
    await this.persist(next);
    return item.id;
  },

  async saveCounts(itemId, nextCounts, activityDraft){
    const now = new Date().toISOString();
    const fullState = await this.listAll();
    const next = { ...fullState };
    const currentCount = next.counts.find((count) => count.itemId === itemId) || getCount(itemId);
    const count = { ...currentCount, ...nextCounts, updatedAt:now };
    next.counts = next.counts.some((row) => row.itemId === itemId)
      ? next.counts.map((row) => row.itemId === itemId ? count : row)
      : [...next.counts, count];
    if(activityDraft){
      next.activity = [normalizeActivity({ ...activityDraft, id:uid('act'), createdAt:now }), ...next.activity];
    }
    state = normalizePayload(next);
    await this.persist(next);
  },

  async saveOrder(draft, existing){
    const now = new Date().toISOString();
    const fullState = await this.listAll();
    const order = normalizeOrder({
      ...existing,
      ...draft,
      id: existing?.id || draft.id || uid('ord'),
      createdAt: existing?.createdAt || now,
      updatedAt: now
    });
    const next = { ...fullState };
    const orderItem = next.items.find((item) => item.id === order.itemId) || getItem(order.itemId);
    next.orders = existing ? next.orders.map((row) => row.id === order.id ? order : row) : [order, ...next.orders];
    next.activity = [normalizeActivity({
      id:uid('act'),
      itemId: order.itemId,
      orderId: order.id,
      activityType: existing ? 'order_updated' : 'order_created',
      notes: `${order.orderStatus} order for ${order.quantity} ${orderItem?.unitName || pageConfig.unitDefault || 'unit'}(s). ${order.notes || ''}`.trim(),
      createdAt:now
    }), ...next.activity];
    state = normalizePayload(next);
    await this.persist(next);
    return order.id;
  }
};

const remoteRepository = {
  async list(){
    const [items, counts, orders, activity] = await Promise.all([
      window.appAuth.requestJson(`/rest/v1/consumable_items?select=*&category=eq.${encodeURIComponent(PAGE_CATEGORY)}&order=item_name.asc`),
      window.appAuth.requestJson('/rest/v1/consumable_stock_counts?select=*'),
      window.appAuth.requestJson('/rest/v1/consumable_orders?select=*&order=created_at.desc'),
      window.appAuth.requestJson('/rest/v1/consumable_activity?select=*&order=created_at.desc&limit=200')
    ]);
    return normalizePayload({ items, counts, orders, activity });
  },

  async saveItem(draft, existing){
    const payload = {
      item_key: draft.itemKey,
      item_name: draft.itemName,
      category: draft.category || PAGE_CATEGORY,
      vendor_name: draft.vendorName,
      vendor_part_number: draft.vendorPartNumber,
      url: draft.url,
      barcode: draft.barcode,
      image_data: draft.imageData,
      cylinder_size: draft.cylinderSize,
      unit_name: draft.unitName,
      reorder_point: draft.reorderPoint,
      gas_symbol: draft.gasSymbol,
      gas_formula: draft.gasFormula,
      gas_code: draft.gasCode,
      gas_subtitle: draft.gasSubtitle,
      is_active: !!draft.isActive,
      notes: draft.notes
    };
    const url = existing?.id
      ? `/rest/v1/consumable_items?id=eq.${encodeURIComponent(existing.id)}&select=*`
      : '/rest/v1/consumable_items?select=*';
    const row = firstRow(await window.appAuth.requestJson(url, {
      method: existing?.id ? 'PATCH' : 'POST',
      headers:{ 'Content-Type':'application/json', 'Prefer':'return=representation' },
      body:JSON.stringify(payload)
    }));
    if(!row?.id){
      throw new Error(`Supabase did not return the saved ${pageConfig.itemNounLower}.`);
    }
    await ensureRemoteCount(row.id);
    return row.id;
  },

  async saveCounts(itemId, nextCounts, activityDraft){
    const existingCount = state.counts.find((count) => count.itemId === itemId);
    const payload = {
      item_id: itemId,
      new_count: nextCounts.newCount,
      in_use_count: nextCounts.inUseCount,
      empty_count: nextCounts.emptyCount
    };
    if(existingCount?.id){
      await window.appAuth.requestJson(`/rest/v1/consumable_stock_counts?id=eq.${encodeURIComponent(existingCount.id)}`, {
        method:'PATCH',
        headers:{ 'Content-Type':'application/json', 'Prefer':'return=minimal' },
        body:JSON.stringify(payload)
      });
    } else {
      await window.appAuth.requestJson('/rest/v1/consumable_stock_counts', {
        method:'POST',
        headers:{ 'Content-Type':'application/json', 'Prefer':'return=minimal' },
        body:JSON.stringify(payload)
      });
    }
    if(activityDraft){
      await insertRemoteActivity(activityDraft);
    }
  },

  async saveOrder(draft, existing){
    const payload = {
      item_id: draft.itemId,
      quantity: draft.quantity,
      order_status: draft.orderStatus,
      ordered_on: draft.orderedOn || null,
      received_on: draft.receivedOn || null,
      notes: draft.notes
    };
    const url = existing?.id
      ? `/rest/v1/consumable_orders?id=eq.${encodeURIComponent(existing.id)}&select=*`
      : '/rest/v1/consumable_orders?select=*';
    const row = firstRow(await window.appAuth.requestJson(url, {
      method: existing?.id ? 'PATCH' : 'POST',
      headers:{ 'Content-Type':'application/json', 'Prefer':'return=representation' },
      body:JSON.stringify(payload)
    }));
    if(!row?.id){
      throw new Error('Supabase did not return the saved order.');
    }
    await insertRemoteActivity({
      itemId: draft.itemId,
      orderId: row.id,
      activityType: existing ? 'order_updated' : 'order_created',
      notes: `${draft.orderStatus} order for ${draft.quantity} ${getItem(draft.itemId)?.unitName || pageConfig.unitDefault || 'unit'}(s). ${draft.notes || ''}`.trim()
    });
    return row.id;
  }
};

async function ensureRemoteCount(itemId){
  const rows = await window.appAuth.requestJson(`/rest/v1/consumable_stock_counts?item_id=eq.${encodeURIComponent(itemId)}&select=id`);
  if(Array.isArray(rows) && rows.length) return;
  await window.appAuth.requestJson('/rest/v1/consumable_stock_counts', {
    method:'POST',
    headers:{ 'Content-Type':'application/json', 'Prefer':'return=minimal' },
    body:JSON.stringify({ item_id:itemId, new_count:0, in_use_count:0, empty_count:0 })
  });
}

async function insertRemoteActivity(activityDraft){
  await window.appAuth.requestJson('/rest/v1/consumable_activity', {
    method:'POST',
    headers:{ 'Content-Type':'application/json', 'Prefer':'return=minimal' },
    body:JSON.stringify({
      item_id: activityDraft.itemId,
      order_id: activityDraft.orderId || null,
      activity_type: activityDraft.activityType,
      quantity_delta: Number(activityDraft.quantityDelta || 0),
      new_before: toCount(activityDraft.newBefore),
      new_after: toCount(activityDraft.newAfter),
      in_use_before: toCount(activityDraft.inUseBefore),
      in_use_after: toCount(activityDraft.inUseAfter),
      empty_before: toCount(activityDraft.emptyBefore),
      empty_after: toCount(activityDraft.emptyAfter),
      notes: activityDraft.notes || ''
    })
  });
}

function firstRow(payload){
  return Array.isArray(payload) ? payload[0] || null : payload;
}

function getItem(itemId){
  return state.items.find((item) => item.id === itemId) || null;
}

function getCount(itemId){
  return state.counts.find((count) => count.itemId === itemId) || {
    id:uid('count'),
    itemId,
    newCount:0,
    inUseCount:0,
    emptyCount:0,
    updatedAt:''
  };
}

function getOpenOrder(itemId){
  return state.orders
    .filter((order) => order.itemId === itemId && OPEN_ORDER_STATUSES.includes(order.orderStatus))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null;
}

function needsOrder(item){
  const count = getCount(item.id);
  return item.isActive !== false && count.newCount <= item.reorderPoint;
}

function getItemStatus(item){
  if(item.isActive === false) return 'Inactive';
  return needsOrder(item) ? 'Needs Order' : 'Stock OK';
}

function statusPill(label){
  const key = String(label || '').toLowerCase().replace(/\s+/g, '-');
  const cls = key === 'stock-ok' ? 'active'
    : key === 'needs-order' ? 'expired'
    : key === 'inactive' ? 'inactive'
    : key;
  return `<span class="status-pill ${esc(cls)}">${esc(label)}</span>`;
}

function orderStatusPill(status){
  return `<span class="status-pill ${esc(String(status || '').toLowerCase())}">${esc(status || 'Needed')}</span>`;
}

function setFilter(filter){
  currentFilter = filter;
  render();
}

function setView(view){
  currentView = view;
  document.querySelectorAll('.view-btn').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  document.querySelectorAll('.screen').forEach((screen) => screen.classList.remove('active'));
  const active = document.getElementById(`${view}-screen`);
  if(active) active.classList.add('active');
  render();
}

function updateSearch(value){
  searchTerm = String(value || '');
  const visible = getVisibleItems();
  if(!visible.some((item) => item.id === selectedItemId)){
    selectedItemId = visible[0]?.id || state.items[0]?.id || null;
  }
  render();
}

function selectItem(itemId){
  selectedItemId = itemId;
  renderTable();
  renderDetail();
}

function getVisibleItems(){
  const query = searchTerm.trim().toLowerCase();
  return state.items.filter((item) => {
    const openOrder = getOpenOrder(item.id);
    if(currentFilter === 'needsOrder' && !needsOrder(item)) return false;
    if(currentFilter === 'openOrders' && !openOrder) return false;
    if(currentFilter === 'inactive' && item.isActive !== false) return false;
    if(currentFilter !== 'inactive' && item.isActive === false) return false;
    if(!query) return true;
    return [
      item.itemName,
      item.itemKey,
      item.vendorName,
      item.vendorPartNumber,
      item.cylinderSize,
      item.unitName,
      item.notes,
      openOrder?.notes
    ].some((value) => String(value || '').toLowerCase().includes(query));
  });
}

function render(){
  renderFilterButtons();
  renderTable();
  renderDetail();
  renderOrders();
  renderActivity();
}

function renderFilterButtons(){
  document.querySelectorAll('.filter-btn').forEach((button) => {
    button.classList.toggle('active', button.dataset.filter === currentFilter);
  });
}

function renderTable(){
  const tbody = document.getElementById('items-tbody');
  if(!tbody) return;
  const visible = getVisibleItems();
  if(!visible.length){
    tbody.innerHTML = `
      <tr>
        <td colspan="10">
          <div class="empty-state">
            <div class="big">[]</div>
            ${esc(pageConfig.emptyTableText)}
          </div>
        </td>
      </tr>
    `;
    return;
  }
  tbody.innerHTML = visible.map((item) => {
    const count = getCount(item.id);
    const order = getOpenOrder(item.id);
    const openOrderCell = order
      ? `${orderStatusPill(order.orderStatus)}<div class="record-sub">${order.quantity} ${esc(item.unitName)}(s)</div>`
      : (needsOrder(item)
        ? `<button class="mini-btn warn" type="button" onclick="event.stopPropagation(); openOrderModal('', '${esc(item.id)}')">Create Order</button>`
        : '<span class="record-sub">None</span>');
    return `
      <tr class="${selectedItemId === item.id ? 'selected' : ''}" onclick="selectItem('${esc(item.id)}')">
        <td>
          <div class="gas-title-wrap">
            ${itemIconHtml(item)}
            <div>
              <div class="record-title">${esc(item.itemName)}</div>
              <div class="record-sub">${esc(item.unitName)} ${esc(pageConfig.countUnitNote || 'tally')}</div>
            </div>
          </div>
        </td>
        <td>${esc(item.vendorName || pageConfig.vendorDefault || 'Not set')}</td>
        <td>${esc(item.vendorPartNumber || 'Not set')}</td>
        <td>${esc(item.cylinderSize || 'Not set')}</td>
        <td class="count-cell new-count">${count.newCount}</td>
        <td class="count-cell in-use-count">${count.inUseCount}</td>
        <td class="count-cell empty-count">${count.emptyCount}</td>
        <td class="count-cell">${item.reorderPoint}</td>
        <td>${statusPill(getItemStatus(item))}</td>
        <td>${openOrderCell}</td>
      </tr>
    `;
  }).join('');
}

function renderDetail(){
  const panel = document.getElementById('detail-panel');
  if(!panel) return;
  const item = getItem(selectedItemId) || state.items[0] || null;
  if(item && !selectedItemId){
    selectedItemId = item.id;
  }
  if(!item){
    panel.innerHTML = `
      <div class="detail-empty">
        <h2>${esc(pageConfig.noSelectionTitle)}</h2>
        <p>${esc(pageConfig.emptyInventoryText)}</p>
      </div>
    `;
    return;
  }
  const count = getCount(item.id);
  const order = getOpenOrder(item.id);
  const itemActivity = state.activity.filter((row) => row.itemId === item.id).slice(0, 5);
  panel.innerHTML = `
    <div class="detail-card">
      <div class="detail-head">
        <div>
          <div class="gas-title-wrap">
            ${itemIconHtml(item, 'large')}
            <div>
              <div class="detail-title">${esc(item.itemName)}</div>
              <div class="detail-meta">${esc(item.vendorName || pageConfig.vendorDefault || 'Not set')} | ${esc(item.unitName || pageConfig.unitDefault || 'Each')} | reorder when ${esc(pageConfig.countLabels.new)} <= ${esc(item.reorderPoint)}</div>
            </div>
          </div>
        </div>
        <div class="detail-actions">
          <button class="sec-btn small" type="button" onclick="openItemModal('${esc(item.id)}')">Edit</button>
          ${needsOrder(item) && !order ? `<button class="sec-btn small" type="button" onclick="openOrderModal('', '${esc(item.id)}')">Create Order</button>` : ''}
        </div>
      </div>

      <div class="stock-strip">
        <div class="stock-box new">
          <div class="detail-item-label">${esc(pageConfig.countLabels.new)}</div>
          <strong>${count.newCount}</strong>
        </div>
        <div class="stock-box use">
          <div class="detail-item-label">${esc(pageConfig.countLabels.inUse)}</div>
          <strong>${count.inUseCount}</strong>
        </div>
        <div class="stock-box empty">
          <div class="detail-item-label">${esc(pageConfig.countLabels.empty)}</div>
          <strong>${count.emptyCount}</strong>
        </div>
      </div>

      <div class="quick-action-panel">
        <div class="action-grid">
          <button class="add-wo-btn" type="button" onclick="runQuickCountAction('${esc(item.id)}', 'receive')">${esc(pageConfig.actionLabels.receive)}</button>
          <button class="add-wo-btn" type="button" onclick="runQuickCountAction('${esc(item.id)}', 'start')">${esc(pageConfig.actionLabels.start)}</button>
          <button class="add-wo-btn" type="button" onclick="runQuickCountAction('${esc(item.id)}', 'empty')">${esc(pageConfig.actionLabels.empty)}</button>
          <button class="add-wo-btn" type="button" onclick="runQuickCountAction('${esc(item.id)}', 'return')">${esc(pageConfig.actionLabels.return)}</button>
          <button class="sec-btn small" type="button" onclick="openCountModal('${esc(item.id)}', 'adjust')">${esc(pageConfig.actionLabels.adjust)}</button>
        </div>
        <label class="quick-count-control" for="quick-count-${esc(item.id)}">
          <span>Qty</span>
          <input id="quick-count-${esc(item.id)}" type="number" min="1" step="1" value="1" inputmode="numeric">
        </label>
      </div>

      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-item-label">Status</div>
          <div class="detail-item-value">${statusPill(getItemStatus(item))}</div>
        </div>
        <div class="detail-item">
          <div class="detail-item-label">Reorder Rule</div>
          <div class="detail-item-value">${typeof pageConfig.reorderRuleText === 'function' ? pageConfig.reorderRuleText(item) : `Needs order when ${esc(pageConfig.countLabels.new)} is ${esc(item.reorderPoint)} or fewer.`}</div>
        </div>
        <div class="detail-item">
          <div class="detail-item-label">Vendor Part #</div>
          <div class="detail-item-value">${esc(item.vendorPartNumber || 'Not set')}</div>
        </div>
        <div class="detail-item">
          <div class="detail-item-label">${esc(pageConfig.packageLabel)}</div>
          <div class="detail-item-value">${esc(item.cylinderSize || 'Not set')}</div>
        </div>
      </div>

      <div class="component-card">
        <h3>Open Order</h3>
        <div class="order-list">
          ${order ? renderOrderCard(order) : `<div class="activity-row">No open order for this ${esc(pageConfig.itemNounLower)}.</div>`}
        </div>
      </div>

      <div class="component-card">
        <h3>Recent Activity</h3>
        <div class="activity-list">
          ${itemActivity.length ? itemActivity.map(renderActivityCard).join('') : '<div class="activity-row">No activity recorded yet.</div>'}
        </div>
      </div>

      <div class="detail-note">${esc(item.notes || pageConfig.detailNoNotesText)}</div>
    </div>
  `;
}

function itemIconHtml(item, size = ''){
  return IS_GAS_CATEGORY ? gasIconHtml(item, size) : genericItemIconHtml(item);
}

function genericItemIconHtml(item){
  const key = String(item.itemName || item.itemKey || PAGE_CATEGORY);
  const letters = (key.match(/[A-Za-z0-9]/g) || []).slice(0, 2).join('').toUpperCase() || 'IT';
  return `
    <div class="supply-icon" aria-hidden="true">
      <strong>${esc(letters)}</strong>
      <span>${esc(item.unitName || pageConfig.unitDefault || 'Each')}</span>
    </div>
  `;
}

function gasIconHtml(item){
  const formula = sanitizeGasFormula(item.gasFormula || item.gasSymbol || item.itemName);
  return `
    <div class="gas-icon" aria-hidden="true">
      <small>${esc(item.gasSubtitle || item.itemName)}</small>
      <strong>${formula}</strong>
      <span>${esc(item.gasCode || item.itemKey.slice(0, 2))}</span>
    </div>
  `;
}

function sanitizeGasFormula(value){
  const raw = String(value || '');
  if(/^[A-Za-z0-9 ]+$/.test(raw)){
    return esc(raw).replace(/([A-Za-z])([0-9]+)/g, '$1<sub>$2</sub>');
  }
  return raw.replace(/<(?!\/?sub\b)[^>]*>/gi, '');
}

function renderOrderCard(order){
  const item = getItem(order.itemId);
  return `
    <div class="order-card">
      <strong>${orderStatusPill(order.orderStatus)} ${esc(order.quantity)} ${esc(item?.unitName || pageConfig.unitDefault || 'Each')}(s)</strong>
      <div>Ordered: ${esc(fmtDate(order.orderedOn))} | Received: ${esc(fmtDate(order.receivedOn))}</div>
      ${order.notes ? `<div>${esc(order.notes)}</div>` : ''}
      <div class="inline-actions" style="margin-top:8px;">
        <button class="mini-btn" type="button" onclick="openOrderModal('${esc(order.id)}')">Edit</button>
        ${order.orderStatus === 'Needed' ? `<button class="mini-btn warn" type="button" onclick="markOrderOrdered('${esc(order.id)}')">Mark Ordered</button>` : ''}
        ${OPEN_ORDER_STATUSES.includes(order.orderStatus) ? `<button class="mini-btn ok" type="button" onclick="receiveOrder('${esc(order.id)}')">Received</button>` : ''}
      </div>
    </div>
  `;
}

function renderActivityCard(row){
  return `
    <div class="activity-row">
      <strong>${esc(activityLabel(row.activityType))}</strong>
      <div>${esc(fmtDateTime(row.createdAt))}</div>
      <div>${esc(formatCountChange(row))}</div>
      ${row.notes ? `<div>${esc(row.notes)}</div>` : ''}
    </div>
  `;
}

function renderOrders(){
  const tbody = document.getElementById('orders-tbody');
  const summary = document.getElementById('orders-summary');
  if(!tbody) return;
  const orders = [...state.orders].sort((a, b) => {
    const openDiff = Number(OPEN_ORDER_STATUSES.includes(b.orderStatus)) - Number(OPEN_ORDER_STATUSES.includes(a.orderStatus));
    return openDiff || String(b.createdAt).localeCompare(String(a.createdAt));
  });
  if(summary){
    summary.textContent = `${orders.filter((order) => OPEN_ORDER_STATUSES.includes(order.orderStatus)).length} open | ${orders.length} total`;
  }
  if(!orders.length){
    tbody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <div class="big">[]</div>
            No consumable orders have been created.
          </div>
        </td>
      </tr>
    `;
    return;
  }
  tbody.innerHTML = orders.map((order) => {
    const item = getItem(order.itemId);
    return `
      <tr>
        <td>
          <div class="record-title">${esc(item?.itemName || pageConfig.unknownItemLabel)}</div>
          <div class="record-sub">${esc(item?.vendorName || '')}</div>
        </td>
        <td class="count-cell">${order.quantity}</td>
        <td>${orderStatusPill(order.orderStatus)}</td>
        <td>${esc(fmtDate(order.orderedOn))}</td>
        <td>${esc(fmtDate(order.receivedOn))}</td>
        <td><div class="note-preview">${esc(order.notes || '')}</div></td>
        <td>
          <div class="inline-actions">
            <button class="mini-btn" type="button" onclick="openOrderModal('${esc(order.id)}')">Edit</button>
            ${order.orderStatus === 'Needed' ? `<button class="mini-btn warn" type="button" onclick="markOrderOrdered('${esc(order.id)}')">Ordered</button>` : ''}
            ${OPEN_ORDER_STATUSES.includes(order.orderStatus) ? `<button class="mini-btn ok" type="button" onclick="receiveOrder('${esc(order.id)}')">Received</button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderActivity(){
  const tbody = document.getElementById('activity-tbody');
  const summary = document.getElementById('activity-summary');
  if(!tbody) return;
  const rows = state.activity.slice(0, 100);
  if(summary){
    summary.textContent = `${rows.length} recent event(s)`;
  }
  if(!rows.length){
    tbody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="empty-state">
            <div class="big">[]</div>
            No count or order activity has been recorded.
          </div>
        </td>
      </tr>
    `;
    return;
  }
  tbody.innerHTML = rows.map((row) => {
    const item = getItem(row.itemId);
    return `
      <tr>
        <td>${esc(fmtDateTime(row.createdAt))}</td>
        <td>${esc(item?.itemName || pageConfig.unknownItemLabel)}</td>
        <td>${esc(activityLabel(row.activityType))}</td>
        <td>${esc(formatBeforeCounts(row))}</td>
        <td>${esc(formatAfterCounts(row))}</td>
        <td><div class="note-preview">${esc(row.notes || '')}</div></td>
      </tr>
    `;
  }).join('');
}

function activityLabel(type){
  const labels = {
    receive_stock:'Receive Stock',
    start_cylinder:'Start Cylinder',
    mark_empty:'Mark Empty',
    return_empty:'Return Empty',
    adjust_counts:'Adjust Counts',
    order_created:'Order Created',
    order_updated:'Order Updated',
    order_ordered:'Order Marked Ordered',
    order_received:'Order Received'
  };
  return labels[type] || String(type || 'Activity').replace(/_/g, ' ');
}

function formatBeforeCounts(row){
  return `N ${row.newBefore} | U ${row.inUseBefore} | E ${row.emptyBefore}`;
}

function formatAfterCounts(row){
  return `N ${row.newAfter} | U ${row.inUseAfter} | E ${row.emptyAfter}`;
}

function formatCountChange(row){
  return `${formatBeforeCounts(row)} -> ${formatAfterCounts(row)}`;
}

function openItemModal(itemId = ''){
  const item = getItem(itemId) || null;
  editItemId = item?.id || '';
  itemIconLabelEdited = false;
  document.getElementById('item-modal-title').textContent = item ? pageConfig.modalEditTitle : pageConfig.modalAddTitle;
  document.getElementById('item-name').value = item?.itemName || '';
  const iconNode = document.getElementById('item-icon-label');
  if(iconNode) iconNode.value = item?.gasSymbol || item?.gasFormula || '';
  document.getElementById('item-vendor').value = item?.vendorName || pageConfig.vendorDefault || '';
  document.getElementById('item-vendor-part').value = item?.vendorPartNumber || '';
  document.getElementById('item-url').value = item?.url || '';
  document.getElementById('item-barcode').value = item?.barcode || '';
  document.getElementById('item-image').value = '';
  document.getElementById('item-image-remove').checked = false;
  const imageCurrent = document.getElementById('item-image-current');
  imageCurrent.replaceChildren();
  if(item?.imageData && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(item.imageData)){
    const image = document.createElement('img');
    image.src = item.imageData;
    image.alt = 'Attached item image';
    image.style.maxWidth = '160px';
    image.style.maxHeight = '120px';
    imageCurrent.appendChild(image);
  }
  document.getElementById('item-cylinder-size').value = item?.cylinderSize || '';
  document.getElementById('item-unit').value = item?.unitName || pageConfig.unitDefault || 'Each';
  document.getElementById('item-reorder').value = String(item?.reorderPoint ?? 2);
  document.getElementById('item-active').checked = item?.isActive !== false;
  document.getElementById('item-notes').value = item?.notes || '';
  document.getElementById('item-modal-overlay').classList.add('open');
}

function markGasIconLabelEdited(){
  itemIconLabelEdited = true;
}

function syncDefaultGasIconLabel(){
  if(!IS_GAS_CATEGORY) return;
  if(editItemId || itemIconLabelEdited) return;
  const name = document.getElementById('item-name')?.value.trim() || '';
  const labelNode = document.getElementById('item-icon-label');
  if(!labelNode) return;
  if(!name){
    labelNode.value = '';
    return;
  }
  const icon = getGasIconMeta(name);
  labelNode.value = icon.symbol || gasIconAbbreviation(name);
}

function closeItemModal(){
  document.getElementById('item-modal-overlay').classList.remove('open');
  editItemId = '';
  itemIconLabelEdited = false;
}

async function saveItemFromModal(){
  const name = document.getElementById('item-name').value.trim();
  if(!name){
    alert(`${pageConfig.itemNoun} name is required.`);
    return;
  }
  const existing = getItem(editItemId);
  const url = document.getElementById('item-url').value.trim();
  if(url){
    try {
      if(!['http:', 'https:'].includes(new URL(url).protocol)) throw new Error('Invalid URL');
    } catch (_) {
      alert('Enter a valid HTTP or HTTPS URL.');
      return;
    }
  }
  const imageFile = document.getElementById('item-image').files[0];
  if(imageFile && (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(imageFile.type) || imageFile.size > 1024 * 1024)){
    alert('Choose a PNG, JPEG, GIF, or WebP image no larger than 1 MB.');
    return;
  }
  let imageData = document.getElementById('item-image-remove').checked ? '' : (existing?.imageData || '');
  if(imageFile){
    try {
      imageData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(imageFile);
      });
    } catch (_) {
      alert('Unable to read the selected image.');
      return;
    }
  }
  const icon = getGasIconMeta(existing?.itemKey || name);
  const defaultIconLabel = icon.symbol || gasIconAbbreviation(name);
  const iconLabel = document.getElementById('item-icon-label')?.value.trim() || defaultIconLabel;
  const gasCode = existing?.gasCode || icon.code || gasIconCode(name);
  const draft = {
    itemKey: existing?.itemKey || buildItemKey(name),
    itemName: name,
    category: PAGE_CATEGORY,
    vendorName: document.getElementById('item-vendor').value.trim() || pageConfig.vendorDefault || '',
    vendorPartNumber: document.getElementById('item-vendor-part').value.trim(),
    url,
    barcode: document.getElementById('item-barcode').value.trim(),
    imageData,
    cylinderSize: document.getElementById('item-cylinder-size').value.trim(),
    unitName: document.getElementById('item-unit').value.trim() || pageConfig.unitDefault || 'Each',
    reorderPoint: toCount(document.getElementById('item-reorder').value),
    gasSymbol: IS_GAS_CATEGORY ? iconLabel : '',
    gasFormula: IS_GAS_CATEGORY ? (icon.formula && iconLabel === icon.symbol ? icon.formula : iconLabel) : '',
    gasCode: IS_GAS_CATEGORY ? gasCode : '',
    gasSubtitle: IS_GAS_CATEGORY ? (existing?.gasSubtitle || icon.subtitle || name) : '',
    isActive: document.getElementById('item-active').checked,
    notes: document.getElementById('item-notes').value.trim()
  };
  try {
    saveInFlight = true;
    showSaveStatus('saving', 'SAVING...');
    const savedId = await getRepository().saveItem(draft, existing);
    closeItemModal();
    await loadConsumables({ force:true, silent:true, preferredId:savedId });
    showSaveStatus('saved', 'SAVED');
    hideSaveStatusSoon();
  } catch (error){
    console.error(`Unable to save ${pageConfig.itemNounLower}:`, error);
    showSaveStatus('error', 'SAVE FAILED');
    alert(error.message || `Unable to save the ${pageConfig.itemNounLower}.`);
  } finally {
    saveInFlight = false;
  }
}

function openCountModal(itemId, action){
  const item = getItem(itemId);
  if(!item) return;
  countModalState = { itemId, action };
  const count = getCount(itemId);
  const titles = {
    receive:pageConfig.actionLabels.receive,
    start:pageConfig.actionLabels.start,
    empty:pageConfig.actionLabels.empty,
    return:pageConfig.actionLabels.return,
    adjust:pageConfig.actionLabels.adjust
  };
  document.getElementById('count-modal-title').textContent = `${titles[action] || 'Update Count'} - ${item.itemName}`;
  const body = document.getElementById('count-modal-body');
  const preview = `
    <div class="count-preview">
      <div class="detail-item"><div class="detail-item-label">${esc(pageConfig.countLabels.new)}</div><div class="detail-item-value">${count.newCount}</div></div>
      <div class="detail-item"><div class="detail-item-label">${esc(pageConfig.countLabels.inUse)}</div><div class="detail-item-value">${count.inUseCount}</div></div>
      <div class="detail-item"><div class="detail-item-label">${esc(pageConfig.countLabels.empty)}</div><div class="detail-item-value">${count.emptyCount}</div></div>
    </div>
  `;
  if(action === 'adjust'){
    body.innerHTML = `
      ${preview}
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label" for="count-new">${esc(pageConfig.countLabels.new)}</label>
          <input class="form-input" id="count-new" type="number" min="0" step="1" value="${count.newCount}">
        </div>
        <div class="form-group">
          <label class="form-label" for="count-in-use">${esc(pageConfig.countLabels.inUse)}</label>
          <input class="form-input" id="count-in-use" type="number" min="0" step="1" value="${count.inUseCount}">
        </div>
        <div class="form-group">
          <label class="form-label" for="count-empty">${esc(pageConfig.countLabels.empty)}</label>
          <input class="form-input" id="count-empty" type="number" min="0" step="1" value="${count.emptyCount}">
        </div>
        <div class="form-group full">
          <label class="form-label" for="count-note">Reason</label>
          <textarea class="form-input" id="count-note" rows="4" placeholder="Required reason for count correction"></textarea>
        </div>
      </div>
    `;
  } else {
    body.innerHTML = `
      ${preview}
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label" for="count-quantity">Quantity</label>
          <input class="form-input" id="count-quantity" type="number" min="1" step="1" value="1">
        </div>
        <div class="form-group full">
          <label class="form-label" for="count-note">Notes</label>
          <textarea class="form-input" id="count-note" rows="4" placeholder="Optional note"></textarea>
        </div>
      </div>
    `;
  }
  document.getElementById('count-modal-overlay').classList.add('open');
}

function closeCountModal(){
  document.getElementById('count-modal-overlay').classList.remove('open');
  countModalState = { itemId:'', action:'' };
}

function getQuickActionQuantity(itemId){
  const input = document.getElementById(`quick-count-${itemId}`);
  const quantity = toPositiveCount(input?.value, 1);
  if(input) input.value = String(quantity);
  return quantity;
}

async function runQuickCountAction(itemId, action){
  await performCountAction(itemId, action, {
    quantity: getQuickActionQuantity(itemId),
    note: ''
  });
}

async function saveCountAction(){
  const { itemId, action } = countModalState;
  const item = getItem(itemId);
  if(!item) return;
  const current = getCount(itemId);
  let next = { ...current };
  const note = document.getElementById('count-note')?.value.trim() || '';
  let quantity = 0;
  let activityType = '';
  if(action === 'adjust'){
    if(!note){
      alert('A reason is required when adjusting counts.');
      return;
    }
    next = {
      ...next,
      newCount: toCount(document.getElementById('count-new').value),
      inUseCount: toCount(document.getElementById('count-in-use').value),
      emptyCount: toCount(document.getElementById('count-empty').value)
    };
    activityType = 'adjust_counts';
  } else {
    await performCountAction(itemId, action, {
      quantity: toPositiveCount(document.getElementById('count-quantity')?.value, 1),
      note,
      closeModal: true
    });
    return;
  }
  try {
    saveInFlight = true;
    showSaveStatus('saving', 'SAVING...');
    await getRepository().saveCounts(itemId, next, {
      itemId,
      activityType,
      quantityDelta: quantity,
      newBefore: current.newCount,
      newAfter: next.newCount,
      inUseBefore: current.inUseCount,
      inUseAfter: next.inUseCount,
      emptyBefore: current.emptyCount,
      emptyAfter: next.emptyCount,
      notes: note
    });
    closeCountModal();
    await loadConsumables({ force:true, silent:true, preferredId:itemId });
    showSaveStatus('saved', 'SAVED');
    hideSaveStatusSoon();
  } catch (error){
    console.error('Unable to update count:', error);
    showSaveStatus('error', 'SAVE FAILED');
    alert(error.message || 'Unable to update count.');
  } finally {
    saveInFlight = false;
  }
}

async function performCountAction(itemId, action, options = {}){
  const item = getItem(itemId);
  if(!item) return;
  const current = getCount(itemId);
  const quantity = toPositiveCount(options.quantity, 1);
  const note = String(options.note || '').trim();
  let next = { ...current };
  let activityType = '';

  if(action === 'receive'){
    next.newCount += quantity;
    activityType = 'receive_stock';
  } else if(action === 'start'){
    if(current.newCount < quantity){
      alert(`There are not enough ${pageConfig.countLabels.new.toLowerCase()} units to move.`);
      return;
    }
    next.newCount -= quantity;
    next.inUseCount += quantity;
    activityType = 'start_cylinder';
  } else if(action === 'empty'){
    if(current.inUseCount < quantity){
      alert(`There are not enough ${pageConfig.countLabels.inUse.toLowerCase()} units to mark ${pageConfig.countLabels.empty.toLowerCase()}.`);
      return;
    }
    next.inUseCount -= quantity;
    next.emptyCount += quantity;
    activityType = 'mark_empty';
  } else if(action === 'return'){
    if(current.emptyCount < quantity){
      alert(`There are not enough ${pageConfig.countLabels.empty.toLowerCase()} units to remove.`);
      return;
    }
    next.emptyCount -= quantity;
    activityType = 'return_empty';
  } else {
    return;
  }

  try {
    saveInFlight = true;
    showSaveStatus('saving', 'SAVING...');
    await getRepository().saveCounts(itemId, next, {
      itemId,
      activityType,
      quantityDelta: quantity,
      newBefore: current.newCount,
      newAfter: next.newCount,
      inUseBefore: current.inUseCount,
      inUseAfter: next.inUseCount,
      emptyBefore: current.emptyCount,
      emptyAfter: next.emptyCount,
      notes: note
    });
    if(options.closeModal) closeCountModal();
    await loadConsumables({ force:true, silent:true, preferredId:itemId });
    showSaveStatus('saved', 'SAVED');
    hideSaveStatusSoon();
  } catch (error){
    console.error('Unable to update count:', error);
    showSaveStatus('error', 'SAVE FAILED');
    alert(error.message || 'Unable to update count.');
  } finally {
    saveInFlight = false;
  }
}

function openOrderModal(orderId = '', itemId = ''){
  const order = state.orders.find((row) => row.id === orderId) || null;
  const item = getItem(itemId || order?.itemId || selectedItemId) || state.items[0] || null;
  if(!item) return;
  editOrderId = order?.id || '';
  document.getElementById('order-modal-title').textContent = order ? 'Edit Order' : 'Create Order';
  const itemSelect = document.getElementById('order-item');
  itemSelect.innerHTML = state.items
    .filter((row) => row.isActive !== false || row.id === item.id)
    .map((row) => `<option value="${esc(row.id)}">${esc(row.itemName)}</option>`)
    .join('');
  itemSelect.value = item.id;
  itemSelect.disabled = !!order;
  document.getElementById('order-quantity').value = String(order?.quantity || Math.max(1, item.reorderPoint));
  document.getElementById('order-status').value = order?.orderStatus || 'Needed';
  document.getElementById('order-ordered-on').value = order?.orderedOn || '';
  document.getElementById('order-received-on').value = order?.receivedOn || '';
  document.getElementById('order-notes').value = order?.notes || '';
  document.getElementById('order-modal-overlay').classList.add('open');
}

function closeOrderModal(){
  document.getElementById('order-modal-overlay').classList.remove('open');
  document.getElementById('order-item').disabled = false;
  editOrderId = '';
}

async function saveOrderFromModal(){
  const existing = state.orders.find((row) => row.id === editOrderId) || null;
  const itemId = existing?.itemId || document.getElementById('order-item').value;
  const draft = {
    itemId,
    quantity: toPositiveCount(document.getElementById('order-quantity').value, 1),
    orderStatus: document.getElementById('order-status').value,
    orderedOn: document.getElementById('order-ordered-on').value,
    receivedOn: document.getElementById('order-received-on').value,
    notes: document.getElementById('order-notes').value.trim()
  };
  if(draft.orderStatus === 'Ordered' && !draft.orderedOn){
    draft.orderedOn = todayISO();
  }
  if(draft.orderStatus === 'Received' && !draft.receivedOn){
    draft.receivedOn = todayISO();
  }
  try {
    saveInFlight = true;
    showSaveStatus('saving', 'SAVING...');
    const savedOrderId = await getRepository().saveOrder(draft, existing);
    if(draft.orderStatus === 'Received' && existing?.orderStatus !== 'Received'){
      await applyReceivedOrder({ ...draft, id:savedOrderId }, existing);
    }
    closeOrderModal();
    await loadConsumables({ force:true, silent:true, preferredId:itemId });
    showSaveStatus('saved', 'SAVED');
    hideSaveStatusSoon();
  } catch (error){
    console.error('Unable to save order:', error);
    showSaveStatus('error', 'SAVE FAILED');
    alert(error.message || 'Unable to save the order.');
  } finally {
    saveInFlight = false;
  }
}

async function markOrderOrdered(orderId){
  const order = state.orders.find((row) => row.id === orderId);
  if(!order) return;
  try {
    saveInFlight = true;
    showSaveStatus('saving', 'SAVING...');
    await getRepository().saveOrder({ ...order, orderStatus:'Ordered', orderedOn:order.orderedOn || todayISO() }, order);
    await loadConsumables({ force:true, silent:true, preferredId:order.itemId });
    showSaveStatus('saved', 'ORDERED');
    hideSaveStatusSoon();
  } catch (error){
    console.error('Unable to mark order ordered:', error);
    showSaveStatus('error', 'SAVE FAILED');
    alert(error.message || 'Unable to mark the order as ordered.');
  } finally {
    saveInFlight = false;
  }
}

async function receiveOrder(orderId){
  const order = state.orders.find((row) => row.id === orderId);
  if(!order || order.orderStatus === 'Received') return;
  try {
    saveInFlight = true;
    showSaveStatus('saving', 'SAVING...');
    const draft = { ...order, orderStatus:'Received', receivedOn:order.receivedOn || todayISO() };
    await getRepository().saveOrder(draft, order);
    await applyReceivedOrder(draft, order);
    await loadConsumables({ force:true, silent:true, preferredId:order.itemId });
    showSaveStatus('saved', 'RECEIVED');
    hideSaveStatusSoon();
  } catch (error){
    console.error('Unable to receive order:', error);
    showSaveStatus('error', 'SAVE FAILED');
    alert(error.message || 'Unable to receive the order.');
  } finally {
    saveInFlight = false;
  }
}

async function applyReceivedOrder(order, existing){
  if(existing?.orderStatus === 'Received') return;
  const current = getCount(order.itemId);
  const next = { ...current, newCount: current.newCount + toPositiveCount(order.quantity, 1) };
  await getRepository().saveCounts(order.itemId, next, {
    itemId: order.itemId,
    orderId: order.id,
    activityType:'order_received',
    quantityDelta: order.quantity,
    newBefore: current.newCount,
    newAfter: next.newCount,
    inUseBefore: current.inUseCount,
    inUseAfter: next.inUseCount,
    emptyBefore: current.emptyCount,
    emptyAfter: next.emptyCount,
    notes: typeof pageConfig.receiveOrderNote === 'function'
      ? pageConfig.receiveOrderNote(order)
      : `Received order for ${order.quantity} ${pageConfig.unitDefault || 'unit'}(s).`
  });
}

function isInteractionOverlayOpen(){
  return ['item-modal-overlay', 'count-modal-overlay', 'order-modal-overlay'].some((id) => document.getElementById(id)?.classList.contains('open'));
}

async function loadConsumables(options = {}){
  try {
    const loaded = normalizePayload(await getRepository().list());
    const snapshot = snapshotState(loaded);
    if(!options.force && snapshot === lastLoadedSnapshot){
      return false;
    }
    state = loaded;
    lastLoadedSnapshot = snapshot;
    if(options.preferredId && state.items.some((item) => item.id === options.preferredId)){
      selectedItemId = options.preferredId;
    } else if(!state.items.some((item) => item.id === selectedItemId)){
      selectedItemId = state.items[0]?.id || null;
    }
    render();
    const modeLabel = isRemoteMode() ? 'Remote sync' : 'Local browser mode';
    setLastUpdateText(`${state.items.length} ${pageConfig.itemNounPluralLower || 'item(s)'} | ${modeLabel} | ${new Date().toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })}`);
    if(!options.silent){
      showSaveStatus('loaded', isRemoteMode() ? 'SYNCED' : 'LOADED');
      hideSaveStatusSoon(1800);
    }
    return true;
  } catch (error){
    console.error('Unable to load consumables:', error);
    setLastUpdateText('Unable to load consumables');
    if(!options.silent){
      showSaveStatus('error', 'LOAD FAILED');
      hideSaveStatusSoon(2400);
    }
    return false;
  }
}

async function refreshFromRemote(){
  if(!isRemoteMode() || document.hidden || isInteractionOverlayOpen() || autoRefreshInFlight || saveInFlight){
    return;
  }
  autoRefreshInFlight = true;
  try {
    const changed = await loadConsumables({ silent:true });
    if(changed){
      showSaveStatus('loaded', 'SYNCED');
      hideSaveStatusSoon(1800);
    }
  } finally {
    autoRefreshInFlight = false;
  }
}

function startAutoRefresh(){
  clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(refreshFromRemote, AUTO_REFRESH_MS);
}

window.addEventListener('focus', refreshFromRemote);
document.addEventListener('visibilitychange', () => {
  if(!document.hidden) refreshFromRemote();
});

(async function init(){
  await (window.authReadyPromise || Promise.resolve());
  await loadConsumables();
  setView('inventory');
  startAutoRefresh();
})();
