output "deployment_environment" {
  description = "Environment represented by this Terraform state."
  value       = var.deployment_environment
}

output "website_bucket_name" {
  description = "Private S3 website bucket."
  value       = aws_s3_bucket.website.bucket
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID."
  value       = aws_cloudfront_distribution.website.id
}

output "cloudfront_distribution_domain_name" {
  description = "CloudFront distribution domain name."
  value       = aws_cloudfront_distribution.website.domain_name
}

output "contact_form_endpoint" {
  description = "Contact submissions use the website origin; the direct API rejects requests without CloudFront's secret header."
  value       = "https://${aws_cloudfront_distribution.website.domain_name}/api/contact"
}
