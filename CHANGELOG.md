# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### ✨ Features

- Added comprehensive Usage Analytics panel with cost tracking and limits
- Implemented Usage tracking service with provider-specific cost estimation
- Added real-time usage monitoring with 24-hour graphs
- Created soft limits system with friendly warnings for requests, tokens, and costs
- Added local data export functionality with privacy-first design

### 🐛 Bug Fixes

- Fixed type checking issues in usage panel implementation
- Resolved dependency injection setup for usage service

### 📚 Documentation

- Added comprehensive README with usage examples
- Created plugin system documentation
- Added command palette usage guide

### 🧹 Maintenance

- Set up Docker deployment configuration
- Added CI/CD pipeline with GitHub Actions
- Created version bumping and changelog generation scripts
- Configured build optimization for production deployment

### 👷 Build System

- Added multi-stage Docker build for optimal production images
- Configured nginx for static file serving and security headers
- Set up automated dependency updates workflow

## [1.0.0] - 2024-01-01

### ✨ Features

- Initial release with core AI-powered code assistance functionality
- Command palette with fuzzy search and quick actions
- Multi-provider LLM support (Anthropic Claude, OpenAI GPT)
- Plugin system with sandboxed execution
- Vector-based code indexing and retrieval
- Terminal integration with safety guards
- Git integration for repository management
- Context-aware prompt building
- Monaco editor integration
- Theme system with dark/light mode support

[Unreleased]: https://github.com/yourusername/yourrepo/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/yourusername/yourrepo/releases/tag/v1.0.0