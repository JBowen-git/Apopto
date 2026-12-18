// CloudFront invokes this global entry point.
function handler(event) {
  var request = event.request
  var uri = request.uri

  if (uri.indexOf('/.well-known/') === 0) {
    return request
  }

  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html'
    return request
  }

  var finalSegment = uri.substring(uri.lastIndexOf('/') + 1)
  if (finalSegment.indexOf('.') === -1) {
    request.uri = uri + '.html'
  }

  return request
}
