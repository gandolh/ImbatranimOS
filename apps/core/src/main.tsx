import { required } from "./shared/lib/required";
import "./system/network";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion } from "framer-motion";
import { queryClient } from "./lib/queryClient";
import "./index.css";
import { App } from "./App.tsx";
import { AuthGate } from "./modules/auth/AuthGate";
import { useAppearanceStore, applyAppearance } from "./shared/store/appearanceStore";

applyAppearance(useAppearanceStore.getState());

const motionFeatures = () => import("./lib/motionFeatures").then((mod) => mod.domMax);

createRoot(required(document.getElementById("root"), "the root element")).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={motionFeatures} strict>
        <AuthGate>
          <App />
        </AuthGate>
      </LazyMotion>
    </QueryClientProvider>
  </StrictMode>,
);
