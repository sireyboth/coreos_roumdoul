// Keeps admin/ and frontend/ apart, and admin features apart from each other.
// It resolves each import to a real folder, so a "../../.." path can't slip through.
import path from "node:path";

const inside = (file, dir) => !path.relative(dir, file).startsWith("..");

/** The <area> of a file under src/features/<area>/, else null. */
const featureOf = (file, featuresDir) => (inside(file, featuresDir) ? path.relative(featuresDir, file).split(path.sep)[0] : null);

export function boundaries({ appDir, otherApp }) {
  const otherDir = path.join(appDir, "..", otherApp);
  const srcDir = path.join(appDir, "src");
  const featuresDir = path.join(srcDir, "features");

  const rule = {
    meta: { type: "problem", schema: [] },
    create(context) {
      const check = (node) => {
        const source = node?.value;
        if (typeof source !== "string") return;

        let target = null;
        if (source.startsWith("@/")) target = path.join(srcDir, source.slice(2));
        else if (source.startsWith(".")) target = path.resolve(path.dirname(context.filename), source);

        if (source.split("/")[0] === otherApp || (target && inside(target, otherDir))) {
          context.report({ node, message: `Never import from ${otherApp}/: the two apps stay separate.` });
          return;
        }

        const from = featureOf(context.filename, featuresDir);
        const to = target && featureOf(target, featuresDir);
        if (from && to && from !== to) {
          context.report({ node, message: `Feature "${from}" can't import from "${to}". Move what both need to components/shared.` });
        }
      };

      return {
        ImportDeclaration: (node) => check(node.source),
        ImportExpression: (node) => check(node.source),
        ExportNamedDeclaration: (node) => check(node.source),
        ExportAllDeclaration: (node) => check(node.source),
      };
    },
  };

  return {
    plugins: { boundaries: { rules: { separate: rule } } },
    rules: { "boundaries/separate": "error" },
  };
}
