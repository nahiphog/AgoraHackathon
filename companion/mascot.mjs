// Original supplied artwork; missing dedicated poses reuse a matching image.
export const poses = Object.freeze({
  idle: ['idle', ''],
  happy: ['jumping', ''],
  jumping: ['jumping', ''],
  dizzy: ['dizzy', ''],
  walking: ['walking', ''],
  leaning_left: ['leaning_left', ''],
  leaning_right: ['leaning_left', 'scaleX(-1)'],
  surprised: ['surprised', ''],
  upside_down: ['idle', 'rotate(180deg)'],
  sleepy: ['sleepy', ''],
  listening: ['listening', ''],
  thinking: ['thinking', ''],
  speaking: ['speaking', ''],
});

export function setPose(image, pose = 'idle') {
  const name = Object.hasOwn(poses, pose) ? pose : 'idle';
  if (image.dataset.pose === name) return;
  const [asset, transform] = poses[name];
  image.src = new URL(`./assets/poses/${asset}.png?v=transparent-2`, import.meta.url).href;
  image.alt = `Wandee — ${name.replaceAll('_', ' ')}`;
  image.style.transform = transform;
  image.dataset.pose = name;
}

export function mascotPanel() {
  return `<section class="panel mascot-panel"><h2>Meet Wandee</h2><button type="button" class="mascot-pat" data-action="pat" aria-label="Pat Wandee"><img class="mascot-image" data-mascot src="assets/poses/idle.png?v=transparent-2" alt="Wandee — idle" width="240" height="240"></button><p>Along for every little adventure. Tap Wandee for a happy hello.</p></section>`;
}

// Timers are injectable so transitions can be verified without real-time waits.
export function createMascotController({ onPose, schedule = setTimeout, cancel = clearTimeout, sleepAfter = 30000 } = {}) {
  let context = {}, reaction = '', resting = false, sleepTimer, reactionTimer;
  const getPose = () => context.busy || context.connecting ? 'thinking'
    : reaction || (context.voiceActive ? (context.muted ? 'idle' : 'listening') : resting ? 'sleepy' : context.editing ? 'thinking'
      : ['map','trip'].includes(context.tab) ? 'walking' : context.tab === 'talk' ? 'listening' : 'idle');
  const refresh = () => onPose?.(getPose());
  function activity() {
    resting = false;
    cancel(sleepTimer);
    sleepTimer = schedule(() => { resting = true; refresh(); }, sleepAfter);
    refresh();
  }
  return {
    getPose,
    refresh,
    activity,
    setContext(next) { context = { ...context, ...next }; refresh(); },
    react(pose, duration = 2500) {
      cancel(reactionTimer);
      reaction = Object.hasOwn(poses, pose) ? pose : 'idle';
      activity();
      reactionTimer = schedule(() => { reaction = ''; refresh(); }, duration);
    },
    dispose() { cancel(sleepTimer); cancel(reactionTimer); },
  };
}
