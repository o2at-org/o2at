import { calculateBandwidth, formatRate, type AudioFormat } from './bandwidth.ts';

interface Lane { label: string; direction: string; kind: string }
interface Mode {
  title: string; status: string; overview: string; source: string; paths: string; receiver: string; reference: string;
  lanes: Lane[]; switch: boolean; commonReference: boolean;
}

const FORMATS: Record<string, { label: string; format: AudioFormat; rateHz: number }> = {
  pcm192: { label: 'PCM 24/192 in a 32-bit transport container', format: 'pcm', rateHz: 192_000 },
  pcm1536: { label: 'PCM 32/1,536', format: 'pcm', rateHz: 1_536_000 },
  pcm3072: { label: 'PCM 32/3,072, 48 kHz family', format: 'pcm', rateHz: 3_072_000 },
  dsd1024: { label: 'Native DSD1024, 44.1 kHz family', format: 'dsd', rateHz: 45_158_400 },
  dsd2048: { label: 'Native DSD2048, 44.1 kHz family', format: 'dsd', rateHz: 90_316_800 },
};

const MODES: Record<string, Mode> = {
  'type1-local': {
    title: 'Type 1: direct link, local DAC clock',
    status: 'Baseline arrangement, based on v0.2',
    overview: 'One duplex LC 1G SFP at each endpoint. The source sends audio frames. The DAC returns cumulative receiver credits and plays from its own local conversion clock.',
    source: 'The transport packs admitted PCM or native DSD into Layer 2 frames. It must respect the cumulative receiver-credit limit, including data already in flight.',
    paths: 'Fibre A carries audio towards the DAC. Fibre B carries receiver-credit and status frames back. Optional IEEE 802.3x PAUSE protects only an adjacent MAC link.',
    receiver: 'The DAC validates frames and buffers audio. Its local oscillator sets D/A conversion cadence; Ethernet clock recovery serves frame reception only.',
    reference: 'No external reference is required for this arrangement. A separate copper or coaxial connection could reconnect chassis grounds.',
    lanes: [
      { label: 'Audio frames: source to DAC', direction: 'forward', kind: 'audio' },
      { label: 'Receiver credits and status: DAC to source', direction: 'return', kind: 'control' },
    ],
    switch: false,
    commonReference: false,
  },
  'type1-reference': {
    title: 'Type 1: direct link, common reference',
    status: 'Optional v0.2 clock arrangement',
    overview: 'The same duplex Ethernet path carries audio and return control. A qualified common 10 MHz reference may discipline the endpoint clock plans if both devices provide compatible inputs.',
    source: 'The transport still obeys cumulative receiver credits. A shared frequency reference does not remove the need for admission, buffering or protection.',
    paths: 'Fibre A carries audio. Fibre B carries credits and status. Separate matched BNC connections carry the optional 10 MHz reference to each endpoint.',
    receiver: 'The DAC derives its conversion clock locally from a qualified reference relationship. Common frequency alone does not establish sample epoch, phase alignment or zero jitter.',
    reference: 'Match source level, 50 Ω or 75 Ω termination, cabling and input specification. Coaxial BNC leads can create a conductive path between chassis.',
    lanes: [
      { label: 'Audio frames: source to DAC', direction: 'forward', kind: 'audio' },
      { label: 'Receiver credits and status: DAC to source', direction: 'return', kind: 'control' },
    ],
    switch: false,
    commonReference: true,
  },
  'type1-switch': {
    title: 'Type 1: qualified Layer 2 switched path',
    status: 'Baseline framing with switch qualification',
    overview: 'A managed 1G SFP switch can forward the Layer 2 audio and receiver-credit frames when the path satisfies admission, forwarding and isolation requirements.',
    source: 'The source observes the DAC’s end-to-end cumulative credits. The switch does not make a live producer indefinitely pausable.',
    paths: 'Audio frames pass through the switch towards the DAC. End-to-end receiver credits return. IEEE 802.3x PAUSE, if used, terminates at each adjacent MAC and is not a substitute for credits.',
    receiver: 'The DAC buffers packets and uses its own local conversion clock. Switched delivery does not establish multi-room sample synchronisation by itself.',
    reference: 'This view does not send a clock through the switch. Ordinary packet switching does not preserve a dedicated physical reference carrier.',
    lanes: [
      { label: 'Audio frames through switch: source to DAC', direction: 'forward', kind: 'audio' },
      { label: 'End-to-end credits: DAC to source', direction: 'return', kind: 'control' },
    ],
    switch: true,
    commonReference: false,
  },
  type2a: {
    title: 'Type 2A: single-SFP reverse reference',
    status: 'Proposed extension, not an interoperable v0.2 profile',
    overview: 'One duplex SFP carries audio towards the DAC and a candidate coded timing carrier back towards the transport. The DAC remains the conversion-clock authority.',
    source: 'The transport would recover the reverse carrier’s frequency for pacing. The SerDes, clock synthesis and lock behaviour require measurement and qualification.',
    paths: 'Fibre A carries forward audio. Fibre B carries a candidate reverse optical carrier. A clock-only return cannot also carry the v0.2 credits and status without a separately defined control mechanism.',
    receiver: 'The DAC’s local audio oscillator governs conversion. A qualified optional reference may discipline it; packet arrival does not set conversion timing.',
    reference: 'The repeating coded carrier, module and host receiver must be qualified together. Its control path, acquisition, stop and fault behaviour remain open engineering work.',
    lanes: [
      { label: 'Audio frames: source to DAC', direction: 'forward', kind: 'audio' },
      { label: 'Candidate coded reference: DAC to source', direction: 'return', kind: 'clock' },
    ],
    switch: false,
    commonReference: false,
  },
  type2b: {
    title: 'Type 2B: separate forward optical reference',
    status: 'Proposed extension, separate optical port',
    overview: 'Port 1 is a duplex audio and control link. A second optical port carries a qualified forward timing reference from a clock-master source towards the DAC.',
    source: 'The clock-master transport sends audio on SFP port 1 and a separately encoded or qualified reference on port 2. A single ordinary duplex SFP cannot supply both forward optical paths.',
    paths: 'Port 1 carries audio forward and receiver credits back. Port 2 carries the forward optical reference on another physical path. The reference is not ordinary Ethernet packet timing.',
    receiver: 'The DAC retains local conversion-clock synthesis, disciplined by the qualified recovered reference. Clock transfer and jitter performance require validation.',
    reference: 'A raw 10 MHz square wave is not automatically suitable for Ethernet SFP hardware. The optical waveform, receiver and reference-loss behaviour need specification and testing.',
    lanes: [
      { label: 'Port 1 audio: source to DAC', direction: 'forward', kind: 'audio' },
      { label: 'Port 1 credits: DAC to source', direction: 'return', kind: 'control' },
      { label: 'Port 2 reference: master to DAC', direction: 'forward', kind: 'clock' },
    ],
    switch: false,
    commonReference: false,
  },
};

