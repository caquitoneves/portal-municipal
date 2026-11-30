import { lazy, Suspense } from "react";
import type { ContentEditorProps } from "./editor.tsx";

const LazyEditor = lazy(() => import("./editor.tsx"));

export function ContentEditor(props: ContentEditorProps) {
  return (
    <Suspense fallback={<p role="status">Carregando editor…</p>}>
      <LazyEditor {...props} />
    </Suspense>
  );
}
