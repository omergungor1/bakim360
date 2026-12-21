import { parentPort, workerData } from "node:worker_threads";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
let pdf = await getDocument({
  data: workerData,
  isEvalSupported: false,
  useSystemFonts: false,
  disableFontFace: true,
  stopAtErrors: true,
  maxImageSize: 1000000,
}).promise;
let pages = [];
for (let i = 1; i <= Math.min(40, pdf.numPages); i++) {
  let page = await pdf.getPage(i);
  let text = (await page.getTextContent()).items
    .map((v) => v.str)
    .join(" ")
    .slice(0, 4000)
    .trim();
  if (text) pages.push({ page: i, text });
  page.cleanup();
}
parentPort.postMessage(pages);
