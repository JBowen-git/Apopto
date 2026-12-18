variable "client_slug" {
  description = "Lowercase, DNS-safe client identifier used for resource names."
  type        = string
  default     = "apopto"

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,34}[a-z0-9]$", var.client_slug))
    error_message = "client_slug must be 3-36 characters, lowercase, and contain only letters, numbers, and hyphens."
  }
}

variable "deployment_environment" {
  description = "Deployment environment managed by this state."
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "production"], var.deployment_environment)
    error_message = "deployment_environment must be either staging or production."
  }
}

variable "aws_region" {
  description = "AWS region for the S3 bucket and regional resources."
  type        = string
  default     = "us-east-2"
}

variable "expected_aws_account_id" {
  description = "AWS account that this stack is allowed to modify."
  type        = string
  default     = "543035741420"

  validation {
    condition     = can(regex("^[0-9]{12}$", var.expected_aws_account_id))
    error_message = "expected_aws_account_id must be a 12-digit AWS account ID."
  }
}

variable "site_asset_root" {
  description = "Directory under this Terraform root containing frontend assets to upload."
  type        = string
  default     = ".artifacts/site"
}

variable "enable_cloudfront_response_headers_policy" {
  description = "Attach custom response security headers. Leave disabled for CloudFront free or flat-rate plans."
  type        = bool
  default     = false
}

variable "cloudfront_aliases" {
  description = "Custom domain aliases served by this environment's CloudFront distribution."
  type        = list(string)
  default     = []
}

variable "cloudfront_acm_certificate_arn" {
  description = "us-east-1 ACM certificate for cloudfront_aliases, or null when no aliases are configured."
  type        = string
  default     = null
}

variable "contact_form_ses_region" {
  description = "Region containing the existing verified SES identities; identities are preserved outside this stack."
  type        = string
  default     = "us-east-1"
}

variable "contact_form_domain" {
  description = "Existing SES domain identity used to send contact notifications."
  type        = string
  default     = "apopto.net"
}

variable "contact_form_sender_email" {
  description = "Verified sender address for contact notifications."
  type        = string
  default     = "Jake@apopto.net"

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.contact_form_sender_email))
    error_message = "contact_form_sender_email must be a valid email address."
  }
}

variable "contact_form_recipient_email" {
  description = "Fixed internal recipient; visitors cannot choose the destination."
  type        = string
  default     = "Jake@apopto.net"

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.contact_form_recipient_email))
    error_message = "contact_form_recipient_email must be a valid email address."
  }
}

variable "tags" {
  description = "Additional tags applied to app resources."
  type        = map(string)
  default     = {}
}
