(function () {
  "use strict";

  function buildTestRowKey(row, rowIndex = 0) {
    const id = String(row?.id || "").trim();
    if (id) return id;
    const sampleId = String(row?.sampleId || `UNASSIGNED-${rowIndex + 1}`).trim();
    const code = String(row?.testCode || row?.type || "").trim();
    return `${sampleId}::${code}::${rowIndex}`;
  }

  function getLegacyTestRows(samples) {
    return (Array.isArray(samples) ? samples : []).flatMap((sample, sampleIndex) => {
      const codes = Array.isArray(sample?.testCodes) ? sample.testCodes : [];
      return codes.map((code, codeIndex) => {
        // The Lab WIP editor stores legacy sample assignments with this row index.
        const rowIndex = sampleIndex * 1000 + codeIndex;
        const sampleId = String(sample?.sampleId || `UNASSIGNED-${sampleIndex + 1}`);
        const rowKey = buildTestRowKey({ sampleId, testCode: code }, rowIndex);
        return { sample, sampleId, code, rowIndex, rowKey };
      });
    });
  }

  function getAssignmentIdentity(item) {
    const rowKey = String(item?.rowKey || item?.rowId || item?.id || "").trim();
    const labId = String(item?.labId || "").trim();
    const labName = String(item?.labName || "").trim();
    return rowKey && (labId || labName) ? { rowKey, labId, labName } : null;
  }

  window.LabWipSubcontracts = { buildTestRowKey, getLegacyTestRows, getAssignmentIdentity };
})();
