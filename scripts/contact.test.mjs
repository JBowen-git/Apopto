import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { createContactHandler } from '../infra/app/functions/contact-form.mjs'

const originSecret = 'test-origin-secret'
const configuration = {
  senderEmail: 'Jake@apopto.net',
  recipientEmail: 'Jake@apopto.net',
  environment: 'test',
  sesRegion: 'us-east-1',
  originSecretHash: createHash('sha256').update(originSecret).digest('hex'),
}
const validPayload = {
  name: 'Jane Client',
  email: 'jane@example.com',
  phone: '(816) 555-0100',
  message: 'I would like a bespoke website.\nPlease get in touch.',
  companyWebsite: '',
  source: '/contact',
}

function eventFor(payload, overrides = {}) {
  return {
    requestContext: { http: { method: 'POST' } },
    headers: { 'content-type': 'application/json', 'x-contact-origin-verify': originSecret },
    body: JSON.stringify(payload),
    ...overrides,
  }
}

function testHandler(overrides = {}) {
  return createContactHandler({ getConfiguration: () => configuration, ...overrides })
}

test('sends one internal SES notification with the visitor as Reply-To, without Turnstile', async () => {
  const requests = []
  const handler = testHandler({ sendEmail: async (request) => requests.push(request) })
  const response = await handler(eventFor({
    ...validPayload,
    email: '  Jane@Example.com ',
    recipient: 'attacker@example.com',
  }))
  assert.equal(response.statusCode, 200)
  assert.equal(JSON.parse(response.body).ok, true)
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].FromEmailAddress, configuration.senderEmail)
  assert.deepEqual(requests[0].Destination.ToAddresses, [configuration.recipientEmail])
  assert.deepEqual(requests[0].ReplyToAddresses, ['jane@example.com'])
  assert.ok(requests[0].Content.Simple.Body.Text.Data.includes(validPayload.message))
  assert.ok(requests[0].Content.Simple.Body.Text.Data.includes('Page: /contact'))
})

test('rejects invalid or oversized contact fields without sending', async () => {
  let sends = 0
  const handler = testHandler({ sendEmail: async () => { sends++ } })
  for (const invalid of [
    { name: '   ' }, { name: 'a'.repeat(101) }, { email: 'not-an-email' },
    { email: 'jane@example.com\r\nBcc:attacker@example.com' },
    { phone: 'invalid' }, { phone: '' }, { message: '   ' },
    { message: 'a'.repeat(5001) }, { source: 'a'.repeat(201) },
  ]) {
    assert.equal((await handler(eventFor({ ...validPayload, ...invalid }))).statusCode, 400)
  }
  assert.equal(sends, 0)
})

test('honeypot accepts quietly without sending an email', async () => {
  let sends = 0
  const handler = testHandler({ sendEmail: async () => { sends++ } })
  const response = await handler(eventFor({ ...validPayload, companyWebsite: 'https://spam.example' }))
  assert.equal(response.statusCode, 200)
  assert.equal(sends, 0)
})

test('rejects direct API calls without the CloudFront origin secret', async () => {
  let sends = 0
  const handler = testHandler({ sendEmail: async () => { sends++ } })
  for (const headers of [
    { 'content-type': 'application/json' },
    { 'content-type': 'application/json', 'x-contact-origin-verify': 'wrong' },
  ]) {
    assert.equal((await handler(eventFor(validPayload, { headers }))).statusCode, 404)
  }
  assert.equal(sends, 0)
})

test('supports native form-encoded and base64 API Gateway submissions', async () => {
  const requests = []
  const handler = testHandler({ sendEmail: async (request) => requests.push(request) })
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Contact-Origin-Verify': originSecret }
  const body = new URLSearchParams(validPayload).toString()
  assert.equal((await handler(eventFor(validPayload, { headers, body }))).statusCode, 200)
  assert.equal((await handler(eventFor(validPayload, {
    body: Buffer.from(JSON.stringify(validPayload)).toString('base64'), isBase64Encoded: true,
  }))).statusCode, 200)
  assert.equal(requests.length, 2)
})

test('rejects malformed bodies and unsupported methods before sending', async () => {
  let sends = 0
  const handler = testHandler({ sendEmail: async () => { sends++ } })
  for (const body of ['', '{', 'null', '[]', '"text"', 'a'.repeat(32769)]) {
    assert.equal((await handler(eventFor(validPayload, { body }))).statusCode, 400)
  }
  assert.equal((await handler(eventFor(validPayload, {
    headers: { 'content-type': 'text/plain', 'x-contact-origin-verify': originSecret },
  }))).statusCode, 400)
  assert.equal((await handler(eventFor(validPayload, { requestContext: { http: { method: 'GET' } } }))).statusCode, 405)
  assert.equal(sends, 0)
})

test('reports SES failure and keeps logs free of contact details', async () => {
  const logs = []
  const handler = testHandler({
    sendEmail: async () => { throw new Error(`Delivery error for ${validPayload.email}`) },
    logger: { error: (...args) => logs.push(args) },
  })
  const response = await handler(eventFor(validPayload))
  assert.equal(response.statusCode, 502)
  assert.notEqual(JSON.parse(response.body).ok, true)
  assert.equal(JSON.stringify(logs).includes(validPayload.email), false)
  assert.equal(JSON.stringify(logs).includes(validPayload.message), false)
})

test('fails closed when configuration is missing', async () => {
  let sends = 0
  const handler = testHandler({
    getConfiguration: () => { throw new Error('Missing configuration') },
    sendEmail: async () => { sends++ },
    logger: { error() {} },
  })
  assert.equal((await handler(eventFor(validPayload))).statusCode, 503)
  assert.equal(sends, 0)
})
