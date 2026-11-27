'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  parseLatexFile,
  buildAuditMarkdown,
  buildDiffMarkdown,
  buildInventoryCsv,
  buildInventoryMarkdown,
} = require('../src/latexview');
const { LatexViewModel } = require('../src/view');
const { editorHtml } = require('../src/html');

describe('LaTeX & BibTeX Inspector parser', () => {
  it('parses paper.tex and flags duplicate label, undefined ref, absolute path and TODO marker', () => {
    const sample = fs.readFileSync(path.join(__dirname, '..', 'samples', 'paper.tex'));
    const parsed = parseLatexFile(sample, 'paper.tex');
    assert.equal(parsed.meta.format, 'LaTeX Document (.tex)');
    const rules = new Set(parsed.findings.map((f) => f.rule));
    assert.ok(rules.has('TEX_DUPLICATE_LABEL'));
    assert.ok(rules.has('TEX_UNDEFINED_REF'));
    assert.ok(rules.has('TEX_ABSOLUTE_PATH'));
    assert.ok(rules.has('TEX_DRAFT_MARKER'));
  });

  it('parses references.bib and flags duplicate key, missing year and missing DOI', () => {
    const sample = fs.readFileSync(path.join(__dirname, '..', 'samples', 'references.bib'));
    const parsed = parseLatexFile(sample, 'references.bib');
    assert.equal(parsed.meta.format, 'BibTeX Bibliography (.bib)');
    const rules = new Set(parsed.findings.map((f) => f.rule));
    assert.ok(rules.has('BIB_DUPLICATE_KEY'));
    assert.ok(rules.has('BIB_MISSING_YEAR'));
    assert.ok(rules.has('BIB_MISSING_DOI'));
  });

  it('supports filtering, pagination, audit/diff/export builders and strict CSP', () => {
    const tex = parseLatexFile(fs.readFileSync(path.join(__dirname, '..', 'samples', 'paper.tex')), 'paper.tex');
    const bib = parseLatexFile(fs.readFileSync(path.join(__dirname, '..', 'samples', 'references.bib')), 'references.bib');
    const vm = new LatexViewModel(tex, 'paper.tex', 512);
    assert.ok(vm.totalCount() > 0);
    assert.ok(vm.setFilter({ kind: 'findings' }) > 0);
    assert.ok(vm.detail(1));
    assert.match(buildAuditMarkdown([{ fileName: 'paper.tex', parsed: tex }]), /TEX_DUPLICATE_LABEL/);
    assert.match(buildDiffMarkdown('paper.tex', tex, 'references.bib', bib), /LaTeX & BibTeX Diff/);
    assert.match(buildInventoryCsv(tex), /^Line,Badge,Scope,Name,Value,Errors,Warnings/m);
    assert.match(buildInventoryMarkdown(tex, 'paper.tex'), /LaTeX & BibTeX Inventory/);
    const html = editorHtml({ cspSource: 'vscode-webview://test', script: 'v.js', styleUri: 'v.css', title: 'paper.tex' });
    assert.match(html, /Content-Security-Policy/);
  });
});
