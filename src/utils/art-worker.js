import { createRenderer } from "./art-renderer.js";
let render;
self.onmessage = ({ data }) => {
  if (data.canvas) {
    render = createRenderer(data.canvas, data.config);
    return;
  }
  render(data);
  self.postMessage(null);
};
