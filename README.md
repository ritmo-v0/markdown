# @ritmo-v0/markdown

A react-markdown wrapper with Ritmo's remark / rehype plugins built in. Components are passed in via the `components` prop.

## Install

```sh
pnpm add @ritmo-v0/markdown
```

The package imports KaTeX CSS (`katex-swap.min.css`) itself, so the app doesn't need to, but it must be consumed through a bundler (Next.js, Vite, …).

## Entry Points

| Path | Exports | Environment |
| --- | --- | --- |
| `@ritmo-v0/markdown` | `Markdown`, `omitNode`, types `MarkdownProps` / `Components` / `ExtraProps` / `Options` (from react-markdown) | client / server |
| `@ritmo-v0/markdown/server` | `MarkdownAsync` | Server Components only (`server-only`) |
| `@ritmo-v0/markdown/stream` | `MarkdownStream`, type `MarkdownStreamProps` | Client Components only (`"use client"`) |
| `@ritmo-v0/markdown/plugins` | all plugins | `rehypeImageSize` depends on `node:fs`, so don't use this entry in the client |

<!-- prettier-ignore -->
```tsx
import { Markdown } from "@ritmo-v0/markdown";
import { MarkdownAsync } from "@ritmo-v0/markdown/server";

<Markdown components={COMPONENTS}>{source}</Markdown>
<MarkdownAsync components={COMPONENTS}>{source}</MarkdownAsync>
```

`MarkdownAsync` additionally runs `rehypeImageSize`, which writes `width` / `height` to `<img>`.

### Streaming

`MarkdownStream` renders each top-level block as its own memoized `Markdown`, so only the last (still growing) block renders again. Heading slugs are always off.

<!-- prettier-ignore -->
```tsx
import { MarkdownStream } from "@ritmo-v0/markdown/stream";

<MarkdownStream streaming={isStreaming}>{text}</MarkdownStream>
```

While `streaming` (default `true`), the last block goes through [Remend](https://github.com/vercel/streamdown/tree/main/packages/remend): half-typed inline syntax is completed (`**bold` → `**bold**`, a half-typed link shows as its text), and anything that would render at a different height until it's finished is hidden instead: a last line of only markers (`#`, `-`, `1.`, `|---`, `$`…), an unclosed `$$` formula, a half-typed image or HTML tag. Set `streaming={false}` once the text is final, or a message that really ends that way stays hidden.

### Default Components

Wrap `Markdown` / `MarkdownAsync` / `MarkdownStream` in your own component, merging per-call `components` over your defaults:

<!-- prettier-ignore -->
```tsx
// components/markdown.tsx
import {
  Markdown as BaseMarkdown,
  type MarkdownProps,
} from "@ritmo-v0/markdown";

export function Markdown({ components, ...props }: MarkdownProps) {
  return (
    <BaseMarkdown
      components={components ? { ...COMPONENTS, ...components } : COMPONENTS}
      {...props}
    />
  );
}
```

Define `COMPONENTS` at module level and pass it as-is when there's nothing to merge: a new object on every render makes `MarkdownStream` render every block again.

Components don't receive react-markdown's `node` prop by default, so spreading props onto a DOM element is safe. Set `omitNode={false}` to keep it, or wrap one component in `omitNode(Component)` to strip it from that one only.

## Props

All react-markdown `Options`, plus:

| Prop | Default | Description |
| --- | --- | --- |
| `afterRaw` | — | Rehype plugins inserted right after `rehype-raw` (and `imageSize`), before the other built-in rehype plugins |
| `omitNode` | `true` | When `true`, `components` don't receive react-markdown's `node` prop |
| `slug` | `true` | When `false`, skips `rehype-slug`, so headings get no `id` |

`remarkPlugins` / `rehypePlugins` passed in are appended after the built-in plugins. To drop `h1`, pass `disallowedElements={["h1"]}`.

## Plugin Order

```
remark: breaks → gfm → math → cjk → cjk-strikethrough → directive → text / leaf / container directive
rehype: raw → (imageSize, MarkdownAsync only) → imageFigure → unwrap-images → slug → katex → preLanguage
```

## Plugins

The package's own plugins, all exported from `@ritmo-v0/markdown/plugins`. `Markdown` / `MarkdownAsync` / `MarkdownStream` already run them with their default options.

### `remarkTextDirective`

Turns a text directive back into its source text, so a stray `:name` in prose isn't lost to `remark-directive`. Attributes are dropped: `:name[label]{a=b}` renders as `:name[label]`.

### `remarkLeafDirective`

`::youtube` with an 11-character video ID becomes a privacy-enhanced embed. The label becomes the `title`:

```md
::youtube[Video title]{#dQw4w9WgXcQ}
```

```html
<iframe
  src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
  title="Video title"
>
</iframe>
```

Any other leaf directive, or a `youtube` one without a valid ID, renders as a paragraph of its source text (`::name[label]`). Size and style the embed through `components.iframe`.

### `remarkContainerDirective`

Every container directive becomes an `<aside>`, with the directive's name as `variant`:

<!-- prettier-ignore -->
```md
:::warning
Back up first.
:::
```

```html
<aside variant="warning"><p>Back up first.</p></aside>
```

Give `components.aside` a component that reads `props.variant`, or the attribute lands on the DOM element as-is.

### `rehypeImageFigure`

A paragraph holding only an image (optionally wrapped in a link) **with a title** becomes a figure, with the title as caption; the `title` attribute is removed. Images without a title, or sharing the paragraph with other content, are untouched.

```md
![A red bicycle](/bike.png "Shot in Kyoto")
```

```html
<figure>
  <img src="/bike.png" alt="A red bicycle" />
  <figcaption>Shot in Kyoto</figcaption>
</figure>
```

### `rehypeKatex`

Behaves like `rehype-katex` but uses the package's own `katex`, so the HTML and CSS always come from the same version. Renders `$$…$$` (inline, or display on its own lines) and ` ```math ` blocks; single-dollar math is off. A formula KaTeX can't parse shows its source in red instead of throwing.

Options: KaTeX's own options, except `displayMode` and `throwOnError`, which the plugin sets.

### `rehypePreLanguage`

Copies a fenced code block's language onto `<pre>` as `language`, so the `pre` component receives it as `props["language"]`. Runs after `rehypeKatex`, so ` ```math ` blocks are already rendered.

### `rehypeImageSize`

Writes `width` / `height` to every `<img>` that doesn't already have both. Remote images (`http(s)://` and `//`) are fetched with native `fetch`, aborted once the header is read, and parsed by `probe-image-size/stream`. Paths starting with `/` are read from `publicDir`; paths that resolve outside it, and relative paths, are skipped. Results are cached per worker. On failure it only `console.warn`s.

| Option | Default | Description |
| --- | --- | --- |
| `publicDir` | `process.cwd()/public` | Directory that `/`-prefixed paths resolve to |
| `timeout` | `10000` | Remote fetch timeout, in ms |

Depends on `node:fs`, so use it on the server only.
