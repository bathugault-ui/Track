export interface MidiMarkerInput {
  timestamp_sec: number;
  author_name: string;
  category: string;
  content: string;
  resolved?: boolean;
  voice_path?: string | null;
}

function encodeVLQ(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  while ((v >>= 7) > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
  }
  return bytes;
}

export function downloadMidiMarkers(
  projectTitle: string,
  bpm: number,
  comments: MidiMarkerInput[]
) {
  const PPQ = 480;
  const safeBpm = bpm > 20 && bpm < 300 ? bpm : 120;
  const ticksPerSecond = (safeBpm / 60) * PPQ;
  const microsecPerBeat = Math.round(60_000_000 / safeBpm);

  const trackEvents: number[] = [];

  // Meta-Event Tempo (0xFF 0x51 0x03 tt tt tt)
  trackEvents.push(
    0x00,
    0xff,
    0x51,
    0x03,
    (microsecPerBeat >> 16) & 0xff,
    (microsecPerBeat >> 8) & 0xff,
    microsecPerBeat & 0xff
  );

  const sorted = [...comments]
    .filter((c) => !c.resolved)
    .sort((a, b) => a.timestamp_sec - b.timestamp_sec);

  const encoder = new TextEncoder();
  let lastTick = 0;

  for (const item of sorted) {
    const targetTick = Math.round(item.timestamp_sec * ticksPerSecond);
    const deltaTick = Math.max(0, targetTick - lastTick);
    lastTick = targetTick;

    const label = `[${item.category.toUpperCase()}] ${item.author_name}: ${item.content || (item.voice_path ? "(note vocale)" : "")}`;
    const textBytes = Array.from(encoder.encode(label));

    trackEvents.push(
      ...encodeVLQ(deltaTick),
      0xff,
      0x06,
      ...encodeVLQ(textBytes.length),
      ...textBytes
    );
  }

  // End of Track
  trackEvents.push(0x00, 0xff, 0x2f, 0x00);

  const trackLen = trackEvents.length;
  const header = [
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x00,
    0x00, 0x01,
    (PPQ >> 8) & 0xff, PPQ & 0xff,
    0x4d, 0x54, 0x72, 0x6b,
    (trackLen >> 24) & 0xff,
    (trackLen >> 16) & 0xff,
    (trackLen >> 8) & 0xff,
    trackLen & 0xff,
  ];

  const midiBytes = new Uint8Array([...header, ...trackEvents]);
  const blob = new Blob([midiBytes], { type: "audio/midi" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${projectTitle.replace(/[^a-zA-Z0-9_-]/g, "_")}_markers.mid`;
  a.click();
  URL.revokeObjectURL(url);
}
