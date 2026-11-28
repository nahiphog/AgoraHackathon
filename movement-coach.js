'use strict';
const questions = [
  [
    "audience",
    "Who are we helping, and what difficulty do they face?",
    "Choose one audience: beginners practising at home, an instructor guiding a class, or another specific group. What is difficult without this device?"
  ],
  [
    "movement",
    "Which single movement should our first demo teach?",
    "Choose one Tai Chi or Qigong arm movement, or a simple Yoga movement. Who can demonstrate it and define a useful reference?"
  ],
  [
    "measurement",
    "What can we measure and give feedback on honestly?",
    "Prioritise tempo, repetitions, pauses or forearm tilt. Which measurement would help the user? One board cannot establish whole-body posture or fascia movement."
  ],
  [
    "hardware",
    "Which hardware and mounting setup can we use today?",
    "How many ESP-Mosaico units and which revisions do we have? Can we secure one to the forearm without slipping? Who can verify IMU readings, vibration, power and Wi-Fi?"
  ],
  [
    "feedback",
    "What should the device do when a movement differs from the reference?",
    "Choose one clear cue: vibration, an on-screen indicator or speech. What triggers it, and how do we avoid constant or confusing corrections?"
  ],
  [
    "agora",
    "What useful role should Agora play in the experience?",
    "Consider spoken setup, asking how a repetition went, or changing the coaching pace. Which measured events must reach the voice agent, and can we run the supplied voice demo?"
  ],
  [
    "demo",
    "What should viewers see in a two-minute demo?",
    "For example: calibrate, perform a repetition too quickly, receive a cue, then repeat at the target tempo. What visible result proves the sensor changed the feedback?"
  ],
  [
    "validation",
    "How will we decide that the measurements are reliable enough?",
    "Compare slow and fast repetitions, repeat after remounting, and check false cues, delay and disconnect handling. Set a concrete pass/fail target and a non-clinical scope."
  ],
  [
    "positioning",
    "What makes this useful, and how does it relate to Kinetism?",
    "Why would someone use this instead of a video or timer? Should it be a separate practice companion or reuse parts of Kinetism? Describe a benefit we can demonstrate."
  ],
  [
    "ownership",
    "What can you own, and what do you need from the team?",
    "Firmware and calibration, mounting, feedback, Agora integration, reference movement, testing or demo video. Include your first deliverable and handoff time."
  ],
  [
    "decision",
    "Should we pursue this idea, and when do we switch to a fallback?",
    "Go, no-go or conditional? Name the first feasibility milestone. If voice fails, can local cues still demonstrate value? If sensing fails, label any simulation clearly."
  ]
];
const form=document.querySelector('#movement-form');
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
  await copyAnswers(formatAnswers('Movement Coach / Team discussion',document.querySelector('#participant').value,entries),document.querySelector('#save-status'),document.querySelector('#movement-copy-text'));
});
