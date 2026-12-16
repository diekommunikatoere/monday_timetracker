// lint/design-system.mjs
// oxlint JS plugin enforcing design-system conventions that TypeScript cannot.
// Registered in .oxlintrc.json under "jsPlugins"; rules are prefixed "design-system/".

/**
 * Variants styled by components/styles/ui/buttons/Button.module.css (keyed off
 * Mantine's `data-variant`). Keep in sync with that file.
 */
const ALLOWED_VARIANTS = new Set(["primary", "secondary", "outline", "ghost", "destructive"]);

/** Mantine components whose look comes from Button.module.css via the theme. */
const BUTTON_COMPONENTS = new Set(["Button", "ActionIcon"]);

/**
 * Collects the string literals an attribute value can evaluate to.
 *
 * Follows ternaries and logical expressions, so `variant={a ? "primary" : "light"}`
 * yields both branches. Anything dynamic (identifiers, calls) yields nothing and is
 * not checked; `undefined`/`null` fall back to the theme default and are fine.
 *
 * @param {any} node - A JSX attribute value or an expression inside it.
 * @returns {any[]} The string `Literal` / static `TemplateLiteral` nodes found.
 */
function stringLiterals(node) {
	if (!node) return [];
	switch (node.type) {
		case "Literal":
			return typeof node.value === "string" ? [node] : [];
		case "TemplateLiteral":
			return node.expressions.length === 0 ? [node] : [];
		case "JSXExpressionContainer":
			return stringLiterals(node.expression);
		case "ConditionalExpression":
			return [...stringLiterals(node.consequent), ...stringLiterals(node.alternate)];
		case "LogicalExpression":
			return [...stringLiterals(node.left), ...stringLiterals(node.right)];
		default:
			return [];
	}
}

/** @param {any} node - A `Literal` or static `TemplateLiteral`. */
function literalText(node) {
	return node.type === "Literal" ? node.value : node.quasis[0].value.cooked;
}

const buttonVariant = {
	meta: {
		type: "problem",
		docs: { description: "Allow only design-system variants on Mantine Button/ActionIcon, and no `color` prop." },
		messages: {
			variant: '`{{component}}` variant "{{variant}}" is not a design-system variant. Use one of: {{allowed}}.',
			color: '`{{component}}` ignores `color`: Button.module.css styles it by variant. Use `variant` instead (e.g. "destructive").',
		},
		schema: [],
	},
	create(context) {
		/** Local binding name to Mantine component name, e.g. `MantineButton` to `Button`. */
		const imported = new Map();

		return {
			ImportDeclaration(node) {
				if (node.source.value !== "@mantine/core") return;
				for (const spec of node.specifiers) {
					if (spec.type === "ImportSpecifier" && spec.imported.type === "Identifier" && BUTTON_COMPONENTS.has(spec.imported.name)) {
						imported.set(spec.local.name, spec.imported.name);
					}
				}
			},
			JSXOpeningElement(node) {
				if (node.name.type !== "JSXIdentifier") return;
				const component = imported.get(node.name.name);
				if (!component) return;

				for (const attr of node.attributes) {
					if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier") continue;

					if (attr.name.name === "color") {
						context.report({ node: attr, messageId: "color", data: { component } });
					} else if (attr.name.name === "variant") {
						for (const literal of stringLiterals(attr.value)) {
							const variant = literalText(literal);
							if (!ALLOWED_VARIANTS.has(variant)) {
								context.report({ node: literal, messageId: "variant", data: { component, variant, allowed: [...ALLOWED_VARIANTS].join(", ") } });
							}
						}
					}
				}
			},
		};
	},
};

export default {
	meta: { name: "design-system" },
	rules: { "button-variant": buttonVariant },
};
