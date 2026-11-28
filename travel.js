const travelQuestions = [
  { title: 'Who is the main traveller?', hint: 'Tourists exploring an unfamiliar city, drivers, pedestrians, or travellers with accessibility needs? Starting suggestion: tourists on foot.', placeholder: 'For example: tourists exploring a city on foot.' },
  { title: 'Which interaction should be the centrepiece?', hint: 'A. Find an alternative route around a blockage. B. Estimate arrival time and plan a journey. C. Photograph a landmark, learn about it, then navigate there. Starting suggestion: C, with ETA as a supporting feature.', placeholder: 'Choose A, B or C and explain what matters most.' },
  { title: 'How would the system learn about a roadblock?', hint: 'The traveller reports it, a live traffic feed supplies it, or the system interprets a photo? A photo alone may not establish which roads are closed or whether an alternative is passable.', placeholder: 'For example: the traveller reports a blocked street by voice.' },
  { title: 'Can ESP-Mosaico work alongside a phone?', hint: 'The device could handle voice and photos while a phone supplies location and displays the map. Or should the entire experience happen through the device?', placeholder: 'Phone companion allowed, device only, or another arrangement?' },
  { title: 'What should “collect relevant data” mean?', hint: 'Pick the two most useful outputs: building identity/history, opening hours/admission prices, nearby attractions, transport options, or a personal travel journal.', placeholder: 'My top two outputs are…' },
  { title: 'What can we demonstrate with the hardware available?', hint: 'Do we have the kit? Have its camera, microphone, speaker and connectivity been tested? Would a demo in one small area with a clearly labelled simulated roadblock be acceptable?', placeholder: 'Kit availability and tested features; proposed demo location/scope; whether simulation is acceptable.' },
  { title: 'What would make this especially valuable to the traveller?', hint: 'Multilingual conversation, step-free routes, avoiding stairs, low-connectivity operation, or learning about places without repeatedly using a phone?', placeholder: 'The most important benefit is…' }
];

function travelResponseUrl(answers, participant) {
  if (!['Arthur', 'Jun Siang', 'Javier', 'Goh'].includes(participant)) throw new Error('Select your name.');
  if (!Array.isArray(answers) || answers.length !== travelQuestions.length || answers.some(answer => typeof answer !== 'string')) throw new Error('Provide seven answer fields.');
  if (!answers.some(answer => answer.trim())) throw new Error('Answer at least one question.');
  const body = '## Submitted by\n\n' + participant + '\n\n' + travelQuestions.map((question, index) => '## ' + (index + 1) + '. ' + question.title + '\n\n' + (answers[index].trim() || 'Not answered yet.')).join('\n\n') + '\n\n---\nTravel companion discussion: https://nahiphog.github.io/AgoraHackathon/#travel\nPlease edit this response if your answers change.';
  const url = new URL('https://github.com/nahiphog/AgoraHackathon/issues/new');
  url.searchParams.set('title', '[Travel companion] ' + participant + ' — My answers');
  url.searchParams.set('body', body);
  return url.href;
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('#travel-form');
  const fields = document.querySelector('#travel-questions');
  travelQuestions.forEach((question, index) => {
    const group = document.createElement('div'); group.className = 'travel-question';
    const label = document.createElement('label'); label.htmlFor = 'travel-answer-' + index; label.textContent = (index + 1) + '. ' + question.title;
    const hint = document.createElement('p'); hint.id = 'travel-hint-' + index; hint.className = 'poll-hint'; hint.textContent = question.hint;
    const answer = document.createElement('textarea'); answer.id = label.htmlFor; answer.name = 'answer-' + index; answer.rows = 3; answer.maxLength = 400; answer.placeholder = question.placeholder; answer.setAttribute('aria-describedby', hint.id);
    group.append(label, hint, answer); fields.append(group);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const answers = travelQuestions.map((_, index) => data.get('answer-' + index) || '');
    const message = document.querySelector('#travel-feedback');
    if (!answers.some(answer => answer.trim())) { message.textContent = 'Please answer at least one question before continuing.'; return; }
    message.textContent = '';
    location.assign(travelResponseUrl(answers, data.get('participant')));
  });
}
if (typeof module !== 'undefined') module.exports = { travelQuestions, travelResponseUrl };
