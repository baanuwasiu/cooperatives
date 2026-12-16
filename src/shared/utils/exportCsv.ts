
export function exportToCsv(filename: string, rows: any[]) {
  if (!rows.length) return;
  const separator = ",";
  const keys = Object.keys(rows[0]);
  const csvContent =
    keys.join(separator) +
    "\n" +
    rows
      .map((row) =>
        keys
          .map((k) => {
            const cell =
              typeof row[k] === "string"
                ? row[k].replace(/"/g, '""')
                : row[k] == null
                ? ""
                : JSON.stringify(row[k]);
            return `"${cell}"`;
          })
          .join(separator)
      )
      .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.click();
}
