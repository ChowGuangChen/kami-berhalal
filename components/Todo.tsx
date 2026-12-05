import type { ReactNode } from "react";

// Yellow placeholder box. Delete it once the part it describes is built.
export default function Todo({ children }: { children: ReactNode }) {
  return (
    <div className="todo" role="note">
      <strong>To build: </strong>
      {children}
    </div>
  );
}
