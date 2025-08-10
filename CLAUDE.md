# Claude Code Configuration

This file contains configuration and context for Claude Code to help with development tasks.

## Project Overview

This is a TypeScript-based project with multiple packages for AI-powered code assistance and chat functionality.

## Key Commands

- `npm install` - Install dependencies
- `npm run build` - Build the project
- `npm run test` - Run tests
- `npm run lint` - Run linting
- `npm run typecheck` - Run TypeScript type checking

## Project Structure

- `/packages/` - Core packages for different functionality
  - `/agent/indexer/` - Code indexing and vector search
  - `/core/llm/` - LLM provider abstractions
  - `/core/monaco/` - Monaco editor integration
  - `/core/patch/` - Patch generation and management
  - `/core/rag/` - Retrieval augmented generation
  - `/ui/` - UI components
- `/src/` - Main application source code
  - `/services/` - Core services (chat, git, diff, etc.)
  - `/ui/components/` - React components
  - `/providers/` - LLM provider implementations

## Development Notes

- Uses TypeScript throughout
- Built with React for UI components
- Supports multiple LLM providers (Anthropic, OpenAI)
- Includes vector indexing for code search
- Has Monaco editor integration for code editing