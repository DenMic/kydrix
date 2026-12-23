import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.js";

const root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
// Taken from the address once: it is what lets this page, and no other, read the project.
const token = window.location.hash.slice(1);
createRoot(root).render(
  <StrictMode>
    <App token={token} />
  </StrictMode>,
);
