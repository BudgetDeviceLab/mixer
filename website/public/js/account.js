(function () {
  function showProblem(problem) {
    if (problem.code === 401) location.replace('signin.html');
    else $('#account').prop('hidden', false).find('#account-message').text(problem.status);
  }

  function showDate(text) {
    return text ? new Date(text).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Not yet';
  }

  function buildGame(game, isPaid) {
    var box = $($('#game').prop('content')).children().clone();
    box.find('[data-title]').text(game.title);
    box.find('[data-description]').text(game.description);
    box.find('[data-saved]').text(
      game.is_saved_online ? 'Your version is saved online.'
        : isPaid ? 'Your changes will be saved online the first time you push them.'
        : 'Your changes stay on your computer. A paid account saves them online too.');
    if (!game.is_available) {
      box.find('[data-setup]').prop('disabled', true).text('NEEDS A PAID ACCOUNT');
      return box;
    }

    var text = box.find('[data-setup-text]');
    box.find('[data-setup]').on('click', function () {
      var button = $(this).prop('disabled', true);
      callServer('POST', 'account/setup_text', { name: game.name }).then(function (answer) {
        text.val(answer.setup_text);
        box.find('[data-setup-box]').prop('hidden', false);
        box.find('[data-copy]').text('COPY');
        button.text('GET NEW SETUP TEXT');
      }, showProblem).always(function () {
        button.prop('disabled', false);
      });
    });
    box.find('[data-copy]').on('click', function () {
      var button = $(this);
      text[0].select();
      navigator.clipboard.writeText(text.val()).then(function () {
        button.text('COPIED');
      }, function () {
        button.text('PRESS CTRL+C OR ⌘C');
      });
    });
    return box;
  }

  function buildComputer(computer) {
    var remove = $('<button type="button" class="site-link">Remove</button>').on('click', function () {
      if (remove.text() === 'Remove') {
        remove.text('Really remove?');
        return;
      }
      callServer('POST', 'account/remove_computer', { id: computer.id }).then(load, showProblem);
    });
    return $('<tr>').append(
      $('<td>').text(computer.name),
      $('<td>').text(showDate(computer.created_at)),
      $('<td>').text(showDate(computer.last_used_at)),
      $('<td>').append(remove));
  }

  function load() {
    return callServer('GET', 'account').then(function (account) {
      $('#account-message').text('');
      $('#account-email').text(account.email);
      $('#games').empty().append(account.games.map(function (game) {
        return buildGame(game, account.is_paid);
      }));
      $('#plan').text(account.is_paid
        ? 'Paid. Your changes can be saved online.'
        : 'Free. You can play and change the game as much as you like on your own computer.');
      $('#test-upgrade').prop('hidden', !account.is_test_upgrade_allowed)
        .find('button').text(account.is_paid ? 'GO BACK TO FREE' : 'UPGRADE')
        .off('click').on('click', function () {
          callServer('POST', 'account/test_upgrade', { is_paid: !account.is_paid }).then(load, showProblem);
        });
      $('#no-computers').prop('hidden', account.computers.length > 0);
      $('#computers').prop('hidden', account.computers.length === 0)
        .find('tbody').empty().append(account.computers.map(buildComputer));
      $('#account').prop('hidden', false);
    }, showProblem);
  }

  $('#sign-out').on('click', function (event) {
    event.preventDefault();
    callServer('POST', 'signin/signout', {}).then(function () {
      location.replace('index.html');
    }, showProblem);
  });

  load();
})();
