const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { markdownToDocxBuffer } = require('../dist/src/common/utils/markdown-to-docx');
const { markdownToPdfStream } = require('../dist/src/common/utils/markdown-to-pdf');

test('DOCX export creates a readable package', async () => {
  const document = await markdownToDocxBuffer(
    '# Research Draft\n\n## Introduction\n\nनमूना text.',
    'Research Draft',
  );

  assert.equal(document.subarray(0, 2).toString(), 'PK');
  assert.ok(document.length > 1000);
});

test('PDF export creates a stream for Latin and Devanagari text', async () => {
  const pdf = markdownToPdfStream(
    '# Research Draft\n\n## Introduction\n\nNepal — नेपाल.',
    'Research Draft',
  );
  const chunks = [];
  pdf.on('data', (chunk) => chunks.push(chunk));
  const finished = once(pdf, 'end');
  pdf.end();
  await finished;
  const output = Buffer.concat(chunks);

  assert.equal(output.subarray(0, 5).toString(), '%PDF-');
  assert.ok(output.length > 1000);
});
