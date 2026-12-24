const STATES: Record<string, { title: string; role: string; purpose: string; next: string; fault: string }> = {
  OPEN: {
    title: 'OPEN',
    role: 'Clock acquisition during an open session',
    purpose: 'Prepare or acquire the selected conversion clock. Clock readiness is checked before accepting START.',
    next: 'Remain OPEN while the clock gate is unsatisfied. A valid START acknowledgement with initial receiver credits enters ARMED.',
    fault: 'Reference presence or a generic PLL lock indication alone does not satisfy the clock gate.',
  },
  START_GATE: {
    title: 'START GATE',
    role: 'A condition and command check, not a protocol state',
    purpose: 'Require valid conversion timing. Common-reference mode additionally requires the established frequency relationship.',
    next: 'The receiver acknowledges START and grants initial credits only when the gate is satisfied; otherwise acquisition continues in OPEN.',
    fault: 'An unsatisfied gate cannot authorise audio transmission or playback.',
  },
  ARMED: {
    title: 'ARMED',
    role: 'Session after successful START acknowledgement',
    purpose: 'Initial cumulative receiver credits permit bounded audio transmission. The receiver collects the agreed prefill.',
    next: 'Enter RUNNING after the agreed prefill or the draft’s complete-short-stream condition.',
    fault: 'Invalid conversion timing or an applicable protection fault requires immediate local mute and session abort.',
  },
  RUNNING: {
    title: 'RUNNING',
    role: 'Active playback under the receiver’s local audio clock',
    purpose: 'The receiver reads validated audio from its FIFO at the local conversion cadence.',
    next: 'Reference loss may enter HOLDOVER only if timing remains valid and declared time and FIFO margins permit continued playback.',
    fault: 'Invalid timing or an applicable protection fault requires local MUTE / ABORT without waiting for STATUS.',
  },
  HOLDOVER: {
    title: 'HOLDOVER',
    role: 'A clock condition during continued playback',
    purpose: 'Playback continues only while conversion timing and declared finite time and FIFO margins remain valid.',
    next: 'Unsafe margins require MUTE / ABORT. This figure also permits a controlled restart through MUTE / ABORT for reacquisition.',
    fault: 'A returning reference does not automatically resume or relock the old session.',
  },
  MUTE_ABORT: {
    title: 'MUTE / ABORT',
    role: 'Immediate local protection and session retirement',
    purpose: 'Protect the output locally and retire the old session when timing or an applicable safety condition fails.',
    next: 'Only an explicit restart proceeds through controlled RECOVERY.',
    fault: 'STATUS delivery never delays protection or authorises automatic restart.',
  },
  RECOVERY: {
    title: 'RECOVERY',
    role: 'Controlled reacquisition after an explicit restart',
    purpose: 'Start a new OPEN negotiation with a fresh nonce and newly assigned session ID.',
    next: 'Clock validation, START acknowledgement, receiver credits and prefill apply again before playback.',
    fault: 'Restoration of the old reference alone cannot revive the retired session.',
  },
};

/** The states each highlight button leaves at full strength. */
const PATHS: Record<string, string[]> = {
  nominal: ['OPEN', 'START_GATE', 'ARMED', 'RUNNING'],
  fallback: ['OPEN', 'START_GATE', 'RUNNING', 'HOLDOVER', 'MUTE_ABORT', 'RECOVERY'],
  fault: ['ARMED', 'RUNNING', 'HOLDOVER', 'MUTE_ABORT'],
};

/** Highlighting and the text inspector for the clock lifecycle diagram. */
export function mountClockInspector() {
  const root = document.querySelector<HTMLElement>('.clock-state');
  if (!root || root.dataset.clockReady) return;
  root.dataset.clockReady = 'true';
  const controls = root.querySelector<HTMLElement>('.clock-interaction')!;
  const stage = root.querySelector<HTMLElement>('[data-diagram-id="clock-lifecycle"] .o2at-diagram-stage')!;
  const inspector = root.querySelector('.clock-inspector')!;
  const pause = root.querySelector('[data-clock-pause]')!;
  let filter = 'all';
  let selected: string | null = null;

  function highlight() {
    stage.querySelectorAll<HTMLElement>('[data-state]').forEach(node => {
      const state = node.dataset.state!;
      node.classList.toggle('is-clock-dimmed', filter !== 'all' && !PATHS[filter].includes(state));
      node.classList.toggle('is-clock-selected', state === selected && node.tagName.toLowerCase() === 'rect');
      if (node.getAttribute('role') === 'button') node.setAttribute('aria-pressed', String(state === selected));
    });
    stage.querySelectorAll<HTMLElement>('[data-flow]').forEach(node => node.classList.toggle('is-clock-dimmed', filter !== 'all' && node.dataset.flow !== filter));
  }
  function inspect(state: string) {
    selected = state;
    const entry = STATES[state];
    inspector.querySelector('#clock-inspector-title')!.textContent = entry.title;
    inspector.querySelector('#clock-inspector-role')!.textContent = entry.role;
    inspector.querySelector('#clock-inspector-purpose')!.textContent = entry.purpose;
    inspector.querySelector('#clock-inspector-next')!.textContent = entry.next;
    inspector.querySelector('#clock-inspector-fault')!.textContent = entry.fault;
    highlight();
  }

  controls.hidden = false;
  // Capture phase: a click on a state inspects it instead of opening the diagram viewer.
  stage.addEventListener('click', event => {
    const node = (event.target as Element).closest<HTMLElement>('[data-state]');
    if (!node || !stage.contains(node)) return;
    event.stopImmediatePropagation();
    inspect(node.dataset.state!);
  }, true);
  stage.addEventListener('keydown', event => {
    const node = event.target as HTMLElement;
    if (!node.hasAttribute('data-state') || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    inspect(node.dataset.state!);
  });
  controls.addEventListener('click', event => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    const next = button.dataset.clockFilter;
    if (next) {
      filter = next;
      controls.querySelectorAll('[data-clock-filter]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      highlight();
    } else if (button === pause) {
      const paused = root.classList.toggle('is-clock-paused');
      pause.setAttribute('aria-pressed', String(paused));
      pause.textContent = paused ? 'Resume movement' : 'Pause movement';
    }
  });
  highlight();
}
