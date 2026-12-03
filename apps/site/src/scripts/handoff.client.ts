/**
 * Tool page side of a home-page or result hand-off. `?handoff=` is a one-time
 * key, removed from the address before the file is placed in the tool's own
 * file input. An embedded desktop window is skipped: the shell delivers files
 * itself.
 */

import { deliverFiles } from "@/desktop/file-delivery";
import { takeHandoffFiles } from "@/scripts/file-handoff";

const params = new URLSearchParams(location.search);
const key = params.get("handoff");
const embedded = params.get("embed") === "1";
if (key && !embedded) {
  const url = new URL(location.href);
  url.searchParams.delete("handoff");
  history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
  void takeHandoffFiles(key).then((files) => {
    if (files.length === 0) return;
    const deliver = () => {
      window.setTimeout(() => {
        if (!deliverFiles(document, files)) window.setTimeout(() => deliverFiles(document, files), 50);
      }, 0);
    };
    if (document.readyState === "complete") deliver();
    else window.addEventListener("load", deliver, { once: true });
  });
}
