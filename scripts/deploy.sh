#!/bin/bash

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Configuration
REGISTRY="ghcr.io"
IMAGE_NAME="yourusername/shmish-code-chatgpt"
DEFAULT_ENV="staging"

show_usage() {
    cat << EOF
Usage: $0 [OPTIONS] [ENVIRONMENT]

Environments:
  staging     Deploy to staging environment
  production  Deploy to production environment

Options:
  -h, --help          Show this help message
  -t, --tag <tag>     Specify image tag to deploy (default: latest)
  -f, --force         Force deployment without confirmation
  --dry-run          Show what would be deployed without executing
  --rollback         Rollback to previous version
  --health-check     Run health checks after deployment

Examples:
  $0 staging                    # Deploy latest to staging
  $0 production --tag v1.2.0    # Deploy specific version to production
  $0 staging --rollback         # Rollback staging to previous version
  $0 production --dry-run       # Preview production deployment
EOF
}

parse_args() {
    ENVIRONMENT="$DEFAULT_ENV"
    TAG="latest"
    FORCE=false
    DRY_RUN=false
    ROLLBACK=false
    HEALTH_CHECK=true

    while [[ $# -gt 0 ]]; do
        case $1 in
            -h|--help)
                show_usage
                exit 0
                ;;
            -t|--tag)
                TAG="$2"
                shift 2
                ;;
            -f|--force)
                FORCE=true
                shift
                ;;
            --dry-run)
                DRY_RUN=true
                shift
                ;;
            --rollback)
                ROLLBACK=true
                shift
                ;;
            --health-check)
                HEALTH_CHECK=true
                shift
                ;;
            --no-health-check)
                HEALTH_CHECK=false
                shift
                ;;
            staging|production)
                ENVIRONMENT="$1"
                shift
                ;;
            *)
                log_error "Unknown option: $1"
                show_usage
                exit 1
                ;;
        esac
    done
}

check_requirements() {
    local missing_tools=()
    
    # Check for required tools
    command -v docker >/dev/null 2>&1 || missing_tools+=("docker")
    command -v kubectl >/dev/null 2>&1 || missing_tools+=("kubectl")
    command -v helm >/dev/null 2>&1 || missing_tools+=("helm")
    
    if [ ${#missing_tools[@]} -ne 0 ]; then
        log_error "Missing required tools: ${missing_tools[*]}"
        log_info "Please install the missing tools and try again"
        exit 1
    fi
    
    # Check kubectl context
    local current_context=$(kubectl config current-context 2>/dev/null || echo "none")
    log_info "Current kubectl context: $current_context"
    
    # Verify context matches environment
    case $ENVIRONMENT in
        staging)
            if [[ "$current_context" != *"staging"* ]]; then
                log_warning "kubectl context might not match staging environment"
            fi
            ;;
        production)
            if [[ "$current_context" != *"prod"* ]] && [[ "$current_context" != *"production"* ]]; then
                log_warning "kubectl context might not match production environment"
            fi
            ;;
    esac
}

get_current_version() {
    kubectl get deployment shmish-code-chatgpt -n "$ENVIRONMENT" -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null | sed 's/.*://' || echo "none"
}

confirm_deployment() {
    if [[ "$FORCE" == true ]] || [[ "$DRY_RUN" == true ]]; then
        return 0
    fi
    
    log_info "Deployment Summary:"
    echo "  Environment: $ENVIRONMENT"
    echo "  Image: $REGISTRY/$IMAGE_NAME:$TAG"
    echo "  Current version: $(get_current_version)"
    echo "  Target version: $TAG"
    echo ""
    
    read -p "Do you want to proceed with this deployment? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        log_info "Deployment cancelled"
        exit 0
    fi
}

check_image_exists() {
    log_info "Checking if image exists: $REGISTRY/$IMAGE_NAME:$TAG"
    
    if ! docker manifest inspect "$REGISTRY/$IMAGE_NAME:$TAG" >/dev/null 2>&1; then
        log_error "Image $REGISTRY/$IMAGE_NAME:$TAG does not exist in registry"
        log_info "Available tags:"
        # This would need to be adapted based on your registry
        docker run --rm gcr.io/go-containerregistry/crane:latest ls "$REGISTRY/$IMAGE_NAME" | head -10 || true
        exit 1
    fi
    
    log_success "Image found in registry"
}

perform_rollback() {
    log_info "Performing rollback for $ENVIRONMENT"
    
    if [[ "$DRY_RUN" == true ]]; then
        log_info "DRY RUN: Would rollback deployment in $ENVIRONMENT"
        return 0
    fi
    
    kubectl rollout undo deployment/shmish-code-chatgpt -n "$ENVIRONMENT"
    kubectl rollout status deployment/shmish-code-chatgpt -n "$ENVIRONMENT" --timeout=300s
    
    log_success "Rollback completed"
}

