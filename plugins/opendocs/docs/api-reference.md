# API Reference

This document provides detailed information about all available tools in the OpenDocs plugin.

## search_docs

Search for documentation files based on query terms.

### Parameters

- `query` (string, required): Search query to find relevant documentation
- `folder` (string, optional): Folder path to search within (default: "docs")
- `extensions` (array, optional): File extensions to search (default: [".md", ".txt", ".rst", ".adoc"])
- `maxResults` (number, optional): Maximum number of results to return (default: 10)

### Response

```json
{
  "query": "configuration",
  "results": [
    {
      "path": "docs/advanced/configuration.md",
      "name": "configuration.md",
      "title": "Advanced Configuration",
      "extension": ".md",
      "score": 15,
      "wordCount": 324,
      "size": 1847,
      "snippet": "...configuration options allow you to customize..."
    }
  ],
  "totalFound": 1,
  "searchTime": "2024-01-15T10:30:00.000Z"
}
```

## get_doc_content

Retrieve the full content of a specific documentation file.

### Parameters

- `filePath` (string, required): Path to the documentation file
- `excerpt` (boolean, optional): Return only a relevant excerpt (default: false)
- `excerptLength` (number, optional): Length of excerpt in characters (default: 500)

### Response

```json
{
  "filePath": "docs/getting-started.md",
  "content": "# Getting Started\n\nWelcome to...",
  "size": 1234,
  "retrievedAt": "2024-01-15T10:30:00.000Z"
}
```

## list_docs

List all available documentation files with metadata.

### Parameters

- `folder` (string, optional): Folder path to list (default: "docs")
- `recursive` (boolean, optional): Search recursively in subdirectories (default: true)
- `includeMetadata` (boolean, optional): Include file metadata (default: true)

### Response

```json
{
  "folder": "docs",
  "files": [
    {
      "path": "docs/getting-started.md",
      "name": "getting-started.md",
      "extension": ".md",
      "size": 1234,
      "lineCount": 42,
      "hasContent": true
    }
  ],
  "totalFiles": 1,
  "scannedAt": "2024-01-15T10:30:00.000Z"
}
```

## Error Handling

All tools may throw errors in the following cases:

- **Permission denied**: When trying to access files outside allowed paths
- **File not found**: When specified files don't exist
- **Invalid parameters**: When required parameters are missing or invalid
- **Search errors**: When search index is corrupted or unavailable

Errors are returned in the format:

```json
{
  "error": "Search failed: Invalid query parameters",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```