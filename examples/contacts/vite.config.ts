import { reactRouter } from "@react-router/dev/vite";
import { kydrix } from "kydrix/vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [kydrix(), reactRouter()] });
