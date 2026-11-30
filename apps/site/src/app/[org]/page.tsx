/**
 * Home do órgão. O `proxy.ts` reescreve `demo.localhost:3000/` para `/demo`.
 * No 2.1 é só o esqueleto; o conteúdo vem da API no passo 2.5.
 */
export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  return (
    <main id="conteudo" className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold">Portal Municipal</h1>
      <p className="mt-2 text-muted-foreground">Órgão: {org}</p>
    </main>
  );
}
