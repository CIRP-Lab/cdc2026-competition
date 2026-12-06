export const appearanceOptions = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

export type Appearance = (typeof appearanceOptions)[number]["value"];
const preferenceKey = "cdc2026-appearance";
const changeEvent = "cdc2026-appearance-change";

export const appearanceBootstrap = `try{var preference=localStorage.getItem("${preferenceKey}");if(preference==="light"||preference==="dark"){document.documentElement.dataset.appearance=preference;}}catch{}`;

export function readAppearance(): Appearance {
  const preference = document.documentElement.dataset.appearance;
  return preference === "light" || preference === "dark" ? preference : "system";
}

function applyAppearance(preference: string | null) {
  if (preference === "light" || preference === "dark") {
    document.documentElement.dataset.appearance = preference;
  } else {
    delete document.documentElement.dataset.appearance;
  }
}

export function setAppearance(preference: Appearance) {
  applyAppearance(preference);
  try { localStorage.setItem(preferenceKey, preference); } catch { /* This tab still respects the selection. */ }
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeAppearance(listener: () => void) {
  function syncStorage(event: StorageEvent) {
    if (event.key !== null && event.key !== preferenceKey) return;
    if (event.storageArea !== window.localStorage) return;
    applyAppearance(event.newValue);
    listener();
  }

  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", syncStorage);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", syncStorage);
  };
}
