"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
const key = "portal-accessibility";
const changeEvent = "portal-accessibility-change";
const defaultValue = "normal:1";
let temporary: string | undefined;

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}
function read() {
  try {
    return temporary ?? localStorage.getItem(key) ?? defaultValue;
  } catch {
    return temporary ?? defaultValue;
  }
}
function save(contrast: boolean, scale: number) {
  temporary = (contrast ? "contrast:" : "normal:") + scale;
  try {
    localStorage.setItem(key, temporary);
    temporary = undefined;
  } catch {
    // Keep the preference in memory when the browser blocks storage.
  }
  window.dispatchEvent(new Event(changeEvent));
}
type WidgetWindow = Window & { VLibrasWidget?: { initBtn?: HTMLElement } };
function widget() {
  const button = (window as WidgetWindow).VLibrasWidget?.initBtn;
  const holder = button?.closest<HTMLElement>("#vlibras-access");
  if (!holder) return button;
  const root = holder.getRootNode();
  if (root instanceof ShadowRoot) {
    root.host.setAttribute("role", "region");
    root.host.setAttribute("aria-label", "Tradução em Libras");
  }
  holder.style.setProperty("top", "auto", "important");
  holder.style.setProperty("bottom", "var(--acesso-base)", "important");
  holder.style.setProperty("right", "var(--acesso-inset)", "important");
  return button;
}
let widgetPromise: Promise<HTMLElement> | undefined;
function load() {
  if (widgetPromise) return widgetPromise;
  widgetPromise = new Promise<HTMLElement>((resolve, reject) => {
    const script = document.createElement("script");
    // Trecho oficial de integração do VLibras Widget (documentação 7.0.0):
    // https://vlibras.gov.br/doc/widget/installation/webpageintegration.html
    // Em 30/11/2026, este endereço responde com redirecionamento 302 para a
    // cópia publicada pelo próprio governo no jsDelivr
    // (spbgovbr-vlibras/vlibras-portal@v7.12.3). Sem resposta, o site segue normal.
    script.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
    script.async = true;
    script.fetchPriority = "low";
    function fail() {
      window.clearInterval(poll);
      window.clearTimeout(deadline);
      script.remove();
      reject(new Error("VLibras indisponível."));
    }
    const poll = window.setInterval(() => {
      const button = widget();
      if (!button) return;
      window.clearInterval(poll);
      window.clearTimeout(deadline);
      resolve(button);
    }, 125);
    const deadline = window.setTimeout(fail, 15000);
    script.onerror = fail;
    document.head.append(script);
  }).catch((error) => {
    widgetPromise = undefined;
    throw error;
  });
  return widgetPromise;
}

export function AccessibilityBar() {
  const value = useSyncExternalStore(subscribe, read, () => defaultValue);
  const [mode, size] = value.split(":");
  const contrast = mode === "contrast";
  const scale = [0, 1, 2, 3].includes(Number(size)) ? Number(size) : 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.contraste = contrast ? "alto" : "normal";
    document.documentElement.style.setProperty(
      "--portal-scale",
      [".9", "1", "1.15", "1.3"][scale]!,
    );
  }, [contrast, scale]);
  useEffect(() => {
    const id = window.setTimeout(() => {
      void load().catch(() => undefined);
    }, 2000);
    return () => window.clearTimeout(id);
  }, []);

  async function openWidget() {
    if (busy) return;
    setBusy(true);
    setStatus("Carregando VLibras…");
    try {
      const button = await load();
      dialog.current?.close();
      window.requestAnimationFrame(() => {
        button.focus();
        button.click();
      });
      setStatus("");
    } catch {
      setStatus("VLibras indisponível. Use o botão novamente para tentar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="region" aria-label="Controle de acessibilidade">
      <button
        type="button"
        ref={trigger}
        className="botao-acessibilidade"
        aria-label="Acessibilidade"
        aria-haspopup="dialog"
        aria-controls="acessibilidade"
        onClick={() => dialog.current?.showModal()}
      >
        <svg
          viewBox="0 0 32 32"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="16" cy="16" r="13" />
          <circle cx="16" cy="9" r="1.3" fill="currentColor" />
          <path strokeLinecap="round" d="M9 13l7 2 7-2m-7 2v5m0 0l-4 5m4-5l4 5" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        id="acessibilidade"
        aria-labelledby="painel-titulo"
        className="painel-acessibilidade"
        onClose={() => trigger.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="painel-corpo">
          <div className="painel-topo">
            <h2 id="painel-titulo">Acessibilidade</h2>
            <button
              type="button"
              className="fechar"
              aria-label="Fechar o painel de acessibilidade"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </div>
          <div className="painel-grupo" role="group" aria-label="Tamanho do texto">
            <p className="painel-rotulo">Tamanho do texto</p>
            <div className="painel-botoes">
              <button
                type="button"
                aria-label="A−, diminuir texto"
                disabled={scale === 0}
                onClick={() => save(contrast, scale - 1)}
              >
                A−
              </button>
              <button
                type="button"
                aria-label="A, restaurar tamanho do texto"
                onClick={() => save(contrast, 1)}
              >
                A
              </button>
              <button
                type="button"
                aria-label="A+, aumentar texto"
                disabled={scale === 3}
                onClick={() => save(contrast, scale + 1)}
              >
                A+
              </button>
            </div>
          </div>
          <div className="painel-grupo">
            <button
              type="button"
              className="painel-linha"
              aria-pressed={contrast}
              onClick={() => save(!contrast, scale)}
            >
              Alto contraste
            </button>
          </div>
          <div className="painel-grupo">
            <button
              type="button"
              className="painel-linha"
              aria-disabled={busy}
              onClick={() => void openWidget()}
            >
              Abrir VLibras
            </button>
            <p className="libras-estado" role="status">
              {status}
            </p>
          </div>
          <div className="painel-grupo painel-rodape">
            <button type="button" className="painel-linha" onClick={() => save(false, 1)}>
              Restaurar o padrão
            </button>
            <a href="/acessibilidade">Página de acessibilidade e atalhos</a>
          </div>
        </div>
      </dialog>
    </div>
  );
}
