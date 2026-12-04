import type { ReactNode } from "react";

export function SearchEmpty({ message, actions }: { message: string; actions?: ReactNode }) {
  return (
    <div>
      <p>{message}</p>
      {actions}
    </div>
  );
}
