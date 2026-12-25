import { createKit } from "./kit.js";
import { renderScene } from "./renderer.js";

export async function run({ size, deviceScaleFactor, samples }) {
  const sceneModule = await import("/scene.js");

  if (typeof sceneModule.default !== "function") {
    throw new Error("A scene must have a default export that is a function.");
  }

  const kit = await createKit();
  await sceneModule.default({ kit, size });

  return {
    alt: typeof sceneModule.alt === "string" ? sceneModule.alt : "",
    image: renderScene(kit.scene, { size, deviceScaleFactor, samples }),
  };
}
