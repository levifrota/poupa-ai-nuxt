import { ref } from "vue";
import { MAX_INVOICE_PAGES } from "~/lib/parseInvoiceTransaction.js";

function isPasswordException(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { name?: string }).name === "PasswordException";
}

/**
 * Client-side PDF text extraction (via `pdfjs-dist`) for the credit card
 * invoice import flow. The original file bytes only ever live in memory
 * here — nothing is uploaded to any server/Storage. Handles
 * password-protected PDFs via `needsPassword`/`submitPassword`.
 */
export function usePdfTextExtractor() {
  const isExtracting = ref(false);
  const needsPassword = ref(false);
  const passwordError = ref<string | null>(null);
  const error = ref<string | null>(null);

  let pendingData: ArrayBuffer | undefined;
  let operationId = 0;
  let activeTask: { destroy(): Promise<void> } | undefined;

  /**
   * Invalidates any in-flight extraction (so its result is dropped) and
   * destroys its PDF loading task. Returns the id of the new operation.
   */
  function beginOperation(): number {
    operationId += 1;
    const task = activeTask;
    activeTask = undefined;
    task?.destroy().catch(() => undefined);
    return operationId;
  }

  async function loadPdfJs() {
    const pdfjsLib = await import("pdfjs-dist");
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
    return pdfjsLib;
  }

  async function extractPages(
    data: ArrayBuffer,
    operation: number,
    password?: string
  ): Promise<string[]> {
    const pdfjsLib = await loadPdfJs();
    if (operation !== operationId) return [];
    // pdf.js may transfer (detach) the buffer to its worker; pass a copy so a
    // password retry can reuse the original bytes.
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)), password });
    activeTask = loadingTask;

    try {
      const pdf = await loadingTask.promise;
      const pages: string[] = [];
      const pageLimit = Math.min(pdf.numPages, MAX_INVOICE_PAGES);

      for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber++) {
        if (operation !== operationId) return pages;
        const page = await pdf.getPage(pageNumber);
        try {
          const content = await page.getTextContent();
          pages.push(reconstructPageText(content.items));
        } finally {
          page.cleanup();
        }
      }
      return pages;
    } finally {
      // Frees the worker, parsed document and decoded fonts even on errors.
      if (activeTask === loadingTask) activeTask = undefined;
      await loadingTask.destroy();
    }
  }

  /**
   * Rebuilds a page's text with real line breaks. `pdfjs-dist` returns text
   * as a flat list of positioned fragments — naively joining them with a
   * space collapses every line on the page into one, which breaks any
   * line-based parsing (see `filterInvoiceLines`). We start a new line
   * whenever a fragment's vertical position jumps (a new row on the page)
   * or when pdfjs itself flags `hasEOL`.
   */
  function reconstructPageText(items: unknown[]): string {
    const lines: string[] = [];
    let currentLine = "";
    let previousY: number | undefined;

    for (const item of items) {
      if (!item || typeof item !== "object" || !("str" in item)) continue;
      const textItem = item as { str: string; transform?: number[]; hasEOL?: boolean };
      const y = textItem.transform?.[5];

      if (previousY !== undefined && y !== undefined && Math.abs(y - previousY) > 2) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = "";
      }

      currentLine += `${textItem.str} `;
      if (y !== undefined) previousY = y;

      if (textItem.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = "";
        previousY = undefined;
      }
    }

    if (currentLine.trim()) lines.push(currentLine.trim());
    return lines.join("\n");
  }

  /**
   * Extracts the text of every page of a PDF file. If the PDF is
   * password-protected, sets `needsPassword.value = true` and returns
   * `undefined` — call `submitPassword` once the user provides one.
   */
  async function extractText(file: File): Promise<string[] | undefined> {
    if (import.meta.server) return undefined;

    const operation = beginOperation();
    error.value = null;
    passwordError.value = null;
    needsPassword.value = false;
    isExtracting.value = true;

    try {
      const data = await file.arrayBuffer();
      if (operation !== operationId) return undefined;
      pendingData = data;
      const pages = await extractPages(data, operation);
      if (operation !== operationId) return undefined;
      pendingData = undefined;
      return pages;
    } catch (err) {
      if (operation !== operationId) return undefined;
      if (isPasswordException(err)) {
        needsPassword.value = true;
        return undefined;
      }
      error.value = "Não foi possível ler o PDF. Verifique se o arquivo não está corrompido.";
      pendingData = undefined;
      return undefined;
    } finally {
      if (operation === operationId) isExtracting.value = false;
    }
  }

  /**
   * Retries extraction with a password after `extractText` flagged
   * `needsPassword`. Can be called again if the password was incorrect.
   */
  async function submitPassword(password: string): Promise<string[] | undefined> {
    if (!pendingData) return undefined;

    const operation = beginOperation();
    passwordError.value = null;
    isExtracting.value = true;

    try {
      const pages = await extractPages(pendingData, operation, password);
      if (operation !== operationId) return undefined;
      needsPassword.value = false;
      pendingData = undefined;
      return pages;
    } catch (err) {
      if (operation !== operationId) return undefined;
      if (isPasswordException(err)) {
        passwordError.value = "Senha incorreta. Tente novamente.";
        return undefined;
      }
      error.value = "Não foi possível ler o PDF. Verifique se o arquivo não está corrompido.";
      pendingData = undefined;
      needsPassword.value = false;
      return undefined;
    } finally {
      if (operation === operationId) isExtracting.value = false;
    }
  }

  /** Cancels any in-flight extraction, discards the in-memory PDF bytes and resets all reactive state. */
  function reset() {
    beginOperation();
    pendingData = undefined;
    isExtracting.value = false;
    needsPassword.value = false;
    passwordError.value = null;
    error.value = null;
  }

  return {
    isExtracting,
    needsPassword,
    passwordError,
    error,
    extractText,
    submitPassword,
    reset,
  };
}
