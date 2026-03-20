import { BrowserRouter, Routes, Route } from "react-router-dom";
import Shell from "./components/layout/Shell";
import Dashboard from "./components/dashboard/Dashboard";
import InstanceDetail from "./components/instance/InstanceDetail";
import SessionViewer from "./components/sessions/SessionViewer";
import GlobalStats from "./components/dashboard/GlobalStats";

export default function App() {
  return (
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
        </Routes>
      </Shell>
    </BrowserRouter>
  );
}
