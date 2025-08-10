# Advanced Configuration

Advanced configuration options for the OpenDocs plugin.

## Plugin Manifest Configuration

The plugin behavior can be customized through its manifest.json file:

### Timeout Settings

```json
{
  "timeout": 15000
}
```

Controls the maximum execution time for plugin operations in milliseconds. Default is 10 seconds.

### File System Permissions

```json
{
  "permissions": {
    "filesystem": {
      "read": [
        "docs/**/*",
        "guides/**/*",
        "*.md",
        "*.txt"
      ]
    }
  }
}
```

Defines which files and directories the plugin can access. Use glob patterns for flexible path matching.

### Environment Variables

```json
{
  "environment": {
    "NODE_ENV": "production",
    "DOC_CACHE_SIZE": "1000",
    "SEARCH_TIMEOUT": "5000"
  }
}
```

Custom environment variables available to the plugin runtime.

## Search Configuration

### Supported File Extensions

The plugin supports these documentation formats by default:

- `.md` - Markdown files
- `.txt` - Plain text files
- `.rst` - reStructuredText files
- `.adoc` - AsciiDoc files

You can customize this list in search operations:

```javascript
searchDocs({
  "query": "example",
  "extensions": [".md", ".markdown", ".text"]
})
```

### Index Management

The plugin automatically manages its search index with these defaults:

- **Reindex interval**: 5 minutes (300,000ms)
- **Maximum index size**: 10,000 log entries per plugin
- **Content caching**: Enabled for faster search operations

### Search Scoring Algorithm

The search algorithm uses a weighted scoring system:

1. **Title matches**: 10 points per matching term
2. **Content matches**: 1 point per occurrence
3. **Filename matches**: 5 points per matching term

This ensures that documents with relevant titles and filenames rank higher than those with only content matches.

## Performance Tuning

### Large Document Collections

For collections with thousands of documents:

1. **Increase timeout**: Set higher timeout values in manifest.json
2. **Partition content**: Split large collections into logical subdirectories
3. **Limit search scope**: Use specific folder paths rather than searching everything

### Memory Optimization

```json
{
  "environment": {
    "DOC_CACHE_SIZE": "500",
    "MAX_INDEX_SIZE": "5000"
  }
}
```

Reduce memory usage by limiting cache and index sizes.

### Network Performance

If documents are accessed over network shares:

```json
{
  "timeout": 30000,
  "environment": {
    "NETWORK_TIMEOUT": "10000"
  }
}
```

Increase timeouts to account for network latency.

## Custom Extensions

The plugin architecture supports extending functionality:

### Adding New File Formats

To add support for additional file formats, modify the default extensions list and ensure your content parsing handles the new format appropriately.

### Custom Metadata Extraction

The plugin can extract custom metadata from document headers:

- YAML frontmatter in Markdown files
- Title: headers in text files
- Document properties in structured formats

### Search Filters

Implement custom search filters by extending the search function:

- Date-based filtering
- Author-based filtering
- Tag-based categorization
- Content-length filtering

## Security Considerations

### File Access Control

The plugin runs in a sandboxed environment with restricted file system access. Ensure that:

1. Only necessary paths are included in filesystem permissions
2. Write permissions are only granted where absolutely necessary
3. Sensitive files are excluded from searchable directories

### Content Sanitization

The plugin automatically sanitizes content before indexing to prevent:

- Script injection through malicious documents
- Binary content corruption in search index
- Excessive memory usage from malformed files

## Debugging

### Enable Debug Logging

```json
{
  "environment": {
    "LOG_LEVEL": "debug"
  }
}
```

### Common Debug Scenarios

1. **Index building**: Monitor log messages during index construction
2. **Search performance**: Track search timing and result scoring
3. **File access**: Verify permission checks and file system operations

### Log Analysis

Plugin logs include structured data for analysis:

```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "level": "info",
  "message": "Indexed 250 documentation files",
  "data": {
    "indexSize": 250,
    "buildTime": 1234,
    "memoryUsage": "45MB"
  }
}
```