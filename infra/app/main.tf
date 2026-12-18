data "aws_iam_policy_document" "website_bucket" {
  policy_id = "PolicyForCloudFrontPrivateContent"

  statement {
    sid    = "AllowOnlyThisCloudFrontDistribution"
    effect = "Allow"

    actions = ["s3:GetObject"]

    resources = ["${aws_s3_bucket.website.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = ["arn:aws:cloudfront::${data.aws_caller_identity.current.account_id}:distribution/${aws_cloudfront_distribution.website.id}"]
    }
  }

  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]

    resources = [
      aws_s3_bucket.website.arn,
      "${aws_s3_bucket.website.arn}/*",
    ]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket" "website" {
  bucket = local.website_bucket_name

  lifecycle {
    precondition {
      condition     = contains(local.site_asset_files, "index.html") && contains(local.site_asset_files, "404.html")
      error_message = "Run npm run build and npm run stage:site before planning or deploying."
    }
  }

  tags = {
    Name = local.website_bucket_name
  }
}

resource "aws_s3_bucket_public_access_block" "website" {
  bucket = aws_s3_bucket.website.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "website" {
  bucket = aws_s3_bucket.website.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "website" {
  bucket = aws_s3_bucket.website.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "website" {
  bucket = aws_s3_bucket.website.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_object" "site_files" {
  for_each = local.site_asset_files

  bucket = aws_s3_bucket.website.id
  key    = each.value
  source = "${local.site_asset_directory}/${each.value}"
  etag   = filemd5("${local.site_asset_directory}/${each.value}")
  cache_control = endswith(lower(each.value), ".html") ? "no-cache, no-store, must-revalidate" : (
    startswith(each.value, "assets/") || startswith(each.value, "site-assets/")
    ? "public, max-age=31536000, immutable"
    : "public, max-age=300, stale-while-revalidate=3600"
  )
  content_type = lookup(local.site_content_types, lower(element(reverse(split(".", each.value)), 0)), "application/octet-stream")
}

resource "aws_cloudfront_response_headers_policy" "website_security" {
  count = var.enable_cloudfront_response_headers_policy ? 1 : 0

  name    = "${local.resource_prefix}-website-security-headers"
  comment = "Security headers for ${local.resource_prefix} website responses."

  security_headers_config {
    content_security_policy {
      content_security_policy = "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'self' mailto:; upgrade-insecure-requests"
      override                = true
    }

    content_type_options {
      override = true
    }

    frame_options {
      frame_option = "DENY"
      override     = true
    }

    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }

    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      override                   = true
      preload                    = false
    }

    xss_protection {
      mode_block = true
      override   = true
      protection = true
    }
  }
}

resource "aws_cloudfront_origin_access_control" "website" {
  name                              = "${local.resource_prefix}-website-oac"
  description                       = "Origin access control for ${local.resource_prefix} website bucket."
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "rewrite_clean_urls" {
  name    = "${local.resource_prefix}-rewrite-clean-urls"
  runtime = "cloudfront-js-2.0"
  comment = "Resolve clean marketing URLs to their prerendered HTML objects."
  publish = true
  code    = file("${path.module}/functions/rewrite-clean-urls.js")
}

resource "aws_cloudfront_distribution" "website" {
  enabled             = true
  is_ipv6_enabled     = true
  wait_for_deployment = false
  comment             = "CloudFront distribution serving ${local.resource_prefix} frontend."
  default_root_object = "index.html"
  http_version        = "http2"
  aliases             = var.cloudfront_aliases

  origin {
    origin_id                = local.website_origin_id
    domain_name              = aws_s3_bucket.website.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.website.id
  }

  origin {
    origin_id   = local.contact_api_origin_id
    domain_name = trimprefix(aws_apigatewayv2_api.contact_form.api_endpoint, "https://")

    custom_header {
      name  = "X-Contact-Origin-Verify"
      value = random_password.contact_origin.result
    }

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  ordered_cache_behavior {
    path_pattern             = "/api/contact"
    target_origin_id         = local.contact_api_origin_id
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.caching_disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer_except_host_header.id
    compress                 = true
  }

  default_cache_behavior {
    target_origin_id           = local.website_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    compress                   = true
    response_headers_policy_id = var.enable_cloudfront_response_headers_policy ? aws_cloudfront_response_headers_policy.website_security[0].id : null

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.rewrite_clean_urls.arn
    }
  }

  custom_error_response {
    error_caching_min_ttl = 0
    error_code            = 403
    response_code         = 404
    response_page_path    = "/404.html"
  }

  custom_error_response {
    error_caching_min_ttl = 0
    error_code            = 404
    response_code         = 404
    response_page_path    = "/404.html"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = var.cloudfront_acm_certificate_arn == null
    acm_certificate_arn            = var.cloudfront_acm_certificate_arn
    minimum_protocol_version       = var.cloudfront_acm_certificate_arn == null ? "TLSv1" : "TLSv1.2_2021"
    ssl_support_method             = var.cloudfront_acm_certificate_arn == null ? null : "sni-only"
  }

  lifecycle {
    precondition {
      condition     = (length(var.cloudfront_aliases) == 0) == (var.cloudfront_acm_certificate_arn == null)
      error_message = "cloudfront_aliases and cloudfront_acm_certificate_arn must be configured together."
    }

    # CloudFront flat-rate plans are selected manually outside Terraform.
    # The plan can alter the price class and requires a plan-managed Web ACL.
    # Preserve both changes during all subsequent Terraform deployments.
    ignore_changes = [
      price_class,
      web_acl_id,
    ]
  }

  tags = {
    Name = "${local.resource_prefix}-cloudfront"
  }
}

resource "aws_s3_bucket_policy" "website" {
  bucket = aws_s3_bucket.website.id
  policy = data.aws_iam_policy_document.website_bucket.json
}
