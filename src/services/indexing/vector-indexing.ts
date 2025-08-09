import { injectable } from 'inversify';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { OpenAIEmbeddings } from '@langchain/openai';
import { Chroma } from '@langchain/community/vectorstores/chroma';
import { Document as LangchainDocument } from '@langchain/core/documents';
import { IIndexingService, Document, SearchResult, IndexStats } from './interfaces.js';
import * as fs from 'fs/promises';
import * as path from 'path';

@injectable()
export class VectorIndexingService implements IIndexingService {
  private vectorStore: Chroma | null = null;
  private embeddings: OpenAIEmbeddings | null = null;
  private textSplitter: RecursiveCharacterTextSplitter;
  private documents: Map<string, Document> = new Map();

  constructor() {
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
    });
  }

  private async initialize(): Promise<void> {
    if (!this.embeddings) {
      this.embeddings = new OpenAIEmbeddings({
        openAIApiKey: process.env.OPENAI_API_KEY,
      });
    }

    if (!this.vectorStore) {
      this.vectorStore = new Chroma(this.embeddings, {
        collectionName: 'code-index',
        url: process.env.CHROMA_URL || 'http://localhost:8000',
      });
    }
  }

  async indexRepository(repoPath: string): Promise<void> {
    await this.initialize();
    
    const files = await this.getAllFiles(repoPath);
    const documents: LangchainDocument[] = [];

    for (const file of files) {
      if (this.shouldIndexFile(file)) {
        const content = await fs.readFile(file, 'utf-8');
        const relativePath = path.relative(repoPath, file);
        
        const doc: Document = {
          id: relativePath,
          path: file,
          content,
          metadata: {
            language: this.detectLanguage(file),
            lastModified: (await fs.stat(file)).mtime,
            size: content.length,
            type: this.detectFileType(file),
          },
        };

        this.documents.set(doc.id, doc);

        const chunks = await this.textSplitter.splitText(content);
        for (let i = 0; i < chunks.length; i++) {
          documents.push(new LangchainDocument({
            pageContent: chunks[i],
            metadata: {
              ...doc.metadata,
              path: relativePath,
              chunkIndex: i,
              totalChunks: chunks.length,
            },
          }));
        }
      }
    }

    if (documents.length > 0) {
      await this.vectorStore!.addDocuments(documents);
    }
  }

  async search(query: string, limit: number = 10): Promise<SearchResult[]> {
    await this.initialize();
    
    const results = await this.vectorStore!.similaritySearchWithScore(query, limit);
    
    return results.map(([doc, score]) => ({
      id: doc.metadata.path as string,
      path: doc.metadata.path as string,
      score,
      snippet: doc.pageContent.substring(0, 200),
      metadata: {
        language: doc.metadata.language as string,
        type: doc.metadata.type as any,
      },
    }));
  }

  async addDocument(doc: Document): Promise<void> {
    await this.initialize();
    
    this.documents.set(doc.id, doc);
    
    const chunks = await this.textSplitter.splitText(doc.content);
    const documents = chunks.map((chunk, i) => new LangchainDocument({
      pageContent: chunk,
      metadata: {
        ...doc.metadata,
        path: doc.path,
        chunkIndex: i,
        totalChunks: chunks.length,
      },
    }));

    await this.vectorStore!.addDocuments(documents);
  }

  async removeDocument(id: string): Promise<void> {
    this.documents.delete(id);
  }

  async clear(): Promise<void> {
    await this.initialize();
    this.documents.clear();
  }

  async getStats(): Promise<IndexStats> {
    return {
      documentCount: this.documents.size,
      indexSize: Array.from(this.documents.values()).reduce((sum, doc) => sum + doc.content.length, 0),
      lastUpdated: new Date(),
    };
  }

  private async getAllFiles(dir: string): Promise<string[]> {
    const files: string[] = [];
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory() && !this.shouldIgnoreDirectory(entry.name)) {
        files.push(...await this.getAllFiles(fullPath));
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }

    return files;
  }

  private shouldIndexFile(filePath: string): boolean {
    const ext = path.extname(filePath);
    const indexableExtensions = [
      '.ts', '.tsx', '.js', '.jsx', '.py', '.java', '.cpp', '.c', '.h',
      '.cs', '.go', '.rs', '.rb', '.php', '.swift', '.kt', '.scala',
      '.md', '.txt', '.json', '.yaml', '.yml', '.toml', '.xml', '.html',
      '.css', '.scss', '.sass', '.less'
    ];
    return indexableExtensions.includes(ext);
  }

  private shouldIgnoreDirectory(name: string): boolean {
    const ignoreDirs = ['node_modules', '.git', 'dist', 'build', '.next', 'coverage', '__pycache__'];
    return ignoreDirs.includes(name);
  }

  private detectLanguage(filePath: string): string {
    const ext = path.extname(filePath);
    const languageMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescriptreact',
      '.js': 'javascript',
      '.jsx': 'javascriptreact',
      '.py': 'python',
      '.java': 'java',
      '.cpp': 'cpp',
      '.c': 'c',
      '.cs': 'csharp',
      '.go': 'go',
      '.rs': 'rust',
      '.rb': 'ruby',
      '.php': 'php',
    };
    return languageMap[ext] || 'text';
  }

  private detectFileType(filePath: string): 'code' | 'markdown' | 'text' | 'config' {
    const ext = path.extname(filePath);
    if (['.md', '.mdx'].includes(ext)) return 'markdown';
    if (['.json', '.yaml', '.yml', '.toml', '.xml', '.env'].includes(ext)) return 'config';
    if (['.txt', '.log'].includes(ext)) return 'text';
    return 'code';
  }
}