function pollUrl(track, other, reason) {
  const choices = ['Social Impact', 'Best Innovation', 'Best Human-AI Experience', 'Other'];
  if (!choices.includes(track)) throw new Error('Choose a track.');
  if (track === 'Other' && !other.trim()) throw new Error('Name your proposed track.');
  const title = '[Track poll] ' + (track === 'Other' ? 'Other: ' + other.trim() : track);
  const body = ['## Preferred track', track, ...(track === 'Other' ? ['## Proposed track', other.trim()] : []), '## Why this track / idea', reason.trim() || 'No additional comment.', '---', 'Team preference poll · https://nahiphog.github.io/AgoraHackathon/#poll', 'Please edit this response if your preference changes instead of submitting another response.'].join('\n\n');
  const url = new URL('https://github.com/nahiphog/AgoraHackathon/issues/new');
  url.searchParams.set('title', title);
  url.searchParams.set('body', body);
  return url.href;
}
if (typeof document !== 'undefined') {
  const form = document.querySelector('#track-poll');
  const other = document.querySelector('#other-track');
  form.addEventListener('change', () => {
    const show = new FormData(form).get('track') === 'Other';
    document.querySelector('#other-track-field').hidden = !show;
    other.disabled = !show;
    other.required = show;
    other.setCustomValidity('');
  });
  other.addEventListener('input', () => other.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    if (data.get('track') === 'Other' && !other.value.trim()) {
      other.setCustomValidity('Please name your proposed track.'); other.reportValidity(); return;
    }
    location.assign(pollUrl(data.get('track'), other.value, data.get('reason') || ''));
  });
}
if (typeof module !== 'undefined') module.exports = { pollUrl };
