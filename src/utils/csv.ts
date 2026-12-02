// Small CSV helpers shared by the report exports.
//
// Everything is escaped per RFC 4180 so a comma, quote or line break in a
// product name can never shift the columns in Excel or Sheets.

function escapeCsvField(value: string | number): string {
  const text = String(value);

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

export function toCsv(
  header: string[],
  rows: (string | number)[][]
): string {
  return [header, ...rows]
    .map((row) => row.map(escapeCsvField).join(","))
    .join("\r\n");
}

// Excel assumes the system code page for a bare .csv, which mangles ₹ and
// non-ASCII product names. The BOM tells it the file is UTF-8.
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.style.display = "none";

  document.body.appendChild(link);
  link.click();
  link.remove();

  // Safari needs the URL to survive the click before it is revoked.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
