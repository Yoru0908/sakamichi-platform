import type { MiguriImportHandoff } from "./miguri-auto-import";
import { manageNow } from "../../i18n/miguri-manage.ts";

const PAGE_SOURCE = "46log-miguri-page";
const EXTENSION_SOURCE = "46log-miguri-extension";

export type MiguriExtensionAutoState = {
  enabled: boolean;
  intervalMinutes: number;
  status:
    | "idle"
    | "disabled"
    | "syncing"
    | "success"
    | "needs-login"
    | "error";
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string;
  needsLogin: string;
  imported: number;
};

export type MiguriExtensionEvent =
  | { type: "PONG"; version: string; appPay: boolean; shop: boolean }
  | { type: "SHOP_ERROR" }
  | { type: "APP_PAY_SAVED" }
  | { type: "STARTED"; syncSource: "fortunemusic" | "fortunemeets" }
  | { type: "PROGRESS"; title: string; detail: string }
  | { type: "RESULT"; payload: MiguriImportHandoff }
  | { type: "AUTO_STATE"; state: MiguriExtensionAutoState }
  | { type: "ERROR"; message: string };

function post(type: string, payload: Record<string, unknown> = {}) {
  window.postMessage(
    { source: PAGE_SOURCE, type, ...payload },
    window.location.origin,
  );
}

export function pingMiguriExtension() {
  post("PING");
}

export function requestMiguriExtensionResult() {
  post("TAKE_RESULT");
}

export function acknowledgeMiguriExtensionResult(completedAt?: string) {
  post("ACK_RESULT", { completedAt: completedAt || "" });
}

export function startShop(shop: string, lang: string) {
  post("SHOP", { shop, lang });
}

export function startAppPay(lang: string) {
  post("APP_PAY", { lang });
}

export function startMiguriExtensionSync(
  syncSource: "fortunemusic" | "fortunemeets",
) {
  post("START", { syncSource });
}

export function setMiguriExtensionAutoSync(enabled: boolean) {
  post("SET_AUTO_ENABLED", { enabled });
}

export function runMiguriExtensionAutoSync() {
  post("RUN_AUTO");
}

export function subscribeMiguriExtension(
  listener: (event: MiguriExtensionEvent) => void,
): () => void {
  const handleMessage = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin)
      return;
    const message = event.data as Record<string, unknown> | null;
    if (
      !message ||
      message.source !== EXTENSION_SOURCE ||
      typeof message.type !== "string"
    )
      return;

    if (message.type === "PONG" && typeof message.version === "string") {
      const capabilities = Array.isArray(message.capabilities) ? message.capabilities : [];
      listener({ type: "PONG", version: message.version, appPay: capabilities.includes("app-pay-v1"), shop: capabilities.includes("shop-v1") });
    } else if (message.type === "SHOP_ERROR") {
      listener({ type: "SHOP_ERROR" });
    } else if (message.type === "APP_PAY_SAVED") {
      listener({ type: "APP_PAY_SAVED" });
    } else if (
      message.type === "STARTED" &&
      (message.syncSource === "fortunemusic" ||
        message.syncSource === "fortunemeets")
    ) {
      listener({ type: "STARTED", syncSource: message.syncSource });
    } else if (message.type === "PROGRESS") {
      listener({
        type: "PROGRESS",
        title: typeof message.title === "string" ? message.title : manageNow("extSyncing"),
        detail: typeof message.detail === "string" ? message.detail : "",
      });
    } else if (
      message.type === "RESULT" &&
      message.payload &&
      typeof message.payload === "object"
    ) {
      listener({
        type: "RESULT",
        payload: message.payload as MiguriImportHandoff,
      });
    } else if (
      message.type === "AUTO_STATE" &&
      message.autoState &&
      typeof message.autoState === "object"
    ) {
      listener({
        type: "AUTO_STATE",
        state: message.autoState as MiguriExtensionAutoState,
      });
    } else if (message.type === "ERROR") {
      listener({
        type: "ERROR",
        message:
          typeof message.message === "string"
            ? message.message
            : manageNow("extConnectFailed"),
      });
    }
  };

  window.addEventListener("message", handleMessage);
  pingMiguriExtension();
  return () => window.removeEventListener("message", handleMessage);
}