const COLOURS: Record<string, string> = { audio: '#38bdf8', control: '#fbbf24', clock: '#34d399' };

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function markers(id: string) {
  return `<defs>${Object.entries(COLOURS).map(([kind, colour]) => `<marker id="${id}-${kind}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 1.5 L9 5 L0 8.5 Z" fill="${colour}"/></marker>`).join('')}</defs>`;
}
function label(x: number, y: number, text: string, size = 14, fill = '#dce8f3', anchor = 'middle') {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${fill}">${escape(text)}</text>`;
}
function box(x: number, y: number, width: number, height: number, title: string, lines: string[], part: string, stroke: string) {
  return `<g data-part="${part}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="10" fill="#111827" stroke="${stroke}" stroke-width="1.8"/>${label(x + width / 2, y + 34, title, 18, '#f3f4f6')}${lines.map((line, i) => label(x + width / 2, y + 65 + i * 25, line, 14, '#c7d7e6')).join('')}</g>`;
}

function wideDrawing(modeId: string, formatId: string) {
  const mode = MODES[modeId];
  const format = FORMATS[formatId];
  const height = mode.commonReference ? 500 : 400;
  const id = 'o2at-explorer-wide';
  const sourceLines = modeId === 'type2b' ? ['SFP 1: audio and control', 'SFP 2: optical reference'] : ['Duplex LC 1G SFP', 'Layer 2 audio source'];
  const receiverLines = modeId === 'type2b' ? ['SFP 1: audio and control', 'SFP 2: reference input'] : ['Duplex LC 1G SFP', 'Local conversion clock'];
  const laneY = mode.lanes.length === 3 ? [195, 265, 335] : [215, 300];
  const lanes = mode.lanes.map((lane, i) => {
    const y = laneY[i];
    const colour = COLOURS[lane.kind];
    const labelY = mode.switch ? (i === 0 ? 175 : 346) : y - 16;
    const lines = (mode.switch ? [[280, 380], [600, 700]] : [[280, 700]]).map(([left, right]) => {
      const from = lane.direction === 'forward' ? left : right;
      const to = lane.direction === 'forward' ? right : left;
      return `<path d="M${from} ${y} H${to}" fill="none" stroke="${colour}" stroke-width="2.7" ${lane.kind === 'control' ? 'stroke-dasharray="7 5"' : ''} marker-end="url(#${id}-${lane.kind})"/>`;
    }).join('');
    return `${label(490, labelY, lane.label, 13, colour)}${lines}`;
  }).join('');
  const networkSwitch = mode.switch ? box(380, 192, 220, 128, 'Managed L2 switch', ['Qualified SFP path', 'PAUSE is hop-local'], 'paths', '#8ea4b8') : '';
  const reference = mode.commonReference ? `${box(365, 418, 250, 58, '10 MHz reference', [], 'reference', COLOURS.clock)}<path d="M365 447 H160 V360 M615 447 H820 V360" fill="none" stroke="${COLOURS.clock}" stroke-width="2" stroke-dasharray="5 5"/>${label(160, 395, 'Matched BNC', 12, COLOURS.clock)}${label(820, 395, 'Matched BNC', 12, COLOURS.clock)}` : '';
  return `<svg class="explorer-wide" viewBox="0 0 980 ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="${id}-title ${id}-desc" xmlns="http://www.w3.org/2000/svg"><title id="${id}-title">${escape(mode.title)}</title><desc id="${id}-desc">${escape(mode.overview)}</desc>${markers(id)}<rect width="980" height="${height}" fill="#0b0e14"/>${label(40, 42, mode.title, 19, '#f3f4f6', 'start')}${label(40, 68, mode.status, 13, '#aebed0', 'start')}${lanes}${box(40, 120, 240, 240, 'Transport / source', sourceLines, 'source', COLOURS.audio)}${networkSwitch}${box(700, 120, 240, 240, 'DAC / receiver', receiverLines, 'receiver', COLOURS.clock)}${reference}${label(490, 380, format.label + ' (stereo example)', 13, '#aebed0')}</svg>`;
}

