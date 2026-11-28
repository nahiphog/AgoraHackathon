const pollData = typeof module !== 'undefined' ? require('./ideas.js') : { ideas, tracks };
function pollUrl(ideaId, other, reason, participant) {
  if (!['Arthur', 'Jun Siang', 'Javier', 'Goh'].includes(participant)) throw new Error('Select your name.');
  const idea = pollData.ideas.find(item => item.id === ideaId);
  if (!idea && ideaId !== 'Other') throw new Error('Choose an idea.');
  if (ideaId === 'Other' && !other.trim()) throw new Error('Name your proposed idea.');
  const name = idea ? idea.name : 'Other: ' + other.trim();
  const body = ['## Submitted by', participant, '## Preferred idea', name,
    ...(idea ? ['## Track', pollData.tracks[idea.track].name, '## Idea details', 'https://nahiphog.github.io/AgoraHackathon/#' + idea.id] : []),
    '## Why this idea', reason.trim() || 'No additional comment.', '---',
    'Team idea poll · https://nahiphog.github.io/AgoraHackathon/#poll',
    'Please edit this response if your preference changes instead of submitting another response.'].join('\n\n');
  const url = new URL('https://github.com/nahiphog/AgoraHackathon/issues/new');
  url.searchParams.set('title', '[Idea poll] ' + participant + ' — ' + name); url.searchParams.set('body', body);
  return url.href;
}
if (typeof document !== 'undefined') {
  const form = document.querySelector('#idea-poll');
  const choices = document.querySelector('#poll-choices');
  const other = document.querySelector('#other-idea');
  for (const [key, track] of Object.entries(pollData.tracks)) {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend'); legend.textContent = track.name + ' · 10 ideas';
    const grid = document.createElement('div'); grid.className = 'poll-options';
    for (const idea of pollData.ideas.filter(item => item.track === key)) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio'; input.name = 'idea'; input.value = idea.id; input.required = true;
      const text = document.createElement('span');
      const name = document.createElement('strong'); name.textContent = idea.name;
      const subtitle = document.createElement('small'); subtitle.textContent = idea.subtitle;
      text.append(name, subtitle); label.append(input, text); grid.append(label);
    }
    group.append(legend, grid); choices.append(group);
  }
  form.addEventListener('change', () => {
    const show = new FormData(form).get('idea') === 'Other';
    document.querySelector('#other-idea-field').hidden = !show;
    other.disabled = !show; other.required = show; other.setCustomValidity('');
  });
  other.addEventListener('input', () => other.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault(); const data = new FormData(form);
    if (data.get('idea') === 'Other' && !other.value.trim()) {
      other.setCustomValidity('Please name your proposed idea.'); other.reportValidity(); return;
    }
    location.assign(pollUrl(data.get('idea'), other.value, data.get('reason') || '', data.get('participant')));
  });
}
if (typeof module !== 'undefined') module.exports = { pollUrl };
