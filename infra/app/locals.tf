locals {
  resource_prefix     = "${var.client_slug}-${var.deployment_environment}"
  website_bucket_name = "${local.resource_prefix}-${data.aws_caller_identity.current.account_id}-website"
  website_origin_id   = "${local.resource_prefix}-website-s3"

  default_tags = merge(
    {
      Client      = var.client_slug
      Environment = var.deployment_environment
      ManagedBy   = "Terraform"
    },
    var.tags,
  )

  site_asset_directory = "${path.module}/${var.site_asset_root}"
  site_asset_files = (
    can(fileset(local.site_asset_directory, "**"))
    ? fileset(local.site_asset_directory, "**")
    : toset([])
  )

  site_content_types = {
    avif        = "image/avif"
    css         = "text/css"
    gif         = "image/gif"
    html        = "text/html"
    ico         = "image/x-icon"
    jpeg        = "image/jpeg"
    jpg         = "image/jpeg"
    js          = "text/javascript"
    json        = "application/json"
    map         = "application/json"
    mjs         = "text/javascript"
    png         = "image/png"
    svg         = "image/svg+xml"
    txt         = "text/plain"
    wasm        = "application/wasm"
    webmanifest = "application/manifest+json"
    webp        = "image/webp"
    woff        = "font/woff"
    woff2       = "font/woff2"
    xml         = "application/xml"
  }
}
