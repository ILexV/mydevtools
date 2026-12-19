/** Project colours travel with exported layouts. Accessibility preferences stay on this device. */
export interface ProjectTheme {
  mode: "site" | "light" | "dark";
  /** Empty follows the native Prism accent of the current mode. */
  accent: string;
  transparency: number;
  blur: number;
}

export interface DeskAppearance {
  scale: number;
  fontSize: number;
  reduceMotion: boolean;
}

export const APPEARANCE_RANGES = {
  scale: { min: 80, max: 150, initial: 100, unit: "%" },
  fontSize: { min: 10, max: 28, initial: 14, unit: "px" },
  transparency: { min: 0, max: 50, initial: 12, unit: "%" },
  blur: { min: 0, max: 40, initial: 22, unit: "px" },
} as const;

function valueInRange(value: unknown, key: keyof typeof APPEARANCE_RANGES): number {
  const { min, max, initial } = APPEARANCE_RANGES[key];
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : initial;
}

export function readProjectTheme(raw?: unknown): ProjectTheme {
  const value = raw as Partial<ProjectTheme> | null;
  return {
    mode: value?.mode === "dark" || value?.mode === "light" ? value.mode : "site",
    accent: typeof value?.accent === "string" && /^#[a-f\d]{6}$/i.test(value.accent) ? value.accent.toLowerCase() : "",
    transparency: valueInRange(value?.transparency, "transparency"),
    blur: valueInRange(value?.blur, "blur"),
  };
}

export function readDeskAppearance(raw?: unknown): DeskAppearance {
  const value = raw as Partial<DeskAppearance> | null;
  return {
    scale: valueInRange(value?.scale, "scale"),
    fontSize: valueInRange(value?.fontSize, "fontSize"),
    reduceMotion: value?.reduceMotion === true,
  };
}
