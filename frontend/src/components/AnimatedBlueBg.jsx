import { useEffect, useRef } from "react";
import sceneData from "../assets/instantlyScene.json";

let unicornLoaderPromise = null;

function ensureUnicornRuntime() {
  if (typeof window === "undefined") return Promise.reject();
  if (window.UnicornStudio?.addScene) return Promise.resolve(window.UnicornStudio);
  if (unicornLoaderPromise) return unicornLoaderPromise;

  unicornLoaderPromise = new Promise((resolve, reject) => {
    if (!document.getElementById("gradient-scene")) {
      const data = structuredClone(sceneData);
      const imageLayer = data.layers.find((l) => l.layerType === "image");
      if (imageLayer) {
        imageLayer.src = "/instantly/gradient.jpg";
      }
      const jsonScript = document.createElement("script");
      jsonScript.type = "application/json";
      jsonScript.id = "gradient-scene";
      jsonScript.textContent = JSON.stringify(data);
      document.body.appendChild(jsonScript);
    }

    const script = document.createElement("script");
    script.src = "/instantly/unicornStudio.umd.js";
    script.async = true;
    script.onload = () => {
      if (window.UnicornStudio?.addScene) {
        resolve(window.UnicornStudio);
      } else {
        reject(new Error("UnicornStudio global unavailable"));
      }
    };
    script.onerror = reject;
    document.body.appendChild(script);
  }).catch(() => {
    unicornLoaderPromise = null;
    return null;
  });

  return unicornLoaderPromise;
}

export default function AnimatedBlueBg({ className = "" }) {
  const hostRef = useRef(null);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let active = true;
    let sceneInstance = null;

    ensureUnicornRuntime().then((studio) => {
      if (!active || !studio || !hostRef.current) return;
      studio
        .addScene({
          element: hostRef.current,
          filePath: "gradient-scene",
          dpi: 1.5,
          scale: 1,
          fps: 60,
        })
        .then((scene) => {
          if (!active) {
            scene?.destroy?.();
            return;
          }
          sceneInstance = scene;
        })
        .catch(() => {});
    });

    return () => {
      active = false;
      try {
        sceneInstance?.destroy?.();
      } catch {
        // ignore cleanup errors on unmount
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 [&_canvas]:block [&_canvas]:h-full [&_canvas]:w-full ${className}`}
    />
  );
}
