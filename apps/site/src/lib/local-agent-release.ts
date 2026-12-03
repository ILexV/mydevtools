import { createHash } from "node:crypto";
import { closeSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

// Astro runs from apps/site; bundled import.meta.url points inside dist/.prerender.
const DOWNLOADS_DIR = pathToFileURL(resolve("public/downloads") + sep);
const MANIFEST_URL = new URL("local-agent.json", DOWNLOADS_DIR);
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const WINDOWS_FILE = "mydevtools-agent-windows-x64-setup.exe";
const LINUX_FILE = "mydevtools-agent-linux-x64";

export interface LocalAgentArtifact {
  platform: "windows-x64" | "linux-x64";
  file: string;
  sha256: string;
  size: number;
}

export interface LocalAgentRelease {
  version: string;
  windows: LocalAgentArtifact & { platform: "windows-x64"; file: typeof WINDOWS_FILE };
  /** Set when the Linux x64 binary is published next to the Windows installer. */
  linux?: LocalAgentArtifact & { platform: "linux-x64"; file: typeof LINUX_FILE };
}

let cachedRelease: LocalAgentRelease | undefined;

function releaseError(message: string, cause?: unknown): Error {
  const detail = cause instanceof Error ? ` (${cause.message})` : "";
  return new Error(
    `[local-agent release] ${message}${detail}. Run npm run build:agent from the repository root before building site pages.`,
  );
}

function sha256File(file: URL): string {
  const hash = createHash("sha256");
  const buffer = Buffer.allocUnsafe(64 * 1024);
  const descriptor = openSync(file, "r");
  try {
    let bytesRead: number;
    while ((bytesRead = readSync(descriptor, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    closeSync(descriptor);
  }
  return hash.digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** One artifact. The file name is fixed per platform so a renamed binary cannot be published by accident. */
function artifactFrom(value: unknown): LocalAgentArtifact | null {
  if (!isRecord(value)) return null;
  if (Object.keys(value).sort().join(",") !== "file,platform,sha256,size") return null;
  if (typeof value.file !== "string" || typeof value.sha256 !== "string") return null;
  if (value.platform !== "windows-x64" && value.platform !== "linux-x64") return null;
  if (value.platform === "windows-x64" && value.file !== WINDOWS_FILE) return null;
  if (value.platform === "linux-x64" && value.file !== LINUX_FILE) return null;
  if (!SHA256.test(value.sha256)) return null;
  if (typeof value.size !== "number" || !Number.isSafeInteger(value.size) || value.size <= 0) return null;
  return { platform: value.platform, file: value.file, sha256: value.sha256, size: value.size };
}

/**
 * The manifest is either the historical single Windows object or
 * `{ version, artifacts }`. A Windows rebuild must keep a Linux binary that
 * is already on disk, so both shapes stay valid.
 */
function artifactsOf(manifest: Record<string, unknown>): LocalAgentArtifact[] | null {
  const keys = Object.keys(manifest).sort().join(",");
  if (keys === "file,platform,sha256,size,version") {
    const one = artifactFrom({
      platform: manifest.platform,
      file: manifest.file,
      sha256: manifest.sha256,
      size: manifest.size,
    });
    return one ? [one] : null;
  }
  if (keys !== "artifacts,version" || !Array.isArray(manifest.artifacts)) return null;
  const artifacts: LocalAgentArtifact[] = [];
  for (const entry of manifest.artifacts) {
    const artifact = artifactFrom(entry);
    if (!artifact) return null;
    artifacts.push(artifact);
  }
  return artifacts;
}

function verifyFile(artifact: LocalAgentArtifact): void {
  const executableUrl = new URL(artifact.file, DOWNLOADS_DIR);
  let actualSize: number;
  let actualSha256: string;
  try {
    actualSize = statSync(executableUrl).size;
    actualSha256 = sha256File(executableUrl);
  } catch (error) {
    throw releaseError(`Missing or unreadable public/downloads/${artifact.file}`, error);
  }
  if (actualSize !== artifact.size || actualSha256 !== artifact.sha256) {
    throw releaseError(
      `public/downloads/${artifact.file} does not match its manifest (expected ${artifact.size} bytes / ${artifact.sha256}, got ${actualSize} bytes / ${actualSha256})`,
    );
  }
}

/** Read and verify the published agent downloads before rendering the download page. */
export function getLocalAgentRelease(): LocalAgentRelease {
  if (cachedRelease) return cachedRelease;

  let value: unknown;
  try {
    value = JSON.parse(readFileSync(MANIFEST_URL, "utf8"));
  } catch (error) {
    throw releaseError("Missing or unreadable public/downloads/local-agent.json", error);
  }
  if (!isRecord(value) || typeof value.version !== "string" || !VERSION.test(value.version)) {
    throw releaseError("public/downloads/local-agent.json has invalid release metadata");
  }
  const artifacts = artifactsOf(value);
  const windows = artifacts?.filter((item) => item.platform === "windows-x64") ?? [];
  const linux = artifacts?.filter((item) => item.platform === "linux-x64") ?? [];
  if (!artifacts || windows.length !== 1 || linux.length > 1 || windows.length + linux.length !== artifacts.length) {
    throw releaseError("public/downloads/local-agent.json has invalid release metadata");
  }
  for (const artifact of artifacts) verifyFile(artifact);

  const windowsArtifact = windows[0]!;
  const linuxArtifact = linux[0];
  cachedRelease = {
    version: value.version,
    windows: { ...windowsArtifact, platform: "windows-x64", file: WINDOWS_FILE },
    ...(linuxArtifact ? { linux: { ...linuxArtifact, platform: "linux-x64" as const, file: LINUX_FILE } } : {}),
  };
  return cachedRelease;
}
