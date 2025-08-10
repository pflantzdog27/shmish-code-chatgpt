// OpenDocs Plugin - Search and retrieve documentation from local folders
const path = require('path');

// Plugin state
let docIndex = null;
let lastIndexTime = 0;
const REINDEX_INTERVAL = 300000; // 5 minutes

/**
 * Search for documentation files based on query terms
 */
async function searchDocs(params) {
  const { query, folder = 'docs', extensions = ['.md', '.txt', '.rst', '.adoc'], maxResults = 10 } = params;
  
  context.logger.info(`Searching docs for: ${query}`, { folder, extensions, maxResults });

  try {
    // Ensure doc index is up to date
    await ensureDocIndex(folder, extensions);

    // Perform search
    const results = await performSearch(query, maxResults);
    
    context.logger.info(`Found ${results.length} results for query: ${query}`);
    
    return {
      query,
      results,
      totalFound: results.length,
      searchTime: new Date().toISOString()
    };

  } catch (error) {
    context.logger.error('Search failed', { error: error.message, query });
    throw new Error(`Search failed: ${error.message}`);
  }
}

/**
 * Retrieve the full content of a specific documentation file
 */
async function getDocContent(params) {
  const { filePath, excerpt = false, excerptLength = 500 } = params;
  
  context.logger.info(`Getting content for: ${filePath}`, { excerpt, excerptLength });

  try {
    const content = await context.utils.readFile(filePath);
    
    let result = {
      filePath,
      content,
      size: content.length,
      retrievedAt: new Date().toISOString()
    };

    if (excerpt && content.length > excerptLength) {
      // Create an intelligent excerpt (this is a simple implementation)
      const start = Math.max(0, Math.floor((content.length - excerptLength) / 2));
      result.excerpt = content.substring(start, start + excerptLength);
      result.excerptStart = start;
      result.isExcerpt = true;
    }

    context.logger.info(`Retrieved content (${content.length} chars) for: ${filePath}`);
    return result;

  } catch (error) {
    context.logger.error('Failed to get doc content', { error: error.message, filePath });
    throw new Error(`Failed to get content: ${error.message}`);
  }
}

/**
 * List all available documentation files with metadata
 */
async function listDocs(params) {
  const { folder = 'docs', recursive = true, includeMetadata = true } = params;
  
  context.logger.info(`Listing docs in: ${folder}`, { recursive, includeMetadata });

  try {
    const files = await findDocFiles(folder, ['.md', '.txt', '.rst', '.adoc'], recursive);
    
    let results = files.map(filePath => {
      const relativePath = path.relative(context.pluginPath, filePath);
      return {
        path: relativePath,
        name: path.basename(filePath),
        extension: path.extname(filePath)
      };
    });

    if (includeMetadata) {
      // Add metadata for each file (simplified - in real implementation would use fs.stat)
      results = await Promise.all(results.map(async (file) => {
        try {
          const content = await context.utils.readFile(file.path);
          return {
            ...file,
            size: content.length,
            lineCount: content.split('\n').length,
            hasContent: content.length > 0
          };
        } catch (error) {
          return {
            ...file,
            error: 'Could not read file'
          };
        }
      }));
    }

    context.logger.info(`Found ${results.length} documentation files`);
    
    return {
      folder,
      files: results,
      totalFiles: results.length,
      scannedAt: new Date().toISOString()
    };

  } catch (error) {
    context.logger.error('Failed to list docs', { error: error.message, folder });
    throw new Error(`Failed to list docs: ${error.message}`);
  }
}

// Helper functions

