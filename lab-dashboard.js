const PRI = {CRITICAL:0,HIGH:1,MEDIUM:2,LOW:3,NONE:4};
const TEST_CODES = ['AS-BFV_DENSITY','AS-BFV_MW','C6GAS','GC-BFVC6MZ','GC-BFVC7MZ','GC-BFVC10MZ','GC-2103-C10MZ','C6LIQ','C10LIQ'];
const TEST_COLUMNS = [...TEST_CODES];
const HYDROCARBON_OPTIONS = [...Array.from({length:10}, (_, idx) => `C${idx + 1}`), 'UNKNOWN'];
const TEST_MINS = { 'AS-BFV_DENSITY':15, 'AS-BFV_MW':15, 'C6GAS':15, 'GC-BFVC6MZ':40, 'GC-BFVC7MZ':40, 'GC-BFVC10MZ':40, 'GC-2103-C10MZ':90, 'C6LIQ':40, 'C10LIQ':40
};
const COLUMN_STORAGE_KEY = 'lab-wip-column-visibility';
let columnVisibility = {};
const COLUMN_DEFS = [ {key:'number', label:'Work Order', width:170, fixed:true}, {key:'priority', label:'Priority', width:108}, {key:'client', label:'Client', width:175}, {key:'assignedTo', label:'Assigned To', width:160}, {key:'AS-BFV_DENSITY', label:'AS-BFV_DENSITY', width:118}, {key:'AS-BFV_MW', label:'AS-BFV_MW', width:118}, {key:'C6GAS', label:'C6GAS', width:100}, {key:'GC-BFVC6MZ', label:'GC-BFVC6MZ', width:118}, {key:'GC-BFVC7MZ', label:'GC-BFVC7MZ', width:118}, {key:'GC-BFVC10MZ', label:'GC-BFVC10MZ', width:118}, {key:'GC-2103-C10MZ', label:'GC-2103-C10MZ', width:136}, {key:'C6LIQ', label:'C6LIQ', width:100}, {key:'C10LIQ', label:'C10LIQ', width:100}, {key:'estTime', label:'Est. Time', width:108}, {key:'dueDate', label:'Due Date', width:118}, {key:'status', label:'Status', width:148},
];
const TEST_DEFINITION_STORAGE_KEY = 'lab-wip-test-definitions';
const LAB_SITE_SELECTION_KEY = 'lab-wip-selected-site-id';
const FIXED_COLUMN_KEYS = ['number','priority','client','assignedTo'];
const TRAILING_COLUMN_KEYS = ['estTime','dueDate','status'];
const DEFAULT_TEST_DEFS = [
{ key:'AS-BFV_DENSITY', label:'AS-BFV_DENSITY', shortLabel:'DENS', minutes:15, countMode:'perSample', matrixType:'Liquid', aliases:['AS-BFV_DENSITY','ASBFVDENSITY'] },
{ key:'AS-BFV_MW', label:'AS-BFV_MW', shortLabel:'MW', minutes:15, countMode:'perSample', matrixType:'Liquid', aliases:['AS-BFV_MW','ASBFVMW'] },
{ key:'C6GAS', label:'C6GAS', shortLabel:'C6GAS', minutes:15, countMode:'perSample', matrixType:'Gas', aliases:['C6GAS','C6-GAS','GAS','GC-C6GAS'] },
{ key:'GC-BFVC6MZ', label:'GC-BFVC6MZ', shortLabel:'BFVC6', minutes:40, countMode:'perSample', matrixType:'Liquid', groupKey:'GC-BFVC', groupRank:6, aliases:['GC-BFVC6MZ','BFVC6MZ','BFVC6'] },
{ key:'GC-BFVC7MZ', label:'GC-BFVC7MZ', shortLabel:'BFVC7', minutes:40, countMode:'perSample', matrixType:'Liquid', groupKey:'GC-BFVC', groupRank:7, aliases:['GC-BFVC7MZ','BFVC7MZ','BFVC7'] },
{ key:'GC-BFVC10MZ', label:'GC-BFVC10MZ', shortLabel:'BFVC10', minutes:40, countMode:'perSample', matrixType:'Liquid', groupKey:'GC-BFVC', groupRank:10, aliases:['GC-BFVC10MZ','BFVC10MZ','BFVC10','GC'] },
{ key:'GC-2103-C10MZ', label:'GC-2103-C10MZ', shortLabel:'GC2103', minutes:90, countMode:'perSample', matrixType:'Gas', aliases:['GC-2103-C10MZ','2103C10MZ'] },
{ key:'C6LIQ', label:'C6LIQ', shortLabel:'C6LIQ', minutes:40, countMode:'perSample', matrixType:'Liquid', aliases:['C6LIQ','C6-LIQ','LIQ'] },
{ key:'C10LIQ', label:'C10LIQ', shortLabel:'C10LIQ', minutes:40, countMode:'perSample', matrixType:'Liquid', aliases:['C10LIQ','C10-LIQ'] },
];
let testDefinitions = [];
let catalogTestDefinitions = [];
let testTypeAliases = [];
let labTestSetups = [];
let labInstruments = [];
let labSites = [];
let selectedLabSiteId = '';
let WOs = [];
const selectedWorkOrderIds = new Set();
let editId = null;
let sortState = {field:'priority',dir:'asc'};
let modalDraftTestRows = [];
let modalSampleGroupKeys = [];
let expandedSampleGroups = new Set();
let modalPdfAttachment = null;
const FIELD_DIRECTORY_STORAGE_KEY = 'field-ops-dashboard-data';
const LOCAL_SPL_SITE = 'Pittsburgh';
let sharedDirectory = { clients:[], projects:[], employees:[] };
let lastLoadedSharedDirectorySignature = '';
let appView = 'queue';
let scheduleDragIndex = null;
let scheduleState = {date:'',rosterEmployeeIds:[],entries:[],tasks:[]};
let editingTestDefinitionId = null;
let subcontractLabs = [];
let subcontractModalWOId = '';
const WO_STAGE = { RUNNING:'running', PENDING:'pending', DONE:'done' };
function normalizeCatalogKey(raw){ return String(raw || '').trim().toUpperCase().replace(/\s+/g,'_').replace(/[^A-Z0-9_-]/g,''); }
function normalizeAliasToken(raw){ return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g,''); }
function normalizeClientCode(raw){ return String(raw || '').trim().toUpperCase(); }
function inferClientCodeFromLegacyValue(raw){
const normalized = normalizeClientCode(raw);
return normalized && /^[A-Z0-9_-]+$/.test(normalized) ? normalized : '';
}
function uniqueList(list){ return [...new Set((Array.isArray(list) ? list : []).map(item => String(item || '').trim()).filter(Boolean))]; }
function getColumnWidthForTest(def){ return Math.max(110, Math.min(180, 20 + String(def?.label || '').length * 8)); }
function inferTestTone(def){ const key = String(def?.key || '').toUpperCase(); if(def?.groupKey) return 'gc'; if(key.includes('LIQ')) return 'liq'; if(key.includes('2103')) return 'gc'; return 'default'; }
function inferMatrixType(def){ const key = String(def?.key || def?.testCode || def?.test_code || def?.label || def?.displayLabel || def?.display_label || '').toUpperCase(); const explicit = String(def?.matrixType || def?.matrix_type || '').trim().toLowerCase(); if(explicit === 'gas') return 'Gas'; if(explicit === 'liquid') return 'Liquid'; if(explicit === 'calculated') return 'Calculated'; if(key.includes('LIQ') || key.includes('DENS')) return 'Liquid'; if(key.includes('GAS') || key.includes('2103')) return 'Gas'; return ''; }
function normalizeMinutesForMatrixType(matrixType, minutes){ if(matrixType === 'Calculated') return 0; return Math.max(0, Number(minutes || 0)); }
function normalizeTestDefinition(def, index = 0){ const key = normalizeCatalogKey(def?.key || def?.testCode || def?.test_code || def?.code || def?.label || def?.displayLabel || def?.display_label || `TEST_${index + 1}`); if(!key) return null; const label = String(def?.testName || def?.test_name || def?.label || def?.displayLabel || def?.display_label || key).trim() || key; const aliasSource = Array.isArray(def?.aliases) ? def.aliases : String(def?.aliases || '').split(','); const aliases = uniqueList([key, ...aliasSource]); const matrixType = inferMatrixType(def) || 'Unspecified'; const groupKey = normalizeCatalogKey(def?.workloadBundle || def?.workload_bundle || def?.groupKey || def?.group_key || ''); return { id:String(def?.id || key), key, label, shortLabel:key, minutes:normalizeMinutesForMatrixType(matrixType, def?.estimatedMinutes ?? def?.estimated_minutes ?? def?.minutes), countMode:(def?.workloadCounting || def?.workload_counting || def?.countMode || def?.count_mode) === 'perRow' ? 'perRow' : 'perSample', matrixType, groupKey, groupRank:Math.max(0, Number(def?.bundlePriority ?? def?.bundle_priority ?? def?.groupRank ?? def?.group_rank ?? 0)), aliases, isActive:def?.isActive !== false && def?.is_active !== false, methodId:String(def?.methodId || def?.method_id || ''), tone:matrixType === 'Liquid' ? 'liq' : inferTestTone({ key, groupKey }), sortOrder:index, columnWidth:getColumnWidthForTest({ label:key }) }; }
function getDefaultTestDefinitions(){ return DEFAULT_TEST_DEFS.map((def, index) => normalizeTestDefinition({ ...def, sortOrder:index }, index)).filter(Boolean); }
function getTestDefinitions(){ return catalogTestDefinitions.length ? testDefinitions : (testDefinitions.length ? testDefinitions : getDefaultTestDefinitions()); }
function getCatalogTestDefinitions(){ return catalogTestDefinitions.length ? catalogTestDefinitions : getTestDefinitions(); }
function getTestKeys(){ return getTestDefinitions().map(def => def.key); }
function getTestDefinitionByKey(key){ const normalized = normalizeCatalogKey(key); return getCatalogTestDefinitions().find(def => def.key === normalized) || null; }
function getTestDefinitionById(id){ return getCatalogTestDefinitions().find(def => def.id === String(id || '')) || null; }
function getTestLabel(key){ const direct = getTestDefinitionByKey(key); if(direct) return direct.label; const normalized = normalizeTestCode(key); return getTestDefinitionByKey(normalized)?.label || String(key || ''); }
function getTestShortLabel(key){ const direct = getTestDefinitionByKey(key); if(direct) return direct.shortLabel; const normalized = normalizeTestCode(key); return getTestDefinitionByKey(normalized)?.shortLabel || getTestLabel(key); }
function getDefaultTestKey(){ return getTestDefinitions()[0]?.key || 'TEST'; }
function getActiveSetupsForTest(testTypeId){ return labTestSetups.filter(setup => setup.testTypeId === String(testTypeId || '') && setup.splSiteId === selectedLabSiteId && setup.isActive !== false); }
function getTestHeaderMeta(def){ const setups = getAssignableSetupsForTest(def?.id); if(!setups.length && getActiveSetupsForTest(def?.id).some(setup => setup.isMigrationPlaceholder)) return 'Needs instrument'; return setups.length === 1 ? '1 active setup' : `${setups.length} active setups`; }
function syncLegacyTestArrays(){ TEST_CODES.splice(0, TEST_CODES.length, ...getTestKeys()); Object.keys(TEST_MINS).forEach(key => delete TEST_MINS[key]); getTestDefinitions().forEach(def => { TEST_MINS[def.key] = Number(def.minutes || 0); }); const fixedColumns = COLUMN_DEFS.filter(col => FIXED_COLUMN_KEYS.includes(col.key)); const trailingColumns = COLUMN_DEFS.filter(col => TRAILING_COLUMN_KEYS.includes(col.key)); COLUMN_DEFS.splice(0, COLUMN_DEFS.length, ...fixedColumns, ...getTestDefinitions().map(def => ({ key:def.key, label:def.label, width:def.columnWidth })), ...trailingColumns); }
function reconcileColumnVisibility(){ const defaults = {}; COLUMN_DEFS.forEach(col => { defaults[col.key] = true; }); columnVisibility = { ...defaults, ...(columnVisibility || {}) }; COLUMN_DEFS.forEach(col => { if(col.fixed) columnVisibility[col.key] = true; }); }
function setTestDefinitions(defs){ const source = Array.isArray(defs) ? defs : getDefaultTestDefinitions(); const next = source.map((def, index) => normalizeTestDefinition(def, index)).filter(Boolean).sort((a,b) => a.key.localeCompare(b.key)); testDefinitions = next.length || catalogTestDefinitions.length ? next : getDefaultTestDefinitions(); syncLegacyTestArrays(); reconcileColumnVisibility(); }
function normalizeTestCode(code){ const raw = String(code || '').trim(); if(!raw) return ''; const normalizedKey = normalizeCatalogKey(raw); if(getTestDefinitionByKey(normalizedKey)) return normalizedKey; const token = normalizeAliasToken(raw); if(!token) return ''; for(const def of getCatalogTestDefinitions()){ for(const alias of def.aliases){ const aliasToken = normalizeAliasToken(alias); if(aliasToken && aliasToken === token) return def.key; } } const relationalAlias = testTypeAliases.find(alias => normalizeAliasToken(alias.alias) === token); return getTestDefinitionById(relationalAlias?.testTypeId)?.key || ''; }
function getCanonicalTestTypeForRow(row){ const byId = getTestDefinitionById(row?.testTypeId); if(byId) return byId.key; const fromCode = normalizeTestCode(row?.testCode); if(fromCode) return fromCode; const fromType = normalizeTestCode(row?.type); return fromType || ''; }
function normalizeSetupRow(row){ const counting = String(row?.workloadCounting || row?.workload_counting || row?.countMode || 'per_sample'); return { id:String(row?.id || ''), testTypeId:String(row?.testTypeId || row?.test_type_id || ''), splSiteId:String(row?.splSiteId || row?.spl_site_id || ''), setupKind:String(row?.setupKind || row?.setup_kind || 'instrument'), instrumentId:String(row?.instrumentId || row?.instrument_id || ''), estimatedMinutes:Math.max(0, Number(row?.estimatedMinutes ?? row?.estimated_minutes ?? row?.minutes ?? 0)), workloadCounting:['perRow','per_import_row'].includes(counting) ? 'perRow' : 'perSample', workloadBundle:String(row?.workloadBundle || row?.workload_bundle || row?.groupKey || ''), bundlePriority:Math.max(0, Number(row?.bundlePriority ?? row?.bundle_priority ?? row?.groupRank ?? 0)), isMigrationPlaceholder:row?.isMigrationPlaceholder === true || row?.is_migration_placeholder === true, isActive:row?.isActive !== false && row?.is_active !== false }; }
function getTestSetupById(id){ return labTestSetups.find(row => row.id === String(id || '')) || null; }
function getInstrumentById(id){ return labInstruments.find(row => row.id === String(id || '')) || null; }
function getSetupLabel(setup){ if(!setup) return 'Unassigned'; if(setup.setupKind === 'no_instrument') return 'No instrument required'; if(setup.setupKind === 'migration_pending') return 'Needs instrument'; return getInstrumentById(setup.instrumentId)?.instrumentName || 'Instrument setup'; }
function isSetupAssignable(setup, siteId=selectedLabSiteId){
  if(!setup||setup.splSiteId!==String(siteId||'')||setup.isActive===false||setup.isMigrationPlaceholder)return false;
  if(setup.setupKind==='no_instrument')return !setup.instrumentId;
  if(setup.setupKind!=='instrument'||!setup.instrumentId)return false;
  const instrument=getInstrumentById(setup.instrumentId);
  return !!instrument&&instrument.isActive!==false&&instrument.splSiteId===setup.splSiteId;
}
function getAssignableSetupsForTest(testTypeId, siteId=selectedLabSiteId){ return labTestSetups.filter(setup=>setup.testTypeId===String(testTypeId||'')&&isSetupAssignable(setup,siteId)); }
function rebuildVisibleTestDefinitions(){ const configuredIds = new Set(labTestSetups.filter(setup => setup.splSiteId === selectedLabSiteId && setup.isActive !== false).map(setup => setup.testTypeId)); const visible = getCatalogTestDefinitions().filter(def => def.isActive !== false && configuredIds.has(def.id)); setTestDefinitions(visible); }
function getTestRowDiagnostics(row){ const rawCode = String(row?.testCode || '').trim(); const storedType = String(row?.type || '').trim(); const canonicalFromCode = normalizeTestCode(rawCode); const canonicalFromType = normalizeTestCode(storedType); const canonicalType = canonicalFromCode || canonicalFromType || ''; const codeLooksCanonical = !!rawCode && normalizeCatalogKey(rawCode) === canonicalType; const usedAlias = !!rawCode && !!canonicalFromCode && !codeLooksCanonical; const unmapped = !!rawCode && !canonicalFromCode; const mismatch = !!canonicalFromCode && !!canonicalFromType && canonicalFromCode !== canonicalFromType; const missing = !rawCode && !canonicalFromType; const statusLabel = unmapped ? `Unmapped code: ${rawCode}` : mismatch ? `Mismatch: code maps to ${canonicalFromCode}, stored type is ${canonicalFromType}` : usedAlias ? `Legacy alias mapped to ${canonicalType}` : missing ? 'No test code mapped' : canonicalType ? `Mapped to ${canonicalType}` : 'No mapped test type'; return { rawCode, storedType, canonicalFromCode, canonicalFromType, canonicalType, usedAlias, unmapped, mismatch, missing, isMapped:!!canonicalType && !unmapped, statusLabel }; }
function normalizeHydrocarbonCode(code){ const raw = String(code || '').trim().toUpperCase().replace(/\s+/g,''); if(raw === 'UNKNOWN' || raw === 'UNK') return 'UNKNOWN'; if(/^C(?:10|[1-9])$/.test(raw)) return raw; const numeric = raw.replace(/^C/i,''); return /^(?:10|[1-9])$/.test(numeric) ? `C${numeric}` : ''; }
function getHydrocarbonRank(code){ const normalized = normalizeHydrocarbonCode(code); if(!normalized) return 999; if(normalized === 'UNKNOWN') return 998; return Number(normalized.slice(1)); }
function isLiquidTestCode(code){ const def = getTestDefinitionByKey(normalizeTestCode(code)); return !!def && (def.matrixType === 'Liquid' || def.tone === 'liq'); }
function normalizeSubcontractLab(src){ if(typeof src === 'string') src = { name:src };
const name = String(src?.name || src?.labName || '').trim();
if(!name) return null;
return { id:String(src?.id || `lab-${normalizeAliasToken(name).toLowerCase() || uid()}`), name, isActive:src?.isActive === undefined ? true : src.isActive !== false };
}
function setSubcontractLabs(list){ subcontractLabs = (Array.isArray(list) ? list : []).map(normalizeSubcontractLab).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name)); }
function getSubcontractLabName(labId, fallback = ''){ const lab = subcontractLabs.find(item => item.id === labId); return lab?.name || String(fallback || '').trim() || 'Unassigned Lab'; }
function buildTestRowKey(row, rowIndex = 0){ const id = String(row?.id || '').trim(); if(id) return id; const sampleId = String(row?.sampleId || `UNASSIGNED-${rowIndex + 1}`).trim(); const code = String(row?.testCode || row?.type || '').trim(); return `${sampleId}::${code}::${rowIndex}`; }
function normalizeSubcontractedTests(list){ return (Array.isArray(list) ? list : []).map(item => {
const rowKey = String(item?.rowKey || item?.rowId || item?.id || '').trim();
const labName = String(item?.labName || '').trim();
const labId = String(item?.labId || '').trim();
if(!rowKey || (!labId && !labName)) return null;
return { id:String(item?.id || `sub-${rowKey}`), rowKey, labId, labName, sampleId:String(item?.sampleId || ''), testType:normalizeTestCode(item?.testType || item?.type || item?.testCode) || String(item?.testType || ''), testCode:String(item?.testCode || ''), subcontractedAt:String(item?.subcontractedAt || item?.createdAt || todayISO()) };
}).filter(Boolean);
}
function getAllTestRowsForWO(w){ const testRows = Array.isArray(w?.testRows) ? w.testRows : [];
if(testRows.length){ return testRows.map((row, rowIndex) => ({ ...row, rowKey:buildTestRowKey(row, rowIndex), rowIndex, type:getCanonicalTestTypeForRow(row), testType:getCanonicalTestTypeForRow(row), sampleId:String(row?.sampleId || `UNASSIGNED-${rowIndex + 1}`) })); }
const samples = Array.isArray(w?.samples) ? w.samples : [];
if(samples.length){ const rows = [];
samples.forEach((sample, sampleIndex) => { const codes = Array.isArray(sample?.testCodes) ? sample.testCodes : []; codes.forEach((code, codeIndex) => { const rowIndex = (sampleIndex * 1000) + codeIndex; const testType = normalizeTestCode(code); rows.push({ id:'', rowKey:buildTestRowKey({ sampleId:sample?.sampleId || `UNASSIGNED-${sampleIndex + 1}`, testCode:code }, rowIndex), rowIndex, type:testType, testType, testCode:code || '', sampleId:String(sample?.sampleId || `UNASSIGNED-${sampleIndex + 1}`), cylinderNumber:String(sample?.cylinderNumber || ''), matrix:String(sample?.matrix || ''), hydrocarbon:normalizeHydrocarbonCode(sample?.hydrocarbon), containerType:String(sample?.containerType || ''), received:String(sample?.received || ''), logDate:String(sample?.logDate || ''), dueDate:String(sample?.dueDate || w?.dueDate || '') }); }); });
return rows; }
return [];
}
function getSubcontractMap(w){ return new Map(normalizeSubcontractedTests(w?.subcontractedTests).map(item => [item.rowKey, item])); }
function getActiveTestRowsForWO(w){ const subMap = getSubcontractMap(w); return getAllTestRowsForWO(w).filter(row => !subMap.has(row.rowKey)); }
function getSubcontractedRowsForWO(w){ const allRows = getAllTestRowsForWO(w); const rowMap = new Map(allRows.map(row => [row.rowKey, row])); return normalizeSubcontractedTests(w?.subcontractedTests).map(item => ({ ...item, row:rowMap.get(item.rowKey) || null, labName:getSubcontractLabName(item.labId, item.labName) })).filter(item => item.row || item.testType || item.testCode); }
function isFullySubcontractedWO(w){ const allRows = getAllTestRowsForWO(w); return allRows.length > 0 && getSubcontractedRowsForWO(w).length > 0 && getActiveTestRowsForWO(w).length === 0; }
function getSubcontractLabSummaryForWO(w){ const labs = [...new Set(getSubcontractedRowsForWO(w).map(item => item.labName).filter(Boolean))]; if(!labs.length) return ''; return labs.length === 1 ? labs[0] : 'Multiple Labs'; }
function blankCounts(){ return TEST_CODES.reduce((acc,code)=>{acc[code]=0;
return acc;},{});
}
function calculateCountsFromRows(rows){ const counts = blankCounts(); const taskMinutes = blankCounts(); let minutes = 0; let totalTests = 0; const sampleMap = new Map();
rows.forEach((row, idx) => { const setup = getTestSetupById(row?.testSetupId); if(!setup || setup.isActive === false || setup.splSiteId !== selectedLabSiteId) return; const def = getTestDefinitionById(setup.testTypeId); if(!def) return; const sampleKey = String(row?.sampleId || `ROW_${idx}`).trim() || `ROW_${idx}`; if(!sampleMap.has(sampleKey)) sampleMap.set(sampleKey, []); sampleMap.get(sampleKey).push({ row, setup, def }); });
for(const sampleRows of sampleMap.values()){
  const bundled = new Map(); const standalone = new Map();
  sampleRows.forEach((entry) => { const bundle = String(entry.setup.workloadBundle || '').trim(); if(bundle){ if(!bundled.has(bundle)) bundled.set(bundle, []); bundled.get(bundle).push(entry); } else { const key = `${entry.setup.id}:${entry.def.id}`; if(!standalone.has(key)) standalone.set(key, []); standalone.get(key).push(entry); } });
  bundled.forEach((entries) => { const selected = [...entries].sort((a,b) => b.setup.bundlePriority - a.setup.bundlePriority)[0]; const quantity = selected.setup.workloadCounting === 'perRow' ? entries.filter(entry => entry.setup.id === selected.setup.id).length : 1; const workloadMinutes = quantity * selected.setup.estimatedMinutes; counts[selected.def.key] = (counts[selected.def.key] || 0) + quantity; taskMinutes[selected.def.key] = (taskMinutes[selected.def.key] || 0) + workloadMinutes; totalTests += quantity; minutes += workloadMinutes; });
  standalone.forEach((entries) => { const selected = entries[0]; const quantity = selected.setup.workloadCounting === 'perRow' ? entries.length : 1; const workloadMinutes = quantity * selected.setup.estimatedMinutes; counts[selected.def.key] = (counts[selected.def.key] || 0) + quantity; taskMinutes[selected.def.key] = (taskMinutes[selected.def.key] || 0) + workloadMinutes; totalTests += quantity; minutes += workloadMinutes; });
}
return {counts,taskMinutes,minutes,totalTests}; }
function getWOMetrics(w){ const rows = getActiveTestRowsForWO(w);
if(rows.length) return calculateCountsFromRows(rows);
if(getAllTestRowsForWO(w).length) return {counts:blankCounts(),taskMinutes:blankCounts(),minutes:0,totalTests:0};
const counts = blankCounts();
const taskMinutes = blankCounts();
let minutes = 0;
let totalTests = 0;
const legacyMap = { C6GAS:Number(w.gas || 0), C6LIQ:Number(w.liq || 0), 'GC-BFVC10MZ':Number(w.gc || 0) };
Object.entries(legacyMap).forEach(([key, count]) => { if(!count || !TEST_MINS[key]) return;
counts[key] += count;
totalTests += count;
const workloadMinutes=count * TEST_MINS[key];
taskMinutes[key] += workloadMinutes;
minutes += workloadMinutes; });
return {counts,taskMinutes,minutes,totalTests};
}
const WO_FALLBACK_ASSIGNMENT_KEY = '__WO_TASK__';
function buildScheduleAssignmentKey(testType){ return testType ? String(testType || '') : WO_FALLBACK_ASSIGNMENT_KEY; }
function getScheduleTaskRowsForWO(w){
const testRows = getActiveTestRowsForWO(w);
if(testRows.length){
return testRows.map((row, rowIndex) => { const diag = getTestRowDiagnostics(row); return { sampleId:String(row?.sampleId || `UNASSIGNED-${rowIndex + 1}`), testType:diag.canonicalType || row?.testType || '', matrix:String(row?.matrix || ''), hydrocarbon:normalizeHydrocarbonCode(row?.hydrocarbon), containerType:String(row?.containerType || ''), cylinderNumber:String(row?.cylinderNumber || ''), received:String(row?.received || ''), logDate:String(row?.logDate || ''), rawIndex:Number(row?.rowIndex ?? rowIndex), }; }).filter(row => row.testType);
}
if(getAllTestRowsForWO(w).length) return [];
const samples = Array.isArray(w?.samples) ? w.samples : [];
if(samples.length){
const rows = [];
samples.forEach((sample, sampleIndex) => { const sampleId = String(sample?.sampleId || `UNASSIGNED-${sampleIndex + 1}`); const codes = Array.isArray(sample?.testCodes) ? sample.testCodes : []; codes.forEach((code, codeIndex) => { const testType = normalizeTestCode(code); if(!testType) return; rows.push({ sampleId, testType, matrix:String(sample?.matrix || ''), hydrocarbon:normalizeHydrocarbonCode(sample?.hydrocarbon), containerType:String(sample?.containerType || ''), cylinderNumber:String(sample?.cylinderNumber || ''), received:String(sample?.received || ''), logDate:String(sample?.logDate || ''), rawIndex:(sampleIndex * 1000) + codeIndex, }); }); });
return rows;
}
return [];
}
function getSchedulableTasksForWO(w){
const metrics = getWOMetrics(w);
const assignments = getTestDefinitions().map(def => { const quantity = Number(metrics.counts[def.key] || 0); if(!quantity) return null; const isAutoCalculated = def.matrixType === 'Calculated'; return { assignmentKey:buildScheduleAssignmentKey(def.key), testType:def.key, label:def.label, quantity, taskMinutes:Number(metrics.taskMinutes?.[def.key] || 0), matrixType:def.matrixType || '', sortOrder:Number(def.sortOrder || 0), isFallback:false, assignable:!isAutoCalculated, isAutoCalculated }; }).filter(Boolean).sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
if(assignments.length) return assignments;
return [{ assignmentKey:WO_FALLBACK_ASSIGNMENT_KEY, testType:'', label:'WO Task', quantity:1, taskMinutes:calcM(w), matrixType:getPrimaryMatrixGroup(w), sortOrder:99999, isFallback:true, assignable:true, isAutoCalculated:false }];
}
function aggregateTaskCounts(tasks){ const totals = blankCounts(); (Array.isArray(tasks) ? tasks : []).forEach(task => { if(!task?.testType || totals[task.testType] === undefined) return; totals[task.testType] += Number(task.quantity || 0); }); return totals; }
function normalizePdfAttachment(a){ if(!a || typeof a !== 'object') return null;
const dataUrl = typeof a.dataUrl === 'string' ? a.dataUrl : '';
if(!dataUrl) return null;
return { name: String(a.name || 'attachment.pdf'), type: 'application/pdf', size: Number(a.size || 0), dataUrl }; }
function normalizeStage(src){ const raw = String(src?.stage || '').trim().toLowerCase();
if(raw === WO_STAGE.PENDING) return WO_STAGE.PENDING;
if(raw === WO_STAGE.DONE) return WO_STAGE.DONE;
if(src?.complete) return WO_STAGE.DONE;
return WO_STAGE.RUNNING;
}
function normalizeSharedClientRecord(src, fromRemote = false){ return { id:String(src?.id || ''), clientName:String((fromRemote ? src?.client_name : src?.clientName) || ''), clientCode:normalizeClientCode(fromRemote ? src?.client_code : src?.clientCode), serviceScope:String((fromRemote ? src?.service_scope : src?.serviceScope) || 'Field') }; }
function normalizeSharedProjectRecord(src, fromRemote = false){ return { id:String(src?.id || ''), clientId:String((fromRemote ? src?.client_id : src?.clientId) || ''), projectName:String((fromRemote ? src?.project_name : src?.projectName) || ''), serviceScope:String((fromRemote ? src?.service_scope : src?.serviceScope) || 'Field'), projectStatus:String((fromRemote ? src?.project_status : src?.projectStatus) || 'Active') }; }
function splitSharedEmployeeName(value){ const raw = String(value || '').trim(); if(!raw) return { first:'', last:'' }; if(raw.includes(',')){ const [last, ...firstParts] = raw.split(','); return { first:firstParts.join(',').trim(), last:last.trim() }; } const parts = raw.split(/\s+/).filter(Boolean); if(parts.length <= 1) return { first:parts[0] || '', last:'' }; return { first:parts.slice(0, -1).join(' '), last:parts[parts.length - 1] }; }
function buildSharedEmployeeName(firstName, lastName, fallback = ''){ const first = String(firstName || '').trim(); const last = String(lastName || '').trim(); return [first, last].filter(Boolean).join(' ') || String(fallback || '').trim(); }
function getSharedEmployeeFullName(employee){ return buildSharedEmployeeName(employee?.employeeFirstName, employee?.employeeLastName, employee?.employeeName) || 'Unassigned'; }
function getSharedEmployeeListName(employee){ const first = String(employee?.employeeFirstName || '').trim(); const last = String(employee?.employeeLastName || '').trim(); if(last && first) return `${last}, ${first}`; return last || first || String(employee?.employeeName || '').trim() || 'Unassigned'; }
function getSharedEmployeeHomeSite(employee){ return String(employee?.homeSplSite || LOCAL_SPL_SITE).trim() || LOCAL_SPL_SITE; }
function getSharedEmployeeOptionLabel(employee){ return `${getSharedEmployeeListName(employee)} | ${getSharedEmployeeHomeSite(employee)}`; }
function normalizeSharedEmployeeRecord(src, fromRemote = false){ const activeValue = fromRemote ? src?.is_active : src?.isActive; const record = { id:String(src?.id || ''), employeeFirstName:String((fromRemote ? src?.employee_first_name : src?.employeeFirstName) || ''), employeeLastName:String((fromRemote ? src?.employee_last_name : src?.employeeLastName) || ''), employeeName:String((fromRemote ? src?.employee_name : src?.employeeName) || ''), homeSplSite:String((fromRemote ? src?.home_spl_site : src?.homeSplSite) || LOCAL_SPL_SITE), workScope:String((fromRemote ? src?.work_scope : src?.workScope) || 'Field'), labRole:String((fromRemote ? src?.lab_role : src?.labRole) || ''), fieldRole:String((fromRemote ? src?.field_role : src?.fieldRole) || ''), canSampleTransport:!!(fromRemote ? src?.can_sample_transport : src?.canSampleTransport), isActive:activeValue === undefined || activeValue === null ? true : activeValue === true || activeValue === 'true' || activeValue === 1 || activeValue === '1', phone:String((fromRemote ? src?.phone : src?.phone) || ''), email:String((fromRemote ? src?.email : src?.email) || ''), notes:String((fromRemote ? src?.notes : src?.notes) || '') }; const parsedName = splitSharedEmployeeName(record.employeeName); if(!record.employeeFirstName) record.employeeFirstName = parsedName.first; if(!record.employeeLastName) record.employeeLastName = parsedName.last; record.employeeName = getSharedEmployeeFullName(record); record.homeSplSite = getSharedEmployeeHomeSite(record); return record; }
function getSharedClientRecord(clientId){ return sharedDirectory.clients.find(client => client.id === clientId) || null; }
function getSharedClientRecordByCode(clientCode){ const normalized = normalizeClientCode(clientCode); return normalized ? (sharedDirectory.clients.find(client => client.clientCode === normalized) || null) : null; }
function getSharedProjectRecord(projectId){ return sharedDirectory.projects.find(project => project.id === projectId) || null; }
function getSharedEmployeeRecord(employeeId){ return sharedDirectory.employees.find(employee => employee.id === employeeId) || null; }
function getSharedEmployeeName(employeeId){ const employee = getSharedEmployeeRecord(employeeId); return employee ? getSharedEmployeeListName(employee) : 'Unassigned'; }
function getLabRosterEmployees(){ return sharedDirectory.employees.filter(employee => employee.isActive !== false && ['Lab', 'Both'].includes(employee.workScope || '')); }
function getLabRosterHistoryEmployees(){ return sharedDirectory.employees.filter(employee => ['Lab', 'Both'].includes(employee.workScope || '')); }
function deriveSharedEmployeesFromLegacy(source){
  const technicians = Array.isArray(source?.technicians) ? source.technicians : [];
  return technicians.map(row => normalizeSharedEmployeeRecord({
    id: row?.id || uid(),
    employeeFirstName: row?.employeeFirstName || row?.employee_first_name || '',
    employeeLastName: row?.employeeLastName || row?.employee_last_name || '',
    employeeName: row?.employeeName || row?.employee_name || '',
    homeSplSite: row?.homeSplSite || row?.home_spl_site || LOCAL_SPL_SITE,
    workScope: 'Field',
    labRole: '',
    fieldRole: row?.role || 'Field Tech',
    canSampleTransport: false,
    isActive: true,
    phone: row?.phone || '',
    email: row?.email || '',
    notes: row?.notes || ''
  }));
}
function getWorkOrderClientLabel(workOrder){ return (getSharedClientRecord(String(workOrder?.clientId || '')) || getSharedClientRecordByCode(workOrder?.clientCode || (!workOrder?.clientId ? workOrder?.client : '')))?.clientName || String(workOrder?.client || '').trim() || 'Unassigned client'; }
function getWorkOrderProjectLabel(workOrder){ return getSharedProjectRecord(String(workOrder?.projectId || ''))?.projectName || 'Not linked'; }
function formatSharedClientOptionLabel(client){
  const code = normalizeClientCode(client?.clientCode);
  const name = String(client?.clientName || 'Unnamed client');
  return code ? `${code} | ${name}` : name;
}
async function loadSharedDirectory(){
  try {
    let next = { clients:[], projects:[], employees:[] };
    if(isRemoteStorageMode()){
      const [clients, projects, employees] = await Promise.all([
        window.appAuth.requestJson('/rest/v1/field_clients?select=id,client_name,client_code,service_scope'),
        window.appAuth.requestJson('/rest/v1/field_projects?select=id,client_id,project_name,service_scope,project_status'),
        window.appAuth.requestJson('/rest/v1/employees?select=id,employee_first_name,employee_last_name,employee_name,home_spl_site,work_scope,lab_role,field_role,can_sample_transport,is_active,phone,email,notes')
      ]);
      next = {
        clients:(Array.isArray(clients) ? clients : []).map(row => normalizeSharedClientRecord(row, true)).filter(row => row.id),
        projects:(Array.isArray(projects) ? projects : []).map(row => normalizeSharedProjectRecord(row, true)).filter(row => row.id),
        employees:(Array.isArray(employees) ? employees : []).map(row => normalizeSharedEmployeeRecord(row, true)).filter(row => row.id)
      };
    } else {
      const raw = localStorage.getItem(FIELD_DIRECTORY_STORAGE_KEY);
      if(raw){
        const parsed = JSON.parse(raw);
        next = {
          clients:(Array.isArray(parsed?.clients) ? parsed.clients : []).map(row => normalizeSharedClientRecord(row)).filter(row => row.id),
          projects:(Array.isArray(parsed?.projects) ? parsed.projects : []).map(row => normalizeSharedProjectRecord(row)).filter(row => row.id),
          employees:(Array.isArray(parsed?.employees) && parsed.employees.length ? parsed.employees : deriveSharedEmployeesFromLegacy(parsed)).map(row => normalizeSharedEmployeeRecord(row)).filter(row => row.id)
        };
      }
    }
    next.clients.sort((a, b) => a.clientName.localeCompare(b.clientName));
    next.projects.sort((a, b) => a.projectName.localeCompare(b.projectName));
    next.employees.sort((a, b) => getSharedEmployeeListName(a).localeCompare(getSharedEmployeeListName(b)));
    const signature = JSON.stringify(next);
    if(signature === lastLoadedSharedDirectorySignature) return false;
    sharedDirectory = next;
    lastLoadedSharedDirectorySignature = signature;
    return true;
  } catch (error){
    console.warn('Unable to load shared client/project directory:', error);
    return false;
  }
}
function normalizeWorkOrder(w){ const src = (w && typeof w === 'object') ? w : {};
const stage = normalizeStage(src);
const project = getSharedProjectRecord(String(src.projectId || ''));
const matchedClient = getSharedClientRecord(String(src.clientId || '')) || getSharedClientRecordByCode(src.clientCode) || (!src.clientId ? getSharedClientRecordByCode(src.client) : null);
const resolvedClientId = String(src.clientId || project?.clientId || matchedClient?.id || '');
const resolvedClientCode = normalizeClientCode(src.clientCode || matchedClient?.clientCode || inferClientCodeFromLegacyValue(!src.clientId ? src.client : ''));
return { ...src, id: String(src.id || uid()), number: String(src.number || ''), client: String(src.client || ''), clientCode: resolvedClientCode, clientId: resolvedClientId, projectId: String(src.projectId || ''), location: String(src.location || 'Pittsburgh'), dueDate: src.dueDate || null, priority: PRI[String(src.priority || '').toUpperCase()] !== undefined ? String(src.priority).toUpperCase() : 'NONE', stage, complete: stage === WO_STAGE.DONE, notes: String(src.notes || ''), gas: Number(src.gas || 0), liq: Number(src.liq || 0), gc: Number(src.gc || 0), samples: Array.isArray(src.samples) ? src.samples : [], testRows: Array.isArray(src.testRows) ? src.testRows : [], subcontractedTests:normalizeSubcontractedTests(src.subcontractedTests), pdfAttachment: normalizePdfAttachment(src.pdfAttachment) }; }
function normalizeWorkOrders(list){ if(!Array.isArray(list)) return [];
return list.map(normalizeWorkOrder).filter(w => w.number || w.id); } const calcM = w => getWOMetrics(w).minutes;
const getWOCounts = w => getWOMetrics(w).counts;
const getWOTestTotal = w => getWOMetrics(w).totalTests;
const getWOUnassignedTestCount = w => getActiveTestRowsForWO(w).filter(row => { const setup=getTestSetupById(row?.testSetupId); return !setup || setup.splSiteId!==selectedLabSiteId || setup.isActive===false; }).length;
const fmtM = m => { if(!m)return '';
const h=Math.floor(m/60),n=m%60;
return h===0?`${n}m`:n===0?`${h}h`:`${h}h ${n}m`; };
const fmtMOrZero = m => m ? fmtM(m) : '0m';
const uid = () => 'w'+Date.now()+Math.random().toString(36).slice(2,5);
const todayISO = () => { const d = new Date();
return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const parseDate = s => { if(!s)return null;
const raw = String(s).trim();
const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
const d = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(raw);
d.setHours(0,0,0,0);
return isNaN(d)?null:d; };
const fmtDate = s => { const d=parseDate(s);
return d?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):null; };
const toInputDate = s => { const d = parseDate(s);
if(!d) return '';
const y = d.getFullYear();
const m = String(d.getMonth()+1).padStart(2,'0');
const day = String(d.getDate()).padStart(2,'0');
return `${y}-${m}-${day}`; };
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const inferTypeFromCode = code => normalizeTestCode(code); setTestDefinitions(getDefaultTestDefinitions()); scheduleState = {date:todayISO(),rosterEmployeeIds:[],entries:[],tasks:[]}; (function tick(){ const n=new Date(); document.getElementById('clock').textContent=n.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'}); document.getElementById('datedisp').textContent=n.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}); setTimeout(tick,1000); })();
function clickSort(f){ if(sortState.field===f) sortState.dir=sortState.dir==='asc'?'desc':'asc'; else{sortState.field=f;sortState.dir='asc';} document.getElementById('sort-field').value=f; document.getElementById('sort-dir').value=sortState.dir; render(); }
function sortByPriority(){ sortState = {field:'priority',dir:'asc'}; document.getElementById('sort-field').value='priority'; document.getElementById('sort-dir').value='asc'; render(); }
function getSorted(){ const f=document.getElementById('sort-field').value;
const d=document.getElementById('sort-dir').value; sortState={field:f,dir:d};
const now=new Date();now.setHours(0,0,0,0);
const diff=w=>{const dt=parseDate(w.dueDate);
return dt?Math.round((dt-now)/86400000):9999;};
const arr=[...WOs]; arr.sort((a,b)=>{ let av,bv;
if(f==='priority'){av=PRI[a.priority||'NONE'];bv=PRI[b.priority||'NONE'];} else if(f==='dueDate'||f==='status'){av=diff(a);bv=diff(b);} else if(f==='number'){av=a.number;bv=b.number;} else if(f==='client'){av=getWorkOrderClientLabel(a).toLowerCase();bv=getWorkOrderClientLabel(b).toLowerCase();} else if(f==='assignedTo'){av=getWOAssigneeLabel(a).toLowerCase();bv=getWOAssigneeLabel(b).toLowerCase();} else if(f==='estTime'){av=calcM(a);bv=calcM(b);} else if(TEST_CODES.includes(f)){av=getWOCounts(a)[f]||0;bv=getWOCounts(b)[f]||0;} else {av=0;bv=0;} if(av<bv)return d==='asc'?-1:1;
if(av>bv)return d==='asc'?1:-1;
return 0; }); arr.sort((a,b)=>a.complete===b.complete?0:a.complete?1:-1);
return arr; }
function getStatus(w){ if(w.stage===WO_STAGE.DONE)return{label:'COMPLETE',cls:'sb-done',overdue:false,dl:''};
if(isFullySubcontractedWO(w))return{label:'SUBCONTRACTED',cls:'sb-pending',overdue:false,dl:getSubcontractLabSummaryForWO(w) || 'Outside lab'};
if(w.stage===WO_STAGE.PENDING)return{label:'RESULTS PENDING',cls:'sb-pending',overdue:false,dl:'Waiting for posting/review'};
const d=parseDate(w.dueDate);
if(!d)return{label:'No Due Date',cls:'sb-warn',overdue:false,dl:''};
const dif=Math.round((d-((x=>{x.setHours(0,0,0,0);
return x;})(new Date())))/86400000);
if(dif<0)return{label:'OVERDUE',cls:'sb-danger',overdue:true,dl:`${Math.abs(dif)} day(s) past due`};
if(dif===0)return{label:'DUE TODAY',cls:'sb-warn',overdue:false,dl:'Due today'}; return{label:`${dif}d remaining`,cls:'sb-ok',overdue:false,dl:''}; }
function switchView(view){ const nextView = ['schedule','pending','calendar','complete'].includes(view) ? view : 'queue';
if(appView !== nextView) selectedWorkOrderIds.clear();
appView = nextView;
for(const name of ['queue','pending','schedule','calendar','complete']){
document.getElementById(`${name}-screen`).classList.toggle('active', appView === name);
document.getElementById(`view-${name}-btn`).classList.toggle('active', appView === name);
}
if(appView === 'schedule') renderSchedule(); else render();
}
function getOpenScheduleTaskMap(){ const map = new Map(); getOpenWOsSorted().forEach(wo => { map.set(wo.id, wo); }); return map; }
function buildEmployeeNameLookup(){
const lookup = new Map();
sharedDirectory.employees.forEach(employee => {
[getSharedEmployeeListName(employee), getSharedEmployeeFullName(employee), employee.employeeName].forEach(value => {
const key = String(value || '').trim().toLowerCase();
if(key && !lookup.has(key)) lookup.set(key, employee.id);
});
});
return lookup;
}
function normalizeEmployeeIdValue(value, employeeSet, nameLookup){
const raw = String(value || '').trim();
if(!raw) return '';
if(employeeSet.has(raw)) return raw;
return nameLookup.get(raw.toLowerCase()) || '';
}
function normalizeScheduleAssignmentsForWO(wo, assignments, employeeSet, nameLookup){
const validKeys = new Set(getSchedulableTasksForWO(wo).filter(item => item.assignable !== false).map(item => item.assignmentKey));
const normalized = {};
Object.entries(assignments && typeof assignments === 'object' ? assignments : {}).forEach(([key, value]) => {
const assignmentKey = String(key || '').trim();
const employeeId = normalizeEmployeeIdValue(value, employeeSet, nameLookup);
if(!assignmentKey || !employeeId || !validKeys.has(assignmentKey)) return;
normalized[assignmentKey] = employeeId;
});
return normalized;
}
function getScheduleAssignmentsForWO(wo, assignments = {}){
return getSchedulableTasksForWO(wo).map(item => { const techId = item.assignable === false ? '' : String(assignments?.[item.assignmentKey] || '').trim(); return { ...item, techId, tech:item.assignable === false ? '' : (techId ? getSharedEmployeeName(techId) : '') }; });
}
function collectAssignmentTechs(items){
return [...new Set((Array.isArray(items) ? items : []).filter(item => item?.assignable !== false).map(item => String(item?.tech || '').trim()).filter(Boolean))];
}
function buildAssignmentSummary(items, includeTech = true){
const parts = (Array.isArray(items) ? items : []).map(item => {
const quantity = Number(item?.quantity || 0);
const label = `${item?.label || 'WO Task'}${quantity > 1 ? ` x${quantity}` : ''}`;
if(item?.assignable === false) return includeTech ? `${label} -> Auto-calculated` : `${label} (Auto)`;
return includeTech ? `${label} -> ${item?.tech || 'Unassigned'}` : label;
}).filter(Boolean);
return parts.length ? parts.join(' | ') : 'No test assignments';
}
function normalizeScheduleState(){ if(!scheduleState || typeof scheduleState !== 'object') scheduleState = {};
if(!scheduleState.date) scheduleState.date = todayISO();
if(!Array.isArray(scheduleState.rosterEmployeeIds)) scheduleState.rosterEmployeeIds = Array.isArray(scheduleState.employees) ? scheduleState.employees : [];
if(!Array.isArray(scheduleState.entries)) scheduleState.entries = [];
if(!Array.isArray(scheduleState.tasks)) scheduleState.tasks = [];
const labEmployeeIds = new Set(getLabRosterHistoryEmployees().map(employee => employee.id));
const nameLookup = buildEmployeeNameLookup();
scheduleState.rosterEmployeeIds = [...new Set(scheduleState.rosterEmployeeIds.map(value => normalizeEmployeeIdValue(value, labEmployeeIds, nameLookup)).filter(Boolean))];
const employeeSet = new Set(scheduleState.rosterEmployeeIds);
delete scheduleState.employees;
const runningWOs = getOpenWOsSorted();
const woMap = new Map(runningWOs.map(wo => [wo.id, wo]));
const normalizedEntries = [];
const groupedLegacyEntries = new Map();
const groupedLegacyOrder = [];
const seenWOIds = new Set();
const ensureLegacyGroup = (woId, mode) => {
if(groupedLegacyEntries.has(woId)) return groupedLegacyEntries.get(woId);
const group = { woId, mode, items:[] };
groupedLegacyEntries.set(woId, group);
groupedLegacyOrder.push(group);
return group;
};
scheduleState.entries.forEach((entry) => {
const woId = String(entry?.woId || '').trim();
if(!woId || !woMap.has(woId)) return;
const wo = woMap.get(woId);
const isCurrentShape = entry && typeof entry === 'object' && !entry.taskKey && !Array.isArray(entry.assignees) && entry.assignments && typeof entry.assignments === 'object';
if(isCurrentShape){
if(seenWOIds.has(woId)) return;
normalizedEntries.push({ woId, assignments:normalizeScheduleAssignmentsForWO(wo, entry.assignments, employeeSet, nameLookup), notes:String(entry.notes || '') });
seenWOIds.add(woId);
return;
}
if(entry && typeof entry === 'object' && Array.isArray(entry.assignees)){
const group = ensureLegacyGroup(woId, 'assignees');
group.items.push(entry);
return;
}
if(entry && typeof entry === 'object'){
const group = ensureLegacyGroup(woId, 'tasks');
group.items.push(entry);
}
});
groupedLegacyOrder.forEach(group => {
if(seenWOIds.has(group.woId)) return;
const wo = woMap.get(group.woId);
if(!wo) return;
let notes = '';
let assignments = {};
if(group.mode === 'assignees'){
const legacyAssignees = [...new Set(group.items.flatMap(item => Array.isArray(item?.assignees) ? item.assignees : []).map(name => normalizeEmployeeIdValue(name, employeeSet, nameLookup)).filter(Boolean))];
notes = group.items.map(item => String(item?.notes || '')).find(Boolean) || '';
assignments = {};
getSchedulableTasksForWO(wo).forEach((item, index) => {
const employeeId = legacyAssignees.length ? legacyAssignees[index % legacyAssignees.length] : '';
if(employeeId) assignments[item.assignmentKey] = employeeId;
});
} else {
notes = group.items.map(item => String(item?.notes || '')).find(Boolean) || '';
assignments = {};
group.items.forEach(item => {
const assignmentKey = buildScheduleAssignmentKey(item?.testType || '');
const employeeId = normalizeEmployeeIdValue(item?.tech || item?.employeeId || '', employeeSet, nameLookup);
if(!assignments[assignmentKey] && employeeId) assignments[assignmentKey] = employeeId;
});
}
normalizedEntries.push({ woId:group.woId, assignments:normalizeScheduleAssignmentsForWO(wo, assignments, employeeSet, nameLookup), notes });
seenWOIds.add(group.woId);
});
scheduleState.entries = normalizedEntries;
scheduleState.tasks = scheduleState.tasks.map(task => ({ id: String(task?.id || uid()), employeeId: normalizeEmployeeIdValue(task?.employeeId || task?.employee || '', employeeSet, nameLookup), name: String(task?.name || '').trim(), minutes: Number(task?.minutes || 0) })).filter(task => task.employeeId && employeeSet.has(task.employeeId) && task.name).map(task => ({ ...task, minutes: task.minutes > 0 ? task.minutes : 0 }));
}
function getOpenWOsSorted(){ const arr = WOs.filter(w => w.stage === WO_STAGE.RUNNING && !isFullySubcontractedWO(w));
const now = new Date(); now.setHours(0,0,0,0);
const diff = (w) => { const dt = parseDate(w.dueDate);
return dt ? Math.round((dt - now) / 86400000) : 9999; }; arr.sort((a,b) => { const priA = PRI[a.priority || 'NONE'];
const priB = PRI[b.priority || 'NONE'];
if(priA !== priB) return priA - priB;
const dueA = diff(a);
const dueB = diff(b);
if(dueA !== dueB) return dueA - dueB;
return String(a.number || '').localeCompare(String(b.number || '')); });
return arr;
}
function getScheduleRows(){ normalizeScheduleState();
return scheduleState.entries.map((entry, index) => {
const wo = WOs.find(w => w.id === entry.woId && w.stage === WO_STAGE.RUNNING);
if(!wo) return null;
const assignmentItems = getScheduleAssignmentsForWO(wo, entry.assignments);
const assignedTechs = collectAssignmentTechs(assignmentItems);
const totalMinutes = assignmentItems.reduce((sum, item) => sum + Number(item.taskMinutes || 0), 0);
const assignedMinutes = assignmentItems.reduce((sum, item) => sum + (item.tech ? Number(item.taskMinutes || 0) : 0), 0);
return { entry, wo, order:index + 1, assignmentItems, assignmentMap:{ ...(entry.assignments || {}) }, assignedTechs, totalMinutes, assignedMinutes, unassignedMinutes:Math.max(0, totalMinutes - assignedMinutes), matrixType:getPrimaryMatrixGroup(wo) };
}).filter(Boolean);
}
function buildEmployeePlan(rows){ const plan = new Map(scheduleState.rosterEmployeeIds.map(employeeId => [employeeId, { employeeId, name:getSharedEmployeeName(employeeId), minutes:0, items:[] }]));
const unassigned = {employeeId:'', name:'Unassigned', minutes:0, items:[]};
for(const row of rows){
row.assignmentItems.forEach(item => {
if(item.assignable === false) return;
const ownerId = String(item.techId || '').trim();
const target = ownerId ? (plan.get(ownerId) || { employeeId:ownerId, name:getSharedEmployeeName(ownerId), minutes:0, items:[] }) : unassigned;
if(ownerId && !plan.has(ownerId)) plan.set(ownerId, target);
target.minutes += Number(item.taskMinutes || 0);
target.items.push({ order:row.order, woNumber:row.wo.number, testType:item.label, quantity:Number(item.quantity || 0), minutes:Number(item.taskMinutes || 0) });
});
}
const out = [...plan.values()].filter(p => p.minutes > 0 || scheduleState.rosterEmployeeIds.includes(p.employeeId));
if(unassigned.minutes > 0) out.push(unassigned); out.sort((a,b) => b.minutes - a.minutes);
return out;
}
function getEmployeeTasks(employeeId){ return scheduleState.tasks.filter(task => task.employeeId === employeeId); }
function getWOAssigneeList(w){ const entry = scheduleState.entries.find(item => item.woId === w?.id); if(!entry) return []; const wo = WOs.find(item => item.id === w?.id); if(!wo) return []; return collectAssignmentTechs(getScheduleAssignmentsForWO(wo, entry.assignments)); }
function getWOAssigneeLabel(w){ if(isFullySubcontractedWO(w)) return `Subcontracted - ${getSubcontractLabSummaryForWO(w) || 'Unassigned Lab'}`; const assignees = getWOAssigneeList(w); return assignees.length ? assignees.join(' | ') : 'Unassigned'; }
function getFilteredWorkOrders(){ const showDone = document.getElementById('show-done').checked;
let sorted = getSorted();
if(appView === 'pending') return sorted.filter(w => (w.stage === WO_STAGE.PENDING || isFullySubcontractedWO(w)) && (showDone || !w.complete));
if(showDone) return sorted.filter(w => w.stage !== WO_STAGE.PENDING && !isFullySubcontractedWO(w));
return sorted.filter(w => w.stage === WO_STAGE.RUNNING && !isFullySubcontractedWO(w));
}
function renderWorkOrderCompletion(){
  const search = document.getElementById('complete-wo-search').value.trim().toLowerCase();
  const from = document.getElementById('complete-wo-from').value;
  const through = document.getElementById('complete-wo-through').value;
  const stage = document.getElementById('complete-wo-stage').value;
  const openOrders = WOs.filter(wo => wo.stage !== WO_STAGE.DONE).map(wo => ({
    wo,
    client: getWorkOrderClientLabel(wo),
    dueDate: window.LabWipDates.iso(wo.dueDate),
    subcontracted: isFullySubcontractedWO(wo)
  }));

  const clientFilter = document.getElementById('complete-wo-client');
  const selectedClient = clientFilter.value;
  const clients = [...new Set(openOrders.map(row => row.client))].sort((a,b) => a.localeCompare(b));
  clientFilter.innerHTML = '<option value="">All clients</option>' + clients.map(client =>
    `<option value="${esc(client)}">${esc(client)}</option>`
  ).join('');
  clientFilter.value = clients.includes(selectedClient) ? selectedClient : '';

  const invalidRange = from && through && from > through;
  const rows = invalidRange ? [] : openOrders.filter(({wo, client, dueDate, subcontracted}) =>
    (!clientFilter.value || client === clientFilter.value) &&
    (!stage || (subcontracted ? WO_STAGE.PENDING : wo.stage) === stage) &&
    (!search || wo.number.toLowerCase().includes(search) || client.toLowerCase().includes(search)) &&
    (!(from || through) || (dueDate && (!from || dueDate >= from) && (!through || dueDate <= through)))
  );
  rows.sort((a,b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') || a.wo.number.localeCompare(b.wo.number, undefined, {numeric:true}));
  const emptyMessage = invalidRange ? 'The end date must be on or after the start date.' : 'No open work orders match these filters.';
  document.getElementById('complete-wo-tbody').innerHTML = rows.length ? rows.map(({wo, client, dueDate, subcontracted}) => `
    <tr>
      <td><input type="checkbox" class="work-order-select" value="${esc(wo.id)}" aria-label="Select work order ${esc(wo.number)}" onchange="toggleWorkOrderSelection(this)"></td>
      <td class="wo-num">${esc(wo.number)}</td>
      <td>${esc(client)}</td>
      <td>${esc(fmtDate(dueDate) || 'Not set')}</td>
      <td>${subcontracted ? 'Subcontracted' : wo.stage === WO_STAGE.PENDING ? 'Results Pending' : 'Running'}</td>
    </tr>`).join('') : `<tr><td colspan="5"><div class="empty-state">${emptyMessage}</div></td></tr>`;
  syncWorkOrderSelection();
}
function syncWorkOrderSelection(selectVisible){
  const boxes = [...document.querySelectorAll('#complete-wo-tbody .work-order-select')];
  const visibleIds = new Set(boxes.map(box => box.value));
  for(const id of selectedWorkOrderIds){
    if(!visibleIds.has(id) || selectVisible === false) selectedWorkOrderIds.delete(id);
  }
  for(const box of boxes){
    if(selectVisible === true) selectedWorkOrderIds.add(box.value);
    box.checked = selectedWorkOrderIds.has(box.value);
  }
  const count = selectedWorkOrderIds.size;
  const selectAll = document.getElementById('complete-wo-all');
  selectAll.disabled = boxes.length === 0;
  selectAll.checked = count > 0 && count === boxes.length;
  selectAll.indeterminate = count > 0 && count < boxes.length;
  document.getElementById('complete-wo-count').textContent = `${count} of ${boxes.length} selected`;
  document.getElementById('complete-wo-submit').disabled = count === 0;
}
function toggleWorkOrderSelection(box){
  if(box.checked) selectedWorkOrderIds.add(box.value);
  else selectedWorkOrderIds.delete(box.value);
  syncWorkOrderSelection();
}
function completeSelectedWorkOrders(){
  const selected = WOs.filter(w => selectedWorkOrderIds.has(w.id) && w.stage !== WO_STAGE.DONE);
  if(!selected.length) return;
  const label = selected.length === 1 ? 'work order' : 'work orders';
  if(!confirm(`Mark ${selected.length} selected ${label} complete?`)) return;
  selected.forEach(w => setWorkOrderStage(w, WO_STAGE.DONE));
  selectedWorkOrderIds.clear();
  normalizeScheduleState();
  render();
  scheduleSave();
}
function syncWorkOrderModalActions(id){ const w = id ? WOs.find(x => x.id === id) : null;
const doneBtn = document.getElementById('modal-done-btn');
const moveBtn = document.getElementById('modal-move-btn');
if(doneBtn){ doneBtn.textContent = w?.stage === WO_STAGE.DONE ? 'Reopen' : 'Done'; doneBtn.classList.toggle('done-active', w?.stage === WO_STAGE.DONE); }
if(!moveBtn) return;
if(!w || w.stage === WO_STAGE.DONE){ moveBtn.style.display = 'none'; return; }
moveBtn.style.display = 'inline-flex';
moveBtn.textContent = w.stage === WO_STAGE.PENDING ? 'Move to Running Queue' : 'Move to Results Pending';
}
function setWorkOrderStage(w, stage){
  w.stage = stage;
  w.complete = stage === WO_STAGE.DONE;
}
function moveWorkOrderStage(id, nextStage){ const w = WOs.find(x => x.id === id);
if(!w) return;
setWorkOrderStage(w, nextStage);
normalizeScheduleState();
render();
scheduleSave();
}
function moveWorkOrderStageFromModal(){ if(!editId) return;
const w = WOs.find(x => x.id === editId);
if(!w || w.stage === WO_STAGE.DONE) return;
const nextStage = w.stage === WO_STAGE.PENDING ? WO_STAGE.RUNNING : WO_STAGE.PENDING;
moveWorkOrderStage(editId, nextStage);
syncWorkOrderModalActions(editId);
}
function buildReportData(scope = '__master__'){ const rows = getScheduleRows().map(row => ({ ...row, matrixType:row.matrixType || getPrimaryMatrixGroup(row.wo) }));
const isMaster = !scope || scope === '__master__';
const employeeName = isMaster ? 'Master Report' : getSharedEmployeeName(scope);
const filteredRows = rows.map(row => {
const reportAssignmentItems = isMaster ? row.assignmentItems : row.assignmentItems.filter(item => item.techId === scope);
return { ...row, reportAssignmentItems, reportTechs:collectAssignmentTechs(reportAssignmentItems), reportMinutes:reportAssignmentItems.reduce((sum, item) => sum + Number(item.taskMinutes || 0), 0) };
}).filter(row => isMaster ? true : row.reportAssignmentItems.length > 0);
const gasRows = filteredRows.map(row => {
const gasAssignmentItems = row.reportAssignmentItems.filter(item => normalizeMatrixBucket(item.matrixType) === 'Gas');
if(!gasAssignmentItems.length) return null;
return { ...row, reportAssignmentItems:gasAssignmentItems, reportTechs:collectAssignmentTechs(gasAssignmentItems), reportMinutes:gasAssignmentItems.reduce((sum, item) => sum + Number(item.taskMinutes || 0), 0) };
}).filter(Boolean);
const liquidSampleRows = getLiquidLaneRows(filteredRows, isMaster ? '' : scope);
const plan = buildEmployeePlan(rows);
const filteredPlan = isMaster ? plan : plan.filter(p => p.employeeId === scope);
const reportEmployees = isMaster ? scheduleState.rosterEmployeeIds : [scope];
const taskBuckets = reportEmployees.filter(employeeId => !!employeeId).map(employeeId => ({ employeeId, name:getSharedEmployeeName(employeeId), tasks:getEmployeeTasks(employeeId) }));
const hasTasks = taskBuckets.some(bucket => bucket.tasks.length);
return { isMaster, employeeName, rows, filteredRows, gasRows, liquidSampleRows, plan:filteredPlan, taskBuckets, hasTasks };
}
function renderPrintTargetOptions(){ const select = document.getElementById('print-report-target');
if(!select) return;
const current = select.value || '__master__';
select.innerHTML = ['<option value="__master__">Master Report</option>', ...scheduleState.rosterEmployeeIds.map(employeeId => `<option value="${esc(employeeId)}">${esc(getSharedEmployeeName(employeeId))}</option>`)].join('');
select.value = scheduleState.rosterEmployeeIds.includes(current) || current === '__master__' ? current : '__master__';
}
function renderTaskEmployeeOptions(){ const select = document.getElementById('task-employee-select');
if(!select) return;
const current = select.value || '';
select.innerHTML = ['<option value="">Select employee...</option>', ...scheduleState.rosterEmployeeIds.map(employeeId => `<option value="${esc(employeeId)}">${esc(getSharedEmployeeName(employeeId))}</option>`)].join('');
select.value = scheduleState.rosterEmployeeIds.includes(current) ? current : '';
}
function renderTaskList(){ const taskList = document.getElementById('task-list');
if(!taskList) return;
if(!scheduleState.rosterEmployeeIds.length){ taskList.innerHTML = '<div class="task-empty">Add roster employees before assigning tasks.</div>'; return; }
const buckets = scheduleState.rosterEmployeeIds.map(employeeId => ({ employeeId, name:getSharedEmployeeName(employeeId), tasks:getEmployeeTasks(employeeId) }));
if(!buckets.some(bucket => bucket.tasks.length)){ taskList.innerHTML = '<div class="task-empty">No additional tasks assigned yet.</div>'; return; }
taskList.innerHTML = buckets.filter(bucket => bucket.tasks.length).map(bucket => { const totalMinutes = bucket.tasks.reduce((sum, task) => sum + Number(task.minutes || 0), 0);
return ` <div class="task-card"> <div class="task-card-head"> <div class="task-card-name">${esc(bucket.name)}</div> <div class="task-card-total">${totalMinutes ? fmtMOrZero(totalMinutes) : 'No time set'}</div> </div> <div class="task-card-lines"> ${bucket.tasks.map(task => `<div><span>${esc(task.name)}${task.minutes ? ` (${fmtMOrZero(task.minutes)})` : ''}</span><button class="act-btn" type="button" onclick="removeEmployeeTask('${esc(task.id)}')">Remove</button></div>`).join('')} </div> </div> `;
}).join('');
}
function renderSortFieldOptions(){ const select = document.getElementById('sort-field');
if(!select) return;
const current = sortState.field || select.value || 'priority';
const baseOptions = [
{ value:'priority', label:'Priority' },
{ value:'dueDate', label:'Due Date' },
{ value:'number', label:'WO Number' },
{ value:'client', label:'Client' },
{ value:'assignedTo', label:'Assigned To' },
];
const testOptions = getTestDefinitions().map(def => ({ value:def.key, label:def.label }));
const trailingOptions = [
{ value:'estTime', label:'Est. Time' },
{ value:'status', label:'Status' },
];
select.innerHTML = [...baseOptions, ...testOptions, ...trailingOptions].map(option => `<option value="${esc(option.value)}">${esc(option.label)}</option>`).join('');
select.value = [...baseOptions, ...testOptions, ...trailingOptions].some(option => option.value === current) ? current : 'priority';
sortState.field = select.value;
}
function renderWorkOrderTableHeaders(){ const buildHeader = () => COLUMN_DEFS.map(col => { if(FIXED_COLUMN_KEYS.includes(col.key) || TRAILING_COLUMN_KEYS.includes(col.key)){ return `<th class="sortable col-${col.key}" onclick="clickSort('${col.key}')">${esc(col.label)}</th>`; } const def = getTestDefinitionByKey(col.key); const meta = def ? getTestHeaderMeta(def) : ''; return `<th class="num sortable col-${col.key}" onclick="clickSort('${col.key}')">${esc(col.label)}<br><span style="font-size:9px;font-weight:400;color:#4a5568">${esc(meta)}</span></th>`; }).join(''); const queueHead = document.getElementById('wo-table-head'); const pendingHead = document.getElementById('pending-wo-table-head'); if(queueHead) queueHead.innerHTML = `<tr>${buildHeader()}</tr>`; if(pendingHead) pendingHead.innerHTML = `<tr>${buildHeader()}</tr>`; }
function renderTestTypeOptions(){ const options = getTestDefinitions().map(def => `<option value="${esc(def.key)}">${esc(def.label)}</option>`).join(''); ['f-test-type'].forEach(id => { const select = document.getElementById(id); if(!select) return; const current = select.value; const normalizedCurrent = normalizeTestCode(current); select.innerHTML = options; select.value = getTestDefinitionByKey(current)?.key || getTestDefinitionByKey(normalizedCurrent)?.key || getDefaultTestKey(); }); }
function renderTestCatalogList(){ const container = document.getElementById('test-catalog-list');
if(!container) return;
container.innerHTML = getTestDefinitions().map(def => { const detail = [`${def.minutes} min`, def.countMode === 'perRow' ? 'per row' : 'per sample', def.groupKey ? `group ${def.groupKey} rank ${def.groupRank}` : 'standalone'].join(' | '); return `<div style="border:1px solid var(--border);border-radius:6px;padding:8px;background:var(--surface);"> <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;"> <div> <div style="color:var(--text);font-family:var(--sans);font-size:14px;">${esc(def.label)}</div> <div style="color:var(--muted);font-family:var(--mono);font-size:11px;">${esc(def.key)} | ${esc(detail)}</div> </div> <button type="button" class="act-btn" onclick="editTestCatalogEntry('${esc(def.id)}')">Edit</button> </div> </div>`; }).join('');
}
function renderDynamicTestUI(){ renderSortFieldOptions(); renderWorkOrderTableHeaders(); renderTestTypeOptions(); renderColumnSelector(); applyColumnVisibility(); }
function initColumnVisibility(){ const defaults = {}; COLUMN_DEFS.forEach(col => { defaults[col.key] = true; }); try { const raw = localStorage.getItem(COLUMN_STORAGE_KEY);
const parsed = raw ? JSON.parse(raw) : {}; columnVisibility = {...defaults, ...(parsed && typeof parsed === 'object' ? parsed : {})}; } catch { columnVisibility = defaults; }
reconcileColumnVisibility();
}
function getVisibleColumnCount(){ return COLUMN_DEFS.filter(col => col.fixed || columnVisibility[col.key] !== false).length;
}
function persistColumnVisibility(){ try { localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(columnVisibility)); } catch {}
}
function applyColumnVisibility(){ COLUMN_DEFS.forEach(col => { const visible = col.fixed ? true : columnVisibility[col.key] !== false; document.querySelectorAll(`.col-${col.key}`).forEach(el => { el.style.display = visible ? '' : 'none'; }); });
const tbl = document.getElementById('wo-table');
if(tbl){ const width = COLUMN_DEFS.reduce((sum,col)=> sum + (columnVisibility[col.key] !== false ? col.width : 0), 0); tbl.style.minWidth = `${Math.max(520, width)}px`; }
}
function renderColumnSelector(){ const grid = document.getElementById('column-grid');
if(!grid) return; grid.innerHTML = COLUMN_DEFS.filter(col => !col.fixed).map(col => ` <label class="column-opt"> <input type="checkbox" ${columnVisibility[col.key] === false ? '' : 'checked'} onchange="setColumnVisibility('${col.key}', this.checked)"> <span>${col.label}</span> </label> `).join('');
}
function showAllColumns(){ COLUMN_DEFS.forEach(col => { if(!col.fixed) columnVisibility[col.key] = true; }); applyColumnVisibility(); persistColumnVisibility(); render(); renderColumnSelector(); }
function showColumnsWithData(){ const visibleWorkOrders = getFilteredWorkOrders(); const testColumnsWithData = new Set(); visibleWorkOrders.forEach(w => { const counts = getWOCounts(w); TEST_CODES.forEach(code => { if(Number(counts?.[code] || 0) > 0) testColumnsWithData.add(code); }); }); COLUMN_DEFS.forEach(col => { if(col.fixed) return; columnVisibility[col.key] = TEST_CODES.includes(col.key) ? testColumnsWithData.has(col.key) : true; }); applyColumnVisibility(); persistColumnVisibility(); render(); renderColumnSelector(); }
function toggleColumnSelector(){ const panel = document.getElementById('column-panel'); panel.classList.toggle('open');
}
function setColumnVisibility(code, isVisible){ const colDef = COLUMN_DEFS.find(col => col.key === code);
if(colDef?.fixed) return;
const next = {...columnVisibility, [code]: !!isVisible};
const visibleCount = COLUMN_DEFS.filter(col => col.fixed || next[col.key] !== false).length;
if(visibleCount === 0) return; columnVisibility = next; applyColumnVisibility(); persistColumnVisibility(); render();
}
function aggregateCounts(workOrders){ const totals = blankCounts(); workOrders.forEach(w => { const counts = getWOCounts(w); TEST_CODES.forEach(code => { totals[code] += counts[code] || 0; }); });
return totals;
}
function formatCountsSummary(counts){ const parts = getTestDefinitions().map(def => ({label:getTestShortLabel(def.key), value:Number(counts[def.key] || 0)})).filter(item => item.value > 0).map(item => `${item.label} ${item.value}`);
return parts.length ? parts.join(' | ') : 'None'; }
function normalizeMatrixBucket(raw){ const m = (raw || '').toString().trim().toLowerCase();
if(!m) return '';
if(m.includes('condensate') || m === 'cond') return 'Liquid';
if(m.includes('gas')) return 'Gas';
if(m.includes('oil') || m.includes('liq')) return 'Liquid';
return ''; }
function isLiquidSampleRecord(sample){ return normalizeMatrixBucket(sample?.matrix) === 'Liquid'; }
function isLiquidScheduleTask(task){ if(!task || task.isFallback) return false; if(task.matrixType === 'Liquid') return true; if(normalizeMatrixBucket(task.matrixType) === 'Liquid') return true; if(normalizeMatrixBucket(task.matrix) === 'Liquid') return true; return !!task.testType && isLiquidTestCode(task.testType); }
function getLiquidSamplesForWO(w){ const rows = getActiveTestRowsForWO(w); const grouped = new Map(); rows.forEach((row, rowIndex) => { const sampleId = String(row?.sampleId || `UNASSIGNED-${rowIndex + 1}`); if(!grouped.has(sampleId)) grouped.set(sampleId, { sampleId, matrix:String(row?.matrix || ''), hydrocarbon:normalizeHydrocarbonCode(row?.hydrocarbon), sourceIndex:Number(row?.rowIndex ?? rowIndex), hasLiquidTest:false }); const sample = grouped.get(sampleId); if(!sample.matrix) sample.matrix = String(row?.matrix || ''); if(!sample.hydrocarbon) sample.hydrocarbon = normalizeHydrocarbonCode(row?.hydrocarbon); if(isLiquidTestCode(row?.testCode || row?.type || row?.testType)) sample.hasLiquidTest = true; }); return [...grouped.values()].filter(sample => isLiquidSampleRecord(sample) || sample.hasLiquidTest); }
function getLiquidLaneRows(scheduleRows, techScope = ''){ const grouped = new Map(); scheduleRows.forEach(row => { const taskRows = getScheduleTaskRowsForWO(row.wo); const liquidSamples = getLiquidSamplesForWO(row.wo); liquidSamples.forEach(sample => { const liquidTypes = [...new Set(taskRows.filter(task => String(task.sampleId || '') === String(sample.sampleId || '') && isLiquidScheduleTask(task)).map(task => task.testType).filter(Boolean))]; const techIds = new Set(); liquidTypes.forEach(testType => { const techId = String(row.assignmentMap?.[buildScheduleAssignmentKey(testType)] || '').trim(); if(techId && (!techScope || techId === techScope)) techIds.add(techId); }); if(techScope && !techIds.size) return; const key = `${row.wo.id}::${sample.sampleId}`; if(!grouped.has(key)) grouped.set(key, { wo:row.wo, scheduleOrder:row.order, sampleId:String(sample.sampleId || 'UNASSIGNED'), hydrocarbon:sample.hydrocarbon || '', hydrocarbonRank:getHydrocarbonRank(sample.hydrocarbon), sourceIndex:Number(sample.sourceIndex || 0), techIds:new Set(), }); const lane = grouped.get(key); lane.scheduleOrder = Math.min(lane.scheduleOrder, row.order); if(!lane.hydrocarbon && sample.hydrocarbon) lane.hydrocarbon = sample.hydrocarbon; lane.hydrocarbonRank = getHydrocarbonRank(lane.hydrocarbon); lane.sourceIndex = Math.min(lane.sourceIndex, Number(sample.sourceIndex || 0)); techIds.forEach(employeeId => lane.techIds.add(employeeId)); }); }); const laneRows = [...grouped.values()]; laneRows.sort((a,b) => { if(a.hydrocarbonRank !== b.hydrocarbonRank) return a.hydrocarbonRank - b.hydrocarbonRank; if(a.scheduleOrder !== b.scheduleOrder) return a.scheduleOrder - b.scheduleOrder; if(a.sourceIndex !== b.sourceIndex) return a.sourceIndex - b.sourceIndex; return a.sampleId.localeCompare(b.sampleId); }); return laneRows.map((row, index) => ({ ...row, assignees:[...row.techIds].map(employeeId => getSharedEmployeeName(employeeId)).filter(Boolean), laneOrder:index + 1 })); }
function updateSampleHydrocarbon(woId, sampleId, hydrocarbon){ const wo = WOs.find(item => item.id === woId); if(!wo) return; const nextCode = normalizeHydrocarbonCode(hydrocarbon); if(Array.isArray(wo.samples)){ wo.samples.forEach(sample => { if(String(sample?.sampleId || '') === String(sampleId || '')) sample.hydrocarbon = nextCode; }); } if(Array.isArray(wo.testRows)){ wo.testRows.forEach(row => { if(String(row?.sampleId || '') === String(sampleId || '')) row.hydrocarbon = nextCode; }); } render(); scheduleSave(); }
function getPrimaryMatrixGroup(w){ let gas = 0;
let liquid = 0;
const rows = getActiveTestRowsForWO(w);
if(rows.length){ for(const r of rows){ const bucket = normalizeMatrixBucket(r.matrix);
if(bucket==='Gas') gas += 1; else if(bucket==='Liquid') liquid += 1; } } else if(!getAllTestRowsForWO(w).length){ gas = Number(w.gas || 0); liquid = Number(w.liq || 0); } if(gas===0 && liquid===0) return 'Unknown Matrix';
return gas >= liquid ? 'Gas' : 'Liquid'; }
function getSubcontractEligibleWorkOrders(){ return WOs.filter(w => w.stage !== WO_STAGE.DONE && getAllTestRowsForWO(w).length > 0).sort((a,b)=>String(a.number || '').localeCompare(String(b.number || ''))); }
function renderSubcontractLabOptions(){ const select = document.getElementById('subcontract-lab-select');
if(!select) return;
const current = select.value || '';
select.innerHTML = ['<option value="">Select lab...</option>', ...subcontractLabs.filter(lab => lab.isActive !== false).map(lab => `<option value="${esc(lab.id)}">${esc(lab.name)}</option>`)].join('');
select.value = subcontractLabs.some(lab => lab.id === current) ? current : '';
}
function renderSubcontractWorkOrderOptions(){ const select = document.getElementById('subcontract-wo-select');
if(!select) return;
const current = subcontractModalWOId || select.value || '';
const options = getSubcontractEligibleWorkOrders();
select.innerHTML = ['<option value="">Select work order...</option>', ...options.map(wo => `<option value="${esc(wo.id)}">${esc(wo.number || 'WO')} | ${esc(getWorkOrderClientLabel(wo))}</option>`)].join('');
select.value = options.some(wo => wo.id === current) ? current : '';
subcontractModalWOId = select.value || '';
}
function getSubcontractRowLabel(row){ const testType = row?.testType || getCanonicalTestTypeForRow(row) || '';
const testLabel = testType ? getTestLabel(testType) : (row?.testCode || 'Unmapped Test');
return `${testLabel}${row?.testCode && row.testCode !== testLabel ? ` | ${row.testCode}` : ''}`;
}
function renderSubcontractTestList(){ const list = document.getElementById('subcontract-test-list');
const summary = document.getElementById('subcontract-modal-summary');
if(!list || !summary) return;
const wo = WOs.find(item => item.id === subcontractModalWOId);
if(!wo){ summary.textContent = 'Select a work order to view imported tests.'; list.innerHTML = '<div class="schedule-empty">No work order selected.</div>'; return; }
const rows = getAllTestRowsForWO(wo);
const subMap = getSubcontractMap(wo);
const grouped = new Map();
rows.forEach(row => { const sampleId = String(row.sampleId || 'UNASSIGNED'); if(!grouped.has(sampleId)) grouped.set(sampleId, []); grouped.get(sampleId).push(row); });
summary.textContent = `${rows.length} imported test row(s) | ${getActiveTestRowsForWO(wo).length} remaining in-house | ${getSubcontractedRowsForWO(wo).length} subcontracted`;
list.innerHTML = [...grouped.entries()].map(([sampleId, sampleRows]) => {
const items = sampleRows.map(row => { const sub = subMap.get(row.rowKey); const subLabel = sub ? `Subcontracted - ${esc(getSubcontractLabName(sub.labId, sub.labName))}` : 'In-house'; return ` <label class="subcontract-test-row ${sub ? 'is-subcontracted' : ''}"> <input type="checkbox" value="${esc(row.rowKey)}" ${sub ? 'checked' : ''}> <span> <strong>${esc(getSubcontractRowLabel(row))}</strong> <em>Sample ${esc(sampleId)} | ${esc(row.matrix || 'Unknown Matrix')} | ${esc(row.cylinderNumber || '')}</em> </span> <small>${subLabel}</small> </label> `; }).join('');
return `<div class="subcontract-sample-group"><div class="subcontract-sample-head">Sample ${esc(sampleId)}</div>${items}</div>`;
}).join('') || '<div class="schedule-empty">No imported test rows are attached to this work order.</div>';
}
function openSubcontractModal(woId = ''){ renderSubcontractLabOptions(); subcontractModalWOId = String(woId || subcontractModalWOId || '').trim(); renderSubcontractWorkOrderOptions(); renderSubcontractTestList(); document.getElementById('subcontract-overlay')?.classList.add('open'); }
function closeSubcontractModal(){ document.getElementById('subcontract-overlay')?.classList.remove('open'); subcontractModalWOId = ''; }
function onSubcontractWorkOrderChange(value){ subcontractModalWOId = String(value || ''); renderSubcontractTestList(); }
function setAllSubcontractChecks(checked){ document.querySelectorAll('#subcontract-test-list input[type=checkbox]').forEach(input => { input.checked = !!checked; }); }
function addSubcontractLabFromModal(){ const input = document.getElementById('subcontract-new-lab');
const name = String(input?.value || '').trim();
if(!name){ alert('Lab name is required.'); return; }
const existing = subcontractLabs.find(lab => lab.name.toLowerCase() === name.toLowerCase());
if(existing){ renderSubcontractLabOptions(); document.getElementById('subcontract-lab-select').value = existing.id; if(input) input.value = ''; return; }
const lab = normalizeSubcontractLab({ id:`lab-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, name, isActive:true });
subcontractLabs.push(lab);
subcontractLabs.sort((a,b)=>a.name.localeCompare(b.name));
renderSubcontractLabOptions();
document.getElementById('subcontract-lab-select').value = lab.id;
if(input) input.value = '';
scheduleSave();
}
function syncWorkOrderStageAfterSubcontract(w){ if(!w || w.stage === WO_STAGE.DONE) return;
w.subcontractedTests = normalizeSubcontractedTests(w.subcontractedTests);
if(isFullySubcontractedWO(w)){ w.stage = WO_STAGE.PENDING; w.complete = false; return; }
if(w.stage === WO_STAGE.PENDING && getSubcontractedRowsForWO(w).length){ w.stage = WO_STAGE.RUNNING; w.complete = false; }
}
function saveSubcontractSelection(){ const wo = WOs.find(item => item.id === subcontractModalWOId);
if(!wo){ alert('Select a work order.'); return; }
const labId = String(document.getElementById('subcontract-lab-select')?.value || '').trim();
const lab = subcontractLabs.find(item => item.id === labId);
if(!lab){ alert('Select or add a subcontract lab.'); return; }
const selectedKeys = [...document.querySelectorAll('#subcontract-test-list input[type=checkbox]:checked')].map(input => String(input.value || '').trim()).filter(Boolean);
if(!selectedKeys.length){ alert('Select at least one test to subcontract.'); return; }
const rows = new Map(getAllTestRowsForWO(wo).map(row => [row.rowKey, row]));
const existing = new Map(normalizeSubcontractedTests(wo.subcontractedTests).map(item => [item.rowKey, item]));
selectedKeys.forEach(rowKey => { const row = rows.get(rowKey); if(!row) return; const testType = row.testType || getCanonicalTestTypeForRow(row); existing.set(rowKey, { ...(existing.get(rowKey) || {}), id:existing.get(rowKey)?.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, rowKey, labId:lab.id, labName:lab.name, sampleId:String(row.sampleId || ''), testType, testCode:String(row.testCode || getTestLabel(testType) || ''), subcontractedAt:existing.get(rowKey)?.subcontractedAt || todayISO() }); });
wo.subcontractedTests = [...existing.values()];
syncWorkOrderStageAfterSubcontract(wo);
normalizeScheduleState();
closeSubcontractModal();
render();
scheduleSave();
}
function buildSubcontractedWorkRows(){ const rows = [];
WOs.forEach(wo => { const grouped = new Map(); getSubcontractedRowsForWO(wo).forEach(item => { const labName = item.labName || 'Unassigned Lab'; const labKey = item.labId || labName; const key = `${wo.id}::${labKey}`; if(!grouped.has(key)) grouped.set(key, { wo, labKey, labName, items:[], sampleIds:new Set(), testLabels:new Set(), dates:[] }); const group = grouped.get(key); group.items.push(item); if(item.sampleId || item.row?.sampleId) group.sampleIds.add(item.sampleId || item.row?.sampleId); const testType = item.testType || item.row?.testType || getCanonicalTestTypeForRow(item.row); group.testLabels.add(testType ? getTestLabel(testType) : (item.testCode || 'Unmapped Test')); if(item.subcontractedAt) group.dates.push(item.subcontractedAt); }); grouped.forEach(group => rows.push(group)); });
rows.sort((a,b) => { const ad = parseDate(a.wo.dueDate)?.getTime() || 9999999999999; const bd = parseDate(b.wo.dueDate)?.getTime() || 9999999999999; if(ad !== bd) return ad - bd; return String(a.wo.number || '').localeCompare(String(b.wo.number || '')); });
return rows;
}
function renderSubcontractedWorkOrders(){ const container = document.getElementById('subcontracted-work-list');
if(!container) return;
const rows = buildSubcontractedWorkRows();
if(!rows.length){ container.innerHTML = '<div class="schedule-empty">No subcontracted tests yet.</div>'; return; }
container.innerHTML = `<div class="subcontract-table-wrap"><table class="subcontract-table"><thead><tr><th>WO</th><th>Client</th><th>Lab</th><th>Tests</th><th>Samples</th><th>Due Date</th><th>Subcontract Date</th><th>Actions</th></tr></thead><tbody>${rows.map(row => { const dateValue = row.dates.sort()[0] || ''; return `<tr><td><button type="button" class="subcontract-link" onclick="openModal('${esc(row.wo.id)}')">${esc(row.wo.number || '')}</button></td><td>${esc(getWorkOrderClientLabel(row.wo))}</td><td>${esc(row.labName)}</td><td>${esc([...row.testLabels].join(' | '))}</td><td>${esc([...row.sampleIds].filter(Boolean).join(' | ') || 'Unassigned')}</td><td>${esc(fmtDate(row.wo.dueDate) || 'Not set')}</td><td>${esc(fmtDate(dateValue) || dateValue || 'Not set')}</td><td><button type="button" class="act-btn" onclick="openSubcontractModal('${esc(row.wo.id)}')">Edit</button><button type="button" class="act-btn" onclick="undoSubcontractGroup('${esc(row.wo.id)}','${encodeURIComponent(row.labKey)}')">Undo</button></td></tr>`; }).join('')}</tbody></table></div>`;
}
function undoSubcontractGroup(woId, labKeyEncoded){ const wo = WOs.find(item => item.id === woId);
if(!wo) return;
const labKey = decodeURIComponent(String(labKeyEncoded || ''));
const labName = getSubcontractLabName(labKey, labKey);
if(!confirm(`Remove subcontracted tests for ${labName}?`)) return;
const wasFullySubcontracted = isFullySubcontractedWO(wo);
wo.subcontractedTests = normalizeSubcontractedTests(wo.subcontractedTests).filter(item => (item.labId || getSubcontractLabName(item.labId, item.labName)) !== labKey);
if(wasFullySubcontracted && wo.stage === WO_STAGE.PENDING){ wo.stage = WO_STAGE.RUNNING; wo.complete = false; }
syncWorkOrderStageAfterSubcontract(wo);
normalizeScheduleState();
render();
scheduleSave();
}
function renderSchedule(){ normalizeScheduleState();
const schedDate = document.getElementById('sched-date');
if(schedDate) schedDate.value = scheduleState.date || todayISO();
const employeeInput = document.getElementById('employee-input');
if(employeeInput){
const current = employeeInput.value || '';
employeeInput.innerHTML = ['<option value="">Select employee...</option>', ...getLabRosterEmployees().map(employee => `<option value="${esc(employee.id)}">${esc(getSharedEmployeeOptionLabel(employee))}</option>`)].join('');
employeeInput.value = getLabRosterEmployees().some(employee => employee.id === current) ? current : '';
}
renderPrintTargetOptions();
renderTaskEmployeeOptions();
const employeeList = document.getElementById('employee-list');
if(!scheduleState.rosterEmployeeIds.length){ employeeList.innerHTML = '<span class="split-hint">No employees on the daily roster yet.</span>'; } else { employeeList.innerHTML = scheduleState.rosterEmployeeIds.map((employeeId, idx) => ` <span class="employee-chip">${esc(getSharedEmployeeName(employeeId))} <button title="Remove employee" onclick="removeEmployee(${idx})">x</button></span> `).join(''); }
const openWOs = getOpenWOsSorted();
const rows = getScheduleRows();
const scheduledWOIds = new Set(rows.map(row => row.wo.id));
const unscheduledWOs = openWOs.filter(wo => !scheduledWOIds.has(wo.id));
const scheduledCounts = aggregateTaskCounts(rows.flatMap(row => row.assignmentItems));
const unscheduledCounts = aggregateTaskCounts(unscheduledWOs.flatMap(wo => getSchedulableTasksForWO(wo)));
document.getElementById('sch-wo').textContent = rows.length;
document.getElementById('sch-unscheduled').textContent = unscheduledWOs.length;
document.getElementById('sch-time').textContent = fmtMOrZero(rows.reduce((sum, row) => sum + row.totalMinutes, 0));
document.getElementById('sch-employees').textContent = scheduleState.rosterEmployeeIds.length;
const testSummaryEl = document.getElementById('schedule-test-summary');
if(testSummaryEl){ testSummaryEl.innerHTML = ` <div><strong>Scheduled:</strong> ${formatCountsSummary(scheduledCounts)}</div> <div class="test-summary-line"><strong>Remaining:</strong> ${formatCountsSummary(unscheduledCounts)}</div> `; }
renderSubcontractedWorkOrders();
const unscheduledList = document.getElementById('unscheduled-list');
if(!unscheduledWOs.length){
unscheduledList.innerHTML = '<div class="schedule-empty">All open work orders are already on the run order.</div>';
} else {
unscheduledList.innerHTML = unscheduledWOs.map(wo => {
const assignments = getSchedulableTasksForWO(wo);
return ` <div class="schedule-item task-group-item"> <div class="schedule-item-main"> <div class="run-rank">WO</div> <div> <div class="schedule-title">${esc(wo.number)}</div> <div class="schedule-sub">${esc(getWorkOrderClientLabel(wo))}${wo.projectId ? ` | ${esc(getWorkOrderProjectLabel(wo))}` : ''} | Priority ${esc(wo.priority || 'NONE')} | ${fmtDate(wo.dueDate) || 'No due date'}</div> <div class="schedule-sub">${fmtMOrZero(calcM(wo))} total | ${getWOTestTotal(wo)} total test units</div> </div> <button class="act-btn" onclick="addToSchedule('${esc(wo.id)}')">Schedule WO</button> </div> <div class="schedule-task-list"> ${assignments.map(item => ` <div class="schedule-task-row"> <div> <div class="schedule-task-name">${esc(item.label)}${item.quantity > 1 ? ` | Qty ${item.quantity}` : ''}</div> <div class="schedule-sub">${fmtMOrZero(item.taskMinutes)} | ${esc(item.matrixType || 'Unknown Matrix')}</div> </div> </div> `).join('')} </div> </div> `;
}).join('');
}
const scheduledList = document.getElementById('scheduled-list');
if(!rows.length){
scheduledList.innerHTML = '<div class="schedule-empty">No run order set yet. Add work orders from the left panel.</div>';
} else {
scheduledList.innerHTML = rows.map((row, index) => {
const assigneeLabel = row.assignedTechs.length ? row.assignedTechs.join(', ') : 'Unassigned';
const assignmentRows = row.assignmentItems.map(item => {
if(item.assignable === false){
return ` <div class="schedule-task-row"> <div> <div class="schedule-task-name">${esc(item.label)}${item.quantity > 1 ? ` | Qty ${item.quantity}` : ''}</div> <div class="schedule-sub">${fmtMOrZero(item.taskMinutes)} | Auto-calculated | ${esc(item.matrixType || 'Unknown Matrix')}</div> </div> <div class="schedule-assignees"><span class="split-hint">Automatic</span></div> </div> `;
}
const techButtons = scheduleState.rosterEmployeeIds.length ? scheduleState.rosterEmployeeIds.map((employeeId, empIndex) => {
const active = item.techId === employeeId;
return `<button type="button" class="assignee-btn ${active ? 'on' : ''}" onclick="assignWorkOrderTest(${index}, '${esc(item.assignmentKey)}', ${empIndex})">${esc(getSharedEmployeeName(employeeId))}</button>`;
}).join('') : '<span class="split-hint">Add roster employees above to assign this test type.</span>';
return ` <div class="schedule-task-row"> <div> <div class="schedule-task-name">${esc(item.label)}${item.quantity > 1 ? ` | Qty ${item.quantity}` : ''}</div> <div class="schedule-sub">${fmtMOrZero(item.taskMinutes)} | ${esc(item.tech || 'Unassigned')} | ${esc(item.matrixType || 'Unknown Matrix')}</div> </div> <div class="schedule-assignees">${techButtons}</div> </div> `;
}).join('');
return ` <div class="schedule-item run-item" draggable="true" data-index="${index}" ondragstart="onScheduleDragStart(event)" ondragover="onScheduleDragOver(event)" ondrop="onScheduleDrop(event)" ondragend="onScheduleDragEnd()"> <div class="schedule-item-main"> <div class="run-rank">#${row.order}</div> <div> <div class="schedule-title">${esc(row.wo.number)} | ${esc(getWorkOrderClientLabel(row.wo))}</div> <div class="schedule-sub">${row.wo.projectId ? `${esc(getWorkOrderProjectLabel(row.wo))} | ` : ''}Priority ${esc(row.wo.priority || 'NONE')} | Due ${fmtDate(row.wo.dueDate) || 'Not set'} | ${fmtMOrZero(row.totalMinutes)}</div> <div class="schedule-sub">${esc(assigneeLabel)} | ${esc(buildAssignmentSummary(row.assignmentItems, false))}</div> </div> <button class="act-btn" onclick="removeFromSchedule(${index})">Remove</button> </div> <div class="schedule-task-list">${assignmentRows}</div> <div class="schedule-notes"> <textarea placeholder="Work order notes..." oninput="updateScheduleNotes(${index}, this.value)">${esc(row.entry.notes || '')}</textarea> </div> </div> `;
}).join('');
}
const liquidLaneList = document.getElementById('liquid-lane-list');
if(liquidLaneList){ const liquidLaneRows = getLiquidLaneRows(rows); if(!liquidLaneRows.length){ liquidLaneList.innerHTML = '<div class="schedule-empty">No scheduled liquid samples yet.</div>'; } else { liquidLaneList.innerHTML = liquidLaneRows.map(row => { const options = ['<option value="">Set hydrocarbon...</option>', ...HYDROCARBON_OPTIONS.map(code => `<option value="${code}" ${row.hydrocarbon === code ? 'selected' : ''}>${code === 'UNKNOWN' ? 'Unknown' : code}</option>`)].join(''); const rankLabel = row.hydrocarbon === 'UNKNOWN' ? 'Unknown' : (row.hydrocarbon || 'Unset'); const assigneeLabel = row.assignees.length ? row.assignees.join(', ') : 'Unassigned'; return ` <div class="schedule-item liquid-lane-item ${row.hydrocarbon ? '' : 'missing-hydrocarbon'}"> <div class="schedule-item-main"> <div class="run-rank">L${row.laneOrder}</div> <div> <div class="schedule-title">${esc(row.wo.number)} | Sample ${esc(row.sampleId)}</div> <div class="schedule-sub">${esc(getWorkOrderClientLabel(row.wo))} | Queue #${row.scheduleOrder} | ${esc(assigneeLabel)}</div> <div class="schedule-sub">Hydrocarbon ${esc(rankLabel)} | Liquid lane sorted lightest to heaviest</div> </div> <select class="form-input hydrocarbon-select" onchange="updateSampleHydrocarbon('${esc(row.wo.id)}','${esc(row.sampleId)}', this.value)">${options}</select> </div> </div> `; }).join(''); } }
const plan = buildEmployeePlan(rows);
const planNode = document.getElementById('employee-plan');
const planSummary = document.getElementById('employee-plan-summary');
if(planSummary){ const totalPlan = plan.reduce((sum, p) => sum + p.minutes, 0); planSummary.textContent = `${plan.length} workload bucket(s) | ${fmtMOrZero(totalPlan)}`; }
if(!plan.length){ planNode.innerHTML = '<div class="schedule-empty">Add employees to the roster and assign test types to build workloads.</div>'; } else { planNode.innerHTML = plan.map(p => ` <div class="plan-card"> <div class="plan-name">${esc(p.name)}</div> <div class="plan-total">${fmtMOrZero(Math.round(p.minutes))}</div> <div class="plan-lines"> ${p.items.length ? p.items.map(item => `<div>#${item.order} WO ${esc(item.woNumber)} | ${esc(item.testType)}${item.quantity > 1 ? ` x${item.quantity}` : ''} (${fmtMOrZero(Math.round(item.minutes))})</div>`).join('') : '<div>No assigned test work.</div>'} </div> </div> `).join(''); }
renderTaskList();
}
function changeScheduleDate(value){ scheduleState.date = value || todayISO(); renderSchedule(); scheduleSave();
}
function addEmployee(){ const input = document.getElementById('employee-input');
const employeeId = String(input.value || '').trim();
if(!employeeId) return;
if(!scheduleState.rosterEmployeeIds.includes(employeeId)) scheduleState.rosterEmployeeIds.push(employeeId); input.value = ''; normalizeScheduleState(); renderSchedule(); scheduleSave();
}
function removeEmployee(index){ if(index < 0 || index >= scheduleState.rosterEmployeeIds.length) return; scheduleState.rosterEmployeeIds.splice(index, 1); normalizeScheduleState(); render(); scheduleSave();
}
function addEmployeeTask(){ const employeeId = String(document.getElementById('task-employee-select')?.value || '').trim();
const name = String(document.getElementById('task-name-input')?.value || '').trim();
const minutesRaw = document.getElementById('task-time-input')?.value;
const minutes = Number(minutesRaw || 0);
if(!employeeId){ alert('Select an employee for the task.'); return; }
if(!name){ alert('Task name is required.'); return; }
scheduleState.tasks.push({ id:uid(), employeeId, name, minutes: minutes > 0 ? minutes : 0 });
document.getElementById('task-name-input').value = '';
document.getElementById('task-time-input').value = '';
renderSchedule(); scheduleSave();
}
function removeEmployeeTask(taskId){ const id = String(taskId || '');
const idx = scheduleState.tasks.findIndex(task => task.id === id);
if(idx < 0) return;
scheduleState.tasks.splice(idx, 1);
renderSchedule(); scheduleSave();
}
function addToSchedule(woId){ normalizeScheduleState(); const workOrderId = String(woId || '').trim(); const wo = WOs.find(item => item.id === workOrderId && item.stage === WO_STAGE.RUNNING); if(!wo) return; if(scheduleState.entries.some(entry => entry.woId === workOrderId)) return; scheduleState.entries.push({ woId:workOrderId, assignments:{}, notes:'' }); render(); scheduleSave();
}
function removeFromSchedule(index){ if(index < 0 || index >= scheduleState.entries.length) return; scheduleState.entries.splice(index, 1); render(); scheduleSave();
}
function assignWorkOrderTest(scheduleIndex, assignmentKey, employeeIndex){ const entry = scheduleState.entries[scheduleIndex];
const employeeId = scheduleState.rosterEmployeeIds[employeeIndex];
if(!entry || !employeeId) return;
if(!entry.assignments || typeof entry.assignments !== 'object') entry.assignments = {};
const key = String(assignmentKey || '').trim();
if(!key) return;
const wo = WOs.find(item => item.id === entry.woId && item.stage === WO_STAGE.RUNNING);
if(!wo) return;
const assignableKeys = new Set(getSchedulableTasksForWO(wo).filter(item => item.assignable !== false).map(item => item.assignmentKey));
if(!assignableKeys.has(key)) return;
entry.assignments[key] = entry.assignments[key] === employeeId ? '' : employeeId;
if(!entry.assignments[key]) delete entry.assignments[key];
normalizeScheduleState(); render(); scheduleSave();
}
function updateScheduleNotes(index, notes){ if(index < 0 || index >= scheduleState.entries.length) return; scheduleState.entries[index].notes = String(notes || ''); scheduleSave();
}
function moveScheduleEntry(fromIndex, toIndex){ if(fromIndex === toIndex) return;
if(fromIndex < 0 || toIndex < 0) return;
if(fromIndex >= scheduleState.entries.length || toIndex >= scheduleState.entries.length) return;
const [moved] = scheduleState.entries.splice(fromIndex, 1); scheduleState.entries.splice(toIndex, 0, moved);
}
function onScheduleDragStart(event){ const idx = Number(event.currentTarget?.dataset?.index);
if(Number.isNaN(idx)) return; scheduleDragIndex = idx; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(idx)); event.currentTarget.classList.add('dragging');
}
function onScheduleDragOver(event){ event.preventDefault(); event.dataTransfer.dropEffect = 'move';
}
function onScheduleDrop(event){ event.preventDefault();
const targetIndex = Number(event.currentTarget?.dataset?.index);
const fromIndex = scheduleDragIndex; scheduleDragIndex = null;
if(Number.isNaN(targetIndex) || fromIndex === null || Number.isNaN(fromIndex)) return; moveScheduleEntry(fromIndex, targetIndex); renderSchedule(); scheduleSave();
}
function onScheduleDragEnd(){ scheduleDragIndex = null; document.querySelectorAll('.run-item.dragging').forEach(node => node.classList.remove('dragging'));
}
function clearSchedule(){ if(!confirm('Clear this daily run order?')) return; scheduleState.entries = []; render(); scheduleSave();
}
function autofillScheduleFromQueue(){ normalizeScheduleState();
const existing = new Map(scheduleState.entries.map(entry => [entry.woId, entry]));
scheduleState.entries = getOpenWOsSorted().map(wo => { const prior = existing.get(wo.id); return { woId:wo.id, assignments:{ ...(prior?.assignments && typeof prior.assignments === 'object' ? prior.assignments : {}) }, notes:String(prior?.notes || '') }; }); render(); scheduleSave();
}
function csvEsc(value){ return `"${String(value ?? '').replace(/"/g, '""')}"`;
}
function exportRunOrderCsv(){ const rows = getScheduleRows();
if(!rows.length){ alert('No scheduled work to export.'); return; } const lines = [ ['Schedule Date','Run Order','WO Number','Client','Priority','Due Date','Total Minutes','Assigned Employees','Test Assignments','Notes'].map(csvEsc).join(',') ];
for(const row of rows){ lines.push([ scheduleState.date || todayISO(), row.order, row.wo.number || '', getWorkOrderClientLabel(row.wo), row.wo.priority || 'NONE', row.wo.dueDate || '', row.totalMinutes, row.assignedTechs.join(' | ') || 'Unassigned', buildAssignmentSummary(row.assignmentItems, true), row.entry.notes || '' ].map(csvEsc).join(',')); } const blob = new Blob([lines.join('\n')], {type:'text/csv;charset=utf-8;'});
const url = URL.createObjectURL(blob);
const a = document.createElement('a'); a.href = url; a.download = `run-order-${scheduleState.date || todayISO()}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
function printRunOrder(){ const scope = document.getElementById('print-report-target')?.value || '__master__';
const report = buildReportData(scope);
if(!report.rows.length && !report.hasTasks){ alert('No scheduled work or tasks to print.'); return; }
if(!report.isMaster && !report.filteredRows.length && !report.hasTasks){ alert('No scheduled work or additional tasks are assigned to that employee.'); return; }
const win = window.open('', '_blank');
if(!win){ alert('Unable to open print window. Please allow pop-ups.'); return; }
const runRows = report.filteredRows.length ? report.filteredRows.map(row => ` <tr> <td>${row.order}</td> <td>${esc(row.wo.number || '')}</td> <td>${esc(getWorkOrderClientLabel(row.wo))}</td> <td>${esc(row.wo.priority || 'NONE')}</td> <td>${esc(row.wo.dueDate || '')}</td> <td>${fmtMOrZero(row.reportMinutes)}</td> <td>${esc(row.reportTechs.join(', ') || 'Unassigned')}</td> <td>${esc(buildAssignmentSummary(row.reportAssignmentItems, true))}</td> <td>${esc(row.entry.notes || '')}</td> </tr> `).join('') : '<tr><td colspan="9">No scheduled work orders in this report.</td></tr>';
const laneRows = laneList => laneList.length ? laneList.map(row => ` <tr> <td>${row.order}</td> <td>${esc(row.wo.number || '')}</td> <td>${esc(getWorkOrderClientLabel(row.wo))}</td> <td>${fmtMOrZero(row.reportMinutes)}</td> <td>${esc(row.reportTechs.join(', ') || 'Unassigned')}</td> <td>${esc(buildAssignmentSummary(row.reportAssignmentItems, true))}</td> </tr> `).join('') : '<tr><td colspan="6">No gas work assigned.</td></tr>';
const liquidSampleRows = report.liquidSampleRows.length ? report.liquidSampleRows.map(row => ` <tr> <td>${row.laneOrder}</td> <td>${esc(row.wo.number || '')}</td> <td>${esc(getWorkOrderClientLabel(row.wo))}</td> <td>${esc(row.sampleId || '')}</td> <td>${esc(row.hydrocarbon || 'Unset')}</td> <td>${esc(row.assignees.length ? row.assignees.join(', ') : 'Unassigned')}</td> </tr> `).join('') : '<tr><td colspan="6">No liquid samples scheduled.</td></tr>';
const planRows = report.plan.length ? report.plan.map(p => ` <tr> <td>${esc(p.name)}</td> <td>${fmtMOrZero(Math.round(p.minutes))}</td> <td>${esc(p.items.map(item => `#${item.order} ${item.woNumber} ${item.testType}${item.quantity > 1 ? ` x${item.quantity}` : ''}`.trim()).join(' | ')) || 'No assigned test work'}</td> </tr> `).join('') : '<tr><td colspan="3">No workload assigned.</td></tr>';
const taskRows = report.taskBuckets.length ? report.taskBuckets.map(bucket => bucket.tasks.length ? bucket.tasks.map((task, index) => ` <tr> <td>${index === 0 ? esc(bucket.name) : ''}</td> <td>${esc(task.name)}</td> <td>${task.minutes ? fmtMOrZero(task.minutes) : 'Not set'}</td> </tr> `).join('') : ` <tr><td>${esc(bucket.name)}</td><td>No additional tasks</td><td>Not set</td></tr> `).join('') : '<tr><td colspan="3">No additional tasks assigned.</td></tr>';
const reportTitle = report.isMaster ? 'Daily Run Order - Master Report' : `Daily Run Order - ${report.employeeName}`;
const html = `<!doctype html> <html> <head> <meta charset="utf-8"> <title>${esc(reportTitle)} ${esc(scheduleState.date || todayISO())}</title> <style> body{font-family:Arial,sans-serif;padding:20px;color:#111;} h1{margin:0 0 4px 0;font-size:24px;} .meta{color:#444;margin-bottom:16px;} table{width:100%;border-collapse:collapse;margin-top:8px;margin-bottom:20px;} th,td{border:1px solid #bbb;padding:6px 8px;font-size:12px;vertical-align:top;text-align:left;} th{background:#f2f2f2;} h2{margin:18px 0 6px 0;font-size:16px;} h3{margin:10px 0 6px 0;font-size:14px;} </style> </head> <body> <h1>${esc(reportTitle)}</h1> <div class="meta">Schedule Date: ${esc(scheduleState.date || todayISO())}</div> <table> <thead> <tr><th>Run</th><th>WO</th><th>Client</th><th>Priority</th><th>Due Date</th><th>Minutes</th><th>Assigned Employees</th><th>Test Assignments</th><th>Notes</th></tr> </thead> <tbody>${runRows}</tbody> </table> <h2>Lane Split</h2> <h3>1. Gas Lane</h3> <table> <thead> <tr><th>Run</th><th>WO</th><th>Client</th><th>Minutes</th><th>Assigned Employees</th><th>Gas Assignments</th></tr> </thead> <tbody>${laneRows(report.gasRows)}</tbody> </table> <h3>2. Liquid Lane</h3> <table> <thead> <tr><th>Lane</th><th>WO</th><th>Client</th><th>Sample</th><th>Hydrocarbon</th><th>Assignees</th></tr> </thead> <tbody>${liquidSampleRows}</tbody> </table> <h2>Employee Workload</h2> <table> <thead> <tr><th>Employee</th><th>Total Time</th><th>Assigned Run Steps</th></tr> </thead> <tbody>${planRows}</tbody> </table> <h2>Additional Tasks</h2> <table> <thead> <tr><th>Employee</th><th>Task</th><th>Time</th></tr> </thead> <tbody>${taskRows}</tbody> </table> </body> </html>`; win.document.open(); win.document.write(html); win.document.close(); win.focus(); win.print();}
function render(){ renderLabCalendar(); if(appView === 'complete') renderWorkOrderCompletion(); const visibleCols = getVisibleColumnCount();
const grpBy=document.getElementById('grp-by').value;
const search=document.getElementById('search').value.toLowerCase().trim(); document.querySelectorAll('thead th').forEach(th=>{ th.classList.remove('sorted-asc','sorted-desc'); });
 let sorted=getFilteredWorkOrders();
const activeSortTh = document.querySelector(`thead th.sortable[onclick="clickSort('${sortState.field}')"]`); if (activeSortTh) activeSortTh.classList.add(sortState.dir==='asc' ? 'sorted-asc' : 'sorted-desc');
 if(search)sorted=sorted.filter(w=> String(w.number||'').toLowerCase().includes(search)||getWorkOrderClientLabel(w).toLowerCase().includes(search)||getWorkOrderProjectLabel(w).toLowerCase().includes(search)||(w.location||'').toLowerCase().includes(search) || getWOAssigneeLabel(w).toLowerCase().includes(search) );
 const tbodyId = appView === 'pending' ? 'pending-wo-tbody' : 'wo-tbody';
 const emptyLabel = appView === 'pending' ? 'No work orders are waiting to report.' : 'No work orders match current filters.';
 if(!sorted.length){ document.getElementById(tbodyId).innerHTML=`<tr><td colspan="${visibleCols}"><div class="empty-state"><div class="big"></div>${emptyLabel}</div></td></tr>`; applyColumnVisibility(); updateStats(); renderSchedule(); const ts = new Date().toLocaleTimeString(); document.getElementById(appView === 'pending' ? 'pending-last-update' : 'last-update').textContent=`Updated ${ts}`; return; } const groups={};
if(grpBy==='none'){ groups['__all__']=sorted; } else if(grpBy==='client'){ for(const w of sorted){ const k=getWorkOrderClientLabel(w)||'Unassigned';
if(!groups[k])groups[k]=[]; groups[k].push(w); } } else if(grpBy==='priority'){ for(const w of sorted){ const k=w.priority||'NONE';
if(!groups[k])groups[k]=[]; groups[k].push(w); } } else if(grpBy==='matrix'){ for(const w of sorted){ const k=getPrimaryMatrixGroup(w);
if(!groups[k])groups[k]=[]; groups[k].push(w); } } else if(grpBy==='assignedTo'){ for(const w of sorted){ const k=getWOAssigneeLabel(w);
if(!groups[k])groups[k]=[]; groups[k].push(w); } } else { for(const w of sorted){ const k=w.location||'Unknown';
if(!groups[k])groups[k]=[]; groups[k].push(w); } } let html='';
const groupEntries = grpBy==='priority' ? ['CRITICAL','HIGH','MEDIUM','LOW','NONE'] .filter(k => groups[k]?.length) .map(k => [k, groups[k]]) : grpBy==='matrix' ? ['Gas','Liquid','Unknown Matrix'].filter(k => groups[k]?.length).map(k => [k, groups[k]]) : grpBy==='assignedTo' ? Object.entries(groups).sort((a,b) => a[0].localeCompare(b[0])) : Object.entries(groups);
for(const[grp,wos]of groupEntries){ if(grpBy!=='none'){ const priIcons = {CRITICAL:'',HIGH:'',MEDIUM:'',LOW:'',NONE:''};
const priLabels = {CRITICAL:'Critical',HIGH:'High',MEDIUM:'Medium',LOW:'Low',NONE:'No Priority'};
const rc=grpBy==='client' ?'grp-row grp-cli' :grpBy==='priority' ?`grp-row grp-pri-${grp}` :'grp-row grp-loc';
const ic=grpBy==='client' ?'' :grpBy==='priority' ?(priIcons[grp] || '') :'';
const gl=grpBy==='priority' ? (priLabels[grp] || grp) : grp; html+=`<tr class="${rc}"><td colspan="${visibleCols}">${ic} ${esc(gl)}</td></tr>`; } for(const w of wos){ const st=getStatus(w);
const mins=calcM(w);
const pri=w.priority||'NONE';
const sampleCount = Array.isArray(w.samples) && w.samples.length ? w.samples.length : (Array.isArray(w.testRows) ? new Set(w.testRows.map(r=>r.sampleId||'UNASSIGNED')).size : 0);
const safeNum = esc(w.number);
const safeNotes = esc(w.notes || '');
const safeClient = esc(getWorkOrderClientLabel(w));
const safeProject = esc(getWorkOrderProjectLabel(w));
const safeAssignedTo = esc(getWOAssigneeLabel(w));
const counts = getWOCounts(w);
const priBadge=(pri==='CRITICAL'||pri==='HIGH'||pri==='MEDIUM'||pri==='LOW') ?`<div class="pri-badge pb-${pri}">${pri==='CRITICAL'?'&#128680;':pri==='HIGH'?'&#128293;':pri==='MEDIUM'?'&#9888;&#65039;':'&#128998;'} ${pri}</div>`: `<span style="color:var(--muted);font-size:11px"></span>`;
const testCell=(v,cls='')=>v?`<span class="tc ${cls}">${v}</span>`:`<span class="tc empty"></span>`;
 const testCells = getTestDefinitions().map(def => { const cls = def.matrixType === 'Calculated' ? 'calc' : def.tone === 'gc' ? 'gc' : def.tone === 'liq' ? 'liq' : ''; return `<td class="num col-${def.key}">${testCell(counts[def.key], cls)}</td>`; }).join('');
 const dueFmt=fmtDate(w.dueDate)||'<span style="color:var(--muted)">Not set</span>'; const unassignedCount=getWOUnassignedTestCount(w); html+=` <tr class="p-${pri}${w.stage===WO_STAGE.DONE?' complete-row':''} wo-clickable-row" data-id="${w.id}" onclick="openModal('${w.id}')" title="Click for work order details"> <td class="col-number"><div class="wo-num">${safeNum}</div>${safeNotes?`<div class="wo-sub">${safeNotes}</div>`:''}${sampleCount?`<div class="wo-sub">${sampleCount} sample(s)</div>`:''}${unassignedCount?`<div class="wo-sub" style="color:var(--danger)">${unassignedCount} setup${unassignedCount===1?'':'s'} unassigned</div>`:''}</td> <td class="col-priority">${priBadge}</td> <td class="col-client" style="font-family:var(--sans);font-size:14px">${safeClient||'<span style="color:var(--muted)"></span>'}${w.projectId ? `<div class="wo-sub">${safeProject}</div>` : ''}</td> <td class="col-assignedTo" style="font-family:var(--mono);font-size:12px">${safeAssignedTo}</td> ${testCells} <td class="col-estTime"><div class="est-time">${fmtMOrZero(mins)}${mins?`<div class="est-mins">${mins} min</div>`:''}${unassignedCount?`<div class="est-mins" style="color:var(--danger)">Excludes unassigned</div>`:''}</div></td> <td class="col-dueDate"><div style="font-family:var(--mono);font-size:12px">${dueFmt}</div></td> <td class="col-status"><span class="sb ${st.cls}">${st.label}</span>${st.dl?`<span class="overdue-info">${st.dl}</span>`:''}</td> </tr>`; } } document.getElementById(tbodyId).innerHTML=html; applyColumnVisibility(); const stamp = `Updated ${new Date().toLocaleTimeString()}`; document.getElementById('last-update').textContent=stamp; const pendingStamp = document.getElementById('pending-last-update'); if(pendingStamp) pendingStamp.textContent=stamp; updateStats(); renderSchedule(); }
function renderPdfAttachmentInfo(){ const meta = document.getElementById('f-pdf-meta');
if(!meta) return;
if(modalPdfAttachment && modalPdfAttachment.name){ const sizeLabel = modalPdfAttachment.size ? ` (${Math.round(modalPdfAttachment.size/1024)} KB)` : ''; meta.innerHTML = `Attached: ${esc(modalPdfAttachment.name)}${sizeLabel} <button type="button" class="act-btn" style="margin-left:8px;padding:2px 6px;" onclick="openCurrentPdfAttachment()">Open</button> <button type="button" class="act-btn" style="margin-left:6px;padding:2px 6px;" onclick="clearCurrentPdfAttachment()">Remove</button>`; } else { meta.textContent = 'No PDF attached'; } }
function dataUrlToBlob(dataUrl){ const parts = String(dataUrl || '').split(',');
if(parts.length < 2) return null;
const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
const bytes = atob(parts[1]);
const arr = new Uint8Array(bytes.length);
for(let i=0;i<bytes.length;i++) arr[i] = bytes.charCodeAt(i);
return new Blob([arr], {type:mime}); }
function openPdfAttachment(attachment){ if(!attachment || !attachment.dataUrl){ alert('No PDF attached.'); return; } const blob = dataUrlToBlob(attachment.dataUrl);
if(!blob){ alert('Unable to open PDF attachment.'); return; } const url = URL.createObjectURL(blob);
const win = window.open(url, '_blank');
if(!win){ alert('Unable to open PDF. Please allow pop-ups.'); URL.revokeObjectURL(url); return; } setTimeout(() => URL.revokeObjectURL(url), 60000); }
function openCurrentPdfAttachment(){ openPdfAttachment(modalPdfAttachment); }
function clearCurrentPdfAttachment(){ modalPdfAttachment = null;
const input = document.getElementById('f-pdf');
if(input) input.value = ''; renderPdfAttachmentInfo(); }
function onPdfSelected(event){ const file = event?.target?.files?.[0];
if(!file) return;
const name = String(file.name || '');
const isPdf = (file.type === 'application/pdf') || name.toLowerCase().endsWith('.pdf');
if(!isPdf){ alert('Please select a PDF file.'); event.target.value = ''; return; } const reader = new FileReader(); reader.onload = () => { modalPdfAttachment = { name, type:'application/pdf', size:Number(file.size || 0), dataUrl:String(reader.result || '') }; renderPdfAttachmentInfo(); }; reader.onerror = () => { alert('Unable to read PDF file.'); event.target.value = ''; }; reader.readAsDataURL(file); }
function updateStats(){ const now=new Date();now.setHours(0,0,0,0);
const running=WOs.filter(w=>w.stage===WO_STAGE.RUNNING && !isFullySubcontractedWO(w));
const pending=WOs.filter(w=>w.stage===WO_STAGE.PENDING || isFullySubcontractedWO(w));
const countOverdue = list => list.filter(w=>{const d=parseDate(w.dueDate); return d&&(d-now)<0;}).length;
const countHigh = list => list.filter(w=>w.priority==='CRITICAL'||w.priority==='HIGH').length;
document.getElementById('s-wo').textContent=running.length; document.getElementById('s-tests').textContent=running.reduce((s,w)=>s+getWOTestTotal(w),0); document.getElementById('s-overdue').textContent=countOverdue(running); document.getElementById('s-time').textContent=fmtMOrZero(running.reduce((s,w)=>s+calcM(w),0)); document.getElementById('s-pri').textContent=countHigh(running);
const pendingCount = document.getElementById('p-wo');
if(pendingCount){ document.getElementById('p-wo').textContent=pending.length; document.getElementById('p-tests').textContent=pending.reduce((s,w)=>s+getWOTestTotal(w),0); document.getElementById('p-overdue').textContent=countOverdue(pending); document.getElementById('p-time').textContent=fmtMOrZero(pending.reduce((s,w)=>s+calcM(w),0)); document.getElementById('p-pri').textContent=countHigh(pending); }
}
function toggleDone(id){ const w=WOs.find(x=>x.id===id);
if(w){ setWorkOrderStage(w, w.stage === WO_STAGE.DONE ? WO_STAGE.RUNNING : WO_STAGE.DONE); normalizeScheduleState(); render(); } }
function renderWorkOrderProjectOptions(clientId = '', selectedProjectId = ''){
const select = document.getElementById('f-project-id');
if(!select) return;
const options = sharedDirectory.projects.filter(project => !clientId || project.clientId === clientId);
select.innerHTML = `<option value="">Not linked</option>${options.map(project => `<option value="${esc(project.id)}" ${project.id === selectedProjectId ? 'selected' : ''}>${esc(project.projectName || 'Unnamed project')}</option>`).join('')}`;
if(!options.some(project => project.id === selectedProjectId)) select.value = '';
}
function updateWorkOrderLinkSummary(clientId = '', projectId = ''){
const workOrder = WOs.find(x=>x.id===editId);
const project = getSharedProjectRecord(projectId);
const resolvedClientId = clientId || project?.clientId || '';
const linkedClient = resolvedClientId ? getSharedClientRecord(resolvedClientId) : getSharedClientRecordByCode(workOrder?.clientCode || workOrder?.client);
document.getElementById('f-client').textContent = linkedClient ? formatSharedClientOptionLabel(linkedClient) : (workOrder?.client || 'Unassigned client');
document.getElementById('f-project').textContent = project?.projectName || 'Not linked';
}
function onWorkOrderClientLinkChange(value){
const currentProjectId = document.getElementById('f-project-id')?.value || '';
const currentProject = getSharedProjectRecord(currentProjectId);
const nextProjectId = currentProject && currentProject.clientId === value ? currentProjectId : '';
renderWorkOrderProjectOptions(value, nextProjectId);
updateWorkOrderLinkSummary(value, nextProjectId);
}
function onWorkOrderProjectLinkChange(value){
const project = getSharedProjectRecord(value);
const clientId = project?.clientId || document.getElementById('f-client-id')?.value || '';
const clientSelect = document.getElementById('f-client-id');
if(clientSelect && clientId) clientSelect.value = clientId;
renderWorkOrderProjectOptions(clientId, value);
updateWorkOrderLinkSummary(clientId, value);
}
function openModal(id){ editId=id;
const w = WOs.find(x=>x.id===id);
if(!w)return;
document.getElementById('modal-title').textContent=`WO ${w.number || 'Details'}`;
document.getElementById('btn-del').style.display='inline-block';
document.getElementById('f-num').textContent=w.number || 'Not available';
document.getElementById('f-client-id').innerHTML = `<option value="">Not linked</option>${sharedDirectory.clients.map(client => `<option value="${esc(client.id)}" ${client.id === w.clientId ? 'selected' : ''}>${esc(formatSharedClientOptionLabel(client))}</option>`).join('')}`;
document.getElementById('f-client-id').value = w.clientId || '';
renderWorkOrderProjectOptions(w.clientId || '', w.projectId || '');
updateWorkOrderLinkSummary(w.clientId || '', w.projectId || '');
document.getElementById('f-due').value=toInputDate(w.dueDate);
document.getElementById('f-notes').value=w.notes||'';
modalPdfAttachment = w.pdfAttachment || null;
document.getElementById('f-pdf').value='';
renderPdfAttachmentInfo();
selPriVal(w.priority||'NONE');
syncWorkOrderModalActions(id);
modalDraftTestRows=getDraftRowsFromWO(w);
document.getElementById('modal-overlay').classList.add('open'); }
function closeModal(){document.getElementById('modal-overlay').classList.remove('open');editId=null;modalPdfAttachment=null;
const input = document.getElementById('f-pdf');
if(input) input.value='';}
function getDraftRowsFromWO(w){ if(Array.isArray(w.testRows) && w.testRows.length){ return w.testRows.map(r=>({ id:r.id || uid(), type:getCanonicalTestTypeForRow(r), testTypeId:String(r.testTypeId||getTestDefinitionByKey(getCanonicalTestTypeForRow(r))?.id||''), testSetupId:String(r.testSetupId||''), instrumentId:String(r.instrumentId||''), setupAssignmentStatus:String(r.setupAssignmentStatus||'unassigned'), testCode:r.testCode || '', sampleId:r.sampleId || '', cylinderNumber:r.cylinderNumber || '', matrix:r.matrix || '', hydrocarbon:normalizeHydrocarbonCode(r.hydrocarbon), containerType:r.containerType || '', received:r.received || '', logDate:r.logDate || '', dueDate:r.dueDate || w.dueDate || '', mappingStatus:r.mappingStatus || '', mappingError:r.mappingError || '', })); } if(Array.isArray(w.samples) && w.samples.length){ const rows = [];
for(const s of w.samples){ const codes = Array.isArray(s.testCodes) && s.testCodes.length ? s.testCodes : [''];
for(const tc of codes){ rows.push({ id:uid(), type:inferTypeFromCode(tc), testCode:tc || '', sampleId:s.sampleId || '', cylinderNumber:s.cylinderNumber || '', matrix:s.matrix || '', hydrocarbon:normalizeHydrocarbonCode(s.hydrocarbon), containerType:s.containerType || '', received:s.received || '', logDate:s.logDate || '', dueDate:s.dueDate || w.dueDate || '', mappingStatus:'', mappingError:'' }); } } return rows; } const rows = [];
const addPlaceholder = (code,count) => { for(let i=0;i<count;i++){ rows.push({id:uid(),type:code,testCode:getTestLabel(code),sampleId:`AUTO-${code}-${i+1}`,cylinderNumber:'',matrix:'',hydrocarbon:'',containerType:'',received:'',logDate:'',dueDate:w.dueDate||''}); } };
const metrics = getWOMetrics(w); TEST_CODES.forEach(code => addPlaceholder(code, metrics.counts[code] || 0));
return rows;
}
function openSamplesModal(id){ const w = WOs.find(x=>x.id===id);
if(!w) return;
const samples = Array.isArray(w.samples) ? w.samples : [];
const testRows = Array.isArray(w.testRows) ? w.testRows.length : getWOTestTotal(w); document.getElementById('samples-title').textContent = `Sample Details WO ${w.number}`; document.getElementById('samples-summary').textContent = `${samples.length} sample(s) ${testRows} test row(s)`;
if(!samples.length){ document.getElementById('samples-tbody').innerHTML = '<tr><td colspan="10" style="color:var(--muted)">No sample-level data available for this work order.</td></tr>'; } else { document.getElementById('samples-tbody').innerHTML = samples.map(s=>{ const rawCodes = Array.isArray(s.testCodes) ? s.testCodes : []; const unmappedCodes = rawCodes.filter(code => code && !normalizeTestCode(code)); const testsLabel = rawCodes.length ? rawCodes.join(', ') : ''; const testsDisplay = unmappedCodes.length ? `${testsLabel}${testsLabel ? ' | ' : ''}UNMAPPED: ${unmappedCodes.join(', ')}` : (testsLabel || 'No test codes'); const fieldLink = s.fieldSampleId ? `Field sample ${s.fieldSampleId}` : ''; const sampleLabel = s.sampleName ? `${s.sampleName} | ${s.sampleId}` : s.sampleId; return ` <tr> <td>${esc(sampleLabel)}</td> <td>${esc(testsDisplay)}</td> <td>${esc(s.matrix || '')}</td> <td>${esc(normalizeHydrocarbonCode(s.hydrocarbon) || '')}</td> <td>${esc(s.containerType || '')}</td> <td>${esc(s.cylinderNumber || '')}</td> <td>${esc(s.received || '')}</td> <td>${esc(s.logDate || '')}</td> <td>${esc(s.dueDate || '')}</td> <td>${esc(fieldLink)}</td> </tr> `; }).join(''); } document.getElementById('samples-overlay').classList.add('open'); }
function closeSamplesModal(){ document.getElementById('samples-overlay').classList.remove('open'); }
function toggleDoneFromModal(){ if(!editId) return;
toggleDone(editId);
syncWorkOrderModalActions(editId); }
function openSamplesFromModal(){ if(!editId) return;
const id = editId;
closeModal();
openSamplesModal(id); }
function resetDraftTestForm(){ const defaults = { 'f-test-type':getDefaultTestKey(), 'f-test-code':'', 'f-test-sample':'', 'f-test-cylinder':'', 'f-test-matrix':'', 'f-test-hydrocarbon':'', 'f-test-container':'', 'f-test-received':'', 'f-test-log-date':'' };
Object.entries(defaults).forEach(([id, value]) => { const el = document.getElementById(id); if(el) el.value = value; }); }
function showImportOnlyTestRowsAlert(){ alert('Sample and test rows are import-only. Re-import the CSV to change sample/test detail, or update Test Types separately.'); }
function getDraftTestRowFromForm(){ showImportOnlyTestRowsAlert(); return null; }
function upsertDraftTestRow(){ showImportOnlyTestRowsAlert(); }
function getBulkAssignmentRows(testTypeId){ return modalDraftTestRows.filter(row=>{const def=getTestDefinitionById(row.testTypeId)||getTestDefinitionByKey(getCanonicalTestTypeForRow(row));return def?.id===String(testTypeId||'');}); }
function getBulkAssignmentSiteId(){ return resolveWorkOrderSiteId(WOs.find(row=>row.id===editId)); }
function updateBulkSelectionSummary(){ const boxes=[...document.querySelectorAll('.bulk-assignment-check')]; const selected=boxes.filter(box=>box.checked).length; const summary=document.getElementById('bulk-selection-summary'); if(summary)summary.textContent=`${selected} of ${boxes.length} selected`; }
function renderBulkSetupAssignment(){
  const testTypeId=document.getElementById('bulk-test-type')?.value||'';
  const def=getTestDefinitionById(testTypeId);
  const candidates=getAssignableSetupsForTest(testTypeId,getBulkAssignmentSiteId()).sort((a,b)=>getSetupLabel(a).localeCompare(getSetupLabel(b)));
  const setupSelect=document.getElementById('bulk-test-setup');
  setupSelect.innerHTML=candidates.length?candidates.map(setup=>`<option value="${esc(setup.id)}">${esc(getSetupLabel(setup))} | ${setup.estimatedMinutes} min</option>`).join(''):'<option value="">No active setup available</option>';
  setupSelect.disabled=!candidates.length;
  const hint=document.getElementById('bulk-setup-hint');
  hint.textContent=!def?'Select a mapped Test Code.':candidates.length===1?'One valid setup is available.':candidates.length>1?`${candidates.length} valid setups are available. Choose one before assigning.`:'Configure an active setup in Test Setup before assigning these rows.';
  const rows=getBulkAssignmentRows(testTypeId);
  const tbody=document.getElementById('bulk-assignment-tbody');
  tbody.innerHTML=rows.length?rows.map((row,index)=>{
    const current=getTestSetupById(row.testSetupId);
    const historical=current&&!isSetupAssignable(current,current.splSiteId);
    const status=current?(historical?'Historical / unavailable':'Assigned'):'Unassigned';
    return `<tr><td><input class="bulk-assignment-check" type="checkbox" value="${esc(row.id)}" onchange="updateBulkSelectionSummary()"></td><td>${esc(row.sampleId||`Row ${index+1}`)}</td><td>${esc(def?.key||row.testCode||'Unmapped')}</td><td>${esc(row.matrix||def?.matrixType||'Unspecified')}</td><td>${esc(getSetupLabel(current))}${current?` | ${current.estimatedMinutes} min`:''}</td><td><span class="bulk-assignment-status ${current?(historical?'warning':'assigned'):''}">${esc(status)}</span></td></tr>`;
  }).join(''):'<tr><td colspan="6" class="bulk-assignment-status">No imported rows match this Test Code.</td></tr>';
  updateBulkSelectionSummary();
}
function setAllBulkAssignmentRows(checked){ document.querySelectorAll('.bulk-assignment-check').forEach(box=>{box.checked=!!checked;}); updateBulkSelectionSummary(); }
function openTestSelectorModal(){
  if(!editId)return;
  const w=WOs.find(row=>row.id===editId);
  if(!Array.isArray(w?.testRows)||!w.testRows.length){alert('No imported test rows are attached to this work order.');return;}
  modalDraftTestRows=getDraftRowsFromWO(w);
  const definitions=[...new Map(modalDraftTestRows.map(row=>{const def=getTestDefinitionById(row.testTypeId)||getTestDefinitionByKey(getCanonicalTestTypeForRow(row));return def?[def.id,def]:null;}).filter(Boolean)).values()].sort((a,b)=>a.key.localeCompare(b.key));
  if(!definitions.length){alert('None of this work order’s test rows map to the Test Catalog.');return;}
  const siteId=resolveWorkOrderSiteId(w);
  const preferred=definitions.find(def=>getBulkAssignmentRows(def.id).some(row=>!row.testSetupId)&&getAssignableSetupsForTest(def.id,siteId).length>1)||definitions.find(def=>getBulkAssignmentRows(def.id).some(row=>!row.testSetupId))||definitions[0];
  const select=document.getElementById('bulk-test-type');
  select.innerHTML=definitions.map(def=>`<option value="${esc(def.id)}" ${def.id===preferred.id?'selected':''}>${esc(def.key)} | ${esc(def.label)}</option>`).join('');
  renderBulkSetupAssignment();
  document.getElementById('test-select-overlay').classList.add('open');
}
function closeTestSelectorModal(){ document.getElementById('test-select-overlay').classList.remove('open'); }
function deleteSelectedTestRow(){ showImportOnlyTestRowsAlert(); closeTestSelectorModal(); }
function saveBulkSetupAssignments(){
  if(!editId)return;
  const testTypeId=document.getElementById('bulk-test-type')?.value||'';
  const setup=getTestSetupById(document.getElementById('bulk-test-setup')?.value||'');
  if(!setup||setup.testTypeId!==testTypeId||!isSetupAssignable(setup,getBulkAssignmentSiteId())){alert('Choose an active Test Setup for this lab.');return;}
  const selectedIds=new Set([...document.querySelectorAll('.bulk-assignment-check:checked')].map(box=>box.value));
  if(!selectedIds.size){alert('Select at least one sample row.');return;}
  const wo=WOs.find(row=>row.id===editId);
  const def=getTestDefinitionById(testTypeId);
  let updated=0;
  (wo?.testRows||[]).forEach(row=>{
    if(!selectedIds.has(String(row.id||'')))return;
    const rowDef=getTestDefinitionById(row.testTypeId)||getTestDefinitionByKey(getCanonicalTestTypeForRow(row));
    if(rowDef?.id!==testTypeId)return;
    Object.assign(row,{type:def?.key||row.type,testTypeId,testSetupId:setup.id,instrumentId:setup.instrumentId||'',setupAssignmentStatus:'assigned'});
    updated+=1;
  });
  if(!updated){alert('No matching imported rows were selected.');return;}
  modalDraftTestRows=getDraftRowsFromWO(wo);
  closeTestSelectorModal();
  render();
  renderSchedule();
  scheduleSave();
}
function deriveCountsAndSamplesFromRows(rows){ const counts = blankCounts();
const normalizedRows = rows.map(row => { const diag = getTestRowDiagnostics(row); return { ...row, type:diag.canonicalType || '', testCode:String(row?.testCode || '').trim(), mappingStatus:diag.unmapped ? 'unmapped' : diag.mismatch ? 'mismatch' : diag.usedAlias ? 'alias' : diag.isMapped ? 'mapped' : '', mappingError:diag.unmapped || diag.mismatch ? diag.statusLabel : '' }; });
const sampleMap = new Map();
for(const r of normalizedRows){ const sid = r.sampleId || 'UNASSIGNED';
if(!sampleMap.has(sid)){ sampleMap.set(sid,{ sampleId:sid, testCodes:[], mappedTestTypes:[], unmappedTestCodes:[], matrix:r.matrix || '', hydrocarbon:normalizeHydrocarbonCode(r.hydrocarbon), containerType:r.containerType || '', cylinderNumber:r.cylinderNumber || '', received:r.received || '', logDate:r.logDate || '', dueDate:r.dueDate || '', }); } const s = sampleMap.get(sid);
const storedCode = r.testCode || getTestLabel(r.type);
if(storedCode && !s.testCodes.includes(storedCode)) s.testCodes.push(storedCode);
if(r.type && !s.mappedTestTypes.includes(r.type)) s.mappedTestTypes.push(r.type);
if(r.mappingStatus === 'unmapped' && r.testCode && !s.unmappedTestCodes.includes(r.testCode)) s.unmappedTestCodes.push(r.testCode);
if(!s.matrix) s.matrix = r.matrix || '';
if(!s.hydrocarbon) s.hydrocarbon = normalizeHydrocarbonCode(r.hydrocarbon);
if(!s.containerType) s.containerType = r.containerType || '';
if(!s.cylinderNumber) s.cylinderNumber = r.cylinderNumber || '';
if(!s.received) s.received = r.received || '';
if(!s.logDate) s.logDate = r.logDate || '';
if(!s.dueDate) s.dueDate = r.dueDate || ''; }
Object.assign(counts, calculateCountsFromRows(normalizedRows).counts);
return {counts, samples:[...sampleMap.values()], testRows:normalizedRows};
}
function renderDraftTests(){ const container = document.getElementById('test-draft-list');
if(!container) return;
if(!modalDraftTestRows.length){ container.innerHTML = '<div style="margin-top:6px;">No imported sample/test rows attached to this work order yet.</div>'; return; } const sampleCount = new Set(modalDraftTestRows.map(r=>r.sampleId || 'UNASSIGNED')).size;
const header = `<div style="margin-bottom:6px;">${sampleCount} sample(s) ${modalDraftTestRows.length} imported test row(s)</div>`;
const grouped = new Map();
for(const r of modalDraftTestRows){ const sampleId = r.sampleId || 'UNASSIGNED';
if(!grouped.has(sampleId)) grouped.set(sampleId, []); grouped.get(sampleId).push(r); } modalSampleGroupKeys = [...grouped.keys()].sort((a,b)=>a.localeCompare(b));
const rows = modalSampleGroupKeys.map((sampleId, idx)=>{ const tests = grouped.get(sampleId) || [];
const isOpen = expandedSampleGroups.has(sampleId);
const byType = blankCounts();
const unmappedCodes = [];
for(const t of tests){ const diag = getTestRowDiagnostics(t); const code = diag.canonicalType;
if(code) byType[code] += 1; }
for(const t of tests){ const diag = getTestRowDiagnostics(t); if(diag.unmapped && diag.rawCode && !unmappedCodes.includes(diag.rawCode)) unmappedCodes.push(diag.rawCode); }
const summaryParts = getTestDefinitions().map(def => ({ label:getTestShortLabel(def.key), value:Number(byType[def.key] || 0) })).filter(item => item.value > 0).map(item => `${item.label} ${item.value}`);
const mappedSummary = summaryParts.length ? summaryParts.join(' | ') : '';
const unmappedSummary = unmappedCodes.length ? `Unmapped test codes: ${unmappedCodes.join(', ')}` : '';
const summaryText = [mappedSummary, unmappedSummary].filter(Boolean).join(' | ') || 'No mapped test types';
const details = isOpen ? tests.map((r, i)=>{ const diag = getTestRowDiagnostics(r); const mappedLabel = diag.canonicalType ? getTestLabel(diag.canonicalType) : 'Unmapped'; const statusTone = diag.unmapped || diag.mismatch ? 'var(--danger)' : diag.usedAlias ? 'var(--warn)' : 'var(--ok)'; return ` <div style="display:grid;grid-template-columns:46px 140px 1.2fr 1.3fr 90px;gap:8px;align-items:center;margin:4px 0 0 26px;"> <span>${i+1}</span> <span style="color:${statusTone}">${esc(mappedLabel)}</span> <span>${esc(r.testCode || '')}</span> <span style="color:var(--muted)">${esc(diag.statusLabel)}</span> <span>${esc(normalizeHydrocarbonCode(r.hydrocarbon) || '')}</span> </div> `; }).join('') : '';
return ` <div style="margin-top:8px;padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--surface2);"> <div style="display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:center;"> <button type="button" class="act-btn" onclick="toggleSampleGroup(${idx})" style="padding:2px 6px;">${isOpen?'-':'+'}</button> <div><span style="color:var(--text)">Sample ${esc(sampleId)}</span></div> <div style="color:var(--muted);font-size:11px;">${summaryText}</div> </div> ${details} </div> `; }).join(''); container.innerHTML = `${header}${rows}`; }
function toggleSampleGroup(index){ const sampleId = modalSampleGroupKeys[index];
if(!sampleId) return;
if(expandedSampleGroups.has(sampleId)) expandedSampleGroups.delete(sampleId); else expandedSampleGroups.add(sampleId); renderDraftTests(); }
function openTestCatalogModal(){ window.location.href='test-setup.html'; }
function closeTestCatalogModal(){ document.getElementById('test-catalog-overlay').classList.remove('open'); editingTestDefinitionId = null; }
function resetTestCatalogForm(id = null){ const target = id ? getTestDefinitions().find(def => def.id === id || def.key === normalizeCatalogKey(id)) : null; editingTestDefinitionId = target?.id || null; document.getElementById('tc-key').value = target?.key || ''; document.getElementById('tc-label').value = target?.label || ''; document.getElementById('tc-short-label').value = target?.shortLabel || ''; document.getElementById('tc-minutes').value = target ? String(target.minutes) : '15'; document.getElementById('tc-count-mode').value = target?.countMode || 'perSample'; document.getElementById('tc-matrix-type').value = target?.matrixType || inferMatrixType(target) || ''; document.getElementById('tc-group-key').value = target?.groupKey || ''; document.getElementById('tc-group-rank').value = target?.groupRank ? String(target.groupRank) : ''; document.getElementById('tc-aliases').value = target?.aliases?.filter(alias => alias !== target.key && alias !== target.label).join(', ') || ''; applyTestCatalogMatrixDefaults(false); }
function applyTestCatalogMatrixDefaults(forceZero = true){ const matrixSelect = document.getElementById('tc-matrix-type'); const minutesInput = document.getElementById('tc-minutes'); if(!matrixSelect || !minutesInput) return; if(matrixSelect.value === 'Calculated'){ minutesInput.value = '0'; } else if(forceZero && minutesInput.value === '' && matrixSelect.value){ minutesInput.value = '15'; } }
function editTestCatalogEntry(id){ resetTestCatalogForm(id); }
function saveTestCatalogEntry(){ const keyInput = document.getElementById('tc-key').value.trim(); if(!keyInput){ alert('Test code is required.'); return; } const key = normalizeCatalogKey(keyInput); const label = document.getElementById('tc-label').value.trim() || key; const shortLabel = document.getElementById('tc-short-label').value.trim() || label; const matrixType = inferMatrixType({ matrixType:document.getElementById('tc-matrix-type').value, key, label }); const minutes = normalizeMinutesForMatrixType(matrixType, document.getElementById('tc-minutes').value); const countMode = document.getElementById('tc-count-mode').value === 'perRow' ? 'perRow' : 'perSample'; const groupKey = normalizeCatalogKey(document.getElementById('tc-group-key').value.trim()); const groupRank = Math.max(0, Number(document.getElementById('tc-group-rank').value || 0)); const aliasValues = uniqueList(String(document.getElementById('tc-aliases').value || '').split(',').map(value => value.trim())); const defs = [...getTestDefinitions()]; const existingIndex = defs.findIndex(def => def.id === editingTestDefinitionId); const duplicate = defs.find((def, index) => def.key === key && index !== existingIndex); if(duplicate){ alert(`A test type named ${key} already exists.`); return; } const previous = existingIndex >= 0 ? defs[existingIndex] : null; const aliases = previous && previous.key !== key ? uniqueList([previous.key, ...previous.aliases, ...aliasValues]) : aliasValues; const nextDef = normalizeTestDefinition({ id:previous?.id || key, key, label, shortLabel, minutes, countMode, matrixType, groupKey, groupRank, aliases, sortOrder:previous?.sortOrder ?? defs.length }); if(existingIndex >= 0) defs[existingIndex] = nextDef; else defs.push(nextDef); setTestDefinitions(defs); renderDynamicTestUI(); renderDraftTests(); render(); renderSchedule(); resetTestCatalogForm(nextDef.id); scheduleSave(); }
function saveWO(){ if(!editId) return false;
const w=WOs.find(x=>x.id===editId);
if(!w) return false;
const dueInput = document.getElementById('f-due');
if(!dueInput.reportValidity()) return false;
if(dueInput.value !== toInputDate(w.dueDate)){
  w.dueDate = dueInput.value || null;
  for(const row of [...w.samples, ...w.testRows]) row.dueDate = dueInput.value;
}
const linkedProjectId = String(document.getElementById('f-project-id')?.value || '');
const linkedProject = getSharedProjectRecord(linkedProjectId);
const linkedClientId = String(document.getElementById('f-client-id')?.value || linkedProject?.clientId || '');
const linkedClient = getSharedClientRecord(linkedClientId);
const preservedClientCode = linkedClient ? linkedClient.clientCode : inferClientCodeFromLegacyValue(w.client);
Object.assign(w,{ notes:document.getElementById('f-notes').value.trim(), pdfAttachment:modalPdfAttachment ? {name:modalPdfAttachment.name || '', type:'application/pdf', size:Number(modalPdfAttachment.size || 0), dataUrl:modalPdfAttachment.dataUrl || ''} : null, priority:document.querySelector('#pri-grid .pri-opt.sel')?.dataset.p||'NONE', clientId:linkedClientId, projectId:linkedProjectId, clientCode:preservedClientCode, client:linkedClient ? linkedClient.clientName : w.client, });
closeModal();render();
return true; }
function deleteWO(){/* overridden by storage wrapper below */}
function selPri(el){ document.querySelectorAll('#pri-grid .pri-opt').forEach(e=>e.classList.remove('sel')); el.classList.add('sel'); }
function selPriVal(v){ document.querySelectorAll('#pri-grid .pri-opt').forEach(e=>e.classList.toggle('sel',e.dataset.p===v)); } document.getElementById('modal-overlay').addEventListener('click',e=>{ if(e.target===document.getElementById('modal-overlay'))closeModal(); }); document.getElementById('samples-overlay').addEventListener('click',e=>{ if(e.target===document.getElementById('samples-overlay'))closeSamplesModal(); }); document.getElementById('subcontract-overlay').addEventListener('click',e=>{ if(e.target===document.getElementById('subcontract-overlay'))closeSubcontractModal(); }); document.getElementById('test-select-overlay').addEventListener('click',e=>{ if(e.target===document.getElementById('test-select-overlay'))closeTestSelectorModal(); });
document.getElementById('employee-input').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); addEmployee(); }
});
document.getElementById('task-name-input').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); addEmployeeTask(); } });
document.getElementById('task-time-input').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); addEmployeeTask(); } });
document.getElementById('subcontract-new-lab').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); addSubcontractLabFromModal(); } });
document.addEventListener('click',e=>{ const panel = document.getElementById('column-panel');
const wrap = e.target?.closest('.column-wrap');
if(!wrap && panel.classList.contains('open')) panel.classList.remove('open');
});
const STORAGE_KEY = 'lab-wip-workorders';
const SCHEDULE_STORAGE_KEY = 'lab-wip-daily-schedule';
const SUBCONTRACT_LABS_STORAGE_KEY = 'lab-wip-subcontract-labs';
const AUTO_REFRESH_MS = 15000;
let saveTimer = null;
let autoRefreshTimer = null;
let autoRefreshInFlight = false;
let lastLoadedWorkOrdersRaw = '';
let lastLoadedScheduleRaw = '';
let lastLoadedTestDefinitionsRaw = '';
let lastLoadedSubcontractLabsRaw = '';
function getStorageAdapter() { return ( window.storage && typeof window.storage.get === 'function' && typeof window.storage.set === 'function' ) ? window.storage : { get: async (key) => ({ value: localStorage.getItem(key) }), set: async (key, value) => { localStorage.setItem(key, value); } }; }
function showSaveStatus(state, msg) { const el = document.getElementById('save-indicator'); el.style.visibility = 'visible'; el.className = 'save-indicator ' + state; el.textContent = msg; }
function hideSaveStatusSoon(delay = 3000) { setTimeout(() => { const el = document.getElementById('save-indicator'); if(el) el.style.visibility = 'hidden'; }, delay); }
function isRemoteStorageMode(){ return !!(window.appAuth && typeof window.appAuth.getMode === 'function' && window.appAuth.getMode() === 'remote'); }
function isInteractionOverlayOpen(){ return ['modal-overlay','samples-overlay','subcontract-overlay','test-select-overlay'].some(id => document.getElementById(id)?.classList.contains('open')); }
function rememberLoadedState(woRaw, scheduleRaw, testDefinitionsRaw, subcontractLabsRaw){ lastLoadedWorkOrdersRaw = typeof woRaw === 'string' ? woRaw : ''; lastLoadedScheduleRaw = typeof scheduleRaw === 'string' ? scheduleRaw : ''; lastLoadedTestDefinitionsRaw = typeof testDefinitionsRaw === 'string' ? testDefinitionsRaw : ''; lastLoadedSubcontractLabsRaw = typeof subcontractLabsRaw === 'string' ? subcontractLabsRaw : ''; }
async function saveData() { const storageAdapter = getStorageAdapter(); clearTimeout(saveTimer); saveTimer = null; showSaveStatus('saving', 'SAVING...'); try { WOs.forEach(syncWorkOrderStageAfterSubcontract); normalizeScheduleState(); setSubcontractLabs(subcontractLabs); const woRaw = JSON.stringify(WOs); const scheduleRaw = JSON.stringify(scheduleState); const catalogRaw = lastLoadedTestDefinitionsRaw || JSON.stringify({types:catalogTestDefinitions,aliases:testTypeAliases,setups:labTestSetups,instruments:labInstruments,sites:labSites}); const subcontractLabsRaw = JSON.stringify(subcontractLabs); await Promise.all([storageAdapter.set(STORAGE_KEY, woRaw), storageAdapter.set(SCHEDULE_STORAGE_KEY, scheduleRaw), storageAdapter.set(SUBCONTRACT_LABS_STORAGE_KEY, subcontractLabsRaw)]); rememberLoadedState(woRaw, scheduleRaw, catalogRaw, subcontractLabsRaw); showSaveStatus('saved', 'SAVED'); hideSaveStatusSoon(); } catch (e) { showSaveStatus('error', 'SAVE FAILED'); console.error('Storage save error:', e); } }
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveData, 600); }
function normalizeLabSite(row){ return { id:String(row?.id || ''), siteCode:String(row?.siteCode || row?.site_code || ''), siteName:String(row?.siteName || row?.site_name || ''), isActive:row?.isActive !== false && row?.is_active !== false }; }
function normalizeLabInstrument(row){ return { id:String(row?.id || ''), splSiteId:String(row?.splSiteId || row?.spl_site_id || ''), instrumentCode:String(row?.instrumentCode || row?.instrument_code || ''), instrumentName:String(row?.instrumentName || row?.instrument_name || ''), isActive:row?.isActive !== false && row?.is_active !== false }; }
function applyCatalogBundle(bundle){
  labSites=(bundle.sites||[]).map(normalizeLabSite).filter(row=>row.id);
  const remembered=localStorage.getItem(LAB_SITE_SELECTION_KEY);
  selectedLabSiteId=labSites.some(site=>site.id===remembered)?remembered:(labSites.find(site=>site.siteCode==='PITTSBURGH')||labSites[0])?.id||'';
  testTypeAliases=(bundle.aliases||[]).map(row=>({id:String(row?.id||''),testTypeId:String(row?.testTypeId||row?.test_type_id||''),alias:String(row?.aliasCode||row?.alias_code||row?.alias||'')}));
  catalogTestDefinitions=(bundle.types||[]).map((row,index)=>normalizeTestDefinition(row,index)).filter(Boolean);
  catalogTestDefinitions.forEach(def=>{def.aliases=uniqueList([def.key,...def.aliases,...testTypeAliases.filter(alias=>alias.testTypeId===def.id).map(alias=>alias.alias)]);});
  labInstruments=(bundle.instruments||[]).map(normalizeLabInstrument);
  labTestSetups=(bundle.setups||[]).map(normalizeSetupRow);
  rebuildVisibleTestDefinitions();
  renderLabSiteSelector();
}
function renderLabSiteSelector(){ const select=document.getElementById('lab-site-select'); if(!select)return; select.innerHTML=labSites.filter(site=>site.isActive||site.id===selectedLabSiteId).map(site=>`<option value="${esc(site.id)}" ${site.id===selectedLabSiteId?'selected':''}>${esc(site.siteName||site.siteCode)}</option>`).join(''); }
function selectLabSite(siteId){ selectedLabSiteId=String(siteId||''); localStorage.setItem(LAB_SITE_SELECTION_KEY,selectedLabSiteId); rebuildVisibleTestDefinitions(); renderDynamicTestUI(); render(); renderSchedule(); }
function migrateLegacySetupAssignments(){ let changed=false; const pittsburghId=(labSites.find(site=>site.siteCode==='PITTSBURGH')||labSites[0])?.id||''; WOs.forEach(wo=>(wo.testRows||[]).forEach(row=>{ if(Object.prototype.hasOwnProperty.call(row,'setupAssignmentStatus'))return; const def=getTestDefinitionById(row.testTypeId)||getTestDefinitionByKey(normalizeTestCode(row.testCode||row.type)); const placeholder=def&&labTestSetups.find(setup=>setup.testTypeId===def.id&&setup.splSiteId===pittsburghId&&setup.isActive&&setup.isMigrationPlaceholder); row.testTypeId=def?.id||''; row.testSetupId=placeholder?.id||''; row.instrumentId=placeholder?.instrumentId||''; row.setupAssignmentStatus=placeholder?'migration_placeholder':'unassigned'; changed=true; })); return changed; }
function resolveWorkOrderSiteId(wo){
  const locationToken=normalizeAliasToken(wo?.location);
  const locationMatch=labSites.find(site=>{
    const siteName=normalizeAliasToken(site.siteName).replace(/^SPL/,'');
    const siteCode=normalizeAliasToken(site.siteCode).replace(/^SPL/,'');
    return !!locationToken&&(locationToken===siteName||locationToken===siteCode||locationToken===`SPL${siteName}`);
  });
  if(locationMatch)return locationMatch.id;
  const profileSiteId=String(window.appAuth?.getProfile?.()?.employee?.homeSplSiteId||'');
  return labSites.find(site=>site.id===profileSiteId)?.id||(labSites.find(site=>site.siteCode==='PITTSBURGH')||labSites[0])?.id||selectedLabSiteId;
}
function reconcileUnassignedTestSetups(){
  let repairedCount=0;
  WOs.forEach(wo=>{
    const siteId=resolveWorkOrderSiteId(wo);
    (wo.testRows||[]).forEach(row=>{
      if(row.testSetupId||String(row.setupAssignmentStatus||'unassigned')!=='unassigned')return;
      const def=getTestDefinitionById(row.testTypeId)||getTestDefinitionByKey(normalizeTestCode(row.testCode||row.type));
      if(!def)return;
      const candidates=getAssignableSetupsForTest(def.id,siteId);
      if(candidates.length!==1)return;
      const setup=candidates[0];
      row.type=def.key;
      row.testTypeId=def.id;
      row.testSetupId=setup.id;
      row.instrumentId=setup.instrumentId||'';
      row.setupAssignmentStatus='assigned';
      repairedCount+=1;
    });
  });
  return repairedCount;
}
async function loadCatalogBundle(storageAdapter){
  if(isRemoteStorageMode()){
    const [types,aliases,setups,instruments,sites]=await Promise.all([
      window.appAuth.requestJson('/rest/v1/lab_test_types?select=*&order=test_code.asc'),
      window.appAuth.requestJson('/rest/v1/lab_test_type_aliases?select=*'),
      window.appAuth.requestJson('/rest/v1/lab_test_setups?select=*'),
      window.appAuth.requestJson('/rest/v1/lab_instruments?select=*'),
      window.appAuth.requestJson('/rest/v1/field_spl_sites?select=*&order=site_name.asc')
    ]); return {types:types||[],aliases:aliases||[],setups:setups||[],instruments:instruments||[],sites:sites||[]};
  }
  const [fieldResult,definitionsResult]=await Promise.all([storageAdapter.get(FIELD_DIRECTORY_STORAGE_KEY),storageAdapter.get(TEST_DEFINITION_STORAGE_KEY)]); const field=fieldResult?.value?JSON.parse(fieldResult.value):{}; const legacy=definitionsResult?.value?JSON.parse(definitionsResult.value):getDefaultTestDefinitions();
  const sites=(field.splSites&&field.splSites.length)?field.splSites:[{id:'pittsburgh',siteCode:'PITTSBURGH',siteName:'SPL Pittsburgh',isActive:true}]; const types=(field.testTypes&&field.testTypes.length)?field.testTypes:legacy; let setups=Array.isArray(field.labTestSetups)?field.labTestSetups:[];
  if(!setups.length){const site=(sites.find(row=>(row.siteCode||row.site_code)==='PITTSBURGH')||sites[0]);setups=types.map((type,index)=>{const old=legacy.find(row=>String(row.id||row.key)===String(type.id||type.key))||type;return {id:`migration-${type.id||type.key||index}`,testTypeId:String(type.id||type.key),splSiteId:String(site.id),setupKind:'migration_pending',estimatedMinutes:Number(old.minutes||0),workloadCounting:old.countMode==='perRow'?'per_import_row':'per_sample',workloadBundle:old.groupKey||'',bundlePriority:Number(old.groupRank||0),isMigrationPlaceholder:true,isActive:old.labWipEnabled!==false&&old.isActive!==false};});}
  return {types,aliases:field.labTestTypeAliases||field.testTypeAliases||[],setups,instruments:field.labInstruments||[],sites};
}
async function loadData(options = {}) {
const silent = !!options.silent;
let loadedWOs = false;
let loadedSchedule = false;
let loadedTestDefinitions = false;
let loadedSubcontractLabs = false;
let changed = false;
let sharedChanged = false;
try {
const storageAdapter = getStorageAdapter();
const [woResult, scheduleResult, catalogBundle, subcontractLabsResult, sharedDirectoryChanged] = await Promise.all([ storageAdapter.get(STORAGE_KEY), storageAdapter.get(SCHEDULE_STORAGE_KEY), loadCatalogBundle(storageAdapter), storageAdapter.get(SUBCONTRACT_LABS_STORAGE_KEY), loadSharedDirectory() ]);
sharedChanged = !!sharedDirectoryChanged;
const woRaw = typeof woResult?.value === 'string' ? woResult.value : '';
const scheduleRaw = typeof scheduleResult?.value === 'string' ? scheduleResult.value : '';
const testDefinitionsRaw = JSON.stringify(catalogBundle);
const subcontractLabsRaw = typeof subcontractLabsResult?.value === 'string' ? subcontractLabsResult.value : '';
if(woRaw === lastLoadedWorkOrdersRaw && scheduleRaw === lastLoadedScheduleRaw && testDefinitionsRaw === lastLoadedTestDefinitionsRaw && subcontractLabsRaw === lastLoadedSubcontractLabsRaw && !sharedChanged) return false;
if(testDefinitionsRaw) { applyCatalogBundle(catalogBundle); loadedTestDefinitions = true; changed = true; }
if(subcontractLabsRaw) { const parsedLabs = JSON.parse(subcontractLabsRaw); if(Array.isArray(parsedLabs)) { setSubcontractLabs(parsedLabs); loadedSubcontractLabs = true; changed = true; } } else if(lastLoadedSubcontractLabsRaw !== '') { setSubcontractLabs([]); changed = true; }
if(woRaw) { const parsed = JSON.parse(woRaw); if (Array.isArray(parsed)) { WOs = normalizeWorkOrders(parsed); loadedWOs = true; changed = true; } else if(parsed && Array.isArray(parsed.workOrders)) { WOs = normalizeWorkOrders(parsed.workOrders); loadedWOs = true; changed = true; } } else if(lastLoadedWorkOrdersRaw !== '') { WOs = []; changed = true; }
const migratedLegacySetups=migrateLegacySetupAssignments();
const repairedSetupCount=reconcileUnassignedTestSetups();
if(migratedLegacySetups||repairedSetupCount){ changed=true; scheduleSave(); }
if (scheduleRaw) { const parsedSchedule = JSON.parse(scheduleRaw); if(parsedSchedule && typeof parsedSchedule === 'object') { scheduleState = { date: parsedSchedule.date || todayISO(), rosterEmployeeIds: Array.isArray(parsedSchedule.rosterEmployeeIds) ? parsedSchedule.rosterEmployeeIds : (Array.isArray(parsedSchedule.employees) ? parsedSchedule.employees : []), entries: Array.isArray(parsedSchedule.entries) ? parsedSchedule.entries : [], tasks: Array.isArray(parsedSchedule.tasks) ? parsedSchedule.tasks : [] }; loadedSchedule = true; changed = true; } } else if(lastLoadedScheduleRaw !== '') { scheduleState = {date:todayISO(),rosterEmployeeIds:[],entries:[],tasks:[]}; changed = true; }
WOs.forEach(syncWorkOrderStageAfterSubcontract);
normalizeScheduleState();
renderDynamicTestUI();
rememberLoadedState(woRaw, scheduleRaw, testDefinitionsRaw, subcontractLabsRaw);
if (changed || sharedChanged) { render(); renderSchedule(); if (!silent) { showSaveStatus('loaded', `${WOs.length} WOs | ${scheduleState.entries.length} scheduled`); hideSaveStatusSoon(); } }
} catch (e) { console.log('No saved data found.'); }
return changed || loadedWOs || loadedSchedule || loadedTestDefinitions || loadedSubcontractLabs || sharedChanged;
}
async function refreshFromSharedStorage(){ if(!isRemoteStorageMode() || document.hidden || saveTimer || isInteractionOverlayOpen() || autoRefreshInFlight) return; autoRefreshInFlight = true; try { const changed = await loadData({ silent:true }); if(changed){ showSaveStatus('loaded', 'SYNCED'); hideSaveStatusSoon(1800); } } finally { autoRefreshInFlight = false; } }
function stopAutoRefresh(){ if(autoRefreshTimer){ clearInterval(autoRefreshTimer); autoRefreshTimer = null; } }
function startAutoRefresh(){ stopAutoRefresh(); if(!isRemoteStorageMode()) return; autoRefreshTimer = setInterval(() => { refreshFromSharedStorage(); }, AUTO_REFRESH_MS); }
document.addEventListener('visibilitychange', () => { if(!document.hidden) refreshFromSharedStorage(); });
const _origToggleDone = toggleDone; toggleDone = function(id) { _origToggleDone(id); scheduleSave(); };
const _origSaveWO = saveWO; saveWO = function() { if(_origSaveWO()) scheduleSave(); };
const _origDeleteWO = deleteWO; deleteWO = function() { if(!editId)return;
if(!confirm('Delete this work order? This cannot be undone.'))return; WOs=WOs.filter(w=>w.id!==editId); closeModal();render(); scheduleSave(); };
(async function init() { initColumnVisibility(); renderDynamicTestUI(); await (window.authReadyPromise || Promise.resolve()); await loadData(); renderDynamicTestUI(); render(); renderSchedule(); switchView('queue'); startAutoRefresh(); refreshFromSharedStorage();
})();

