export function exportToCsv(filename: string, headers: string[], rows: string[][]) {
  const bom = "\uFEFF";
  const csv =
    bom +
    [headers.join(";"), ...rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";"))].join(
      "\r\n"
    );
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