async function ensureDocIndex(folder, extensions) {
  const now = Date.now();
  if (docIndex && (now - lastIndexTime) < REINDEX_INTERVAL) {
    return; // Index is still fresh
  }

  context.logger.info('Building documentation index...', { folder, extensions });
  
  try {
    const files = await findDocFiles(folder, extensions, true);
    docIndex = [];

    for (const filePath of files) {
      try {
        const content = await context.utils.readFile(filePath);
        const relativePath = path.relative(context.pluginPath, filePath);
        
        // Create searchable index entry
        const indexEntry = {
          path: relativePath,
          name: path.basename(filePath),
          extension: path.extname(filePath),
          content: content.toLowerCase(), // For case-insensitive search
          wordCount: content.split(/\s+/).length,
          size: content.length,
          // Extract title (first heading or filename)
          title: extractTitle(content) || path.basename(filePath, path.extname(filePath))
        };

        docIndex.push(indexEntry);
      } catch (error) {
        context.logger.warn(`Failed to index file: ${filePath}`, { error: error.message });
      }
    }

    lastIndexTime = now;
    context.logger.info(`Indexed ${docIndex.length} documentation files`);
    
  } catch (error) {
    context.logger.error('Failed to build doc index', { error: error.message });
    throw error;
  }
}

async function findDocFiles(folder, extensions, recursive) {
  // Simplified file discovery - in a real implementation, would use proper directory traversal
  const files = [];
  
  try {
    // For this example, we'll simulate finding some files
    // In reality, you'd implement proper directory traversal here
    const sampleFiles = [
      path.join(context.pluginPath, folder, 'getting-started.md'),
      path.join(context.pluginPath, folder, 'api-reference.md'),
      path.join(context.pluginPath, folder, 'troubleshooting.md'),
      path.join(context.pluginPath, folder, 'advanced', 'configuration.md')
    ];

    for (const file of sampleFiles) {
      if (extensions.some(ext => file.endsWith(ext))) {
        try {
          await context.utils.readFile(path.relative(context.pluginPath, file));
          files.push(file);
        } catch (error) {
          // File doesn't exist, skip it
        }
      }
    }
    
  } catch (error) {
    context.logger.warn('Error during file discovery', { error: error.message });
  }

  return files;
}

async function performSearch(query, maxResults) {
  if (!docIndex) {
    throw new Error('Documentation index not available');
  }

  const queryLower = query.toLowerCase();
  const terms = queryLower.split(/\s+/).filter(term => term.length > 2);
  
  if (terms.length === 0) {
    throw new Error('Search query too short or contains no valid terms');
  }

  context.logger.debug(`Searching for terms: ${terms.join(', ')}`);

  // Score each document
  const scored = docIndex.map(doc => {
    let score = 0;
    
    // Title matches get highest score
    const titleLower = doc.title.toLowerCase();
    for (const term of terms) {
      if (titleLower.includes(term)) {
        score += 10;
      }
    }
    
    // Content matches
    for (const term of terms) {
      const matches = (doc.content.match(new RegExp(term, 'g')) || []).length;
      score += matches;
    }
    
    // Filename matches
    const nameLower = doc.name.toLowerCase();
    for (const term of terms) {
      if (nameLower.includes(term)) {
        score += 5;
      }
    }

    return { ...doc, score };
  });

  // Filter and sort by score
  const results = scored
    .filter(doc => doc.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map(doc => ({
      path: doc.path,
      name: doc.name,
      title: doc.title,
      extension: doc.extension,
      score: doc.score,
      wordCount: doc.wordCount,
      size: doc.size,
      snippet: createSnippet(doc.content, queryLower, 150)
    }));

  return results;
}

function extractTitle(content) {
  // Extract title from markdown heading
  const titleMatch = content.match(/^#\s+(.+)$/m);
  if (titleMatch) {
    return titleMatch[1].trim();
  }
  
  // Extract title from other formats
  const altTitleMatch = content.match(/^(.+)\n=+$/m) || content.match(/^Title:\s*(.+)$/m);
  if (altTitleMatch) {
    return altTitleMatch[1].trim();
  }
  
  return null;
}

function createSnippet(content, query, maxLength) {
  const queryIndex = content.toLowerCase().indexOf(query.toLowerCase());
  
  if (queryIndex === -1) {
    // No direct match, return beginning of content
    return content.substring(0, maxLength) + (content.length > maxLength ? '...' : '');
  }
  
  // Create snippet around the match
  const start = Math.max(0, queryIndex - Math.floor(maxLength / 2));
  const end = Math.min(content.length, start + maxLength);
  
  let snippet = content.substring(start, end);
  
  // Add ellipsis if needed
  if (start > 0) snippet = '...' + snippet;
  if (end < content.length) snippet = snippet + '...';
  
  return snippet;
}