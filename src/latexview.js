'use strict';
// Offline parser and static hygiene auditor for LaTeX .tex, .bib and .sty files.
// Pure JavaScript, zero TeX execution, zero network calls.

function detectFormat(fileName) {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.bib')) return 'BibTeX Bibliography (.bib)';
  if (lower.endsWith('.sty')) return 'LaTeX Style (.sty)';
  return 'LaTeX Document (.tex)';
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function parseLatexFile(input, fileName = 'paper.tex') {
  const text = Buffer.isBuffer(input) ? input.toString('utf8') : String(input || '');
  const cleanText = text.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/);
  const format = detectFormat(fileName);
  const isBib = format.includes('.bib');

  const rows = [];
  const ruleItems = [];
  const runtimeItems = [];
  const hygieneItems = [];
  const findings = [];
  let nextIdx = 1;

  function addFinding(severity, rule, target, line, message, rowRef) {
    const f = { severity, rule, target, line, message };
    findings.push(f);
    hygieneItems.push({ line, check: rule, target, status: severity, detail: message });
    if (rowRef) {
      rowRef.findings.push(f);
      if (severity === 'error') rowRef.errorCount += 1;
      else rowRef.warningCount += 1;
      rowRef.risk = rowRef.errorCount > 0 ? 'high' : (rowRef.warningCount > 0 ? 'medium' : 'low');
    }
    return f;
  }

  function addRow({ line, name, scope, kind, value, badge, raw, attrs }) {
    const row = {
      index: nextIdx,
      line,
      name,
      scope,
      kind,
      value: String(value == null ? '' : value).slice(0, 180),
      badge,
      risk: 'low',
      errorCount: 0,
      warningCount: 0,
      findings: [],
      raw: String(raw || '').slice(0, 600),
      attrs: attrs || {},
    };
    nextIdx += 1;
    rows.push(row);
    return row;
  }

  if (isBib) {
    const seenKeys = new Map();
    let current = null;
    const finalizeEntry = (entry) => {
      if (!entry) return;
      const fields = entry.fields;
      const summaryVal = [fields.author, fields.year, fields.title].filter(Boolean).join(' · ') || '(no fields)';
      const row = addRow({
        line: entry.line,
        name: entry.key,
        scope: `@${entry.type}`,
        kind: 'rule',
        value: summaryVal,
        badge: entry.type,
        raw: entry.rawLines.join('\n'),
        attrs: { type: entry.type, key: entry.key, ...fields },
      });
      ruleItems.push({ line: entry.line, group: `@${entry.type}`, name: entry.key, value: fields.year || '-', status: 'ok', detail: fields.title || '(untitled)' });
      if (fields.doi || fields.url) {
        runtimeItems.push({ line: entry.line, group: entry.key, name: fields.doi ? 'doi' : 'url', value: fields.doi || fields.url, status: 'ok', detail: 'Bibliography identifier' });
      }
      if (seenKeys.has(entry.key)) {
        addFinding('error', 'BIB_DUPLICATE_KEY', entry.key, entry.line, `Duplicate BibTeX key '${entry.key}' (first defined on line ${seenKeys.get(entry.key)}).`, row);
      } else {
        seenKeys.set(entry.key, entry.line);
      }
      if (!fields.year) {
        addFinding('warning', 'BIB_MISSING_YEAR', entry.key, entry.line, `BibTeX entry '${entry.key}' is missing a year field.`, row);
      }
      if (!fields.author && !fields.editor) {
        addFinding('warning', 'BIB_MISSING_AUTHOR', entry.key, entry.line, `BibTeX entry '${entry.key}' is missing an author or editor field.`, row);
      }
      if (!fields.doi && /^(article|inproceedings)$/i.test(entry.type)) {
        addFinding('warning', 'BIB_MISSING_DOI', entry.key, entry.line, `Published entry '${entry.key}' (@${entry.type}) is missing a doi field.`, row);
      }
    };

    for (let i = 0; i < lines.length; i += 1) {
      const lineNo = i + 1;
      const raw = lines[i];
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith('%')) continue;
      const head = trimmed.match(/^@([A-Za-z]+)\s*[{(]\s*([^,\s]+)\s*,?/);
      if (head && !/^(comment|preamble|string)$/i.test(head[1])) {
        finalizeEntry(current);
        current = { type: head[1].toLowerCase(), key: head[2].trim(), line: lineNo, fields: {}, rawLines: [raw] };
        continue;
      }
      if (current) {
        current.rawLines.push(raw);
        const fMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s*=\s*(.+?)\s*,?$/);
        if (fMatch) {
          const fk = fMatch[1].toLowerCase();
          const fv = fMatch[2].replace(/^[\{"']+|[\}"',]+$/g, '').trim();
          current.fields[fk] = fv;
        }
        if (trimmed === '}' || trimmed === ')') {
          finalizeEntry(current);
          current = null;
        }
      }
    }
    finalizeEntry(current);
  } else {
    const labels = new Map();
    const refs = [];
    let currentSection = 'preamble';

    for (let i = 0; i < lines.length; i += 1) {
      const lineNo = i + 1;
      const raw = lines[i];
      const noComment = raw.replace(/(^|[^\\])%.*$/, '$1');
      if (/\b(?:TODO|FIXME|XXX)\b/.test(raw)) {
        const row = addRow({ line: lineNo, name: 'Draft Marker', scope: currentSection, kind: 'rule', value: raw.trim().slice(0, 120), badge: 'draft', raw, attrs: { section: currentSection } });
        addFinding('warning', 'TEX_DRAFT_MARKER', 'TODO/FIXME', lineNo, 'Unresolved draft marker (TODO/FIXME) left in manuscript.', row);
      }
      const trimmed = noComment.trim();
      if (!trimmed) continue;

      const docClass = trimmed.match(/\\documentclass(?:\[([^\]]*)\])?\{([^}]+)\}/);
      if (docClass) {
        const cls = docClass[2].trim();
        addRow({ line: lineNo, name: cls, scope: 'preamble', kind: 'rule', value: docClass[1] || 'default', badge: 'class', raw, attrs: { documentClass: cls, options: docClass[1] || '' } });
        ruleItems.push({ line: lineNo, group: 'preamble', name: `\\documentclass{${cls}}`, value: docClass[1] || 'default', status: 'ok', detail: 'Document class' });
      }

      const pkgRe = /\\(?:usepackage|RequirePackage)(?:\[([^\]]*)\])?\{([^}]+)\}/g;
      let pm;
      while ((pm = pkgRe.exec(noComment)) !== null) {
        const pkgs = pm[2].split(',').map((s) => s.trim()).filter(Boolean);
        for (const p of pkgs) {
          addRow({ line: lineNo, name: p, scope: 'package', kind: 'runtime', value: pm[1] || 'default', badge: 'package', raw, attrs: { package: p, options: pm[1] || '' } });
          runtimeItems.push({ line: lineNo, group: 'package', name: p, value: pm[1] || 'default', status: 'ok', detail: 'LaTeX package dependency' });
        }
      }

      const secMatch = trimmed.match(/\\(part|chapter|section|subsection|subsubsection)\*?\{([^}]+)\}/);
      if (secMatch) {
        currentSection = secMatch[2].trim();
        addRow({ line: lineNo, name: currentSection, scope: secMatch[1], kind: 'rule', value: `\\${secMatch[1]}`, badge: secMatch[1], raw, attrs: { level: secMatch[1], title: currentSection } });
        ruleItems.push({ line: lineNo, group: secMatch[1], name: currentSection, value: `line ${lineNo}`, status: 'ok', detail: 'Document section heading' });
      }

      const lblRe = /\\label\{([^}]+)\}/g;
      let lm;
      while ((lm = lblRe.exec(noComment)) !== null) {
        const key = lm[1].trim();
        const row = addRow({ line: lineNo, name: key, scope: currentSection, kind: 'rule', value: '\\label', badge: 'label', raw, attrs: { label: key, section: currentSection } });
        ruleItems.push({ line: lineNo, group: currentSection, name: key, value: '\\label', status: 'ok', detail: 'Cross-reference label' });
        if (labels.has(key)) {
          addFinding('error', 'TEX_DUPLICATE_LABEL', key, lineNo, `Duplicate \\label{${key}} (first defined on line ${labels.get(key)}).`, row);
        } else {
          labels.set(key, lineNo);
        }
      }

      const refRe = /\\(?:eq|page|c|auto)?ref\{([^}]+)\}/gi;
      let rm;
      while ((rm = refRe.exec(noComment)) !== null) {
        const key = rm[1].trim();
        const row = addRow({ line: lineNo, name: key, scope: currentSection, kind: 'runtime', value: '\\ref', badge: 'ref', raw, attrs: { ref: key, section: currentSection } });
        refs.push({ key, line: lineNo, row });
      }

      const citeRe = /\\cite[a-z*]*?(?:\[[^\]]*\])*\{([^}]+)\}/gi;
      let cm;
      while ((cm = citeRe.exec(noComment)) !== null) {
        const keys = cm[1].split(',').map((s) => s.trim()).filter(Boolean);
        for (const k of keys) {
          addRow({ line: lineNo, name: k, scope: currentSection, kind: 'runtime', value: '\\cite', badge: 'cite', raw, attrs: { citation: k, section: currentSection } });
          runtimeItems.push({ line: lineNo, group: currentSection, name: k, value: '\\cite', status: 'ok', detail: 'Bibliography citation' });
        }
      }

      const imgMatch = noComment.match(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/);
      if (imgMatch) {
        const asset = imgMatch[1].trim();
        const row = addRow({ line: lineNo, name: asset, scope: currentSection, kind: 'runtime', value: '\\includegraphics', badge: 'asset', raw, attrs: { asset, section: currentSection } });
        runtimeItems.push({ line: lineNo, group: currentSection, name: asset, value: 'figure', status: 'ok', detail: 'Included graphic asset' });
        if (/^(?:\/Users\/|\/home\/|[A-Za-z]:\\)/.test(asset)) {
          addFinding('warning', 'TEX_ABSOLUTE_PATH', asset, lineNo, `Absolute local path '${asset}' breaks reproducibility across machines.`, row);
        }
      }

      if (/\\write18\b|\\immediate\\write18\b/.test(noComment)) {
        const row = addRow({ line: lineNo, name: '\\write18', scope: currentSection, kind: 'rule', value: trimmed.slice(0, 120), badge: 'danger', raw, attrs: { section: currentSection } });
        addFinding('error', 'TEX_SHELL_ESCAPE', '\\write18', lineNo, 'Shell execution via \\write18 poses a command-injection risk if compiled with -shell-escape.', row);
      }
    }

    for (const r of refs) {
      if (!labels.has(r.key)) {
        addFinding('warning', 'TEX_UNDEFINED_REF', r.key, r.line, `Reference \\ref{${r.key}} has no matching \\label{${r.key}} in this file.`, r.row);
      }
    }
  }

  if (rows.length === 0) {
    addRow({ line: 1, name: fileName, scope: 'file', kind: 'rule', value: `${lines.length} lines`, badge: 'file', raw: cleanText.slice(0, 400), attrs: { format, lines: lines.length } });
  }

  const findingErrors = findings.filter((f) => f.severity === 'error').length;
  const findingWarnings = findings.filter((f) => f.severity === 'warning').length;

  return {
    meta: { format, fileName, isBib },
    totalLines: lines.length,
    rows,
    ruleItems,
    runtimeItems,
    hygieneItems,
    findings,
    stats: {
      rowCount: rows.length,
      ruleCount: ruleItems.length,
      runtimeCount: runtimeItems.length,
      hygieneCount: hygieneItems.length,
      findingErrors,
      findingWarnings,
    },
  };
}

