// Contact form: opens the visitor's email app with the enquiry filled in.
(function () {
  var form = document.getElementById('enquiry');
  if (!form) return;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = new FormData(form);
    var subject = 'Website enquiry from ' + d.get('name');
    var body = d.get('message') + '\n\n' + d.get('name') + '\n' + d.get('email');
    window.location.href = 'mailto:phil@dimensionspace.co.nz?subject=' +
      encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  });
})();
