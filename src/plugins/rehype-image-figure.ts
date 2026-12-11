import { visit } from "unist-util-visit";

// Types & Interfaces
import type { Element, ElementContent, Root } from "hast";



export function rehypeImageFigure() {
	return (tree: Root) => {
		visit(tree, "element", (node, index, parent) => {
			if (node.tagName !== "p" || !parent || index === undefined) return;

			const children = node.children.filter(child => !isWhitespace(child));
			if (children.length !== 1) return;

			const [content] = children;
			const image = getImage(content);
			if (!image) return;

			const { title } = image.properties;
			if (typeof title !== "string" || !title.trim()) return;
			delete image.properties.title;

			parent.children[index] = {
				type: "element",
				tagName: "figure",
				properties: {},
				children: [
					content,
					{
						type: "element",
						tagName: "figcaption",
						properties: {},
						children: [{ type: "text", value: title.trim() }],
					},
				],
				position: node.position,
			};
		});
	};
}

function getImage(node: ElementContent): Element | null {
	if (node.type !== "element") return null;
	if (node.tagName === "img") return node;
	if (node.tagName !== "a") return null;

	const children = node.children.filter(child => !isWhitespace(child));
	const [child] = children;
	return children.length === 1 && child.type === "element" && child.tagName === "img"
		? child
		: null;
}

function isWhitespace(node: ElementContent) {
	return node.type === "text" && !node.value.trim();
}