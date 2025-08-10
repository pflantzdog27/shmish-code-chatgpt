# Deployment Guide

This document describes how to deploy the shmish-code-chatgpt application to various environments.

## Prerequisites

- Docker and Docker Compose
- Node.js 18+
- Git
- kubectl (for Kubernetes deployments)
- Helm (optional, for Helm deployments)

## Quick Setup

```bash
# Clone and setup development environment
git clone <your-repo-url>
cd shmish-code-chatgpt
bash scripts/dev-setup.sh
```

## Development Deployment

### Using Docker Compose (Recommended)

```bash
# Start all services
npm run docker:dev

# Start with specific profiles
docker-compose --profile with-vector-db --profile with-storage up

# View logs
docker-compose logs -f app

# Stop services
docker-compose down
```

### Using Node.js directly

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# The app will be available at http://localhost:3000
```

## Production Deployment

### Using Docker

```bash
# Build production image
npm run docker:build:prod

# Run production container
docker run -p 3000:3000 \
  -e NODE_ENV=production \
  -e ANTHROPIC_API_KEY=your-key \
  shmish-code-chatgpt:latest
```

### Using Docker Compose

```bash
# Start production stack
npm run docker:prod

# Or manually
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

### Environment Variables

Create a `.env.production` file:

```env
NODE_ENV=production
PORT=3000

# API Keys
ANTHROPIC_API_KEY=your-anthropic-api-key
OPENAI_API_KEY=your-openai-api-key

# Database
POSTGRES_DB=shmish_code_prod
POSTGRES_USER=prod_user
POSTGRES_PASSWORD=secure-password

# Redis
REDIS_PASSWORD=secure-redis-password

# Security
SESSION_SECRET=your-long-random-session-secret
JWT_SECRET=your-long-random-jwt-secret

# SSL (if using HTTPS)
SSL_CERT_PATH=/etc/ssl/cert.pem
SSL_KEY_PATH=/etc/ssl/key.pem

# Server configuration
SERVER_NAME=yourdomain.com
```

## Kubernetes Deployment

### Using kubectl

```bash
# Deploy to staging
npm run deploy:staging

# Deploy to production
npm run deploy:production

# Deploy specific version
bash scripts/deploy.sh production --tag v1.2.0

# Rollback deployment
bash scripts/deploy.sh production --rollback
```

### Using Helm (if available)

```bash
# Install with Helm
helm install shmish-code-chatgpt ./helm/shmish-code-chatgpt \
  --namespace production \
  --create-namespace \
  --set image.tag=v1.0.0 \
  --set environment=production

# Upgrade
helm upgrade shmish-code-chatgpt ./helm/shmish-code-chatgpt \
  --namespace production \
  --set image.tag=v1.1.0
```

## CI/CD Pipeline

The project includes a GitHub Actions workflow that automatically:

1. **On Pull Requests:**
   - Runs tests and linting
   - Performs security scanning
   - Builds Docker image (without pushing)

2. **On Push to `develop`:**
   - Builds and pushes Docker image
   - Deploys to staging environment
   - Runs smoke tests

3. **On Tag Push (`v*`):**
   - Builds and pushes Docker image with version tag
   - Deploys to production environment
   - Creates GitHub release
   - Sends notifications

### Setting up CI/CD

1. **GitHub Secrets:**
   ```
   GITHUB_TOKEN          # Automatically provided
   ANTHROPIC_API_KEY     # Your Anthropic API key
   OPENAI_API_KEY        # Your OpenAI API key
   SLACK_WEBHOOK         # Slack notifications (optional)
   CODECOV_TOKEN         # Code coverage (optional)
   SNYK_TOKEN           # Security scanning (optional)
   ```

2. **Container Registry:**
   The workflow uses GitHub Container Registry (ghcr.io) by default.

3. **Deployment Configuration:**
   Update the deployment scripts with your actual infrastructure details.

## Version Management

### Bumping Versions

