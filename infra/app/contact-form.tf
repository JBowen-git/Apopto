locals {
  contact_api_origin_id = "${local.resource_prefix}-contact-api"
  contact_function_name = "${local.resource_prefix}-contact-form"
}

data "archive_file" "contact_form" {
  type        = "zip"
  source_file = "${path.module}/functions/contact-form.mjs"
  output_path = "${path.module}/.terraform/contact-form.zip"
}

resource "random_password" "contact_origin" {
  length  = 48
  special = false
}

data "aws_iam_policy_document" "contact_lambda_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "contact_form" {
  name               = "${local.contact_function_name}-role"
  description        = "Runs the ${local.resource_prefix} website contact form."
  assume_role_policy = data.aws_iam_policy_document.contact_lambda_assume_role.json
}

resource "aws_cloudwatch_log_group" "contact_form" {
  name              = "/aws/lambda/${local.contact_function_name}"
  retention_in_days = 30
}

data "aws_iam_policy_document" "contact_form" {
  statement {
    sid    = "WriteFunctionLogs"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = ["${aws_cloudwatch_log_group.contact_form.arn}:*"]
  }

  statement {
    sid       = "SendOnlyContactNotifications"
    effect    = "Allow"
    actions   = ["ses:SendEmail"]
    resources = [data.aws_sesv2_email_identity.contact_form.arn]

    condition {
      test     = "StringEquals"
      variable = "ses:FromAddress"
      values   = [var.contact_form_sender_email]
    }

    condition {
      test     = "ForAllValues:StringEquals"
      variable = "ses:Recipients"
      values   = [var.contact_form_recipient_email]
    }
  }
}

resource "aws_iam_role_policy" "contact_form" {
  name   = "${local.contact_function_name}-policy"
  role   = aws_iam_role.contact_form.id
  policy = data.aws_iam_policy_document.contact_form.json
}

resource "aws_lambda_function" "contact_form" {
  function_name = local.contact_function_name
  description   = "Validates website inquiries and sends one internal SES notification."
  role          = aws_iam_role.contact_form.arn
  runtime       = "nodejs22.x"
  handler       = "contact-form.handler"
  architectures = ["arm64"]
  memory_size   = 128
  timeout       = 25

  filename         = data.archive_file.contact_form.output_path
  source_code_hash = data.archive_file.contact_form.output_base64sha256

  environment {
    variables = {
      CONTACT_RECIPIENT_EMAIL = var.contact_form_recipient_email
      CONTACT_SENDER_EMAIL    = var.contact_form_sender_email
      DEPLOYMENT_ENVIRONMENT  = var.deployment_environment
      ORIGIN_SECRET_SHA256    = sha256(random_password.contact_origin.result)
      CONTACT_SES_REGION      = var.contact_form_ses_region
    }
  }

  lifecycle {
    precondition {
      condition     = endswith(lower(var.contact_form_sender_email), "@${var.contact_form_domain}")
      error_message = "contact_form_sender_email must belong to contact_form_domain."
    }

    precondition {
      condition     = data.aws_sesv2_email_identity.contact_form.verified_for_sending_status
      error_message = "The configured SES contact_form_domain must be verified for sending."
    }
  }

  depends_on = [
    aws_cloudwatch_log_group.contact_form,
    aws_iam_role_policy.contact_form,
  ]
}

resource "aws_apigatewayv2_api" "contact_form" {
  name          = "${local.resource_prefix}-contact-form"
  description   = "Same-origin API for website contact submissions."
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "contact_form" {
  api_id                 = aws_apigatewayv2_api.contact_form.id
  integration_type       = "AWS_PROXY"
  integration_method     = "POST"
  integration_uri        = aws_lambda_function.contact_form.invoke_arn
  payload_format_version = "2.0"
  timeout_milliseconds   = 28000
}

resource "aws_apigatewayv2_route" "contact_form" {
  api_id    = aws_apigatewayv2_api.contact_form.id
  route_key = "POST /api/contact"
  target    = "integrations/${aws_apigatewayv2_integration.contact_form.id}"
}

resource "aws_apigatewayv2_stage" "contact_form" {
  api_id      = aws_apigatewayv2_api.contact_form.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    detailed_metrics_enabled = true
    throttling_burst_limit   = 2
    throttling_rate_limit    = 1
  }
}

resource "aws_lambda_permission" "contact_form_api" {
  statement_id  = "AllowContactApiInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.contact_form.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.contact_form.execution_arn}/*/POST/api/contact"
}
