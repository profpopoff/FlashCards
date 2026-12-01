import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "flashcards.newCardCap.v1";
const CUSTOM_STORAGE_KEY = "flashcards.newCardCap.custom.v1";

/** `null` means no daily limit on new cards. */
export type NewCardCap = number | null;

export const DEFAULT_NEW_CARD_CAP: NewCardCap = 10;
export const DEFAULT_CUSTOM_NEW_CARD_CAP = 15;
export const NEW_CARD_CAP_PRESETS = [5, 10, 20, 30] as const;

export const NEW_CARD_CAP_OPTIONS: { value: NewCardCap; label: string }[] = [
  { value: null, label: "All" },
  ...NEW_CARD_CAP_PRESETS.map((value) => ({ value, label: String(value) })),
];

export function isNewCardCapPreset(cap: NewCardCap): boolean {
  return typeof cap === "number" && (NEW_CARD_CAP_PRESETS as readonly number[]).includes(cap);
}

export function isCustomNewCardCap(cap: NewCardCap): boolean {
  return cap !== null && !isNewCardCapPreset(cap);
}

export function clampNewCardCap(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_CUSTOM_NEW_CARD_CAP;
  return Math.min(999, Math.max(1, Math.floor(value)));
}

export function parseNewCardCap(raw: string | null): NewCardCap {
  if (raw === null) return DEFAULT_NEW_CARD_CAP;
  if (raw === "all" || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_NEW_CARD_CAP;
  return Math.floor(value);
}

export async function getNewCardCap(): Promise<NewCardCap> {
  return parseNewCardCap(await AsyncStorage.getItem(STORAGE_KEY));
}

export async function setNewCardCap(cap: NewCardCap) {
  await AsyncStorage.setItem(STORAGE_KEY, cap === null ? "all" : String(cap));
  if (isCustomNewCardCap(cap)) {
    await AsyncStorage.setItem(CUSTOM_STORAGE_KEY, String(cap));
  }
}

export async function getLastCustomNewCardCap(): Promise<number> {
  const raw = await AsyncStorage.getItem(CUSTOM_STORAGE_KEY);
  if (raw === null) return DEFAULT_CUSTOM_NEW_CARD_CAP;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_CUSTOM_NEW_CARD_CAP;
  return clampNewCardCap(value);
}
