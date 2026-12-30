// Shared by every page.

// The menu turns solid once the page is scrolled, as in the template.
$('#nav').affix({ offset: { top: 1 } });

// On phones, close the menu after choosing something from it.
$('#main-menu a').on('click', function () {
  $('#main-menu .navbar-collapse.in').collapse('hide');
});

// Calls the server. The promise fails with { code, status }, where status can be shown to people.
function callServer(method, path, data) {
  return $.ajax({
    url: '/web/' + path,
    method: method,
    dataType: 'json',
    contentType: data ? 'application/json' : undefined,
    data: data ? JSON.stringify(data) : undefined
  }).then(null, function (request) {
    var answer = request.responseJSON;
    return $.Deferred().reject({
      code: request.status,
      status: request.status < 500 && answer && answer.status || request.status === 503 && answer && answer.status ||
        'Sorry, something went wrong. Please try again.'
    });
  });
}
