/** A film on its way to the Studio while it is made: pieces with the place they belong to. A piece that did not arrive is sent again. */
import * as MB from './mediabunny.min.mjs';
import { post } from './desk.mjs';
/** `reserve`: a film is written as it comes, with room kept for its index at the front; `in-memory`: a short one is laid together first. */
export function target(id, container, fastStart = 'reserve') {
  let size = 0;
  const writable = new WritableStream({
    async write({ data, position }) {
      size = Math.max(size, position + data.length);
      await post(`${id}/out?at=${position}`, data);
    },
  });
  const made = new MB.StreamTarget(writable, { chunked: true, chunkSize: 4 << 20 });
  const output = new MB.Output({
    format: container === 'webm' ? new MB.WebMOutputFormat() : new MB.Mp4OutputFormat({ fastStart, metadataFormat: 'mdta' }),
    target: made,
  });
  return { output, size: () => size, finish: () => output.finalize() };
}
