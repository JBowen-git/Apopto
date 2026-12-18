provider "aws" {
  region              = var.aws_region
  allowed_account_ids = [var.expected_aws_account_id]

  default_tags {
    tags = local.default_tags
  }
}

data "aws_caller_identity" "current" {}

data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

provider "aws" {
  alias               = "ses"
  region              = var.contact_form_ses_region
  allowed_account_ids = [var.expected_aws_account_id]
}

data "aws_sesv2_email_identity" "contact_form" {
  provider       = aws.ses
  email_identity = var.contact_form_domain
}

data "aws_cloudfront_cache_policy" "caching_disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer_except_host_header" {
  name = "Managed-AllViewerExceptHostHeader"
}
