"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const preferenceEvent = "portal-accessibility-change";
const preferenceKey = "portal-accessibility";
const defaultPreference = "normal:1";

function preference() {
  try {
    return window.localStorage.getItem(preferenceKey) ?? defaultPreference;
  } catch {
    return defaultPreference;
  }
}

let temporaryPreference: string | undefined;
function subscribe(onChange: () => void) {
  window.addEventListener(preferenceEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(preferenceEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writePreference(contrast: boolean, scale: number) {
  temporaryPreference = (contrast ? "contrast:" : "normal:") + scale;
  try {
    window.localStorage.setItem(preferenceKey, temporaryPreference);
    temporaryPreference = undefined;
  } catch {
    // Os controles continuam funcionando se o navegador bloquear o armazenamento.
  }
  window.dispatchEvent(new Event(preferenceEvent));
}

type WidgetWindow = Window & { VLibrasWidget?: { initBtn?: HTMLElement } };
let plugin: Promise<void> | undefined;

function loadVLibras(): Promise<void> {
  if (plugin) return plugin;
  plugin = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
    script.async = true;
    const timer = window.setTimeout(fail, 15000);
    function fail() {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error("VLibras indisponível."));
    }
    script.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error: unknown) => {
    plugin = undefined;
    throw error;
  });
  return plugin;
}

async function openVLibras() {
  await loadVLibras();
  for (let tries = 0; tries < 150; tries++) {
    const control = (window as WidgetWindow).VLibrasWidget?.initBtn;
    if (control) {
      control.focus();
      control.click();
      return;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 100));
  }
  throw new Error("VLibras indisponível.");
}

export function AccessibilityBar() {
  const value = useSyncExternalStore(
    subscribe,
    () => temporaryPreference ?? preference(),
    () => defaultPreference,
  );
  const [mode, size] = value.split(":");
  const contrast = mode === "contrast";
  const scale = [0, 1, 2, 3].includes(Number(size)) ? Number(size) : 1;
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    document.documentElement.dataset.contraste = contrast ? "alto" : "normal";
    document.documentElement.style.setProperty(
      "--portal-scale",
      [".9", "1", "1.15", "1.3"][scale]!,
    );
  }, [contrast, scale]);

  async function activateVLibras() {
    if (status === "loading") return;
    setStatus("loading");
    try {
      await openVLibras();
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="access-bar">
      <div className="portal-wrap access-row">
        <nav aria-label="Atalhos de acessibilidade">
          <a href="#conteudo" accessKey="1">
            Conteúdo <span>[1]</span>
          </a>
          <a href="#menu" accessKey="2">
            Menu <span>[2]</span>
          </a>
          <a href="#busca" accessKey="3">
            Busca <span>[3]</span>
          </a>
          <a href="#rodape" accessKey="4">
            Rodapé <span>[4]</span>
          </a>
        </nav>
        <div className="access-tools">
          <button
            type="button"
            aria-pressed={contrast}
            onClick={() => writePreference(!contrast, scale)}
          >
            Alto contraste
          </button>
          <button
            type="button"
            aria-label="A−, diminuir texto"
            disabled={scale === 0}
            onClick={() => writePreference(contrast, scale - 1)}
          >
            A−
          </button>
          <button
            type="button"
            aria-label="A, restaurar tamanho do texto"
            disabled={scale === 1}
            onClick={() => writePreference(contrast, 1)}
          >
            A
          </button>
          <button
            type="button"
            aria-label="A+, aumentar texto"
            disabled={scale === 3}
            onClick={() => writePreference(contrast, scale + 1)}
          >
            A+
          </button>
          <button
            className="libras-control"
            type="button"
            aria-disabled={status === "loading"}
            onClick={activateVLibras}
          >
            VLibras
          </button>
        </div>
      </div>
      <div className="portal-wrap" role="status">
        {status === "loading" && <p className="access-status">Carregando VLibras…</p>}
        {status === "error" && (
          <p className="access-status">
            VLibras indisponível. Acione o botão novamente para tentar.
          </p>
        )}
      </div>
    </div>
  );
}
