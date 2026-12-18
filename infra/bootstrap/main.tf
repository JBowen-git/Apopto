locals {
  state_bucket_name = "apopto-terraform-state-${data.aws_caller_identity.current.account_id}"
  oidc_provider_arn = var.github_oidc_provider_arn != null ? var.github_oidc_provider_arn : aws_iam_openid_connect_provider.github[0].arn
}

resource "aws_s3_bucket" "terraform_state" {
  bucket = local.state_bucket_name

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_public_access_block" "terraform_state" {
  bucket                  = aws_s3_bucket.terraform_state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_versioning" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

data "aws_iam_policy_document" "state_bucket" {
  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.terraform_state.arn, "${aws_s3_bucket.terraform_state.arn}/*"]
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

resource "aws_s3_bucket_policy" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  policy = data.aws_iam_policy_document.state_bucket.json
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.github_oidc_provider_arn == null ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_assume_role" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.oidc_provider_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${var.github_repository}:ref:refs/heads/${var.github_branch}"]
    }
  }
}

resource "aws_iam_role" "github_actions" {
  name                 = "apopto-github-actions-terraform"
  description          = "Deploy the Apopto website and its SES contact endpoint from GitHub Actions."
  assume_role_policy   = data.aws_iam_policy_document.github_assume_role.json
  max_session_duration = 3600
}

data "aws_iam_policy_document" "website_deploy" {
  statement {
    sid       = "ReadAccountAndBucketList"
    actions   = ["sts:GetCallerIdentity", "s3:ListAllMyBuckets"]
    resources = ["*"]
  }
  statement {
    sid     = "ManageWebsiteBuckets"
    actions = ["s3:*"]
    resources = [
      "arn:aws:s3:::apopto-staging-${var.expected_aws_account_id}-website",
      "arn:aws:s3:::apopto-staging-${var.expected_aws_account_id}-website/*",
      "arn:aws:s3:::apopto-production-${var.expected_aws_account_id}-website",
      "arn:aws:s3:::apopto-production-${var.expected_aws_account_id}-website/*",
    ]
  }
  statement {
    sid       = "ReadStateBucket"
    actions   = ["s3:ListBucket", "s3:GetBucketLocation"]
    resources = [aws_s3_bucket.terraform_state.arn]
  }
  statement {
    sid       = "ReadWriteAppStateAndLocks"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.terraform_state.arn}/app/*"]
  }
  statement {
    sid       = "ManageCloudFront"
    actions   = ["cloudfront:*"]
    resources = ["*"]
  }
  statement {
    sid       = "ReadExistingCertificate"
    actions   = ["acm:DescribeCertificate", "acm:ListCertificates"]
    resources = ["*"]
  }
  statement {
    sid       = "ManageContactFunctions"
    actions   = ["lambda:*"]
    resources = [for environment in ["staging", "production"] : "arn:aws:lambda:${var.aws_region}:${var.expected_aws_account_id}:function:apopto-${environment}-contact-form"]
  }
  statement {
    sid = "ManageContactExecutionRoles"
    actions = [
      "iam:CreateRole", "iam:GetRole", "iam:UpdateRole", "iam:UpdateRoleDescription", "iam:UpdateAssumeRolePolicy", "iam:DeleteRole",
      "iam:GetRolePolicy", "iam:PutRolePolicy", "iam:DeleteRolePolicy",
      "iam:ListRolePolicies", "iam:ListAttachedRolePolicies", "iam:ListInstanceProfilesForRole",
      "iam:TagRole", "iam:UntagRole",
    ]
    resources = [for environment in ["staging", "production"] : "arn:aws:iam::${var.expected_aws_account_id}:role/apopto-${environment}-contact-form-role"]
  }
  statement {
    sid       = "PassContactExecutionRolesToLambda"
    actions   = ["iam:PassRole"]
    resources = [for environment in ["staging", "production"] : "arn:aws:iam::${var.expected_aws_account_id}:role/apopto-${environment}-contact-form-role"]
    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["lambda.amazonaws.com"]
    }
  }
  statement {
    sid       = "ManageContactApiGateway"
    actions   = ["apigateway:GET", "apigateway:POST", "apigateway:PUT", "apigateway:PATCH", "apigateway:DELETE", "apigateway:TagResource", "apigateway:UntagResource"]
    resources = ["arn:aws:apigateway:${var.aws_region}::/apis", "arn:aws:apigateway:${var.aws_region}::/apis/*", "arn:aws:apigateway:${var.aws_region}::/tags/*"]
  }
  statement {
    sid = "ManageContactLogGroups"
    actions = [
      "logs:CreateLogGroup", "logs:DeleteLogGroup", "logs:PutRetentionPolicy", "logs:DeleteRetentionPolicy",
      "logs:ListTagsLogGroup", "logs:ListTagsForResource", "logs:TagResource", "logs:UntagResource",
    ]
    resources = flatten([for environment in ["staging", "production"] : [
      "arn:aws:logs:${var.aws_region}:${var.expected_aws_account_id}:log-group:/aws/lambda/apopto-${environment}-contact-form",
      "arn:aws:logs:${var.aws_region}:${var.expected_aws_account_id}:log-group:/aws/lambda/apopto-${environment}-contact-form:*",
    ]])
  }
  statement {
    sid       = "DescribeContactLogs"
    actions   = ["logs:DescribeLogGroups"]
    resources = ["*"]
  }
  statement {
    sid       = "ReadExistingContactIdentity"
    actions   = ["ses:GetEmailIdentity", "ses:ListTagsForResource"]
    resources = ["arn:aws:ses:us-east-1:${var.expected_aws_account_id}:identity/apopto.net"]
  }
}

resource "aws_iam_role_policy" "website_deploy" {
  name   = "apopto-static-website-deploy"
  role   = aws_iam_role.github_actions.id
  policy = data.aws_iam_policy_document.website_deploy.json
}
