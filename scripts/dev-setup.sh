#!/bin/bash

set -e

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Setting up development environment...${NC}"

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo -e "${YELLOW}⚠️  Docker not found. Please install Docker first.${NC}"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo -e "${YELLOW}⚠️  Docker Compose not found. Please install Docker Compose first.${NC}"
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}⚠️  Node.js not found. Please install Node.js 18+ first.${NC}"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node --version | cut -d 'v' -f 2 | cut -d '.' -f 1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo -e "${YELLOW}⚠️  Node.js version $NODE_VERSION found. Please upgrade to Node.js 18+.${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Prerequisites check passed${NC}"

# Install dependencies
echo -e "${BLUE}📦 Installing dependencies...${NC}"
npm install

# Set up git hooks
echo -e "${BLUE}🔧 Setting up git hooks...${NC}"
npx husky install

# Create .env file if it doesn't exist
if [ ! -f ".env" ]; then
    echo -e "${BLUE}📝 Creating .env file...${NC}"
    cat > .env << EOF
# Development environment variables
NODE_ENV=development

# LLM Provider API Keys (add your keys)
ANTHROPIC_API_KEY=your-anthropic-key-here
OPENAI_API_KEY=your-openai-key-here

# Database Configuration
POSTGRES_DB=shmish_code_dev
POSTGRES_USER=dev_user
POSTGRES_PASSWORD=dev_password

# Redis Configuration
REDIS_PASSWORD=dev_redis_password

# Application Configuration
PORT=3000
APP_NAME=shmish-code-chatgpt
LOG_LEVEL=debug

# Security
SESSION_SECRET=your-session-secret-here
JWT_SECRET=your-jwt-secret-here

# Development flags
ENABLE_HOT_RELOAD=true
ENABLE_DEBUG_LOGS=true
EOF
    echo -e "${YELLOW}⚠️  Please update .env file with your API keys and secrets${NC}"
fi

# Run type checking
echo -e "${BLUE}🔍 Running type checks...${NC}"
npm run typecheck

# Create directories
echo -e "${BLUE}📁 Creating necessary directories...${NC}"
mkdir -p logs
mkdir -p ssl
mkdir -p data

echo -e "${GREEN}✅ Development environment setup complete!${NC}"
echo ""
echo -e "${BLUE}🎯 Next steps:${NC}"
echo "  1. Update .env file with your API keys"
echo "  2. Start development servers:"
echo "     npm run docker:dev    # Start with Docker Compose"
echo "     npm run dev           # Start Node.js development server"
echo "  3. Open http://localhost:8080 (Docker) or http://localhost:3000 (Node.js)"
echo ""
echo -e "${BLUE}📚 Useful commands:${NC}"
echo "  npm run build         # Build for production"
echo "  npm run test          # Run tests"
echo "  npm run lint          # Check code quality"
echo "  npm run version:patch # Bump patch version"
echo "  npm run changelog     # Generate changelog"