import { useCallback, useRef, useState } from "react";

type Pedido = { titulo: string; texto: string; confirmar: string; perigo?: boolean };

/**
 * Confirmação antes de publicar ou retirar do ar, com <dialog> nativo (foco
 * preso no diálogo, Esc cancela, o foco volta ao botão que abriu).
 */
export function useConfirmar() {
  const dialogo = useRef<HTMLDialogElement>(null);
  const resposta = useRef<(ok: boolean) => void>(() => {});
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const confirmar = useCallback(
    (novo: Pedido) =>
      new Promise<boolean>((resolve) => {
        resposta.current = resolve;
        setPedido(novo);
        requestAnimationFrame(() => dialogo.current?.showModal());
      }),
    [],
  );
  const fechar = (ok: boolean) => {
    dialogo.current?.close();
    resposta.current(ok);
  };
  const elemento = (
    <dialog
      ref={dialogo}
      className="confirmacao"
      aria-labelledby="confirmacao-titulo"
      aria-describedby="confirmacao-texto"
      onCancel={() => resposta.current(false)}
    >
      {pedido && (
        <>
          <h2 id="confirmacao-titulo">{pedido.titulo}</h2>
          <p id="confirmacao-texto">{pedido.texto}</p>
          <div className="confirmacao-acoes">
            <button type="button" className="botao secundario" onClick={() => fechar(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className={"botao " + (pedido.perigo ? "perigo" : "principal")}
              onClick={() => fechar(true)}
            >
              {pedido.confirmar}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
  return { confirmar, elemento };
}
