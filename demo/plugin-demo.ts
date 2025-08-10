import { container } from '../src/core/container.js';
import { TYPES } from '../src/core/types.js';
import { IPluginService } from '../src/services/plugins/interfaces.js';

async function demonstratePluginSystem() {
  console.log('🚀 Plugin System Demo\n');

  // Get plugin service from container
  const pluginService = container.get<IPluginService>(TYPES.PluginService);

  try {
    // Initialize and discover plugins
    console.log('📦 Discovering plugins...');
    await pluginService.initialize();
    
    const plugins = pluginService.getLoadedPlugins();
    console.log(`Found ${plugins.length} plugins:\n`);

    for (const plugin of plugins) {
      console.log(`  📋 ${plugin.manifest.name} v${plugin.manifest.version}`);
      console.log(`     ${plugin.manifest.description}`);
      console.log(`     Tools: ${plugin.manifest.tools.map(t => t.name).join(', ')}`);
      console.log(`     Status: ${plugin.active ? '✅ Active' : '❌ Inactive'}\n`);
    }

    // Demo OpenDocs plugin
    const openDocsPlugin = plugins.find(p => p.manifest.name === 'opendocs');
    if (openDocsPlugin) {
      console.log('📖 Testing OpenDocs plugin...\n');

      try {
        // Test list_docs
        console.log('📂 Listing documentation files:');
        const listResult = await pluginService.executePlugin(
          openDocsPlugin.id, 
          'list_docs', 
          { folder: 'docs', recursive: true }
        );
        
        if (listResult.success) {
          console.log(`   Found ${listResult.result.totalFiles} files:`);
          listResult.result.files.forEach((file: any) => {
            console.log(`   - ${file.name} (${file.size} bytes)`);
          });
        }
        console.log();

        // Test search_docs
        console.log('🔍 Searching for "configuration":');
        const searchResult = await pluginService.executePlugin(
          openDocsPlugin.id,
          'search_docs',
          { query: 'configuration', maxResults: 3 }
        );

        if (searchResult.success) {
          console.log(`   Found ${searchResult.result.totalFound} results:`);
          searchResult.result.results.forEach((result: any) => {
            console.log(`   - ${result.title} (score: ${result.score})`);
            console.log(`     ${result.snippet.substring(0, 100)}...`);
          });
        }
        console.log();

      } catch (error) {
        console.error('OpenDocs test failed:', error);
      }
    }

    // Demo HTTPFetch plugin
    const httpPlugin = plugins.find(p => p.manifest.name === 'httpfetch');
    if (httpPlugin) {
      console.log('🌐 Testing HTTPFetch plugin...\n');

      try {
        // Test a simple HTTP GET
        console.log('📡 Fetching JSON data:');
        const fetchResult = await pluginService.executePlugin(
          httpPlugin.id,
          'fetch_json',
          { 
            url: 'https://httpbin.org/json',
            timeout: 5000
          }
        );

        if (fetchResult.success) {
          console.log(`   Status: ${fetchResult.result.status}`);
          console.log(`   Response size: ${fetchResult.result.size} bytes`);
          console.log(`   Data type: ${typeof fetchResult.result.data}`);
        }
        console.log();

      } catch (error) {
        console.error('HTTPFetch test failed:', error);
      }
    }

    console.log('✅ Plugin system demo completed successfully!');

  } catch (error) {
    console.error('❌ Demo failed:', error);
  }
}

// Run the demo if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  demonstratePluginSystem()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Demo error:', error);
      process.exit(1);
    });
}