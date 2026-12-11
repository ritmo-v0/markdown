import { visit } from "unist-util-visit";

// Types & Interfaces
import type { Element, Root } from "hast";

// Constants & Variables
const LANGUAGE_CLASS_PREFIX = "language-";



export function rehypePreLanguage() {
	return (tree: Root) => {
		visit(tree, "element", (node) => {
			if (node.tagName !== "pre") return;

			const code = node.children.find((child): child is Element => child.type === "element");
			if (code?.tagName !== "code") return;

			const classes = Array.isArray(code.properties.className) ? code.properties.className : [];
			const language = classes
				.find((name): name is string => typeof name === "string" && name.startsWith(LANGUAGE_CLASS_PREFIX))
				?.slice(LANGUAGE_CLASS_PREFIX.length);

			if (language) node.properties.language = language;
		});
	};
}