import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { ThemeProvider } from "./contexts/ThemeContext";
import Shell from "./components/layout/Shell";
import Dashboard from "./components/dashboard/Dashboard";
import InstanceDetail from "./components/instance/InstanceDetail";
import SessionViewer from "./components/sessions/SessionViewer";
import GlobalStats from "./components/dashboard/GlobalStats";

const GraphView = lazy(() => import("./components/graph/GraphView"));

function GraphFallback() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="skeleton h-8 w-32 rounded-lg" />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/instance/:id" element={<InstanceDetail />} />
            <Route
              path="/instance/:id/sessions/:sessionId"
              element={<SessionViewer />}
            />
            <Route path="/global/stats" element={<GlobalStats />} />
            <Route
              path="/graph"
              element={
                <Suspense fallback={<GraphFallback />}>
                  <GraphView />
                </Suspense>
              }
            />
          </Routes>
        </Shell>
      </BrowserRouter>
    </ThemeProvider>
  );
}
