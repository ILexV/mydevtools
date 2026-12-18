import { formatBytes, formatString, progressPercent } from "@/lib/format";
import { rememberZoneFiles } from "@/scripts/page-files";
import { bindDropzone, copyWithFeedback, revealOutput, setDropzoneHasFile } from "@/scripts/tool-ui";
import { MAX_RESIZE_DIMENSION } from "./image-tools";
import { LocalToolError } from "./local-tool-error";
import { appendMeta, buildFileRow, downloadLink } from "./pdf-file-ui";
import { runPhotos, type PhotoPreview } from "./recipe-photos";
import { RECIPE_MAX_STEPS, RECIPE_OPERATIONS, readRecipe, transformText, type Recipe, type RecipeStep } from "./recipes";

const STORAGE_KEY = "mdt.recipes.v1";

function initRecipes(root: HTMLElement) {
  if (root.dataset.bound) return;
  root.dataset.bound = "true";
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#recipe-${id}`)!;
  const s = JSON.parse(el("strings").textContent!) as Record<string, string>;
  const preset = el<HTMLSelectElement>("preset");
  const draft = el<HTMLOptionElement>("draft");
  const saved = el<HTMLOptGroupElement>("saved");
  const name = el<HTMLInputElement>("name");
  const remove = el<HTMLButtonElement>("delete");
  const importFile = el<HTMLInputElement>("import");
  const input = el<HTMLTextAreaElement>("input");
  const zone = el("drop");
  const operation = el<HTMLSelectElement>("operation");
  const add = el<HTMLButtonElement>("add");
  const list = el("steps");
  const template = el<HTMLTemplateElement>("step");
  const run = el<HTMLButtonElement>("run");
  const error = el("error");
  const note = el("note");
  const progress = el("progress");
  const stage = el<HTMLSelectElement>("stage");
  const output = el<HTMLTextAreaElement>("output");
  const copy = el<HTMLButtonElement>("copy");
  const image = el<HTMLImageElement>("image");
  const details = el("details");
  const download = el<HTMLAnchorElement>("download");
  const entries = el("entries");

  let mode: Recipe["mode"] = "text";
  let steps: RecipeStep[] = [];
  let files: File[] = [];
  let library: Recipe[] = [];
  let job: AbortController | undefined;
  let previews: Array<string | PhotoPreview> = [];
  const urls: string[] = [];

  function message(text = "", failed = false) {
    error.hidden = !text || !failed;
    note.hidden = !text || failed;
    (failed ? error : note).textContent = text;
  }

  function fileUrl(blob: Blob) {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    return url;
  }

  function showStage() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.length = 0;
    entries.replaceChildren();
    image.removeAttribute("src");
    download.removeAttribute("href");
    const result = previews[stage.selectedIndex];
    el("empty").hidden = result !== undefined;
    stage.hidden = download.hidden = details.hidden = result === undefined;
    copy.hidden = output.hidden = typeof result !== "string";
    output.value = typeof result === "string" ? result : "";
    image.hidden = entries.hidden = true;
    if (result === undefined) return;
    if (typeof result === "string") {
      const op = steps[stage.selectedIndex].op;
      const ext = op === "csv" ? "csv" : op === "format" || op === "select" ? "json" : "txt";
      const type = ext === "json" ? "application/json" : ext === "csv" ? "text/csv" : "text/plain";
      const blob = new Blob([result], { type: `${type};charset=utf-8` });
      download.href = fileUrl(blob);
      download.download = `result.${ext}`;
      details.textContent = `${download.download} · ${formatBytes(blob.size)}`;
      return;
    }
    download.href = fileUrl(result.blob);
    download.download = result.name;
    details.textContent = [result.name, result.dimensions, formatBytes(result.blob.size)].filter(Boolean).join(" · ");
    if (result.blob.type.startsWith("image/")) {
      image.hidden = false;
      image.src = download.href;
      image.alt = result.name;
    }
    if (result.entries) {
      entries.hidden = false;
      result.entries.forEach((entry, index) => {
        const row = buildFileRow(entry.name, index);
        appendMeta(row.meta, formatBytes(entry.size));
        if (entry.blob) row.actions.append(downloadLink(fileUrl(entry.blob), entry.name, s.Download));
        entries.append(row.li);
      });
    }
  }

  function invalidate() {
    job?.abort();
    job = undefined;
    progress.hidden = true;
    run.disabled = steps.length === 0;
    message();
    if (previews.length) {
      previews = [];
      stage.replaceChildren();
      showStage();
    }
  }

  function edited() {
    invalidate();
    draft.selected = true;
    remove.hidden = true;
  }

  function renderSteps() {
    list.replaceChildren();
    let dragging = -1;
    const move = (from: number, to: number) => {
      const [step] = steps.splice(from, 1);
      steps.splice(to, 0, step);
      edited();
      renderSteps();
      list.children[to].querySelector<HTMLButtonElement>(to > from ? "[data-up]" : "[data-down]")?.focus();
    };
    steps.forEach((step, index) => {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
      row.querySelector(".recipe-title")!.textContent = `${index + 1}. ${s[step.op]}`;
      const up = row.querySelector<HTMLButtonElement>("[data-up]")!;
      const down = row.querySelector<HTMLButtonElement>("[data-down]")!;
      up.disabled = index === 0;
      down.disabled = index === steps.length - 1;
      up.onclick = () => move(index, index - 1);
      down.onclick = () => move(index, index + 1);
      row.querySelector<HTMLButtonElement>("[data-remove]")!.onclick = () => {
        steps.splice(index, 1);
        edited();
        renderSteps();
      };
      const field = row.querySelector("input")!;
      if (step.op === "select" || step.op === "resize" || step.op === "webp") {
        row.querySelector("label")!.hidden = false;
        const label = row.querySelector(".ds-label")!;
        if (step.op === "select") {
          label.textContent = s.Fields;
          field.maxLength = 512;
          field.value = step.fields;
        } else {
          label.textContent = step.op === "resize" ? s.Side : s.Quality;
          field.type = "number";
          field.min = "1";
          field.max = String(step.op === "resize" ? MAX_RESIZE_DIMENSION : 100);
          field.value = String(step.op === "resize" ? step.side : step.quality);
        }
        field.required = true;
        field.oninput = () => {
          if (step.op === "select") step.fields = field.value;
          else if (step.op === "resize") step.side = field.valueAsNumber;
          else step.quality = field.valueAsNumber;
          edited();
        };
      }
      row.ondragstart = (event) => {
        if (!event.dataTransfer || event.target === field) return event.preventDefault();
        dragging = index;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
      };
      row.ondragover = (event) => {
        if (dragging < 0) return;
        event.preventDefault();
        row.classList.toggle("is-target", dragging !== index);
      };
      row.ondragleave = () => row.classList.remove("is-target");
      row.ondrop = (event) => {
        if (dragging < 0) return;
        event.preventDefault();
        if (dragging !== index) move(dragging, index);
      };
      row.ondragend = () => {
        dragging = -1;
        list.querySelector(".is-target")?.classList.remove("is-target");
      };
      list.append(row);
    });
    add.disabled = steps.length >= RECIPE_MAX_STEPS;
    run.disabled = !steps.length;
  }

  function load(recipe?: Recipe) {
    invalidate();
    mode = recipe?.mode ?? (preset.value === "images" ? "images" : "text");
    const defaults = RECIPE_OPERATIONS[mode];
    steps = (recipe?.steps ?? defaults.slice(0, 4)).map((step) => ({ ...step }));
    name.value = recipe?.name ?? s[mode === "images" ? "PhotoPreset" : "TextPreset"];
    remove.hidden = !preset.value.startsWith("saved:");
    input.hidden = el("example").hidden = mode !== "text";
    el("photos").hidden = mode !== "images";
    operation.replaceChildren(...defaults.map(({ op }) => new Option(s[op], op)));
    renderSteps();
  }

  function readLibrary() {
    const records: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(records)) throw new LocalToolError("StorageError");
    return records.map(readRecipe);
  }

  function renderLibrary() {
    saved.replaceChildren(...library.map((recipe) => new Option(recipe.name, `saved:${recipe.name}`)));
    saved.hidden = !library.length;
  }

  function snapshot(): Recipe | undefined {
    for (const field of list.querySelectorAll("input:invalid")) {
      (field as HTMLInputElement).reportValidity();
      return;
    }
    try {
      return readRecipe({ version: 1, name: name.value.trim() || s[mode === "images" ? "PhotoPreset" : "TextPreset"], mode, steps });
    } catch (cause) {
      message(cause instanceof LocalToolError ? s[cause.code] : s.InvalidRecipe, true);
    }
  }

  function changeLibrary(deleting: boolean) {
    const recipe = deleting ? undefined : snapshot();
    if (!deleting && !recipe) return;
    const key = recipe?.name ?? preset.value.slice(6);
    try {
      const current = readLibrary();
      const next = current.filter((item) => item.name !== key);
      if (deleting || next.length !== current.length) {
        if (!window.confirm(formatString(deleting ? s.ConfirmDelete : s.ConfirmReplace, key))) return;
      }
      if (recipe) next.push(recipe);
      if (next.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_KEY);
      library = next;
      renderLibrary();
      preset.value = recipe ? `saved:${recipe.name}` : draft.value;
      remove.hidden = deleting;
      if (recipe) name.value = recipe.name;
      message(deleting ? s.Deleted : s.Saved);
    } catch {
      message(s.StorageError, true);
    }
  }

  preset.onchange = () => load(library.find((item) => `saved:${item.name}` === preset.value));
  el("save").onclick = () => changeLibrary(false);
  remove.onclick = () => changeLibrary(true);
  el("export").onclick = () => {
    const recipe = snapshot();
    if (!recipe) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(recipe, null, 2)], { type: "application/json" }));
    downloadLink(url, "recipe.json", s.Download).click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  importFile.onchange = async () => {
    const file = importFile.files?.[0];
    importFile.value = "";
    if (!file) return;
    try {
      if (file.size > 65536) throw new LocalToolError("InvalidRecipe");
      const recipe = readRecipe(JSON.parse(await file.text()));
      draft.selected = true;
      load(recipe);
      message(s.Imported);
    } catch {
      message(s.InvalidRecipe, true);
    }
  };
  add.onclick = () => {
    const step = RECIPE_OPERATIONS[mode][operation.selectedIndex];
    const zip = steps.findIndex(({ op }) => op === "zip");
    if (zip >= 0 && step.op === "zip") return message(s.ZipLast, true);
    steps.splice(zip >= 0 ? zip : steps.length, 0, { ...step });
    edited();
    renderSteps();
  };
  input.oninput = invalidate;
  el("example").onclick = () => {
    invalidate();
    const sample = '[{"id":1,"name":"Ada","active":true},{"id":2,"name":"Lin","active":false}]';
    input.value = steps[0]?.op === "decode" ? btoa(sample) : sample;
    input.focus();
  };
  el("clear").onclick = () => {
    invalidate();
    if (mode === "text") {
      input.value = "";
      return;
    }
    files = [];
    setDropzoneHasFile(zone, false);
    el("queue").textContent = "";
  };
  bindDropzone(zone, el<HTMLInputElement>("files"), (added) => {
    invalidate();
    files = files.concat(added);
    rememberZoneFiles(zone, files);
    setDropzoneHasFile(zone, true);
    el("queue").textContent = formatString(s.QueueMeta, files.length, formatBytes(files.reduce((sum, file) => sum + file.size, 0)));
  });
  stage.onchange = showStage;
  copy.onclick = () => void copyWithFeedback(copy, previews[stage.selectedIndex] as string, s.Copied);
  el("cancel").onclick = invalidate;
  run.onclick = async () => {
    invalidate();
    const recipe = snapshot();
    if (!recipe) return;
    if (mode === "text" ? !input.value : !files.length) return message(s.MissingInput, true);
    const controller = new AbortController();
    job = controller;
    run.disabled = true;
    let current = 0;
    let file = 0;
    try {
      if (mode === "text") {
        let text = input.value;
        for (const [index, step] of recipe.steps.entries()) {
          current = index;
          text = transformText(text, step, recipe.steps[index - 1]);
          previews.push(text);
        }
      } else {
        progress.hidden = false;
        const result = await runPhotos(files, recipe.steps, controller.signal, (index, step) => {
          file = index;
          current = step;
          const percent = progressPercent(index * steps.length + step, files.length * steps.length);
          el("bar").setAttribute("aria-valuenow", String(Math.floor(percent)));
          el("fill").style.width = `${percent}%`;
          el("progress-label").textContent = `${index + 1} / ${files.length} · ${s[steps[step].op]} · ${files[index].name}`;
        });
        if (controller.signal.aborted) return;
        previews = result;
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      const op = steps[current].op;
      const code = cause instanceof LocalToolError ? cause.code : "";
      const fallback = mode === "images" ? s.PhotoError : op === "decode" ? s.DecodeError : s.JsonError;
      const reason = code === "too-long" ? s.TextLimit : s[code] ?? fallback;
      const fileName = mode === "images" ? `${files[file].name} · ` : "";
      message(`${fileName}${current + 1}. ${s[op]}: ${reason}`, true);
    } finally {
      if (job === controller) {
        job = undefined;
        progress.hidden = true;
        run.disabled = false;
      }
    }
    if (previews.length) {
      stage.replaceChildren(...previews.map((_, i) => new Option(`${i + 1}. ${s[steps[i].op]}`, String(i))));
      stage.selectedIndex = previews.length - 1;
      showStage();
      if (error.hidden) revealOutput(stage.closest("section"));
    }
  };

  load();
  try {
    library = readLibrary();
    renderLibrary();
  } catch {
    message(s.StorageError, true);
  }
}

const root = document.querySelector<HTMLElement>("[data-recipes]");
if (root) initRecipes(root);