deploy_to_kubernetes() {
    local image="$REGISTRY/$IMAGE_NAME:$TAG"
    
    log_info "Deploying $image to $ENVIRONMENT"
    
    if [[ "$DRY_RUN" == true ]]; then
        log_info "DRY RUN: Would deploy the following:"
        echo "  kubectl set image deployment/shmish-code-chatgpt app=$image -n $ENVIRONMENT"
        return 0
    fi
    
    # Update deployment image
    kubectl set image deployment/shmish-code-chatgpt app="$image" -n "$ENVIRONMENT"
    
    # Wait for rollout to complete
    log_info "Waiting for deployment to complete..."
    kubectl rollout status deployment/shmish-code-chatgpt -n "$ENVIRONMENT" --timeout=600s
    
    log_success "Deployment completed"
}

deploy_with_helm() {
    local image="$REGISTRY/$IMAGE_NAME:$TAG"
    
    log_info "Deploying with Helm to $ENVIRONMENT"
    
    if [[ "$DRY_RUN" == true ]]; then
        log_info "DRY RUN: Would run helm upgrade with:"
        echo "  helm upgrade shmish-code-chatgpt ./helm/shmish-code-chatgpt \\"
        echo "    --namespace $ENVIRONMENT \\"
        echo "    --set image.repository=$REGISTRY/$IMAGE_NAME \\"
        echo "    --set image.tag=$TAG \\"
        echo "    --set environment=$ENVIRONMENT"
        return 0
    fi
    
    # Deploy with Helm
    helm upgrade shmish-code-chatgpt ./helm/shmish-code-chatgpt \
        --namespace "$ENVIRONMENT" \
        --create-namespace \
        --install \
        --set image.repository="$REGISTRY/$IMAGE_NAME" \
        --set image.tag="$TAG" \
        --set environment="$ENVIRONMENT" \
        --wait --timeout=10m
    
    log_success "Helm deployment completed"
}

run_health_checks() {
    if [[ "$HEALTH_CHECK" != true ]] || [[ "$DRY_RUN" == true ]]; then
        return 0
    fi
    
    log_info "Running health checks..."
    
    # Get service URL
    local service_url
    case $ENVIRONMENT in
        staging)
            service_url="https://staging.yourdomain.com"
            ;;
        production)
            service_url="https://yourdomain.com"
            ;;
        *)
            log_warning "Unknown environment for health checks: $ENVIRONMENT"
            return 0
            ;;
    esac
    
    # Wait for pods to be ready
    kubectl wait --for=condition=ready pod -l app=shmish-code-chatgpt -n "$ENVIRONMENT" --timeout=300s
    
    # Run health check
    log_info "Checking health endpoint: $service_url/health"
    
    local max_attempts=10
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -f --max-time 10 "$service_url/health" >/dev/null 2>&1; then
            log_success "Health check passed"
            return 0
        fi
        
        log_info "Health check attempt $attempt/$max_attempts failed, retrying in 10s..."
        sleep 10
        ((attempt++))
    done
    
    log_error "Health checks failed after $max_attempts attempts"
    
    # Show recent logs for debugging
    log_info "Recent application logs:"
    kubectl logs deployment/shmish-code-chatgpt -n "$ENVIRONMENT" --tail=50
    
    return 1
}

send_notification() {
    local status="$1"
    local message="$2"
    
    # Send Slack notification if webhook is configured
    if [[ -n "$SLACK_WEBHOOK_URL" ]]; then
        local color
        case $status in
            success) color="good" ;;
            failure) color="danger" ;;
            *) color="warning" ;;
        esac
        
        curl -X POST -H 'Content-type: application/json' \
            --data "{\"attachments\":[{\"color\":\"$color\",\"text\":\"$message\"}]}" \
            "$SLACK_WEBHOOK_URL" || true
    fi
}

cleanup_on_failure() {
    log_error "Deployment failed, running cleanup..."
    
    if [[ "$ROLLBACK_ON_FAILURE" == true ]] && [[ "$ROLLBACK" != true ]]; then
        log_info "Performing automatic rollback..."
        perform_rollback
    fi
    
    send_notification "failure" "❌ Deployment to $ENVIRONMENT failed for $IMAGE_NAME:$TAG"
}

main() {
    parse_args "$@"
    
    log_info "Starting deployment process..."
    log_info "Environment: $ENVIRONMENT"
    log_info "Image tag: $TAG"
    
    # Set up error handling
    trap cleanup_on_failure ERR
    
    # Perform pre-deployment checks
    check_requirements
    
    if [[ "$ROLLBACK" == true ]]; then
        perform_rollback
        exit 0
    fi
    
    check_image_exists
    confirm_deployment
    
    # Deploy using Helm if chart exists, otherwise use kubectl
    if [[ -d "./helm/shmish-code-chatgpt" ]]; then
        deploy_with_helm
    else
        deploy_to_kubernetes
    fi
    
    # Run health checks
    if ! run_health_checks; then
        log_error "Health checks failed"
        exit 1
    fi
    
    # Success notification
    local version_info="$(get_current_version)"
    send_notification "success" "✅ Successfully deployed $IMAGE_NAME:$TAG to $ENVIRONMENT"
    
    log_success "Deployment completed successfully!"
    log_info "Current version: $version_info"
    
    # Show useful commands
    echo ""
    log_info "Useful commands:"
    echo "  View pods: kubectl get pods -n $ENVIRONMENT"
    echo "  View logs: kubectl logs -f deployment/shmish-code-chatgpt -n $ENVIRONMENT"
    echo "  Rollback: $0 $ENVIRONMENT --rollback"
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    main "$@"
fi