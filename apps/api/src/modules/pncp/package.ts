import { createHash } from "node:crypto";
import {
  pncpPackageSchema,
  pncpProfiles,
  pncpValidationSchema,
  type PncpFileSummary,
  type PncpForm,
  type PncpIssue,
  type PncpPackage,
} from "@portal/contracts";

export function pdfSummary(file: PncpForm["notice"]): PncpFileSummary | null {
  if (!file) return null;
  const bytes = Buffer.from(file.data, "base64");
  if (
    bytes.length > 320 * 1024 ||
    !bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) ||
    !bytes.subarray(-1024).includes("%%EOF")
  )
    return null;
  return {
    name: file.name,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
}

function scaledDecimal(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole!) * 10000n + BigInt(fraction.padEnd(4, "0"));
}

const labels: Record<string, string> = {
  cnpj: "CNPJ do órgão",
  buyingUnit: "código da unidade compradora",
  number: "número da contratação",
  process: "número do processo",
  subject: "objeto",
  opening: "abertura das propostas",
  closing: "encerramento das propostas",
  items: "itens da contratação",
  description: "descrição",
  unit: "unidade de medida",
  quantity: "quantidade",
  estimate: "valor unitário estimado",
};

export function validatePncpPackage(form: PncpForm): {
  issues: PncpIssue[];
  package: PncpPackage | null;
} {
  const { notice, reference, sourceId: _sourceId, ...input } = form;
  void _sourceId;
  const parsed = pncpValidationSchema.safeParse(input);
  const issues = parsed.success
    ? []
    : parsed.error.issues.map((issue) => {
        const path = issue.path;
        const field = path.join(".");
        const label = labels[String(path.at(-1))] ?? field;
        return {
          field,
          message:
            typeof path[1] === "number"
              ? "Item " + (path[1] + 1) + ": confira " + label + "."
              : "Confira " + label + ".",
        };
      });
  const profile = pncpProfiles[form.modality];
  const main = pdfSummary(notice);
  const term = pdfSummary(reference);
  if (!main)
    issues.push({
      field: "notice",
      message:
        "Anexe " +
        (form.modality === "dispensa" ? "o Aviso de Contratação Direta" : "o Edital") +
        " em PDF válido de até 320 KiB.",
    });
  if (!term)
    issues.push({
      field: "reference",
      message: "Anexe o Termo de Referência em PDF válido de até 320 KiB.",
    });
  if (form.opening && form.closing && form.opening >= form.closing) {
    issues.push({
      field: "closing",
      message: "O encerramento das propostas deve ser posterior à abertura.",
    });
  }
  if (!parsed.success || !main || !term) return { issues, package: null };
  let total = 0n;
  const items = parsed.data.items.map((item, index) => {
    const quantity = scaledDecimal(item.quantity);
    const estimate = scaledDecimal(item.estimate);
    if (quantity <= 0n)
      issues.push({
        field: "items." + index + ".quantity",
        message: "Item " + (index + 1) + ": informe uma quantidade maior que zero.",
      });
    const amount = (quantity * estimate + 5000n) / 10000n;
    total += amount;
    return {
      numeroItem: index + 1,
      materialOuServico: item.type,
      descricao: item.description,
      unidadeMedida: item.unit,
      criterioJulgamentoId: item.judgment,
      tipoBeneficioId: 4 as const,
      incentivoProdutivoBasico: false as const,
      quantidade: Number(quantity) / 10000,
      valorUnitarioEstimado: Number(estimate) / 10000,
      valorTotal: Number(amount) / 10000,
      orcamentoSigiloso: false as const,
      itemCategoriaId: 3 as const,
      aplicabilidadeMargemPreferenciaNormal: false as const,
      aplicabilidadeMargemPreferenciaAdicional: false as const,
    };
  });
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    issues.push({
      field: "items",
      message: "Os valores excedem a precisão aceita nesta demonstração.",
    });
  }
  if (form.modality === "dispensa" && form.year === 2026 && total >= 654921100n) {
    issues.push({
      field: "items",
      message: "A dispensa por valor de 2026 deve ficar abaixo de R$ 65.492,11.",
    });
  }
  if (issues.length) return { issues, package: null };
  return {
    issues,
    package: pncpPackageSchema.parse({
      cnpj: parsed.data.cnpj,
      compra: {
        codigoUnidadeCompradora: parsed.data.buyingUnit,
        tipoInstrumentoConvocatorioId: profile.instrument,
        modalidadeId: profile.modality,
        modoDisputaId: profile.dispute,
        amparoLegalId: profile.support,
        numeroCompra: parsed.data.number,
        anoCompra: parsed.data.year,
        numeroProcesso: parsed.data.process,
        objetoCompra: parsed.data.subject,
        dataAberturaProposta: parsed.data.opening,
        dataEncerramentoProposta: parsed.data.closing,
        srp: false,
        itensCompra: items,
      },
      documento: { ...main, tipoDocumentoId: profile.notice },
      anexo: { ...term, tipoDocumentoId: 4 },
    }),
  };
}
