export const PRINT_START_WAIT_MS = 1000;

export type PrintStart = "opened" | "not-opened";

/** The portal opened from an iPhone or iPad Home Screen: Safari's `navigator.standalone` is true only there. */
export function runsAsInstalledIosApp(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Calls `window.print()`. 'opened' once the window fires `beforeprint`; 'not-opened' when none came within PRINT_START_WAIT_MS. */
export function requestPrint(): Promise<PrintStart> {
  return new Promise((resolve) => {
    const settle = (start: PrintStart) => {
      window.removeEventListener("beforeprint", onBeforePrint);
      clearTimeout(timer);
      resolve(start);
    };
    const onBeforePrint = () => settle("opened");
    const timer = setTimeout(() => settle("not-opened"), PRINT_START_WAIT_MS);
    window.addEventListener("beforeprint", onBeforePrint);
    window.print();
  });
}
