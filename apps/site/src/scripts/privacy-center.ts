import { formatBytes, formatString } from "@/lib/format";
import { cacheItems, databaseItems, webStorageItems, type StoredItem } from "@/lib/privacy-storage";
import { withBase } from "@/lib/url";

function bindPrivacy(root: HTMLElement) {
  const labels: Record<string, string> = JSON.parse(root.querySelector("[data-privacy-labels]")!.textContent!);
  const status = root.querySelector<HTMLElement>("[data-status]")!;
  const template = root.querySelector<HTMLTemplateElement>("[data-item]")!;
  const refresh = root.querySelector<HTMLButtonElement>("[data-refresh]")!;
  const stores: Record<string, () => StoredItem[] | Promise<StoredItem[]>> = {
    localStorage: () => webStorageItems(localStorage),
    sessionStorage: () => webStorageItems(sessionStorage),
    IndexedDB: databaseItems,
    CacheStorage: () => cacheItems(new URL(withBase("sw.js"), location.origin).href),
  };

  const renders = new WeakMap<HTMLElement, symbol>();
  async function render(section: HTMLElement) {
    const store = section.dataset.store!;
    const current = Symbol();
    renders.set(section, current);
    const list = section.querySelector("ul")!;
    const total = section.querySelector<HTMLElement>("[data-total]")!;
    total.textContent = "…";
    list.replaceChildren();
    let items: StoredItem[];
    try {
      items = await stores[store]();
    } catch {
      if (renders.get(section) === current) total.textContent = labels.Blocked;
      return;
    }
    if (renders.get(section) !== current) return;
    let bytes = 0;
    for (const item of items) {
      bytes += item.bytes;
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      const title = labels[item.label];
      row.querySelector("strong")!.textContent = title;
      row.querySelector("code")!.textContent = item.name;
      row.querySelector("[data-size]")!.textContent = formatBytes(item.bytes);
      const button = row.querySelector("button")!;
      const target = `${title} (${item.name})`;
      button.setAttribute("aria-label", `${labels.Delete}: ${target}`);
      button.addEventListener("click", async () => {
        if (!window.confirm(formatString(labels.Confirm, target))) return;
        button.disabled = true;
        status.classList.remove("is-error");
        try {
          await item.remove();
          status.textContent = formatString(labels.Deleted, title);
        } catch {
          status.classList.add("is-error");
          status.textContent = labels.Failed;
        }
        await render(section);
      });
      list.append(row);
    }
    total.textContent = items.length ? formatBytes(bytes) : labels.Empty;
  }

  async function update() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    status.textContent = "";
    await Promise.all(Array.from(root.querySelectorAll<HTMLElement>("[data-store]"), render));
    refresh.disabled = false;
  }
  refresh.addEventListener("click", update);
  window.addEventListener("pageshow", update);
}

const root = document.querySelector<HTMLElement>("[data-privacy]");
if (root) bindPrivacy(root);
