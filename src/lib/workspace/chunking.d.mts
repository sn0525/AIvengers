export type DocumentChunk = {
  ordinal: number;
  heading: string;
  content: string;
  charCount: number;
};

export function chunkDocument(markdown: string): DocumentChunk[];
