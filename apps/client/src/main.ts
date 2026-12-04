import { mount } from "svelte";
import "./styles/colors.css";
import "./styles/app.css";
import "./styles/motion.css";
import App from "./App.svelte";
import { installViewportVars } from "./lib/viewport.js";

installViewportVars(window, document.documentElement);
mount(App, { target: document.getElementById("app")! });
