output "terraform_state_bucket" {
  description = "Private, versioned S3 bucket for Terraform state."
  value       = aws_s3_bucket.terraform_state.bucket
}

output "github_actions_role_arn" {
  description = "GitHub OIDC deployment role; no stored AWS keys are required."
  value       = aws_iam_role.github_actions.arn
}