function buildAuditMarkdown(entries) {
  const out = ['# LaTeX & BibTeX Inspection Audit', ''];
  out.push(`Files audited: ${entries.length}`);
  let totalErr = 0;
  let totalWarn = 0;
  for (const e of entries) {
    totalErr += e.parsed.stats.findingErrors;
    totalWarn += e.parsed.stats.findingWarnings;
  }
  out.push(`Total findings: ${totalErr} errors, ${totalWarn} warnings`, '');
  for (const e of entries) {
    const p = e.parsed;
    out.push(`## ${e.fileName}`);
    out.push(`- Format: ${p.meta.format}`);
    out.push(`- Lines: ${p.totalLines}, Entries: ${p.stats.rowCount}, Errors: ${p.stats.findingErrors}, Warnings: ${p.stats.findingWarnings}`);
    if (p.findings.length) {
      out.push('', '| Line | Severity | Rule | Target | Message |', '| ---: | --- | --- | --- | --- |');
      for (const f of p.findings) {
        out.push(`| ${f.line} | ${f.severity.toUpperCase()} | \`${f.rule}\` | \`${f.target}\` | ${f.message} |`);
      }
    } else {
      out.push('', 'No static findings.');
    }
    out.push('');
  }
  return out.join('\n');
}

function buildDiffMarkdown(leftName, leftParsed, rightName, rightParsed) {
  const out = [`# LaTeX & BibTeX Diff: ${leftName} vs ${rightName}`, ''];
  const leftKeys = new Map(leftParsed.rows.map((r) => [`${r.scope}:${r.name}`, r.value]));
  const rightKeys = new Map(rightParsed.rows.map((r) => [`${r.scope}:${r.name}`, r.value]));
  const allKeys = Array.from(new Set([...leftKeys.keys(), ...rightKeys.keys()])).sort();
  out.push('| Status | Entry | Baseline | Target |', '| --- | --- | --- | --- |');
  for (const k of allKeys) {
    const a = leftKeys.get(k);
    const b = rightKeys.get(k);
    if (a === undefined) out.push(`| Added | \`${k}\` | - | \`${b}\` |`);
    else if (b === undefined) out.push(`| Removed | \`${k}\` | \`${a}\` | - |`);
    else if (a !== b) out.push(`| Changed | \`${k}\` | \`${a}\` | \`${b}\` |`);
  }
  out.push('', `Baseline findings: ${leftParsed.stats.findingErrors} errors, ${leftParsed.stats.findingWarnings} warnings`);
  out.push(`Target findings: ${rightParsed.stats.findingErrors} errors, ${rightParsed.stats.findingWarnings} warnings`, '');
  return out.join('\n');
}

