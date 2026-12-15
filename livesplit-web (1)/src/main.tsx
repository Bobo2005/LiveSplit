import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
const Router: any = import.meta.env.VITE_PREVIEW ? MemoryRouter : BrowserRouter;
import App from "./App";
import "./styles.css";
createRoot(document.getElementById("root")!).render(<React.StrictMode><Router><App /></Router></React.StrictMode>);
