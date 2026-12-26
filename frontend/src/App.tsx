import { lazy } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Layout } from "./components/Layout";
import CheckIn from "./pages/CheckIn";
import NotFound from "./pages/NotFound";

const Upload = lazy(() => import("./pages/Upload"));
const Summaries = lazy(() => import("./pages/Summaries"));
const AgentCall = lazy(() => import("./pages/AgentCall"));
const Appointments = lazy(() => import("./pages/Appointments"));
const Insurance = lazy(() => import("./pages/Insurance"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <MotionConfig reducedMotion="user">
        <Sonner theme="light" position="top-center" />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<CheckIn />} />
              <Route path="upload" element={<Upload />} />
              <Route path="summaries" element={<Summaries />} />
              <Route path="appointments" element={<Appointments />} />
              <Route path="insurance" element={<Insurance />} />
              <Route path="agent-call" element={<AgentCall />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
