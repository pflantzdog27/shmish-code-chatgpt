# Getting Started

Welcome to the OpenDocs plugin! This plugin allows you to search and retrieve documentation from local folders with powerful full-text search capabilities.

## Installation

The OpenDocs plugin comes pre-installed with your AI assistant. No additional setup is required.

## Basic Usage

### Searching Documents

Use the `search_docs` tool to find relevant documentation:

```
search_docs({
  "query": "configuration",
  "maxResults": 5
})
```

### Getting Document Content

Retrieve the full content of a specific document:

```
get_doc_content({
  "filePath": "docs/api-reference.md"
})
```

### Listing All Documents

Get a list of all available documentation files:

```
list_docs({
  "folder": "docs",
  "recursive": true,
  "includeMetadata": true
})
```

## Features

- **Full-text search**: Search across all documentation content
- **Multiple formats**: Supports Markdown, text, reStructuredText, and AsciiDoc
- **Metadata extraction**: Automatically extracts titles and metadata
- **Smart snippets**: Provides contextual excerpts around search matches
- **Recursive scanning**: Can search through nested directory structures

## Next Steps

- Check out the [API Reference](api-reference.md) for detailed tool documentation
- Learn about [Advanced Configuration](advanced/configuration.md) options
- See [Troubleshooting](troubleshooting.md) for common issues