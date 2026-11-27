# LaTeX & BibTeX Inspector for VS Code

Inspect `.tex`, `.bib` and `.sty` files offline without installing TeX Live, MiKTeX, `pdflatex` or `biber`. Manuscripts and bibliographies often accumulate duplicate `\label{...}` keys, unresolved `\ref{...}` targets, duplicate `@article` BibTeX keys, missing `year` or `doi` fields, `\write18` shell-escape calls, or absolute local image paths. This extension parses those files locally in plain JavaScript with zero network calls and zero telemetry.

![LaTeX & BibTeX Inspector showing sections, packages, labels, citations and hygiene findings](images/screenshot.png)

## Works in VS Code, Cursor, Windsurf and VSCodium

Install from Open VSX in Cursor, Windsurf, VSCodium or any VS Code-compatible editor. Everything runs locally on your machine with no telemetry and no TeX distribution required.

## What it opens

- `*.tex`: `\documentclass`, `\usepackage`, `\section` / `\subsection` hierarchy, `\label`, `\ref` / `\eqref`, `\cite` / `\citep` / `\citet`, `\includegraphics`, `\input` / `\include`, and `\newcommand` macros.
- `*.bib`: `@article`, `@inproceedings`, `@book`, `@misc` and `@online` entries with cite key, author, title, year, venue and DOI/URL metadata.
- `*.sty`: `\ProvidesPackage`, `\RequirePackage`, `\DeclareOption` and macro definitions.

## The free part

- Summary bar: shows format (`LaTeX Document (.tex)`, `BibTeX Bibliography (.bib)` or `LaTeX Style (.sty)`), line count, total entries, sections/entries, packages and citations, hygiene checks, and static findings.
- Entries table: lists every section, label, citation, package, macro or BibTeX entry with scope, value and finding status.
- Sections & Entries view: lists document structure, `\documentclass`, custom macros and BibTeX records.
- Packages & Citations view: lists `\usepackage`, `\RequirePackage`, `\cite` keys and `\includegraphics` assets.
- Hygiene Audit view: flags duplicate `\label` keys, undefined `\ref` targets, duplicate BibTeX keys, missing `year`/`author`/`title`/`doi` fields, `\write18` shell-escape calls, absolute local file paths and `TODO`/`FIXME` draft markers.

## The Pro tools, with 1 free try

Pro adds the audit, diff and export steps: generate a Markdown section, citation, duplicate BibTeX key and missing-DOI audit for one file or a folder, compare two `.tex`, `.bib` or `.sty` files in Markdown, or export Markdown and CSV inventories locally. Your first try of each Pro tool is free. Zovo Pro is USD 19 once, and the team licence is USD 59.

## Why not plain text

Long LaTeX papers and `.bib` files mix preamble macros, nested sections, figure labels, citations and bibliography records across thousands of lines. Reading raw text makes it easy to miss a duplicate BibTeX key, an undefined `\ref`, or a missing DOI before submission. A local inspector puts structure, citations, packages and hygiene checks in one table.

## More tools by Zovo

See full docs and install options at [vscode.zovo.one/extensions/zovo-latex-bibtex-inspector/](https://vscode.zovo.one/extensions/zovo-latex-bibtex-inspector/), browse all Open VSX tools at [vscode.zovo.one/open-vsx/](https://vscode.zovo.one/open-vsx/), or see team and air-gapped licensing at [vscode.zovo.one/enterprise/](https://vscode.zovo.one/enterprise/).