function narrowDrawing(modeId: string, formatId: string) {
  const mode = MODES[modeId];
  const id = 'o2at-explorer-narrow';
  const lanesTop = 192 + (mode.switch ? 85 : 0);
  const receiverTop = lanesTop + mode.lanes.length * 68 + 18;
  const height = receiverTop + 154;
  const networkSwitch = mode.switch ? box(92, 190, 236, 70, 'Managed L2 switch', [], 'paths', '#8ea4b8') : '';
  const lanes = mode.lanes.map((lane, i) => {
    const y = lanesTop + i * 68;
    const colour = COLOURS[lane.kind];
    const direction = lane.direction === 'forward' ? 'Source → DAC' : 'DAC → source';
    const name = modeId === 'type2b' ? ['Port 1: audio frames', 'Port 1: receiver credits', 'Port 2: optical reference'][i] : lane.kind === 'audio' ? 'Audio frames' : lane.kind === 'clock' ? 'Candidate coded reference' : 'Receiver credits and status';
    return `<g data-part="paths"><rect x="38" y="${y}" width="344" height="57" rx="8" fill="#111827" stroke="${colour}" stroke-width="1.6"/>${label(55, y + 23, name, 16, '#f3f4f6', 'start')}${label(55, y + 45, direction, 14, colour, 'start')}</g>`;
  }).join('');
  const status = modeId.startsWith('type1') ? 'Baseline v0.2 arrangement' : 'Proposed extension';
  const formatName = formatId.startsWith('pcm') ? (formatId === 'pcm192' ? 'PCM 24/192 stereo' : formatId === 'pcm1536' ? 'PCM 32/1,536 stereo' : 'PCM 32/3,072 stereo') : formatId === 'dsd1024' ? 'Native DSD1024 stereo' : 'Native DSD2048 stereo';
  return `<svg class="explorer-narrow" viewBox="0 0 420 ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="${id}-title ${id}-desc" xmlns="http://www.w3.org/2000/svg"><title id="${id}-title">${escape(mode.title)}</title><desc id="${id}-desc">${escape(mode.overview)}</desc><rect width="420" height="${height}" fill="#0b0e14"/>${label(28, 36, modeId.startsWith('type1') ? 'TYPE 1' : modeId === 'type2a' ? 'TYPE 2A' : 'TYPE 2B', 18, '#f3f4f6', 'start')}${label(28, 60, status, 14, '#aebed0', 'start')}${box(38, 84, 344, 91, 'Transport / source', [], 'source', COLOURS.audio)}${networkSwitch}${lanes}${box(38, receiverTop, 344, 91, 'DAC / receiver', [], 'receiver', COLOURS.clock)}${label(210, receiverTop + 120, formatName, 14, '#aebed0')}</svg>`;
}

