// `window.名前` / `globalThis.名前` の読み書きを、知っている名前だけに限るルール（MQ-149）。
// dist/ のファイルは window 経由で部品を受け渡すため、名前を打ち間違えても no-undef では見つからない。
const roots = new Set(["window", "globalThis", "self"]);

const rule = {
  meta: {
    type: "problem",
    schema: [{ type: "object", properties: { known: { type: "array", items: { type: "string" } } }, additionalProperties: false }],
    messages: {
      unknown: "'{{root}}.{{name}}' は、ブラウザにも scripts/static-check/config.mjs の一覧にも無い名前です。打ち間違いでなければ、一覧（crossFileGlobals か externalGlobals）に足してください。",
    },
  },
  create(context) {
    const known = new Set(context.options[0]?.known || []);
    const sourceCode = context.sourceCode;
    return {
      MemberExpression(node) {
        if (node.computed || node.object.type !== "Identifier" || !roots.has(node.object.name)) return;
        if (node.property.type !== "Identifier" || known.has(node.property.name)) return;
        // 同じ名前のローカル変数（例: 引数の self）は対象にしない。
        let scope = sourceCode.getScope(node);
        for (; scope; scope = scope.upper) {
          const variable = scope.set.get(node.object.name);
          if (variable) { if (variable.defs.length) return; break; }
        }
        context.report({ node: node.property, messageId: "unknown", data: { root: node.object.name, name: node.property.name } });
      },
    };
  },
};

export default { rules: { "window-globals": rule } };
