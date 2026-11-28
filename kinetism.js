'use strict';
const questions = [
  ['audience','Who are we helping, and what problem matters most?','For example: a physiotherapist guiding an exercise, or someone practising at home. Describe one concrete need.'],
  ['demo','What is the smallest convincing two-minute demo?','Consider shoulder movement and one game level. What should the viewer see from start to finish?'],
  ['hardware','Which hardware can we actually use today?','How many ESP-Mosaico units, which board revisions, working BNO080 sensors, straps and computers are available?'],
  ['integration','What useful role should Agora play?','For example: voice-guided setup, explaining a movement cue, or a remote therapist conversation. What triggers the interaction?'],
  ['readiness','Which existing Kinetism features are verified working?','Can we demonstrate live sensor input, calibration and the game? Who can resolve the README differences and hardware TODOs?'],
  ['validation','How will we know the motion input is good enough?','Suggest known poses, acceptable drift/latency, disconnect behaviour, and a clear non-clinical demo boundary.'],
  ['ownership','What can you own, and what dependencies do you need?','Firmware and fusion, desktop integration, voice flow, testing, or the video. Include a handoff time if useful.'],
  ['decision','Should we pursue this direction, and what is our fallback?','Go, no-go, or conditional? State the first milestone and when we switch to an existing sensor or simulator if needed.']
];
const form=document.querySelector('#kinetism-form');
for(const [id,title,hint] of questions){
  const section=document.createElement('div');section.className='question';
  const label=document.createElement('label');label.htmlFor=id;label.textContent=title;
  const help=document.createElement('p');help.id=id+'-hint';help.textContent=hint;
  const input=document.createElement('textarea');input.id=id;input.name=id;input.rows=3;input.maxLength=1200;input.setAttribute('aria-describedby',help.id);
  section.append(label,help,input);document.querySelector('#question-fields').append(section);
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const entries=questions.map(([id,title])=>[title,document.getElementById(id).value]);
  await copyAnswers(formatAnswers('Kinetism / Team discussion',document.querySelector('#participant').value,entries),document.querySelector('#save-status'),document.querySelector('#kinetism-copy-text'));
});