```bash
# Patch version (1.0.0 -> 1.0.1)
npm run version:patch

# Minor version (1.0.0 -> 1.1.0)
npm run version:minor

# Major version (1.0.0 -> 2.0.0)
npm run version:major

# Pre-release version (1.0.0 -> 1.0.1-beta.0)
npm run version:prerelease
```

### Generating Changelogs

```bash
# Generate changelog for all changes since last tag
npm run changelog

# Preview changelog without writing
npm run changelog:preview

# Generate changelog from specific tag
node scripts/generate-changelog.js --from v1.0.0
```

## Health Checks and Monitoring

### Health Check Endpoint

The application exposes a health check endpoint at `/health`:

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "version": "1.0.0",
  "services": {
    "database": "connected",
    "redis": "connected"
  }
}
```

### Monitoring Stack (Optional)

Enable monitoring with Docker Compose:

```bash
# Start with monitoring
docker-compose -f docker-compose.yml -f docker-compose.prod.yml --profile monitoring up -d

# Access dashboards
open http://localhost:3001  # Grafana
open http://localhost:9090  # Prometheus
```

### Log Aggregation (Optional)

Enable logging with Docker Compose:

```bash
# Start with logging
docker-compose -f docker-compose.yml -f docker-compose.prod.yml --profile logging up -d

# Access logs
open http://localhost:3100  # Loki
```

## Troubleshooting

### Common Issues

1. **Port conflicts:**
   ```bash
   # Check what's using port 3000
   lsof -i :3000
   
   # Use different port
   PORT=3001 npm start
   ```

2. **Docker build issues:**
   ```bash
   # Clear Docker cache
   docker system prune -a
   
   # Rebuild without cache
   docker build --no-cache -t shmish-code-chatgpt .
   ```

3. **Permission issues:**
   ```bash
   # Fix script permissions
   chmod +x scripts/*.sh
   
   # Fix Docker socket permissions
   sudo chmod 666 /var/run/docker.sock
   ```

### Debugging

1. **View application logs:**
   ```bash
   # Docker logs
   docker logs -f container-name
   
   # Kubernetes logs
   kubectl logs -f deployment/shmish-code-chatgpt -n production
   ```

2. **Debug mode:**
   ```bash
   # Start in debug mode
   NODE_ENV=development LOG_LEVEL=debug npm start
   ```

3. **Health check debugging:**
   ```bash
   # Check all endpoints
   curl -v http://localhost:3000/health
   curl -v http://localhost:3000/api/status
   ```

## Security Considerations

1. **Environment Variables:**
   - Never commit secrets to version control
   - Use secret management systems in production
   - Rotate API keys regularly

2. **Network Security:**
   - Use HTTPS in production
   - Configure firewalls appropriately
   - Limit database access

3. **Container Security:**
   - Run containers as non-root user
   - Scan images for vulnerabilities
   - Keep base images updated

4. **Access Control:**
   - Implement proper authentication
   - Use RBAC for Kubernetes deployments
   - Monitor access logs

## Backup and Recovery

1. **Database Backups:**
   ```bash
   # Create backup
   docker exec postgres pg_dump -U user database > backup.sql
   
   # Restore backup
   docker exec -i postgres psql -U user database < backup.sql
   ```

2. **Configuration Backups:**
   - Version control all configuration files
   - Backup environment variables securely
   - Document all manual configuration steps

## Performance Tuning

1. **Docker Optimization:**
   - Use multi-stage builds
   - Minimize layer count
   - Use appropriate base images

2. **Application Optimization:**
   - Enable gzip compression
   - Use CDN for static assets
   - Implement proper caching

3. **Database Optimization:**
   - Configure connection pooling
   - Set up read replicas
   - Monitor query performance

## Support

For deployment issues:

1. Check the troubleshooting section above
2. Review application logs
3. Check system resources (CPU, memory, disk)
4. Verify network connectivity
5. Validate configuration files

For additional help, create an issue in the repository with:
- Deployment method used
- Error messages and logs
- System information
- Steps to reproduce the issue