provider "aws" {
  region              = var.aws_region
  allowed_account_ids = [var.expected_aws_account_id]

  default_tags {
    tags = {
      Client    = "apopto"
      ManagedBy = "Terraform"
      Layer     = "Bootstrap"
    }
  }
}

data "aws_caller_identity" "current" {}
