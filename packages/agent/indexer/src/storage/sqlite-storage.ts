import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs/promises';
import { VectorStorage, IndexedChunk, SearchResult, SearchFilter, IndexStats } from '../types/index.js';

// For now, we'll use a simple SQLite implementation with similarity search
// In production, you'd want to use sqlite-vec or pgvector for better performance

export class SQLiteVectorStorage implements VectorStorage {
  private db: sqlite3.Database | null = null;
  private dbPath: string;
  private initialized = false;

  constructor(dbPath: string = './vector-index.db') {
    this.dbPath = dbPath;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Ensure directory exists
    const dir = path.dirname(this.dbPath);
    try {
      await fs.mkdir(dir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }

    this.db = new sqlite3.Database(this.dbPath);

    // Promisify database methods
    const run = promisify(this.db.run.bind(this.db));
    const get = promisify(this.db.get.bind(this.db));

    // Create tables
    await run(`
      CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        path TEXT UNIQUE NOT NULL,
        relative_path TEXT NOT NULL,
        size INTEGER NOT NULL,
        last_modified DATETIME NOT NULL,
        language TEXT NOT NULL,
        mime_type TEXT,
        encoding TEXT DEFAULT 'utf-8',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS chunks (
        id TEXT PRIMARY KEY,
        file_id TEXT NOT NULL,
        content TEXT NOT NULL,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL,
        start_char INTEGER NOT NULL,
        end_char INTEGER NOT NULL,
        language TEXT NOT NULL,
        chunk_type TEXT NOT NULL,
        metadata TEXT, -- JSON
        embedding_model TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (file_id) REFERENCES files (id) ON DELETE CASCADE
      )
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS embeddings (
        chunk_id TEXT PRIMARY KEY,
        vector BLOB NOT NULL, -- Serialized float array
        dimensions INTEGER NOT NULL,
        FOREIGN KEY (chunk_id) REFERENCES chunks (id) ON DELETE CASCADE
      )
    `);

    // Create indexes for better performance
    await run(`CREATE INDEX IF NOT EXISTS idx_chunks_file_id ON chunks (file_id)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_chunks_language ON chunks (language)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_chunks_type ON chunks (chunk_type)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_files_path ON files (path)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_files_language ON files (language)`);

    this.initialized = true;
  }

  async store(chunks: IndexedChunk[]): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    
    const run = promisify(this.db.run.bind(this.db));
    
    // Begin transaction
    await run('BEGIN TRANSACTION');

    try {
      for (const chunk of chunks) {
        // Insert or update file record
        await run(`
          INSERT OR REPLACE INTO files (
            id, path, relative_path, size, last_modified, language, mime_type, encoding, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        `, [
          chunk.fileId,
          chunk.filePath,
          chunk.filePath, // Assuming filePath is already relative
          0, // Size would need to be passed separately
          chunk.updatedAt.toISOString(),
          chunk.language,
          null, // MIME type would need to be passed
          'utf-8'
        ]);

        // Insert or update chunk record
        await run(`
          INSERT OR REPLACE INTO chunks (
            id, file_id, content, start_line, end_line, start_char, end_char,
            language, chunk_type, metadata, embedding_model, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        `, [
          chunk.id,
          chunk.fileId,
          chunk.content,
          chunk.startLine,
          chunk.endLine,
          chunk.startChar,
          chunk.endChar,
          chunk.language,
          chunk.chunkType,
          JSON.stringify(chunk.metadata || {}),
          chunk.embeddingModel
        ]);

        // Store embedding
        const vectorBuffer = Buffer.from(new Float32Array(chunk.embedding).buffer);
        await run(`
          INSERT OR REPLACE INTO embeddings (chunk_id, vector, dimensions)
          VALUES (?, ?, ?)
        `, [chunk.id, vectorBuffer, chunk.embedding.length]);
      }

      await run('COMMIT');
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
  }

  async search(queryVector: number[], k: number, filter?: SearchFilter): Promise<SearchResult[]> {
    if (!this.db) throw new Error('Database not initialized');
    
    const all = promisify(this.db.all.bind(this.db));

    // Build WHERE clause based on filters
    let whereClause = '';
    const params: any[] = [];
    
    if (filter) {
      const conditions: string[] = [];
      
      if (filter.filePath) {
        conditions.push('f.path LIKE ?');
        params.push(`%${filter.filePath}%`);
      }
      
      if (filter.language) {
        conditions.push('c.language = ?');
        params.push(filter.language);
      }
      
      if (filter.chunkType) {
        conditions.push('c.chunk_type = ?');
        params.push(filter.chunkType);
      }
      
      if (filter.dateRange) {
        conditions.push('c.updated_at BETWEEN ? AND ?');
        params.push(filter.dateRange.from.toISOString(), filter.dateRange.to.toISOString());
      }
      
      if (conditions.length > 0) {
        whereClause = 'WHERE ' + conditions.join(' AND ');
      }
    }

    // Get all chunks with embeddings (for similarity calculation)
    const query = `
      SELECT 
        c.id, c.file_id, c.content, c.start_line, c.end_line, c.start_char, c.end_char,
        c.language, c.chunk_type, c.metadata, c.embedding_model, c.created_at, c.updated_at,
        f.path as file_path, e.vector, e.dimensions
      FROM chunks c
      JOIN files f ON c.file_id = f.id
      JOIN embeddings e ON c.id = e.chunk_id
      ${whereClause}
      LIMIT ?
    `;

    params.push(Math.min(k * 10, 1000)); // Get more results for better ranking

    const rows = await all(query, params);

    // Calculate cosine similarity for each result
    const results: SearchResult[] = [];
    
    for (const row of rows) {
      const vectorBuffer = row.vector as Buffer;
      const chunkVector = Array.from(new Float32Array(vectorBuffer.buffer));
      
      const similarity = this.cosineSimilarity(queryVector, chunkVector);
      
      const chunk: IndexedChunk = {
        id: row.id,
        fileId: row.file_id,
        filePath: row.file_path,
        content: row.content,
        startLine: row.start_line,
        endLine: row.end_line,
        startChar: row.start_char,
        endChar: row.end_char,
        language: row.language,
        chunkType: row.chunk_type,
        metadata: JSON.parse(row.metadata || '{}'),
        embedding: chunkVector,
        embeddingModel: row.embedding_model,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at),
      };

      results.push({
        chunk,
        score: similarity,
        filePath: row.file_path,
        lineSpan: {
          start: row.start_line,
          end: row.end_line,
        },
      });
    }

    // Sort by similarity score and return top k
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, k);
  }

  async getStats(): Promise<IndexStats> {
    if (!this.db) throw new Error('Database not initialized');
    
    const get = promisify(this.db.get.bind(this.db));
    const all = promisify(this.db.all.bind(this.db));

    const fileStats = await get(`
      SELECT COUNT(*) as total_files, MAX(updated_at) as last_updated
      FROM files
    `);

    const chunkStats = await get(`
      SELECT COUNT(*) as total_chunks, embedding_model
      FROM chunks
      GROUP BY embedding_model
      ORDER BY COUNT(*) DESC
      LIMIT 1
    `);

    const languageStats = await all(`
      SELECT language, COUNT(*) as count
      FROM chunks
      GROUP BY language
    `);

    const languages: Record<string, number> = {};
    for (const row of languageStats) {
      languages[row.language] = row.count;
    }

    return {
      totalFiles: fileStats?.total_files || 0,
      totalChunks: chunkStats?.total_chunks || 0,
      indexedFiles: fileStats?.total_files || 0,
      indexedChunks: chunkStats?.total_chunks || 0,
      lastIndexed: fileStats?.last_updated ? new Date(fileStats.last_updated) : undefined,
      embeddingModel: chunkStats?.embedding_model || 'unknown',
      languages,
    };
  }

  async clear(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    
    const run = promisify(this.db.run.bind(this.db));
    
    await run('DELETE FROM embeddings');
    await run('DELETE FROM chunks');
    await run('DELETE FROM files');
    
    // Reset auto-increment counters
    await run('DELETE FROM sqlite_sequence WHERE name IN ("files", "chunks", "embeddings")');
  }

  async close(): Promise<void> {
    if (this.db) {
      const close = promisify(this.db.close.bind(this.db));
      await close();
      this.db = null;
      this.initialized = false;
    }
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error('Vectors must have the same length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    normA = Math.sqrt(normA);
    normB = Math.sqrt(normB);

    if (normA === 0 || normB === 0) {
      return 0;
    }

    return dotProduct / (normA * normB);
  }

  /**
   * Get database file size for statistics
   */
  async getDatabaseSize(): Promise<number> {
    try {
      const stats = await fs.stat(this.dbPath);
      return stats.size;
    } catch {
      return 0;
    }
  }

  /**
   * Vacuum database to reclaim space
   */
  async vacuum(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    
    const run = promisify(this.db.run.bind(this.db));
    await run('VACUUM');
  }

  /**
   * Get chunks for a specific file
   */
  async getFileChunks(filePath: string): Promise<IndexedChunk[]> {
    if (!this.db) throw new Error('Database not initialized');
    
    const all = promisify(this.db.all.bind(this.db));

    const rows = await all(`
      SELECT 
        c.id, c.file_id, c.content, c.start_line, c.end_line, c.start_char, c.end_char,
        c.language, c.chunk_type, c.metadata, c.embedding_model, c.created_at, c.updated_at,
        f.path as file_path, e.vector
      FROM chunks c
      JOIN files f ON c.file_id = f.id
      JOIN embeddings e ON c.id = e.chunk_id
      WHERE f.path = ?
      ORDER BY c.start_line
    `, [filePath]);

    return rows.map(row => {
      const vectorBuffer = row.vector as Buffer;
      const embedding = Array.from(new Float32Array(vectorBuffer.buffer));

      return {
        id: row.id,
        fileId: row.file_id,
        filePath: row.file_path,
        content: row.content,
        startLine: row.start_line,
        endLine: row.end_line,
        startChar: row.start_char,
        endChar: row.end_char,
        language: row.language,
        chunkType: row.chunk_type,
        metadata: JSON.parse(row.metadata || '{}'),
        embedding,
        embeddingModel: row.embedding_model,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at),
      };
    });
  }

  /**
   * Delete chunks for a specific file
   */
  async deleteFileChunks(filePath: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    
    const run = promisify(this.db.run.bind(this.db));

    // Delete will cascade to chunks and embeddings
    await run('DELETE FROM files WHERE path = ?', [filePath]);
  }
}