export function mountArchitectureExplorer() {
  const root = document.querySelector<HTMLElement>('.architecture-explorer');
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = 'true';
  let modeId = 'type1-local';
  let formatId = 'pcm192';
  let part = 'overview';
  const drawing = root.querySelector('[data-drawing]')!;
  const detailTitle = root.querySelector('[data-detail-title]')!;
  const detail = root.querySelector('[data-detail]')!;
  const status = root.querySelector('[data-status]')!;
  const rate = root.querySelector('[data-rate]')!;

  function render() {
    const mode = MODES[modeId];
    const format = FORMATS[formatId];
    drawing.innerHTML = wideDrawing(modeId, formatId) + narrowDrawing(modeId, formatId);
    detailTitle.textContent = part === 'overview' ? mode.title : ({ source: 'Transport / source', paths: 'Signal paths', receiver: 'DAC / receiver', reference: 'Clock reference' } as Record<string, string>)[part];
    detail.textContent = mode[part as 'overview'];
    status.textContent = mode.status;
    const result = calculateBandwidth({ format: format.format, rateHz: format.rateHz, channels: 2, linkGbps: 1, vlan: true, packetTargetUs: 125, admissionPercent: 85 });
    rate.textContent = `${format.label}: ${formatRate(result.occupiedBps, 3)} occupied, ${result.utilisationPercent.toFixed(2)}% of 1G MAC service; ${result.admissionPass ? 'within' : 'above'} the 85% example admission ceiling.`;
    root!.querySelectorAll<HTMLElement>('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === modeId)));
    root!.querySelectorAll<HTMLElement>('[data-format]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.format === formatId)));
  }
  root.addEventListener('click', event => {
    const target = event.target as Element;
    const modeButton = target.closest<HTMLElement>('[data-mode]');
    const formatButton = target.closest<HTMLElement>('[data-format]');
    const partButton = target.closest<HTMLElement>('[data-part]');
    if (modeButton) { modeId = modeButton.dataset.mode!; part = 'overview'; render(); }
    else if (formatButton) { formatId = formatButton.dataset.format!; render(); }
    else if (partButton) { part = partButton.dataset.part!; render(); }
  });
  render();
}
