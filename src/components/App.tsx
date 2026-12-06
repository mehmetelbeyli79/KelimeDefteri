"use client";

import { AppShell } from "./AppShell";
import { PinGate } from "./PinGate";
import { ToastProvider } from "./Toast";

export function App() {
  return (
    <ToastProvider>
      <PinGate>{(status) => <AppShell status={status} />}</PinGate>
    </ToastProvider>
  );
}
