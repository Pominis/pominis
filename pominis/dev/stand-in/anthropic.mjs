/**
 * A STAND-IN for Anthropic's Messages API on this Mac: no model, no network, no sign-in. The real Claude Code program talks to it
 * (ANTHROPIC_BASE_URL) and does, one after another, the tool calls of a list; so one can see what the program itself lets an assistant do.
 *   const api = await standInApi([{ name: 'Read', input: { file_path: '…' } }, …]); api.url; api.results; api.requests; api.close()
 */
import { createServer } from 'node:http';
export async function standInApi(calls, port = 0) {
  const results = [];
  const requests = [];
  let next = 0;
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    } catch {
      /* none */
    }
    requests.push({
      url: req.url,
      auth: req.headers.authorization ? 'bearer' : req.headers['x-api-key'] ? 'key' : 'none',
      bearer: req.headers.authorization,
      tools: body.tools?.map((t) => t.name),
    });
    if (!/\/v1\/messages(\?|$)/.test(req.url)) {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end('{"type":"error","error":{"type":"not_found_error","message":"stand-in"}}');
    }
    /* the conversation itself has the tools; titles and other small questions have none */
    const main = (body.tools ?? []).some((t) => t.name === 'Bash' || t.name === 'Read');
    /* what came of each call: every answer in the conversation that was not there before */
    if (main)
      for (const a of (body.messages ?? []).flatMap((m) =>
        Array.isArray(m.content) ? m.content.filter((b) => b.type === 'tool_result') : [],
      )) {
        const n = Number(a.tool_use_id?.replace(/\D/g, '')) - 1;
        results[n] ??= {
          error: a.is_error === true,
          text: typeof a.content === 'string' ? a.content : (a.content ?? []).map((b) => b.text ?? '').join('\n'),
        };
      }
    const call = main && next < calls.length ? calls[next++] : null;
    const id = `msg_${requests.length}`;
    const usage = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
    const block = call
      ? { type: 'tool_use', id: `toolu_${String(next).padStart(20, '0')}`, name: call.name, input: call.input }
      : { type: 'text', text: 'done' };
    const stop_reason = call ? 'tool_use' : 'end_turn';
    if (!body.stream) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(
        JSON.stringify({
          id,
          type: 'message',
          role: 'assistant',
          model: body.model,
          content: [block],
          stop_reason,
          stop_sequence: null,
          usage,
        }),
      );
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    ev('message_start', {
      message: { id, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage },
    });
    ev('content_block_start', { index: 0, content_block: call ? { ...block, input: {} } : { type: 'text', text: '' } });
    ev('content_block_delta', {
      index: 0,
      delta: call ? { type: 'input_json_delta', partial_json: JSON.stringify(call.input) } : { type: 'text_delta', text: 'done' },
    });
    ev('content_block_stop', { index: 0 });
    ev('message_delta', { delta: { stop_reason, stop_sequence: null }, usage });
    ev('message_stop', {});
    res.end();
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    results,
    requests,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(done);
      }),
  };
}
