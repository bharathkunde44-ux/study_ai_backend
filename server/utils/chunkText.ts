/**
 * Chunks long text documents into overlapping segments.
 * This is a server-safe version that does not depend on browser APIs.
 * Copied from src/utils/documentParser.ts but without the pdfjs-dist import.
 */
export const chunkText = (text: string, maxChunkSize = 3500, overlap = 300): string[] => {
  if (text.length <= maxChunkSize) return [text];

  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < text.length) {
    let endIndex = startIndex + maxChunkSize;
    if (endIndex < text.length) {
      const lastNewline = text.lastIndexOf('\n', endIndex);
      if (lastNewline > startIndex + maxChunkSize / 2) {
        endIndex = lastNewline;
      }
    }
    chunks.push(text.slice(startIndex, endIndex));
    startIndex = endIndex - overlap;
  }

  return chunks;
};