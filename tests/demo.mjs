import { build } from "esbuild";
import fs from "node:fs";
export async function demo(review=false) {
  const r = await build({
    entryPoints: ["web/app.tsx"],
    external: ["/road.svg"],
    bundle: true,
    write: false,
    minify: true,
    format: "iife",
    outfile: "demo.js",
    define: {
      "import.meta.env.MODE": '"demo"',
      "import.meta.env.VITE_REVIEW":JSON.stringify(review?'on':'off'),
      "process.env.NODE_ENV": '"production"',
    },
  });
  const code = r.outputFiles.find((f) => f.path.endsWith(".js")).text;
  const css = fs
    .readFileSync("web/style.css", "utf8")
    .replace(
      "/road.svg",
      "data:image/svg+xml;base64," +
        fs.readFileSync("public/road.svg").toString("base64"),
    );
  return (
    '<!doctype html><html data-look="glass"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SJT • Preview</title><style>body{margin:0}' +
    css + fs.readFileSync("web/glass.css","utf8") +
    '</style><div id="root"></div><script>' +
    code.replaceAll("</script", "<\\/script") +
    "</script>"
  );
}
if (process.argv[2] === "export")
  fs.writeFileSync("dist-demo.html", await demo());
