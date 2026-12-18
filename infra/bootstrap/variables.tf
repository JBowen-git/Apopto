variable "aws_region" {
  description = "Region for the Terraform state bucket."
  type        = string
  default     = "us-east-2"
}

variable "expected_aws_account_id" {
  description = "Only this AWS account can be modified."
  type        = string
  default     = "543035741420"
}

variable "github_repository" {
  description = "Repository allowed to deploy through GitHub OIDC."
  type        = string
  default     = "JBowen-git/Apopto"
}

variable "github_branch" {
  description = "Only this branch can assume the deployment role."
  type        = string
  default     = "main"
}

variable "github_oidc_provider_arn" {
  description = "Existing account-wide GitHub OIDC provider, or null to create one."
  type        = string
  default     = null
}