function buildInventoryCsv(parsed) {
  const head = ['Line', 'Badge', 'Scope', 'Name', 'Value', 'Errors', 'Warnings'].join(',');
  const body = parsed.rows.map((r) => [
    r.line,
    csvCell(r.badge),
    csvCell(r.scope),
    csvCell(r.name),
    csvCell(r.value),
    r.errorCount,
    r.warningCount,
  ].join(','));
  return [head, ...body].join('\n') + '\n';
}

function buildInventoryMarkdown(parsed, fileName) {
  const out = [`# LaTeX & BibTeX Inventory: ${fileName}`, ''];
  out.push(`Format: ${parsed.meta.format} | Lines: ${parsed.totalLines} | Entries: ${parsed.stats.rowCount}`, '');
  out.push('| Line | Type | Scope | Name | Value | Errors | Warnings |', '| ---: | --- | --- | --- | --- | ---: | ---: |');
  for (const r of parsed.rows) {
    out.push(`| ${r.line} | ${r.badge} | \`${r.scope}\` | \`${r.name}\` | \`${r.value.replace(/\|/g, '\\|')}\` | ${r.errorCount} | ${r.warningCount} |`);
  }
  out.push('');
  return out.join('\n');
}

module.exports = {
  parseLatexFile,
  buildAuditMarkdown,
  buildDiffMarkdown,
  buildInventoryCsv,
  buildInventoryMarkdown,
};
