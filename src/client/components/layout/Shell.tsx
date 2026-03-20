import { createContext, useContext, useState, type ReactNode } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";

// ---- Context for sidebar collapsed state ----------------------------------

interface ShellContextValue {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  toggleCollapsed: () => void;
}

const ShellContext = createContext<ShellContextValue>({
  collapsed: false,
  setCollapsed: () => {},
  toggleCollapsed: () => {},
});

export function useShell() {
  return useContext(ShellContext);
}

// ---- Shell Component ------------------------------------------------------

interface ShellProps {
  children: ReactNode;
}

export default function Shell({ children }: ShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const toggleCollapsed = () => setCollapsed((prev) => !prev);

  return (
    <ShellContext.Provider value={{ collapsed, setCollapsed, toggleCollapsed }}>
      <div className="flex h-screen overflow-hidden bg-surface-primary">
        {/* Sidebar */}
        <Sidebar />

        {/* Main area */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <Header />

          <main className="flex-1 overflow-y-auto p-6 animate-fade-in">
            {children}
          </main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}
