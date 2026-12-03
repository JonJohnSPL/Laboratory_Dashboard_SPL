(function () {
  "use strict";

  const WIP_STORAGE_KEY = "lab-wip-workorders";
  const LAB_MIN_VIEW_MS = 20_000;
  const SCROLL_TOP_PAUSE_MS = 3_000;
  const SCROLL_BOTTOM_PAUSE_MS = 4_000;
  const LAB_RESET_PAUSE_MS = 2_000;
  const SCROLL_PX_PER_SECOND = 30;
  const JOB_TYPE_COLORS = ["#fb8d85", "#66d9aa", "#c6a1f7", "#f2c668", "#6bb9f5", "#f292ca"];
  const TECHNICIAN_COLORS = [
    "#176f73", "#963e25", "#7044a0", "#235da3",
    "#92702a", "#a52e62", "#34713c", "#4a51a8",
    "#6f4334", "#8a376f", "#3f6961", "#48557a"
  ];

  const byId = (id) => document.getElementById(id);

  const { createReferenceCache, createAppStateReader, createRefreshLoop, DIRECTORY_TTL_MS } = window.dashboardData;
  const { buildTestRowKey, getLegacyTestRows, getAssignmentIdentity } = window.LabWipSubcontracts;
  const directory = createReferenceCache();
  const workOrderState = createAppStateReader([WIP_STORAGE_KEY]);
  const renderedMarkup = new WeakMap();
  const labViews = [
    { panel: byId("wip-panel"), roll: createRollingList(byId("wip-list"), LAB_MIN_VIEW_MS, LAB_RESET_PAUSE_MS) },
    { panel: byId("subcontract-panel"), roll: createRollingList(byId("subcontract-list"), LAB_MIN_VIEW_MS, LAB_RESET_PAUSE_MS) }
  ];
  let activeUserId;
  let activeLabView = 0;
  let fieldRolls = [];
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

  function createRollingList(viewport, minimumDuration = 0, resetPause = 0) {
    let distance = 0;
    let elapsed = 0;
    let position = 0;
    let finishAt = null;

    function moveTo(top) {
      if (top !== position) viewport.scrollTop = position = top;
    }

    function reset() {
      elapsed = 0;
      finishAt = null;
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
        if (!distance && !minimumDuration) {
          reset();
          return false;
        }

        elapsed += delta;
        if (finishAt === null) {
          const rollEnd = SCROLL_TOP_PAUSE_MS + distance * 1000 / SCROLL_PX_PER_SECOND;
          if (distance && elapsed < rollEnd + SCROLL_BOTTOM_PAUSE_MS) {
            const scroll = Math.round((elapsed - SCROLL_TOP_PAUSE_MS) * SCROLL_PX_PER_SECOND / 1000);
            moveTo(Math.min(distance, Math.max(0, scroll)));
            return false;
          }

          moveTo(0);
          if (!distance) {
            // A list that gains overflow during its dwell can still complete a pass.
            if (elapsed < minimumDuration) return false;
          }
          finishAt = distance ? Math.max(minimumDuration, elapsed + resetPause) : elapsed;
        }
        if (elapsed < finishAt) return false;

        reset();
        return true;
      }
    };
  }

  function showLabView(index) {
    labViews[activeLabView].roll.reset();
    labViews[activeLabView].panel.hidden = true;
    activeLabView = index;
    labViews[activeLabView].panel.hidden = false;
    labViews[activeLabView].roll.measure();
    labViews[activeLabView].roll.reset();
  }

  function advanceDashboard(timestamp) {
    const delta = lastFrameTime === null ? 0 : timestamp - lastFrameTime;
    lastFrameTime = timestamp;
    if (labViews[activeLabView].roll.advance(delta)) {
      showLabView((activeLabView + 1) % labViews.length);
    }
    fieldRolls.forEach((roll) => roll.advance(delta));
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

  function getLegacyTestCount(workOrder) {
    if (workOrder.counts && typeof workOrder.counts === "object") {
      return Object.values(workOrder.counts).reduce(
        (total, value) => total + (Number(value) || 0),
        0
      );
    }

    return (
      (Number(workOrder.gas) || 0) +
      (Number(workOrder.liq) || 0)
    );
  }

  function getWorkOrderTestBreakdown(workOrder) {
    const rows = Array.isArray(workOrder.testRows) && workOrder.testRows.length
      ? workOrder.testRows.map((row, index) => ({ row, rowKey: buildTestRowKey(row, index) }))
      : getLegacyTestRows(workOrder.samples);
    const rowKeys = new Set(rows.map(({ rowKey }) => rowKey));
    const outsideTests = new Map();
    const assignments = Array.isArray(workOrder.subcontractedTests) ? workOrder.subcontractedTests : [];

    for (const item of assignments) {
      const assignment = getAssignmentIdentity(item);
      if (assignment && (rowKeys.has(assignment.rowKey) || item.testType || item.testCode || item.type)) {
        outsideTests.set(assignment.rowKey, assignment.labName);
      }
    }

    for (const { row, rowKey } of rows) {
      if (row?.subcontracted && !outsideTests.has(rowKey)) {
        outsideTests.set(rowKey, row.labName || "");
      }
    }

    const labs = [...new Set([...outsideTests.values()].filter(Boolean))];
    return {
      inHouseCount: rows.length
        ? rows.filter(({ rowKey }) => !outsideTests.has(rowKey)).length
        : getLegacyTestCount(workOrder),
      outsideCount: outsideTests.size,
      outsideLab: labs.join(", ") || "Unassigned Lab"
    };
  }

  function getClientName(workOrder) {
    return (
      workOrder.clientName ||
      workOrder.client ||
      workOrder.clientCode ||
      "Client not listed"
    );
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

  function renderWorkOrders(workOrders) {
    const today = localDateKey(new Date());
    const openWorkOrders = getActiveWorkOrders(workOrders);

    const overdueCount = openWorkOrders.filter(
      (workOrder) => workOrder.dueDate && workOrder.dueDate < today
    ).length;

    const dueTodayCount = openWorkOrders.filter(
      (workOrder) => workOrder.dueDate === today
    ).length;

    byId("metric-open").textContent = openWorkOrders.length;
    byId("metric-overdue").textContent = overdueCount;
    byId("metric-due").textContent = dueTodayCount;

    const labRows = [];
    const subcontractRows = [];
    for (const workOrder of openWorkOrders) {
      const { inHouseCount, outsideCount, outsideLab } = getWorkOrderTestBreakdown(workOrder);
      if (inHouseCount || !outsideCount) {
        labRows.push(renderWorkOrderRow(workOrder, today, inHouseCount));
      }
      if (outsideCount) {
        subcontractRows.push(renderWorkOrderRow(workOrder, today, outsideCount, outsideLab));
      }
    }

    setMarkup(byId("wip-rows"), labRows.join("") ||
      '<tr><td colspan="4" class="empty-state">No open in-house laboratory work orders.</td></tr>');
    setMarkup(byId("subcontract-rows"), subcontractRows.join("") ||
      '<tr><td colspan="5" class="empty-state">No open subcontracted work orders.</td></tr>');
    labViews[activeLabView].roll.measure();
  }

  function renderWorkOrderRow(workOrder, today, testCount, outsideLab = "") {
    const dueDate = parseDate(workOrder.dueDate);
    const overdue = workOrder.dueDate && workOrder.dueDate < today;
    const priority = String(workOrder.priority || "").toUpperCase();
    const stage = outsideLab ? "Subcontracted" : String(workOrder.stage || "Running");
    const urgent = priority === "HIGH" || priority === "URGENT";
    const pending = outsideLab || stage.toLowerCase().includes("pending");
    const badgeClass = urgent ? "high" : pending ? "pending" : "";
    const project = workOrder.projectName || workOrder.project || workOrder.notes;

    return `
      <tr class="wip-row">
        <td>
          <div class="work-order-title">WO ${escapeHtml(workOrder.number || "—")} · ${escapeHtml(getClientName(workOrder))}</div>
          ${project ? `<div class="work-order-subtitle">${escapeHtml(project)}</div>` : ""}
        </td>
        ${outsideLab ? `<td class="outside-lab" title="${escapeHtml(outsideLab)}">${escapeHtml(outsideLab)}</td>` : ""}
        <td class="due-date ${overdue ? "overdue" : ""}">
          ${dueDate ? escapeHtml(formatShortDate(dueDate)) : "No date"}
          ${overdue ? '<div class="work-order-subtitle">Overdue</div>' : ""}
        </td>
        <td class="test-count">${testCount}</td>
        <td><span class="status-badge ${badgeClass}">${escapeHtml(urgent ? priority : stage)}</span></td>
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

  function renderFieldSchedule(data) {
    const weekStart = startOfCurrentWeek();
    const weekEnd = addDays(weekStart, 6);
    const todayKey = localDateKey(new Date());

    byId("week-label").textContent =
      `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}`;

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

    byId("metric-field").textContent = weeklyJobs.length;

    byId("metric-today").textContent = weeklyJobs.filter((job) => {
      const date = getFieldJobDate(job);

      return date && localDateKey(date) === todayKey;
    }).length;

    const days = Array.from(
      { length: 7 },
      (_, dayIndex) => {
        const day = addDays(weekStart, dayIndex);
        const dayKey = localDateKey(day);

        const dayJobs = weeklyJobs.filter((job) => {
          const jobDate = getFieldJobDate(job);

          return jobDate && localDateKey(jobDate) === dayKey;
        });

        return { day, dayKey, dayJobs };
      }
    ).filter(({ day, dayJobs }) => {
      const weekday = day.getDay();
      return dayJobs.length > 0 || (weekday > 0 && weekday < 6);
    });

    const scheduleGrid = byId("schedule-grid");
    scheduleGrid.style.setProperty("--schedule-days", days.length);
    const daysChanged = setMarkup(scheduleGrid, days.map(({ day, dayKey }) => `
      <div class="schedule-day ${dayKey === todayKey ? "today" : ""}">
        <div class="day-heading">
          <span class="day-name">${day.toLocaleDateString("en-US", { weekday: "short" })}</span>
          <span class="day-date">${formatShortDate(day)}</span>
        </div>
        <div class="day-jobs"><div class="day-job-cards"></div></div>
      </div>
    `).join(""));
    if (daysChanged) {
      fieldRolls = Array.from(scheduleGrid.querySelectorAll(".day-jobs"), (viewport) => createRollingList(viewport));
    }

    days.forEach(
      ({ dayJobs }, dayIndex) => {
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

        const roll = fieldRolls[dayIndex];
        setMarkup(roll.viewport.firstElementChild, jobCards || '<div class="empty-state">No jobs</div>');
        roll.measure();
      }
    );
  }

  function loadWeeklyJobs() {
    const start = startOfCurrentWeek();
    const end = addDays(start, 7);
    const scheduled = `and(scheduled_start.gte.${start.toISOString()},scheduled_start.lt.${end.toISOString()})`;
    const requested = `and(scheduled_start.is.null,requested_date.gte.${localDateKey(start)},requested_date.lt.${localDateKey(end)})`;
    const columns = "id,client_id,site_id,job_type,scheduled_start,requested_date,scope_summary,field_job_sites(site_id),field_job_assignments(resource_id)";
    const filter = `or=(${scheduled},${requested})&field_job_sites.order=sort_order&field_job_assignments.assignment_type=eq.Technician`;
    return window.appAuth.requestJson(`/rest/v1/field_jobs?select=${columns}&${filter}`);
  }

  async function refreshDashboard() {
    const user = window.appAuth.getUser();
    if (!user) return;

    if (user.id !== activeUserId) {
      if (activeUserId !== undefined) {
        showLabView(0);
        renderWorkOrders([]);
        renderFieldSchedule({ jobs: [], clients: [], jobTypes: [], sites: [], employees: [] });
        byId("last-sync").textContent = "Waiting for data";
      }
      activeUserId = user.id;
      directory.clear();
      workOrderState.clear();
    }

    const [appState, jobs, clients, jobTypes, sites, employees] = await Promise.all([
      workOrderState.load(),
      loadWeeklyJobs(),
      directory.get("/rest/v1/field_clients?select=id,client_name", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/field_job_types?select=job_type_key,job_type_name,job_type_color", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/field_sites?select=id,site_name", DIRECTORY_TTL_MS),
      directory.get("/rest/v1/employees?select=id,employee_name,employee_first_name,employee_last_name", DIRECTORY_TTL_MS)
    ]);
    if (user.id !== window.appAuth.getUser()?.id) return;

    const parsedValue = JSON.parse(appState.get(WIP_STORAGE_KEY)?.storage_value || "[]");
    const workOrders = Array.isArray(parsedValue) ? parsedValue : parsedValue?.workOrders;
    renderWorkOrders(Array.isArray(workOrders) ? workOrders : []);
    renderFieldSchedule({ jobs, clients, jobTypes, sites, employees });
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
    fieldRolls.forEach((roll) => roll.measure());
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
