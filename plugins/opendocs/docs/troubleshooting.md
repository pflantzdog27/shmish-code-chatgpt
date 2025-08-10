# Troubleshooting

Common issues and solutions when using the OpenDocs plugin.

## Search Issues

### No results found

**Problem**: Search returns empty results even though relevant documents exist.

**Solutions**:
1. Check that the search query contains meaningful terms (minimum 3 characters)
2. Verify that the target folder exists and contains documentation files
3. Ensure file extensions are supported (.md, .txt, .rst, .adoc)
4. Try broader search terms or synonyms

### Search is slow

**Problem**: Search operations take a long time to complete.

**Solutions**:
1. Reduce the search scope by specifying a more specific folder
2. Limit the number of results with the `maxResults` parameter
3. The plugin automatically rebuilds its index every 5 minutes - wait for reindexing to complete

## File Access Issues

### Permission denied errors

**Problem**: Cannot read certain files or directories.

**Solutions**:
1. Check that the files are within the allowed paths specified in the plugin manifest
2. Verify that file permissions allow read access
3. Ensure the plugin has the correct filesystem permissions configured

### File not found

**Problem**: Specific documents cannot be retrieved.

**Solutions**:
1. Use the `list_docs` tool to verify the correct file path
2. Check that the file still exists and hasn't been moved or deleted
3. Ensure the path is relative to the plugin directory

## Performance Issues

### High memory usage

**Problem**: Plugin consumes too much memory when indexing large document collections.

**Solutions**:
1. Limit the scope of indexed documents by using more specific folder paths
2. Consider excluding very large files that aren't essential for search
3. The plugin automatically manages its index size and will clean up old entries

### Timeout errors

**Problem**: Plugin operations timeout before completion.

**Solutions**:
1. Reduce the scope of the operation (fewer files, smaller folders)
2. Check the plugin configuration timeout setting
3. For very large document collections, consider splitting into smaller folders

## Index Issues

### Stale search results

**Problem**: Search returns outdated information or misses recent changes.

**Solutions**:
1. The index automatically refreshes every 5 minutes
2. For immediate updates, restart the plugin or wait for the next index cycle
3. Check that files are being properly written to the filesystem

### Corrupted index

**Problem**: Search functionality completely fails or returns errors.

**Solutions**:
1. Restart the plugin to rebuild the index from scratch
2. Check plugin logs for specific error messages
3. Verify that all document files are properly formatted and readable

## Getting Help

If you encounter issues not covered in this troubleshooting guide:

1. Check the plugin logs for detailed error messages
2. Verify your plugin configuration and permissions
3. Test with a simple document setup to isolate the issue
4. Report persistent issues with specific error messages and reproduction steps