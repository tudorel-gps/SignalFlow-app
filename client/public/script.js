(function() {
  function downloadCsv(csvContent, fileName = 'export.csv') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });

    if (navigator.msSaveBlob) {
      navigator.msSaveBlob(blob, fileName);
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function jsonToCsv(data) {
    if (!Array.isArray(data) || data.length === 0) {
      return '';
    }

    const headers = Object.keys(data[0]);
    const rows = data.map((item) =>
      headers
        .map((header) => {
          const value = item[header];
          const text = value === null || value === undefined ? '' : String(value).replace(/"/g, '""');
          return `"${text}"`;
        })
        .join(',')
    );

    return [headers.join(','), ...rows].join('\n');
  }

  function exportJsonToCsv(data, fileName = 'export.csv') {
    const csvContent = jsonToCsv(data);
    if (!csvContent) {
      console.warn('No data available to export');
      return;
    }

    downloadCsv(csvContent, fileName);
  }

  function exportTableToCsv(selector, fileName = 'export.csv') {
    const table = typeof selector === 'string' ? document.querySelector(selector) : selector;
    if (!table || !(table instanceof HTMLTableElement)) {
      console.warn('Table element not found for CSV export', selector);
      return;
    }

    const rows = Array.from(table.querySelectorAll('tr'));
    const csvContent = rows
      .map((row) =>
        Array.from(row.querySelectorAll('th, td'))
          .map((cell) => `"${String(cell.innerText).replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n');

    downloadCsv(csvContent, fileName);
  }

  window.downloadCsv = downloadCsv;
  window.exportJsonToCsv = exportJsonToCsv;
  window.exportTableToCsv = exportTableToCsv;
})();
