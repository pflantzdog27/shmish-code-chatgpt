export interface IIndexingService {
  indexRepository(path: string): Promise<void>;
  search(query: string, limit?: number): Promise<SearchResult[]>;
  addDocument(doc: Document): Promise<void>;
  removeDocument(id: string): Promise<void>;
  clear(): Promise<void>;
  getStats(): Promise<IndexStats>;
}

export interface Document {
  id: string;
  path: string;
  content: string;
  metadata: DocumentMetadata;
}

export interface DocumentMetadata {
  language?: string;
  lastModified?: Date;
  size?: number;
  type?: 'code' | 'markdown' | 'text' | 'config';
  tags?: string[];
}

export interface SearchResult {
  id: string;
  path: string;
  score: number;
  snippet: string;
  metadata: DocumentMetadata;
}

export interface IndexStats {
  documentCount: number;
  indexSize: number;
  lastUpdated: Date;
}