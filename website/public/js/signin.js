(function () {
  var emailForm = $('#email-form');
  var codeForm = $('#code-form');
  var email = '';

  // Someone who is already signed in has no use for this page.
  callServer('GET', 'account').then(function () {
    location.replace('account.html');
  });

  function submit(form, path, data, done) {
    var button = form.find('[type=submit]').prop('disabled', true);
    var message = form.find('.site-message').text('');
    callServer('POST', path, data).then(done, function (problem) {
      message.text(problem.status);
    }).always(function () {
      button.prop('disabled', false);
    });
  }

  emailForm.on('submit', function (event) {
    event.preventDefault();
    email = $('#email').val().trim();
    submit(emailForm, 'signin/start', { email: email }, function () {
      $('#sent-to').text(email);
      emailForm.prop('hidden', true);
      codeForm.prop('hidden', false);
      $('#code').val('').focus();
    });
  });

  codeForm.on('submit', function (event) {
    event.preventDefault();
    submit(codeForm, 'signin/verify', { email: email, code: $('#code').val() }, function () {
      location.replace('account.html');
    });
  });

  $('#start-again').on('click', function () {
    codeForm.prop('hidden', true).find('.site-message').text('');
    emailForm.prop('hidden', false);
    $('#email').focus();
  });
})();
