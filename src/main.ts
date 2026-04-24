import { createApp } from "vue";
import App from "./App.vue";
import "./assets/main.css";

// 禁用右键菜单
document.addEventListener("contextmenu", (e) => e.preventDefault());

// 禁用 F12 开发者工具
/*document.addEventListener("keydown", (e) => {
  if (e.key === "F12") {
    e.preventDefault();
  }
  // 禁用 Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+U
  if (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "i" || e.key === "J" || e.key === "j")) {
    e.preventDefault();
  }
  if (e.ctrlKey && (e.key === "U" || e.key === "u")) {
    e.preventDefault();
  }
});*/

createApp(App).mount("#app");
