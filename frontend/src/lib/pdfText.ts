// Gets the text of a PDF in the browser, line by line, so the report never leaves the device.
// pdf.js is large, so it is loaded only when someone opens a PDF.
export async function pdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  // no WebAssembly: text needs none, and the app's security rules do not allow it
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false });
  const doc = await task.promise;
  const lines: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
    const page = await doc.getPage(n);
    const items = (await page.getTextContent()).items.flatMap((i) => ("str" in i && i.str.trim() ? [{ s: i.str, x: i.transform[4] as number, y: i.transform[5] as number }] : []));
    // words at about the same height form one line, read from left to right
    const rows: { y: number; parts: typeof items }[] = [];
    for (const it of items) {
      const row = rows.find((r) => Math.abs(r.y - it.y) < 3);
      if (row) row.parts.push(it);
      else rows.push({ y: it.y, parts: [it] });
    }
    rows.sort((a, b) => b.y - a.y).forEach((r) => lines.push(r.parts.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join("  ")));
  }
  await task.destroy();
  return lines.join("\n");
}
