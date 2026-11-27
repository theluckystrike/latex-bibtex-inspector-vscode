'use strict';
module.exports = {
  prefix: 'zovoLatexview',
  triesKey: 'zovoLatexview.proTrial',
  slot: '#protools',
  tools: [
    { id: 'auditLatexProject', title: 'Audit LaTeX & BibTeX', command: 'zovoLatexview.auditLatexProject' },
    { id: 'diffLatexFiles', title: 'Compare two LaTeX or BibTeX files', command: 'zovoLatexview.diffLatexFiles' },
    { id: 'exportLatexInventory', title: 'Export LaTeX & BibTeX inventory', command: 'zovoLatexview.exportLatexInventory' },
  ],
};
