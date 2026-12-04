import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import {
  pncpProfiles,
  pncpWarning,
  type AdminMembership,
  type PncpRecord,
} from "@portal/contracts";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";

const stages = {
  draft: "Rascunho",
  validated: "Validado · pronto para envio",
  queued: "Enfileirado",
  simulated: "Simulação concluída · pronto para envio",
  sent: "Enviado",
  error: "Erro",
};
const ProcessForm = lazy(() => import("./process-form.tsx"));

export default function PncpWorkspace({ org }: { org: AdminMembership }) {
  const client = useQueryClient();
  const key = ["pncp", org.orgId] as const;
  const list = useQuery({
    queryKey: key,
    queryFn: () => adminApi.procurements(org.orgId),
    refetchInterval: (q) =>
      q.state.data?.processes.some((process) => process.status === "queued") ? 1500 : false,
  });
  const [editing, setEditing] = useState<PncpRecord | "new" | null>(null);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const mutation = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onMutate: () => {
      setMessage("");
      setProblem("");
    },
  });
  const roles = org.roles ?? [org.role];
  const editor = roles.includes("editor") || roles.includes("admin");
  const publisher = roles.includes("publicador") || roles.includes("admin");
  function refresh(text: string) {
    setMessage(text);
    return client.invalidateQueries({ queryKey: key });
  }

  return (
    <section className="workspace module-workspace" aria-labelledby="pncp-title">
      <ModuleHeader
        id="pncp-title"
        title="Licitações e PNCP"
        description="Prepare contratações, revise o pacote técnico e acompanhe a simulação."
        demo={pncpWarning}
      >
        {list.data && editor && !editing && (
          <button type="button" className="botao principal" onClick={() => setEditing("new")}>
            Novo processo
          </button>
        )}
      </ModuleHeader>
      {(problem || list.error || mutation.error) && (
        <p role="alert" className="notice error">
          {problem || errorMessage(list.error ?? mutation.error)}
        </p>
      )}
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}
      {list.isPending && <ModuleLoading>Carregando licitações…</ModuleLoading>}
      {list.data && (
        <>
          {editing && (
            <Suspense fallback={<ModuleLoading>Carregando formulário…</ModuleLoading>}>
              <ProcessForm
                key={editing === "new" ? "new" : editing.id}
                existing={editing === "new" ? null : editing}
                busy={mutation.isPending}
                sources={list.data.gazette}
                issue={setProblem}
                onCancel={() => setEditing(null)}
                onSave={(form) =>
                  mutation.mutate(async () => {
                    await adminApi.procurementSave(
                      org.orgId,
                      form,
                      editing === "new" ? null : editing,
                    );
                    setEditing(null);
                    await refresh("Rascunho salvo.");
                  })
                }
              />
            </Suspense>
          )}
          <section className="radar-section" aria-labelledby="pncp-processes">
            <h2 id="pncp-processes">Processos de contratação</h2>
            {list.data.processes.length === 0 && <p>Nenhum processo cadastrado.</p>}
            {list.data.processes.map((process) => (
              <details className="radar-item" key={process.id}>
                <summary>
                  <strong>{process.subject || "Processo sem objeto"}</strong>
                  <span>
                    {pncpProfiles[process.modality].label} · {process.number || "Sem número"}/
                    {process.year} · {stages[process.status]}
                  </span>
                </summary>
                <div className="radar-item-content">
                  {process.issues.length > 0 && (
                    <section aria-label="Pendências da validação">
                      <h3>Confira antes de enfileirar</h3>
                      <ul>
                        {process.issues.map((issue, index) => (
                          <li key={issue.field + index}>{issue.message}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {["draft", "validated", "error"].includes(process.status) && (
                    <>
                      {editor && (
                        <button className="botao texto" onClick={() => setEditing(process)}>
                          Editar processo
                        </button>
                      )}{" "}
                      <button
                        className="botao principal"
                        disabled={mutation.isPending}
                        onClick={() =>
                          mutation.mutate(async () => {
                            const result = await adminApi.procurementValidate(org.orgId, process);
                            await refresh(
                              result.issues.length
                                ? "Validação com pendências. Confira o relatório do processo."
                                : "Pacote validado e pronto para inspeção.",
                            );
                          })
                        }
                      >
                        Validar pacote
                      </button>
                    </>
                  )}
                  {process.package && (
                    <details className="radar-item">
                      <summary>Inspecionar pacote JSON</summary>
                      <pre className="pncp-json">{JSON.stringify(process.package, null, 2)}</pre>
                    </details>
                  )}
                  {publisher && process.status === "validated" && (
                    <button
                      className="botao principal"
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate(async () => {
                          await adminApi.procurementQueue(org.orgId, process);
                          await refresh("Pacote enfileirado para simulação.");
                        })
                      }
                    >
                      Enfileirar simulação
                    </button>
                  )}
                  {process.status === "queued" && (
                    <p role="status">Aguardando a fila de simulação.</p>
                  )}
                  {process.receipt && (
                    <section aria-label="Recibo de simulação">
                      <h3>Recibo de simulação local</h3>
                      <p>{process.receipt.code}</p>
                      <p>
                        Pacote pronto para envio ao PNCP. A simulação foi concluída sem transmissão
                        externa.
                      </p>
                    </section>
                  )}
                </div>
              </details>
            ))}
          </section>
        </>
      )}
    </section>
  );
}
