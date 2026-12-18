import { createHash, timingSafeEqual } from 'node:crypto'

const MAX_REQUEST_BYTES = 32_768
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^[0-9+().\-\s#xX]{5,30}$/

const responseHeaders = {
  'cache-control': 'no-store',
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
}

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: responseHeaders,
    body: JSON.stringify(payload),
  }
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return ''

  const matchingHeader = Object.entries(headers).find(
    ([headerName]) => headerName.toLowerCase() === name.toLowerCase(),
  )

  return typeof matchingHeader?.[1] === 'string' ? matchingHeader[1] : ''
}

function hasValidOriginSecret(headers, expectedHash) {
  if (!/^[a-f0-9]{64}$/.test(expectedHash)) return false

  const suppliedSecret = getHeader(headers, 'x-contact-origin-verify')
  const suppliedHash = createHash('sha256').update(suppliedSecret).digest()
  const configuredHash = Buffer.from(expectedHash, 'hex')

  return suppliedHash.length === configuredHash.length
    && timingSafeEqual(suppliedHash, configuredHash)
}

function parseBody(event) {
  if (typeof event.body !== 'string' || event.body.length === 0) {
    throw new Error('Missing request body')
  }

  const body = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body

  if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) {
    throw new Error('Request body is too large')
  }

  const contentType = getHeader(event.headers, 'content-type').split(';', 1)[0].trim().toLowerCase()

  if (contentType === 'application/json') {
    const parsedBody = JSON.parse(body)
    if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
      throw new Error('Request body must be an object')
    }
    return parsedBody
  }

  if (contentType === 'application/x-www-form-urlencoded') {
    return Object.fromEntries(new URLSearchParams(body))
  }

  throw new Error('Unsupported content type')
}

function removeControlCharacters(value, preserveFormatting = false) {
  let cleanedValue = ''

  for (const character of value) {
    const codePoint = character.codePointAt(0)
    const isFormatting = preserveFormatting && (character === '\n' || character === '\t')

    if (codePoint === undefined || ((!isFormatting && codePoint < 32) || codePoint === 127)) {
      cleanedValue += preserveFormatting ? '' : ' '
    } else {
      cleanedValue += character
    }
  }

  return cleanedValue
}

function cleanSingleLine(value) {
  return typeof value === 'string'
    ? removeControlCharacters(value).replace(/\s+/g, ' ').trim()
    : ''
}

function cleanMessage(value) {
  return typeof value === 'string'
    ? removeControlCharacters(value.replace(/\r\n?/g, '\n'), true).trim()
    : ''
}

export function validateContactPayload(payload) {
  const contact = {
    name: cleanSingleLine(payload.name),
    email: cleanSingleLine(payload.email).toLowerCase(),
    phone: cleanSingleLine(payload.phone),
    message: cleanMessage(payload.message),
    source: cleanSingleLine(payload.source) || 'Unknown page',
  }

  const isValid = contact.name.length >= 1
    && contact.name.length <= 100
    && contact.email.length <= 254
    && EMAIL_PATTERN.test(contact.email)
    && PHONE_PATTERN.test(contact.phone)
    && contact.message.length >= 1
    && contact.message.length <= 5000
    && contact.source.length <= 200

  return isValid ? contact : null
}

export function buildEmailRequest(contact, configuration) {
  const submittedAt = new Date().toISOString()

  return {
    FromEmailAddress: configuration.senderEmail,
    Destination: {
      ToAddresses: [configuration.recipientEmail],
    },
    ReplyToAddresses: [contact.email],
    Content: {
      Simple: {
        Subject: {
          Charset: 'UTF-8',
          Data: `Website inquiry from ${contact.name}`,
        },
        Body: {
          Text: {
            Charset: 'UTF-8',
            Data: [
              'A new inquiry was submitted through the website contact form.',
              '',
              `Name: ${contact.name}`,
              `Email: ${contact.email}`,
              `Phone: ${contact.phone}`,
              `Page: ${contact.source}`,
              `Submitted: ${submittedAt}`,
              '',
              'Message:',
              contact.message,
            ].join('\n'),
          },
        },
      },
    },
  }
}

function readConfiguration() {
  const configuration = {
    senderEmail: process.env.CONTACT_SENDER_EMAIL || '',
    recipientEmail: process.env.CONTACT_RECIPIENT_EMAIL || '',
    environment: process.env.DEPLOYMENT_ENVIRONMENT || '',
    originSecretHash: process.env.ORIGIN_SECRET_SHA256 || '',
    sesRegion: process.env.CONTACT_SES_REGION || '',
  }

  if (
    !EMAIL_PATTERN.test(configuration.senderEmail)
    || !EMAIL_PATTERN.test(configuration.recipientEmail)
    || !configuration.environment
    || !/^[a-f0-9]{64}$/.test(configuration.originSecretHash)
    || !configuration.sesRegion
  ) {
    throw new Error('Contact form environment is incomplete')
  }

  return configuration
}

let sesClientPromise

async function sendWithSes(request) {
  if (!sesClientPromise) {
    sesClientPromise = import('@aws-sdk/client-sesv2').then(({ SESv2Client }) => new SESv2Client({ region: process.env.CONTACT_SES_REGION, maxAttempts: 2 }))
  }

  const [{ SendEmailCommand }, client] = await Promise.all([
    import('@aws-sdk/client-sesv2'),
    sesClientPromise,
  ])

  return client.send(new SendEmailCommand(request))
}

export function createContactHandler({
  sendEmail = sendWithSes,
  getConfiguration = readConfiguration,
  logger = console,
} = {}) {
  return async function contactHandler(event) {
    const method = event?.requestContext?.http?.method || event?.httpMethod || ''

    if (method !== 'POST') {
      return jsonResponse(405, { message: 'Method not allowed.' })
    }

    let configuration
    try {
      configuration = getConfiguration()
    } catch (error) {
      logger.error('Contact form configuration error', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      })
      return jsonResponse(503, { message: 'The contact form is temporarily unavailable.' })
    }

    if (!hasValidOriginSecret(event.headers, configuration.originSecretHash)) {
      return jsonResponse(404, { message: 'Not found.' })
    }

    let payload
    try {
      payload = parseBody(event)
    } catch {
      return jsonResponse(400, { message: 'Please submit a valid contact request.' })
    }

    if (cleanSingleLine(payload.companyWebsite)) {
      return jsonResponse(200, { ok: true, message: 'Your message has been sent.' })
    }

    const contact = validateContactPayload(payload)
    if (!contact) {
      return jsonResponse(400, { message: 'Please check the contact form fields and try again.' })
    }

    try {
      await sendEmail(buildEmailRequest(contact, configuration))
      return jsonResponse(200, { ok: true, message: 'Your message has been sent.' })
    } catch (error) {
      logger.error('SES contact email delivery failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        requestId: error?.$metadata?.requestId,
      })
      return jsonResponse(502, { message: 'Your message could not be sent.' })
    }
  }
}

export const handler = createContactHandler()
