/**
 * "Open this file on desktop" beside the existing "Open on desktop" link.
 * Shown only when the page already holds a file. Parks those files through
 * the desk handoff (IndexedDB, not localStorage) and opens
 * `/{lang}/desktop/?open=<slug>&handoff=<key>`. Typed text stays on this page.
 * A file over the handoff cap has no file-system handle here, so it is not
 * copied and the limit sentence is shown. No-ops when the button is absent.
 */

import { formatBytes, formatString } from "@/lib/format";
import { HANDOFF_MAX_BLOB_BYTES, handoffBlobTooLarge, parkHandoff } from "@/scripts/file-handoff";
import { onPageWorkFiles, pageWorkFiles } from "@/scripts/page-files";

function init(): void {
  const button = document.querySelector<HTMLButtonElement>("[data-desk-open-file]");
  if (!button) return;
  const note = document.querySelector<HTMLElement>("[data-desk-open-file-note]");
  const template = button.dataset.tooLarge ?? "";
  const href = button.dataset.href ?? "";

  const sync = () => {
    const files = pageWorkFiles();
    button.hidden = files.length === 0;
    if (files.length === 0 && note) {
      note.hidden = true;
      note.textContent = "";
    }
  };
  sync();
  onPageWorkFiles(sync);

  button.addEventListener("click", () => {
    const files = pageWorkFiles();
    if (files.length === 0 || !href) return;
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (handoffBlobTooLarge(total)) {
      if (note) {
        note.textContent = formatString(template, formatBytes(HANDOFF_MAX_BLOB_BYTES));
        note.hidden = false;
      }
      return;
    }
    if (note) {
      note.hidden = true;
      note.textContent = "";
    }
    void parkHandoff({ files }).then((key) => {
      const url = new URL(href, location.origin);
      url.searchParams.set("handoff", key);
      location.assign(`${url.pathname}${url.search}${url.hash}`);
    }).catch(() => {
      if (note) {
        note.hidden = true;
        note.textContent = "";
      }
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
