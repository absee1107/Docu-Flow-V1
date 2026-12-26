import JSZip from 'jszip';

/**
 * Escapes XML special characters.
 */
function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

/**
 * Generates a standard-compliant, fully valid, non-corrupted PDF-1.4 Blob
 * with Courier monospaced formatting, precise cross-references table, page layout,
 * and standard metadata structures. Resolves errors in Acrobat & PDF readers.
 */
export function generatePdfBlob(text: string): Blob {
  const lines = text.split('\n');
  
  // Construct text content stream operators. Use margin + line height.
  let streamContent = "BT\n/F1 10 Tf\n13.5 TL\n50 720 Td\n";
  
  for (const line of lines) {
    // Escape parentheses and backslashes for PDF text string syntax
    const escapedLine = line
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
    streamContent += `(${escapedLine}) Tj T*\n`;
  }
  streamContent += "ET";
  
  const streamLength = streamContent.length;
  
  // Sequential PDF-1.4 Objects
  const obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  const obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
  const obj3 = "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources 4 0 R /MediaBox [0 0 612 792] /Contents 5 0 R >>\nendobj\n";
  const obj4 = "4 0 obj\n<< /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> >> >>\nendobj\n";
  const obj5 = `5 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`;
  
  const pdfHeader = "%PDF-1.4\n";
  
  // Calculate precise byte offsets for xref
  const offset1 = pdfHeader.length;
  const offset2 = offset1 + obj1.length;
  const offset3 = offset2 + obj2.length;
  const offset4 = offset3 + obj3.length;
  const offset5 = offset4 + obj4.length;
  const startXref = offset5 + obj5.length;
  
  const xref = 
`xref
0 6
0000000000 65535 f \r
${String(offset1).padStart(10, '0')} 00000 n \r
${String(offset2).padStart(10, '0')} 00000 n \r
${String(offset3).padStart(10, '0')} 00000 n \r
${String(offset4).padStart(10, '0')} 00000 n \r
${String(offset5).padStart(10, '0')} 00000 n \r
`;

  const trailer = 
`trailer
<< /Size 6 /Root 1 0 R >>
startxref
${startXref}
%%EOF
`;

  const pdfContent = pdfHeader + obj1 + obj2 + obj3 + obj4 + obj5 + xref + trailer;
  return new Blob([pdfContent], { type: 'application/pdf' });
}

/**
 * Generates a fully valid Open XML DOCX file containing text formatted in
 * native paragraph blocks. Resolves 'corrupt document' or 'unreadable content' errors in Word.
 */
export async function generateDocxBlob(text: string): Promise<Blob> {
  const zip = new JSZip();
  
  // 1. [Content_Types].xml
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
  zip.file("[Content_Types].xml", contentTypesXml);
  
  // 2. _rels/.rels
  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  zip.file("_rels/.rels", relsXml);
  
  // 3. word/document.xml
  const lines = text.split('\n');
  const paragraphs = lines.map(line => {
    return `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
  }).join('');
  
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;
  zip.file("word/document.xml", documentXml);
  
  return await zip.generateAsync({ type: 'blob' });
}

/**
 * Generates a valid formatting-preserving RTF (Rich Text Format) document.
 */
export function generateRtfBlob(text: string): Blob {
  const escapedText = text
    .replace(/\\/g, '\\\\')
    .replace(/{/g, '\\{')
    .replace(/}/g, '\\}')
    .replace(/\n/g, '\\par\n');
  
  const rtfContent = `{\\rtf1\\ansi\\deff0 {\\fonttbl {\\f0\\fnil\\fcharset0 Courier;}} \\f0\\fs20 ${escapedText}}`;
  return new Blob([rtfContent], { type: 'application/rtf' });
}

/**
 * Dynamic resolution: resolves a given text file block to its appropriate file download blob
 * based on the file name/format extension.
 */
export async function getDocumentBlob(name: string, extension: string, content: string): Promise<Blob> {
  const ext = (extension || name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') {
    return generatePdfBlob(content);
  }
  if (ext === 'docx' || ext === 'doc') {
    return await generateDocxBlob(content);
  }
  if (ext === 'rtf') {
    return generateRtfBlob(content);
  }
  return new Blob([content], { type: 'text/plain' });
}
