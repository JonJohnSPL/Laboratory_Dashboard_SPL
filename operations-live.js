(function () {
  "use strict";

  const WIP_STORAGE_KEY = "lab-wip-workorders";
  const LAB_VIEW_DURATION_MS = 20_000;
  const FIELD_VIEW_DURATION_MS = 30_000;
  const VIEW_FADE_MS = 250;
  const SCROLL_TOP_PAUSE_MS = 3_000;
  const SCROLL_BOTTOM_PAUSE_MS = 4_000;
  const SCROLL_PX_PER_SECOND = 30;
  const JOB_TYPE_COLORS = ["#fb8d85", "#66d9aa", "#c6a1f7", "#f2c668", "#6bb9f5", "#f292ca"];
  // Use MM-DD for annual holidays or YYYY-MM-DD for one-time events.
  // An exact date overrides an annual entry. Theme names match data-event-theme in CSS.
  const FIELD_CALENDAR_EVENTS = {
    "12-24": { label: "Christmas Eve", theme: "christmas-eve", icon: "❄" },
    "12-25": { label: "Christmas Day", theme: "christmas", icon: "🎄" }
  };
  const TECHNICIAN_COLORS = [
    "#176f73", "#963e25", "#7044a0", "#235da3",
    "#92702a", "#a52e62", "#34713c", "#4a51a8",
    "#6f4334", "#8a376f", "#3f6961", "#48557a"
  ];

  const byId = (id) => document.getElementById(id);

  const { createReferenceCache, createAppStateReader, createRefreshLoop, DIRECTORY_TTL_MS, CATALOG_TTL_MS } = window.dashboardData;
  const { buildTestRowKey, getLegacyTestRows, getAssignmentIdentity } = window.LabWipSubcontracts;
  const directory = createReferenceCache();
  const workOrderState = createAppStateReader([WIP_STORAGE_KEY]);
  const renderedMarkup = new WeakMap();
  const clientLogos = new Map();
  const labViews = [
    { panel: byId("wip-panel"), roll: createRollingList(byId("wip-list")) },
    { panel: byId("subcontract-panel"), roll: createRollingList(byId("subcontract-list")) }
  ];
  const labSwitchTime = byId("lab-switch-time");
  const fieldPanel = byId("field-panel");
  const fieldViews = [
    { grid: byId("schedule-grid"), title: "This Week’s Field Schedule", rolls: [], range: "" },
    { grid: byId("next-schedule-grid"), title: "Next Week’s Field Schedule", rolls: [], range: "" }
  ];
  let activeUserId;
  let activeLabView = 0;
  let labViewElapsed = 0;
  let activeFieldView = 0;
  let fieldViewElapsed = 0;
  let lastFrameTime = null;
  let rolling = false;

  function fitDashboard() {
    const dashboard = byId("tv-dashboard");
    const viewport = document.documentElement;
    const scale = Math.min(viewport.clientWidth / dashboard.offsetWidth, viewport.clientHeight / dashboard.offsetHeight);
    dashboard.style.setProperty("--dashboard-scale", scale);
  }

  function setMarkup(element, markup) {
    if (renderedMarkup.get(element) === markup) return false;
    element.innerHTML = markup;
    renderedMarkup.set(element, markup);
    return true;
  }

  function createRollingList(viewport) {
    let distance = 0;
    let elapsed = 0;
    let position = 0;

    function moveTo(top) {
      if (top !== position) viewport.scrollTop = position = top;
    }

    function reset() {
      elapsed = 0;
      moveTo(0);
    }

    return {
      viewport,
      measure() {
        distance = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
        position = viewport.scrollTop;
      },
      reset,
      advance(delta) {
        if (!distance) {
          reset();
          return;
        }

        elapsed += delta;
        const rollEnd = SCROLL_TOP_PAUSE_MS + distance * 1000 / SCROLL_PX_PER_SECOND;
        if (elapsed >= rollEnd + SCROLL_BOTTOM_PAUSE_MS) {
          reset();
          return;
        }

        const scroll = Math.round((elapsed - SCROLL_TOP_PAUSE_MS) * SCROLL_PX_PER_SECOND / 1000);
        moveTo(Math.min(distance, Math.max(0, scroll)));
      }
    };
  }

  function showLabView(index) {
    labViews[activeLabView].panel.hidden = true;
    activeLabView = index;
    labViewElapsed = 0;
    const { panel, roll } = labViews[activeLabView];
    panel.hidden = false;
    roll.measure();
    roll.advance(0);
  }

  function showFieldView(index) {
    fieldViews[activeFieldView].grid.hidden = true;
    activeFieldView = index;
    fieldViewElapsed = 0;
    const view = fieldViews[index];
    view.grid.hidden = false;
    updateFieldHeading();
    for (const roll of view.rolls) {
      roll.measure();
      roll.advance(0);
    }
  }

  function updateFieldHeading() {
    const view = fieldViews[activeFieldView];
    byId("field-heading").textContent = view.title;
    byId("field-week-range").textContent = view.range;
  }

  function fadeView(panel, elapsed, duration) {
    const visibility = Math.min(elapsed, duration - elapsed) / VIEW_FADE_MS;
    const opacity = visibility < 1 ? visibility.toFixed(3) : "";
    if (panel.style.getPropertyValue("--view-opacity") !== opacity) {
      panel.style.setProperty("--view-opacity", opacity);
    }
  }

  function advanceDashboard(timestamp) {
    const delta = lastFrameTime === null ? 0 : timestamp - lastFrameTime;
    lastFrameTime = timestamp;
    labViews[activeLabView].roll.advance(delta);
    labViewElapsed += delta;
    if (labViewElapsed >= LAB_VIEW_DURATION_MS) {
      showLabView((activeLabView + 1) % labViews.length);
    }
    fadeView(labViews[activeLabView].panel, labViewElapsed, LAB_VIEW_DURATION_MS);
    const seconds = Math.ceil((LAB_VIEW_DURATION_MS - labViewElapsed) / 1000);
    const switchLabel = `Lab view switches in ${seconds}s`;
    if (labSwitchTime.textContent !== switchLabel) labSwitchTime.textContent = switchLabel;
    fieldViews[activeFieldView].rolls.forEach((roll) => roll.advance(delta));
    fieldViewElapsed += delta;
    if (fieldViewElapsed >= FIELD_VIEW_DURATION_MS) {
      showFieldView((activeFieldView + 1) % fieldViews.length);
    }
    fadeView(fieldPanel, fieldViewElapsed, FIELD_VIEW_DURATION_MS);
    requestAnimationFrame(advanceDashboard);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));
  }

  function padNumber(value) {
    return String(value).padStart(2, "0");
  }

  function localDateKey(date) {
    return [
      date.getFullYear(),
      padNumber(date.getMonth() + 1),
      padNumber(date.getDate())
    ].join("-");
  }

  function parseDate(value) {
    if (!value) {
      return null;
    }

    const normalizedValue = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T12:00:00`
      : value;

    const date = new Date(normalizedValue);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  function startOfCurrentWeek() {
    const date = new Date();

    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - date.getDay());

    return date;
  }

  function addDays(date, amount) {
    const nextDate = new Date(date);

    nextDate.setDate(nextDate.getDate() + amount);

    return nextDate;
  }

  function formatShortDate(date) {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric"
    });
  }

  function updateClock() {
    const now = new Date();

    byId("clock").textContent = now.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit"
    });

    byId("date-label").textContent = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric"
    });
  }

  function normalizeTestCode(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function indexTestCatalog(types, aliases) {
    const byId = new Map(types.map((type) => [type.id, type]));
    const byCode = new Map(types.map((type) => [normalizeTestCode(type.test_code), type]));
    for (const alias of aliases) {
      const code = normalizeTestCode(alias.alias_code);
      const type = byId.get(alias.test_type_id);
      if (code && type && !byCode.has(code)) byCode.set(code, type);
    }
    return { byId, byCode };
  }

  function getTestCategory(row, catalog) {
    if (!String(row.code || "").trim()) return "";
    const definition = catalog.byId.get(row.testTypeId) ||
      catalog.byCode.get(normalizeTestCode(row.code)) || catalog.byCode.get(normalizeTestCode(row.type));
    const code = String(definition?.test_code || row.type || row.code).trim().toUpperCase();
    const words = `${code} ${definition?.test_name || ""} ${definition?.matrix_type || ""}`.toUpperCase().replace(/[-_]/g, " ");
    // These test families can run on liquid or gas samples, so check the test before its matrix.
    if (/^(?:3030 |OS SM)|\b(?:ENV|ENVIRONMENTAL|EPA|SOIL|WASTEWATER)\b/.test(words)) return "environmental";
    if (/^AS |\b(?:ANCILLARY|PHYSICAL|DENSITY|VISCOSITY|FLASH POINT|VAPOR PRESSURE)\b/.test(words)) return "ancillary";

    if (definition?.matrix_type === "Gas") return "gas";
    if (definition?.matrix_type === "Liquid") return "liquid";
    if (/(?:^|[^A-Z])GAS|2103/.test(code)) return "gas";
    if (/(?:^|[^A-Z])LIQ|BFVC|^GC$/.test(code)) return "liquid";

    const matrix = String(row.matrix || row.sample?.matrix || "").trim().toLowerCase();
    if (["environmental", "water", "wastewater", "soil"].includes(matrix)) return "environmental";
    if (["ancillary", "physical"].includes(matrix)) return "ancillary";
    if (matrix === "gas") return "gas";
    if (["liquid", "oil", "condensate"].includes(matrix)) return "liquid";
    return "";
  }

  function summarizeTests(rows, catalog) {
    const samples = new Set();
    const quantities = new Map();
    for (const row of rows) {
      if (row.sampleId) samples.add(row.sampleId);
      const code = String(row.code || "").trim().toUpperCase() || "Code unavailable";
      const category = getTestCategory(row, catalog);
      const key = `${category}:${code}`;
      const quantity = quantities.get(key) || { code, category, count: 0 };
      quantity.count += row.count ?? 1;
      quantities.set(key, quantity);
    }
    return { sampleCount: samples.size || null, quantities: [...quantities.values()] };
  }

  function getWorkOrderTestBreakdown(workOrder, catalog) {
    const rows = Array.isArray(workOrder.testRows) && workOrder.testRows.length
      ? workOrder.testRows.map((row, index) => ({
        rowKey: buildTestRowKey(row, index),
        sampleId: String(row?.sampleId || "").trim(),
        code: row?.testCode || row?.type || row?.testType,
        type: row?.type || row?.testType,
        testTypeId: row?.testTypeId,
        matrix: row?.matrix,
        labName: row?.labName,
        subcontracted: row?.subcontracted
      }))
      : getLegacyTestRows(workOrder.samples);
    const rowKeys = new Map(rows.map((row) => [row.rowKey, row]));
    const outsideTests = new Map();
    const assignments = Array.isArray(workOrder.subcontractedTests) ? workOrder.subcontractedTests : [];

    for (const item of assignments) {
      const assignment = getAssignmentIdentity(item);
      if (!assignment) continue;
      const row = rowKeys.get(assignment.rowKey);
      const code = row?.code || item.testCode || item.testType || item.type;
      if (row || code) {
        outsideTests.set(assignment.rowKey, {
          ...row,
          sampleId: row?.sampleId || String(item.sampleId || "").trim(),
          code,
          type: row?.type || item.testType || item.type,
          testTypeId: row?.testTypeId || item.testTypeId,
          matrix: row?.matrix || item.matrix,
          labName: assignment.labName
        });
      }
    }

    for (const row of rows) {
      if (row.subcontracted && !outsideTests.has(row.rowKey)) {
        outsideTests.set(row.rowKey, row);
      }
    }

    const outsideRows = [...outsideTests.values()];
    const inHouseRows = rows.filter(({ rowKey }) => !outsideTests.has(rowKey));
    let inHouse = summarizeTests(inHouseRows, catalog);
    if (!rows.length) {
      const counts = workOrder.counts ?? { GAS: workOrder.gas, LIQ: workOrder.liq, GC: workOrder.gc };
      inHouse = summarizeTests(Object.entries(counts)
        .filter(([, count]) => Number(count) > 0)
        .map(([code, count]) => ({ code, count: Number(count) })), catalog);
      inHouse.sampleCount = workOrder.samples?.length || null;
    }

    const labs = [...new Set(outsideRows.map(({ labName }) => labName).filter(Boolean))];
    return {
      inHouse,
      outside: summarizeTests(outsideRows, catalog),
      outsideLab: labs.join(", ") || "Unassigned Lab"
    };
  }

  function normalizeClientKey(value) {
    return String(value || "").trim().toUpperCase();
  }

  function getWorkOrderClient(workOrder, clients) {
    const code = normalizeClientKey(workOrder.clientCode);
    const legacy = String(workOrder.client || "").trim();
    const legacyKey = normalizeClientKey(legacy);
    const name = String(workOrder.clientName || "").trim();
    const client = clients.byId.get(workOrder.clientId) || clients.byCode.get(code) ||
      clients.byCode.get(legacyKey) || clients.byName.get(normalizeClientKey(name)) || clients.byName.get(legacyKey);
    // Older imports store the code in the client field as well.
    const legacyName = legacyKey !== code && !/^[A-Z0-9_-]+$/.test(legacyKey) ? legacy : "";
    return {
      name: client?.client_name?.trim() || (normalizeClientKey(name) !== code ? name : "") || legacyName || "Client not listed",
      logoPath: client?.logo_path?.trim()
    };
  }

  function loadClientLogo(path) {
    const cached = clientLogos.get(path);
    if (cached && cached.retryAfter > Date.now()) return cached.request;

    const entry = { retryAfter: Infinity };
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    entry.request = window.appAuth.fetch(`/storage/v1/object/authenticated/field-assets/${encodedPath}`, {
      headers: { Accept: "*/*" }
    }).then((response) => {
      if (!response.ok) throw new Error(`Client logo request failed (${response.status}).`);
      return response.blob();
    }).then((blob) => URL.createObjectURL(blob)).catch(() => {
      entry.retryAfter = Date.now() + DIRECTORY_TTL_MS;
      return "";
    });
    clientLogos.set(path, entry);
    return entry.request;
  }

  function updateClientLogos() {
    const images = document.querySelectorAll(".work-order-logo");
    const paths = new Set(Array.from(images, (image) => image.dataset.logoPath));
    for (const [path, entry] of clientLogos) {
      if (paths.has(path)) continue;
      clientLogos.delete(path);
      entry.request.then((url) => { if (url) URL.revokeObjectURL(url); });
    }

    for (const image of images) {
      if (image.hasAttribute("src")) continue;
      loadClientLogo(image.dataset.logoPath).then((url) => {
        if (!url || !image.isConnected) return;
        image.addEventListener("load", () => {
          image.hidden = false;
          labViews[activeLabView].roll.measure();
        }, { once: true });
        image.src = url;
      });
    }
  }

  function getActiveWorkOrders(workOrders) {
    return workOrders
      .filter((workOrder) => {
        const stage = String(workOrder.stage || "").trim().toLowerCase();

        return (
          !workOrder.complete &&
          stage !== "complete" &&
          stage !== "done"
        );
      })
      .sort((left, right) => {
        const leftDate = parseDate(left.dueDate);
        const rightDate = parseDate(right.dueDate);

        return (
          (leftDate?.getTime() || Number.MAX_SAFE_INTEGER) -
          (rightDate?.getTime() || Number.MAX_SAFE_INTEGER)
        );
      });
  }

  function renderWorkOrders(workOrders, clientRecords = [], catalog = indexTestCatalog([], [])) {
    const today = localDateKey(new Date());
    const openWorkOrders = getActiveWorkOrders(workOrders);
    const labRows = [];
    const subcontractRows = [];
    const clients = {
      byId: new Map(clientRecords.map((client) => [client.id, client])),
      byCode: new Map(clientRecords.filter((client) => client.client_code?.trim())
        .map((client) => [normalizeClientKey(client.client_code), client])),
      byName: new Map(clientRecords.filter((client) => client.client_name?.trim())
        .map((client) => [normalizeClientKey(client.client_name), client]))
    };
    let overdueCount = 0;
    let dueTodayCount = 0;

    for (const workOrder of openWorkOrders) {
      const dueDate = parseDate(workOrder.dueDate);
      const dueKey = dueDate ? localDateKey(dueDate) : "";
      const overdue = dueKey && dueKey < today;
      const dueToday = dueKey === today;
      if (overdue) overdueCount++;
      if (dueToday) dueTodayCount++;

      const client = getWorkOrderClient(workOrder, clients);
      const { inHouse, outside, outsideLab } = getWorkOrderTestBreakdown(workOrder, catalog);
      const due = { date: dueDate, overdue, today: dueToday };
      if (inHouse.quantities.length || !outside.quantities.length) {
        labRows.push(renderWorkOrderRow(workOrder, client, due, inHouse));
      }
      if (outside.quantities.length) {
        subcontractRows.push(renderWorkOrderRow(workOrder, client, due, outside, outsideLab));
      }
    }

    byId("metric-open").textContent = openWorkOrders.length;
    byId("metric-overdue").textContent = overdueCount;
    byId("metric-due").textContent = dueTodayCount;
    setMarkup(byId("wip-rows"), labRows.join("") ||
      '<tr><td colspan="5" class="empty-state">No open in-house laboratory work orders.</td></tr>');
    setMarkup(byId("subcontract-rows"), subcontractRows.join("") ||
      '<tr><td colspan="6" class="empty-state">No open subcontracted work orders.</td></tr>');
    updateClientLogos();
    labViews[activeLabView].roll.measure();
  }

  function renderWorkOrderRow(workOrder, client, due, tests, outsideLab = "") {
    const priority = String(workOrder.priority || "").trim().toUpperCase();
    const badgeClass = ["CRITICAL", "URGENT", "HIGH"].includes(priority) ? "high" : priority.toLowerCase();
    const project = workOrder.projectName || workOrder.project || workOrder.notes;
    const testQuantities = tests.quantities
      .sort((left, right) => left.code.localeCompare(right.code))
      .map(({ code, category, count }) => `<span class="test-quantity" data-test-category="${category}">${escapeHtml(code)} <strong>×${count}</strong></span>`)
      .join("");

    return `
      <tr class="wip-row ${due.overdue ? "overdue" : due.today ? "due-today" : ""}">
        <td>
          <div class="work-order-client">
            ${client.logoPath ? `<img class="work-order-logo" data-logo-path="${escapeHtml(client.logoPath)}" alt="" hidden>` : ""}
            <div>
              <div class="work-order-title">WO ${escapeHtml(workOrder.number || "—")} · ${escapeHtml(client.name)}</div>
              ${project ? `<div class="work-order-subtitle">${escapeHtml(project)}</div>` : ""}
            </div>
          </div>
        </td>
        ${outsideLab ? `<td class="outside-lab">${escapeHtml(outsideLab)}</td>` : ""}
        <td class="due-date ${due.overdue ? "overdue" : ""}">
          ${due.date ? escapeHtml(formatShortDate(due.date)) : "No date"}
          ${due.today ? '<div class="work-order-subtitle">Due today</div>' : ""}
          ${due.overdue ? '<div class="work-order-subtitle">Overdue</div>' : ""}
        </td>
        <td class="sample-count">${tests.sampleCount ?? "—"}</td>
        <td><div class="test-quantities">${testQuantities || "—"}</div></td>
        <td><span class="priority-badge ${escapeHtml(badgeClass)}">${escapeHtml(priority || "None")}</span></td>
      </tr>
    `;
  }

  function getFieldJobDate(job) {
    return parseDate(
      job.scheduled_start ||
      job.requested_date
    );
  }

  function getJobTime(job) {
    if (!job.scheduled_start) {
      return "Time TBD";
    }

    const date = parseDate(job.scheduled_start);

    if (!date) {
      return "Time TBD";
    }

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function normalizeJobTypeKey(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  }

  function getPaletteColor(value, palette) {
    let hash = 0;

    for (const character of value) {
      hash = (Math.imul(hash, 31) + character.codePointAt(0)) >>> 0;
    }

    return palette[hash % palette.length];
  }

  function getTechnicianColors(assignments) {
    const technicianIds = new Set(
      assignments.map((assignment) => assignment.resource_id).filter(Boolean)
    );
    const available = new Set(TECHNICIAN_COLORS);
    const colors = new Map();
    const remainingIds = [];

    // Reserve each preferred color before filling in collisions.
    for (const id of Array.from(technicianIds).sort()) {
      const preferred = getPaletteColor(id, TECHNICIAN_COLORS);
      if (available.delete(preferred)) {
        colors.set(id, preferred);
      } else {
        remainingIds.push(id);
      }
    }

    const unusedColors = available.values();
    for (const [index, id] of remainingIds.entries()) {
      const hue = (index * 137.508) % 360;
      const color = unusedColors.next().value || `hsl(${hue} 72% 26%)`;
      colors.set(id, color);
    }

    return colors;
  }

  function renderTechnician(technician) {
    const [first, ...rest] = technician.name.trim().split(/\s+/);
    const initials = [first, rest.at(-1) || ""]
      .map((part) => part.match(/[\p{L}\p{N}]/u)?.[0] || "")
      .join("")
      .toLocaleUpperCase();
    const color = technician.color || "#44576d";

    return `
      <div class="job-technician">
        <span>${escapeHtml(technician.name || "Assigned technician")}</span>
        <span class="technician-badge" style="--technician-color: ${color}" aria-hidden="true">
          ${escapeHtml(initials || "?")}
        </span>
      </div>
    `;
  }

  function renderFieldSchedule(data, weekStart, view) {
    const weekEnd = addDays(weekStart, 6);
    const todayKey = localDateKey(new Date());

    view.range = `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}`;

    const clients = new Map(
      data.clients.map((client) => [
        client.id,
        client.client_name
      ])
    );

    const jobTypes = new Map();

    for (const jobType of data.jobTypes) {
      jobTypes.set(normalizeJobTypeKey(jobType.job_type_name), jobType);
    }
    for (const jobType of data.jobTypes) {
      jobTypes.set(normalizeJobTypeKey(jobType.job_type_key), jobType);
    }

    const sites = new Map(
      data.sites.map((site) => [
        site.id,
        site.site_name
      ])
    );

    const employees = new Map(
      data.employees.map((employee) => {
        const employeeName =
          employee.employee_name ||
          [
            employee.employee_first_name,
            employee.employee_last_name
          ]
            .filter(Boolean)
            .join(" ");

        return [employee.id, employeeName];
      })
    );

    const technicianAssignments = new Map();
    const assignments = data.jobs.flatMap((job) =>
      (job.field_job_assignments || []).map((assignment) => ({ ...assignment, job_id: job.id }))
    );
    const technicianColors = getTechnicianColors(assignments);

    assignments
      .forEach((assignment) => {
        if (!technicianAssignments.has(assignment.job_id)) {
          technicianAssignments.set(assignment.job_id, []);
        }

        technicianAssignments
          .get(assignment.job_id)
          .push({
            name: employees.get(assignment.resource_id) || "",
            color: technicianColors.get(assignment.resource_id)
          });
      });

    const endBoundary = addDays(weekEnd, 1);

    const weeklyJobs = data.jobs
      .filter((job) => {
        const jobDate = getFieldJobDate(job);

        return (
          jobDate &&
          jobDate >= weekStart &&
          jobDate < endBoundary
        );
      })
      .sort((left, right) => {
        return (
          (getFieldJobDate(left)?.getTime() || 0) -
          (getFieldJobDate(right)?.getTime() || 0)
        );
      });

    if (view === fieldViews[0]) {
      byId("week-label").textContent = view.range;
      byId("metric-field").textContent = weeklyJobs.length;
      byId("metric-today").textContent = weeklyJobs.filter((job) =>
        localDateKey(getFieldJobDate(job)) === todayKey
      ).length;
    }

    const days = Array.from(
      { length: 7 },
      (_, dayIndex) => {
        const day = addDays(weekStart, dayIndex);
        const dayKey = localDateKey(day);
        const event = FIELD_CALENDAR_EVENTS[dayKey] ?? FIELD_CALENDAR_EVENTS[dayKey.slice(5)];

        const dayJobs = weeklyJobs.filter((job) => {
          const jobDate = getFieldJobDate(job);

          return jobDate && localDateKey(jobDate) === dayKey;
        });

        return { day, dayKey, dayJobs, event };
      }
    ).filter(({ day, dayJobs, event }) => {
      const weekday = day.getDay();
      return event || dayJobs.length > 0 || (weekday > 0 && weekday < 6);
    });

    const scheduleGrid = view.grid;
    scheduleGrid.style.setProperty("--schedule-days", days.length);
    const daysChanged = setMarkup(scheduleGrid, days.map(({ day, dayKey, event }) => {
      const dayClass = dayKey === todayKey ? "today" : dayKey < todayKey ? "past" : "";
      return `
        <div class="schedule-day ${dayClass}"${event ? ` data-event-theme="${escapeHtml(event.theme || "")}"` : ""}>
          <div class="day-heading">
            <span class="day-name">${day.toLocaleDateString("en-US", { weekday: "short" })}</span>
            <span class="day-date">${formatShortDate(day)}</span>
            ${event ? `<span class="day-event-label">${escapeHtml(event.label)}</span>` : ""}
          </div>
          <div class="day-jobs"><div class="day-job-cards"></div></div>
        </div>
      `;
    }).join(""));
    if (daysChanged) {
      view.rolls = Array.from(scheduleGrid.querySelectorAll(".day-jobs"), (viewport) => createRollingList(viewport));
    }

    days.forEach(
      ({ dayJobs, event }, dayIndex) => {
        const jobCards = dayJobs
          .map((job) => {
            const typeKey = normalizeJobTypeKey(job.job_type);
            const jobType = typeKey ? jobTypes.get(typeKey) : null;
            const typeName = jobType?.job_type_name || job.job_type || "Field Job";
            const configuredColor = String(jobType?.job_type_color || "").trim();
            const color = /^#?[0-9a-f]{6}$/i.test(configuredColor)
              ? `#${configuredColor.replace(/^#/, "")}`
              : typeKey ? getPaletteColor(typeKey, JOB_TYPE_COLORS) : "#9ab0c8";
            const client = clients.get(job.client_id) || job.scope_summary;
            const linkedSites = job.field_job_sites || [];
            const siteIds = new Set([job.site_id, ...linkedSites.map((site) => site.site_id)]);
            const location = Array.from(siteIds, (siteId) => sites.get(siteId))
              .filter(Boolean)
              .join(", ") || "Location TBD";

            const technicians =
              technicianAssignments.get(job.id) || [];

            return `
              <article class="field-job" style="--job-color: ${color}">
                <div class="job-type">${escapeHtml(typeName)}</div>
                ${client ? `<div class="job-title">${escapeHtml(client)}</div>` : ""}
                <div class="job-location">${escapeHtml(location)}</div>
                <div class="job-time">${escapeHtml(getJobTime(job))}</div>
                ${technicians.length ? technicians.map(renderTechnician).join("") : '<div class="job-technician">Unassigned</div>'}
              </article>
            `;
          })
          .join("");

        const roll = view.rolls[dayIndex];
        const eventArt = event?.icon
          ? `<span class="day-event-icon" aria-hidden="true">${escapeHtml(event.icon)}</span>`
          : "";
        setMarkup(roll.viewport.firstElementChild, jobCards || `<div class="empty-state">${eventArt}No jobs</div>`);
        if (!scheduleGrid.hidden) roll.measure();
      }
    );
  }

  function renderFieldWeeks(data, start) {
    fieldViews.forEach((view, index) => renderFieldSchedule(data, addDays(start, index * 7), view));
    updateFieldHeading();
  }

  function loadFieldJobs(start) {
    const end = addDays(start, fieldViews.length * 7);
    const scheduled = `and(scheduled_start.gte.${start.toISOString()},scheduled_start.lt.${end.toISOString()})`;
    const requested = `and(scheduled_start.is.null,requested_date.gte.${localDateKey(start)},requested_date.lt.${localDateKey(end)})`;
    const columns = "id,client_id,site_id,job_type,scheduled_start,requested_date,scope_summary,field_job_sites(site_id),field_job_assignments(resource_id)";
    const filter = `or=(${scheduled},${requested})&field_job_sites.order=sort_order&field_job_assignments.assignment_type=eq.Technician`;
    return window.appAuth.requestJson(`/rest/v1/field_jobs?select=${columns}&${filter}`);
  }

  async function refreshDashboard() {
    const user = window.appAuth.getUser();
    if (!user) return;
    const weekStart = startOfCurrentWeek();

    if (user.id !== activeUserId) {
      if (activeUserId !== undefined) {
        labViews.forEach(({ roll }) => roll.reset());
        showLabView(0);
        renderWorkOrders([]);
        fieldViews.forEach(({ rolls }) => rolls.forEach((roll) => roll.reset()));
        showFieldView(0);
        renderFieldWeeks({ jobs: [], clients: [], jobTypes: [], sites: [], employees: [] }, weekStart);
        byId("last-sync").textContent = "Waiting for data";
      }
      activeUserId = user.id;
      directory.clear();
      workOrderState.clear();
    }

    const [appState, jobs, clients, jobTypes, sites, employees, testTypes, testAliases] = await Promise.all([
      workOrderState.load(),
      loadFieldJobs(weekStart),
      directory.get("/rest/v1/field_clients?select=id,client_name,client_code,logo_path", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/field_job_types?select=job_type_key,job_type_name,job_type_color", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/field_sites?select=id,site_name", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/employees?select=id,employee_name,employee_first_name,employee_last_name", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/lab_test_types?select=id,test_code,test_name,matrix_type", CATALOG_TTL_MS),
      directory.get("/rest/v1/lab_test_type_aliases?select=test_type_id,alias_code", CATALOG_TTL_MS)
    ]);
    if (user.id !== window.appAuth.getUser()?.id) return;

    const parsedValue = JSON.parse(appState.get(WIP_STORAGE_KEY)?.storage_value || "[]");
    const workOrders = Array.isArray(parsedValue) ? parsedValue : parsedValue?.workOrders;
    renderWorkOrders(Array.isArray(workOrders) ? workOrders : [], clients, indexTestCatalog(testTypes, testAliases));
    renderFieldWeeks({ jobs, clients, jobTypes, sites, employees }, weekStart);
    if (!rolling) {
      rolling = true;
      requestAnimationFrame(advanceDashboard);
    }

    byId("sync-status").textContent = "Connected";
    byId("sync-dot").className = "connected";
    byId("last-sync").textContent = `Last updated ${new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit"
    })}`;
  }

  fitDashboard();
  window.addEventListener("resize", fitDashboard);
  document.addEventListener("visibilitychange", () => { lastFrameTime = null; });
  document.fonts?.ready.then(() => {
    labViews[activeLabView].roll.measure();
    fieldViews[activeFieldView].rolls.forEach((roll) => roll.measure());
  });

  updateClock();
  setInterval(updateClock, 1000);
  const refreshLoop = createRefreshLoop(refreshDashboard, (error, limitReached) => {
    console.warn("Live dashboard refresh failed:", error);
    byId("sync-status").textContent = limitReached ? "Data service limit reached" : "Connection issue · Retrying";
    byId("sync-dot").className = "error";
  });
  window.authReadyPromise.then(() => refreshLoop.start());
  byId("refresh-data").addEventListener("click", () => {
    directory.clear();
    refreshLoop.retry();
  });
})();
